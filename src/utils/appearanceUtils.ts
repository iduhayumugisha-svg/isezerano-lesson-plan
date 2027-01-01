import { type AppearanceMode, type BorderRadiusPreset, type HeaderBackgroundPosition, type HeaderBackgroundSettings, type HeaderBackgroundSize, type LayoutSpacingDensity, type WebsiteAppearanceSettings, type WebsiteColorSettings, DEFAULT_HEADER_BACKGROUND, CategoryFontWeight, CategoryItemStyle, CategoryNavAppearanceSettings, CategoryStylingMode, DEFAULT_ALL_NEWS_LABEL, DEFAULT_CATEGORY_NAV_APPEARANCE, DEFAULT_HOMEPAGE_SECTIONS, DEFAULT_WEBSITE_BRANDING, DEFAULT_WEBSITE_FOOTER_SETTINGS, HomepageSectionConfig, SectionCardItem, WebsiteBrandingSettings, WebsiteFooterSettings, AreaLayoutWidthConfig, BreakpointWidthConfig, ColumnAlignment, ColumnButtonStyle, ColumnWidgetType, DEFAULT_PAGE_COLUMN_LAYOUTS, DEFAULT_WEBSITE_LAYOUT_WIDTHS, DynamicPageColumn, LayoutBuilderPageId, LayoutWidthMode, LayoutWidthUnit, PageColumnLayoutConfig, PageColumnRow, WebsiteLayoutWidthSettings, WebsitePageColumnLayouts, createDefaultAreaLayoutWidthConfig } from '../types/platform';
import { isValidPersistentImageSrc, sanitizeHexColor } from './authorAndViewUtils';
import type { CSSProperties } from 'react';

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

// --- Merged from layoutBuilderUtils.ts ---

export interface LayoutBuilderPageMeta {
  id: LayoutBuilderPageId;
  label: string;
  description: string;
  defaultMaxWidthPx: number;
}

export const LAYOUT_BUILDER_PAGES: LayoutBuilderPageMeta[] = [
  {
    id: 'home',
    label: 'Homepage',
    description: 'Main landing page & headline showcase',
    defaultMaxWidthPx: 1280
  },
  {
    id: 'blog',
    label: 'All News / Blog',
    description: 'News archive, category filter & article feed',
    defaultMaxWidthPx: 1152
  },
  {
    id: 'article',
    label: 'Article Page',
    description: 'Single news story reading container',
    defaultMaxWidthPx: 768
  },
  {
    id: 'about',
    label: 'About Us',
    description: 'About the newsroom & editorial profile',
    defaultMaxWidthPx: 1024
  },
  {
    id: 'contact',
    label: 'Contact Us',
    description: 'Newsroom contact details & message page',
    defaultMaxWidthPx: 1024
  },
  {
    id: 'privacy',
    label: 'Privacy Policy',
    description: 'Privacy & data protection statement',
    defaultMaxWidthPx: 896
  },
  {
    id: 'terms',
    label: 'Terms & Conditions',
    description: 'Terms of service & editorial guidelines',
    defaultMaxWidthPx: 1024
  }
];

export const LAYOUT_BUILDER_PAGE_IDS: LayoutBuilderPageId[] = LAYOUT_BUILDER_PAGES.map(
  (p) => p.id
);

export const MIN_COLUMN_WIDTH_PERCENT = 10;
export const MAX_COLUMNS_PER_ROW = 8;

let idSequenceCounter = 0;

export const createUniqueColumnId = (): string => {
  idSequenceCounter += 1;
  const rand = Math.random().toString(36).slice(2, 7);
  return `col_${Date.now()}_${idSequenceCounter}_${rand}`;
};

export const createUniqueRowId = (): string => {
  idSequenceCounter += 1;
  const rand = Math.random().toString(36).slice(2, 7);
  return `row_${Date.now()}_${idSequenceCounter}_${rand}`;
};

// ==================== WIDTH CLAMPING & NORMALIZATION ====================

export const clampWidthPx = (value: unknown, fallback = 1280): number => {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(2400, Math.max(320, Math.round(num)));
};

export const clampWidthPercent = (value: unknown, fallback = 100): number => {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(100, Math.max(30, Math.round(num)));
};

export const clampPaddingX = (value: unknown, fallback = 24): number => {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(160, Math.max(0, Math.round(num)));
};

const VALID_LAYOUT_MODES: LayoutWidthMode[] = ['full', 'boxed', 'custom'];
const VALID_UNITS: LayoutWidthUnit[] = ['px', '%'];

export const normalizeBreakpointWidthConfig = (
  raw: Partial<BreakpointWidthConfig> | undefined,
  fallback: BreakpointWidthConfig,
  isMobile = false
): BreakpointWidthConfig => {
  const mode: LayoutWidthMode =
    raw?.mode && VALID_LAYOUT_MODES.includes(raw.mode) ? raw.mode : fallback.mode;
  const maxWidthUnit: LayoutWidthUnit =
    raw?.maxWidthUnit && VALID_UNITS.includes(raw.maxWidthUnit)
      ? raw.maxWidthUnit
      : fallback.maxWidthUnit;

  let maxWidthValue: number;
  if (mode === 'full') {
    maxWidthValue = maxWidthUnit === '%' ? 100 : clampWidthPx(raw?.maxWidthValue, 1920);
  } else if (maxWidthUnit === '%') {
    maxWidthValue = clampWidthPercent(raw?.maxWidthValue, fallback.maxWidthUnit === '%' ? fallback.maxWidthValue : 90);
  } else {
    maxWidthValue = clampWidthPx(raw?.maxWidthValue, fallback.maxWidthUnit === 'px' ? fallback.maxWidthValue : 1280);
  }

  // Mobile safeguard: cap px widths so custom settings cannot induce horizontal overflow on narrow viewports
  if (isMobile && maxWidthUnit === 'px' && maxWidthValue > 640) {
    maxWidthValue = 640;
  }

  return {
    mode,
    maxWidthUnit: mode === 'full' ? '%' : maxWidthUnit,
    maxWidthValue: mode === 'full' ? 100 : maxWidthValue,
    paddingX: clampPaddingX(raw?.paddingX, fallback.paddingX)
  };
};

export const normalizeAreaLayoutWidthConfig = (
  raw: Partial<AreaLayoutWidthConfig> | undefined,
  fallback: AreaLayoutWidthConfig
): AreaLayoutWidthConfig => ({
  enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : fallback.enabled,
  desktop: normalizeBreakpointWidthConfig(raw?.desktop, fallback.desktop, false),
  tablet: normalizeBreakpointWidthConfig(raw?.tablet, fallback.tablet, false),
  mobile: normalizeBreakpointWidthConfig(raw?.mobile, fallback.mobile, true)
});

export const normalizeWebsiteLayoutWidthSettings = (
  raw?: Partial<WebsiteLayoutWidthSettings> | null
): WebsiteLayoutWidthSettings => {
  const source = raw || {};
  const pages = {} as Record<LayoutBuilderPageId, AreaLayoutWidthConfig>;
  for (const pageMeta of LAYOUT_BUILDER_PAGES) {
    const fallback =
      DEFAULT_WEBSITE_LAYOUT_WIDTHS.pages[pageMeta.id] ||
      createDefaultAreaLayoutWidthConfig(pageMeta.defaultMaxWidthPx, 'boxed');
    pages[pageMeta.id] = normalizeAreaLayoutWidthConfig(source.pages?.[pageMeta.id], fallback);
  }

  return {
    header: normalizeAreaLayoutWidthConfig(source.header, DEFAULT_WEBSITE_LAYOUT_WIDTHS.header),
    mainContent: normalizeAreaLayoutWidthConfig(
      source.mainContent,
      DEFAULT_WEBSITE_LAYOUT_WIDTHS.mainContent
    ),
    footer: normalizeAreaLayoutWidthConfig(source.footer, DEFAULT_WEBSITE_LAYOUT_WIDTHS.footer),
    pages
  };
};

export const resolveBreakpointCssDeclaration = (
  bp: BreakpointWidthConfig,
  isMobileViewport = false
): string => {
  const padding = clampPaddingX(bp.paddingX, isMobileViewport ? 16 : 24);
  if (bp.mode === 'full') {
    return `
      max-width: 100% !important;
      width: 100% !important;
      padding-left: ${padding}px !important;
      padding-right: ${padding}px !important;
      margin-left: auto !important;
      margin-right: auto !important;
      box-sizing: border-box !important;
    `;
  }

  const unit = bp.maxWidthUnit === '%' ? '%' : 'px';
  const safeValue =
    unit === '%'
      ? `${clampWidthPercent(bp.maxWidthValue, 100)}%`
      : `${clampWidthPx(bp.maxWidthValue, 1280)}px`;

  // Prevent overflow on small devices using min(100%, value)
  const effectiveMaxWidth = isMobileViewport
    ? unit === '%'
      ? `${Math.min(100, clampWidthPercent(bp.maxWidthValue, 100))}%`
      : `min(100%, ${safeValue})`
    : `min(100%, ${safeValue})`;

  return `
    max-width: ${effectiveMaxWidth} !important;
    width: 100% !important;
    padding-left: ${padding}px !important;
    padding-right: ${padding}px !important;
    margin-left: auto !important;
    margin-right: auto !important;
    box-sizing: border-box !important;
  `;
};

const buildAreaMediaRules = (
  selector: string,
  config: AreaLayoutWidthConfig
): string => {
  if (!config.enabled) return '';
  return `
    @media (min-width: 1024px) {
      ${selector} {
        ${resolveBreakpointCssDeclaration(config.desktop, false)}
      }
    }
    @media (min-width: 640px) and (max-width: 1023px) {
      ${selector} {
        ${resolveBreakpointCssDeclaration(config.tablet, false)}
      }
    }
    @media (max-width: 639px) {
      ${selector} {
        ${resolveBreakpointCssDeclaration(config.mobile, true)}
      }
    }
  `;
};

/**
 * Generates responsive CSS rules for Header, Main Content, Footer, and Individual Pages.
 * Only areas/pages with `enabled === true` emit overrides so default Tailwind layouts stay intact.
 * Order ensures page-specific width settings cleanly override global Main Content width.
 */
export const buildResponsiveLayoutWidthCss = (
  rawSettings?: Partial<WebsiteLayoutWidthSettings> | null
): string => {
  const settings = normalizeWebsiteLayoutWidthSettings(rawSettings);
  const chunks: string[] = [];

  if (settings.header.enabled) {
    chunks.push(buildAreaMediaRules('.isezerano-container-header', settings.header));
  }

  if (settings.mainContent.enabled) {
    const mainSelectors = [
      '.isezerano-container-main',
      ...LAYOUT_BUILDER_PAGE_IDS.map((id) => `.isezerano-container-page-${id}`)
    ].join(', ');
    chunks.push(buildAreaMediaRules(mainSelectors, settings.mainContent));
  }

  if (settings.footer.enabled) {
    chunks.push(buildAreaMediaRules('.isezerano-container-footer', settings.footer));
  }

  for (const pageId of LAYOUT_BUILDER_PAGE_IDS) {
    const pageConfig = settings.pages[pageId];
    if (pageConfig?.enabled) {
      chunks.push(buildAreaMediaRules(`.isezerano-container-page-${pageId}`, pageConfig));
    }
  }

  return chunks.join('\n');
};

export const resolveContainerInlineStyleForViewport = (
  areaConfig: AreaLayoutWidthConfig,
  viewport: 'desktop' | 'tablet' | 'mobile'
): CSSProperties => {
  const bp = areaConfig[viewport];
  const padding = clampPaddingX(bp.paddingX, viewport === 'mobile' ? 16 : 24);
  if (!areaConfig.enabled || bp.mode === 'full') {
    return {
      width: '100%',
      maxWidth: '100%',
      paddingLeft: `${padding}px`,
      paddingRight: `${padding}px`,
      marginLeft: 'auto',
      marginRight: 'auto',
      boxSizing: 'border-box'
    };
  }
  const unit = bp.maxWidthUnit === '%' ? '%' : 'px';
  const rawMax =
    unit === '%'
      ? `${clampWidthPercent(bp.maxWidthValue, 100)}%`
      : `${clampWidthPx(bp.maxWidthValue, 1280)}px`;

  return {
    width: '100%',
    maxWidth: viewport === 'mobile' && unit === 'px' ? `min(100%, ${rawMax})` : `min(100%, ${rawMax})`,
    paddingLeft: `${padding}px`,
    paddingRight: `${padding}px`,
    marginLeft: 'auto',
    marginRight: 'auto',
    boxSizing: 'border-box'
  };
};

// ==================== URL & COLUMN SANITIZATION ====================

const ALLOWED_INTERNAL_VIEWS = new Set([
  'home',
  'blog',
  'create',
  'saved',
  'nursery',
  'about',
  'contact',
  'privacy',
  'terms',
  'admin'
]);

export const sanitizeSafeColumnUrl = (
  raw: unknown,
  allowDataImage = false
): string => {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // Block dangerous schemes explicitly
  const lowered = trimmed.toLowerCase().replace(/[\u0000-\u0020]+/g, '');
  if (
    lowered.startsWith('javascript:') ||
    lowered.startsWith('vbscript:') ||
    lowered.startsWith('data:text/html')
  ) {
    return '';
  }

  if (allowDataImage && /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }

  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:')
  ) {
    return trimmed;
  }

  if (ALLOWED_INTERNAL_VIEWS.has(trimmed.toLowerCase())) {
    return trimmed.toLowerCase();
  }

  return '';
};

const VALID_ALIGNMENTS: ColumnAlignment[] = ['left', 'center', 'right'];
const VALID_BUTTON_STYLES: ColumnButtonStyle[] = ['primary', 'secondary', 'outline'];
const VALID_WIDGETS: ColumnWidgetType[] = [
  'none',
  'latest_news',
  'category_links',
  'editorial_notice',
  'contact_summary',
  'whatsapp_cta'
];

export const createDefaultColumn = (
  overrides: Partial<DynamicPageColumn> = {}
): DynamicPageColumn => ({
  id: overrides.id || createUniqueColumnId(),
  widthPercent:
    typeof overrides.widthPercent === 'number' && Number.isFinite(overrides.widthPercent)
      ? Math.max(MIN_COLUMN_WIDTH_PERCENT, Math.min(100, overrides.widthPercent))
      : 100,
  tabletWidthPercent:
    typeof overrides.tabletWidthPercent === 'number' && Number.isFinite(overrides.tabletWidthPercent)
      ? Math.max(25, Math.min(100, overrides.tabletWidthPercent))
      : 50,
  mobileWidthPercent: 100,
  visibleDesktop: overrides.visibleDesktop ?? true,
  visibleTablet: overrides.visibleTablet ?? true,
  visibleMobile: overrides.visibleMobile ?? true,
  heading: overrides.heading ?? 'Column Heading',
  text: overrides.text ?? 'Add description, announcement, or editorial summary here.',
  imageUrl: overrides.imageUrl ?? '',
  imageAlt: overrides.imageAlt ?? '',
  linkText: overrides.linkText ?? '',
  linkUrl: overrides.linkUrl ?? '',
  buttonText: overrides.buttonText ?? '',
  buttonLink: overrides.buttonLink ?? '',
  buttonStyle:
    overrides.buttonStyle && VALID_BUTTON_STYLES.includes(overrides.buttonStyle)
      ? overrides.buttonStyle
      : 'primary',
  widgetType:
    overrides.widgetType && VALID_WIDGETS.includes(overrides.widgetType)
      ? overrides.widgetType
      : 'none',
  backgroundColor: overrides.backgroundColor ?? '#ffffff',
  textColor: overrides.textColor ?? '#1e293b',
  paddingPx:
    typeof overrides.paddingPx === 'number' && Number.isFinite(overrides.paddingPx)
      ? Math.min(64, Math.max(0, Math.round(overrides.paddingPx)))
      : 20,
  alignment:
    overrides.alignment && VALID_ALIGNMENTS.includes(overrides.alignment)
      ? overrides.alignment
      : 'left',
  borderWidth:
    typeof overrides.borderWidth === 'number' && Number.isFinite(overrides.borderWidth)
      ? Math.min(8, Math.max(0, Math.round(overrides.borderWidth)))
      : 1,
  borderColor: overrides.borderColor ?? '#e2e8f0',
  borderRadius:
    typeof overrides.borderRadius === 'number' && Number.isFinite(overrides.borderRadius)
      ? Math.min(32, Math.max(0, Math.round(overrides.borderRadius)))
      : 12
});

export const createDefaultRow = (
  overrides: Partial<PageColumnRow> = {}
): PageColumnRow => ({
  id: overrides.id || createUniqueRowId(),
  title: overrides.title || 'Custom Column Section',
  enabled: overrides.enabled ?? true,
  placement: overrides.placement === 'top' ? 'top' : 'bottom',
  gapPx:
    typeof overrides.gapPx === 'number' && Number.isFinite(overrides.gapPx)
      ? Math.min(48, Math.max(0, Math.round(overrides.gapPx)))
      : 20,
  stackOnMobile: overrides.stackOnMobile ?? true,
  columns:
    Array.isArray(overrides.columns) && overrides.columns.length > 0
      ? rebalanceColumnWidthsEqually(overrides.columns)
      : [
          createDefaultColumn({
            widthPercent: 50,
            heading: 'Column 1',
            text: 'Use the (+) button on the left or right edge to insert more columns.'
          }),
          createDefaultColumn({
            widthPercent: 50,
            heading: 'Column 2',
            text: 'Drag the boundary handle between columns or enter an exact width percentage.'
          })
        ]
});

// ==================== COLUMN ROW MANIPULATION HELPERS ====================

const roundToOneDecimal = (num: number): number => Math.round(num * 10) / 10;

/**
 * Normalizes widths across columns so they sum cleanly to 100.0%.
 */
export const normalizeRowColumnWidths = (
  columns: DynamicPageColumn[]
): DynamicPageColumn[] => {
  if (columns.length === 0) return [];
  if (columns.length === 1) {
    return [{ ...columns[0], widthPercent: 100 }];
  }
  const safeWidths = columns.map((c) =>
    Math.max(MIN_COLUMN_WIDTH_PERCENT, Number(c.widthPercent) || 0)
  );
  const total = safeWidths.reduce((acc, w) => acc + w, 0) || 100;
  let runningSum = 0;
  return columns.map((col, idx) => {
    if (idx === columns.length - 1) {
      const remaining = Math.max(MIN_COLUMN_WIDTH_PERCENT, roundToOneDecimal(100 - runningSum));
      return { ...col, widthPercent: remaining };
    }
    const scaled = Math.max(
      MIN_COLUMN_WIDTH_PERCENT,
      roundToOneDecimal((safeWidths[idx] / total) * 100)
    );
    runningSum += scaled;
    return { ...col, widthPercent: scaled };
  });
};

export const rebalanceColumnWidthsEqually = (
  columns: DynamicPageColumn[]
): DynamicPageColumn[] => {
  if (columns.length === 0) return [];
  const equal = roundToOneDecimal(100 / columns.length);
  let sum = 0;
  return columns.map((col, idx) => {
    if (idx === columns.length - 1) {
      return {
        ...col,
        widthPercent: roundToOneDecimal(100 - sum),
        tabletWidthPercent: columns.length === 1 ? 100 : 50
      };
    }
    sum += equal;
    return {
      ...col,
      widthPercent: equal,
      tabletWidthPercent: columns.length === 1 ? 100 : 50
    };
  });
};

/**
 * Inserts a new column immediately to the left or right of `targetIndex`
 * (Microsoft Word table (+) button behavior).
 */
export const insertColumnAt = (
  columns: DynamicPageColumn[],
  targetIndex: number,
  side: 'left' | 'right',
  newColumnOverrides: Partial<DynamicPageColumn> = {}
): DynamicPageColumn[] => {
  if (columns.length >= MAX_COLUMNS_PER_ROW) return columns;

  const clampedIndex = Math.max(0, Math.min(columns.length - 1, targetIndex));
  const insertAt = columns.length === 0 ? 0 : side === 'left' ? clampedIndex : clampedIndex + 1;

  const newCol = createDefaultColumn({
    heading: `Column ${columns.length + 1}`,
    text: 'Configure text, image, link, button, or site widget in the inspector.',
    ...newColumnOverrides,
    id: createUniqueColumnId()
  });

  const next = [...columns];
  next.splice(insertAt, 0, newCol);
  return rebalanceColumnWidthsEqually(next);
};

export const duplicateColumnById = (
  columns: DynamicPageColumn[],
  columnId: string
): DynamicPageColumn[] => {
  if (columns.length >= MAX_COLUMNS_PER_ROW) return columns;
  const idx = columns.findIndex((c) => c.id === columnId);
  if (idx === -1) return columns;

  const source = columns[idx];
  const clone: DynamicPageColumn = {
    ...source,
    id: createUniqueColumnId(),
    heading: source.heading ? `${source.heading} (Copy)` : 'Column Copy'
  };

  const next = [...columns];
  next.splice(idx + 1, 0, clone);
  return rebalanceColumnWidthsEqually(next);
};

export const removeColumnById = (
  columns: DynamicPageColumn[],
  columnId: string
): DynamicPageColumn[] => {
  const next = columns.filter((c) => c.id !== columnId);
  if (next.length === 0) return [];
  return normalizeRowColumnWidths(next);
};

export const moveColumnById = (
  columns: DynamicPageColumn[],
  columnId: string,
  direction: 'left' | 'right'
): DynamicPageColumn[] => {
  const idx = columns.findIndex((c) => c.id === columnId);
  if (idx === -1) return columns;
  const swapWith = direction === 'left' ? idx - 1 : idx + 1;
  if (swapWith < 0 || swapWith >= columns.length) return columns;

  const next = [...columns];
  const temp = next[idx];
  next[idx] = next[swapWith];
  next[swapWith] = temp;
  return next;
};

/**
 * Drag-to-resize boundary between column `leftIndex` and `leftIndex + 1`.
 * Keeps total width invariant (100%) and clamps each side >= MIN_COLUMN_WIDTH_PERCENT.
 */
export const resizeAdjacentColumns = (
  columns: DynamicPageColumn[],
  leftIndex: number,
  deltaPercent: number
): DynamicPageColumn[] => {
  if (leftIndex < 0 || leftIndex >= columns.length - 1) return columns;
  if (!Number.isFinite(deltaPercent) || deltaPercent === 0) return columns;

  const left = columns[leftIndex];
  const right = columns[leftIndex + 1];
  const combined = left.widthPercent + right.widthPercent;
  const minAllowed = MIN_COLUMN_WIDTH_PERCENT;
  const maxLeft = Math.max(minAllowed, combined - minAllowed);

  const nextLeft = Math.min(maxLeft, Math.max(minAllowed, roundToOneDecimal(left.widthPercent + deltaPercent)));
  const nextRight = roundToOneDecimal(combined - nextLeft);

  return columns.map((col, idx) => {
    if (idx === leftIndex) return { ...col, widthPercent: nextLeft };
    if (idx === leftIndex + 1) return { ...col, widthPercent: nextRight };
    return col;
  });
};

/**
 * Sets a specific column's percentage width and redistributes remaining percentage
 * across sibling columns proportionally.
 */
export const updateColumnWidthRatio = (
  columns: DynamicPageColumn[],
  columnId: string,
  requestedWidthPercent: number
): DynamicPageColumn[] => {
  if (columns.length <= 1) {
    return columns.map((c) => (c.id === columnId ? { ...c, widthPercent: 100 } : c));
  }
  const idx = columns.findIndex((c) => c.id === columnId);
  if (idx === -1) return columns;

  const maxForTarget = 100 - (columns.length - 1) * MIN_COLUMN_WIDTH_PERCENT;
  const clampedTarget = Math.min(
    maxForTarget,
    Math.max(MIN_COLUMN_WIDTH_PERCENT, roundToOneDecimal(Number(requestedWidthPercent) || MIN_COLUMN_WIDTH_PERCENT))
  );
  const remainingTarget = roundToOneDecimal(100 - clampedTarget);
  const siblingsTotal = columns.reduce(
    (sum, c, i) => (i === idx ? sum : sum + Math.max(1, c.widthPercent)),
    0
  );

  let assignedSiblings = 0;
  const lastSiblingIdx = idx === columns.length - 1 ? columns.length - 2 : columns.length - 1;

  return columns.map((col, i) => {
    if (i === idx) return { ...col, widthPercent: clampedTarget };
    if (i === lastSiblingIdx) {
      return {
        ...col,
        widthPercent: Math.max(
          MIN_COLUMN_WIDTH_PERCENT,
          roundToOneDecimal(remainingTarget - assignedSiblings)
        )
      };
    }
    const share = roundToOneDecimal(
      (Math.max(1, col.widthPercent) / siblingsTotal) * remainingTarget
    );
    const clampedShare = Math.max(MIN_COLUMN_WIDTH_PERCENT, share);
    assignedSiblings += clampedShare;
    return { ...col, widthPercent: clampedShare };
  });
};

// ==================== COLUMN LAYOUT NORMALIZATION ====================

export const normalizePageColumn = (
  raw: Partial<DynamicPageColumn> | undefined,
  seenIds?: Set<string>
): DynamicPageColumn => {
  let id = typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim() : createUniqueColumnId();
  if (seenIds) {
    while (seenIds.has(id)) {
      id = createUniqueColumnId();
    }
    seenIds.add(id);
  }

  const base = createDefaultColumn({
    ...raw,
    id,
    imageUrl: sanitizeSafeColumnUrl(raw?.imageUrl, true),
    linkUrl: sanitizeSafeColumnUrl(raw?.linkUrl, false),
    buttonLink: sanitizeSafeColumnUrl(raw?.buttonLink, false),
    backgroundColor:
      typeof raw?.backgroundColor === 'string' && raw.backgroundColor.trim().toLowerCase() === 'transparent'
        ? 'transparent'
        : sanitizeHexColor(raw?.backgroundColor, '#ffffff'),
    textColor: sanitizeHexColor(raw?.textColor, '#1e293b'),
    borderColor: sanitizeHexColor(raw?.borderColor, '#e2e8f0')
  });

  return base;
};

export const normalizePageColumnRow = (
  raw: Partial<PageColumnRow> | undefined,
  seenRowIds?: Set<string>,
  seenColumnIds?: Set<string>
): PageColumnRow => {
  let id = typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim() : createUniqueRowId();
  if (seenRowIds) {
    while (seenRowIds.has(id)) {
      id = createUniqueRowId();
    }
    seenRowIds.add(id);
  }

  const colIds = seenColumnIds || new Set<string>();
  const rawCols = Array.isArray(raw?.columns) ? raw.columns.slice(0, MAX_COLUMNS_PER_ROW) : [];
  const normalizedCols = normalizeRowColumnWidths(
    rawCols.map((c) => normalizePageColumn(c, colIds))
  );

  return {
    id,
    title: typeof raw?.title === 'string' && raw.title.trim() ? raw.title.trim().slice(0, 80) : 'Column Section',
    enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : true,
    placement: raw?.placement === 'top' ? 'top' : 'bottom',
    gapPx:
      typeof raw?.gapPx === 'number' && Number.isFinite(raw.gapPx)
        ? Math.min(48, Math.max(0, Math.round(raw.gapPx)))
        : 20,
    stackOnMobile: typeof raw?.stackOnMobile === 'boolean' ? raw.stackOnMobile : true,
    columns: normalizedCols
  };
};

export const normalizePageColumnLayoutConfig = (
  pageId: LayoutBuilderPageId,
  raw?: Partial<PageColumnLayoutConfig> | null
): PageColumnLayoutConfig => {
  const seenRowIds = new Set<string>();
  const seenColIds = new Set<string>();
  const rows = Array.isArray(raw?.rows)
    ? raw.rows.slice(0, 12).map((row) => normalizePageColumnRow(row, seenRowIds, seenColIds))
    : [];
  return {
    pageId,
    rows
  };
};

export const normalizePageColumnLayouts = (
  raw?: Partial<WebsitePageColumnLayouts> | null
): WebsitePageColumnLayouts => {
  const source = raw || {};
  const result = {} as WebsitePageColumnLayouts;
  for (const pageId of LAYOUT_BUILDER_PAGE_IDS) {
    result[pageId] = normalizePageColumnLayoutConfig(
      pageId,
      source[pageId] || DEFAULT_PAGE_COLUMN_LAYOUTS[pageId]
    );
  }
  return result;
};

export const hasPublishedDynamicColumnsForPage = (
  layouts: Partial<WebsitePageColumnLayouts> | undefined | null,
  pageId: LayoutBuilderPageId
): boolean => {
  const pageLayout = layouts?.[pageId];
  if (!pageLayout || !Array.isArray(pageLayout.rows)) return false;
  return pageLayout.rows.some(
    (row) => row.enabled && Array.isArray(row.columns) && row.columns.length > 0
  );
};
