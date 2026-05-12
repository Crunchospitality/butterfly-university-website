// Vercel serverless function — pulls live campus data from public sources.
// No auth, no API keys. Sources:
//   - USC Athletics RSS (usctrojans.com)
//   - UCLA Athletics RSS (uclabruins.com)
//   - Reddit r/USC JSON
//   - Reddit r/ucla JSON
//   - USC Today RSS (today.usc.edu)
//   - Bing News RSS (USC + UCLA general news)
//
// Returns a normalized JSON array of items. Cached for 5 minutes at the edge.

const SOURCES = {
  uscAthletics: 'https://usctrojans.com/calendar.ashx/calendar.rss',
  uclaAthletics: 'https://uclabruins.com/calendar.ashx/calendar.rss',
  uscReddit: 'https://www.reddit.com/r/USC/hot.json?limit=15',
  uclaReddit: 'https://www.reddit.com/r/ucla/hot.json?limit=15',
  uscNews: 'https://today.usc.edu/feed/',
  uscBingNews: 'https://www.bing.com/news/search?q=USC+Trojans+OR+%22University+of+Southern+California%22&format=rss',
  uclaBingNews: 'https://www.bing.com/news/search?q=UCLA+Bruins+OR+%22University+of+California+Los+Angeles%22&format=rss',
};

const UA = 'Mozilla/5.0 (compatible; butterfly-feed/1.0; +https://butterflyapp.co)';

function decode(s = '') {
  return s
    .replace(/<!\[CDATA\[/g, '')
    .replace(/\]\]>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .trim();
}

function parseRssAthletics(xml, school, sourceLabel, sourceHref) {
  const items = [];
  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
  for (const block of itemMatches.slice(0, 8)) {
    const title = decode((block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
    const link = decode((block.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '');
    const desc = decode((block.match(/<description>([\s\S]*?)<\/description>/) || [])[1] || '');
    const pub = decode((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '');
    if (!title) continue;
    items.push({
      id: `${school.toLowerCase()}-ath-${items.length}`,
      school,
      kind: 'athletics',
      category: 'sports',
      title,
      url: link || sourceHref,
      description: desc.replace(/<[^>]+>/g, '').slice(0, 240),
      date: pub ? new Date(pub).toISOString() : null,
      source: sourceLabel,
      sourceHref,
      score: null,
    });
  }
  return items;
}

function parseRssNews(xml, school, sourceLabel, sourceHref, idPrefix) {
  const items = [];
  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
  for (const block of itemMatches.slice(0, 6)) {
    const title = decode((block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
    const link = decode((block.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '');
    const desc = decode((block.match(/<description>([\s\S]*?)<\/description>/) || [])[1] || '');
    const pub = decode((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '');
    if (!title) continue;
    items.push({
      id: `${school.toLowerCase()}-${idPrefix}-${items.length}`,
      school,
      kind: 'news',
      category: 'news',
      title,
      url: link || sourceHref,
      description: desc.replace(/<[^>]+>/g, '').slice(0, 240),
      date: pub ? new Date(pub).toISOString() : null,
      source: sourceLabel,
      sourceHref,
      score: null,
    });
  }
  return items;
}

function parseRedditPosts(json, school, subreddit) {
  const items = [];
  const children = (json && json.data && json.data.children) || [];
  for (const c of children) {
    const p = c.data || {};
    if (p.stickied) continue; // skip mod-pinned megathreads
    if ((p.score || 0) < 2) continue;
    items.push({
      id: `${school.toLowerCase()}-reddit-${p.id}`,
      school,
      kind: 'discussion',
      category: (p.link_flair_text || 'discussion').toLowerCase(),
      title: p.title || '',
      url: 'https://www.reddit.com' + (p.permalink || ''),
      description: (p.selftext || '').slice(0, 240),
      date: p.created_utc ? new Date(p.created_utc * 1000).toISOString() : null,
      source: 'r/' + subreddit,
      sourceHref: 'https://www.reddit.com/r/' + subreddit,
      score: p.score || 0,
      comments: p.num_comments || 0,
    });
  }
  return items;
}

async function safeFetch(url, parser) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: '*/*' },
    });
    if (!res.ok) return [];
    return parser(await (url.endsWith('json') || url.includes('.json') ? res.json() : res.text()));
  } catch (e) {
    return [];
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
  res.setHeader('Access-Control-Allow-Origin', '*');

  const [uscAth, uclaAth, uscRed, uclaRed, uscNews, uscBing, uclaBing] = await Promise.all([
    safeFetch(SOURCES.uscAthletics, (xml) =>
      parseRssAthletics(xml, 'USC', 'USC Athletics', 'https://usctrojans.com/')
    ),
    safeFetch(SOURCES.uclaAthletics, (xml) =>
      parseRssAthletics(xml, 'UCLA', 'UCLA Athletics', 'https://uclabruins.com/')
    ),
    safeFetch(SOURCES.uscReddit, (json) => parseRedditPosts(json, 'USC', 'USC')),
    safeFetch(SOURCES.uclaReddit, (json) => parseRedditPosts(json, 'UCLA', 'ucla')),
    safeFetch(SOURCES.uscNews, (xml) =>
      parseRssNews(xml, 'USC', 'USC Today', 'https://today.usc.edu/', 'news')
    ),
    safeFetch(SOURCES.uscBingNews, (xml) =>
      parseRssNews(xml, 'USC', 'News', 'https://www.bing.com/news/search?q=USC', 'bing')
    ),
    safeFetch(SOURCES.uclaBingNews, (xml) =>
      parseRssNews(xml, 'UCLA', 'News', 'https://www.bing.com/news/search?q=UCLA', 'bing')
    ),
  ]);

  // Deduplicate news by normalized title (Bing often surfaces what USC Today already has)
  const seen = new Set();
  const dedupe = (arr) => arr.filter((it) => {
    const key = (it.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 60);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const allNews = dedupe([...uscNews, ...uscBing, ...uclaBing]);
  const items = [...uscAth, ...uclaAth, ...uscRed, ...uclaRed, ...allNews];

  // Sort each kind, then interleave for variety
  const athletics = items.filter((i) => i.kind === 'athletics').sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));
  const discussions = items.filter((i) => i.kind === 'discussion').sort((a, b) => (b.score || 0) - (a.score || 0));
  const news = items.filter((i) => i.kind === 'news').sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

  const ordered = [];
  const max = Math.max(athletics.length, discussions.length, news.length);
  for (let i = 0; i < max; i++) {
    if (news[i]) ordered.push(news[i]);
    if (athletics[i]) ordered.push(athletics[i]);
    if (discussions[i]) ordered.push(discussions[i]);
  }

  res.status(200).json({
    fetched_at: new Date().toISOString(),
    count: ordered.length,
    items: ordered,
  });
}
