import { initFirestoreAsync, getFirebaseAuthAsync } from '../config/firebase';
import {
  AdsSettings,
  DEFAULT_ADS_SETTINGS,
  DEFAULT_BELOW_ARTICLE_AD,
  DEFAULT_GLOBAL_AD_SCRIPT_CONFIG,
  DEFAULT_HOMEPAGE_IN_FEED_ADS_SETTINGS,
  DEFAULT_IN_ARTICLE_ADS_SETTINGS,
  DEFAULT_MONETAG_IN_PAGE_PUSH_CONFIG,
  DEFAULT_MONETAG_ONCLICK_CONFIG,
  DEFAULT_MONETAG_VIGNETTE_CONFIG,
  normalizeAdsDisplaySettings
} from '../types/platform';
import {
  extractLegacyInPagePushFromSnippet,
  extractLegacyVignetteFromSnippet,
  isSafeAdAssetOrClickUrl,
  isSafeAdScriptUrl,
  normalizeBelowArticleAdConfig,
  normalizeBelowHeaderAdConfig,
  normalizeGlobalAdScriptConfig,
  normalizeHomepageInFeedAdsSettings,
  normalizeInArticleAdsSettings,
  normalizeInPagePushAdConfig,
  normalizeOnclickAdConfig,
  normalizeStandardAdSlotConfig,
  normalizeVignetteAdConfig
} from '../utils/inArticleAdUtils';
import { isAuthorizedAdminEmail } from '../context/AuthContext';

// ==================== ADS SETTINGS ====================
const ADS_STORAGE_KEY = 'isezerano_ads_settings';

export const normalizeAdsSettingsPayload = (
  remoteData?: Partial<AdsSettings> | null
): AdsSettings => {
  if (!remoteData) {
    return {
      ...DEFAULT_ADS_SETTINGS,
      belowHeaderAd: normalizeStandardAdSlotConfig(
        DEFAULT_ADS_SETTINGS.belowHeaderAd,
        DEFAULT_ADS_SETTINGS.belowHeaderAd,
        true
      ),
      belowArticleAd: { ...DEFAULT_BELOW_ARTICLE_AD },
      aboveFooterAd: normalizeStandardAdSlotConfig(
        DEFAULT_ADS_SETTINGS.aboveFooterAd,
        DEFAULT_ADS_SETTINGS.aboveFooterAd,
        true
      ),
      vignetteAd: { ...DEFAULT_MONETAG_VIGNETTE_CONFIG },
      inPagePushAd: { ...DEFAULT_MONETAG_IN_PAGE_PUSH_CONFIG },
      onclickAd: { ...DEFAULT_MONETAG_ONCLICK_CONFIG },
      inArticleAds: {
        slot1: { ...DEFAULT_IN_ARTICLE_ADS_SETTINGS.slot1 },
        slot2: { ...DEFAULT_IN_ARTICLE_ADS_SETTINGS.slot2 },
        slot3: { ...DEFAULT_IN_ARTICLE_ADS_SETTINGS.slot3 }
      },
      homepageInFeedAds: {
        slot1: { ...DEFAULT_HOMEPAGE_IN_FEED_ADS_SETTINGS.slot1 },
        slot2: { ...DEFAULT_HOMEPAGE_IN_FEED_ADS_SETTINGS.slot2 },
        slot3: { ...DEFAULT_HOMEPAGE_IN_FEED_ADS_SETTINGS.slot3 }
      },
      globalScripts: { ...DEFAULT_GLOBAL_AD_SCRIPT_CONFIG },
      displaySettings: normalizeAdsDisplaySettings(DEFAULT_ADS_SETTINGS.displaySettings)
    };
  }

  let globalScripts = normalizeGlobalAdScriptConfig(remoteData.globalScripts, true);
  let belowHeaderAd = normalizeBelowHeaderAdConfig(remoteData.belowHeaderAd, false);

  let vignetteAd = normalizeVignetteAdConfig(remoteData.vignetteAd);
  if (remoteData.vignetteAd) {
    vignetteAd = {
      ...vignetteAd,
      zoneId: vignetteAd.zoneId || DEFAULT_MONETAG_VIGNETTE_CONFIG.zoneId,
      scriptUrl: vignetteAd.scriptUrl || DEFAULT_MONETAG_VIGNETTE_CONFIG.scriptUrl
    };
  } else {
    const fromGlobal = extractLegacyVignetteFromSnippet(globalScripts.code);
    const fromHeader = extractLegacyVignetteFromSnippet(belowHeaderAd.code);
    const extracted = fromGlobal || fromHeader;
    if (extracted) {
      vignetteAd = {
        enabled: Boolean(fromGlobal ? globalScripts.enabled : belowHeaderAd.enabled),
        zoneId: extracted.zoneId || DEFAULT_MONETAG_VIGNETTE_CONFIG.zoneId,
        scriptUrl: extracted.scriptUrl || DEFAULT_MONETAG_VIGNETTE_CONFIG.scriptUrl,
        mobileEnabled: fromGlobal ? globalScripts.mobileEnabled : true,
        desktopEnabled: fromGlobal ? globalScripts.desktopEnabled : true
      };
      if (fromGlobal) {
        globalScripts = { ...globalScripts, code: fromGlobal.cleanedRemainder };
      }
    }
  }

  const aboveFooterAd = normalizeStandardAdSlotConfig(
    remoteData.aboveFooterAd,
    DEFAULT_ADS_SETTINGS.aboveFooterAd,
    true
  );

  let inPagePushAd = normalizeInPagePushAdConfig(remoteData.inPagePushAd);
  if (!remoteData.inPagePushAd) {
    const fromHeader = extractLegacyInPagePushFromSnippet(belowHeaderAd.code);
    const fromFooter = extractLegacyInPagePushFromSnippet(aboveFooterAd.code);
    const fromGlobal = extractLegacyInPagePushFromSnippet(globalScripts.code);
    const extracted = fromHeader || fromFooter || fromGlobal;
    if (extracted) {
      inPagePushAd = {
        enabled: Boolean(
          fromHeader
            ? belowHeaderAd.enabled
            : fromFooter
            ? aboveFooterAd.enabled
            : globalScripts.enabled
        ),
        zoneId: extracted.zoneId,
        scriptUrl: extracted.scriptUrl,
        mobileEnabled: fromGlobal && !fromHeader && !fromFooter ? globalScripts.mobileEnabled : true,
        desktopEnabled: fromGlobal && !fromHeader && !fromFooter ? globalScripts.desktopEnabled : true
      };
      if (fromGlobal && !fromHeader && !fromFooter) {
        globalScripts = { ...globalScripts, code: fromGlobal.cleanedRemainder };
      }
    }
  }

  // Only remove Vignette or In-Page Push from Header Banner AFTER confirming dedicated section is configured
  const hasDedicatedVignette = Boolean(
    remoteData.vignetteAd && vignetteAd.zoneId && isSafeAdScriptUrl(vignetteAd.scriptUrl)
  );
  let strippedHeaderOverlay = false;
  if (hasDedicatedVignette) {
    const headerVignette = extractLegacyVignetteFromSnippet(belowHeaderAd.code);
    if (headerVignette) {
      strippedHeaderOverlay = true;
      const hasBannerFallback =
        belowHeaderAd.type === 'banner' && isSafeAdAssetOrClickUrl(belowHeaderAd.imageUrl);
      belowHeaderAd = {
        ...belowHeaderAd,
        code: headerVignette.cleanedRemainder,
        enabled:
          headerVignette.cleanedRemainder ||
          Boolean(belowHeaderAd.scriptUrl) ||
          hasBannerFallback
            ? belowHeaderAd.enabled
            : false
      };
    }
  }

  const hasDedicatedInPagePush = Boolean(
    remoteData.inPagePushAd && inPagePushAd.zoneId && isSafeAdScriptUrl(inPagePushAd.scriptUrl)
  );
  if (hasDedicatedInPagePush) {
    const headerInPagePush = extractLegacyInPagePushFromSnippet(belowHeaderAd.code);
    if (headerInPagePush) {
      strippedHeaderOverlay = true;
      const hasBannerFallback =
        belowHeaderAd.type === 'banner' && isSafeAdAssetOrClickUrl(belowHeaderAd.imageUrl);
      belowHeaderAd = {
        ...belowHeaderAd,
        code: headerInPagePush.cleanedRemainder,
        enabled:
          headerInPagePush.cleanedRemainder ||
          Boolean(belowHeaderAd.scriptUrl) ||
          hasBannerFallback
            ? belowHeaderAd.enabled
            : false
      };
    }
  }

  return {
    masterEnabled: remoteData.masterEnabled ?? DEFAULT_ADS_SETTINGS.masterEnabled,
    belowHeaderAd: normalizeBelowHeaderAdConfig(
      belowHeaderAd,
      hasDedicatedVignette || hasDedicatedInPagePush || strippedHeaderOverlay
    ),
    belowArticleAd: normalizeBelowArticleAdConfig(remoteData.belowArticleAd, true),
    aboveFooterAd,
    vignetteAd,
    inPagePushAd,
    onclickAd: normalizeOnclickAdConfig(remoteData.onclickAd),
    inArticleAds: normalizeInArticleAdsSettings(remoteData.inArticleAds, true),
    homepageInFeedAds: normalizeHomepageInFeedAdsSettings(remoteData.homepageInFeedAds, true),
    globalScripts,
    displaySettings: normalizeAdsDisplaySettings(remoteData.displaySettings),
    updatedAt: remoteData.updatedAt || new Date().toISOString(),
    updatedBy: remoteData.updatedBy || 'admin'
  };
};

export const hasCachedAdsSettingsSync = (): boolean => {
  if (typeof localStorage === 'undefined') return false;
  try {
    return Boolean(localStorage.getItem(ADS_STORAGE_KEY));
  } catch {
    return false;
  }
};

export const getCachedAdsSettingsSync = (): AdsSettings => {
  if (typeof localStorage === 'undefined') return DEFAULT_ADS_SETTINGS;
  try {
    const raw = localStorage.getItem(ADS_STORAGE_KEY);
    if (raw) {
      return normalizeAdsSettingsPayload(JSON.parse(raw));
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_ADS_SETTINGS;
};

let sharedAdsSettings: AdsSettings | null = null;
const sharedAdsSubscribers = new Set<(settings: AdsSettings) => void>();
let sharedAdsUnsubscribe: (() => void) | null = null;
let pendingAdsFetch: Promise<AdsSettings> | null = null;
let suppressAdsSnapshotForTests = false;
let lastAdsSyncSource: 'firestore' | 'local_fallback' | 'default' = 'default';
let lastBelowArticleVignetteStripped = false;
let lastBelowHeaderOverlayStripped = false;

export const getAdsSyncSource = (): 'firestore' | 'local_fallback' | 'default' => lastAdsSyncSource;
export const wasBelowArticleOverlayStripped = (): boolean => lastBelowArticleVignetteStripped;
export const wasBelowHeaderOverlayStripped = (): boolean => lastBelowHeaderOverlayStripped;

export const __resetAdsSettingsCacheForTests = (suppressSnapshot = false): void => {
  sharedAdsSettings = null;
  pendingAdsFetch = null;
  suppressAdsSnapshotForTests = suppressSnapshot;
  lastAdsSyncSource = 'default';
  lastBelowArticleVignetteStripped = false;
  lastBelowHeaderOverlayStripped = false;
  sharedAdsSubscribers.clear();
  if (sharedAdsUnsubscribe) {
    sharedAdsUnsubscribe();
    sharedAdsUnsubscribe = null;
  }
};

const parseFirestoreRestValue = (val: any): any => {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    return (val.arrayValue?.values || []).map(parseFirestoreRestValue);
  }
  if ('mapValue' in val) {
    const out: Record<string, any> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = parseFirestoreRestValue(v);
    }
    return out;
  }
  return undefined;
};

const stripUndefinedDeep = <T,>(value: T): T => {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
};

const fetchAdsSettingsViaRest = async (): Promise<Partial<AdsSettings> | null> => {
  if (typeof fetch !== 'function') return null;
  try {
    const res = await fetch(
      'https://firestore.googleapis.com/v1/projects/isezerano-news/databases/(default)/documents/appSettings/ads',
      { method: 'GET', cache: 'no-store' }
    );
    if (!res.ok) return null;
    const json = await res.json();
    if (!json?.fields) return null;
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(json.fields)) {
      out[k] = parseFirestoreRestValue(v);
    }
    return out as Partial<AdsSettings>;
  } catch {
    return null;
  }
};

const notifyAdsSubscribers = (settings: AdsSettings) => {
  sharedAdsSettings = settings;
  sharedAdsSubscribers.forEach((cb) => {
    try {
      cb(settings);
    } catch {
      // ignore subscriber callback error
    }
  });
};

export const getAdsSettings = async (forceRefresh = false): Promise<AdsSettings> => {
  if (sharedAdsSettings && !forceRefresh) {
    return sharedAdsSettings;
  }

  const localData = getCachedAdsSettingsSync();
  if (pendingAdsFetch && !forceRefresh) {
    return pendingAdsFetch;
  }

  pendingAdsFetch = (async () => {
    try {
      const restData = await fetchAdsSettingsViaRest();
      if (restData) {
        lastBelowArticleVignetteStripped = Boolean(
          restData.belowArticleAd &&
            (/(?:vignette\.min\.js|nap5k\.com\/tag\.min\.js|in-page-push|alwingulla\.com\/88\/tag\.min\.js|quge5\.com)/i.test(
              restData.belowArticleAd.code || ''
            ) ||
              /(?:vignette\.min\.js|nap5k\.com\/tag\.min\.js|in-page-push|quge5\.com)/i.test(
                restData.belowArticleAd.scriptUrl || ''
              ))
        );
        lastBelowHeaderOverlayStripped = Boolean(
          restData.belowHeaderAd &&
            (restData.vignetteAd || restData.inPagePushAd) &&
            (/(?:vignette\.min\.js|nap5k\.com\/tag\.min\.js|in-page-push|alwingulla\.com\/88\/tag\.min\.js|quge5\.com)/i.test(
              restData.belowHeaderAd.code || ''
            ) ||
              /(?:vignette\.min\.js|nap5k\.com\/tag\.min\.js|in-page-push|quge5\.com)/i.test(
                restData.belowHeaderAd.scriptUrl || ''
              ))
        );
        const merged = normalizeAdsSettingsPayload(restData);
        lastAdsSyncSource = 'firestore';
        try {
          localStorage.setItem(ADS_STORAGE_KEY, JSON.stringify(merged));
        } catch {
          // ignore
        }
        notifyAdsSubscribers(merged);
        return merged;
      }

      const db = await initFirestoreAsync();
      if (db) {
        const { doc, getDoc } = await import('firebase/firestore');
        const docRef = doc(db, 'appSettings', 'ads');
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          const snapData = snap.data() as Partial<AdsSettings>;
          lastBelowArticleVignetteStripped = Boolean(
            snapData.belowArticleAd &&
              (/(?:vignette\.min\.js|nap5k\.com\/tag\.min\.js|in-page-push|alwingulla\.com\/88\/tag\.min\.js|quge5\.com)/i.test(
                snapData.belowArticleAd.code || ''
              ) ||
                /(?:vignette\.min\.js|nap5k\.com\/tag\.min\.js|in-page-push|quge5\.com)/i.test(
                  snapData.belowArticleAd.scriptUrl || ''
                ))
          );
          lastBelowHeaderOverlayStripped = Boolean(
            snapData.belowHeaderAd &&
              (snapData.vignetteAd || snapData.inPagePushAd) &&
              (/(?:vignette\.min\.js|nap5k\.com\/tag\.min\.js|in-page-push|alwingulla\.com\/88\/tag\.min\.js|quge5\.com)/i.test(
                snapData.belowHeaderAd.code || ''
              ) ||
                /(?:vignette\.min\.js|nap5k\.com\/tag\.min\.js|in-page-push|quge5\.com)/i.test(
                  snapData.belowHeaderAd.scriptUrl || ''
                ))
          );
          const merged = normalizeAdsSettingsPayload(snapData);
          lastAdsSyncSource = 'firestore';
          try {
            localStorage.setItem(ADS_STORAGE_KEY, JSON.stringify(merged));
          } catch {
            // ignore
          }
          notifyAdsSubscribers(merged);
          return merged;
        }
      }
    } catch (err) {
      console.warn('Could not load ads settings from Firestore, using local fallback:', err);
    } finally {
      pendingAdsFetch = null;
    }
    lastAdsSyncSource = hasCachedAdsSettingsSync() ? 'local_fallback' : 'default';
    return localData;
  })();

  return pendingAdsFetch;
};

export const saveAdsSettings = async (
  settings: AdsSettings,
  adminUid: string
): Promise<{ success: boolean; error?: string; isLocalFallback?: boolean }> => {
  const auth = await getFirebaseAuthAsync();
  const currentUser = auth?.currentUser;
  if (!currentUser || !isAuthorizedAdminEmail(currentUser.email)) {
    return {
      success: false,
      error: 'Administrator Google authentication (twizerefelix90@gmail.com) is required to modify Ad settings.'
    };
  }

  const {
    aboveHeaderVideoAd: _removedObsoleteTopVideo,
    floatingVideoAd: _removedObsoleteFloatingVideo,
    inArticleVastVideoAd: _removedObsoleteVastVideo,
    ...cleanSettingsInput
  } = settings as AdsSettings & {
    aboveHeaderVideoAd?: unknown;
    floatingVideoAd?: unknown;
    inArticleVastVideoAd?: unknown;
  };

  const payload: AdsSettings = stripUndefinedDeep({
    ...cleanSettingsInput,
    belowHeaderAd: normalizeBelowHeaderAdConfig(settings.belowHeaderAd, true),
    belowArticleAd: normalizeBelowArticleAdConfig(settings.belowArticleAd, true),
    aboveFooterAd: normalizeStandardAdSlotConfig(
      settings.aboveFooterAd,
      DEFAULT_ADS_SETTINGS.aboveFooterAd,
      true
    ),
    vignetteAd: normalizeVignetteAdConfig(settings.vignetteAd),
    inPagePushAd: normalizeInPagePushAdConfig(settings.inPagePushAd),
    onclickAd: normalizeOnclickAdConfig(settings.onclickAd),
    inArticleAds: normalizeInArticleAdsSettings(settings.inArticleAds, true),
    homepageInFeedAds: normalizeHomepageInFeedAdsSettings(settings.homepageInFeedAds, true),
    globalScripts: normalizeGlobalAdScriptConfig(settings.globalScripts, true),
    displaySettings: normalizeAdsDisplaySettings(settings.displaySettings),
    updatedAt: new Date().toISOString(),
    updatedBy: adminUid
  });

  try {
    localStorage.setItem(ADS_STORAGE_KEY, JSON.stringify(payload));
  } catch (err) {
    console.error('Failed to cache ads settings locally:', err);
  }
  notifyAdsSubscribers(payload);

  const db = await initFirestoreAsync();
  if (db) {
    try {
      const { doc, setDoc, deleteField } = await import('firebase/firestore');
      const docRef = doc(db, 'appSettings', 'ads');
      await setDoc(
        docRef,
        {
          ...payload,
          aboveHeaderVideoAd: deleteField(),
          floatingVideoAd: deleteField(),
          inArticleVastVideoAd: deleteField()
        },
        { merge: true }
      );
      lastAdsSyncSource = 'firestore';
      lastBelowArticleVignetteStripped = false;
      lastBelowHeaderOverlayStripped = false;
      return { success: true };
    } catch (err: any) {
      console.warn('Could not save ads settings to Firestore:', err);
      lastAdsSyncSource = 'local_fallback';
      return {
        success: true,
        isLocalFallback: true,
        error: err?.message || 'Saved locally on this device. Deploy Firestore rules to sync across all devices.'
      };
    }
  }

  lastAdsSyncSource = 'local_fallback';
  return { success: true, isLocalFallback: true };
};

let pendingAdsSnapshotTimer: ReturnType<typeof setTimeout> | null = null;

export const subscribeToAdsSettings = (
  onUpdate: (settings: AdsSettings) => void
): (() => void) => {
  sharedAdsSubscribers.add(onUpdate);
  if (sharedAdsSettings) {
    onUpdate(sharedAdsSettings);
  }

  if (!sharedAdsUnsubscribe && !suppressAdsSnapshotForTests && !pendingAdsSnapshotTimer) {
    pendingAdsSnapshotTimer = setTimeout(() => {
      pendingAdsSnapshotTimer = null;
      if (sharedAdsSubscribers.size === 0 || sharedAdsUnsubscribe || suppressAdsSnapshotForTests) {
        return;
      }
      Promise.all([initFirestoreAsync(), import('firebase/firestore')])
        .then(([db, { doc, onSnapshot }]) => {
          if (!db || sharedAdsSubscribers.size === 0 || sharedAdsUnsubscribe || suppressAdsSnapshotForTests) {
            return;
          }
          const docRef = doc(db, 'appSettings', 'ads');
          sharedAdsUnsubscribe = onSnapshot(
            docRef,
            (snap) => {
              if (snap.exists()) {
                const merged = normalizeAdsSettingsPayload(snap.data() as Partial<AdsSettings>);
                try {
                  localStorage.setItem(ADS_STORAGE_KEY, JSON.stringify(merged));
                } catch {
                  // ignore
                }
                notifyAdsSubscribers(merged);
              }
            },
            (error) => {
              console.warn('Ads snapshot listener error:', error);
            }
          );
        })
        .catch((err) => {
          console.warn('Failed to subscribe to ads settings:', err);
        });
    }, 350);
  }

  return () => {
    sharedAdsSubscribers.delete(onUpdate);
    if (sharedAdsSubscribers.size === 0) {
      if (pendingAdsSnapshotTimer) {
        clearTimeout(pendingAdsSnapshotTimer);
        pendingAdsSnapshotTimer = null;
      }
      if (sharedAdsUnsubscribe) {
        sharedAdsUnsubscribe();
        sharedAdsUnsubscribe = null;
      }
    }
  };
};
