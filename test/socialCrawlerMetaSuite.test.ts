import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import sharp from 'sharp';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import { createServerApp } from '../server.ts';
import { prerenderStaticBlogDist } from '../scripts/prerenderBlogMeta.ts';
import { handleOgWorkerRequest } from '../cloudflare/isezerano-og-preview-rw-2026/worker.js';
import {
  buildArticleOgDisplayUrl,
  buildBottomUrlStripSvg,
  buildNeutralArticleCardWithUrl,
  buildOptimizedSocialImageAsset,
  clearOgMetaCache,
  computeSocialOgHash8,
  fetchPublishedBlogPostsFromFirestore,
  fetchSinglePublishedPostBySlugFromFirestore,
  findPublishedPostBySlugOrId,
  isGenericBrandingAssetUrl,
  parseBlogRoute,
  readImageDimensionsFromBuffer,
  renderBlogArticleHtml,
  renderBlogFallbackShellHtml,
  renderMissingArticleHtml,
  renderWebsiteDefaultHtml,
  resolveHomepageSocialImageUrl,
  resolveLivePublishedPostBySlugOrId,
  resolvePostThumbnailSource,
  sniffImageMimeFromBuffer
} from '../server/ogMeta.ts';
import {
  ArticleShareButton,
  buildArticleShareLinks,
  getCanonicalArticleUrl,
  getPublicShareOrigin
} from '../src/components/ArticleShareButton.tsx';
import {
  DEFAULT_CANONICAL_ORIGIN,
  DEFAULT_SEO_DESCRIPTION,
  getCanonicalPublicOrigin,
  isGenericBrandingImageUrl,
  resolveCanonicalDomainRedirectUrl,
  setRegisteredWebsiteLogoUrl,
  updateBlogPostSeo,
  updateMissingArticleSeo,
  updateWebsiteBrandingSeo
} from '../src/services/seoService.ts';
import {
  getArticleCardExcerpt,
  getSingleArticleThumbnailUrl,
  isGenericWebsiteDescriptionText,
  setDisallowedArticleBrandingUrls,
  setDisallowedArticleSiteDescriptions
} from '../src/utils/thumbnailUtils.ts';
import type { BlogPost } from '../src/types/blog.ts';

function extractMeta(html: string, attr: 'property' | 'name', key: string): string | null {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re1 = new RegExp(
    `<meta[^>]*\\b${attr}=["']${escaped}["'][^>]*\\bcontent=["']([^"']*)["'][^>]*>`,
    'i'
  );
  const re2 = new RegExp(
    `<meta[^>]*\\bcontent=["']([^"']*)["'][^>]*\\b${attr}=["']${escaped}["'][^>]*>`,
    'i'
  );
  return (html.match(re1) || html.match(re2))?.[1] ?? null;
}

function buildMinimalJpegDataUri(width: number, height: number, markerByte: number): {
  dataUri: string;
  rawBuffer: Buffer;
} {
  const buf = Buffer.from([
    0xff, 0xd8,
    0xff, 0xc0,
    0x00, 0x0b,
    0x08,
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    0x03,
    markerByte, 0x11, 0x00,
    0xff, 0xd9
  ]);
  return {
    dataUri: `data:image/jpeg;base64,${buf.toString('base64')}`,
    rawBuffer: buf
  };
}

function buildMinimalPngDataUri(width: number, height: number, fillByte: number): {
  dataUri: string;
  rawBuffer: Buffer;
} {
  const buf = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  buf[24] = 8;
  buf[25] = 2;
  buf.writeUInt32BE(fillByte, 29);
  return {
    dataUri: `data:image/png;base64,${buf.toString('base64')}`,
    rawBuffer: buf
  };
}

function testHtmlAndFirebaseConfig(): void {
  const indexHtml = fs.readFileSync(path.resolve('index.html'), 'utf8');
  assert.match(
    indexHtml,
    /<script type="application\/ld\+json">[\s\S]*?<\/script>\s*<!-- Anti-FOUC Theme Hydration Script/i,
    'index.html JSON-LD script must be cleanly closed before the Anti-FOUC script'
  );
  assert.equal(indexHtml.includes('og-default.jpg'), false, 'index.html must not reference og-default.jpg');
  assert.equal(indexHtml.includes('property="og:image"'), false, 'index.html must not force a generic og:image');
  assert.equal(indexHtml.includes('name="twitter:image"'), false, 'index.html must not force a generic twitter:image');

  const ogDefaultPath = path.resolve('public/og-default.jpg');
  assert.equal(fs.existsSync(ogDefaultPath), false, 'public/og-default.jpg must be permanently deleted');

  const firebaseJsonRaw = fs.readFileSync(path.resolve('firebase.json'), 'utf8');
  assert.equal(firebaseJsonRaw.includes('og-default.jpg'), false, 'firebase.json must not reference og-default.jpg');
  const firebaseJson = JSON.parse(firebaseJsonRaw);
  const headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }> =
    firebaseJson?.hosting?.headers || [];
  const blogGlobRule = headers.find((h) => h.source === '/blog/**');
  assert.ok(blogGlobRule, 'firebase.json must explicitly prevent stale 1h CDN cache on /blog/**');
  assert.equal(
    blogGlobRule.headers.some(
      (h) => h.key.toLowerCase() === 'cache-control' && h.value.includes('no-cache')
    ),
    true
  );

  console.log('✓ 1. Permanent deletion of public/og-default.jpg, index.html cleanup & firebase.json /blog/** headers verified');
}

async function testThreeDistinctArticlesWithCrawlerUserAgents(): Promise<void> {
  const jpg1 = buildMinimalJpegDataUri(1200, 630, 0x11);
  const jpg2 = buildMinimalJpegDataUri(1280, 720, 0x22);
  const png3 = buildMinimalPngDataUri(1200, 675, 0x33);

  const articles: BlogPost[] = [
    {
      id: 'art_1',
      title: 'Kigali Innovation Forum Opens & Welcomes "Regional" Founders',
      slug: 'kigali-innovation-forum-opens',
      excerpt: 'Leaders & founders meet in Kigali for digital growth.',
      content: `<p>First paragraph.</p><img src="${jpg1.dataUri}" alt="Forum" />`,
      thumbnailUrl: jpg1.dataUri,
      category: 'National',
      author: { name: 'Editor', role: 'Admin' },
      publishedAt: '2026-11-24T10:00:00Z',
      updatedAt: '2026-11-24T10:00:00Z',
      status: 'published'
    },
    {
      id: 'art_2',
      title: 'Amavubi Secures Home Victory',
      slug: 'amavubi-secures-home-victory',
      excerpt: 'Match report and highlights from Kigali.',
      content: `<p>Match report.</p><img src="${jpg2.dataUri}" alt="Stadium" />`,
      thumbnailUrl: jpg2.dataUri,
      category: 'Culture & Sports',
      author: { name: 'Editor', role: 'Admin' },
      publishedAt: '2026-11-25T10:00:00Z',
      updatedAt: '2026-11-25T10:00:00Z',
      status: 'published'
    },
    {
      id: 'art_3',
      title: 'Education Ministry Announces New STEM Labs',
      slug: 'education-ministry-stem-labs',
      excerpt: 'STEM equipment delivered nationwide.',
      content: `<p>STEM classrooms.</p><img src="${png3.dataUri}" alt="STEM" />`,
      thumbnailUrl: png3.dataUri,
      category: 'Education',
      author: { name: 'Editor', role: 'Admin' },
      publishedAt: '2026-11-26T04:00:00Z',
      updatedAt: '2026-11-26T04:00:00Z',
      status: 'published'
    }
  ];

  const crawlers = [
    { name: 'Facebook', ua: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)' },
    { name: 'WhatsApp', ua: 'WhatsApp/2.23.20.0' },
    { name: 'Telegram', ua: 'TelegramBot (like TwitterBot)' }
  ];

  // A. Express SSR server verification
  const app = createServerApp({
    isProd: false,
    providers: {
      fetchPosts: async () => articles,
      fetchBranding: async () => null
    }
  });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  // B. Static Firebase-Hosting-compatible dist verification
  const tempDistDir = fs.mkdtempSync(path.join(os.tmpdir(), 'isezerano-og-crawler-'));
  let staticServer: http.Server | null = null;

  try {
    fs.writeFileSync(path.join(tempDistDir, 'index.html'), fs.readFileSync('index.html', 'utf8'), 'utf8');

    await prerenderStaticBlogDist({
      distDir: tempDistDir,
      origin: baseUrl,
      posts: articles,
      branding: null
    });

    assert.equal(fs.existsSync(path.join(tempDistDir, 'blog-og-manifest.json')), true);

    staticServer = http.createServer((req, res) => {
      const pathname = decodeURIComponent((req.url || '/').split('?')[0]);
      const rel = pathname.replace(/^\/+/, '');
      const candidates = rel
        ? [path.join(tempDistDir, rel), path.join(tempDistDir, `${rel.replace(/\/+$/, '')}.html`), path.join(tempDistDir, rel, 'index.html')]
        : [path.join(tempDistDir, 'index.html')];
      const matched = candidates.find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
      const fileToServe = matched || path.join(tempDistDir, 'index.html');
      const ext = path.extname(fileToServe).toLowerCase();
      const mime =
        ext === '.html'
          ? 'text/html; charset=utf-8'
          : ext === '.png'
          ? 'image/png'
          : ext === '.json'
          ? 'application/json'
          : 'image/jpeg';
      res.statusCode = 200;
      res.setHeader('Content-Type', mime);
      if (req.method === 'HEAD') res.end();
      else res.end(fs.readFileSync(fileToServe));
    });
    await new Promise<void>((resolve) => staticServer!.listen(0, '127.0.0.1', resolve));
    const staticBase = `http://127.0.0.1:${(staticServer.address() as AddressInfo).port}`;

    // Re-prerender with canonical https://isezerano.online origin as Firebase Hosting does
    await prerenderStaticBlogDist({
      distDir: tempDistDir,
      origin: 'https://isezerano.online',
      posts: articles,
      branding: null
    });

    const seenOgImages = new Set<string>();
    const expectedBuffers = [jpg1.rawBuffer, jpg2.rawBuffer, png3.rawBuffer];

    for (let i = 0; i < articles.length; i++) {
      const post = articles[i];
      for (const crawler of crawlers) {
        const res = await fetch(`${staticBase}/blog/${post.slug}`, {
          headers: { 'User-Agent': crawler.ua }
        });
        assert.equal(res.status, 200);
        const rawHtml = await res.text();

        const ogType = extractMeta(rawHtml, 'property', 'og:type');
        const ogTitle = extractMeta(rawHtml, 'property', 'og:title');
        const ogDesc = extractMeta(rawHtml, 'property', 'og:description');
        const ogImage = extractMeta(rawHtml, 'property', 'og:image');
        const ogSecure = extractMeta(rawHtml, 'property', 'og:image:secure_url');
        const ogImgType = extractMeta(rawHtml, 'property', 'og:image:type');
        const ogImgW = extractMeta(rawHtml, 'property', 'og:image:width');
        const ogImgH = extractMeta(rawHtml, 'property', 'og:image:height');
        const ogUrl = extractMeta(rawHtml, 'property', 'og:url');
        const twCard = extractMeta(rawHtml, 'name', 'twitter:card');
        const twTitle = extractMeta(rawHtml, 'name', 'twitter:title');
        const twDesc = extractMeta(rawHtml, 'name', 'twitter:description');
        const twImage = extractMeta(rawHtml, 'name', 'twitter:image');

        assert.equal(ogType, 'article');
        assert.ok(ogTitle && ogDesc);
        assert.equal(rawHtml.includes('&quot;Regional&quot;') || i !== 0, true, 'HTML attributes must be escaped');
        assert.ok(ogImage && ogImage.startsWith('https://isezerano.online/og-blog/'));
        assert.equal(ogSecure, ogImage);
        assert.ok(ogImgType === 'image/jpeg' || ogImgType === 'image/png');
        assert.ok(Number(ogImgW) >= 1200 && Number(ogImgH) >= 630);
        assert.equal(ogUrl, `https://isezerano.online/blog/${post.slug}`);
        assert.equal(twCard, 'summary_large_image');
        assert.equal(twTitle, ogTitle);
        assert.equal(twDesc, ogDesc);
        assert.equal(twImage, ogImage);

        const imgPath = new URL(ogImage).pathname;
        const imgRes = await fetch(`${staticBase}${imgPath}`, {
          headers: { 'User-Agent': crawler.ua }
        });
        assert.equal(imgRes.status, 200);
        assert.match(imgRes.headers.get('content-type') || '', /^image\/(jpeg|png)$/i);
        const imgBuf = Buffer.from(await imgRes.arrayBuffer());
        assert.equal(imgBuf.equals(expectedBuffers[i]), true, `Article ${post.slug} image must match its own bytes`);

        if (crawler.name === 'Facebook') {
          assert.equal(seenOgImages.has(ogImage), false, 'Articles must never leak another article og:image');
          seenOgImages.add(ogImage);
        }
      }
    }

    // Also verify SSR express server has Anti-FOUC hydration script intact after tag stripping
    const ssrRes = await fetch(`${baseUrl}/blog/kigali-innovation-forum-opens`, {
      headers: {
        'User-Agent': 'WhatsApp/2.23.20.0',
        'X-Forwarded-Proto': 'https',
        'X-Forwarded-Host': 'isezerano.online'
      }
    });
    const ssrHtml = await ssrRes.text();
    assert.equal(ssrHtml.includes('isezerano_website_design'), true, 'Anti-FOUC script must remain intact after SEO injection');

    // Live Firestore pre-render check against 3 real published posts when network is available
    const livePosts = await fetchPublishedBlogPostsFromFirestore('isezerano-news', 8000).catch(() => []);
    if (livePosts.length >= 3) {
      const liveTempDist = fs.mkdtempSync(path.join(os.tmpdir(), 'isezerano-live-og-'));
      try {
        fs.writeFileSync(path.join(liveTempDist, 'index.html'), fs.readFileSync('index.html', 'utf8'), 'utf8');
        const res = await prerenderStaticBlogDist({
          distDir: liveTempDist,
          origin: 'https://isezerano.online',
          posts: livePosts,
          branding: null
        });
        assert.ok(res.prerenderedCount >= 3);
        const sampleThree = livePosts.slice(0, 3);
        const distinctLiveImages = new Set<string>();
        for (const p of sampleThree) {
          const html = fs.readFileSync(path.join(liveTempDist, 'blog', p.slug, 'index.html'), 'utf8');
          const ogImg = extractMeta(html, 'property', 'og:image');
          assert.ok(ogImg && ogImg.startsWith('https://isezerano.online/og-blog/'));
          distinctLiveImages.add(ogImg);
          const relFile = decodeURIComponent(new URL(ogImg).pathname).replace(/^\/+/, '');
          assert.equal(fs.existsSync(path.join(liveTempDist, relFile)), true);
        }
        assert.equal(distinctLiveImages.size, 3, 'Three real published articles must produce 3 distinct static images');
        console.log('✓ 3. Verified static prerender across 3 real live Firestore articles (including newest posts)');
      } finally {
        fs.rmSync(liveTempDist, { recursive: true, force: true });
      }
    }

    console.log('✓ 2. 3 distinct articles verified across Facebook, WhatsApp & Telegram crawlers with HTTP 200 images and zero cross-leakage');
  } finally {
    fs.rmSync(tempDistDir, { recursive: true, force: true });
    if (staticServer) {
      await new Promise<void>((resolve, reject) => staticServer!.close((err) => (err ? reject(err) : resolve())));
    }
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
}

async function testCanonicalDomainEnforcementAcrossShareCopySeoAndSsr(): Promise<void> {
  const samplePosts: BlogPost[] = [
    {
      id: 'post_barcelona',
      title: 'Barcelona Yatsinzwe Igitego n’Umunyarwanda',
      slug: 'barcelona-yatsinzwe-igitego-numunyarwanda',
      excerpt: 'Inkuru irambuye ku mukino wahuje Barcelona.',
      content: '<p>Paragraph one.</p>',
      thumbnailUrl: buildMinimalJpegDataUri(1200, 630, 0x41).dataUri,
      category: 'Culture & Sports',
      author: { name: 'Editor', role: 'Admin' },
      publishedAt: '2026-11-24T08:00:00Z',
      updatedAt: '2026-11-24T08:00:00Z',
      status: 'published'
    },
    {
      id: 'post_kigali',
      title: 'Kigali Innovation Forum Opens',
      slug: 'kigali-innovation-forum-opens',
      excerpt: 'Founders convene in Kigali.',
      content: '<p>Paragraph one.</p>',
      thumbnailUrl: 'https://cdn.example.org/kigali-forum.jpg',
      category: 'Technology',
      author: { name: 'Editor', role: 'Admin' },
      publishedAt: '2026-11-25T08:00:00Z',
      updatedAt: '2026-11-25T08:00:00Z',
      status: 'published'
    },
    {
      id: 'post_stem',
      title: 'Education Ministry Announces New STEM Labs',
      slug: 'education-ministry-stem-labs',
      excerpt: 'STEM equipment delivered nationwide.',
      content: '<p>Pure text update.</p>',
      thumbnailUrl: '',
      category: 'Education',
      author: { name: 'Editor', role: 'Admin' },
      publishedAt: '2026-11-26T08:00:00Z',
      updatedAt: '2026-11-26T08:00:00Z',
      status: 'published'
    }
  ];

  assert.equal(DEFAULT_CANONICAL_ORIGIN, 'https://isezerano.online');
  assert.equal(getCanonicalPublicOrigin(), 'https://isezerano.online');

  const pollutedOrigins = [
    'https://isezerano-news.firebaseapp.com',
    'https://isezerano-news.web.app',
    'https://ais-pre-preview-123.run.app',
    'http://localhost:3000'
  ];

  // 1. Unit checks across 3 articles & polluted origins
  for (const post of samplePosts) {
    const expectedUrl = `https://isezerano.online/blog/${post.slug}`;
    for (const badOrigin of pollutedOrigins) {
      assert.equal(getCanonicalArticleUrl(post.slug, badOrigin), expectedUrl);
      const links = buildArticleShareLinks(post, badOrigin);
      assert.equal(links.canonicalUrl, expectedUrl);
      assert.equal(decodeURIComponent(links.whatsappUrl).includes(expectedUrl), true);
      assert.equal(decodeURIComponent(links.facebookUrl).includes(expectedUrl), true);
      assert.equal(decodeURIComponent(links.telegramUrl).includes(expectedUrl), true);
      assert.equal(links.whatsappUrl.includes('firebaseapp.com') || links.whatsappUrl.includes('web.app'), false);
      assert.equal(links.facebookUrl.includes('firebaseapp.com') || links.facebookUrl.includes('web.app'), false);
      assert.equal(links.telegramUrl.includes('firebaseapp.com') || links.telegramUrl.includes('web.app'), false);
    }
  }

  // 2. Real React JSDOM UI rendering + copy button + share links under firebaseapp.com & web.app window.location
  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevNavigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const prevActEnv = (globalThis as any).IS_REACT_ACT_ENVIRONMENT;

  try {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

    for (const simulatedHostUrl of [
      'https://isezerano-news.firebaseapp.com/blog/barcelona-yatsinzwe-igitego-numunyarwanda',
      'https://isezerano-news.web.app/blog/barcelona-yatsinzwe-igitego-numunyarwanda'
    ]) {
      const dom = new JSDOM('<!doctype html><html><head></head><body><div id="app"></div></body></html>', {
        url: simulatedHostUrl
      });
      const copiedTexts: string[] = [];

      Object.defineProperty(dom.window.navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            copiedTexts.push(text);
          }
        }
      });

      (globalThis as any).window = dom.window;
      (globalThis as any).document = dom.window.document;
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: dom.window.navigator
      });

      assert.equal(getPublicShareOrigin(), 'https://isezerano.online');

      for (const post of samplePosts) {
        const expectedUrl = `https://isezerano.online/blog/${post.slug}`;

        // Verify runtime SEO tags under simulated firebaseapp.com / web.app window.location
        updateBlogPostSeo(post);
        const canonicalEl = dom.window.document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
        const ogUrlEl = dom.window.document.querySelector('meta[property="og:url"]') as HTMLMetaElement | null;
        const ogImageEl = dom.window.document.querySelector('meta[property="og:image"]') as HTMLMetaElement | null;
        const jsonLdEl = dom.window.document.getElementById('blog-post-schema-jsonld');

        assert.equal(canonicalEl?.getAttribute('href'), expectedUrl);
        assert.equal(ogUrlEl?.getAttribute('content'), expectedUrl);
        if (post.thumbnailUrl) {
          assert.ok(ogImageEl?.getAttribute('content')?.startsWith('https://isezerano.online/og-blog/'));
          assert.equal(ogImageEl?.getAttribute('content')?.includes('firebaseapp.com'), false);
          assert.equal(ogImageEl?.getAttribute('content')?.includes('web.app'), false);
          assert.equal(ogImageEl?.getAttribute('content')?.includes('og-default.jpg'), false);
        } else {
          const expectedNeutralHash = computeSocialOgHash8(
            new TextEncoder().encode(buildArticleOgDisplayUrl(post, 'https://isezerano.online'))
          );
          assert.equal(
            ogImageEl?.getAttribute('content'),
            `https://isezerano.online/og-blog/${post.slug}-${expectedNeutralHash}.png`,
            'Image-free article must use a per-article URL-stamped neutral PNG card rather than generic banner'
          );
        }
        assert.ok(jsonLdEl?.textContent?.includes(expectedUrl));

        // Render ArticleShareButton, open menu, inspect social links & click Copy article link
        const mountNode = dom.window.document.createElement('div');
        dom.window.document.body.appendChild(mountNode);
        const root = createRoot(mountNode);

        await act(async () => {
          root.render(React.createElement(ArticleShareButton, { post, variant: 'button' }));
        });

        const toggleBtn = mountNode.querySelector(`button[aria-label="Share ${post.title}"]`) as HTMLButtonElement | null;
        assert.ok(toggleBtn, `Share button must render for ${post.slug}`);

        await act(async () => {
          toggleBtn.click();
        });

        const menuLinks = Array.from(mountNode.querySelectorAll('a[role="menuitem"]')) as HTMLAnchorElement[];
        assert.equal(menuLinks.length, 3);
        for (const a of menuLinks) {
          const decoded = decodeURIComponent(a.href);
          assert.equal(decoded.includes(expectedUrl), true, `Share link must target ${expectedUrl}`);
          assert.equal(a.href.includes('firebaseapp.com') || a.href.includes('web.app'), false);
        }

        const buttons = Array.from(mountNode.querySelectorAll('button[role="menuitem"]')) as HTMLButtonElement[];
        const copyBtn = buttons.find((b) => b.textContent?.includes('Copy article link'));
        assert.ok(copyBtn, 'Copy article link button must exist');

        const beforeCopyCount = copiedTexts.length;
        await act(async () => {
          copyBtn.click();
        });
        assert.equal(copiedTexts.length, beforeCopyCount + 1);
        assert.equal(copiedTexts[copiedTexts.length - 1], expectedUrl);

        await act(async () => {
          root.unmount();
        });
        mountNode.remove();
      }

      // Also check homepage SEO canonical under simulated firebaseapp.com
      updateWebsiteBrandingSeo(undefined);
      const homeCanonical = dom.window.document.querySelector('link[rel="canonical"]')?.getAttribute('href');
      const homeOgUrl = dom.window.document.querySelector('meta[property="og:url"]')?.getAttribute('content');
      assert.equal(homeCanonical, 'https://isezerano.online/');
      assert.equal(homeOgUrl, 'https://isezerano.online/');

      dom.window.close();
    }
  } finally {
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    if (prevNavigatorDescriptor) {
      Object.defineProperty(globalThis, 'navigator', prevNavigatorDescriptor);
    } else {
      delete (globalThis as any).navigator;
    }
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = prevActEnv;
  }

  // 3. SSR Express server check when accessed with firebaseapp.com / web.app forwarded host headers
  const app = createServerApp({
    isProd: false,
    providers: {
      fetchPosts: async () => samplePosts,
      fetchBranding: async () => null
    }
  });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    for (const forwardedHost of ['isezerano-news.firebaseapp.com', 'isezerano-news.web.app', 'ais-pre-x.run.app']) {
      for (const post of samplePosts) {
        const res = await fetch(`${baseUrl}/blog/${post.slug}`, {
          headers: {
            'User-Agent': 'WhatsApp/2.23.20.0',
            'X-Forwarded-Proto': 'https',
            'X-Forwarded-Host': forwardedHost
          }
        });
        assert.equal(res.status, 200);
        const html = await res.text();
        assert.equal(extractMeta(html, 'property', 'og:url'), `https://isezerano.online/blog/${post.slug}`);
        assert.equal(
          html.includes(`<link rel="canonical" href="https://isezerano.online/blog/${post.slug}" />`),
          true
        );
        assert.equal(html.includes(forwardedHost), false, `SSR HTML must never leak ${forwardedHost}`);
      }
    }
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }

  // 4. Redirect helper safety checks (redirect firebaseapp.com / web.app, preserve /__/auth/* & Firebase config)
  assert.equal(
    resolveCanonicalDomainRedirectUrl({
      hostname: 'isezerano-news.firebaseapp.com',
      pathname: '/blog/barcelona-yatsinzwe-igitego-numunyarwanda',
      search: '?ref=wa',
      hash: '#article-comments'
    }),
    'https://isezerano.online/blog/barcelona-yatsinzwe-igitego-numunyarwanda?ref=wa#article-comments'
  );
  assert.equal(
    resolveCanonicalDomainRedirectUrl({
      hostname: 'isezerano-news.web.app',
      pathname: '/blog/kigali-innovation-forum-opens',
      search: '',
      hash: ''
    }),
    'https://isezerano.online/blog/kigali-innovation-forum-opens'
  );
  assert.equal(
    resolveCanonicalDomainRedirectUrl({
      hostname: 'isezerano-news.firebaseapp.com',
      pathname: '/__/auth/handler',
      search: '?apiKey=abc',
      hash: ''
    }),
    null,
    'Firebase Auth /__/auth/handler MUST NOT be redirected'
  );
  assert.equal(
    resolveCanonicalDomainRedirectUrl({
      hostname: 'isezerano.online',
      pathname: '/blog/barcelona-yatsinzwe-igitego-numunyarwanda',
      search: '',
      hash: ''
    }),
    null
  );
  assert.equal(
    resolveCanonicalDomainRedirectUrl({
      hostname: 'localhost',
      pathname: '/',
      search: '',
      hash: ''
    }),
    null
  );

  // Confirm Firebase Auth config in src/config/firebase.ts was preserved
  const firebaseConfigSrc = fs.readFileSync(path.resolve('src/config/firebase.ts'), 'utf8');
  assert.equal(firebaseConfigSrc.includes("authDomain: 'isezerano-news.firebaseapp.com'"), true);

  console.log('✓ 4. https://isezerano.online URL enforcement verified across Copy Link, Share menu, SEO tags, SSR & safe host redirects for 3 articles');
}

async function testBrandingIsolationAndArticleSafety(): Promise<void> {
  // 1. Public directory must never ship any generic OG branding banner image
  const publicFiles = fs.readdirSync(path.resolve('public'));
  for (const name of ['og-default.jpg', 'og-isezerano-online.jpg', 'isezerano-online-logo.jpg']) {
    assert.equal(publicFiles.includes(name), false, `public/${name} must not exist`);
  }

  // 2. Server-side & client-side generic branding filters reject unwanted branding assets & siteLogoUrl
  const blockedUrls = [
    'https://isezerano.online/og-default.jpg',
    'https://isezerano.online/og-isezerano-online.jpg',
    'https://isezerano.online/isezerano-online-logo.jpg',
    '/og-isezerano-online.jpg',
    '/og-default.jpg'
  ];
  const siteLogoBannerUrl = 'https://isezerano.online/assets/homepage-brand-card.jpg';

  for (const badUrl of blockedUrls) {
    assert.equal(isGenericBrandingImageUrl(badUrl), true, `Client filter must block ${badUrl}`);
    assert.equal(isGenericBrandingAssetUrl(badUrl), true, `Server filter must block ${badUrl}`);
  }
  assert.equal(isGenericBrandingImageUrl(siteLogoBannerUrl, [siteLogoBannerUrl]), true);
  assert.equal(isGenericBrandingAssetUrl(siteLogoBannerUrl, [siteLogoBannerUrl]), true);

  // Article A whose cover wrongly points to og-isezerano-online.jpg but body has a real photo -> uses real photo
  const realPhoto = buildMinimalJpegDataUri(1200, 630, 0x5a);
  const articleWithPollutedCoverButRealBody: BlogPost = {
    id: 'art_polluted_cover',
    title: 'Real Photo Overrides Generic Banner',
    slug: 'real-photo-overrides-generic-banner',
    excerpt: 'Article should prefer its real image over generic banner.',
    content: `<p>First text.</p><img src="https://isezerano.online/og-isezerano-online.jpg" alt="banner" /><img src="${realPhoto.dataUri}" alt="Actual News Photo" />`,
    thumbnailUrl: 'https://isezerano.online/og-isezerano-online.jpg',
    category: 'National',
    author: { name: 'Editor', role: 'Admin' },
    publishedAt: '2026-11-26T08:00:00Z',
    updatedAt: '2026-11-26T08:00:00Z',
    status: 'published'
  };
  const resolvedSource = resolvePostThumbnailSource(articleWithPollutedCoverButRealBody);
  assert.equal(resolvedSource, realPhoto.dataUri);
  const templateHtml = fs.readFileSync(path.resolve('index.html'), 'utf8');
  const renderedRealHtml = renderBlogArticleHtml(
    templateHtml,
    articleWithPollutedCoverButRealBody,
    'https://isezerano.online',
    null
  );
  const renderedOgImg = extractMeta(renderedRealHtml, 'property', 'og:image');
  assert.ok(renderedOgImg && renderedOgImg.startsWith('https://isezerano.online/og-blog/real-photo-overrides-generic-banner-'));
  assert.equal(renderedRealHtml.includes('og-isezerano-online.jpg'), false);

  // Article B whose ONLY image is a generic branding image or SVG -> must use deliberate neutral fallback PNG, never generic banner
  const articleWithOnlyGenericCover: BlogPost = {
    id: 'art_only_generic',
    title: 'Breaking Update Without Photo',
    slug: 'breaking-update-without-photo',
    excerpt: 'Text-only breaking update.',
    content: '<p>Text-only article body.</p>',
    thumbnailUrl: 'https://isezerano.online/og-isezerano-online.jpg',
    thumbnailIsCustomOverride: true,
    category: 'National',
    author: { name: 'Editor', role: 'Admin' },
    publishedAt: '2026-11-26T09:00:00Z',
    updatedAt: '2026-11-26T09:00:00Z',
    status: 'published'
  };
  assert.equal(resolvePostThumbnailSource(articleWithOnlyGenericCover), '');
  const renderedCleanHtml = renderBlogArticleHtml(
    templateHtml,
    articleWithOnlyGenericCover,
    'https://isezerano.online',
    null
  );
  const expectedOnlyGenericNeutralUrl = `https://isezerano.online/og-blog/breaking-update-without-photo-${computeSocialOgHash8(
    new TextEncoder().encode('isezerano.online/blog/breaking-update-without-photo')
  )}.png`;
  assert.equal(
    extractMeta(renderedCleanHtml, 'property', 'og:image'),
    expectedOnlyGenericNeutralUrl
  );
  assert.equal(
    extractMeta(renderedCleanHtml, 'property', 'og:image:secure_url'),
    expectedOnlyGenericNeutralUrl
  );
  assert.equal(
    extractMeta(renderedCleanHtml, 'name', 'twitter:image'),
    expectedOnlyGenericNeutralUrl
  );

  // 3. Homepage MAY use its valid HTTPS branding image, while Blog index / articles MUST NEVER inherit it
  const homeHtmlWithBrandImg = renderWebsiteDefaultHtml(
    templateHtml,
    'https://isezerano.online',
    null,
    '/',
    undefined,
    siteLogoBannerUrl
  );
  assert.equal(extractMeta(homeHtmlWithBrandImg, 'property', 'og:image'), siteLogoBannerUrl);

  const blogIdxHtmlWithBrandImgAttempt = renderWebsiteDefaultHtml(
    templateHtml,
    'https://isezerano.online',
    null,
    '/blog',
    'News & Editorial Articles',
    siteLogoBannerUrl
  );
  assert.equal(extractMeta(blogIdxHtmlWithBrandImgAttempt, 'property', 'og:image'), null);

  // 4. Client JSDOM test: switching from Homepage (with branding image + duplicate meta tags) -> Image-free article
  // and Article whose thumbnail matches registered siteLogoBannerUrl
  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const dom = new JSDOM(
    '<!doctype html><html><head>' +
      '<meta property="og:image" content="https://isezerano.online/stale-dup-1.jpg" />' +
      '<meta property="og:image" content="https://isezerano.online/stale-dup-2.jpg" />' +
      '<meta name="twitter:image" content="https://isezerano.online/stale-dup-tw.jpg" />' +
      '</head><body></body></html>',
    { url: 'https://isezerano.online/' }
  );
  (globalThis as any).window = dom.window;
  (globalThis as any).document = dom.window.document;

  try {
    setRegisteredWebsiteLogoUrl(siteLogoBannerUrl);

    // Homepage applies siteLogoBannerUrl cleanly and removes duplicate tags
    updateWebsiteBrandingSeo(undefined, undefined, siteLogoBannerUrl);
    assert.equal(dom.window.document.querySelectorAll('meta[property="og:image"]').length, 1);
    assert.equal(
      dom.window.document.querySelector('meta[property="og:image"]')?.getAttribute('content'),
      siteLogoBannerUrl
    );

    // Navigating to an article with NO image (or whose thumbnail equals siteLogoBannerUrl) switches to neutral fallback PNG, never siteLogoBannerUrl
    const imageFreeOrSiteLogoArticle: BlogPost = {
      id: 'art_site_logo',
      title: 'Article Must Not Inherit Site Logo',
      slug: 'article-must-not-inherit-site-logo',
      excerpt: 'No custom article photo.',
      content: '<p>Text only.</p>',
      thumbnailUrl: siteLogoBannerUrl,
      category: 'National',
      author: { name: 'Editor', role: 'Admin' },
      publishedAt: '2026-11-26T10:00:00Z',
      updatedAt: '2026-11-26T10:00:00Z',
      status: 'published'
    };
    updateBlogPostSeo(imageFreeOrSiteLogoArticle);
    const expectedSiteLogoNeutralUrl = `https://isezerano.online/og-blog/article-must-not-inherit-site-logo-${computeSocialOgHash8(
      new TextEncoder().encode('isezerano.online/blog/article-must-not-inherit-site-logo')
    )}.png`;
    assert.equal(dom.window.document.querySelectorAll('meta[property="og:image"]').length, 1);
    assert.equal(
      dom.window.document.querySelector('meta[property="og:image"]')?.getAttribute('content'),
      expectedSiteLogoNeutralUrl
    );
    assert.equal(
      dom.window.document.querySelector('meta[name="twitter:image"]')?.getAttribute('content'),
      expectedSiteLogoNeutralUrl
    );

    // Navigating to an article with an SVG image also falls back to per-article URL-stamped neutral PNG, never SVG
    updateBlogPostSeo({
      ...imageFreeOrSiteLogoArticle,
      id: 'art_svg',
      slug: 'art-svg',
      thumbnailUrl: 'https://isezerano.online/icon.svg'
    });
    const expectedSvgNeutralUrl = `https://isezerano.online/og-blog/art-svg-${computeSocialOgHash8(
      new TextEncoder().encode('isezerano.online/blog/art-svg')
    )}.png`;
    assert.equal(dom.window.document.querySelectorAll('meta[property="og:image"]').length, 1);
    assert.equal(
      dom.window.document.querySelector('meta[property="og:image"]')?.getAttribute('content'),
      expectedSvgNeutralUrl
    );

    // Navigating to an article with a real HTTPS photo routes it through its own /og-blog/<slug>-<hash8>.jpg 1200x630 URL-stamped card
    updateBlogPostSeo({
      ...imageFreeOrSiteLogoArticle,
      id: 'art_real',
      slug: 'art-real',
      thumbnailUrl: 'https://cdn.example.org/real-news-photo.jpg'
    });
    const expectedRealHttpsOgUrl = `https://isezerano.online/og-blog/art-real-${computeSocialOgHash8(
      new TextEncoder().encode('https://cdn.example.org/real-news-photo.jpg')
    )}.jpg`;
    assert.equal(dom.window.document.querySelectorAll('meta[property="og:image"]').length, 1);
    assert.equal(
      dom.window.document.querySelector('meta[property="og:image"]')?.getAttribute('content'),
      expectedRealHttpsOgUrl
    );
  } finally {
    setRegisteredWebsiteLogoUrl('');
    dom.window.close();
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
  }

  // 5. Verify BlogView loading-race guard prevents overwriting prerendered article tags while isLoading === true
  // and missing articles use updateMissingArticleSeo instead of resetDefaultSeo
  const blogViewSrc = fs.readFileSync(path.resolve('src/views/BlogView.tsx'), 'utf8');
  assert.match(
    blogViewSrc,
    /else\s+if\s*\(\s*!activeSlug\s*\)\s*\{\s*resetDefaultSeo\(branding\);\s*\}\s*else\s+if\s*\(\s*!isLoading\s*\)\s*\{\s*updateMissingArticleSeo\(activeSlug,\s*branding\);/m,
    'BlogView must guard resetDefaultSeo and isolate missing article URLs from homepage metadata'
  );

  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.match(
    appSrc,
    /currentPage === 'home' \? logoUrl : undefined/,
    'App.tsx must isolate homepage logoUrl from non-homepage SEO'
  );

  console.log('✓ 5. Generic branding elimination, homepage vs article isolation, duplicate meta cleanup & BlogView loading guard verified');
}

async function testGlobalSeoReliabilityAndProtection(): Promise<void> {
  const olderJpg = buildMinimalJpegDataUri(1200, 630, 0x19);
  const newJpg = buildMinimalJpegDataUri(1280, 720, 0x2a);
  const updatedNewJpg = buildMinimalJpegDataUri(1280, 720, 0x3b);
  const realSiteLogo = buildMinimalJpegDataUri(512, 512, 0x4c);

  const olderPost: BlogPost & { _docId?: string } = {
    id: 'old_post_101',
    _docId: 'doc_old_101',
    title: 'Older Archive Report: Rural Schools Expand Libraries',
    slug: 'older-archive-report-libraries',
    excerpt: DEFAULT_SEO_DESCRIPTION, // accidentally polluted with generic homepage description
    content: `<p>Detailed archive reporting on library access.</p><img src="${olderJpg.dataUri}" alt="Library" />`,
    thumbnailUrl: olderJpg.dataUri,
    category: 'Education',
    author: { name: 'Editor', role: 'Admin' },
    publishedAt: '2025-05-10T08:00:00Z',
    updatedAt: '2025-05-10T08:00:00Z',
    status: 'Published' as any // legacy mixed-case status
  };

  const newerPost: BlogPost & { _docId?: string } = {
    id: 'new_post_202',
    _docId: 'doc_new_202',
    title: 'Breaking Update: Kigali Digital Bus Cards Launch',
    slug: 'breaking-kigali-digital-bus-cards',
    excerpt: 'Commuters begin using contactless cards citywide.',
    content: `<p>Commuters tap contactless cards across Kigali buses.</p><img src="blob:https://isezerano.online/temp-blob-id" alt="Temp"/><img src="${newJpg.dataUri}" alt="Bus Card" />`,
    thumbnailUrl: 'blob:https://isezerano.online/temp-blob-id',
    category: 'National',
    author: { name: 'Editor', role: 'Admin' },
    publishedAt: '2026-11-26T16:00:00Z',
    updatedAt: '2026-11-26T16:00:00Z',
    status: 'published'
  };

  const missingImagePost: BlogPost = {
    id: 'missing_img_303',
    title: 'Public Advisory Without Image',
    slug: 'public-advisory-without-image',
    excerpt: 'Official advisory regarding weekend schedule.',
    content: '<p>Schedule notice with zero images.</p><img src="data:image/svg+xml;base64,PHN2Zy8+" alt="svg"/>',
    thumbnailUrl: 'https://isezerano.online/og-blog/site-logo-12345678.jpg',
    category: 'Announcements',
    author: { name: 'Editor', role: 'Admin' },
    publishedAt: '2026-11-26T15:00:00Z',
    status: 'published'
  };

  const draftPost: BlogPost = {
    id: 'draft_404',
    title: 'Unpublished Draft Story',
    slug: 'unpublished-draft-story',
    excerpt: 'Should never be indexed or returned.',
    content: '<p>Draft body.</p>',
    thumbnailUrl: olderJpg.dataUri,
    category: 'National',
    author: { name: 'Editor', role: 'Admin' },
    publishedAt: '',
    status: 'draft'
  };

  const allPosts = [olderPost, newerPost, missingImagePost, draftPost];

  // 1. Slug, ID, _docId, trailing slash, .html, mixed-case, and malformed URL decoding checks
  assert.equal(parseBlogRoute('/blog/older-archive-report-libraries/').slugOrId, 'older-archive-report-libraries');
  assert.equal(parseBlogRoute('/blog/older-archive-report-libraries.html').slugOrId, 'older-archive-report-libraries');
  assert.equal(parseBlogRoute('/blog/100%-safe-article').isBlogArticle, true);
  assert.equal(parseBlogRoute('/blog/100%-safe-article').slugOrId, '100%-safe-article');

  assert.equal(findPublishedPostBySlugOrId(allPosts, 'older-archive-report-libraries')?.id, 'old_post_101');
  assert.equal(findPublishedPostBySlugOrId(allPosts, 'OLDER-ARCHIVE-REPORT-LIBRARIES.html')?.id, 'old_post_101');
  assert.equal(findPublishedPostBySlugOrId(allPosts, 'old_post_101')?.id, 'old_post_101');
  assert.equal(findPublishedPostBySlugOrId(allPosts, 'doc_old_101')?.id, 'old_post_101');
  assert.equal(findPublishedPostBySlugOrId(allPosts, 'unpublished-draft-story'), null);

  // 2. Older post with accidentally polluted homepage description uses real article body text instead
  const templateHtml = fs.readFileSync(path.resolve('index.html'), 'utf8');
  const olderHtml = renderBlogArticleHtml(templateHtml, olderPost, 'https://isezerano.online', {
    platformTitle: 'ISEZERANO',
    websiteDescription: DEFAULT_SEO_DESCRIPTION
  });
  assert.equal(extractMeta(olderHtml, 'property', 'og:description')?.includes('Detailed archive reporting on library access.'), true);
  assert.equal(extractMeta(olderHtml, 'property', 'og:description')?.includes('Independent digital news, breaking updates'), false);

  // 3. Homepage preserves real logo branding (data:image/jpeg -> /og-blog/site-logo-<hash>.jpg) while articles never inherit it
  const homepageResolved = resolveHomepageSocialImageUrl(realSiteLogo.dataUri, 'https://isezerano.online');
  assert.ok(homepageResolved.publicUrl.startsWith('https://isezerano.online/og-blog/site-logo-'));
  assert.equal(isGenericBrandingImageUrl(homepageResolved.publicUrl), true);
  assert.equal(isGenericBrandingAssetUrl(homepageResolved.publicUrl), true);

  const missingImgHtml = renderBlogArticleHtml(templateHtml, missingImagePost, 'https://isezerano.online', null);
  const expectedMissingNeutralUrl = `https://isezerano.online/og-blog/public-advisory-without-image-${computeSocialOgHash8(
    new TextEncoder().encode('isezerano.online/blog/public-advisory-without-image')
  )}.png`;
  assert.equal(
    extractMeta(missingImgHtml, 'property', 'og:image'),
    expectedMissingNeutralUrl
  );
  assert.equal(
    extractMeta(missingImgHtml, 'name', 'twitter:image'),
    expectedMissingNeutralUrl
  );

  // 4. Static prerender includes old + new + site-logo, writes slug + id + _docId HTML, and refreshes on update
  const tempDist = fs.mkdtempSync(path.join(os.tmpdir(), 'isezerano-global-seo-'));
  try {
    fs.writeFileSync(path.join(tempDist, 'index.html'), templateHtml, 'utf8');
    // Plant unwanted stale og-default.jpg inside tempDist to prove build purges it
    fs.writeFileSync(path.join(tempDist, 'og-default.jpg'), 'stale');

    const res1 = await prerenderStaticBlogDist({
      distDir: tempDist,
      origin: 'https://isezerano.online',
      posts: allPosts,
      branding: { platformTitle: 'ISEZERANO' },
      homepageLogoUrl: realSiteLogo.dataUri
    });

    assert.equal(res1.prerenderedCount, 3);
    assert.equal(fs.existsSync(path.join(tempDist, 'og-default.jpg')), false);

    // Homepage keeps its real site-logo og:image & twitter:image
    const builtHome = fs.readFileSync(path.join(tempDist, 'index.html'), 'utf8');
    assert.equal(extractMeta(builtHome, 'property', 'og:image'), homepageResolved.publicUrl);
    assert.equal(extractMeta(builtHome, 'name', 'twitter:image'), homepageResolved.publicUrl);
    assert.equal(
      fs.existsSync(path.join(tempDist, 'og-blog', homepageResolved.fileName!)),
      true,
      'Homepage real site logo file must exist in dist/og-blog/'
    );

    // Old article accessible by slug, id, and _docId; blob: URL skipped cleanly in new post
    assert.equal(fs.existsSync(path.join(tempDist, 'blog', 'older-archive-report-libraries', 'index.html')), true);
    assert.equal(fs.existsSync(path.join(tempDist, 'blog', 'old_post_101', 'index.html')), true);
    assert.equal(fs.existsSync(path.join(tempDist, 'blog', 'doc_old_101', 'index.html')), true);

    const newHtml1 = fs.readFileSync(
      path.join(tempDist, 'blog', 'breaking-kigali-digital-bus-cards', 'index.html'),
      'utf8'
    );
    const ogImg1 = extractMeta(newHtml1, 'property', 'og:image');
    assert.ok(ogImg1 && !ogImg1.includes('blob:') && ogImg1.startsWith('https://isezerano.online/og-blog/'));

    // Subsequent deployment after updating new post image deletes old image and generates fresh hash
    const updatedPosts = allPosts.map((p) =>
      p.id === 'new_post_202'
        ? { ...p, content: `<p>Updated photo.</p><img src="${updatedNewJpg.dataUri}" alt="Updated"/>`, updatedAt: '2026-11-26T17:00:00Z' }
        : p
    );
    await prerenderStaticBlogDist({
      distDir: tempDist,
      origin: 'https://isezerano.online',
      posts: updatedPosts,
      branding: { platformTitle: 'ISEZERANO' },
      homepageLogoUrl: realSiteLogo.dataUri
    });

    const newHtml2 = fs.readFileSync(
      path.join(tempDist, 'blog', 'breaking-kigali-digital-bus-cards', 'index.html'),
      'utf8'
    );
    const ogImg2 = extractMeta(newHtml2, 'property', 'og:image');
    assert.ok(ogImg2 && ogImg2 !== ogImg1);
    const oldFileRel = decodeURIComponent(new URL(ogImg1).pathname).replace(/^\/+/, '');
    assert.equal(fs.existsSync(path.join(tempDist, oldFileRel)), false, 'Old image asset must be purged on rebuild');
  } finally {
    fs.rmSync(tempDist, { recursive: true, force: true });
  }

  // 5. Missing/unresolved article URL NEVER silently gets homepage metadata (SSR + client)
  const missingSsrHtml = renderMissingArticleHtml(templateHtml, 'https://isezerano.online', 'non-existent-slug', {
    platformTitle: 'ISEZERANO'
  });
  assert.equal(extractMeta(missingSsrHtml, 'property', 'og:type'), 'article');
  assert.equal(extractMeta(missingSsrHtml, 'property', 'og:url'), 'https://isezerano.online/blog/non-existent-slug');
  assert.equal(extractMeta(missingSsrHtml, 'name', 'robots'), 'noindex, nofollow');
  assert.equal(extractMeta(missingSsrHtml, 'property', 'og:image'), null);
  assert.equal(missingSsrHtml.includes('Independent digital news, breaking updates'), false);

  const serverApp = createServerApp({
    isProd: false,
    providers: {
      fetchPosts: async () => allPosts.filter((p) => String(p.status).toLowerCase() === 'published'),
      fetchBranding: async () => ({ platformTitle: 'ISEZERANO' })
    }
  });
  const srv = http.createServer(serverApp);
  await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const srvBase = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  try {
    const missingHttpRes = await fetch(`${srvBase}/blog/does-not-exist-anywhere`, {
      headers: { 'User-Agent': 'WhatsApp/2.23.20.0' }
    });
    const missingHttpHtml = await missingHttpRes.text();
    assert.equal(extractMeta(missingHttpHtml, 'property', 'og:url'), 'https://isezerano.online/blog/does-not-exist-anywhere');
    assert.equal(extractMeta(missingHttpHtml, 'property', 'og:type'), 'article');
    assert.equal(extractMeta(missingHttpHtml, 'property', 'og:image'), null);
    assert.equal(missingHttpHtml.includes('"@type": "WebSite"'), false);
  } finally {
    await new Promise<void>((resolve, reject) => srv.close((err) => (err ? reject(err) : resolve())));
  }

  // 6. Client-side generic description guard + missing article SEO + data-URI homepage logo resolution
  const dom2 = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
    url: 'https://isezerano.online/'
  });
  const prevW = (globalThis as any).window;
  const prevD = (globalThis as any).document;
  (globalThis as any).window = dom2.window;
  (globalThis as any).document = dom2.window.document;
  try {
    updateWebsiteBrandingSeo({ platformTitle: 'ISEZERANO' }, undefined, realSiteLogo.dataUri);
    assert.equal(
      dom2.window.document.querySelector('meta[property="og:image"]')?.getAttribute('content'),
      homepageResolved.publicUrl
    );
    updateBlogPostSeo(olderPost, { platformTitle: 'ISEZERANO' });
    assert.equal(
      dom2.window.document.querySelector('meta[property="og:description"]')?.getAttribute('content')?.includes('Detailed archive reporting'),
      true
    );
    updateMissingArticleSeo('missing-slug-client', { platformTitle: 'ISEZERANO' });
    assert.equal(
      dom2.window.document.querySelector('meta[property="og:url"]')?.getAttribute('content'),
      'https://isezerano.online/blog/missing-slug-client'
    );
    assert.equal(dom2.window.document.querySelector('meta[property="og:image"]'), null);
  } finally {
    dom2.window.close();
    (globalThis as any).window = prevW;
    (globalThis as any).document = prevD;
  }

  // 7. Pagination resilience check: failed Firestore fetch must never crash or poison posts cache
  clearOgMetaCache();
  const realFetch = globalThis.fetch;
  try {
    let callCount = 0;
    globalThis.fetch = (async () => {
      callCount++;
      return new Response('Service Unavailable', { status: 503 });
    }) as typeof fetch;
    const failedPosts = await fetchPublishedBlogPostsFromFirestore('isezerano-news', 1000);
    assert.deepEqual(failedPosts, []);
    assert.ok(callCount >= 1);
  } finally {
    globalThis.fetch = realFetch;
    clearOgMetaCache();
  }

  console.log('✓ 6. Global SEO protection: old/new/missing/draft posts, slug/ID/docId lookup, cache resilience & homepage real logo verified');
}

async function testGenericArticleDescriptionAndImagePermanentRemoval(): Promise<void> {
  const realSiteLogo = buildMinimalJpegDataUri(400, 400, 0x6b);
  const genuinePhoto = buildMinimalJpegDataUri(1200, 630, 0x7c);
  const templateHtml = fs.readFileSync(path.resolve('index.html'), 'utf8');

  const unprefixedGenericDesc = 'Independent digital news, breaking updates, features and community information';
  assert.equal(isGenericWebsiteDescriptionText(unprefixedGenericDesc), true);
  assert.equal(isGenericWebsiteDescriptionText(DEFAULT_SEO_DESCRIPTION), true);
  assert.equal(isGenericWebsiteDescriptionText('Real reporting on Kigali transit.'), false);

  // 1. Article cards & thumbnails reject unprefixed generic description and generic branding images/site logo
  setDisallowedArticleBrandingUrls([realSiteLogo.dataUri]);
  setDisallowedArticleSiteDescriptions([DEFAULT_SEO_DESCRIPTION]);
  try {
    const pollutedEmptyArticle: BlogPost = {
      id: 'art_polluted_empty',
      title: 'Empty Content Polluted Excerpt Story',
      slug: 'empty-content-polluted-excerpt-story',
      excerpt: unprefixedGenericDesc,
      content: '',
      thumbnailUrl: realSiteLogo.dataUri,
      category: 'National',
      author: { name: 'Editor', role: 'Admin' },
      publishedAt: '2026-11-26T12:00:00Z',
      status: 'published'
    };

    assert.equal(getArticleCardExcerpt(pollutedEmptyArticle, 160), '');
    assert.equal(getSingleArticleThumbnailUrl(pollutedEmptyArticle), '');

    const pollutedWithRealContent: BlogPost = {
      ...pollutedEmptyArticle,
      id: 'art_polluted_with_real_body',
      slug: 'polluted-with-real-body',
      content: `<p>Actual breaking news paragraph written for this story.</p><img src="${genuinePhoto.dataUri}" alt="News Photo" />`
    };
    assert.equal(
      getArticleCardExcerpt(pollutedWithRealContent, 160),
      'Actual breaking news paragraph written for this story.'
    );
    assert.equal(getSingleArticleThumbnailUrl(pollutedWithRealContent), genuinePhoto.dataUri);
  } finally {
    setDisallowedArticleBrandingUrls([]);
    setDisallowedArticleSiteDescriptions([]);
  }

  // 2. SSR renderBlogArticleHtml omits description/og:description/twitter:description/og:image/twitter:image when empty/generic
  const emptyDescNoImgPost: BlogPost = {
    id: 'art_no_desc_no_img',
    title: 'Headline Only Notice',
    slug: 'headline-only-notice',
    excerpt: unprefixedGenericDesc,
    content: '',
    thumbnailUrl: realSiteLogo.dataUri,
    category: 'Announcements',
    author: { name: 'Editor', role: 'Admin' },
    publishedAt: '2026-11-26T13:00:00Z',
    status: 'published'
  };
  const cleanEmptyHtml = renderBlogArticleHtml(templateHtml, emptyDescNoImgPost, 'https://isezerano.online', null, {
    disallowedUrls: [realSiteLogo.dataUri]
  });
  const expectedEmptyNeutralUrl = `https://isezerano.online/og-blog/headline-only-notice-${computeSocialOgHash8(
    new TextEncoder().encode('isezerano.online/blog/headline-only-notice')
  )}.png`;
  assert.equal(extractMeta(cleanEmptyHtml, 'name', 'description'), null);
  assert.equal(extractMeta(cleanEmptyHtml, 'property', 'og:description'), null);
  assert.equal(extractMeta(cleanEmptyHtml, 'name', 'twitter:description'), null);
  assert.equal(
    extractMeta(cleanEmptyHtml, 'property', 'og:image'),
    expectedEmptyNeutralUrl
  );
  assert.equal(
    extractMeta(cleanEmptyHtml, 'name', 'twitter:image'),
    expectedEmptyNeutralUrl
  );
  assert.equal(cleanEmptyHtml.includes('Independent digital news'), false);
  assert.equal(cleanEmptyHtml.includes('site-logo-'), false);

  // 3. Client updateBlogPostSeo removes stale/duplicate generic description & replaces stale image with per-article URL-stamped neutral card
  const dom = new JSDOM(
    '<!doctype html><html><head>' +
      `<meta name="description" content="${unprefixedGenericDesc}" />` +
      `<meta property="og:description" content="${DEFAULT_SEO_DESCRIPTION}" />` +
      `<meta name="twitter:description" content="${unprefixedGenericDesc}" />` +
      '<meta property="og:image" content="https://isezerano.online/og-blog/site-logo-f0744544.jpg" />' +
      '<meta name="twitter:image" content="https://isezerano.online/og-default.jpg" />' +
      '</head><body></body></html>',
    { url: 'https://isezerano.online/blog/headline-only-notice' }
  );
  const prevWin = (globalThis as any).window;
  const prevDoc = (globalThis as any).document;
  (globalThis as any).window = dom.window;
  (globalThis as any).document = dom.window.document;
  try {
    setRegisteredWebsiteLogoUrl(realSiteLogo.dataUri);
    updateBlogPostSeo(emptyDescNoImgPost, { platformTitle: 'ISEZERANO' });
    assert.equal(dom.window.document.querySelectorAll('meta[name="description"]').length, 0);
    assert.equal(dom.window.document.querySelectorAll('meta[property="og:description"]').length, 0);
    assert.equal(dom.window.document.querySelectorAll('meta[name="twitter:description"]').length, 0);
    assert.equal(dom.window.document.querySelectorAll('meta[property="og:image"]').length, 1);
    assert.equal(
      dom.window.document.querySelector('meta[property="og:image"]')?.getAttribute('content'),
      expectedEmptyNeutralUrl
    );
    assert.equal(
      dom.window.document.querySelector('meta[name="twitter:image"]')?.getAttribute('content'),
      expectedEmptyNeutralUrl
    );
    const jsonLd = JSON.parse(dom.window.document.getElementById('blog-post-schema-jsonld')?.textContent || '{}');
    assert.equal(jsonLd.description, undefined);
    assert.deepEqual(jsonLd.image, [expectedEmptyNeutralUrl]);
  } finally {
    setRegisteredWebsiteLogoUrl('');
    dom.window.close();
    (globalThis as any).window = prevWin;
    (globalThis as any).document = prevDoc;
  }

  // 4. Prerendered /blog/fallback.html, /blog/index.html & firebase.json /blog/** rewrite never emit generic desc or logo
  const fallbackHtml = renderBlogFallbackShellHtml(templateHtml, 'https://isezerano.online', {
    platformTitle: 'ISEZERANO'
  });
  assert.equal(extractMeta(fallbackHtml, 'property', 'og:type'), 'article');
  assert.equal(
    extractMeta(fallbackHtml, 'property', 'og:image'),
    'https://isezerano.online/og-blog/article-neutral-fallback.png'
  );
  assert.equal(
    extractMeta(fallbackHtml, 'name', 'twitter:image'),
    'https://isezerano.online/og-blog/article-neutral-fallback.png'
  );
  assert.equal(fallbackHtml.includes('Independent digital news'), false);
  assert.equal(fallbackHtml.includes('site-logo'), false);

  const firebaseJson = JSON.parse(fs.readFileSync(path.resolve('firebase.json'), 'utf8'));
  const rewrites = firebaseJson.hosting?.rewrites || [];
  assert.equal(rewrites[0]?.source, '/blog/**');
  assert.equal(rewrites[0]?.destination, '/blog/fallback.html');

  const tempDist = fs.mkdtempSync(path.join(os.tmpdir(), 'isezerano-fallback-check-'));
  try {
    fs.writeFileSync(path.join(tempDist, 'index.html'), templateHtml, 'utf8');
    await prerenderStaticBlogDist({
      distDir: tempDist,
      origin: 'https://isezerano.online',
      posts: [emptyDescNoImgPost],
      branding: { platformTitle: 'ISEZERANO' },
      homepageLogoUrl: realSiteLogo.dataUri
    });

    const builtFallback = fs.readFileSync(path.join(tempDist, 'blog', 'fallback.html'), 'utf8');
    assert.equal(builtFallback.includes('Independent digital news'), false);
    assert.equal(
      extractMeta(builtFallback, 'property', 'og:image'),
      'https://isezerano.online/og-blog/article-neutral-fallback.png'
    );
    assert.equal(
      fs.existsSync(path.join(tempDist, 'og-blog', 'article-neutral-fallback.png')),
      true
    );

    const builtBlogIndex = fs.readFileSync(path.join(tempDist, 'blog', 'index.html'), 'utf8');
    assert.equal(builtBlogIndex.includes('Independent digital news'), false);
    assert.equal(extractMeta(builtBlogIndex, 'property', 'og:image'), null);

    const builtHome = fs.readFileSync(path.join(tempDist, 'index.html'), 'utf8');
    assert.ok(extractMeta(builtHome, 'property', 'og:image')?.includes('/og-blog/site-logo-'));
  } finally {
    fs.rmSync(tempDist, { recursive: true, force: true });
  }

  console.log('✓ 7. Permanent removal of generic article description & branding image verified across cards, SSR, client SEO, and /blog/** fallback');
}

async function testOldBannerAndPhraseCannotLeakIntoArticles(): Promise<void> {
  const templateHtml = fs.readFileSync(path.resolve('index.html'), 'utf8');
  const genuineCover = buildMinimalJpegDataUri(1200, 630, 0x91);
  const bodyPhoto = buildMinimalJpegDataUri(1200, 630, 0x92);
  const currentLogo = buildMinimalJpegDataUri(400, 400, 0x93);

  const oldBannerUrls = [
    'https://isezerano.online/ISEZERANO%20Online%20%20Logo.png',
    'https://isezerano.online/ISEZERANO Online  Logo.png',
    'https://isezerano-news.firebaseapp.com/ISEZERANO%20Online%20%20Logo.png',
    'https://isezerano-news.web.app/og-isezerano-online.jpg',
    'https://isezerano.online/og-default.jpg',
    'https://isezerano.online/isezerano-online-logo.jpg',
    'https://isezerano.online/og-branding.png'
  ];

  for (const bad of oldBannerUrls) {
    assert.equal(isGenericBrandingImageUrl(bad), true, `Client filter must block ${bad}`);
    assert.equal(isGenericBrandingAssetUrl(bad), true, `Server filter must block ${bad}`);
    assert.equal(resolveHomepageSocialImageUrl(bad, 'https://isezerano.online').publicUrl, '');
  }

  // Exact shorter banner phrases reported in bug must be rejected on articles & non-home pages
  const oldBannerPhrases = [
    'ISEZERANO ONLINE – Independent Digital News and Updates',
    'Independent Digital News and Updates',
    'ISEZERANO ONLINE - Independent Digital News & Updates'
  ];
  for (const phrase of oldBannerPhrases) {
    assert.equal(isGenericWebsiteDescriptionText(phrase), true, `Client must reject "${phrase}"`);
  }

  // 1. Article with NO image and polluted with old banner + old banner text omits all image & generic desc tags
  const noImagePollutedPost: BlogPost = {
    id: 'art_old_banner_no_img',
    title: 'Official Community Notice',
    slug: 'official-community-notice',
    excerpt: 'ISEZERANO ONLINE – Independent Digital News and Updates',
    content: '<p>Notice without photos.</p><img src="https://isezerano.online/ISEZERANO%20Online%20%20Logo.png" alt="Old Banner" />',
    thumbnailUrl: 'https://isezerano.online/ISEZERANO%20Online%20%20Logo.png',
    thumbnailIsCustomOverride: true,
    category: 'Announcements',
    author: { name: 'Editor', role: 'Admin' },
    publishedAt: '2026-11-26T18:00:00Z',
    status: 'published'
  };

  assert.equal(resolvePostThumbnailSource(noImagePollutedPost, [currentLogo.dataUri]), '');
  assert.equal(getSingleArticleThumbnailUrl(noImagePollutedPost, [currentLogo.dataUri]), '');
  assert.equal(getArticleCardExcerpt(noImagePollutedPost, 160), 'Notice without photos.');

  const ssrNoImgHtml = renderBlogArticleHtml(
    templateHtml,
    noImagePollutedPost,
    'https://isezerano.online',
    { platformTitle: 'ISEZERANO', websiteDescription: 'Independent Digital News and Updates' },
    { disallowedUrls: [currentLogo.dataUri] }
  );
  const expectedNoticeNeutralUrl = `https://isezerano.online/og-blog/official-community-notice-${computeSocialOgHash8(
    new TextEncoder().encode('isezerano.online/blog/official-community-notice')
  )}.png`;
  assert.equal(
    extractMeta(ssrNoImgHtml, 'property', 'og:image'),
    expectedNoticeNeutralUrl
  );
  assert.equal(
    extractMeta(ssrNoImgHtml, 'property', 'og:image:secure_url'),
    expectedNoticeNeutralUrl
  );
  assert.equal(
    extractMeta(ssrNoImgHtml, 'name', 'twitter:image'),
    expectedNoticeNeutralUrl
  );
  assert.equal(ssrNoImgHtml.includes('ISEZERANO%20Online'), false);
  assert.equal(ssrNoImgHtml.includes('Independent Digital News and Updates'), false);
  assert.equal(
    extractMeta(ssrNoImgHtml, 'property', 'og:description'),
    'Notice without photos.'
  );

  // 2. Article with explicit custom cover uses explicit cover; article without custom cover uses first content image
  const customCoverPost: BlogPost = {
    id: 'art_custom_cover_ok',
    title: 'Custom Cover Article',
    slug: 'custom-cover-article',
    excerpt: 'Real custom summary.',
    content: `<p>Article paragraph.</p><img src="${bodyPhoto.dataUri}" alt="Body photo" />`,
    thumbnailUrl: genuineCover.dataUri,
    thumbnailIsCustomOverride: true,
    category: 'National',
    author: { name: 'Editor', role: 'Admin' },
    publishedAt: '2026-11-26T18:10:00Z',
    status: 'published'
  };
  const bodyFirstPost: BlogPost = {
    ...customCoverPost,
    id: 'art_body_first_ok',
    slug: 'body-first-article',
    thumbnailUrl: 'https://isezerano.online/ISEZERANO%20Online%20%20Logo.png',
    thumbnailIsCustomOverride: false
  };
  assert.equal(resolvePostThumbnailSource(customCoverPost), genuineCover.dataUri);
  assert.equal(resolvePostThumbnailSource(bodyFirstPost), bodyPhoto.dataUri);

  // 3. Prerender & Express SSR parity + /og-image/ & /og-blog/ endpoint checks + dist cleanup of ISEZERANO Online  Logo.png
  const postsForCheck = [noImagePollutedPost, customCoverPost, bodyFirstPost];
  const tempDist = fs.mkdtempSync(path.join(os.tmpdir(), 'isezerano-old-banner-check-'));
  const app = createServerApp({
    isProd: false,
    providers: {
      fetchPosts: async () => postsForCheck,
      fetchBranding: async () => ({
        platformTitle: 'ISEZERANO',
        websiteDescription: 'Independent Digital News and Updates'
      })
    }
  });
  const srv = http.createServer(app);
  await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const srvBase = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;

  try {
    fs.writeFileSync(path.join(tempDist, 'index.html'), templateHtml, 'utf8');
    fs.writeFileSync(path.join(tempDist, 'ISEZERANO Online  Logo.png'), 'stale-banner');
    fs.writeFileSync(path.join(tempDist, 'og-isezerano-online.png'), 'stale-banner');

    await prerenderStaticBlogDist({
      distDir: tempDist,
      origin: 'https://isezerano.online',
      posts: postsForCheck,
      branding: {
        platformTitle: 'ISEZERANO',
        websiteDescription: 'Independent Digital News and Updates'
      },
      homepageLogoUrl: currentLogo.dataUri
    });

    assert.equal(fs.existsSync(path.join(tempDist, 'ISEZERANO Online  Logo.png')), false);
    assert.equal(fs.existsSync(path.join(tempDist, 'og-isezerano-online.png')), false);

    // /blog index & image-free article never leak "Independent Digital News and Updates" or old banner
    const builtBlogIndex = fs.readFileSync(path.join(tempDist, 'blog', 'index.html'), 'utf8');
    assert.equal(builtBlogIndex.includes('Independent Digital News and Updates'), false);
    assert.equal(extractMeta(builtBlogIndex, 'property', 'og:image'), null);

    for (const p of postsForCheck) {
      const staticHtml = fs.readFileSync(path.join(tempDist, 'blog', p.slug, 'index.html'), 'utf8');
      const ssrHtml = await (
        await fetch(`${srvBase}/blog/${p.slug}`, {
          headers: { 'User-Agent': 'WhatsApp/2.23.20.0' }
        })
      ).text();

      assert.equal(extractMeta(ssrHtml, 'property', 'og:title'), extractMeta(staticHtml, 'property', 'og:title'));
      assert.equal(extractMeta(ssrHtml, 'property', 'og:description'), extractMeta(staticHtml, 'property', 'og:description'));
      assert.equal(extractMeta(ssrHtml, 'property', 'og:image'), extractMeta(staticHtml, 'property', 'og:image'));
      assert.equal(extractMeta(ssrHtml, 'name', 'twitter:image'), extractMeta(staticHtml, 'name', 'twitter:image'));
      assert.equal(extractMeta(ssrHtml, 'property', 'og:url'), extractMeta(staticHtml, 'property', 'og:url'));
    }

    // /og-image/ serves real article image bytes for articles with photos, neutral 1200x630 PNG for published image-free posts,
    // and strictly 404s on old banner names, non-existent posts, and site-logo
    const okImgRes = await fetch(`${srvBase}/og-image/${customCoverPost.slug}`);
    assert.equal(okImgRes.status, 200);
    assert.equal(okImgRes.headers.get('content-type'), 'image/jpeg');
    const okBuf = Buffer.from(await okImgRes.arrayBuffer());
    assert.equal(okBuf.equals(genuineCover.rawBuffer), true);

    const neutralImgRes = await fetch(`${srvBase}/og-image/${noImagePollutedPost.slug}`);
    assert.equal(neutralImgRes.status, 200);
    assert.equal(neutralImgRes.headers.get('content-type'), 'image/png');
    const neutralBuf = Buffer.from(await neutralImgRes.arrayBuffer());
    assert.equal(sniffImageMimeFromBuffer(neutralBuf)?.mimeType, 'image/png');
    assert.deepEqual(readImageDimensionsFromBuffer(neutralBuf, 'image/png'), { width: 1200, height: 630 });

    for (const badSlug of [
      'non-existent-article-slug-999',
      'site-logo-f0744544.jpg',
      'default',
      'ISEZERANO%20Online%20%20Logo.png',
      'og-isezerano-online.jpg'
    ]) {
      const badRes = await fetch(`${srvBase}/og-image/${badSlug}`);
      assert.equal(badRes.status, 404, `/og-image/${badSlug} must return 404`);
    }
  } finally {
    fs.rmSync(tempDist, { recursive: true, force: true });
    await new Promise<void>((resolve, reject) => srv.close((err) => (err ? reject(err) : resolve())));
  }

  console.log('✓ 8. Old banner elimination, shorter generic phrase filtering, SSR/prerender parity & /og-image/ neutral+404 guards verified');
}

async function testAllFiveSocialPlatformsAndMetadataIntegrity(): Promise<void> {
  const imgOne = buildMinimalJpegDataUri(1200, 630, 0xa1);
  const imgTwo = buildMinimalPngDataUri(1200, 630, 0xa2);
  const imgUpdated = buildMinimalJpegDataUri(1200, 630, 0xa3);

  const posts: BlogPost[] = [
    {
      id: 'p_one',
      title: 'Rwanda Launches National Digital Literacy Initiative',
      slug: 'rwanda-national-digital-literacy-initiative',
      excerpt: 'New nationwide training centers equip teachers and students with digital skills.',
      content: `<p>Digital literacy expands.</p><img src="${imgOne.dataUri}" alt="Classroom training" />`,
      thumbnailUrl: imgOne.dataUri,
      category: 'Education',
      author: { name: 'Editor', role: 'Admin' },
      publishedAt: '2026-11-25T09:00:00Z',
      updatedAt: '2026-11-25T09:00:00Z',
      status: 'published'
    },
    {
      id: 'p_two',
      title: 'Kigali Public Transport Expands Electric Bus Fleet',
      slug: 'kigali-electric-bus-fleet-expansion',
      excerpt: 'Commuters welcome quieter, cleaner electric buses on major Kigali corridors.',
      content: `<p>Electric transit arrives.</p><img src="${imgTwo.dataUri}" alt="Electric bus" />`,
      thumbnailUrl: imgTwo.dataUri,
      category: 'National',
      author: { name: 'Editor', role: 'Admin' },
      publishedAt: '2026-11-26T09:00:00Z',
      updatedAt: '2026-11-26T09:00:00Z',
      status: 'published'
    },
    {
      id: 'p_text_only',
      title: 'Official Examination Timetable Advisory',
      slug: 'official-examination-timetable-advisory',
      excerpt: 'Updated exam timetable guidance for candidate schools across districts.',
      content: '<p>Full timetable advisory for candidates.</p>',
      thumbnailUrl: '',
      category: 'Announcements',
      author: { name: 'Editor', role: 'Admin' },
      publishedAt: '2026-11-26T11:00:00Z',
      updatedAt: '2026-11-26T11:00:00Z',
      status: 'published'
    }
  ];

  const userAgents = [
    { name: 'Facebook', ua: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)' },
    { name: 'WhatsApp', ua: 'WhatsApp/2.23.20.0' },
    { name: 'Telegram', ua: 'TelegramBot (like TwitterBot)' },
    { name: 'X/Twitter', ua: 'Twitterbot/1.0' },
    { name: 'LinkedIn', ua: 'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)' }
  ];

  let currentPosts = posts;
  const app = createServerApp({
    isProd: false,
    providers: {
      fetchPosts: async () => currentPosts,
      fetchBranding: async () => ({ platformTitle: 'ISEZERANO' })
    }
  });
  const srv = http.createServer(app);
  await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;

  try {
    const countTag = (html: string, pattern: RegExp): number => (html.match(pattern) || []).length;

    for (const post of posts) {
      const canonical = `https://isezerano.online/blog/${post.slug}`;
      for (const bot of userAgents) {
        const htmlRes = await fetch(`${baseUrl}/blog/${post.slug}`, {
          headers: { 'User-Agent': bot.ua }
        });
        assert.equal(htmlRes.status, 200);
        assert.match(htmlRes.headers.get('cache-control') || '', /no-cache/i);
        const html = await htmlRes.text();

        // Zero duplicate critical tags
        assert.equal(countTag(html, /<title>/gi), 1);
        assert.equal(countTag(html, /<link\b[^>]*rel=["']canonical["']/gi), 1);
        assert.equal(countTag(html, /property=["']og:type["']/gi), 1);
        assert.equal(countTag(html, /property=["']og:url["']/gi), 1);
        assert.equal(countTag(html, /property=["']og:title["']/gi), 1);
        assert.equal(countTag(html, /property=["']og:description["']/gi), 1);
        assert.equal(countTag(html, /property=["']og:image["']/gi), 1);
        assert.equal(countTag(html, /name=["']twitter:card["']/gi), 1);
        assert.equal(countTag(html, /name=["']twitter:image["']/gi), 1);

        // Exact metadata alignment across OG and Twitter
        const ogUrl = extractMeta(html, 'property', 'og:url');
        const ogTitle = extractMeta(html, 'property', 'og:title');
        const ogDesc = extractMeta(html, 'property', 'og:description');
        const ogImg = extractMeta(html, 'property', 'og:image');
        const ogSecure = extractMeta(html, 'property', 'og:image:secure_url');
        const ogType = extractMeta(html, 'property', 'og:image:type');
        const ogW = extractMeta(html, 'property', 'og:image:width');
        const ogH = extractMeta(html, 'property', 'og:image:height');
        const ogAlt = extractMeta(html, 'property', 'og:image:alt');
        const twCard = extractMeta(html, 'name', 'twitter:card');
        const twTitle = extractMeta(html, 'name', 'twitter:title');
        const twDesc = extractMeta(html, 'name', 'twitter:description');
        const twImg = extractMeta(html, 'name', 'twitter:image');
        const twAlt = extractMeta(html, 'name', 'twitter:image:alt');

        assert.equal(extractMeta(html, 'property', 'og:type'), 'article');
        assert.equal(ogUrl, canonical);
        assert.equal(ogTitle, post.title);
        assert.equal(ogDesc, post.excerpt);
        assert.ok(ogImg && ogImg.startsWith('https://isezerano.online/og-blog/'));
        assert.equal(ogSecure, ogImg);
        assert.ok(ogType === 'image/jpeg' || ogType === 'image/png');
        assert.equal(ogW, '1200');
        assert.equal(ogH, '630');
        assert.ok(ogAlt);
        assert.equal(twCard, 'summary_large_image');
        assert.equal(twTitle, ogTitle);
        assert.equal(twDesc, ogDesc);
        assert.equal(twImg, ogImg);
        assert.equal(twAlt, ogAlt);
        assert.equal(html.includes('ISEZERANO%20Online'), false);
        assert.equal(html.includes('og-default'), false);
        assert.equal(html.includes('site-logo-'), false);

        // Image URL resolves cleanly with HTTP 200, valid image Content-Type, and proper cache header
        const imgPath = new URL(ogImg).pathname;
        const imgRes = await fetch(`${baseUrl}${imgPath}`, {
          headers: { 'User-Agent': bot.ua }
        });
        assert.equal(imgRes.status, 200);
        assert.equal(imgRes.headers.get('content-type'), ogType);
        assert.match(imgRes.headers.get('cache-control') || '', /max-age=86400/);
        const imgBuf = Buffer.from(await imgRes.arrayBuffer());
        assert.ok(imgBuf.length > 0);
        assert.deepEqual(readImageDimensionsFromBuffer(imgBuf, ogType!), { width: 1200, height: 630 });
      }
    }

    // Versioned image URL changes automatically when article image is updated
    const htmlBefore = await (await fetch(`${baseUrl}/blog/${posts[0].slug}`)).text();
    const imgUrlBefore = extractMeta(htmlBefore, 'property', 'og:image')!;

    currentPosts = currentPosts.map((p) =>
      p.id === posts[0].id
        ? { ...p, thumbnailUrl: imgUpdated.dataUri, content: `<img src="${imgUpdated.dataUri}" alt="New" />` }
        : p
    );

    const htmlAfter = await (await fetch(`${baseUrl}/blog/${posts[0].slug}`)).text();
    const imgUrlAfter = extractMeta(htmlAfter, 'property', 'og:image')!;
    assert.notEqual(imgUrlAfter, imgUrlBefore, 'Updating article image must generate a new versioned image URL');
    const updatedImgRes = await fetch(`${baseUrl}${new URL(imgUrlAfter).pathname}`);
    assert.equal(updatedImgRes.status, 200);
    assert.equal(Buffer.from(await updatedImgRes.arrayBuffer()).equals(imgUpdated.rawBuffer), true);
  } finally {
    await new Promise<void>((resolve, reject) => srv.close((err) => (err ? reject(err) : resolve())));
  }

  console.log('✓ 9. Verified all 5 crawler UAs (Facebook, WhatsApp, Telegram, X, LinkedIn), zero duplicates, cache headers & image versioning');
}

async function testWebpTranscodeSmallAndPortraitSocialCards(): Promise<void> {
  // 1. Real 800x450 WebP landscape photo -> converted automatically to 1200x630 JPEG
  const realWebpLandscape = await sharp({
    create: {
      width: 800,
      height: 450,
      channels: 3,
      background: { r: 24, g: 112, b: 168 }
    }
  })
    .webp({ quality: 82 })
    .toBuffer();

  // 2. Real 255x197 WebP small image (matching REB dimensions) with distinct bright yellow center marker
  const raw255x197 = Buffer.alloc(255 * 197 * 3);
  for (let y = 0; y < 197; y++) {
    for (let x = 0; x < 255; x++) {
      const idx = (y * 255 + x) * 3;
      const inCenterBox = x >= 90 && x <= 165 && y >= 65 && y <= 135;
      raw255x197[idx] = inCenterBox ? 250 : 20;
      raw255x197[idx + 1] = inCenterBox ? 204 : 83;
      raw255x197[idx + 2] = inCenterBox ? 21 : 45;
    }
  }
  const real255x197Webp = await sharp(raw255x197, {
    raw: { width: 255, height: 197, channels: 3 }
  })
    .webp({ lossless: true })
    .toBuffer();

  // 3. Real 953x1200 portrait JPEG photo with a bright top stripe so uncropped head preservation is verified
  const rawPortrait = Buffer.alloc(953 * 1200 * 3);
  for (let y = 0; y < 1200; y++) {
    for (let x = 0; x < 953; x++) {
      const idx = (y * 953 + x) * 3;
      const isTopStripe = y < 140;
      rawPortrait[idx] = isTopStripe ? 220 : 30;
      rawPortrait[idx + 1] = isTopStripe ? 38 : 64;
      rawPortrait[idx + 2] = isTopStripe ? 38 : 175;
    }
  }
  const realPortraitJpg = await sharp(rawPortrait, {
    raw: { width: 953, height: 1200, channels: 3 }
  })
    .jpeg({ quality: 85 })
    .toBuffer();

  const posts: BlogPost[] = [
    {
      id: 'real_webp_landscape',
      title: 'WebP Landscape Article Automatically Served as JPEG',
      slug: 'webp-landscape-article',
      excerpt: 'Tests WebP Data URI conversion to 1200x630 JPEG.',
      content: '<p>Landscape story.</p>',
      thumbnailUrl: `data:image/webp;base64,${realWebpLandscape.toString('base64')}`,
      category: 'Technology',
      author: { name: 'Editor', role: 'Admin' },
      publishedAt: '2026-11-26T12:00:00Z',
      status: 'published'
    },
    {
      id: 'real_255_webp_reb',
      title: 'REB 255x197 Small Image Framed Without Blurry Upscaling',
      slug: 'reb-small-255x197-image',
      excerpt: 'Tests preserving 255x197 image inside a clean 1200x630 editorial layout.',
      content: '<p>Education notice.</p>',
      thumbnailUrl: `data:image/webp;base64,${real255x197Webp.toString('base64')}`,
      category: 'Education',
      author: { name: 'Editor', role: 'Admin' },
      publishedAt: '2026-11-26T13:00:00Z',
      status: 'published'
    },
    {
      id: 'real_portrait_jpg',
      title: 'Portrait 953x1200 Framed Without Cropping Top Subject',
      slug: 'portrait-953x1200-image',
      excerpt: 'Tests portrait preservation inside 1200x630.',
      content: '<p>Portrait profile.</p>',
      thumbnailUrl: `data:image/jpeg;base64,${realPortraitJpg.toString('base64')}`,
      category: 'National',
      author: { name: 'Editor', role: 'Admin' },
      publishedAt: '2026-11-26T14:00:00Z',
      status: 'published'
    },
    {
      id: 'future_https_webp',
      title: 'Future External WebP Upload Converted Automatically',
      slug: 'future-external-webp-upload',
      excerpt: 'Tests external .webp image URL auto-routing to /og-blog/*.jpg.',
      content: '<p>Future upload story.</p>',
      thumbnailUrl: 'https://firebasestorage.googleapis.com/v0/b/isezerano-news/o/cover.webp?alt=media',
      category: 'National',
      author: { name: 'Editor', role: 'Admin' },
      publishedAt: '2026-11-26T15:00:00Z',
      status: 'published'
    }
  ];

  // A. Check client seoService.ts routes Data URI WebP AND future https://.../cover.webp to .jpg 1200x630
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
    url: 'https://isezerano.online/'
  });
  const prevWin = (globalThis as any).window;
  const prevDoc = (globalThis as any).document;
  (globalThis as any).window = dom.window;
  (globalThis as any).document = dom.window.document;
  try {
    for (const p of posts) {
      updateBlogPostSeo(p);
      const ogImg = dom.window.document.querySelector('meta[property="og:image"]')?.getAttribute('content') || '';
      const ogType = dom.window.document.querySelector('meta[property="og:image:type"]')?.getAttribute('content') || '';
      const ogW = dom.window.document.querySelector('meta[property="og:image:width"]')?.getAttribute('content') || '';
      const ogH = dom.window.document.querySelector('meta[property="og:image:height"]')?.getAttribute('content') || '';
      assert.match(ogImg, /^https:\/\/isezerano\.online\/og-blog\/.+\.jpg$/i);
      assert.equal(ogImg.includes('.webp'), false);
      assert.equal(ogType, 'image/jpeg');
      assert.equal(ogW, '1200');
      assert.equal(ogH, '630');
    }
  } finally {
    dom.window.close();
    (globalThis as any).window = prevWin;
    (globalThis as any).document = prevDoc;
  }

  // B. Check Express SSR + image binary endpoints generate valid 1200x630 JPEG (zero WebP!)
  const app = createServerApp({
    isProd: false,
    providers: {
      fetchPosts: async () => posts,
      fetchBranding: async () => null
    }
  });
  const srv = http.createServer(app);
  await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;

  try {
    for (const p of posts.slice(0, 3)) {
      const html = await (await fetch(`${baseUrl}/blog/${p.slug}`)).text();
      const ogImg = extractMeta(html, 'property', 'og:image')!;
      assert.match(ogImg, /^https:\/\/isezerano\.online\/og-blog\/.+\.jpg$/);
      assert.equal(extractMeta(html, 'property', 'og:image:type'), 'image/jpeg');
      assert.equal(extractMeta(html, 'property', 'og:image:width'), '1200');
      assert.equal(extractMeta(html, 'property', 'og:image:height'), '630');

      const imgRes = await fetch(`${baseUrl}${new URL(ogImg).pathname}`);
      assert.equal(imgRes.status, 200);
      assert.equal(imgRes.headers.get('content-type'), 'image/jpeg');
      const imgBuf = Buffer.from(await imgRes.arrayBuffer());
      assert.equal(sniffImageMimeFromBuffer(imgBuf)?.mimeType, 'image/jpeg');
      assert.deepEqual(readImageDimensionsFromBuffer(imgBuf, 'image/jpeg'), { width: 1200, height: 630 });

      // Specifically inspect the 255x197 framed card center, matte frame, outer backdrop, and bottom URL strip:
      // With a 56px bottom strip, usableH = 574; frameTop = 171, imgTop = 189..386
      if (p.id === 'real_255_webp_reb') {
        const { data: pxData, info } = await sharp(imgBuf).raw().toBuffer({ resolveWithObject: true });
        assert.equal(info.width, 1200);
        assert.equal(info.height, 630);
        const centerIdx = (285 * 1200 + 600) * 3;
        assert.ok(pxData[centerIdx] > 200 && pxData[centerIdx + 1] > 170 && pxData[centerIdx + 2] < 80, 'Center 255x197 content must remain crisp');
        // Just above the 197px tall image (at y = 178 inside y=171..188) lies the crisp light frame matte (#f8fafc)
        const matteIdx = (178 * 1200 + 600) * 3;
        assert.ok(pxData[matteIdx] > 220 && pxData[matteIdx + 1] > 220 && pxData[matteIdx + 2] > 220, '255x197 image must sit in a crisp unstretched matte frame');
        // Far outer corner (50, 50) lies on the darkened blurred backdrop (dark green/slate, never white)
        const bgIdx = (50 * 1200 + 50) * 3;
        assert.ok(pxData[bgIdx] < 100 && pxData[bgIdx + 1] < 120, 'Outer backdrop must be darkened atmospheric blur');
        // Bottom URL strip bar is dark & contains bright legible URL text pixels
        const stripEdgeIdx = (624 * 1200 + 50) * 3;
        assert.ok(pxData[stripEdgeIdx] < 45 && pxData[stripEdgeIdx + 1] < 45 && pxData[stripEdgeIdx + 2] < 55, 'Bottom strip background must be dark');
        let brightTextPixels = 0;
        for (let y = 582; y <= 622; y++) {
          for (let x = 250; x < 950; x++) {
            const idx = (y * 1200 + x) * 3;
            if (pxData[idx] > 190 && pxData[idx + 1] > 190 && pxData[idx + 2] > 190) {
              brightTextPixels++;
            }
          }
        }
        assert.ok(brightTextPixels > 120, `Expected crisp rendered URL text pixels in bottom strip, saw ${brightTextPixels}`);
      }

      // Specifically verify portrait 953x1200 keeps top red stripe intact inside frame instead of cropping head,
      // and sits cleanly above the dark bottom URL strip
      if (p.id === 'real_portrait_jpg') {
        const { data: pxData } = await sharp(imgBuf).raw().toBuffer({ resolveWithObject: true });
        // Scaled portrait fits cleanly above 56px bottom strip (frameTop=23, imgTop=35); top stripe appears near y=55
        const topStripeIdx = (55 * 1200 + 600) * 3;
        assert.ok(pxData[topStripeIdx] > 160 && pxData[topStripeIdx + 1] < 90, 'Portrait top subject must not be cropped off');
        const stripCornerIdx = (624 * 1200 + 40) * 3;
        assert.ok(pxData[stripCornerIdx] < 45 && pxData[stripCornerIdx + 1] < 45 && pxData[stripCornerIdx + 2] < 55, 'Portrait card must include dark bottom URL strip');
      }
    }

    // C. Verify all real published Firestore articles (all 12) when reachable
    const livePosts = await fetchPublishedBlogPostsFromFirestore('isezerano-news', 10000).catch(() => []);
    if (livePosts.length > 0) {
      const liveDist = fs.mkdtempSync(path.join(os.tmpdir(), 'isezerano-all-live-1200x630-'));
      try {
        fs.writeFileSync(path.join(liveDist, 'index.html'), fs.readFileSync('index.html', 'utf8'), 'utf8');
        const pre = await prerenderStaticBlogDist({
          distDir: liveDist,
          origin: 'https://isezerano.online',
          posts: livePosts,
          branding: null
        });
        assert.equal(pre.prerenderedCount, livePosts.length);
        for (const item of pre.generatedFiles) {
          assert.match(item.ogImageUrl, /^https:\/\/isezerano\.online\/og-blog\/.+\.(jpg|png)$/i);
          assert.equal(item.ogImageUrl.includes('.webp'), false);
          assert.ok(item.imagePath && fs.existsSync(item.imagePath));
          const buf = fs.readFileSync(item.imagePath);
          const sniff = sniffImageMimeFromBuffer(buf);
          assert.ok(sniff && (sniff.mimeType === 'image/jpeg' || sniff.mimeType === 'image/png'));
          assert.deepEqual(readImageDimensionsFromBuffer(buf, sniff.mimeType), { width: 1200, height: 630 });
        }
        console.log(`✓ 11. All ${livePosts.length} live Firestore published articles verified with 1200x630 JPEG/PNG social cards (zero WebP)`);
      } finally {
        fs.rmSync(liveDist, { recursive: true, force: true });
      }
    }
  } finally {
    await new Promise<void>((resolve, reject) => srv.close((err) => (err ? reject(err) : resolve())));
  }

  console.log('✓ 10. Verified WebP->JPEG conversion, 255x197 unstretched matte framing, 953x1200 portrait framing & future WebP URL routing');
}

async function testLiveSlugFallbackAndSyncWorkflow(): Promise<void> {
  const newSlug =
    'bizajya-batwara-igihe-kingana-iki-kugira-ngo-umuntu-wahinduye-umuyoboro-witumanaho-agaruke-ku-wo-yahozeho';
  const syncWorkflow = fs.readFileSync(path.resolve('.github/workflows/sync-blog-og.yml'), 'utf8');
  assert.match(syncWorkflow, /cron:\s*'\*\/5 \* \* \* \*'/);
  assert.match(syncWorkflow, /repository_dispatch:/);
  assert.match(syncWorkflow, /permissions:\s*\n\s*contents:\s*read/);
  assert.match(syncWorkflow, /persist-credentials:\s*false/);
  assert.match(syncWorkflow, /timestampValue/);
  assert.match(syncWorkflow, /deployed\?\.count !== livePosts\.length/);
  assert.match(syncWorkflow, /Verify prerendered static OG manifest before deploying/);
  assert.match(syncWorkflow, /sa\.project_id !== 'isezerano-news'/);

  // Verify live Firestore slug lookup & cache-bypass resolution work even when initialPosts omits the brand-new post
  const liveMatch = await fetchSinglePublishedPostBySlugFromFirestore(newSlug, 'isezerano-news', 8000).catch(
    () => null
  );
  if (liveMatch) {
    assert.equal(liveMatch.slug, newSlug);
    assert.ok(liveMatch.title.includes('Bizajya batwara'));
    const resolvedFromEmptyCache = await resolveLivePublishedPostBySlugOrId(newSlug, [], 'isezerano-news');
    assert.ok(resolvedFromEmptyCache, 'resolveLivePublishedPostBySlugOrId must find newly published slug with stale/empty list');
    assert.equal(resolvedFromEmptyCache.slug, newSlug);
    assert.equal(resolvePostThumbnailSource(resolvedFromEmptyCache).startsWith('data:image/'), true);
  }

  // Verify live Express SSR + /og-blog/:file never returns neutral fallback when cache misses a new post
  const mockPost: BlogPost = {
    id: 'post_new_live_1',
    slug: 'newly-published-live-slug-test',
    title: 'Newly Published Breaking News Test',
    content: '<p>Breaking news summary paragraph.</p>',
    excerpt: 'Breaking news summary excerpt for Facebook Sharing Debugger.',
    category: 'News',
    status: 'published',
    publishedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    views: 0,
    author: { name: 'Editor', role: 'Desk' },
    thumbnailUrl: `data:image/png;base64,${Buffer.from(
      await sharp({
        create: { width: 800, height: 450, channels: 3, background: { r: 14, g: 116, b: 144 } }
      })
        .png()
        .toBuffer()
    ).toString('base64')}`,
    thumbnailIsCustomOverride: false
  };

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (urlStr.includes(':runQuery')) {
      return new Response(
        JSON.stringify([
          {
            document: {
              name: `projects/isezerano-news/databases/(default)/documents/posts/${mockPost.id}`,
              fields: {
                id: { stringValue: mockPost.id },
                slug: { stringValue: mockPost.slug },
                title: { stringValue: mockPost.title },
                content: { stringValue: mockPost.content },
                excerpt: { stringValue: mockPost.excerpt },
                category: { stringValue: mockPost.category },
                status: { stringValue: 'published' },
                publishedAt: { stringValue: mockPost.publishedAt },
                updatedAt: { stringValue: mockPost.updatedAt },
                thumbnailUrl: { stringValue: mockPost.thumbnailUrl }
              }
            }
          }
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (urlStr.includes('/documents/appSettings/website_design')) {
      return new Response(JSON.stringify({ fields: {} }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (urlStr.includes('/documents/posts')) {
      // Simulate stale initial list without mockPost
      return new Response(JSON.stringify({ documents: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  clearOgMetaCache();
  const app = createServerApp({ isProd: false });
  const srv = http.createServer(app);
  await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;

  try {
    const htmlRes = await originalFetch(`${baseUrl}/blog/${mockPost.slug}`, {
      headers: { 'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)' }
    });
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.equal(extractMeta(html, 'property', 'og:title'), mockPost.title);
    assert.equal(extractMeta(html, 'property', 'og:description'), mockPost.excerpt);
    const ogImage = extractMeta(html, 'property', 'og:image') || '';
    assert.equal(ogImage.includes('article-neutral-fallback.png'), false);
    assert.match(ogImage, /^https:\/\/isezerano\.online\/og-blog\/newly-published-live-slug-test-[0-9a-f]{8}\.png$/);

    const imgRes = await originalFetch(`${baseUrl}${new URL(ogImage).pathname}`);
    assert.equal(imgRes.status, 200);
    assert.equal(imgRes.headers.get('content-type'), 'image/png');
    const imgBuf = Buffer.from(await imgRes.arrayBuffer());
    assert.deepEqual(readImageDimensionsFromBuffer(imgBuf, 'image/png'), { width: 1200, height: 630 });
  } finally {
    globalThis.fetch = originalFetch;
    clearOgMetaCache();
    await new Promise<void>((resolve, reject) => srv.close((err) => (err ? reject(err) : resolve())));
  }

  console.log('✓ 12. Verified live Firestore slug fallback on stale cache & sync-blog-og workflow integrity');
}

async function testArticleUrlBottomStripOnSocialThumbnails(): Promise<void> {
  // 1. Canonical article display URL construction (clean domain, no tracking params, no generic homepage fallback)
  assert.equal(
    buildArticleOgDisplayUrl({ slug: 'example-article', id: 'id_1' }),
    'isezerano.online/blog/example-article'
  );
  assert.equal(
    buildArticleOgDisplayUrl('https://isezerano-news.firebaseapp.com/blog/example-article?utm_source=wa&fbclid=123#comments'),
    'isezerano.online/blog/example-article'
  );
  assert.equal(
    buildArticleOgDisplayUrl({ slug: 'inkuru-y-uburezi mu rwanda', id: 'id_2' }),
    'isezerano.online/blog/inkuru-y-uburezi%20mu%20rwanda'
  );

  const longRwandanSlug =
    'bizajya-batwara-igihe-kingana-iki-kugira-ngo-umuntu-wahinduye-umuyoboro-witumanaho-agaruke-ku-wo-yahozeho-mu-rwanda';
  const longDisplayUrl = buildArticleOgDisplayUrl({ slug: longRwandanSlug, id: 'id_long' });
  assert.equal(longDisplayUrl, `isezerano.online/blog/${longRwandanSlug}`);
  assert.ok(longDisplayUrl.length > 125);

  // 2. Bottom URL strip SVG sizing: 1 line for short/medium URLs, 2 balanced lines for 105+ char slugs
  const shortStrip = buildBottomUrlStripSvg('isezerano.online/blog/example-article', 1200, 630);
  assert.equal(shortStrip.stripHeight, 56);
  const shortSvgStr = shortStrip.svgBuffer.toString('utf8');
  assert.equal((shortSvgStr.match(/<text\b/g) || []).length, 1);
  assert.equal(shortSvgStr.includes('isezerano.online/blog/example-article'), true);

  const longStrip = buildBottomUrlStripSvg(longDisplayUrl, 1200, 630);
  assert.equal(longStrip.stripHeight, 76);
  const longSvgStr = longStrip.svgBuffer.toString('utf8');
  assert.equal((longSvgStr.match(/<text\b/g) || []).length, 2);
  const textParts = Array.from(longSvgStr.matchAll(/<text\b[^>]*>([^<]+)<\/text>/g)).map((m) => m[1]);
  assert.equal(textParts.join(''), longDisplayUrl);

  // 3. Two distinct articles sharing the EXACT same source image must emit unique URLs & visibly distinct 1200x630 buffers
  const sharedLandscape = await sharp({
    create: { width: 1200, height: 630, channels: 3, background: { r: 226, g: 232, b: 240 } }
  })
    .jpeg({ quality: 88 })
    .toBuffer();
  const sharedSquare = await sharp({
    create: { width: 640, height: 640, channels: 3, background: { r: 30, g: 64, b: 175 } }
  })
    .png()
    .toBuffer();

  const sharedJpgUri = `data:image/jpeg;base64,${sharedLandscape.toString('base64')}`;
  const sharedPngUri = `data:image/png;base64,${sharedSquare.toString('base64')}`;

  const postA: BlogPost = {
    id: 'same_img_a',
    slug: 'example-article',
    title: 'Example Article Alpha',
    excerpt: 'Alpha article sharing stock photo.',
    content: '<p>Alpha body.</p>',
    thumbnailUrl: sharedJpgUri,
    category: 'National',
    author: { name: 'Editor', role: 'Admin' },
    publishedAt: '2026-11-27T08:00:00Z',
    status: 'published'
  };
  const postB: BlogPost = {
    ...postA,
    id: 'same_img_b',
    slug: longRwandanSlug,
    title: 'Second Article With Long Kinyarwanda Slug'
  };
  const postSquare: BlogPost = {
    ...postA,
    id: 'square_img_c',
    slug: 'square-social-card-article',
    title: 'Square Photo Article',
    thumbnailUrl: sharedPngUri
  };
  const postNoImg1: BlogPost = {
    ...postA,
    id: 'no_img_1',
    slug: 'text-notice-alpha',
    thumbnailUrl: ''
  };
  const postNoImg2: BlogPost = {
    ...postA,
    id: 'no_img_2',
    slug: 'text-notice-beta',
    thumbnailUrl: ''
  };

  const countBrightBottomPixels = async (buf: Buffer, stripTopY: number): Promise<{ darkEdge: boolean; textPixels: number }> => {
    const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(info.width, 1200);
    assert.equal(info.height, 630);
    const edgeIdx = (624 * 1200 + 24) * 3;
    const darkEdge = data[edgeIdx] < 75 && data[edgeIdx + 1] < 80 && data[edgeIdx + 2] < 90;
    let textPixels = 0;
    for (let y = stripTopY + 6; y < 626; y++) {
      for (let x = 80; x < 1120; x++) {
        const idx = (y * 1200 + x) * 3;
        if (data[idx] > 180 && data[idx + 1] > 180 && data[idx + 2] > 180) {
          textPixels++;
        }
      }
    }
    return { darkEdge, textPixels };
  };

  // Direct image generator verification (landscape + long slug + 1:1 square + neutral)
  const assetA = await buildOptimizedSocialImageAsset(sharedLandscape, 'image/jpeg', {
    articleDisplayUrl: buildArticleOgDisplayUrl(postA)
  });
  const assetB = await buildOptimizedSocialImageAsset(sharedLandscape, 'image/jpeg', {
    articleDisplayUrl: buildArticleOgDisplayUrl(postB)
  });
  assert.equal(assetA.width, 1200);
  assert.equal(assetA.height, 630);
  assert.equal(assetB.width, 1200);
  assert.equal(assetB.height, 630);
  assert.equal(assetA.buffer.equals(assetB.buffer), false, 'Distinct slugs must produce distinct URL-stamped image buffers even for identical source photos');

  const statsA = await countBrightBottomPixels(assetA.buffer, 574);
  const statsB = await countBrightBottomPixels(assetB.buffer, 554);
  assert.equal(statsA.darkEdge, true);
  assert.equal(statsB.darkEdge, true);
  assert.ok(statsA.textPixels > 150, `Expected crisp single-line URL text pixels, got ${statsA.textPixels}`);
  assert.ok(statsB.textPixels > 250, `Expected crisp two-line URL text pixels for long slug, got ${statsB.textPixels}`);

  const assetSquare = await buildOptimizedSocialImageAsset(sharedSquare, 'image/png', {
    articleDisplayUrl: buildArticleOgDisplayUrl(postSquare)
  });
  const statsSquare = await countBrightBottomPixels(assetSquare.buffer, 574);
  assert.equal(statsSquare.darkEdge, true);
  assert.ok(statsSquare.textPixels > 120);

  const neutral1 = await buildNeutralArticleCardWithUrl(buildArticleOgDisplayUrl(postNoImg1));
  const neutral2 = await buildNeutralArticleCardWithUrl(buildArticleOgDisplayUrl(postNoImg2));
  assert.equal(neutral1.buffer.equals(neutral2.buffer), false);
  const statsNeutral1 = await countBrightBottomPixels(neutral1.buffer, 574);
  assert.equal(statsNeutral1.darkEdge, true);
  assert.ok(statsNeutral1.textPixels > 120);

  // Express SSR + Static Prerender end-to-end check across same-image & text-only posts
  const app = createServerApp({
    isProd: false,
    providers: {
      fetchPosts: async () => [postA, postB, postSquare, postNoImg1, postNoImg2],
      fetchBranding: async () => ({ platformTitle: 'ISEZERANO' })
    }
  });
  const srv = http.createServer(app);
  await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;

  const tempDist = fs.mkdtempSync(path.join(os.tmpdir(), 'isezerano-url-strip-'));
  try {
    const htmlA = await (await fetch(`${baseUrl}/blog/${postA.slug}`, { headers: { 'User-Agent': 'WhatsApp/2.23.20.0' } })).text();
    const htmlB = await (await fetch(`${baseUrl}/blog/${postB.slug}`, { headers: { 'User-Agent': 'WhatsApp/2.23.20.0' } })).text();
    const htmlNoImg1 = await (await fetch(`${baseUrl}/blog/${postNoImg1.slug}`, { headers: { 'User-Agent': 'WhatsApp/2.23.20.0' } })).text();
    const htmlNoImg2 = await (await fetch(`${baseUrl}/blog/${postNoImg2.slug}`, { headers: { 'User-Agent': 'WhatsApp/2.23.20.0' } })).text();

    const ogImgA = extractMeta(htmlA, 'property', 'og:image')!;
    const ogImgB = extractMeta(htmlB, 'property', 'og:image')!;
    const ogImgNo1 = extractMeta(htmlNoImg1, 'property', 'og:image')!;
    const ogImgNo2 = extractMeta(htmlNoImg2, 'property', 'og:image')!;

    assert.notEqual(ogImgA, ogImgB);
    assert.notEqual(ogImgNo1, ogImgNo2);

    const servedA = Buffer.from(await (await fetch(`${baseUrl}${new URL(ogImgA).pathname}`)).arrayBuffer());
    const servedB = Buffer.from(await (await fetch(`${baseUrl}${new URL(ogImgB).pathname}`)).arrayBuffer());
    assert.equal(servedA.equals(servedB), false);

    // Prerender static dist check
    fs.writeFileSync(path.join(tempDist, 'index.html'), fs.readFileSync('index.html', 'utf8'), 'utf8');
    await prerenderStaticBlogDist({
      distDir: tempDist,
      origin: 'https://isezerano.online',
      posts: [postA, postB, postSquare, postNoImg1, postNoImg2],
      branding: { platformTitle: 'ISEZERANO' }
    });
    const distFileA = fs.readFileSync(path.join(tempDist, decodeURIComponent(new URL(ogImgA).pathname).replace(/^\/+/, '')));
    const distFileB = fs.readFileSync(path.join(tempDist, decodeURIComponent(new URL(ogImgB).pathname).replace(/^\/+/, '')));
    assert.equal(distFileA.equals(distFileB), false);
    assert.deepEqual(readImageDimensionsFromBuffer(distFileA, 'image/jpeg'), { width: 1200, height: 630 });
    assert.deepEqual(readImageDimensionsFromBuffer(distFileB, 'image/jpeg'), { width: 1200, height: 630 });
  } finally {
    fs.rmSync(tempDist, { recursive: true, force: true });
    await new Promise<void>((resolve, reject) => srv.close((err) => (err ? reject(err) : resolve())));
  }

  console.log('✓ 13. Verified article-specific URL bottom strip across landscape, square, neutral & long-slug 1200x630 OG images');
}

async function testCloudflareWorkerAndThreeRealArticlePreviews(): Promise<void> {
  // Article 1: 1200x833 (4:3) with distinct top face/head marker (red top band y=20..120) so head-safe framing is proved
  const raw1200x833 = Buffer.alloc(1200 * 833 * 3);
  for (let y = 0; y < 833; y++) {
    for (let x = 0; x < 1200; x++) {
      const idx = (y * 1200 + x) * 3;
      const isHeadBand = y >= 20 && y < 120 && x >= 450 && x < 750;
      raw1200x833[idx] = isHeadBand ? 225 : 34;
      raw1200x833[idx + 1] = isHeadBand ? 45 : 139;
      raw1200x833[idx + 2] = isHeadBand ? 45 : 34;
    }
  }
  const jpg4x3 = await sharp(raw1200x833, { raw: { width: 1200, height: 833, channels: 3 } })
    .jpeg({ quality: 86 })
    .toBuffer();

  // Article 2: 1200x675 (16:9) with long Rwandan slug sharing a distinct teal backdrop
  const jpg16x9 = await sharp({
    create: { width: 1200, height: 675, channels: 3, background: { r: 15, g: 118, b: 110 } }
  })
    .jpeg({ quality: 86 })
    .toBuffer();

  const threePosts: BlogPost[] = [
    {
      id: 'cf_art_1',
      slug: 'umugani-wa-ngundaigice-cya-mbere',
      title: 'Umugani wa Ngunda: Igice cya Mbere',
      excerpt: 'Umugani mugari wa Ngunda n’ibikorwa bye.',
      content: '<p>Igice cya mbere.</p>',
      thumbnailUrl: `data:image/jpeg;base64,${jpg4x3.toString('base64')}`,
      category: 'Culture & Sports',
      author: { name: 'Editor', role: 'Admin' },
      publishedAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-02T10:00:00Z',
      status: 'published'
    },
    {
      id: 'cf_art_2',
      slug: 'perezida-kagame-na-madamu-jeannette-kagame-bakiriwe-numwami-wa-cambodia',
      title: 'Perezida Kagame na Madamu Jeannette Kagame Bakiriwe',
      excerpt: 'Uruzinduko rw’akazi rurangwa n’ubutwererane.',
      content: '<p>Uruzinduko rwagenze neza.</p>',
      thumbnailUrl: `data:image/jpeg;base64,${jpg16x9.toString('base64')}`,
      category: 'National',
      author: { name: 'Editor', role: 'Admin' },
      publishedAt: '2026-12-02T10:00:00Z',
      updatedAt: '2026-12-02T12:00:00Z',
      status: 'published'
    },
    {
      id: 'cf_art_3',
      slug: 'itangazo-rya-minisiteri-yuburezi',
      title: 'Itangazo rya Minisiteri y’Uburezi',
      excerpt: 'Itangazo rireba abanyeshuri n’ababyeyi.',
      content: '<p>Itangazo rikubiyemo amabwiriza mashya.</p>',
      thumbnailUrl: '',
      category: 'Announcements',
      author: { name: 'Editor', role: 'Admin' },
      publishedAt: '2026-12-03T06:00:00Z',
      updatedAt: '2026-12-03T06:00:00Z',
      status: 'published'
    }
  ];

  // Mount SSR server acting as origin / dynamic OG renderer
  const app = createServerApp({
    isProd: false,
    providers: {
      fetchPosts: async () => threePosts,
      fetchBranding: async () => ({ platformTitle: 'ISEZERANO ONLINE' })
    }
  });
  const srv = http.createServer(app);
  await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const rendererBase = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;

  // Mount static pre-rendered Firebase Hosting simulation
  const staticDistDir = fs.mkdtempSync(path.join(os.tmpdir(), 'isezerano-cf-worker-'));
  let staticSrv: http.Server | null = null;

  try {
    fs.writeFileSync(path.join(staticDistDir, 'index.html'), fs.readFileSync('index.html', 'utf8'), 'utf8');
    await prerenderStaticBlogDist({
      distDir: staticDistDir,
      origin: 'https://isezerano.online',
      posts: threePosts,
      branding: { platformTitle: 'ISEZERANO ONLINE' }
    });

    staticSrv = http.createServer((req, res) => {
      const pathname = decodeURIComponent((req.url || '/').split('?')[0]);
      const rel = pathname.replace(/^\/+/, '');
      const candidates = [
        path.join(staticDistDir, rel),
        path.join(staticDistDir, rel, 'index.html')
      ];
      const matched = candidates.find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
      if (!matched) {
        res.statusCode = 404;
        res.end('Not found');
        return;
      }
      const ext = path.extname(matched).toLowerCase();
      res.statusCode = 200;
      res.setHeader(
        'Content-Type',
        ext === '.html' ? 'text/html; charset=utf-8' : ext === '.png' ? 'image/png' : 'image/jpeg'
      );
      res.end(fs.readFileSync(matched));
    });
    await new Promise<void>((resolve) => staticSrv!.listen(0, '127.0.0.1', resolve));
    const hostingBase = `http://127.0.0.1:${(staticSrv.address() as AddressInfo).port}`;

    // Verify 4:3 (1200x833) preserves top head marker inside frame instead of cropping face off
    const ngundaDirectRes = await fetch(`${rendererBase}/blog/${threePosts[0].slug}/__og-image.jpg`);
    assert.equal(ngundaDirectRes.status, 200);
    assert.equal(ngundaDirectRes.headers.get('content-type'), 'image/jpeg');
    const ngundaDirectBuf = Buffer.from(await ngundaDirectRes.arrayBuffer());
    const ngundaPixels = await sharp(ngundaDirectBuf).raw().toBuffer({ resolveWithObject: true });
    assert.equal(ngundaPixels.info.width, 1200);
    assert.equal(ngundaPixels.info.height, 630);
    // Top red head marker in 1200x833 framed card sits near y = 75, x = 600
    const headIdx = (75 * 1200 + 600) * 3;
    assert.ok(
      ngundaPixels.data[headIdx] > 170 && ngundaPixels.data[headIdx + 1] < 80,
      '4:3 photo top head/subject must remain uncropped inside 1200x630 social card'
    );

    // Simulate Cloudflare Worker cache storage & test all 3 distinct article URLs under WhatsApp UA
    const cfCache = new Map<string, Response>();
    const fakeCacheStorage = {
      match: async (req: Request) => cfCache.get(req.url)?.clone() || undefined,
      put: async (req: Request, res: Response) => {
        cfCache.set(req.url, res.clone());
      }
    };

    const collectedWorkerImages = new Set<string>();
    const workerBuffers: Buffer[] = [];

    for (const post of threePosts) {
      const crawlerUas = [
        'WhatsApp/2.23.20.0',
        'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
        'Facebot/1.0',
        'meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)',
        'Twitterbot/1.0',
        'Xbot/1.0'
      ];

      let sharedOgImageForArticle = '';
      for (const ua of crawlerUas) {
        const pageReq = new Request(`https://isezerano.online/blog/${post.slug}`, {
          headers: { 'User-Agent': ua }
        });
        const pageRes = await handleOgWorkerRequest(
          pageReq,
          { FIREBASE_HOSTING_ORIGIN: hostingBase, OG_RENDERER_ORIGIN: rendererBase },
          null,
          { cache: fakeCacheStorage }
        );
        assert.equal(pageRes.status, 200);
        assert.equal(pageRes.headers.get('vary'), 'User-Agent');
        const html = await pageRes.text();
        const ogImg = extractMeta(html, 'property', 'og:image') || '';
        const ogSecureImg = extractMeta(html, 'property', 'og:image:secure_url') || '';
        const ogType = extractMeta(html, 'property', 'og:image:type') || '';
        const ogW = extractMeta(html, 'property', 'og:image:width') || '';
        const ogH = extractMeta(html, 'property', 'og:image:height') || '';
        const twImg = extractMeta(html, 'name', 'twitter:image') || '';
        assert.ok(ogImg.startsWith(`https://isezerano.online/og-blog/${post.slug}-`));
        assert.equal(ogSecureImg, ogImg);
        assert.equal(twImg, ogImg);
        assert.ok(ogType === 'image/jpeg' || ogType === 'image/png');
        assert.equal(ogW, '1200');
        assert.equal(ogH, '630');

        // Verify OG metadata appears near top of <head> before inline/module <script> tags
        const ogIdx = html.indexOf('property="og:image"');
        const firstScriptIdx = html.search(/<script\b/i);
        assert.ok(ogIdx > 0 && (firstScriptIdx === -1 || ogIdx < firstScriptIdx), 'og:image must precede <script> tags in <head>');

        if (!sharedOgImageForArticle) {
          sharedOgImageForArticle = ogImg;
        } else {
          assert.equal(ogImg, sharedOgImageForArticle, `Expected identical og:image across Facebook, WhatsApp & X for ${post.slug}`);
        }
      }

      assert.equal(collectedWorkerImages.has(sharedOgImageForArticle), false);
      collectedWorkerImages.add(sharedOgImageForArticle);

      // 2. Worker /blog/<slug>/__og-image.jpg AND legacy /og-image/<slug> BOTH serve URL-stamped 1200x630 JPEG (GET + HEAD)
      const workerImgReq = new Request(`https://isezerano.online/blog/${post.slug}/__og-image.jpg`, {
        headers: { 'User-Agent': 'WhatsApp/2.23.20.0' }
      });
      const workerImgRes = await handleOgWorkerRequest(
        workerImgReq,
        { FIREBASE_HOSTING_ORIGIN: hostingBase, OG_RENDERER_ORIGIN: rendererBase },
        null,
        { cache: fakeCacheStorage }
      );
      assert.equal(workerImgRes.status, 200);
      assert.equal(workerImgRes.headers.get('content-type'), 'image/jpeg');
      assert.equal(workerImgRes.headers.get('x-og-article-slug'), post.slug);
      const declaredLen = Number(workerImgRes.headers.get('content-length') || '0');
      assert.ok(declaredLen > 1000, 'Expected explicit Content-Length header on Worker image response');

      const buf = Buffer.from(await workerImgRes.arrayBuffer());
      assert.equal(buf.length, declaredLen);
      assert.deepEqual(readImageDimensionsFromBuffer(buf, 'image/jpeg'), { width: 1200, height: 630 });

      const headImgRes = await handleOgWorkerRequest(
        new Request(`https://isezerano.online/blog/${post.slug}/__og-image.jpg`, {
          method: 'HEAD',
          headers: { 'User-Agent': 'facebookexternalhit/1.1' }
        }),
        { FIREBASE_HOSTING_ORIGIN: hostingBase, OG_RENDERER_ORIGIN: rendererBase },
        null,
        { cache: fakeCacheStorage }
      );
      assert.equal(headImgRes.status, 200);
      assert.equal(headImgRes.headers.get('content-type'), 'image/jpeg');
      assert.equal(Number(headImgRes.headers.get('content-length') || '0'), buf.length);
      assert.equal((await headImgRes.arrayBuffer()).byteLength, 0);

      const legacyImgRes = await handleOgWorkerRequest(
        new Request(`https://isezerano.online/og-image/${post.slug}`, {
          headers: { 'User-Agent': 'facebookexternalhit/1.1' }
        }),
        { FIREBASE_HOSTING_ORIGIN: hostingBase, OG_RENDERER_ORIGIN: rendererBase },
        null,
        { cache: fakeCacheStorage }
      );
      assert.equal(legacyImgRes.status, 200);
      assert.equal(legacyImgRes.headers.get('content-type'), 'image/jpeg');
      const legacyBuf = Buffer.from(await legacyImgRes.arrayBuffer());
      assert.deepEqual(readImageDimensionsFromBuffer(legacyBuf, 'image/jpeg'), { width: 1200, height: 630 });

      const { data } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
      let stripTextPixels = 0;
      for (let y = 578; y < 626; y++) {
        for (let x = 100; x < 1100; x++) {
          const i = (y * 1200 + x) * 3;
          if (data[i] > 185 && data[i + 1] > 185 && data[i + 2] > 185) {
            stripTextPixels++;
          }
        }
      }
      assert.ok(stripTextPixels > 150, `Expected visible rendered URL text inside Worker image for ${post.slug}`);

      // Also verify static pre-render emitted dist/blog/<slug>/__og-image.jpg cleanly
      assert.equal(fs.existsSync(path.join(staticDistDir, 'blog', post.slug, '__og-image.jpg')), true);

      workerBuffers.push(buf);
    }

    assert.equal(cfCache.size, 3, 'Each of the 3 articles must use its own isolated Cloudflare cache entry');
    assert.equal(workerBuffers[0].equals(workerBuffers[1]), false);
    assert.equal(workerBuffers[1].equals(workerBuffers[2]), false);
    assert.equal(workerBuffers[0].equals(workerBuffers[2]), false);
  } finally {
    fs.rmSync(staticDistDir, { recursive: true, force: true });
    if (staticSrv) {
      await new Promise<void>((resolve, reject) => staticSrv!.close((err) => (err ? reject(err) : resolve())));
    }
    await new Promise<void>((resolve, reject) => srv.close((err) => (err ? reject(err) : resolve())));
  }

  console.log('✓ 14. Verified Cloudflare Worker isezerano-og-preview-rw-2026 compatibility across Facebook, WhatsApp & X, /__og-image.jpg + /og-image/, HEAD Content-Length & head-safe 4:3 framing across 3 articles');
}

async function run(): Promise<void> {
  testHtmlAndFirebaseConfig();
  await testThreeDistinctArticlesWithCrawlerUserAgents();
  await testCanonicalDomainEnforcementAcrossShareCopySeoAndSsr();
  await testBrandingIsolationAndArticleSafety();
  await testGlobalSeoReliabilityAndProtection();
  await testGenericArticleDescriptionAndImagePermanentRemoval();
  await testOldBannerAndPhraseCannotLeakIntoArticles();
  await testAllFiveSocialPlatformsAndMetadataIntegrity();
  await testWebpTranscodeSmallAndPortraitSocialCards();
  await testLiveSlugFallbackAndSyncWorkflow();
  await testArticleUrlBottomStripOnSocialThumbnails();
  await testCloudflareWorkerAndThreeRealArticlePreviews();
  console.log('\nALL SOCIAL CRAWLER METADATA TESTS PASSED!');
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('SOCIAL CRAWLER METADATA SUITE FAILURE:', err);
    process.exit(1);
  });
