import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldCheck,
  LogOut,
  Menu,
  Newspaper,
  ChevronRight,
  ChevronDown,
  Check,
  Info,
  Mail
} from 'lucide-react';
import { useLanguage, Language } from '../i18n/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useWebsiteDesign } from '../context/WebsiteDesignContext';
import { NotificationBell } from './NotificationBell';
import { PushAnnouncement } from '../types/platform';
import { BlogCategory, DEFAULT_AI_BLOG_CATEGORIES } from '../types/platform';
import {
  subscribeToBlogCategories,
  mergeCategoriesForDisplay
} from '../services/blogService';
import {
  resolveAllNewsLabel,
  resolveCategoryNavItemStyle,
  scrollMainContentToTop
} from '../utils/appearanceUtils';
import {
  hasValidHeaderVideoSource,
  isHeaderElementEffectivelyVisible,
  resolveHeaderCanvasContainerStyle
} from '../utils/headerDesignerUtils';
import {
  isSafeHeaderBackgroundUrl,
  normalizeHeaderBackgroundSettings,
  resolveHeaderBackgroundOverlayRgba
} from '../utils/appearanceUtils';
import { HeaderDeviceViewport } from '../types/platform';
import { HeaderElementRenderer } from './HeaderElementRenderer';

export type WebsitePage =
  | 'home'
  | 'blog'
  | 'create'
  | 'saved'
  | 'nursery'
  | 'about'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'admin';

interface WebsiteHeaderProps {
  currentPage: string;
  onNavigate: (page: WebsitePage) => void;
  onSelectAnnouncement?: (announcement: PushAnnouncement) => void;
  newsCategories?: BlogCategory[];
  selectedCategory?: string;
  onSelectCategory?: (category: string) => void;
  searchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
}

export const WebsiteHeader: React.FC<WebsiteHeaderProps> = ({
  currentPage,
  onNavigate,
  onSelectAnnouncement,
  newsCategories,
  selectedCategory = 'All Categories',
  onSelectCategory,
  searchQuery = '',
  onSearchQueryChange
}) => {
  const { language, setLanguage, t } = useLanguage();
  const { user, isAdmin, signOutUser } = useAuth();
  const {
    logoUrl,
    logoSettings,
    colors,
    typography,
    branding,
    categoryNav,
    headerDesigner,
    appearance
  } = useWebsiteDesign();
  const [logoLoadError, setLogoLoadError] = useState(false);
  const [activeViewport, setActiveViewport] = useState<HeaderDeviceViewport>(() => {
    if (typeof window === 'undefined') return 'desktop';
    if (window.innerWidth < 640) return 'mobile';
    if (window.innerWidth < 1024) return 'tablet';
    return 'desktop';
  });
  const allNewsLabel = resolveAllNewsLabel(branding);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      if (window.innerWidth < 640) setActiveViewport('mobile');
      else if (window.innerWidth < 1024) setActiveViewport('tablet');
      else setActiveViewport('desktop');
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Fallback live subscription when WebsiteHeader is rendered without newsCategories prop
  const [fallbackRawCategories, setFallbackRawCategories] = useState<BlogCategory[]>(
    DEFAULT_AI_BLOG_CATEGORIES
  );
  const [fallbackInitialized, setFallbackInitialized] = useState(false);

  useEffect(() => {
    setLogoLoadError(false);
  }, [logoUrl]);

  useEffect(() => {
    if (newsCategories && newsCategories.length > 0) {
      return;
    }
    const unsub = subscribeToBlogCategories((fetchedCats, initialized) => {
      setFallbackRawCategories(fetchedCats);
      setFallbackInitialized(initialized);
    });
    return () => unsub();
  }, [newsCategories]);

  const resolvedCategories =
    newsCategories && newsCategories.length > 0
      ? newsCategories
      : mergeCategoriesForDisplay(fallbackRawCategories, fallbackInitialized, []);

  // Three-dot dropdown & nested language dropdown state + refs for click-outside / Escape key
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isLangDropdownOpen, setIsLangDropdownOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const langDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isMenuOpen) {
      setIsLangDropdownOpen(false);
    }
  }, [isMenuOpen]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (langDropdownRef.current && !langDropdownRef.current.contains(target)) {
        setIsLangDropdownOpen(false);
      }
      if (menuRef.current && !menuRef.current.contains(target)) {
        setIsLangDropdownOpen(false);
        setIsMenuOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (isLangDropdownOpen) {
          setIsLangDropdownOpen(false);
        } else {
          setIsMenuOpen(false);
        }
      }
    };

    if (isMenuOpen || isLangDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
      document.addEventListener('keydown', handleEscape);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isMenuOpen, isLangDropdownOpen]);

  const handleNavClick = (page: WebsitePage) => {
    if (page === 'home') {
      onSelectCategory?.('All Categories');
    }
    onNavigate(page);
    setIsLangDropdownOpen(false);
    setIsMenuOpen(false);
    scrollMainContentToTop('auto');
  };

  const handleCategoryClick = (categoryName: string) => {
    onSelectCategory?.(categoryName);
    if (currentPage !== 'home') {
      onNavigate('home');
    }
    setIsLangDropdownOpen(false);
    setIsMenuOpen(false);
    scrollMainContentToTop('auto');
  };

  const handleSignOut = async () => {
    setIsMenuOpen(false);
    await signOutUser();
    handleNavClick('home');
  };

  const isNewsFeedPage = currentPage === 'home' || currentPage === 'blog';

  const websiteNameFont =
    typography?.websiteNameFontFamily || "'Times New Roman', Times, Baskerville, Georgia, serif";
  const websiteNameBaseSize = Math.min(Math.max(Number(typography?.websiteNameSize) || 26, 14), 48);
  const rawBrandTitle = branding?.platformTitle || 'ISEZERANO NEWS';
  const mobileMinFontPx = rawBrandTitle.length >= 22 ? 12 : 13.5;
  const websiteNameResponsiveSize = `clamp(${Math.min(mobileMinFontPx, websiteNameBaseSize)}px, 4.1vw, ${websiteNameBaseSize}px)`;
  const websiteNameColor = typography?.websiteNameColor || colors.headerText || '#0f172a';
  const websiteNameCssColor = 'var(--app-website-name-color, ' + websiteNameColor + ')';

  const languageOptions: { code: Language; short: string; label: string; flag: string }[] = [
    { code: 'en', short: 'EN', label: 'English', flag: '🇺🇸' },
    { code: 'rw', short: 'RW', label: 'Kinyarwanda', flag: '🇷🇼' },
    { code: 'fr', short: 'FR', label: 'Français', flag: '🇫🇷' }
  ];
  const activeLanguageOption =
    languageOptions.find((opt) => opt.code === language) || languageOptions[0];

  const headerBackground = normalizeHeaderBackgroundSettings(appearance?.headerBackground);
  const hasHeaderBackgroundImage =
    headerBackground.mode === 'image' && isSafeHeaderBackgroundUrl(headerBackground.imageUrl);
  const headerBackgroundOverlayRgba = hasHeaderBackgroundImage
    ? resolveHeaderBackgroundOverlayRgba(headerBackground, colors.headerText, colors.headerBg)
    : 'transparent';

  const renderHeaderBackgroundLayer = () =>
    hasHeaderBackgroundImage ? (
      <div
        aria-hidden="true"
        data-testid="public-header-background-layer"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      >
        <div
          data-testid="public-header-background-image"
          className="absolute inset-0"
          style={{
            backgroundImage: `url("${headerBackground.imageUrl}")`,
            backgroundSize: headerBackground.size,
            backgroundPosition: headerBackground.position,
            backgroundRepeat: 'no-repeat'
          }}
        />
        {headerBackground.overlayEnabled && headerBackgroundOverlayRgba !== 'transparent' && (
          <div
            data-testid="public-header-background-overlay"
            className="absolute inset-0"
            style={{ backgroundColor: headerBackgroundOverlayRgba }}
          />
        )}
      </div>
    ) : null;

  const renderHamburgerControl = () => (
    <div className="relative shrink-0" ref={menuRef}>
      <button
        type="button"
        data-testid="header-hamburger-button"
        onClick={() => setIsMenuOpen((prev) => !prev)}
        aria-label="More sections menu"
        aria-haspopup="menu"
        aria-expanded={isMenuOpen}
        title="Menu & Settings"
        style={
          isMenuOpen
            ? {
                backgroundColor: 'var(--app-primary)',
                color: 'var(--app-primary-btn-text)',
                borderColor: 'var(--app-primary)',
                borderRadius: 'var(--app-radius-btn)'
              }
            : {
                backgroundColor: 'var(--app-card-bg)',
                color: 'var(--app-header-text)',
                borderColor: 'var(--app-border-color)',
                borderRadius: 'var(--app-radius-btn)'
              }
        }
        className="min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-[40px] px-2.5 py-2 border transition-all cursor-pointer flex items-center justify-center gap-1.5 hover:opacity-90"
      >
        <Menu className="w-5 h-5 shrink-0" aria-hidden="true" />
        {isAdmin && (
          <span
            className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
            title="Admin signed in"
          />
        )}
      </button>

      {isMenuOpen && (
        <div
          className="absolute left-0 mt-2 w-72 sm:w-80 max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-5.5rem)] overflow-y-auto shadow-2xl border py-2 z-50"
          style={{
            backgroundColor: 'var(--app-card-bg)',
            borderColor: 'var(--app-border-color)',
            color: 'var(--app-body-text)',
            borderRadius: 'var(--app-radius-card)'
          }}
          role="menu"
        >
          {/* Admin Session Badge (Only shown when Admin is authenticated) */}
          {isAdmin && user && (
            <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/70 mb-1">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 border bg-amber-100 text-amber-900 border-amber-300">
                  {user.displayName ? user.displayName.charAt(0).toUpperCase() : 'A'}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center space-x-1.5">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {user.displayName || user.email?.split('@')[0] || 'Administrator'}
                    </p>
                    <span className="text-[10px] px-1.5 py-0.2 rounded font-extrabold uppercase bg-amber-100 text-amber-900">
                      Admin
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate font-mono">
                    {user.email}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Quick Newsroom Sections */}
          <div className="px-4 pt-2 pb-1">
            <p
              className="text-[10px] font-bold uppercase tracking-widest"
              style={{ color: 'var(--app-muted-text)' }}
            >
              Sections &amp; Pages
            </p>
          </div>

          <div className="px-1.5 py-0.5 space-y-0.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => handleNavClick('home')}
              style={
                currentPage === 'home'
                  ? { backgroundColor: 'var(--app-primary-soft)', color: 'var(--app-primary)', borderRadius: 'var(--app-radius-btn)' }
                  : { color: 'var(--app-body-text)', borderRadius: 'var(--app-radius-btn)' }
              }
              className="w-full flex items-center justify-between px-3.5 py-2 text-xs font-bold transition-colors text-left cursor-pointer hover:opacity-85"
            >
              <span className="flex items-center space-x-3">
                <Newspaper className="w-4 h-4 shrink-0" style={{ color: 'var(--app-primary)' }} />
                <span>{allNewsLabel} (Front Page)</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 opacity-60" />
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => handleNavClick('about')}
              style={
                currentPage === 'about'
                  ? { backgroundColor: 'var(--app-primary-soft)', color: 'var(--app-primary)', borderRadius: 'var(--app-radius-btn)' }
                  : { color: 'var(--app-body-text)', borderRadius: 'var(--app-radius-btn)' }
              }
              className="w-full flex items-center justify-between px-3.5 py-2 text-xs font-semibold transition-colors text-left cursor-pointer hover:opacity-85"
            >
              <span className="flex items-center space-x-3">
                <Info className="w-4 h-4 shrink-0" style={{ color: 'var(--app-muted-text)' }} />
                <span>{t.navAbout || 'About Us'}</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 opacity-60" />
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => handleNavClick('contact')}
              style={
                currentPage === 'contact'
                  ? { backgroundColor: 'var(--app-primary-soft)', color: 'var(--app-primary)', borderRadius: 'var(--app-radius-btn)' }
                  : { color: 'var(--app-body-text)', borderRadius: 'var(--app-radius-btn)' }
              }
              className="w-full flex items-center justify-between px-3.5 py-2 text-xs font-semibold transition-colors text-left cursor-pointer hover:opacity-85"
            >
              <span className="flex items-center space-x-3">
                <Mail className="w-4 h-4 shrink-0" style={{ color: 'var(--app-muted-text)' }} />
                <span>{t.navContact || 'Contact Us'}</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 opacity-60" />
            </button>
          </div>

          {/* Language / Translation Dropdown inside Hamburger Menu */}
          <div className="my-1.5 border-t" style={{ borderColor: 'var(--app-border-color)' }} />
          <div className="px-3.5 py-2 space-y-2" ref={langDropdownRef}>
            <p
              className="text-[10px] font-bold uppercase tracking-widest"
              style={{ color: 'var(--app-muted-text)' }}
            >
              Language / Ururimi
            </p>

            <button
              type="button"
              data-testid="language-dropdown-trigger"
              aria-haspopup="menu"
              aria-expanded={isLangDropdownOpen}
              aria-label={`Language selector: ${activeLanguageOption.label}`}
              onClick={() => setIsLangDropdownOpen((prev) => !prev)}
              style={{
                backgroundColor: isLangDropdownOpen ? 'var(--app-primary-soft)' : 'var(--app-body-bg)',
                borderColor: isLangDropdownOpen ? 'var(--app-primary)' : 'var(--app-border-color)',
                color: 'var(--app-body-text)',
                borderRadius: 'var(--app-radius-btn)'
              }}
              className="w-full min-h-[42px] px-3 py-2 border text-left transition-colors cursor-pointer flex items-center justify-between gap-2.5 focus-visible:outline-none"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span
                  className="font-sans text-[17px] leading-none shrink-0 inline-flex items-center justify-center select-none"
                  aria-hidden="true"
                >
                  {activeLanguageOption.flag}
                </span>
                <span className="text-xs font-bold truncate">
                  {activeLanguageOption.label}
                </span>
              </span>
              <ChevronDown
                className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                  isLangDropdownOpen ? 'rotate-180' : ''
                }`}
                style={{ color: isLangDropdownOpen ? 'var(--app-primary)' : 'var(--app-muted-text)' }}
                aria-hidden="true"
              />
            </button>

            {isLangDropdownOpen && (
              <div
                role="menu"
                aria-label="Language selection"
                data-testid="language-dropdown-menu"
                style={{
                  backgroundColor: 'var(--app-card-bg)',
                  borderColor: 'var(--app-border-color)',
                  borderRadius: 'var(--app-radius-btn)'
                }}
                className="border shadow-lg overflow-hidden divide-y"
              >
                {languageOptions.map((langOpt) => {
                  const isSelectedLang = language === langOpt.code;
                  return (
                    <button
                      key={langOpt.code}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isSelectedLang}
                      aria-label={`Switch language to ${langOpt.label}`}
                      onClick={() => {
                        setLanguage(langOpt.code);
                        setIsLangDropdownOpen(false);
                      }}
                      style={{
                        backgroundColor: isSelectedLang ? 'var(--app-primary-soft)' : 'var(--app-card-bg)',
                        color: isSelectedLang ? 'var(--app-primary)' : 'var(--app-body-text)',
                        borderColor: 'var(--app-border-color)'
                      }}
                      className={`w-full min-h-[44px] px-3 py-2.5 text-xs transition-colors cursor-pointer flex items-center justify-between gap-2.5 text-left hover:opacity-90 ${
                        isSelectedLang ? 'font-bold' : 'font-semibold'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="font-sans text-[17px] leading-none shrink-0 inline-flex items-center justify-center select-none"
                          aria-hidden="true"
                        >
                          {langOpt.flag}
                        </span>
                        <span className="truncate">{langOpt.label}</span>
                      </span>
                      {isSelectedLang && (
                        <Check className="w-4 h-4 shrink-0" style={{ color: 'var(--app-primary)' }} aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Administrator Portal */}
          <div className="my-1.5 border-t" style={{ borderColor: 'var(--app-border-color)' }} />
          <div className="px-1.5 py-0.5 space-y-0.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => handleNavClick('admin')}
              style={
                currentPage === 'admin'
                  ? { backgroundColor: 'var(--app-primary-soft)', color: 'var(--app-primary)', borderRadius: 'var(--app-radius-btn)' }
                  : { color: 'var(--app-body-text)', borderRadius: 'var(--app-radius-btn)' }
              }
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-bold transition-colors text-left cursor-pointer hover:opacity-85"
            >
              <span className="flex items-center space-x-3">
                <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: 'var(--app-primary)' }} />
                <span>{isAdmin ? 'Admin Dashboard' : 'Admin Portal'}</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 opacity-60" />
            </button>
          </div>

          {/* Admin Sign Out */}
          {isAdmin && user && (
            <>
              <div className="my-1 border-t" style={{ borderColor: 'var(--app-border-color)' }} />
              <div className="px-1.5 py-0.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleSignOut}
                  className="w-full flex items-center space-x-3 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:opacity-80 rounded-xl transition-colors text-left cursor-pointer"
                >
                  <LogOut className="w-4 h-4 text-rose-600" />
                  <span>Sign Out</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );

  if (headerDesigner?.enabled && Array.isArray(headerDesigner.rows) && headerDesigner.rows.length > 0) {
    const validElementIds = new Set(headerDesigner.elements.map((e) => e.id));
    const visibleDesignerElements = headerDesigner.elements.filter((el) => {
      if (el.layout[activeViewport]?.visible === false) return false;
      const row = headerDesigner.rows.find((r) => r.id === el.rowId);
      if (!row || !row.enabled || row.visible[activeViewport] === false) return false;
      if (el.parentId) {
        const parent = headerDesigner.elements.find((p) => p.id === el.parentId);
        if (!parent || parent.layout[activeViewport]?.visible === false) return false;
      }
      if (el.type === 'video' && !hasValidHeaderVideoSource(el)) return false;
      return true;
    });
    const configuredElements = headerDesigner.elements;
    const hasDesignerHamburger = visibleDesignerElements.some((el) => el.type === 'hamburger_menu');
    const hasDesignerLogo = visibleDesignerElements.some((el) => el.type === 'logo');
    const hasDesignerSiteTitle = visibleDesignerElements.some((el) => el.type === 'site_title');
    const hasDesignerNotificationBell = visibleDesignerElements.some(
      (el) => el.type === 'notification_bell'
    );
    const hasDesignerLessonPrep = visibleDesignerElements.some(
      (el) => el.type === 'lesson_prep'
    );
    const needsRestoredTopBar =
      headerDesigner.mastheadElementsInitialized !== true &&
      (!configuredElements.some((el) => el.type === 'hamburger_menu') ||
        !configuredElements.some((el) => el.type === 'site_title') ||
        !configuredElements.some((el) => el.type === 'notification_bell'));

    return (
      <header
        data-testid="website-custom-visual-header"
        className="no-print relative z-40 w-full shadow-2xs transition-colors backdrop-blur-md"
        style={{
          backgroundColor: headerDesigner.backgroundColor || 'var(--app-header-bg)',
          borderBottom: `${headerDesigner.borderBottomWidthPx ?? 1}px solid ${
            headerDesigner.borderBottomColor || 'var(--app-header-border)'
          }`,
          color: 'var(--app-header-text)'
        }}
      >
        {renderHeaderBackgroundLayer()}
        <div
          className="isezerano-container-header w-full relative z-10"
          style={resolveHeaderCanvasContainerStyle(headerDesigner, activeViewport)}
        >
          {needsRestoredTopBar && (
            <div
              data-testid="website-header-restored-topbar"
              className="relative z-30 flex items-center justify-between gap-2 sm:gap-3 md:gap-4 min-h-[58px] sm:min-h-[68px] py-2 border-b w-full overflow-visible"
              style={{
                borderColor: headerDesigner.borderBottomColor || 'var(--app-header-border)'
              }}
            >
              <div className="flex items-center justify-start shrink-0 min-w-[44px] sm:min-w-[40px]">
                {!hasDesignerHamburger && renderHamburgerControl()}
              </div>

              <div className="flex-1 min-w-0 flex items-center justify-center flex-wrap sm:flex-nowrap gap-x-2.5 sm:gap-x-4 md:gap-x-5 gap-y-0.5 px-1 sm:px-2">
                {!hasDesignerSiteTitle && (
                  <button
                    type="button"
                    onClick={() => handleNavClick('home')}
                    data-testid="restored-header-site-title"
                    className="group inline-flex items-center justify-center gap-1.5 sm:gap-2.5 text-center cursor-pointer select-none min-w-0 max-w-full focus-visible:outline-none"
                    title={`${branding?.platformTitle || 'ISEZERANO NEWS'}${branding?.platformSubtitle ? ` – ${branding.platformSubtitle}` : ''}`}
                  >
                    {!hasDesignerLogo && logoSettings?.showInHeader !== false && logoUrl && !logoLoadError && (
                      <span
                        className={`shrink-0 overflow-hidden bg-white border shadow-2xs flex items-center justify-center ${logoSettings?.borderRadius || 'rounded-full'}`}
                        style={{
                          borderColor: 'var(--app-border-color)',
                          height: `${Math.min(Math.max(logoSettings?.displayHeight || 28, 24), 38)}px`,
                          width: `${Math.min(Math.max(logoSettings?.displayHeight || 28, 24), 38)}px`
                        }}
                      >
                        <img
                          src={logoUrl}
                          alt={logoSettings?.altText || branding?.platformTitle || 'Website Logo'}
                          className={`w-full h-full ${logoSettings?.displayFit === 'contain' ? 'object-contain p-0.5' : 'object-cover'}`}
                          referrerPolicy="no-referrer"
                          loading="eager"
                          decoding="async"
                          onError={() => setLogoLoadError(true)}
                        />
                      </span>
                    )}
                    <span className="flex flex-col items-center justify-center min-w-0 max-w-full">
                      {branding?.showWebsiteName !== false && (
                        <span
                          className="font-extrabold tracking-tight transition-colors whitespace-normal break-words leading-[1.15] max-w-full"
                          style={{
                            fontFamily: websiteNameFont,
                            fontSize: websiteNameResponsiveSize,
                            color: websiteNameCssColor
                          }}
                        >
                          {branding?.platformTitle || 'ISEZERANO NEWS'}
                        </span>
                      )}
                      {branding?.platformSubtitle && (
                        <span
                          className="font-semibold tracking-wider uppercase leading-none mt-0.5 text-[10px] sm:text-xs truncate max-w-full"
                          style={{ color: 'var(--app-nav-link-active)' }}
                        >
                          {branding.platformSubtitle}
                        </span>
                      )}
                    </span>
                  </button>
                )}

                {!hasDesignerLessonPrep && headerDesigner.lessonPrepElementInitialized !== true && (
                  <button
                    type="button"
                    data-testid="header-lesson-prep-link"
                    onClick={() => handleNavClick('create')}
                    style={{
                      color:
                        currentPage === 'create' || currentPage === 'saved'
                          ? 'var(--app-primary)'
                          : 'var(--app-header-text)'
                    }}
                    className={`bg-transparent border-0 p-0 shadow-none text-[11px] sm:text-sm font-semibold leading-tight whitespace-nowrap shrink-0 cursor-pointer hover:underline underline-offset-4 focus-visible:outline-none ${
                      currentPage === 'create' || currentPage === 'saved'
                        ? 'underline underline-offset-4'
                        : ''
                    }`}
                  >
                    Lesson Preparation
                  </button>
                )}
              </div>

              <div
                className="flex items-center justify-end shrink-0 min-w-[44px] sm:min-w-[40px]"
                data-testid="restored-header-notification-bell"
              >
                {!hasDesignerNotificationBell && (
                  <NotificationBell onSelectAnnouncement={onSelectAnnouncement} />
                )}
              </div>
            </div>
          )}

          {headerDesigner.rows.map((row) => {
            if (!row.enabled || row.visible[activeViewport] === false) return null;
            const rowElementsAll = headerDesigner.elements.filter(
              (el) => el.rowId === row.id && (!el.parentId || !validElementIds.has(el.parentId))
            );
            const rowVisibleElementCount = rowElementsAll.filter(
              (el) =>
                el.layout[activeViewport]?.visible !== false &&
                !(el.type === 'video' && !hasValidHeaderVideoSource(el))
            ).length;
            if (needsRestoredTopBar && rowVisibleElementCount === 0) return null;
            const rowHasHamburger = rowElementsAll.some((el) => el.type === 'hamburger_menu');
            const rowHeight = row.heightPx[activeViewport] ?? 78;
            return (
              <div
                key={row.id}
                style={{
                  backgroundColor: row.backgroundColor,
                  borderBottom: `${row.borderBottomWidthPx}px solid ${row.borderBottomColor}`,
                  paddingLeft: `${row.paddingX[activeViewport]}px`,
                  paddingRight: `${row.paddingX[activeViewport]}px`,
                  paddingTop: `${row.paddingY[activeViewport]}px`,
                  paddingBottom: `${row.paddingY[activeViewport]}px`,
                  minHeight: `${rowHeight}px`
                }}
                className={`w-full relative ${rowHasHamburger ? 'z-30' : 'z-10'}`}
              >
                <div
                  className={`w-full flex ${
                    activeViewport === 'mobile' && row.stackOnMobile ? 'flex-col' : 'flex-row'
                  } items-stretch`}
                  style={{ gap: `${row.columnGapPx}px`, minHeight: `${rowHeight}px` }}
                >
                  {row.columns.map((col) => {
                    const topElements = headerDesigner.elements
                      .filter(
                        (el) =>
                          el.rowId === row.id &&
                          el.columnId === col.id &&
                          (!el.parentId || !validElementIds.has(el.parentId)) &&
                          el.layout[activeViewport]?.visible !== false &&
                          !(el.type === 'video' && !hasValidHeaderVideoSource(el)) &&
                          !(
                            el.type === 'import_students' &&
                            (currentPage !== 'nursery' ||
                              !isHeaderElementEffectivelyVisible(headerDesigner, el, activeViewport))
                          )
                      )
                      .sort((a, b) => a.zIndex - b.zIndex);

                    return (
                      <div
                        key={col.id}
                        style={{
                          width:
                            activeViewport === 'mobile' && row.stackOnMobile
                              ? '100%'
                              : `${col.widthPercent}%`,
                          minHeight: `${rowHeight}px`,
                          backgroundColor: col.backgroundColor,
                          padding: `${col.paddingPx}px`,
                          borderRadius: `${col.borderRadiusPx}px`
                        }}
                        className="relative"
                      >
                        {topElements.map((el) => {
                          const bp = el.layout[activeViewport];
                          const children =
                            el.type === 'container'
                              ? headerDesigner.elements.filter((c) => c.parentId === el.id)
                              : [];
                          return (
                            <div
                              key={el.id}
                              data-testid={`public-header-el-${el.id}`}
                              className="overflow-visible"
                              style={{
                                position: 'absolute',
                                left: `${bp.xPercent}%`,
                                top: `${bp.yPercent}%`,
                                width: `${bp.widthPercent}%`,
                                height: `${bp.heightPx}px`,
                                zIndex: el.zIndex
                              }}
                            >
                              <HeaderElementRenderer
                                element={el}
                                viewport={activeViewport}
                                previewWidthPx={
                                  typeof window !== 'undefined' ? window.innerWidth : undefined
                                }
                                isEditorMode={false}
                                hasSeparateLogoElement={hasDesignerLogo}
                                childElements={children}
                                currentPage={currentPage}
                                onNavigate={onNavigate}
                                onSelectAnnouncement={onSelectAnnouncement}
                                newsCategories={resolvedCategories}
                                selectedCategory={selectedCategory}
                                onSelectCategory={onSelectCategory}
                                searchQuery={searchQuery}
                                onSearchQueryChange={onSearchQueryChange}
                              />
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </header>
    );
  }

  return (
    <header
      data-testid="website-standard-header"
      className="no-print relative z-40 w-full border-b shadow-2xs transition-colors backdrop-blur-md"
      style={{
        backgroundColor: 'var(--app-header-bg)',
        borderColor: 'var(--app-header-border)',
        color: 'var(--app-header-text)'
      }}
    >
      {renderHeaderBackgroundLayer()}
      <div className="isezerano-container-header max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 relative z-10">
        {/* TIER 1: BALANCED 3-SLOT FLEX MASTHEAD (LEFT HAMBURGER | CENTER LOGO & TITLE | RIGHT NOTIFICATION BELL) */}
        <div
          data-testid="website-standard-topbar"
          className="relative z-30 flex items-center justify-between gap-2 sm:gap-3 md:gap-4 min-h-[58px] sm:min-h-[68px] py-2 border-b w-full overflow-visible"
          style={{ borderColor: 'var(--app-border-color)' }}
        >
          {/* Left: Hamburger Menu */}
          <div className="flex items-center justify-start shrink-0 min-w-[44px] sm:min-w-[40px]">
            {renderHamburgerControl()}
          </div>

          {/* Center: Website Logo & Name + Lesson Preparation plain text link */}
          <div className="flex-1 min-w-0 flex items-center justify-center flex-wrap sm:flex-nowrap gap-x-2.5 sm:gap-x-4 md:gap-x-6 gap-y-0.5 px-1 sm:px-2">
            <button
              type="button"
              onClick={() => handleNavClick('home')}
              className="group inline-flex items-center justify-center gap-1.5 sm:gap-2.5 text-center cursor-pointer select-none min-w-0 max-w-full focus-visible:outline-none"
              title={`${branding?.platformTitle || 'ISEZERANO NEWS'}${branding?.platformSubtitle ? ` – ${branding.platformSubtitle}` : ''}`}
            >
              {logoSettings?.showInHeader !== false && logoUrl && !logoLoadError && (
                <span
                  className={`shrink-0 overflow-hidden bg-white border shadow-2xs flex items-center justify-center ${logoSettings?.borderRadius || 'rounded-full'}`}
                  style={{
                    borderColor: 'var(--app-border-color)',
                    height: `${Math.min(Math.max(logoSettings?.displayHeight || 28, 24), 38)}px`,
                    width: `${Math.min(Math.max(logoSettings?.displayHeight || 28, 24), 38)}px`
                  }}
                >
                  <img
                    src={logoUrl}
                    alt={logoSettings?.altText || branding?.platformTitle || 'Website Logo'}
                    className={`w-full h-full ${logoSettings?.displayFit === 'contain' ? 'object-contain p-0.5' : 'object-cover'}`}
                    referrerPolicy="no-referrer"
                    loading="eager"
                    decoding="async"
                    onError={() => setLogoLoadError(true)}
                  />
                </span>
              )}

              <span className="flex flex-col items-center justify-center min-w-0 max-w-full">
                {branding?.showWebsiteName !== false && (
                  <>
                    <span
                      data-testid="standard-header-site-title"
                      className="font-extrabold tracking-tight transition-colors whitespace-normal break-words leading-[1.15] max-w-full"
                      style={{
                        fontFamily: websiteNameFont,
                        fontSize: websiteNameResponsiveSize,
                        color: websiteNameCssColor
                      }}
                    >
                      {branding?.platformTitle || 'ISEZERANO NEWS'}
                    </span>
                    {branding?.platformSubtitle && (
                      <span
                        className="font-semibold tracking-wider uppercase leading-none mt-0.5 text-[10px] sm:text-xs truncate max-w-full"
                        style={{ color: 'var(--app-nav-link-active)' }}
                      >
                        {branding.platformSubtitle}
                      </span>
                    )}
                  </>
                )}
                {branding?.showWebsiteDescription !== false && branding?.websiteDescription?.trim() && (
                  <span
                    className={`text-[10px] sm:text-xs leading-snug line-clamp-1 max-w-xl ${
                      branding?.showWebsiteName !== false ? 'mt-0.5' : ''
                    }`}
                    style={{ color: 'var(--app-muted-text)' }}
                  >
                    {branding.websiteDescription}
                  </span>
                )}
              </span>
            </button>

            <button
              type="button"
              data-testid="header-lesson-prep-link"
              onClick={() => handleNavClick('create')}
              style={{
                color:
                  currentPage === 'create' || currentPage === 'saved'
                    ? 'var(--app-primary)'
                    : 'var(--app-header-text)'
              }}
              className={`bg-transparent border-0 p-0 shadow-none text-[11px] sm:text-sm font-semibold leading-tight whitespace-nowrap shrink-0 cursor-pointer hover:underline underline-offset-4 focus-visible:outline-none ${
                currentPage === 'create' || currentPage === 'saved'
                  ? 'underline underline-offset-4'
                  : ''
              }`}
            >
              Lesson Preparation
            </button>
          </div>

          {/* Right: Notification Bell */}
          <div className="flex items-center justify-end shrink-0 min-w-[44px] sm:min-w-[40px]">
            <NotificationBell onSelectAnnouncement={onSelectAnnouncement} />
          </div>
        </div>

        {/* TIER 2: NEWSPAPER CATEGORY NAVIGATION BAR (DYNAMICALLY LOADED FROM FIRESTORE) */}
        <div
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' } as React.CSSProperties}
          className="flex items-center min-h-[48px] py-1.5 overflow-x-auto overflow-y-hidden touch-pan-x header-nav-scroll"
        >
          <nav aria-label="News categories" className="flex items-center gap-2 sm:gap-2.5 min-w-max">
            <button
              type="button"
              onClick={() => handleCategoryClick('All Categories')}
              style={resolveCategoryNavItemStyle(
                'All Categories',
                categoryNav,
                isNewsFeedPage && selectedCategory === 'All Categories'
              )}
              className="px-2.5 sm:px-3 py-1.5 rounded-lg border-b-2 transition-all cursor-pointer inline-flex items-center whitespace-nowrap shrink-0"
            >
              {allNewsLabel}
            </button>

            {resolvedCategories.map((category) => {
              const isCurrent = isNewsFeedPage && selectedCategory === category.name;
              return (
                <button
                  key={category.id || category.name}
                  type="button"
                  onClick={() => handleCategoryClick(category.name)}
                  style={resolveCategoryNavItemStyle(category.name, categoryNav, isCurrent)}
                  className="px-2.5 sm:px-3 py-1.5 rounded-lg border-b-2 transition-all cursor-pointer inline-flex items-center whitespace-nowrap shrink-0"
                >
                  {category.name}
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </header>
  );
};

