# ISEZERANO ONLINE Performance Audit — 2026-12-01

## Scope and safety
Read-only review of the current `main` branch. No production code, Firebase configuration, Firestore rules, Cloudflare routes, DNS, article content, or ad settings were changed. This report is on a separate branch for review only.

## Findings confirmed from source

### 1. The initial React render starts several live Firestore subscriptions
- `src/App.tsx` starts subscriptions for published posts, categories, and approved comment counts in its initial effect.
- `src/services/blogService.ts` implements `subscribeToBlogPosts` with `onSnapshot(collection(db, 'posts'))`, reads every document in the collection, sorts all posts, then filters published posts in the browser.
- This is a likely scaling/performance concern as the posts collection grows. It can increase initial data transfer and delay the app's data-ready state. It is not yet proven to be the only cause of the reported delay.

### 2. Many third-party font families are requested from Google Fonts
- `index.html` requests EB Garamond, Inter, Lato, Lora, Merriweather, Montserrat, Open Sans, Playfair Display, Poppins, Roboto, and Fira Code in one stylesheet request.
- The stylesheet is marked non-render-blocking via `media="print"` and onload swap, so it is not automatically a render-blocking stylesheet. However, the request and subsequent font downloads can still consume network bandwidth.
- Do not simply remove families: the Admin typography settings may rely on them. A safe optimization should load only the families/weights actually used by the selected published typography settings, with a reliable system-font fallback.

### 3. Third-party ad integrations run on public routes
- `GlobalAdScripts` and `MonetagVignetteBanner` load configured third-party scripts asynchronously and avoid admin routes.
- Async scripts should not block HTML parsing, but their network activity and injected overlays may affect perceived loading or compete for bandwidth. Do not remove Monetag or change ad behavior without measuring and preserving Admin controls.

### 4. Firebase initialization is eager
- `src/config/firebase.ts` initializes Firebase app, Firestore, and Auth at module load and exports initialized instances.
- This may add startup work, but Firebase SDK modules are bundled and network requests are driven by consumers. Any change requires checking all imports and Admin authentication flows.

## Recommended next implementation (not yet applied)
1. Measure real navigation timings and request waterfall on both `isezerano.online` and `isezerano-news.web.app` before changing behavior.
2. Add pagination / bounded queries for public article feeds, while preserving Admin's ability to access all posts and existing ordering/status rules. This requires reviewing all callers of `subscribeToBlogPosts` and `getBlogPosts` before implementation.
3. Make public settings and feed loading resilient: render the shell immediately, show a lightweight loading state, and avoid waiting for unrelated subscriptions before displaying content.
4. Load only the active typography font families/weights, preserving all supported Admin typography choices and fallbacks.
5. Measure ad script timing separately; retain Monetag settings and admin exclusion.
6. Run lint, security tests, and production build; review the diff before opening/merging a PR.

## Not changed
No application source code has been modified in this audit commit. No deployment has been triggered.
