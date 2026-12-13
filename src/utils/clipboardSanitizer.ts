import { HeaderFormattedRun } from '../types/websiteDesign';
import { sanitizeSafeColumnUrl } from './layoutBuilderUtils';

export const ALLOWED_CLIPBOARD_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif'
]);

export const MAX_CLIPBOARD_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB matches storage.rules

export const ALLOWED_CLIPBOARD_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime'
]);

export const MAX_CLIPBOARD_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB ceiling for header clips

export const VIDEO_CLIPBOARD_REFERENCE_MESSAGE =
  'The clipboard provided only a file reference or temporary browser stream rather than the actual video file data, so the video could not be uploaded. Please click "Upload Video" (or drag & drop the video file onto the canvas) or click "Video URL" to paste a hosted HTTPS MP4/WebM or YouTube/Vimeo link.';

export interface ClipboardImageValidationResult {
  valid: boolean;
  mimeType?: string;
  extension?: 'png' | 'jpg' | 'webp' | 'gif';
  error?: string;
}

export interface ClipboardVideoValidationResult {
  valid: boolean;
  mimeType?: 'video/mp4' | 'video/webm' | 'video/quicktime';
  extension?: 'mp4' | 'webm' | 'mov';
  error?: string;
}

export interface ResolvedSafeVideoUrl {
  valid: boolean;
  sourceType?: 'direct' | 'embed';
  videoUrl?: string;
  videoEmbedUrl?: string;
  mimeType?: 'video/mp4' | 'video/webm' | 'video/quicktime';
  error?: string;
}

export type PastedClipboardBlock =
  | {
      kind: 'heading';
      text: string;
      runs: HeaderFormattedRun[];
      fontSizePx: number;
    }
  | {
      kind: 'text';
      text: string;
      runs: HeaderFormattedRun[];
    }
  | {
      kind: 'image';
      src: string;
      alt: string;
      isDataUri: boolean;
    }
  | {
      kind: 'video';
      src: string;
      sourceType: 'direct' | 'embed';
      embedUrl?: string;
      mimeType?: 'video/mp4' | 'video/webm' | 'video/quicktime';
      label: string;
      isDataUri?: boolean;
    };

const SAFE_RASTER_DATA_URI_REGEX = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i;
const SAFE_VIDEO_DATA_URI_REGEX = /^data:video\/(mp4|webm|quicktime);base64,[A-Za-z0-9+/=\s]+$/i;
export const FIRESTORE_VIDEO_URI_REGEX = /^firestore-video:\/\/(hdr_media_[a-zA-Z0-9_-]{4,80})$/;

export const isFirestoreVideoUri = (rawUrl: string | null | undefined): boolean =>
  typeof rawUrl === 'string' && FIRESTORE_VIDEO_URI_REGEX.test(rawUrl.trim());

export const extractFirestoreVideoDocId = (rawUrl: string | null | undefined): string | null => {
  if (typeof rawUrl !== 'string') return null;
  const match = rawUrl.trim().match(FIRESTORE_VIDEO_URI_REGEX);
  return match ? match[1] : null;
};

/**
 * Validates raster image File/Blob objects from clipboard, file input, or drag-and-drop.
 * Explicitly blocks SVG (can embed JS), non-image files, empty payloads, and oversized payloads.
 */
export const validateClipboardImageFile = (file: File | Blob): ClipboardImageValidationResult => {
  if (!file || typeof file.size !== 'number') {
    return { valid: false, error: 'Invalid image payload.' };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'The pasted image is empty.' };
  }
  if (file.size > MAX_CLIPBOARD_IMAGE_BYTES) {
    return { valid: false, error: 'Image exceeds the 10 MB maximum upload limit.' };
  }

  let mime = (file.type || '').toLowerCase().split(';')[0].trim();
  if (!mime && 'name' in file && typeof (file as File).name === 'string') {
    const lowerName = (file as File).name.toLowerCase();
    if (lowerName.endsWith('.png')) mime = 'image/png';
    else if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) mime = 'image/jpeg';
    else if (lowerName.endsWith('.webp')) mime = 'image/webp';
    else if (lowerName.endsWith('.gif')) mime = 'image/gif';
  }

  if (!ALLOWED_CLIPBOARD_IMAGE_MIMES.has(mime)) {
    return {
      valid: false,
      error: `Unsupported image format (${mime || 'unknown'}). Only PNG, JPEG, WebP, and GIF images are allowed.`
    };
  }

  const extension: 'png' | 'jpg' | 'webp' | 'gif' =
    mime === 'image/png'
      ? 'png'
      : mime === 'image/webp'
      ? 'webp'
      : mime === 'image/gif'
      ? 'gif'
      : 'jpg';

  return { valid: true, mimeType: mime, extension };
};

/**
 * Validates video File/Blob payloads from file upload, drag-and-drop, or OS file clipboard.
 * Restricts formats to lightweight web-playable MP4, WebM, and MOV up to 25 MB.
 */
export const validateClipboardVideoFile = (file: File | Blob): ClipboardVideoValidationResult => {
  if (!file || typeof file.size !== 'number') {
    return { valid: false, error: 'Invalid video file payload.' };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'The selected video file is empty.' };
  }
  if (file.size > MAX_CLIPBOARD_VIDEO_BYTES) {
    return {
      valid: false,
      error:
        'Video exceeds the 25 MB limit. For fast header autoplay, upload a lightweight 5–15 second MP4 or WebM clip under 10 MB.'
    };
  }

  let mime = (file.type || '').toLowerCase().split(';')[0].trim();
  const fileName = 'name' in file && typeof (file as File).name === 'string' ? (file as File).name.toLowerCase() : '';
  if (!mime && fileName) {
    if (fileName.endsWith('.mp4') || fileName.endsWith('.m4v')) mime = 'video/mp4';
    else if (fileName.endsWith('.webm')) mime = 'video/webm';
    else if (fileName.endsWith('.mov')) mime = 'video/quicktime';
  }

  if (!ALLOWED_CLIPBOARD_VIDEO_MIMES.has(mime)) {
    return {
      valid: false,
      error: `Unsupported video format (${mime || 'unknown'}). Allowed header video formats: MP4, WebM, and MOV.`
    };
  }

  const typedMime = mime as 'video/mp4' | 'video/webm' | 'video/quicktime';
  const extension: 'mp4' | 'webm' | 'mov' =
    typedMime === 'video/webm' ? 'webm' : typedMime === 'video/quicktime' ? 'mov' : 'mp4';

  return { valid: true, mimeType: typedMime, extension };
};

const isDirectVideoPathnameOrMediaUrl = (parsed: URL, decodedPath: string): boolean => {
  if (/\.(mp4|webm|mov|m4v|ogv)$/i.test(decodedPath)) {
    return true;
  }
  const fullLower = parsed.toString().toLowerCase();
  if (
    parsed.hostname.toLowerCase().includes('firebasestorage.googleapis.com') &&
    /\.(mp4|webm|mov|m4v)([?&]|$)/i.test(fullLower)
  ) {
    return true;
  }
  const respType = (
    parsed.searchParams.get('response-content-type') ||
    parsed.searchParams.get('mime') ||
    ''
  ).toLowerCase();
  if (
    respType === 'video/mp4' ||
    respType === 'video/webm' ||
    respType === 'video/quicktime'
  ) {
    return true;
  }
  if (/\/video\/upload\//i.test(decodedPath) || parsed.searchParams.get('format') === 'mp4') {
    return true;
  }
  return false;
};

/**
 * Validates and normalizes direct MP4/WebM/MOV video URLs, Firestore persisted video URIs,
 * and allowlisted YouTube/Vimeo embed URLs.
 * Rejects javascript:, vbscript:, data:, svg, file:, blob:, and ordinary HTML webpage URLs.
 */
export const resolveSafeVideoInputUrl = (rawUrl: string | null | undefined): ResolvedSafeVideoUrl => {
  if (typeof rawUrl !== 'string') {
    return { valid: false, error: 'Please enter a valid video URL.' };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Video URL is required.' };
  }

  if (FIRESTORE_VIDEO_URI_REGEX.test(trimmed)) {
    return {
      valid: true,
      sourceType: 'direct',
      videoUrl: trimmed
    };
  }

  const compact = trimmed.replace(/[\u0000-\u0020\u007F]+/g, '');
  if (/^(javascript|vbscript|data|file|blob):/i.test(compact)) {
    return { valid: false, error: 'Unsafe or temporary URL scheme is not allowed.' };
  }

  // Allow root-relative hosted media paths strictly ending with a video extension (e.g. /media/promo.mp4)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    const cleanRel = sanitizeSafeColumnUrl(trimmed, false);
    if (!cleanRel) return { valid: false, error: 'Invalid video path.' };
    const lowerRel = cleanRel.toLowerCase().split(/[?#]/)[0];
    if (!/\.(mp4|webm|mov|m4v|ogv)$/i.test(lowerRel)) {
      return {
        valid: false,
        error: 'Video path must point directly to an MP4, WebM, or MOV video file.'
      };
    }
    const mime: 'video/mp4' | 'video/webm' | 'video/quicktime' = lowerRel.endsWith('.webm')
      ? 'video/webm'
      : lowerRel.endsWith('.mov')
      ? 'video/quicktime'
      : 'video/mp4';
    return { valid: true, sourceType: 'direct', videoUrl: cleanRel, mimeType: mime };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Please enter a full https:// video URL.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Only HTTPS or HTTP video URLs are supported.' };
  }

  const host = parsed.hostname.toLowerCase();

  // 1. Safe YouTube links -> privacy-enhanced muted-autoplay embed
  let youtubeId = '';
  if (host === 'youtu.be') {
    youtubeId = parsed.pathname.split('/').filter(Boolean)[0] || '';
  } else if (
    host === 'www.youtube.com' ||
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'www.youtube-nocookie.com' ||
    host === 'youtube-nocookie.com'
  ) {
    if (parsed.pathname === '/watch') {
      youtubeId = parsed.searchParams.get('v') || '';
    } else if (
      parsed.pathname.startsWith('/embed/') ||
      parsed.pathname.startsWith('/shorts/') ||
      parsed.pathname.startsWith('/live/')
    ) {
      youtubeId = parsed.pathname.split('/')[2] || '';
    }
  }
  if (youtubeId && /^[a-zA-Z0-9_-]{6,20}$/.test(youtubeId)) {
    const embedUrl = `https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&mute=1&loop=1&playlist=${youtubeId}&playsinline=1&rel=0&modestbranding=1`;
    return {
      valid: true,
      sourceType: 'embed',
      videoUrl: trimmed,
      videoEmbedUrl: embedUrl
    };
  }

  // 2. Safe Vimeo links -> muted background/autoplay player embed
  let vimeoId = '';
  if (host === 'vimeo.com' || host === 'www.vimeo.com' || host === 'player.vimeo.com') {
    const match = parsed.pathname.match(/\/(?:video\/|channels\/[^/]+\/)?(\d{5,15})/);
    if (match) vimeoId = match[1];
  }
  if (vimeoId) {
    const embedUrl = `https://player.vimeo.com/video/${vimeoId}?autoplay=1&muted=1&loop=1&playsinline=1&background=1`;
    return {
      valid: true,
      sourceType: 'embed',
      videoUrl: trimmed,
      videoEmbedUrl: embedUrl
    };
  }

  // 3. Direct hosted video file or Firebase Storage video URL (rejects ordinary HTML webpages)
  const safeCleanUrl = sanitizeSafeColumnUrl(trimmed, false);
  if (!safeCleanUrl) {
    return { valid: false, error: 'URL did not pass safety validation.' };
  }
  let decodedPath = parsed.pathname.toLowerCase();
  try {
    decodedPath = decodeURIComponent(parsed.pathname).toLowerCase();
  } catch {
    // keep undecoded path
  }
  if (!isDirectVideoPathnameOrMediaUrl(parsed, decodedPath)) {
    return {
      valid: false,
      error:
        'URL must point directly to an MP4, WebM, or MOV video file, or be a YouTube/Vimeo link.'
    };
  }
  const mimeType: 'video/mp4' | 'video/webm' | 'video/quicktime' = decodedPath.endsWith('.webm')
    ? 'video/webm'
    : decodedPath.endsWith('.mov')
    ? 'video/quicktime'
    : 'video/mp4';

  return {
    valid: true,
    sourceType: 'direct',
    videoUrl: safeCleanUrl,
    mimeType
  };
};

export const looksLikeVideoUrl = (rawText: string): boolean => {
  const trimmed = rawText.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  if (FIRESTORE_VIDEO_URI_REGEX.test(trimmed)) return true;
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (/\.(mp4|webm|mov|m4v|ogv)([?#].*)?$/i.test(trimmed)) return true;
  if (/firebasestorage\.googleapis\.com\/.*\.(mp4|webm|mov|m4v)/i.test(trimmed)) return true;
  if (/[?&](?:response-content-type|mime)=video(?:%2f|\/)(?:mp4|webm|quicktime)/i.test(trimmed)) {
    return true;
  }
  if (/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch|shorts|embed|live)|youtu\.be\/|youtube-nocookie\.com\/embed\/|vimeo\.com\/(?:channels\/[^/]+\/)?\d+|player\.vimeo\.com\/video\/\d+)/i.test(trimmed)) {
    return true;
  }
  return false;
};

/**
 * Detects whether clipboard text/URI-list is ONLY a local file path, bare filename,
 * or temporary blob:/file: reference rather than actual uploadable video data or a hosted HTTPS URL.
 */
export const detectVideoClipboardReference = (rawValue: string | null | undefined): string | null => {
  if (typeof rawValue !== 'string') return null;
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  const firstLine =
    trimmed
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0 && !line.startsWith('#')) || trimmed;

  const compact = firstLine.replace(/[\u0000-\u0020\u007F]+/g, '');
  if (/^blob:/i.test(compact)) {
    return VIDEO_CLIPBOARD_REFERENCE_MESSAGE;
  }
  if (/^file:/i.test(compact)) {
    return VIDEO_CLIPBOARD_REFERENCE_MESSAGE;
  }

  const videoFileExtRegex = /\.(mp4|webm|mov|m4v|mkv|avi|wmv|flv|3gp|ogv)(?:["']?)$/i;
  const unquoted = firstLine.replace(/^["']|["']$/g, '').trim();

  // Windows path (C:\...\clip.mp4 or \\server\share\clip.mp4)
  if ((/^[a-zA-Z]:[\\/]/.test(unquoted) || /^\\\\/.test(unquoted)) && videoFileExtRegex.test(unquoted)) {
    return VIDEO_CLIPBOARD_REFERENCE_MESSAGE;
  }
  // POSIX local path (/Users/.../clip.mp4, /home/.../clip.mp4, /storage/.../clip.mp4, ~/Videos/clip.mp4)
  if ((/^\/(Users|home|var|tmp|mnt|media|storage|Volumes|sdcard)\//i.test(unquoted) || /^~\//.test(unquoted)) && videoFileExtRegex.test(unquoted)) {
    return VIDEO_CLIPBOARD_REFERENCE_MESSAGE;
  }
  // Bare video filename copied without path (e.g. "clip.mp4" or "My Promo Clip.mp4")
  if (
    !/[\r\n]/.test(unquoted) &&
    unquoted.length <= 180 &&
    !/^(?:https?:|\/\/|\/)/i.test(unquoted) &&
    !/[.!?]\s/.test(unquoted) &&
    videoFileExtRegex.test(unquoted)
  ) {
    return VIDEO_CLIPBOARD_REFERENCE_MESSAGE;
  }

  return null;
};

/**
 * Sanitizes URLs extracted from clipboard HTML or image attributes.
 * Blocks javascript:, vbscript:, data:text/html, and SVG data URIs.
 */
export const sanitizeClipboardUrl = (
  rawUrl: string | null | undefined,
  allowSafeRasterDataImage = false
): string => {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  const compact = trimmed.replace(/[\u0000-\u0020\u007F]+/g, '');
  if (/^(javascript|vbscript|file|blob):/i.test(compact)) {
    return '';
  }

  if (compact.toLowerCase().startsWith('data:')) {
    if (allowSafeRasterDataImage && SAFE_RASTER_DATA_URI_REGEX.test(compact)) {
      return compact.length <= 4_500_000 ? compact : '';
    }
    return '';
  }

  return sanitizeSafeColumnUrl(trimmed, false);
};

/**
 * Converts a safe raster data URI (`data:image/png;base64,...`) into a File object
 * so pasted HTML embedded images can also be securely uploaded to Firebase Storage.
 */
export const dataUriToImageFile = (dataUri: string, baseName = 'pasted-image'): File | null => {
  if (!SAFE_RASTER_DATA_URI_REGEX.test(dataUri.trim())) return null;
  const commaIdx = dataUri.indexOf(',');
  if (commaIdx < 0) return null;
  const header = dataUri.slice(0, commaIdx);
  const b64 = dataUri.slice(commaIdx + 1).replace(/\s+/g, '');
  const mimeMatch = header.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64$/i);
  if (!mimeMatch) return null;
  const mime = mimeMatch[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : mimeMatch[1].toLowerCase();
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : mime === 'image/gif' ? 'gif' : 'jpg';

  try {
    const binStr = atob(b64);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i += 1) {
      bytes[i] = binStr.charCodeAt(i);
    }
    return new File([bytes], `${baseName}-${Date.now()}.${ext}`, { type: mime });
  } catch {
    return null;
  }
};

/**
 * Converts a safe video data URI (`data:video/mp4;base64,...`, WebM, QuickTime <= 25 MB)
 * into a File object for real upload to Firebase Storage.
 */
export const dataUriToVideoFile = (dataUri: string, baseName = 'pasted-video'): File | null => {
  const trimmed = dataUri.trim();
  if (!SAFE_VIDEO_DATA_URI_REGEX.test(trimmed)) return null;
  const commaIdx = trimmed.indexOf(',');
  if (commaIdx < 0) return null;
  const header = trimmed.slice(0, commaIdx);
  const b64 = trimmed.slice(commaIdx + 1).replace(/\s+/g, '');
  if (b64.length > 35_000_000) return null;
  const mimeMatch = header.match(/^data:(video\/(?:mp4|webm|quicktime));base64$/i);
  if (!mimeMatch) return null;
  const mime = mimeMatch[1].toLowerCase() as 'video/mp4' | 'video/webm' | 'video/quicktime';
  const ext = mime === 'video/webm' ? 'webm' : mime === 'video/quicktime' ? 'mov' : 'mp4';

  try {
    const binStr = atob(b64);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i += 1) {
      bytes[i] = binStr.charCodeAt(i);
    }
    if (bytes.length === 0 || bytes.length > MAX_CLIPBOARD_VIDEO_BYTES) {
      return null;
    }
    return new File([bytes], `${baseName}-${Date.now()}.${ext}`, { type: mime });
  } catch {
    return null;
  }
};

const DANGEROUS_TAG_NAMES = new Set([
  'SCRIPT',
  'STYLE',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'APPLET',
  'FORM',
  'INPUT',
  'TEXTAREA',
  'SELECT',
  'BUTTON',
  'SVG',
  'MATH',
  'LINK',
  'META',
  'BASE',
  'NOSCRIPT',
  'TEMPLATE',
  'FRAME',
  'FRAMESET'
]);

const HEADING_FONT_SIZE: Record<string, number> = {
  H1: 24,
  H2: 20,
  H3: 18,
  H4: 16,
  H5: 15,
  H6: 14
};

const BLOCK_TAG_NAMES = new Set([
  'P',
  'DIV',
  'SECTION',
  'ARTICLE',
  'HEADER',
  'FOOTER',
  'ASIDE',
  'FIGURE',
  'FIGCAPTION',
  'BLOCKQUOTE',
  'LI',
  'TR',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6'
]);

interface InlineFormatFlags {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  href?: string;
}

const mergeFormattedRuns = (runs: HeaderFormattedRun[]): HeaderFormattedRun[] => {
  const cleaned: HeaderFormattedRun[] = [];
  for (const run of runs) {
    if (!run.text) continue;
    const prev = cleaned[cleaned.length - 1];
    if (
      prev &&
      Boolean(prev.bold) === Boolean(run.bold) &&
      Boolean(prev.italic) === Boolean(run.italic) &&
      Boolean(prev.underline) === Boolean(run.underline) &&
      (prev.href || '') === (run.href || '')
    ) {
      prev.text += run.text;
    } else {
      cleaned.push({ ...run });
    }
  }
  return cleaned;
};

export interface SanitizedHtmlResult {
  blocks: PastedClipboardBlock[];
  rejectedReasons: string[];
}

const extractVideoBlockOrReason = (
  el: Element
): { block?: PastedClipboardBlock; rejectedReason?: string } => {
  const rawVidSrc = (
    el.getAttribute('src') ||
    el.getAttribute('data-src') ||
    el.querySelector('source[src]')?.getAttribute('src') ||
    el.querySelector('source[data-src]')?.getAttribute('data-src') ||
    ''
  ).trim();

  if (!rawVidSrc) {
    return { rejectedReason: VIDEO_CLIPBOARD_REFERENCE_MESSAGE };
  }

  const compact = rawVidSrc.replace(/[\u0000-\u0020\u007F]+/g, '');
  const dataMimeMatch = compact.match(/^data:(video\/(?:mp4|webm|quicktime));base64,/i);
  if (dataMimeMatch && SAFE_VIDEO_DATA_URI_REGEX.test(compact)) {
    const mimeType = dataMimeMatch[1].toLowerCase() as 'video/mp4' | 'video/webm' | 'video/quicktime';
    return {
      block: {
        kind: 'video',
        src: compact,
        sourceType: 'direct',
        mimeType,
        label: (el.getAttribute('title') || el.getAttribute('aria-label') || 'Pasted Video').slice(0, 60),
        isDataUri: true
      }
    };
  }

  const refMsg = detectVideoClipboardReference(rawVidSrc);
  if (refMsg) {
    return { rejectedReason: refMsg };
  }

  const resolvedVid = resolveSafeVideoInputUrl(rawVidSrc);
  if (resolvedVid.valid) {
    return {
      block: {
        kind: 'video',
        src: resolvedVid.videoUrl || '',
        sourceType: resolvedVid.sourceType || 'direct',
        embedUrl: resolvedVid.videoEmbedUrl,
        mimeType: resolvedVid.mimeType,
        label: (el.getAttribute('title') || el.getAttribute('aria-label') || 'Pasted Video').slice(0, 60)
      }
    };
  }

  return { rejectedReason: resolvedVid.error || VIDEO_CLIPBOARD_REFERENCE_MESSAGE };
};

/**
 * Parses untrusted clipboard HTML into React-safe structured blocks AND collects
 * explicit rejection explanations (e.g. `<video src="blob:...">` stream references).
 */
export const sanitizePastedHtmlDetailed = (rawHtml: string): SanitizedHtmlResult => {
  if (typeof rawHtml !== 'string' || !rawHtml.trim()) {
    return { blocks: [], rejectedReasons: [] };
  }
  const ParserCtor =
    typeof DOMParser !== 'undefined'
      ? DOMParser
      : typeof window !== 'undefined' && typeof window.DOMParser !== 'undefined'
      ? window.DOMParser
      : undefined;
  if (!ParserCtor) {
    const plain = rawHtml.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    return {
      blocks: plain ? [{ kind: 'text', text: plain, runs: [{ text: plain }] }] : [],
      rejectedReasons: []
    };
  }

  const parser = new ParserCtor();
  const doc = parser.parseFromString(rawHtml, 'text/html');
  const blocks: PastedClipboardBlock[] = [];
  const rejectedReasons: string[] = [];
  let pendingRuns: HeaderFormattedRun[] = [];

  const pushRejectedReason = (reason?: string) => {
    if (reason && !rejectedReasons.includes(reason)) {
      rejectedReasons.push(reason);
    }
  };

  const flushPendingText = () => {
    const merged = mergeFormattedRuns(pendingRuns);
    pendingRuns = [];
    const text = merged.map((r) => r.text).join('').replace(/\s+/g, ' ').trim();
    if (!text) return;
    blocks.push({ kind: 'text', text: text.slice(0, 500), runs: merged });
  };

  const collectInlineRuns = (node: Node, inherited: InlineFormatFlags, out: HeaderFormattedRun[]): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      const val = (node.textContent || '').replace(/[\r\n\t]+/g, ' ');
      if (val) {
        out.push({
          text: val,
          ...(inherited.bold ? { bold: true } : {}),
          ...(inherited.italic ? { italic: true } : {}),
          ...(inherited.underline ? { underline: true } : {}),
          ...(inherited.href ? { href: inherited.href } : {})
        });
      }
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    const tag = el.tagName.toUpperCase();
    if (DANGEROUS_TAG_NAMES.has(tag)) return;

    if (tag === 'BR') {
      out.push({ text: ' ', ...inherited });
      return;
    }

    if (tag === 'VIDEO') {
      const vidRes = extractVideoBlockOrReason(el);
      if (vidRes.block) {
        flushPendingText();
        blocks.push(vidRes.block);
      } else {
        pushRejectedReason(vidRes.rejectedReason);
      }
      return;
    }

    if (tag === 'IMG') {
      const safeSrc = sanitizeClipboardUrl(el.getAttribute('src'), true);
      if (safeSrc) {
        flushPendingText();
        blocks.push({
          kind: 'image',
          src: safeSrc,
          alt: (el.getAttribute('alt') || '').trim().slice(0, 120) || 'Pasted Image',
          isDataUri: safeSrc.toLowerCase().startsWith('data:')
        });
      }
      return;
    }

    const nextFlags: InlineFormatFlags = { ...inherited };
    if (tag === 'B' || tag === 'STRONG') nextFlags.bold = true;
    if (tag === 'I' || tag === 'EM') nextFlags.italic = true;
    if (tag === 'U') nextFlags.underline = true;
    if (tag === 'A') {
      const safeHref = sanitizeClipboardUrl(el.getAttribute('href'), false);
      if (safeHref) {
        nextFlags.href = safeHref;
      }
    }

    const children = Array.from(el.childNodes);
    for (const child of children) {
      collectInlineRuns(child, nextFlags, out);
    }
  };

  const walkNode = (node: Node): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = (node.textContent || '').replace(/[\r\n\t]+/g, ' ');
      if (txt.trim()) {
        pendingRuns.push({ text: txt });
      }
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const el = node as Element;
    const tag = el.tagName.toUpperCase();
    if (DANGEROUS_TAG_NAMES.has(tag)) return;

    if (tag === 'VIDEO') {
      flushPendingText();
      const vidRes = extractVideoBlockOrReason(el);
      if (vidRes.block) {
        blocks.push(vidRes.block);
      } else {
        pushRejectedReason(vidRes.rejectedReason);
      }
      return;
    }

    if (tag === 'IMG') {
      flushPendingText();
      const safeSrc = sanitizeClipboardUrl(el.getAttribute('src'), true);
      if (safeSrc) {
        blocks.push({
          kind: 'image',
          src: safeSrc,
          alt: (el.getAttribute('alt') || '').trim().slice(0, 120) || 'Pasted Image',
          isDataUri: safeSrc.toLowerCase().startsWith('data:')
        });
      }
      return;
    }

    if (HEADING_FONT_SIZE[tag]) {
      flushPendingText();
      const runs: HeaderFormattedRun[] = [];
      collectInlineRuns(el, { bold: true }, runs);
      const merged = mergeFormattedRuns(runs);
      const headingText = merged.map((r) => r.text).join('').replace(/\s+/g, ' ').trim();
      if (headingText) {
        blocks.push({
          kind: 'heading',
          text: headingText.slice(0, 200),
          runs: merged,
          fontSizePx: HEADING_FONT_SIZE[tag]
        });
      }
      return;
    }

    if (BLOCK_TAG_NAMES.has(tag)) {
      const hasSubBlocks =
        Array.from(el.children).some((c) => {
          const ct = c.tagName.toUpperCase();
          return (
            BLOCK_TAG_NAMES.has(ct) ||
            Boolean(HEADING_FONT_SIZE[ct]) ||
            ct === 'IMG' ||
            ct === 'VIDEO'
          );
        }) || Boolean(el.querySelector('video, img'));
      if (hasSubBlocks) {
        flushPendingText();
        Array.from(el.childNodes).forEach(walkNode);
        flushPendingText();
        return;
      }

      flushPendingText();
      const runs: HeaderFormattedRun[] = [];
      collectInlineRuns(el, {}, runs);
      const merged = mergeFormattedRuns(runs);
      const blockText = merged.map((r) => r.text).join('').replace(/\s+/g, ' ').trim();
      if (blockText) {
        blocks.push({
          kind: 'text',
          text: blockText.slice(0, 500),
          runs: merged
        });
      }
      return;
    }

    const inlineRuns: HeaderFormattedRun[] = [];
    collectInlineRuns(el, {}, inlineRuns);
    if (inlineRuns.length > 0) {
      pendingRuns.push(...inlineRuns);
    }
  };

  Array.from(doc.body.childNodes).forEach(walkNode);
  flushPendingText();

  return { blocks: blocks.slice(0, 8), rejectedReasons };
};

/**
 * Parses and sanitizes untrusted clipboard HTML into pure React-safe structured blocks
 * (headings, rich formatted text runs with safe links, and separate validated image/video elements).
 * Strips all scripts, event handlers, SVGs, iframes, and unsafe URLs.
 */
export const sanitizePastedHtmlToBlocks = (rawHtml: string): PastedClipboardBlock[] =>
  sanitizePastedHtmlDetailed(rawHtml).blocks;

export interface ParsedClipboardPayload {
  imageFiles: File[];
  videoFiles: File[];
  blocks: PastedClipboardBlock[];
  rejectedReasons: string[];
}

export const HEADER_CLIPBOARD_MARKER_PREFIX = 'ISEZERANO_HEADER_EL_CLIPBOARD:';

/**
 * Extracts validated images, videos, sanitized HTML rich blocks, or plain text from a ClipboardEvent's DataTransfer.
 */
export const extractClipboardPayloadFromDataTransfer = (
  dt: DataTransfer | null | undefined
): ParsedClipboardPayload => {
  const result: ParsedClipboardPayload = {
    imageFiles: [],
    videoFiles: [],
    blocks: [],
    rejectedReasons: []
  };
  if (!dt) return result;

  const pushRejected = (reason?: string) => {
    if (reason && !result.rejectedReasons.includes(reason)) {
      result.rejectedReasons.push(reason);
    }
  };

  // 1. Inspect binary clipboard items/files first
  const seenFileSignatures = new Set<string>();
  let sawBlockedFileItem = false;
  let blockedFileWasVideo = false;

  const addCandidateFile = (file: File | null) => {
    if (!file) return;
    const sig = `${file.name}:${file.size}:${file.type}`;
    if (seenFileSignatures.has(sig)) return;
    seenFileSignatures.add(sig);

    const lowerType = (file.type || '').toLowerCase().split(';')[0].trim();
    const lowerName = (file.name || '').toLowerCase();
    const looksLikeVideo =
      lowerType.startsWith('video/') ||
      /\.(mp4|webm|mov|m4v|mkv|avi|wmv|flv|3gp|ogv)$/i.test(lowerName);

    if (looksLikeVideo) {
      const vidVal = validateClipboardVideoFile(file);
      if (vidVal.valid) {
        const normalizedVid = file.name
          ? file
          : new File([file], `pasted-video-${Date.now()}.${vidVal.extension || 'mp4'}`, {
              type: vidVal.mimeType || 'video/mp4'
            });
        result.videoFiles.push(normalizedVid);
      } else if (vidVal.error) {
        pushRejected(vidVal.error);
      }
      return;
    }

    const validation = validateClipboardImageFile(file);
    if (validation.valid) {
      const normalizedFile = file.name
        ? file
        : new File([file], `pasted-image-${Date.now()}.${validation.extension || 'png'}`, {
            type: validation.mimeType || 'image/png'
          });
      result.imageFiles.push(normalizedFile);
    } else if (validation.error) {
      pushRejected(validation.error);
    }
  };

  if (dt.items && dt.items.length > 0) {
    for (let i = 0; i < dt.items.length; i += 1) {
      const item = dt.items[i];
      if (item.kind === 'file') {
        const extracted = item.getAsFile();
        if (extracted) {
          addCandidateFile(extracted);
        } else {
          sawBlockedFileItem = true;
          if ((item.type || '').toLowerCase().startsWith('video/')) {
            blockedFileWasVideo = true;
          }
        }
      }
    }
  }
  if (dt.files && dt.files.length > 0) {
    for (let i = 0; i < dt.files.length; i += 1) {
      addCandidateFile(dt.files[i]);
    }
  }

  // 2. Inspect text/html, text/uri-list, and text/plain
  const html = dt.getData ? dt.getData('text/html') : '';
  const uriList = dt.getData ? dt.getData('text/uri-list') : '';
  const plain = dt.getData ? dt.getData('text/plain') : '';

  if (plain && plain.startsWith(HEADER_CLIPBOARD_MARKER_PREFIX)) {
    return result;
  }

  if (html && html.trim()) {
    const htmlRes = sanitizePastedHtmlDetailed(html);
    for (const reason of htmlRes.rejectedReasons) {
      pushRejected(reason);
    }
    for (const blk of htmlRes.blocks) {
      if (blk.kind === 'image' && result.imageFiles.length > 0 && htmlRes.blocks.length === 1) {
        continue;
      }
      if (blk.kind === 'video' && result.videoFiles.length > 0 && htmlRes.blocks.length === 1) {
        continue;
      }
      result.blocks.push(blk);
    }
  }

  const uriFirstLine =
    (uriList || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.length > 0 && !l.startsWith('#')) || '';

  // Check if HTML resolved solely to a single text/link block representing a video URL or file reference
  if (
    result.imageFiles.length === 0 &&
    result.videoFiles.length === 0 &&
    result.blocks.length === 1 &&
    (result.blocks[0].kind === 'text' || result.blocks[0].kind === 'heading')
  ) {
    const onlyBlock = result.blocks[0];
    const linkHref = onlyBlock.runs.find((r) => Boolean(r.href))?.href || '';
    const refCandidate =
      detectVideoClipboardReference(uriFirstLine) ||
      detectVideoClipboardReference(plain?.trim()) ||
      detectVideoClipboardReference(onlyBlock.text) ||
      detectVideoClipboardReference(linkHref);
    if (refCandidate) {
      result.blocks = [];
      pushRejected(refCandidate);
      return result;
    }

    const vidCandidate = [uriFirstLine, plain?.trim() || '', linkHref, onlyBlock.text.trim()].find(
      (c) => c && looksLikeVideoUrl(c)
    );
    if (vidCandidate) {
      const resolvedVid = resolveSafeVideoInputUrl(vidCandidate);
      if (resolvedVid.valid) {
        result.blocks = [
          {
            kind: 'video',
            src: resolvedVid.videoUrl || vidCandidate,
            sourceType: resolvedVid.sourceType || 'direct',
            embedUrl: resolvedVid.videoEmbedUrl,
            mimeType: resolvedVid.mimeType,
            label:
              resolvedVid.sourceType === 'embed'
                ? 'Pasted Embedded Video'
                : 'Pasted Header Video'
          }
        ];
        return result;
      }
    }
  }

  // 3. Inspect URI list / plain text when no binary files or HTML blocks resolved
  if (result.blocks.length === 0 && result.imageFiles.length === 0 && result.videoFiles.length === 0) {
    const candidateRef = uriFirstLine || (plain ? plain.trim() : '');

    // Detect non-uploadable local file reference, bare filename, or external blob: URL
    const refError = detectVideoClipboardReference(candidateRef);
    if (refError) {
      pushRejected(refError);
      return result;
    }

    const candidateUrl = looksLikeVideoUrl(uriFirstLine)
      ? uriFirstLine
      : plain && looksLikeVideoUrl(plain.trim())
      ? plain.trim()
      : '';

    if (candidateUrl) {
      const resolvedVid = resolveSafeVideoInputUrl(candidateUrl);
      if (resolvedVid.valid) {
        result.blocks.push({
          kind: 'video',
          src: resolvedVid.videoUrl || candidateUrl,
          sourceType: resolvedVid.sourceType || 'direct',
          embedUrl: resolvedVid.videoEmbedUrl,
          mimeType: resolvedVid.mimeType,
          label: resolvedVid.sourceType === 'embed' ? 'Pasted Embedded Video' : 'Pasted Header Video'
        });
        return result;
      }
    }

    if (sawBlockedFileItem && (!plain || !plain.trim() || blockedFileWasVideo)) {
      pushRejected(VIDEO_CLIPBOARD_REFERENCE_MESSAGE);
      return result;
    }

    if (plain && plain.trim() && result.rejectedReasons.length === 0) {
      const cleanText = plain.replace(/\r\n/g, '\n').trim().slice(0, 500);
      if (cleanText) {
        result.blocks.push({
          kind: 'text',
          text: cleanText,
          runs: [{ text: cleanText }]
        });
      }
    }
  }

  return result;
};
