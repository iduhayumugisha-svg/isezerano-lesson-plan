import {
  WhatsAppButtonPosition,
  WhatsAppButtonSize,
  WhatsAppButtonShape,
  WhatsAppButtonDisplayMode,
  WhatsAppContactSettings,
  DEFAULT_WHATSAPP_CONTACT
} from '../utils/authorAndViewUtils';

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

export const IN_PAGE_PUSH_POLICY_VERSION = 2;

export interface MonetagInPagePushConfig {
  enabled: boolean;
  zoneId: string;
  scriptUrl: string;
  mobileEnabled: boolean;
  desktopEnabled: boolean;
  policyVersion?: number;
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
  desktopEnabled: true,
  policyVersion: IN_PAGE_PUSH_POLICY_VERSION
};

export const DEFAULT_MONETAG_ONCLICK_CONFIG: MonetagOnclickConfig = {
  enabled: false,
  zoneId: '',
  scriptUrl: '',
  mobileEnabled: true,
  desktopEnabled: true
};

export type LessonPlanAdSlotKey = 'top' | 'bottom';
export type LessonPlanAdFormat = 'code' | 'banner' | 'direct_link';

export interface LessonPlanAdSlotConfig {
  enabled: boolean;
  provider: AdProviderId;
  providerLabel?: string;
  adFormat: LessonPlanAdFormat;
  zoneId?: string;
  scriptUrl?: string;
  code: string;
  imageUrl?: string;
  linkUrl?: string;
  altText?: string;
  directLinkCard?: InArticleDirectLinkCardConfig;
  mobileEnabled: boolean;
  desktopEnabled: boolean;
  label?: string;
  minHeightPx?: number;
  updatedAt?: string;
}

export interface LessonPlanInPagePushConfig {
  enabled: boolean;
  zoneId: string;
  scriptUrl: string;
  mobileEnabled: boolean;
  desktopEnabled: boolean;
  label?: string;
  updatedAt?: string;
}

export const DEFAULT_LESSON_PLAN_IN_PAGE_PUSH_CONFIG: LessonPlanInPagePushConfig = {
  enabled: true,
  zoneId: VERIFIED_MONETAG_PRESETS.inPagePush.zoneId,
  scriptUrl: VERIFIED_MONETAG_PRESETS.inPagePush.scriptUrl,
  mobileEnabled: true,
  desktopEnabled: true,
  label: 'Advertisement'
};

export interface LessonPlanAdsSettings {
  top: LessonPlanAdSlotConfig;
  bottom: LessonPlanAdSlotConfig;
  inPagePush?: LessonPlanInPagePushConfig;
}

export const LESSON_PLAN_AD_HEIGHT_LIMITS = {
  min: 50,
  max: 250
} as const;

export const createDefaultLessonPlanAdSlotConfig = (
  _slotKey: LessonPlanAdSlotKey
): LessonPlanAdSlotConfig => ({
  enabled: false,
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
  label: 'Advertisement',
  minHeightPx: 90
});

export const DEFAULT_LESSON_PLAN_ADS_SETTINGS: LessonPlanAdsSettings = {
  top: createDefaultLessonPlanAdSlotConfig('top'),
  bottom: createDefaultLessonPlanAdSlotConfig('bottom'),
  inPagePush: DEFAULT_LESSON_PLAN_IN_PAGE_PUSH_CONFIG
};

export interface AdsSettings {
  masterEnabled: boolean; // Master toggle: false by default
  aboveFooterAd: AdSlotConfig;
  vignetteAd?: MonetagVignetteConfig;
  inPagePushAd?: MonetagInPagePushConfig;
  onclickAd?: MonetagOnclickConfig;
  inArticleAds?: InArticleAdsSettings;
  homepageInFeedAds?: HomepageInFeedAdsSettings;
  lessonPlanAds?: LessonPlanAdsSettings;
  globalScripts?: GlobalAdScriptConfig;
  displaySettings?: AdsDisplaySettings;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_ADS_SETTINGS: AdsSettings = {
  masterEnabled: false,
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
  lessonPlanAds: DEFAULT_LESSON_PLAN_ADS_SETTINGS,
  globalScripts: DEFAULT_GLOBAL_AD_SCRIPT_CONFIG,
  displaySettings: DEFAULT_ADS_DISPLAY_SETTINGS
};


// ==================== AUTH & FIREBASE CONNECTION TYPES ====================
export type NavPage = 'home' | 'blog' | 'about' | 'contact' | 'privacy' | 'terms';
export type SaasNavPage = NavPage | 'admin' | 'nursery';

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

// --- Merged from src/types/blog.ts ---

export interface BlogAuthor {
  id?: string;
  name: string;
  role: string;
  photoUrl?: string;
  email?: string;
}

export type BlogImageStorageMode = 'firebase_storage' | 'firestore_embedded';

export type BlogImageSizePreset = 'small' | 'medium' | 'large' | 'custom';
export type BlogImageAlignment = 'left' | 'center' | 'right';

export interface BlogPost {
  id: string;
  title: string;
  slug: string; // Unique SEO-friendly URL slug
  content: string; // Rich HTML formatted content (multiple paragraphs & typography)
  excerpt: string; // Short summary for cards and meta description
  thumbnailUrl: string; // Persistent HTTPS Storage URL, compressed Data URI, or '' (default placeholder)
  thumbnailAlt?: string;
  thumbnailStorageMode?: BlogImageStorageMode;
  thumbnailIsCustomOverride?: boolean; // True only if admin explicitly picked a cover separate from article images
  featuredImage?: string | { url?: string | null } | null;
  coverImage?: string | { url?: string | null } | null;
  image?: string | { url?: string | null } | null;
  imageUrl?: string | null;
  bannerImage?: string | null;
  category: string;
  author: BlogAuthor;
  publishedAt: string; // ISO 8601 date string (empty when draft never published)
  updatedAt?: string;
  status: 'published' | 'draft';
  tags?: string[];
  views?: number;
  readTimeMinutes?: number;
}

export interface BlogCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  isDefault?: boolean; // True for categories originally created by AI
  createdAt?: string;
  updatedAt?: string;
}

export const BLOG_CATEGORIES = [
  'All Categories',
  'General News',
  'National',
  'Education',
  'Opinion',
  'Culture & Sports',
  'Announcements'
] as const;

export const BLOG_WRITE_CATEGORIES = BLOG_CATEGORIES.filter(
  (c) => c !== 'All Categories'
);

export const DEFAULT_AI_BLOG_CATEGORIES: BlogCategory[] = [
  {
    id: 'ai_cat_general_news',
    name: 'General News',
    slug: 'general-news',
    description: 'Latest breaking stories, top headlines, and verified news reports.',
    isDefault: true
  },
  {
    id: 'ai_cat_national',
    name: 'National',
    slug: 'national',
    description: 'National news, public affairs, and community developments across Rwanda.',
    isDefault: true
  },
  {
    id: 'ai_cat_education',
    name: 'Education',
    slug: 'education',
    description: 'Education news, academic policy updates, and institutional reports.',
    isDefault: true
  },
  {
    id: 'ai_cat_opinion',
    name: 'Opinion',
    slug: 'opinion',
    description: 'Editorial commentary, perspectives, and in-depth analysis.',
    isDefault: true
  },
  {
    id: 'ai_cat_culture_sports',
    name: 'Culture & Sports',
    slug: 'culture-and-sports',
    description: 'Arts, culture, youth initiatives, and sports coverage.',
    isDefault: true
  },
  {
    id: 'ai_cat_announcements',
    name: 'Announcements',
    slug: 'announcements',
    description: 'Official notices, press releases, and important public updates.',
    isDefault: true
  }
];

export interface BlogImageUploadResult {
  success: boolean;
  url?: string;
  storageMode?: BlogImageStorageMode;
  byteSize?: number;
  width?: number;
  height?: number;
  fallbackNotice?: string;
  error?: string;
}

// --- Merged from src/types/websiteDesign.ts ---

export type {
  WhatsAppButtonPosition,
  WhatsAppButtonSize,
  WhatsAppButtonShape,
  WhatsAppButtonDisplayMode,
  WhatsAppContactSettings
};
export { DEFAULT_WHATSAPP_CONTACT };

export type CategoryFontWeight = 'normal' | 'medium' | 'bold';
export type CategoryStylingMode = 'all' | 'individual';

export interface CategoryItemStyle {
  fontSize: number;
  textColor: string;
  backgroundColor: string;
  fontWeight: CategoryFontWeight;
  activeTextColor?: string;
  activeBackgroundColor?: string;
}

export interface CategoryNavAppearanceSettings {
  mode: CategoryStylingMode;
  fontSize: number;
  textColor: string;
  backgroundColor: string;
  fontWeight: CategoryFontWeight;
  activeTextColor: string;
  activeBackgroundColor: string;
  perCategory: Record<string, Partial<CategoryItemStyle>>;
}

export const DEFAULT_ALL_NEWS_LABEL = 'All News';

export const DEFAULT_CATEGORY_NAV_APPEARANCE: CategoryNavAppearanceSettings = {
  mode: 'all',
  fontSize: 14,
  textColor: '#334155',
  backgroundColor: 'transparent',
  fontWeight: 'medium',
  activeTextColor: '#0f766e',
  activeBackgroundColor: 'transparent',
  perCategory: {}
};

export type AppearanceMode = 'light' | 'dark' | 'system';
export type BorderRadiusPreset = 'none' | 'small' | 'medium' | 'large' | 'rounded';
export type LayoutSpacingDensity = 'compact' | 'comfortable';

export type HeaderBackgroundMode = 'color' | 'image';
export type HeaderBackgroundSize = 'cover' | 'contain';
export type HeaderBackgroundPosition = 'center' | 'top' | 'bottom' | 'left' | 'right';

export interface HeaderBackgroundSettings {
  mode: HeaderBackgroundMode;
  imageUrl: string;
  size: HeaderBackgroundSize;
  position: HeaderBackgroundPosition;
  repeat: 'no-repeat';
  overlayEnabled: boolean;
  overlayOpacity: number;
}

export const DEFAULT_HEADER_BACKGROUND: HeaderBackgroundSettings = {
  mode: 'color',
  imageUrl: '',
  size: 'cover',
  position: 'center',
  repeat: 'no-repeat',
  overlayEnabled: true,
  overlayOpacity: 0.35
};

export interface WebsiteAppearanceSettings {
  mode: AppearanceMode;
  presetId: string;
  borderRadius: BorderRadiusPreset;
  spacing: LayoutSpacingDensity;
  headerBackground?: HeaderBackgroundSettings;
}

export interface WebsiteColorSettings {
  // Core Brand & System Tokens
  primaryColor: string;       // Global Primary Color
  secondaryColor: string;     // Global Secondary Color
  accentColor: string;        // Global Accent Color
  borderColor: string;        // Global Border Color
  successBg: string;          // Success Notification Background Color (and Saved & Published status)
  successText: string;        // Success Notification Text Color
  errorBg: string;            // Error Notification Background Color
  warningBg: string;          // Warning Notification Background Color
  modalOverlayBg: string;     // Modal / Overlay Background Color

  // Header and Navigation Bar
  headerBg: string;           // Header background color
  headerText: string;         // Header title and text
  headerBorder: string;       // Border below header
  navLinkHover: string;       // Navigation link hover tint
  navLinkActive: string;      // Active navigation item highlight

  // Website Body and Page Background
  bodyBg: string;             // Overall page background
  bodyText: string;           // Standard body text
  mutedText: string;          // Muted labels and subtitles

  // Main Content Sections and Cards
  cardBg: string;             // Cards, panels and containers
  cardBorder: string;         // Borders of content cards
  accentBg: string;           // Highlighted pill or alert background

  // Buttons, Links, and Forms
  primaryButtonBg: string;    // Main CTA buttons (Dashboard, Save, Export)
  primaryButtonText: string;  // Text on primary buttons
  secondaryButtonBg: string;  // Secondary buttons
  secondaryButtonText: string;// Text on secondary buttons
  linkColor: string;          // Hyperlinks
  formInputBorder: string;    // Form input borders
  formFocusRing: string;      // Form input focus outline color

  // Footer Background and Footer Text
  footerBg: string;           // Footer background
  footerHeadingText: string;  // Footer section headings
  footerBodyText: string;     // Footer descriptions and body
  footerLinkColor: string;    // Footer links and staff badge

  // Headings and Paragraph Text
  headingPrimary: string;     // H1 and main section headings
  headingSecondary: string;   // H2, H3 and sub-headings

  // Sidebars and Additional Sections
  sidebarBg: string;          // Side drawer or menu background
  sidebarText: string;        // Sidebar text
  accentBadgeBg: string;      // Badge backgrounds
  accentBadgeText: string;    // Badge text
}

export interface WebsiteTypographySettings {
  // Font Families
  fontFamily: string;         // Body font family (e.g., Times New Roman, Georgia, Inter, etc.)
  headingFontFamily: string;  // Headings font family

  // Website Name Dedicated Typography Controls
  websiteNameFontFamily: string; // Dedicated font family for public Website Name display
  websiteNameSize: number;       // Base desktop font size in px for Website Name (scales responsively on mobile)
  websiteNameColor: string;      // Dedicated font color hex for Website Name

  // Font Sizes (in px, with strict responsive scaling)
  websiteTitleSize: number;   // Header platform title (16px - 32px)
  websiteSubtitleSize: number;// Header subtitle (10px - 18px)
  navMenuSize: number;        // Top navigation links (12px - 18px)
  h1Size: number;             // Main page title (24px - 48px)
  h2Size: number;             // Section headings (18px - 36px)
  h3Size: number;             // Sub-headings (14px - 24px)
  bodySize: number;           // Paragraph and table body (13px - 20px)
  buttonSize: number;         // Buttons and form inputs (12px - 18px)
  footerSize: number;         // Footer text and copyright (11px - 16px)

  // Typography Weights & Line Spacing
  headingWeight: 'normal' | 'medium' | 'semibold' | 'bold';
  bodyWeight: 'normal' | 'medium';
  lineHeight: 'tight' | 'normal' | 'relaxed';

  // Global Website Font Scale (Ingano y'Inyuguti kuri Website Yose)
  fontScale: number;          // Relative scale factor (0.80 to 1.50, default: 1.0)
  fontSizePreset: 'small' | 'normal' | 'medium' | 'large' | 'extra-large';
}

export interface WebsiteLogoSettings {
  logoUrl: string;            // URL or base64 data URI of the logo
  isCustomLogo: boolean;      // True if user uploaded/selected custom logo
  displayHeight: number;      // Height in px (28px - 84px)
  displayFit: 'contain' | 'cover'; // Aspect ratio fit style
  borderRadius: 'rounded-xl' | 'rounded-lg' | 'rounded-full' | 'rounded-none';
  altText: string;            // Accessible alt description
  showInHeader: boolean;      // Show in top navigation bar
  showInFooter: boolean;      // Show in footer brand section
  showInAdminGateway: boolean;// Show in admin login card
  showInSidebar: boolean;     // Show in mobile drawer and sidebar
  updateFavicon: boolean;     // Dynamically sync browser tab favicon
}

export interface WebsiteBrandingSettings {
  platformTitle: string;          // Main website name in header, footer, meta
  platformSubtitle: string;       // Subtitle (e.g. News & Information Portal)
  websiteDescription: string;     // Public website description displayed in branding & SEO metadata
  allNewsLabel?: string;          // Editable public label replacing default "All News"
  showWebsiteName: boolean;       // Visibility toggle: show/hide website name on public website
  showWebsiteDescription: boolean;// Visibility toggle: show/hide website description on public website
  footerTagline: string;          // Footer description/tagline
  footerCopyright: string;        // Copyright statement in footer
  homepageWelcomeHeadline?: string; // Optional custom administrator headline
  homepageCustomNote?: string;      // Optional custom administrator note/content
}

export interface WebsiteFooterSettings {
  introDescription: string;      // Custom footer description/intro text (empty inherits websiteDescription/footerTagline)
  portalNotice: string;          // Footer portal notice beside Globe icon
  additionalNotice: string;      // Optional additional footer notice/message (hidden when empty)
  adminLinkLabel: string;        // Label for Admin Portal link in footer
  sectionsHeading: string;       // Heading for Navigation/Sections column
  legalHeading: string;          // Heading for Contact & Legal column
  contactLinkLabel: string;      // Optional label override for Contact link (empty uses localized default)
  privacyLinkLabel: string;      // Optional label override for Privacy link (empty uses localized default)
  termsLinkLabel: string;        // Optional label override for Terms link (empty uses localized default)
  copyrightText: string;         // Footer copyright line (empty inherits branding.footerCopyright)
}

export type SectionType = 
  | 'masthead' 
  | 'hero' 
  | 'editorial_profile' 
  | 'callout' 
  | 'rich_text' 
  | 'custom_cards' 
  | 'faq' 
  | 'contact_card';

export interface SectionCardItem {
  id: string;
  title: string;
  description: string;
  badge?: string;
  icon?: string;
  buttonText?: string;
  buttonLink?: string;
  buttonStyle?: 'primary' | 'secondary' | 'amber' | 'outline';
  items?: string[];
}

export interface SectionCustomContent {
  headline?: string;
  subheadline?: string;
  bodyText?: string;
  badgeText?: string;
  bgStyle?: 'default' | 'white' | 'slate_dark' | 'teal_gradient' | 'amber_soft' | 'blue_soft';
  textColor?: string;
  customBgColor?: string;
  customTextColor?: string;
  imageUrl?: string;
  primaryButtonText?: string;
  primaryButtonLink?: string;
  secondaryButtonText?: string;
  secondaryButtonLink?: string;
  cards?: SectionCardItem[];
  itemsList?: string[];
}

export interface HomepageSectionConfig {
  id: string;
  type?: SectionType;
  label: string;
  description: string;
  enabled: boolean;
  order: number;
  options?: Record<string, boolean>;
  content?: SectionCustomContent;
}

export interface NavigationMenuItem {
  id: string;
  label: string;
  path: string; // 'home' | 'blog' | 'about' | 'contact' | 'privacy' | 'terms' | 'admin' or custom URL
  isExternal?: boolean;
  icon?: string; // 'Home' | 'BookOpen' | 'Award' | 'ShieldCheck' | 'FileText' | 'User' | 'Compass' | 'MapPin'
  badge?: string;
  badgeColor?: 'teal' | 'amber' | 'blue' | 'rose';
  enabled: boolean;
  order: number;
  openInNewTab?: boolean;
  location: 'header' | 'footer' | 'both';
}

export interface WebsiteDesignVersion {
  id: string;
  timestamp: string;
  publishedBy: string;
  note?: string;
  snapshot: WebsiteDesignSettings;
}

// ==================== WEBSITE LAYOUT & WIDTH SETTINGS ====================
export type LayoutWidthMode = 'full' | 'boxed' | 'custom';
export type LayoutWidthUnit = 'px' | '%';
export type LayoutBuilderPageId =
  | 'home'
  | 'blog'
  | 'article'
  | 'about'
  | 'contact'
  | 'privacy'
  | 'terms';

export interface BreakpointWidthConfig {
  mode: LayoutWidthMode;
  maxWidthValue: number;
  maxWidthUnit: LayoutWidthUnit;
  paddingX: number;
}

export interface AreaLayoutWidthConfig {
  enabled: boolean;
  desktop: BreakpointWidthConfig;
  tablet: BreakpointWidthConfig;
  mobile: BreakpointWidthConfig;
}

export interface WebsiteLayoutWidthSettings {
  header: AreaLayoutWidthConfig;
  mainContent: AreaLayoutWidthConfig;
  footer: AreaLayoutWidthConfig;
  pages: Record<LayoutBuilderPageId, AreaLayoutWidthConfig>;
}

// ==================== DYNAMIC PAGE COLUMN BUILDER TYPES ====================
export type ColumnAlignment = 'left' | 'center' | 'right';
export type ColumnButtonStyle = 'primary' | 'secondary' | 'outline';
export type ColumnWidgetType =
  | 'none'
  | 'latest_news'
  | 'category_links'
  | 'editorial_notice'
  | 'contact_summary'
  | 'whatsapp_cta';

export interface DynamicPageColumn {
  id: string;
  widthPercent: number;
  tabletWidthPercent: number;
  mobileWidthPercent: number;
  visibleDesktop: boolean;
  visibleTablet: boolean;
  visibleMobile: boolean;
  heading: string;
  text: string;
  imageUrl: string;
  imageAlt: string;
  linkText: string;
  linkUrl: string;
  buttonText: string;
  buttonLink: string;
  buttonStyle: ColumnButtonStyle;
  widgetType: ColumnWidgetType;
  backgroundColor: string;
  textColor: string;
  paddingPx: number;
  alignment: ColumnAlignment;
  borderWidth: number;
  borderColor: string;
  borderRadius: number;
}

export interface PageColumnRow {
  id: string;
  title: string;
  enabled: boolean;
  placement: 'top' | 'bottom';
  gapPx: number;
  stackOnMobile: boolean;
  columns: DynamicPageColumn[];
}

export interface PageColumnLayoutConfig {
  pageId: LayoutBuilderPageId;
  rows: PageColumnRow[];
}

export type WebsitePageColumnLayouts = Record<LayoutBuilderPageId, PageColumnLayoutConfig>;

// ==================== VISUAL DRAG-AND-DROP HEADER DESIGNER ====================
export type HeaderDeviceViewport = 'desktop' | 'tablet' | 'mobile';

export type HeaderElementType =
  | 'hamburger_menu'
  | 'logo'
  | 'site_title'
  | 'category_nav'
  | 'notification_bell'
  | 'language_selector'
  | 'search'
  | 'nav_link'
  | 'lesson_prep'
  | 'nursery_report_card'
  | 'import_students'
  | 'menu'
  | 'text'
  | 'heading'
  | 'button'
  | 'image'
  | 'video'
  | 'icon'
  | 'container'
  | 'spacer'
  | 'divider'
  | 'background'
  | 'ad_placeholder';

export interface HeaderElementResponsiveLayout {
  xPercent: number;
  yPercent: number;
  widthPercent: number;
  heightPx: number;
  visible: boolean;
  fontSizePx?: number;
  textAlign?: 'left' | 'center' | 'right';
  paddingPx?: number;
}

export interface HeaderFormattedRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  href?: string;
}

export interface HeaderElementStyle {
  backgroundColor: string;
  textColor: string;
  fontSizePx: number;
  fontWeight: '400' | '500' | '600' | '700' | '800';
  fontFamily?: string;
  lineHeight?: number;
  textAlign: 'left' | 'center' | 'right';
  borderWidthPx: number;
  borderColor: string;
  borderRadiusPx: number;
  paddingPx: number;
  marginPx: number;
  opacity: number;
  rotationDeg?: number;
  shadow: 'none' | 'sm' | 'md';
}

export interface HeaderMenuLinkEntry {
  id: string;
  label: string;
  href: string;
  openInNewTab?: boolean;
}

export interface HeaderElementProps {
  text?: string;
  subtitle?: string;
  href?: string;
  openInNewTab?: boolean;
  iconName?: string;
  imageUrl?: string;
  imageAlt?: string;
  imageFit?: 'cover' | 'contain';
  videoUrl?: string;
  videoEmbedUrl?: string;
  videoSourceType?: 'direct' | 'embed';
  videoMimeType?: 'video/mp4' | 'video/webm' | 'video/quicktime';
  posterUrl?: string;
  autoplay?: boolean;
  muted?: boolean;
  loop?: boolean;
  playsInline?: boolean;
  showControls?: boolean;
  showSoundToggle?: boolean;
  videoFit?: 'cover' | 'contain';
  objectPosition?: 'center' | 'top' | 'bottom' | 'left' | 'right';
  pauseWhenOffscreen?: boolean;
  preloadMode?: 'metadata' | 'none' | 'auto';
  cropTopPercent?: number;
  cropRightPercent?: number;
  cropBottomPercent?: number;
  cropLeftPercent?: number;
  formattedRuns?: HeaderFormattedRun[];
  allowWrap?: boolean;
  placeholderText?: string;
  dividerOrientation?: 'horizontal' | 'vertical';
  menuLinks?: HeaderMenuLinkEntry[];
  showSubtitle?: boolean;
  showDescription?: boolean;
  showLogo?: boolean;
  showLanguageFlags?: boolean;
  adLabel?: string;
  buttonVariant?: 'primary' | 'secondary' | 'outline';
}

export interface HeaderDesignerElement {
  id: string;
  name: string;
  type: HeaderElementType;
  rowId: string;
  columnId: string;
  parentId?: string;
  locked: boolean;
  zIndex: number;
  lockAspectRatio: boolean;
  minWidthPercent: number;
  maxWidthPercent: number;
  minHeightPx: number;
  maxHeightPx: number;
  layout: Record<HeaderDeviceViewport, HeaderElementResponsiveLayout>;
  style: HeaderElementStyle;
  props: HeaderElementProps;
}

export interface HeaderDesignerColumn {
  id: string;
  name: string;
  widthPercent: number;
  minHeightPx: number;
  backgroundColor: string;
  paddingPx: number;
  borderRadiusPx: number;
}

export interface HeaderDesignerRow {
  id: string;
  name: string;
  enabled: boolean;
  backgroundColor: string;
  borderBottomColor: string;
  borderBottomWidthPx: number;
  columnGapPx: number;
  stackOnMobile: boolean;
  paddingX: Record<HeaderDeviceViewport, number>;
  paddingY: Record<HeaderDeviceViewport, number>;
  heightPx: Record<HeaderDeviceViewport, number>;
  visible: Record<HeaderDeviceViewport, boolean>;
  columns: HeaderDesignerColumn[];
}

export interface HeaderCanvasBreakpointConfig {
  widthMode: 'full' | 'boxed' | 'custom';
  maxWidthValue: number;
  maxWidthUnit: 'px' | '%';
  paddingX: number;
  paddingY: number;
}

export type MobileHeaderLayoutMode = 'one-row' | 'two-row' | 'custom';

export interface VisualHeaderDesignConfig {
  enabled: boolean;
  sticky: boolean;
  snapToGrid: boolean;
  gridStepPercent: number;
  backgroundColor: string;
  borderBottomColor: string;
  borderBottomWidthPx: number;
  mobileLayoutMode?: MobileHeaderLayoutMode;
  mobilePreviewWidthPx?: number;
  canvas: Record<HeaderDeviceViewport, HeaderCanvasBreakpointConfig>;
  rows: HeaderDesignerRow[];
  elements: HeaderDesignerElement[];
  mastheadElementsInitialized?: boolean;
  lessonPrepElementInitialized?: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface AuthorProfile {
  id: string;
  name: string;
  role?: string;
  photoUrl?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface WebsiteDesignSettings {
  branding: WebsiteBrandingSettings;
  colors: WebsiteColorSettings;
  appearance?: WebsiteAppearanceSettings;
  typography: WebsiteTypographySettings;
  logo: WebsiteLogoSettings;
  categoryNav?: CategoryNavAppearanceSettings;
  homepageSections?: HomepageSectionConfig[];
  navigationMenus?: NavigationMenuItem[];
  whatsappContact?: WhatsAppContactSettings;
  footerSettings?: WebsiteFooterSettings;
  layoutWidthSettings?: WebsiteLayoutWidthSettings;
  pageColumnLayouts?: WebsitePageColumnLayouts;
  headerDesigner?: VisualHeaderDesignConfig;
  authorProfiles?: AuthorProfile[];
  versionHistory?: WebsiteDesignVersion[];
  updatedAt: string;
  updatedBy: string;
}

export const DEFAULT_WEBSITE_FOOTER_SETTINGS: WebsiteFooterSettings = {
  introDescription: '',
  portalNotice: 'Independent Digital News & Information Portal',
  additionalNotice: '',
  adminLinkLabel: 'Admin Portal',
  sectionsHeading: 'News & Sections',
  legalHeading: 'Contact & Legal',
  contactLinkLabel: '',
  privacyLinkLabel: '',
  termsLinkLabel: '',
  copyrightText: ''
};

export const DEFAULT_WEBSITE_BRANDING: WebsiteBrandingSettings = {
  platformTitle: 'ISEZERANO ONLINE',
  platformSubtitle: 'News & Information Portal',
  websiteDescription: 'ISEZERANO ONLINE – Independent digital news, breaking updates, features, and community information.',
  allNewsLabel: DEFAULT_ALL_NEWS_LABEL,
  showWebsiteName: true,
  showWebsiteDescription: true,
  footerTagline: 'ISEZERANO ONLINE – Independent digital news, timely reporting, and public announcements.',
  footerCopyright: '© 2026 ISEZERANO ONLINE. All rights reserved.',
  homepageWelcomeHeadline: '',
  homepageCustomNote: ''
};

export const DEFAULT_APPEARANCE_STATE: WebsiteAppearanceSettings = {
  mode: 'light',
  presetId: 'official-teal-light',
  borderRadius: 'medium',
  spacing: 'comfortable',
  headerBackground: { ...DEFAULT_HEADER_BACKGROUND }
};

export const DEFAULT_WEBSITE_COLORS: WebsiteColorSettings = {
  primaryColor: '#0f766e',
  secondaryColor: '#0f172a',
  accentColor: '#14b8a6',
  borderColor: '#e2e8f0',
  successBg: '#0d9488',
  successText: '#ffffff',
  errorBg: '#dc2626',
  warningBg: '#d97706',
  modalOverlayBg: '#090e1a',

  headerBg: '#ffffff',
  headerText: '#0f172a',
  headerBorder: '#e2e8f0',
  navLinkHover: '#0d9488',
  navLinkActive: '#0f766e',

  bodyBg: '#f8fafc',
  bodyText: '#1e293b',
  mutedText: '#64748b',

  cardBg: '#ffffff',
  cardBorder: '#e2e8f0',
  accentBg: '#f0fdfa',

  primaryButtonBg: '#0f766e',
  primaryButtonText: '#ffffff',
  secondaryButtonBg: '#0f172a',
  secondaryButtonText: '#ffffff',
  linkColor: '#0f766e',
  formInputBorder: '#cbd5e1',
  formFocusRing: '#14b8a6',

  footerBg: '#090e1a',
  footerHeadingText: '#ffffff',
  footerBodyText: '#94a3b8',
  footerLinkColor: '#2dd4bf',

  headingPrimary: '#0f172a',
  headingSecondary: '#334155',

  sidebarBg: '#0f172a',
  sidebarText: '#ffffff',
  accentBadgeBg: '#ccfbf1',
  accentBadgeText: '#115e59'
};

export const DEFAULT_WEBSITE_TYPOGRAPHY: WebsiteTypographySettings = {
  fontFamily: "'Times New Roman', Times, Baskerville, Georgia, serif",
  headingFontFamily: "'Times New Roman', Times, Baskerville, Georgia, serif",
  websiteNameFontFamily: "'Times New Roman', Times, Baskerville, Georgia, serif",
  websiteNameSize: 26,
  websiteNameColor: '#0f172a',
  websiteTitleSize: 20,
  websiteSubtitleSize: 12,
  navMenuSize: 14,
  h1Size: 36,
  h2Size: 24,
  h3Size: 18,
  bodySize: 15,
  buttonSize: 14,
  footerSize: 13,
  headingWeight: 'bold',
  bodyWeight: 'normal',
  lineHeight: 'normal',
  fontScale: 1.0,
  fontSizePreset: 'normal'
};

export const DEFAULT_WEBSITE_LOGO: WebsiteLogoSettings = {
  logoUrl: '',
  isCustomLogo: false,
  displayHeight: 48,
  displayFit: 'cover',
  borderRadius: 'rounded-xl',
  altText: 'ISEZERANO ONLINE Logo',
  showInHeader: true,
  showInFooter: true,
  showInAdminGateway: true,
  showInSidebar: true,
  updateFavicon: true
};

export const DEFAULT_NAVIGATION_MENUS: NavigationMenuItem[] = [
  {
    id: 'nav-home',
    label: 'Ahabanza (Home)',
    path: 'home',
    enabled: true,
    order: 1,
    location: 'both'
  },
  {
    id: 'nav-blog',
    label: 'All News',
    path: 'blog',
    icon: 'FileText',
    enabled: true,
    order: 2,
    location: 'both'
  },
  {
    id: 'nav-contact',
    label: 'Contact Us',
    path: 'contact',
    icon: 'MapPin',
    enabled: true,
    order: 3,
    location: 'footer'
  },
  {
    id: 'nav-privacy',
    label: 'Privacy Policy',
    path: 'privacy',
    icon: 'ShieldCheck',
    enabled: true,
    order: 4,
    location: 'footer'
  },
  {
    id: 'nav-terms',
    label: 'Terms & Conditions',
    path: 'terms',
    icon: 'FileText',
    enabled: true,
    order: 5,
    location: 'footer'
  },
  {
    id: 'nav-admin',
    label: 'Admin Portal',
    path: 'admin',
    icon: 'ShieldCheck',
    enabled: true,
    order: 6,
    location: 'both'
  }
];

export const DEFAULT_HOMEPAGE_SECTIONS: HomepageSectionConfig[] = [
  {
    id: 'masthead',
    type: 'masthead',
    label: 'Portal Masthead Banner',
    description: 'Header branding, edition date, and portal tagline',
    enabled: true,
    order: 1,
    options: {
      showDateTicker: true,
      showEditorialBadge: true
    },
    content: {
      headline: 'ISEZERANO ONLINE',
      subheadline: 'News & Information Portal',
      badgeText: 'Independent Digital Newsroom',
      bodyText: 'ISEZERANO ONLINE — Timely journalism, breaking stories, and public updates.'
    }
  },
  {
    id: 'hero',
    type: 'hero',
    label: 'Lead Story & Featured Headlines',
    description: 'Top breaking news spotlight and editorial highlights',
    enabled: true,
    order: 2,
    options: {
      showAllNewsButton: true
    },
    content: {
      headline: 'ISEZERANO ONLINE — Independent Digital News & Information',
      badgeText: 'Newsroom Desk • Breaking Updates',
      bodyText: 'Read verified reporting, special features, community updates, and live coverage freely across desktop and mobile.',
      primaryButtonText: 'Browse All News',
      primaryButtonLink: 'blog',
      secondaryButtonText: 'Contact Newsroom',
      secondaryButtonLink: 'contact',
      itemsList: [
        'Free public access with no login required',
        'Organized news categories and fast article search',
        'Mobile-optimized reading and instant social sharing'
      ]
    }
  },
  {
    id: 'editorial_profile',
    type: 'editorial_profile',
    label: 'About the Newsroom',
    description: 'Editorial mission and public contact links',
    enabled: true,
    order: 3,
    options: {
      showAboutButton: true,
      showContactButton: true
    },
    content: {
      headline: 'ISEZERANO ONLINE Editorial Desk',
      badgeText: 'Editorial Information',
      bodyText: 'Delivering accurate, timely news coverage, analysis, and public information across Rwanda and beyond.',
      primaryButtonText: 'Contact Us',
      primaryButtonLink: 'contact',
      secondaryButtonText: 'About Us',
      secondaryButtonLink: 'about'
    }
  }
];

export const createDefaultAreaLayoutWidthConfig = (
  desktopMaxWidth: number = 1280,
  desktopMode: LayoutWidthMode = 'boxed'
): AreaLayoutWidthConfig => ({
  enabled: false,
  desktop: {
    mode: desktopMode,
    maxWidthValue: desktopMaxWidth,
    maxWidthUnit: 'px',
    paddingX: 32
  },
  tablet: {
    mode: desktopMode,
    maxWidthValue: Math.min(desktopMaxWidth, 1024),
    maxWidthUnit: 'px',
    paddingX: 24
  },
  mobile: {
    mode: 'full',
    maxWidthValue: 100,
    maxWidthUnit: '%',
    paddingX: 16
  }
});

export const DEFAULT_WEBSITE_LAYOUT_WIDTHS: WebsiteLayoutWidthSettings = {
  header: createDefaultAreaLayoutWidthConfig(1280, 'boxed'),
  mainContent: createDefaultAreaLayoutWidthConfig(1280, 'boxed'),
  footer: createDefaultAreaLayoutWidthConfig(1280, 'boxed'),
  pages: {
    home: createDefaultAreaLayoutWidthConfig(1280, 'boxed'),
    blog: createDefaultAreaLayoutWidthConfig(1152, 'boxed'),
    article: createDefaultAreaLayoutWidthConfig(768, 'boxed'),
    about: createDefaultAreaLayoutWidthConfig(1024, 'boxed'),
    contact: createDefaultAreaLayoutWidthConfig(1024, 'boxed'),
    privacy: createDefaultAreaLayoutWidthConfig(896, 'boxed'),
    terms: createDefaultAreaLayoutWidthConfig(1024, 'boxed')
  }
};

export const DEFAULT_PAGE_COLUMN_LAYOUTS: WebsitePageColumnLayouts = {
  home: { pageId: 'home', rows: [] },
  blog: { pageId: 'blog', rows: [] },
  article: { pageId: 'article', rows: [] },
  about: { pageId: 'about', rows: [] },
  contact: { pageId: 'contact', rows: [] },
  privacy: { pageId: 'privacy', rows: [] },
  terms: { pageId: 'terms', rows: [] }
};

export const DEFAULT_WEBSITE_DESIGN: WebsiteDesignSettings = {
  branding: DEFAULT_WEBSITE_BRANDING,
  colors: DEFAULT_WEBSITE_COLORS,
  appearance: DEFAULT_APPEARANCE_STATE,
  typography: DEFAULT_WEBSITE_TYPOGRAPHY,
  logo: DEFAULT_WEBSITE_LOGO,
  categoryNav: DEFAULT_CATEGORY_NAV_APPEARANCE,
  homepageSections: DEFAULT_HOMEPAGE_SECTIONS,
  navigationMenus: DEFAULT_NAVIGATION_MENUS,
  whatsappContact: DEFAULT_WHATSAPP_CONTACT,
  footerSettings: DEFAULT_WEBSITE_FOOTER_SETTINGS,
  layoutWidthSettings: DEFAULT_WEBSITE_LAYOUT_WIDTHS,
  pageColumnLayouts: DEFAULT_PAGE_COLUMN_LAYOUTS,
  authorProfiles: [],
  versionHistory: [],
  updatedAt: '2026-01-01T00:00:00.000Z',
  updatedBy: 'system'
};
