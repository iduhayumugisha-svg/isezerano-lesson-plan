import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { Buffer } from 'node:buffer';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import type { BlogPost } from '../src/types/blog.ts';
import type { WebsiteBrandingSettings } from '../src/types/websiteDesign.ts';
import {
  DEFAULT_PUBLIC_ORIGIN,
  NEUTRAL_ARTICLE_FALLBACK_FILENAME,
  NEUTRAL_ARTICLE_FALLBACK_HEIGHT,
  NEUTRAL_ARTICLE_FALLBACK_WIDTH,
  buildArticleOgDisplayUrl,
  buildNeutralArticleCardWithUrl,
  buildNeutralArticleFallbackPngBuffer,
  buildOptimizedSocialImageAsset,
  computeSocialOgHash8,
  decodeImageDataUri,
  fetchPublishedBlogPostsFromFirestore,
  fetchWebsiteDesignMetadataFromFirestore,
  inferImageMimeFromUrl,
  isGenericBrandingAssetUrl,
  isPublicHttpsImageUrl,
  normalizePublicSiteUrl,
  readImageDimensionsFromBuffer,
  renderBlogArticleHtml,
  renderBlogFallbackShellHtml,
  renderWebsiteDefaultHtml,
  resolveHomepageSocialImageUrl,
  resolvePostThumbnailSource,
  safeFileSlug,
  sniffImageMimeFromBuffer
} from '../server/ogMeta.ts';
import { PUBLIC_SITE_ORIGIN, generateSitemapXml } from './sitemapGenerator.ts';

export interface PrerenderStaticOptions {
  distDir?: string;
  origin?: string;
  posts?: BlogPost[];
  branding?: Partial<WebsiteBrandingSettings> | null;
  homepageLogoUrl?: string;
}

export interface PrerenderStaticResult {
  prerenderedCount: number;
  sitemapUrlCount?: number;
  sitemapPath?: string;
  generatedFiles: Array<{
    slug: string;
    htmlPath: string;
    cleanHtmlPath: string;
    imagePath: string | null;
    ogImageUrl: string;
  }>;
}

async function downloadExternalImageToBuffer(
  imageUrl: string,
  timeoutMs: number = 12000
): Promise<{
  buffer: Buffer;
  mimeType: string;
  ext: string;
  width?: number;
  height?: number;
} | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(imageUrl, {
      signal: controller.signal,
      headers: { Accept: 'image/*' }
    });
    clearTimeout(timer);
    if (!res.ok) return null;

    const rawMime = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (rawMime === 'image/svg+xml' || /\.svg(?:[?#]|$)/i.test(imageUrl)) return null;

    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length === 0) return null;

    const sniffed = sniffImageMimeFromBuffer(buffer);
    let mimeType = '';
    let ext = 'jpg';

    if (sniffed) {
      mimeType = sniffed.mimeType;
      ext = sniffed.ext;
    } else if (
      rawMime === 'image/jpeg' ||
      rawMime === 'image/jpg' ||
      rawMime === 'image/png' ||
      rawMime === 'image/webp' ||
      rawMime === 'image/gif'
    ) {
      mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
      ext =
        mimeType === 'image/png'
          ? 'png'
          : mimeType === 'image/webp'
          ? 'webp'
          : mimeType === 'image/gif'
          ? 'gif'
          : 'jpg';
    } else {
      return null;
    }

    const dims = readImageDimensionsFromBuffer(buffer, mimeType);
    return {
      buffer,
      mimeType,
      ext,
      width: dims.width,
      height: dims.height
    };
  } catch {
    return null;
  }
}

/**
 * Post-build static pre-renderer for Firebase Hosting (Spark free plan).
 * - Cleans stale `dist/blog` and `dist/og-blog` so deleted/unpublished posts never persist.
 * - Generates static `dist/blog/<slug>/index.html`, `dist/blog/<slug>.html`, and
 *   content-hashed `dist/og-blog/<slug>-<hash8>.<ext>` image files for every published article.
 * - Injects matching static HTTPS `og:image`, `og:image:secure_url`, `twitter:image`, and JSON-LD URLs directly into HTML.
 */
export async function prerenderStaticBlogDist(
  options: PrerenderStaticOptions = {}
): Promise<PrerenderStaticResult> {
  const distDir = options.distDir || path.resolve(process.cwd(), 'dist');
  const distIndexPath = path.join(distDir, 'index.html');

  if (!fs.existsSync(distIndexPath)) {
    console.log('[prerenderBlogMeta] dist/index.html not found, skipping.');
    return { prerenderedCount: 0, generatedFiles: [] };
  }

  const templateHtml = fs.readFileSync(distIndexPath, 'utf-8');
  const rawOriginCandidate =
    (options.origin && options.origin.startsWith('https://') ? options.origin : '') ||
    ((process.env.PUBLIC_SITE_URL || '').trim().startsWith('https://')
      ? (process.env.PUBLIC_SITE_URL || '').trim()
      : '');
  let origin = DEFAULT_PUBLIC_ORIGIN;
  if (rawOriginCandidate) {
    try {
      const parsed = new URL(rawOriginCandidate);
      const host = parsed.hostname.toLowerCase();
      if (
        parsed.protocol === 'https:' &&
        !host.endsWith('.firebaseapp.com') &&
        !host.endsWith('.web.app') &&
        !host.startsWith('ais-') &&
        host !== 'localhost' &&
        host !== '127.0.0.1'
      ) {
        origin = parsed.origin;
      }
    } catch {
      origin = DEFAULT_PUBLIC_ORIGIN;
    }
  }

  const [posts, designMeta] = await Promise.all([
    options.posts !== undefined ? Promise.resolve(options.posts) : fetchPublishedBlogPostsFromFirestore(),
    options.branding !== undefined
      ? Promise.resolve({ branding: options.branding, logoUrl: options.homepageLogoUrl || '' })
      : fetchWebsiteDesignMetadataFromFirestore()
  ]);
  const branding = designMeta.branding;
  const resolvedLogoInput =
    options.homepageLogoUrl !== undefined ? options.homepageLogoUrl : designMeta.logoUrl;

  // Remove stale pre-rendered blog artifacts and any unwanted legacy generic OG assets in dist/
  const blogOutDir = path.join(distDir, 'blog');
  const ogImagesDir = path.join(distDir, 'og-blog');
  fs.rmSync(blogOutDir, { recursive: true, force: true });
  fs.rmSync(ogImagesDir, { recursive: true, force: true });
  fs.rmSync(path.join(distDir, 'blog.html'), { force: true });
  for (const staleGeneric of [
    'og-default.jpg',
    'og-default.png',
    'og-default.webp',
    'og-isezerano-online.jpg',
    'og-isezerano-online.png',
    'og-isezerano-online.webp',
    'isezerano-online-logo.jpg',
    'isezerano-online-logo.png',
    'isezerano-online-logo.webp',
    'og-branding.jpg',
    'og-branding.png',
    'og-branding.webp',
    'ISEZERANO Online  Logo.png'
  ]) {
    fs.rmSync(path.join(distDir, staleGeneric), { force: true });
  }

  // Always emit deliberate 1200x630 neutral article fallback PNG in dist/og-blog/
  fs.mkdirSync(ogImagesDir, { recursive: true });
  const neutralFallbackPath = path.join(ogImagesDir, NEUTRAL_ARTICLE_FALLBACK_FILENAME);
  fs.writeFileSync(neutralFallbackPath, buildNeutralArticleFallbackPngBuffer());

  // Resolve and emit homepage's own real branding image (never shared with articles)
  const homepageLogo = resolveHomepageSocialImageUrl(resolvedLogoInput, origin);
  if (homepageLogo.decodedAsset && homepageLogo.fileName) {
    fs.writeFileSync(path.join(ogImagesDir, homepageLogo.fileName), homepageLogo.decodedAsset.buffer);
  }

  // Update root dist/index.html and static /blog index page cleanly
  const updatedRootHtml = renderWebsiteDefaultHtml(
    templateHtml,
    origin,
    branding,
    '/',
    undefined,
    homepageLogo.publicUrl || undefined
  );
  fs.writeFileSync(distIndexPath, updatedRootHtml, 'utf-8');

  const blogIndexHtml = renderWebsiteDefaultHtml(
    templateHtml,
    origin,
    branding,
    '/blog',
    'News & Editorial Articles'
  );
  const blogFallbackHtml = renderBlogFallbackShellHtml(templateHtml, origin, branding);
  fs.mkdirSync(blogOutDir, { recursive: true });
  fs.writeFileSync(path.join(blogOutDir, 'index.html'), blogIndexHtml, 'utf-8');
  fs.writeFileSync(path.join(blogOutDir, 'fallback.html'), blogFallbackHtml, 'utf-8');
  fs.writeFileSync(path.join(distDir, 'blog.html'), blogIndexHtml, 'utf-8');

  const publishedPosts = posts.filter(
    (p) => p && String(p.status || '').trim().toLowerCase() === 'published'
  );

  // Always write dist/sitemap.xml with canonical homepage, public static pages, and published articles only
  const sitemapOutPath = path.join(distDir, 'sitemap.xml');
  const sitemapData = generateSitemapXml({
    origin: origin || PUBLIC_SITE_ORIGIN,
    posts: publishedPosts
  });
  fs.writeFileSync(sitemapOutPath, sitemapData.xml, 'utf-8');

  const manifestOutPath = path.join(distDir, 'blog-og-manifest.json');

  if (publishedPosts.length === 0) {
    fs.writeFileSync(
      manifestOutPath,
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          count: 0,
          posts: []
        },
        null,
        2
      ),
      'utf-8'
    );
    console.log(
      `[prerenderBlogMeta] 0 published posts found; dist/index.html, dist/blog/index.html, and dist/sitemap.xml (${sitemapData.urlCount} URLs) written cleanly.`
    );
    return {
      prerenderedCount: 0,
      sitemapUrlCount: sitemapData.urlCount,
      sitemapPath: sitemapOutPath,
      generatedFiles: []
    };
  }

  const generatedFiles: PrerenderStaticResult['generatedFiles'] = [];

  const disallowedBrandingUrls = [resolvedLogoInput, homepageLogo.publicUrl].filter(
    (u): u is string => Boolean(u && u.trim())
  );

  for (const post of publishedPosts) {
    const rawSlug = (post.slug || post.id || '').trim();
    if (!rawSlug || rawSlug.includes('..') || rawSlug.includes('/') || rawSlug.includes('\\')) continue;
    const fileSlug = safeFileSlug(rawSlug);
    const articleDisplayUrl = buildArticleOgDisplayUrl(post, origin);

    const thumbSrc = resolvePostThumbnailSource(post, disallowedBrandingUrls);
    let staticImageUrl = '';
    let writtenImagePath: string | null = null;
    let imageWidth: number | undefined;
    let imageHeight: number | undefined;
    let imageMimeType: string | undefined;

    if (thumbSrc.startsWith('data:image/')) {
      const decoded = decodeImageDataUri(thumbSrc);
      if (decoded) {
        fs.mkdirSync(ogImagesDir, { recursive: true });
        const optimized = await buildOptimizedSocialImageAsset(decoded.buffer, decoded.mimeType, {
          articleDisplayUrl
        });
        const hash8 = computeSocialOgHash8(decoded.buffer);
        const fileName = `${fileSlug}-${hash8}.${optimized.ext}`;
        writtenImagePath = path.join(ogImagesDir, fileName);
        fs.writeFileSync(writtenImagePath, optimized.buffer);
        staticImageUrl = `${origin}/og-blog/${encodeURIComponent(fileName)}`;
        imageWidth = optimized.width;
        imageHeight = optimized.height;
        imageMimeType = optimized.mimeType;
      }
    } else if (
      isPublicHttpsImageUrl(thumbSrc) &&
      !/\.svg(?:[?#]|$)/i.test(thumbSrc) &&
      !isGenericBrandingAssetUrl(thumbSrc, disallowedBrandingUrls)
    ) {
      const downloaded = await downloadExternalImageToBuffer(thumbSrc);
      if (downloaded) {
        fs.mkdirSync(ogImagesDir, { recursive: true });
        const optimized = await buildOptimizedSocialImageAsset(downloaded.buffer, downloaded.mimeType, {
          articleDisplayUrl
        });
        const hash8 = computeSocialOgHash8(downloaded.buffer);
        const fileName = `${fileSlug}-${hash8}.${optimized.ext}`;
        writtenImagePath = path.join(ogImagesDir, fileName);
        fs.writeFileSync(writtenImagePath, optimized.buffer);
        staticImageUrl = `${origin}/og-blog/${encodeURIComponent(fileName)}`;
        imageWidth = optimized.width;
        imageHeight = optimized.height;
        imageMimeType = optimized.mimeType;
      } else if (inferImageMimeFromUrl(thumbSrc) !== 'image/webp') {
        staticImageUrl = normalizePublicSiteUrl(thumbSrc);
        imageWidth = undefined;
        imageHeight = undefined;
        imageMimeType = undefined;
      }
    } else if (
      thumbSrc.startsWith('/') &&
      !thumbSrc.startsWith('//') &&
      !/\.svg(?:[?#]|$)/i.test(thumbSrc) &&
      !isGenericBrandingAssetUrl(thumbSrc, disallowedBrandingUrls)
    ) {
      staticImageUrl = `${origin}${thumbSrc}`;
    }

    if (!staticImageUrl) {
      fs.mkdirSync(ogImagesDir, { recursive: true });
      const neutralCard = await buildNeutralArticleCardWithUrl(articleDisplayUrl);
      const neutralHash = computeSocialOgHash8(new TextEncoder().encode(articleDisplayUrl));
      const neutralFileName = `${fileSlug}-${neutralHash}.${neutralCard.ext}`;
      writtenImagePath = path.join(ogImagesDir, neutralFileName);
      fs.writeFileSync(writtenImagePath, neutralCard.buffer);
      staticImageUrl = `${origin}/og-blog/${encodeURIComponent(neutralFileName)}`;
      imageWidth = neutralCard.width || NEUTRAL_ARTICLE_FALLBACK_WIDTH;
      imageHeight = neutralCard.height || NEUTRAL_ARTICLE_FALLBACK_HEIGHT;
      imageMimeType = neutralCard.mimeType;
    }

    const articleHtml = renderBlogArticleHtml(templateHtml, post, origin, branding, {
      overrideImageUrl: staticImageUrl || undefined,
      imageWidth,
      imageHeight,
      imageMimeType,
      disallowedUrls: disallowedBrandingUrls
    });

    const resolvedOgImageUrl = staticImageUrl;
    const safeRouteSlug = rawSlug.length <= 240 ? rawSlug : fileSlug;

    const articleDir = path.join(blogOutDir, safeRouteSlug);
    const articleHtmlPath = path.join(articleDir, 'index.html');
    const cleanHtmlPath = path.join(blogOutDir, `${safeRouteSlug}.html`);
    fs.mkdirSync(articleDir, { recursive: true });
    fs.writeFileSync(articleHtmlPath, articleHtml, 'utf-8');
    fs.writeFileSync(cleanHtmlPath, articleHtml, 'utf-8');

    // Also emit URL-stamped 1200x630 __og-image.jpg inside dist/blog/<slug>/ so both /og-blog/ and /blog/<slug>/__og-image.jpg serve the URL-printed image
    let workerAlignedJpegBuffer: Buffer | null = null;
    if (writtenImagePath && fs.existsSync(writtenImagePath)) {
      const generatedBytes = fs.readFileSync(writtenImagePath);
      if (imageMimeType === 'image/jpeg') {
        workerAlignedJpegBuffer = generatedBytes;
      } else {
        try {
          workerAlignedJpegBuffer = await sharp(generatedBytes)
            .flatten({ background: '#0f172a' })
            .jpeg({ quality: 86, mozjpeg: true, chromaSubsampling: '4:2:0' })
            .toBuffer();
        } catch {
          workerAlignedJpegBuffer = generatedBytes;
        }
      }
      fs.writeFileSync(path.join(articleDir, '__og-image.jpg'), workerAlignedJpegBuffer);
    }

    // Also pre-render by post.id and Firestore _docId if distinct from post.slug so ID links resolve statically
    const idCandidates = [
      (post.id || '').trim(),
      ((post as BlogPost & { _docId?: string })._docId || '').trim()
    ];
    for (const rawId of idCandidates) {
      if (
        rawId &&
        rawId !== safeRouteSlug &&
        rawId.length <= 240 &&
        !rawId.includes('..') &&
        !rawId.includes('/') &&
        !rawId.includes('\\')
      ) {
        const idDir = path.join(blogOutDir, rawId);
        fs.mkdirSync(idDir, { recursive: true });
        fs.writeFileSync(path.join(idDir, 'index.html'), articleHtml, 'utf-8');
        fs.writeFileSync(path.join(blogOutDir, `${rawId}.html`), articleHtml, 'utf-8');
        if (workerAlignedJpegBuffer) {
          fs.writeFileSync(path.join(idDir, '__og-image.jpg'), workerAlignedJpegBuffer);
        }
      }
    }

    generatedFiles.push({
      slug: rawSlug,
      htmlPath: articleHtmlPath,
      cleanHtmlPath,
      imagePath: writtenImagePath,
      ogImageUrl: resolvedOgImageUrl
    });
  }

  fs.writeFileSync(
    manifestOutPath,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        count: generatedFiles.length,
        posts: publishedPosts.map((p) => ({
          id: p.id,
          slug: p.slug || p.id,
          updatedAt: p.updatedAt || p.publishedAt || ''
        }))
      },
      null,
      2
    ),
    'utf-8'
  );

  console.log(
    `[prerenderBlogMeta] Pre-rendered ${generatedFiles.length} published blog article page(s), thumbnails, and dist/sitemap.xml (${sitemapData.urlCount} URLs).`
  );
  return {
    prerenderedCount: generatedFiles.length,
    sitemapUrlCount: sitemapData.urlCount,
    sitemapPath: sitemapOutPath,
    generatedFiles
  };
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  prerenderStaticBlogDist().catch((err) => {
    console.warn('[prerenderBlogMeta] Non-fatal pre-render notice:', err);
  });
}
