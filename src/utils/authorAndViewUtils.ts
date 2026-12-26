import {
  BlogAuthor,
  BlogPost,
  AuthorProfile
} from '../types/platform';

export interface ResolvedAuthorDisplay {
  id?: string;
  name: string;
  role: string;
  photoUrl: string;
  initials: string;
}

export const VIEW_DEDUPE_STORAGE_KEY = 'isezerano_viewed_articles_v1';
export const DEFAULT_VIEW_COOLDOWN_MS = 30 * 60 * 1000; // 30 minutes per browser session

const inMemoryRecordedViews = new Map<string, number>();

export const sanitizeAuthorPhotoUrl = (rawUrl?: string | null): string => {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  return isValidPersistentImageSrc(trimmed) ? trimmed : '';
};

export const createAuthorProfileId = (name: string): string => {
  const slug = String(name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  const rand = Math.random().toString(36).slice(2, 7);
  return `author_${slug || 'writer'}_${rand}`;
};

export const normalizeAuthorProfiles = (raw: unknown): AuthorProfile[] => {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set<string>();
  const out: AuthorProfile[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Record<string, unknown>;
    const name = typeof candidate.name === 'string' ? candidate.name.trim() : '';
    if (!name) continue;

    const rawId = typeof candidate.id === 'string' ? candidate.id.trim() : '';
    const id = rawId && !seenIds.has(rawId) ? rawId : createAuthorProfileId(name);
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const role = typeof candidate.role === 'string' ? candidate.role.trim() : '';
    const photoUrl = sanitizeAuthorPhotoUrl(
      typeof candidate.photoUrl === 'string' ? candidate.photoUrl : ''
    );
    const createdAt =
      typeof candidate.createdAt === 'string' && candidate.createdAt.trim()
        ? candidate.createdAt.trim()
        : undefined;
    const updatedAt =
      typeof candidate.updatedAt === 'string' && candidate.updatedAt.trim()
        ? candidate.updatedAt.trim()
        : undefined;

    out.push({
      id,
      name,
      role: role || 'Journalist',
      photoUrl,
      ...(createdAt ? { createdAt } : {}),
      ...(updatedAt ? { updatedAt } : {})
    });
  }

  return out;
};

export const getAuthorInitials = (name?: string | null): string => {
  const clean = String(name || '').trim();
  if (!clean) return 'IN';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
};

const normalizeAuthorNameKey = (name?: string | null): string =>
  String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

export const resolveAuthorDisplay = (
  author: Partial<BlogAuthor> | null | undefined,
  authorProfiles: AuthorProfile[] = [],
  fallbackName: string = 'ISEZERANO Newsroom'
): ResolvedAuthorDisplay => {
  const authorId = typeof author?.id === 'string' ? author.id.trim() : '';
  const storedName = typeof author?.name === 'string' ? author.name.trim() : '';
  const storedRole = typeof author?.role === 'string' ? author.role.trim() : '';
  const storedPhoto = sanitizeAuthorPhotoUrl(author?.photoUrl);

  let matchedProfile = authorId
    ? authorProfiles.find((profile) => profile.id === authorId)
    : undefined;

  if (!matchedProfile && storedName) {
    const targetNameKey = normalizeAuthorNameKey(storedName);
    matchedProfile = authorProfiles.find(
      (profile) => normalizeAuthorNameKey(profile.name) === targetNameKey
    );
  }

  if (matchedProfile) {
    const resolvedName = matchedProfile.name.trim() || storedName || fallbackName;
    const resolvedRole = (matchedProfile.role || storedRole || '').trim();
    const resolvedPhoto = sanitizeAuthorPhotoUrl(matchedProfile.photoUrl);
    return {
      id: matchedProfile.id,
      name: resolvedName,
      role: resolvedRole,
      photoUrl: resolvedPhoto,
      initials: getAuthorInitials(resolvedName)
    };
  }

  const finalName = storedName || fallbackName;
  return {
    ...(authorId ? { id: authorId } : {}),
    name: finalName,
    role: storedRole,
    photoUrl: storedPhoto,
    initials: getAuthorInitials(finalName)
  };
};

export const getPostViewCount = (post?: Pick<BlogPost, 'views'> | null): number => {
  if (!post) return 0;
  const parsed = Number(post.views);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.floor(parsed);
};

export const formatCompactViewCount = (views?: number | null): string => {
  const count = getPostViewCount(views === undefined || views === null ? null : { views });
  if (count < 1000) {
    return String(count);
  }
  if (count < 1_000_000) {
    if (count >= 10_000) {
      return `${Math.round(count / 1000)}K`;
    }
    const formatted = (count / 1000).toFixed(1).replace(/\.0$/, '');
    return `${formatted}K`;
  }
  if (count >= 10_000_000) {
    return `${Math.round(count / 1_000_000)}M`;
  }
  const formattedM = (count / 1_000_000).toFixed(1).replace(/\.0$/, '');
  return `${formattedM}M`;
};

export const formatExactViewCountLabel = (views?: number | null): string => {
  const count = getPostViewCount(views === undefined || views === null ? null : { views });
  return `${count.toLocaleString('en-US')} ${count === 1 ? 'view' : 'views'}`;
};

const readStoredViewTimestamps = (): Record<string, number> => {
  const merged: Record<string, number> = {};
  const storages: Array<Storage | undefined> = [
    typeof sessionStorage !== 'undefined' ? sessionStorage : undefined,
    typeof localStorage !== 'undefined' ? localStorage : undefined
  ];

  for (const store of storages) {
    if (!store) continue;
    try {
      const raw = store.getItem(VIEW_DEDUPE_STORAGE_KEY);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object') continue;
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          merged[k] = Math.max(merged[k] || 0, v);
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  for (const [k, v] of inMemoryRecordedViews.entries()) {
    merged[k] = Math.max(merged[k] || 0, v);
  }
  return merged;
};

const writeStoredViewTimestamp = (postId: string, nowMs: number, cooldownMs: number): void => {
  inMemoryRecordedViews.set(postId, nowMs);
  const current = readStoredViewTimestamps();
  current[postId] = nowMs;

  // Prune expired entries so storage never grows unbounded
  const pruned: Record<string, number> = {};
  for (const [k, ts] of Object.entries(current)) {
    if (nowMs - ts < cooldownMs) {
      pruned[k] = ts;
    }
  }

  const serialized = JSON.stringify(pruned);
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(VIEW_DEDUPE_STORAGE_KEY, serialized);
    }
  } catch {
    // ignore storage errors
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(VIEW_DEDUPE_STORAGE_KEY, serialized);
    }
  } catch {
    // ignore storage errors
  }
};

/**
 * Prevents duplicate view counting on React StrictMode double-mounts, re-renders,
 * or accidental refreshes within the cooldown window while ensuring legitimate visits count.
 */
export const tryClaimArticleView = (
  postId: string,
  nowMs: number = Date.now(),
  cooldownMs: number = DEFAULT_VIEW_COOLDOWN_MS
): boolean => {
  const cleanId = String(postId || '').trim();
  if (!cleanId) return false;

  const existing = readStoredViewTimestamps();
  const lastRecorded = existing[cleanId] || 0;
  if (lastRecorded > 0 && nowMs - lastRecorded < cooldownMs) {
    return false;
  }

  writeStoredViewTimestamp(cleanId, nowMs, cooldownMs);
  return true;
};

export const resetRecordedArticleViewsForTest = (): void => {
  inMemoryRecordedViews.clear();
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(VIEW_DEDUPE_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(VIEW_DEDUPE_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
};

// ==================== DATE UTILITIES ====================
/**
 * Date and relative elapsed time formatting utilities for ISEZERANO ONLINE.
 * Safe against invalid or missing timestamps without inventing fake dates.
 */

export interface FormattedDateInfo {
  formattedDate: string; // e.g., "Oct 20, 2026"
  formattedDateFull: string; // e.g., "October 20, 2026"
  formattedTime: string; // e.g., "8:00 AM"
  relativeTime: string; // e.g., "2 hours ago", "3 days ago"
  displayCombined: string; // e.g., "Oct 20, 2026 • 2 hours ago"
}

export const isValidDateString = (val?: string | null): boolean => {
  if (!val || typeof val !== 'string' || !val.trim()) return false;
  const parsed = new Date(val);
  return !isNaN(parsed.getTime());
};

/**
 * Returns relative time string from an ISO date string (e.g. "2 hours ago", "3 days ago").
 */
export const getRelativeTime = (isoString?: string | null): string => {
  if (!isValidDateString(isoString)) return '';

  const date = new Date(isoString!);
  const now = new Date();
  const diffInSeconds = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 1000));

  if (diffInSeconds < 60) {
    return 'just now';
  }

  const minutes = Math.floor(diffInSeconds / 60);
  if (minutes < 60) {
    return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`;
  }

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  }

  const days = Math.floor(hours / 24);
  if (days < 7) {
    return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  }

  const weeks = Math.floor(days / 7);
  if (weeks < 5) {
    return `${weeks} ${weeks === 1 ? 'week' : 'weeks'} ago`;
  }

  const months = Math.floor(days / 30);
  if (months < 12) {
    return `${months} ${months === 1 ? 'month' : 'months'} ago`;
  }

  const years = Math.floor(days / 365);
  return `${years} ${years === 1 ? 'year' : 'years'} ago`;
};

/**
 * Parses and formats a publication timestamp into accurate date, time, and relative elapsed time.
 * Returns null if timestamp is missing or invalid so caller can handle gracefully.
 */
export const formatPublicationDate = (isoString?: string | null): FormattedDateInfo | null => {
  if (!isValidDateString(isoString)) {
    return null;
  }

  try {
    const date = new Date(isoString!);
    const relativeTime = getRelativeTime(isoString);

    const formattedDate = date.toLocaleDateString('en-RW', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });

    const formattedDateFull = date.toLocaleDateString('en-RW', {
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    });

    const formattedTime = date.toLocaleTimeString('en-RW', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });

    const displayCombined = relativeTime 
      ? `${formattedDate} (${relativeTime})`
      : formattedDate;

    return {
      formattedDate,
      formattedDateFull,
      formattedTime,
      relativeTime,
      displayCombined
    };
  } catch {
    return null;
  }
};

// ==================== THUMBNAIL UTILITIES ====================
const GENERIC_BRANDING_THUMBNAIL_PATTERN =
  /(?:^|\/)(?:og-default|og-isezerano-online|isezerano-online-logo|og-branding|site-logo(?:-[0-9a-f]{8})?|isezerano[-_ %20]+online[-_ %20]+logo)\.(?:jpe?g|png|webp|gif|svg)(?:[?#]|$)/i;

const GENERIC_WEBSITE_DESC_CORES = [
  'independent digital news breaking updates features and community information',
  'independent digital news and updates',
  'independent digital news updates'
];

const FIREBASE_DEFAULT_HOSTS = new Set([
  'isezerano-news.firebaseapp.com',
  'isezerano-news.web.app'
]);

let registeredDisallowedBrandingUrls: string[] = [];
let registeredDisallowedSiteDescriptions: string[] = [];

export function setDisallowedArticleBrandingUrls(
  urls: Array<string | null | undefined>
): void {
  registeredDisallowedBrandingUrls = urls
    .filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
    .map((u) => u.trim());
}

export function setDisallowedArticleSiteDescriptions(
  descriptions: Array<string | null | undefined>
): void {
  registeredDisallowedSiteDescriptions = descriptions
    .filter((d): d is string => typeof d === 'string' && d.trim().length > 0)
    .map((d) => d.trim());
}

function normalizeDescriptionForMatch(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/[\u2013\u2014-]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeDecodeUrlText(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function normalizeUrlForBrandingComparison(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (FIREBASE_DEFAULT_HOSTS.has(host)) {
      return `https://isezerano.online${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
    if (parsed.protocol === 'http:' && host === 'isezerano.online') {
      return `https://isezerano.online${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {
    // ignore non-absolute URLs
  }
  return trimmed;
}

/**
 * Detects whether text is the generic website description (with or without site-name prefix,
 * commas, dashes, or trailing period) or matches an explicitly configured site description.
 */
export function isGenericWebsiteDescriptionText(
  text: string | null | undefined,
  extraSiteDescriptions: Array<string | null | undefined> = []
): boolean {
  if (!text || typeof text !== 'string') return false;
  const trimmed = text.trim();
  if (!trimmed) return false;

  const normalized = normalizeDescriptionForMatch(trimmed);
  if (!normalized) return false;

  for (const core of GENERIC_WEBSITE_DESC_CORES) {
    if (
      normalized === core ||
      normalized === `isezerano online ${core}` ||
      normalized === `isezerano ${core}` ||
      normalized.includes(core)
    ) {
      return true;
    }
  }

  for (const cand of [...registeredDisallowedSiteDescriptions, ...extraSiteDescriptions]) {
    if (!cand || typeof cand !== 'string') continue;
    const candNorm = normalizeDescriptionForMatch(cand);
    if (candNorm && normalized === candNorm) {
      return true;
    }
  }

  return false;
}

/**
 * Checks whether an image source matches known generic SEO/branding banners or the website's own logo.
 */
export function isGenericBrandingThumbnailUrl(
  src: string | null | undefined,
  extraDisallowedUrls: Array<string | null | undefined> = []
): boolean {
  if (!src || typeof src !== 'string') return false;
  const trimmed = src.trim();
  if (!trimmed) return false;
  const decoded = safeDecodeUrlText(trimmed);
  const normalized = normalizeUrlForBrandingComparison(trimmed);
  const decodedNormalized = safeDecodeUrlText(normalized);

  if (
    GENERIC_BRANDING_THUMBNAIL_PATTERN.test(trimmed) ||
    GENERIC_BRANDING_THUMBNAIL_PATTERN.test(decoded) ||
    GENERIC_BRANDING_THUMBNAIL_PATTERN.test(normalized) ||
    GENERIC_BRANDING_THUMBNAIL_PATTERN.test(decodedNormalized)
  ) {
    return true;
  }

  for (const blocked of [...registeredDisallowedBrandingUrls, ...extraDisallowedUrls]) {
    if (typeof blocked !== 'string' || !blocked.trim()) continue;
    const blockedTrimmed = blocked.trim();
    const blockedNorm = normalizeUrlForBrandingComparison(blockedTrimmed);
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

/**
 * Extracts a string URL/Data URI from either a direct string or an object map like `{ url }`.
 */
export function extractRawImageFieldValue(field: unknown): string {
  if (typeof field === 'string') return field.trim();
  if (field && typeof field === 'object') {
    const obj = field as Record<string, unknown>;
    const candidate = obj.url ?? obj.src ?? obj.secure_url ?? obj.href;
    if (typeof candidate === 'string') return candidate.trim();
  }
  return '';
}

/**
 * Checks whether a string is a valid, persistent image source (HTTPS URL, relative asset path, or embedded Data URI).
 * Strictly rejects temporary blob: URLs, file: URLs, and localhost URLs.
 */
export function isValidPersistentImageSrc(src: string | null | undefined): boolean {
  if (!src || typeof src !== 'string') return false;
  const trimmed = src.trim();
  if (!trimmed) return false;

  if (trimmed.startsWith('blob:') || trimmed.startsWith('file:')) {
    return false;
  }
  if (trimmed.includes('localhost') || trimmed.includes('127.0.0.1')) {
    return false;
  }

  if (trimmed.startsWith('data:image/')) {
    return trimmed.includes(';base64,') || trimmed.includes('image/svg+xml');
  }

  if (trimmed.startsWith('https://')) {
    return trimmed.length >= 12;
  }

  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && trimmed.length > 1) {
    return true;
  }

  return false;
}

/**
 * Checks whether a given string is a valid, absolute HTTPS image URL suitable for external crawlers.
 */
export function isValidHttpsImageUrl(url: string | null | undefined): boolean {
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

/**
 * Normalizes a persistent image source without substituting any external stock URLs.
 * Rejects temporary blob: URLs and preserves Data URIs, relative paths, and HTTPS Storage URLs cleanly.
 */
export function normalizeThumbnailSrc(rawSrc: string | null | undefined): string {
  if (!rawSrc || typeof rawSrc !== 'string') return '';
  const trimmed = rawSrc.trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('blob:') || trimmed.startsWith('file:')) {
    return '';
  }

  if (trimmed.startsWith('data:image/')) {
    return isValidPersistentImageSrc(trimmed) ? trimmed : '';
  }

  if (trimmed.startsWith('//')) {
    const upgraded = `https:${trimmed}`;
    return isValidPersistentImageSrc(upgraded) ? upgraded : '';
  }

  if (trimmed.startsWith('http://')) {
    const upgraded = 'https://' + trimmed.slice(7);
    return isValidPersistentImageSrc(upgraded) ? upgraded : '';
  }

  if (trimmed.startsWith('https://')) {
    return isValidPersistentImageSrc(trimmed) ? trimmed : '';
  }

  if (trimmed.startsWith('/')) {
    return isValidPersistentImageSrc(trimmed) ? trimmed : '';
  }

  return '';
}

function getHtmlAttr(tag: string, attrName: string): string {
  const doubleMatch = tag.match(new RegExp(`\\b${attrName}\\s*=\\s*"([^"]*)"`, 'i'));
  if (doubleMatch) return doubleMatch[1];
  const singleMatch = tag.match(new RegExp(`\\b${attrName}\\s*=\\s*'([^']*)'`, 'i'));
  if (singleMatch) return singleMatch[1];
  const unquotedMatch = tag.match(new RegExp(`\\b${attrName}\\s*=\\s*([^\\s"'=<>` + '`]+)', 'i'));
  if (unquotedMatch) return unquotedMatch[1];
  return '';
}

function parseExplicitPixelDim(raw: string): number | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed.endsWith('%')) return null;
  const numMatch = trimmed.match(/^(\d+(?:\.\d+)?)(?:px)?$/);
  if (!numMatch) return null;
  return Number(numMatch[1]);
}

/**
 * Determines whether an `<img>` tag in rich-text article HTML is a decorative icon,
 * emoji, spacer pixel, logo/badge, or hidden element rather than an actual article photo.
 */
export function isDecorativeOrIconImgTag(tag: string, normalizedSrc: string): boolean {
  const lowerSrc = normalizedSrc.toLowerCase();
  if (
    lowerSrc.startsWith('data:image/svg+xml') ||
    /\.svg(?:$|\?)/i.test(lowerSrc) ||
    isGenericBrandingThumbnailUrl(normalizedSrc)
  ) {
    return true;
  }

  const ariaHidden = getHtmlAttr(tag, 'aria-hidden').toLowerCase();
  if (ariaHidden === 'true') return true;

  const roleAttr = getHtmlAttr(tag, 'role').toLowerCase();
  if (roleAttr === 'presentation' || roleAttr === 'none') return true;

  if (/\bdata-(?:decorative|icon|emoji)\s*=\s*["']?true["']?/i.test(tag)) {
    return true;
  }

  const widthAttr = parseExplicitPixelDim(getHtmlAttr(tag, 'width'));
  const heightAttr = parseExplicitPixelDim(getHtmlAttr(tag, 'height'));
  if ((widthAttr !== null && widthAttr < 40) || (heightAttr !== null && heightAttr < 40)) {
    return true;
  }

  const styleAttr = getHtmlAttr(tag, 'style');
  if (styleAttr) {
    const styleW = styleAttr.match(/(?:^|;)\s*width\s*:\s*(\d+(?:\.\d+)?)px/i);
    const styleH = styleAttr.match(/(?:^|;)\s*height\s*:\s*(\d+(?:\.\d+)?)px/i);
    if ((styleW && Number(styleW[1]) < 40) || (styleH && Number(styleH[1]) < 40)) {
      return true;
    }
  }

  const isBlogEditorImage = /\bdata-(?:size-preset|width|height|align)\s*=/i.test(tag);
  if (!isBlogEditorImage) {
    const classAttr = getHtmlAttr(tag, 'class');
    const idAttr = getHtmlAttr(tag, 'id');
    if (/\b(emoji|twemoji|wp-smiley|icon|favicon|badge|decorative|spacer|avatar-icon|logo)\b/i.test(`${classAttr} ${idAttr}`)) {
      return true;
    }
    if (/(?:favicon|\/icons?\/|twemoji|wp-includes\/images\/|1x1|pixel\.|(?:^|\/|[-_])logo(?:[-_.]|$))/i.test(lowerSrc)) {
      return true;
    }
  }

  return false;
}

function getImgCandidateSrc(tag: string): string {
  const candidates = [
    getHtmlAttr(tag, 'src'),
    getHtmlAttr(tag, 'data-src'),
    getHtmlAttr(tag, 'data-lazy-src'),
    getHtmlAttr(tag, 'data-original')
  ];
  for (const cand of candidates) {
    const norm = normalizeThumbnailSrc(cand);
    if (norm) return norm;
  }
  const srcset = getHtmlAttr(tag, 'srcset');
  if (srcset) {
    const firstUrl = srcset.split(',')[0]?.trim().split(/\s+/)[0] || '';
    const norm = normalizeThumbnailSrc(firstUrl);
    if (norm) return norm;
  }
  return '';
}

/**
 * Extracts the first valid, non-decorative article image (src + alt) in exact document order
 * from an article's rich-text HTML content.
 */
export function extractFirstImageMetaFromContent(
  htmlContent: string | null | undefined,
  disallowedUrls: Array<string | null | undefined> = []
): { src: string; alt: string } | null {
  if (!htmlContent || typeof htmlContent !== 'string') return null;

  const imgTagRegex = /<img\b[^>]*>/gi;
  let tagMatch: RegExpExecArray | null;

  while ((tagMatch = imgTagRegex.exec(htmlContent)) !== null) {
    const tag = tagMatch[0];
    const normalized = getImgCandidateSrc(tag);
    if (
      normalized &&
      !isDecorativeOrIconImgTag(tag, normalized) &&
      !isGenericBrandingThumbnailUrl(normalized, disallowedUrls)
    ) {
      return {
        src: normalized,
        alt: getHtmlAttr(tag, 'alt').trim()
      };
    }
  }

  return null;
}

/**
 * Convenience helper returning only the normalized URL/Data URI of the first actual article image in content.
 */
export function extractFirstImageFromContent(
  htmlContent: string | null | undefined,
  disallowedUrls: Array<string | null | undefined> = []
): string {
  return extractFirstImageMetaFromContent(htmlContent, disallowedUrls)?.src || '';
}

/**
 * Resolves the first explicit cover field on a BlogPost across canonical and legacy field names
 * (`thumbnailUrl`, `featuredImage`, `coverImage`, `imageUrl`, `bannerImage`, `image`).
 * Rejects SVG assets, generic branding banners, and the website's own logo.
 */
export function resolveExplicitPostCoverField(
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
  for (const f of fields) {
    const raw = extractRawImageFieldValue(f);
    const norm = normalizeThumbnailSrc(raw);
    if (
      norm &&
      !norm.toLowerCase().startsWith('data:image/svg+xml') &&
      !/\.svg(?:[?#]|$)/i.test(norm) &&
      !isGenericBrandingThumbnailUrl(norm, disallowedUrls)
    ) {
      return norm;
    }
  }
  return '';
}

/**
 * Single authoritative thumbnail resolution rule shared across Blog cards, Preview,
 * client SEO tags, SSR HTML tags, and static `dist/og-blog/` builds:
 *
 * 1. If `post.thumbnailIsCustomOverride === true` and an explicit cover field is valid -> custom cover.
 * 2. Otherwise, always use the first actual article image inside `post.content`
 *    (so an older/stale cover field never overrides the article's real first image).
 * 3. Otherwise, fall back to valid `thumbnailUrl` / `featuredImage` / `coverImage` / `image`.
 * 4. Otherwise -> '' (never substitutes a generic branding image or website logo).
 */
export function getSingleArticleThumbnailUrl(
  post?: Partial<BlogPost> | null,
  disallowedUrls: Array<string | null | undefined> = []
): string {
  if (!post) return '';
  const explicit = resolveExplicitPostCoverField(post, disallowedUrls);
  if (post.thumbnailIsCustomOverride === true && explicit) {
    return explicit;
  }
  if (post.content) {
    const firstContentImg = extractFirstImageFromContent(post.content, disallowedUrls);
    if (firstContentImg) return firstContentImg;
  }
  return explicit;
}

/**
 * Deterministic 8-hex-char FNV-1a fingerprint over exact binary image bytes (Uint8Array).
 * Used identically by client SEO metadata and static build pre-rendering so filenames
 * and metadata URLs always bind to the exact image bytes and bust stale CDN caches.
 */
export const SOCIAL_OG_IMAGE_VARIANT_TAG = '|og1200-v3-url';

export function computeUint8ArrayHash8(bytes: Uint8Array): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function computeSocialOgUint8ArrayHash8(bytes: Uint8Array): string {
  const tagBytes = new TextEncoder().encode(SOCIAL_OG_IMAGE_VARIANT_TAG);
  const combined = new Uint8Array(bytes.length + tagBytes.length);
  combined.set(bytes, 0);
  combined.set(tagBytes, bytes.length);
  return computeUint8ArrayHash8(combined);
}

export function decodeDataUriBase64ToBytes(dataUri: string): Uint8Array | null {
  const match = dataUri.match(
    /^data:image\/[a-zA-Z0-9.+-]+(?:;[a-zA-Z0-9=_-]+)*;base64,([A-Za-z0-9+/=\s]+)$/i
  );
  if (!match) return null;
  const b64 = match[1].replace(/\s+/g, '');
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  }
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  return null;
}

export function computeImageDataUriHash8(dataUri: string): string {
  const bytes = decodeDataUriBase64ToBytes(dataUri);
  if (bytes) {
    return computeUint8ArrayHash8(bytes);
  }
  const encoded = new TextEncoder().encode(dataUri);
  return computeUint8ArrayHash8(encoded);
}

export function computeSocialOgDataUriHash8(dataUri: string): string {
  const bytes = decodeDataUriBase64ToBytes(dataUri);
  if (bytes) {
    return computeSocialOgUint8ArrayHash8(bytes);
  }
  const encoded = new TextEncoder().encode(dataUri);
  return computeSocialOgUint8ArrayHash8(encoded);
}

/**
 * Estimates UTF-8 byte length of a string or serializable object cleanly across Node and browsers.
 */
export function estimateUtf8Bytes(input: unknown): number {
  const str = typeof input === 'string' ? input : JSON.stringify(input);
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).length;
  }
  return unescape(encodeURIComponent(str)).length;
}

/**
 * Strips HTML tags and computes a clean plain-text excerpt.
 */
export function extractPlainTextExcerpt(htmlContent: string, maxLength: number = 160): string {
  if (!htmlContent) return '';
  const plain = htmlContent
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();

  if (plain.length <= maxLength) return plain;
  return plain.slice(0, maxLength - 1).trimEnd() + '…';
}

/**
 * Returns an article's own excerpt or body-text summary for article cards and SEO metadata.
 * Rejects any generic website description and returns '' when the article has no valid summary.
 */
export function getArticleCardExcerpt(
  post?: Pick<Partial<BlogPost>, 'excerpt' | 'content'> | null,
  maxLength: number = 160,
  extraSiteDescriptions: Array<string | null | undefined> = []
): string {
  if (!post) return '';
  const rawExcerpt = (post.excerpt || '').trim();
  if (rawExcerpt && !isGenericWebsiteDescriptionText(rawExcerpt, extraSiteDescriptions)) {
    return rawExcerpt;
  }
  const contentExcerpt = extractPlainTextExcerpt(post.content || '', maxLength);
  if (contentExcerpt && !isGenericWebsiteDescriptionText(contentExcerpt, extraSiteDescriptions)) {
    return contentExcerpt;
  }
  return '';
}

/**
 * Automatically derives and preserves the article's thumbnail before saving:
 * - If `thumbnailIsCustomOverride` is true and an explicit cover exists, keep the custom cover.
 * - Otherwise, automatically use the first actual image inside `post.content` if one exists,
 *   or keep the fallback cover field if provided, or cleanly persist '' (for default placeholder).
 */
export function sanitizePostThumbnail(post: BlogPost): BlogPost {
  const explicitThumb = resolveExplicitPostCoverField(post);
  const firstContentImg = extractFirstImageMetaFromContent(post.content);

  let resolvedThumb = '';
  let resolvedAlt = (post.thumbnailAlt || '').trim();
  const hasExplicitCustom = Boolean(post.thumbnailIsCustomOverride && explicitThumb);

  if (hasExplicitCustom) {
    resolvedThumb = explicitThumb;
  } else if (firstContentImg) {
    resolvedThumb = firstContentImg.src;
    if (!resolvedAlt && firstContentImg.alt) {
      resolvedAlt = firstContentImg.alt;
    }
  } else {
    resolvedThumb = explicitThumb;
  }

  return {
    ...post,
    thumbnailUrl: resolvedThumb,
    thumbnailIsCustomOverride: hasExplicitCustom,
    thumbnailAlt: resolvedAlt || `${post.title} – Featured Image`
  };
}

// --- Merged from src/utils/whatsappUtils.ts ---

export type WhatsAppButtonPosition = 'bottom-right' | 'bottom-left';
export type WhatsAppButtonSize = 'small' | 'medium' | 'large';
export type WhatsAppButtonShape = 'rounded' | 'pill';
export type WhatsAppButtonDisplayMode = 'floating' | 'normal';

export interface WhatsAppContactSettings {
  enabled: boolean;
  phoneNumber: string;
  buttonText: string;
  defaultMessage: string;
  backgroundColor: string;
  textColor: string;
  position: WhatsAppButtonPosition;
  size: WhatsAppButtonSize;
  shape: WhatsAppButtonShape;
  showIcon: boolean;
  displayMode: WhatsAppButtonDisplayMode;
}

export const DEFAULT_WHATSAPP_CONTACT: WhatsAppContactSettings = {
  enabled: true,
  phoneNumber: '+250782971258',
  buttonText: 'Twandikire kuri WhatsApp',
  defaultMessage: 'Muraho! Ndifuza kumenya byinshi kuri serivisi za ISEZERANO ONLINE.',
  backgroundColor: '#25D366',
  textColor: '#ffffff',
  position: 'bottom-right',
  size: 'medium',
  shape: 'pill',
  showIcon: true,
  displayMode: 'floating'
};

export const DEFAULT_WHATSAPP_NUMBER = '+250782971258';
export const DEFAULT_WHATSAPP_BUTTON_TEXT = 'Twandikire kuri WhatsApp';
export const DEFAULT_WHATSAPP_MESSAGE =
  'Muraho! Ndifuza kumenya byinshi kuri serivisi za ISEZERANO ONLINE.';

export interface WhatsAppValidationResult {
  valid: boolean;
  normalized: string;
  waMeDigits: string;
  error?: string;
}

export const cleanPhoneInput = (raw: string): string => {
  const compact = (raw || '').trim().replace(/[\s\-().]/g, '');
  if (compact.startsWith('00')) {
    return `+${compact.slice(2)}`;
  }
  return compact;
};

export const validateAndNormalizeWhatsAppNumber = (rawInput: string): WhatsAppValidationResult => {
  const cleaned = cleanPhoneInput(rawInput);

  if (!cleaned) {
    return {
      valid: false,
      normalized: '',
      waMeDigits: '',
      error: 'WhatsApp phone number is required. Include country code (e.g. +250782971258).'
    };
  }

  if (!/^\+?\d+$/.test(cleaned)) {
    return {
      valid: false,
      normalized: '',
      waMeDigits: '',
      error: 'Phone number can only contain digits, spaces, brackets, dashes, and a leading + country code.'
    };
  }

  if (!cleaned.startsWith('+') && cleaned.startsWith('0')) {
    return {
      valid: false,
      normalized: '',
      waMeDigits: '',
      error: 'Include the international country code with + (for example: +250782971258 instead of 0782971258).'
    };
  }

  const digits = cleaned.replace(/\D/g, '');

  if (digits.length < 8 || digits.length > 15) {
    return {
      valid: false,
      normalized: '',
      waMeDigits: '',
      error: 'Phone number must have between 8 and 15 digits including the country code (e.g. +250782971258).'
    };
  }

  if (digits.startsWith('0')) {
    return {
      valid: false,
      normalized: '',
      waMeDigits: '',
      error: 'Country code cannot start with 0. Example: +250782971258.'
    };
  }

  return {
    valid: true,
    normalized: `+${digits}`,
    waMeDigits: digits
  };
};

export const toWaMeDigits = (phoneNumber: string): string => {
  const validation = validateAndNormalizeWhatsAppNumber(phoneNumber);
  return validation.valid ? validation.waMeDigits : '';
};

export const buildWhatsAppChatUrl = (phoneNumber: string, defaultMessage?: string): string => {
  const digits = toWaMeDigits(phoneNumber);
  if (!digits) return '';

  const base = `https://wa.me/${digits}`;
  const trimmedMsg = (defaultMessage || '').trim();
  if (!trimmedMsg) return base;

  return `${base}?text=${encodeURIComponent(trimmedMsg)}`;
};

export const formatWhatsAppDisplayNumber = (phoneNumber: string): string => {
  const validation = validateAndNormalizeWhatsAppNumber(phoneNumber);
  if (!validation.valid) return phoneNumber || DEFAULT_WHATSAPP_NUMBER;
  const { normalized, waMeDigits } = validation;
  if (waMeDigits.startsWith('250') && waMeDigits.length === 12) {
    return `+250 ${waMeDigits.slice(3, 6)} ${waMeDigits.slice(6, 9)} ${waMeDigits.slice(9, 12)}`;
  }
  return normalized;
};

export const sanitizeHexColor = (value: string | undefined, fallback: string): string => {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
};

const VALID_POSITIONS: WhatsAppButtonPosition[] = ['bottom-right', 'bottom-left'];
const VALID_SIZES: WhatsAppButtonSize[] = ['small', 'medium', 'large'];
const VALID_SHAPES: WhatsAppButtonShape[] = ['rounded', 'pill'];
const VALID_DISPLAY_MODES: WhatsAppButtonDisplayMode[] = ['floating', 'normal'];

export const normalizeWhatsAppSettings = (
  raw?: Partial<WhatsAppContactSettings> | null
): WhatsAppContactSettings => {
  const source = raw || {};
  const numberCheck = validateAndNormalizeWhatsAppNumber(source.phoneNumber || '');

  return {
    enabled: typeof source.enabled === 'boolean' ? source.enabled : DEFAULT_WHATSAPP_CONTACT.enabled,
    phoneNumber: numberCheck.valid ? numberCheck.normalized : DEFAULT_WHATSAPP_CONTACT.phoneNumber,
    buttonText:
      typeof source.buttonText === 'string' && source.buttonText.trim().length > 0
        ? source.buttonText.trim()
        : DEFAULT_WHATSAPP_CONTACT.buttonText,
    defaultMessage:
      typeof source.defaultMessage === 'string'
        ? source.defaultMessage
        : DEFAULT_WHATSAPP_CONTACT.defaultMessage,
    backgroundColor: sanitizeHexColor(source.backgroundColor, DEFAULT_WHATSAPP_CONTACT.backgroundColor),
    textColor: sanitizeHexColor(source.textColor, DEFAULT_WHATSAPP_CONTACT.textColor),
    position: VALID_POSITIONS.includes(source.position as WhatsAppButtonPosition)
      ? (source.position as WhatsAppButtonPosition)
      : DEFAULT_WHATSAPP_CONTACT.position,
    size: VALID_SIZES.includes(source.size as WhatsAppButtonSize)
      ? (source.size as WhatsAppButtonSize)
      : DEFAULT_WHATSAPP_CONTACT.size,
    shape: VALID_SHAPES.includes(source.shape as WhatsAppButtonShape)
      ? (source.shape as WhatsAppButtonShape)
      : DEFAULT_WHATSAPP_CONTACT.shape,
    showIcon: typeof source.showIcon === 'boolean' ? source.showIcon : DEFAULT_WHATSAPP_CONTACT.showIcon,
    displayMode: VALID_DISPLAY_MODES.includes(source.displayMode as WhatsAppButtonDisplayMode)
      ? (source.displayMode as WhatsAppButtonDisplayMode)
      : DEFAULT_WHATSAPP_CONTACT.displayMode
  };
};
