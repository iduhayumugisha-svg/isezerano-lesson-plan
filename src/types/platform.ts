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
export type AdPlacement = 'above_footer';
export type AdType = 'code' | 'banner';
export type AdProviderId = 'hilltopads' | 'adscod' | 'other';
export type InArticleAdSlotKey = 'slot1' | 'slot2' | 'slot3';
export type InArticleAdFormat = 'code' | 'direct_link';
export type HomepageInFeedAdSlotKey = 'slot1' | 'slot2' | 'slot3';

export interface AdSlotConfig {
  enabled: boolean;
  type: AdType;
  code: string; // HTML, Script snippet, Google AdSense
  imageUrl?: string;
  linkUrl?: string;
  altText?: string;
  label?: string; // e.g. "Advertisement" or "Sponsored"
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
  code: string; // Single-execution site-wide head tags (e.g., verification meta tags, approved non-popup native tags)
  mobileEnabled: boolean;
  desktopEnabled: boolean;
  updatedAt?: string;
}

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
  provider: 'hilltopads',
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
  provider: 'hilltopads',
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
  provider: 'hilltopads',
  providerLabel: '',
  code: '',
  mobileEnabled: true,
  desktopEnabled: true
};

export const HILLTOPADS_MULTITAG_VIDEO_SLIDER_SCRIPT_SRC =
  '//conventionalresponse.com/bAXuVDs/d.GjlE0NYvWHcM/pe/m_9OuoZNUQlTkfP/Tocs2jNKTXcy4tObT/MPtQN-zEYB1kNBzvgz5DNBwP';

export const HILLTOPADS_IN_ARTICLE_VAST_TAG_URL =
  'https://sadpicture.com/dUmpF.zwdDGrNEv/Z/GsUo/yebmr9guvZiUPl/kHPJTxc_2BNFTakQxaMszhM/t/NjzCYv1oO_TcE_zwNjwm';

export interface FloatingVideoAdConfig {
  enabled: boolean;
  provider: 'hilltopads';
  zoneFormat: 'multitag_video_slider';
  scriptUrl: string;
  updatedAt?: string;
}

export const DEFAULT_FLOATING_VIDEO_AD_CONFIG: FloatingVideoAdConfig = {
  enabled: false,
  provider: 'hilltopads',
  zoneFormat: 'multitag_video_slider',
  scriptUrl: HILLTOPADS_MULTITAG_VIDEO_SLIDER_SCRIPT_SRC
};

export interface InArticleVastVideoAdConfig {
  enabled: boolean;
  provider: 'hilltopads';
  vastTagUrl: string;
  afterParagraph: number;
  secondPlacementEnabled: boolean;
  secondAfterParagraph: number;
  autoplayMuted: boolean;
  mobileEnabled: boolean;
  desktopEnabled: boolean;
  label?: string;
  updatedAt?: string;
}

export const DEFAULT_IN_ARTICLE_VAST_VIDEO_AD_CONFIG: InArticleVastVideoAdConfig = {
  enabled: false,
  provider: 'hilltopads',
  vastTagUrl: HILLTOPADS_IN_ARTICLE_VAST_TAG_URL,
  afterParagraph: 3,
  secondPlacementEnabled: false,
  secondAfterParagraph: 8,
  autoplayMuted: true,
  mobileEnabled: true,
  desktopEnabled: true,
  label: 'Sponsored Video'
};

export interface AdsSettings {
  masterEnabled: boolean; // Master toggle: false by default
  /** @deprecated Removed from UI & layout; kept optional only for legacy Firestore migration */
  belowHeaderAd?: AdSlotConfig;
  aboveFooterAd: AdSlotConfig;
  inArticleAds?: InArticleAdsSettings;
  homepageInFeedAds?: HomepageInFeedAdsSettings;
  globalScripts?: GlobalAdScriptConfig;
  floatingVideoAd?: FloatingVideoAdConfig;
  inArticleVastVideoAd?: InArticleVastVideoAdConfig;
  displaySettings?: AdsDisplaySettings;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_ADS_SETTINGS: AdsSettings = {
  masterEnabled: false,
  belowHeaderAd: {
    enabled: false,
    type: 'banner',
    code: '',
    imageUrl: '',
    linkUrl: '',
    altText: 'Advertisement',
    label: 'Advertisement'
  },
  aboveFooterAd: {
    enabled: false,
    type: 'banner',
    code: '',
    imageUrl: '',
    linkUrl: '',
    altText: 'Advertisement',
    label: 'Advertisement'
  },
  inArticleAds: DEFAULT_IN_ARTICLE_ADS_SETTINGS,
  homepageInFeedAds: DEFAULT_HOMEPAGE_IN_FEED_ADS_SETTINGS,
  globalScripts: DEFAULT_GLOBAL_AD_SCRIPT_CONFIG,
  floatingVideoAd: DEFAULT_FLOATING_VIDEO_AD_CONFIG,
  inArticleVastVideoAd: DEFAULT_IN_ARTICLE_VAST_VIDEO_AD_CONFIG,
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
