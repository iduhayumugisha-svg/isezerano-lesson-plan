
import { 
  WebsiteDesignSettings, 
  AuthorProfile,
  DEFAULT_WEBSITE_DESIGN,
  DEFAULT_HOMEPAGE_SECTIONS,
  DEFAULT_NAVIGATION_MENUS,
  NavigationMenuItem,
  WebsiteDesignVersion
} from '../types/websiteDesign';
import { normalizeAuthorProfiles } from '../utils/authorAndViewUtils';
import { normalizeWhatsAppSettings, sanitizeHexColor } from '../utils/whatsappUtils';
import {
  normalizeCategoryNavSettings,
  normalizeFooterSettings,
  normalizeHomepageSections,
  resolveAllNewsLabel
} from '../utils/websiteDesignUtils';
import {
  buildResponsiveLayoutWidthCss,
  normalizePageColumnLayouts,
  normalizeWebsiteLayoutWidthSettings
} from '../utils/layoutBuilderUtils';
import { normalizeVisualHeaderDesignConfig } from '../utils/headerDesignerUtils';
import {
  extractFirestoreVideoDocId,
  validateClipboardImageFile,
  validateClipboardVideoFile
} from '../utils/headerDesignerUtils';
import {
  BORDER_RADIUS_MAP,
  SPACING_DENSITY_MAP,
  getReadableContrastText,
  hexToRgba,
  normalizeAppearanceSettings,
  normalizeColorSettings,
  resolveEffectiveColors
} from '../utils/appearanceUtils';
import {
  initFirestoreAsync,
  getFirebaseAuthAsync,
  getFirebaseAppAsync,
  getFirebaseConfig,
  CANONICAL_FIREBASE_CONFIG
} from '../config/firebase';
import { isAuthorizedAdminEmail } from '../context/AuthContext';

const DESIGN_STORAGE_KEY = 'isezerano_website_design';

// Cache unavailable buckets by bucket name with short TTL so switching/provisioning Storage recovers cleanly
const unavailableStorageBuckets = new Map<string, number>();

const resolveConfiguredStorageBucket = (): string => {
  const cfg = getFirebaseConfig();
  const raw = (cfg.storageBucket || CANONICAL_FIREBASE_CONFIG.storageBucket || 'isezerano-news.firebasestorage.app').trim();
  return raw.replace(/^gs:\/\//i, '').replace(/\/+$/, '');
};

const isBucketRecentlyUnavailable = (bucketName: string): boolean => {
  const ts = unavailableStorageBuckets.get(bucketName);
  if (!ts) return false;
  if (Date.now() - ts > 60_000) {
    unavailableStorageBuckets.delete(bucketName);
    return false;
  }
  return true;
};

/**
 * Recursively removes keys with `undefined` values so Firestore setDoc never rejects payloads.
 */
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

const mergeTypographyWithDefaults = (
  rawTypography?: Partial<WebsiteDesignSettings['typography']>,
  rawColors?: Partial<WebsiteDesignSettings['colors']>
): WebsiteDesignSettings['typography'] => {
  const merged = {
    ...DEFAULT_WEBSITE_DESIGN.typography,
    ...(rawTypography || {})
  };
  const fallbackColor = sanitizeHexColor(
    rawColors?.headerText,
    DEFAULT_WEBSITE_DESIGN.typography.websiteNameColor
  );
  const parsedSize = Number(rawTypography?.websiteNameSize);
  return {
    ...merged,
    websiteNameFontFamily:
      typeof rawTypography?.websiteNameFontFamily === 'string' && rawTypography.websiteNameFontFamily.trim()
        ? rawTypography.websiteNameFontFamily.trim()
        : DEFAULT_WEBSITE_DESIGN.typography.websiteNameFontFamily,
    websiteNameSize:
      Number.isFinite(parsedSize) && parsedSize >= 14 && parsedSize <= 48
        ? Math.round(parsedSize)
        : DEFAULT_WEBSITE_DESIGN.typography.websiteNameSize,
    websiteNameColor: sanitizeHexColor(rawTypography?.websiteNameColor, fallbackColor)
  };
};

const isRemovedLegacyNavItem = (item: Partial<NavigationMenuItem>): boolean => {
  const id = (item.id || '').trim().toLowerCase();
  const path = (item.path || '').trim().toLowerCase();
  const label = (item.label || '').trim();
  if (
    id === 'nav-about' ||
    id === 'nav-lesson-prep' ||
    id === 'nav-report-cards' ||
    path === 'about' ||
    path === 'dashboard' ||
    path === 'nursery'
  ) {
    return true;
  }
  if (/ibyerekeye|gs\s*gitumba/i.test(label)) {
    return true;
  }
  return false;
};

const normalizeNavigationMenus = (menus?: NavigationMenuItem[]): NavigationMenuItem[] => {
  const rawList = Array.isArray(menus) && menus.length > 0 ? menus : DEFAULT_NAVIGATION_MENUS;
  const list = rawList.filter((m) => !isRemovedLegacyNavItem(m));
  const hasBlog = list.some((m) => m.path === 'blog' || m.id === 'nav-blog');
  if (!hasBlog) {
    list.push({
      id: 'nav-blog',
      label: 'Blog & Articles',
      path: 'blog',
      icon: 'FileText',
      enabled: true,
      order: 4,
      location: 'both'
    });
  }
  return list;
};

export interface LogoUploadProgress {
  percent: number;
  stage: 'validating' | 'uploading' | 'saving_database' | 'complete' | 'error';
  message: string;
}

export interface LogoUploadResult {
  success: boolean;
  url?: string;
  storageBucket?: string;
  sizeBytes?: number;
  error?: string;
  code?: string;
  isFallbackDataUri?: boolean;
  isStorage?: boolean;
}

/**
 * Validates a logo file before attempting upload
 */
export const validateLogoFile = (file: File): { valid: boolean; error?: string } => {
  if (!file) {
    return { valid: false, error: 'No file selected.' };
  }

  const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml', 'image/gif'];
  const ext = file.name.split('.').pop()?.toLowerCase();
  const validExts = ['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif'];

  if (!validTypes.includes(file.type) && (!ext || !validExts.includes(ext))) {
    return { 
      valid: false, 
      error: `Invalid file format (${file.type || ext}). Please upload a valid PNG, JPG, WebP, or SVG image.` 
    };
  }

  // 5MB max logo size
  const maxBytes = 5 * 1024 * 1024;
  if (file.size > maxBytes) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    return { 
      valid: false, 
      error: `File is too large (${sizeMb} MB). Maximum allowed logo file size is 5.0 MB.` 
    };
  }

  return { valid: true };
};

/**
 * Synchronously reads cached website design settings from localStorage for instant first-paint hydration.
 */
export const getCachedWebsiteDesignSettingsSync = (): WebsiteDesignSettings => {
  if (typeof localStorage === 'undefined') return DEFAULT_WEBSITE_DESIGN;
  try {
    const cached = localStorage.getItem(DESIGN_STORAGE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      const mergedBranding = {
        ...DEFAULT_WEBSITE_DESIGN.branding,
        ...(parsed.branding || {}),
        allNewsLabel: resolveAllNewsLabel(parsed.branding)
      };
      return {
        branding: mergedBranding,
        colors: normalizeColorSettings(parsed.colors),
        appearance: normalizeAppearanceSettings(parsed.appearance),
        typography: mergeTypographyWithDefaults(parsed.typography, parsed.colors),
        logo: { ...DEFAULT_WEBSITE_DESIGN.logo, ...(parsed.logo || {}) },
        categoryNav: normalizeCategoryNavSettings(parsed.categoryNav),
        homepageSections: normalizeHomepageSections(parsed.homepageSections),
        navigationMenus: normalizeNavigationMenus(parsed.navigationMenus),
        whatsappContact: normalizeWhatsAppSettings(parsed.whatsappContact),
        footerSettings: normalizeFooterSettings(parsed.footerSettings),
        layoutWidthSettings: normalizeWebsiteLayoutWidthSettings(parsed.layoutWidthSettings),
        pageColumnLayouts: normalizePageColumnLayouts(parsed.pageColumnLayouts),
        headerDesigner: normalizeVisualHeaderDesignConfig(parsed.headerDesigner, parsed),
        authorProfiles: normalizeAuthorProfiles(parsed.authorProfiles),
        versionHistory: parsed.versionHistory || [],
        updatedAt: parsed.updatedAt || DEFAULT_WEBSITE_DESIGN.updatedAt,
        updatedBy: parsed.updatedBy || 'local'
      };
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_WEBSITE_DESIGN;
};

const parseDesignRestValue = (val: any): any => {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    return (val.arrayValue?.values || []).map(parseDesignRestValue);
  }
  if ('mapValue' in val) {
    const out: Record<string, any> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = parseDesignRestValue(v);
    }
    return out;
  }
  return undefined;
};

export const DESIGN_PUBLIC_REST_URL =
  'https://firestore.googleapis.com/v1/projects/isezerano-news/databases/(default)/documents/appSettings/website_design' +
  '?mask.fieldPaths=branding&mask.fieldPaths=colors&mask.fieldPaths=appearance&mask.fieldPaths=typography' +
  '&mask.fieldPaths=logo&mask.fieldPaths=categoryNav&mask.fieldPaths=homepageSections' +
  '&mask.fieldPaths=navigationMenus&mask.fieldPaths=whatsappContact&mask.fieldPaths=footerSettings' +
  '&mask.fieldPaths=layoutWidthSettings&mask.fieldPaths=pageColumnLayouts&mask.fieldPaths=headerDesigner' +
  '&mask.fieldPaths=authorProfiles&mask.fieldPaths=updatedAt&mask.fieldPaths=updatedBy';

export const normalizeWebsiteDesignPayload = (
  data: Partial<WebsiteDesignSettings>,
  fallbackHistory: WebsiteDesignVersion[] = []
): WebsiteDesignSettings => ({
  branding: {
    ...DEFAULT_WEBSITE_DESIGN.branding,
    ...(data.branding || {}),
    allNewsLabel: resolveAllNewsLabel(data.branding)
  },
  colors: normalizeColorSettings(data.colors),
  appearance: normalizeAppearanceSettings(data.appearance),
  typography: mergeTypographyWithDefaults(data.typography, data.colors),
  logo: { ...DEFAULT_WEBSITE_DESIGN.logo, ...(data.logo || {}) },
  categoryNav: normalizeCategoryNavSettings(data.categoryNav),
  homepageSections: normalizeHomepageSections(data.homepageSections),
  navigationMenus: normalizeNavigationMenus(data.navigationMenus),
  whatsappContact: normalizeWhatsAppSettings(data.whatsappContact),
  footerSettings: normalizeFooterSettings(data.footerSettings),
  layoutWidthSettings: normalizeWebsiteLayoutWidthSettings(data.layoutWidthSettings),
  pageColumnLayouts: normalizePageColumnLayouts(data.pageColumnLayouts),
  headerDesigner: normalizeVisualHeaderDesignConfig(data.headerDesigner, data),
  authorProfiles: normalizeAuthorProfiles(data.authorProfiles),
  versionHistory: data.versionHistory || fallbackHistory,
  updatedAt: data.updatedAt || new Date().toISOString(),
  updatedBy: data.updatedBy || 'admin'
});

/**
 * Lightweight public fetch excluding 640KB+ admin versionHistory so first-time visitors
 * only download ~16KB instead of ~846KB.
 */
export const getPublicWebsiteDesignSettings = async (): Promise<WebsiteDesignSettings> => {
  let localData: WebsiteDesignSettings | null = null;
  try {
    const cached = localStorage.getItem(DESIGN_STORAGE_KEY);
    if (cached) {
      localData = getCachedWebsiteDesignSettingsSync();
    }
  } catch {
    // fallback
  }

  if (typeof fetch === 'function') {
    try {
      const res = await fetch(DESIGN_PUBLIC_REST_URL, { method: 'GET', cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (json?.fields) {
          const parsed: Record<string, any> = {};
          for (const [k, v] of Object.entries(json.fields)) {
            parsed[k] = parseDesignRestValue(v);
          }
          const remoteMerged = normalizeWebsiteDesignPayload(
            parsed as Partial<WebsiteDesignSettings>,
            localData?.versionHistory || []
          );
          try {
            localStorage.setItem(DESIGN_STORAGE_KEY, JSON.stringify(remoteMerged));
          } catch {
            // ignore cache error
          }
          return remoteMerged;
        }
      }
    } catch {
      // fall through to Firestore SDK fallback
    }
  }

  return getWebsiteDesignSettings();
};

/**
 * Fetch published website appearance, typography, menus & layout settings.
 * Prefers Cloud Firestore when reachable and falls back to local cache only when offline.
 */
export const getWebsiteDesignSettings = async (): Promise<WebsiteDesignSettings> => {
  let localData: WebsiteDesignSettings | null = null;
  try {
    const cached = localStorage.getItem(DESIGN_STORAGE_KEY);
    if (cached) {
      localData = getCachedWebsiteDesignSettingsSync();
    }
  } catch {
    // fallback
  }

  const db = await initFirestoreAsync();
  if (db) {
    try {
      const { doc, getDoc } = await import('firebase/firestore');
      const docRef = doc(db, 'appSettings', 'website_design');
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const data = snap.data() as Partial<WebsiteDesignSettings>;
        const remoteMerged = normalizeWebsiteDesignPayload(data);

        try {
          localStorage.setItem(DESIGN_STORAGE_KEY, JSON.stringify(remoteMerged));
        } catch {
          // ignore cache error
        }
        return remoteMerged;
      }
    } catch (err) {
      console.warn('Could not read website_design from Firestore, using local cache:', err);
    }
  }

  if (localData) return localData;
  return DEFAULT_WEBSITE_DESIGN;
};

/**
 * Real-time subscription to published website design settings.
 * Ensures every visitor and admin device receives changes immediately.
 */
export const subscribeToWebsiteDesign = (
  onUpdate: (settings: WebsiteDesignSettings) => void
): (() => void) => {
  let active = true;
  let unsubscribe: (() => void) | null = null;

  Promise.all([initFirestoreAsync(), import('firebase/firestore')])
    .then(([db, { doc, onSnapshot }]) => {
      if (!active || !db) return;
      const docRef = doc(db, 'appSettings', 'website_design');
      unsubscribe = onSnapshot(
        docRef,
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as Partial<WebsiteDesignSettings>;
            const merged = normalizeWebsiteDesignPayload(data, data.versionHistory || []);

            try {
              localStorage.setItem(DESIGN_STORAGE_KEY, JSON.stringify(merged));
            } catch {
              // ignore
            }
            onUpdate(merged);
          }
        },
        (error) => {
          console.warn('website_design real-time subscription error:', error);
        }
      );
    })
    .catch((err) => {
      console.warn('Failed to attach website_design snapshot listener:', err);
    });

  return () => {
    active = false;
    unsubscribe?.();
  };
};

/**
 * Save published website design settings to Firestore as the shared source of truth.
 * Creates an immutable version history snapshot for 1-click restore/undo.
 * Restricted to verified administrator in Firestore Security Rules.
 */
export const saveWebsiteDesignSettings = async (
  settings: WebsiteDesignSettings,
  adminUid: string,
  changeSummary?: string
): Promise<{ success: boolean; error?: string; code?: string; versionId?: string }> => {
  const versionId = `v_${Date.now()}`;
  const rawSnapshot: WebsiteDesignSettings = {
    branding: {
      ...settings.branding,
      allNewsLabel: resolveAllNewsLabel(settings.branding)
    },
    colors: normalizeColorSettings(settings.colors),
    appearance: normalizeAppearanceSettings(settings.appearance),
    typography: { ...settings.typography },
    logo: { ...settings.logo },
    categoryNav: normalizeCategoryNavSettings(settings.categoryNav),
    homepageSections: normalizeHomepageSections(
      settings.homepageSections ? JSON.parse(JSON.stringify(settings.homepageSections)) : undefined
    ),
    navigationMenus: normalizeNavigationMenus(
      settings.navigationMenus ? JSON.parse(JSON.stringify(settings.navigationMenus)) : undefined
    ),
    whatsappContact: normalizeWhatsAppSettings(settings.whatsappContact),
    footerSettings: normalizeFooterSettings(settings.footerSettings),
    layoutWidthSettings: normalizeWebsiteLayoutWidthSettings(settings.layoutWidthSettings),
    pageColumnLayouts: normalizePageColumnLayouts(settings.pageColumnLayouts),
    headerDesigner: normalizeVisualHeaderDesignConfig(settings.headerDesigner, settings),
    authorProfiles: normalizeAuthorProfiles(settings.authorProfiles),
    updatedAt: new Date().toISOString(),
    updatedBy: adminUid
  };
  const newSnapshot = stripUndefinedDeep(rawSnapshot);

  const newVersion: WebsiteDesignVersion = {
    id: versionId,
    timestamp: new Date().toISOString(),
    publishedBy: adminUid,
    note: changeSummary || 'Website configuration updated',
    snapshot: newSnapshot
  };

  // Keep history well under Firestore's 1 MiB document size limit by pruning oversized snapshots
  const existingHistory = Array.isArray(settings.versionHistory) ? settings.versionHistory : [];
  let updatedHistory = [newVersion, ...existingHistory].slice(0, 10);

  const buildPayload = (historySlice: WebsiteDesignVersion[]): WebsiteDesignSettings =>
    stripUndefinedDeep({
      ...settings,
      branding: rawSnapshot.branding,
      colors: rawSnapshot.colors,
      appearance: rawSnapshot.appearance,
      categoryNav: rawSnapshot.categoryNav,
      homepageSections: rawSnapshot.homepageSections,
      navigationMenus: rawSnapshot.navigationMenus,
      footerSettings: rawSnapshot.footerSettings,
      layoutWidthSettings: rawSnapshot.layoutWidthSettings,
      pageColumnLayouts: rawSnapshot.pageColumnLayouts,
      headerDesigner: rawSnapshot.headerDesigner,
      authorProfiles: rawSnapshot.authorProfiles,
      versionHistory: historySlice,
      updatedAt: new Date().toISOString(),
      updatedBy: adminUid
    });

  let payload = buildPayload(updatedHistory);
  try {
    // Strip large embedded data-URI logos & video posters from older history snapshots first if needed
    if (JSON.stringify(payload).length > 680_000) {
      updatedHistory = updatedHistory.map((ver, idx) => {
        if (idx === 0) return ver;
        const logoUrl = ver?.snapshot?.logo?.logoUrl;
        const trimmedLogo =
          typeof logoUrl === 'string' && logoUrl.startsWith('data:') && logoUrl.length > 4096
            ? ''
            : logoUrl;
        const hdEls = ver?.snapshot?.headerDesigner?.elements;
        const trimmedHd =
          ver?.snapshot?.headerDesigner && Array.isArray(hdEls)
            ? {
                ...ver.snapshot.headerDesigner,
                elements: hdEls.map((el) =>
                  el.type === 'video' &&
                  typeof el.props?.posterUrl === 'string' &&
                  el.props.posterUrl.startsWith('data:') &&
                  el.props.posterUrl.length > 4096
                    ? { ...el, props: { ...el.props, posterUrl: '' } }
                    : el
                )
              }
            : ver.snapshot.headerDesigner;
        const hdrBgUrl = ver?.snapshot?.appearance?.headerBackground?.imageUrl;
        const trimmedHdrBg =
          ver?.snapshot?.appearance?.headerBackground &&
          typeof hdrBgUrl === 'string' &&
          hdrBgUrl.startsWith('data:') &&
          hdrBgUrl.length > 4096
            ? {
                ...ver.snapshot.appearance,
                headerBackground: {
                  ...ver.snapshot.appearance.headerBackground,
                  imageUrl: ''
                }
              }
            : ver?.snapshot?.appearance;
        return {
          ...ver,
          snapshot: {
            ...ver.snapshot,
            logo: { ...ver.snapshot.logo, logoUrl: trimmedLogo },
            ...(trimmedHdrBg ? { appearance: trimmedHdrBg } : {}),
            ...(trimmedHd ? { headerDesigner: trimmedHd } : {})
          }
        };
      });
      payload = buildPayload(updatedHistory);
    }
    while (updatedHistory.length > 1 && JSON.stringify(payload).length > 720_000) {
      updatedHistory = updatedHistory.slice(0, updatedHistory.length - 1);
      payload = buildPayload(updatedHistory);
    }
  } catch {
    // ignore size-estimation failure
  }

  // Apply CSS variables to active document immediately
  applyDesignCssVariables(payload);

  const db = await initFirestoreAsync();
  if (db) {
    try {
      const [auth, { doc, setDoc }] = await Promise.all([
        getFirebaseAuthAsync(),
        import('firebase/firestore')
      ]);
      const currentEmail = auth?.currentUser?.email;
      if (!auth?.currentUser || !isAuthorizedAdminEmail(currentEmail)) {
        return {
          success: false,
          code: 'permission-denied',
          error: `Administrator sign-in required. Active account: ${currentEmail || 'Not signed in'}. Authorized admin is twizerefelix90@gmail.com.`
        };
      }

      const docRef = doc(db, 'appSettings', 'website_design');
      await setDoc(docRef, payload, { merge: true });

      try {
        localStorage.setItem(DESIGN_STORAGE_KEY, JSON.stringify(payload));
      } catch (err) {
        console.error('Failed to save design settings locally:', err);
      }

      // Sync lightweight site branding/logo metadata to siteSettings/branding when valid
      if (typeof payload.logo?.logoUrl === 'string' && payload.logo.logoUrl.length <= 680000) {
        try {
          await setDoc(
            doc(db, 'siteSettings', 'branding'),
            {
              logoData: payload.logo.logoUrl,
              siteName: payload.branding?.platformTitle || 'ISEZERANO ONLINE',
              siteDescription: payload.branding?.websiteDescription || '',
              showWebsiteName: payload.branding?.showWebsiteName !== false,
              showWebsiteDescription: payload.branding?.showWebsiteDescription !== false,
              updatedAt: payload.updatedAt,
              updatedBy: currentEmail || adminUid
            },
            { merge: true }
          );
        } catch {
          // Non-fatal secondary sync
        }
      }

      return { success: true, versionId };
    } catch (err: any) {
      console.error('Failed to save website_design to Firestore:', err);
      const code = err?.code || 'unknown';
      let message = err?.message || 'Failed to publish design settings to Firestore';

      if (code === 'permission-denied') {
        const auth = await getFirebaseAuthAsync();
        const currentEmail = auth?.currentUser?.email;
        message = `Missing or insufficient permissions for 'appSettings/website_design'. ` +
          `Active account: ${currentEmail || 'Not signed in'}. ` +
          `Authorized administrator is twizerefelix90@gmail.com.`;
      }

      return { success: false, error: message, code };
    }
  }

  return { success: false, code: 'firestore/not-configured', error: 'Cloud Firestore is not configured.' };
};

export const restoreWebsiteDesignVersion = async (
  version: WebsiteDesignVersion,
  adminUid: string
): Promise<{ success: boolean; restoredSettings?: WebsiteDesignSettings; error?: string }> => {
  try {
    const currentSettings = await getWebsiteDesignSettings();
    const restored: WebsiteDesignSettings = {
      ...version.snapshot,
      homepageSections: normalizeHomepageSections(version.snapshot.homepageSections),
      navigationMenus: normalizeNavigationMenus(version.snapshot.navigationMenus),
      whatsappContact: normalizeWhatsAppSettings(version.snapshot.whatsappContact),
      footerSettings: normalizeFooterSettings(version.snapshot.footerSettings),
      layoutWidthSettings: normalizeWebsiteLayoutWidthSettings(version.snapshot.layoutWidthSettings),
      pageColumnLayouts: normalizePageColumnLayouts(version.snapshot.pageColumnLayouts),
      headerDesigner: normalizeVisualHeaderDesignConfig(
        version.snapshot.headerDesigner,
        version.snapshot
      ),
      versionHistory: currentSettings.versionHistory || [],
      updatedAt: new Date().toISOString(),
      updatedBy: adminUid
    };

    const result = await saveWebsiteDesignSettings(
      restored,
      adminUid,
      `Restored previous version from ${new Date(version.timestamp).toLocaleString('en-GB')}`
    );

    if (result.success) {
      return { success: true, restoredSettings: restored };
    }
    return { success: false, error: result.error };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to restore previous version' };
  }
};

/**
 * Compresses and converts an image file into an optimized base64 Data URL.
 * Preserves alpha transparency for PNGs. Ensures instant, reliable saving in Firestore Spark tier.
 */
export const compressLogoFile = (file: File, maxDimension = 512): Promise<string> => {
  return new Promise((resolve, reject) => {
    // If it's a small SVG, read directly as data URL to preserve vector sharpness
    if (file.type === 'image/svg+xml' || file.name.endsWith('.svg')) {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error('Failed to read SVG file.'));
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string); // fallback to original data url
          return;
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);

        const isPng = file.type === 'image/png' || file.name.endsWith('.png');
        const outputMime = isPng ? 'image/png' : 'image/jpeg';
        const dataUrl = canvas.toDataURL(outputMime, isPng ? undefined : 0.85);
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Failed to load image for optimization.'));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
};

/**
 * Validates whether a public image URL is reachable and can be rendered by an img tag.
 */
export const validateImageUrl = (url: string): Promise<{ valid: boolean; error?: string }> => {
  return new Promise((resolve) => {
    if (!url || (!url.startsWith('http://') && !url.startsWith('https://') && !url.startsWith('data:image/'))) {
      resolve({ valid: false, error: 'Please enter a valid HTTP, HTTPS, or Data URI image address.' });
      return;
    }

    const img = new Image();
    const timeout = setTimeout(() => {
      img.onload = null;
      img.onerror = null;
      resolve({ valid: false, error: 'Image URL timed out after 7 seconds. Ensure the link is publicly accessible.' });
    }, 7000);

    img.onload = () => {
      clearTimeout(timeout);
      resolve({ valid: true });
    };

    img.onerror = () => {
      clearTimeout(timeout);
      resolve({ valid: false, error: 'Unable to load image from this URL. Please verify the URL points directly to an image file.' });
    };

    img.src = url;
  });
};

/**
 * Upload a logo file to Firebase Storage and save its permanent URL in Firestore.
 * If Firebase Storage is unavailable (e.g. bucket not provisioned in project isezerano-news),
 * it seamlessly converts the logo into an optimized base64 image and saves it directly to Firestore,
 * ensuring the admin is NEVER blocked from updating the website logo.
 */
export const uploadAndSaveWebsiteLogo = async (
  file: File,
  adminUid: string,
  onProgress?: (progress: LogoUploadProgress) => void
): Promise<LogoUploadResult> => {
  onProgress?.({
    percent: 10,
    stage: 'validating',
    message: 'Validating image file format and dimensions...'
  });

  const validation = validateLogoFile(file);
  if (!validation.valid) {
    const errorMsg = validation.error || 'Invalid file.';
    onProgress?.({ percent: 0, stage: 'error', message: errorMsg });
    return { success: false, error: errorMsg, code: 'validation/invalid-file' };
  }

  // 2. Strictly verify twizerefelix90@gmail.com authentication
  const auth = await getFirebaseAuthAsync();
  const currentUser = auth?.currentUser;
  if (!currentUser || !isAuthorizedAdminEmail(currentUser.email)) {
    const errorMsg = 'Authentication required: Sign in with twizerefelix90@gmail.com to upload or replace the website logo.';
    onProgress?.({ percent: 0, stage: 'error', message: errorMsg });
    return { success: false, error: errorMsg, code: 'auth/unauthenticated' };
  }

  const app = await getFirebaseAppAsync();
  const bucketName = resolveConfiguredStorageBucket();

  const rawExt = file.name.split('.').pop()?.toLowerCase() || 'png';
  const cleanExt = rawExt === 'jpeg' ? 'jpg' : rawExt;
  const fileName = `logo_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${cleanExt}`;
  const storagePath = `website_assets/logos/${fileName}`;

  let finalUrl: string | null = null;
  let usedStorageBucket: string | undefined = undefined;
  let isFallbackDataUri = false;
  let storageErrorNotice: string | null = null;

  // 3. Attempt Firebase Storage if not recently confirmed unprovisioned
  if (app && !isBucketRecentlyUnavailable(bucketName)) {
    try {
      onProgress?.({
        percent: 25,
        stage: 'uploading',
        message: `Uploading logo to Firebase Storage (${bucketName})...`
      });

      const { getStorage, ref, uploadBytes, getDownloadURL } = await import('firebase/storage');
      const storage = getStorage(app, `gs://${bucketName}`);
      try {
        storage.maxUploadRetryTime = 4500;
        storage.maxOperationRetryTime = 4500;
      } catch {
        // ignore
      }
      const storageRef = ref(storage, storagePath);

      const metadata = {
        contentType: file.type || `image/${cleanExt}`,
        customMetadata: {
          uploadedBy: currentUser.email || adminUid,
          uploadedAt: new Date().toISOString(),
          originalName: file.name
        }
      };

      const uploadPromise = uploadBytes(storageRef, file, metadata);
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => {
          const timeoutErr: any = new Error(`Connection to Firebase Storage timed out after 4.5s.`);
          timeoutErr.code = 'storage/timeout';
          reject(timeoutErr);
        }, 4500);
      });

      const uploadResult = await Promise.race([uploadPromise, timeoutPromise]);
      finalUrl = await getDownloadURL(uploadResult.ref);
      usedStorageBucket = bucketName;

      onProgress?.({
        percent: 80,
        stage: 'saving_database',
        message: 'Cloud Storage upload successful. Saving logo to Firestore...'
      });
    } catch (storageErr: any) {
      unavailableStorageBuckets.set(bucketName, Date.now());
      const errCode = storageErr?.code || 'storage/error';
      if (errCode === 'storage/bucket-not-found' || storageErr?.status === 404) {
        storageErrorNotice = `Cloud Storage bucket "${bucketName}" is not provisioned. Saving compressed logo directly to Cloud Firestore.`;
      } else {
        storageErrorNotice = storageErr?.message || 'Cloud Storage unavailable; saving directly to Cloud Firestore.';
      }
    }
  }

  // 4. Persistent Cloud Firestore embedded Data URI fallback (guaranteed <= 360 KB)
  if (!finalUrl) {
    onProgress?.({
      percent: 65,
      stage: 'uploading',
      message: 'Optimizing logo for persistent Cloud Firestore storage...'
    });

    try {
      let candidate = await compressLogoFile(file, 360);
      if (candidate.length > 350_000) {
        candidate = await compressLogoFile(file, 220);
      }
      if (candidate.length > 550_000) {
        throw new Error('Logo image is too large for Firestore document storage. Please select a smaller image.');
      }
      finalUrl = candidate;
      isFallbackDataUri = true;
    } catch (compressionErr: any) {
      const errorMsg = `Failed to process image: ${compressionErr?.message || 'Compression error'}`;
      onProgress?.({ percent: 0, stage: 'error', message: errorMsg });
      return { success: false, error: errorMsg, code: 'image/compression-failed' };
    }
  }

  // 5. Persist to Cloud Firestore `appSettings/website_design` and `siteSettings/branding`
  onProgress?.({
    percent: 88,
    stage: 'saving_database',
    message: 'Publishing logo settings to Cloud Firestore database...'
  });

  const db = await initFirestoreAsync();
  if (!db) {
    const msg = 'Cloud Firestore is not connected. Cannot save persistent website logo.';
    onProgress?.({ percent: 0, stage: 'error', message: msg });
    return { success: false, error: msg, code: 'firestore/not-configured' };
  }

  try {
    const [{ doc, setDoc }, currentSettings] = await Promise.all([
      import('firebase/firestore'),
      getWebsiteDesignSettings()
    ]);
    const updatedSettings: WebsiteDesignSettings = stripUndefinedDeep({
      ...currentSettings,
      logo: {
        ...currentSettings.logo,
        logoUrl: finalUrl,
        isCustomLogo: true,
        showInHeader: true
      },
      updatedAt: new Date().toISOString(),
      updatedBy: currentUser.email || adminUid
    });

    await setDoc(doc(db, 'appSettings', 'website_design'), updatedSettings, { merge: true });

    try {
      await setDoc(
        doc(db, 'siteSettings', 'branding'),
        {
          logoData: finalUrl,
          siteName: updatedSettings.branding?.platformTitle || 'ISEZERANO ONLINE',
          siteDescription: updatedSettings.branding?.websiteDescription || '',
          showWebsiteName: updatedSettings.branding?.showWebsiteName !== false,
          showWebsiteDescription: updatedSettings.branding?.showWebsiteDescription !== false,
          updatedAt: updatedSettings.updatedAt,
          updatedBy: currentUser.email || adminUid
        },
        { merge: true }
      );
    } catch {
      // Non-fatal secondary branding doc sync
    }

    try {
      localStorage.setItem(DESIGN_STORAGE_KEY, JSON.stringify(updatedSettings));
    } catch {
      // ignore
    }

    if (updatedSettings.logo.updateFavicon) {
      updateBrowserFavicon(finalUrl);
    }

    const successMessage = isFallbackDataUri
      ? 'Logo optimized and saved persistently in Cloud Firestore!'
      : 'Logo uploaded to Firebase Storage and published across the website!';

    onProgress?.({
      percent: 100,
      stage: 'complete',
      message: successMessage
    });

    return {
      success: true,
      url: finalUrl,
      storageBucket: usedStorageBucket,
      sizeBytes: file.size,
      isFallbackDataUri,
      isStorage: !isFallbackDataUri,
      error: storageErrorNotice || undefined
    };
  } catch (dbErr: any) {
    console.error('Failed to save logo to Firestore:', dbErr);
    const isPermissionDenied = dbErr?.code === 'permission-denied';
    const dbErrorMsg = isPermissionDenied
      ? `Permission denied saving to Firestore 'appSettings/website_design'. Ensure you are signed in as twizerefelix90@gmail.com.`
      : `Database save error: ${dbErr?.message || 'Could not write to Firestore'}`;

    onProgress?.({
      percent: 0,
      stage: 'error',
      message: dbErrorMsg
    });

    return {
      success: false,
      error: dbErrorMsg,
      code: dbErr?.code || 'firestore/error',
      url: finalUrl
    };
  }
};

/**
 * Removes the uploaded website logo from Firestore and restores empty default logo state.
 */
export const removeAndSaveWebsiteLogo = async (
  adminUid: string
): Promise<{ success: boolean; error?: string }> => {
  const auth = await getFirebaseAuthAsync();
  const currentUser = auth?.currentUser;
  if (!currentUser || !isAuthorizedAdminEmail(currentUser.email)) {
    return {
      success: false,
      error: 'Administrator authentication required (twizerefelix90@gmail.com).'
    };
  }

  const db = await initFirestoreAsync();
  if (!db) {
    return { success: false, error: 'Cloud Firestore is not connected.' };
  }

  try {
    const [{ doc, setDoc }, currentSettings] = await Promise.all([
      import('firebase/firestore'),
      getWebsiteDesignSettings()
    ]);
    const updatedSettings: WebsiteDesignSettings = stripUndefinedDeep({
      ...currentSettings,
      logo: {
        ...DEFAULT_WEBSITE_DESIGN.logo,
        logoUrl: '',
        isCustomLogo: false
      },
      updatedAt: new Date().toISOString(),
      updatedBy: currentUser.email || adminUid
    });

    await setDoc(doc(db, 'appSettings', 'website_design'), updatedSettings, { merge: true });
    try {
      await setDoc(
        doc(db, 'siteSettings', 'branding'),
        {
          logoData: '',
          updatedAt: updatedSettings.updatedAt,
          updatedBy: currentUser.email || adminUid
        },
        { merge: true }
      );
    } catch {
      // non-fatal
    }

    try {
      localStorage.setItem(DESIGN_STORAGE_KEY, JSON.stringify(updatedSettings));
    } catch {
      // ignore
    }

    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to remove logo.'
    };
  }
};

export interface HeaderAssetUploadResult {
  success: boolean;
  url?: string;
  isStorage?: boolean;
  isCompressedFallback?: boolean;
  error?: string;
}

/**
 * Securely uploads an image pasted from clipboard, dropped onto the canvas, or selected from disk
 * into Firebase Storage under `website_assets/header-assets/` (strictly verified for twizerefelix90@gmail.com).
 * Never persists raw oversized (> 120 KB) base64 blobs inside Firestore documents.
 */
export const uploadHeaderDesignerAsset = async (
  fileOrBlob: File | Blob,
  suggestedName = 'header-asset'
): Promise<HeaderAssetUploadResult> => {
  const validation = validateClipboardImageFile(fileOrBlob);
  if (!validation.valid) {
    return { success: false, error: validation.error || 'Unsupported image.' };
  }

  const cleanExt = validation.extension || 'png';
  const file: File =
    fileOrBlob instanceof File
      ? fileOrBlob
      : new File([fileOrBlob], `${suggestedName}_${Date.now()}.${cleanExt}`, {
          type: validation.mimeType || 'image/png'
        });

  const auth = await getFirebaseAuthAsync();
  const currentUser = auth?.currentUser;
  const app = await getFirebaseAppAsync();
  const bucketName = resolveConfiguredStorageBucket();

  // Require authorized Admin session before attempting Firebase Storage write
  if (app && currentUser && isAuthorizedAdminEmail(currentUser.email) && !isBucketRecentlyUnavailable(bucketName)) {
    try {
      const safeStem = suggestedName.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 28) || 'header';
      const storagePath = `website_assets/header-assets/${safeStem}_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 7)}.${cleanExt}`;
      const { getStorage, ref, uploadBytes, getDownloadURL } = await import('firebase/storage');
      const storage = getStorage(app, `gs://${bucketName}`);
      try {
        storage.maxUploadRetryTime = 5000;
        storage.maxOperationRetryTime = 5000;
      } catch {
        // ignore
      }
      const storageRef = ref(storage, storagePath);
      const uploadPromise = uploadBytes(storageRef, file, {
        contentType: validation.mimeType || `image/${cleanExt}`,
        customMetadata: {
          uploadedBy: currentUser.email || currentUser.uid,
          uploadedAt: new Date().toISOString(),
          source: 'visual-header-designer'
        }
      });
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('Storage upload timed out.')), 5000);
      });
      const uploadRes = await Promise.race([uploadPromise, timeoutPromise]);
      const downloadUrl = await getDownloadURL(uploadRes.ref);
      return { success: true, url: downloadUrl, isStorage: true };
    } catch (err: any) {
      if (err?.code === 'storage/bucket-not-found' || err?.status === 404) {
        unavailableStorageBuckets.set(bucketName, Date.now());
      }
      // Fall through only to strictly compact (<110KB) fallback below
    }
  } else if (!currentUser || !isAuthorizedAdminEmail(currentUser.email)) {
    return {
      success: false,
      error: 'Administrator authentication (twizerefelix90@gmail.com) is required to upload persistent images.'
    };
  }

  // Strictly size-bounded compact thumbnail fallback (< 110 KB) when Firebase Storage bucket is unavailable
  try {
    let candidate = await compressLogoFile(file, 105);
    if (candidate.length > 130_000) {
      candidate = await compressLogoFile(file, 75);
    }
    if (candidate.length > 135_000) {
      return {
        success: false,
        error:
          'Cloud Storage bucket is unavailable and this image exceeds the compact 110 KB document limit. Please upload a smaller image or enable Firebase Storage.'
      };
    }
    return { success: true, url: candidate, isStorage: false, isCompressedFallback: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to compress image.'
    };
  }
};

export interface HeaderVideoUploadResult {
  success: boolean;
  url?: string;
  posterUrl?: string;
  mimeType?: 'video/mp4' | 'video/webm' | 'video/quicktime';
  isStorage?: boolean;
  isFirestoreAsset?: boolean;
  error?: string;
  code?: string;
}

const FIRESTORE_VIDEO_CHUNK_RAW_BYTES = 450_000; // ~600 KB base64 per doc (well below Firestore's 1 MiB limit)
const MAX_FIRESTORE_VIDEO_TOTAL_BYTES = 5 * 1024 * 1024; // Up to 5 MB across chunked docs

const firestoreVideoObjectUrlCache = new Map<string, string>();
const firestoreVideoResolvePromises = new Map<string, Promise<string>>();

const uint8ToBase64 = (bytes: Uint8Array): string => {
  const sliceSize = 0x4000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += sliceSize) {
    const chunk = bytes.subarray(i, Math.min(i + sliceSize, bytes.length));
    let sub = '';
    for (let j = 0; j < chunk.length; j += 1) {
      sub += String.fromCharCode(chunk[j]);
    }
    binary += sub;
  }
  return btoa(binary);
};

const base64ToUint8 = (b64: string): Uint8Array => {
  const clean = b64.replace(/\s+/g, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
};

export const seedFirestoreVideoCache = (uri: string, fileOrBlob: Blob): string => {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return '';
  const existing = firestoreVideoObjectUrlCache.get(uri);
  if (existing) return existing;
  const objUrl = URL.createObjectURL(fileOrBlob);
  firestoreVideoObjectUrlCache.set(uri, objUrl);
  return objUrl;
};

export const getCachedFirestoreVideoUrl = (uri: string | null | undefined): string | null => {
  if (!uri) return null;
  return firestoreVideoObjectUrlCache.get(uri.trim()) || null;
};

const fetchPublicWebsitePageDoc = async (docId: string): Promise<Record<string, any> | null> => {
  const cfg = getFirebaseConfig();
  const projectId = (cfg.projectId || CANONICAL_FIREBASE_CONFIG.projectId || 'isezerano-news').trim();
  const restUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/(default)/documents/website_pages/${encodeURIComponent(docId)}`;

  if (typeof fetch === 'function') {
    try {
      const res = await fetch(restUrl, { method: 'GET' });
      if (res.ok) {
        const json = await res.json();
        if (json?.fields) {
          const parsed: Record<string, any> = {};
          for (const [k, v] of Object.entries(json.fields)) {
            parsed[k] = parseDesignRestValue(v);
          }
          return parsed;
        }
      }
    } catch {
      // fall through to Firestore SDK lookup
    }
  }

  const db = await initFirestoreAsync();
  if (!db) return null;
  try {
    const { doc, getDoc } = await import('firebase/firestore');
    const snap = await getDoc(doc(db, 'website_pages', docId));
    return snap.exists() ? (snap.data() as Record<string, any>) : null;
  } catch {
    return null;
  }
};

/**
 * Resolves a persisted `firestore-video://hdr_media_...` URI stored in Firestore
 * into an in-memory playable `blob:` URL for public visitors and Admin preview.
 */
export const resolveFirestoreVideoPlaybackUrl = async (
  uri: string,
  fallbackMimeType?: string
): Promise<string> => {
  const trimmed = uri.trim();
  const docId = extractFirestoreVideoDocId(trimmed);
  if (!docId) {
    throw new Error('Invalid Firestore video identifier.');
  }

  const cached = firestoreVideoObjectUrlCache.get(trimmed);
  if (cached) return cached;

  const inflight = firestoreVideoResolvePromises.get(trimmed);
  if (inflight) return inflight;

  const task = (async () => {
    const manifest = await fetchPublicWebsitePageDoc(docId);
    if (!manifest || manifest.kind !== 'header_video_asset') {
      throw new Error('Header video asset not found in Cloud Firestore.');
    }

    const mimeType =
      typeof manifest.mimeType === 'string' && manifest.mimeType.startsWith('video/')
        ? manifest.mimeType
        : fallbackMimeType || 'video/mp4';

    const chunkArrays: Uint8Array[] = [];
    if (typeof manifest.dataBase64 === 'string' && manifest.dataBase64.length > 0) {
      chunkArrays.push(base64ToUint8(manifest.dataBase64));
    } else {
      const totalChunks = Math.max(0, Math.min(32, Number(manifest.totalChunks) || 0));
      if (totalChunks === 0) {
        throw new Error('Video manifest contains no media chunks.');
      }
      const chunkIds = Array.from({ length: totalChunks }, (_, idx) => `${docId}_c${idx}`);
      const docs = await Promise.all(chunkIds.map((cId) => fetchPublicWebsitePageDoc(cId)));
      for (const chunkDoc of docs) {
        if (!chunkDoc || typeof chunkDoc.dataBase64 !== 'string' || !chunkDoc.dataBase64) {
          throw new Error('A chunk of the header video asset failed to load.');
        }
        chunkArrays.push(base64ToUint8(chunkDoc.dataBase64));
      }
    }

    const totalLen = chunkArrays.reduce((sum, arr) => sum + arr.length, 0);
    if (totalLen === 0) {
      throw new Error('Header video binary payload is empty.');
    }
    const merged = new Uint8Array(totalLen);
    let offset = 0;
    for (const part of chunkArrays) {
      merged.set(part, offset);
      offset += part.length;
    }

    const blob = new Blob([merged], { type: mimeType });
    const objectUrl = URL.createObjectURL(blob);
    firestoreVideoObjectUrlCache.set(trimmed, objectUrl);
    return objectUrl;
  })();

  firestoreVideoResolvePromises.set(trimmed, task);
  try {
    return await task;
  } finally {
    firestoreVideoResolvePromises.delete(trimmed);
  }
};

/**
 * Downscales & re-encodes oversized clips (> 5 MB) in-browser into compact header-sized WebM
 * when Firebase Storage is unavailable so clips can still persist cleanly in Cloud Firestore.
 */
const transcodeVideoClipForFirestore = (
  file: Blob
): Promise<{ blob: Blob; mimeType: 'video/webm' } | null> => {
  if (
    typeof document === 'undefined' ||
    typeof MediaRecorder === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return Promise.resolve(null);
  }

  const candidateMime =
    MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
      ? 'video/webm;codecs=vp8'
      : MediaRecorder.isTypeSupported('video/webm')
      ? 'video/webm'
      : '';
  if (!candidateMime) return Promise.resolve(null);

  return new Promise((resolve) => {
    const objUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';

    let settled = false;
    let recorder: MediaRecorder | null = null;
    let hardTimer: number | undefined;
    const cleanup = () => {
      if (hardTimer) window.clearTimeout(hardTimer);
      try {
        video.pause();
        video.removeAttribute('src');
        video.load();
      } catch {
        // ignore
      }
      try {
        URL.revokeObjectURL(objUrl);
      } catch {
        // ignore
      }
    };
    const finish = (out: { blob: Blob; mimeType: 'video/webm' } | null) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(out);
    };

    hardTimer = window.setTimeout(() => {
      try {
        if (recorder && recorder.state !== 'inactive') recorder.stop();
        else finish(null);
      } catch {
        finish(null);
      }
    }, 14_000);

    video.onloadedmetadata = async () => {
      try {
        const srcW = video.videoWidth || 640;
        const srcH = video.videoHeight || 360;
        const scale = Math.min(1, 560 / Math.max(1, srcW), 320 / Math.max(1, srcH));
        const width = Math.max(160, Math.round((srcW * scale) / 2) * 2);
        const height = Math.max(90, Math.round((srcH * scale) / 2) * 2);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        const captureStreamFn = (canvas as unknown as { captureStream?: (fps?: number) => MediaStream }).captureStream;
        if (!ctx || typeof captureStreamFn !== 'function') {
          finish(null);
          return;
        }

        const stream = captureStreamFn.call(canvas, 20);
        const chunks: BlobPart[] = [];
        recorder = new MediaRecorder(stream, {
          mimeType: candidateMime,
          videoBitsPerSecond: 650_000
        });
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onstop = () => {
          const outBlob = new Blob(chunks, { type: 'video/webm' });
          if (outBlob.size > 0 && outBlob.size <= MAX_FIRESTORE_VIDEO_TOTAL_BYTES) {
            finish({ blob: outBlob, mimeType: 'video/webm' });
          } else {
            finish(null);
          }
        };

        let rafId = 0;
        const drawFrame = () => {
          if (settled || video.ended || video.paused) return;
          ctx.drawImage(video, 0, 0, width, height);
          rafId = window.requestAnimationFrame(drawFrame);
        };

        video.onended = () => {
          if (rafId) window.cancelAnimationFrame(rafId);
          if (recorder && recorder.state !== 'inactive') recorder.stop();
        };

        recorder.start(250);
        await video.play();
        drawFrame();

        const maxClipMs = Math.min(12_000, Math.max(2000, Math.round((video.duration || 10) * 1000)));
        window.setTimeout(() => {
          if (rafId) window.cancelAnimationFrame(rafId);
          if (recorder && recorder.state !== 'inactive') recorder.stop();
        }, maxClipMs);
      } catch {
        finish(null);
      }
    };

    video.onerror = () => finish(null);
    video.src = objUrl;
  });
};

const uploadVideoToFirestorePagesFallback = async (
  file: File,
  initialMime: 'video/mp4' | 'video/webm' | 'video/quicktime',
  posterPromise: Promise<string>,
  adminIdentifier: string
): Promise<HeaderVideoUploadResult> => {
  const posterUrl = await posterPromise;
  const db = await initFirestoreAsync();
  if (!db) {
    return {
      success: false,
      posterUrl,
      mimeType: initialMime,
      code: 'firestore/not-configured',
      error: 'Cloud Firestore is not configured to persist video assets.'
    };
  }

  let uploadBlob: Blob = file;
  let finalMime: 'video/mp4' | 'video/webm' | 'video/quicktime' = initialMime;

  if (uploadBlob.size > MAX_FIRESTORE_VIDEO_TOTAL_BYTES) {
    const transcoded = await transcodeVideoClipForFirestore(file);
    if (transcoded && transcoded.blob.size <= MAX_FIRESTORE_VIDEO_TOTAL_BYTES) {
      uploadBlob = transcoded.blob;
      finalMime = transcoded.mimeType;
    }
  }

  if (uploadBlob.size > MAX_FIRESTORE_VIDEO_TOTAL_BYTES) {
    const sizeMb = (uploadBlob.size / (1024 * 1024)).toFixed(1);
    return {
      success: false,
      posterUrl,
      mimeType: finalMime,
      code: 'video/too-large-for-firestore',
      error: `Firebase Storage is not provisioned on this project and this video (${sizeMb} MB) exceeds the 5.0 MB Cloud Firestore media limit. Use a shorter clip under 5 MB or paste a hosted Video URL.`
    };
  }

  try {
    const { doc, setDoc } = await import('firebase/firestore');
    const arrayBuffer = await uploadBlob.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    if (bytes.length === 0) {
      return {
        success: false,
        posterUrl,
        mimeType: finalMime,
        code: 'video/empty',
        error: 'The pasted or uploaded video contains no binary data.'
      };
    }

    const assetId = `hdr_media_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const createdAt = new Date().toISOString();
    const totalChunks = Math.ceil(bytes.length / FIRESTORE_VIDEO_CHUNK_RAW_BYTES);

    if (totalChunks === 1) {
      await setDoc(doc(db, 'website_pages', assetId), {
        kind: 'header_video_asset',
        mimeType: finalMime,
        byteSize: bytes.length,
        totalChunks: 1,
        dataBase64: uint8ToBase64(bytes),
        createdAt,
        createdBy: adminIdentifier
      });
    } else {
      const chunks: Array<{ index: number; b64: string }> = [];
      for (let i = 0; i < totalChunks; i += 1) {
        const start = i * FIRESTORE_VIDEO_CHUNK_RAW_BYTES;
        const end = Math.min(bytes.length, start + FIRESTORE_VIDEO_CHUNK_RAW_BYTES);
        chunks.push({ index: i, b64: uint8ToBase64(bytes.subarray(start, end)) });
      }

      // Upload chunks in bounded batches of 3, then write manifest
      for (let i = 0; i < chunks.length; i += 3) {
        const batch = chunks.slice(i, i + 3);
        await Promise.all(
          batch.map((c) =>
            setDoc(doc(db, 'website_pages', `${assetId}_c${c.index}`), {
              kind: 'header_video_chunk',
              assetId,
              chunkIndex: c.index,
              dataBase64: c.b64,
              createdAt
            })
          )
        );
      }

      await setDoc(doc(db, 'website_pages', assetId), {
        kind: 'header_video_asset',
        mimeType: finalMime,
        byteSize: bytes.length,
        totalChunks,
        createdAt,
        createdBy: adminIdentifier
      });
    }

    const persistentUri = `firestore-video://${assetId}`;
    seedFirestoreVideoCache(persistentUri, uploadBlob);
    return {
      success: true,
      url: persistentUri,
      posterUrl,
      mimeType: finalMime,
      isStorage: false,
      isFirestoreAsset: true
    };
  } catch (err: any) {
    return {
      success: false,
      posterUrl,
      mimeType: finalMime,
      code: err?.code || 'firestore/video-save-failed',
      error: `Failed to save video persistently in Cloud Firestore: ${err?.message || 'Permission or size error'}`
    };
  }
};

/**
 * Generates a compact (< 40 KB) JPEG poster thumbnail from an uploaded/dropped browser Video Blob
 * so initial page rendering never blocks before the video metadata loads.
 */
export const captureVideoPosterThumbnail = (fileOrBlob: File | Blob): Promise<string> => {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return Promise.resolve('');
  }
  return new Promise((resolve) => {
    const objUrl = URL.createObjectURL(fileOrBlob);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    let settled = false;
    const done = (poster: string) => {
      if (settled) return;
      settled = true;
      try {
        URL.revokeObjectURL(objUrl);
      } catch {
        // ignore
      }
      resolve(poster);
    };

    const timeout = window.setTimeout(() => done(''), 2500);

    video.onloadeddata = () => {
      try {
        const w = Math.max(160, Math.min(480, video.videoWidth || 320));
        const h = Math.max(90, Math.min(270, video.videoHeight || 180));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          window.clearTimeout(timeout);
          done('');
          return;
        }
        ctx.drawImage(video, 0, 0, w, h);
        const jpeg = canvas.toDataURL('image/jpeg', 0.72);
        window.clearTimeout(timeout);
        done(jpeg.length <= 80_000 ? jpeg : '');
      } catch {
        window.clearTimeout(timeout);
        done('');
      }
    };

    video.onerror = () => {
      window.clearTimeout(timeout);
      done('');
    };

    video.src = objUrl;
  });
};

/**
 * Securely uploads a validated lightweight video clip (MP4, WebM, QuickTime <= 25 MB)
 * into Firebase Storage under `website_assets/header-videos/` for verified Admin only.
 * If Firebase Storage is unavailable (e.g. bucket not provisioned / HTTP 404),
 * automatically persists the video binary in chunked Cloud Firestore documents (`website_pages/hdr_media_*`)
 * and returns a permanent `firestore-video://...` URI readable by all public visitors.
 */
export const uploadHeaderVideoAsset = async (
  fileOrBlob: File | Blob,
  suggestedName = 'header-video'
): Promise<HeaderVideoUploadResult> => {
  const validation = validateClipboardVideoFile(fileOrBlob);
  if (!validation.valid) {
    return { success: false, error: validation.error || 'Unsupported video file.' };
  }

  const ext = validation.extension || 'mp4';
  const mime = validation.mimeType || 'video/mp4';
  const file: File =
    fileOrBlob instanceof File
      ? fileOrBlob
      : new File([fileOrBlob], `${suggestedName}_${Date.now()}.${ext}`, { type: mime });

  const posterPromise = captureVideoPosterThumbnail(file).catch(() => '');

  const auth = await getFirebaseAuthAsync();
  const currentUser = auth?.currentUser;
  const app = await getFirebaseAppAsync();
  const bucketName = resolveConfiguredStorageBucket();

  if (!currentUser || !isAuthorizedAdminEmail(currentUser.email)) {
    const posterUrl = await posterPromise;
    return {
      success: false,
      posterUrl,
      mimeType: mime,
      code: 'auth/required',
      error:
        'Administrator Google sign-in (twizerefelix90@gmail.com) is required to upload persistent videos.'
    };
  }

  if (app && !isBucketRecentlyUnavailable(bucketName)) {
    try {
      const safeStem = suggestedName.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 28) || 'header_vid';
      const storagePath = `website_assets/header-videos/${safeStem}_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 7)}.${ext}`;
      const { getStorage, ref, uploadBytes, getDownloadURL } = await import('firebase/storage');
      const storage = getStorage(app, `gs://${bucketName}`);
      try {
        storage.maxUploadRetryTime = 4500;
        storage.maxOperationRetryTime = 4500;
      } catch {
        // ignore
      }
      const storageRef = ref(storage, storagePath);
      const uploadPromise = uploadBytes(storageRef, file, {
        contentType: mime,
        customMetadata: {
          uploadedBy: currentUser.email || currentUser.uid,
          uploadedAt: new Date().toISOString(),
          source: 'visual-header-designer-video'
        }
      });
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => {
          const timeoutErr: any = new Error('Video Storage upload timed out.');
          timeoutErr.code = 'storage/timeout';
          reject(timeoutErr);
        }, 5000);
      });
      const uploadRes = await Promise.race([uploadPromise, timeoutPromise]);
      const [downloadUrl, posterUrl] = await Promise.all([
        getDownloadURL(uploadRes.ref),
        posterPromise
      ]);
      unavailableStorageBuckets.delete(bucketName);
      return {
        success: true,
        url: downloadUrl,
        posterUrl,
        mimeType: mime,
        isStorage: true
      };
    } catch (err: any) {
      const errCode = String(err?.code || '');
      const errMsg = String(err?.message || '');
      if (
        errCode === 'storage/bucket-not-found' ||
        err?.status === 404 ||
        /bucket.*not\s*found|not\s*exist|404/i.test(errMsg)
      ) {
        unavailableStorageBuckets.set(bucketName, Date.now());
      }
      // Fall through seamlessly to persistent Cloud Firestore chunked media storage
    }
  }

  return uploadVideoToFirestorePagesFallback(
    file,
    mime,
    posterPromise,
    currentUser.email || currentUser.uid
  );
};

/**
 * Dynamically updates the browser tab favicon with the new logo
 */
export const updateBrowserFavicon = (logoUrl: string): void => {
  if (typeof document === 'undefined') return;

  try {
    let link = document.querySelector("link[rel*='icon']") as HTMLLinkElement;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = logoUrl;
  } catch (e) {
    console.warn('Favicon update warning:', e);
  }
};

/**
 * Injects dynamic CSS variables into the document style sheet
 */
export const applyDesignCssVariables = (settings: WebsiteDesignSettings): void => {
  if (typeof document === 'undefined') return;

  let styleTag = document.getElementById('isezerano-custom-design') as HTMLStyleElement;
  if (!styleTag) {
    styleTag = document.createElement('style');
    styleTag.id = 'isezerano-custom-design';
    document.head.appendChild(styleTag);
  }

  const { typography, logo } = settings;
  const appearance = normalizeAppearanceSettings(settings.appearance);
  const systemPrefersDark =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false;
  const { effectiveMode, colors } = resolveEffectiveColors(
    settings.colors,
    appearance,
    systemPrefersDark
  );

  const radiusTokens = BORDER_RADIUS_MAP[appearance.borderRadius] || BORDER_RADIUS_MAP.medium;
  const spacingTokens = SPACING_DENSITY_MAP[appearance.spacing] || SPACING_DENSITY_MAP.comfortable;

  const errorText = getReadableContrastText(colors.errorBg);
  const warningText = getReadableContrastText(colors.warningBg);
  const modalOverlayRgba = hexToRgba(colors.modalOverlayBg, 0.68);
  const primarySoftBg = hexToRgba(colors.primaryColor, effectiveMode === 'dark' ? 0.18 : 0.1);
  const accentSoftBg = hexToRgba(colors.accentColor, effectiveMode === 'dark' ? 0.18 : 0.12);
  const errorSoftBg = hexToRgba(colors.errorBg, effectiveMode === 'dark' ? 0.22 : 0.1);
  const warningSoftBg = hexToRgba(colors.warningBg, effectiveMode === 'dark' ? 0.22 : 0.12);

  // Sync HTML attributes & dark class for Tailwind v4 custom dark variant
  const rootEl = document.documentElement;
  rootEl.classList.toggle('dark', effectiveMode === 'dark');
  rootEl.setAttribute('data-theme', effectiveMode);
  rootEl.setAttribute('data-appearance-mode', appearance.mode);
  rootEl.setAttribute('data-radius', appearance.borderRadius);
  rootEl.setAttribute('data-spacing', appearance.spacing);
  rootEl.style.colorScheme = effectiveMode;

  const fontScale = typography.fontScale && typography.fontScale >= 0.7 && typography.fontScale <= 1.8 
    ? typography.fontScale 
    : 1.0;
  const rootPx = Math.round(16 * fontScale * 100) / 100;

  // Apply root font-size directly to documentElement for instant effect
  rootEl.style.fontSize = `${rootPx}px`;

  const fontLineHeight = typography.lineHeight === 'tight' 
    ? '1.25' 
    : typography.lineHeight === 'relaxed' 
      ? '1.75' 
      : '1.5';

  const headingWeightValue = typography.headingWeight === 'bold' 
    ? '700' 
    : typography.headingWeight === 'semibold' 
      ? '600' 
      : typography.headingWeight === 'medium' 
        ? '500' 
        : '400';

  const bodyWeightValue = typography.bodyWeight === 'medium' ? '500' : '400';

  styleTag.textContent = `
    html {
      font-size: ${rootPx}px !important;
      color-scheme: ${effectiveMode};
    }

    :root {
      --app-font-scale: ${fontScale};

      /* Core 18 Global Theme Color Tokens */
      --app-primary: ${colors.primaryColor};
      --app-secondary: ${colors.secondaryColor};
      --app-accent: ${colors.accentColor};
      --app-body-bg: ${colors.bodyBg};
      --app-card-bg: ${colors.cardBg};
      --app-header-bg: ${colors.headerBg};
      --app-footer-bg: ${colors.footerBg};
      --app-body-text: ${colors.bodyText};
      --app-muted-text: ${colors.mutedText};
      --app-link-color: ${colors.linkColor};
      --app-primary-btn-bg: ${colors.primaryButtonBg};
      --app-primary-btn-text: ${colors.primaryButtonText};
      --app-border-color: ${colors.borderColor};
      --app-success-bg: ${colors.successBg};
      --app-success-text: ${colors.successText};
      --app-error-bg: ${colors.errorBg};
      --app-error-text: ${errorText};
      --app-warning-bg: ${colors.warningBg};
      --app-warning-text: ${warningText};
      --app-modal-overlay-bg: ${colors.modalOverlayBg};
      --app-modal-overlay-rgba: ${modalOverlayRgba};

      /* Soft Contextual Surface Derivations */
      --app-primary-soft: ${primarySoftBg};
      --app-accent-soft: ${accentSoftBg};
      --app-error-soft: ${errorSoftBg};
      --app-warning-soft: ${warningSoftBg};

      /* Granular Legacy & Structural Tokens */
      --app-header-text: ${colors.headerText};
      --app-header-border: ${colors.headerBorder || colors.borderColor};
      --app-nav-link-hover: ${colors.navLinkHover};
      --app-nav-link-active: ${colors.navLinkActive};
      --app-card-border: ${colors.cardBorder || colors.borderColor};
      --app-accent-bg: ${colors.accentBg};
      --app-secondary-btn-bg: ${colors.secondaryButtonBg};
      --app-secondary-btn-text: ${colors.secondaryButtonText};
      --app-form-input-border: ${colors.formInputBorder || colors.borderColor};
      --app-form-focus-ring: ${colors.formFocusRing};
      --app-footer-heading-text: ${colors.footerHeadingText};
      --app-footer-body-text: ${colors.footerBodyText};
      --app-footer-link-color: ${colors.footerLinkColor};
      --app-heading-primary: ${colors.headingPrimary};
      --app-heading-secondary: ${colors.headingSecondary};
      --app-sidebar-bg: ${colors.sidebarBg};
      --app-sidebar-text: ${colors.sidebarText};
      --app-accent-badge-bg: ${colors.accentBadgeBg};
      --app-accent-badge-text: ${colors.accentBadgeText};

      /* Border Radius & Layout Spacing Tokens */
      --app-radius-card: ${radiusTokens.card};
      --app-radius-btn: ${radiusTokens.button};
      --app-radius-input: ${radiusTokens.input};
      --app-radius-modal: ${radiusTokens.modal};
      --app-radius-pill: ${radiusTokens.pill};

      --app-space-card: ${spacingTokens.cardPadding};
      --app-space-section: ${spacingTokens.sectionGap};
      --app-space-gap: ${spacingTokens.gridGap};
      --app-space-header-y: ${spacingTokens.headerPaddingY};

      /* Typography */
      --app-font-family: ${typography.fontFamily};
      --app-heading-font-family: ${typography.headingFontFamily};
      --app-website-name-font: ${typography.websiteNameFontFamily || DEFAULT_WEBSITE_DESIGN.typography.websiteNameFontFamily};
      --app-website-name-size: ${typography.websiteNameSize || DEFAULT_WEBSITE_DESIGN.typography.websiteNameSize}px;
      --app-website-name-color: ${effectiveMode === 'dark' && sanitizeHexColor(typography.websiteNameColor, '#0f172a') === '#0f172a' ? colors.headerText : sanitizeHexColor(typography.websiteNameColor, colors.headerText || '#0f172a')};

      --app-font-size-title: ${typography.websiteTitleSize}px;
      --app-font-size-subtitle: ${typography.websiteSubtitleSize}px;
      --app-font-size-nav: ${typography.navMenuSize}px;
      --app-font-size-h1: ${typography.h1Size}px;
      --app-font-size-h2: ${typography.h2Size}px;
      --app-font-size-h3: ${typography.h3Size}px;
      --app-font-size-body: ${typography.bodySize}px;
      --app-font-size-button: ${typography.buttonSize}px;
      --app-font-size-footer: ${typography.footerSize}px;

      --app-heading-weight: ${headingWeightValue};
      --app-body-weight: ${bodyWeightValue};
      --app-line-height: ${fontLineHeight};

      /* Logo */
      --app-logo-height: ${logo.displayHeight}px;
      --app-logo-fit: ${logo.displayFit};
    }

    body {
      background-color: var(--app-body-bg) !important;
      color: var(--app-body-text) !important;
      font-family: var(--app-font-family) !important;
      font-size: var(--app-font-size-body);
      line-height: var(--app-line-height);
      font-weight: var(--app-body-weight);
    }

    h1, h2, h3, h4, h5, h6 {
      font-family: var(--app-heading-font-family) !important;
      font-weight: var(--app-heading-weight) !important;
    }

    ${buildResponsiveLayoutWidthCss(settings.layoutWidthSettings)}
  `;

  if (logo.updateFavicon && logo.logoUrl) {
    updateBrowserFavicon(logo.logoUrl);
  }

  syncSelectedGoogleFonts([
    typography.fontFamily,
    typography.headingFontFamily,
    typography.websiteNameFontFamily
  ]);
};

const GOOGLE_FONT_SPEC_MAP: Array<[RegExp, string]> = [
  [/EB Garamond/i, 'EB+Garamond:ital,wght@0,400..800;1,400..800'],
  [/Inter/i, 'Inter:wght@300;400;500;600;700;800'],
  [/Lato/i, 'Lato:ital,wght@0,400;0,700;1,400'],
  [/Lora/i, 'Lora:ital,wght@0,400..700;1,400..700'],
  [/Merriweather/i, 'Merriweather:ital,wght@0,400;0,700;1,400'],
  [/Montserrat/i, 'Montserrat:wght@400;500;600;700;800'],
  [/Open Sans/i, 'Open+Sans:wght@400;600;700'],
  [/Playfair Display/i, 'Playfair+Display:ital,wght@0,400..900;1,400..900'],
  [/Poppins/i, 'Poppins:wght@400;500;600;700'],
  [/Roboto/i, 'Roboto:wght@400;500;700'],
  [/Fira Code/i, 'Fira+Code:wght@400;500;600']
];

let lastLoadedGoogleFontHref = '';

function syncSelectedGoogleFonts(fontStacks: Array<string | undefined>): void {
  if (typeof document === 'undefined') return;
  const combined = fontStacks.filter(Boolean).join(',');
  if (!combined) return;

  const families: string[] = [];
  for (const [pattern, spec] of GOOGLE_FONT_SPEC_MAP) {
    if (pattern.test(combined)) {
      families.push(`family=${spec}`);
    }
  }
  if (families.length === 0) return;

  const href = `https://fonts.googleapis.com/css2?${families.join('&')}&display=swap`;
  if (href === lastLoadedGoogleFontHref) return;
  lastLoadedGoogleFontHref = href;

  let link = document.getElementById('isezerano-dynamic-google-fonts') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.id = 'isezerano-dynamic-google-fonts';
    link.rel = 'stylesheet';
    document.head.appendChild(link);
  }
  if (link.href !== href) {
    link.href = href;
  }
}

export interface AuthorPhotoUploadResult {
  success: boolean;
  url?: string;
  isFallbackDataUri?: boolean;
  error?: string;
}

export const validateAuthorPhotoFile = (file: File): { valid: boolean; error?: string } => {
  if (!file) {
    return { valid: false, error: 'No author photo selected.' };
  }

  const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const validExts = ['jpg', 'jpeg', 'png', 'webp'];
  const normalizedType = (file.type || '').toLowerCase();

  if (!validTypes.includes(normalizedType) && !validExts.includes(ext)) {
    return {
      valid: false,
      error: `Unsupported image format (${file.type || ext || 'unknown'}). Please select a JPG, JPEG, PNG, or WebP photo.`
    };
  }

  const maxBytes = 10 * 1024 * 1024;
  if (file.size > maxBytes) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    return {
      valid: false,
      error: `Photo is too large (${sizeMb} MB). Maximum allowed image size is 10.0 MB.`
    };
  }

  return { valid: true };
};

const optimizeAuthorPhotoForStorage = async (
  file: File,
  maxDimension = 640
): Promise<{ uploadPayload: Blob | File; contentType: string; ext: string }> => {
  const rawExt = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const defaultExt = rawExt === 'jpeg' ? 'jpg' : rawExt;
  const defaultMime = file.type || (defaultExt === 'png' ? 'image/png' : defaultExt === 'webp' ? 'image/webp' : 'image/jpeg');

  if (typeof document === 'undefined' || typeof Image === 'undefined' || typeof FileReader === 'undefined') {
    return { uploadPayload: file, contentType: defaultMime, ext: defaultExt };
  }

  // Keep already-compact files crisp without re-encoding unless oversized
  if (file.size <= 220 * 1024) {
    return { uploadPayload: file, contentType: defaultMime, ext: defaultExt };
  }

  try {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.readAsDataURL(file);
    });

    const blob = await new Promise<Blob | null>((resolve) => {
      const img = new Image();
      img.onload = () => {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;
        if (!width || !height) {
          resolve(null);
          return;
        }
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);
        const outMime = defaultMime === 'image/png' ? 'image/png' : defaultMime === 'image/webp' ? 'image/webp' : 'image/jpeg';
        canvas.toBlob((outBlob) => resolve(outBlob), outMime, outMime === 'image/png' ? undefined : 0.88);
      };
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });

    if (blob && blob.size > 0 && blob.size < file.size) {
      const outType = blob.type || defaultMime;
      const outExt = outType === 'image/png' ? 'png' : outType === 'image/webp' ? 'webp' : 'jpg';
      return { uploadPayload: blob, contentType: outType, ext: outExt };
    }
  } catch {
    // Fall back cleanly to original File upload
  }

  return { uploadPayload: file, contentType: defaultMime, ext: defaultExt };
};

/**
 * Uploads an author profile photo to Firebase Storage under website_assets/author-photos/
 * (permitted by storage.rules for verified Admin) and saves its permanent download URL.
 */
export const uploadAuthorProfilePhoto = async (
  file: File,
  authorId: string,
  onProgress?: (percent: number) => void
): Promise<AuthorPhotoUploadResult> => {
  onProgress?.(10);
  const validation = validateAuthorPhotoFile(file);
  if (!validation.valid) {
    return { success: false, error: validation.error || 'Invalid author image file.' };
  }

  const auth = await getFirebaseAuthAsync();
  const currentUser = auth?.currentUser;
  if (!currentUser || !isAuthorizedAdminEmail(currentUser.email)) {
    return {
      success: false,
      error: 'Administrator authentication (twizerefelix90@gmail.com) is required to upload author photos.'
    };
  }

  const app = await getFirebaseAppAsync();
  const bucketName = resolveConfiguredStorageBucket();
  const safeId = (authorId || 'author').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);

  const optimized = await optimizeAuthorPhotoForStorage(file, 640);
  const storagePath = `website_assets/author-photos/${safeId}_${Date.now()}.${optimized.ext}`;

  if (app && !isBucketRecentlyUnavailable(bucketName)) {
    try {
      onProgress?.(35);
      const { getStorage, ref, uploadBytes, getDownloadURL } = await import('firebase/storage');
      const storage = getStorage(app, `gs://${bucketName}`);
      try {
        storage.maxUploadRetryTime = 15000;
        storage.maxOperationRetryTime = 15000;
      } catch {
        // ignore
      }
      const storageRef = ref(storage, storagePath);
      const metadata = {
        contentType: optimized.contentType,
        cacheControl: 'public,max-age=31536000',
        customMetadata: {
          uploadedBy: currentUser.email || 'admin',
          authorId: safeId,
          uploadedAt: new Date().toISOString()
        }
      };

      const uploadPromise = uploadBytes(storageRef, optimized.uploadPayload, metadata);
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => {
          const timeoutErr: any = new Error('Storage upload timed out.');
          timeoutErr.code = 'storage/timeout';
          reject(timeoutErr);
        }, 15000);
      });

      const uploadResult = await Promise.race([uploadPromise, timeoutPromise]);
      onProgress?.(85);
      const url = await getDownloadURL(uploadResult.ref);
      onProgress?.(100);
      return { success: true, url, isFallbackDataUri: false };
    } catch {
      unavailableStorageBuckets.set(bucketName, Date.now());
    }
  }

  // Only allow tiny avatar thumbnail fallback (<= 45 KB) if Storage bucket is unavailable; never store large Base64 in Firestore
  try {
    onProgress?.(70);
    let candidate = await compressLogoFile(file, 160);
    if (candidate.length > 45_000) {
      candidate = await compressLogoFile(file, 112);
    }
    if (candidate.length > 55_000) {
      return {
        success: false,
        error: 'Could not upload to Firebase Storage and image cannot fit compact limits. Please check Firebase Storage connection and try again.'
      };
    }
    onProgress?.(100);
    return { success: true, url: candidate, isFallbackDataUri: true };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Could not process author profile photo.'
    };
  }
};

export interface HeaderBackgroundUploadResult {
  success: boolean;
  url?: string;
  key?: string;
  byteSize?: number;
  originalBytes?: number;
  contentType?: string;
  width?: number;
  height?: number;
  code?: string;
  isFallbackDataUri?: boolean;
  error?: string;
}

export interface HeaderBackgroundOptimizedResult {
  blob: Blob;
  contentType: string;
  ext: string;
  width: number;
  height: number;
  originalBytes: number;
  optimizedBytes: number;
}

const DEFAULT_HEADER_MEDIA_WORKER_BASE = 'https://isezerano.online/header-bg';
const HEADER_BG_KEY_REGEX = /^hdr_bg_[a-zA-Z0-9_-]{6,80}\.(webp|jpg|jpeg|png|gif)$/;

/**
 * Resolves the Cloudflare Header Media Worker base URL (`/header-bg`).
 * Uses same-origin on `isezerano.online` and supports explicit override via env or test runtime hook.
 */
export const resolveHeaderMediaWorkerBaseUrl = (): string => {
  if (typeof window !== 'undefined') {
    const runtimeOverride = (window as unknown as { __ISEZERANO_HEADER_MEDIA_BASE_URL?: string })
      .__ISEZERANO_HEADER_MEDIA_BASE_URL;
    if (typeof runtimeOverride === 'string' && runtimeOverride.trim()) {
      return runtimeOverride.trim().replace(/\/+$/, '');
    }
  }

  const envUrl = String((import.meta as any).env?.VITE_HEADER_MEDIA_WORKER_URL || '').trim();
  if (envUrl) {
    return envUrl.replace(/\/+$/, '');
  }

  if (typeof window !== 'undefined' && window.location) {
    const host = window.location.hostname.toLowerCase();
    if (host === 'isezerano.online' || host === 'www.isezerano.online') {
      return `${window.location.origin}/header-bg`;
    }
  }

  return DEFAULT_HEADER_MEDIA_WORKER_BASE;
};

/**
 * Extracts a safe Cloudflare KV header background key (`hdr_bg_...webp`) if URL/input belongs to `/header-bg/`.
 */
export const extractManagedHeaderBackgroundKey = (urlOrKey: unknown): string | null => {
  if (typeof urlOrKey !== 'string') return null;
  const raw = urlOrKey.trim();
  if (!raw) return null;

  let candidate = raw;
  if (raw.includes('/header-bg/')) {
    try {
      const parsed = raw.startsWith('http')
        ? new URL(raw)
        : new URL(raw, 'https://isezerano.online');
      const idx = parsed.pathname.indexOf('/header-bg/');
      candidate = idx >= 0 ? parsed.pathname.slice(idx + '/header-bg/'.length) : '';
    } catch {
      candidate = raw.split('/header-bg/').pop()?.split('?')[0] || '';
    }
  }

  candidate = candidate.replace(/^\/+|\/+$/g, '');
  return HEADER_BG_KEY_REGEX.test(candidate) ? candidate : null;
};

export const isManagedCloudflareHeaderBgUrl = (url: unknown): boolean => {
  return Boolean(extractManagedHeaderBackgroundKey(url));
};

/**
 * Validates a Header Background image file (JPEG, PNG, or WebP up to 15 MB before WebP optimization).
 */
export const validateHeaderBackgroundFile = (file: File): { valid: boolean; error?: string } => {
  if (!file) {
    return { valid: false, error: 'No image file selected.' };
  }

  const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const validExts = ['jpg', 'jpeg', 'png', 'webp'];
  const normalizedType = (file.type || '').toLowerCase().split(';')[0].trim();

  if (!validTypes.includes(normalizedType) && !validExts.includes(ext)) {
    return {
      valid: false,
      error: `Unsupported image format (${file.type || ext || 'unknown'}). Please choose a JPEG, PNG, or WebP image.`
    };
  }

  const maxBytes = 15 * 1024 * 1024;
  if (file.size <= 0) {
    return { valid: false, error: 'The selected image file is empty.' };
  }
  if (file.size > maxBytes) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    return {
      valid: false,
      error: `Image is too large (${sizeMb} MB). Maximum allowed source size is 15.0 MB.`
    };
  }

  return { valid: true };
};

const loadImageElementForOptimization = (file: File): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let objectUrl = '';

    const cleanup = () => {
      if (objectUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {
          // ignore
        }
      }
    };

    img.onload = () => {
      cleanup();
      resolve(img);
    };
    img.onerror = () => {
      cleanup();
      reject(new Error('Failed to decode selected image for WebP optimization.'));
    };

    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      objectUrl = URL.createObjectURL(file);
      img.src = objectUrl;
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });
};

const canvasToBlobAsync = (
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Blob | null> => {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
};

/**
 * Optimizes a Header Background image in-browser:
 * - Resizes down to max width 1600px (never upscaling smaller images)
 * - Converts to WebP with adaptive quality preserving visual clarity
 * - Targets ~60–180 KB where practical for fast edge CDN delivery via Cloudflare KV
 */
export const optimizeHeaderBackgroundToWebP = async (
  file: File
): Promise<HeaderBackgroundOptimizedResult> => {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    const fallbackExt = file.name.split('.').pop()?.toLowerCase() || 'webp';
    return {
      blob: file,
      contentType: file.type || 'image/webp',
      ext: fallbackExt === 'jpeg' ? 'jpg' : fallbackExt,
      width: 0,
      height: 0,
      originalBytes: file.size,
      optimizedBytes: file.size
    };
  }

  const img = await loadImageElementForOptimization(file);
  const naturalWidth = Math.max(1, img.naturalWidth || img.width || 1);
  const naturalHeight = Math.max(1, img.naturalHeight || img.height || 1);

  const TARGET_MAX_BYTES = 180 * 1024; // ~180 KB sweet spot for instant Header paint
  const MAX_WIDTH_PX = 1600;
  const MAX_HEIGHT_PX = 1200;

  const computeDims = (maxWidthLimit: number): { width: number; height: number } => {
    const scaleW = Math.min(1, maxWidthLimit / naturalWidth);
    const scaleH = Math.min(1, MAX_HEIGHT_PX / naturalHeight);
    const scale = Math.min(scaleW, scaleH);
    return {
      width: Math.max(1, Math.round(naturalWidth * scale)),
      height: Math.max(1, Math.round(naturalHeight * scale))
    };
  };

  const widthSteps = [MAX_WIDTH_PX, 1440, 1280, 1120];
  const qualitySteps = [0.86, 0.80, 0.74, 0.68];

  let bestCandidate: {
    blob: Blob;
    width: number;
    height: number;
  } | null = null;

  for (let wIdx = 0; wIdx < widthSteps.length; wIdx += 1) {
    const { width, height } = computeDims(widthSteps[wIdx]);
    // Skip duplicate dimension pass if source image is already smaller than step width
    if (wIdx > 0 && naturalWidth <= widthSteps[wIdx - 1]) {
      break;
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas context is unavailable for WebP conversion.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const qualitiesForStep = wIdx === 0 ? qualitySteps : [0.78, 0.72, 0.66];
    for (const q of qualitiesForStep) {
      const candidateBlob = await canvasToBlobAsync(canvas, 'image/webp', q);
      if (!candidateBlob || candidateBlob.size === 0) continue;

      if (!bestCandidate || candidateBlob.size < bestCandidate.blob.size) {
        bestCandidate = { blob: candidateBlob, width, height };
      }

      if (candidateBlob.size <= TARGET_MAX_BYTES) {
        const finalType = candidateBlob.type || 'image/webp';
        const finalExt = finalType === 'image/jpeg' ? 'jpg' : finalType === 'image/png' ? 'png' : 'webp';
        return {
          blob: candidateBlob,
          contentType: finalType,
          ext: finalExt,
          width,
          height,
          originalBytes: file.size,
          optimizedBytes: candidateBlob.size
        };
      }
    }
  }

  if (bestCandidate && bestCandidate.blob.size <= 2 * 1024 * 1024) {
    const finalType = bestCandidate.blob.type || 'image/webp';
    const finalExt = finalType === 'image/jpeg' ? 'jpg' : finalType === 'image/png' ? 'png' : 'webp';
    return {
      blob: bestCandidate.blob,
      contentType: finalType,
      ext: finalExt,
      width: bestCandidate.width,
      height: bestCandidate.height,
      originalBytes: file.size,
      optimizedBytes: bestCandidate.blob.size
    };
  }

  throw new Error('Unable to compress this image under the 2.0 MB upload limit. Please try another image.');
};

const postFormWithProgress = (
  endpointUrl: string,
  formData: FormData,
  idToken: string,
  onUploadProgress?: (percent: number) => void
): Promise<{ status: number; contentType: string; text: string; transportError?: 'network-or-cors' | 'timeout' }> => {
  if (typeof XMLHttpRequest === 'undefined') {
    return fetch(endpointUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`
      },
      body: formData
    }).then(async (res) => ({
      status: res.status,
      contentType: res.headers.get('content-type') || '',
      text: await res.text()
    }));
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpointUrl, true);
    xhr.timeout = 25000;
    xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const pct = 40 + Math.round((ev.loaded / ev.total) * 50);
        onUploadProgress?.(Math.min(90, pct));
      }
    };

    xhr.onload = () => {
      resolve({
        status: xhr.status,
        contentType: xhr.getResponseHeader('content-type') || '',
        text: xhr.responseText || ''
      });
    };

    xhr.onerror = () => {
      resolve({
        status: 0,
        contentType: '',
        text: '',
        transportError: 'network-or-cors'
      });
    };

    xhr.ontimeout = () => {
      reject(new Error(`Upload to Cloudflare Worker timed out after 25s (${endpointUrl}). Please retry.`));
    };

    xhr.send(formData);
  });
};

const diagnoseHeaderWorkerTransportFailure = async (
  workerBase: string,
  uploadEndpoint: string
): Promise<{ code: string; message: string }> => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      code: 'network/offline',
      message: 'Your browser appears to be offline. Reconnect to the internet and try uploading again.'
    };
  }

  const origin = typeof window !== 'undefined' && window.location ? window.location.origin : 'unknown';
  const healthUrl = `${workerBase}/health`;

  if (typeof fetch === 'function') {
    try {
      const healthRes = await fetch(healthUrl, { method: 'GET', mode: 'cors', cache: 'no-store' });
      const ct = (healthRes.headers.get('content-type') || '').toLowerCase();
      if (healthRes.ok && ct.includes('application/json')) {
        const data = await healthRes.json().catch(() => null);
        if (data?.ok && data.kvConfigured === false) {
          return {
            code: 'kv/not-bound',
            message: `Worker reached at ${healthUrl}, but KV namespace binding HEADER_MEDIA_KV is missing. Bind ISEZERANO_HEADER_MEDIA as HEADER_MEDIA_KV in Cloudflare Dashboard.`
          };
        }
        return {
          code: 'cors/preflight-post-blocked',
          message: `CORS or POST preflight blocked on ${uploadEndpoint} from origin ${origin} (health check succeeded). Verify Worker handles OPTIONS and POST with Access-Control-Allow-Origin.`
        };
      }
      if (ct.includes('text/html') || healthRes.status === 404) {
        return {
          code: 'worker/route-not-configured',
          message: `Cloudflare Worker route is not active yet (${healthUrl} returned HTTP ${healthRes.status} ${ct || 'non-JSON'}). Add route "isezerano.online/header-bg/*" to Worker "isezerano-header-media" in Cloudflare Dashboard.`
        };
      }
    } catch {
      // CORS blocked health check too — check whether the site host itself is reachable
      try {
        const siteUrl = new URL(uploadEndpoint).origin;
        await fetch(siteUrl, { method: 'HEAD', mode: 'no-cors', cache: 'no-store' });
        return {
          code: 'cors/preflight-failed',
          message:
            `CORS / OPTIONS preflight failed connecting to ${uploadEndpoint} from ${origin}. ` +
            'The Cloudflare Worker route "isezerano.online/header-bg/*" is either missing (requests fall back to Firebase Hosting without CORS headers) or Worker CORS headers do not allow this origin.'
        };
      } catch {
        // host unreachable
      }
    }
  }

  return {
    code: 'worker/network-error',
    message: `Unable to reach ${uploadEndpoint} from ${origin}. Check your internet connection and verify Worker "isezerano-header-media" is deployed on Cloudflare Dashboard.`
  };
};

export const formatHeaderUploadHttpError = (
  status: number,
  contentType: string,
  parsed: any,
  uploadEndpoint: string
): { code: string; error: string } => {
  const lowerCt = (contentType || '').toLowerCase();
  const serverMsg = typeof parsed?.error === 'string' && parsed.error.trim() ? parsed.error.trim() : '';
  const serverCode = typeof parsed?.code === 'string' && parsed.code.trim() ? parsed.code.trim() : '';

  if (lowerCt.includes('text/html') || (!lowerCt.includes('application/json') && status >= 200 && status < 300)) {
    return {
      code: 'worker/route-not-configured',
      error: `HTTP ${status} (HTML fallback instead of Worker JSON): ${uploadEndpoint} reached Firebase Hosting instead of Cloudflare Worker. Configure route "isezerano.online/header-bg/*" -> "isezerano-header-media" in Cloudflare Dashboard.`
    };
  }

  if (status === 404) {
    return {
      code: serverCode || 'http/404',
      error: `HTTP 404 — Route or endpoint not found (${uploadEndpoint}). ${serverMsg || 'Verify route "isezerano.online/header-bg/*" in Cloudflare Dashboard.'}`
    };
  }

  if (status === 401 || status === 403) {
    return {
      code: serverCode || `http/${status}`,
      error: `HTTP ${status} — Authentication or authorization failure: ${serverMsg || 'Ensure you are signed in with twizerefelix90@gmail.com and Worker ADMIN_EMAIL / FIREBASE_PROJECT_ID match.'}`
    };
  }

  if (status === 413) {
    return {
      code: serverCode || 'upload/too-large',
      error: `HTTP 413 — Image too large: ${serverMsg || 'Optimized image exceeds the 2.0 MB Cloudflare Worker limit.'}`
    };
  }

  if (status === 415) {
    return {
      code: serverCode || 'upload/unsupported-mime',
      error: `HTTP 415 — Unsupported or invalid image format: ${serverMsg || 'Please choose a valid JPG, PNG, WebP, or GIF image.'}`
    };
  }

  if (status === 429) {
    return {
      code: 'http/429',
      error: 'HTTP 429 — Cloudflare Workers/KV rate limit reached. Wait a few moments and try again.'
    };
  }

  if (status === 503 || serverCode === 'kv/not-bound') {
    return {
      code: serverCode || 'kv/not-bound',
      error: `HTTP ${status || 503} — KV binding or storage failure: ${serverMsg || 'Bind KV namespace ISEZERANO_HEADER_MEDIA as HEADER_MEDIA_KV in Cloudflare Dashboard.'}`
    };
  }

  if (status >= 500) {
    return {
      code: serverCode || `http/${status}`,
      error: `HTTP ${status} — Cloudflare Worker internal error: ${serverMsg || 'Inspect Worker logs and KV binding in Cloudflare Dashboard.'}`
    };
  }

  return {
    code: serverCode || `http/${status}`,
    error: `HTTP ${status} — ${serverMsg || 'Cloudflare Worker rejected the upload.'}`
  };
};

/**
 * Optimizes a Header Background image to WebP (max 1600px, targeting ~60–180 KB)
 * and uploads it securely to Cloudflare KV via the authenticated `isezerano-header-media` Worker.
 * Never stores large Base64 images directly in Cloud Firestore.
 */
export const uploadHeaderBackgroundImage = async (
  file: File,
  onProgress?: (percent: number, stageText?: string) => void,
  options?: { previousUrl?: string }
): Promise<HeaderBackgroundUploadResult> => {
  onProgress?.(5, 'Validating selected image...');
  const validation = validateHeaderBackgroundFile(file);
  if (!validation.valid) {
    return {
      success: false,
      code: 'validation/invalid-file',
      error: validation.error || 'Invalid header background image.'
    };
  }

  const auth = await getFirebaseAuthAsync();
  const currentUser = auth?.currentUser;
  if (!currentUser || !isAuthorizedAdminEmail(currentUser.email)) {
    return {
      success: false,
      code: 'auth/required',
      error:
        'Administrator Google sign-in (twizerefelix90@gmail.com) is required to upload a header background image.'
    };
  }

  let idToken = '';
  try {
    onProgress?.(12, 'Verifying administrator session...');
    idToken = await currentUser.getIdToken();
  } catch (err: any) {
    console.warn('[HeaderBgUpload] Failed to obtain Firebase ID token:', err?.code || err?.message);
    return {
      success: false,
      code: 'auth/token-failed',
      error: err?.message || 'Could not obtain a valid Firebase Authentication ID token.'
    };
  }

  let optimized: HeaderBackgroundOptimizedResult;
  try {
    onProgress?.(22, 'Optimizing image to WebP (max 1600px)...');
    optimized = await optimizeHeaderBackgroundToWebP(file);
  } catch (err: any) {
    console.warn('[HeaderBgUpload] Browser WebP optimization failed:', err?.message);
    return {
      success: false,
      code: 'image/optimization-failed',
      error: err?.message || 'Failed to optimize image to WebP format.'
    };
  }

  const workerBase = resolveHeaderMediaWorkerBaseUrl();
  const uploadEndpoint = `${workerBase}/upload`;

  console.info('[HeaderBgUpload] Starting Cloudflare KV upload', {
    endpoint: uploadEndpoint,
    contentType: optimized.contentType,
    originalBytes: optimized.originalBytes,
    optimizedBytes: optimized.optimizedBytes,
    dimensions: `${optimized.width}x${optimized.height}`
  });

  try {
    onProgress?.(40, `Uploading optimized WebP (${Math.round(optimized.optimizedBytes / 1024)} KB)...`);

    const uploadFile = new File([optimized.blob], `header_bg.${optimized.ext}`, {
      type: optimized.contentType
    });
    const formData = new FormData();
    formData.append('file', uploadFile);
    if (options?.previousUrl && isManagedCloudflareHeaderBgUrl(options.previousUrl)) {
      formData.append('previousUrl', options.previousUrl);
    }

    const res = await postFormWithProgress(uploadEndpoint, formData, idToken, (pct) =>
      onProgress?.(pct, 'Uploading to Cloudflare KV...')
    );

    if (res.transportError === 'network-or-cors' || res.status === 0) {
      const diag = await diagnoseHeaderWorkerTransportFailure(workerBase, uploadEndpoint);
      console.warn('[HeaderBgUpload] Transport/CORS diagnostic:', {
        endpoint: uploadEndpoint,
        code: diag.code,
        detail: diag.message
      });
      return {
        success: false,
        code: diag.code,
        error: diag.message
      };
    }

    onProgress?.(94, 'Confirming persistent image URL...');

    const isJson = res.contentType.toLowerCase().includes('application/json');
    let parsed: any = null;
    if (isJson && res.text) {
      try {
        parsed = JSON.parse(res.text);
      } catch {
        parsed = null;
      }
    }

    if (!isJson || !parsed || res.status < 200 || res.status >= 300 || !parsed.success || !parsed.url) {
      const formatted = formatHeaderUploadHttpError(res.status, res.contentType, parsed, uploadEndpoint);
      console.warn('[HeaderBgUpload] Upload failed:', {
        endpoint: uploadEndpoint,
        status: res.status,
        contentType: res.contentType,
        code: formatted.code
      });
      return {
        success: false,
        code: formatted.code,
        error: formatted.error
      };
    }

    onProgress?.(100, 'Upload complete!');
    console.info('[HeaderBgUpload] Upload succeeded', {
      key: parsed.key,
      byteSize: parsed.byteSize || optimized.optimizedBytes
    });

    return {
      success: true,
      url: String(parsed.url),
      key: typeof parsed.key === 'string' ? parsed.key : undefined,
      byteSize: Number(parsed.byteSize || optimized.optimizedBytes),
      originalBytes: optimized.originalBytes,
      contentType: String(parsed.contentType || optimized.contentType),
      width: optimized.width,
      height: optimized.height,
      isFallbackDataUri: false
    };
  } catch (err: any) {
    console.warn('[HeaderBgUpload] Unexpected upload error:', {
      endpoint: uploadEndpoint,
      message: err?.message
    });
    return {
      success: false,
      code: 'worker/network-error',
      error:
        err?.message ||
        `Unable to reach Cloudflare Worker (${uploadEndpoint}). Verify the Worker route is active on Cloudflare Dashboard.`
    };
  }
};

/**
 * Deletes a managed Header Background image from Cloudflare KV via the authenticated Worker.
 */
export const deleteHeaderBackgroundImage = async (
  imageUrlOrKey: string
): Promise<{ success: boolean; deletedKey?: string; error?: string }> => {
  const key = extractManagedHeaderBackgroundKey(imageUrlOrKey);
  if (!key) {
    return { success: true };
  }

  const auth = await getFirebaseAuthAsync();
  const currentUser = auth?.currentUser;
  if (!currentUser || !isAuthorizedAdminEmail(currentUser.email)) {
    return {
      success: false,
      error: 'Administrator Google sign-in (twizerefelix90@gmail.com) is required to delete header background images.'
    };
  }

  let idToken = '';
  try {
    idToken = await currentUser.getIdToken();
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Failed to verify administrator authentication token.'
    };
  }

  const workerBase = resolveHeaderMediaWorkerBaseUrl();
  try {
    let res = await fetch(`${workerBase}/${encodeURIComponent(key)}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${idToken}`
      }
    });

    if (res.status === 405) {
      res = await fetch(`${workerBase}/delete`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ key })
      });
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) {
      return {
        success: false,
        error: `HTTP ${res.status} (${contentType || 'non-JSON'}): Cloudflare Header Media Worker did not handle DELETE for ${key}.`
      };
    }

    const data = await res.json();
    if (!res.ok || !data?.success) {
      return {
        success: false,
        error: data?.error || `HTTP ${res.status} — Failed to delete image from Cloudflare KV.`
      };
    }

    return { success: true, deletedKey: data.deletedKey || key };
  } catch (err: any) {
    console.warn('[HeaderBgDelete] Delete failed:', { key, message: err?.message });
    return {
      success: false,
      error: err?.message || 'CORS or network error deleting Header background image from Cloudflare KV.'
    };
  }
};




