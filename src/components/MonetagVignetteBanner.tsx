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
 * - Loads at most once per session/config across React SPA navigation
 * - Excluded from /admin and administrative routes
 * - Cleans up if disabled in Admin or Master Ads is turned off
 * - Supports both desktop and mobile viewports per Admin device toggles
 * - Suppresses execution inside cross-origin/local preview iframes
 */
export const MonetagVignetteBanner: React.FC<MonetagVignetteBannerProps> = ({ currentPage }) => {
  const [adsSettings, setAdsSettings] = useState<AdsSettings>(() => getCachedAdsSettingsSync());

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

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const vignette = normalizeVignetteAdConfig(adsSettings.vignetteAd);
  const resolvedZoneId = vignette.zoneId || VERIFIED_MONETAG_PRESETS.vignette.zoneId;
  const resolvedScriptUrl = vignette.scriptUrl || VERIFIED_MONETAG_PRESETS.vignette.scriptUrl;

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const isAdminRoute =
      currentPage === 'admin' || window.location.pathname.toLowerCase().startsWith('/admin');

    const cleanupInjectedVignette = () => {
      document
        .querySelectorAll('script[data-isezerano-vignette="true"]')
        .forEach((node) => node.remove());
      executedVignetteKeys.clear();
    };

    if (isAdminRoute) {
      cleanupInjectedVignette();
      return;
    }

    installIntrusivePopunderDomGuard();

    if (!shouldExecuteThirdPartyAdScripts()) return;
    if (!adsSettings.masterEnabled || !vignette.enabled) {
      cleanupInjectedVignette();
      return;
    }
    if (!resolvedScriptUrl || !isSafeAdScriptUrl(resolvedScriptUrl)) return;

    const isMobileViewport = window.innerWidth < 768;
    if (isMobileViewport && !vignette.mobileEnabled) return;
    if (!isMobileViewport && !vignette.desktopEnabled) return;

    const execKey = `${resolvedScriptUrl}::zone:${resolvedZoneId}`;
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

    script.onerror = () => {
      script.remove();
    };

    executedVignetteKeys.add(execKey);
    const targetParent =
      [document.documentElement, document.body].filter(Boolean).pop() || document.head;
    targetParent?.appendChild(script);
  }, [
    currentPage,
    adsSettings.masterEnabled,
    vignette.enabled,
    resolvedZoneId,
    resolvedScriptUrl,
    vignette.mobileEnabled,
    vignette.desktopEnabled
  ]);

  return null;
};
