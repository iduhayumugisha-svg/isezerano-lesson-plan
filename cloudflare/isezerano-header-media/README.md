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
