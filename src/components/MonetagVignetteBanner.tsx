import React, { useEffect, useState } from 'react';
import { AdsSettings, VERIFIED_MONETAG_PRESETS } from '../types/platform';
import {
  getAdsSettings,
  getCachedAdsSettingsSync,
  subscribeToAdsSettings
} from '../services/siteSettingsService';
import {
  installIntrusivePopunderDomGuard,
  isSafeAdScriptUrl,
  normalizeVignetteAdConfig,
  releaseOverlayScriptKey,
  reportAdRuntimeState,
  shouldExecuteThirdPartyAdScripts,
  shouldSkipDuplicateOverlayScript
} from '../utils/inArticleAdUtils';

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
