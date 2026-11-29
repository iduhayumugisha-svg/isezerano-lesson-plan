import type { CSSProperties } from 'react';
import {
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
} from '../types/websiteDesign';
import { sanitizeHexColor } from './whatsappUtils';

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
