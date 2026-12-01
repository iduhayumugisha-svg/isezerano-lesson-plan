import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  AdPlacement,
  AdsSettings,
  DEFAULT_ADS_DISPLAY_SETTINGS,
  normalizeAdsDisplaySettings
} from '../types/platform';
import {
  getAdsSettings,
  getCachedAdsSettingsSync,
  hasCachedAdsSettingsSync,
  subscribeToAdsSettings
} from '../services/siteSettingsService';
import {
  INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN,
  extractBareSafeDirectLinkUrl,
  getProviderDisplayName,
  hasRenderableAdCode,
  installIntrusivePopunderDomGuard,
  isBelowArticleAdRenderable,
  isBelowHeaderAdRenderable,
  isIntrusivePopunderElement,
  isPlaceholderAdImageUrl,
  isSafeAdAssetOrClickUrl,
  isSafeAdScriptUrl,
  normalizeBelowArticleAdConfig,
  normalizeBelowHeaderAdConfig,
  releaseOverlayScriptKey,
  reportAdRuntimeState,
  resolveBannerSlotCode,
  sanitizeAdCodePayload,
  sanitizeAdConfigText,
  sanitizeStaticAdElement,
  shouldExecuteThirdPartyAdScripts,
  shouldSkipDuplicateOverlayScript
} from '../utils/inArticleAdUtils';
import { ExternalLink, Sparkles } from 'lucide-react';

interface AdSlotProps {
  placement: AdPlacement;
  articleKey?: string;
  className?: string;
}

const AD_EXECUTION_TIMEOUT_MS = 12000;
const AD_EMPTY_SETTLE_DELAY_MS = 3200;
let adExecutionQueue: Promise<void> = Promise.resolve();

const needsSerializedAdExecution = (code: string): boolean =>
  /atOptions\s*=|document\.write/i.test(code);

function enqueueAdSlotExecution(task: () => Promise<void>): void {
  adExecutionQueue = adExecutionQueue
    .catch(() => undefined)
    .then(async () => {
      try {
        await task();
      } catch {
        // Keep queue alive if an external ad script throws
      }
    });
}

function buildExecutableScriptElement(
  oldScript: HTMLScriptElement,
  hooks?: {
    onExternalLoad?: (src: string) => void;
    onExternalError?: (src: string) => void;
  }
): HTMLScriptElement | null {
  if (isIntrusivePopunderElement(oldScript)) {
    return null;
  }
  const src = oldScript.getAttribute('src')?.trim() || '';
  const zoneAttr = (oldScript.getAttribute('data-zone') || oldScript.dataset?.zone || '').trim();
  if (src && !isSafeAdScriptUrl(src)) {
    return null;
  }
  if (shouldSkipDuplicateOverlayScript(oldScript)) {
    return null;
  }

  const newScript = document.createElement('script');
  Array.from(oldScript.attributes).forEach((attr) => {
    if (!attr.name.toLowerCase().startsWith('on')) {
      newScript.setAttribute(attr.name, attr.value);
    }
  });
  newScript.async = oldScript.hasAttribute('async');
  newScript.referrerPolicy = 'no-referrer-when-downgrade';
  if (src) {
    newScript.addEventListener(
      'load',
      () => {
        hooks?.onExternalLoad?.(src);
      },
      { once: true }
    );
    newScript.addEventListener(
      'error',
      () => {
        releaseOverlayScriptKey(src, zoneAttr);
        newScript.remove();
        hooks?.onExternalError?.(src);
      },
      { once: true }
    );
  }
  if (!src && oldScript.textContent) {
    newScript.textContent = oldScript.textContent;
  }
  return newScript;
}

function extractNestedScriptsAndSanitizeDom(root: HTMLElement): {
  scriptTargets: Array<{ oldScript: HTMLScriptElement; placeholder: Comment | null }>;
  hasStaticMarkup: boolean;
} {
  const scriptTargets: Array<{ oldScript: HTMLScriptElement; placeholder: Comment | null }> = [];
  const seenExternalKeys = new Set<string>();
  let hasStaticMarkup = false;

  for (const meta of Array.from(root.querySelectorAll('meta'))) {
    meta.remove();
  }

  // Replace top-level and nested <script> nodes with comment anchors so scripts execute inside their wrapper in exact DOM order
  for (const oldScript of Array.from(root.querySelectorAll('script'))) {
    const src = oldScript.getAttribute('src')?.trim() || '';
    const zone = (oldScript.getAttribute('data-zone') || oldScript.dataset?.zone || '').trim();
    if (src) {
      const dedupeKey = `${src}::${zone}`;
      if (seenExternalKeys.has(dedupeKey)) {
        oldScript.remove();
        continue;
      }
      seenExternalKeys.add(dedupeKey);
    }

    const parent = oldScript.parentNode;
    if (parent) {
      const marker = document.createComment('isezerano-slot-script');
      parent.replaceChild(marker, oldScript);
      scriptTargets.push({ oldScript, placeholder: marker });
    } else {
      scriptTargets.push({ oldScript, placeholder: null });
    }
  }

  for (const child of Array.from(root.childNodes)) {
    if (child.nodeType === 1) {
      sanitizeStaticAdElement(child as HTMLElement);
      hasStaticMarkup = true;
    } else if (child.nodeType === 3 && (child.textContent || '').trim()) {
      hasStaticMarkup = true;
    }
  }

  return { scriptTargets, hasStaticMarkup };
}

function appendWrittenHtmlFragment(
  rawHtml: string,
  container: HTMLElement,
  isCancelled: () => boolean,
  pendingScripts: Promise<void>[],
  hooks?: {
    onExternalLoad?: (src: string) => void;
    onExternalError?: (src: string) => void;
  }
): void {
  if (!rawHtml || isCancelled()) return;
  const tempDiv = document.createElement('div');
  tempDiv.innerHTML = rawHtml;

  const { scriptTargets } = extractNestedScriptsAndSanitizeDom(tempDiv);
  while (tempDiv.firstChild) {
    if (isCancelled()) return;
    container.appendChild(tempDiv.firstChild);
  }

  for (const { oldScript, placeholder } of scriptTargets) {
    if (isCancelled()) return;
    const newScript = buildExecutableScriptElement(oldScript, hooks);
    if (!newScript) {
      placeholder?.remove();
      continue;
    }

    const src = oldScript.getAttribute('src')?.trim() || '';
    const attachTarget = placeholder?.parentNode ? placeholder.parentNode : container;

    if (src) {
      const scriptDone = new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timerId);
          resolve();
        };
        const timerId = window.setTimeout(finish, AD_EXECUTION_TIMEOUT_MS);
        newScript.addEventListener('load', finish, { once: true });
        newScript.addEventListener('error', finish, { once: true });
        if (placeholder?.parentNode) {
          placeholder.parentNode.replaceChild(newScript, placeholder);
        } else {
          attachTarget.appendChild(newScript);
        }
      });
      pendingScripts.push(scriptDone);
    } else if (placeholder?.parentNode) {
      placeholder.parentNode.replaceChild(newScript, placeholder);
    } else {
      attachTarget.appendChild(newScript);
    }
  }
}

function isHiddenAdNode(el: HTMLElement): boolean {
  if (el.hidden || el.getAttribute('aria-hidden') === 'true') return true;
  if (
    el.style.display === 'none' ||
    el.style.visibility === 'hidden' ||
    el.style.opacity === '0'
  ) {
    return true;
  }
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    try {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
        return true;
      }
    } catch {
      // ignore computed style errors
    }
  }
  return false;
}

function isTinyTrackingPixelOrZeroBox(el: HTMLElement): boolean {
  const attrW = Number(el.getAttribute('width'));
  const attrH = Number(el.getAttribute('height'));
  const styleW = parseFloat(el.style.width || '');
  const styleH = parseFloat(el.style.height || '');
  const explicitW = Number.isFinite(attrW) && el.hasAttribute('width')
    ? attrW
    : Number.isFinite(styleW)
    ? styleW
    : null;
  const explicitH = Number.isFinite(attrH) && el.hasAttribute('height')
    ? attrH
    : Number.isFinite(styleH)
    ? styleH
    : null;

  if (explicitW !== null && explicitH !== null) {
    if (explicitW <= 2 && explicitH <= 2) return true;
    if (explicitW === 0 || explicitH === 0) return true;
  }
  if (
    el.offsetWidth > 0 &&
    el.offsetHeight > 0 &&
    el.offsetWidth <= 2 &&
    el.offsetHeight <= 2
  ) {
    return true;
  }
  return false;
}

function getVisibleTextLength(node: Node): number {
  if (!node) return 0;
  if (node.nodeType === 3) {
    return (node.textContent || '').trim().length;
  }
  if (node.nodeType !== 1) return 0;
  const el = node as HTMLElement;
  const tag = el.tagName?.toUpperCase();
  if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEMPLATE') {
    return 0;
  }
  if (isHiddenAdNode(el)) return 0;
  let total = 0;
  for (const child of Array.from(el.childNodes)) {
    total += getVisibleTextLength(child);
    if (total > 0) return total;
  }
  return total;
}

function hasVisibleAdContent(container: HTMLElement): boolean {
  if (!container) return false;
  const visualNodes = container.querySelectorAll(
    'iframe, img, svg, video, canvas, ins, a, button'
  );
  for (const el of Array.from(visualNodes)) {
    if (el.nodeType !== 1) continue;
    const htmlEl = el as HTMLElement;
    if (isHiddenAdNode(htmlEl) || isTinyTrackingPixelOrZeroBox(htmlEl)) {
      continue;
    }
    if (htmlEl.tagName === 'IFRAME') {
      return true;
    }
    if (htmlEl.tagName === 'IMG') {
      const img = htmlEl as HTMLImageElement;
      const src = img.getAttribute('src')?.trim() || '';
      if (!src || isPlaceholderAdImageUrl(src)) continue;
      if (img.complete && img.naturalWidth === 0) continue;
      return true;
    }
    if (
      htmlEl.offsetHeight > 4 ||
      htmlEl.offsetWidth > 4 ||
      getVisibleTextLength(htmlEl) > 0
    ) {
      return true;
    }
  }
  const visibleContainers = container.querySelectorAll('div, span, p, section');
  for (const el of Array.from(visibleContainers)) {
    if (el.nodeType !== 1) continue;
    const htmlEl = el as HTMLElement;
    if (isHiddenAdNode(htmlEl)) continue;
    if (htmlEl.offsetHeight > 8 || getVisibleTextLength(htmlEl) > 0) {
      return true;
    }
  }
  return getVisibleTextLength(container) > 0;
}

export const AdSlot: React.FC<AdSlotProps> = ({ placement, articleKey = '', className = '' }) => {
  const [adsSettings, setAdsSettings] = useState<AdsSettings>(() => getCachedAdsSettingsSync());
  const [isAdsResolved, setIsAdsResolved] = useState<boolean>(() => hasCachedAdsSettingsSync());
  const [adFillState, setAdFillState] = useState<'pending' | 'filled' | 'empty'>('pending');
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 768;
  });
  const [thumbFailed, setThumbFailed] = useState(false);

  const outerWrapperRef = useRef<HTMLDivElement>(null);
  const codeContainerRef = useRef<HTMLDivElement>(null);
  const appliedCodeSignatureRef = useRef<string>('');
  const displayRef = useRef(normalizeAdsDisplaySettings(adsSettings.displaySettings));
  const hasExplicitDisplayRef = useRef(Boolean(adsSettings.displaySettings));

  displayRef.current = normalizeAdsDisplaySettings(adsSettings.displaySettings);
  hasExplicitDisplayRef.current = Boolean(adsSettings.displaySettings);

  useEffect(() => {
    let active = true;
    getAdsSettings()
      .then((fresh) => {
        if (!active) return;
        setAdsSettings(fresh);
        setIsAdsResolved(true);
      })
      .catch(() => {
        // fail gracefully without disrupting layout
      });

    // Subscribe to shared real-time updates from admin dashboard
    const unsubscribe = subscribeToAdsSettings((fresh) => {
      if (!active) return;
      setAdsSettings(fresh);
      setIsAdsResolved(true);
    });

    if (typeof window === 'undefined') {
      return () => {
        active = false;
        unsubscribe();
      };
    }

    const handleResize = () => {
      setIsMobileViewport(window.innerWidth < 768);
    };
    handleResize();
    window.addEventListener('resize', handleResize);

    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const isBelowHeader = (placement as string) === 'below_header';
  const isBelowArticle = (placement as string) === 'below_article';
  const isAboveFooter = (placement as string) === 'above_footer';
  const isSupportedPlacement = isBelowHeader || isBelowArticle || isAboveFooter;

  const slotConfig = isBelowHeader
    ? normalizeBelowHeaderAdConfig(adsSettings.belowHeaderAd, true)
    : isBelowArticle
    ? normalizeBelowArticleAdConfig(adsSettings.belowArticleAd, true)
    : isAboveFooter
    ? adsSettings.aboveFooterAd
    : undefined;

  const resolvedFormat =
    slotConfig?.adFormat === 'banner' ||
    slotConfig?.adFormat === 'code' ||
    slotConfig?.adFormat === 'direct_link'
      ? slotConfig.adFormat
      : slotConfig?.type === 'banner'
      ? 'banner'
      : 'code';

  const mobileAllowed = slotConfig?.mobileEnabled !== false;
  const desktopAllowed = slotConfig?.desktopEnabled !== false;
  const deviceAllowed = isMobileViewport ? mobileAllowed : desktopAllowed;
  const directCard = resolvedFormat === 'direct_link' ? slotConfig?.directLinkCard : undefined;
  const effectiveCode =
    resolvedFormat === 'code' ? resolveBannerSlotCode(slotConfig) : '';
  const rawCode = sanitizeAdCodePayload(effectiveCode);

  useEffect(() => {
    setThumbFailed(false);
  }, [directCard?.thumbnailUrl, articleKey, placement]);

  // Responsive mobile layout fit & proportional sizing for banner/code embeds (Monetag, custom HTML)
  const syncResponsiveEmbedLayout = useCallback(() => {
    const outer = outerWrapperRef.current;
    const container = codeContainerRef.current;
    if (!outer || !container) return;

    // Reset previous scaled dimensions before measuring natural available container width
    outer.style.width = '';
    outer.style.marginLeft = '';
    outer.style.marginRight = '';
    outer.style.height = '';
    container.style.width = '';
    container.style.transformOrigin = '';
    container.style.transform = '';
    container.style.margin = '';

    const availableWidth = outer.parentElement?.clientWidth || outer.clientWidth;
    if (availableWidth <= 0) return;

    let targetWidth = 0;
    let targetHeight = 0;

    const iframes = Array.from(container.querySelectorAll('iframe'));
    for (const iframe of iframes) {
      const attrW = Number(iframe.getAttribute('width')) || 0;
      const styleW = parseFloat(iframe.style.width || '0') || 0;
      const offsetW = iframe.offsetWidth || 0;
      const naturalW = Math.max(attrW, styleW, offsetW);

      const attrH = Number(iframe.getAttribute('height')) || 0;
      const styleH = parseFloat(iframe.style.height || '0') || 0;
      const offsetH = iframe.offsetHeight || 0;
      const naturalH = Math.max(attrH, styleH, offsetH);

      if (naturalW > targetWidth) {
        targetWidth = naturalW;
        targetHeight = naturalH;
      }
    }

    // Fallback check for wide non-iframe fixed elements injected by ad networks
    if (container.scrollWidth > availableWidth + 2 && container.scrollWidth > targetWidth) {
      targetWidth = container.scrollWidth;
      targetHeight = Math.max(targetHeight, container.scrollHeight);
    }

    if (targetHeight <= 0) {
      targetHeight = Math.max(container.scrollHeight, container.offsetHeight);
    }

    const currentDisplay = displayRef.current;
    const hasCustomOrExplicitHeight =
      !isBelowArticle &&
      (hasExplicitDisplayRef.current ||
        currentDisplay.containerHeightPx !== DEFAULT_ADS_DISPLAY_SETTINGS.containerHeightPx);
    const maxInnerHeight = Math.max(
      40,
      currentDisplay.containerHeightPx - currentDisplay.paddingPx * 2 - 28
    );

    const widthScale = targetWidth > availableWidth + 1 ? availableWidth / targetWidth : 1;
    const heightScale =
      hasCustomOrExplicitHeight && targetHeight > maxInnerHeight + 2
        ? maxInnerHeight / targetHeight
        : 1;
    const scale = Math.max(0.25, Math.min(widthScale, heightScale));

    if (scale < 0.999) {
      const baseWidth = Math.max(targetWidth, container.scrollWidth, availableWidth);
      const measuredHeight = Math.max(
        targetHeight,
        container.scrollHeight,
        container.offsetHeight,
        50
      );
      container.style.width = `${baseWidth}px`;
      container.style.transformOrigin = 'top left';
      container.style.transform = `scale(${scale})`;
      container.style.margin = '0';
      const scaledWidth = Math.ceil(baseWidth * scale);
      if (scaledWidth < availableWidth) {
        outer.style.width = `${scaledWidth}px`;
        outer.style.marginLeft = 'auto';
        outer.style.marginRight = 'auto';
      }
      outer.style.height = `${Math.ceil(measuredHeight * scale)}px`;
    }
  }, [isBelowArticle]);

  // Handle script / code execution inside the real document DOM safely (called unconditionally before returns)
  useEffect(() => {
    const isAdminRoute =
      typeof window !== 'undefined' &&
      window.location.pathname.toLowerCase().startsWith('/admin');
    const canExecuteThirdPartyAds = shouldExecuteThirdPartyAdScripts();
    const deviceScope =
      typeof window !== 'undefined' && window.innerWidth < 768 ? 'mobile' : 'desktop';
    const currentDeviceAllowed =
      deviceScope === 'mobile' ? mobileAllowed : desktopAllowed;

    const isBannerReady = Boolean(
      adsSettings.masterEnabled &&
        slotConfig &&
        slotConfig.enabled &&
        resolvedFormat === 'banner' &&
        isSafeAdAssetOrClickUrl(slotConfig.imageUrl) &&
        (!isBelowArticle || !isPlaceholderAdImageUrl(slotConfig.imageUrl))
    );
    const isDirectLinkReady = Boolean(
      adsSettings.masterEnabled &&
        slotConfig &&
        slotConfig.enabled &&
        resolvedFormat === 'direct_link' &&
        (isBelowHeader
          ? isBelowHeaderAdRenderable(slotConfig)
          : isBelowArticleAdRenderable(slotConfig))
    );
    const isCodeReady = Boolean(
      adsSettings.masterEnabled &&
        slotConfig &&
        slotConfig.enabled &&
        resolvedFormat === 'code' &&
        !extractBareSafeDirectLinkUrl(rawCode) &&
        ((!isBelowArticle && !isBelowHeader) ||
          !INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(rawCode)) &&
        hasRenderableAdCode(rawCode)
    );

    const reportSlotTelemetry = (
      update: Omit<
        Parameters<typeof reportAdRuntimeState>[1],
        'zoneId' | 'scriptUrl' | 'deviceScope' | 'format'
      > & { scriptCount?: number }
    ) => {
      const targetPlacement = isBelowArticle
        ? 'below_article'
        : isBelowHeader
        ? 'below_header'
        : null;
      if (!targetPlacement) return;
      reportAdRuntimeState(targetPlacement, {
        ...update,
        zoneId: slotConfig?.zoneId || undefined,
        scriptUrl: slotConfig?.scriptUrl || undefined,
        deviceScope,
        format: resolvedFormat
      });
    };

    const placementDisplayLabel = isBelowHeader
      ? 'Header Banner'
      : 'Below-Article Banner';
    const placementAreaPhrase = isBelowHeader
      ? 'below website header'
      : 'below article content';

    if (isAdminRoute) {
      appliedCodeSignatureRef.current = '';
      if (codeContainerRef.current) codeContainerRef.current.innerHTML = '';
      if (outerWrapperRef.current) outerWrapperRef.current.style.height = '';
      reportSlotTelemetry({
        scriptStatus: 'suppressed_admin',
        adRequestMade: false,
        domFilled: false,
        scriptCount: 0,
        detail: 'Paused inside /admin management dashboard.'
      });
      return;
    }

    if (!isAdsResolved || !isSupportedPlacement) {
      return;
    }

    if (!adsSettings.masterEnabled) {
      appliedCodeSignatureRef.current = '';
      if (codeContainerRef.current) codeContainerRef.current.innerHTML = '';
      if (outerWrapperRef.current) outerWrapperRef.current.style.height = '';
      reportSlotTelemetry({
        scriptStatus: 'master_off',
        adRequestMade: false,
        domFilled: false,
        scriptCount: 0,
        detail: 'Paused because Master Ads Switch is turned OFF.'
      });
      return;
    }

    if (!slotConfig || !slotConfig.enabled) {
      appliedCodeSignatureRef.current = '';
      if (codeContainerRef.current) codeContainerRef.current.innerHTML = '';
      if (outerWrapperRef.current) outerWrapperRef.current.style.height = '';
      reportSlotTelemetry({
        scriptStatus: 'disabled',
        adRequestMade: false,
        domFilled: false,
        scriptCount: 0,
        detail: `${placementDisplayLabel} is disabled in Ads Manager.`
      });
      return;
    }

    if (!currentDeviceAllowed) {
      appliedCodeSignatureRef.current = '';
      if (codeContainerRef.current) codeContainerRef.current.innerHTML = '';
      if (outerWrapperRef.current) outerWrapperRef.current.style.height = '';
      reportSlotTelemetry({
        scriptStatus: 'suppressed_device',
        adRequestMade: false,
        domFilled: false,
        scriptCount: 0,
        detail:
          deviceScope === 'mobile'
            ? 'Hidden on Mobile viewports per Admin device settings.'
            : 'Hidden on Desktop viewports per Admin device settings.'
      });
      return;
    }

    if (isDirectLinkReady) {
      appliedCodeSignatureRef.current = '';
      if (codeContainerRef.current) codeContainerRef.current.innerHTML = '';
      if (outerWrapperRef.current) outerWrapperRef.current.style.height = '';
      setAdFillState('filled');
      const hasCardThumbnailRequest = Boolean(
        directCard?.thumbnailUrl &&
          !isPlaceholderAdImageUrl(directCard.thumbnailUrl) &&
          isSafeAdAssetOrClickUrl(directCard.thumbnailUrl)
      );
      reportSlotTelemetry({
        scriptStatus: 'card_rendered',
        adRequestMade: hasCardThumbnailRequest,
        domFilled: true,
        scriptCount: 0,
        detail: `Direct Link Sponsored Card rendered ${placementAreaPhrase}.`
      });
      return;
    }

    if (isBannerReady) {
      appliedCodeSignatureRef.current = '';
      if (codeContainerRef.current) codeContainerRef.current.innerHTML = '';
      if (outerWrapperRef.current) outerWrapperRef.current.style.height = '';
      setAdFillState('filled');
      reportSlotTelemetry({
        scriptStatus: 'card_rendered',
        adRequestMade: true,
        domFilled: true,
        scriptCount: 0,
        detail: `Sponsor Image Banner rendered ${placementAreaPhrase}.`
      });
      return;
    }

    if (resolvedFormat === 'code' && isCodeReady && !canExecuteThirdPartyAds) {
      appliedCodeSignatureRef.current = '';
      if (codeContainerRef.current) codeContainerRef.current.innerHTML = '';
      if (outerWrapperRef.current) outerWrapperRef.current.style.height = '';
      reportSlotTelemetry({
        scriptStatus: 'suppressed_preview',
        adRequestMade: false,
        domFilled: false,
        scriptCount: 0,
        detail: 'External banner script is paused on preview/localhost hosts (active on isezerano.online).'
      });
      return;
    }

    const isCodeSlotActive = Boolean(isCodeReady && canExecuteThirdPartyAds);
    if (!isCodeSlotActive || !codeContainerRef.current) {
      setAdFillState('pending');
      appliedCodeSignatureRef.current = '';
      if (codeContainerRef.current) codeContainerRef.current.innerHTML = '';
      if (outerWrapperRef.current) outerWrapperRef.current.style.height = '';
      reportSlotTelemetry({
        scriptStatus: 'idle',
        adRequestMade: false,
        domFilled: false,
        scriptCount: 0,
        detail: `${placementDisplayLabel} is enabled, but missing valid ad code, script URL, or image.`
      });
      return;
    }

    setAdFillState('pending');
    installIntrusivePopunderDomGuard();

    const container = codeContainerRef.current;
    const outer = outerWrapperRef.current;
    const nextSignature = `${placement}::${articleKey}::${rawCode}`;
    let cancelled = false;
    let latestScriptStatus: 'loading' | 'loaded' | 'error' = 'loading';
    let latestAdRequestMade = false;

    const pushCodeTelemetry = (forceFill?: boolean) => {
      if ((!isBelowArticle && !isBelowHeader) || cancelled) return;
      const domHasCreative = forceFill ?? hasVisibleAdContent(container);
      const scriptCount = container.querySelectorAll('script').length;
      const detail =
        latestScriptStatus === 'error'
          ? 'Banner script failed to load (blocked by browser/adblocker or network error).'
          : domHasCreative
          ? `Banner script loaded and creative markup rendered ${placementAreaPhrase}.`
          : latestScriptStatus === 'loaded'
          ? 'Ad script loaded and request attempted; awaiting visible creative from ad network.'
          : latestAdRequestMade
          ? 'Loading banner ad script and requesting creative...'
          : 'HTML banner markup injected.';
      reportSlotTelemetry({
        scriptStatus: latestScriptStatus,
        adRequestMade: latestAdRequestMade,
        domFilled: domHasCreative,
        scriptCount,
        detail
      });
    };

    if (appliedCodeSignatureRef.current !== nextSignature || container.childNodes.length === 0) {
      appliedCodeSignatureRef.current = nextSignature;
      container.innerHTML = '';
      if (outer) {
        outer.style.height = '';
      }

      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = rawCode;

      const { scriptTargets, hasStaticMarkup } = extractNestedScriptsAndSanitizeDom(tempDiv);

      while (tempDiv.firstChild) {
        container.appendChild(tempDiv.firstChild);
      }

      const hasExternalScripts = scriptTargets.some(({ oldScript }) =>
        Boolean(oldScript.getAttribute('src')?.trim())
      );
      latestAdRequestMade =
        hasExternalScripts || Boolean(container.querySelector('iframe'));

      const initialDomVisible = hasStaticMarkup && hasVisibleAdContent(container);
      if (initialDomVisible) {
        setAdFillState('filled');
      }

      const externalScriptHooks = {
        onExternalLoad: () => {
          if (cancelled) return;
          latestScriptStatus = 'loaded';
          latestAdRequestMade = true;
          syncResponsiveEmbedLayout();
          const filledNow = hasVisibleAdContent(container);
          if (filledNow) {
            setAdFillState('filled');
          }
          pushCodeTelemetry(filledNow);
        },
        onExternalError: () => {
          if (cancelled) return;
          latestScriptStatus = 'error';
          latestAdRequestMade = true;
          const filledNow = hasVisibleAdContent(container);
          if (!filledNow) {
            setAdFillState('empty');
          }
          pushCodeTelemetry(filledNow);
        }
      };

      if (scriptTargets.length > 0) {
        latestScriptStatus = hasExternalScripts ? 'loading' : 'loaded';
        pushCodeTelemetry(initialDomVisible);

        if (needsSerializedAdExecution(rawCode)) {
          enqueueAdSlotExecution(async () => {
            if (cancelled || !container.isConnected) return;

            const originalWrite = document.write.bind(document);
            const originalWriteln = document.writeln.bind(document);
            const pendingWrittenScripts: Promise<void>[] = [];
            let writeBuffer = '';

            const flushWriteBuffer = (force = false) => {
              if (!writeBuffer) return;
              const openScripts = (writeBuffer.match(/<script\b/gi) || []).length;
              const closeScripts = (writeBuffer.match(/<\/script>/gi) || []).length;
              if (!force && openScripts > closeScripts) {
                return;
              }
              const htmlToInsert = writeBuffer;
              writeBuffer = '';
              appendWrittenHtmlFragment(
                htmlToInsert,
                container,
                () => cancelled,
                pendingWrittenScripts,
                externalScriptHooks
              );
              syncResponsiveEmbedLayout();
            };

            document.write = (...args: string[]) => {
              if (cancelled || !container.isConnected) return;
              writeBuffer += args.join('');
              flushWriteBuffer(false);
            };

            document.writeln = (...args: string[]) => {
              if (cancelled || !container.isConnected) return;
              writeBuffer += `${args.join('')}\n`;
              flushWriteBuffer(false);
            };

            try {
              for (const { oldScript, placeholder } of scriptTargets) {
                if (cancelled || !container.isConnected) break;

                const newScript = buildExecutableScriptElement(oldScript, externalScriptHooks);
                if (!newScript) {
                  placeholder?.remove();
                  continue;
                }

                const src = oldScript.getAttribute('src')?.trim() || '';
                const attachTarget = placeholder?.parentNode ? placeholder.parentNode : container;

                if (src) {
                  await new Promise<void>((resolve) => {
                    let settled = false;
                    const finish = () => {
                      if (settled) return;
                      settled = true;
                      window.clearTimeout(timeoutId);
                      resolve();
                    };
                    const timeoutId = window.setTimeout(finish, AD_EXECUTION_TIMEOUT_MS);
                    newScript.addEventListener('load', finish, { once: true });
                    newScript.addEventListener('error', finish, { once: true });
                    if (placeholder?.parentNode) {
                      placeholder.parentNode.replaceChild(newScript, placeholder);
                    } else {
                      attachTarget.appendChild(newScript);
                    }
                  });
                } else if (placeholder?.parentNode) {
                  placeholder.parentNode.replaceChild(newScript, placeholder);
                } else {
                  attachTarget.appendChild(newScript);
                }
              }

              // Wait for any nested <script src="..."> tags injected via document.write
              while (pendingWrittenScripts.length > 0 && !cancelled) {
                const batch = pendingWrittenScripts.splice(0, pendingWrittenScripts.length);
                await Promise.all(batch);
              }
              flushWriteBuffer(true);
            } finally {
              document.write = originalWrite;
              document.writeln = originalWriteln;
              if (!cancelled) {
                syncResponsiveEmbedLayout();
                const filledNow = hasVisibleAdContent(container);
                if (filledNow) {
                  setAdFillState('filled');
                }
                pushCodeTelemetry(filledNow);
              }
            }
          });
        } else {
          // Async container tags inject once at exact DOM location without blocking other slots
          scriptTargets.forEach(({ oldScript, placeholder }) => {
            if (cancelled || !container.isConnected) return;
            const newScript = buildExecutableScriptElement(oldScript, externalScriptHooks);
            if (!newScript) {
              placeholder?.remove();
              return;
            }
            if (placeholder?.parentNode) {
              placeholder.parentNode.replaceChild(newScript, placeholder);
            } else {
              container.appendChild(newScript);
            }
          });
        }
      } else {
        if (!hasStaticMarkup) {
          setAdFillState('empty');
        }
        pushCodeTelemetry(initialDomVisible);
      }
    }

    const evaluateSlotContent = () => {
      if (cancelled || !container) return;
      syncResponsiveEmbedLayout();
      if (hasVisibleAdContent(container)) {
        setAdFillState('filled');
        pushCodeTelemetry(true);
      }
    };

    let mutationObserver: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined') {
      mutationObserver = new MutationObserver(evaluateSlotContent);
      mutationObserver.observe(container, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['width', 'height', 'style']
      });
    }

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(evaluateSlotContent);
      resizeObserver.observe(container);
    }

    container.addEventListener('load', evaluateSlotContent, true);
    window.addEventListener('resize', syncResponsiveEmbedLayout);
    const hasRaf = typeof window.requestAnimationFrame === 'function';
    const rafId = hasRaf
      ? window.requestAnimationFrame(evaluateSlotContent)
      : window.setTimeout(evaluateSlotContent, 0);
    const lateTimers = [150, 600, 1500, AD_EMPTY_SETTLE_DELAY_MS].map((delay) =>
      window.setTimeout(() => {
        if (cancelled) return;
        syncResponsiveEmbedLayout();
        if (hasVisibleAdContent(container)) {
          setAdFillState('filled');
          pushCodeTelemetry(true);
        } else if (delay === AD_EMPTY_SETTLE_DELAY_MS) {
          setAdFillState('empty');
          pushCodeTelemetry(false);
        }
      }, delay)
    );

    return () => {
      cancelled = true;
      container.removeEventListener('load', evaluateSlotContent, true);
      mutationObserver?.disconnect();
      resizeObserver?.disconnect();
      window.removeEventListener('resize', syncResponsiveEmbedLayout);
      if (hasRaf) {
        window.cancelAnimationFrame(rafId);
      } else {
        window.clearTimeout(rafId);
      }
      lateTimers.forEach((timerId) => window.clearTimeout(timerId));
      appliedCodeSignatureRef.current = '';
      container.innerHTML = '';
      container.style.width = '';
      container.style.transform = '';
      container.style.transformOrigin = '';
      if (outer) {
        outer.style.height = '';
      }
    };
  }, [
    placement,
    articleKey,
    isAdsResolved,
    isSupportedPlacement,
    isBelowArticle,
    adsSettings.masterEnabled,
    slotConfig?.enabled,
    resolvedFormat,
    rawCode,
    slotConfig?.imageUrl,
    directCard?.directLinkUrl,
    directCard?.headline,
    directCard?.ctaText,
    mobileAllowed,
    desktopAllowed,
    isMobileViewport,
    syncResponsiveEmbedLayout
  ]);

  // Re-sync code embed scaling whenever admin changes width, maxWidth, height, or spacing settings
  useEffect(() => {
    if (typeof window.requestAnimationFrame === 'function') {
      const rafId = window.requestAnimationFrame(syncResponsiveEmbedLayout);
      return () => window.cancelAnimationFrame(rafId);
    }
    const timerId = window.setTimeout(syncResponsiveEmbedLayout, 0);
    return () => window.clearTimeout(timerId);
  }, [
    adsSettings.displaySettings?.containerWidthPercent,
    adsSettings.displaySettings?.maxWidthPx,
    adsSettings.displaySettings?.containerHeightPx,
    adsSettings.displaySettings?.marginX,
    adsSettings.displaySettings?.paddingPx,
    syncResponsiveEmbedLayout
  ]);

  const isAdminRoute =
    typeof window !== 'undefined' &&
    window.location.pathname.toLowerCase().startsWith('/admin');

  // Resolve ads settings cleanly before rendering; collapse empty placeholders or /admin routes
  if (isAdminRoute || !isSupportedPlacement || !isAdsResolved) {
    return null;
  }

  // Master disabled or slot disabled or hidden on current device: render nothing
  if (!adsSettings.masterEnabled || !slotConfig || !slotConfig.enabled || !deviceAllowed) {
    return null;
  }

  const hasCustomBanner =
    resolvedFormat === 'banner' &&
    isSafeAdAssetOrClickUrl(slotConfig.imageUrl) &&
    (!isBelowArticle || !isPlaceholderAdImageUrl(slotConfig.imageUrl));
  const hasDirectLinkCard =
    resolvedFormat === 'direct_link' &&
    (isBelowHeader
      ? isBelowHeaderAdRenderable(slotConfig)
      : isBelowArticleAdRenderable(slotConfig)) &&
    Boolean(directCard);
  const hasCustomCode =
    shouldExecuteThirdPartyAdScripts() &&
    resolvedFormat === 'code' &&
    !extractBareSafeDirectLinkUrl(rawCode) &&
    ((!isBelowArticle && !isBelowHeader) ||
      !INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(rawCode)) &&
    hasRenderableAdCode(rawCode);

  // Never render an empty bordered ad container if neither custom banner nor valid card/code is populated
  if (!hasCustomBanner && !hasDirectLinkCard && !hasCustomCode) {
    return null;
  }

  const deviceVisibilityClass =
    desktopAllowed && mobileAllowed
      ? 'block'
      : desktopAllowed
      ? 'hidden md:block'
      : 'block md:hidden';

  const safeBannerLink = isSafeAdAssetOrClickUrl(slotConfig.linkUrl)
    ? slotConfig.linkUrl!.trim()
    : '';
  const placementLabel = 'Sponsored Content';
  const display = normalizeAdsDisplaySettings(adsSettings.displaySettings);
  const hasExplicitDisplay = Boolean(adsSettings.displaySettings);
  const hasCustomHeight =
    !isBelowArticle &&
    (!isBelowHeader || resolvedFormat !== 'code' || adFillState === 'filled') &&
    (hasExplicitDisplay ||
      display.containerHeightPx !== DEFAULT_ADS_DISPLAY_SETTINGS.containerHeightPx);
  const contentMaxHeightPx = Math.max(
    40,
    display.containerHeightPx - display.paddingPx * 2 - 28
  );

  // Direct Link Sponsored Card rendering (used by below_article when configured in Direct Link mode)
  if (hasDirectLinkCard && directCard) {
    const cardDisclosure = sanitizeAdConfigText(
      directCard.disclosureLabel || slotConfig.label,
      'Sponsored',
      40
    );
    const providerName = getProviderDisplayName(
      slotConfig.provider || 'monetag',
      slotConfig.providerLabel
    );
    const hasThumbnail =
      Boolean(directCard.thumbnailUrl) &&
      !thumbFailed &&
      !isPlaceholderAdImageUrl(directCard.thumbnailUrl) &&
      isSafeAdAssetOrClickUrl(directCard.thumbnailUrl);

    return (
      <aside
        aria-label={`${cardDisclosure} (${placement})`}
        data-testid={`ad-slot-card-${placement}`}
        data-ad-placement={placement}
        data-ad-format="direct_link"
        data-ad-provider={slotConfig.provider || 'monetag'}
        data-ad-fill="filled"
        className={`w-full max-w-full min-w-0 transition-all relative z-0 ${deviceVisibilityClass} ${className}`}
      >
        <div className="theme-card w-full max-w-full min-w-0 border p-3.5 sm:p-4 shadow-2xs overflow-hidden">
          <div
            className="flex items-center justify-between gap-2 pb-2 mb-3 border-b text-[10px] font-semibold uppercase tracking-wider"
            style={{ borderColor: 'var(--app-border-color)', color: 'var(--app-muted-text)' }}
          >
            <span className="flex items-center gap-1.5 min-w-0">
              <Sparkles className="w-3 h-3 text-amber-500 shrink-0" aria-hidden="true" />
              <span className="truncate">{cardDisclosure}</span>
            </span>
            <span
              className="text-[9px] px-1.5 py-0.5 rounded font-mono shrink-0 border"
              style={{
                backgroundColor: 'var(--app-body-bg)',
                borderColor: 'var(--app-border-color)',
                color: 'var(--app-muted-text)'
              }}
              title={providerName}
            >
              SPONSORED
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0 flex-1">
              {hasThumbnail ? (
                <a
                  href={directCard.directLinkUrl}
                  target="_blank"
                  rel="noopener noreferrer sponsored"
                  className="block w-full sm:w-28 h-36 sm:h-20 rounded-xl overflow-hidden border shrink-0"
                  style={{
                    backgroundColor: 'var(--app-body-bg)',
                    borderColor: 'var(--app-border-color)'
                  }}
                >
                  <img
                    src={directCard.thumbnailUrl}
                    alt={directCard.headline}
                    loading="lazy"
                    onError={() => setThumbFailed(true)}
                    className="w-full h-full object-cover"
                  />
                </a>
              ) : (
                <div
                  aria-hidden="true"
                  className="hidden sm:flex w-12 h-12 rounded-xl border items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--app-primary-soft)',
                    borderColor: 'var(--app-border-color)',
                    color: 'var(--app-primary)'
                  }}
                >
                  <Sparkles className="w-5 h-5" />
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-1">
                <a
                  href={directCard.directLinkUrl}
                  target="_blank"
                  rel="noopener noreferrer sponsored"
                  className="block text-sm sm:text-[15px] font-bold leading-snug break-words hover:opacity-80 transition-opacity"
                  style={{ color: 'var(--app-heading-primary)' }}
                >
                  {directCard.headline}
                </a>
                {directCard.description && (
                  <p
                    className="text-xs leading-relaxed line-clamp-2 break-words m-0"
                    style={{ color: 'var(--app-muted-text)' }}
                  >
                    {directCard.description}
                  </p>
                )}
              </div>
            </div>

            <div className="shrink-0 w-full sm:w-auto">
              <a
                href={directCard.directLinkUrl}
                target="_blank"
                rel="noopener noreferrer sponsored"
                data-testid={`ad-slot-${placement}-cta`}
                className="theme-btn-primary inline-flex w-full sm:w-auto items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-extrabold whitespace-nowrap shadow-2xs hover:opacity-90 transition-opacity"
              >
                <span>{directCard.ctaText}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </aside>
    );
  }

  const collapseEmptySlot =
    (isBelowArticle || isBelowHeader || isAboveFooter) &&
    adFillState === 'empty';

  return (
    <div
      className={
        isBelowArticle
          ? `w-full max-w-full min-w-0 transition-all relative z-0 ${deviceVisibilityClass} ${
              collapseEmptySlot ? 'hidden' : ''
            } ${className}`
          : `w-full max-w-full min-w-0 px-0 min-[360px]:px-2 sm:px-6 lg:px-8 transition-all relative z-0 ${deviceVisibilityClass} ${
              collapseEmptySlot ? 'hidden' : ''
            } ${className}`
      }
      data-ad-placement={placement}
      data-ad-format={resolvedFormat}
      data-ad-provider={slotConfig.provider || 'monetag'}
      data-ad-fill={hasCustomBanner ? 'filled' : adFillState}
      style={
        isBelowArticle
          ? undefined
          : {
              marginTop: `${display.marginY}px`,
              marginBottom: `${display.marginY}px`
            }
      }
    >
      <div
        data-testid={`ad-slot-sized-${placement}`}
        className="mx-auto max-w-full min-w-0 transition-all"
        style={
          isBelowArticle
            ? { width: '100%' }
            : {
                width: `${display.containerWidthPercent}%`,
                maxWidth: `${display.maxWidthPx}px`,
                paddingLeft: display.marginX > 0 ? `clamp(0px, ${display.marginX}px, 12vw)` : undefined,
                paddingRight: display.marginX > 0 ? `clamp(0px, ${display.marginX}px, 12vw)` : undefined
              }
        }
      >
        <div
          data-testid={`ad-slot-card-${placement}`}
          className={
            isBelowArticle
              ? 'theme-card w-full border rounded-2xl p-3 sm:p-4 shadow-2xs overflow-hidden relative flex flex-col'
              : 'w-full bg-slate-50/80 border-y min-[360px]:border border-slate-200/90 rounded-none min-[360px]:rounded-2xl shadow-2xs overflow-hidden relative flex flex-col'
          }
          style={
            isBelowArticle
              ? undefined
              : {
                  padding: `${display.paddingPx}px`,
                  minHeight: hasCustomHeight ? `${display.containerHeightPx}px` : undefined
                }
          }
        >
          {/* Subtle Ad Disclosure Header */}
          <div
            className={
              isBelowArticle
                ? 'shrink-0 flex items-center justify-between pb-1.5 mb-2 border-b text-[10px] font-semibold uppercase tracking-wider'
                : 'shrink-0 flex items-center justify-between px-2.5 min-[360px]:px-0 pb-1.5 mb-1.5 border-b border-slate-200/60 text-[10px] text-slate-500 font-semibold uppercase tracking-wider'
            }
            style={
              isBelowArticle
                ? { borderColor: 'var(--app-border-color)', color: 'var(--app-muted-text)' }
                : undefined
            }
          >
            <span className="flex items-center space-x-1">
              <Sparkles className="w-3 h-3 text-amber-500" />
              <span>{slotConfig.label || placementLabel}</span>
            </span>
            <span
              className={
                isBelowArticle
                  ? 'text-[9px] px-1.5 py-0.5 rounded font-mono border'
                  : 'text-[9px] bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded font-mono'
              }
              style={
                isBelowArticle
                  ? {
                      backgroundColor: 'var(--app-body-bg)',
                      borderColor: 'var(--app-border-color)',
                      color: 'var(--app-muted-text)'
                    }
                  : undefined
              }
            >
              AD
            </span>
          </div>

          {/* Ad Format 1: Banner Image with Link */}
          {resolvedFormat === 'banner' && hasCustomBanner && (
            <div className="flex-1 flex justify-center items-center w-full min-w-0 px-2.5 min-[360px]:px-0">
              {safeBannerLink ? (
                <a
                  href={safeBannerLink}
                  target="_blank"
                  rel="noopener noreferrer sponsored"
                  className="inline-flex items-center justify-center max-w-full group relative overflow-hidden rounded-xl transition-transform hover:scale-[1.005]"
                  style={{ maxHeight: isBelowArticle ? '280px' : `${contentMaxHeightPx}px` }}
                >
                  <img
                    src={slotConfig.imageUrl}
                    alt={slotConfig.altText || 'Sponsor Banner'}
                    className="w-auto max-w-full h-auto object-contain mx-auto rounded-xl"
                    style={{ maxHeight: isBelowArticle ? '280px' : `${contentMaxHeightPx}px` }}
                    loading="lazy"
                    onLoad={() => {
                      if (isBelowArticle || isBelowHeader) {
                        setAdFillState('filled');
                        reportAdRuntimeState(isBelowHeader ? 'below_header' : 'below_article', {
                          scriptStatus: 'card_rendered',
                          adRequestMade: true,
                          domFilled: true,
                          scriptCount: 0,
                          deviceScope: isMobileViewport ? 'mobile' : 'desktop',
                          format: 'banner',
                          detail: `Sponsor Banner image loaded and displayed ${
                            isBelowHeader ? 'below website header' : 'below article content'
                          }.`
                        });
                      }
                    }}
                    onError={() => {
                      if (isBelowArticle || isBelowHeader) {
                        setAdFillState('empty');
                        reportAdRuntimeState(isBelowHeader ? 'below_header' : 'below_article', {
                          scriptStatus: 'error',
                          adRequestMade: true,
                          domFilled: false,
                          scriptCount: 0,
                          deviceScope: isMobileViewport ? 'mobile' : 'desktop',
                          format: 'banner',
                          detail: 'Banner image failed to load (broken image URL or blocked host).'
                        });
                      }
                    }}
                  />
                  <div className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity bg-black/70 text-white text-[10px] px-2 py-0.5 rounded flex items-center space-x-1">
                    <span>Visit Sponsor</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </div>
                </a>
              ) : (
                <img
                  src={slotConfig.imageUrl}
                  alt={slotConfig.altText || 'Sponsor Banner'}
                  className="w-auto max-w-full h-auto object-contain mx-auto rounded-xl"
                  style={{ maxHeight: isBelowArticle ? '280px' : `${contentMaxHeightPx}px` }}
                  loading="lazy"
                  onLoad={() => {
                    if (isBelowArticle || isBelowHeader) {
                      setAdFillState('filled');
                      reportAdRuntimeState(isBelowHeader ? 'below_header' : 'below_article', {
                        scriptStatus: 'card_rendered',
                        adRequestMade: true,
                        domFilled: true,
                        scriptCount: 0,
                        deviceScope: isMobileViewport ? 'mobile' : 'desktop',
                        format: 'banner',
                        detail: `Sponsor Banner image loaded and displayed ${
                          isBelowHeader ? 'below website header' : 'below article content'
                        }.`
                      });
                    }
                  }}
                  onError={() => {
                    if (isBelowArticle || isBelowHeader) {
                      setAdFillState('empty');
                      reportAdRuntimeState(isBelowHeader ? 'below_header' : 'below_article', {
                        scriptStatus: 'error',
                        adRequestMade: true,
                        domFilled: false,
                        scriptCount: 0,
                        deviceScope: isMobileViewport ? 'mobile' : 'desktop',
                        format: 'banner',
                        detail: 'Banner image failed to load (broken image URL or blocked host).'
                      });
                    }
                  }}
                />
              )}
            </div>
          )}

          {/* Ad Format 2: Custom Script / Embed Code */}
          {resolvedFormat === 'code' && (
            <div className="flex-1 flex items-center justify-center w-full min-w-0">
              <div
                ref={outerWrapperRef}
                className={`ad-slot-wrapper w-full min-w-0 overflow-hidden ${
                  isBelowHeader && adFillState !== 'filled' ? 'min-h-0' : 'min-h-[50px]'
                }`}
              >
                <div
                  ref={codeContainerRef}
                  className={`ad-slot-content block w-full min-w-0 text-xs text-slate-700 text-center ${
                    isBelowHeader && adFillState !== 'filled' ? 'min-h-0' : 'min-h-[50px]'
                  }`}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
