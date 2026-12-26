import {
  AdsSettings,
  DEFAULT_HOMEPAGE_IN_FEED_SLOT_POSITIONS,
  HomepageInFeedAdSlotConfig,
  HomepageInFeedAdSlotKey,
  InArticleAdSlotConfig,
  InArticleAdSlotKey,
  AdProviderId,
  AdSlotConfig,
  DEFAULT_GLOBAL_AD_SCRIPT_CONFIG,
  DEFAULT_IN_ARTICLE_SLOT_PARAGRAPHS,
  DEFAULT_LESSON_PLAN_IN_PAGE_PUSH_CONFIG,
  DEFAULT_MONETAG_IN_PAGE_PUSH_CONFIG,
  DEFAULT_MONETAG_ONCLICK_CONFIG,
  DEFAULT_MONETAG_VIGNETTE_CONFIG,
  GlobalAdScriptConfig,
  HOMEPAGE_IN_FEED_POSITION_LIMITS,
  HomepageInFeedAdsSettings,
  IN_ARTICLE_PARAGRAPH_LIMITS,
  IN_PAGE_PUSH_POLICY_VERSION,
  InArticleAdFormat,
  InArticleAdsSettings,
  InArticleDirectLinkCardConfig,
  LESSON_PLAN_AD_HEIGHT_LIMITS,
  LessonPlanAdFormat,
  LessonPlanAdSlotConfig,
  LessonPlanAdSlotKey,
  LessonPlanAdsSettings,
  LessonPlanInPagePushConfig,
  MonetagInPagePushConfig,
  MonetagOnclickConfig,
  MonetagVignetteConfig,
  createDefaultHomepageInFeedSlotConfig,
  createDefaultInArticleDirectLinkCardConfig,
  createDefaultInArticleSlotConfig,
  createDefaultLessonPlanAdSlotConfig
} from '../types/platform';

export type AdDeviceScope = 'mobile' | 'desktop' | 'all';

export type ArticleRenderSegment =
  | {
      type: 'html';
      key: string;
      html: string;
    }
  | {
      type: 'ad';
      key: string;
      slotId: InArticleAdSlotKey;
      slotConfig: InArticleAdSlotConfig;
    };

export interface ArticleAdInjectionResult {
  segments: ArticleRenderSegment[];
  totalParagraphs: number;
  placedSlots: InArticleAdSlotKey[];
  skippedSlots: Array<{ slotId: InArticleAdSlotKey; reason: string }>;
}

const VOID_HTML_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr'
]);

const NON_PROSE_ROOT_TAGS = new Set([
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'figure',
  'figcaption',
  'ul',
  'ol',
  'li',
  'blockquote',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'pre',
  'code',
  'iframe',
  'video',
  'audio',
  'picture',
  'img',
  'svg',
  'script',
  'style',
  'hr',
  'aside',
  'nav',
  'header',
  'footer'
]);

const INLINE_STYLE_WRAPPER_TAGS = new Set([
  'span',
  'font',
  'strong',
  'b',
  'i',
  'em',
  'u',
  'small',
  'mark'
]);

const BLOCK_CONTAINER_UNWRAP_TAGS = new Set([
  'div',
  'section',
  'article',
  'main',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  ...INLINE_STYLE_WRAPPER_TAGS
]);

const NESTED_BLOCK_HINT_REGEX =
  /<(p|figure|blockquote|ul|ol|table|iframe|div|section|article|h[1-6])(?=[\s/>])/i;

function splitSingleLevelHtmlBlocks(html: string): string[] {
  if (!html || typeof html !== 'string') return [];

  const blocks: string[] = [];
  const stack: string[] = [];
  let blockStart = 0;
  let i = 0;
  const len = html.length;

  while (i < len) {
    if (html[i] !== '<') {
      i++;
      continue;
    }

    // HTML comment <!-- ... -->
    if (html.startsWith('<!--', i)) {
      const commentEnd = html.indexOf('-->', i + 4);
      const nextPos = commentEnd === -1 ? len : commentEnd + 3;
      if (stack.length === 0) {
        const leadingText = html.slice(blockStart, i);
        if (leadingText.trim()) {
          blocks.push(leadingText);
        }
        blocks.push(html.slice(i, nextPos));
        blockStart = nextPos;
      }
      i = nextPos;
      continue;
    }

    // Find tag closing `>` respecting quoted attribute values
    let quote: '"' | "'" | null = null;
    let tagEnd = -1;
    for (let j = i + 1; j < len; j++) {
      const ch = html[j];
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === '>') {
        tagEnd = j;
        break;
      }
    }

    if (tagEnd === -1) {
      break;
    }

    const rawTagBody = html.slice(i + 1, tagEnd).trim();
    const isClosing = rawTagBody.startsWith('/');
    const isSelfClosing = rawTagBody.endsWith('/') || rawTagBody.startsWith('!');
    const nameMatch = rawTagBody.replace(/^\/+/, '').match(/^([a-zA-Z][a-zA-Z0-9:-]*)/);
    const tagName = nameMatch ? nameMatch[1].toLowerCase() : '';

    if (!tagName) {
      i = tagEnd + 1;
      continue;
    }

    if (!isClosing) {
      if (stack.length === 0 && i > blockStart) {
        const textBeforeTag = html.slice(blockStart, i);
        if (textBeforeTag.trim()) {
          blocks.push(textBeforeTag);
        }
        blockStart = i;
      }

      if (!isSelfClosing && !VOID_HTML_TAGS.has(tagName)) {
        stack.push(tagName);
      } else if (stack.length === 0) {
        blocks.push(html.slice(i, tagEnd + 1));
        blockStart = tagEnd + 1;
      }
    } else if (stack.length > 0) {
      // Unwind matching tag cleanly even if an inner tag was unclosed
      let matchIdx = -1;
      for (let k = stack.length - 1; k >= 0; k--) {
        if (stack[k] === tagName) {
          matchIdx = k;
          break;
        }
      }
      if (matchIdx !== -1) {
        stack.length = matchIdx;
        if (stack.length === 0) {
          blocks.push(html.slice(blockStart, tagEnd + 1));
          blockStart = tagEnd + 1;
        }
      }
    }

    i = tagEnd + 1;
  }

  if (blockStart < len) {
    const tail = html.slice(blockStart);
    if (tail.trim()) {
      blocks.push(tail);
    }
  }

  return blocks;
}

const getTopLevelTagName = (blockHtml: string): string | null => {
  const match = blockHtml.trim().match(/^<([a-zA-Z][a-zA-Z0-9:-]*)(?=[\s/>])/);
  return match ? match[1].toLowerCase() : null;
};

function expandWrapperBlock(block: string, depth: number = 0): string[] {
  if (depth >= 6) return [block];
  const trimmed = block.trim();
  const tagName = getTopLevelTagName(trimmed);
  if (!tagName || !BLOCK_CONTAINER_UNWRAP_TAGS.has(tagName)) {
    return [block];
  }

  const openEndIdx = trimmed.indexOf('>');
  if (openEndIdx === -1) return [block];
  const openTag = trimmed.slice(0, openEndIdx + 1);
  const closeSuffixMatch = trimmed.match(new RegExp(`<\\/${tagName}\\s*>$`, 'i'));
  const hasExplicitClose = Boolean(closeSuffixMatch);
  const closeTag = hasExplicitClose ? closeSuffixMatch![0] : `</${tagName}>`;
  const innerHtml = hasExplicitClose
    ? trimmed.slice(openEndIdx + 1, trimmed.length - closeTag.length)
    : trimmed.slice(openEndIdx + 1);

  if (!NESTED_BLOCK_HINT_REGEX.test(innerHtml)) {
    return [block];
  }

  const children = splitSingleLevelHtmlBlocks(innerHtml);
  if (children.length === 0) {
    return [block];
  }

  const expanded: string[] = [];
  const isInlineWrapper = INLINE_STYLE_WRAPPER_TAGS.has(tagName);
  const isHeadingWrapper = /^h[1-6]$/.test(tagName);

  for (const child of children) {
    const childTag = getTopLevelTagName(child);
    if (isInlineWrapper && childTag) {
      // Expand nested child blocks first, then preserve inline span/font styling cleanly around each piece
      const innerExpanded = expandWrapperBlock(child, depth + 1);
      for (const piece of innerExpanded) {
        expanded.push(`${openTag}${piece}${closeTag}`);
      }
    } else if (isHeadingWrapper && !childTag) {
      expanded.push(`${openTag}${child}${closeTag}`);
    } else {
      expanded.push(...expandWrapperBlock(child, depth + 1));
    }
  }

  return expanded;
}

/**
 * Splits HTML cleanly into balanced top-level blocks without breaking nested elements,
 * figures, captions, blockquotes, lists, headings, or inline markup, while automatically
 * unwrapping outer editor containers (`<h1>`, `<div>`, `<span>`) that wrap full `<p>` blocks.
 */
export function splitTopLevelHtmlBlocks(html: string): string[] {
  const initialBlocks = splitSingleLevelHtmlBlocks(html);
  const result: string[] = [];
  for (const block of initialBlocks) {
    result.push(...expandWrapperBlock(block, 0));
  }
  return result;
}

const stripHtmlForParagraphCheck = (blockHtml: string): string =>
  blockHtml
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&[a-z0-9#]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const unwrapInlineWrapperToInnerTag = (blockHtml: string): { tag: string | null; html: string } => {
  let current = blockHtml.trim();
  for (let i = 0; i < 4; i++) {
    const tag = getTopLevelTagName(current);
    if (!tag || !INLINE_STYLE_WRAPPER_TAGS.has(tag)) {
      return { tag, html: current };
    }
    const openEnd = current.indexOf('>');
    const closeMatch = current.match(new RegExp(`<\\/${tag}\\s*>$`, 'i'));
    if (openEnd === -1 || !closeMatch) {
      return { tag, html: current };
    }
    current = current.slice(openEnd + 1, current.length - closeMatch[0].length).trim();
  }
  return { tag: getTopLevelTagName(current), html: current };
};

/**
 * Determines whether a top-level HTML block is a genuine reading paragraph.
 * Strictly excludes headings, figures, captions, images, lists, blockquotes, embeds,
 * and empty/spacer lines.
 */
export function isQualifyingContentParagraphBlock(
  blockHtml: string,
  allowDivFallback: boolean = false
): boolean {
  const { tag: tagName, html: effectiveHtml } = unwrapInlineWrapperToInnerTag(blockHtml);
  if (!tagName || NON_PROSE_ROOT_TAGS.has(tagName)) {
    return false;
  }

  const isParagraphTag = tagName === 'p';
  const isFallbackDiv = allowDivFallback && tagName === 'div';
  if (!isParagraphTag && !isFallbackDiv) {
    return false;
  }

  // Never split inside wrapper blocks that contain nested structural/media sections
  if (
    isFallbackDiv &&
    /<(h[1-6]|figure|figcaption|ul|ol|blockquote|table|pre|iframe|video|audio|p)\b/i.test(effectiveHtml)
  ) {
    return false;
  }

  const plainText = stripHtmlForParagraphCheck(effectiveHtml);
  if (!plainText) {
    return false;
  }

  // Exclude image/embed-only paragraphs wrapping <img ... /> without real prose
  const hasMediaTag = /<(img|figure|iframe|video|audio|svg)\b/i.test(effectiveHtml);
  if (hasMediaTag && plainText.length < 20) {
    return false;
  }

  const wordCount = plainText.split(' ').filter(Boolean).length;
  return plainText.length >= 10 || wordCount >= 2;
}

export function getQualifyingParagraphBlockIndices(blocks: string[]): number[] {
  const pIndices: number[] = [];
  blocks.forEach((block, index) => {
    if (isQualifyingContentParagraphBlock(block, false)) {
      pIndices.push(index);
    }
  });

  if (pIndices.length >= 2) {
    return pIndices;
  }

  // Fallback for legacy articles pasted as top-level <div> text blocks instead of <p>
  const pOrDivIndices: number[] = [];
  blocks.forEach((block, index) => {
    if (isQualifyingContentParagraphBlock(block, true)) {
      pOrDivIndices.push(index);
    }
  });

  return pOrDivIndices.length > pIndices.length ? pOrDivIndices : pIndices;
}

export function countArticleContentParagraphs(html: string): number {
  const blocks = splitTopLevelHtmlBlocks(html);
  return getQualifyingParagraphBlockIndices(blocks).length;
}

const SLOT_ORDER: InArticleAdSlotKey[] = ['slot1', 'slot2', 'slot3'];

const isSlotAllowedOnDevice = (
  slot: InArticleAdSlotConfig,
  deviceType: AdDeviceScope
): boolean => {
  if (deviceType === 'mobile') return slot.mobileEnabled;
  if (deviceType === 'desktop') return slot.desktopEnabled;
  return slot.mobileEnabled || slot.desktopEnabled;
};

/**
 * Dynamically inserts enabled In-Article Ad Slots 1, 2, and 3 at safe paragraph boundaries
 * during DOM rendering WITHOUT modifying stored article HTML or SEO metadata.
 */
export function buildArticleRenderSegments(params: {
  html: string;
  adsSettings?: Partial<AdsSettings> | null;
  deviceType?: AdDeviceScope;
}): ArticleAdInjectionResult {
  const { html, adsSettings, deviceType = 'all' } = params;
  const blocks = splitTopLevelHtmlBlocks(html);

  if (blocks.length === 0) {
    return {
      segments: html ? [{ type: 'html', key: 'html-0', html }] : [],
      totalParagraphs: 0,
      placedSlots: [],
      skippedSlots: []
    };
  }

  const paragraphBlockIndices = getQualifyingParagraphBlockIndices(blocks);
  const totalParagraphs = paragraphBlockIndices.length;

  if (!adsSettings?.masterEnabled) {
    return {
      segments: [{ type: 'html', key: 'html-all', html }],
      totalParagraphs,
      placedSlots: [],
      skippedSlots: []
    };
  }

  const inArticleAds = normalizeInArticleAdsSettings(adsSettings.inArticleAds);
  const skippedSlots: Array<{ slotId: InArticleAdSlotKey; reason: string }> = [];

  const activeCandidates = SLOT_ORDER.map((slotId, orderIndex) => ({
    slotId,
    orderIndex,
    config: inArticleAds[slotId]
  })).filter((item) => {
    if (!isInArticleSlotRenderable(item.config)) {
      return false;
    }
    if (!isSlotAllowedOnDevice(item.config, deviceType)) {
      skippedSlots.push({ slotId: item.slotId, reason: 'device_disabled' });
      return false;
    }
    return true;
  });

  if (activeCandidates.length === 0) {
    return {
      segments: [{ type: 'html', key: 'html-all', html }],
      totalParagraphs,
      placedSlots: [],
      skippedSlots
    };
  }

  const blockIndexToInjection = new Map<
    number,
    {
      slotId: InArticleAdSlotKey;
      config: InArticleAdSlotConfig;
      afterParagraph: number;
    }
  >();

  // Order slots by configured paragraph number so spacing rules remain consistent
  activeCandidates.sort((a, b) => {
    if (a.config.afterParagraph !== b.config.afterParagraph) {
      return a.config.afterParagraph - b.config.afterParagraph;
    }
    return a.orderIndex - b.orderIndex;
  });

  const placedSlots: InArticleAdSlotKey[] = [];
  let lastPlacedAfterParagraph: number | null = null;

  for (const candidate of activeCandidates) {
    const targetParagraph = candidate.config.afterParagraph;

    // Short-article guard: must have at least 1 real content paragraph BEFORE and AFTER the ad
    if (totalParagraphs < 2 || targetParagraph >= totalParagraphs) {
      skippedSlots.push({
        slotId: candidate.slotId,
        reason: 'article_too_short_for_position'
      });
      continue;
    }

    // Anti-crowding guard: prevent two ads from appearing adjacent at the same boundary
    if (lastPlacedAfterParagraph !== null && targetParagraph <= lastPlacedAfterParagraph) {
      skippedSlots.push({
        slotId: candidate.slotId,
        reason: 'adjacent_ad_prevented'
      });
      continue;
    }

    const blockIndex = paragraphBlockIndices[targetParagraph - 1];
    if (blockIndex === undefined || blockIndexToInjection.has(blockIndex)) {
      skippedSlots.push({
        slotId: candidate.slotId,
        reason: 'adjacent_ad_prevented'
      });
      continue;
    }

    blockIndexToInjection.set(blockIndex, {
      slotId: candidate.slotId,
      config: candidate.config,
      afterParagraph: targetParagraph
    });
    placedSlots.push(candidate.slotId);
    lastPlacedAfterParagraph = targetParagraph;
  }

  if (blockIndexToInjection.size === 0) {
    return {
      segments: [{ type: 'html', key: 'html-all', html }],
      totalParagraphs,
      placedSlots: [],
      skippedSlots
    };
  }

  const segments: ArticleRenderSegment[] = [];
  let htmlBuffer = '';

  const flushHtmlBuffer = (suffix: string) => {
    if (htmlBuffer.trim()) {
      segments.push({
        type: 'html',
        key: `html-${suffix}`,
        html: htmlBuffer
      });
    }
    htmlBuffer = '';
  };

  blocks.forEach((block, index) => {
    htmlBuffer += block;
    const match = blockIndexToInjection.get(index);
    if (match) {
      flushHtmlBuffer(`before-${match.slotId}-${index}`);
      segments.push({
        type: 'ad',
        key: `ad-${match.slotId}-p${match.afterParagraph}`,
        slotId: match.slotId,
        slotConfig: match.config
      });
    }
  });

  flushHtmlBuffer('tail');

  return {
    segments,
    totalParagraphs,
    placedSlots,
    skippedSlots
  };
}

// ==================== HOMEPAGE IN-FEED AD PLANNER ====================
export const HOMEPAGE_IN_FEED_SLOT_KEYS: ReadonlyArray<HomepageInFeedAdSlotKey> = [
  'slot1',
  'slot2',
  'slot3'
];

export type HomepageFeedDeviceType = 'mobile' | 'desktop';

export interface HomepageInFeedPlacementItem {
  slotId: HomepageInFeedAdSlotKey;
  slotConfig: HomepageInFeedAdSlotConfig;
  afterPost: number;
}

export interface HomepageInFeedSkippedSlot {
  slotId: HomepageInFeedAdSlotKey;
  afterPost: number;
  reason:
    | 'master_disabled'
    | 'no_posts'
    | 'slot_disabled'
    | 'empty_or_blocked_code'
    | 'device_hidden'
    | 'beyond_post_count'
    | 'adjacent_ad_prevented';
}

export interface HomepageInFeedPlan {
  totalPosts: number;
  placementsByPosition: Record<number, HomepageInFeedPlacementItem>;
  placedSlots: HomepageInFeedAdSlotKey[];
  skippedSlots: HomepageInFeedSkippedSlot[];
}

export function buildHomepageAdPlan(params: {
  totalPosts: number;
  adsSettings: AdsSettings | null | undefined;
  deviceType: HomepageFeedDeviceType;
}): HomepageInFeedPlan {
  const { totalPosts, adsSettings, deviceType } = params;
  const safeTotal = Math.max(0, Math.floor(totalPosts || 0));
  const feedAds = normalizeHomepageInFeedAdsSettings(adsSettings?.homepageInFeedAds);
  const skippedSlots: HomepageInFeedSkippedSlot[] = [];
  const placementsByPosition: Record<number, HomepageInFeedPlacementItem> = {};
  const placedSlots: HomepageInFeedAdSlotKey[] = [];

  if (!adsSettings?.masterEnabled || safeTotal === 0) {
    const reason = !adsSettings?.masterEnabled ? 'master_disabled' : 'no_posts';
    for (const slotKey of HOMEPAGE_IN_FEED_SLOT_KEYS) {
      skippedSlots.push({
        slotId: slotKey,
        afterPost: feedAds[slotKey].afterPost,
        reason
      });
    }
    return {
      totalPosts: safeTotal,
      placementsByPosition,
      placedSlots,
      skippedSlots
    };
  }

  const eligible: Array<{
    slotId: HomepageInFeedAdSlotKey;
    orderIdx: number;
    afterPost: number;
    config: HomepageInFeedAdSlotConfig;
  }> = [];

  HOMEPAGE_IN_FEED_SLOT_KEYS.forEach((slotKey, orderIdx) => {
    const cfg = feedAds[slotKey];
    const targetPost = clampHomepageInFeedPosition(
      cfg.afterPost,
      DEFAULT_HOMEPAGE_IN_FEED_SLOT_POSITIONS[slotKey]
    );

    if (!cfg.enabled) {
      skippedSlots.push({ slotId: slotKey, afterPost: targetPost, reason: 'slot_disabled' });
      return;
    }

    if (!hasRenderableAdCode(cfg.code)) {
      skippedSlots.push({
        slotId: slotKey,
        afterPost: targetPost,
        reason: 'empty_or_blocked_code'
      });
      return;
    }

    const visibleOnDevice = deviceType === 'mobile' ? cfg.mobileEnabled : cfg.desktopEnabled;
    if (!visibleOnDevice) {
      skippedSlots.push({ slotId: slotKey, afterPost: targetPost, reason: 'device_hidden' });
      return;
    }

    if (targetPost > safeTotal) {
      skippedSlots.push({
        slotId: slotKey,
        afterPost: targetPost,
        reason: 'beyond_post_count'
      });
      return;
    }

    eligible.push({
      slotId: slotKey,
      orderIdx,
      afterPost: targetPost,
      config: { ...cfg, afterPost: targetPost }
    });
  });

  eligible.sort((a, b) => a.afterPost - b.afterPost || a.orderIdx - b.orderIdx);

  const usedPositions = new Set<number>();
  for (const item of eligible) {
    if (usedPositions.has(item.afterPost)) {
      skippedSlots.push({
        slotId: item.slotId,
        afterPost: item.afterPost,
        reason: 'adjacent_ad_prevented'
      });
      continue;
    }
    usedPositions.add(item.afterPost);
    placementsByPosition[item.afterPost] = {
      slotId: item.slotId,
      slotConfig: item.config,
      afterPost: item.afterPost
    };
    placedSlots.push(item.slotId);
  }

  return {
    totalPosts: safeTotal,
    placementsByPosition,
    placedSlots,
    skippedSlots
  };
}

// --- Merged from src/utils/inArticleAdUtils.ts ---

export const AD_PROVIDER_OPTIONS: ReadonlyArray<{
  id: AdProviderId;
  label: string;
  description: string;
}> = [
  {
    id: 'monetag',
    label: 'Monetag',
    description:
      'Primary advertising platform for ISEZERANO ONLINE (Native Banners, Direct Link Cards, Vignette, In-Page Push, Onclick, Classic Push /sw.js, and <meta name="monetag"> verification).'
  },
  {
    id: 'other',
    label: 'Other / Custom HTML & JS',
    description: 'Supports custom HTML/JavaScript sponsor banners or verification snippets.'
  }
];

export const AD_DISCLOSURE_LABEL_OPTIONS = ['Advertisement', 'Sponsored', 'Kwamamaza'] as const;

export const MAX_AD_CODE_LENGTH = 25000;

/**
 * Matches intrusive tab-opening Popunder / OnClick script sources (including `quge5.com` / zone `313598`)
 * inside **container/slot** HTML boxes while preserving Monetag In-Page Push (`nap5k.com/tag.min.js`),
 * Vignette (`n6wxm.com/vignette.min.js`), Direct Link (`uplcm.com/4/12329910`), Native Banners,
 * `<meta name="monetag" ...>` verification tags, and `/sw.js`.
 * Note: Dedicated Monetag Onclick (`onclickAd`) is managed through its own explicit global controller.
 */
export const INTRUSIVE_POPUNDER_SCRIPT_SRC_PATTERN =
  /(?:https?:)?\/\/(?:[^/"'\s]+\.)*(?:quge5\.com|glizauvo\.net|thubanoa\.com|niphaume\.com|propu\.sh)(?:\/[^"'\s]*)?/i;

const INTRUSIVE_POPUNDER_ZONE_PATTERN =
  /(?:\bdata-zone|\bdataset\.zone|\bzone)\s*[:=]\s*["']?313598["']?/i;

const INTRUSIVE_INLINE_POPUNDER_PATTERN =
  /\b(?:popunder|onclick[_-]?ad|openPopunder|clickUnder)\b|(?:\bdata-zone|\bdataset\.zone|\bzone)\s*[:=]\s*["']?313598["']?|quge5\.com/i;

export interface PopunderSanitizationResult {
  cleanedCode: string;
  removedCount: number;
  hadIntrusivePopunder: boolean;
}

const stripHtmlComments = (raw: string): string => raw.replace(/<!--[\s\S]*?-->/g, '');

export const detectIntrusivePopunderAdCode = (rawCode: unknown): boolean => {
  if (typeof rawCode !== 'string' || !rawCode.trim()) return false;
  const activeMarkup = stripHtmlComments(rawCode);
  if (!activeMarkup.trim()) return false;
  return (
    INTRUSIVE_POPUNDER_SCRIPT_SRC_PATTERN.test(activeMarkup) ||
    INTRUSIVE_POPUNDER_ZONE_PATTERN.test(activeMarkup) ||
    INTRUSIVE_INLINE_POPUNDER_PATTERN.test(activeMarkup)
  );
};

export const stripIntrusivePopunderAdCode = (
  rawCode: unknown,
  trimWhitespace: boolean = true
): PopunderSanitizationResult => {
  if (typeof rawCode !== 'string' || !rawCode) {
    return { cleanedCode: '', removedCount: 0, hadIntrusivePopunder: false };
  }

  let removedCount = 0;
  let working = rawCode.replace(/\u0000/g, '').slice(0, MAX_AD_CODE_LENGTH);

  // 1. Remove full <script ...>...</script> tags referencing OnClick/Popunder tags inside container slots
  working = working.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (fullMatch, attrs: string, body: string) => {
    const srcMatch = attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const src = (srcMatch?.[1] ?? srcMatch?.[2] ?? srcMatch?.[3] ?? '').trim();
    const isBlockedSrc = src ? INTRUSIVE_POPUNDER_SCRIPT_SRC_PATTERN.test(src) : false;
    const isBlockedZone = INTRUSIVE_POPUNDER_ZONE_PATTERN.test(attrs);
    const isBlockedInline = INTRUSIVE_INLINE_POPUNDER_PATTERN.test(`${attrs}\n${body}`);

    if (isBlockedSrc || isBlockedZone || isBlockedInline) {
      removedCount += 1;
      return '';
    }
    return fullMatch;
  });

  // 2. Remove unclosed/self-closing tags referencing blocked popunder domains/zones before line fallback
  if (detectIntrusivePopunderAdCode(working)) {
    working = working.replace(/<(?:script|iframe|img|a)\b[^>]*>/gi, (tag) => {
      if (detectIntrusivePopunderAdCode(tag)) {
        removedCount += 1;
        return '';
      }
      return tag;
    });
  }

  // 3. Also remove bare script-less lines containing blocked popunder loaders
  if (detectIntrusivePopunderAdCode(working)) {
    const filteredLines = working.split('\n').filter((line) => {
      if (detectIntrusivePopunderAdCode(line)) {
        removedCount += 1;
        return false;
      }
      return true;
    });
    working = filteredLines.join('\n');
  }

  const finalCode = trimWhitespace ? working.trim() : working;
  return {
    cleanedCode: finalCode,
    removedCount,
    hadIntrusivePopunder: removedCount > 0 || detectIntrusivePopunderAdCode(rawCode)
  };
};

let authorizedGlobalOnclickUrl: string | null = null;
let authorizedGlobalOnclickZone: string | null = null;

export const setAuthorizedGlobalOnclickConfig = (
  config: { enabled: boolean; scriptUrl?: string; zoneId?: string } | null
): void => {
  if (!config || !config.enabled || !config.scriptUrl) {
    authorizedGlobalOnclickUrl = null;
    authorizedGlobalOnclickZone = null;
    return;
  }
  authorizedGlobalOnclickUrl = config.scriptUrl.trim() || null;
  authorizedGlobalOnclickZone = config.zoneId?.replace(/\D/g, '') || null;
};

const isAuthorizedGlobalOnclickElement = (el: Element): boolean => {
  if (!authorizedGlobalOnclickUrl && !authorizedGlobalOnclickZone) return false;
  if (el.getAttribute('data-isezerano-global-ad') === 'monetag-onclick') {
    return true;
  }
  const src = el.getAttribute('src')?.trim() || '';
  if (authorizedGlobalOnclickUrl && src === authorizedGlobalOnclickUrl) {
    return true;
  }
  const zoneAttr = (el.getAttribute('data-zone') || el.getAttribute('zone') || '').trim();
  if (authorizedGlobalOnclickZone && zoneAttr === authorizedGlobalOnclickZone) {
    return true;
  }
  return false;
};

// ==================== IN-PAGE PUSH ISOLATION & BLOCKING ====================
export const IN_PAGE_PUSH_SCRIPT_SRC_PATTERN =
  /(?:https?:)?\/\/(?:[^/"'\s]+\.)*nap5k\.com\/tag\.min\.js(?:[?#][^"'\s]*)?|(?:^|[/=_-])in-page-push(?:[./?_-]|$)/i;

const IN_PAGE_PUSH_ZONE_PATTERN =
  /(?:\bdata-zone|\bdataset\.zone|\bzone)\s*[:=]\s*["']?(?:12322744|12321969)["']?/i;

const IN_PAGE_PUSH_INLINE_PATTERN =
  /nap5k\.com\/tag\.min\.js|(?:\bdata-zone|\bdataset\.zone|\bzone)\s*[:=]\s*["']?(?:12322744|12321969)["']?|\bin-page-push\b/i;

export interface InPagePushSanitizationResult {
  cleanedCode: string;
  removedCount: number;
  hadInPagePushScript: boolean;
}

export const detectInPagePushScriptCode = (rawCode: unknown): boolean => {
  if (typeof rawCode !== 'string' || !rawCode.trim()) return false;
  const activeMarkup = stripHtmlComments(rawCode);
  if (!activeMarkup.trim()) return false;
  return (
    IN_PAGE_PUSH_SCRIPT_SRC_PATTERN.test(activeMarkup) ||
    IN_PAGE_PUSH_ZONE_PATTERN.test(activeMarkup) ||
    IN_PAGE_PUSH_INLINE_PATTERN.test(activeMarkup)
  );
};

export const stripInPagePushScriptCode = (
  rawCode: unknown,
  trimWhitespace: boolean = true
): InPagePushSanitizationResult => {
  if (typeof rawCode !== 'string' || !rawCode) {
    return { cleanedCode: '', removedCount: 0, hadInPagePushScript: false };
  }

  let removedCount = 0;
  let working = rawCode.replace(/\u0000/g, '').slice(0, MAX_AD_CODE_LENGTH);

  // 1. Remove full <script ...>...</script> tags referencing Monetag In-Page Push (nap5k.com/tag.min.js / zone 12322744)
  working = working.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (fullMatch, attrs: string, body: string) => {
    const srcMatch = attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const src = (srcMatch?.[1] ?? srcMatch?.[2] ?? srcMatch?.[3] ?? '').trim();
    const isBlockedSrc = src ? IN_PAGE_PUSH_SCRIPT_SRC_PATTERN.test(src) : false;
    const isBlockedZone = IN_PAGE_PUSH_ZONE_PATTERN.test(attrs);
    const isBlockedInline = IN_PAGE_PUSH_INLINE_PATTERN.test(`${attrs}\n${body}`);

    if (isBlockedSrc || isBlockedZone || isBlockedInline) {
      removedCount += 1;
      return '';
    }
    return fullMatch;
  });

  // 2. Remove unclosed/self-closing tags referencing In-Page Push
  if (detectInPagePushScriptCode(working)) {
    working = working.replace(/<(?:script|iframe|img|a)\b[^>]*>/gi, (tag) => {
      if (detectInPagePushScriptCode(tag)) {
        removedCount += 1;
        return '';
      }
      return tag;
    });
  }

  // 3. Remove bare lines containing blocked In-Page Push loaders
  if (detectInPagePushScriptCode(working)) {
    const filteredLines = working.split('\n').filter((line) => {
      if (detectInPagePushScriptCode(line)) {
        removedCount += 1;
        return false;
      }
      return true;
    });
    working = filteredLines.join('\n');
  }

  const finalCode = trimWhitespace ? working.trim() : working;
  return {
    cleanedCode: finalCode,
    removedCount,
    hadInPagePushScript: removedCount > 0 || detectInPagePushScriptCode(rawCode)
  };
};

let authorizedGlobalInPagePushUrl: string | null = null;
let authorizedGlobalInPagePushZone: string | null = null;

export const setAuthorizedGlobalInPagePushConfig = (
  config: { enabled: boolean; scriptUrl?: string; zoneId?: string } | null
): void => {
  if (!config || !config.enabled || !config.scriptUrl) {
    authorizedGlobalInPagePushUrl = null;
    authorizedGlobalInPagePushZone = null;
    return;
  }
  authorizedGlobalInPagePushUrl = config.scriptUrl.trim() || null;
  authorizedGlobalInPagePushZone = config.zoneId?.replace(/\D/g, '') || null;
};

const isAuthorizedGlobalInPagePushElement = (el: Element): boolean => {
  if (!authorizedGlobalInPagePushUrl && !authorizedGlobalInPagePushZone) return false;
  if (el.getAttribute('data-isezerano-global-ad') === 'monetag-in-page-push') {
    return true;
  }
  const src = el.getAttribute('src')?.trim() || '';
  if (authorizedGlobalInPagePushUrl && src === authorizedGlobalInPagePushUrl) {
    return true;
  }
  const zoneAttr = (el.getAttribute('data-zone') || el.getAttribute('zone') || '').trim();
  if (authorizedGlobalInPagePushZone && zoneAttr === authorizedGlobalInPagePushZone) {
    return true;
  }
  return false;
};

export const isInPagePushScriptElement = (el: Element | null | undefined): boolean => {
  if (!el || el.nodeType !== 1) return false;
  const tag = el.tagName?.toUpperCase();
  if (tag !== 'SCRIPT' && tag !== 'IFRAME') return false;

  if (
    el.getAttribute('data-isezerano-global-ad') === 'monetag-in-page-push' ||
    el.getAttribute('data-isezerano-lp-in-page-push') === 'true'
  ) {
    return true;
  }

  const src = el.getAttribute('src')?.trim() || '';
  const dataZone = (el.getAttribute('data-zone') || el.getAttribute('zone') || '').trim();
  const body = el.textContent || '';

  if (src && IN_PAGE_PUSH_SCRIPT_SRC_PATTERN.test(src)) return true;
  if (dataZone === '12322744' || dataZone === '12321969') return true;
  if (detectInPagePushScriptCode(`${el.outerHTML || ''}\n${body}`)) return true;
  return false;
};

const isBlockedInjectedAdElement = (el: Element | null | undefined): boolean => {
  if (isIntrusivePopunderElement(el)) return true;
  if (el && isInPagePushScriptElement(el) && !isAuthorizedGlobalInPagePushElement(el)) {
    return true;
  }
  return false;
};

export const isIntrusivePopunderElement = (el: Element | null | undefined): boolean => {
  if (!el || el.nodeType !== 1) return false;
  const tag = el.tagName?.toUpperCase();
  if (tag !== 'SCRIPT' && tag !== 'IFRAME') return false;
  if (isAuthorizedGlobalOnclickElement(el)) return false;

  const src = el.getAttribute('src')?.trim() || '';
  const dataZone = (el.getAttribute('data-zone') || el.getAttribute('zone') || '').trim();
  const body = el.textContent || '';

  if (src && INTRUSIVE_POPUNDER_SCRIPT_SRC_PATTERN.test(src)) return true;
  if (dataZone === '313598') return true;
  if (detectIntrusivePopunderAdCode(`${el.outerHTML || ''}\n${body}`)) return true;
  return false;
};

let popunderDomGuardObserver: MutationObserver | null = null;
let popunderDomGuardDocument: Document | null = null;
const executedOverlayScriptKeys = new Set<string>();

export const __resetPopunderGuardAndOverlayCacheForTests = (): void => {
  if (popunderDomGuardObserver) {
    popunderDomGuardObserver.disconnect();
    popunderDomGuardObserver = null;
  }
  popunderDomGuardDocument = null;
  executedOverlayScriptKeys.clear();
  authorizedGlobalOnclickUrl = null;
  authorizedGlobalOnclickZone = null;
  authorizedGlobalInPagePushUrl = null;
  authorizedGlobalInPagePushZone = null;
  resetAdRuntimeTelemetryInternal();
};

export const installIntrusivePopunderDomGuard = (): void => {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;

  const purgeExistingPopunders = () => {
    for (const candidate of Array.from(document.querySelectorAll('script, iframe'))) {
      if (isBlockedInjectedAdElement(candidate)) {
        if (candidate.tagName === 'SCRIPT') {
          candidate.setAttribute('type', 'javascript/blocked');
        }
        candidate.remove();
      }
    }
  };

  purgeExistingPopunders();

  if (popunderDomGuardObserver && popunderDomGuardDocument === document) {
    return;
  }

  if (popunderDomGuardObserver) {
    popunderDomGuardObserver.disconnect();
    popunderDomGuardObserver = null;
  }

  const rootTarget = document.documentElement || document.body;
  if (!rootTarget) return;

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of Array.from(mutation.addedNodes)) {
        if (node.nodeType !== 1) continue;
        const el = node as Element;
        if (isBlockedInjectedAdElement(el)) {
          if (el.tagName === 'SCRIPT') {
            el.setAttribute('type', 'javascript/blocked');
          }
          el.remove();
          continue;
        }
        for (const nested of Array.from(el.querySelectorAll('script, iframe'))) {
          if (isBlockedInjectedAdElement(nested)) {
            if (nested.tagName === 'SCRIPT') {
              nested.setAttribute('type', 'javascript/blocked');
            }
            nested.remove();
          }
        }
      }
    }
  });

  observer.observe(rootTarget, { childList: true, subtree: true });
  popunderDomGuardObserver = observer;
  popunderDomGuardDocument = document;
};

const PREVIEW_OR_LOCAL_HOST_SUFFIXES = [
  '.run.app',
  '.web.app',
  '.firebaseapp.com',
  '.googleusercontent.com',
  '.webcontainer.io',
  '.stackblitz.io',
  '.pages.dev',
  '.workers.dev'
];

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1', '[::1]']);

export const isCrossOriginParentFrame = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    if (window.self === window.top) return false;
    const topHref = window.top?.location?.href;
    return !topHref;
  } catch {
    return true;
  }
};

/**
 * Third-party ad networks inspect `window.top` or dynamically inject non-CORS scripts
 * that produce opaque `"Script error."` exceptions when executed inside cross-origin
 * preview iframes or local/ephemeral preview hosts.
 * Keep third-party ad scripts active on the public production domain while cleanly
 * suppressing them in local/preview/cross-origin-iframe contexts.
 */
export const shouldExecuteThirdPartyAdScripts = (): boolean => {
  if (typeof window === 'undefined') return true;
  if (isCrossOriginParentFrame()) return false;

  const hostname = (window.location?.hostname || '').trim().toLowerCase();
  if (!hostname || LOCAL_HOSTNAMES.has(hostname)) {
    return false;
  }

  for (const suffix of PREVIEW_OR_LOCAL_HOST_SUFFIXES) {
    if (hostname.endsWith(suffix)) {
      return false;
    }
  }

  return true;
};

/**
 * Extracts a unique page-level key ONLY for singleton overlay/page-wide injectors
 * (e.g. Monetag Vignette `vignette.min.js`, In-Page Push, or MultiTag overlay loaders).
 * Returns `null` for container-scoped Native Banners or custom HTML slots
 * so multiple container ads continue rendering independently.
 */
export const extractSingletonOverlayKey = (scriptEl: HTMLScriptElement): string | null => {
  const src = scriptEl.getAttribute('src')?.trim() || '';
  const dataZone = (scriptEl.getAttribute('data-zone') || '').trim();
  const body = scriptEl.textContent || '';

  const isKnownOverlaySrc =
    /(?:vignette\.min\.js|in-page-push|nap5k\.com\/tag\.min\.js|alwingulla\.com\/88\/tag\.min\.js|multitag|overlay-tag)/i.test(
      src
    );
  if (src && isKnownOverlaySrc) {
    return `src:${src}::zone:${dataZone}`;
  }

  const inlineSrcMatch = body.match(
    /https?:\/\/[^"'\s]+(?:vignette\.min\.js|in-page-push|nap5k\.com\/tag\.min\.js|multitag|overlay-tag)/i
  );
  if (!src && inlineSrcMatch) {
    const inlineZoneMatch = body.match(/(?:dataset\.zone|data-zone|\bzone)\s*[:=]\s*["']?(\d+)["']?/i);
    return `inline:${inlineSrcMatch[0]}::zone:${inlineZoneMatch?.[1] || ''}`;
  }

  return null;
};

export const shouldSkipDuplicateOverlayScript = (scriptEl: HTMLScriptElement): boolean => {
  const key = extractSingletonOverlayKey(scriptEl);
  if (!key) return false;

  if (executedOverlayScriptKeys.has(key)) {
    return true;
  }

  if (typeof document !== 'undefined') {
    const srcPart = key.startsWith('src:')
      ? key.slice(4, key.indexOf('::zone:'))
      : key.startsWith('inline:')
      ? key.slice(7, key.indexOf('::zone:'))
      : '';
    const zonePart = key.split('::zone:')[1] || '';

    if (srcPart) {
      const alreadyLoaded = Array.from(document.querySelectorAll('script[src]')).some((el) => {
        const elSrc = el.getAttribute('src')?.trim() || '';
        const elZone = (el.getAttribute('data-zone') || '').trim();
        return elSrc === srcPart && (!zonePart || !elZone || elZone === zonePart);
      });
      if (alreadyLoaded) {
        executedOverlayScriptKeys.add(key);
        return true;
      }
    }
  }

  executedOverlayScriptKeys.add(key);
  return false;
};

/**
 * Releases singleton overlay script lock when an ad format is turned OFF, changes zone/URL,
 * switches to /admin, or encounters a load error so subsequent toggles/retries re-inject cleanly.
 */
export const releaseOverlayScriptKey = (scriptUrl?: string | null, zoneId?: string | null): void => {
  const trimmedSrc = typeof scriptUrl === 'string' ? scriptUrl.trim() : '';
  const trimmedZone = typeof zoneId === 'string' ? zoneId.replace(/\D/g, '').trim() : '';

  if (!trimmedSrc) {
    return;
  }

  for (const key of Array.from(executedOverlayScriptKeys)) {
    const matchesSrc =
      key.startsWith(`src:${trimmedSrc}::zone:`) || key.startsWith(`inline:${trimmedSrc}::zone:`);
    if (!matchesSrc) continue;
    if (!trimmedZone || key.endsWith(`::zone:${trimmedZone}`) || key.endsWith('::zone:')) {
      executedOverlayScriptKeys.delete(key);
    }
  }
};

export const clampInArticleParagraph = (
  value: unknown,
  fallback: number
): number => {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(
    IN_ARTICLE_PARAGRAPH_LIMITS.max,
    Math.max(IN_ARTICLE_PARAGRAPH_LIMITS.min, Math.round(parsed))
  );
};

export const clampHomepageInFeedPosition = (
  value: unknown,
  fallback: number
): number => {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(
    HOMEPAGE_IN_FEED_POSITION_LIMITS.max,
    Math.max(HOMEPAGE_IN_FEED_POSITION_LIMITS.min, Math.round(parsed))
  );
};

export const normalizeAdProvider = (raw: unknown): AdProviderId => {
  if (raw === 'monetag' || raw === 'other') {
    return raw;
  }
  return 'monetag';
};

export const sanitizeAdConfigText = (
  raw: unknown,
  fallback: string = '',
  maxLen: number = 40
): string => {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
};

export const sanitizeAdCodePayload = (
  raw: unknown,
  trimWhitespace: boolean = true
): string => {
  if (typeof raw !== 'string') return '';
  const { cleanedCode } = stripIntrusivePopunderAdCode(raw, false);
  const { cleanedCode: withoutInPagePush } = stripInPagePushScriptCode(
    cleanedCode,
    trimWhitespace
  );
  return withoutInPagePush;
};

export const sanitizeAdCodeInput = (raw: unknown): string =>
  typeof raw === 'string' ? raw.replace(/\u0000/g, '').slice(0, MAX_AD_CODE_LENGTH) : '';

export const hasRenderableAdCode = (raw: unknown): boolean => {
  const cleaned = sanitizeAdCodePayload(raw, true);
  if (!cleaned) return false;
  const withoutComments = cleaned.replace(/<!--[\s\S]*?-->/g, '').trim();
  return withoutComments.length > 0;
};

export const isSafeAdScriptUrl = (
  rawUrl: unknown,
  options?: { allowAuthorizedOnclick?: boolean; allowAuthorizedInPagePush?: boolean }
): boolean => {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (/^(javascript|vbscript|data|file):/i.test(trimmed)) return false;
  if (!options?.allowAuthorizedOnclick && INTRUSIVE_POPUNDER_SCRIPT_SRC_PATTERN.test(trimmed)) {
    return false;
  }
  if (!options?.allowAuthorizedInPagePush && IN_PAGE_PUSH_SCRIPT_SRC_PATTERN.test(trimmed)) {
    return false;
  }
  if (trimmed.startsWith('https://') || trimmed.startsWith('//')) {
    return true;
  }
  return false;
};

export const isSafeDirectLinkUrl = (rawUrl: unknown): boolean => {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (!/^https:\/\/[^\s<>"']+$/i.test(trimmed)) return false;
  if (INTRUSIVE_POPUNDER_SCRIPT_SRC_PATTERN.test(trimmed)) return false;
  if (/[?&](?:zone|z|zoneId)=313598\b/i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname) && parsed.hostname.includes('.');
  } catch {
    return false;
  }
};

export const extractBareSafeDirectLinkUrl = (rawCode: unknown): string | null => {
  if (typeof rawCode !== 'string') return null;
  const trimmed = rawCode.trim();
  if (!trimmed || trimmed.includes('<') || trimmed.includes('>')) return null;
  return isSafeDirectLinkUrl(trimmed) ? trimmed : null;
};

export const isSafeAdAssetOrClickUrl = (rawUrl: unknown): boolean => {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (/^(javascript|vbscript|data:text\/html|file):/i.test(trimmed)) return false;
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('//') ||
    (trimmed.startsWith('/') && !trimmed.startsWith('//'))
  ) {
    return true;
  }
  return false;
};

const PLACEHOLDER_IMAGE_HOSTNAMES = new Set([
  'example.com',
  'example.org',
  'example.net',
  'via.placeholder.com',
  'placehold.co',
  'placehold.it',
  'dummyimage.com',
  'localhost',
  '127.0.0.1',
  '0.0.0.0'
]);

export const isPlaceholderAdImageUrl = (rawUrl: unknown): boolean => {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const withProto = trimmed.startsWith('//')
      ? `https:${trimmed}`
      : trimmed.startsWith('/')
      ? `https://isezerano.online${trimmed}`
      : trimmed;
    const parsed = new URL(withProto);
    const host = parsed.hostname.toLowerCase();
    for (const blocked of PLACEHOLDER_IMAGE_HOSTNAMES) {
      if (host === blocked || host.endsWith(`.${blocked}`)) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
};

export const INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN =
  /(?:vignette\.min\.js|nap5k\.com\/tag\.min\.js|in-page-push|alwingulla\.com\/88\/tag\.min\.js|quge5\.com|glizauvo\.net|thubanoa\.com|niphaume\.com|propu\.sh|(?:dataset\.zone|data-zone|\bzone)\s*[:=]\s*["']?(?:12322670|123226706|12322744|12321969|313598)\b)/i;

export interface IncompatibleContainerScriptResult {
  cleanedCode: string;
  removedCount: number;
  hadIncompatibleOverlayScript: boolean;
}

export const stripIncompatibleContainerAdScripts = (
  rawCode: unknown,
  trimWhitespace: boolean = true
): IncompatibleContainerScriptResult => {
  const base = stripIntrusivePopunderAdCode(rawCode, false);
  let working = base.cleanedCode;
  let removedCount = base.removedCount;
  let hadIncompatibleOverlayScript = base.hadIntrusivePopunder;

  if (!working) {
    return {
      cleanedCode: '',
      removedCount,
      hadIncompatibleOverlayScript
    };
  }

  working = working.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (fullMatch, attrs: string, body: string) => {
    const combined = `${attrs}\n${body}`;
    if (INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(combined)) {
      removedCount += 1;
      hadIncompatibleOverlayScript = true;
      return '';
    }
    return fullMatch;
  });

  if (INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(stripHtmlComments(working))) {
    working = working.replace(/<(?:script|iframe)\b[^>]*>/gi, (tag) => {
      if (INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(tag)) {
        removedCount += 1;
        hadIncompatibleOverlayScript = true;
        return '';
      }
      return tag;
    });
  }

  if (INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(stripHtmlComments(working))) {
    const filteredLines = working.split('\n').filter((line) => {
      if (INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(stripHtmlComments(line))) {
        removedCount += 1;
        hadIncompatibleOverlayScript = true;
        return false;
      }
      return true;
    });
    working = filteredLines.join('\n');
  }

  return {
    cleanedCode: trimWhitespace ? working.trim() : working,
    removedCount,
    hadIncompatibleOverlayScript
  };
};

export const normalizeStandardAdSlotConfig = (
  raw?: Partial<AdSlotConfig> | null,
  fallback?: AdSlotConfig,
  trimCode: boolean = true
): AdSlotConfig => {
  const base: AdSlotConfig = fallback || {
    enabled: false,
    type: 'banner',
    code: '',
    imageUrl: '',
    linkUrl: '',
    altText: 'Advertisement',
    label: 'Advertisement'
  };
  if (!raw || typeof raw !== 'object') {
    return { ...base };
  }
  return {
    ...base,
    ...raw,
    code: trimCode ? sanitizeAdCodePayload(raw.code, true) : sanitizeAdCodeInput(raw.code)
  };
};

export const resolveBannerSlotCode = (slot?: Partial<AdSlotConfig> | null): string => {
  if (!slot) return '';
  const explicitCode = sanitizeAdCodePayload(slot.code, true);
  if (explicitCode && hasRenderableAdCode(explicitCode)) {
    return explicitCode;
  }
  const candidateUrl = typeof slot.scriptUrl === 'string' ? slot.scriptUrl.trim() : '';
  const cleanZone = typeof slot.zoneId === 'string' ? slot.zoneId.replace(/\D/g, '').slice(0, 20) : '';
  if (
    candidateUrl &&
    isSafeAdScriptUrl(candidateUrl) &&
    cleanZone !== '12322744' &&
    cleanZone !== '12321969'
  ) {
    const zoneAttr = cleanZone ? ` data-zone="${cleanZone}"` : '';
    return `<script src="${candidateUrl}"${zoneAttr} async data-cfasync="false"></script>`;
  }
  return explicitCode;
};

export const normalizeDisclosureLabel = (
  raw: unknown,
  fallback: 'Advertisement' | 'Sponsored' | 'Kwamamaza' = 'Sponsored'
): 'Advertisement' | 'Sponsored' | 'Kwamamaza' => {
  if (raw === 'Advertisement' || raw === 'Sponsored' || raw === 'Kwamamaza') {
    return raw;
  }
  return fallback;
};

export const normalizeInArticleDirectLinkCardConfig = (
  raw?: Partial<InArticleDirectLinkCardConfig> | null,
  fallbackUrl: string = '',
  fallbackDisclosure: 'Advertisement' | 'Sponsored' | 'Kwamamaza' = 'Sponsored'
): InArticleDirectLinkCardConfig => {
  const defaults = createDefaultInArticleDirectLinkCardConfig();
  const candidateUrl = typeof raw?.directLinkUrl === 'string' ? raw.directLinkUrl.trim() : fallbackUrl;
  const candidateThumb = typeof raw?.thumbnailUrl === 'string' ? raw.thumbnailUrl.trim() : '';

  return {
    directLinkUrl: isSafeDirectLinkUrl(candidateUrl) ? candidateUrl : '',
    headline: sanitizeAdConfigText(raw?.headline, defaults.headline, 120),
    description: sanitizeAdConfigText(raw?.description, defaults.description || '', 240),
    thumbnailUrl:
      candidateThumb &&
      isSafeAdAssetOrClickUrl(candidateThumb) &&
      !isPlaceholderAdImageUrl(candidateThumb)
        ? candidateThumb.slice(0, 500)
        : '',
    ctaText: sanitizeAdConfigText(raw?.ctaText, defaults.ctaText, 40),
    disclosureLabel: normalizeDisclosureLabel(raw?.disclosureLabel, fallbackDisclosure)
  };
};

export const isInArticleSlotRenderable = (slot?: Partial<InArticleAdSlotConfig> | null): boolean => {
  if (!slot || !slot.enabled) return false;
  if (slot.adFormat === 'direct_link') {
    const card = slot.directLinkCard;
    return Boolean(
      card &&
        isSafeDirectLinkUrl(card.directLinkUrl) &&
        typeof card.headline === 'string' &&
        card.headline.trim().length > 0 &&
        typeof card.ctaText === 'string' &&
        card.ctaText.trim().length > 0
    );
  }
  // In 'code' mode, reject bare raw URLs so plain links never print as raw text inside articles
  if (extractBareSafeDirectLinkUrl(slot.code)) {
    return false;
  }
  return hasRenderableAdCode(slot.code);
};

export const normalizeInArticleAdSlotConfig = (
  slotKey: InArticleAdSlotKey,
  raw?: Partial<InArticleAdSlotConfig> | null,
  trimCode: boolean = true
): InArticleAdSlotConfig => {
  const defaults = createDefaultInArticleSlotConfig(slotKey);
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const normalizedLabel = sanitizeAdConfigText(raw.label, 'Advertisement', 40);
  const rawCodeNormalized = trimCode
    ? sanitizeAdCodePayload(raw.code, true)
    : sanitizeAdCodeInput(raw.code);
  const bareLegacyDirectUrl = extractBareSafeDirectLinkUrl(rawCodeNormalized);

  const resolvedFormat: InArticleAdFormat =
    raw.adFormat === 'direct_link' || raw.adFormat === 'code'
      ? raw.adFormat
      : bareLegacyDirectUrl
      ? 'direct_link'
      : 'code';

  const disclosureFallback = normalizeDisclosureLabel(normalizedLabel, 'Sponsored');
  const directLinkCard = normalizeInArticleDirectLinkCardConfig(
    raw.directLinkCard,
    bareLegacyDirectUrl || '',
    disclosureFallback
  );

  return {
    enabled: Boolean(raw.enabled),
    provider: normalizeAdProvider(raw.provider),
    providerLabel: sanitizeAdConfigText(raw.providerLabel, '', 40),
    adFormat: resolvedFormat,
    code: rawCodeNormalized,
    directLinkCard,
    afterParagraph: clampInArticleParagraph(
      raw.afterParagraph,
      DEFAULT_IN_ARTICLE_SLOT_PARAGRAPHS[slotKey]
    ),
    mobileEnabled: raw.mobileEnabled !== false,
    desktopEnabled: raw.desktopEnabled !== false,
    label: normalizedLabel,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined
  };
};

export const normalizeInArticleAdsSettings = (
  raw?: Partial<InArticleAdsSettings> | null,
  trimCode: boolean = true
): InArticleAdsSettings => ({
  slot1: normalizeInArticleAdSlotConfig('slot1', raw?.slot1, trimCode),
  slot2: normalizeInArticleAdSlotConfig('slot2', raw?.slot2, trimCode),
  slot3: normalizeInArticleAdSlotConfig('slot3', raw?.slot3, trimCode)
});

export const normalizeHomepageInFeedAdSlotConfig = (
  slotKey: HomepageInFeedAdSlotKey,
  raw?: Partial<HomepageInFeedAdSlotConfig> | null,
  trimCode: boolean = true
): HomepageInFeedAdSlotConfig => {
  const defaults = createDefaultHomepageInFeedSlotConfig(slotKey);
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  return {
    enabled: Boolean(raw.enabled),
    provider: normalizeAdProvider(raw.provider),
    providerLabel: sanitizeAdConfigText(raw.providerLabel, '', 40),
    code: trimCode ? sanitizeAdCodePayload(raw.code, true) : sanitizeAdCodeInput(raw.code),
    afterPost: clampHomepageInFeedPosition(
      raw.afterPost,
      DEFAULT_HOMEPAGE_IN_FEED_SLOT_POSITIONS[slotKey]
    ),
    mobileEnabled: raw.mobileEnabled !== false,
    desktopEnabled: raw.desktopEnabled !== false,
    label: sanitizeAdConfigText(raw.label, 'Advertisement', 40),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined
  };
};

export const normalizeHomepageInFeedAdsSettings = (
  raw?: Partial<HomepageInFeedAdsSettings> | null,
  trimCode: boolean = true
): HomepageInFeedAdsSettings => ({
  slot1: normalizeHomepageInFeedAdSlotConfig('slot1', raw?.slot1, trimCode),
  slot2: normalizeHomepageInFeedAdSlotConfig('slot2', raw?.slot2, trimCode),
  slot3: normalizeHomepageInFeedAdSlotConfig('slot3', raw?.slot3, trimCode)
});

export const clampLessonPlanAdHeight = (value: unknown, fallback: number = 90): number => {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(
    LESSON_PLAN_AD_HEIGHT_LIMITS.max,
    Math.max(LESSON_PLAN_AD_HEIGHT_LIMITS.min, Math.round(parsed))
  );
};

export const normalizeLessonPlanAdSlotConfig = (
  slotKey: LessonPlanAdSlotKey,
  raw?: Partial<LessonPlanAdSlotConfig> | null,
  trimCode: boolean = true
): LessonPlanAdSlotConfig => {
  const defaults = createDefaultLessonPlanAdSlotConfig(slotKey);
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const normalizedLabel = sanitizeAdConfigText(raw.label, 'Advertisement', 40);
  const rawFormat: LessonPlanAdFormat =
    raw.adFormat === 'code' || raw.adFormat === 'banner' || raw.adFormat === 'direct_link'
      ? raw.adFormat
      : 'code';

  // Strip Popunder, OnClick, In-Page Push, and overlay Vignette scripts strictly from inline Lesson Prep containers
  const cleanedCode = trimCode
    ? stripIncompatibleContainerAdScripts(raw.code, true).cleanedCode
    : sanitizeAdCodeInput(raw.code);

  const cleanZoneId =
    typeof raw.zoneId === 'string' ? raw.zoneId.replace(/\D/g, '').slice(0, 20) : '';
  const blockedZones = new Set(['313598', '12322744', '12321969', '12322670', '123226706']);
  const safeZoneId = blockedZones.has(cleanZoneId) ? '' : cleanZoneId;

  const candidateScriptUrl = typeof raw.scriptUrl === 'string' ? raw.scriptUrl.trim() : '';
  const safeScriptUrl =
    candidateScriptUrl &&
    isSafeAdScriptUrl(candidateScriptUrl) &&
    !INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(candidateScriptUrl)
      ? candidateScriptUrl
      : '';

  const candidateImageUrl = typeof raw.imageUrl === 'string' ? raw.imageUrl.trim() : '';
  const safeImageUrl =
    candidateImageUrl &&
    isSafeAdAssetOrClickUrl(candidateImageUrl) &&
    !isPlaceholderAdImageUrl(candidateImageUrl)
      ? candidateImageUrl.slice(0, 500)
      : '';

  const candidateLinkUrl = typeof raw.linkUrl === 'string' ? raw.linkUrl.trim() : '';
  const safeLinkUrl =
    candidateLinkUrl &&
    isSafeAdAssetOrClickUrl(candidateLinkUrl) &&
    !INTRUSIVE_POPUNDER_SCRIPT_SRC_PATTERN.test(candidateLinkUrl)
      ? candidateLinkUrl.slice(0, 500)
      : '';

  const disclosureFallback = normalizeDisclosureLabel(normalizedLabel, 'Sponsored');
  const directLinkCard = normalizeInArticleDirectLinkCardConfig(
    raw.directLinkCard,
    '',
    disclosureFallback
  );

  return {
    enabled: Boolean(raw.enabled),
    provider: normalizeAdProvider(raw.provider),
    providerLabel: sanitizeAdConfigText(raw.providerLabel, '', 40),
    adFormat: rawFormat,
    zoneId: safeZoneId,
    scriptUrl: safeScriptUrl,
    code: cleanedCode,
    imageUrl: safeImageUrl,
    linkUrl: safeLinkUrl,
    altText: sanitizeAdConfigText(raw.altText, 'Advertisement', 120),
    directLinkCard,
    mobileEnabled: raw.mobileEnabled !== false,
    desktopEnabled: raw.desktopEnabled !== false,
    label: normalizedLabel,
    minHeightPx: clampLessonPlanAdHeight(raw.minHeightPx, 90),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined
  };
};

export const normalizeLessonPlanInPagePushConfig = (
  raw?: Partial<LessonPlanInPagePushConfig> | null
): LessonPlanInPagePushConfig => {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_LESSON_PLAN_IN_PAGE_PUSH_CONFIG };
  }

  const rawZone =
    typeof raw.zoneId === 'string' ? raw.zoneId.replace(/\D/g, '').slice(0, 20) : '';
  const blockedZones = new Set(['313598', '12322670', '123226706']);
  const safeZoneId =
    rawZone && !blockedZones.has(rawZone)
      ? rawZone
      : DEFAULT_LESSON_PLAN_IN_PAGE_PUSH_CONFIG.zoneId;

  const rawScriptUrl = typeof raw.scriptUrl === 'string' ? raw.scriptUrl.trim() : '';
  const isSafeIppUrl =
    rawScriptUrl &&
    !INTRUSIVE_POPUNDER_SCRIPT_SRC_PATTERN.test(rawScriptUrl) &&
    !/vignette\.min\.js/i.test(rawScriptUrl) &&
    isSafeAdScriptUrl(rawScriptUrl, { allowAuthorizedInPagePush: true });
  const safeScriptUrl = isSafeIppUrl
    ? rawScriptUrl
    : DEFAULT_LESSON_PLAN_IN_PAGE_PUSH_CONFIG.scriptUrl;

  return {
    enabled:
      typeof raw.enabled === 'boolean'
        ? raw.enabled
        : DEFAULT_LESSON_PLAN_IN_PAGE_PUSH_CONFIG.enabled,
    zoneId: safeZoneId,
    scriptUrl: safeScriptUrl,
    mobileEnabled: raw.mobileEnabled !== false,
    desktopEnabled: raw.desktopEnabled !== false,
    label: sanitizeAdConfigText(raw.label, 'Advertisement', 40),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined
  };
};

export const normalizeLessonPlanAdsSettings = (
  raw?: Partial<LessonPlanAdsSettings> | null,
  trimCode: boolean = true
): LessonPlanAdsSettings => ({
  top: normalizeLessonPlanAdSlotConfig('top', raw?.top, trimCode),
  bottom: normalizeLessonPlanAdSlotConfig('bottom', raw?.bottom, trimCode),
  inPagePush: normalizeLessonPlanInPagePushConfig(raw?.inPagePush)
});

export const resolveLessonPlanAdSlotCode = (
  slot?: Partial<LessonPlanAdSlotConfig> | null
): string => {
  if (!slot) return '';
  const cleaned = stripIncompatibleContainerAdScripts(slot.code, true).cleanedCode;
  if (cleaned && hasRenderableAdCode(cleaned) && !extractBareSafeDirectLinkUrl(cleaned)) {
    return cleaned;
  }
  const candidateUrl = typeof slot.scriptUrl === 'string' ? slot.scriptUrl.trim() : '';
  const cleanZone = typeof slot.zoneId === 'string' ? slot.zoneId.replace(/\D/g, '').slice(0, 20) : '';
  const blockedZones = new Set(['313598', '12322744', '12321969', '12322670', '123226706']);
  if (
    candidateUrl &&
    isSafeAdScriptUrl(candidateUrl) &&
    !INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(candidateUrl) &&
    !blockedZones.has(cleanZone)
  ) {
    const zoneAttr = cleanZone ? ` data-zone="${cleanZone}"` : '';
    return `<script src="${candidateUrl}"${zoneAttr} async data-cfasync="false"></script>`;
  }
  return '';
};

export const isLessonPlanAdSlotRenderable = (
  slot?: Partial<LessonPlanAdSlotConfig> | null
): boolean => {
  if (!slot || !slot.enabled) return false;
  if (!slot.mobileEnabled && !slot.desktopEnabled) return false;
  if (slot.adFormat === 'banner') {
    return Boolean(
      slot.imageUrl &&
        isSafeAdAssetOrClickUrl(slot.imageUrl) &&
        !isPlaceholderAdImageUrl(slot.imageUrl)
    );
  }
  if (slot.adFormat === 'direct_link') {
    const card = slot.directLinkCard;
    return Boolean(
      card &&
        isSafeDirectLinkUrl(card.directLinkUrl) &&
        typeof card.headline === 'string' &&
        card.headline.trim().length > 0 &&
        typeof card.ctaText === 'string' &&
        card.ctaText.trim().length > 0
    );
  }
  return Boolean(resolveLessonPlanAdSlotCode(slot));
};

export const normalizeGlobalAdScriptConfig = (
  raw?: Partial<GlobalAdScriptConfig> | null,
  trimCode: boolean = true
): GlobalAdScriptConfig => {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_GLOBAL_AD_SCRIPT_CONFIG };
  }

  return {
    enabled: Boolean(raw.enabled),
    provider: normalizeAdProvider(raw.provider),
    providerLabel: sanitizeAdConfigText(raw.providerLabel, '', 40),
    code: trimCode ? sanitizeAdCodePayload(raw.code, true) : sanitizeAdCodeInput(raw.code),
    mobileEnabled: raw.mobileEnabled !== false,
    desktopEnabled: raw.desktopEnabled !== false,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined
  };
};

export const normalizeVignetteAdConfig = (
  raw?: Partial<MonetagVignetteConfig> | null
): MonetagVignetteConfig => {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_MONETAG_VIGNETTE_CONFIG };
  }

  const zoneId =
    typeof raw.zoneId === 'string' ? raw.zoneId.replace(/\D/g, '').slice(0, 20) : '';
  const candidateUrl = typeof raw.scriptUrl === 'string' ? raw.scriptUrl.trim() : '';

  return {
    enabled: Boolean(raw.enabled),
    zoneId,
    scriptUrl: isSafeAdScriptUrl(candidateUrl) ? candidateUrl : '',
    mobileEnabled: raw.mobileEnabled !== false,
    desktopEnabled: raw.desktopEnabled !== false,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined
  };
};

export const normalizeInPagePushAdConfig = (
  raw?: Partial<MonetagInPagePushConfig> | null
): MonetagInPagePushConfig => {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_MONETAG_IN_PAGE_PUSH_CONFIG };
  }

  const zoneId =
    typeof raw.zoneId === 'string' ? raw.zoneId.replace(/\D/g, '').slice(0, 20) : '';
  const candidateUrl = typeof raw.scriptUrl === 'string' ? raw.scriptUrl.trim() : '';
  const parsedPolicy =
    typeof raw.policyVersion === 'number' ? raw.policyVersion : Number(raw.policyVersion);
  const hasCurrentPolicy =
    Number.isFinite(parsedPolicy) && parsedPolicy >= IN_PAGE_PUSH_POLICY_VERSION;

  return {
    enabled: hasCurrentPolicy ? Boolean(raw.enabled) : false,
    zoneId,
    scriptUrl: isSafeAdScriptUrl(candidateUrl, { allowAuthorizedInPagePush: true })
      ? candidateUrl
      : '',
    mobileEnabled: raw.mobileEnabled !== false,
    desktopEnabled: raw.desktopEnabled !== false,
    policyVersion: IN_PAGE_PUSH_POLICY_VERSION,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined
  };
};

export const normalizeOnclickAdConfig = (
  raw?: Partial<MonetagOnclickConfig> | null
): MonetagOnclickConfig => {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_MONETAG_ONCLICK_CONFIG };
  }

  const zoneId =
    typeof raw.zoneId === 'string' ? raw.zoneId.replace(/\D/g, '').slice(0, 20) : '';
  const candidateUrl = typeof raw.scriptUrl === 'string' ? raw.scriptUrl.trim() : '';

  return {
    enabled: Boolean(raw.enabled),
    zoneId,
    scriptUrl: isSafeAdScriptUrl(candidateUrl, { allowAuthorizedOnclick: true })
      ? candidateUrl
      : '',
    mobileEnabled: raw.mobileEnabled !== false,
    desktopEnabled: raw.desktopEnabled !== false,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined
  };
};

export interface ExtractedMonetagTagInfo {
  zoneId: string;
  scriptUrl: string;
  cleanedRemainder: string;
}

export const extractMonetagScriptByPattern = (
  rawCode: unknown,
  srcPattern: RegExp,
  options?: { allowAuthorizedInPagePush?: boolean }
): ExtractedMonetagTagInfo | null => {
  if (typeof rawCode !== 'string' || !rawCode.trim()) return null;
  const sanitized = stripIntrusivePopunderAdCode(rawCode, true).cleanedCode;
  if (!sanitized || !srcPattern.test(sanitized)) return null;

  let foundZone = '';
  let foundSrc = '';

  const cleanedRemainder = sanitized
    .replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (fullMatch, attrs: string, body: string) => {
      const combined = `${attrs}\n${body}`;
      if (!srcPattern.test(combined)) {
        return fullMatch;
      }
      const urlMatch = combined.match(/https?:\/\/[^\s"'`<>]+/i);
      const zoneMatch = combined.match(/(?:dataset\.zone|data-zone|\bzone)\s*[:=]\s*["']?(\d{4,16})["']?/i);
      const srcCandidate = urlMatch?.[0]?.trim() || '';
      if (srcCandidate && isSafeAdScriptUrl(srcCandidate, options)) {
        foundSrc = srcCandidate;
      }
      if (zoneMatch?.[1]) {
        foundZone = zoneMatch[1];
      }
      return '';
    })
    .trim();

  if (!foundSrc) return null;

  return {
    zoneId: foundZone,
    scriptUrl: foundSrc,
    cleanedRemainder
  };
};

export const extractLegacyVignetteFromSnippet = (rawCode: unknown): ExtractedMonetagTagInfo | null =>
  extractMonetagScriptByPattern(rawCode, /vignette\.min\.js/i);

export const extractLegacyInPagePushFromSnippet = (
  rawCode: unknown
): ExtractedMonetagTagInfo | null =>
  extractMonetagScriptByPattern(rawCode, /nap5k\.com\/tag\.min\.js|in-page-push/i, {
    allowAuthorizedInPagePush: true
  });

export interface AdCodeSnippetAnalysis {
  hasCode: boolean;
  hasMetaTags: boolean;
  hasBareJavaScript: boolean;
  isLikelyGlobalScript: boolean;
  hasUnsafeUrls: boolean;
  hasIntrusivePopunder: boolean;
  hasInPagePushScript: boolean;
  needsSerializedQueue: boolean;
  scriptSources: string[];
  metaTags: Array<{ name: string; content: string }>;
  warnings: string[];
}

export const analyzeAdCodeSnippet = (rawCode: string): AdCodeSnippetAnalysis => {
  const hasIntrusivePopunder = detectIntrusivePopunderAdCode(rawCode);
  const hasInPagePushScript = detectInPagePushScriptCode(rawCode);
  const code = sanitizeAdCodePayload(rawCode);
  if (!code) {
    const warnings: string[] = [];
    if (hasIntrusivePopunder) {
      warnings.push(
        'OnClick/Popunder script detected (e.g., quge5.com / zone 313598) and blocked inside container/head code boxes. Use the dedicated Monetag Onclick panel if you want site-wide Onclick.'
      );
    }
    if (hasInPagePushScript) {
      warnings.push(
        'Monetag In-Page Push (nap5k.com/tag.min.js / zone 12322744) is disabled and blocked inside container and global script boxes.'
      );
    }
    return {
      hasCode: false,
      hasMetaTags: false,
      hasBareJavaScript: false,
      isLikelyGlobalScript: false,
      hasUnsafeUrls: false,
      hasIntrusivePopunder,
      hasInPagePushScript,
      needsSerializedQueue: false,
      scriptSources: [],
      metaTags: [],
      warnings
    };
  }

  const scriptSources: string[] = [];
  let hasUnsafeUrls = false;

  const srcAttrRegex = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  let match: RegExpExecArray | null;
  while ((match = srcAttrRegex.exec(code)) !== null) {
    const val = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    if (!val) continue;
    scriptSources.push(val);
    if (!isSafeAdScriptUrl(val)) {
      hasUnsafeUrls = true;
    }
  }

  const hrefRegex = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  while ((match = hrefRegex.exec(code)) !== null) {
    const val = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    if (/^(javascript|vbscript|data:text\/html):/i.test(val)) {
      hasUnsafeUrls = true;
    }
  }

  const metaTags: Array<{ name: string; content: string }> = [];
  const metaTagRegex = /<meta\b([^>]*)>/gi;
  while ((match = metaTagRegex.exec(code)) !== null) {
    const attrs = match[1] || '';
    const nameMatch = attrs.match(/\bname\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const contentMatch = attrs.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const name = sanitizeAdConfigText(nameMatch?.[1] ?? nameMatch?.[2] ?? nameMatch?.[3] ?? '', '', 80);
    const content = sanitizeAdConfigText(
      contentMatch?.[1] ?? contentMatch?.[2] ?? contentMatch?.[3] ?? '',
      '',
      160
    );
    if (name && content) {
      metaTags.push({ name, content });
    }
  }

  const hasHtmlTags = /<[a-z!/][\s\S]*>/i.test(code);
  const looksLikeJsCode = /\b(?:atOptions|document\.write|function\s*\(|var\s+|const\s+|let\s+|window\.)|\(\s*function\s*\(/.test(
    code
  );
  const hasBareJavaScript = !hasHtmlTags && looksLikeJsCode;

  const hasMetaTags = metaTags.length > 0;
  const isLikelyGlobalScript =
    hasMetaTags ||
    /(alwingulla|in-page-push|vignette|multitag|navigator\.serviceWorker|sw\.js|data-zone\s*=)/i.test(
      code
    );
  const needsSerializedQueue = /atOptions\s*=|document\.write/i.test(code);

  const warnings: string[] = [];
  if (hasIntrusivePopunder) {
    warnings.push(
      'OnClick/Popunder script detected (e.g., quge5.com / zone 313598) and blocked inside container/head code boxes. Use the dedicated Monetag Onclick panel if you want site-wide Onclick.'
    );
  }
  if (hasInPagePushScript) {
    warnings.push(
      'Monetag In-Page Push (nap5k.com/tag.min.js / zone 12322744) is disabled and blocked inside container and global script boxes.'
    );
  }
  if (hasUnsafeUrls) {
    warnings.push(
      'Contains non-HTTPS or unsafe URL schemes (only https:// and // script/link URLs execute in production containers).'
    );
  }
  if (hasBareJavaScript) {
    warnings.push(
      'This looks like raw JavaScript without <script>...</script> tags. Wrap JavaScript code inside <script>...</script> so browsers execute it instead of displaying it as text.'
    );
  }

  return {
    hasCode: true,
    hasMetaTags,
    hasBareJavaScript,
    isLikelyGlobalScript,
    hasUnsafeUrls,
    hasIntrusivePopunder,
    hasInPagePushScript,
    needsSerializedQueue,
    scriptSources,
    metaTags,
    warnings
  };
};

export const sanitizeStaticAdElement = (el: HTMLElement): void => {
  // Remove inline on* event attributes on static HTML elements
  for (const attr of Array.from(el.attributes)) {
    const name = attr.name.toLowerCase();
    if (name.startsWith('on')) {
      el.removeAttribute(attr.name);
      continue;
    }
    if ((name === 'href' || name === 'action') && !isSafeAdAssetOrClickUrl(attr.value)) {
      el.removeAttribute(attr.name);
      continue;
    }
    if ((name === 'src' || name === 'data') && !isSafeAdAssetOrClickUrl(attr.value)) {
      el.removeAttribute(attr.name);
    }
  }

  for (const child of Array.from(el.children)) {
    if (child && child.nodeType === 1) {
      sanitizeStaticAdElement(child as HTMLElement);
    }
  }
};

export const getProviderDisplayName = (
  provider: AdProviderId,
  customLabel?: string
): string => {
  if (provider === 'monetag') return 'Monetag';
  return sanitizeAdConfigText(customLabel, 'Custom Network', 40);
};

export const formatDeviceVisibilitySummary = (
  mobileEnabled: boolean,
  desktopEnabled: boolean
): string => {
  if (mobileEnabled && desktopEnabled) return 'Mobile & Desktop';
  if (mobileEnabled) return 'Mobile Only';
  if (desktopEnabled) return 'Desktop Only';
  return 'Hidden on All Devices';
};

// ==================== MONETAG SNIPPET PARSING & VALIDATION ====================
export interface ParsedMonetagSnippetResult {
  zoneId: string;
  scriptUrl: string;
  isValid: boolean;
  error?: string;
}

export const parseMonetagScriptSnippet = (
  rawInput: unknown,
  options?: { allowAuthorizedOnclick?: boolean; allowAuthorizedInPagePush?: boolean }
): ParsedMonetagSnippetResult => {
  if (typeof rawInput !== 'string' || !rawInput.trim()) {
    return {
      zoneId: '',
      scriptUrl: '',
      isValid: false,
      error: 'Paste the Monetag <script> tag or script URL first.'
    };
  }

  const trimmed = sanitizeAdCodeInput(rawInput).trim();
  const bareUrlMatch = trimmed.match(/^https:\/\/[^\s"'`<>]+$/i);
  if (bareUrlMatch) {
    const candidate = bareUrlMatch[0].trim();
    if (!isSafeAdScriptUrl(candidate, options)) {
      return {
        zoneId: '',
        scriptUrl: '',
        isValid: false,
        error: 'This script URL is blocked or not a valid HTTPS Monetag script URL.'
      };
    }
    const queryZone = candidate.match(/[?&](?:z|zone|zoneId)=(\d{4,16})/i)?.[1] || '';
    return { zoneId: queryZone, scriptUrl: candidate, isValid: true };
  }

  const urlMatch = trimmed.match(/https:\/\/[^\s"'`<>\\)]+/i);
  const zoneMatch = trimmed.match(
    /(?:dataset\.zone|data-zone|\bzone)\s*[:=]\s*["']?(\d{4,16})["']?/i
  );

  const scriptUrl = urlMatch?.[0]?.trim() || '';
  const zoneId = zoneMatch?.[1]?.trim() || '';

  if (!scriptUrl || !isSafeAdScriptUrl(scriptUrl, options)) {
    return {
      zoneId,
      scriptUrl: '',
      isValid: false,
      error:
        'Could not find a valid HTTPS Monetag script URL (e.g. https://n6wxm.com/vignette.min.js or https://nap5k.com/tag.min.js).'
    };
  }

  if (!zoneId) {
    return {
      zoneId: '',
      scriptUrl,
      isValid: false,
      error: 'Found Script URL, but could not detect a numeric Zone ID inside the snippet.'
    };
  }

  return { zoneId, scriptUrl, isValid: true };
};

export interface AdFormatValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

export const validateVignetteConfig = (
  config: MonetagVignetteConfig,
  masterEnabled: boolean
): AdFormatValidationResult => {
  const errors: string[] = [];
  const warnings: string[] = [];
  const cleanZone = (config.zoneId || '').replace(/\D/g, '');
  const cleanUrl = (config.scriptUrl || '').trim();

  if (cleanZone === '123226706') {
    warnings.push(
      'Zone ID 123226706 appears to have an extra trailing "6" instead of official Monetag Vignette Zone ID 12322670.'
    );
  }

  if (!config.enabled) {
    return { isValid: true, errors, warnings };
  }

  if (!masterEnabled) {
    warnings.push(
      'Master Ads Switch is currently OFF — Vignette configuration can be saved, but will NOT run on the public website until Master Ads is turned ON.'
    );
  }

  if (!cleanZone || !/^\d{4,16}$/.test(cleanZone)) {
    errors.push('Enter a valid numeric Monetag Vignette Zone ID (e.g. 12322670).');
  }

  if (!cleanUrl || !isSafeAdScriptUrl(cleanUrl)) {
    errors.push(
      'Enter a valid HTTPS Monetag Vignette Script URL (e.g. https://n6wxm.com/vignette.min.js).'
    );
  }

  if (!config.desktopEnabled && !config.mobileEnabled) {
    errors.push('Select at least one device (Desktop and/or Mobile) for Vignette Banner.');
  }

  return { isValid: errors.length === 0, errors, warnings };
};

export const validateInPagePushConfig = (
  config: MonetagInPagePushConfig,
  masterEnabled: boolean
): AdFormatValidationResult => {
  const errors: string[] = [];
  const warnings: string[] = [];
  const cleanZone = (config.zoneId || '').replace(/\D/g, '');
  const cleanUrl = (config.scriptUrl || '').trim();

  if (!config.enabled) {
    return { isValid: true, errors, warnings };
  }

  if (!masterEnabled) {
    warnings.push(
      'Master Ads Switch is currently OFF — In-Page Push will remain saved, but will NOT run on public pages until Master Ads is turned ON.'
    );
  }

  if (!cleanZone || !/^\d{4,16}$/.test(cleanZone)) {
    errors.push('Enter a valid numeric Monetag In-Page Push Zone ID (e.g. 12322744).');
  }

  if (!cleanUrl || !isSafeAdScriptUrl(cleanUrl, { allowAuthorizedInPagePush: true })) {
    errors.push(
      'Enter a valid HTTPS Monetag In-Page Push Script URL (e.g. https://nap5k.com/tag.min.js).'
    );
  } else if (/quge5\.com|313598/i.test(cleanUrl)) {
    errors.push('Popunder/Onclick scripts belong in the Onclick section, not In-Page Push.');
  }

  if (!config.desktopEnabled && !config.mobileEnabled) {
    errors.push('Select at least one device (Desktop and/or Mobile) for In-Page Push.');
  }

  return { isValid: errors.length === 0, errors, warnings };
};

export const validateInArticleSlotConfig = (
  slotKey: InArticleAdSlotKey,
  slot: InArticleAdSlotConfig,
  masterEnabled: boolean
): AdFormatValidationResult => {
  const errors: string[] = [];
  const warnings: string[] = [];
  const normalized = normalizeInArticleAdSlotConfig(slotKey, slot, false);

  if (!normalized.enabled) {
    return { isValid: true, errors, warnings };
  }

  if (!masterEnabled) {
    warnings.push(
      'Master Ads Switch is currently OFF — this In-Article slot is saved, but will NOT appear inside articles until Master Ads is turned ON.'
    );
  }

  if (!normalized.desktopEnabled && !normalized.mobileEnabled) {
    errors.push('Select at least one device (Desktop and/or Mobile) for this slot.');
  }

  if (normalized.adFormat === 'direct_link') {
    const card = normalized.directLinkCard;
    if (!card || !isSafeDirectLinkUrl(card.directLinkUrl)) {
      errors.push('Enter a valid HTTPS Direct Link destination URL (e.g. https://uplcm.com/4/12329910).');
    }
    if (!card?.headline?.trim()) {
      errors.push('Enter a Card Headline before enabling Direct Link mode.');
    }
    if (!card?.ctaText?.trim()) {
      errors.push('Enter CTA Button Text (e.g. Learn More) before enabling Direct Link mode.');
    }
  } else {
    const bareUrl = extractBareSafeDirectLinkUrl(slot.code);
    const analysis = analyzeAdCodeSnippet(slot.code);
    if (bareUrl) {
      errors.push(
        `A bare link (${bareUrl}) cannot run in HTML/JS code mode — switch this slot to "Direct Link Sponsored Ad Card" mode.`
      );
    } else if (!hasRenderableAdCode(slot.code)) {
      errors.push('Paste valid Monetag HTML/script banner code before saving this enabled slot.');
    }
    if (analysis.hasBareJavaScript) {
      errors.push(
        'Raw JavaScript detected without <script>...</script> tags. Wrap the snippet inside <script>...</script> so browsers can execute it.'
      );
    }
    if (analysis.hasUnsafeUrls) {
      errors.push('Unsafe or non-HTTPS script/link URL detected.');
    }
    if (analysis.hasIntrusivePopunder) {
      errors.push('OnClick/Popunder script is blocked inside In-Article slots.');
    }
  }

  return { isValid: errors.length === 0, errors, warnings };
};

export interface DuplicateInArticleCardGroup {
  slots: InArticleAdSlotKey[];
  headline: string;
  directLinkUrl: string;
}

export interface MisplacedMonetagDetection {
  hasVignetteTypo123226706: boolean;
  inPagePushInFooter: ExtractedMonetagTagInfo | null;
  incompleteInArticleSlots: InArticleAdSlotKey[];
  duplicateInArticleCards: DuplicateInArticleCardGroup[];
}

export const detectMisplacedMonetagAds = (params: {
  vignetteAd?: Partial<MonetagVignetteConfig> | null;
  inPagePushAd?: Partial<MonetagInPagePushConfig> | null;
  aboveFooterAd?: Partial<AdSlotConfig> | null;
  inArticleAds?: Partial<InArticleAdsSettings> | null;
}): MisplacedMonetagDetection => {
  const vignetteZone = (params.vignetteAd?.zoneId || '').replace(/\D/g, '');
  const inPagePushInFooter = extractLegacyInPagePushFromSnippet(params.aboveFooterAd?.code);

  const normalizedSlots = normalizeInArticleAdsSettings(params.inArticleAds, false);
  const incompleteInArticleSlots: InArticleAdSlotKey[] = (
    ['slot1', 'slot2', 'slot3'] as const
  ).filter((key) => normalizedSlots[key].enabled && !isInArticleSlotRenderable(normalizedSlots[key]));

  const cardGroups = new Map<
    string,
    { slots: InArticleAdSlotKey[]; headline: string; directLinkUrl: string }
  >();
  (['slot1', 'slot2', 'slot3'] as const).forEach((key) => {
    const slot = normalizedSlots[key];
    if (!isInArticleSlotRenderable(slot) || slot.adFormat !== 'direct_link') return;
    const headline = slot.directLinkCard?.headline?.trim() || '';
    const directLinkUrl = slot.directLinkCard?.directLinkUrl?.trim() || '';
    if (!headline || !directLinkUrl) return;
    const groupKey = `${headline.toLowerCase()}||${directLinkUrl.toLowerCase()}`;
    const existing = cardGroups.get(groupKey);
    if (existing) {
      existing.slots.push(key);
    } else {
      cardGroups.set(groupKey, { slots: [key], headline, directLinkUrl });
    }
  });
  const duplicateInArticleCards: DuplicateInArticleCardGroup[] = Array.from(
    cardGroups.values()
  ).filter((group) => group.slots.length > 1);

  return {
    hasVignetteTypo123226706: vignetteZone === '123226706',
    inPagePushInFooter,
    incompleteInArticleSlots,
    duplicateInArticleCards
  };
};

// ==================== TRUTHFUL RUNTIME TELEMETRY STORE ====================
export type AdRuntimePlacementKey =
  | 'vignette'
  | 'inPagePush'
  | 'lessonPlanInPagePush'
  | 'inArticle_slot1'
  | 'inArticle_slot2'
  | 'inArticle_slot3';

export type AdRuntimeScriptStatus =
  | 'idle'
  | 'disabled'
  | 'master_off'
  | 'suppressed_preview'
  | 'suppressed_admin'
  | 'suppressed_device'
  | 'loading'
  | 'loaded'
  | 'error'
  | 'card_rendered';

export interface AdRuntimeEntry {
  placement: AdRuntimePlacementKey;
  scriptStatus: AdRuntimeScriptStatus;
  adRequestMade: boolean;
  domFilled: boolean;
  zoneId?: string;
  scriptUrl?: string;
  scriptCount?: number;
  deviceScope?: 'mobile' | 'desktop';
  format?: string;
  detail?: string;
  hostname?: string;
  updatedAt: string;
}

const RUNTIME_TELEMETRY_STORAGE_KEY = 'isezerano_ad_runtime_telemetry_v1';
let runtimeTelemetryState: Partial<Record<AdRuntimePlacementKey, AdRuntimeEntry>> = {};
const runtimeTelemetryListeners = new Set<
  (snapshot: Partial<Record<AdRuntimePlacementKey, AdRuntimeEntry>>) => void
>();
let runtimeStorageHydrated = false;

function resetAdRuntimeTelemetryInternal(): void {
  runtimeTelemetryState = {};
  runtimeStorageHydrated = false;
  if (typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.removeItem(RUNTIME_TELEMETRY_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}

export const __resetAdRuntimeStatusForTests = (): void => {
  resetAdRuntimeTelemetryInternal();
};

const hydrateRuntimeTelemetryFromSession = (): void => {
  if (runtimeStorageHydrated || typeof sessionStorage === 'undefined') return;
  runtimeStorageHydrated = true;
  try {
    const raw = sessionStorage.getItem(RUNTIME_TELEMETRY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        runtimeTelemetryState = { ...parsed, ...runtimeTelemetryState };
      }
    }
  } catch {
    // ignore
  }
};

export const reportAdRuntimeState = (
  placement: AdRuntimePlacementKey,
  update: Omit<AdRuntimeEntry, 'placement' | 'updatedAt'>
): void => {
  hydrateRuntimeTelemetryFromSession();
  const hostname =
    update.hostname ??
    (typeof window !== 'undefined' ? window.location?.hostname || '' : '');

  const prev = runtimeTelemetryState[placement];
  // Never overwrite a real public-page load/error observation with /admin route suppression notice
  if (
    update.scriptStatus === 'suppressed_admin' &&
    prev &&
    (prev.scriptStatus === 'loaded' || prev.scriptStatus === 'error' || prev.domFilled)
  ) {
    return;
  }

  const nextEntry: AdRuntimeEntry = {
    ...update,
    placement,
    hostname,
    updatedAt: new Date().toISOString()
  };

  if (
    prev &&
    prev.scriptStatus === nextEntry.scriptStatus &&
    prev.adRequestMade === nextEntry.adRequestMade &&
    prev.domFilled === nextEntry.domFilled &&
    prev.zoneId === nextEntry.zoneId &&
    prev.scriptUrl === nextEntry.scriptUrl &&
    prev.scriptCount === nextEntry.scriptCount &&
    prev.deviceScope === nextEntry.deviceScope &&
    prev.format === nextEntry.format &&
    prev.detail === nextEntry.detail
  ) {
    return;
  }

  runtimeTelemetryState = {
    ...runtimeTelemetryState,
    [placement]: nextEntry
  };

  if (typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.setItem(
        RUNTIME_TELEMETRY_STORAGE_KEY,
        JSON.stringify(runtimeTelemetryState)
      );
    } catch {
      // ignore
    }
  }

  runtimeTelemetryListeners.forEach((listener) => {
    try {
      listener(runtimeTelemetryState);
    } catch {
      // ignore
    }
  });
};

export const getAdRuntimeSnapshot = (): Partial<Record<AdRuntimePlacementKey, AdRuntimeEntry>> => {
  hydrateRuntimeTelemetryFromSession();
  return { ...runtimeTelemetryState };
};

export const subscribeToAdRuntimeStatus = (
  listener: (snapshot: Partial<Record<AdRuntimePlacementKey, AdRuntimeEntry>>) => void
): (() => void) => {
  runtimeTelemetryListeners.add(listener);
  listener(getAdRuntimeSnapshot());
  return () => {
    runtimeTelemetryListeners.delete(listener);
  };
};
