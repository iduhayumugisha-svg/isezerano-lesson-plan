import React, {
  useEffect,
  useState
} from 'react';
import {
  AdsSettings,
  DEFAULT_ADS_SETTINGS,
  VERIFIED_MONETAG_PRESETS
} from '../types/platform';
import {
  getAdsSettings,
  getCachedAdsSettingsSync,
  subscribeToAdsSettings
} from '../services/siteSettingsService';
import {
  analyzeAdCodeSnippet,
  installIntrusivePopunderDomGuard,
  isInPagePushScriptElement,
  isIntrusivePopunderElement,
  isSafeAdScriptUrl,
  normalizeInPagePushAdConfig,
  normalizeOnclickAdConfig,
  releaseOverlayScriptKey,
  reportAdRuntimeState,
  sanitizeAdCodePayload,
  setAuthorizedGlobalInPagePushConfig,
  setAuthorizedGlobalOnclickConfig,
  shouldExecuteThirdPartyAdScripts,
  shouldSkipDuplicateOverlayScript,
  normalizeVignetteAdConfig
} from '../utils/articleAdInjector';

interface GlobalAdScriptsProps {
  currentPage: string;
}

const executedGlobalScriptSignatures = new Set<string>();
const executedGlobalScriptSources = new Set<string>();

export const __resetGlobalAdScriptsCacheForTests = (): void => {
  executedGlobalScriptSignatures.clear();
  executedGlobalScriptSources.clear();
};

export const GlobalAdScripts: React.FC<GlobalAdScriptsProps> = ({ currentPage }) => {
  const [adsSettings, setAdsSettings] = useState<AdsSettings>(() => getCachedAdsSettingsSync());
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 768;
  });

  useEffect(() => {
    let active = true;
    getAdsSettings()
      .then((fresh) => {
        if (active) setAdsSettings(fresh);
      })
      .catch(() => {
        // fail gracefully without disrupting app rendering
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

    const handleResize = () => {
      setIsMobileViewport(window.innerWidth < 768);
    };
    handleResize();
    window.addEventListener('resize', handleResize);

    return () => {
      active = false;
      unsub();
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const globalConfig = adsSettings.globalScripts ?? DEFAULT_ADS_SETTINGS.globalScripts;
  const inPagePushConfig = normalizeInPagePushAdConfig(adsSettings.inPagePushAd);
  const onclickConfig = normalizeOnclickAdConfig(adsSettings.onclickAd);

  // Synchronize authorized global Monetag Onclick allowlist & DOM guard
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const isAdminRoute =
      currentPage === 'admin' || window.location.pathname.toLowerCase().startsWith('/admin');
    const isLessonPrepRoute =
      currentPage === 'create' ||
      currentPage === 'saved' ||
      window.location.pathname.toLowerCase().startsWith('/create') ||
      window.location.pathname.toLowerCase().startsWith('/saved');
    const canExecuteThirdPartyAds = shouldExecuteThirdPartyAdScripts();
    const viewportMobile = window.innerWidth < 768;
    const deviceAllowed = viewportMobile
      ? onclickConfig.mobileEnabled
      : onclickConfig.desktopEnabled;

    const shouldAllowOnclick = Boolean(
      !isAdminRoute &&
        !isLessonPrepRoute &&
        canExecuteThirdPartyAds &&
        adsSettings.masterEnabled &&
        onclickConfig.enabled &&
        deviceAllowed &&
        onclickConfig.scriptUrl &&
        isSafeAdScriptUrl(onclickConfig.scriptUrl, { allowAuthorizedOnclick: true })
    );

    const cleanupOnclick = (exceptKey?: string) => {
      document
        .querySelectorAll('script[data-isezerano-global-ad="monetag-onclick"]')
        .forEach((node) => {
          const el = node as HTMLScriptElement;
          const nodeSrc = el.getAttribute('src')?.trim() || '';
          const nodeZone = (el.getAttribute('data-zone') || el.dataset?.zone || 'default').trim();
          const key = `onclick::${nodeSrc}::${nodeZone}`;
          if (exceptKey && key === exceptKey) return;
          executedGlobalScriptSources.delete(key);
          el.remove();
        });
      if (!exceptKey) {
        for (const k of Array.from(executedGlobalScriptSources)) {
          if (k.startsWith('onclick::')) executedGlobalScriptSources.delete(k);
        }
      }
    };

    if (shouldAllowOnclick) {
      setAuthorizedGlobalOnclickConfig({
        enabled: true,
        scriptUrl: onclickConfig.scriptUrl,
        zoneId: onclickConfig.zoneId
      });
    } else {
      setAuthorizedGlobalOnclickConfig(null);
      cleanupOnclick();
    }

    installIntrusivePopunderDomGuard();

    if (!shouldAllowOnclick) return;

    const srcKey = `onclick::${onclickConfig.scriptUrl}::${onclickConfig.zoneId || 'default'}`;
    cleanupOnclick(srcKey);
    if (executedGlobalScriptSources.has(srcKey)) return;

    const alreadyPresent = Array.from(document.querySelectorAll('script[src]')).some(
      (el) =>
        el.getAttribute('src') === onclickConfig.scriptUrl &&
        (!onclickConfig.zoneId || el.getAttribute('data-zone') === onclickConfig.zoneId)
    );
    if (alreadyPresent) {
      executedGlobalScriptSources.add(srcKey);
      return;
    }

    const scriptEl = document.createElement('script');
    scriptEl.src = onclickConfig.scriptUrl;
    scriptEl.async = true;
    scriptEl.referrerPolicy = 'no-referrer-when-downgrade';
    scriptEl.setAttribute('data-isezerano-global-ad', 'monetag-onclick');
    if (onclickConfig.zoneId) {
      scriptEl.dataset.zone = onclickConfig.zoneId;
      scriptEl.setAttribute('data-zone', onclickConfig.zoneId);
    }
    scriptEl.onerror = () => {
      executedGlobalScriptSources.delete(srcKey);
      scriptEl.remove();
    };

    executedGlobalScriptSources.add(srcKey);
    const targetParent = document.head || document.documentElement || document.body;
    targetParent?.appendChild(scriptEl);
  }, [
    currentPage,
    isMobileViewport,
    adsSettings.masterEnabled,
    onclickConfig.enabled,
    onclickConfig.zoneId,
    onclickConfig.scriptUrl,
    onclickConfig.mobileEnabled,
    onclickConfig.desktopEnabled
  ]);

  // Dedicated Monetag In-Page Push injection (global remains disabled by default;
  // Lesson Preparation In-Page Push Zone 12322744 is managed strictly by LessonPlanInPagePushPlacement)
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const isAdminRoute =
      currentPage === 'admin' || window.location.pathname.toLowerCase().startsWith('/admin');
    const isLessonPrepRoute =
      currentPage === 'create' ||
      currentPage === 'saved' ||
      window.location.pathname.toLowerCase().startsWith('/create') ||
      window.location.pathname.toLowerCase().startsWith('/saved');
    const lpInPagePushEnabled = Boolean(
      isLessonPrepRoute &&
        !isAdminRoute &&
        adsSettings.masterEnabled &&
        adsSettings.lessonPlanAds?.inPagePush?.enabled !== false
    );

    const cleanupInPagePush = (exceptKey?: string) => {
      document
        .querySelectorAll('script, iframe')
        .forEach((node) => {
          const el = node as HTMLScriptElement | HTMLIFrameElement;
          if (!isInPagePushScriptElement(el)) return;
          if (lpInPagePushEnabled && el.getAttribute('data-isezerano-lp-in-page-push') === 'true') {
            return;
          }
          const nodeSrc = el.getAttribute('src')?.trim() || '';
          const nodeZone = (el.getAttribute('data-zone') || el.dataset?.zone || 'default').trim();
          const key = `in-page-push::${nodeSrc}::${nodeZone}`;
          if (exceptKey && key === exceptKey && el.getAttribute('data-isezerano-global-ad') === 'monetag-in-page-push') {
            return;
          }
          releaseOverlayScriptKey(nodeSrc, nodeZone === 'default' ? '' : nodeZone);
          executedGlobalScriptSources.delete(key);
          if (el.tagName === 'SCRIPT') {
            el.setAttribute('type', 'javascript/blocked');
          }
          el.remove();
        });
      if (!exceptKey && !lpInPagePushEnabled) {
        releaseOverlayScriptKey(inPagePushConfig.scriptUrl, inPagePushConfig.zoneId);
        releaseOverlayScriptKey('https://nap5k.com/tag.min.js', '12322744');
        releaseOverlayScriptKey('https://nap5k.com/tag.min.js', '12321969');
        for (const k of Array.from(executedGlobalScriptSources)) {
          if (k.startsWith('in-page-push::')) {
            executedGlobalScriptSources.delete(k);
          }
        }
      }
    };

    const canExecuteThirdPartyAds = shouldExecuteThirdPartyAdScripts();
    const viewportMobile = window.innerWidth < 768;
    const deviceAllowed = viewportMobile
      ? inPagePushConfig.mobileEnabled
      : inPagePushConfig.desktopEnabled;
    const hasValidInPageUrl = Boolean(
      inPagePushConfig.scriptUrl &&
        isSafeAdScriptUrl(inPagePushConfig.scriptUrl, { allowAuthorizedInPagePush: true })
    );

    const shouldAllowInPagePush = Boolean(
      !isAdminRoute &&
        adsSettings.masterEnabled &&
        inPagePushConfig.enabled &&
        canExecuteThirdPartyAds &&
        hasValidInPageUrl &&
        deviceAllowed
    );

    if (shouldAllowInPagePush) {
      setAuthorizedGlobalInPagePushConfig({
        enabled: true,
        scriptUrl: inPagePushConfig.scriptUrl,
        zoneId: inPagePushConfig.zoneId
      });
    } else if (!lpInPagePushEnabled) {
      setAuthorizedGlobalInPagePushConfig(null);
    }

    if (isAdminRoute) {
      cleanupInPagePush();
      reportAdRuntimeState('inPagePush', {
        scriptStatus: 'suppressed_admin',
        adRequestMade: false,
        domFilled: false,
        zoneId: inPagePushConfig.zoneId,
        scriptUrl: inPagePushConfig.scriptUrl,
        detail: 'Paused inside /admin management dashboard.'
      });
      return;
    }

    installIntrusivePopunderDomGuard();

    if (!adsSettings.masterEnabled) {
      cleanupInPagePush();
      reportAdRuntimeState('inPagePush', {
        scriptStatus: 'master_off',
        adRequestMade: false,
        domFilled: false,
        zoneId: inPagePushConfig.zoneId,
        scriptUrl: inPagePushConfig.scriptUrl,
        detail: 'Paused because Master Ads Switch is turned OFF.'
      });
      return;
    }

    if (!inPagePushConfig.enabled) {
      cleanupInPagePush();
      reportAdRuntimeState('inPagePush', {
        scriptStatus: 'disabled',
        adRequestMade: false,
        domFilled: false,
        zoneId: inPagePushConfig.zoneId,
        scriptUrl: inPagePushConfig.scriptUrl,
        detail: lpInPagePushEnabled
          ? 'Global In-Page Push is disabled (Lesson Preparation In-Page Push Zone 12322744 is managed separately).'
          : 'In-Page Push is disabled in Ads Manager.'
      });
      return;
    }

    if (!canExecuteThirdPartyAds) {
      cleanupInPagePush();
      reportAdRuntimeState('inPagePush', {
        scriptStatus: 'suppressed_preview',
        adRequestMade: false,
        domFilled: false,
        zoneId: inPagePushConfig.zoneId,
        scriptUrl: inPagePushConfig.scriptUrl,
        detail: 'External Monetag scripts are paused on preview/localhost hosts (active on live domain).'
      });
      return;
    }

    if (!hasValidInPageUrl) {
      cleanupInPagePush();
      reportAdRuntimeState('inPagePush', {
        scriptStatus: 'error',
        adRequestMade: false,
        domFilled: false,
        zoneId: inPagePushConfig.zoneId,
        scriptUrl: inPagePushConfig.scriptUrl,
        detail: 'Missing or invalid In-Page Push HTTPS Script URL.'
      });
      return;
    }

    if (!deviceAllowed) {
      cleanupInPagePush();
      reportAdRuntimeState('inPagePush', {
        scriptStatus: 'suppressed_device',
        adRequestMade: false,
        domFilled: false,
        zoneId: inPagePushConfig.zoneId,
        scriptUrl: inPagePushConfig.scriptUrl,
        detail: viewportMobile
          ? 'Disabled for Mobile viewports in Admin settings.'
          : 'Disabled for Desktop viewports in Admin settings.'
      });
      return;
    }

    const srcKey = `in-page-push::${inPagePushConfig.scriptUrl}::${inPagePushConfig.zoneId || 'default'}`;
    cleanupInPagePush(srcKey);
    if (executedGlobalScriptSources.has(srcKey)) return;

    const scriptEl = document.createElement('script');
    scriptEl.src = inPagePushConfig.scriptUrl;
    scriptEl.async = true;
    scriptEl.referrerPolicy = 'no-referrer-when-downgrade';
    scriptEl.setAttribute('data-isezerano-global-ad', 'monetag-in-page-push');
    if (inPagePushConfig.zoneId) {
      scriptEl.dataset.zone = inPagePushConfig.zoneId;
      scriptEl.setAttribute('data-zone', inPagePushConfig.zoneId);
    }

    if (shouldSkipDuplicateOverlayScript(scriptEl)) {
      executedGlobalScriptSources.add(srcKey);
      return;
    }

    reportAdRuntimeState('inPagePush', {
      scriptStatus: 'loading',
      adRequestMade: true,
      domFilled: false,
      zoneId: inPagePushConfig.zoneId,
      scriptUrl: inPagePushConfig.scriptUrl,
      detail: 'Loading Monetag In-Page Push script...'
    });

    scriptEl.onload = () => {
      reportAdRuntimeState('inPagePush', {
        scriptStatus: 'loaded',
        adRequestMade: true,
        domFilled: false,
        zoneId: inPagePushConfig.zoneId,
        scriptUrl: inPagePushConfig.scriptUrl,
        detail: 'Monetag In-Page Push script loaded; Monetag controls banner display.'
      });
    };

    scriptEl.onerror = () => {
      scriptEl.remove();
      executedGlobalScriptSources.delete(srcKey);
      releaseOverlayScriptKey(inPagePushConfig.scriptUrl, inPagePushConfig.zoneId);
      reportAdRuntimeState('inPagePush', {
        scriptStatus: 'error',
        adRequestMade: true,
        domFilled: false,
        zoneId: inPagePushConfig.zoneId,
        scriptUrl: inPagePushConfig.scriptUrl,
        detail: 'In-Page Push script failed to load (blocked by browser/adblocker or network error).'
      });
    };

    executedGlobalScriptSources.add(srcKey);
    const targetParent = document.head || document.documentElement || document.body;
    targetParent?.appendChild(scriptEl);
  }, [
    currentPage,
    isMobileViewport,
    adsSettings.masterEnabled,
    inPagePushConfig.enabled,
    inPagePushConfig.zoneId,
    inPagePushConfig.scriptUrl,
    inPagePushConfig.mobileEnabled,
    inPagePushConfig.desktopEnabled
  ]);

  // Global <head> scripts & Monetag verification <meta name="monetag"> tags
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const isAdminRoute =
      currentPage === 'admin' || window.location.pathname.toLowerCase().startsWith('/admin');

    const cleanupGlobalHeadTags = () => {
      document.head.querySelectorAll('meta[data-isezerano-global-ad="true"]').forEach((n) => n.remove());
      document.head
        .querySelectorAll(
          'script[data-isezerano-global-ad]:not([data-isezerano-global-ad="monetag-onclick"]):not([data-isezerano-global-ad="monetag-in-page-push"])'
        )
        .forEach((n) => {
          const el = n as HTMLScriptElement;
          const src = el.getAttribute('src')?.trim() || '';
          const zoneAttr = el.getAttribute('data-zone')?.trim() || '';
          if (src) {
            executedGlobalScriptSources.delete(zoneAttr ? `${src}::${zoneAttr}` : src);
            releaseOverlayScriptKey(src, zoneAttr);
          }
          el.remove();
        });
      executedGlobalScriptSignatures.clear();
    };

    if (isAdminRoute) {
      cleanupGlobalHeadTags();
      return;
    }

    installIntrusivePopunderDomGuard();

    if (!adsSettings.masterEnabled || !globalConfig?.enabled) {
      cleanupGlobalHeadTags();
      return;
    }

    const rawCode = sanitizeAdCodePayload(globalConfig.code);
    if (!rawCode) {
      cleanupGlobalHeadTags();
      return;
    }

    const viewportMobile = window.innerWidth < 768;
    if (viewportMobile && !globalConfig.mobileEnabled) return;
    if (!viewportMobile && !globalConfig.desktopEnabled) return;

    const signature = `${globalConfig.provider}::${rawCode}`;
    if (executedGlobalScriptSignatures.has(signature)) {
      return;
    }

    const analysis = analyzeAdCodeSnippet(rawCode);

    // Inject verified meta tags (including <meta name="monetag" ...> site verification tags) safely into document.head
    for (const metaDesc of analysis.metaTags) {
      const existingMeta = document.head.querySelector(
        `meta[name="${CSS.escape ? CSS.escape(metaDesc.name) : metaDesc.name}"]`
      ) as HTMLMetaElement | null;
      if (!existingMeta) {
        const metaEl = document.createElement('meta');
        metaEl.name = metaDesc.name;
        metaEl.content = metaDesc.content;
        metaEl.setAttribute('data-isezerano-global-ad', 'true');
        document.head.appendChild(metaEl);
      }
    }

    if (!shouldExecuteThirdPartyAdScripts()) {
      executedGlobalScriptSignatures.add(signature);
      return;
    }

    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = rawCode;
    const scripts = Array.from(tempDiv.querySelectorAll('script'));

    for (const oldScript of scripts) {
      if (isIntrusivePopunderElement(oldScript) || isInPagePushScriptElement(oldScript)) continue;

      const src = oldScript.getAttribute('src')?.trim() || '';
      const zoneAttr = oldScript.getAttribute('data-zone')?.trim() || '';

      if (src) {
        if (!isSafeAdScriptUrl(src)) continue;
      }

      if (shouldSkipDuplicateOverlayScript(oldScript)) continue;

      if (src) {
        const srcKey = zoneAttr ? `${src}::${zoneAttr}` : src;
        if (executedGlobalScriptSources.has(srcKey)) continue;

        const alreadyInHead = Array.from(document.querySelectorAll('script[src]')).some(
          (el) => el.getAttribute('src') === src && (!zoneAttr || el.getAttribute('data-zone') === zoneAttr)
        );
        if (alreadyInHead) {
          executedGlobalScriptSources.add(srcKey);
          continue;
        }
        executedGlobalScriptSources.add(srcKey);
      }

      const newScript = document.createElement('script');
      Array.from(oldScript.attributes).forEach((attr) => {
        if (!attr.name.toLowerCase().startsWith('on')) {
          newScript.setAttribute(attr.name, attr.value);
        }
      });
      if (!newScript.hasAttribute('async') && src) {
        newScript.async = true;
      } else {
        newScript.async = oldScript.hasAttribute('async');
      }
      newScript.referrerPolicy = 'no-referrer-when-downgrade';
      newScript.setAttribute('data-isezerano-global-ad', globalConfig.provider);
      newScript.onerror = () => {
        if (src) {
          executedGlobalScriptSources.delete(zoneAttr ? `${src}::${zoneAttr}` : src);
          releaseOverlayScriptKey(src, zoneAttr);
        }
        newScript.remove();
      };
      if (oldScript.textContent) {
        newScript.textContent = oldScript.textContent;
      }
      document.head.appendChild(newScript);
    }

    executedGlobalScriptSignatures.add(signature);
  }, [
    currentPage,
    isMobileViewport,
    adsSettings.masterEnabled,
    globalConfig?.enabled,
    globalConfig?.provider,
    globalConfig?.code,
    globalConfig?.mobileEnabled,
    globalConfig?.desktopEnabled
  ]);

  return null;
};

// --- Merged from src/components/MonetagVignetteBanner.tsx ---

interface MonetagVignetteBannerProps {
  currentPage: string;
}

const executedVignetteKeys = new Set<string>();

export const __resetMonetagVignetteCacheForTests = (): void => {
  executedVignetteKeys.clear();
};

/**
 * Dedicated Monetag Vignette Banner controller (overlay/interstitial format).
 * Connected to Admin `vignetteAd` settings with official Zone ID (12322670) and
 * Script URL (https://n6wxm.com/vignette.min.js).
 * - Loads at most once per active zone/script across React SPA navigation
 * - Cleans up cleanly (including overlay script lock) when disabled, resized out of scope, on /admin, or on config change
 * - Reports truthful load/error/suppression state to runtime telemetry
 */
export const MonetagVignetteBanner: React.FC<MonetagVignetteBannerProps> = ({ currentPage }) => {
  const [adsSettings, setAdsSettings] = useState<AdsSettings>(() => getCachedAdsSettingsSync());
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 768;
  });

  useEffect(() => {
    let active = true;
    getAdsSettings()
      .then((fresh) => {
        if (active) setAdsSettings(fresh);
      })
      .catch(() => {
        // fail gracefully without disrupting rendering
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

    const handleResize = () => {
      setIsMobileViewport(window.innerWidth < 768);
    };
    handleResize();
    window.addEventListener('resize', handleResize);

    return () => {
      active = false;
      unsub();
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const vignette = normalizeVignetteAdConfig(adsSettings.vignetteAd);
  const resolvedZoneId = vignette.zoneId || VERIFIED_MONETAG_PRESETS.vignette.zoneId;
  const resolvedScriptUrl = vignette.scriptUrl || VERIFIED_MONETAG_PRESETS.vignette.scriptUrl;

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const isAdminRoute =
      currentPage === 'admin' || window.location.pathname.toLowerCase().startsWith('/admin');

    const cleanupInjectedVignette = (exceptKey?: string) => {
      document
        .querySelectorAll('script[data-isezerano-vignette="true"]')
        .forEach((node) => {
          const el = node as HTMLScriptElement;
          const nodeSrc = el.getAttribute('src')?.trim() || '';
          const nodeZone = (el.getAttribute('data-zone') || el.dataset?.zone || '').trim();
          const nodeKey = `${nodeSrc}::zone:${nodeZone}`;
          if (exceptKey && nodeKey === exceptKey) {
            return;
          }
          releaseOverlayScriptKey(nodeSrc, nodeZone);
          executedVignetteKeys.delete(nodeKey);
          el.remove();
        });
      if (!exceptKey) {
        releaseOverlayScriptKey(resolvedScriptUrl, resolvedZoneId);
        executedVignetteKeys.clear();
      }
    };

    if (isAdminRoute) {
      cleanupInjectedVignette();
      reportAdRuntimeState('vignette', {
        scriptStatus: 'suppressed_admin',
        adRequestMade: false,
        domFilled: false,
        zoneId: resolvedZoneId,
        scriptUrl: resolvedScriptUrl,
        detail: 'Paused inside /admin management dashboard.'
      });
      return;
    }

    installIntrusivePopunderDomGuard();

    if (!adsSettings.masterEnabled) {
      cleanupInjectedVignette();
      reportAdRuntimeState('vignette', {
        scriptStatus: 'master_off',
        adRequestMade: false,
        domFilled: false,
        zoneId: resolvedZoneId,
        scriptUrl: resolvedScriptUrl,
        detail: 'Paused because Master Ads Switch is turned OFF.'
      });
      return;
    }

    if (!vignette.enabled) {
      cleanupInjectedVignette();
      reportAdRuntimeState('vignette', {
        scriptStatus: 'disabled',
        adRequestMade: false,
        domFilled: false,
        zoneId: resolvedZoneId,
        scriptUrl: resolvedScriptUrl,
        detail: 'Vignette Banner is disabled in Ads Manager.'
      });
      return;
    }

    if (!shouldExecuteThirdPartyAdScripts()) {
      cleanupInjectedVignette();
      reportAdRuntimeState('vignette', {
        scriptStatus: 'suppressed_preview',
        adRequestMade: false,
        domFilled: false,
        zoneId: resolvedZoneId,
        scriptUrl: resolvedScriptUrl,
        detail: 'External Monetag scripts are paused on preview/localhost hosts (active on live domain).'
      });
      return;
    }

    if (!resolvedScriptUrl || !isSafeAdScriptUrl(resolvedScriptUrl)) {
      cleanupInjectedVignette();
      reportAdRuntimeState('vignette', {
        scriptStatus: 'error',
        adRequestMade: false,
        domFilled: false,
        zoneId: resolvedZoneId,
        scriptUrl: resolvedScriptUrl,
        detail: 'Invalid or missing Vignette HTTPS Script URL.'
      });
      return;
    }

    const viewportMobile = window.innerWidth < 768;
    const deviceAllowed = viewportMobile ? vignette.mobileEnabled : vignette.desktopEnabled;
    if (!deviceAllowed) {
      cleanupInjectedVignette();
      reportAdRuntimeState('vignette', {
        scriptStatus: 'suppressed_device',
        adRequestMade: false,
        domFilled: false,
        zoneId: resolvedZoneId,
        scriptUrl: resolvedScriptUrl,
        detail: viewportMobile
          ? 'Disabled for Mobile viewports in Admin settings.'
          : 'Disabled for Desktop viewports in Admin settings.'
      });
      return;
    }

    const execKey = `${resolvedScriptUrl}::zone:${resolvedZoneId}`;
    // Remove stale script tags if Zone ID or Script URL changed dynamically
    cleanupInjectedVignette(execKey);

    if (executedVignetteKeys.has(execKey)) {
      return;
    }

    const script = document.createElement('script');
    script.dataset.zone = resolvedZoneId;
    script.setAttribute('data-zone', resolvedZoneId);
    script.src = resolvedScriptUrl;
    script.async = true;
    script.referrerPolicy = 'no-referrer-when-downgrade';
    script.setAttribute('data-isezerano-vignette', 'true');

    if (shouldSkipDuplicateOverlayScript(script)) {
      executedVignetteKeys.add(execKey);
      return;
    }

    reportAdRuntimeState('vignette', {
      scriptStatus: 'loading',
      adRequestMade: true,
      domFilled: false,
      zoneId: resolvedZoneId,
      scriptUrl: resolvedScriptUrl,
      detail: 'Loading Monetag Vignette script...'
    });

    script.onload = () => {
      reportAdRuntimeState('vignette', {
        scriptStatus: 'loaded',
        adRequestMade: true,
        domFilled: false,
        zoneId: resolvedZoneId,
        scriptUrl: resolvedScriptUrl,
        detail: 'Monetag Vignette script loaded; Monetag controls overlay display.'
      });
    };

    script.onerror = () => {
      script.remove();
      executedVignetteKeys.delete(execKey);
      releaseOverlayScriptKey(resolvedScriptUrl, resolvedZoneId);
      reportAdRuntimeState('vignette', {
        scriptStatus: 'error',
        adRequestMade: true,
        domFilled: false,
        zoneId: resolvedZoneId,
        scriptUrl: resolvedScriptUrl,
        detail: 'Vignette script failed to load (blocked by browser/adblocker or network error).'
      });
    };

    executedVignetteKeys.add(execKey);
    const targetParent =
      [document.documentElement, document.body].filter(Boolean).pop() || document.head;
    targetParent?.appendChild(script);
  }, [
    currentPage,
    isMobileViewport,
    adsSettings.masterEnabled,
    vignette.enabled,
    resolvedZoneId,
    resolvedScriptUrl,
    vignette.mobileEnabled,
    vignette.desktopEnabled
  ]);

  return null;
};
