import React, {
  useEffect,
  useRef,
  useState
} from 'react';
import {
  ExternalLink,
  Sparkles
} from 'lucide-react';
import {
  AdsSettings,
  DEFAULT_LESSON_PLAN_ADS_SETTINGS,
  LessonPlanAdSlotConfig,
  LessonPlanAdSlotKey,
  DEFAULT_LESSON_PLAN_IN_PAGE_PUSH_CONFIG,
  VERIFIED_MONETAG_PRESETS
} from '../types/platform';
import {
  getAdsSettings,
  getCachedAdsSettingsSync,
  subscribeToAdsSettings
} from '../services/siteSettingsService';
import {
  clampLessonPlanAdHeight,
  getProviderDisplayName,
  installIntrusivePopunderDomGuard,
  isInPagePushScriptElement,
  isIntrusivePopunderElement,
  isLessonPlanAdSlotRenderable,
  isSafeAdAssetOrClickUrl,
  isSafeAdScriptUrl,
  isSafeDirectLinkUrl,
  normalizeLessonPlanAdSlotConfig,
  resolveLessonPlanAdSlotCode,
  sanitizeAdConfigText,
  sanitizeStaticAdElement,
  shouldExecuteThirdPartyAdScripts,
  shouldSkipDuplicateOverlayScript,
  normalizeInPagePushAdConfig,
  normalizeLessonPlanInPagePushConfig,
  releaseOverlayScriptKey,
  reportAdRuntimeState,
  setAuthorizedGlobalInPagePushConfig
} from '../utils/articleAdInjector';

interface LessonPlanAdSlotProps {
  placement: LessonPlanAdSlotKey;
  className?: string;
}

// Track executed external display scripts at module scope so re-renders or
// switching between /create and /saved never duplicate or re-initialize the same Monetag tag.
const executedLessonPlanScriptKeys = new Set<string>();

export const __resetLessonPlanAdSlotCacheForTests = (): void => {
  executedLessonPlanScriptKeys.clear();
};

const isBlockedOverlayOrPopunderScript = (scriptEl: HTMLScriptElement): boolean => {
  if (isIntrusivePopunderElement(scriptEl) || isInPagePushScriptElement(scriptEl)) {
    return true;
  }
  const src = scriptEl.getAttribute('src')?.trim() || '';
  const zone = (scriptEl.getAttribute('data-zone') || scriptEl.getAttribute('zone') || '').trim();
  const body = scriptEl.textContent || '';
  if (/vignette\.min\.js/i.test(src) || /vignette\.min\.js/i.test(body)) {
    return true;
  }
  if (zone === '12322670' || zone === '123226706' || zone === '313598' || zone === '12322744' || zone === '12321969') {
    return true;
  }
  return false;
};

export const LessonPlanAdSlot: React.FC<LessonPlanAdSlotProps> = ({
  placement,
  className = ''
}) => {
  const [adsSettings, setAdsSettings] = useState<AdsSettings>(() => getCachedAdsSettingsSync());
  const codeContainerRef = useRef<HTMLDivElement>(null);
  const appliedSignatureRef = useRef<string>('');

  useEffect(() => {
    let active = true;
    getAdsSettings()
      .then((fresh) => {
        if (active) setAdsSettings(fresh);
      })
      .catch(() => {
        // Fail silently without disturbing the Lesson Preparation workspace
      });
    const unsub = subscribeToAdsSettings((fresh) => {
      if (active) setAdsSettings(fresh);
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const rawSlot: LessonPlanAdSlotConfig =
    adsSettings.lessonPlanAds?.[placement] ?? DEFAULT_LESSON_PLAN_ADS_SETTINGS[placement];
  const slot = normalizeLessonPlanAdSlotConfig(placement, rawSlot, true);

  const isAdminRoute =
    typeof window !== 'undefined' && window.location.pathname.toLowerCase().startsWith('/admin');

  const isCodeFormat = slot.adFormat === 'code';
  const resolvedCode = isCodeFormat ? resolveLessonPlanAdSlotCode(slot) : '';
  const canRunThirdPartyScripts = !isCodeFormat || shouldExecuteThirdPartyAdScripts();
  const isRenderable = Boolean(
    !isAdminRoute &&
      adsSettings.masterEnabled &&
      canRunThirdPartyScripts &&
      isLessonPlanAdSlotRenderable(slot)
  );

  useEffect(() => {
    const container = codeContainerRef.current;
    if (!isRenderable || !isCodeFormat || !container || !resolvedCode) {
      appliedSignatureRef.current = '';
      if (container) container.innerHTML = '';
      return;
    }

    if (typeof window !== 'undefined') {
      const isMobile = window.innerWidth < 768;
      if (isMobile && !slot.mobileEnabled) {
        container.innerHTML = '';
        return;
      }
      if (!isMobile && !slot.desktopEnabled) {
        container.innerHTML = '';
        return;
      }
    }

    installIntrusivePopunderDomGuard();

    const signature = `${placement}::${slot.zoneId || ''}::${resolvedCode}`;
    if (appliedSignatureRef.current === signature && container.childNodes.length > 0) {
      return;
    }

    appliedSignatureRef.current = signature;
    container.innerHTML = '';

    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = resolvedCode;

    // Strip any meta tags from inline workspace slot
    tempDiv.querySelectorAll('meta').forEach((m) => m.remove());

    const scriptTargets: Array<{ oldScript: HTMLScriptElement; placeholder: Comment }> = [];
    for (const oldScript of Array.from(tempDiv.querySelectorAll('script'))) {
      const parent = oldScript.parentNode;
      if (!parent) continue;
      const marker = document.createComment('isezerano-lp-ad-script');
      parent.replaceChild(marker, oldScript);
      scriptTargets.push({ oldScript, placeholder: marker });
    }

    for (const child of Array.from(tempDiv.childNodes)) {
      if (child.nodeType === 1) {
        sanitizeStaticAdElement(child as HTMLElement);
      }
    }

    while (tempDiv.firstChild) {
      container.appendChild(tempDiv.firstChild);
    }

    for (const { oldScript, placeholder } of scriptTargets) {
      if (isBlockedOverlayOrPopunderScript(oldScript)) {
        placeholder.remove();
        continue;
      }
      const src = oldScript.getAttribute('src')?.trim() || '';
      const zoneAttr = (oldScript.getAttribute('data-zone') || oldScript.getAttribute('zone') || '').trim();
      if (src && !isSafeAdScriptUrl(src)) {
        placeholder.remove();
        continue;
      }
      if (shouldSkipDuplicateOverlayScript(oldScript)) {
        placeholder.remove();
        continue;
      }

      if (src) {
        const scriptKey = zoneAttr ? `${src}::zone:${zoneAttr}` : src;
        if (executedLessonPlanScriptKeys.has(scriptKey)) {
          placeholder.remove();
          continue;
        }
        const alreadyInDoc = Array.from(document.querySelectorAll('script[src]')).some((el) => {
          const elSrc = el.getAttribute('src')?.trim() || '';
          const elZone = (el.getAttribute('data-zone') || el.getAttribute('zone') || '').trim();
          return elSrc === src && (!zoneAttr || !elZone || elZone === zoneAttr);
        });
        if (alreadyInDoc) {
          executedLessonPlanScriptKeys.add(scriptKey);
          placeholder.remove();
          continue;
        }
        executedLessonPlanScriptKeys.add(scriptKey);
      }

      const newScript = document.createElement('script');
      Array.from(oldScript.attributes).forEach((attr) => {
        if (!attr.name.toLowerCase().startsWith('on')) {
          newScript.setAttribute(attr.name, attr.value);
        }
      });
      // Always load ad scripts asynchronously so form typing and exports are never blocked
      newScript.async = true;
      newScript.referrerPolicy = 'no-referrer-when-downgrade';
      newScript.setAttribute('data-isezerano-lp-ad', placement);
      if (src) {
        const scriptKey = zoneAttr ? `${src}::zone:${zoneAttr}` : src;
        newScript.addEventListener(
          'error',
          () => {
            executedLessonPlanScriptKeys.delete(scriptKey);
            newScript.remove();
          },
          { once: true }
        );
      } else if (oldScript.textContent) {
        newScript.textContent = oldScript.textContent;
      }

      if (placeholder.parentNode) {
        placeholder.parentNode.replaceChild(newScript, placeholder);
      } else {
        container.appendChild(newScript);
      }
    }

    return () => {
      appliedSignatureRef.current = '';
    };
  }, [
    isRenderable,
    isCodeFormat,
    resolvedCode,
    placement,
    slot.zoneId,
    slot.mobileEnabled,
    slot.desktopEnabled
  ]);

  if (!isRenderable) {
    return null;
  }

  const deviceVisibilityClass =
    slot.desktopEnabled && slot.mobileEnabled
      ? 'block'
      : slot.desktopEnabled
      ? 'hidden md:block'
      : 'block md:hidden';

  const disclosureLabel = sanitizeAdConfigText(slot.label, 'Advertisement', 40);
  const providerName = getProviderDisplayName(slot.provider, slot.providerLabel);
  const minHeight = clampLessonPlanAdHeight(slot.minHeightPx, 90);

  return (
    <aside
      aria-label={`${disclosureLabel} - Lesson Preparation (${placement})`}
      data-testid={`lesson-plan-ad-${placement}`}
      data-ad-placement={`lesson_plan_${placement}`}
      data-ad-format={slot.adFormat}
      data-ad-provider={slot.provider}
      className={`no-print w-full max-w-full min-w-0 clear-both ${deviceVisibilityClass} ${className}`}
    >
      <div className="bg-white rounded-xl border border-slate-200 p-3 sm:p-4 shadow-2xs overflow-hidden">
        <div className="flex items-center justify-between gap-2 pb-1.5 mb-2 border-b border-slate-100 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <Sparkles className="w-3 h-3 text-amber-500 shrink-0" aria-hidden="true" />
            <span className="truncate">{disclosureLabel}</span>
          </span>
          <span
            className="text-[9px] px-1.5 py-0.5 rounded font-mono shrink-0 bg-slate-100 border border-slate-200 text-slate-600"
            title={providerName}
          >
            AD
          </span>
        </div>

        {/* Mode 1: Non-intrusive Display/Native Banner HTML or Approved Zone Script */}
        {slot.adFormat === 'code' && (
          <div
            className="w-full min-w-0 flex items-center justify-center overflow-hidden"
            style={{ minHeight: `${minHeight}px` }}
          >
            <div
              ref={codeContainerRef}
              className="w-full min-w-0 text-xs text-center text-slate-500"
            />
          </div>
        )}

        {/* Mode 2: Static Responsive Image Banner (explicit click only, zero popunders) */}
        {slot.adFormat === 'banner' && slot.imageUrl && isSafeAdAssetOrClickUrl(slot.imageUrl) && (
          <div
            className="w-full flex items-center justify-center overflow-hidden"
            style={{ minHeight: `${minHeight}px` }}
          >
            {slot.linkUrl && isSafeAdAssetOrClickUrl(slot.linkUrl) ? (
              <a
                href={slot.linkUrl}
                target="_blank"
                rel="noopener noreferrer sponsored"
                className="block w-full max-w-full rounded-lg overflow-hidden focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                <img
                  src={slot.imageUrl}
                  alt={slot.altText || 'Advertisement'}
                  loading="lazy"
                  className="w-full max-h-[200px] object-contain mx-auto rounded-lg"
                />
              </a>
            ) : (
              <img
                src={slot.imageUrl}
                alt={slot.altText || 'Advertisement'}
                loading="lazy"
                className="w-full max-h-[200px] object-contain mx-auto rounded-lg"
              />
            )}
          </div>
        )}

        {/* Mode 3: Static Sponsored Direct Link Card (explicit click only, zero popunders/auto-redirect) */}
        {slot.adFormat === 'direct_link' &&
          slot.directLinkCard &&
          isSafeDirectLinkUrl(slot.directLinkCard.directLinkUrl) && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200">
              {slot.directLinkCard.thumbnailUrl &&
                isSafeAdAssetOrClickUrl(slot.directLinkCard.thumbnailUrl) && (
                  <img
                    src={slot.directLinkCard.thumbnailUrl}
                    alt={slot.directLinkCard.headline}
                    loading="lazy"
                    className="w-full sm:w-20 h-20 object-cover rounded-lg border border-slate-200 shrink-0"
                  />
                )}
              <div className="flex-1 min-w-0 space-y-0.5">
                <p className="text-xs sm:text-sm font-bold text-slate-900 break-words">
                  {slot.directLinkCard.headline}
                </p>
                {slot.directLinkCard.description && (
                  <p className="text-xs text-slate-600 line-clamp-2 break-words">
                    {slot.directLinkCard.description}
                  </p>
                )}
              </div>
              <a
                href={slot.directLinkCard.directLinkUrl}
                target="_blank"
                rel="noopener noreferrer sponsored"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-slate-900 hover:bg-teal-700 text-white transition-colors shrink-0"
              >
                <span>{slot.directLinkCard.ctaText || 'Learn More'}</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          )}
      </div>
    </aside>
  );
};

// --- Merged from src/components/LessonPlanInPagePushPlacement.tsx ---

// Tracks active Lesson Prep In-Page Push loader keys so React re-renders, StrictMode
// double mounts, or switching between /create and /saved never inject duplicate scripts.
const executedLessonPlanIppKeys = new Set<string>();

export const __resetLessonPlanInPagePushCacheForTests = (): void => {
  executedLessonPlanIppKeys.clear();
};

/**
 * Removes any Monetag In-Page Push scripts, iframes, and dynamically appended overlay
 * elements when the visitor leaves Lesson Preparation (unless global In-Page Push is separately enabled).
 */
export const cleanupLessonPlanInPagePushElements = (params?: {
  scriptUrl?: string;
  zoneId?: string;
  keepGlobalAuthorized?: boolean;
}): void => {
  if (typeof document === 'undefined') return;

  const zoneId = params?.zoneId || VERIFIED_MONETAG_PRESETS.inPagePush.zoneId;
  const scriptUrl = params?.scriptUrl || VERIFIED_MONETAG_PRESETS.inPagePush.scriptUrl;

  if (!params?.keepGlobalAuthorized) {
    setAuthorizedGlobalInPagePushConfig(null);
  }

  document
    .querySelectorAll('script[data-isezerano-lp-in-page-push="true"]')
    .forEach((node) => {
      node.setAttribute('type', 'javascript/blocked');
      node.remove();
    });

  if (!params?.keepGlobalAuthorized) {
    document.querySelectorAll('script, iframe').forEach((node) => {
      const el = node as HTMLElement;
      if (isInPagePushScriptElement(el)) {
        if (el.tagName === 'SCRIPT') {
          el.setAttribute('type', 'javascript/blocked');
        }
        el.remove();
      }
    });

    // Clean up any leftover Monetag In-Page Push notification containers injected outside this wrapper
    document
      .querySelectorAll(
        `[id*="in-page-push"], [class*="in-page-push"], [data-zone="${zoneId}"], iframe[src*="nap5k.com"], iframe[src*="alwingulla"]`
      )
      .forEach((node) => {
        if (!node.hasAttribute('data-isezerano-global-ad')) {
          node.remove();
        }
      });

    releaseOverlayScriptKey(scriptUrl, zoneId);
    releaseOverlayScriptKey(
      VERIFIED_MONETAG_PRESETS.inPagePush.scriptUrl,
      VERIFIED_MONETAG_PRESETS.inPagePush.zoneId
    );
  }

  executedLessonPlanIppKeys.clear();
};

interface LessonPlanInPagePushPlacementProps {
  className?: string;
}

/**
 * Dedicated Monetag In-Page Push placement restricted strictly to Lesson Preparation (/create & /saved).
 * - Uses the existing verified Monetag Zone ID (12322744) & script URL (https://nap5k.com/tag.min.js)
 * - Positioned immediately below the Lesson Preparation workspace heading/nav and before the form
 * - Visually separate from inputs, tables, teaching stages, and export controls (`no-print`)
 * - Never renders fake ads or fabricated impressions; reports truthful script load status to Admin telemetry
 * - Cleans up injected script and Monetag DOM elements cleanly when navigating away from Lesson Preparation
 */
export const LessonPlanInPagePushPlacement: React.FC<LessonPlanInPagePushPlacementProps> = ({
  className = ''
}) => {
  const scriptAnchorRef = useRef<HTMLDivElement>(null);
  const cleanupStateRef = useRef<{
    keepGlobalAuthorized: boolean;
    scriptUrl: string;
    zoneId: string;
  }>({
    keepGlobalAuthorized: false,
    scriptUrl: VERIFIED_MONETAG_PRESETS.inPagePush.scriptUrl,
    zoneId: VERIFIED_MONETAG_PRESETS.inPagePush.zoneId
  });
  const [adsSettings, setAdsSettings] = useState<AdsSettings>(() => getCachedAdsSettingsSync());
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 768;
  });
  const [scriptStatus, setScriptStatus] = useState<'idle' | 'loading' | 'loaded' | 'error'>('idle');

  useEffect(() => {
    let active = true;
    getAdsSettings()
      .then((fresh) => {
        if (active) setAdsSettings(fresh);
      })
      .catch(() => {
        // fail gracefully without disrupting Lesson Preparation
      });
    const unsub = subscribeToAdsSettings((fresh) => {
      if (active) setAdsSettings(fresh);
    });

    if (typeof window === 'undefined') {
      return () => {
        active = false;
        unsub();
      };
    }

    const handleResize = () => setIsMobileViewport(window.innerWidth < 768);
    handleResize();
    window.addEventListener('resize', handleResize);

    return () => {
      active = false;
      unsub();
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const config = normalizeLessonPlanInPagePushConfig(
    adsSettings.lessonPlanAds?.inPagePush ?? DEFAULT_LESSON_PLAN_IN_PAGE_PUSH_CONFIG
  );
  const globalIppConfig = normalizeInPagePushAdConfig(adsSettings.inPagePushAd);
  const resolvedZoneId = config.zoneId || VERIFIED_MONETAG_PRESETS.inPagePush.zoneId;
  const resolvedScriptUrl = config.scriptUrl || VERIFIED_MONETAG_PRESETS.inPagePush.scriptUrl;
  const isAdminRoute =
    typeof window !== 'undefined' && window.location.pathname.toLowerCase().startsWith('/admin');
  const deviceAllowed = isMobileViewport ? config.mobileEnabled : config.desktopEnabled;
  const hasValidUrl = Boolean(
    resolvedScriptUrl && isSafeAdScriptUrl(resolvedScriptUrl, { allowAuthorizedInPagePush: true })
  );
  const canExecuteThirdPartyAds = shouldExecuteThirdPartyAdScripts();
  const isSlotEnabled = Boolean(!isAdminRoute && adsSettings.masterEnabled && config.enabled && deviceAllowed);

  cleanupStateRef.current = {
    keepGlobalAuthorized: Boolean(adsSettings.masterEnabled && globalIppConfig.enabled),
    scriptUrl: resolvedScriptUrl,
    zoneId: resolvedZoneId
  };

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;

    const keepGlobalAuthorized = Boolean(adsSettings.masterEnabled && globalIppConfig.enabled);

    if (isAdminRoute) {
      cleanupLessonPlanInPagePushElements({
        scriptUrl: resolvedScriptUrl,
        zoneId: resolvedZoneId,
        keepGlobalAuthorized: false
      });
      reportAdRuntimeState('lessonPlanInPagePush', {
        scriptStatus: 'suppressed_admin',
        adRequestMade: false,
        domFilled: false,
        zoneId: resolvedZoneId,
        scriptUrl: resolvedScriptUrl,
        format: 'In-Page Push (Lesson Prep Only)',
        detail: 'Paused inside /admin management dashboard.'
      });
      return;
    }

    if (!adsSettings.masterEnabled) {
      cleanupLessonPlanInPagePushElements({
        scriptUrl: resolvedScriptUrl,
        zoneId: resolvedZoneId,
        keepGlobalAuthorized: false
      });
      setScriptStatus('idle');
      reportAdRuntimeState('lessonPlanInPagePush', {
        scriptStatus: 'master_off',
        adRequestMade: false,
        domFilled: false,
        zoneId: resolvedZoneId,
        scriptUrl: resolvedScriptUrl,
        format: 'In-Page Push (Lesson Prep Only)',
        detail: 'Paused because Master Ads Switch is turned OFF in Ads Management.'
      });
      return;
    }

    if (!config.enabled) {
      cleanupLessonPlanInPagePushElements({
        scriptUrl: resolvedScriptUrl,
        zoneId: resolvedZoneId,
        keepGlobalAuthorized
      });
      setScriptStatus('idle');
      reportAdRuntimeState('lessonPlanInPagePush', {
        scriptStatus: 'disabled',
        adRequestMade: false,
        domFilled: false,
        zoneId: resolvedZoneId,
        scriptUrl: resolvedScriptUrl,
        format: 'In-Page Push (Lesson Prep Only)',
        detail: 'Disabled in Ads Management → Lesson Preparation Ads.'
      });
      return;
    }

    if (!deviceAllowed) {
      cleanupLessonPlanInPagePushElements({
        scriptUrl: resolvedScriptUrl,
        zoneId: resolvedZoneId,
        keepGlobalAuthorized
      });
      setScriptStatus('idle');
      reportAdRuntimeState('lessonPlanInPagePush', {
        scriptStatus: 'suppressed_device',
        adRequestMade: false,
        domFilled: false,
        zoneId: resolvedZoneId,
        scriptUrl: resolvedScriptUrl,
        format: 'In-Page Push (Lesson Prep Only)',
        deviceScope: isMobileViewport ? 'mobile' : 'desktop',
        detail: isMobileViewport
          ? 'Disabled for mobile viewports in Lesson Preparation Ad settings.'
          : 'Disabled for desktop/tablet viewports in Lesson Preparation Ad settings.'
      });
      return;
    }

    if (!hasValidUrl) {
      cleanupLessonPlanInPagePushElements({
        scriptUrl: resolvedScriptUrl,
        zoneId: resolvedZoneId,
        keepGlobalAuthorized
      });
      setScriptStatus('error');
      reportAdRuntimeState('lessonPlanInPagePush', {
        scriptStatus: 'error',
        adRequestMade: false,
        domFilled: false,
        zoneId: resolvedZoneId,
        scriptUrl: resolvedScriptUrl,
        format: 'In-Page Push (Lesson Prep Only)',
        detail: 'Invalid or blocked In-Page Push script URL.'
      });
      return;
    }

    if (!canExecuteThirdPartyAds) {
      cleanupLessonPlanInPagePushElements({
        scriptUrl: resolvedScriptUrl,
        zoneId: resolvedZoneId,
        keepGlobalAuthorized
      });
      setScriptStatus('idle');
      reportAdRuntimeState('lessonPlanInPagePush', {
        scriptStatus: 'suppressed_preview',
        adRequestMade: false,
        domFilled: false,
        zoneId: resolvedZoneId,
        scriptUrl: resolvedScriptUrl,
        format: 'In-Page Push (Lesson Prep Only)',
        detail: 'Paused on localhost/preview iframe hosts; loads automatically on the live production domain.'
      });
      return;
    }

    // Authorize ONLY this Monetag In-Page Push zone while inside Lesson Preparation
    setAuthorizedGlobalInPagePushConfig({
      enabled: true,
      scriptUrl: resolvedScriptUrl,
      zoneId: resolvedZoneId
    });
    installIntrusivePopunderDomGuard();

    const execKey = `${resolvedScriptUrl}::zone:${resolvedZoneId}`;

    // Deduplicate against module cache AND live DOM
    if (executedLessonPlanIppKeys.has(execKey)) {
      return;
    }
    const existingScript = document.querySelector(
      `script[src="${resolvedScriptUrl}"][data-zone="${resolvedZoneId}"], script[data-isezerano-lp-in-page-push="true"]`
    );
    if (existingScript) {
      executedLessonPlanIppKeys.add(execKey);
      return;
    }

    const scriptEl = document.createElement('script');
    scriptEl.dataset.zone = resolvedZoneId;
    scriptEl.setAttribute('data-zone', resolvedZoneId);
    scriptEl.src = resolvedScriptUrl;
    scriptEl.async = true;
    scriptEl.referrerPolicy = 'no-referrer-when-downgrade';
    scriptEl.setAttribute('data-isezerano-lp-in-page-push', 'true');

    if (shouldSkipDuplicateOverlayScript(scriptEl)) {
      executedLessonPlanIppKeys.add(execKey);
      return;
    }

    setScriptStatus('loading');
    reportAdRuntimeState('lessonPlanInPagePush', {
      scriptStatus: 'loading',
      adRequestMade: true,
      domFilled: false,
      zoneId: resolvedZoneId,
      scriptUrl: resolvedScriptUrl,
      format: 'In-Page Push (Lesson Prep Only)',
      deviceScope: isMobileViewport ? 'mobile' : 'desktop',
      detail: `Loading Monetag In-Page Push script (Zone ${resolvedZoneId})...`
    });

    scriptEl.onload = () => {
      setScriptStatus('loaded');
      const hasInjectedNode = Boolean(
        document.querySelector(
          `[id*="in-page-push"], [class*="in-page-push"], iframe[src*="nap5k.com"], iframe[src*="alwingulla"]`
        )
      );
      reportAdRuntimeState('lessonPlanInPagePush', {
        scriptStatus: 'loaded',
        adRequestMade: true,
        domFilled: hasInjectedNode,
        zoneId: resolvedZoneId,
        scriptUrl: resolvedScriptUrl,
        format: 'In-Page Push (Lesson Prep Only)',
        deviceScope: isMobileViewport ? 'mobile' : 'desktop',
        detail: hasInjectedNode
          ? 'Monetag In-Page Push script loaded and inserted markup. Verify actual impressions in Monetag dashboard.'
          : 'Monetag In-Page Push script loaded successfully; Monetag controls whether and when an ad is served (script load alone does not confirm an impression).'
      });
    };

    scriptEl.onerror = () => {
      scriptEl.remove();
      executedLessonPlanIppKeys.delete(execKey);
      releaseOverlayScriptKey(resolvedScriptUrl, resolvedZoneId);
      setScriptStatus('error');
      reportAdRuntimeState('lessonPlanInPagePush', {
        scriptStatus: 'error',
        adRequestMade: true,
        domFilled: false,
        zoneId: resolvedZoneId,
        scriptUrl: resolvedScriptUrl,
        format: 'In-Page Push (Lesson Prep Only)',
        deviceScope: isMobileViewport ? 'mobile' : 'desktop',
        detail: 'Monetag In-Page Push script failed to load (blocked by browser/adblocker or network error).'
      });
    };

    executedLessonPlanIppKeys.add(execKey);
    const mountTarget =
      scriptAnchorRef.current ||
      [document.documentElement, document.body].filter(Boolean).pop() ||
      document.head;
    mountTarget?.appendChild(scriptEl);
  }, [
    adsSettings.masterEnabled,
    globalIppConfig.enabled,
    config.enabled,
    resolvedZoneId,
    resolvedScriptUrl,
    deviceAllowed,
    hasValidUrl,
    canExecuteThirdPartyAds,
    isAdminRoute,
    isMobileViewport
  ]);

  // Remove script and any leftover Monetag In-Page Push elements when navigating away from Lesson Preparation
  useEffect(() => {
    return () => {
      cleanupLessonPlanInPagePushElements(cleanupStateRef.current);
    };
  }, []);

  if (!isSlotEnabled) {
    return null;
  }

  const deviceVisibilityClass =
    config.desktopEnabled && config.mobileEnabled
      ? 'block'
      : config.desktopEnabled
      ? 'hidden md:block'
      : 'block md:hidden';

  const disclosureLabel = sanitizeAdConfigText(config.label, 'Advertisement', 40);

  return (
    <aside
      aria-label={`${disclosureLabel} — Monetag In-Page Push (Zone ${resolvedZoneId})`}
      data-testid="lesson-plan-in-page-push-placement"
      data-ad-placement="lesson_plan_in_page_push"
      data-ad-format="in_page_push"
      data-zone-id={resolvedZoneId}
      data-script-url={resolvedScriptUrl}
      data-script-status={scriptStatus}
      className={`no-print w-full max-w-full min-w-0 clear-both ${deviceVisibilityClass} ${className}`}
    >
      <div className="bg-white rounded-xl border border-slate-200 px-3 py-2 sm:px-4 sm:py-2.5 shadow-2xs overflow-hidden">
        <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <Sparkles className="w-3 h-3 text-amber-500 shrink-0" aria-hidden="true" />
            <span className="truncate">{disclosureLabel}</span>
          </span>
          <span className="text-[9px] px-1.5 py-0.5 rounded font-mono shrink-0 bg-slate-100 border border-slate-200 text-slate-600">
            Monetag · Zone {resolvedZoneId}
          </span>
        </div>
        {/* Dedicated mount anchor for the real Monetag In-Page Push script (no fake ad/placeholder) */}
        <div ref={scriptAnchorRef} className="w-full min-w-0" />
      </div>
    </aside>
  );
};
