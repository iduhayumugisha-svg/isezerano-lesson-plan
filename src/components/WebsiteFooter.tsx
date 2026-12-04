import React from 'react';
import {
  ShieldCheck,
  FileText,
  Newspaper,
  Globe
} from 'lucide-react';
import { WebsitePage } from './WebsiteHeader';
import { useLanguage } from '../i18n/LanguageContext';
import { useWebsiteDesign } from '../context/WebsiteDesignContext';
import {
  resolveAllNewsLabel,
  resolveFooterDisplayCopy,
  scrollMainContentToTop
} from '../utils/websiteDesignUtils';
import { trackWhatsAppClick } from '../services/analyticsService';
import { WhatsAppContactSettings } from '../types/websiteDesign';
import { buildWhatsAppChatUrl, formatWhatsAppDisplayNumber } from '../utils/whatsappUtils';

interface WebsiteFooterProps {
  onNavigate: (page: WebsitePage) => void;
}

const isLegacyAboutFooterItem = (item: { id?: string; path?: string; label?: string }): boolean => {
  const id = (item.id || '').trim().toLowerCase();
  const path = (item.path || '').trim().toLowerCase();
  const label = (item.label || '').trim();
  if (id === 'nav-about' || path === 'about') return true;
  if (/ibyerekeye|gs\s*gitumba|^about(\s+us)?$/i.test(label)) return true;
  return false;
};

export const WebsiteFooter: React.FC<WebsiteFooterProps> = ({ onNavigate }) => {
  const { t } = useLanguage();
  const { logoUrl, logoSettings, typography, branding, navigationMenus, footerSettings } = useWebsiteDesign();
  const allNewsLabel = resolveAllNewsLabel(branding);
  const footerCopy = resolveFooterDisplayCopy({
    footerSettings,
    branding,
    translations: t
  });

  const handleLink = (page: WebsitePage) => {
    onNavigate(page);
    scrollMainContentToTop('auto');
  };

  // Dynamic footer links filtered to valid news-only routes or external URLs (never rendering About/Ibyerekeye)
  const validInternalPages = new Set<string>(['home', 'blog', 'contact', 'privacy', 'terms', 'admin']);
  const footerNavItems = (navigationMenus || [])
    .filter((item) => {
      if (!item.enabled || (item.location !== 'footer' && item.location !== 'both')) return false;
      if (isLegacyAboutFooterItem(item)) return false;
      const isExternal = item.isExternal || item.path.startsWith('http://') || item.path.startsWith('https://');
      return isExternal || validInternalPages.has(item.path);
    })
    .sort((a, b) => a.order - b.order);

  return (
    <footer
      className="no-print border-t pt-12 pb-8 mt-auto transition-colors"
      style={{
        backgroundColor: 'var(--app-footer-bg)',
        borderColor: 'var(--app-border-color)',
        color: 'var(--app-footer-body-text)'
      }}
    >
      <div className="isezerano-container-footer max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Main 4-Column Responsive Grid */}
        <div
          className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8 pb-10 border-b"
          style={{ borderColor: 'rgba(255, 255, 255, 0.12)' }}
        >

          {/* Column 1: Brand & Editorial Identity */}
          <div className="sm:col-span-2 space-y-4">
            <div
              onClick={() => handleLink('home')}
              className="cursor-pointer group inline-flex items-center gap-3"
            >
              {logoSettings?.showInFooter !== false && logoUrl && (
                <div
                  className={`shrink-0 overflow-hidden bg-white/10 border border-white/15 flex items-center justify-center ${logoSettings?.borderRadius || 'rounded-xl'}`}
                  style={{
                    height: `${Math.min(Math.max(logoSettings?.displayHeight || 40, 28), 52)}px`,
                    width: `${Math.min(Math.max(logoSettings?.displayHeight || 40, 28), 52)}px`
                  }}
                >
                  <img
                    src={logoUrl}
                    alt={logoSettings?.altText || branding?.platformTitle || 'Website Logo'}
                    loading="lazy"
                    decoding="async"
                    className={`w-full h-full ${logoSettings?.displayFit === 'contain' ? 'object-contain p-0.5' : 'object-cover'}`}
                    referrerPolicy="no-referrer"
                  />
                </div>
              )}

              {branding?.showWebsiteName !== false && (
                <div className="flex flex-col justify-center">
                  <span
                    className="font-extrabold tracking-tight leading-tight"
                    style={{
                      fontFamily:
                        typography?.websiteNameFontFamily ||
                        "'Times New Roman', Times, Baskerville, Georgia, serif",
                      fontSize: `clamp(16px, 4vw, ${Math.max(16, (Number(typography?.websiteNameSize) || 26) - 2)}px)`,
                      color: 'var(--app-footer-heading-text)'
                    }}
                  >
                    {branding?.platformTitle || 'ISEZERANO ONLINE'}
                  </span>
                  {branding?.platformSubtitle && (
                    <span
                      className="font-semibold tracking-wider uppercase mt-0.5 text-xs"
                      style={{ color: 'var(--app-footer-link-color)' }}
                    >
                      {branding.platformSubtitle}
                    </span>
                  )}
                </div>
              )}
            </div>

            {branding?.showWebsiteDescription !== false && (
              <p
                className="text-xs sm:text-sm leading-relaxed max-w-md"
                style={{ color: 'var(--app-footer-body-text)' }}
              >
                {footerCopy.introDescription}
              </p>
            )}

            <div className="space-y-1.5 pt-1 text-xs" style={{ color: 'var(--app-footer-body-text)' }}>
              <div className="flex items-center space-x-2">
                <Globe className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--app-footer-link-color)' }} />
                <span>{footerCopy.portalNotice}</span>
              </div>
              {footerCopy.additionalNotice && (
                <p
                  data-testid="footer-additional-notice"
                  className="leading-relaxed"
                  style={{ color: 'var(--app-footer-body-text)' }}
                >
                  {footerCopy.additionalNotice}
                </p>
              )}
              <div className="flex items-center space-x-2">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--app-footer-link-color)' }} />
                <button
                  type="button"
                  onClick={() => handleLink('admin')}
                  className="hover:opacity-90 transition-opacity underline cursor-pointer"
                  style={{ color: 'var(--app-footer-link-color)' }}
                >
                  {footerCopy.adminLinkLabel}
                </button>
              </div>
            </div>
          </div>

          {/* Column 2: Newsroom Navigation (Configurable) */}
          <div className="space-y-3">
            <h3
              className="text-xs font-bold uppercase tracking-wider flex items-center space-x-1.5"
              style={{ color: 'var(--app-footer-heading-text)' }}
            >
              <Newspaper className="w-3.5 h-3.5" style={{ color: 'var(--app-footer-link-color)' }} />
              <span>{footerCopy.sectionsHeading}</span>
            </h3>
            <ul className="space-y-2 text-xs sm:text-sm">
              {footerNavItems.map((item) => {
                const isExternal = item.isExternal || item.path.startsWith('http://') || item.path.startsWith('https://');

                if (isExternal) {
                  return (
                    <li key={item.id}>
                      <a
                        href={item.path}
                        target={item.openInNewTab ? '_blank' : '_self'}
                        rel="noopener noreferrer"
                        className="hover:opacity-85 transition-opacity inline-flex items-center space-x-1.5"
                        style={{ color: 'var(--app-footer-body-text)' }}
                      >
                        <span>{item.label}</span>
                        {item.badge && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-teal-500/20 text-teal-300 font-extrabold">
                            {item.badge}
                          </span>
                        )}
                      </a>
                    </li>
                  );
                }

                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleLink(item.path as WebsitePage)}
                      className="hover:opacity-85 transition-opacity cursor-pointer inline-flex items-center space-x-1.5 text-left"
                      style={{ color: 'var(--app-footer-body-text)' }}
                    >
                      <span>{item.id === 'nav-blog' && item.label === 'All News' ? allNewsLabel : item.label}</span>
                      {item.badge && (
                        <span className={`text-[10px] px-1.5 py-0.2 rounded font-extrabold ${
                          item.badgeColor === 'amber'
                            ? 'bg-amber-400/20 text-amber-300'
                            : 'bg-teal-400/20 text-teal-300'
                        }`}>
                          {item.badge}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Column 3: Contact & Legal Pages */}
          <div className="space-y-3">
            <h3
              className="text-xs font-bold uppercase tracking-wider flex items-center space-x-1.5"
              style={{ color: 'var(--app-footer-heading-text)' }}
            >
              <FileText className="w-3.5 h-3.5" style={{ color: 'var(--app-footer-link-color)' }} />
              <span>{footerCopy.legalHeading}</span>
            </h3>
            <ul className="space-y-2.5 text-xs sm:text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => handleLink('contact')}
                  className="group flex items-center space-x-2 hover:opacity-90 transition-opacity cursor-pointer"
                  style={{ color: 'var(--app-footer-heading-text)' }}
                >
                  <span className="w-1.5 h-1.5 rounded-full group-hover:scale-125 transition-transform" style={{ backgroundColor: 'var(--app-footer-link-color)' }} />
                  <span className="font-semibold group-hover:underline">{footerCopy.contactLinkLabel || 'Contact Us'}</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleLink('privacy')}
                  className="group flex items-center space-x-2 hover:opacity-90 transition-opacity cursor-pointer"
                  style={{ color: 'var(--app-footer-heading-text)' }}
                >
                  <span className="w-1.5 h-1.5 rounded-full group-hover:scale-125 transition-transform" style={{ backgroundColor: 'var(--app-footer-link-color)' }} />
                  <span className="font-semibold group-hover:underline">{footerCopy.privacyLinkLabel || 'Privacy Policy'}</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleLink('terms')}
                  className="group flex items-center space-x-2 hover:opacity-90 transition-opacity cursor-pointer"
                  style={{ color: 'var(--app-footer-heading-text)' }}
                >
                  <span className="w-1.5 h-1.5 rounded-full group-hover:scale-125 transition-transform" style={{ backgroundColor: 'var(--app-footer-link-color)' }} />
                  <span className="font-semibold group-hover:underline">{footerCopy.termsLinkLabel || 'Terms & Conditions'}</span>
                </button>
              </li>
            </ul>
          </div>

        </div>

        {/* Bottom Bar: Links & Copyright */}
        <div
          className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs"
          style={{ color: 'var(--app-footer-body-text)' }}
        >
          <div>
            <span>{footerCopy.copyrightText}</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 text-xs">
            <button
              type="button"
              onClick={() => handleLink('contact')}
              className="hover:opacity-90 font-medium transition-opacity cursor-pointer"
              style={{ color: 'var(--app-footer-heading-text)' }}
            >
              {footerCopy.contactLinkLabel || 'Contact Us'}
            </button>
            <span className="opacity-50">•</span>
            <button
              type="button"
              onClick={() => handleLink('privacy')}
              className="hover:opacity-90 font-medium transition-opacity cursor-pointer"
              style={{ color: 'var(--app-footer-heading-text)' }}
            >
              {footerCopy.privacyLinkLabel || 'Privacy Policy'}
            </button>
            <span className="opacity-50">•</span>
            <button
              type="button"
              onClick={() => handleLink('terms')}
              className="hover:opacity-90 font-medium transition-opacity cursor-pointer"
              style={{ color: 'var(--app-footer-heading-text)' }}
            >
              {footerCopy.termsLinkLabel || 'Terms & Conditions'}
            </button>
          </div>
        </div>

      </div>
    </footer>
  );
};

// ==================== WHATSAPP FLOATING / INLINE CONTACT BUTTON ====================
interface WhatsAppFloatingButtonProps {
  currentPage?: string;
}

interface WhatsAppButtonViewProps {
  settings: WhatsAppContactSettings;
  onButtonClick?: () => void;
  previewMode?: boolean;
}

const WHATSAPP_SIZE_CLASSES: Record<
  WhatsAppContactSettings['size'],
  { container: string; icon: string; text: string }
> = {
  small: {
    container: 'px-3 py-2 gap-2',
    icon: 'w-4 h-4 sm:w-4 sm:h-4',
    text: 'text-xs font-semibold'
  },
  medium: {
    container: 'px-4 py-2.5 sm:px-4 sm:py-3 gap-2.5',
    icon: 'w-5 h-5 sm:w-5 sm:h-5',
    text: 'text-xs sm:text-sm font-bold'
  },
  large: {
    container: 'px-5 py-3 sm:px-6 sm:py-3.5 gap-3',
    icon: 'w-6 h-6 sm:w-6 sm:h-6',
    text: 'text-sm sm:text-base font-bold'
  }
};

export const WhatsAppIconSvg: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    className={`fill-current shrink-0 ${className}`}
    viewBox="0 0 24 24"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.746.953 3.71 1.456 5.711 1.457h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
  </svg>
);

export const WhatsAppButtonView: React.FC<WhatsAppButtonViewProps> = ({
  settings,
  onButtonClick,
  previewMode = false
}) => {
  const whatsappUrl = buildWhatsAppChatUrl(settings.phoneNumber, settings.defaultMessage);
  const displayNumber = formatWhatsAppDisplayNumber(settings.phoneNumber);
  const sizeSpec = WHATSAPP_SIZE_CLASSES[settings.size] || WHATSAPP_SIZE_CLASSES.medium;
  const shapeClass = settings.shape === 'rounded' ? 'rounded-xl' : 'rounded-full';
  const labelText = (settings.buttonText || '').trim() || 'Twandikire kuri WhatsApp';

  if (!whatsappUrl && !previewMode) {
    return null;
  }

  const buttonLink = (
    <a
      href={whatsappUrl || '#'}
      target={whatsappUrl ? '_blank' : undefined}
      rel={whatsappUrl ? 'noopener noreferrer' : undefined}
      onClick={(e) => {
        if (!whatsappUrl) {
          e.preventDefault();
          return;
        }
        onButtonClick?.();
      }}
      aria-label={`${labelText} - ${displayNumber}`}
      title={`${labelText} (${displayNumber})`}
      style={{
        backgroundColor: settings.backgroundColor,
        color: settings.textColor
      }}
      className={`inline-flex items-center justify-center ${sizeSpec.container} ${shapeClass} shadow-lg hover:shadow-xl hover:brightness-95 active:scale-[0.98] transition-all duration-200 max-w-[calc(100vw-2rem)] sm:max-w-xs border border-black/10 focus:outline-hidden focus:ring-2 focus:ring-offset-2 focus:ring-slate-900/40 select-none`}
    >
      {settings.showIcon && <WhatsAppIconSvg className={sizeSpec.icon} />}
      <span className={`${sizeSpec.text} leading-tight truncate`}>{labelText}</span>
    </a>
  );

  if (settings.displayMode === 'normal') {
    const alignClass = settings.position === 'bottom-left' ? 'justify-start' : 'justify-end';
    if (previewMode) {
      return (
        <div className={`w-full flex ${alignClass} px-4 py-3 border-t border-slate-200 bg-white/95`}>
          {buttonLink}
        </div>
      );
    }

    return (
      <section
        aria-label={labelText}
        className="isezerano-container-main w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 print:hidden"
      >
        <div className={`flex ${alignClass}`}>{buttonLink}</div>
      </section>
    );
  }

  const positionClasses =
    settings.position === 'bottom-left'
      ? previewMode
        ? 'bottom-4 left-4'
        : 'bottom-4 left-4 sm:bottom-6 sm:left-6'
      : previewMode
        ? 'bottom-4 right-4'
        : 'bottom-4 right-4 sm:bottom-6 sm:right-6';

  return (
    <aside
      aria-label={labelText}
      className={`${previewMode ? 'absolute' : 'fixed'} ${positionClasses} z-40 print:hidden pointer-events-auto`}
    >
      {buttonLink}
    </aside>
  );
};

export const WhatsAppFloatingButton: React.FC<WhatsAppFloatingButtonProps> = ({
  currentPage = 'home'
}) => {
  const { whatsappContact } = useWebsiteDesign();

  if (!whatsappContact || !whatsappContact.enabled) {
    return null;
  }

  const whatsappUrl = buildWhatsAppChatUrl(whatsappContact.phoneNumber, whatsappContact.defaultMessage);
  if (!whatsappUrl) {
    return null;
  }

  const handleClick = () => {
    trackWhatsAppClick(
      currentPage,
      whatsappContact.phoneNumber,
      whatsappContact.displayMode === 'normal' ? 'inline_button' : 'floating_button'
    );
  };

  return <WhatsAppButtonView settings={whatsappContact} onButtonClick={handleClick} />;
};
