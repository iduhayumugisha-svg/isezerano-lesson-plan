/**
 * Compatible Cloudflare Worker for `isezerano-og-preview-rw-2026` (NOT deployed automatically).
 *
 * Why the previous Worker returned images without the printed article URL:
 * - Standard Cloudflare Workers run inside a V8 isolate without Node.js `sharp`, `libvips`,
 *   `librsvg`, or HTML5 `<canvas>` pixel rasterizers, so the previous Worker decoded raw
 *   `data:image/...` bytes from Firestore and returned them uncropped (e.g. 1200x833) at
 *   `/blog/<slug>/__og-image.jpg` with no bottom URL strip.
 *
 * How this compatible Worker fixes it cleanly:
 * 1. Never returns raw un-stamped Firestore image bytes.
 * 2. Serves Firebase Hosting's pre-rendered `1200x630` URL-stamped `/og-blog/<slug>-<hash8>.(jpg|png)`
 *    and `/blog/<slug>/__og-image.jpg` assets (or delegates fresh/uncached articles to an
 *    `OG_RENDERER_ORIGIN` running `server.ts` / `sharp`), keyed strictly per article slug & version.
 * 3. Preserves WhatsApp/Facebook/Telegram/X/LinkedIn compatibility and prevents cross-article leakage.
 */

const CANONICAL_ORIGIN = 'https://isezerano.online';
const DEFAULT_FIREBASE_ORIGIN = 'https://isezerano-news.web.app';
const FIREBASE_PROJECT_ID = 'isezerano-news';
const SITE_NAME = 'ISEZERANO ONLINE';
const OG_VARIANT_VERSION = 'og1200-v3-url';

const SOCIAL_CRAWLER_UA_RE =
  /whatsapp|facebookexternalhit|facebot|facebookcatalog|meta-externalagent|meta-externalfetcher|telegrambot|twitterbot|xbot|linkedinbot|slackbot|discordbot|pinterest|vkshare|applebot|embedly|quora link preview/i;

export function isSocialCrawlerUserAgent(userAgent) {
  return SOCIAL_CRAWLER_UA_RE.test(String(userAgent || ''));
}

export function safeDecodeSlug(raw) {
  try {
    return decodeURIComponent(String(raw || ''));
  } catch {
    return String(raw || '');
  }
}

export function escapeHtmlAttr(raw) {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function computeHash8(input) {
  const bytes = new TextEncoder().encode(String(input || ''));
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function parseWorkerBlogPath(pathname, searchParams) {
  const cleanPath = String(pathname || '/').replace(/\/+$/, '') || '/';

  // 1. Worker OG image path: /blog/<slug>/__og-image(.jpg|.jpeg|.png) or legacy /og-image/<slug>(.jpg|.jpeg|.png)
  const ogImgMatch = cleanPath.match(/^\/blog\/([^/]+)\/__og-image(?:\.(jpg|jpeg|png))?$/i);
  if (ogImgMatch) {
    const slug = safeDecodeSlug(ogImgMatch[1]).trim().replace(/\.html$/i, '');
    const ext = (ogImgMatch[2] || 'jpg').toLowerCase();
    return { kind: 'og_image', slug, ext: ext === 'jpeg' ? 'jpg' : ext };
  }

  const legacyOgImgMatch = cleanPath.match(/^\/og-image\/([^/]+?)(?:\.(jpg|jpeg|png))?$/i);
  if (legacyOgImgMatch) {
    const slug = safeDecodeSlug(legacyOgImgMatch[1]).trim().replace(/\.html$/i, '');
    if (slug) {
      const ext = (legacyOgImgMatch[2] || 'jpg').toLowerCase();
      return { kind: 'og_image', slug, ext: ext === 'jpeg' ? 'jpg' : ext };
    }
  }

  // 2. Article page path: /blog/<slug>
  if (/^\/blog\/[^/]+$/i.test(cleanPath)) {
    const rawSlug = safeDecodeSlug(cleanPath.slice('/blog/'.length)).trim().replace(/\.html$/i, '');
    if (rawSlug && rawSlug.toLowerCase() !== 'fallback' && rawSlug.toLowerCase() !== 'index') {
      return { kind: 'article_page', slug: rawSlug };
    }
  }

  // 3. Query string share URL: /?post=<slug> or /blog?post=<slug>
  const postParam = safeDecodeSlug(searchParams?.get('post') || '').trim().replace(/\.html$/i, '');
  if (postParam && (cleanPath === '/' || cleanPath === '/blog')) {
    return { kind: 'article_page', slug: postParam };
  }

  return { kind: 'passthrough', slug: '' };
}

function extractMetaTagContent(html, attr, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const r1 = new RegExp(`<meta[^>]*\\b${attr}=["']${escaped}["'][^>]*\\bcontent=["']([^"']*)["'][^>]*>`, 'i');
  const r2 = new RegExp(`<meta[^>]*\\bcontent=["']([^"']*)["'][^>]*\\b${attr}=["']${escaped}["'][^>]*>`, 'i');
  return (html.match(r1) || html.match(r2))?.[1] || '';
}

async function normalizeImageResponse(upstreamRes, slug, versionTag, cacheControl) {
  const bytes = await upstreamRes.arrayBuffer();
  const headers = new Headers();
  const contentType = upstreamRes.headers.get('content-type') || 'image/jpeg';
  headers.set('Content-Type', contentType);
  headers.set('Content-Length', String(bytes.byteLength));
  headers.set('Cache-Control', cacheControl || 'public, max-age=300');
  headers.set('Access-Control-Allow-Origin', '*');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-OG-Article-Slug', slug);
  headers.set('X-OG-Variant', OG_VARIANT_VERSION);
  if (versionTag) {
    headers.set('ETag', `"${OG_VARIANT_VERSION}-${computeHash8(`${slug}:${versionTag}`)}"`);
  }
  return new Response(bytes, {
    status: 200,
    headers
  });
}

function toHeadImageResponseIfNeeded(res, method) {
  if (method !== 'HEAD') return res;
  return new Response(null, {
    status: res.status,
    headers: new Headers(res.headers)
  });
}

async function fetchPublishedArticleFromFirestore(slug, fetchFn) {
  const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents:runQuery`;
  const res = await fetchFn(url, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'posts' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'slug' },
            op: 'EQUAL',
            value: { stringValue: slug }
          }
        },
        limit: 3
      }
    })
  });
  if (!res.ok) return null;
  const rows = await res.json();
  if (!Array.isArray(rows)) return null;
  for (const row of rows) {
    const f = row?.document?.fields;
    if (!f) continue;
    const status = String(f.status?.stringValue || '').trim().toLowerCase();
    if (status !== 'published') continue;
    return {
      id: f.id?.stringValue || row.document.name?.split('/').pop() || slug,
      slug: f.slug?.stringValue || slug,
      title: f.title?.stringValue || SITE_NAME,
      excerpt: f.excerpt?.stringValue || '',
      publishedAt: f.publishedAt?.stringValue || f.publishedAt?.timestampValue || '',
      updatedAt: f.updatedAt?.stringValue || f.updatedAt?.timestampValue || f.publishedAt?.stringValue || ''
    };
  }
  return null;
}

function buildDynamicCrawlerHtml(article, imageUrl, imageMime = 'image/jpeg') {
  const canonicalUrl = `${CANONICAL_ORIGIN}/blog/${encodeURIComponent(article.slug)}`;
  const safeTitle = escapeHtmlAttr(article.title || SITE_NAME);
  const safeDesc = escapeHtmlAttr(article.excerpt || '');
  const safeImg = escapeHtmlAttr(imageUrl);
  const publishedMeta = article.publishedAt
    ? `\n    <meta property="article:published_time" content="${escapeHtmlAttr(article.publishedAt)}" />`
    : '';
  const modifiedMeta = article.updatedAt
    ? `\n    <meta property="article:modified_time" content="${escapeHtmlAttr(article.updatedAt)}" />`
    : '';
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle} – ${SITE_NAME}</title>
    ${safeDesc ? `<meta name="description" content="${safeDesc}" />` : ''}
    <link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />
    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="${SITE_NAME}" />
    <meta property="og:title" content="${safeTitle}" />
    ${safeDesc ? `<meta property="og:description" content="${safeDesc}" />` : ''}
    <meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />
    <meta property="og:image" content="${safeImg}" />
    <meta property="og:image:secure_url" content="${safeImg}" />
    <meta property="og:image:type" content="${escapeHtmlAttr(imageMime)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${safeTitle}" />${publishedMeta}${modifiedMeta}
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${safeTitle}" />
    ${safeDesc ? `<meta name="twitter:description" content="${safeDesc}" />` : ''}
    <meta name="twitter:image" content="${safeImg}" />
    <meta name="twitter:image:alt" content="${safeTitle}" />
  </head>
  <body>
    <p><a href="${escapeHtmlAttr(canonicalUrl)}">${safeTitle}</a></p>
  </body>
</html>`;
}

export async function handleOgWorkerRequest(request, env = {}, ctx = null, deps = {}) {
  const fetchFn = deps.fetch || globalThis.fetch.bind(globalThis);
  const cacheStorage = deps.cache !== undefined ? deps.cache : globalThis.caches?.default || null;
  const firebaseOrigin = String(env.FIREBASE_HOSTING_ORIGIN || DEFAULT_FIREBASE_ORIGIN).replace(/\/+$/, '');
  const rendererOrigin = String(env.OG_RENDERER_ORIGIN || '').replace(/\/+$/, '');

  const url = new URL(request.url);
  const route = parseWorkerBlogPath(url.pathname, url.searchParams);

  // Never intercept /og-blog/*, /assets/*, API, or normal human browser visits
  if (
    route.kind === 'passthrough' ||
    url.pathname.startsWith('/og-blog/') ||
    url.pathname.startsWith('/assets/')
  ) {
    return fetchFn(request);
  }

  // Handle /blog/<slug>/__og-image.jpg: MUST return 1200x630 image WITH canonical article URL stamped on bottom strip
  if (route.kind === 'og_image') {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405 });
    }

    const encodedSlug = encodeURIComponent(route.slug);
    const versionParam = url.searchParams.get('v') || '';
    const cacheUrl = `${CANONICAL_ORIGIN}/__og-cache/${OG_VARIANT_VERSION}/${encodedSlug}?ext=${route.ext}&v=${encodeURIComponent(versionParam)}`;
    const cacheKey = new Request(cacheUrl, { method: 'GET' });

    if (cacheStorage) {
      const cachedRes = await cacheStorage.match(cacheKey);
      if (cachedRes) return toHeadImageResponseIfNeeded(cachedRes, request.method);
    }

    // 1. Prefer dynamic Node/Sharp renderer when configured (renders latest Firestore edits + new posts immediately)
    if (rendererOrigin) {
      try {
        const dynamicRes = await fetchFn(
          `${rendererOrigin}/blog/${encodedSlug}/__og-image.${route.ext}?v=${encodeURIComponent(versionParam || Date.now().toString())}`,
          { headers: { Accept: 'image/*' } }
        );
        if (dynamicRes.ok && (dynamicRes.headers.get('content-type') || '').startsWith('image/')) {
          const out = await normalizeImageResponse(dynamicRes, route.slug, versionParam, 'public, max-age=300');
          if (cacheStorage) {
            const p = cacheStorage.put(cacheKey, out.clone());
            if (ctx?.waitUntil) ctx.waitUntil(p);
          }
          return toHeadImageResponseIfNeeded(out, request.method);
        }
      } catch {
        // Fall through cleanly to Firebase Hosting pre-rendered assets
      }
    }

    // 2. Serve Firebase Hosting's pre-rendered URL-stamped 1200x630 image (generated by scripts/prerenderBlogMeta.ts)
    const hostingDirectRes = await fetchFn(
      `${firebaseOrigin}/blog/${encodedSlug}/__og-image.jpg`,
      { headers: { Accept: 'image/*' } }
    );
    if (
      hostingDirectRes.ok &&
      (hostingDirectRes.headers.get('content-type') || '').toLowerCase().startsWith('image/')
    ) {
      const out = await normalizeImageResponse(hostingDirectRes, route.slug, versionParam, 'public, max-age=300');
      if (cacheStorage) {
        const p = cacheStorage.put(cacheKey, out.clone());
        if (ctx?.waitUntil) ctx.waitUntil(p);
      }
      return toHeadImageResponseIfNeeded(out, request.method);
    }

    // 3. Fallback: inspect pre-rendered article HTML on Firebase Hosting and fetch its hashed /og-blog/<slug>-<hash>.jpg
    const prerenderedHtmlRes = await fetchFn(
      `${firebaseOrigin}/blog/${encodedSlug}/index.html`,
      { headers: { Accept: 'text/html' } }
    );
    if (prerenderedHtmlRes.ok) {
      const html = await prerenderedHtmlRes.text();
      const ogImg = extractMetaTagContent(html, 'property', 'og:image');
      if (ogImg) {
        try {
          const imgPath = new URL(ogImg, CANONICAL_ORIGIN).pathname;
          if (imgPath.startsWith('/og-blog/')) {
            const ogAssetRes = await fetchFn(`${firebaseOrigin}${imgPath}`, {
              headers: { Accept: 'image/*' }
            });
            if (
              ogAssetRes.ok &&
              (ogAssetRes.headers.get('content-type') || '').toLowerCase().startsWith('image/')
            ) {
              const out = await normalizeImageResponse(ogAssetRes, route.slug, imgPath, 'public, max-age=300');
              if (cacheStorage) {
                const p = cacheStorage.put(cacheKey, out.clone());
                if (ctx?.waitUntil) ctx.waitUntil(p);
              }
              return toHeadImageResponseIfNeeded(out, request.method);
            }
          }
        } catch {
          // ignore malformed og:image URL
        }
      }
    }

    return new Response('URL-stamped OG image not available for this article yet.', { status: 404 });
  }

  // Only intercept /blog/<slug> HTML when requested by a social crawler User-Agent
  const ua = request.headers.get('user-agent') || '';
  if (!isSocialCrawlerUserAgent(ua)) {
    return fetchFn(request);
  }

  const encodedSlug = encodeURIComponent(route.slug);

  // 1. Fetch pre-rendered static article HTML directly from Firebase Hosting (already contains URL-stamped /og-blog/<slug>-<hash8>.jpg)
  const staticHtmlRes = await fetchFn(`${firebaseOrigin}/blog/${encodedSlug}/index.html`, {
    headers: { Accept: 'text/html' }
  });
  if (staticHtmlRes.ok) {
    const html = await staticHtmlRes.text();
    const ogUrl = extractMetaTagContent(html, 'property', 'og:url');
    const ogImage = extractMetaTagContent(html, 'property', 'og:image');
    if (
      ogUrl.includes(`/blog/`) &&
      ogImage.includes('/og-blog/') &&
      !ogImage.includes('article-neutral-fallback.png')
    ) {
      const headers = new Headers();
      headers.set('Content-Type', 'text/html; charset=utf-8');
      headers.set('Cache-Control', 'public, max-age=60');
      headers.set('Vary', 'User-Agent');
      headers.set('X-OG-Worker', `isezerano-og-preview-rw-2026-${OG_VARIANT_VERSION}`);
      headers.set('X-OG-Article-Slug', route.slug);
      return new Response(request.method === 'HEAD' ? null : html, { status: 200, headers });
    }
  }

  // 2. Fallback for brand-new articles published within the last 5 minutes before static Hosting sync completes
  const liveArticle = await fetchPublishedArticleFromFirestore(route.slug, fetchFn).catch(() => null);
  if (liveArticle) {
    const versionHash = computeHash8(`${liveArticle.slug}:${liveArticle.updatedAt}:${OG_VARIANT_VERSION}`);
    const imageBase = rendererOrigin || CANONICAL_ORIGIN;
    const stampedImageUrl = rendererOrigin
      ? `${imageBase}/og-image/${encodedSlug}?v=${versionHash}`
      : `${CANONICAL_ORIGIN}/blog/${encodedSlug}/__og-image.jpg?v=${versionHash}`;

    const html = buildDynamicCrawlerHtml(liveArticle, stampedImageUrl, 'image/jpeg');
    return new Response(request.method === 'HEAD' ? null : html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=60',
        'Vary': 'User-Agent',
        'X-OG-Worker': `isezerano-og-preview-rw-2026-${OG_VARIANT_VERSION}-live`
      }
    });
  }

  return fetchFn(request);
}

export default {
  async fetch(request, env, ctx) {
    return handleOgWorkerRequest(request, env, ctx);
  }
};
