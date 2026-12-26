import {
  initFirestoreAsync,
  getFirebaseAuthAsync
} from '../config/firebase';
import {
  AdsSettings,
  DEFAULT_ADS_SETTINGS,
  DEFAULT_GLOBAL_AD_SCRIPT_CONFIG,
  DEFAULT_HOMEPAGE_IN_FEED_ADS_SETTINGS,
  DEFAULT_IN_ARTICLE_ADS_SETTINGS,
  DEFAULT_LESSON_PLAN_ADS_SETTINGS,
  DEFAULT_LESSON_PLAN_IN_PAGE_PUSH_CONFIG,
  DEFAULT_MONETAG_IN_PAGE_PUSH_CONFIG,
  DEFAULT_MONETAG_ONCLICK_CONFIG,
  DEFAULT_MONETAG_VIGNETTE_CONFIG,
  IN_PAGE_PUSH_POLICY_VERSION,
  normalizeAdsDisplaySettings,
  EditablePageId,
  WebsitePageContent
} from '../types/platform';
import {
  extractLegacyInPagePushFromSnippet,
  extractLegacyVignetteFromSnippet,
  normalizeGlobalAdScriptConfig,
  normalizeHomepageInFeedAdsSettings,
  normalizeInArticleAdsSettings,
  normalizeInPagePushAdConfig,
  normalizeLessonPlanAdsSettings,
  normalizeOnclickAdConfig,
  normalizeStandardAdSlotConfig,
  normalizeVignetteAdConfig
} from '../utils/articleAdInjector';
import {
  isAuthorizedAdminEmail
} from '../context/AuthContext';

// ==================== ADS SETTINGS ====================
const ADS_STORAGE_KEY = 'isezerano_ads_settings';

export const normalizeAdsSettingsPayload = (
  remoteData?: Partial<AdsSettings> | null
): AdsSettings => {
  if (!remoteData) {
    return {
      ...DEFAULT_ADS_SETTINGS,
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
      lessonPlanAds: {
        top: { ...DEFAULT_LESSON_PLAN_ADS_SETTINGS.top },
        bottom: { ...DEFAULT_LESSON_PLAN_ADS_SETTINGS.bottom },
        inPagePush: { ...DEFAULT_LESSON_PLAN_IN_PAGE_PUSH_CONFIG }
      },
      globalScripts: { ...DEFAULT_GLOBAL_AD_SCRIPT_CONFIG },
      displaySettings: normalizeAdsDisplaySettings(DEFAULT_ADS_SETTINGS.displaySettings)
    };
  }

  const legacyRemote = remoteData as Partial<AdsSettings> & {
    belowHeaderAd?: { enabled?: boolean; code?: string };
  };
  const legacyHeaderCode =
    typeof legacyRemote.belowHeaderAd?.code === 'string' ? legacyRemote.belowHeaderAd.code : '';
  const legacyHeaderEnabled = Boolean(legacyRemote.belowHeaderAd?.enabled);

  let globalScripts = normalizeGlobalAdScriptConfig(remoteData.globalScripts, true);

  let vignetteAd = normalizeVignetteAdConfig(remoteData.vignetteAd);
  if (remoteData.vignetteAd) {
    vignetteAd = {
      ...vignetteAd,
      zoneId: vignetteAd.zoneId || DEFAULT_MONETAG_VIGNETTE_CONFIG.zoneId,
      scriptUrl: vignetteAd.scriptUrl || DEFAULT_MONETAG_VIGNETTE_CONFIG.scriptUrl
    };
  } else {
    const fromGlobal = extractLegacyVignetteFromSnippet(globalScripts.code);
    const fromHeader = extractLegacyVignetteFromSnippet(legacyHeaderCode);
    const extracted = fromGlobal || fromHeader;
    if (extracted) {
      vignetteAd = {
        enabled: Boolean(fromGlobal ? globalScripts.enabled : legacyHeaderEnabled),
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
    const fromHeader = extractLegacyInPagePushFromSnippet(legacyHeaderCode);
    const fromFooter = extractLegacyInPagePushFromSnippet(aboveFooterAd.code);
    const fromGlobal = extractLegacyInPagePushFromSnippet(globalScripts.code);
    const extracted = fromHeader || fromFooter || fromGlobal;
    if (extracted) {
      inPagePushAd = {
        enabled: false,
        zoneId: extracted.zoneId,
        scriptUrl: extracted.scriptUrl,
        mobileEnabled: fromGlobal && !fromHeader && !fromFooter ? globalScripts.mobileEnabled : true,
        desktopEnabled: fromGlobal && !fromHeader && !fromFooter ? globalScripts.desktopEnabled : true,
        policyVersion: IN_PAGE_PUSH_POLICY_VERSION
      };
      if (fromGlobal && !fromHeader && !fromFooter) {
        globalScripts = { ...globalScripts, code: fromGlobal.cleanedRemainder };
      }
    }
  }

  return {
    masterEnabled: remoteData.masterEnabled ?? DEFAULT_ADS_SETTINGS.masterEnabled,
    aboveFooterAd,
    vignetteAd,
    inPagePushAd,
    onclickAd: normalizeOnclickAdConfig(remoteData.onclickAd),
    inArticleAds: normalizeInArticleAdsSettings(remoteData.inArticleAds, true),
    homepageInFeedAds: normalizeHomepageInFeedAdsSettings(remoteData.homepageInFeedAds, true),
    lessonPlanAds: normalizeLessonPlanAdsSettings(remoteData.lessonPlanAds, true),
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

export const getAdsSyncSource = (): 'firestore' | 'local_fallback' | 'default' => lastAdsSyncSource;

export const __resetAdsSettingsCacheForTests = (suppressSnapshot = false): void => {
  sharedAdsSettings = null;
  pendingAdsFetch = null;
  suppressAdsSnapshotForTests = suppressSnapshot;
  lastAdsSyncSource = 'default';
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
    belowHeaderAd: _removedObsoleteBelowHeader,
    belowArticleAd: _removedObsoleteBelowArticle,
    ...cleanSettingsInput
  } = settings as AdsSettings & {
    aboveHeaderVideoAd?: unknown;
    floatingVideoAd?: unknown;
    inArticleVastVideoAd?: unknown;
    belowHeaderAd?: unknown;
    belowArticleAd?: unknown;
  };

  const payload: AdsSettings = stripUndefinedDeep({
    ...cleanSettingsInput,
    aboveFooterAd: normalizeStandardAdSlotConfig(
      settings.aboveFooterAd,
      DEFAULT_ADS_SETTINGS.aboveFooterAd,
      true
    ),
    vignetteAd: normalizeVignetteAdConfig(settings.vignetteAd),
    inPagePushAd: normalizeInPagePushAdConfig({
      ...(settings.inPagePushAd || DEFAULT_MONETAG_IN_PAGE_PUSH_CONFIG),
      policyVersion: IN_PAGE_PUSH_POLICY_VERSION
    }),
    onclickAd: normalizeOnclickAdConfig(settings.onclickAd),
    inArticleAds: normalizeInArticleAdsSettings(settings.inArticleAds, true),
    homepageInFeedAds: normalizeHomepageInFeedAdsSettings(settings.homepageInFeedAds, true),
    lessonPlanAds: normalizeLessonPlanAdsSettings(settings.lessonPlanAds, true),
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
          inArticleVastVideoAd: deleteField(),
          belowHeaderAd: deleteField(),
          belowArticleAd: deleteField()
        },
        { merge: true }
      );
      lastAdsSyncSource = 'firestore';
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

// --- Merged from src/services/websitePagesService.ts ---

const PAGE_STORAGE_PREFIX = 'isezerano_page_v2_';
const LEGACY_PAGE_STORAGE_PREFIX = 'isezerano_page_v1_';

export const DEFAULT_PAGES_CONTENT: Record<EditablePageId, WebsitePageContent> = {
  home: {
    id: 'home',
    pageName: 'Homepage & Hero',
    badge: 'ISEZERANO ONLINE Newsroom',
    title: 'Trusted News, Analysis & Community Stories',
    subtitle: 'Read verified breaking news, national reports, analysis, and official public announcements updated daily on ISEZERANO ONLINE.',
    highlightBox: {
      enabled: false,
      badge: '',
      title: '',
      content: ''
    },
    sections: [],
    isPublished: true,
    lastUpdated: new Date().toISOString(),
    updatedBy: 'system'
  },

  about: {
    id: 'about',
    pageName: 'About Us',
    badge: '',
    title: '',
    subtitle: '',
    bodyHtml: '',
    highlightBox: {
      enabled: false,
      badge: '',
      title: '',
      content: ''
    },
    sections: [],
    isPublished: false,
    lastUpdated: '',
    updatedBy: ''
  },

  contact: {
    id: 'contact',
    pageName: 'Contact Us',
    badge: '',
    title: '',
    subtitle: '',
    bodyHtml: '',
    showContactForm: false,
    highlightBox: {
      enabled: false,
      badge: '',
      title: '',
      content: ''
    },
    contactData: {
      schoolName: '',
      address: '',
      email: '',
      phone: '',
      whatsapp: '',
      workingHours: ''
    },
    sections: [],
    isPublished: false,
    lastUpdated: '',
    updatedBy: ''
  },

  privacy: {
    id: 'privacy',
    pageName: 'Privacy Policy',
    badge: '',
    title: '',
    subtitle: '',
    bodyHtml: '',
    highlightBox: {
      enabled: false,
      badge: '',
      title: '',
      content: ''
    },
    sections: [],
    isPublished: false,
    lastUpdated: '',
    updatedBy: ''
  },

  terms: {
    id: 'terms',
    pageName: 'Terms & Conditions',
    badge: '',
    title: '',
    subtitle: '',
    bodyHtml: '',
    highlightBox: {
      enabled: false,
      badge: '',
      title: '',
      content: ''
    },
    sections: [],
    isPublished: false,
    lastUpdated: '',
    updatedBy: ''
  }
};

export function sanitizeStaticPageHtml(html: string): string {
  if (!html || typeof html !== 'string') return '';
  let clean = html
    .replace(/<\s*(script|iframe|object|embed|style|link|meta|base|form)[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|iframe|object|embed|style|link|meta|base|form)[^>]*\/?\s*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data:text\/html)[^"']*\2/gi, '$1="#"');
  return clean.trim();
}

export function isRichHtmlEmpty(html?: string): boolean {
  if (!html || typeof html !== 'string') return true;
  if (/<img\b/i.test(html)) return false;
  const textOnly = html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\u200B/g, '')
    .trim();
  return textOnly.length === 0;
}

export function hasStaticPageContent(content: WebsitePageContent): boolean {
  const hasHighlight =
    Boolean(content.highlightBox?.enabled) &&
    Boolean(
      content.highlightBox?.badge?.trim() ||
        content.highlightBox?.title?.trim() ||
        content.highlightBox?.content?.trim()
    );
  const hasSections = (content.sections || []).some(
    (s) =>
      Boolean(s.title?.trim()) ||
      Boolean(s.content?.trim()) ||
      (Array.isArray(s.bullets) && s.bullets.some((b) => Boolean(b?.trim())))
  );
  const hasContactDetails =
    content.id === 'contact' &&
    Boolean(
      content.showContactForm ||
        content.contactData?.schoolName?.trim() ||
        content.contactData?.address?.trim() ||
        content.contactData?.phone?.trim() ||
        content.contactData?.whatsapp?.trim() ||
        content.contactData?.email?.trim() ||
        content.contactData?.workingHours?.trim()
    );

  return (
    Boolean(content.badge?.trim()) ||
    Boolean(content.title?.trim()) ||
    Boolean(content.subtitle?.trim()) ||
    !isRichHtmlEmpty(content.bodyHtml) ||
    hasHighlight ||
    hasSections ||
    hasContactDetails
  );
}

function isLegacySystemStaticRecord(pageId: EditablePageId, remote: Partial<WebsitePageContent>): boolean {
  if (pageId === 'home') return false;
  if (remote.updatedBy === 'system') return true;
  return false;
}

function normalizeLoadedPage(pageId: EditablePageId, remote: Partial<WebsitePageContent>): WebsitePageContent {
  if (isLegacySystemStaticRecord(pageId, remote)) {
    return { ...DEFAULT_PAGES_CONTENT[pageId] };
  }
  const merged: WebsitePageContent = {
    ...DEFAULT_PAGES_CONTENT[pageId],
    ...remote,
    id: pageId,
    bodyHtml: sanitizeStaticPageHtml(remote.bodyHtml || '')
  };
  return merged;
}

function stripUndefinedDeepForPages<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeepForPages(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        cleaned[key] = stripUndefinedDeepForPages(val);
      }
    }
    return cleaned as T;
  }
  return value;
}

/**
 * Fetch published content for a given page with localStorage cache and fallback to defaults
 */
export const getPageContent = async (pageId: EditablePageId): Promise<WebsitePageContent> => {
  try {
    localStorage.removeItem(`${LEGACY_PAGE_STORAGE_PREFIX}${pageId}`);
  } catch {
    // ignore
  }

  const db = await initFirestoreAsync();
  if (db) {
    try {
      const { doc, getDoc } = await import('firebase/firestore');
      const docRef = doc(db, 'website_pages', pageId);
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const remote = snap.data() as WebsitePageContent;
        const normalized = normalizeLoadedPage(pageId, remote);
        try {
          localStorage.setItem(`${PAGE_STORAGE_PREFIX}${pageId}`, JSON.stringify(normalized));
        } catch {
          // ignore cache error
        }
        return normalized;
      }
    } catch (err) {
      console.warn(`Could not fetch page "${pageId}" from Firestore, using cache:`, err);
    }
  }

  // Fallback to localStorage cache
  try {
    const cached = localStorage.getItem(`${PAGE_STORAGE_PREFIX}${pageId}`);
    if (cached) {
      const parsed = JSON.parse(cached) as Partial<WebsitePageContent>;
      return normalizeLoadedPage(pageId, parsed);
    }
  } catch {
    // ignore
  }

  return DEFAULT_PAGES_CONTENT[pageId];
};

/**
 * Fetch all editable pages content
 */
export const getAllPagesContent = async (): Promise<Record<EditablePageId, WebsitePageContent>> => {
  const pageIds: EditablePageId[] = ['home', 'about', 'contact', 'privacy', 'terms'];
  const results = await Promise.all(pageIds.map(id => getPageContent(id)));
  
  return {
    home: results[0],
    about: results[1],
    contact: results[2],
    privacy: results[3],
    terms: results[4]
  };
};

/**
 * Real-time subscription to published page updates.
 * Any update published on another device appears instantly without refresh.
 */
export const subscribeToPageContent = (
  pageId: EditablePageId,
  onUpdate: (page: WebsitePageContent) => void
): (() => void) => {
  let cancelled = false;
  let unsubscribe = () => {};

  Promise.all([initFirestoreAsync(), import('firebase/firestore')])
    .then(([db, { doc, onSnapshot }]) => {
      if (cancelled || !db) return;
      const docRef = doc(db, 'website_pages', pageId);
      unsubscribe = onSnapshot(
        docRef,
        (snap) => {
          if (snap.exists()) {
            const remote = snap.data() as WebsitePageContent;
            const normalized = normalizeLoadedPage(pageId, remote);
            try {
              localStorage.setItem(`${PAGE_STORAGE_PREFIX}${pageId}`, JSON.stringify(normalized));
            } catch {
              // ignore
            }
            onUpdate(normalized);
          }
        },
        (error) => {
          console.warn(`Real-time subscription error for page ${pageId}:`, error);
        }
      );
    })
    .catch((err) => {
      console.warn(`Failed to attach snapshot listener for page ${pageId}:`, err);
    });

  return () => {
    cancelled = true;
    unsubscribe();
  };
};

/**
 * Save page content to Firestore and cache
 * Requires verified Administrator privileges enforced by Firestore Security Rules
 */
export const savePageContent = async (
  page: WebsitePageContent,
  adminUid: string,
  publish: boolean = true
): Promise<{ success: boolean; error?: string; isLocalOnly?: boolean; warning?: string }> => {
  const cleanHtml = sanitizeStaticPageHtml(page.bodyHtml || '');
  const updatedPage = stripUndefinedDeepForPages<WebsitePageContent>({
    ...page,
    bodyHtml: isRichHtmlEmpty(cleanHtml) ? '' : cleanHtml,
    isPublished: publish,
    lastUpdated: new Date().toISOString(),
    updatedBy: adminUid
  });

  // Always update local storage first so user edits are NEVER lost
  try {
    localStorage.setItem(`${PAGE_STORAGE_PREFIX}${page.id}`, JSON.stringify(updatedPage));
  } catch (cacheErr) {
    console.warn('Failed to cache page in localStorage:', cacheErr);
  }

  // Notify public views of live update immediately on this browser
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('website_pages_updated', {
        detail: { pageId: page.id, page: updatedPage }
      })
    );
  }

  const db = await initFirestoreAsync();
  if (db) {
    try {
      const { doc, setDoc } = await import('firebase/firestore');
      const docRef = doc(db, 'website_pages', page.id);
      await setDoc(docRef, updatedPage);
      return { success: true };
    } catch (err: any) {
      console.warn(`Firestore write warning for page "${page.id}":`, err?.code || err?.message);
      const isPermissionDenied = err?.code === 'permission-denied' || 
        (err?.message && (err.message.includes('permission') || err.message.includes('Permission')));

      if (isPermissionDenied) {
        return {
          success: true,
          isLocalOnly: true,
          warning: 'Saved locally on this device. (Cloud sync requires publishing the updated firestore.rules in Firebase Console).'
        };
      }

      return {
        success: true,
        isLocalOnly: true,
        warning: `Saved locally on this device. (Cloud sync notice: ${err?.message || 'Server connection error'})`
      };
    }
  }

  return { success: true, isLocalOnly: true };
};

/**
 * Reset a page to its default state (empty for static info pages, preset for homepage)
 */
export const restorePageDefaults = async (
  pageId: EditablePageId,
  adminUid: string
): Promise<{ success: boolean; error?: string }> => {
  const original = {
    ...DEFAULT_PAGES_CONTENT[pageId],
    lastUpdated: new Date().toISOString(),
    updatedBy: adminUid
  };
  return savePageContent(original, adminUid, pageId === 'home');
};
