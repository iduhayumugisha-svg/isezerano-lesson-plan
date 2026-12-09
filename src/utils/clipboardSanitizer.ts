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
    };

const SAFE_RASTER_DATA_URI_REGEX = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i;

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

/**
 * Validates and normalizes direct MP4/WebM/MOV video URLs and allowlisted YouTube/Vimeo embed URLs.
 * Rejects javascript:, vbscript:, data:, svg, and unsafe schemes.
 */
export const resolveSafeVideoInputUrl = (rawUrl: string | null | undefined): ResolvedSafeVideoUrl => {
  if (typeof rawUrl !== 'string') {
    return { valid: false, error: 'Please enter a valid video URL.' };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Video URL is required.' };
  }

  const compact = trimmed.replace(/[\u0000-\u0020\u007F]+/g, '');
  if (/^(javascript|vbscript|data|file|blob):/i.test(compact)) {
    return { valid: false, error: 'Unsafe or temporary URL scheme is not allowed.' };
  }

  // Allow root-relative hosted media paths (e.g. /media/promo.mp4)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    const cleanRel = sanitizeSafeColumnUrl(trimmed, false);
    if (!cleanRel) return { valid: false, error: 'Invalid video path.' };
    const lowerRel = cleanRel.toLowerCase();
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
    } else if (parsed.pathname.startsWith('/embed/') || parsed.pathname.startsWith('/shorts/')) {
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
    const match = parsed.pathname.match(/\/(?:video\/)?(\d{5,15})/);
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

  // 3. Direct hosted video file or Firebase Storage video URL
  const safeCleanUrl = sanitizeSafeColumnUrl(trimmed, false);
  if (!safeCleanUrl) {
    return { valid: false, error: 'URL did not pass safety validation.' };
  }
  const lowerPath = parsed.pathname.toLowerCase();
  const mimeType: 'video/mp4' | 'video/webm' | 'video/quicktime' = lowerPath.endsWith('.webm')
    ? 'video/webm'
    : lowerPath.endsWith('.mov')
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
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (/\.(mp4|webm|mov)(\?.*)?$/i.test(trimmed)) return true;
  if (/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch|shorts|embed)|youtu\.be\/|youtube-nocookie\.com\/embed\/|vimeo\.com\/|player\.vimeo\.com\/video\/)/i.test(trimmed)) {
    return true;
  }
  return false;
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

  // Reject any control chars or obfuscated schemes before validation
  const compact = trimmed.replace(/[\u0000-\u0020\u007F]+/g, '');
  if (/^(javascript|vbscript|file|blob):/i.test(compact)) {
    // Note: blob: from external sites is unsafe/ephemeral; reject on paste
    return '';
  }

  if (compact.toLowerCase().startsWith('data:')) {
    if (allowSafeRasterDataImage && SAFE_RASTER_DATA_URI_REGEX.test(compact)) {
      // Limit arbitrary clipboard inline data URI length to 4 MB before storage upload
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

/**
 * Parses and sanitizes untrusted clipboard HTML into pure React-safe structured blocks
 * (headings, rich formatted text runs with safe links, and separate validated image elements).
 * Strips all scripts, event handlers, SVGs, iframes, and unsafe URLs.
 */
export const sanitizePastedHtmlToBlocks = (rawHtml: string): PastedClipboardBlock[] => {
  if (typeof rawHtml !== 'string' || !rawHtml.trim()) return [];
  const ParserCtor =
    typeof DOMParser !== 'undefined'
      ? DOMParser
      : typeof window !== 'undefined' && typeof window.DOMParser !== 'undefined'
      ? window.DOMParser
      : undefined;
  if (!ParserCtor) {
    // Safe tag-stripped fallback for non-DOM runtimes
    const plain = rawHtml.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    return plain ? [{ kind: 'text', text: plain, runs: [{ text: plain }] }] : [];
  }

  const parser = new ParserCtor();
  const doc = parser.parseFromString(rawHtml, 'text/html');
  const blocks: PastedClipboardBlock[] = [];
  let pendingRuns: HeaderFormattedRun[] = [];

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

    if (tag === 'IMG') {
      // Extract embedded image as its own standalone image block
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
      const rawVidSrc =
        el.getAttribute('src') ||
        el.querySelector('source[src]')?.getAttribute('src') ||
        '';
      const resolvedVid = resolveSafeVideoInputUrl(rawVidSrc);
      if (resolvedVid.valid) {
        blocks.push({
          kind: 'video',
          src: resolvedVid.videoUrl || '',
          sourceType: resolvedVid.sourceType || 'direct',
          embedUrl: resolvedVid.videoEmbedUrl,
          mimeType: resolvedVid.mimeType,
          label: (el.getAttribute('title') || el.getAttribute('aria-label') || 'Pasted Video').slice(0, 60)
        });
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
      // Check if container holds nested headings or sub-blocks
      const hasSubBlocks = Array.from(el.children).some((c) => {
        const ct = c.tagName.toUpperCase();
        return BLOCK_TAG_NAMES.has(ct) || Boolean(HEADING_FONT_SIZE[ct]) || ct === 'IMG';
      });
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

    // Inline node at top level
    const inlineRuns: HeaderFormattedRun[] = [];
    collectInlineRuns(el, {}, inlineRuns);
    if (inlineRuns.length > 0) {
      pendingRuns.push(...inlineRuns);
    }
  };

  Array.from(doc.body.childNodes).forEach(walkNode);
  flushPendingText();

  return blocks.slice(0, 8);
};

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

  // 1. Inspect binary clipboard items/files first
  const seenFileSignatures = new Set<string>();
  const addCandidateFile = (file: File | null) => {
    if (!file) return;
    const sig = `${file.name}:${file.size}:${file.type}`;
    if (seenFileSignatures.has(sig)) return;
    seenFileSignatures.add(sig);

    const lowerType = (file.type || '').toLowerCase();
    const lowerName = (file.name || '').toLowerCase();
    const looksLikeVideo =
      lowerType.startsWith('video/') ||
      lowerName.endsWith('.mp4') ||
      lowerName.endsWith('.webm') ||
      lowerName.endsWith('.mov') ||
      lowerName.endsWith('.m4v');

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
        result.rejectedReasons.push(vidVal.error);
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
      result.rejectedReasons.push(validation.error);
    }
  };

  if (dt.items && dt.items.length > 0) {
    for (let i = 0; i < dt.items.length; i += 1) {
      const item = dt.items[i];
      if (item.kind === 'file') {
        addCandidateFile(item.getAsFile());
      }
    }
  }
  if (dt.files && dt.files.length > 0) {
    for (let i = 0; i < dt.files.length; i += 1) {
      addCandidateFile(dt.files[i]);
    }
  }

  // 2. Inspect text/html when no direct binary files were supplied OR alongside HTML
  const html = dt.getData ? dt.getData('text/html') : '';
  const plain = dt.getData ? dt.getData('text/plain') : '';

  if (plain && plain.startsWith(HEADER_CLIPBOARD_MARKER_PREFIX)) {
    // Internal copy marker handled separately by the designer
    return result;
  }

  if (html && html.trim()) {
    const htmlBlocks = sanitizePastedHtmlToBlocks(html);
    for (const blk of htmlBlocks) {
      // If clipboard already provided raw binary image alongside single-img HTML (common in Chrome Copy Image), avoid duplicate image
      if (blk.kind === 'image' && result.imageFiles.length > 0 && htmlBlocks.length === 1) {
        continue;
      }
      if (blk.kind === 'video' && result.videoFiles.length > 0 && htmlBlocks.length === 1) {
        continue;
      }
      result.blocks.push(blk);
    }
  }

  // 3. Detect pasted plain-text video URL (direct MP4/WebM/MOV or YouTube/Vimeo) or fall back to plain text
  if (result.blocks.length === 0 && result.imageFiles.length === 0 && result.videoFiles.length === 0 && plain && plain.trim()) {
    const trimmedPlain = plain.trim();
    if (looksLikeVideoUrl(trimmedPlain)) {
      const resolvedVid = resolveSafeVideoInputUrl(trimmedPlain);
      if (resolvedVid.valid) {
        result.blocks.push({
          kind: 'video',
          src: resolvedVid.videoUrl || trimmedPlain,
          sourceType: resolvedVid.sourceType || 'direct',
          embedUrl: resolvedVid.videoEmbedUrl,
          mimeType: resolvedVid.mimeType,
          label: resolvedVid.sourceType === 'embed' ? 'Pasted Embedded Video' : 'Pasted Header Video'
        });
        return result;
      }
    }

    const cleanText = plain.replace(/\r\n/g, '\n').trim().slice(0, 500);
    if (cleanText) {
      result.blocks.push({
        kind: 'text',
        text: cleanText,
        runs: [{ text: cleanText }]
      });
    }
  }

  return result;
};
