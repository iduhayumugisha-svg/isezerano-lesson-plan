import { Buffer } from 'node:buffer';
import process from 'node:process';
import zlib from 'node:zlib';
import sharp from 'sharp';
import type { Sharp } from 'sharp';
import type { Request, Response } from 'express';
import type { BlogPost, WebsiteBrandingSettings } from '../src/types/platform';

export const FIREBASE_PROJECT_ID = 'isezerano-news';
export const DEFAULT_PUBLIC_ORIGIN = 'https://isezerano.online';
export const DEFAULT_SITE_TITLE = 'ISEZERANO ONLINE';
export const DEFAULT_SITE_DESCRIPTION =
  'ISEZERANO ONLINE – Independent digital news, breaking updates, features, and community information.';
export const NEUTRAL_ARTICLE_FALLBACK_FILENAME = 'article-neutral-fallback.png';
export const NEUTRAL_ARTICLE_FALLBACK_WIDTH = 1200;
export const NEUTRAL_ARTICLE_FALLBACK_HEIGHT = 630;
export const SOCIAL_OG_IMAGE_WIDTH = 1200;
export const SOCIAL_OG_IMAGE_HEIGHT = 630;
export const SOCIAL_OG_IMAGE_VARIANT_TAG = '|og1200-v3-url';

let cachedNeutralFallbackPng: Buffer | null = null;
const optimizedSocialImageCache = new Map<string, DecodedImageAsset>();

function crc32Bytes(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32Bytes(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

/**
 * Generates a deliberate, lightweight 1200x630 neutral editorial card PNG in pure Node `zlib`.
 * Contains zero legacy branding banners or generic promotional copy.
 */
export function buildNeutralArticleFallbackPngBuffer(): Buffer {
  if (cachedNeutralFallbackPng) return cachedNeutralFallbackPng;

  const width = NEUTRAL_ARTICLE_FALLBACK_WIDTH;
  const height = NEUTRAL_ARTICLE_FALLBACK_HEIGHT;
  const rowSize = 1 + width * 3;
  const raw = Buffer.alloc(rowSize * height);

  for (let y = 0; y < height; y++) {
    const rowStart = y * rowSize;
    raw[rowStart] = 0; // filter type 0
    const isTopAccent = y >= 56 && y < 64;
    const isBottomAccent = y >= height - 64 && y < height - 56;
    const isCenterBand = y >= 298 && y < 332;
    const tY = y / (height - 1);

    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 3;
      const inInnerFrame = x >= 72 && x < width - 72;
      if ((isTopAccent || isBottomAccent) && x >= 72 && x < 292) {
        // Teal accent bar (#0d9488)
        raw[px] = 13;
        raw[px + 1] = 148;
        raw[px + 2] = 136;
      } else if (isCenterBand && inInnerFrame && x < 780) {
        // Subtle neutral placeholder rule (#334155)
        raw[px] = 51;
        raw[px + 1] = 65;
        raw[px + 2] = 85;
      } else {
        // Clean slate gradient (#0f172a -> #1e293b)
        const tX = x / (width - 1);
        const mix = tX * 0.55 + tY * 0.45;
        raw[px] = Math.round(15 + mix * 15);
        raw[px + 1] = Math.round(23 + mix * 18);
        raw[px + 2] = Math.round(42 + mix * 17);
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  cachedNeutralFallbackPng = Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0))
  ]);
  return cachedNeutralFallbackPng;
}

export function getNeutralArticleFallbackImageUrl(origin: string): string {
  return `${origin.replace(/\/+$/, '')}/og-blog/${NEUTRAL_ARTICLE_FALLBACK_FILENAME}`;
}

export function inferImageMimeFromUrl(url: string): string | undefined {
  const clean = String(url || '').split('?')[0].split('#')[0].toLowerCase();
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg';
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.gif')) return 'image/gif';
  return undefined;
}

export interface DecodedImageAsset {
  buffer: Buffer;
  mimeType: string;
  ext: string;
  width?: number;
  height?: number;
}

export interface OgDataProviders {
  fetchPosts?: () => Promise<BlogPost[]>;
  fetchBranding?: () => Promise<Partial<WebsiteBrandingSettings> | null>;
  publicDir?: string;
}

/**
 * Escapes HTML special characters for safe inclusion inside HTML attributes and tags.
 */
export function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Strips HTML tags and normalizes whitespace into a clean plain-text excerpt.
 */
export function extractPlainText(html: string, maxLength: number = 160): string {
  if (!html) return '';
  const plain = html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();

  if (plain.length <= maxLength) return plain;
  return plain.slice(0, maxLength - 1).trimEnd() + '…';
}

export function isPublicHttpsImageUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.length < 12) return false;
  if (
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('file:') ||
    trimmed.includes('localhost') ||
    trimmed.includes('127.0.0.1')
  ) {
    return false;
  }
  return trimmed.startsWith('https://');
}

const GENERIC_BRANDING_ASSET_REGEX =
  /(?:^|\/)(?:og-default|og-isezerano-online|isezerano-online-logo|og-branding|site-logo(?:-[0-9a-f]{8})?|isezerano[-_ %20]+online[-_ %20]+logo)\.(?:jpe?g|png|webp|gif|svg)(?:[?#]|$)/i;

const GENERIC_HOMEPAGE_DISALLOWED_BANNER_REGEX =
  /(?:^|\/)(?:og-default|og-isezerano-online|isezerano-online-logo|og-branding|isezerano[-_ %20]+online[-_ %20]+logo)\.(?:jpe?g|png|webp|gif|svg)(?:[?#]|$)/i;

const GENERIC_SITE_DESC_CORES = [
  'independent digital news breaking updates features and community information',
  'independent digital news and updates',
  'independent digital news updates'
];

const FIREBASE_DEFAULT_HOSTS = new Set([
  'isezerano-news.firebaseapp.com',
  'isezerano-news.web.app'
]);

function normalizeDescForMatch(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/[\u2013\u2014-]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizePublicSiteUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (FIREBASE_DEFAULT_HOSTS.has(host)) {
      return `${DEFAULT_PUBLIC_ORIGIN}${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
    if (parsed.protocol === 'http:' && host === 'isezerano.online') {
      return `${DEFAULT_PUBLIC_ORIGIN}${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {
    // ignore non-absolute URLs
  }
  return trimmed;
}

export function isGenericSiteDescriptionText(
  text: string | null | undefined,
  branding?: Partial<WebsiteBrandingSettings> | null
): boolean {
  if (!text || typeof text !== 'string') return false;
  const trimmed = text.trim();
  if (!trimmed) return false;
  const normalized = normalizeDescForMatch(trimmed);
  if (!normalized) return false;

  for (const core of GENERIC_SITE_DESC_CORES) {
    if (
      normalized === core ||
      normalized === `isezerano online ${core}` ||
      normalized === `isezerano ${core}` ||
      normalized.includes(core)
    ) {
      return true;
    }
  }

  const customSiteDesc = (branding?.websiteDescription || '').trim();
  if (customSiteDesc) {
    const customNorm = normalizeDescForMatch(customSiteDesc);
    if (customNorm && normalized === customNorm) {
      return true;
    }
  }

  return false;
}

export function safeDecodeURIComponent(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function normalizeLookupSlugOrId(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  return safeDecodeURIComponent(raw)
    .trim()
    .replace(/\/+$/, '')
    .replace(/\.html$/i, '')
    .toLowerCase();
}

export function isGenericBrandingAssetUrl(
  url: string | null | undefined,
  disallowedUrls: Array<string | null | undefined> = []
): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  const normalized = normalizePublicSiteUrl(trimmed);
  const decoded = safeDecodeURIComponent(trimmed);
  const decodedNorm = safeDecodeURIComponent(normalized);

  if (
    GENERIC_BRANDING_ASSET_REGEX.test(trimmed) ||
    GENERIC_BRANDING_ASSET_REGEX.test(decoded) ||
    GENERIC_BRANDING_ASSET_REGEX.test(normalized) ||
    GENERIC_BRANDING_ASSET_REGEX.test(decodedNorm)
  ) {
    return true;
  }
  for (const blocked of disallowedUrls) {
    if (typeof blocked !== 'string' || !blocked.trim()) continue;
    const blockedTrimmed = blocked.trim();
    const blockedNorm = normalizePublicSiteUrl(blockedTrimmed);
    if (
      trimmed === blockedTrimmed ||
      normalized === blockedTrimmed ||
      trimmed === blockedNorm ||
      normalized === blockedNorm
    ) {
      return true;
    }
  }
  return false;
}

export function extractRawImageField(field: unknown): string {
  if (typeof field === 'string') return field.trim();
  if (field && typeof field === 'object') {
    const obj = field as Record<string, unknown>;
    const candidate = obj.url ?? obj.src ?? obj.secure_url ?? obj.href;
    if (typeof candidate === 'string') return candidate.trim();
  }
  return '';
}

export function normalizePersistentImageSrc(rawSrc: string | null | undefined): string {
  if (!rawSrc || typeof rawSrc !== 'string') return '';
  const trimmed = rawSrc.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('blob:') || trimmed.startsWith('file:')) return '';
  if (trimmed.includes('localhost') || trimmed.includes('127.0.0.1')) return '';
  if (trimmed.startsWith('data:image/')) {
    return trimmed.includes(';base64,') ? trimmed : '';
  }
  if (trimmed.startsWith('//')) {
    const upgraded = `https:${trimmed}`;
    return upgraded.length >= 12 ? upgraded : '';
  }
  if (trimmed.startsWith('http://')) {
    const upgraded = 'https://' + trimmed.slice(7);
    return upgraded.length >= 12 ? upgraded : '';
  }
  if (trimmed.startsWith('https://')) {
    return trimmed.length >= 12 ? trimmed : '';
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && trimmed.length > 1) {
    return trimmed;
  }
  return '';
}

function getServerHtmlAttr(tag: string, attrName: string): string {
  const doubleMatch = tag.match(new RegExp(`\\b${attrName}\\s*=\\s*"([^"]*)"`, 'i'));
  if (doubleMatch) return doubleMatch[1];
  const singleMatch = tag.match(new RegExp(`\\b${attrName}\\s*=\\s*'([^']*)'`, 'i'));
  if (singleMatch) return singleMatch[1];
  const unquotedMatch = tag.match(new RegExp(`\\b${attrName}\\s*=\\s*([^\\s"'=<>` + '`]+)', 'i'));
  if (unquotedMatch) return unquotedMatch[1];
  return '';
}

function parseServerPixelDim(raw: string): number | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed.endsWith('%')) return null;
  const numMatch = trimmed.match(/^(\d+(?:\.\d+)?)(?:px)?$/);
  if (!numMatch) return null;
  return Number(numMatch[1]);
}

export function isDecorativeOrIconImgTag(tag: string, normalizedSrc: string): boolean {
  const lowerSrc = normalizedSrc.toLowerCase();
  if (
    lowerSrc.startsWith('data:image/svg+xml') ||
    /\.svg(?:$|\?)/i.test(lowerSrc) ||
    isGenericBrandingAssetUrl(normalizedSrc)
  ) {
    return true;
  }

  const ariaHidden = getServerHtmlAttr(tag, 'aria-hidden').toLowerCase();
  if (ariaHidden === 'true') return true;

  const roleAttr = getServerHtmlAttr(tag, 'role').toLowerCase();
  if (roleAttr === 'presentation' || roleAttr === 'none') return true;

  if (/\bdata-(?:decorative|icon|emoji)\s*=\s*["']?true["']?/i.test(tag)) {
    return true;
  }

  const widthAttr = parseServerPixelDim(getServerHtmlAttr(tag, 'width'));
  const heightAttr = parseServerPixelDim(getServerHtmlAttr(tag, 'height'));
  if ((widthAttr !== null && widthAttr < 40) || (heightAttr !== null && heightAttr < 40)) {
    return true;
  }

  const styleAttr = getServerHtmlAttr(tag, 'style');
  if (styleAttr) {
    const styleW = styleAttr.match(/(?:^|;)\s*width\s*:\s*(\d+(?:\.\d+)?)px/i);
    const styleH = styleAttr.match(/(?:^|;)\s*height\s*:\s*(\d+(?:\.\d+)?)px/i);
    if ((styleW && Number(styleW[1]) < 40) || (styleH && Number(styleH[1]) < 40)) {
      return true;
    }
  }

  const isBlogEditorImage = /\bdata-(?:size-preset|width|height|align)\s*=/i.test(tag);
  if (!isBlogEditorImage) {
    const classAttr = getServerHtmlAttr(tag, 'class');
    const idAttr = getServerHtmlAttr(tag, 'id');
    if (
      /\b(emoji|twemoji|wp-smiley|icon|favicon|badge|decorative|spacer|avatar-icon|logo)\b/i.test(
        `${classAttr} ${idAttr}`
      )
    ) {
      return true;
    }
    if (
      /(?:favicon|\/icons?\/|twemoji|wp-includes\/images\/|1x1|pixel\.|(?:^|\/|[-_])logo(?:[-_.]|$))/i.test(
        lowerSrc
      ) ||
      isGenericBrandingAssetUrl(normalizedSrc)
    ) {
      return true;
    }
  }

  return false;
}

export function extractFirstContentImage(
  htmlContent: string | null | undefined,
  disallowedUrls: Array<string | null | undefined> = []
): string {
  if (!htmlContent || typeof htmlContent !== 'string') return '';
  const imgTagRegex = /<img\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = imgTagRegex.exec(htmlContent)) !== null) {
    const tag = match[0];
    const candidates = [
      getServerHtmlAttr(tag, 'src'),
      getServerHtmlAttr(tag, 'data-src'),
      getServerHtmlAttr(tag, 'data-lazy-src'),
      getServerHtmlAttr(tag, 'data-original'),
      getServerHtmlAttr(tag, 'srcset').split(',')[0]?.trim().split(/\s+/)[0] || ''
    ];
    for (const rawCandidate of candidates) {
      const normalized = normalizePersistentImageSrc(rawCandidate);
      if (
        normalized &&
        !isDecorativeOrIconImgTag(tag, normalized) &&
        !isGenericBrandingAssetUrl(normalized, disallowedUrls)
      ) {
        return normalized;
      }
    }
  }
  return '';
}

export function resolveExplicitPostCoverSource(
  post?: Partial<BlogPost> | null,
  disallowedUrls: Array<string | null | undefined> = []
): string {
  if (!post) return '';
  const fields: unknown[] = [
    post.thumbnailUrl,
    post.featuredImage,
    post.coverImage,
    post.imageUrl,
    post.bannerImage,
    post.image
  ];
  for (const field of fields) {
    const norm = normalizePersistentImageSrc(extractRawImageField(field));
    if (
      norm &&
      !norm.toLowerCase().startsWith('data:image/svg+xml') &&
      !/\.svg(?:[?#]|$)/i.test(norm) &&
      !isGenericBrandingAssetUrl(norm, disallowedUrls)
    ) {
      return norm;
    }
  }
  return '';
}

/**
 * Resolves a single post's authoritative thumbnail source (identical to client `getSingleArticleThumbnailUrl`):
 * 1. Explicit custom cover ONLY when `post.thumbnailIsCustomOverride === true` and an explicit cover field is valid.
 * 2. Otherwise, always prefer the first actual non-decorative article image inside `post.content`.
 * 3. Otherwise, fall back to valid `thumbnailUrl` / `featuredImage` / `coverImage` / `image`.
 * 4. Otherwise, return '' (omits article-specific social image metadata rather than substituting a generic branding image).
 */
export function resolvePostThumbnailSource(
  post?: Partial<BlogPost> | null,
  disallowedUrls: Array<string | null | undefined> = []
): string {
  if (!post) return '';
  const explicit = resolveExplicitPostCoverSource(post, disallowedUrls);
  if (post.thumbnailIsCustomOverride === true && explicit) {
    return explicit;
  }
  if (post.content) {
    const firstContentImg = extractFirstContentImage(post.content, disallowedUrls);
    if (firstContentImg) return firstContentImg;
  }
  return explicit;
}

/**
 * Sniffs binary image magic headers so downloads with `application/octet-stream` Content-Type still resolve accurately.
 */
export function sniffImageMimeFromBuffer(
  buffer: Buffer
): { mimeType: string; ext: string } | null {
  if (!buffer || buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: 'jpg' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { mimeType: 'image/png', ext: 'png' };
  }
  // GIF: GIF87a / GIF89a
  const hdr6 = buffer.subarray(0, 6).toString('ascii');
  if (hdr6 === 'GIF87a' || hdr6 === 'GIF89a') {
    return { mimeType: 'image/gif', ext: 'gif' };
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', ext: 'webp' };
  }

  return null;
}

/**
 * Parses JPEG, PNG, GIF, or WebP pixel dimensions cleanly from binary image headers.
 */
export function readImageDimensionsFromBuffer(
  buffer: Buffer,
  mimeType: string
): { width?: number; height?: number } {
  try {
    if (mimeType === 'image/png' && buffer.length >= 24) {
      if (
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47
      ) {
        const width = buffer.readUInt32BE(16);
        const height = buffer.readUInt32BE(20);
        if (width > 0 && height > 0) return { width, height };
      }
    }

    if (mimeType === 'image/gif' && buffer.length >= 10) {
      const hdr = buffer.subarray(0, 6).toString('ascii');
      if (hdr === 'GIF87a' || hdr === 'GIF89a') {
        const width = buffer.readUInt16LE(6);
        const height = buffer.readUInt16LE(8);
        if (width > 0 && height > 0) return { width, height };
      }
    }

    if (
      mimeType === 'image/webp' &&
      buffer.length >= 30 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      const chunk = buffer.subarray(12, 16).toString('ascii');
      if (chunk === 'VP8X' && buffer.length >= 30) {
        const width = 1 + (buffer[24] | (buffer[25] << 8) | (buffer[26] << 16));
        const height = 1 + (buffer[27] | (buffer[28] << 8) | (buffer[29] << 16));
        if (width > 0 && height > 0) return { width, height };
      } else if (chunk === 'VP8 ' && buffer.length >= 30) {
        const width = buffer.readUInt16LE(26) & 0x3fff;
        const height = buffer.readUInt16LE(28) & 0x3fff;
        if (width > 0 && height > 0) return { width, height };
      } else if (chunk === 'VP8L' && buffer.length >= 25) {
        const bits = buffer.readUInt32LE(21);
        const width = (bits & 0x3fff) + 1;
        const height = ((bits >> 14) & 0x3fff) + 1;
        if (width > 0 && height > 0) return { width, height };
      }
    }

    if (
      (mimeType === 'image/jpeg' || mimeType === 'image/jpg') &&
      buffer.length >= 4 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8
    ) {
      let offset = 2;
      while (offset + 9 < buffer.length) {
        if (buffer[offset] !== 0xff) {
          offset++;
          continue;
        }
        const marker = buffer[offset + 1];
        if (
          (marker >= 0xc0 && marker <= 0xc3) ||
          (marker >= 0xc5 && marker <= 0xc7) ||
          (marker >= 0xc9 && marker <= 0xcb) ||
          (marker >= 0xcd && marker <= 0xcf)
        ) {
          const height = buffer.readUInt16BE(offset + 5);
          const width = buffer.readUInt16BE(offset + 7);
          if (width > 0 && height > 0) return { width, height };
          break;
        }
        if (marker === 0xd9 || marker === 0xda) break;
        if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
          offset += 2;
          continue;
        }
        const segmentLength = buffer.readUInt16BE(offset + 2);
        if (segmentLength < 2) break;
        offset += 2 + segmentLength;
      }
    }
  } catch {
    // ignore malformed header
  }
  return {};
}

export function safeFileSlug(rawSlug: string): string {
  const cleaned = String(rawSlug || '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleaned) return 'article';
  if (cleaned.length <= 140) return cleaned;
  const suffix = computeBytesHash8(new TextEncoder().encode(cleaned));
  return `${cleaned.slice(0, 130).replace(/-+$/g, '')}-${suffix}`;
}

export function computeBytesHash8(bytes: Uint8Array): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function computeSocialOgHash8(bytes: Uint8Array): string {
  const tagBytes = new TextEncoder().encode(SOCIAL_OG_IMAGE_VARIANT_TAG);
  const combined = new Uint8Array(bytes.length + tagBytes.length);
  combined.set(bytes, 0);
  combined.set(tagBytes, bytes.length);
  return computeBytesHash8(combined);
}

export function resolveSocialOutputFormat(sourceMime: string): {
  mimeType: 'image/jpeg' | 'image/png';
  ext: 'jpg' | 'png';
} {
  if (String(sourceMime || '').toLowerCase() === 'image/png') {
    return { mimeType: 'image/png', ext: 'png' };
  }
  return { mimeType: 'image/jpeg', ext: 'jpg' };
}

/**
 * Builds the canonical human-readable article URL string printed along the bottom of every
 * generated social preview thumbnail (e.g. `isezerano.online/blog/example-article`).
 * Strips scheme, query/tracking parameters, and fragments; safely encodes non-ASCII slugs.
 */
export function buildArticleOgDisplayUrl(
  postOrSlug: Partial<BlogPost> | string | null | undefined,
  origin: string = DEFAULT_PUBLIC_ORIGIN
): string {
  let host = 'isezerano.online';
  try {
    const cleanOrigin = String(origin || DEFAULT_PUBLIC_ORIGIN).trim().replace(/\/+$/, '');
    const parsedOrigin = new URL(cleanOrigin.startsWith('http') ? cleanOrigin : `https://${cleanOrigin}`);
    const parsedHost = parsedOrigin.hostname.toLowerCase();
    if (
      parsedHost &&
      !FIREBASE_DEFAULT_HOSTS.has(parsedHost) &&
      !parsedHost.startsWith('ais-') &&
      parsedHost !== 'localhost' &&
      parsedHost !== '127.0.0.1'
    ) {
      host = parsedOrigin.host;
    }
  } catch {
    host = 'isezerano.online';
  }

  const rawInput =
    typeof postOrSlug === 'string'
      ? postOrSlug
      : postOrSlug?.slug || postOrSlug?.id || 'article';
  const withoutOrigin = String(rawInput || 'article').replace(/^https?:\/\/[^/?#]+/i, '');
  const cleanedSlug = safeDecodeURIComponent(withoutOrigin)
    .split('?')[0]
    .split('#')[0]
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/^blog\//i, '')
    .replace(/\.html$/i, '');

  const encodedSlug = encodeURIComponent(cleanedSlug || 'article');
  return `${host}/blog/${encodedSlug}`;
}

function splitDisplayUrlIntoTwoBalancedLines(displayUrl: string): [string, string] {
  const len = displayUrl.length;
  const targetMid = Math.floor(len * 0.52);
  let bestSplit = -1;
  let bestDist = Infinity;

  for (let i = 18; i < len - 12; i++) {
    const ch = displayUrl[i];
    if (ch === '-' || ch === '/') {
      const dist = Math.abs(i - targetMid);
      if (dist < bestDist) {
        bestDist = dist;
        bestSplit = i + 1;
      }
    }
  }

  if (bestSplit === -1) {
    bestSplit = Math.ceil(len / 2);
  }

  return [displayUrl.slice(0, bestSplit), displayUrl.slice(bestSplit)];
}

/**
 * Generates an SVG overlay containing a subtle dark semi-transparent horizontal strip along
 * the bottom edge of the 1200x630 thumbnail with crisp, mobile-readable canonical URL text.
 */
export function buildBottomUrlStripSvg(
  articleDisplayUrl: string,
  canvasW: number = SOCIAL_OG_IMAGE_WIDTH,
  canvasH: number = SOCIAL_OG_IMAGE_HEIGHT
): { svgBuffer: Buffer; stripHeight: number } {
  const cleanUrl = String(articleDisplayUrl || '').trim();
  const maxTextWidth = canvasW - 72; // 36px safe margin on both sides
  const needsTwoLines = cleanUrl.length > 105;

  if (!needsTwoLines) {
    const stripHeight = 56;
    const stripTop = canvasH - stripHeight;
    const estSize = Math.floor(maxTextWidth / Math.max(1, cleanUrl.length * 0.58));
    const fontSize = Math.max(15, Math.min(25, estSize));
    const textY = Math.round(stripTop + stripHeight / 2 + fontSize * 0.35);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="${canvasH}" viewBox="0 0 ${canvasW} ${canvasH}">
      <rect x="0" y="${stripTop}" width="${canvasW}" height="${stripHeight}" fill="#090e1a" fill-opacity="0.84" />
      <rect x="0" y="${stripTop}" width="${canvasW}" height="1" fill="#ffffff" fill-opacity="0.18" />
      <text x="${Math.round(canvasW / 2)}" y="${textY}" text-anchor="middle" fill="#f8fafc" font-family="'Noto Sans', 'Liberation Sans', 'DejaVu Sans', Arial, sans-serif" font-size="${fontSize}" font-weight="600" letter-spacing="0.2">${escapeHtml(cleanUrl)}</text>
    </svg>`;
    return { svgBuffer: Buffer.from(svg, 'utf-8'), stripHeight };
  }

  const [line1, line2] = splitDisplayUrlIntoTwoBalancedLines(cleanUrl);
  const longestLine = Math.max(line1.length, line2.length, 1);
  const estSize = Math.floor(maxTextWidth / (longestLine * 0.58));
  const fontSize = Math.max(12, Math.min(20, estSize));
  const stripHeight = 76;
  const stripTop = canvasH - stripHeight;
  const lineGap = Math.round(fontSize * 1.32);
  const line1Y = Math.round(stripTop + stripHeight / 2 - lineGap * 0.25);
  const line2Y = line1Y + lineGap;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="${canvasH}" viewBox="0 0 ${canvasW} ${canvasH}">
    <rect x="0" y="${stripTop}" width="${canvasW}" height="${stripHeight}" fill="#090e1a" fill-opacity="0.85" />
    <rect x="0" y="${stripTop}" width="${canvasW}" height="1" fill="#ffffff" fill-opacity="0.18" />
    <text x="${Math.round(canvasW / 2)}" y="${line1Y}" text-anchor="middle" fill="#f8fafc" font-family="'Noto Sans', 'Liberation Sans', 'DejaVu Sans', Arial, sans-serif" font-size="${fontSize}" font-weight="600" letter-spacing="0.15">${escapeHtml(line1)}</text>
    <text x="${Math.round(canvasW / 2)}" y="${line2Y}" text-anchor="middle" fill="#f8fafc" font-family="'Noto Sans', 'Liberation Sans', 'DejaVu Sans', Arial, sans-serif" font-size="${fontSize}" font-weight="600" letter-spacing="0.15">${escapeHtml(line2)}</text>
  </svg>`;
  return { svgBuffer: Buffer.from(svg, 'utf-8'), stripHeight };
}

/**
 * Generates a 1200x630 neutral editorial PNG card stamped with the article's canonical URL
 * along the bottom when an article has no featured or inline image.
 */
export async function buildNeutralArticleCardWithUrl(
  articleDisplayUrl?: string
): Promise<DecodedImageAsset> {
  const basePng = buildNeutralArticleFallbackPngBuffer();
  const cleanUrl = (articleDisplayUrl || '').trim();
  if (!cleanUrl) {
    return {
      buffer: basePng,
      mimeType: 'image/png',
      ext: 'png',
      width: NEUTRAL_ARTICLE_FALLBACK_WIDTH,
      height: NEUTRAL_ARTICLE_FALLBACK_HEIGHT
    };
  }

  const cacheKey = `neutral-url:${cleanUrl}`;
  const cached = optimizedSocialImageCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  try {
    const { svgBuffer } = buildBottomUrlStripSvg(
      cleanUrl,
      NEUTRAL_ARTICLE_FALLBACK_WIDTH,
      NEUTRAL_ARTICLE_FALLBACK_HEIGHT
    );
    const outBuffer = await sharp(basePng)
      .composite([{ input: svgBuffer, top: 0, left: 0 }])
      .png({ compressionLevel: 9, palette: true })
      .toBuffer();

    const result: DecodedImageAsset = {
      buffer: outBuffer,
      mimeType: 'image/png',
      ext: 'png',
      width: NEUTRAL_ARTICLE_FALLBACK_WIDTH,
      height: NEUTRAL_ARTICLE_FALLBACK_HEIGHT
    };
    if (optimizedSocialImageCache.size >= 64) {
      const oldestKey = optimizedSocialImageCache.keys().next().value;
      if (oldestKey) optimizedSocialImageCache.delete(oldestKey);
    }
    optimizedSocialImageCache.set(cacheKey, result);
    return result;
  } catch {
    return {
      buffer: basePng,
      mimeType: 'image/png',
      ext: 'png',
      width: NEUTRAL_ARTICLE_FALLBACK_WIDTH,
      height: NEUTRAL_ARTICLE_FALLBACK_HEIGHT
    };
  }
}

/**
 * Generates an optimized 1200x630 JPEG/PNG social card from any raster source (WebP, JPEG, PNG, GIF):
 * - Never outputs WebP so WhatsApp, Facebook, Telegram, X, and LinkedIn previews render consistently.
 * - Preserves small images (e.g., 255x197) at natural pixel detail inside a crisp framed editorial card
 *   over a matching darkened blur backdrop instead of blurry upscaling.
 * - Frames portrait/square images without slicing off heads/subjects.
 * - Crops landscape images to 1200x630 using smart focal-point detection.
 * - Prints the individual article's canonical URL in a subtle dark semi-transparent strip along the bottom.
 * - Falls back gracefully for tiny synthetic test header stubs that lack pixel scan data.
 */
export async function buildOptimizedSocialImageAsset(
  sourceBuffer: Buffer,
  sourceMimeType: string,
  options?: { articleDisplayUrl?: string; forceJpeg?: boolean }
): Promise<DecodedImageAsset> {
  const target = options?.forceJpeg
    ? ({ mimeType: 'image/jpeg', ext: 'jpg' } as const)
    : resolveSocialOutputFormat(sourceMimeType);
  const articleDisplayUrl = (options?.articleDisplayUrl || '').trim();
  const cacheKey = `${computeSocialOgHash8(sourceBuffer)}:${target.mimeType}:${articleDisplayUrl}`;
  const cached = optimizedSocialImageCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  try {
    const { data: rotatedPngBuf, info } = await sharp(sourceBuffer, { failOn: 'error' })
      .rotate()
      .png()
      .toBuffer({ resolveWithObject: true });

    const origW = info.width || 0;
    const origH = info.height || 0;
    if (origW <= 0 || origH <= 0) {
      throw new Error('Zero pixel dimensions');
    }

    const canvasW = SOCIAL_OG_IMAGE_WIDTH;
    const canvasH = SOCIAL_OG_IMAGE_HEIGHT;
    const isSmallLowRes = origW < 500 || origH < 320;
    // Preserve 3:2, 4:3, square, and portrait photos uncropped in a clean frame so faces/heads are never sliced off
    const isPortraitOrTall = origH > origW * 0.62;

    const urlStrip = articleDisplayUrl
      ? buildBottomUrlStripSvg(articleDisplayUrl, canvasW, canvasH)
      : null;
    const stripHeight = urlStrip?.stripHeight || 0;

    let composedPipeline: Sharp;

    if (isSmallLowRes || isPortraitOrTall) {
      // Preserve small images at native resolution (no blurry upscaling) or scale tall/4:3/3:2 images safely
      // Keep the entire framed photograph cleanly above the bottom URL strip so nothing is covered.
      const usableH = canvasH - stripHeight;
      const maxFgW = isSmallLowRes ? 1040 : 1060;
      const maxFgH = isSmallLowRes ? Math.min(440, usableH - 56) : Math.min(504, usableH - 40);
      const { data: fgBuf, info: fgInfo } = await sharp(rotatedPngBuf)
        .resize({
          width: maxFgW,
          height: maxFgH,
          fit: 'inside',
          withoutEnlargement: true,
          kernel: sharp.kernel.lanczos3
        })
        .png()
        .toBuffer({ resolveWithObject: true });

      const fgW = fgInfo.width;
      const fgH = fgInfo.height;
      const pad = isSmallLowRes ? 18 : 12;
      const frameW = fgW + pad * 2;
      const frameH = fgH + pad * 2;
      const frameLeft = Math.round((canvasW - frameW) / 2);
      const frameTop = Math.max(12, Math.round((usableH - frameH) / 2));

      const overlaySvg = Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="${canvasH}" viewBox="0 0 ${canvasW} ${canvasH}">
          <defs>
            <filter id="cardShadow" x="-15%" y="-15%" width="130%" height="130%">
              <feDropShadow dx="0" dy="10" stdDeviation="18" flood-color="#020617" flood-opacity="0.58" />
            </filter>
          </defs>
          <rect width="${canvasW}" height="${canvasH}" fill="#0f172a" fill-opacity="0.36" />
          <rect x="0" y="0" width="${canvasW}" height="5" fill="#0d9488" />
          <rect x="${frameLeft}" y="${frameTop}" width="${frameW}" height="${frameH}" rx="12" ry="12" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5" filter="url(#cardShadow)" />
        </svg>`,
        'utf-8'
      );

      const composites: Array<{ input: Buffer; top: number; left: number }> = [
        { input: overlaySvg, top: 0, left: 0 },
        { input: fgBuf, top: frameTop + pad, left: frameLeft + pad }
      ];
      if (urlStrip) {
        composites.push({ input: urlStrip.svgBuffer, top: 0, left: 0 });
      }

      composedPipeline = sharp(rotatedPngBuf)
        .resize(canvasW, canvasH, { fit: 'cover', position: 'centre' })
        .blur(36)
        .modulate({ brightness: 0.38, saturation: 1.08 })
        .composite(composites);
    } else {
      // Wide landscape photo (16:9 / 1.91:1): keep upper subjects/faces safe with north/centre gravity + bottom URL strip
      const cropPosition = origH > origW * 0.54 ? 'north' : 'centre';
      let pipeline = sharp(rotatedPngBuf).resize(canvasW, canvasH, {
        fit: 'cover',
        position: cropPosition,
        kernel: sharp.kernel.lanczos3
      });
      if (origW < 950) {
        pipeline = pipeline.sharpen({ sigma: 0.6, m1: 0.5, m2: 1.4 });
      }
      if (urlStrip) {
        pipeline = pipeline.composite([{ input: urlStrip.svgBuffer, top: 0, left: 0 }]);
      }
      composedPipeline = pipeline;
    }

    const outBuffer =
      target.mimeType === 'image/png'
        ? await composedPipeline
            .png({ compressionLevel: 9, palette: true })
            .toBuffer()
        : await composedPipeline
            .flatten({ background: '#0f172a' })
            .jpeg({ quality: 86, mozjpeg: true, chromaSubsampling: '4:2:0' })
            .toBuffer();

    const result: DecodedImageAsset = {
      buffer: outBuffer,
      mimeType: target.mimeType,
      ext: target.ext,
      width: canvasW,
      height: canvasH
    };

    if (optimizedSocialImageCache.size >= 64) {
      const oldestKey = optimizedSocialImageCache.keys().next().value;
      if (oldestKey) optimizedSocialImageCache.delete(oldestKey);
    }
    optimizedSocialImageCache.set(cacheKey, result);
    return result;
  } catch {
    const normMime = String(sourceMimeType || '').toLowerCase();
    if (normMime === 'image/jpeg' || normMime === 'image/jpg' || normMime === 'image/png') {
      const safeMime = normMime === 'image/png' ? 'image/png' : 'image/jpeg';
      const dims = readImageDimensionsFromBuffer(sourceBuffer, safeMime);
      return {
        buffer: sourceBuffer,
        mimeType: safeMime,
        ext: safeMime === 'image/png' ? 'png' : 'jpg',
        width: dims.width,
        height: dims.height
      };
    }

    return buildNeutralArticleCardWithUrl(articleDisplayUrl);
  }
}

/**
 * Decodes a `data:image/<mime>;base64,<payload>` string into a binary Buffer and MIME metadata.
 */
export function decodeImageDataUri(dataUri: string): DecodedImageAsset | null {
  if (!dataUri || typeof dataUri !== 'string') return null;
  const match = dataUri.match(
    /^data:(image\/[a-zA-Z0-9.+-]+)(?:;[a-zA-Z0-9=_-]+)*;base64,([A-Za-z0-9+/=\s]+)$/i
  );
  if (!match) return null;

  const rawMime = match[1].toLowerCase();
  const base64Data = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(base64Data, 'base64');
  if (buffer.length === 0) return null;

  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  if (mimeType === 'image/svg+xml') {
    // Social crawlers (WhatsApp, Facebook, Telegram) do not render SVG og:image files
    return null;
  }

  const ext =
    mimeType === 'image/png'
      ? 'png'
      : mimeType === 'image/webp'
      ? 'webp'
      : mimeType === 'image/gif'
      ? 'gif'
      : 'jpg';

  const dims = readImageDimensionsFromBuffer(buffer, mimeType);
  return {
    buffer,
    mimeType,
    ext,
    width: dims.width,
    height: dims.height
  };
}

/**
 * Converts a Cloud Firestore REST API Value object into plain JS types.
 */
function parseFirestoreRestValue(val: Record<string, any> | undefined): any {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    const values = val.arrayValue?.values || [];
    return values.map((v: any) => parseFirestoreRestValue(v));
  }
  if ('mapValue' in val) {
    const out: Record<string, any> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = parseFirestoreRestValue(v as Record<string, any>);
    }
    return out;
  }
  return undefined;
}

function parseFirestoreDocument(docJson: { name?: string; fields?: Record<string, any> }): Record<string, any> {
  const out: Record<string, any> = {};
  const fields = docJson.fields || {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = parseFirestoreRestValue(v);
  }
  const docId = docJson.name ? docJson.name.split('/').pop() || '' : '';
  if (docId) {
    out._docId = docId;
  }
  if (!out.id && docId) {
    out.id = docId;
  }
  return out;
}

// Short TTL cache so rapid crawler bursts (WhatsApp + Facebook fetching HTML + image within 1s)
// avoid redundant Firestore REST calls while still reflecting updates promptly.
let postsCache: { data: BlogPost[]; fetchedAt: number } | null = null;
let designMetaCache: {
  data: { branding: Partial<WebsiteBrandingSettings> | null; logoUrl: string };
  fetchedAt: number;
} | null = null;
const CACHE_TTL_MS = 10_000;

export function clearOgMetaCache(): void {
  postsCache = null;
  designMetaCache = null;
}

/**
 * Fetches published Blog posts from public Cloud Firestore REST API (no secret credentials required).
 * Retries transient errors with adaptive page sizing and never caches partial/failed fetches.
 */
export async function fetchPublishedBlogPostsFromFirestore(
  projectId: string = FIREBASE_PROJECT_ID,
  timeoutMs: number = 15000,
  options: { bypassCache?: boolean } = {}
): Promise<BlogPost[]> {
  if (!options.bypassCache && postsCache && Date.now() - postsCache.fetchedAt < CACHE_TTL_MS) {
    return postsCache.data;
  }

  const allPosts: BlogPost[] = [];
  let pageToken = '';
  let currentPageSize = 25;
  let completedAllPages = false;

  const fetchPageWithRetry = async (
    token: string,
    pageSize: number
  ): Promise<{
    documents?: Array<{ name?: string; fields?: Record<string, any> }>;
    nextPageToken?: string;
  } | null> => {
    const url = new URL(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/posts`
    );
    url.searchParams.set('pageSize', String(pageSize));
    if (token) {
      url.searchParams.set('pageToken', token);
    }

    for (let attempt = 1; attempt <= 3; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(url.toString(), {
          signal: controller.signal,
          headers: { Accept: 'application/json' }
        });
        clearTimeout(timer);
        if (!res.ok) {
          console.warn(`[SEO/OG] Firestore REST page fetch HTTP ${res.status} (attempt ${attempt}, pageSize=${pageSize}).`);
          if (attempt < 3 && (res.status >= 500 || res.status === 429 || res.status === 413)) {
            if (res.status === 413 && currentPageSize > 10) {
              currentPageSize = 10;
              url.searchParams.set('pageSize', '10');
            }
            await new Promise((r) => setTimeout(r, 350 * attempt));
            continue;
          }
          return null;
        }
        return (await res.json()) as {
          documents?: Array<{ name?: string; fields?: Record<string, any> }>;
          nextPageToken?: string;
        };
      } catch (err) {
        clearTimeout(timer);
        if (attempt < 3) {
          if (currentPageSize > 10) {
            currentPageSize = 10;
            url.searchParams.set('pageSize', '10');
          }
          await new Promise((r) => setTimeout(r, 350 * attempt));
          continue;
        }
        throw err;
      }
    }
    return null;
  };

  try {
    let pageFailed = false;
    do {
      const json = await fetchPageWithRetry(pageToken, currentPageSize);
      if (!json) {
        pageFailed = true;
        break;
      }

      for (const docItem of json.documents || []) {
        const parsed = parseFirestoreDocument(docItem) as BlogPost;
        if (String(parsed.status || '').trim().toLowerCase() === 'published') {
          allPosts.push({ ...parsed, status: 'published' });
        }
      }

      pageToken = json.nextPageToken || '';
    } while (pageToken);

    completedAllPages = !pageFailed;

    allPosts.sort((a, b) => {
      const tA = Date.parse(a.publishedAt || a.updatedAt || '') || 0;
      const tB = Date.parse(b.publishedAt || b.updatedAt || '') || 0;
      return tB - tA;
    });

    if (completedAllPages) {
      postsCache = { data: allPosts, fetchedAt: Date.now() };
      return allPosts;
    }

    return postsCache?.data && postsCache.data.length >= allPosts.length ? postsCache.data : allPosts;
  } catch (err) {
    console.warn('[SEO/OG] Could not query Firestore posts via REST:', err);
    return postsCache?.data || allPosts;
  }
}

/**
 * Direct single-document Firestore REST fallback lookup by document ID
 * when a freshly published article is not yet present in the short-lived list cache.
 */
export async function fetchSinglePublishedPostByIdFromFirestore(
  docId: string,
  projectId: string = FIREBASE_PROJECT_ID,
  timeoutMs: number = 2500
): Promise<BlogPost | null> {
  const cleanedId = safeDecodeURIComponent(String(docId || '')).trim();
  if (!cleanedId || cleanedId.includes('/') || cleanedId.includes('..') || cleanedId.length > 180) {
    return null;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/posts/${encodeURIComponent(cleanedId)}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as { name?: string; fields?: Record<string, any> };
    const parsed = parseFirestoreDocument(json) as BlogPost;
    if (String(parsed.status || '').trim().toLowerCase() !== 'published') {
      return null;
    }
    return { ...parsed, status: 'published' };
  } catch {
    return null;
  }
}

/**
 * Direct single-article Firestore REST structured query fallback by `slug`
 * when a freshly published article is shared by slug before the short-lived list cache expires.
 */
export async function fetchSinglePublishedPostBySlugFromFirestore(
  slug: string,
  projectId: string = FIREBASE_PROJECT_ID,
  timeoutMs: number = 3000
): Promise<BlogPost | null> {
  const cleanedSlug = safeDecodeURIComponent(String(slug || ''))
    .trim()
    .replace(/\/+$/, '')
    .replace(/\.html$/i, '');
  if (!cleanedSlug || cleanedSlug.includes('/') || cleanedSlug.includes('..') || cleanedSlug.length > 260) {
    return null;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents:runQuery`;
    const res = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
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
              value: { stringValue: cleanedSlug }
            }
          },
          limit: 5
        }
      })
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ document?: { name?: string; fields?: Record<string, any> } }>;
    if (!Array.isArray(rows)) return null;
    for (const row of rows) {
      if (!row?.document) continue;
      const parsed = parseFirestoreDocument(row.document) as BlogPost;
      if (String(parsed.status || '').trim().toLowerCase() === 'published') {
        return { ...parsed, status: 'published' };
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Resolves a published post by slug or ID, automatically bypassing stale list caches and
 * querying Firestore directly by document ID, slug, or uncached full list when a new article is missing.
 */
export async function resolveLivePublishedPostBySlugOrId(
  slugOrId: string | null | undefined,
  initialPosts: BlogPost[],
  projectId: string = FIREBASE_PROJECT_ID
): Promise<BlogPost | null> {
  const cachedMatch = findPublishedPostBySlugOrId(initialPosts, slugOrId);
  if (cachedMatch) return cachedMatch;
  if (!slugOrId) return null;

  const byId = await fetchSinglePublishedPostByIdFromFirestore(slugOrId, projectId);
  if (byId) return byId;

  const bySlug = await fetchSinglePublishedPostBySlugFromFirestore(slugOrId, projectId);
  if (bySlug) return bySlug;

  const freshPosts = await fetchPublishedBlogPostsFromFirestore(projectId, 15000, {
    bypassCache: true
  });
  return findPublishedPostBySlugOrId(freshPosts, slugOrId);
}

/**
 * Fetches website branding and real logo URL from Cloud Firestore REST API (`appSettings/website_design`).
 */
export async function fetchWebsiteDesignMetadataFromFirestore(
  projectId: string = FIREBASE_PROJECT_ID,
  timeoutMs: number = 3500
): Promise<{ branding: Partial<WebsiteBrandingSettings> | null; logoUrl: string }> {
  if (designMetaCache && Date.now() - designMetaCache.fetchedAt < CACHE_TTL_MS) {
    return designMetaCache.data;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const url =
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/appSettings/website_design` +
      `?mask.fieldPaths=branding&mask.fieldPaths=logo`;

    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    });
    clearTimeout(timer);

    if (!res.ok) return designMetaCache?.data || { branding: null, logoUrl: '' };
    const json = (await res.json()) as { name?: string; fields?: Record<string, any> };
    const parsed = parseFirestoreDocument(json);
    const branding = (parsed.branding || null) as Partial<WebsiteBrandingSettings> | null;
    const logoUrl = normalizePersistentImageSrc(extractRawImageField(parsed.logo?.logoUrl));
    const result = { branding, logoUrl };
    designMetaCache = { data: result, fetchedAt: Date.now() };
    return result;
  } catch {
    return designMetaCache?.data || { branding: null, logoUrl: '' };
  }
}

/**
 * Fetches website branding settings from Cloud Firestore REST API (`appSettings/website_design`).
 */
export async function fetchWebsiteBrandingFromFirestore(
  projectId: string = FIREBASE_PROJECT_ID,
  timeoutMs: number = 3500
): Promise<Partial<WebsiteBrandingSettings> | null> {
  const meta = await fetchWebsiteDesignMetadataFromFirestore(projectId, timeoutMs);
  return meta.branding;
}

/**
 * Resolves the homepage's own real branding image (HTTPS or raster Data URI -> `/og-blog/site-logo-<hash8>.<ext>`).
 * Never returns SVG or unwanted generic placeholder files (`og-default.*`, `og-isezerano-online.*`).
 */
export function resolveHomepageSocialImageUrl(
  logoUrl: string | null | undefined,
  origin: string
): { publicUrl: string; decodedAsset: DecodedImageAsset | null; fileName: string | null } {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const normalized = normalizePersistentImageSrc(logoUrl);
  if (!normalized || /\.svg(?:[?#]|$)/i.test(normalized)) {
    return { publicUrl: '', decodedAsset: null, fileName: null };
  }
  const decoded = safeDecodeURIComponent(normalized);
  if (
    GENERIC_HOMEPAGE_DISALLOWED_BANNER_REGEX.test(normalized) ||
    GENERIC_HOMEPAGE_DISALLOWED_BANNER_REGEX.test(decoded)
  ) {
    return { publicUrl: '', decodedAsset: null, fileName: null };
  }
  if (normalized.startsWith('data:image/')) {
    const decoded = decodeImageDataUri(normalized);
    if (!decoded) {
      return { publicUrl: '', decodedAsset: null, fileName: null };
    }
    const hash8 = computeBytesHash8(decoded.buffer);
    const fileName = `site-logo-${hash8}.${decoded.ext}`;
    return {
      publicUrl: `${cleanOrigin}/og-blog/${encodeURIComponent(fileName)}`,
      decodedAsset: decoded,
      fileName
    };
  }
  if (isPublicHttpsImageUrl(normalized)) {
    return { publicUrl: normalizePublicSiteUrl(normalized), decodedAsset: null, fileName: null };
  }
  return { publicUrl: '', decodedAsset: null, fileName: null };
}

/**
 * Resolves a public HTTPS origin for canonical `og:url` and `og:image` tags.
 * Strictly enforces `https://isezerano.online` and never leaks `.firebaseapp.com`,
 * `.web.app`, `localhost`, `127.0.0.1`, or preview proxy hostnames.
 */
export function resolvePublicOrigin(req?: Request): string {
  const configured = (process.env.PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  if (configured.startsWith('https://')) {
    try {
      const parsed = new URL(configured);
      const host = parsed.hostname.toLowerCase();
      if (
        !host.endsWith('.firebaseapp.com') &&
        !host.endsWith('.web.app') &&
        !host.startsWith('ais-') &&
        host !== 'localhost' &&
        host !== '127.0.0.1'
      ) {
        return configured;
      }
    } catch {
      // ignore malformed configured URL
    }
  }

  if (req) {
    const fwdProtoRaw = String(req.headers['x-forwarded-proto'] || req.protocol || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const fwdHostRaw = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase()
      .replace(/:\d+$/, '');

    if (fwdProtoRaw === 'https' && fwdHostRaw === 'isezerano.online') {
      return DEFAULT_PUBLIC_ORIGIN;
    }
  }

  return DEFAULT_PUBLIC_ORIGIN;
}

export function resolveBrandingTitleAndDesc(
  branding?: Partial<WebsiteBrandingSettings> | null
): { fullTitle: string; siteDescription: string } {
  const rawName = (branding?.platformTitle || '').trim();
  const rawSub = (branding?.platformSubtitle || '').trim();
  const rawDesc = (branding?.websiteDescription || '').trim();

  const fullTitle = rawName
    ? rawSub && !rawName.toLowerCase().includes(rawSub.toLowerCase())
      ? `${rawName} – ${rawSub}`
      : rawName
    : DEFAULT_SITE_TITLE;

  const siteDescription = rawDesc || DEFAULT_SITE_DESCRIPTION;
  return { fullTitle, siteDescription };
}

/**
 * Resolves whether an incoming request URL targets a specific Blog article (`/blog/:slug`,
 * `/blog?post=:slug`, or `/?post=:slug`) or the Blog index (`/blog`).
 * Safely handles malformed percent-encoding, trailing slashes, and `.html` cleanUrl variants.
 */
export function parseBlogRoute(rawUrl: string): {
  isBlogArticle: boolean;
  isBlogIndex: boolean;
  slugOrId: string | null;
} {
  try {
    const parsed = new URL(rawUrl || '/', 'https://isezerano.online');
    const pathname = parsed.pathname;
    const lowerPath = pathname.toLowerCase();

    if (lowerPath === '/blog.html') {
      return { isBlogArticle: false, isBlogIndex: true, slugOrId: null };
    }

    if (lowerPath.startsWith('/blog/')) {
      const slug = safeDecodeURIComponent(pathname.slice('/blog/'.length))
        .trim()
        .replace(/\/+$/, '')
        .replace(/\.html$/i, '');
      if (slug) {
        return { isBlogArticle: true, isBlogIndex: false, slugOrId: slug };
      }
    }

    const postQuery = safeDecodeURIComponent(parsed.searchParams.get('post') || '')
      .trim()
      .replace(/\/+$/, '')
      .replace(/\.html$/i, '');
    if (postQuery && (lowerPath === '/' || lowerPath === '/blog' || lowerPath === '/blog/')) {
      return { isBlogArticle: true, isBlogIndex: false, slugOrId: postQuery };
    }

    if (lowerPath === '/blog' || lowerPath === '/blog/') {
      return { isBlogArticle: false, isBlogIndex: true, slugOrId: null };
    }
  } catch {
    // Fallback regex parsing when request URL contains invalid URL characters
    const cleanPath = String(rawUrl || '').split('?')[0].split('#')[0];
    if (/^\/blog\/.+/i.test(cleanPath)) {
      const slug = safeDecodeURIComponent(cleanPath.replace(/^\/blog\//i, ''))
        .trim()
        .replace(/\/+$/, '')
        .replace(/\.html$/i, '');
      if (slug) {
        return { isBlogArticle: true, isBlogIndex: false, slugOrId: slug };
      }
    }
  }
  return { isBlogArticle: false, isBlogIndex: false, slugOrId: null };
}

/**
 * Strips existing generic `<title>`, `<meta>`, `<link rel="canonical">`, and JSON-LD tags
 * cleanly so article-specific or site-specific metadata never duplicates homepage tags.
 */
function stripExistingSeoHeadTags(html: string): string {
  return html
    .replace(/<title>[\s\S]*?<\/title>\s*/gi, '')
    .replace(/<meta\b[^>]*\bname\s*=\s*["']description["'][^>]*>\s*/gi, '')
    .replace(/<link\b[^>]*\brel\s*=\s*["']canonical["'][^>]*>\s*/gi, '')
    .replace(/<meta\b[^>]*\bproperty\s*=\s*["'](?:og|article):[^"']+["'][^>]*>\s*/gi, '')
    .replace(/<meta\b[^>]*\bname\s*=\s*["']twitter:[^"']+["'][^>]*>\s*/gi, '')
    .replace(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>\s*/gi, '');
}

function injectHeadBlock(templateHtml: string, headBlock: string): string {
  const cleaned = stripExistingSeoHeadTags(templateHtml);
  const headCloseIdx = cleaned.search(/<\/head>/i);
  if (headCloseIdx === -1) {
    return `${headBlock}\n${cleaned}`;
  }
  const headSection = cleaned.slice(0, headCloseIdx);
  const antiFoucIdx = headSection.indexOf('<!-- Anti-FOUC Theme Hydration Script');
  const firstScriptIdx = headSection.search(/<script\b/i);
  const insertAt =
    antiFoucIdx !== -1
      ? antiFoucIdx
      : firstScriptIdx !== -1
      ? firstScriptIdx
      : headCloseIdx;
  return `${cleaned.slice(0, insertAt)}${headBlock}\n    ${cleaned.slice(insertAt)}`;
}

function resolveArticleDescription(
  post: BlogPost,
  branding?: Partial<WebsiteBrandingSettings> | null
): string {
  const rawExcerpt = (post.excerpt || '').trim();
  if (rawExcerpt && !isGenericSiteDescriptionText(rawExcerpt, branding)) {
    return rawExcerpt;
  }

  const contentExcerpt = extractPlainText(post.content || '', 160);
  if (contentExcerpt && !isGenericSiteDescriptionText(contentExcerpt, branding)) {
    return contentExcerpt;
  }

  return '';
}

/**
 * Builds complete initial HTML containing article-specific Open Graph, Twitter Card,
 * and Schema.org JSON-LD metadata readable without JavaScript.
 */
export function renderBlogArticleHtml(
  templateHtml: string,
  post: BlogPost,
  origin: string,
  branding?: Partial<WebsiteBrandingSettings> | null,
  options?: {
    overrideImageUrl?: string;
    imageWidth?: number;
    imageHeight?: number;
    imageMimeType?: string;
    disallowedUrls?: Array<string | null | undefined>;
  }
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const { fullTitle: siteName } = resolveBrandingTitleAndDesc(branding);

  const articleTitle = (post.title || 'Article').trim();
  const pageTitle = `${articleTitle} – ${siteName}`;
  const description = resolveArticleDescription(post, branding);
  const articleDisplayUrl = buildArticleOgDisplayUrl(post, cleanOrigin);
  const articleUrl = `https://${articleDisplayUrl}`;

  const disallowedUrls = options?.disallowedUrls || [];
  const rawThumb = resolvePostThumbnailSource(post, disallowedUrls);
  const decodedData = rawThumb.startsWith('data:image/') ? decodeImageDataUri(rawThumb) : null;
  const fileSlug = safeFileSlug(post.slug || post.id);

  let imageUrl = options?.overrideImageUrl || '';
  let imageWidth = options?.imageWidth;
  let imageHeight = options?.imageHeight;
  let imageMime = options?.imageMimeType;

  if (!imageUrl) {
    if (isPublicHttpsImageUrl(rawThumb)) {
      const normalizedUrl = normalizePublicSiteUrl(rawThumb);
      const inferred = inferImageMimeFromUrl(normalizedUrl);
      const outFmt = resolveSocialOutputFormat(inferred || 'image/jpeg');
      const hash8 = computeSocialOgHash8(new TextEncoder().encode(normalizedUrl));
      imageUrl = `${cleanOrigin}/og-blog/${encodeURIComponent(`${fileSlug}-${hash8}.${outFmt.ext}`)}`;
      imageWidth = SOCIAL_OG_IMAGE_WIDTH;
      imageHeight = SOCIAL_OG_IMAGE_HEIGHT;
      imageMime = outFmt.mimeType;
    } else if (decodedData) {
      const hash8 = computeSocialOgHash8(decodedData.buffer);
      const outFmt = resolveSocialOutputFormat(decodedData.mimeType);
      const isRealRasterBuffer =
        decodedData.mimeType === 'image/webp' ||
        decodedData.mimeType === 'image/gif' ||
        (decodedData.mimeType === 'image/png' && decodedData.buffer.includes(Buffer.from('IDAT', 'ascii'))) ||
        (decodedData.mimeType === 'image/jpeg' &&
          decodedData.buffer.length > 64 &&
          decodedData.buffer.includes(Buffer.from([0xff, 0xda])));
      imageUrl = `${cleanOrigin}/og-blog/${encodeURIComponent(`${fileSlug}-${hash8}.${outFmt.ext}`)}`;
      imageWidth = isRealRasterBuffer ? SOCIAL_OG_IMAGE_WIDTH : decodedData.width;
      imageHeight = isRealRasterBuffer ? SOCIAL_OG_IMAGE_HEIGHT : decodedData.height;
      imageMime = outFmt.mimeType;
    } else if (rawThumb.startsWith('/') && !rawThumb.startsWith('//') && !/\.svg(?:$|\?)/i.test(rawThumb)) {
      imageUrl = `${cleanOrigin}${rawThumb}`;
    } else {
      imageUrl = '';
      imageWidth = undefined;
      imageHeight = undefined;
      imageMime = undefined;
    }
  }

  if (
    imageUrl &&
    (isGenericBrandingAssetUrl(imageUrl, disallowedUrls) || /\.svg(?:[?#]|$)/i.test(imageUrl))
  ) {
    imageUrl = '';
    imageWidth = undefined;
    imageHeight = undefined;
    imageMime = undefined;
  }

  if (!imageUrl) {
    // Per-article 1200x630 neutral card with this article's canonical URL printed at the bottom
    const neutralHash = computeSocialOgHash8(new TextEncoder().encode(articleDisplayUrl));
    imageUrl = `${cleanOrigin}/og-blog/${encodeURIComponent(`${fileSlug}-${neutralHash}.png`)}`;
    imageWidth = NEUTRAL_ARTICLE_FALLBACK_WIDTH;
    imageHeight = NEUTRAL_ARTICLE_FALLBACK_HEIGHT;
    imageMime = 'image/png';
  } else if (!imageMime) {
    imageMime = inferImageMimeFromUrl(imageUrl);
  }

  const hasArticleImage = Boolean(imageUrl);
  const imageAlt = hasArticleImage ? (post.thumbnailAlt || articleTitle).trim() : '';
  const authorName = post.author?.name || 'ISEZERANO Editorial Team';
  const authorRole = post.author?.role || 'Editor';

  const structuredData: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': articleUrl
    },
    headline: articleTitle,
    ...(description ? { description } : {}),
    ...(hasArticleImage ? { image: [imageUrl] } : {}),
    datePublished: post.publishedAt || post.updatedAt || '',
    dateModified: post.updatedAt || post.publishedAt || '',
    author: {
      '@type': 'Person',
      name: authorName,
      jobTitle: authorRole
    },
    publisher: {
      '@type': 'NewsMediaOrganization',
      name: siteName
    }
  };

  const optionalDimTags =
    hasArticleImage
      ? [
          imageMime
            ? `    <meta property="og:image:type" content="${escapeHtml(imageMime)}" />`
            : '',
          imageWidth && imageHeight
            ? `    <meta property="og:image:width" content="${imageWidth}" />\n    <meta property="og:image:height" content="${imageHeight}" />`
            : ''
        ]
          .filter(Boolean)
          .join('\n')
      : '';

  const articleTags = [
    `    <title>${escapeHtml(pageTitle)}</title>`,
    description ? `    <meta name="description" content="${escapeHtml(description)}" />` : '',
    `    <link rel="canonical" href="${escapeHtml(articleUrl)}" />`,
    `    <meta property="og:type" content="article" />`,
    `    <meta property="og:site_name" content="${escapeHtml(siteName)}" />`,
    `    <meta property="og:title" content="${escapeHtml(articleTitle)}" />`,
    description ? `    <meta property="og:description" content="${escapeHtml(description)}" />` : '',
    hasArticleImage ? `    <meta property="og:image" content="${escapeHtml(imageUrl)}" />` : '',
    hasArticleImage ? `    <meta property="og:image:secure_url" content="${escapeHtml(imageUrl)}" />` : '',
    optionalDimTags,
    hasArticleImage ? `    <meta property="og:image:alt" content="${escapeHtml(imageAlt)}" />` : '',
    `    <meta property="og:url" content="${escapeHtml(articleUrl)}" />`,
    post.publishedAt
      ? `    <meta property="article:published_time" content="${escapeHtml(post.publishedAt)}" />`
      : '',
    post.updatedAt
      ? `    <meta property="article:modified_time" content="${escapeHtml(post.updatedAt)}" />`
      : '',
    post.category
      ? `    <meta property="article:section" content="${escapeHtml(post.category)}" />`
      : '',
    `    <meta name="twitter:card" content="summary_large_image" />`,
    `    <meta name="twitter:title" content="${escapeHtml(articleTitle)}" />`,
    description ? `    <meta name="twitter:description" content="${escapeHtml(description)}" />` : '',
    hasArticleImage ? `    <meta name="twitter:image" content="${escapeHtml(imageUrl)}" />` : '',
    hasArticleImage ? `    <meta name="twitter:image:alt" content="${escapeHtml(imageAlt)}" />` : '',
    `    <script type="application/ld+json">\n${JSON.stringify(structuredData, null, 2).replace(/</g, '\\u003c')}\n    </script>`
  ]
    .filter(Boolean)
    .join('\n');

  return injectHeadBlock(templateHtml, articleTags);
}

/**
 * Renders homepage or section-level HTML retaining the website's own title and description cleanly.
 * Only homepage (`pagePath === '/'`) includes homepage description fallback and verified HTTPS `homepageImageUrl`.
 */
export function renderWebsiteDefaultHtml(
  templateHtml: string,
  origin: string,
  branding?: Partial<WebsiteBrandingSettings> | null,
  pagePath: string = '/',
  pageTitlePrefix?: string,
  homepageImageUrl?: string
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const { fullTitle, siteDescription } = resolveBrandingTitleAndDesc(branding);
  const resolvedTitle = pageTitlePrefix ? `${pageTitlePrefix} – ${fullTitle}` : fullTitle;
  const normalizedPath = pagePath.startsWith('/') ? pagePath : `/${pagePath}`;
  const canonicalUrl = `${cleanOrigin}${normalizedPath}`;
  const rawCustomDesc = (branding?.websiteDescription || '').trim();
  const effectiveDescription =
    normalizedPath === '/'
      ? siteDescription
      : isGenericSiteDescriptionText(rawCustomDesc)
      ? ''
      : rawCustomDesc;
  const resolvedHomepageImage =
    normalizedPath === '/' &&
    isPublicHttpsImageUrl(homepageImageUrl) &&
    !GENERIC_HOMEPAGE_DISALLOWED_BANNER_REGEX.test(homepageImageUrl!) &&
    !GENERIC_HOMEPAGE_DISALLOWED_BANNER_REGEX.test(safeDecodeURIComponent(homepageImageUrl!)) &&
    !/\.svg(?:[?#]|$)/i.test(homepageImageUrl!)
      ? normalizePublicSiteUrl(homepageImageUrl!)
      : '';

  const structuredData: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: fullTitle,
    alternateName: branding?.platformTitle?.trim() || 'ISEZERANO ONLINE',
    ...(effectiveDescription ? { description: effectiveDescription } : {}),
    url: `${cleanOrigin}/`,
    publisher: {
      '@type': 'NewsMediaOrganization',
      name: branding?.platformTitle?.trim() || 'ISEZERANO ONLINE'
    }
  };

  const headBlock = [
    `    <title>${escapeHtml(resolvedTitle)}</title>`,
    effectiveDescription ? `    <meta name="description" content="${escapeHtml(effectiveDescription)}" />` : '',
    `    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`,
    `    <meta property="og:type" content="website" />`,
    `    <meta property="og:site_name" content="${escapeHtml(fullTitle)}" />`,
    `    <meta property="og:title" content="${escapeHtml(resolvedTitle)}" />`,
    effectiveDescription ? `    <meta property="og:description" content="${escapeHtml(effectiveDescription)}" />` : '',
    `    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`,
    resolvedHomepageImage ? `    <meta property="og:image" content="${escapeHtml(resolvedHomepageImage)}" />` : '',
    resolvedHomepageImage ? `    <meta property="og:image:secure_url" content="${escapeHtml(resolvedHomepageImage)}" />` : '',
    resolvedHomepageImage ? `    <meta property="og:image:alt" content="${escapeHtml(effectiveDescription || fullTitle)}" />` : '',
    `    <meta name="twitter:card" content="summary_large_image" />`,
    `    <meta name="twitter:title" content="${escapeHtml(resolvedTitle)}" />`,
    effectiveDescription ? `    <meta name="twitter:description" content="${escapeHtml(effectiveDescription)}" />` : '',
    resolvedHomepageImage ? `    <meta name="twitter:image" content="${escapeHtml(resolvedHomepageImage)}" />` : '',
    resolvedHomepageImage ? `    <meta name="twitter:image:alt" content="${escapeHtml(effectiveDescription || fullTitle)}" />` : '',
    `    <script type="application/ld+json">\n${JSON.stringify(structuredData, null, 2).replace(/</g, '\\u003c')}\n    </script>`
  ]
    .filter(Boolean)
    .join('\n');

  return injectHeadBlock(templateHtml, headBlock);
}

/**
 * Neutral SPA shell for Firebase Hosting `/blog/**` fallback (`/blog/fallback.html`)
 * when an article URL does not yet have a pre-rendered HTML file.
 * Strictly omits generic homepage descriptions, site logos, and old generic branding banners,
 * while providing the deliberate neutral 1200x630 fallback card so crawlers never borrow homepage banners.
 */
export function renderBlogFallbackShellHtml(
  templateHtml: string,
  origin: string,
  branding?: Partial<WebsiteBrandingSettings> | null
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const { fullTitle: siteName } = resolveBrandingTitleAndDesc(branding);
  const neutralImg = getNeutralArticleFallbackImageUrl(cleanOrigin);

  const headBlock = [
    `    <title>${escapeHtml(siteName)}</title>`,
    `    <meta property="og:type" content="article" />`,
    `    <meta property="og:site_name" content="${escapeHtml(siteName)}" />`,
    `    <meta property="og:title" content="${escapeHtml(siteName)}" />`,
    `    <meta property="og:image" content="${escapeHtml(neutralImg)}" />`,
    `    <meta property="og:image:secure_url" content="${escapeHtml(neutralImg)}" />`,
    `    <meta property="og:image:type" content="image/png" />`,
    `    <meta property="og:image:width" content="${NEUTRAL_ARTICLE_FALLBACK_WIDTH}" />`,
    `    <meta property="og:image:height" content="${NEUTRAL_ARTICLE_FALLBACK_HEIGHT}" />`,
    `    <meta property="og:image:alt" content="${escapeHtml(siteName)}" />`,
    `    <meta name="twitter:card" content="summary_large_image" />`,
    `    <meta name="twitter:title" content="${escapeHtml(siteName)}" />`,
    `    <meta name="twitter:image" content="${escapeHtml(neutralImg)}" />`,
    `    <meta name="twitter:image:alt" content="${escapeHtml(siteName)}" />`,
    `    <link rel="sitemap" type="application/xml" title="Sitemap" href="${escapeHtml(cleanOrigin)}/sitemap.xml" />`
  ].join('\n');

  return injectHeadBlock(templateHtml, headBlock);
}

/**
 * Renders neutral non-homepage HTML when an article route cannot be resolved
 * (missing, unpublished, or lookup failed), ensuring article URLs never silently receive homepage metadata.
 */
export function renderMissingArticleHtml(
  templateHtml: string,
  origin: string,
  slugOrId: string,
  branding?: Partial<WebsiteBrandingSettings> | null
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const { fullTitle: siteName } = resolveBrandingTitleAndDesc(branding);
  const cleanedSlug = safeDecodeURIComponent(String(slugOrId || ''))
    .trim()
    .replace(/\/+$/, '')
    .replace(/\.html$/i, '');
  const articleUrl = cleanedSlug
    ? `${cleanOrigin}/blog/${encodeURIComponent(cleanedSlug)}`
    : `${cleanOrigin}/blog`;
  const title = `Article Not Available – ${siteName}`;
  const description = `This article is currently unavailable or unpublished on ${siteName}.`;

  const headBlock = [
    `    <title>${escapeHtml(title)}</title>`,
    `    <meta name="robots" content="noindex, nofollow" />`,
    `    <meta name="description" content="${escapeHtml(description)}" />`,
    `    <link rel="canonical" href="${escapeHtml(articleUrl)}" />`,
    `    <meta property="og:type" content="article" />`,
    `    <meta property="og:site_name" content="${escapeHtml(siteName)}" />`,
    `    <meta property="og:title" content="${escapeHtml(title)}" />`,
    `    <meta property="og:description" content="${escapeHtml(description)}" />`,
    `    <meta property="og:url" content="${escapeHtml(articleUrl)}" />`,
    `    <meta name="twitter:card" content="summary" />`,
    `    <meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `    <meta name="twitter:description" content="${escapeHtml(description)}" />`
  ].join('\n');

  return injectHeadBlock(templateHtml, headBlock);
}

/**
 * Matches a published blog post by slug (preferred), ID, Firestore `_docId`, or sanitized slug.
 * Never returns drafts or unpublished posts.
 */
export function findPublishedPostBySlugOrId(
  posts: BlogPost[],
  slugOrId: string | null | undefined
): BlogPost | null {
  const target = normalizeLookupSlugOrId(slugOrId);
  if (!target) return null;

  return (
    posts.find((p) => {
      if (String(p.status || '').trim().toLowerCase() !== 'published') {
        return false;
      }
      const docId = (p as BlogPost & { _docId?: string })._docId;
      return (
        normalizeLookupSlugOrId(p.slug) === target ||
        normalizeLookupSlugOrId(p.id) === target ||
        normalizeLookupSlugOrId(docId) === target ||
        normalizeLookupSlugOrId(safeFileSlug(p.slug || p.id || docId || '')) === target
      );
    }) || null
  );
}

/**
 * Route handler serving public HTTPS/HTTP binary thumbnails for published Blog articles
 * and the homepage site logo (`/og-blog/site-logo-*`) without requiring login or cookies.
 */
export async function handleBlogOgImageRequest(
  req: Request,
  res: Response,
  providers: OgDataProviders = {},
  handlerOptions: { articleOnly?: boolean; forceJpeg?: boolean } = {}
): Promise<void> {
  const rawParam = String(req.params.slugOrFile || '');
  const decodedParam = safeDecodeURIComponent(rawParam).trim();
  const baseWithoutExt = decodedParam.replace(/\.(jpg|jpeg|png|webp|gif)$/i, '').trim();
  const baseWithoutHashAndExt = decodedParam
    .replace(/-[0-9a-f]{8}\.(jpg|jpeg|png|webp|gif)$/i, '')
    .trim();

  if (!baseWithoutExt) {
    res.status(404).type('text/plain').send('Article image not found.');
    return;
  }

  // Never serve legacy generic banners or "default" fallback images
  if (
    /^(?:default|og-default|og-isezerano-online|isezerano-online-logo|og-branding|isezerano[-_ ]+online[-_ ]+logo)$/i.test(
      baseWithoutExt
    )
  ) {
    res.status(404).type('text/plain').send('Article image not found.');
    return;
  }

  // Deliberate 1200x630 neutral article fallback image
  if (
    decodedParam.toLowerCase() === NEUTRAL_ARTICLE_FALLBACK_FILENAME ||
    baseWithoutExt.toLowerCase() === 'article-neutral-fallback'
  ) {
    const neutralPng = buildNeutralArticleFallbackPngBuffer();
    res.status(200);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Length', String(neutralPng.length));
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method === 'HEAD') res.end();
    else res.send(neutralPng);
    return;
  }

  const isContentHashedRequest = /-[0-9a-f]{8}\.(jpg|jpeg|png|webp|gif)$/i.test(decodedParam);
  const imageCacheControl = isContentHashedRequest
    ? 'public, max-age=86400'
    : 'public, max-age=300, must-revalidate';

  // Homepage real logo asset route (`/og-blog/site-logo-<hash8>.<ext>` only; rejected on `/og-image/`)
  if (/^site-logo(?:-[0-9a-f]{8})?$/i.test(baseWithoutExt)) {
    if (handlerOptions.articleOnly) {
      res.status(404).type('text/plain').send('Published article not found.');
      return;
    }
    const designMeta = await fetchWebsiteDesignMetadataFromFirestore();
    const decodedLogo = designMeta.logoUrl.startsWith('data:image/')
      ? decodeImageDataUri(designMeta.logoUrl)
      : null;
    if (decodedLogo) {
      res.status(200);
      res.setHeader('Content-Type', decodedLogo.mimeType);
      res.setHeader('Content-Length', String(decodedLogo.buffer.length));
      res.setHeader('Cache-Control', imageCacheControl);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (req.method === 'HEAD') res.end();
      else res.send(decodedLogo.buffer);
      return;
    }
    res.status(404).type('text/plain').send('Site logo asset not available.');
    return;
  }

  const loadPosts = providers.fetchPosts || (() => fetchPublishedBlogPostsFromFirestore());
  const posts = await loadPosts();
  let post =
    findPublishedPostBySlugOrId(posts, baseWithoutExt) ||
    findPublishedPostBySlugOrId(posts, baseWithoutHashAndExt);

  if (!post && !providers.fetchPosts) {
    post =
      (await resolveLivePublishedPostBySlugOrId(baseWithoutHashAndExt, posts)) ||
      (baseWithoutExt !== baseWithoutHashAndExt
        ? await resolveLivePublishedPostBySlugOrId(baseWithoutExt, posts)
        : null);
  }

  if (!post) {
    res.status(404).type('text/plain').send('Published article not found.');
    return;
  }

  const disallowedUrls: string[] = [];
  if (!providers.fetchPosts) {
    try {
      const designMeta = await fetchWebsiteDesignMetadataFromFirestore(undefined, 1500);
      if (designMeta.logoUrl) disallowedUrls.push(designMeta.logoUrl);
    } catch {
      // ignore non-fatal branding lookup failure
    }
  }

  const origin = resolvePublicOrigin(req);
  const articleDisplayUrl = buildArticleOgDisplayUrl(post, origin);
  const thumbSrc = resolvePostThumbnailSource(post, disallowedUrls);

  // Case 1: Embedded Data URI stored in Firestore (Spark free tier)
  if (thumbSrc.startsWith('data:image/')) {
    const decoded = decodeImageDataUri(thumbSrc);
    if (decoded) {
      const optimized = await buildOptimizedSocialImageAsset(decoded.buffer, decoded.mimeType, {
        articleDisplayUrl,
        forceJpeg: handlerOptions.forceJpeg
      });
      res.status(200);
      res.setHeader('Content-Type', optimized.mimeType);
      res.setHeader('Content-Length', String(optimized.buffer.length));
      res.setHeader('Cache-Control', imageCacheControl);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (req.method === 'HEAD') {
        res.end();
      } else {
        res.send(optimized.buffer);
      }
      return;
    }
  }

  // Case 2: External HTTPS thumbnail (e.g., Firebase Storage download URL)
  if (isPublicHttpsImageUrl(thumbSrc)) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const upstream = await fetch(thumbSrc, { signal: controller.signal });
      clearTimeout(timer);

      if (upstream.ok) {
        const rawType = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        const arrayBuf = await upstream.arrayBuffer();
        const buf = Buffer.from(arrayBuf);
        const sniffed = sniffImageMimeFromBuffer(buf);
        const contentType = rawType.startsWith('image/') && rawType !== 'image/svg+xml'
          ? rawType === 'image/jpg'
            ? 'image/jpeg'
            : rawType
          : sniffed?.mimeType || '';
        if (contentType && buf.length > 0) {
          const optimized = await buildOptimizedSocialImageAsset(buf, contentType, {
            articleDisplayUrl,
            forceJpeg: handlerOptions.forceJpeg
          });
          res.status(200);
          res.setHeader('Content-Type', optimized.mimeType);
          res.setHeader('Content-Length', String(optimized.buffer.length));
          res.setHeader('Cache-Control', imageCacheControl);
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          if (req.method === 'HEAD') {
            res.end();
          } else {
            res.send(optimized.buffer);
          }
          return;
        }
      }
    } catch {
      // Fall through cleanly below if upstream fetch fails from server network
    }
    if (inferImageMimeFromUrl(thumbSrc) !== 'image/webp') {
      res.redirect(302, thumbSrc);
      return;
    }
  }

  // Case 3: Published article has no valid featured or inline image -> serve 1200x630 neutral card with article URL
  const neutralCard = await buildNeutralArticleCardWithUrl(articleDisplayUrl);
  let finalBuf = neutralCard.buffer;
  let finalMime = neutralCard.mimeType;
  if (handlerOptions.forceJpeg) {
    try {
      finalBuf = await sharp(neutralCard.buffer)
        .flatten({ background: '#0f172a' })
        .jpeg({ quality: 86, mozjpeg: true, chromaSubsampling: '4:2:0' })
        .toBuffer();
      finalMime = 'image/jpeg';
    } catch {
      // Keep PNG buffer if conversion fails
    }
  }
  res.status(200);
  res.setHeader('Content-Type', finalMime);
  res.setHeader('Content-Length', String(finalBuf.length));
  res.setHeader('Cache-Control', imageCacheControl);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method === 'HEAD') {
    res.end();
  } else {
    res.send(finalBuf);
  }
}

// --- Merged from sitemapGenerator.ts ---

export const PUBLIC_SITE_ORIGIN = 'https://isezerano.online';

export interface StaticSitemapRoute {
  path: string;
  changefreq: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';
  priority: string;
}

export const PUBLIC_STATIC_SITEMAP_ROUTES: readonly StaticSitemapRoute[] = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/blog', changefreq: 'daily', priority: '0.9' },
  { path: '/about', changefreq: 'monthly', priority: '0.6' },
  { path: '/contact', changefreq: 'monthly', priority: '0.6' },
  { path: '/privacy', changefreq: 'yearly', priority: '0.3' },
  { path: '/terms', changefreq: 'yearly', priority: '0.3' }
] as const;

const PRIVATE_SLUG_BLOCKLIST = new Set([
  'admin',
  'manage',
  'api',
  'draft',
  'preview'
]);

export function escapeXml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function formatSitemapLastMod(dateInput?: string | Date | null): string | null {
  if (!dateInput) return null;
  const date = dateInput instanceof Date ? dateInput : new Date(String(dateInput).trim());
  if (!Number.isFinite(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

export interface GenerateSitemapOptions {
  origin?: string;
  posts?: BlogPost[];
  buildDate?: string | Date;
}

export interface GenerateSitemapResult {
  xml: string;
  urlCount: number;
  urls: string[];
}

export function generateSitemapXml(options: GenerateSitemapOptions = {}): GenerateSitemapResult {
  const rawOrigin = (options.origin || PUBLIC_SITE_ORIGIN).trim().replace(/\/+$/, '');
  const cleanOrigin = rawOrigin.startsWith('https://') || rawOrigin.startsWith('http://')
    ? rawOrigin
    : PUBLIC_SITE_ORIGIN;

  const fallbackDate = formatSitemapLastMod(options.buildDate || new Date());
  const seenUrls = new Set<string>();
  const urlEntries: string[] = [];
  const emittedUrls: string[] = [];

  const appendUrlEntry = (params: {
    loc: string;
    lastmod?: string | null;
    changefreq: string;
    priority: string;
  }) => {
    if (seenUrls.has(params.loc)) return;
    seenUrls.add(params.loc);
    emittedUrls.push(params.loc);

    const lines = [
      '  <url>',
      `    <loc>${escapeXml(params.loc)}</loc>`,
      ...(params.lastmod ? [`    <lastmod>${escapeXml(params.lastmod)}</lastmod>`] : []),
      `    <changefreq>${escapeXml(params.changefreq)}</changefreq>`,
      `    <priority>${escapeXml(params.priority)}</priority>`,
      '  </url>'
    ];
    urlEntries.push(lines.join('\n'));
  };

  // 1. Canonical homepage & public static pages
  for (const route of PUBLIC_STATIC_SITEMAP_ROUTES) {
    const loc = `${cleanOrigin}${route.path}`;
    appendUrlEntry({
      loc,
      lastmod: fallbackDate,
      changefreq: route.changefreq,
      priority: route.priority
    });
  }

  // 2. All published public articles (never drafts, archived, admin, or private posts)
  const posts = Array.isArray(options.posts) ? options.posts : [];
  for (const post of posts) {
    if (!post) continue;
    const status = String(post.status || '').trim().toLowerCase();
    if (status !== 'published') continue;

    const rawSlug = String(post.slug || post.id || '').trim();
    if (
      !rawSlug ||
      rawSlug.includes('..') ||
      rawSlug.includes('/') ||
      rawSlug.includes('\\') ||
      rawSlug.includes('?') ||
      rawSlug.includes('#') ||
      PRIVATE_SLUG_BLOCKLIST.has(rawSlug.toLowerCase())
    ) {
      continue;
    }

    const articleLoc = `${cleanOrigin}/blog/${encodeURIComponent(rawSlug)}`;
    const articleLastMod =
      formatSitemapLastMod(post.updatedAt) ||
      formatSitemapLastMod(post.publishedAt) ||
      formatSitemapLastMod((post as BlogPost & { createdAt?: string }).createdAt) ||
      fallbackDate;

    appendUrlEntry({
      loc: articleLoc,
      lastmod: articleLastMod,
      changefreq: 'weekly',
      priority: '0.8'
    });
  }

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urlEntries,
    '</urlset>',
    ''
  ].join('\n');

  return {
    xml,
    urlCount: emittedUrls.length,
    urls: emittedUrls
  };
}
