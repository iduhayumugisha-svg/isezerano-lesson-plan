// ==================== ADS DISPLAY SETTINGS ====================
export interface AdsDisplaySettings {
  containerWidthPercent: number; // 40..100 (%)
  maxWidthPx: number;            // 320..1600 (px)
  containerHeightPx: number;     // 60..600 (px)
  marginY: number;               // 0..64 (px)
  marginX: number;               // 0..64 (px)
  paddingPx: number;             // 0..48 (px)
}

export const ADS_DISPLAY_LIMITS = {
  containerWidthPercent: { min: 40, max: 100, step: 5 },
  maxWidthPx: { min: 320, max: 1600, step: 20 },
  containerHeightPx: { min: 60, max: 600, step: 10 },
  marginY: { min: 0, max: 64, step: 2 },
  marginX: { min: 0, max: 64, step: 2 },
  paddingPx: { min: 0, max: 48, step: 2 }
} as const;

export const DEFAULT_ADS_DISPLAY_SETTINGS: AdsDisplaySettings = {
  containerWidthPercent: 100,
  maxWidthPx: 1280,
  containerHeightPx: 220,
  marginY: 8,
  marginX: 0,
  paddingPx: 10
};

export const clampDisplayNumber = (
  value: unknown,
  fallback: number,
  min: number,
  max: number
): number => {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
};

export const normalizeAdsDisplaySettings = (
  raw?: Partial<AdsDisplaySettings> | null
): AdsDisplaySettings => {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_ADS_DISPLAY_SETTINGS };
  }

  return {
    containerWidthPercent: clampDisplayNumber(
      raw.containerWidthPercent,
      DEFAULT_ADS_DISPLAY_SETTINGS.containerWidthPercent,
      ADS_DISPLAY_LIMITS.containerWidthPercent.min,
      ADS_DISPLAY_LIMITS.containerWidthPercent.max
    ),
    maxWidthPx: clampDisplayNumber(
      raw.maxWidthPx,
      DEFAULT_ADS_DISPLAY_SETTINGS.maxWidthPx,
      ADS_DISPLAY_LIMITS.maxWidthPx.min,
      ADS_DISPLAY_LIMITS.maxWidthPx.max
    ),
    containerHeightPx: clampDisplayNumber(
      raw.containerHeightPx,
      DEFAULT_ADS_DISPLAY_SETTINGS.containerHeightPx,
      ADS_DISPLAY_LIMITS.containerHeightPx.min,
      ADS_DISPLAY_LIMITS.containerHeightPx.max
    ),
    marginY: clampDisplayNumber(
      raw.marginY,
      DEFAULT_ADS_DISPLAY_SETTINGS.marginY,
      ADS_DISPLAY_LIMITS.marginY.min,
      ADS_DISPLAY_LIMITS.marginY.max
    ),
    marginX: clampDisplayNumber(
      raw.marginX,
      DEFAULT_ADS_DISPLAY_SETTINGS.marginX,
      ADS_DISPLAY_LIMITS.marginX.min,
      ADS_DISPLAY_LIMITS.marginX.max
    ),
    paddingPx: clampDisplayNumber(
      raw.paddingPx,
      DEFAULT_ADS_DISPLAY_SETTINGS.paddingPx,
      ADS_DISPLAY_LIMITS.paddingPx.min,
      ADS_DISPLAY_LIMITS.paddingPx.max
    )
  };
};

// ==================== ADS TYPES ====================
export type AdPlacement = 'below_header' | 'below_article' | 'above_footer';
export type AdType = 'code' | 'banner';
export type AdProviderId = 'monetag' | 'other';
export type InArticleAdSlotKey = 'slot1' | 'slot2' | 'slot3';
export type InArticleAdFormat = 'code' | 'direct_link';
export type AdBannerFormat = 'banner' | 'code' | 'direct_link';
export type HomepageInFeedAdSlotKey = 'slot1' | 'slot2' | 'slot3';

export interface AdSlotConfig {
  enabled: boolean;
  type: AdType;
  provider?: AdProviderId;
  providerLabel?: string;
  adFormat?: AdBannerFormat;
  zoneId?: string;
  scriptUrl?: string;
  code: string; // HTML, Script snippet, Monetag Banner
  imageUrl?: string;
  linkUrl?: string;
  altText?: string;
  directLinkCard?: InArticleDirectLinkCardConfig;
  mobileEnabled?: boolean;
  desktopEnabled?: boolean;
  label?: string; // e.g. "Advertisement" or "Sponsored"
  updatedAt?: string;
}

export interface InArticleDirectLinkCardConfig {
  directLinkUrl: string;
  headline: string;
  description?: string;
  thumbnailUrl?: string;
  ctaText: string;
  disclosureLabel?: 'Advertisement' | 'Sponsored' | 'Kwamamaza';
}

export interface InArticleAdSlotConfig {
  enabled: boolean;
  provider: AdProviderId;
  providerLabel?: string; // Optional custom network label when provider === 'other'
  adFormat?: InArticleAdFormat; // 'code' (HTML/JS embed) or 'direct_link' (responsive sponsored card)
  code: string;
  directLinkCard?: InArticleDirectLinkCardConfig;
  afterParagraph: number; // Clamped integer 1..50 (defaults: 3, 7, 11)
  mobileEnabled: boolean;
  desktopEnabled: boolean;
  label?: string; // e.g. "Advertisement", "Sponsored", or "Kwamamaza"
  updatedAt?: string;
}

export interface InArticleAdsSettings {
  slot1: InArticleAdSlotConfig;
  slot2: InArticleAdSlotConfig;
  slot3: InArticleAdSlotConfig;
}

export interface HomepageInFeedAdSlotConfig {
  enabled: boolean;
  provider: AdProviderId;
  providerLabel?: string; // Optional custom network label when provider === 'other'
  code: string;
  afterPost: number; // Clamped integer 1..50 (defaults: 4, 8, 12)
  mobileEnabled: boolean;
  desktopEnabled: boolean;
  label?: string; // e.g. "Advertisement" or "Kwamamaza"
  updatedAt?: string;
}

export interface HomepageInFeedAdsSettings {
  slot1: HomepageInFeedAdSlotConfig;
  slot2: HomepageInFeedAdSlotConfig;
  slot3: HomepageInFeedAdSlotConfig;
}

export interface GlobalAdScriptConfig {
  enabled: boolean;
  provider: AdProviderId;
  providerLabel?: string;
  code: string; // Single-execution site-wide head tags (e.g., Monetag <meta name="monetag"> verification, non-popup native tags)
  mobileEnabled: boolean;
  desktopEnabled: boolean;
  updatedAt?: string;
}

export interface MonetagVignetteConfig {
  enabled: boolean;
  zoneId: string;
  scriptUrl: string;
  mobileEnabled: boolean;
  desktopEnabled: boolean;
  updatedAt?: string;
}

export interface MonetagInPagePushConfig {
  enabled: boolean;
  zoneId: string;
  scriptUrl: string;
  mobileEnabled: boolean;
  desktopEnabled: boolean;
  updatedAt?: string;
}

export interface MonetagOnclickConfig {
  enabled: boolean;
  zoneId: string;
  scriptUrl: string;
  mobileEnabled: boolean;
  desktopEnabled: boolean;
  updatedAt?: string;
}

export const VERIFIED_MONETAG_PRESETS = {
  classicPush: {
    domain: '5gvci.com',
    zoneId: '12145119',
    swPath: '/sw.js',
    importUrl: 'https://5gvci.com/act/files/service-worker.min.js?r=sw'
  },
  vignette: {
    zoneId: '12322670',
    scriptUrl: 'https://n6wxm.com/vignette.min.js'
  },
  inPagePush: {
    zoneId: '12322744',
    legacyZoneId: '12321969',
    scriptUrl: 'https://nap5k.com/tag.min.js'
  },
  directLink: {
    zoneId: '12329910',
    url: 'https://uplcm.com/4/12329910'
  },
  onclick: {
    zoneId: '313598',
    scriptUrl: 'https://quge5.com/88/tag.min.js'
  }
} as const;

export const IN_ARTICLE_PARAGRAPH_LIMITS = {
  min: 1,
  max: 50
} as const;

export const DEFAULT_IN_ARTICLE_SLOT_PARAGRAPHS: Record<InArticleAdSlotKey, number> = {
  slot1: 3,
  slot2: 7,
  slot3: 11
};

export const HOMEPAGE_IN_FEED_POSITION_LIMITS = {
  min: 1,
  max: 50
} as const;

export const DEFAULT_HOMEPAGE_IN_FEED_SLOT_POSITIONS: Record<HomepageInFeedAdSlotKey, number> = {
  slot1: 4,
  slot2: 8,
  slot3: 12
};

export const createDefaultInArticleDirectLinkCardConfig = (): InArticleDirectLinkCardConfig => ({
  directLinkUrl: '',
  headline: '',
  description: '',
  thumbnailUrl: '',
  ctaText: '',
  disclosureLabel: 'Sponsored'
});

export const createDefaultInArticleSlotConfig = (
  slotKey: InArticleAdSlotKey
): InArticleAdSlotConfig => ({
  enabled: false,
  provider: 'monetag',
  providerLabel: '',
  adFormat: 'code',
  code: '',
  directLinkCard: createDefaultInArticleDirectLinkCardConfig(),
  afterParagraph: DEFAULT_IN_ARTICLE_SLOT_PARAGRAPHS[slotKey],
  mobileEnabled: true,
  desktopEnabled: true,
  label: 'Advertisement'
});

export const DEFAULT_IN_ARTICLE_ADS_SETTINGS: InArticleAdsSettings = {
  slot1: createDefaultInArticleSlotConfig('slot1'),
  slot2: createDefaultInArticleSlotConfig('slot2'),
  slot3: createDefaultInArticleSlotConfig('slot3')
};

export const createDefaultHomepageInFeedSlotConfig = (
  slotKey: HomepageInFeedAdSlotKey
): HomepageInFeedAdSlotConfig => ({
  enabled: false,
  provider: 'monetag',
  providerLabel: '',
  code: '',
  afterPost: DEFAULT_HOMEPAGE_IN_FEED_SLOT_POSITIONS[slotKey],
  mobileEnabled: true,
  desktopEnabled: true,
  label: 'Advertisement'
});

export const DEFAULT_HOMEPAGE_IN_FEED_ADS_SETTINGS: HomepageInFeedAdsSettings = {
  slot1: createDefaultHomepageInFeedSlotConfig('slot1'),
  slot2: createDefaultHomepageInFeedSlotConfig('slot2'),
  slot3: createDefaultHomepageInFeedSlotConfig('slot3')
};

export const DEFAULT_GLOBAL_AD_SCRIPT_CONFIG: GlobalAdScriptConfig = {
  enabled: false,
  provider: 'monetag',
  providerLabel: '',
  code: '',
  mobileEnabled: true,
  desktopEnabled: true
};

export const DEFAULT_MONETAG_VIGNETTE_CONFIG: MonetagVignetteConfig = {
  enabled: false,
  zoneId: VERIFIED_MONETAG_PRESETS.vignette.zoneId,
  scriptUrl: VERIFIED_MONETAG_PRESETS.vignette.scriptUrl,
  mobileEnabled: true,
  desktopEnabled: true
};

export const DEFAULT_MONETAG_IN_PAGE_PUSH_CONFIG: MonetagInPagePushConfig = {
  enabled: false,
  zoneId: '',
  scriptUrl: '',
  mobileEnabled: true,
  desktopEnabled: true
};

export const DEFAULT_MONETAG_ONCLICK_CONFIG: MonetagOnclickConfig = {
  enabled: false,
  zoneId: '',
  scriptUrl: '',
  mobileEnabled: true,
  desktopEnabled: true
};

export const DEFAULT_BELOW_HEADER_AD: AdSlotConfig = {
  enabled: false,
  type: 'code',
  provider: 'monetag',
  providerLabel: '',
  adFormat: 'code',
  zoneId: '',
  scriptUrl: '',
  code: '',
  imageUrl: '',
  linkUrl: '',
  altText: 'Advertisement',
  directLinkCard: createDefaultInArticleDirectLinkCardConfig(),
  mobileEnabled: true,
  desktopEnabled: true,
  label: 'Advertisement'
};

export const DEFAULT_BELOW_ARTICLE_AD: AdSlotConfig = {
  enabled: false,
  type: 'code',
  provider: 'monetag',
  providerLabel: '',
  adFormat: 'code',
  zoneId: '',
  scriptUrl: '',
  code: '',
  imageUrl: '',
  linkUrl: '',
  altText: 'Advertisement',
  directLinkCard: createDefaultInArticleDirectLinkCardConfig(),
  mobileEnabled: true,
  desktopEnabled: true,
  label: 'Advertisement'
};

export interface AdsSettings {
  masterEnabled: boolean; // Master toggle: false by default
  belowHeaderAd?: AdSlotConfig;
  belowArticleAd?: AdSlotConfig;
  aboveFooterAd: AdSlotConfig;
  vignetteAd?: MonetagVignetteConfig;
  inPagePushAd?: MonetagInPagePushConfig;
  onclickAd?: MonetagOnclickConfig;
  inArticleAds?: InArticleAdsSettings;
  homepageInFeedAds?: HomepageInFeedAdsSettings;
  globalScripts?: GlobalAdScriptConfig;
  displaySettings?: AdsDisplaySettings;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_ADS_SETTINGS: AdsSettings = {
  masterEnabled: false,
  belowHeaderAd: DEFAULT_BELOW_HEADER_AD,
  belowArticleAd: DEFAULT_BELOW_ARTICLE_AD,
  aboveFooterAd: {
    enabled: false,
    type: 'banner',
    code: '',
    imageUrl: '',
    linkUrl: '',
    altText: 'Advertisement',
    label: 'Advertisement'
  },
  vignetteAd: DEFAULT_MONETAG_VIGNETTE_CONFIG,
  inPagePushAd: DEFAULT_MONETAG_IN_PAGE_PUSH_CONFIG,
  onclickAd: DEFAULT_MONETAG_ONCLICK_CONFIG,
  inArticleAds: DEFAULT_IN_ARTICLE_ADS_SETTINGS,
  homepageInFeedAds: DEFAULT_HOMEPAGE_IN_FEED_ADS_SETTINGS,
  globalScripts: DEFAULT_GLOBAL_AD_SCRIPT_CONFIG,
  displaySettings: DEFAULT_ADS_DISPLAY_SETTINGS
};


// ==================== AUTH & FIREBASE CONNECTION TYPES ====================
export type NavPage = 'home' | 'blog' | 'about' | 'contact' | 'privacy' | 'terms';
export type SaasNavPage = NavPage | 'admin';

export type UserRole = 'admin';
export type UserStatus = 'active' | 'inactive';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
}

export interface FirebaseConnectionConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
  firestoreDatabaseId?: string;
  enabled: boolean;
}

// ==================== ANNOUNCEMENTS & FCM TYPES ====================
export interface PushAnnouncement {
  id: string;
  title: string;
  body: string;
  sender: string;
  senderName: string;
  createdAt: string;
  target: 'all_readers' | string;
  targetCount: number;
  priority: 'normal' | 'high' | 'urgent';
  requiresAuth: boolean;
  actionUrl?: string;
  status: 'sent' | 'pending';
  icon?: string;
}

export interface DeviceTokenInfo {
  id: string;
  token: string;
  ownerUid: string;
  ownerEmail: string;
  ownerName: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  browser: string;
  os: string;
  userAgent?: string;
  createdAt: string;
  updatedAt: string;
  lastActive: string;
}

export interface FcmConfigSettings {
  vapidKey: string;
  fcmEnabled: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_VAPID_KEY = 'BCw07Y8f_isezerano_default_vapid_key_placeholder';

// ==================== SLIDER & PRESET IMAGE TYPES ====================
export interface HeroSlide {
  id: string;
  headline: string;
  description: string;
  imageUrl: string;
  buttonText?: string;
  buttonLink?: string;
  order: number;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PresetImage {
  id: string;
  title: string;
  category: string;
  url: string;
}

// ==================== WEBSITE PAGES TYPES ====================
export type EditablePageId = 'home' | 'about' | 'contact' | 'privacy' | 'terms';

export interface PageSection {
  id: string;
  title: string;
  content: string;
  bullets?: string[];
  callout?: string;
}

export interface PageHighlightBox {
  enabled: boolean;
  badge?: string;
  title: string;
  content: string;
}

export interface ContactExtraData {
  schoolName: string;
  address: string;
  email: string;
  phone: string;
  whatsapp: string;
  workingHours: string;
}

export interface WebsitePageContent {
  id: EditablePageId;
  pageName: string;
  badge: string;
  title: string;
  subtitle: string;
  bodyHtml?: string;
  showContactForm?: boolean;
  highlightBox?: PageHighlightBox;
  sections: PageSection[];
  contactData?: ContactExtraData;
  isPublished: boolean;
  lastUpdated: string;
  updatedBy: string;
}
