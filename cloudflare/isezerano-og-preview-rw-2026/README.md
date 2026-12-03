# Cloudflare Worker `isezerano-og-preview-rw-2026` – URL-Stamped OG Image Compatibility Fix

## Why WhatsApp Did Not Show the Article URL Inside the Image

1. The application's static prerenderer (`scripts/prerenderBlogMeta.ts`) and Express server (`server/ogMeta.ts`) already generate `1200 × 630` JPEG/PNG sharing thumbnails with the canonical article URL (`isezerano.online/blog/<slug>`) physically rendered onto a semi-transparent dark bottom strip inside the image pixels (served at `/og-blog/<slug>-<hash8>.(jpg|png)` and `/blog/<slug>/__og-image.jpg`).
2. However, the external Cloudflare Worker **`isezerano-og-preview-rw-2026`** intercepts social crawler requests (`WhatsApp/2.23.20.0`, `facebookexternalhit`, `TelegramBot`, `Twitterbot`, `LinkedInBot`) on `https://isezerano.online/blog/<slug>`, rewrites `<meta property="og:image">` to `https://isezerano.online/blog/<slug>/__og-image.jpg`, and returns raw un-stamped image bytes decoded directly from Firestore.
3. **Cloudflare Worker technical limitation**: Standard Cloudflare Workers run inside a V8 isolate that does not include Node.js `sharp`, `libvips`, `librsvg`, TTF fonts, or HTML5 `<canvas>` pixel rasterizers. Therefore, the Worker itself cannot composite the dark bottom strip and render article URL text pixels directly onto arbitrary JPEG/PNG/WebP images without either proxying pre-rendered / Node-rendered `1200 × 630` images or adding paid Cloudflare Images/WASM rendering.

## Compatible Solution Included Here (Not Deployed)

- **`worker.js`**: Replaces the raw-Firestore image pass-through in `isezerano-og-preview-rw-2026`:
  - Serves Firebase Hosting's pre-rendered HTML directly for crawlers (already pointing `og:image` to the URL-stamped `/og-blog/<slug>-<hash8>.(jpg|png)`).
  - Serves the URL-stamped `1200 × 630` JPEG at `/blog/<slug>/__og-image.jpg` from Firebase Hosting's pre-rendered `dist/blog/<slug>/__og-image.jpg` (or `/og-blog/...`), or from `OG_RENDERER_ORIGIN` (`server.ts`) for newly published articles, keyed strictly per `slug + variant + version` in Cloudflare Cache API so different articles never mix.
- **`server.ts` & `scripts/prerenderBlogMeta.ts`**: Now also emit and serve the URL-stamped `1200 × 630` image directly at `/blog/<slug>/__og-image.jpg` in addition to `/og-blog/<slug>-<hash8>.(jpg|png)`.
