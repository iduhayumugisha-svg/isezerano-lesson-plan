import React, { useEffect, useState } from 'react';
import { ArrowRight, ExternalLink, MessageCircle, Newspaper, Tag } from 'lucide-react';
import {
  DynamicPageColumn,
  LayoutBuilderPageId,
  PageColumnRow
} from '../types/platform';
import { BlogCategory, BlogPost } from '../types/platform';
import { useWebsiteDesign } from '../context/WebsiteDesignContext';
import { WebsitePage } from './WebsiteHeader';
import {
  normalizePageColumnLayoutConfig,
  sanitizeSafeColumnUrl
} from '../utils/layoutBuilderUtils';
import { buildWhatsAppChatUrl, formatWhatsAppDisplayNumber } from '../utils/authorAndViewUtils';
import { WhatsAppIconSvg } from './WebsiteFooter';
import { AuthorAvatarBadge } from './ArticleShareButton';
import { ArticleViewCount } from './ArticleShareButton';

interface DynamicPageColumnsProps {
  pageId: LayoutBuilderPageId;
  placement: 'top' | 'bottom';
  onNavigate?: (page: WebsitePage) => void;
  onOpenArticle?: (post: BlogPost) => void;
  posts?: BlogPost[];
  categories?: BlogCategory[];
  previewRows?: PageColumnRow[];
  previewViewport?: 'desktop' | 'tablet' | 'mobile';
  className?: string;
}

const INTERNAL_PAGES = new Set<string>([
  'home',
  'blog',
  'about',
  'contact',
  'privacy',
  'terms',
  'admin'
]);

const isInternalRoute = (url: string): boolean => INTERNAL_PAGES.has(url.trim().toLowerCase());

export const DynamicPageColumns: React.FC<DynamicPageColumnsProps> = ({
  pageId,
  placement,
  onNavigate,
  onOpenArticle,
  posts: propPosts,
  categories: propCategories,
  previewRows,
  previewViewport,
  className = ''
}) => {
  const { pageColumnLayouts, branding, whatsappContact, authorProfiles } = useWebsiteDesign();

  const sourceRows = previewRows
    ? previewRows
    : normalizePageColumnLayoutConfig(pageId, pageColumnLayouts?.[pageId]).rows;

  const activeRows = sourceRows.filter(
    (row) => row.enabled && row.placement === placement && Array.isArray(row.columns) && row.columns.length > 0
  );

  const needsLatestNews = activeRows.some((row) =>
    row.columns.some((col) => col.widgetType === 'latest_news')
  );
  const needsCategories = activeRows.some((row) =>
    row.columns.some((col) => col.widgetType === 'category_links')
  );

  const [lazyPosts, setLazyPosts] = useState<BlogPost[]>([]);
  const [lazyCategories, setLazyCategories] = useState<BlogCategory[]>([]);

  useEffect(() => {
    let active = true;
    if (needsLatestNews && (!propPosts || propPosts.length === 0)) {
      import('../services/blogService')
        .then(({ fetchPublishedPostsSummaryViaRest, getBlogPosts }) =>
          fetchPublishedPostsSummaryViaRest().then((restPosts) =>
            restPosts && restPosts.length > 0 ? restPosts : getBlogPosts(false)
          )
        )
        .then((loaded) => {
          if (active && Array.isArray(loaded)) {
            setLazyPosts(loaded.slice(0, 4));
          }
        })
        .catch(() => {
          // non-fatal
        });
    }
    return () => {
      active = false;
    };
  }, [needsLatestNews, propPosts]);

  useEffect(() => {
    let active = true;
    if (needsCategories && (!propCategories || propCategories.length === 0)) {
      import('../services/blogService')
        .then(({ getBlogCategories }) => getBlogCategories())
        .then((cats) => {
          if (active && Array.isArray(cats)) {
            setLazyCategories(cats.slice(0, 6));
          }
        })
        .catch(() => {
          // non-fatal
        });
    }
    return () => {
      active = false;
    };
  }, [needsCategories, propCategories]);

  if (activeRows.length === 0) {
    return null;
  }

  const effectivePosts = (propPosts && propPosts.length > 0 ? propPosts : lazyPosts).slice(0, 4);
  const effectiveCategories = (
    propCategories && propCategories.length > 0 ? propCategories : lazyCategories
  ).slice(0, 6);

  const handleLinkNavigation = (rawUrl: string) => {
    const clean = sanitizeSafeColumnUrl(rawUrl, false);
    if (!clean) return;
    if (isInternalRoute(clean)) {
      onNavigate?.(clean as WebsitePage);
      return;
    }
    if (clean.startsWith('#')) {
      const el = document.querySelector(clean);
      el?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (typeof window !== 'undefined') {
      window.location.assign(clean);
    }
  };

  const renderColumnAction = (
    label: string,
    rawUrl: string,
    isButton: boolean,
    buttonStyle: DynamicPageColumn['buttonStyle'],
    align: DynamicPageColumn['alignment']
  ) => {
    const text = label.trim();
    const safeUrl = sanitizeSafeColumnUrl(rawUrl, false);
    if (!text) return null;

    const justifyClass =
      align === 'center' ? 'justify-center' : align === 'right' ? 'justify-end' : 'justify-start';
    const isInternal = safeUrl ? isInternalRoute(safeUrl) : false;

    if (isButton) {
      const btnStyleObj: React.CSSProperties =
        buttonStyle === 'secondary'
          ? {
              backgroundColor: 'var(--app-secondary-btn-bg)',
              color: 'var(--app-secondary-btn-text)',
              borderColor: 'var(--app-secondary-btn-bg)',
              borderRadius: 'var(--app-radius-btn)'
            }
          : buttonStyle === 'outline'
            ? {
                backgroundColor: 'transparent',
                color: 'var(--app-primary)',
                borderColor: 'var(--app-primary)',
                borderRadius: 'var(--app-radius-btn)'
              }
            : {
                backgroundColor: 'var(--app-primary-btn-bg)',
                color: 'var(--app-primary-btn-text)',
                borderColor: 'var(--app-primary-btn-bg)',
                borderRadius: 'var(--app-radius-btn)'
              };

      if (!safeUrl || isInternal) {
        return (
          <div className={`flex ${justifyClass} pt-1`}>
            <button
              type="button"
              onClick={() => safeUrl && handleLinkNavigation(safeUrl)}
              className="inline-flex items-center gap-1.5 px-4 py-2 border text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer"
              style={btnStyleObj}
            >
              <span>{text}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      }

      return (
        <div className={`flex ${justifyClass} pt-1`}>
          <a
            href={safeUrl}
            target={safeUrl.startsWith('http') ? '_blank' : undefined}
            rel={safeUrl.startsWith('http') ? 'noopener noreferrer' : undefined}
            className="inline-flex items-center gap-1.5 px-4 py-2 border text-xs font-bold hover:opacity-90 transition-opacity"
            style={btnStyleObj}
          >
            <span>{text}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      );
    }

    if (!safeUrl || isInternal) {
      return (
        <div className={`flex ${justifyClass}`}>
          <button
            type="button"
            onClick={() => safeUrl && handleLinkNavigation(safeUrl)}
            className="inline-flex items-center gap-1 text-xs font-semibold underline hover:opacity-80 cursor-pointer"
            style={{ color: 'var(--app-link-color)' }}
          >
            <span>{text}</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      );
    }

    return (
      <div className={`flex ${justifyClass}`}>
        <a
          href={safeUrl}
          target={safeUrl.startsWith('http') ? '_blank' : undefined}
          rel={safeUrl.startsWith('http') ? 'noopener noreferrer' : undefined}
          className="inline-flex items-center gap-1 text-xs font-semibold underline hover:opacity-80"
          style={{ color: 'var(--app-link-color)' }}
        >
          <span>{text}</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    );
  };

  const renderWidget = (col: DynamicPageColumn) => {
    switch (col.widgetType) {
      case 'latest_news':
        return (
          <div className="pt-2 space-y-2 text-left border-t" style={{ borderColor: 'var(--app-border-color)' }}>
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--app-primary)' }}>
              <Newspaper className="w-3.5 h-3.5" />
              <span>Latest Stories</span>
            </div>
            {effectivePosts.length === 0 ? (
              <p className="text-xs opacity-75">Latest published articles appear here automatically.</p>
            ) : (
              <ul className="space-y-2.5">
                {effectivePosts.map((post) => (
                  <li key={post.id} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (onOpenArticle) {
                          onOpenArticle(post);
                        } else if (typeof window !== 'undefined') {
                          window.location.assign(`/blog/${encodeURIComponent(post.slug)}`);
                        }
                      }}
                      className="text-xs font-semibold hover:underline text-left line-clamp-2 cursor-pointer"
                      style={{ color: col.textColor || 'var(--app-heading-primary)' }}
                    >
                      {post.title}
                    </button>
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px]">
                      <AuthorAvatarBadge
                        author={post.author}
                        authorProfiles={authorProfiles}
                        size="xs"
                        className="min-w-0 max-w-full"
                        nameColor={col.textColor || 'var(--app-muted-text)'}
                      />
                      <ArticleViewCount
                        views={post.views}
                        size="xs"
                        textColor={col.textColor || 'var(--app-muted-text)'}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );

      case 'category_links':
        return (
          <div className="pt-2 space-y-2 text-left border-t" style={{ borderColor: 'var(--app-border-color)' }}>
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--app-primary)' }}>
              <Tag className="w-3.5 h-3.5" />
              <span>News Sections</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(effectiveCategories.length > 0
                ? effectiveCategories.map((c) => c.name)
                : ['Breaking News', 'Community', 'Features']
              ).map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => onNavigate?.('blog')}
                  className="px-2.5 py-1 border text-xs font-medium hover:opacity-85 cursor-pointer"
                  style={{
                    borderColor: 'var(--app-border-color)',
                    borderRadius: 'var(--app-radius-btn)',
                    color: col.textColor || 'var(--app-body-text)'
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
        );

      case 'editorial_notice':
        return (
          <div
            className="pt-2 border-t text-xs space-y-1"
            style={{ borderColor: 'var(--app-border-color)' }}
          >
            <p className="font-bold" style={{ color: 'var(--app-primary)' }}>
              {branding?.platformTitle || 'ISEZERANO ONLINE'}
            </p>
            <p className="opacity-85 leading-relaxed">
              {branding?.websiteDescription ||
                'Independent digital news, timely reporting, and verified community information.'}
            </p>
          </div>
        );

      case 'contact_summary':
        return (
          <div
            className="pt-2 border-t text-xs space-y-1.5"
            style={{ borderColor: 'var(--app-border-color)' }}
          >
            <p className="font-bold">Newsroom Contact</p>
            <p className="opacity-85">
              Reach our editorial team for inquiries, press releases, or corrections.
            </p>
            <button
              type="button"
              onClick={() => onNavigate?.('contact')}
              className="inline-flex items-center gap-1 text-xs font-bold underline cursor-pointer"
              style={{ color: 'var(--app-link-color)' }}
            >
              <span>Open Contact Page</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        );

      case 'whatsapp_cta': {
        const chatUrl = buildWhatsAppChatUrl(
          whatsappContact?.phoneNumber || '',
          whatsappContact?.defaultMessage || ''
        );
        const displayNum = formatWhatsAppDisplayNumber(whatsappContact?.phoneNumber || '');
        if (!chatUrl) {
          return (
            <div className="pt-2 border-t text-xs opacity-75" style={{ borderColor: 'var(--app-border-color)' }}>
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp CTA</span>
              </span>
            </div>
          );
        }
        return (
          <div className="pt-2 border-t" style={{ borderColor: 'var(--app-border-color)' }}>
            <a
              href={chatUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold border hover:opacity-95 transition-opacity"
              style={{
                backgroundColor: whatsappContact?.backgroundColor || '#16a34a',
                color: whatsappContact?.textColor || '#ffffff',
                borderColor: 'transparent',
                borderRadius: 'var(--app-radius-btn)'
              }}
            >
              <WhatsAppIconSvg className="w-4 h-4" />
              <span>{whatsappContact?.buttonText || `WhatsApp (${displayNum})`}</span>
            </a>
          </div>
        );
      }

      default:
        return null;
    }
  };

  return (
    <section
      data-testid={`dynamic-columns-${pageId}-${placement}`}
      aria-label={`${pageId} ${placement} custom columns`}
      className={`space-y-5 w-full max-w-full ${className}`}
    >
      {activeRows.map((row) => {
        const visibleColumnsInPreview = previewViewport
          ? row.columns.filter((c) => {
              if (previewViewport === 'desktop') return c.visibleDesktop;
              if (previewViewport === 'tablet') return c.visibleTablet;
              return c.visibleMobile;
            })
          : row.columns;

        if (visibleColumnsInPreview.length === 0) return null;

        const gapPx = Math.min(48, Math.max(0, Number(row.gapPx) || 20));
        const desktopCount = Math.max(1, visibleColumnsInPreview.length);
        const alignMap: Record<DynamicPageColumn['alignment'], string> = {
          left: 'text-left',
          center: 'text-center',
          right: 'text-right'
        };

        return (
          <div
            key={row.id}
            data-testid={`dynamic-row-${row.id}`}
            className="isezerano-dynamic-row"
            style={{ gap: `${gapPx}px` }}
          >
            {visibleColumnsInPreview.map((col) => {
              const desktopGapShare =
                desktopCount > 1
                  ? ((gapPx * (desktopCount - 1)) * col.widthPercent) / 100
                  : 0;
              const desktopBasis = `calc(${col.widthPercent}% - ${desktopGapShare.toFixed(2)}px)`;

              const tabletPct = col.tabletWidthPercent >= 100 ? 100 : 50;
              const tabletBasis =
                tabletPct === 100 ? '100%' : `calc(${tabletPct}% - ${(gapPx / 2).toFixed(2)}px)`;

              const mobileBasis = row.stackOnMobile ? '100%' : `${col.mobileWidthPercent || 100}%`;

              const hideClasses = !previewViewport
                ? [
                    !col.visibleDesktop ? 'isezerano-col-hide-desktop' : '',
                    !col.visibleTablet ? 'isezerano-col-hide-tablet' : '',
                    !col.visibleMobile ? 'isezerano-col-hide-mobile' : ''
                  ]
                    .filter(Boolean)
                    .join(' ')
                : '';

              const explicitBasis =
                previewViewport === 'desktop'
                  ? desktopBasis
                  : previewViewport === 'tablet'
                    ? tabletBasis
                    : mobileBasis;

              const safeImageUrl = sanitizeSafeColumnUrl(col.imageUrl, true);

              return (
                <div
                  key={col.id}
                  data-testid={`dynamic-column-${col.id}`}
                  data-stack-mobile={row.stackOnMobile ? 'true' : 'false'}
                  className={`isezerano-dynamic-col flex flex-col space-y-3 ${alignMap[col.alignment]} ${hideClasses}`}
                  style={
                    {
                      '--col-desktop-basis': desktopBasis,
                      '--col-tablet-basis': tabletBasis,
                      '--col-mobile-basis': mobileBasis,
                      ...(previewViewport ? { flex: `0 0 ${explicitBasis}`, width: explicitBasis } : {}),
                      backgroundColor: col.backgroundColor || 'var(--app-card-bg)',
                      color: col.textColor || 'var(--app-body-text)',
                      padding: `${Math.max(0, Math.min(64, col.paddingPx))}px`,
                      borderWidth: `${Math.max(0, Math.min(8, col.borderWidth))}px`,
                      borderStyle: col.borderWidth > 0 ? 'solid' : 'none',
                      borderColor: col.borderColor || 'var(--app-border-color)',
                      borderRadius: `${Math.max(0, Math.min(32, col.borderRadius))}px`
                    } as React.CSSProperties
                  }
                >
                  {safeImageUrl && (
                    <div className="overflow-hidden rounded-lg border border-black/10">
                      <img
                        src={safeImageUrl}
                        alt={col.imageAlt || col.heading || 'Section image'}
                        loading="lazy"
                        className="w-full h-auto max-h-64 object-cover"
                      />
                    </div>
                  )}

                  {col.heading.trim() && (
                    <h3
                      className="font-serif text-base sm:text-lg font-bold leading-snug"
                      style={{ color: col.textColor || 'var(--app-heading-primary)' }}
                    >
                      {col.heading}
                    </h3>
                  )}

                  {col.text.trim() && (
                    <p
                      className="text-xs sm:text-sm leading-relaxed whitespace-pre-line opacity-90"
                      style={{ color: col.textColor || 'var(--app-body-text)' }}
                    >
                      {col.text}
                    </p>
                  )}

                  {renderWidget(col)}

                  {renderColumnAction(
                    col.linkText,
                    col.linkUrl,
                    false,
                    col.buttonStyle,
                    col.alignment
                  )}

                  {renderColumnAction(
                    col.buttonText,
                    col.buttonLink,
                    true,
                    col.buttonStyle,
                    col.alignment
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
    </section>
  );
};
