import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { 
  WebsiteDesignSettings, 
  WebsiteColorSettings, 
  WebsiteAppearanceSettings,
  HeaderBackgroundSettings,
  AppearanceMode,
  WebsiteTypographySettings, 
  WebsiteLogoSettings,
  WebsiteBrandingSettings,
  CategoryNavAppearanceSettings,
  CategoryItemStyle,
  HomepageSectionConfig,
  SectionCustomContent,
  NavigationMenuItem,
  WebsiteDesignVersion,
  WhatsAppContactSettings,
  WebsiteFooterSettings,
  WebsiteLayoutWidthSettings,
  WebsitePageColumnLayouts,
  PageColumnLayoutConfig,
  LayoutBuilderPageId,
  VisualHeaderDesignConfig,
  AuthorProfile,
  DEFAULT_WEBSITE_DESIGN,
  DEFAULT_WEBSITE_COLORS,
  DEFAULT_APPEARANCE_STATE,
  DEFAULT_HEADER_BACKGROUND,
  DEFAULT_WEBSITE_TYPOGRAPHY,
  DEFAULT_WEBSITE_LOGO,
  DEFAULT_WEBSITE_BRANDING,
  DEFAULT_CATEGORY_NAV_APPEARANCE,
  DEFAULT_HOMEPAGE_SECTIONS,
  DEFAULT_NAVIGATION_MENUS,
  DEFAULT_WHATSAPP_CONTACT,
  DEFAULT_WEBSITE_FOOTER_SETTINGS,
  DEFAULT_WEBSITE_LAYOUT_WIDTHS,
  DEFAULT_PAGE_COLUMN_LAYOUTS
} from '../types/websiteDesign';
import { normalizeWhatsAppSettings, validateAndNormalizeWhatsAppNumber } from '../utils/whatsappUtils';
import {
  normalizeCategoryNavSettings,
  normalizeFooterSettings,
  normalizeHomepageSections
} from '../utils/websiteDesignUtils';
import { normalizeAuthorProfiles } from '../utils/authorAndViewUtils';
import {
  normalizePageColumnLayoutConfig,
  normalizePageColumnLayouts,
  normalizeWebsiteLayoutWidthSettings
} from '../utils/layoutBuilderUtils';
import {
  clearHeaderDesignerSessionDraft,
  createDefaultHeaderDesignerConfig,
  findHeaderDesignerVideoProblem,
  normalizeVisualHeaderDesignConfig,
  saveHeaderDesignerSessionDraft,
  stripTransientHeaderVideos
} from '../utils/headerDesignerUtils';
import {
  APPEARANCE_THEME_PRESETS,
  DEFAULT_DARK_COLORS,
  DEFAULT_LIGHT_COLORS,
  getRelativeLuminance,
  normalizeAppearanceSettings,
  normalizeColorSettings,
  normalizeHeaderBackgroundSettings,
  resolveEffectiveAppearanceMode
} from '../utils/appearanceUtils';
import { 
  getWebsiteDesignSettings, 
  getPublicWebsiteDesignSettings,
  getCachedWebsiteDesignSettingsSync,
  saveWebsiteDesignSettings,
  restoreWebsiteDesignVersion,
  applyDesignCssVariables,
  updateBrowserFavicon,
  subscribeToWebsiteDesign,
  uploadAndSaveWebsiteLogo,
  removeAndSaveWebsiteLogo,
  deleteHeaderBackgroundImage,
  isManagedCloudflareHeaderBgUrl,
  LogoUploadProgress,
  LogoUploadResult
} from '../services/websiteDesignService';
import { useAuth } from './AuthContext';

interface WebsiteDesignContextType {
  publishedSettings: WebsiteDesignSettings;
  draftSettings: WebsiteDesignSettings;
  activeSettings: WebsiteDesignSettings;
  isDraftDirty: boolean;
  isPreviewingDraft: boolean;
  isLoading: boolean;
  isPublishing: boolean;

  // Actions
  updateDraftBranding: (branding: Partial<WebsiteBrandingSettings>) => void;
  updateDraftColors: (colors: Partial<WebsiteColorSettings>) => void;
  updateDraftAppearance: (appearance: Partial<WebsiteAppearanceSettings>) => void;
  updateDraftHeaderBackground: (headerBackground: Partial<HeaderBackgroundSettings>) => void;
  resetHeaderBackground: () => void;
  applyAppearancePreset: (presetId: string) => void;
  setAppearanceMode: (mode: AppearanceMode) => void;
  updateDraftTypography: (typography: Partial<WebsiteTypographySettings>) => void;
  updateDraftLogo: (logo: Partial<WebsiteLogoSettings>) => void;
  updateDraftCategoryNav: (categoryNav: Partial<CategoryNavAppearanceSettings>) => void;
  updateIndividualCategoryStyle: (categoryKey: string, styleUpdates: Partial<CategoryItemStyle>) => void;
  resetIndividualCategoryStyle: (categoryKey: string) => void;
  resetAllIndividualCategoryStyles: () => void;

  // No-Code Section Actions
  updateDraftHomepageSections: (sections: HomepageSectionConfig[]) => void;
  addHomepageSection: (section: HomepageSectionConfig) => void;
  updateHomepageSection: (sectionId: string, updates: Partial<HomepageSectionConfig>) => void;
  deleteHomepageSection: (sectionId: string) => void;
  reorderHomepageSection: (sectionId: string, direction: 'up' | 'down') => void;
  toggleHomepageSection: (sectionId: string, enabled?: boolean) => void;
  updateHomepageSectionOption: (sectionId: string, optionKey: string, value: boolean) => void;
  updateHomepageSectionContent: (sectionId: string, contentUpdates: Partial<SectionCustomContent>) => void;
  resetHomepageSectionsToDefault: () => void;

  // No-Code Navigation Menu Actions
  updateDraftNavigationMenus: (menus: NavigationMenuItem[]) => void;
  addNavigationMenuItem: (item: Omit<NavigationMenuItem, 'id' | 'order'>) => void;
  updateNavigationMenuItem: (id: string, updates: Partial<NavigationMenuItem>) => void;
  deleteNavigationMenuItem: (id: string) => void;
  reorderNavigationMenuItem: (id: string, direction: 'up' | 'down') => void;
  toggleNavigationMenuItem: (id: string, enabled?: boolean) => void;
  resetNavigationMenusToDefault: () => void;

  // WhatsApp Contact Settings Actions
  updateDraftWhatsAppContact: (whatsapp: Partial<WhatsAppContactSettings>) => void;
  saveWhatsAppContactSettings: (
    nextSettings: WhatsAppContactSettings,
    summaryNote?: string
  ) => Promise<{ success: boolean; error?: string }>;

  // Footer Settings Actions
  saveFooterSettings: (
    nextSettings: WebsiteFooterSettings,
    summaryNote?: string
  ) => Promise<{ success: boolean; error?: string }>;

  // Layout Width & Dynamic Page Column Actions
  updateDraftLayoutWidths: (nextWidths: WebsiteLayoutWidthSettings) => void;
  saveLayoutWidthSettings: (
    nextWidths: WebsiteLayoutWidthSettings,
    summaryNote?: string
  ) => Promise<{ success: boolean; error?: string }>;
  updateDraftPageColumnLayout: (
    pageId: LayoutBuilderPageId,
    nextConfig: PageColumnLayoutConfig
  ) => void;
  saveSinglePageColumnLayout: (
    pageId: LayoutBuilderPageId,
    nextConfig: PageColumnLayoutConfig,
    summaryNote?: string
  ) => Promise<{ success: boolean; error?: string }>;

  // Visual Header Designer Actions
  updateDraftHeaderDesigner: (nextConfig: VisualHeaderDesignConfig) => void;
  saveHeaderDesignerDraft: (nextConfig: VisualHeaderDesignConfig) => boolean;
  saveHeaderDesignerSettings: (
    nextConfig: VisualHeaderDesignConfig,
    summaryNote?: string
  ) => Promise<{ success: boolean; error?: string }>;
  resetHeaderDesignerToDefault: () => void;

  // Author Profiles Actions
  saveAuthorProfiles: (
    nextProfiles: AuthorProfile[],
    summaryNote?: string
  ) => Promise<{ success: boolean; error?: string }>;

  // Reset & Undo Actions
  resetSectionToDefault: (section: 'branding' | 'colors' | 'appearance' | 'typography' | 'logo' | 'categoryNav' | 'layout' | 'menus' | 'whatsapp' | 'footer' | 'layoutWidths' | 'pageColumns' | 'headerDesigner' | 'all') => void;
  resetSingleField: (section: 'branding' | 'colors' | 'appearance' | 'typography' | 'logo' | 'categoryNav' | 'layout', fieldKey: string) => void;
  setPreviewingDraft: (preview: boolean) => void;
  cancelDraft: () => void;
  undoDraftChanges: () => void;
  restoreVersion: (version: WebsiteDesignVersion) => Promise<{ success: boolean; error?: string }>;
  publishSettings: (summaryNote?: string) => Promise<{ success: boolean; error?: string }>;
  uploadLogoFile: (file: File, onProgress?: (progress: LogoUploadProgress) => void) => Promise<LogoUploadResult>;
  removeLogoFile: () => Promise<{ success: boolean; error?: string }>;
  reloadSettings: () => Promise<void>;

  // Convenience Getters
  branding: WebsiteBrandingSettings;
  categoryNav: CategoryNavAppearanceSettings;
  homepageSections: HomepageSectionConfig[];
  navigationMenus: NavigationMenuItem[];
  whatsappContact: WhatsAppContactSettings;
  footerSettings: WebsiteFooterSettings;
  layoutWidthSettings: WebsiteLayoutWidthSettings;
  pageColumnLayouts: WebsitePageColumnLayouts;
  headerDesigner: VisualHeaderDesignConfig;
  authorProfiles: AuthorProfile[];
  versionHistory: WebsiteDesignVersion[];
  logoUrl: string;
  logoSettings: WebsiteLogoSettings;
  colors: WebsiteColorSettings;
  appearance: WebsiteAppearanceSettings;
  effectiveMode: 'light' | 'dark';
  typography: WebsiteTypographySettings;
}

const WebsiteDesignContext = createContext<WebsiteDesignContextType | undefined>(undefined);

export const WebsiteDesignProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAdmin } = useAuth();
  const [publishedSettings, setPublishedSettings] = useState<WebsiteDesignSettings>(() => {
    const cached = getCachedWebsiteDesignSettingsSync();
    if (typeof document !== 'undefined') {
      applyDesignCssVariables(cached);
    }
    return cached;
  });
  const [draftSettings, setDraftSettings] = useState<WebsiteDesignSettings>(() =>
    getCachedWebsiteDesignSettingsSync()
  );
  const [isDraftDirty, setIsDraftDirty] = useState<boolean>(false);
  const [isPreviewingDraft, setIsPreviewingDraft] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);

  // Ref to track draft dirty state and prevent stale load overwrites
  const isDraftDirtyRef = useRef<boolean>(false);
  const loadSeqRef = useRef<number>(0);

  useEffect(() => {
    isDraftDirtyRef.current = isDraftDirty;
  }, [isDraftDirty]);

  // Fast 16KB initial load for public visitors; full doc + real-time listener when admin/user signs in
  useEffect(() => {
    loadPublicSettings();
    return () => {
      loadSeqRef.current += 1;
    };
  }, []);

  useEffect(() => {
    if (!user && !isAdmin) return;

    loadSettings();

    const unsubscribe = subscribeToWebsiteDesign((remoteSettings) => {
      loadSeqRef.current += 1;
      setPublishedSettings(remoteSettings);
      if (!isDraftDirtyRef.current) {
        setDraftSettings(remoteSettings);
        applyDesignCssVariables(remoteSettings);
      }
    });

    return () => {
      loadSeqRef.current += 1;
      unsubscribe();
    };
  }, [user?.uid, isAdmin]);

  const loadPublicSettings = async () => {
    const seq = ++loadSeqRef.current;
    setIsLoading(true);
    try {
      const data = await getPublicWebsiteDesignSettings();
      if (seq !== loadSeqRef.current) return;
      setPublishedSettings(data);
      if (!isDraftDirtyRef.current) {
        setDraftSettings(data);
      }
      applyDesignCssVariables(data);
    } catch (err) {
      if (seq === loadSeqRef.current) {
        console.error('Error loading public design settings:', err);
      }
    } finally {
      if (seq === loadSeqRef.current) {
        setIsLoading(false);
      }
    }
  };

  const loadSettings = async () => {
    const seq = ++loadSeqRef.current;
    setIsLoading(true);
    try {
      const data = await getWebsiteDesignSettings();
      if (seq !== loadSeqRef.current) return;
      setPublishedSettings(data);
      setDraftSettings(data);
      setIsDraftDirty(false);
      isDraftDirtyRef.current = false;
      applyDesignCssVariables(data);
    } catch (err) {
      console.error('Error loading design settings:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  });

  // Active settings: Immediately reflects draft changes while editing so the UI updates live
  const activeSettings = (isDraftDirty || isPreviewingDraft) ? draftSettings : publishedSettings;
  const activeAppearance = normalizeAppearanceSettings(activeSettings.appearance);
  const effectiveMode = resolveEffectiveAppearanceMode(activeAppearance.mode, systemPrefersDark);

  // Listen to OS Light/Dark preference changes for System Default mode
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemPrefersDark(event.matches);
    };
    setSystemPrefersDark(mediaQuery.matches);
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
    return undefined;
  }, []);

  // Real-time CSS variable update whenever active settings or OS theme preference change
  useEffect(() => {
    applyDesignCssVariables(activeSettings);
  }, [activeSettings, systemPrefersDark]);

  const updateDraftBranding = (partialBranding: Partial<WebsiteBrandingSettings>) => {
    setDraftSettings(prev => {
      const next = {
        ...prev,
        branding: { ...(prev.branding || DEFAULT_WEBSITE_BRANDING), ...partialBranding }
      };
      applyDesignCssVariables(next);
      return next;
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const updateDraftColors = (partialColors: Partial<WebsiteColorSettings>) => {
    setDraftSettings(prev => {
      const mergedColors: WebsiteColorSettings = {
        ...normalizeColorSettings(prev.colors),
        ...partialColors
      };
      if (partialColors.borderColor !== undefined) {
        if (partialColors.cardBorder === undefined) mergedColors.cardBorder = partialColors.borderColor;
        if (partialColors.headerBorder === undefined) mergedColors.headerBorder = partialColors.borderColor;
        if (partialColors.formInputBorder === undefined) mergedColors.formInputBorder = partialColors.borderColor;
      }
      if (partialColors.primaryColor !== undefined && partialColors.navLinkActive === undefined) {
        mergedColors.navLinkActive = partialColors.primaryColor;
      }
      if (partialColors.accentColor !== undefined) {
        if (partialColors.navLinkHover === undefined) mergedColors.navLinkHover = partialColors.accentColor;
        if (partialColors.formFocusRing === undefined) mergedColors.formFocusRing = partialColors.accentColor;
      }
      const next = {
        ...prev,
        colors: mergedColors
      };
      applyDesignCssVariables(next);
      return next;
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const updateDraftAppearance = (partialAppearance: Partial<WebsiteAppearanceSettings>) => {
    setDraftSettings(prev => {
      const nextAppearance = normalizeAppearanceSettings({
        ...(prev.appearance || DEFAULT_APPEARANCE_STATE),
        ...partialAppearance
      });
      const next = {
        ...prev,
        appearance: nextAppearance
      };
      applyDesignCssVariables(next);
      return next;
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const updateDraftHeaderBackground = (partialHeaderBackground: Partial<HeaderBackgroundSettings>) => {
    setDraftSettings(prev => {
      const currentAppearance = normalizeAppearanceSettings(prev.appearance);
      const mergedHeaderBackground = normalizeHeaderBackgroundSettings({
        ...(currentAppearance.headerBackground || DEFAULT_HEADER_BACKGROUND),
        ...partialHeaderBackground
      });
      const next = {
        ...prev,
        appearance: {
          ...currentAppearance,
          headerBackground: mergedHeaderBackground
        }
      };
      applyDesignCssVariables(next);
      return next;
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const resetHeaderBackground = () => {
    setDraftSettings(prev => {
      const currentAppearance = normalizeAppearanceSettings(prev.appearance);
      const next = {
        ...prev,
        appearance: {
          ...currentAppearance,
          headerBackground: { ...DEFAULT_HEADER_BACKGROUND }
        }
      };
      applyDesignCssVariables(next);
      return next;
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const setAppearanceMode = (mode: AppearanceMode) => {
    setDraftSettings(prev => {
      const currentColors = normalizeColorSettings(prev.colors);
      const currentAppearance = normalizeAppearanceSettings(prev.appearance);
      const bodyLum = getRelativeLuminance(currentColors.bodyBg);

      let nextColors = currentColors;
      let nextPresetId = currentAppearance.presetId;

      if (mode === 'dark' && bodyLum > 0.35) {
        nextColors = {
          ...DEFAULT_DARK_COLORS,
          successBg: currentColors.successBg,
          successText: currentColors.successText,
          errorBg: currentColors.errorBg,
          warningBg: currentColors.warningBg
        };
        nextPresetId = 'midnight-slate-dark';
      } else if (mode === 'light' && bodyLum < 0.2) {
        nextColors = {
          ...DEFAULT_LIGHT_COLORS,
          successBg: currentColors.successBg,
          successText: currentColors.successText,
          errorBg: currentColors.errorBg,
          warningBg: currentColors.warningBg
        };
        nextPresetId = 'official-teal-light';
      }

      const next: WebsiteDesignSettings = {
        ...prev,
        colors: nextColors,
        appearance: {
          ...currentAppearance,
          mode,
          presetId: nextPresetId
        }
      };
      applyDesignCssVariables(next);
      return next;
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const applyAppearancePreset = (presetId: string) => {
    const preset = APPEARANCE_THEME_PRESETS.find(p => p.id === presetId);
    if (!preset) return;
    setDraftSettings(prev => {
      const currentAppearance = normalizeAppearanceSettings(prev.appearance);
      const basePalette = preset.mode === 'dark' ? DEFAULT_DARK_COLORS : DEFAULT_LIGHT_COLORS;
      const mergedColors = normalizeColorSettings({
        ...basePalette,
        ...preset.colors
      });
      const next: WebsiteDesignSettings = {
        ...prev,
        colors: mergedColors,
        appearance: {
          ...currentAppearance,
          mode: preset.mode,
          presetId: preset.id,
          borderRadius: preset.borderRadius || currentAppearance.borderRadius,
          spacing: preset.spacing || currentAppearance.spacing
        }
      };
      applyDesignCssVariables(next);
      return next;
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const updateDraftTypography = (partialTypography: Partial<WebsiteTypographySettings>) => {
    setDraftSettings(prev => {
      const next = {
        ...prev,
        typography: { ...prev.typography, ...partialTypography }
      };
      applyDesignCssVariables(next);
      return next;
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const updateDraftLogo = (partialLogo: Partial<WebsiteLogoSettings>) => {
    setDraftSettings(prev => {
      const next = {
        ...prev,
        logo: { ...prev.logo, ...partialLogo }
      };
      applyDesignCssVariables(next);
      return next;
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const updateDraftCategoryNav = (partialCategoryNav: Partial<CategoryNavAppearanceSettings>) => {
    setDraftSettings(prev => {
      const current = normalizeCategoryNavSettings(prev.categoryNav);
      const merged = normalizeCategoryNavSettings({
        ...current,
        ...partialCategoryNav,
        perCategory: partialCategoryNav.perCategory !== undefined
          ? partialCategoryNav.perCategory
          : current.perCategory
      });
      return {
        ...prev,
        categoryNav: merged
      };
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const updateIndividualCategoryStyle = (
    categoryKey: string,
    styleUpdates: Partial<CategoryItemStyle>
  ) => {
    const cleanKey = categoryKey.trim();
    if (!cleanKey) return;
    setDraftSettings(prev => {
      const current = normalizeCategoryNavSettings(prev.categoryNav);
      const existingOverride = current.perCategory[cleanKey] || {};
      const nextPerCategory = {
        ...current.perCategory,
        [cleanKey]: {
          ...existingOverride,
          ...styleUpdates
        }
      };
      return {
        ...prev,
        categoryNav: normalizeCategoryNavSettings({
          ...current,
          perCategory: nextPerCategory
        })
      };
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const resetIndividualCategoryStyle = (categoryKey: string) => {
    const cleanKey = categoryKey.trim();
    if (!cleanKey) return;
    setDraftSettings(prev => {
      const current = normalizeCategoryNavSettings(prev.categoryNav);
      const nextPerCategory = { ...current.perCategory };
      delete nextPerCategory[cleanKey];
      return {
        ...prev,
        categoryNav: {
          ...current,
          perCategory: nextPerCategory
        }
      };
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const resetAllIndividualCategoryStyles = () => {
    setDraftSettings(prev => {
      const current = normalizeCategoryNavSettings(prev.categoryNav);
      return {
        ...prev,
        categoryNav: {
          ...current,
          perCategory: {}
        }
      };
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const updateDraftHomepageSections = (sections: HomepageSectionConfig[]) => {
    setDraftSettings(prev => ({
      ...prev,
      homepageSections: normalizeHomepageSections(sections)
    }));
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const reorderHomepageSection = (sectionId: string, direction: 'up' | 'down') => {
    setDraftSettings(prev => {
      const currentSections = normalizeHomepageSections(prev.homepageSections);
      currentSections.sort((a, b) => a.order - b.order);
      const index = currentSections.findIndex(s => s.id === sectionId);
      if (index === -1) return prev;

      if (direction === 'up' && index > 0) {
        const prevItem = currentSections[index - 1];
        const currentItem = currentSections[index];
        const tempOrder = prevItem.order;
        prevItem.order = currentItem.order;
        currentItem.order = tempOrder;
      } else if (direction === 'down' && index < currentSections.length - 1) {
        const nextItem = currentSections[index + 1];
        const currentItem = currentSections[index];
        const tempOrder = nextItem.order;
        nextItem.order = currentItem.order;
        currentItem.order = tempOrder;
      } else {
        return prev;
      }

      currentSections.sort((a, b) => a.order - b.order);
      const reindexed = currentSections.map((s, idx) => ({ ...s, order: idx + 1 }));

      return {
        ...prev,
        homepageSections: reindexed
      };
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const toggleHomepageSection = (sectionId: string, enabled?: boolean) => {
    setDraftSettings(prev => {
      const currentSections = normalizeHomepageSections(prev.homepageSections);
      const updated = currentSections.map(s => {
        if (s.id === sectionId) {
          return { ...s, enabled: enabled !== undefined ? enabled : !s.enabled };
        }
        return s;
      });
      return {
        ...prev,
        homepageSections: updated
      };
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const updateHomepageSectionOption = (sectionId: string, optionKey: string, value: boolean) => {
    setDraftSettings(prev => {
      const currentSections = normalizeHomepageSections(prev.homepageSections);
      const updated = currentSections.map(s => {
        if (s.id === sectionId) {
          return {
            ...s,
            options: {
              ...(s.options || {}),
              [optionKey]: value
            }
          };
        }
        return s;
      });
      return {
        ...prev,
        homepageSections: updated
      };
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const resetHomepageSectionsToDefault = () => {
    setDraftSettings(prev => ({
      ...prev,
      homepageSections: [...DEFAULT_HOMEPAGE_SECTIONS]
    }));
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  // --- NO-CODE SECTION ACTIONS ---
  const addHomepageSection = (newSec: HomepageSectionConfig) => {
    setDraftSettings(prev => {
      const current = normalizeHomepageSections(prev.homepageSections);
      const maxOrder = current.reduce((max, s) => Math.max(max, s.order || 0), 0);
      const sectionWithOrder: HomepageSectionConfig = {
        ...newSec,
        order: maxOrder + 1
      };
      return {
        ...prev,
        homepageSections: [...current, sectionWithOrder]
      };
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const updateHomepageSection = (sectionId: string, updates: Partial<HomepageSectionConfig>) => {
    setDraftSettings(prev => {
      const current = normalizeHomepageSections(prev.homepageSections);
      const updated = current.map(s => {
        if (s.id === sectionId) {
          return {
            ...s,
            ...updates,
            content: updates.content ? { ...(s.content || {}), ...updates.content } : s.content,
            options: updates.options ? { ...(s.options || {}), ...updates.options } : s.options
          };
        }
        return s;
      });
      return {
        ...prev,
        homepageSections: updated
      };
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const deleteHomepageSection = (sectionId: string) => {
    setDraftSettings(prev => {
      const current = normalizeHomepageSections(prev.homepageSections);
      const filtered = current.filter(s => s.id !== sectionId);
      const reindexed = filtered.map((s, idx) => ({ ...s, order: idx + 1 }));
      return {
        ...prev,
        homepageSections: reindexed
      };
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const updateHomepageSectionContent = (sectionId: string, contentUpdates: Partial<SectionCustomContent>) => {
    setDraftSettings(prev => {
      const current = normalizeHomepageSections(prev.homepageSections);
      const updated = current.map(s => {
        if (s.id === sectionId) {
          return {
            ...s,
            content: {
              ...(s.content || {}),
              ...contentUpdates
            }
          };
        }
        return s;
      });
      return {
        ...prev,
        homepageSections: updated
      };
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  // --- NO-CODE NAVIGATION MENU ACTIONS ---
  const updateDraftNavigationMenus = (menus: NavigationMenuItem[]) => {
    setDraftSettings(prev => ({
      ...prev,
      navigationMenus: menus
    }));
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const addNavigationMenuItem = (item: Omit<NavigationMenuItem, 'id' | 'order'>) => {
    setDraftSettings(prev => {
      const current = prev.navigationMenus || DEFAULT_NAVIGATION_MENUS;
      const maxOrder = current.reduce((max, m) => Math.max(max, m.order || 0), 0);
      const newItem: NavigationMenuItem = {
        ...item,
        id: `nav-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        order: maxOrder + 1
      };
      return {
        ...prev,
        navigationMenus: [...current, newItem]
      };
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const updateNavigationMenuItem = (id: string, updates: Partial<NavigationMenuItem>) => {
    setDraftSettings(prev => {
      const current = prev.navigationMenus || DEFAULT_NAVIGATION_MENUS;
      const updated = current.map(m => m.id === id ? { ...m, ...updates } : m);
      return {
        ...prev,
        navigationMenus: updated
      };
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const deleteNavigationMenuItem = (id: string) => {
    setDraftSettings(prev => {
      const current = prev.navigationMenus || DEFAULT_NAVIGATION_MENUS;
      const filtered = current.filter(m => m.id !== id);
      const reindexed = filtered.map((m, idx) => ({ ...m, order: idx + 1 }));
      return {
        ...prev,
        navigationMenus: reindexed
      };
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const reorderNavigationMenuItem = (id: string, direction: 'up' | 'down') => {
    setDraftSettings(prev => {
      const current = [...(prev.navigationMenus || DEFAULT_NAVIGATION_MENUS)];
      current.sort((a, b) => a.order - b.order);
      const idx = current.findIndex(m => m.id === id);
      if (idx === -1) return prev;

      if (direction === 'up' && idx > 0) {
        const prevItem = current[idx - 1];
        const currentItem = current[idx];
        const temp = prevItem.order;
        prevItem.order = currentItem.order;
        currentItem.order = temp;
      } else if (direction === 'down' && idx < current.length - 1) {
        const nextItem = current[idx + 1];
        const currentItem = current[idx];
        const temp = nextItem.order;
        nextItem.order = currentItem.order;
        currentItem.order = temp;
      } else {
        return prev;
      }

      current.sort((a, b) => a.order - b.order);
      const reindexed = current.map((m, i) => ({ ...m, order: i + 1 }));
      return {
        ...prev,
        navigationMenus: reindexed
      };
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const toggleNavigationMenuItem = (id: string, enabled?: boolean) => {
    setDraftSettings(prev => {
      const current = prev.navigationMenus || DEFAULT_NAVIGATION_MENUS;
      const updated = current.map(m => {
        if (m.id === id) {
          return { ...m, enabled: enabled !== undefined ? enabled : !m.enabled };
        }
        return m;
      });
      return {
        ...prev,
        navigationMenus: updated
      };
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const resetNavigationMenusToDefault = () => {
    setDraftSettings(prev => ({
      ...prev,
      navigationMenus: [...DEFAULT_NAVIGATION_MENUS]
    }));
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const updateDraftWhatsAppContact = (partialWhatsApp: Partial<WhatsAppContactSettings>) => {
    setDraftSettings(prev => ({
      ...prev,
      whatsappContact: {
        ...(prev.whatsappContact || DEFAULT_WHATSAPP_CONTACT),
        ...partialWhatsApp
      }
    }));
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const saveWhatsAppContactSettings = async (
    nextSettings: WhatsAppContactSettings,
    summaryNote?: string
  ): Promise<{ success: boolean; error?: string }> => {
    const phoneCheck = validateAndNormalizeWhatsAppNumber(nextSettings.phoneNumber);
    if (!phoneCheck.valid) {
      return { success: false, error: phoneCheck.error || 'Invalid WhatsApp phone number.' };
    }

    const normalized = normalizeWhatsAppSettings({
      ...nextSettings,
      phoneNumber: phoneCheck.normalized
    });

    setIsPublishing(true);
    try {
      const adminUid = user?.uid || user?.email || 'admin';
      const updatedTimestamp = new Date().toISOString();
      const nextPublished: WebsiteDesignSettings = {
        ...publishedSettings,
        whatsappContact: normalized,
        updatedAt: updatedTimestamp,
        updatedBy: adminUid
      };

      const result = await saveWebsiteDesignSettings(
        nextPublished,
        adminUid,
        summaryNote || `Updated WhatsApp contact settings (${normalized.phoneNumber})`
      );

      if (!result.success) {
        return {
          success: false,
          error: result.error || 'Failed to save WhatsApp settings to Cloud Firestore.'
        };
      }

      setPublishedSettings(nextPublished);
      setDraftSettings(prev => ({
        ...prev,
        whatsappContact: normalized,
        updatedAt: updatedTimestamp,
        updatedBy: adminUid
      }));

      return { success: true };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Save error';
      return { success: false, error: message };
    } finally {
      setIsPublishing(false);
    }
  };

  const saveFooterSettings = async (
    nextSettings: WebsiteFooterSettings,
    summaryNote?: string
  ): Promise<{ success: boolean; error?: string }> => {
    const normalizedFooter = normalizeFooterSettings(nextSettings);
    const nextCopyright =
      normalizedFooter.copyrightText || DEFAULT_WEBSITE_BRANDING.footerCopyright;

    setIsPublishing(true);
    try {
      const adminUid = user?.uid || user?.email || 'admin';
      const updatedTimestamp = new Date().toISOString();
      const baseBranding = publishedSettings.branding || DEFAULT_WEBSITE_BRANDING;
      const updatedBranding: WebsiteBrandingSettings = {
        ...baseBranding,
        footerCopyright: nextCopyright
      };

      const nextPublished: WebsiteDesignSettings = {
        ...publishedSettings,
        branding: updatedBranding,
        footerSettings: normalizedFooter,
        updatedAt: updatedTimestamp,
        updatedBy: adminUid
      };

      const result = await saveWebsiteDesignSettings(
        nextPublished,
        adminUid,
        summaryNote || 'Updated website footer text settings'
      );

      if (!result.success) {
        return {
          success: false,
          error: result.error || 'Failed to save Footer Settings to Cloud Firestore.'
        };
      }

      setPublishedSettings(nextPublished);
      setDraftSettings((prev) => ({
        ...prev,
        branding: {
          ...(prev.branding || DEFAULT_WEBSITE_BRANDING),
          footerCopyright: nextCopyright
        },
        footerSettings: normalizedFooter,
        updatedAt: updatedTimestamp,
        updatedBy: adminUid
      }));

      return { success: true };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Save error';
      return { success: false, error: message };
    } finally {
      setIsPublishing(false);
    }
  };

  const updateDraftLayoutWidths = (nextWidths: WebsiteLayoutWidthSettings) => {
    const normalized = normalizeWebsiteLayoutWidthSettings(nextWidths);
    setDraftSettings(prev => {
      const next = {
        ...prev,
        layoutWidthSettings: normalized
      };
      applyDesignCssVariables(next);
      return next;
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const saveLayoutWidthSettings = async (
    nextWidths: WebsiteLayoutWidthSettings,
    summaryNote?: string
  ): Promise<{ success: boolean; error?: string }> => {
    const normalized = normalizeWebsiteLayoutWidthSettings(nextWidths);
    setIsPublishing(true);
    try {
      const adminUid = user?.uid || user?.email || 'admin';
      const updatedTimestamp = new Date().toISOString();
      const nextPublished: WebsiteDesignSettings = {
        ...publishedSettings,
        layoutWidthSettings: normalized,
        updatedAt: updatedTimestamp,
        updatedBy: adminUid
      };

      const result = await saveWebsiteDesignSettings(
        nextPublished,
        adminUid,
        summaryNote || 'Updated website layout & section width settings'
      );

      if (!result.success) {
        return {
          success: false,
          error: result.error || 'Failed to save Layout Width settings to Cloud Firestore.'
        };
      }

      setPublishedSettings(nextPublished);
      setDraftSettings((prev) => ({
        ...prev,
        layoutWidthSettings: normalized,
        updatedAt: updatedTimestamp,
        updatedBy: adminUid
      }));
      applyDesignCssVariables(nextPublished);

      return { success: true };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Save error';
      return { success: false, error: message };
    } finally {
      setIsPublishing(false);
    }
  };

  const updateDraftPageColumnLayout = (
    pageId: LayoutBuilderPageId,
    nextConfig: PageColumnLayoutConfig
  ) => {
    const normalizedPage = normalizePageColumnLayoutConfig(pageId, nextConfig);
    setDraftSettings(prev => ({
      ...prev,
      pageColumnLayouts: {
        ...normalizePageColumnLayouts(prev.pageColumnLayouts),
        [pageId]: normalizedPage
      }
    }));
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const saveSinglePageColumnLayout = async (
    pageId: LayoutBuilderPageId,
    nextConfig: PageColumnLayoutConfig,
    summaryNote?: string
  ): Promise<{ success: boolean; error?: string }> => {
    const normalizedPage = normalizePageColumnLayoutConfig(pageId, nextConfig);
    setIsPublishing(true);
    try {
      const adminUid = user?.uid || user?.email || 'admin';
      const updatedTimestamp = new Date().toISOString();
      const mergedPageLayouts = {
        ...normalizePageColumnLayouts(publishedSettings.pageColumnLayouts),
        [pageId]: normalizedPage
      };

      const nextPublished: WebsiteDesignSettings = {
        ...publishedSettings,
        pageColumnLayouts: mergedPageLayouts,
        updatedAt: updatedTimestamp,
        updatedBy: adminUid
      };

      const result = await saveWebsiteDesignSettings(
        nextPublished,
        adminUid,
        summaryNote || `Updated dynamic page columns for ${pageId}`
      );

      if (!result.success) {
        return {
          success: false,
          error: result.error || `Failed to save ${pageId} column layout to Cloud Firestore.`
        };
      }

      setPublishedSettings(nextPublished);
      setDraftSettings((prev) => ({
        ...prev,
        pageColumnLayouts: {
          ...normalizePageColumnLayouts(prev.pageColumnLayouts),
          [pageId]: normalizedPage
        },
        updatedAt: updatedTimestamp,
        updatedBy: adminUid
      }));

      return { success: true };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Save error';
      return { success: false, error: message };
    } finally {
      setIsPublishing(false);
    }
  };

  const updateDraftHeaderDesigner = (nextConfig: VisualHeaderDesignConfig) => {
    setDraftSettings((prev) => ({
      ...prev,
      headerDesigner: normalizeVisualHeaderDesignConfig(nextConfig, prev)
    }));
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const saveHeaderDesignerDraft = (nextConfig: VisualHeaderDesignConfig): boolean => {
    const normalized = normalizeVisualHeaderDesignConfig(nextConfig, draftSettings);
    const saved = saveHeaderDesignerSessionDraft(normalized);
    setDraftSettings((prev) => ({
      ...prev,
      headerDesigner: normalized
    }));
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
    return saved;
  };

  const saveHeaderDesignerSettings = async (
    nextConfig: VisualHeaderDesignConfig,
    summaryNote?: string
  ): Promise<{ success: boolean; error?: string }> => {
    const adminUid = user?.uid || user?.email || 'admin';
    const updatedTimestamp = new Date().toISOString();
    const normalized = normalizeVisualHeaderDesignConfig(
      {
        ...nextConfig,
        updatedAt: updatedTimestamp,
        updatedBy: adminUid
      },
      publishedSettings
    );

    const videoProblem = findHeaderDesignerVideoProblem(normalized);
    if (videoProblem) {
      return { success: false, error: videoProblem };
    }

    setIsPublishing(true);
    try {
      const nextPublished: WebsiteDesignSettings = {
        ...publishedSettings,
        headerDesigner: normalized,
        updatedAt: updatedTimestamp,
        updatedBy: adminUid
      };

      const result = await saveWebsiteDesignSettings(
        nextPublished,
        adminUid,
        summaryNote || 'Published Visual Header Designer layout'
      );

      if (!result.success) {
        return {
          success: false,
          error: result.error || 'Failed to publish Visual Header Designer settings to Cloud Firestore.'
        };
      }

      clearHeaderDesignerSessionDraft();
      setPublishedSettings(nextPublished);
      setDraftSettings((prev) => ({
        ...prev,
        headerDesigner: normalized,
        updatedAt: updatedTimestamp,
        updatedBy: adminUid
      }));
      setIsDraftDirty(false);
      isDraftDirtyRef.current = false;
      setIsPreviewingDraft(false);

      return { success: true };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Save error';
      return { success: false, error: message };
    } finally {
      setIsPublishing(false);
    }
  };

  const resetHeaderDesignerToDefault = () => {
    setDraftSettings((prev) => ({
      ...prev,
      headerDesigner: createDefaultHeaderDesignerConfig(prev)
    }));
    clearHeaderDesignerSessionDraft();
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const saveAuthorProfiles = async (
    nextProfiles: AuthorProfile[],
    summaryNote?: string
  ): Promise<{ success: boolean; error?: string }> => {
    setIsPublishing(true);
    try {
      const adminUid = user?.uid || user?.email || 'admin';
      const normalizedProfiles = normalizeAuthorProfiles(nextProfiles);
      const nextPayload: WebsiteDesignSettings = {
        ...publishedSettings,
        authorProfiles: normalizedProfiles
      };

      const result = await saveWebsiteDesignSettings(
        nextPayload,
        adminUid,
        summaryNote || 'Updated author profiles'
      );

      if (!result.success) {
        return {
          success: false,
          error: result.error || 'Failed to save author profiles to Cloud Firestore.'
        };
      }

      setPublishedSettings(nextPayload);
      setDraftSettings((prev) => ({
        ...prev,
        authorProfiles: normalizedProfiles
      }));
      return { success: true };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Save error';
      return { success: false, error: message };
    } finally {
      setIsPublishing(false);
    }
  };

  const resetSectionToDefault = (section: 'branding' | 'colors' | 'appearance' | 'typography' | 'logo' | 'categoryNav' | 'layout' | 'menus' | 'whatsapp' | 'footer' | 'layoutWidths' | 'pageColumns' | 'headerDesigner' | 'all') => {
    setDraftSettings(prev => {
      let updated = { ...prev };
      if (section === 'branding' || section === 'all') {
        updated.branding = { ...DEFAULT_WEBSITE_BRANDING };
      }
      if (section === 'colors' || section === 'appearance' || section === 'all') {
        updated.colors = { ...DEFAULT_WEBSITE_COLORS };
      }
      if (section === 'appearance' || section === 'all') {
        updated.appearance = {
          ...DEFAULT_APPEARANCE_STATE,
          headerBackground: { ...DEFAULT_HEADER_BACKGROUND }
        };
      }
      if (section === 'typography' || section === 'all') {
        updated.typography = { ...DEFAULT_WEBSITE_TYPOGRAPHY };
      }
      if (section === 'logo' || section === 'all') {
        updated.logo = { ...DEFAULT_WEBSITE_LOGO };
      }
      if (section === 'categoryNav' || section === 'all') {
        updated.categoryNav = { ...DEFAULT_CATEGORY_NAV_APPEARANCE, perCategory: {} };
      }
      if (section === 'layout' || section === 'all') {
        updated.homepageSections = [...DEFAULT_HOMEPAGE_SECTIONS];
      }
      if (section === 'menus' || section === 'all') {
        updated.navigationMenus = [...DEFAULT_NAVIGATION_MENUS];
      }
      if (section === 'whatsapp' || section === 'all') {
        updated.whatsappContact = { ...DEFAULT_WHATSAPP_CONTACT };
      }
      if (section === 'footer' || section === 'all') {
        updated.footerSettings = { ...DEFAULT_WEBSITE_FOOTER_SETTINGS };
        updated.branding = {
          ...(updated.branding || DEFAULT_WEBSITE_BRANDING),
          footerCopyright: DEFAULT_WEBSITE_BRANDING.footerCopyright
        };
      }
      if (section === 'layoutWidths' || section === 'all') {
        updated.layoutWidthSettings = normalizeWebsiteLayoutWidthSettings(DEFAULT_WEBSITE_LAYOUT_WIDTHS);
      }
      if (section === 'pageColumns' || section === 'all') {
        updated.pageColumnLayouts = normalizePageColumnLayouts(DEFAULT_PAGE_COLUMN_LAYOUTS);
      }
      if (section === 'headerDesigner' || section === 'all') {
        updated.headerDesigner = createDefaultHeaderDesignerConfig(updated);
      }
      applyDesignCssVariables(updated);
      return updated;
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const resetSingleField = (section: 'branding' | 'colors' | 'appearance' | 'typography' | 'logo' | 'categoryNav' | 'layout', fieldKey: string) => {
    setDraftSettings(prev => {
      const updated = { ...prev };
      if (section === 'branding') {
        (updated.branding as any)[fieldKey] = (DEFAULT_WEBSITE_BRANDING as any)[fieldKey];
      } else if (section === 'colors') {
        const nextVal = (DEFAULT_WEBSITE_COLORS as any)[fieldKey];
        const nextColors = { ...normalizeColorSettings(updated.colors), [fieldKey]: nextVal };
        if (fieldKey === 'borderColor') {
          nextColors.cardBorder = nextVal;
          nextColors.headerBorder = nextVal;
          nextColors.formInputBorder = nextVal;
        }
        updated.colors = nextColors;
      } else if (section === 'appearance') {
        const currentApp = normalizeAppearanceSettings(updated.appearance);
        (currentApp as any)[fieldKey] = (DEFAULT_APPEARANCE_STATE as any)[fieldKey];
        updated.appearance = currentApp;
      } else if (section === 'typography') {
        (updated.typography as any)[fieldKey] = (DEFAULT_WEBSITE_TYPOGRAPHY as any)[fieldKey];
      } else if (section === 'logo') {
        (updated.logo as any)[fieldKey] = (DEFAULT_WEBSITE_LOGO as any)[fieldKey];
      } else if (section === 'categoryNav') {
        const current = normalizeCategoryNavSettings(updated.categoryNav);
        (current as any)[fieldKey] = (DEFAULT_CATEGORY_NAV_APPEARANCE as any)[fieldKey];
        updated.categoryNav = current;
      } else if (section === 'layout') {
        updated.homepageSections = [...DEFAULT_HOMEPAGE_SECTIONS];
      }
      applyDesignCssVariables(updated);
      return updated;
    });
    setIsDraftDirty(true);
    isDraftDirtyRef.current = true;
  };

  const cancelDraft = () => {
    const draftBgUrl = normalizeHeaderBackgroundSettings(draftSettings.appearance?.headerBackground).imageUrl;
    const publishedBgUrl = normalizeHeaderBackgroundSettings(publishedSettings.appearance?.headerBackground).imageUrl;
    if (draftBgUrl && draftBgUrl !== publishedBgUrl && isManagedCloudflareHeaderBgUrl(draftBgUrl)) {
      void deleteHeaderBackgroundImage(draftBgUrl);
    }
    setDraftSettings(publishedSettings);
    setIsDraftDirty(false);
    isDraftDirtyRef.current = false;
    setIsPreviewingDraft(false);
    applyDesignCssVariables(publishedSettings);
  };

  const undoDraftChanges = () => {
    cancelDraft();
  };

  const restoreVersion = async (version: WebsiteDesignVersion): Promise<{ success: boolean; error?: string }> => {
    setIsPublishing(true);
    try {
      const adminUid = user?.uid || user?.email || 'admin';
      const result = await restoreWebsiteDesignVersion(version, adminUid);
      if (result.success && result.restoredSettings) {
        clearHeaderDesignerSessionDraft();
        setPublishedSettings(result.restoredSettings);
        setDraftSettings(result.restoredSettings);
        setIsDraftDirty(false);
        isDraftDirtyRef.current = false;
        setIsPreviewingDraft(false);
        applyDesignCssVariables(result.restoredSettings);
        return { success: true };
      }
      return { success: false, error: result.error || 'Failed to restore previous version' };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Restore error';
      return { success: false, error: message };
    } finally {
      setIsPublishing(false);
    }
  };

  const publishSettings = async (summaryNote?: string): Promise<{ success: boolean; error?: string }> => {
    setIsPublishing(true);
    try {
      const adminUid = user?.uid || user?.email || 'admin';
      const prevPublishedHeaderBgUrl = normalizeHeaderBackgroundSettings(
        publishedSettings.appearance?.headerBackground
      ).imageUrl;
      const payloadToPublish: WebsiteDesignSettings = {
        ...draftSettings,
        ...(draftSettings.headerDesigner
          ? {
              headerDesigner: stripTransientHeaderVideos(draftSettings.headerDesigner, {
                stripInvalidEmptyVideos: true
              })
            }
          : {})
      };
      const result = await saveWebsiteDesignSettings(payloadToPublish, adminUid, summaryNote);

      if (!result.success) {
        return {
          success: false,
          error: result.error || 'Failed to publish website settings to Cloud Firestore.'
        };
      }

      const nextPublishedHeaderBgUrl = normalizeHeaderBackgroundSettings(
        payloadToPublish.appearance?.headerBackground
      ).imageUrl;
      if (
        prevPublishedHeaderBgUrl &&
        prevPublishedHeaderBgUrl !== nextPublishedHeaderBgUrl &&
        isManagedCloudflareHeaderBgUrl(prevPublishedHeaderBgUrl)
      ) {
        void deleteHeaderBackgroundImage(prevPublishedHeaderBgUrl);
      }

      // Sync published state and DOM variables after confirmed Firestore save
      clearHeaderDesignerSessionDraft();
      setPublishedSettings(payloadToPublish);
      setDraftSettings(payloadToPublish);
      setIsDraftDirty(false);
      isDraftDirtyRef.current = false;
      setIsPreviewingDraft(false);
      applyDesignCssVariables(payloadToPublish);

      if (payloadToPublish.logo.updateFavicon && payloadToPublish.logo.logoUrl) {
        updateBrowserFavicon(payloadToPublish.logo.logoUrl);
      }

      return { success: true };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Publish error';
      return { success: false, error: message };
    } finally {
      setIsPublishing(false);
    }
  };

  const uploadLogoFile = async (
    file: File,
    onProgress?: (progress: LogoUploadProgress) => void
  ): Promise<LogoUploadResult> => {
    const adminUid = user?.uid || user?.email || 'admin';
    const result = await uploadAndSaveWebsiteLogo(file, adminUid, onProgress);

    if (result.success && result.url) {
      setPublishedSettings(prev => ({
        ...prev,
        logo: {
          ...prev.logo,
          logoUrl: result.url!,
          isCustomLogo: true,
          showInHeader: true
        }
      }));

      setDraftSettings(prev => ({
        ...prev,
        logo: {
          ...prev.logo,
          logoUrl: result.url!,
          isCustomLogo: true,
          showInHeader: true
        }
      }));

      setIsDraftDirty(false);
      updateBrowserFavicon(result.url);
    }

    return result;
  };

  const removeLogoFile = async (): Promise<{ success: boolean; error?: string }> => {
    const adminUid = user?.uid || user?.email || 'admin';
    const result = await removeAndSaveWebsiteLogo(adminUid);
    if (result.success) {
      const resetLogo = {
        ...DEFAULT_WEBSITE_LOGO,
        logoUrl: '',
        isCustomLogo: false
      };
      setPublishedSettings(prev => ({ ...prev, logo: resetLogo }));
      setDraftSettings(prev => ({ ...prev, logo: resetLogo }));
      setIsDraftDirty(false);
      isDraftDirtyRef.current = false;
    }
    return result;
  };

  return (
    <WebsiteDesignContext.Provider
      value={{
        publishedSettings,
        draftSettings,
        activeSettings,
        isDraftDirty,
        isPreviewingDraft,
        isLoading,
        isPublishing,
        updateDraftBranding,
        updateDraftColors,
        updateDraftAppearance,
        updateDraftHeaderBackground,
        resetHeaderBackground,
        applyAppearancePreset,
        setAppearanceMode,
        updateDraftTypography,
        updateDraftLogo,
        updateDraftCategoryNav,
        updateIndividualCategoryStyle,
        resetIndividualCategoryStyle,
        resetAllIndividualCategoryStyles,
        updateDraftHomepageSections,
        addHomepageSection,
        updateHomepageSection,
        deleteHomepageSection,
        reorderHomepageSection,
        toggleHomepageSection,
        updateHomepageSectionOption,
        updateHomepageSectionContent,
        resetHomepageSectionsToDefault,
        updateDraftNavigationMenus,
        addNavigationMenuItem,
        updateNavigationMenuItem,
        deleteNavigationMenuItem,
        reorderNavigationMenuItem,
        toggleNavigationMenuItem,
        resetNavigationMenusToDefault,
        updateDraftWhatsAppContact,
        saveWhatsAppContactSettings,
        saveFooterSettings,
        updateDraftLayoutWidths,
        saveLayoutWidthSettings,
        updateDraftPageColumnLayout,
        saveSinglePageColumnLayout,
        updateDraftHeaderDesigner,
        saveHeaderDesignerDraft,
        saveHeaderDesignerSettings,
        resetHeaderDesignerToDefault,
        saveAuthorProfiles,
        resetSectionToDefault,
        resetSingleField,
        setPreviewingDraft: setIsPreviewingDraft,
        cancelDraft,
        undoDraftChanges,
        restoreVersion,
        publishSettings,
        uploadLogoFile,
        removeLogoFile,
        reloadSettings: loadSettings,
        branding: activeSettings.branding || DEFAULT_WEBSITE_BRANDING,
        categoryNav: normalizeCategoryNavSettings(activeSettings.categoryNav),
        homepageSections: normalizeHomepageSections(activeSettings.homepageSections),
        navigationMenus: activeSettings.navigationMenus || DEFAULT_NAVIGATION_MENUS,
        whatsappContact: normalizeWhatsAppSettings(publishedSettings.whatsappContact),
        footerSettings: normalizeFooterSettings(activeSettings.footerSettings),
        layoutWidthSettings: normalizeWebsiteLayoutWidthSettings(activeSettings.layoutWidthSettings),
        pageColumnLayouts: normalizePageColumnLayouts(activeSettings.pageColumnLayouts),
        headerDesigner: normalizeVisualHeaderDesignConfig(activeSettings.headerDesigner, activeSettings),
        authorProfiles: normalizeAuthorProfiles(activeSettings.authorProfiles),
        versionHistory: activeSettings.versionHistory || [],
        logoUrl: activeSettings.logo.logoUrl || DEFAULT_WEBSITE_LOGO.logoUrl,
        logoSettings: activeSettings.logo,
        colors: normalizeColorSettings(activeSettings.colors),
        appearance: activeAppearance,
        effectiveMode,
        typography: activeSettings.typography
      }}
    >
      {children}
    </WebsiteDesignContext.Provider>
  );
};

export const useWebsiteDesign = (): WebsiteDesignContextType => {
  const context = useContext(WebsiteDesignContext);
  if (!context) {
    throw new Error('useWebsiteDesign must be used within a WebsiteDesignProvider');
  }
  return context;
};
