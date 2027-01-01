# ISEZERANO ONLINE – Digital News & Information Portal

A modern digital news and editorial publishing platform powered by React, TypeScript, Vite, Firebase Hosting, Cloud Firestore, and Firebase Cloud Messaging (FCM).

---

## Key Features

1. **Zero-Barrier Public News Reading Experience**
   - **No Login Required for Readers**: Visitors immediately read breaking headlines, browse categories, search articles, post moderated comments, subscribe to push announcements, and share stories to WhatsApp, Facebook, Telegram, or social channels.
   - **SEO & Social Crawler Open Graph Previews**: Static article HTML pre-rendering (`scripts/prerenderBlogMeta.ts`) and Express SSR (`server.ts`, `server/ogMeta.ts`) provide clean Open Graph metadata and `/og-blog/*` thumbnails for WhatsApp, Facebook, and X/Twitter.
   - **Tri-Lingual UI Support**: English, Ikinyarwanda, and Français.

2. **Secure Administrator-Only Account**
   - **Owner Email**: `twizerefelix90@gmail.com` (verified Google authentication)
   - **Admin Management Portal (`/admin`)**:
     - Articles & Categories CMS (`posts`, `categories`) with Rich Text editing and comment moderation (`comments`).
     - Static Website Pages CMS (`website_pages`: About Us, Contact Us, Privacy Policy, Terms & Conditions).
     - Website Design, Branding, Typography, Top Announcement Ticker, WhatsApp Contact Settings, and HilltopAds & Sponsorship Slots (`appSettings`, `siteSettings`).
     - Breaking News Push Notifications & Analytics (`announcements`, `fcm_tokens`).

3. **Production Firebase Architecture**
   - **Firebase Hosting**: Fast static delivery from `dist/` with clean URLs (`firebase.json`).
   - **Cloud Firestore & Storage**: Strictly verified single-admin write protection in `firestore.rules` and `storage.rules`.

---

## Quick Start (Local Development)

```bash
# 1. Install dependencies
npm install

# 2. Run the development server
npm run dev

# 3. Check TypeScript types
npm run lint

# 4. Create production build & prerender article OG metadata
npm run build
```

The dev server runs at `http://localhost:3000`.

---

## Admin Setup & Security

Only `twizerefelix90@gmail.com` signing in with verified Google Authentication is authorized as platform Administrator across client auth, Firestore rules (`firestore.rules`), Storage rules (`storage.rules`), and FCM push endpoints.

---

## Security Rules Overview

- `posts/{postId}`: Publicly readable; Admin create/delete; public update strictly limited to exact `+1` view count increment.
- `comments/{commentId}`: Publicly readable only when `status == 'approved'` without private email/phone; public creation strictly validated as `pending`; moderation/deletion Admin-only.
- `categories`, `website_pages`, `appSettings`, `siteSettings`, `announcements`: Public read, verified Admin write.
- `users/{userId}`: Verified Admin-only access.
- `fcm_tokens/{tokenId}`: Public push subscription creation with Admin-only read/list/delete.

---

# Cloudflare Worker `isezerano-header-media` — Header Background Image Upload (Option B)

Dedicated, free-tier Cloudflare Worker + KV storage for **ISEZERANO ONLINE** (`https://isezerano.online/header-bg/*`), isolated from `isezerano-og-preview-rw-2026` so `/blog/*` and `/og-image/*` routes are never touched.

## Manual Cloudflare Dashboard Setup (No CLI Required)

1. **Create / Confirm KV Namespace**:
   - Cloudflare Dashboard → **Storage & Databases** → **KV**
   - Name: `ISEZERANO_HEADER_MEDIA` (Namespace ID: `b483224f13b042d89c51c899600cfaa8`)

2. **Open / Deploy Dedicated Worker**:
   - Cloudflare Dashboard → **Workers & Pages** → **`isezerano-header-media`** → **Edit code**
   - Replace Hello World code with the complete contents of `cloudflare/isezerano-header-media/worker.js` and click **Deploy**.

3. **Bind KV Namespace**:
   - Worker → **Settings** → **Bindings** → **Add** → **KV Namespace**
   - Variable name: `HEADER_MEDIA_KV`
   - KV namespace: `ISEZERANO_HEADER_MEDIA` (`b483224f13b042d89c51c899600cfaa8`)

4. **Set Variables / Secret**:
   - Worker → **Settings** → **Variables and Secrets** → **Add**:
     - `FIREBASE_PROJECT_ID` (Text): `isezerano-news`
     - `PUBLIC_BASE_URL` (Text): `https://isezerano.online`
     - `ADMIN_EMAIL` (Secret): `twizerefelix90@gmail.com`

5. **Add Domain Routes (`isezerano.online`)**:
   - Website (`isezerano.online`) → **Workers Routes** → **Add route**:
     - Route: `isezerano.online/header-bg/*` → Worker: `isezerano-header-media`
     - Route: `www.isezerano.online/header-bg/*` → Worker: `isezerano-header-media`

---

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
