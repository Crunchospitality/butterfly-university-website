# Campus Instagram thumbnails

Drop the 3 latest post images from each campus IG account into these folders.

## Required filenames

```
img/instagram/butterfly_usc/post1.jpg
img/instagram/butterfly_usc/post2.jpg
img/instagram/butterfly_usc/post3.jpg

img/instagram/butterfly_losangeles/post1.jpg
img/instagram/butterfly_losangeles/post2.jpg
img/instagram/butterfly_losangeles/post3.jpg
```

## Image specs

- **Format:** JPG (or PNG, but JPG is smaller for photos)
- **Dimensions:** 600×600 minimum, square aspect ratio (1:1)
- **File size:** target under 200 KB each — use [squoosh.app](https://squoosh.app/) or any image compressor

## How to grab them from Instagram

1. Open the IG account in a browser (`instagram.com/butterfly_usc`)
2. Click into a post
3. Right-click the image → "Save image as…"
4. Crop to square if needed
5. Rename to `post1.jpg` / `post2.jpg` / `post3.jpg`
6. Drop into the right folder above
7. Redeploy: `vercel --prod --yes --scope crunchospitalitys-projects`

The page automatically picks up whatever is at those filenames. No code change needed when refreshing content.

## What renders if a file is missing

If a post file isn't there yet, the slot shows a brand-gradient placeholder. The card stays visually clean — no broken image icon.
