import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, Sparkles } from 'lucide-react';
import {
  InArticleAdSlotConfig,
  InArticleAdSlotKey
} from '../types/platform';
import {
  analyzeAdCodeSnippet,
  getProviderDisplayName,
  installIntrusivePopunderDomGuard,
  isInArticleSlotRenderable,
  isInPagePushScriptElement,
  isIntrusivePopunderElement,
  isPlaceholderAdImageUrl,
  isSafeAdAssetOrClickUrl,
  isSafeAdScriptUrl,
  normalizeInArticleAdSlotConfig,
  releaseOverlayScriptKey,
  reportAdRuntimeState,
  sanitizeAdCodePayload,
  sanitizeAdConfigText,
  sanitizeStaticAdElement,
  shouldExecuteThirdPartyAdScripts,
  shouldSkipDuplicateOverlayScript
} from '../utils/inArticleAdUtils';

interface InArticleAdSlotProps {
  slotId: InArticleAdSlotKey;
  slotConfig: InArticleAdSlotConfig;
  articleId: string;
  className?: string;
}

const AD_SCRIPT_TIMEOUT_MS = 12000;
const EMPTY_SETTLE_DELAY_MS = 3200;

let inArticleExecutionQueue: Promise<void> = Promise.resolve();

function enqueueInArticleExecution(task: () => Promise<void>): void {
  inArticleExecutionQueue = inArticleExecutionQueue
    .catch(() => undefined)
    .then(async () => {
      try {
        await task();
      } catch {
        // Keep serialized queue healthy if an external script throws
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
  if (isIntrusivePopunderElement(oldScript) || isInPagePushScriptElement(oldScript)) {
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
  let hasStaticMarkup = false;

  // Remove any <meta> tags (those belong in <head> via GlobalAdScripts)
  for (const meta of Array.from(root.querySelectorAll('meta'))) {
    meta.remove();
  }

  // Replace nested or top-level <script> nodes with comment anchors so they execute in exact DOM order
  for (const oldScript of Array.from(root.querySelectorAll('script'))) {
    const parent = oldScript.parentNode;
    if (parent) {
      const marker = document.createComment('isezerano-ad-script');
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
        const timerId = window.setTimeout(finish, AD_SCRIPT_TIMEOUT_MS);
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
  const visibleDivs = container.querySelectorAll('div, span, p, section');
  for (const el of Array.from(visibleDivs)) {
    if (el.nodeType !== 1) continue;
    const htmlEl = el as HTMLElement;
    if (isHiddenAdNode(htmlEl)) continue;
    if (htmlEl.offsetHeight > 8 || getVisibleTextLength(htmlEl) > 0) {
      return true;
    }
  }
  return getVisibleTextLength(container) > 0;
}

export const InArticleAdSlot: React.FC<InArticleAdSlotProps> = ({
  slotId,
  slotConfig,
  articleId,
  className = ''
}) => {
  const outerWrapperRef = useRef<HTMLDivElement>(null);
  const codeContainerRef = useRef<HTMLDivElement>(null);
  const appliedSignatureRef = useRef<string>('');
  const [adFillState, setAdFillState] = useState<'pending' | 'filled' | 'empty'>('pending');
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 768;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      setIsMobileViewport(window.innerWidth < 768);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const normalizedSlot = normalizeInArticleAdSlotConfig(slotId, slotConfig);
  const isDirectLinkMode = normalizedSlot.adFormat === 'direct_link';
  const directCard = normalizedSlot.directLinkCard;

  const sanitizedCode = isDirectLinkMode ? '' : sanitizeAdCodePayload(normalizedSlot.code);
  const isSlotReady = isInArticleSlotRenderable(normalizedSlot);
  const canExecuteThirdPartyAds = shouldExecuteThirdPartyAdScripts();
  const isEnabled = Boolean(
    isSlotReady &&
      (isDirectLinkMode || canExecuteThirdPartyAds) &&
      (normalizedSlot.mobileEnabled || normalizedSlot.desktopEnabled)
  );
  const [thumbFailed, setThumbFailed] = useState(false);

  useEffect(() => {
    setThumbFailed(false);
  }, [directCard?.thumbnailUrl, articleId, slotId]);

  const syncResponsiveEmbedLayout = useCallback(() => {
    const outer = outerWrapperRef.current;
    const container = codeContainerRef.current;
    if (!outer || !container) return;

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

    if (container.scrollWidth > availableWidth + 2 && container.scrollWidth > targetWidth) {
      targetWidth = container.scrollWidth;
      targetHeight = Math.max(targetHeight, container.scrollHeight);
    }

    if (targetWidth > availableWidth + 1) {
      const baseWidth = Math.max(targetWidth, container.scrollWidth, availableWidth);
      const measuredHeight = Math.max(
        targetHeight,
        container.scrollHeight,
        container.offsetHeight,
        60
      );
      const scale = Math.max(0.28, availableWidth / baseWidth);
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
  }, []);

  useEffect(() => {
    const placementKey = `inArticle_${slotId}` as const;
    const isAdminRoute =
      typeof window !== 'undefined' &&
      window.location.pathname.toLowerCase().startsWith('/admin');

    setAdFillState('pending');
    const container = codeContainerRef.current;
    const outer = outerWrapperRef.current;

    if (isAdminRoute) {
      appliedSignatureRef.current = '';
      if (container) container.innerHTML = '';
      if (outer) outer.style.height = '';
      return;
    }

    if (!isSlotReady) {
      appliedSignatureRef.current = '';
      if (container) container.innerHTML = '';
      if (outer) outer.style.height = '';
      reportAdRuntimeState(placementKey, {
        scriptStatus: 'disabled',
        adRequestMade: false,
        domFilled: false,
        detail: normalizedSlot.enabled
          ? 'Slot is enabled, but incomplete configuration prevents rendering.'
          : 'Slot disabled in Ads Manager.'
      });
      return;
    }

    const viewportMobile = typeof window !== 'undefined' ? window.innerWidth < 768 : isMobileViewport;
    const deviceAllowed = viewportMobile
      ? normalizedSlot.mobileEnabled
      : normalizedSlot.desktopEnabled;

    if (!deviceAllowed) {
      appliedSignatureRef.current = '';
      if (container) container.innerHTML = '';
      if (outer) outer.style.height = '';
      reportAdRuntimeState(placementKey, {
        scriptStatus: 'suppressed_device',
        adRequestMade: false,
        domFilled: false,
        detail: viewportMobile
          ? 'Hidden on Mobile viewports per Admin device settings.'
          : 'Hidden on Desktop viewports per Admin device settings.'
      });
      return;
    }

    if (!isDirectLinkMode && !canExecuteThirdPartyAds) {
      appliedSignatureRef.current = '';
      if (container) container.innerHTML = '';
      if (outer) outer.style.height = '';
      reportAdRuntimeState(placementKey, {
        scriptStatus: 'suppressed_preview',
        adRequestMade: false,
        domFilled: false,
        detail: 'External HTML/JS ad scripts are paused on preview/localhost hosts (Direct Link Cards still preview).'
      });
      return;
    }

    if (isDirectLinkMode) {
      appliedSignatureRef.current = '';
      if (container) container.innerHTML = '';
      if (outer) outer.style.height = '';
      setAdFillState('filled');
      const hasCardThumbnailRequest = Boolean(
        directCard?.thumbnailUrl &&
          !isPlaceholderAdImageUrl(directCard.thumbnailUrl) &&
          isSafeAdAssetOrClickUrl(directCard.thumbnailUrl)
      );
      reportAdRuntimeState(placementKey, {
        scriptStatus: 'card_rendered',
        adRequestMade: hasCardThumbnailRequest,
        domFilled: true,
        detail: `Direct Link Card rendered after paragraph ${normalizedSlot.afterParagraph}.`
      });
      return;
    }

    if (!container) {
      return;
    }

    installIntrusivePopunderDomGuard();

    const nextSignature = `${articleId}::${slotId}::${sanitizedCode}`;
    let cancelled = false;
    const snippetAnalysis = analyzeAdCodeSnippet(sanitizedCode);
    let observedScriptStatus: 'loading' | 'loaded' | 'error' = 'loaded';
    let observedScriptUrl: string | undefined;

    const scriptHooks = {
      onExternalLoad: (src: string) => {
        if (cancelled) return;
        observedScriptStatus = 'loaded';
        observedScriptUrl = src;
        const filled = hasVisibleAdContent(container);
        if (filled) {
          setAdFillState('filled');
        }
        reportAdRuntimeState(placementKey, {
          scriptStatus: 'loaded',
          adRequestMade: true,
          domFilled: filled,
          scriptUrl: src,
          detail: filled
            ? 'In-article ad script loaded and container rendered content.'
            : 'In-article ad script loaded; ad fill is controlled by ad network.'
        });
      },
      onExternalError: (src: string) => {
        if (cancelled) return;
        observedScriptStatus = 'error';
        observedScriptUrl = src;
        const filled = hasVisibleAdContent(container);
        reportAdRuntimeState(placementKey, {
          scriptStatus: 'error',
          adRequestMade: true,
          domFilled: filled,
          scriptUrl: src,
          detail: 'In-article ad script failed to load (blocked by browser/adblocker or network error).'
        });
      }
    };

    if (appliedSignatureRef.current !== nextSignature || container.childNodes.length === 0) {
      appliedSignatureRef.current = nextSignature;
      container.innerHTML = '';
      if (outer) outer.style.height = '';

      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = sanitizedCode;

      const { scriptTargets, hasStaticMarkup } = extractNestedScriptsAndSanitizeDom(tempDiv);

      while (tempDiv.firstChild) {
        container.appendChild(tempDiv.firstChild);
      }

      if (hasStaticMarkup && hasVisibleAdContent(container)) {
        setAdFillState('filled');
        reportAdRuntimeState(placementKey, {
          scriptStatus: 'loaded',
          adRequestMade: true,
          domFilled: true,
          detail: 'In-article static ad markup rendered inside article.'
        });
      }

      if (scriptTargets.length > 0) {
        const hasExternalScript = scriptTargets.some(
          ({ oldScript }) => Boolean(oldScript.getAttribute('src')?.trim())
        );
        if (hasExternalScript) {
          observedScriptStatus = 'loading';
          reportAdRuntimeState(placementKey, {
            scriptStatus: 'loading',
            adRequestMade: true,
            domFilled: false,
            detail: 'Loading in-article ad script...'
          });
        }

        if (snippetAnalysis.needsSerializedQueue) {
          enqueueInArticleExecution(async () => {
            if (cancelled || !container.isConnected) return;

            const originalWrite = document.write.bind(document);
            const originalWriteln = document.writeln.bind(document);
            const pendingWrittenScripts: Promise<void>[] = [];
            let writeBuffer = '';

            const flushWriteBuffer = (force = false) => {
              if (!writeBuffer) return;
              const openScripts = (writeBuffer.match(/<script\b/gi) || []).length;
              const closeScripts = (writeBuffer.match(/<\/script>/gi) || []).length;
              if (!force && openScripts > closeScripts) return;
              const htmlToInsert = writeBuffer;
              writeBuffer = '';
              appendWrittenHtmlFragment(
                htmlToInsert,
                container,
                () => cancelled,
                pendingWrittenScripts,
                scriptHooks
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
                const newScript = buildExecutableScriptElement(oldScript, scriptHooks);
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
                    const timeoutId = window.setTimeout(finish, AD_SCRIPT_TIMEOUT_MS);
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
                const filled = hasVisibleAdContent(container);
                setAdFillState(filled ? 'filled' : 'empty');
                reportAdRuntimeState(placementKey, {
                  scriptStatus: 'loaded',
                  adRequestMade: true,
                  domFilled: filled,
                  detail: filled
                    ? 'In-article ad script executed and rendered visible content.'
                    : 'In-article ad script executed; container awaited fill.'
                });
              }
            }
          });
        } else {
          for (const { oldScript, placeholder } of scriptTargets) {
            if (cancelled || !container.isConnected) break;
            const newScript = buildExecutableScriptElement(oldScript, scriptHooks);
            if (!newScript) {
              placeholder?.remove();
              continue;
            }
            if (placeholder?.parentNode) {
              placeholder.parentNode.replaceChild(newScript, placeholder);
            } else {
              container.appendChild(newScript);
            }
          }
        }
      } else if (!hasStaticMarkup) {
        setAdFillState('empty');
      }
    }

    const evaluateContentVisibility = () => {
      if (cancelled || !container) return;
      syncResponsiveEmbedLayout();
      if (hasVisibleAdContent(container)) {
        setAdFillState('filled');
        reportAdRuntimeState(placementKey, {
          scriptStatus: observedScriptStatus,
          adRequestMade: true,
          domFilled: true,
          ...(observedScriptUrl ? { scriptUrl: observedScriptUrl } : {}),
          detail:
            observedScriptStatus === 'loaded'
              ? 'In-article ad script loaded and container rendered content.'
              : 'In-article ad container rendered visible content.'
        });
      }
    };

    let mutationObserver: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined') {
      mutationObserver = new MutationObserver(evaluateContentVisibility);
      mutationObserver.observe(container, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['width', 'height', 'style']
      });
    }

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(evaluateContentVisibility);
      resizeObserver.observe(container);
    }

    container.addEventListener('load', evaluateContentVisibility, true);
    window.addEventListener('resize', syncResponsiveEmbedLayout);

    const hasRaf = typeof window.requestAnimationFrame === 'function';
    const rafId = hasRaf
      ? window.requestAnimationFrame(evaluateContentVisibility)
      : window.setTimeout(evaluateContentVisibility, 0);
    const settleTimerId = window.setTimeout(() => {
      if (cancelled || !container) return;
      syncResponsiveEmbedLayout();
      if (!hasVisibleAdContent(container)) {
        setAdFillState('empty');
      }
    }, EMPTY_SETTLE_DELAY_MS);

    return () => {
      cancelled = true;
      container.removeEventListener('load', evaluateContentVisibility, true);
      mutationObserver?.disconnect();
      resizeObserver?.disconnect();
      window.removeEventListener('resize', syncResponsiveEmbedLayout);
      if (hasRaf) {
        window.cancelAnimationFrame(rafId);
      } else {
        window.clearTimeout(rafId);
      }
      window.clearTimeout(settleTimerId);
      appliedSignatureRef.current = '';
      container.innerHTML = '';
      container.style.width = '';
      container.style.transform = '';
      container.style.transformOrigin = '';
      if (outer) {
        outer.style.height = '';
      }
    };
  }, [
    articleId,
    slotId,
    isEnabled,
    isSlotReady,
    isMobileViewport,
    canExecuteThirdPartyAds,
    isDirectLinkMode,
    normalizedSlot.enabled,
    normalizedSlot.afterParagraph,
    sanitizedCode,
    normalizedSlot.mobileEnabled,
    normalizedSlot.desktopEnabled,
    syncResponsiveEmbedLayout
  ]);

  if (!isEnabled) {
    return null;
  }

  const deviceVisibilityClass =
    normalizedSlot.desktopEnabled && normalizedSlot.mobileEnabled
      ? 'block'
      : normalizedSlot.desktopEnabled
      ? 'hidden md:block'
      : 'block md:hidden';

  const providerName = getProviderDisplayName(normalizedSlot.provider, normalizedSlot.providerLabel);

  if (isDirectLinkMode && directCard) {
    const cardDisclosure = sanitizeAdConfigText(
      directCard.disclosureLabel || normalizedSlot.label,
      'Sponsored',
      40
    );
    const hasThumbnail =
      Boolean(directCard.thumbnailUrl) &&
      !thumbFailed &&
      !isPlaceholderAdImageUrl(directCard.thumbnailUrl) &&
      isSafeAdAssetOrClickUrl(directCard.thumbnailUrl);

    return (
      <aside
        aria-label={`${cardDisclosure} (${slotId})`}
        data-testid={`in-article-ad-${slotId}`}
        data-ad-placement={`in_article_${slotId}`}
        data-ad-format="direct_link"
        data-ad-provider={normalizedSlot.provider}
        data-after-paragraph={normalizedSlot.afterParagraph}
        data-ad-fill="filled"
        className={`no-print my-6 w-full max-w-full min-w-0 clear-both transition-all ${deviceVisibilityClass} ${className}`}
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
                  style={{ backgroundColor: 'var(--app-body-bg)', borderColor: 'var(--app-border-color)' }}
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
                  style={{ backgroundColor: 'var(--app-primary-soft)', borderColor: 'var(--app-border-color)', color: 'var(--app-primary)' }}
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
                  <p className="text-xs leading-relaxed line-clamp-2 break-words m-0" style={{ color: 'var(--app-muted-text)' }}>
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
                data-testid={`in-article-ad-${slotId}-cta`}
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

  const disclosureLabel = sanitizeAdConfigText(normalizedSlot.label, 'Advertisement', 40);

  return (
    <aside
      aria-label={`${disclosureLabel} (${slotId})`}
      data-testid={`in-article-ad-${slotId}`}
      data-ad-placement={`in_article_${slotId}`}
      data-ad-format="code"
      data-ad-provider={normalizedSlot.provider}
      data-after-paragraph={normalizedSlot.afterParagraph}
      data-ad-fill={adFillState}
      className={`no-print my-6 w-full max-w-full min-w-0 clear-both transition-all ${deviceVisibilityClass} ${className}`}
    >
      <div className="theme-card w-full max-w-full border p-3 sm:p-4 shadow-2xs overflow-hidden">
        <div
          className="flex items-center justify-between gap-2 pb-1.5 mb-2 border-b text-[10px] font-semibold uppercase tracking-wider"
          style={{ borderColor: 'var(--app-border-color)', color: 'var(--app-muted-text)' }}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <Sparkles className="w-3 h-3 text-amber-500 shrink-0" aria-hidden="true" />
            <span className="truncate">{disclosureLabel}</span>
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
            AD
          </span>
        </div>

        <div className="flex items-center justify-center w-full min-w-0">
          <div
            ref={outerWrapperRef}
            className="ad-slot-wrapper w-full min-w-0 min-h-[50px] overflow-hidden"
          >
            <div
              ref={codeContainerRef}
              className="ad-slot-content block w-full min-w-0 min-h-[50px] text-xs text-center"
              style={{ color: 'var(--app-muted-text)' }}
            />
          </div>
        </div>
      </div>
    </aside>
  );
};
