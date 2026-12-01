import {
  AdBannerFormat,
  AdProviderId,
  AdSlotConfig,
  DEFAULT_BELOW_ARTICLE_AD,
  DEFAULT_BELOW_HEADER_AD,
  DEFAULT_GLOBAL_AD_SCRIPT_CONFIG,
  DEFAULT_HOMEPAGE_IN_FEED_SLOT_POSITIONS,
  DEFAULT_IN_ARTICLE_SLOT_PARAGRAPHS,
  DEFAULT_MONETAG_IN_PAGE_PUSH_CONFIG,
  DEFAULT_MONETAG_ONCLICK_CONFIG,
  DEFAULT_MONETAG_VIGNETTE_CONFIG,
  GlobalAdScriptConfig,
  HOMEPAGE_IN_FEED_POSITION_LIMITS,
  HomepageInFeedAdSlotConfig,
  HomepageInFeedAdSlotKey,
  HomepageInFeedAdsSettings,
  IN_ARTICLE_PARAGRAPH_LIMITS,
  InArticleAdFormat,
  InArticleAdSlotConfig,
  InArticleAdSlotKey,
  InArticleAdsSettings,
  InArticleDirectLinkCardConfig,
  MonetagInPagePushConfig,
  MonetagOnclickConfig,
  MonetagVignetteConfig,
  createDefaultHomepageInFeedSlotConfig,
  createDefaultInArticleDirectLinkCardConfig,
  createDefaultInArticleSlotConfig
} from '../types/platform';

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
  resetAdRuntimeTelemetryInternal();
};

export const installIntrusivePopunderDomGuard = (): void => {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;

  const purgeExistingPopunders = () => {
    for (const candidate of Array.from(document.querySelectorAll('script, iframe'))) {
      if (isIntrusivePopunderElement(candidate)) {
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
        if (isIntrusivePopunderElement(el)) {
          if (el.tagName === 'SCRIPT') {
            el.setAttribute('type', 'javascript/blocked');
          }
          el.remove();
          continue;
        }
        for (const nested of Array.from(el.querySelectorAll('script, iframe'))) {
          if (isIntrusivePopunderElement(nested)) {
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
  const { cleanedCode } = stripIntrusivePopunderAdCode(raw, trimWhitespace);
  return cleanedCode;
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
  options?: { allowAuthorizedOnclick?: boolean }
): boolean => {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (/^(javascript|vbscript|data|file):/i.test(trimmed)) return false;
  if (!options?.allowAuthorizedOnclick && INTRUSIVE_POPUNDER_SCRIPT_SRC_PATTERN.test(trimmed)) {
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

export const normalizeBelowHeaderAdConfig = (
  raw?: Partial<AdSlotConfig> | null,
  trimCode: boolean = true
): AdSlotConfig => {
  const base: AdSlotConfig = {
    ...DEFAULT_BELOW_HEADER_AD,
    directLinkCard: createDefaultInArticleDirectLinkCardConfig()
  };
  if (!raw || typeof raw !== 'object') {
    return base;
  }

  const sanitizedContainer = trimCode
    ? stripIncompatibleContainerAdScripts(raw.code, true)
    : {
        cleanedCode: sanitizeAdCodePayload(raw.code, true),
        removedCount: 0,
        hadIncompatibleOverlayScript: false
      };
  const rawCodeNormalized = sanitizedContainer.cleanedCode;
  const bareLegacyDirectUrl = extractBareSafeDirectLinkUrl(rawCodeNormalized);
  const normalizedLabel = sanitizeAdConfigText(raw.label, 'Advertisement', 40);

  let resolvedFormat: AdBannerFormat = 'code';
  if (raw.adFormat === 'banner' || raw.adFormat === 'code' || raw.adFormat === 'direct_link') {
    resolvedFormat = raw.adFormat;
  } else if (bareLegacyDirectUrl) {
    resolvedFormat = 'direct_link';
  } else if (raw.type === 'banner' && !rawCodeNormalized && !raw.scriptUrl) {
    resolvedFormat = 'banner';
  } else if (raw.type === 'banner') {
    resolvedFormat = 'banner';
  }

  const resolvedType = resolvedFormat === 'banner' ? 'banner' : 'code';
  const rawCleanZone =
    typeof raw.zoneId === 'string' ? raw.zoneId.replace(/\D/g, '').slice(0, 20) : '';
  const candidateScriptUrl = typeof raw.scriptUrl === 'string' ? raw.scriptUrl.trim() : '';
  const isBlockedOverlayScriptUrl =
    Boolean(candidateScriptUrl) && INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(candidateScriptUrl);
  const safeScriptUrl =
    !(trimCode && isBlockedOverlayScriptUrl) && isSafeAdScriptUrl(candidateScriptUrl)
      ? candidateScriptUrl
      : '';
  const cleanZone =
    trimCode &&
    (isBlockedOverlayScriptUrl ||
      /^(?:12322670|123226706|12322744|12321969|313598)$/.test(rawCleanZone))
      ? ''
      : rawCleanZone;
  const safeImageUrl =
    typeof raw.imageUrl === 'string' && isSafeAdAssetOrClickUrl(raw.imageUrl)
      ? raw.imageUrl.trim().slice(0, 500)
      : '';
  const safeLinkUrl =
    typeof raw.linkUrl === 'string' && isSafeAdAssetOrClickUrl(raw.linkUrl)
      ? raw.linkUrl.trim().slice(0, 500)
      : '';

  const disclosureFallback = normalizeDisclosureLabel(normalizedLabel, 'Sponsored');
  const directLinkCard = normalizeInArticleDirectLinkCardConfig(
    raw.directLinkCard,
    bareLegacyDirectUrl || '',
    disclosureFallback
  );

  return {
    enabled: Boolean(raw.enabled),
    type: resolvedType,
    provider: normalizeAdProvider(raw.provider),
    providerLabel: sanitizeAdConfigText(raw.providerLabel, '', 40),
    adFormat: resolvedFormat,
    zoneId: cleanZone,
    scriptUrl: safeScriptUrl,
    code: rawCodeNormalized,
    imageUrl: safeImageUrl,
    linkUrl: safeLinkUrl,
    altText: sanitizeAdConfigText(raw.altText, 'Advertisement', 80),
    directLinkCard,
    mobileEnabled: raw.mobileEnabled !== false,
    desktopEnabled: raw.desktopEnabled !== false,
    label: normalizedLabel,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined
  };
};

export const isBelowHeaderAdRenderable = (slot?: Partial<AdSlotConfig> | null): boolean => {
  if (!slot || !slot.enabled) return false;
  const format: AdBannerFormat =
    slot.adFormat === 'banner' || slot.adFormat === 'code' || slot.adFormat === 'direct_link'
      ? slot.adFormat
      : slot.type === 'banner'
      ? 'banner'
      : 'code';

  if (format === 'banner') {
    return isSafeAdAssetOrClickUrl(slot.imageUrl);
  }
  if (format === 'direct_link') {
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
  if (extractBareSafeDirectLinkUrl(slot.code)) {
    return false;
  }
  if (
    INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(slot.code || '') ||
    INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(slot.scriptUrl || '')
  ) {
    return false;
  }
  const effectiveCode = resolveBannerSlotCode(slot);
  if (INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(effectiveCode)) {
    return false;
  }
  return hasRenderableAdCode(effectiveCode);
};

export const normalizeBelowArticleAdConfig = (
  raw?: Partial<AdSlotConfig> | null,
  trimCode: boolean = true
): AdSlotConfig => {
  const base: AdSlotConfig = {
    ...DEFAULT_BELOW_ARTICLE_AD,
    directLinkCard: createDefaultInArticleDirectLinkCardConfig()
  };
  if (!raw || typeof raw !== 'object') {
    return base;
  }

  const sanitizedContainer = trimCode
    ? stripIncompatibleContainerAdScripts(raw.code, true)
    : {
        cleanedCode: sanitizeAdCodeInput(raw.code),
        removedCount: 0,
        hadIncompatibleOverlayScript: false
      };
  const rawCodeNormalized = sanitizedContainer.cleanedCode;
  const bareLegacyDirectUrl = extractBareSafeDirectLinkUrl(rawCodeNormalized);
  const normalizedLabel = sanitizeAdConfigText(raw.label, 'Advertisement', 40);

  let resolvedFormat: AdBannerFormat = 'code';
  if (raw.adFormat === 'banner' || raw.adFormat === 'code' || raw.adFormat === 'direct_link') {
    resolvedFormat = raw.adFormat;
  } else if (bareLegacyDirectUrl) {
    resolvedFormat = 'direct_link';
  } else if (raw.type === 'banner') {
    resolvedFormat = 'banner';
  }

  const resolvedType = resolvedFormat === 'banner' ? 'banner' : 'code';
  const rawCleanZone =
    typeof raw.zoneId === 'string' ? raw.zoneId.replace(/\D/g, '').slice(0, 20) : '';
  const candidateScriptUrl = typeof raw.scriptUrl === 'string' ? raw.scriptUrl.trim() : '';
  const isBlockedOverlayScriptUrl =
    Boolean(candidateScriptUrl) && INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(candidateScriptUrl);
  const safeScriptUrl =
    !isBlockedOverlayScriptUrl && isSafeAdScriptUrl(candidateScriptUrl) ? candidateScriptUrl : '';
  const cleanZone =
    isBlockedOverlayScriptUrl || /^(?:12322670|123226706|12322744|12321969|313598)$/.test(rawCleanZone)
      ? ''
      : rawCleanZone;
  const safeImageUrl =
    typeof raw.imageUrl === 'string' &&
    isSafeAdAssetOrClickUrl(raw.imageUrl) &&
    !isPlaceholderAdImageUrl(raw.imageUrl)
      ? raw.imageUrl.trim().slice(0, 500)
      : '';
  const safeLinkUrl =
    typeof raw.linkUrl === 'string' && isSafeAdAssetOrClickUrl(raw.linkUrl)
      ? raw.linkUrl.trim().slice(0, 500)
      : '';

  const disclosureFallback = normalizeDisclosureLabel(normalizedLabel, 'Sponsored');
  const directLinkCard = normalizeInArticleDirectLinkCardConfig(
    raw.directLinkCard,
    bareLegacyDirectUrl || '',
    disclosureFallback
  );

  return {
    enabled: Boolean(raw.enabled),
    type: resolvedType,
    provider: normalizeAdProvider(raw.provider),
    providerLabel: sanitizeAdConfigText(raw.providerLabel, '', 40),
    adFormat: resolvedFormat,
    zoneId: cleanZone,
    scriptUrl: safeScriptUrl,
    code: rawCodeNormalized,
    imageUrl: safeImageUrl,
    linkUrl: safeLinkUrl,
    altText: sanitizeAdConfigText(raw.altText, 'Advertisement', 80),
    directLinkCard,
    mobileEnabled: raw.mobileEnabled !== false,
    desktopEnabled: raw.desktopEnabled !== false,
    label: normalizedLabel,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined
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
  if (candidateUrl && isSafeAdScriptUrl(candidateUrl)) {
    const zoneAttr = cleanZone ? ` data-zone="${cleanZone}"` : '';
    return `<script src="${candidateUrl}"${zoneAttr} async data-cfasync="false"></script>`;
  }
  return explicitCode;
};

export const isBelowArticleAdRenderable = (slot?: Partial<AdSlotConfig> | null): boolean => {
  if (!slot || !slot.enabled) return false;
  const format: AdBannerFormat =
    slot.adFormat === 'banner' || slot.adFormat === 'code' || slot.adFormat === 'direct_link'
      ? slot.adFormat
      : slot.type === 'banner'
      ? 'banner'
      : 'code';

  if (format === 'banner') {
    return isSafeAdAssetOrClickUrl(slot.imageUrl) && !isPlaceholderAdImageUrl(slot.imageUrl);
  }
  if (format === 'direct_link') {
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
  if (extractBareSafeDirectLinkUrl(slot.code)) {
    return false;
  }
  if (
    INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(slot.code || '') ||
    INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(slot.scriptUrl || '')
  ) {
    return false;
  }
  const effectiveCode = resolveBannerSlotCode(slot);
  if (INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(effectiveCode)) {
    return false;
  }
  return hasRenderableAdCode(effectiveCode);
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

  return {
    enabled: Boolean(raw.enabled),
    zoneId,
    scriptUrl: isSafeAdScriptUrl(candidateUrl) ? candidateUrl : '',
    mobileEnabled: raw.mobileEnabled !== false,
    desktopEnabled: raw.desktopEnabled !== false,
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
  srcPattern: RegExp
): ExtractedMonetagTagInfo | null => {
  if (typeof rawCode !== 'string' || !rawCode.trim()) return null;
  const sanitized = sanitizeAdCodePayload(rawCode, true);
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
      if (srcCandidate && isSafeAdScriptUrl(srcCandidate)) {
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
  extractMonetagScriptByPattern(rawCode, /nap5k\.com\/tag\.min\.js|in-page-push/i);

export interface AdCodeSnippetAnalysis {
  hasCode: boolean;
  hasMetaTags: boolean;
  hasBareJavaScript: boolean;
  isLikelyGlobalScript: boolean;
  hasUnsafeUrls: boolean;
  hasIntrusivePopunder: boolean;
  needsSerializedQueue: boolean;
  scriptSources: string[];
  metaTags: Array<{ name: string; content: string }>;
  warnings: string[];
}

export const analyzeAdCodeSnippet = (rawCode: string): AdCodeSnippetAnalysis => {
  const hasIntrusivePopunder = detectIntrusivePopunderAdCode(rawCode);
  const code = sanitizeAdCodePayload(rawCode);
  if (!code) {
    return {
      hasCode: false,
      hasMetaTags: false,
      hasBareJavaScript: false,
      isLikelyGlobalScript: false,
      hasUnsafeUrls: false,
      hasIntrusivePopunder,
      needsSerializedQueue: false,
      scriptSources: [],
      metaTags: [],
      warnings: hasIntrusivePopunder
        ? [
            'OnClick/Popunder script detected (e.g., quge5.com / zone 313598) and blocked inside container/head code boxes. Use the dedicated Monetag Onclick panel if you want site-wide Onclick.'
          ]
        : []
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
  options?: { allowAuthorizedOnclick?: boolean }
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

  if (!cleanUrl || !isSafeAdScriptUrl(cleanUrl)) {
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

export const validateBelowHeaderAdConfig = (
  config: AdSlotConfig,
  masterEnabled: boolean
): AdFormatValidationResult => {
  const errors: string[] = [];
  const warnings: string[] = [];
  const normalized = normalizeBelowHeaderAdConfig(config, false);

  if (!normalized.enabled) {
    return { isValid: true, errors, warnings };
  }

  if (!masterEnabled) {
    warnings.push(
      'Master Ads Switch is currently OFF — the Header Banner will remain saved, but will NOT appear below the website header until Master Ads is turned ON.'
    );
  }

  if (normalized.desktopEnabled === false && normalized.mobileEnabled === false) {
    errors.push('Select at least one device (Desktop and/or Mobile) for the Header Banner.');
  }

  const format = normalized.adFormat || (normalized.type === 'banner' ? 'banner' : 'code');
  if (format === 'banner') {
    if (isPlaceholderAdImageUrl(config.imageUrl)) {
      errors.push('Replace the placeholder image URL (e.g. example.com) with a real sponsor banner image URL.');
    } else if (!isSafeAdAssetOrClickUrl(normalized.imageUrl)) {
      errors.push('Enter a valid HTTPS Banner Image URL before enabling Image Banner mode.');
    }
  } else if (format === 'direct_link') {
    const card = normalized.directLinkCard;
    if (!card || !isSafeDirectLinkUrl(card.directLinkUrl)) {
      errors.push('Enter a valid HTTPS Monetag Direct Link URL (e.g. https://uplcm.com/4/12329910).');
    }
    if (!card?.headline?.trim()) {
      errors.push('Enter a Card Headline before enabling Direct Link Card mode.');
    }
    if (!card?.ctaText?.trim()) {
      errors.push('Enter CTA Button Text (e.g. Learn More) before enabling Direct Link Card mode.');
    }
    if (isPlaceholderAdImageUrl(card?.thumbnailUrl)) {
      warnings.push('Placeholder thumbnail URL (example.com) was ignored; leave Thumbnail URL blank or supply a real HTTPS image.');
    }
  } else {
    const rawCode = config.code || '';
    const rawScriptUrl = config.scriptUrl || '';
    const hasSiteWideOverlayScript =
      /(?:vignette\.min\.js|nap5k\.com\/tag\.min\.js|in-page-push|alwingulla\.com\/88\/tag\.min\.js)/i.test(
        rawCode
      ) ||
      /(?:vignette\.min\.js|nap5k\.com\/tag\.min\.js|in-page-push|alwingulla\.com\/88\/tag\.min\.js)/i.test(
        rawScriptUrl
      ) ||
      /^(?:12322670|123226706|12322744|12321969)$/.test((config.zoneId || '').replace(/\D/g, ''));

    const bareUrl = extractBareSafeDirectLinkUrl(rawCode);
    const analysis = analyzeAdCodeSnippet(rawCode);
    const hasZoneScript = Boolean(
      normalized.scriptUrl && isSafeAdScriptUrl(normalized.scriptUrl)
    );

    if (hasSiteWideOverlayScript) {
      errors.push(
        'Vignette (zone 12322670) and In-Page Push (zone 12322744) are site-wide scripts and cannot run inside the Header Banner container. Keep them in their dedicated Monetag sections.'
      );
    } else if (bareUrl) {
      errors.push(
        `A bare link (${bareUrl}) cannot run in HTML/JS code mode — switch Format to "Monetag Direct Link Sponsored Card".`
      );
    } else if (!hasZoneScript && !hasRenderableAdCode(rawCode)) {
      errors.push(
        'Enter an optional HTTPS Banner Script URL (with optional Zone ID), paste HTML/JS banner code, or switch Format to "Monetag Direct Link Sponsored Card" / "Clickable Sponsor Image Banner".'
      );
    }
    if (analysis.hasBareJavaScript) {
      errors.push(
        'Raw JavaScript detected without <script>...</script> tags. Wrap the snippet inside <script>...</script> so browsers execute it instead of printing text.'
      );
    }
    if (analysis.hasUnsafeUrls) {
      errors.push('Unsafe or non-HTTPS script/link URL detected.');
    }
    if (analysis.hasIntrusivePopunder) {
      errors.push('OnClick/Popunder scripts (e.g. quge5.com) are blocked inside the Header Banner.');
    }
  }

  return { isValid: errors.length === 0, errors, warnings };
};

export const validateBelowArticleAdConfig = (
  config: AdSlotConfig,
  masterEnabled: boolean
): AdFormatValidationResult => {
  const errors: string[] = [];
  const warnings: string[] = [];
  const normalized = normalizeBelowArticleAdConfig(config, false);

  if (!normalized.enabled) {
    return { isValid: true, errors, warnings };
  }

  if (!masterEnabled) {
    warnings.push(
      'Master Ads Switch is currently OFF — the Below-Article Banner will remain saved, but will NOT appear on articles until Master Ads is turned ON.'
    );
  }

  if (normalized.desktopEnabled === false && normalized.mobileEnabled === false) {
    errors.push('Select at least one device (Desktop and/or Mobile) for the Below-Article Banner.');
  }

  const format = normalized.adFormat || (normalized.type === 'banner' ? 'banner' : 'code');
  if (format === 'banner') {
    if (isPlaceholderAdImageUrl(config.imageUrl)) {
      errors.push('Replace the placeholder image URL (e.g. example.com) with a real sponsor banner image URL.');
    } else if (!isSafeAdAssetOrClickUrl(normalized.imageUrl)) {
      errors.push('Enter a valid HTTPS Banner Image URL before enabling Image Banner mode.');
    }
  } else if (format === 'direct_link') {
    const card = normalized.directLinkCard;
    if (!card || !isSafeDirectLinkUrl(card.directLinkUrl)) {
      errors.push('Enter a valid HTTPS Monetag Direct Link URL (e.g. https://uplcm.com/4/12329910).');
    }
    if (!card?.headline?.trim()) {
      errors.push('Enter a Card Headline before enabling Direct Link Card mode.');
    }
    if (!card?.ctaText?.trim()) {
      errors.push('Enter CTA Button Text (e.g. Learn More) before enabling Direct Link Card mode.');
    }
    if (isPlaceholderAdImageUrl(card?.thumbnailUrl)) {
      warnings.push('Placeholder thumbnail URL (example.com) was ignored; leave Thumbnail URL blank or supply a real HTTPS image.');
    }
  } else {
    const rawCode = config.code || '';
    const rawScriptUrl = config.scriptUrl || '';
    const hasSiteWideOverlayScript =
      /(?:vignette\.min\.js|nap5k\.com\/tag\.min\.js|in-page-push|alwingulla\.com\/88\/tag\.min\.js)/i.test(
        rawCode
      ) ||
      /(?:vignette\.min\.js|nap5k\.com\/tag\.min\.js|in-page-push|alwingulla\.com\/88\/tag\.min\.js)/i.test(
        rawScriptUrl
      ) ||
      /^(?:12322670|123226706|12322744|12321969)$/.test((config.zoneId || '').replace(/\D/g, ''));

    const bareUrl = extractBareSafeDirectLinkUrl(rawCode);
    const analysis = analyzeAdCodeSnippet(rawCode);
    const hasZoneScript = Boolean(
      normalized.scriptUrl && isSafeAdScriptUrl(normalized.scriptUrl)
    );

    if (hasSiteWideOverlayScript) {
      errors.push(
        'Vignette and In-Page Push scripts cannot run inside the Below-Article Banner container. Keep them in Section 1 / Section 2 and use a Direct Link Sponsored Card or container-friendly HTML/JS banner code here.'
      );
    } else if (bareUrl) {
      errors.push(
        `A bare link (${bareUrl}) cannot run in HTML/JS code mode — switch Format to "Direct Link Sponsored Card".`
      );
    } else if (!hasZoneScript && !hasRenderableAdCode(rawCode)) {
      errors.push(
        'Enter either a valid HTTPS container Banner Script URL, paste HTML/JS banner embed code, or switch Format to "Direct Link Sponsored Card".'
      );
    }
    if (analysis.hasBareJavaScript) {
      errors.push(
        'Raw JavaScript detected without <script>...</script> tags. Wrap the snippet inside <script>...</script> so browsers execute it instead of printing text.'
      );
    }
    if (analysis.hasUnsafeUrls) {
      errors.push('Unsafe or non-HTTPS script/link URL detected.');
    }
    if (analysis.hasIntrusivePopunder) {
      errors.push('OnClick/Popunder scripts (e.g. quge5.com) are blocked inside the Below-Article Banner.');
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
  inPagePushInHeader: ExtractedMonetagTagInfo | null;
  vignetteInHeader: ExtractedMonetagTagInfo | null;
  globalTagInHeader: boolean;
  vignetteOrPushInBelowHeader: boolean;
  vignetteOrPushInBelowArticle: boolean;
  incompleteInArticleSlots: InArticleAdSlotKey[];
  incompleteBelowHeaderBanner: boolean;
  incompleteBelowArticleBanner: boolean;
  duplicateInArticleCards: DuplicateInArticleCardGroup[];
}

export const detectMisplacedMonetagAds = (params: {
  vignetteAd?: Partial<MonetagVignetteConfig> | null;
  inPagePushAd?: Partial<MonetagInPagePushConfig> | null;
  belowHeaderAd?: Partial<AdSlotConfig> | null;
  belowArticleAd?: Partial<AdSlotConfig> | null;
  aboveFooterAd?: Partial<AdSlotConfig> | null;
  inArticleAds?: Partial<InArticleAdsSettings> | null;
}): MisplacedMonetagDetection => {
  const vignetteZone = (params.vignetteAd?.zoneId || '').replace(/\D/g, '');
  const inPagePushInFooter = extractLegacyInPagePushFromSnippet(params.aboveFooterAd?.code);
  const inPagePushInHeader = extractLegacyInPagePushFromSnippet(params.belowHeaderAd?.code);
  const vignetteInHeader = extractLegacyVignetteFromSnippet(params.belowHeaderAd?.code);
  const headerCode = params.belowHeaderAd?.code || '';
  const headerScriptUrl = params.belowHeaderAd?.scriptUrl || '';
  const headerZone = (params.belowHeaderAd?.zoneId || '').replace(/\D/g, '');
  const globalTagInHeader =
    Boolean(params.belowHeaderAd?.enabled) &&
    params.belowHeaderAd?.type === 'code' &&
    /(?:5gvci\.com\/act\/files\/tag\.min\.js|nap5k\.com\/tag\.min\.js|vignette\.min\.js)/i.test(
      headerCode
    );
  const vignetteOrPushInBelowHeader =
    Boolean(vignetteInHeader) ||
    Boolean(inPagePushInHeader) ||
    INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(headerCode) ||
    INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(headerScriptUrl) ||
    /^(?:12322670|123226706|12322744|12321969|313598)$/.test(headerZone);

  const rawBelowCode = params.belowArticleAd?.code || '';
  const rawBelowScriptUrl = params.belowArticleAd?.scriptUrl || '';
  const vignetteOrPushInBelowArticle =
    INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(rawBelowCode) ||
    INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(rawBelowScriptUrl);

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

  const normalizedBelowHeader = normalizeBelowHeaderAdConfig(params.belowHeaderAd, false);
  const incompleteBelowHeaderBanner =
    normalizedBelowHeader.enabled && !isBelowHeaderAdRenderable(normalizedBelowHeader);

  const normalizedBelowArticle = normalizeBelowArticleAdConfig(params.belowArticleAd, false);
  const incompleteBelowArticleBanner =
    normalizedBelowArticle.enabled && !isBelowArticleAdRenderable(normalizedBelowArticle);

  return {
    hasVignetteTypo123226706: vignetteZone === '123226706',
    inPagePushInFooter,
    inPagePushInHeader,
    vignetteInHeader,
    globalTagInHeader,
    vignetteOrPushInBelowHeader,
    vignetteOrPushInBelowArticle,
    incompleteInArticleSlots,
    incompleteBelowHeaderBanner,
    incompleteBelowArticleBanner,
    duplicateInArticleCards
  };
};

// ==================== TRUTHFUL RUNTIME TELEMETRY STORE ====================
export type AdRuntimePlacementKey =
  | 'vignette'
  | 'inPagePush'
  | 'below_header'
  | 'below_article'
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

