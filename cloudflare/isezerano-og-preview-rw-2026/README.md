# Cloudflare Worker `isezerano-og-preview-rw-2026` – Cross-Platform Facebook, WhatsApp & X OG Image Fix

## Why Facebook & WhatsApp Did Not Show the Article URL Inside the Image

1. **Live Cloudflare Worker was still serving the old raw-Firestore script**: While Firebase Hosting (`scripts/prerenderBlogMeta.ts`) and Express (`server/ogMeta.ts`) already generate `1200 × 630` JPEG/PNG thumbnails with the canonical article URL (`isezerano.online/blog/<slug>`) rendered in the bottom dark strip (served at `/og-blog/<slug>-<hash8>.(jpg|png)` and `/blog/<slug>/__og-image.jpg`), the **live** Cloudflare Worker deployed on `isezerano.online/blog/*` (`isezerano-og-preview-rw-2026`) was still returning the older `2177`-byte `lang="rw"` HTML pointing `og:image` / `twitter:image` to `/blog/<slug>/__og-image.jpg`, where the Worker returned **raw un-stamped Firestore bytes** (e.g. `1200 × 833`, `388 × 515`, `1200 × 499`, no URL overlay, no `og:image:type`).
2. **Legacy `/og-image/<slug>` & `www.isezerano.online` edge rewrite**: On `www.isezerano.online/blog/<slug>`, an edge rewrite replaced `og:image` with `/og-image/<slug>`, which also returned raw un-stamped Firestore image bytes (`1200 × 833`).
3. **Why X (Twitter) succeeded while Facebook & WhatsApp failed**: Requests not intercepted by the old Worker regex (such as non-`Twitterbot` fetchers / `meta-externalagent/1.1` / browsers) received Firebase Hosting's pre-rendered HTML pointing to `/og-blog/<slug>-<hash8>.jpg` (`1200 × 630` WITH the URL strip), whereas `facebookexternalhit/1.1` and `WhatsApp/2.x` matched the old Worker and cached the un-stamped `/blog/<slug>/__og-image.jpg`.

## Compatible Fixes Applied in Repository (Not Deployed Automatically)

- **`cloudflare/isezerano-og-preview-rw-2026/worker.js`**:
  - Serves Firebase Hosting's pre-rendered HTML directly for all social crawlers (`facebookexternalhit`, `Facebot`, `meta-externalagent`, `meta-externalfetcher`, `WhatsApp`, `TelegramBot`, `Twitterbot`, `Xbot`, `LinkedInBot`, etc.) with `Vary: User-Agent`, pointing `og:image`, `og:image:secure_url`, `og:image:type`, `og:image:width=1200`, `og:image:height=630`, and `twitter:image` to the same `/og-blog/<slug>-<hash8>.(jpg|png)` asset.
  - Handles BOTH `/blog/<slug>/__og-image(.jpg|.jpeg|.png)` AND `/og-image/<slug>` so neither endpoint can return raw un-stamped images.
  - Buffers image bytes briefly to always set exact `Content-Length` and clean `HEAD` (`null` body) responses required by Facebook and WhatsApp link fetchers.
- **`server/ogMeta.ts` (`injectHeadBlock`) & `scripts/prerenderBlogMeta.ts`**:
  - Injects `<title>`, `canonical`, `og:*`, `twitter:*`, and JSON-LD near the top of `<head>` (before `<script>` tags) so Facebook and WhatsApp crawlers read `og:image` within the first ~1 KB of HTML.

## After Manual Deployment

1. Deploy `dist` to Firebase Hosting (`isezerano-news`) and deploy `cloudflare/isezerano-og-preview-rw-2026/worker.js` to Cloudflare Worker `isezerano-og-preview-rw-2026` (covering `/blog/*` and `/og-image/*`).
2. Use **Facebook Sharing Debugger** (`https://developers.facebook.com/tools/debug/`) and click **"Scrape Again"** for previously shared URLs to clear Meta's server-side OG cache (WhatsApp refreshes newly shared URLs once the Worker serves the updated HTML/image; previously cached WhatsApp previews expire on Meta's CDN TTL or when re-shared with updated query/fresh URLs).

