import {
  type AppearanceMode,
  type BorderRadiusPreset,
  type HeaderBackgroundPosition,
  type HeaderBackgroundSettings,
  type HeaderBackgroundSize,
  type LayoutSpacingDensity,
  type WebsiteAppearanceSettings,
  type WebsiteColorSettings,
  DEFAULT_HEADER_BACKGROUND,
  CategoryFontWeight,
  CategoryItemStyle,
  CategoryNavAppearanceSettings,
  CategoryStylingMode,
  DEFAULT_ALL_NEWS_LABEL,
  DEFAULT_CATEGORY_NAV_APPEARANCE,
  DEFAULT_HOMEPAGE_SECTIONS,
  DEFAULT_WEBSITE_BRANDING,
  DEFAULT_WEBSITE_FOOTER_SETTINGS,
  HomepageSectionConfig,
  SectionCardItem,
  WebsiteBrandingSettings,
  WebsiteFooterSettings
} from '../types/platform';
import {
  isValidPersistentImageSrc,
  sanitizeHexColor
} from './authorAndViewUtils';
import type {
  CSSProperties
} from 'react';

export interface AppearanceThemePreset {
  id: string;
  name: string;
  description: string;
  mode: 'light' | 'dark';
  colors: Partial<WebsiteColorSettings>;
  borderRadius?: BorderRadiusPreset;
  spacing?: LayoutSpacingDensity;
}

export const DEFAULT_APPEARANCE_SETTINGS: WebsiteAppearanceSettings = {
  mode: 'light',
  presetId: 'official-teal-light',
  borderRadius: 'medium',
  spacing: 'comfortable',
  headerBackground: { ...DEFAULT_HEADER_BACKGROUND }
};

export const BORDER_RADIUS_MAP: Record<
  BorderRadiusPreset,
  {
    label: string;
    card: string;
    button: string;
    input: string;
    modal: string;
    pill: string;
  }
> = {
  none: { label: 'Sharp (0px)', card: '0px', button: '0px', input: '0px', modal: '0px', pill: '0px' },
  small: { label: 'Subtle (4px)', card: '6px', button: '4px', input: '4px', modal: '8px', pill: '4px' },
  medium: { label: 'Editorial (12px)', card: '12px', button: '8px', input: '8px', modal: '16px', pill: '9999px' },
  large: { label: 'Modern (16px)', card: '16px', button: '12px', input: '12px', modal: '20px', pill: '9999px' },
  rounded: { label: 'Pill Soft (24px)', card: '24px', button: '16px', input: '14px', modal: '24px', pill: '9999px' }
};

export const SPACING_DENSITY_MAP: Record<
  LayoutSpacingDensity,
  {
    label: string;
    cardPadding: string;
    sectionGap: string;
    gridGap: string;
    headerPaddingY: string;
  }
> = {
  compact: {
    label: 'Compact',
    cardPadding: '0.875rem',
    sectionGap: '1.25rem',
    gridGap: '0.75rem',
    headerPaddingY: '0.5rem'
  },
  comfortable: {
    label: 'Comfortable',
    cardPadding: '1.5rem',
    sectionGap: '2rem',
    gridGap: '1.25rem',
    headerPaddingY: '0.875rem'
  }
};

export const isValidHexColor = (value: string): boolean => {
  return /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.test((value || '').trim());
};

export const normalizeHexColor = (value: unknown, fallback: string): string => {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
};

export const hexToRgb = (hex: string): { r: number; g: number; b: number } => {
  const normalized = normalizeHexColor(hex, '#0f172a');
  const num = parseInt(normalized.slice(1), 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
};

export const hexToRgba = (hex: string, alpha: number): string => {
  const { r, g, b } = hexToRgb(hex);
  const clamped = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${clamped})`;
};

export const getRelativeLuminance = (hex: string): number => {
  const { r, g, b } = hexToRgb(hex);
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
};

export const getContrastRatio = (hex1: string, hex2: string): number => {
  const l1 = getRelativeLuminance(hex1);
  const l2 = getRelativeLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
};

export const getReadableContrastText = (bgHex: string): string => {
  const darkText = '#0f172a';
  const lightText = '#ffffff';
  return getContrastRatio(bgHex, lightText) >= getContrastRatio(bgHex, darkText)
    ? lightText
    : darkText;
};

export const DEFAULT_LIGHT_COLORS: WebsiteColorSettings = {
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

export const DEFAULT_DARK_COLORS: WebsiteColorSettings = {
  primaryColor: '#14b8a6',
  secondaryColor: '#1e293b',
  accentColor: '#2dd4bf',
  borderColor: '#1e293b',
  successBg: '#059669',
  successText: '#ffffff',
  errorBg: '#dc2626',
  warningBg: '#d97706',
  modalOverlayBg: '#020617',

  headerBg: '#0f172a',
  headerText: '#f8fafc',
  headerBorder: '#1e293b',
  navLinkHover: '#2dd4bf',
  navLinkActive: '#14b8a6',

  bodyBg: '#090e1a',
  bodyText: '#e2e8f0',
  mutedText: '#94a3b8',

  cardBg: '#111827',
  cardBorder: '#1e293b',
  accentBg: '#132a2c',

  primaryButtonBg: '#0d9488',
  primaryButtonText: '#ffffff',
  secondaryButtonBg: '#1e293b',
  secondaryButtonText: '#f8fafc',
  linkColor: '#2dd4bf',
  formInputBorder: '#334155',
  formFocusRing: '#2dd4bf',

  footerBg: '#050811',
  footerHeadingText: '#f8fafc',
  footerBodyText: '#94a3b8',
  footerLinkColor: '#2dd4bf',

  headingPrimary: '#f8fafc',
  headingSecondary: '#cbd5e1',

  sidebarBg: '#050811',
  sidebarText: '#f8fafc',
  accentBadgeBg: '#134e4a',
  accentBadgeText: '#99f6e4'
};

export const APPEARANCE_THEME_PRESETS: AppearanceThemePreset[] = [
  {
    id: 'official-teal-light',
    name: 'Official Teal Press',
    description: 'Signature crisp white broadsheet with deep newsroom teal accents.',
    mode: 'light',
    colors: DEFAULT_LIGHT_COLORS
  },
  {
    id: 'broadsheet-navy-light',
    name: 'Classic Broadsheet Navy',
    description: 'Authoritative slate-navy editorial masthead with cobalt links.',
    mode: 'light',
    colors: {
      ...DEFAULT_LIGHT_COLORS,
      primaryColor: '#1e3a8a',
      secondaryColor: '#0f172a',
      accentColor: '#3b82f6',
      borderColor: '#cbd5e1',
      headerBorder: '#cbd5e1',
      cardBorder: '#cbd5e1',
      navLinkHover: '#2563eb',
      navLinkActive: '#1e3a8a',
      accentBg: '#eff6ff',
      primaryButtonBg: '#1e3a8a',
      primaryButtonText: '#ffffff',
      linkColor: '#1d4ed8',
      formFocusRing: '#3b82f6',
      footerBg: '#0f172a',
      footerLinkColor: '#93c5fd',
      accentBadgeBg: '#dbeafe',
      accentBadgeText: '#1e40af',
      successBg: '#059669',
      successText: '#ffffff'
    }
  },
  {
    id: 'archival-sepia-light',
    name: 'Warm Archival Paper',
    description: 'Soft warm cream paper canvas with espresso ink and terracotta accents.',
    mode: 'light',
    colors: {
      ...DEFAULT_LIGHT_COLORS,
      primaryColor: '#9a3412',
      secondaryColor: '#451a03',
      accentColor: '#d97706',
      bodyBg: '#faf7f2',
      cardBg: '#ffffff',
      headerBg: '#fdfbf7',
      headerText: '#292524',
      bodyText: '#292524',
      mutedText: '#78716c',
      headingPrimary: '#1c1917',
      headingSecondary: '#44403c',
      borderColor: '#e7e5e4',
      headerBorder: '#e7e5e4',
      cardBorder: '#e7e5e4',
      formInputBorder: '#d6d3d1',
      navLinkHover: '#b45309',
      navLinkActive: '#9a3412',
      accentBg: '#fffbeb',
      primaryButtonBg: '#9a3412',
      primaryButtonText: '#ffffff',
      secondaryButtonBg: '#292524',
      secondaryButtonText: '#ffffff',
      linkColor: '#9a3412',
      formFocusRing: '#d97706',
      footerBg: '#1c1917',
      footerLinkColor: '#fbbf24',
      accentBadgeBg: '#fef3c7',
      accentBadgeText: '#92400e',
      successBg: '#15803d',
      successText: '#ffffff'
    }
  },
  {
    id: 'emerald-civic-light',
    name: 'Civic Forest Emerald',
    description: 'Fresh civic green editorial palette tuned for regional news coverage.',
    mode: 'light',
    colors: {
      ...DEFAULT_LIGHT_COLORS,
      primaryColor: '#047857',
      secondaryColor: '#064e3b',
      accentColor: '#10b981',
      navLinkHover: '#059669',
      navLinkActive: '#047857',
      accentBg: '#ecfdf5',
      primaryButtonBg: '#047857',
      primaryButtonText: '#ffffff',
      linkColor: '#047857',
      formFocusRing: '#10b981',
      footerBg: '#022c22',
      footerLinkColor: '#6ee7b7',
      accentBadgeBg: '#d1fae5',
      accentBadgeText: '#065f46',
      successBg: '#047857',
      successText: '#ffffff'
    }
  },
  {
    id: 'midnight-slate-dark',
    name: 'Midnight Slate Dark',
    description: 'Low-glare dark newsroom canvas with bright teal readability accents.',
    mode: 'dark',
    colors: DEFAULT_DARK_COLORS
  },
  {
    id: 'obsidian-amber-dark',
    name: 'Obsidian Gold Night',
    description: 'True charcoal-black night reading mode with warm gold highlights.',
    mode: 'dark',
    colors: {
      ...DEFAULT_DARK_COLORS,
      primaryColor: '#f59e0b',
      secondaryColor: '#27272a',
      accentColor: '#fbbf24',
      borderColor: '#27272a',
      headerBg: '#121215',
      headerText: '#fafafa',
      headerBorder: '#27272a',
      bodyBg: '#09090b',
      bodyText: '#e4e4e7',
      mutedText: '#a1a1aa',
      cardBg: '#141418',
      cardBorder: '#27272a',
      accentBg: '#27200f',
      navLinkHover: '#fbbf24',
      navLinkActive: '#f59e0b',
      primaryButtonBg: '#d97706',
      primaryButtonText: '#ffffff',
      secondaryButtonBg: '#27272a',
      secondaryButtonText: '#fafafa',
      linkColor: '#fbbf24',
      formInputBorder: '#3f3f46',
      formFocusRing: '#f59e0b',
      footerBg: '#050507',
      footerLinkColor: '#fbbf24',
      headingPrimary: '#fafafa',
      headingSecondary: '#d4d4d8',
      accentBadgeBg: '#451a03',
      accentBadgeText: '#fde68a',
      successBg: '#16a34a',
      successText: '#ffffff'
    }
  }
];

export const normalizeColorSettings = (
  raw?: Partial<WebsiteColorSettings>
): WebsiteColorSettings => {
  const input = raw || {};
  const primaryColor = normalizeHexColor(
    input.primaryColor ?? input.primaryButtonBg,
    DEFAULT_LIGHT_COLORS.primaryColor
  );
  const secondaryColor = normalizeHexColor(
    input.secondaryColor ?? input.secondaryButtonBg,
    DEFAULT_LIGHT_COLORS.secondaryColor
  );
  const accentColor = normalizeHexColor(
    input.accentColor ?? input.formFocusRing ?? input.navLinkHover,
    DEFAULT_LIGHT_COLORS.accentColor
  );
  const borderColor = normalizeHexColor(
    input.borderColor ?? input.cardBorder ?? input.headerBorder,
    DEFAULT_LIGHT_COLORS.borderColor
  );

  return {
    primaryColor,
    secondaryColor,
    accentColor,
    borderColor,
    successBg: normalizeHexColor(input.successBg, DEFAULT_LIGHT_COLORS.successBg),
    successText: normalizeHexColor(input.successText, DEFAULT_LIGHT_COLORS.successText),
    errorBg: normalizeHexColor(input.errorBg, DEFAULT_LIGHT_COLORS.errorBg),
    warningBg: normalizeHexColor(input.warningBg, DEFAULT_LIGHT_COLORS.warningBg),
    modalOverlayBg: normalizeHexColor(input.modalOverlayBg, DEFAULT_LIGHT_COLORS.modalOverlayBg),

    headerBg: normalizeHexColor(input.headerBg, DEFAULT_LIGHT_COLORS.headerBg),
    headerText: normalizeHexColor(input.headerText, DEFAULT_LIGHT_COLORS.headerText),
    headerBorder: normalizeHexColor(input.headerBorder ?? borderColor, DEFAULT_LIGHT_COLORS.headerBorder),
    navLinkHover: normalizeHexColor(input.navLinkHover ?? accentColor, DEFAULT_LIGHT_COLORS.navLinkHover),
    navLinkActive: normalizeHexColor(input.navLinkActive ?? primaryColor, DEFAULT_LIGHT_COLORS.navLinkActive),

    bodyBg: normalizeHexColor(input.bodyBg, DEFAULT_LIGHT_COLORS.bodyBg),
    bodyText: normalizeHexColor(input.bodyText, DEFAULT_LIGHT_COLORS.bodyText),
    mutedText: normalizeHexColor(input.mutedText, DEFAULT_LIGHT_COLORS.mutedText),

    cardBg: normalizeHexColor(input.cardBg, DEFAULT_LIGHT_COLORS.cardBg),
    cardBorder: normalizeHexColor(input.cardBorder ?? borderColor, DEFAULT_LIGHT_COLORS.cardBorder),
    accentBg: normalizeHexColor(input.accentBg, DEFAULT_LIGHT_COLORS.accentBg),

    primaryButtonBg: normalizeHexColor(input.primaryButtonBg ?? primaryColor, DEFAULT_LIGHT_COLORS.primaryButtonBg),
    primaryButtonText: normalizeHexColor(input.primaryButtonText, DEFAULT_LIGHT_COLORS.primaryButtonText),
    secondaryButtonBg: normalizeHexColor(input.secondaryButtonBg ?? secondaryColor, DEFAULT_LIGHT_COLORS.secondaryButtonBg),
    secondaryButtonText: normalizeHexColor(input.secondaryButtonText, DEFAULT_LIGHT_COLORS.secondaryButtonText),
    linkColor: normalizeHexColor(input.linkColor ?? primaryColor, DEFAULT_LIGHT_COLORS.linkColor),
    formInputBorder: normalizeHexColor(input.formInputBorder ?? borderColor, DEFAULT_LIGHT_COLORS.formInputBorder),
    formFocusRing: normalizeHexColor(input.formFocusRing ?? accentColor, DEFAULT_LIGHT_COLORS.formFocusRing),

    footerBg: normalizeHexColor(input.footerBg, DEFAULT_LIGHT_COLORS.footerBg),
    footerHeadingText: normalizeHexColor(input.footerHeadingText, DEFAULT_LIGHT_COLORS.footerHeadingText),
    footerBodyText: normalizeHexColor(input.footerBodyText, DEFAULT_LIGHT_COLORS.footerBodyText),
    footerLinkColor: normalizeHexColor(input.footerLinkColor, DEFAULT_LIGHT_COLORS.footerLinkColor),

    headingPrimary: normalizeHexColor(input.headingPrimary ?? input.headerText, DEFAULT_LIGHT_COLORS.headingPrimary),
    headingSecondary: normalizeHexColor(input.headingSecondary ?? input.bodyText, DEFAULT_LIGHT_COLORS.headingSecondary),

    sidebarBg: normalizeHexColor(input.sidebarBg, DEFAULT_LIGHT_COLORS.sidebarBg),
    sidebarText: normalizeHexColor(input.sidebarText, DEFAULT_LIGHT_COLORS.sidebarText),
    accentBadgeBg: normalizeHexColor(input.accentBadgeBg, DEFAULT_LIGHT_COLORS.accentBadgeBg),
    accentBadgeText: normalizeHexColor(input.accentBadgeText, DEFAULT_LIGHT_COLORS.accentBadgeText)
  };
};

const VALID_HEADER_BG_POSITIONS: ReadonlySet<HeaderBackgroundPosition> = new Set([
  'center',
  'top',
  'bottom',
  'left',
  'right'
]);

export const isSafeHeaderBackgroundUrl = (rawUrl: unknown): rawUrl is string => {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (/["'()\\\r\n]/.test(trimmed)) return false;
  return isValidPersistentImageSrc(trimmed);
};

export const normalizeHeaderBackgroundSettings = (
  raw?: Partial<HeaderBackgroundSettings> | null
): HeaderBackgroundSettings => {
  const imageUrl = isSafeHeaderBackgroundUrl(raw?.imageUrl) ? raw!.imageUrl.trim() : '';
  const mode = raw?.mode === 'image' && imageUrl ? 'image' : raw?.mode === 'image' ? 'image' : 'color';
  const size: HeaderBackgroundSize =
    raw?.size === 'contain' || raw?.size === 'cover'
      ? raw.size
      : DEFAULT_HEADER_BACKGROUND.size;
  const position: HeaderBackgroundPosition =
    typeof raw?.position === 'string' && VALID_HEADER_BG_POSITIONS.has(raw.position as HeaderBackgroundPosition)
      ? (raw.position as HeaderBackgroundPosition)
      : DEFAULT_HEADER_BACKGROUND.position;
  const overlayEnabled =
    typeof raw?.overlayEnabled === 'boolean'
      ? raw.overlayEnabled
      : DEFAULT_HEADER_BACKGROUND.overlayEnabled;
  const parsedOpacity = Number(raw?.overlayOpacity);
  const overlayOpacity = Number.isFinite(parsedOpacity)
    ? Math.max(0, Math.min(0.9, Math.round(parsedOpacity * 100) / 100))
    : DEFAULT_HEADER_BACKGROUND.overlayOpacity;

  return {
    mode,
    imageUrl,
    size,
    position,
    repeat: 'no-repeat',
    overlayEnabled,
    overlayOpacity
  };
};

export const resolveHeaderBackgroundOverlayRgba = (
  headerBackground: HeaderBackgroundSettings,
  _headerTextHex: string,
  headerBgHex: string
): string => {
  const opacity = Math.max(0, Math.min(0.9, Number(headerBackground.overlayOpacity ?? 0.35)));
  if (!headerBackground.overlayEnabled || opacity <= 0) {
    return 'transparent';
  }
  const normalizedHeaderBg = normalizeHexColor(headerBgHex, '#ffffff');
  return hexToRgba(normalizedHeaderBg, opacity);
};

export const normalizeAppearanceSettings = (
  raw?: Partial<WebsiteAppearanceSettings>
): WebsiteAppearanceSettings => {
  const mode: AppearanceMode =
    raw?.mode === 'light' || raw?.mode === 'dark' || raw?.mode === 'system'
      ? raw.mode
      : DEFAULT_APPEARANCE_SETTINGS.mode;

  const borderRadius: BorderRadiusPreset =
    raw?.borderRadius === 'none' ||
    raw?.borderRadius === 'small' ||
    raw?.borderRadius === 'medium' ||
    raw?.borderRadius === 'large' ||
    raw?.borderRadius === 'rounded'
      ? raw.borderRadius
      : DEFAULT_APPEARANCE_SETTINGS.borderRadius;

  const spacing: LayoutSpacingDensity =
    raw?.spacing === 'compact' || raw?.spacing === 'comfortable'
      ? raw.spacing
      : DEFAULT_APPEARANCE_SETTINGS.spacing;

  const presetId =
    typeof raw?.presetId === 'string' && raw.presetId.trim()
      ? raw.presetId.trim()
      : DEFAULT_APPEARANCE_SETTINGS.presetId;

  const headerBackground = normalizeHeaderBackgroundSettings(raw?.headerBackground);

  return { mode, presetId, borderRadius, spacing, headerBackground };
};

export const resolveEffectiveAppearanceMode = (
  mode: AppearanceMode,
  systemPrefersDark: boolean
): 'light' | 'dark' => {
  if (mode === 'dark') return 'dark';
  if (mode === 'light') return 'light';
  return systemPrefersDark ? 'dark' : 'light';
};

/**
 * Resolves the effective runtime colors taking Light / Dark / System Default mode into account.
 * In `system` mode, if stored surface luminance conflicts with OS preference, derives harmonious
 * surface tokens from the corresponding Light/Dark default palette while preserving brand & alert customizations.
 */
export const resolveEffectiveColors = (
  rawColors: WebsiteColorSettings,
  appearance: WebsiteAppearanceSettings,
  systemPrefersDark: boolean
): { effectiveMode: 'light' | 'dark'; colors: WebsiteColorSettings } => {
  const colors = normalizeColorSettings(rawColors);
  const effectiveMode = resolveEffectiveAppearanceMode(appearance.mode, systemPrefersDark);

  if (appearance.mode === 'system') {
    const bodyLum = getRelativeLuminance(colors.bodyBg);
    if (effectiveMode === 'dark' && bodyLum > 0.35) {
      return {
        effectiveMode: 'dark',
        colors: {
          ...DEFAULT_DARK_COLORS,
          primaryColor: colors.primaryColor === DEFAULT_LIGHT_COLORS.primaryColor ? DEFAULT_DARK_COLORS.primaryColor : colors.primaryColor,
          accentColor: colors.accentColor === DEFAULT_LIGHT_COLORS.accentColor ? DEFAULT_DARK_COLORS.accentColor : colors.accentColor,
          primaryButtonBg: colors.primaryButtonBg === DEFAULT_LIGHT_COLORS.primaryButtonBg ? DEFAULT_DARK_COLORS.primaryButtonBg : colors.primaryButtonBg,
          primaryButtonText: colors.primaryButtonText,
          successBg: colors.successBg,
          successText: colors.successText,
          errorBg: colors.errorBg,
          warningBg: colors.warningBg,
          modalOverlayBg: colors.modalOverlayBg
        }
      };
    }
    if (effectiveMode === 'light' && bodyLum < 0.2) {
      return {
        effectiveMode: 'light',
        colors: {
          ...DEFAULT_LIGHT_COLORS,
          primaryColor: colors.primaryColor === DEFAULT_DARK_COLORS.primaryColor ? DEFAULT_LIGHT_COLORS.primaryColor : colors.primaryColor,
          accentColor: colors.accentColor === DEFAULT_DARK_COLORS.accentColor ? DEFAULT_LIGHT_COLORS.accentColor : colors.accentColor,
          primaryButtonBg: colors.primaryButtonBg === DEFAULT_DARK_COLORS.primaryButtonBg ? DEFAULT_LIGHT_COLORS.primaryButtonBg : colors.primaryButtonBg,
          primaryButtonText: colors.primaryButtonText,
          successBg: colors.successBg,
          successText: colors.successText,
          errorBg: colors.errorBg,
          warningBg: colors.warningBg,
          modalOverlayBg: colors.modalOverlayBg
        }
      };
    }
  }

  return { effectiveMode, colors };
};

// --- Merged from src/utils/websiteDesignUtils.ts ---

export type {
  CategoryFontWeight,
  CategoryItemStyle,
  CategoryNavAppearanceSettings,
  CategoryStylingMode
};
export { DEFAULT_ALL_NEWS_LABEL, DEFAULT_CATEGORY_NAV_APPEARANCE };

// ==================== SCROLL HELPERS ====================
/**
 * Scrolls the natural document window back to the top on page/article navigation.
 */
export function scrollMainContentToTop(behavior: ScrollBehavior = 'auto'): void {
  if (typeof window === 'undefined') return;
  window.scrollTo({ top: 0, behavior });
}

// ==================== FOOTER HELPERS ====================
export const DEFAULT_FOOTER_COPYRIGHT_TEXT = DEFAULT_WEBSITE_BRANDING.footerCopyright;
export const DEFAULT_FOOTER_FALLBACK_INTRO =
  'Trusted news, analysis, and timely stories for readers.';

const sanitizeFooterText = (
  raw: unknown,
  maxLength: number,
  fallback = ''
): string => {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLength);
};

export const normalizeFooterSettings = (
  raw?: Partial<WebsiteFooterSettings> | null
): WebsiteFooterSettings => {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_WEBSITE_FOOTER_SETTINGS };
  }

  return {
    introDescription: sanitizeFooterText(raw.introDescription, 600, ''),
    portalNotice: sanitizeFooterText(
      raw.portalNotice,
      160,
      DEFAULT_WEBSITE_FOOTER_SETTINGS.portalNotice
    ),
    additionalNotice: sanitizeFooterText(raw.additionalNotice, 600, ''),
    adminLinkLabel: sanitizeFooterText(
      raw.adminLinkLabel,
      60,
      DEFAULT_WEBSITE_FOOTER_SETTINGS.adminLinkLabel
    ),
    sectionsHeading: sanitizeFooterText(
      raw.sectionsHeading,
      80,
      DEFAULT_WEBSITE_FOOTER_SETTINGS.sectionsHeading
    ),
    legalHeading: sanitizeFooterText(
      raw.legalHeading,
      80,
      DEFAULT_WEBSITE_FOOTER_SETTINGS.legalHeading
    ),
    contactLinkLabel: sanitizeFooterText(raw.contactLinkLabel, 60, ''),
    privacyLinkLabel: sanitizeFooterText(raw.privacyLinkLabel, 60, ''),
    termsLinkLabel: sanitizeFooterText(raw.termsLinkLabel, 60, ''),
    copyrightText: sanitizeFooterText(raw.copyrightText, 200, '')
  };
};

export interface ResolvedFooterDisplayCopy {
  introDescription: string;
  portalNotice: string;
  additionalNotice: string;
  adminLinkLabel: string;
  sectionsHeading: string;
  legalHeading: string;
  contactLinkLabel: string;
  privacyLinkLabel: string;
  termsLinkLabel: string;
  copyrightText: string;
}

export const resolveInheritedFooterIntro = (
  branding?: Partial<WebsiteBrandingSettings> | null
): string =>
  branding?.websiteDescription?.trim() ||
  branding?.footerTagline?.trim() ||
  DEFAULT_FOOTER_FALLBACK_INTRO;

export const resolveInheritedFooterCopyright = (
  branding?: Partial<WebsiteBrandingSettings> | null
): string => branding?.footerCopyright?.trim() || DEFAULT_FOOTER_COPYRIGHT_TEXT;

export const resolveFooterDisplayCopy = (params: {
  footerSettings?: Partial<WebsiteFooterSettings> | null;
  branding?: Partial<WebsiteBrandingSettings> | null;
  translations?: {
    navContact?: string;
    navPrivacy?: string;
    navTerms?: string;
  } | null;
}): ResolvedFooterDisplayCopy => {
  const normalized = normalizeFooterSettings(params.footerSettings);
  const t = params.translations || {};

  return {
    introDescription:
      normalized.introDescription || resolveInheritedFooterIntro(params.branding),
    portalNotice:
      normalized.portalNotice || DEFAULT_WEBSITE_FOOTER_SETTINGS.portalNotice,
    additionalNotice: normalized.additionalNotice,
    adminLinkLabel:
      normalized.adminLinkLabel || DEFAULT_WEBSITE_FOOTER_SETTINGS.adminLinkLabel,
    sectionsHeading:
      normalized.sectionsHeading || DEFAULT_WEBSITE_FOOTER_SETTINGS.sectionsHeading,
    legalHeading:
      normalized.legalHeading || DEFAULT_WEBSITE_FOOTER_SETTINGS.legalHeading,
    contactLinkLabel: normalized.contactLinkLabel || t.navContact || 'Contact Us',
    privacyLinkLabel: normalized.privacyLinkLabel || t.navPrivacy || 'Privacy Policy',
    termsLinkLabel: normalized.termsLinkLabel || t.navTerms || 'Terms & Conditions',
    copyrightText:
      normalized.copyrightText || resolveInheritedFooterCopyright(params.branding)
  };
};

// ==================== CATEGORY NAVIGATION STYLING ====================
export const CATEGORY_FONT_SIZE_MIN = 11;
export const CATEGORY_FONT_SIZE_MAX = 22;

const VALID_WEIGHTS: CategoryFontWeight[] = ['normal', 'medium', 'bold'];
const VALID_MODES: CategoryStylingMode[] = ['all', 'individual'];

export const clampCategoryFontSize = (
  value: unknown,
  fallback: number = DEFAULT_CATEGORY_NAV_APPEARANCE.fontSize
): number => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.min(CATEGORY_FONT_SIZE_MAX, Math.max(CATEGORY_FONT_SIZE_MIN, Math.round(numeric)));
};

export const sanitizeCategoryColor = (
  value: unknown,
  fallback: string,
  allowTransparent: boolean = false
): string => {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (allowTransparent && trimmed.toLowerCase() === 'transparent') {
    return 'transparent';
  }
  return sanitizeHexColor(trimmed, fallback);
};

export const normalizeCategoryFontWeight = (
  value: unknown,
  fallback: CategoryFontWeight = DEFAULT_CATEGORY_NAV_APPEARANCE.fontWeight
): CategoryFontWeight => {
  if (typeof value === 'string' && VALID_WEIGHTS.includes(value as CategoryFontWeight)) {
    return value as CategoryFontWeight;
  }
  return fallback;
};

export const categoryFontWeightToCss = (weight: CategoryFontWeight): number => {
  if (weight === 'bold') return 700;
  if (weight === 'medium') return 500;
  return 400;
};

export const normalizeCategoryNavSettings = (
  raw?: Partial<CategoryNavAppearanceSettings> | null
): CategoryNavAppearanceSettings => {
  const source = raw || {};
  const mode: CategoryStylingMode = VALID_MODES.includes(source.mode as CategoryStylingMode)
    ? (source.mode as CategoryStylingMode)
    : DEFAULT_CATEGORY_NAV_APPEARANCE.mode;

  const fontSize = clampCategoryFontSize(source.fontSize, DEFAULT_CATEGORY_NAV_APPEARANCE.fontSize);
  const textColor = sanitizeCategoryColor(source.textColor, DEFAULT_CATEGORY_NAV_APPEARANCE.textColor, false);
  const backgroundColor = sanitizeCategoryColor(
    source.backgroundColor,
    DEFAULT_CATEGORY_NAV_APPEARANCE.backgroundColor,
    true
  );
  const fontWeight = normalizeCategoryFontWeight(
    source.fontWeight,
    DEFAULT_CATEGORY_NAV_APPEARANCE.fontWeight
  );
  const activeTextColor = sanitizeCategoryColor(
    source.activeTextColor,
    DEFAULT_CATEGORY_NAV_APPEARANCE.activeTextColor,
    false
  );
  const activeBackgroundColor = sanitizeCategoryColor(
    source.activeBackgroundColor,
    DEFAULT_CATEGORY_NAV_APPEARANCE.activeBackgroundColor,
    true
  );

  const normalizedPerCategory: Record<string, Partial<CategoryItemStyle>> = {};
  if (source.perCategory && typeof source.perCategory === 'object' && !Array.isArray(source.perCategory)) {
    for (const [key, item] of Object.entries(source.perCategory)) {
      const cleanKey = key.trim();
      if (!cleanKey || !item || typeof item !== 'object') continue;

      const normalizedItem: Partial<CategoryItemStyle> = {};
      if (item.fontSize !== undefined) {
        normalizedItem.fontSize = clampCategoryFontSize(item.fontSize, fontSize);
      }
      if (item.textColor !== undefined) {
        normalizedItem.textColor = sanitizeCategoryColor(item.textColor, textColor, false);
      }
      if (item.backgroundColor !== undefined) {
        normalizedItem.backgroundColor = sanitizeCategoryColor(item.backgroundColor, backgroundColor, true);
      }
      if (item.fontWeight !== undefined) {
        normalizedItem.fontWeight = normalizeCategoryFontWeight(item.fontWeight, fontWeight);
      }
      if (item.activeTextColor !== undefined) {
        normalizedItem.activeTextColor = sanitizeCategoryColor(item.activeTextColor, activeTextColor, false);
      }
      if (item.activeBackgroundColor !== undefined) {
        normalizedItem.activeBackgroundColor = sanitizeCategoryColor(
          item.activeBackgroundColor,
          activeBackgroundColor,
          true
        );
      }

      if (Object.keys(normalizedItem).length > 0) {
        normalizedPerCategory[cleanKey] = normalizedItem;
      }
    }
  }

  return {
    mode,
    fontSize,
    textColor,
    backgroundColor,
    fontWeight,
    activeTextColor,
    activeBackgroundColor,
    perCategory: normalizedPerCategory
  };
};

export const resolveAllNewsLabel = (branding?: { allNewsLabel?: string } | null): string => {
  const custom = typeof branding?.allNewsLabel === 'string' ? branding.allNewsLabel.trim() : '';
  return custom || DEFAULT_ALL_NEWS_LABEL;
};

export const resolveCategoryNavItemStyle = (
  categoryKey: string,
  settings?: Partial<CategoryNavAppearanceSettings> | null,
  isActive: boolean = false
): CSSProperties => {
  const normalized = normalizeCategoryNavSettings(settings);
  const override =
    normalized.mode === 'individual' ? normalized.perCategory[categoryKey] : undefined;

  const fontSize = clampCategoryFontSize(override?.fontSize ?? normalized.fontSize);
  const fontWeight = categoryFontWeightToCss(
    normalizeCategoryFontWeight(override?.fontWeight ?? normalized.fontWeight)
  );
  const textColor = isActive
    ? override?.activeTextColor || normalized.activeTextColor
    : override?.textColor || normalized.textColor;
  const backgroundColor = isActive
    ? override?.activeBackgroundColor || normalized.activeBackgroundColor
    : override?.backgroundColor || normalized.backgroundColor;

  return {
    fontSize: `${fontSize}px`,
    fontWeight,
    color: textColor,
    backgroundColor,
    borderBottomColor: isActive ? textColor : 'transparent'
  };
};

// ==================== HOMEPAGE SECTIONS SANITIZATION ====================
const REMOVED_LEGACY_SECTION_IDS = new Set([
  'quick_tools',
  'quick-tools',
  'school_profile',
  'school-profile',
  'lesson_prep',
  'lesson-prep',
  'lesson_preparation',
  'report_cards',
  'report-cards',
  'nursery',
  'nursery_reports'
]);

const LEGACY_EDUCATION_TEXT_RE =
  /ibikoresho\s*byihuse|lesson\s*prepar(?:ation|er)|gutegura\s*amasomo|indangamanota|report\s*cards?|inkingi\s*8|8[\s-]*columns?|ibipimo\s*22|22\s*indicators?|inshuke|nursery|\bcbc\b|gs\s*gitumba|ikigo\s*cy['’]amashuri|school\s*profile|mwarimu/i;

const LEGACY_EDUCATION_ID_RE =
  /quick[-_]?tools|school[-_]?profile|lesson[-_]?prep|report[-_]?card|nursery|gitumba/i;

const LEGACY_EDUCATION_OPTION_KEY_RE =
  /(lesson|report\s*cards?|nursery|dashboard|guarantee|institutional|datelocation|school|cbc)/i;

const LEGACY_NAV_TARGET_RE = /^(dashboard|nursery|lesson-prep|report-cards)$/i;

const cloneSection = (section: HomepageSectionConfig): HomepageSectionConfig => ({
  ...section,
  options: section.options ? { ...section.options } : undefined,
  content: section.content
    ? {
        ...section.content,
        cards: section.content.cards ? section.content.cards.map((c) => ({ ...c })) : undefined,
        itemsList: section.content.itemsList ? [...section.content.itemsList] : undefined
      }
    : undefined
});

export const isRemovedLegacyHomepageCard = (card: Partial<SectionCardItem>): boolean => {
  const link = (card.buttonLink || '').trim();
  if (LEGACY_NAV_TARGET_RE.test(link)) {
    return true;
  }
  const combined = [
    card.id || '',
    card.title || '',
    card.description || '',
    card.badge || '',
    card.buttonText || '',
    link
  ].join(' ');
  return LEGACY_EDUCATION_TEXT_RE.test(combined) || LEGACY_EDUCATION_ID_RE.test(card.id || '');
};

export const isRemovedLegacyHomepageSection = (
  section: Partial<HomepageSectionConfig>
): boolean => {
  const id = (section.id || '').trim().toLowerCase();
  if (REMOVED_LEGACY_SECTION_IDS.has(id) || LEGACY_EDUCATION_ID_RE.test(id)) {
    return true;
  }

  // Core newsroom sections ('hero', 'masthead', 'editorial_profile') are sanitized rather than
  // dropped so admins retain their enabled/order state with clean newsroom copy.
  if (id === 'hero' || id === 'masthead' || id === 'editorial_profile') {
    return false;
  }

  const combinedText = [
    section.label || '',
    section.description || '',
    section.content?.headline || '',
    section.content?.subheadline || '',
    section.content?.bodyText || '',
    section.content?.badgeText || '',
    section.content?.primaryButtonText || '',
    section.content?.secondaryButtonText || ''
  ].join(' ');

  if (LEGACY_EDUCATION_TEXT_RE.test(combinedText)) {
    return true;
  }

  if (
    LEGACY_NAV_TARGET_RE.test((section.content?.primaryButtonLink || '').trim()) ||
    LEGACY_NAV_TARGET_RE.test((section.content?.secondaryButtonLink || '').trim())
  ) {
    return true;
  }

  if (
    Array.isArray(section.content?.cards) &&
    section.content!.cards.length > 0 &&
    section.content!.cards.every((c) => isRemovedLegacyHomepageCard(c))
  ) {
    return true;
  }

  return false;
};

const sanitizeOptions = (
  sectionId: string,
  rawOptions?: Record<string, boolean>,
  defaultOptions?: Record<string, boolean>
): Record<string, boolean> | undefined => {
  const cleaned: Record<string, boolean> = {};
  if (rawOptions && typeof rawOptions === 'object') {
    for (const [key, value] of Object.entries(rawOptions)) {
      if (!LEGACY_EDUCATION_OPTION_KEY_RE.test(key)) {
        cleaned[key] = Boolean(value);
      }
    }
  }
  if (Object.keys(cleaned).length === 0 && defaultOptions) {
    return { ...defaultOptions };
  }
  if (sectionId === 'hero' || sectionId === 'masthead' || sectionId === 'editorial_profile') {
    return Object.keys(cleaned).length > 0 ? cleaned : defaultOptions ? { ...defaultOptions } : undefined;
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
};

export const normalizeHomepageSections = (
  sections?: HomepageSectionConfig[]
): HomepageSectionConfig[] => {
  if (!Array.isArray(sections) || sections.length === 0) {
    return DEFAULT_HOMEPAGE_SECTIONS.map(cloneSection);
  }

  const defaultsById = new Map<string, HomepageSectionConfig>(
    DEFAULT_HOMEPAGE_SECTIONS.map((sec) => [sec.id, sec])
  );

  const normalized: HomepageSectionConfig[] = [];

  for (const raw of sections) {
    if (!raw || typeof raw !== 'object') continue;
    if (isRemovedLegacyHomepageSection(raw)) continue;

    const id = (raw.id || '').trim();
    const defaultMatch = defaultsById.get(id);

    const hasLegacyLabelOrDesc = LEGACY_EDUCATION_TEXT_RE.test(
      `${raw.label || ''} ${raw.description || ''}`
    );

    const cleanLabel =
      hasLegacyLabelOrDesc && defaultMatch
        ? defaultMatch.label
        : raw.label || defaultMatch?.label || 'News Section';

    const cleanDescription =
      hasLegacyLabelOrDesc && defaultMatch
        ? defaultMatch.description
        : raw.description || defaultMatch?.description || '';

    const cleanOptions = sanitizeOptions(id, raw.options, defaultMatch?.options);

    let cleanContent = raw.content
      ? {
          ...raw.content,
          cards: Array.isArray(raw.content.cards)
            ? raw.content.cards
                .filter((card) => !isRemovedLegacyHomepageCard(card))
                .map((card) => ({ ...card }))
            : undefined,
          itemsList: Array.isArray(raw.content.itemsList)
            ? raw.content.itemsList.filter((item) => !LEGACY_EDUCATION_TEXT_RE.test(item || ''))
            : undefined
        }
      : defaultMatch?.content
      ? { ...defaultMatch.content }
      : undefined;

    if (cleanContent) {
      const contentText = [
        cleanContent.headline || '',
        cleanContent.subheadline || '',
        cleanContent.bodyText || '',
        cleanContent.badgeText || ''
      ].join(' ');
      if (LEGACY_EDUCATION_TEXT_RE.test(contentText)) {
        cleanContent = defaultMatch?.content ? { ...defaultMatch.content } : undefined;
      } else {
        if (LEGACY_NAV_TARGET_RE.test((cleanContent.primaryButtonLink || '').trim())) {
          cleanContent.primaryButtonLink = 'blog';
        }
        if (LEGACY_NAV_TARGET_RE.test((cleanContent.secondaryButtonLink || '').trim())) {
          cleanContent.secondaryButtonLink = 'contact';
        }
      }
    }

    normalized.push({
      ...raw,
      id,
      type: raw.type || defaultMatch?.type,
      label: cleanLabel,
      description: cleanDescription,
      enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
      order: Number.isFinite(Number(raw.order)) ? Number(raw.order) : normalized.length + 1,
      options: cleanOptions,
      content: cleanContent
    });
  }

  if (normalized.length === 0) {
    return DEFAULT_HOMEPAGE_SECTIONS.map(cloneSection);
  }

  return normalized
    .sort((a, b) => a.order - b.order)
    .map((sec, idx) => ({
      ...sec,
      order: idx + 1
    }));
};
