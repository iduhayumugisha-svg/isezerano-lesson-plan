import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Bookmark,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileSpreadsheet,
  Film,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Info,
  LogOut,
  Mail,
  MapPin,
  Menu,
  Newspaper,
  Phone,
  Play,
  Radio,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Star,
  User,
  X
} from 'lucide-react';
import {
  HeaderDesignerElement,
  HeaderDeviceViewport
} from '../types/platform';
import { BlogCategory } from '../types/platform';
import { PushAnnouncement } from '../types/platform';
import { useLanguage, Language } from '../i18n/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useWebsiteDesign } from '../context/WebsiteDesignContext';
import { NotificationBell } from './NotificationBell';
import {
  resolveAllNewsLabel,
  resolveCategoryNavItemStyle
} from '../utils/appearanceUtils';
import { sanitizeSafeColumnUrl } from '../utils/appearanceUtils';
import {
  isFirestoreVideoUri,
  resolveSafeVideoInputUrl,
  sanitizeClipboardUrl
} from '../utils/headerDesignerUtils';
import {
  getCachedFirestoreVideoUrl,
  resolveFirestoreVideoPlaybackUrl
} from '../services/websiteDesignService';
import { hasValidHeaderVideoSource } from '../utils/headerDesignerUtils';
import type { WebsitePage } from './WebsiteHeader';

interface HeaderVideoPlayerProps {
  element: HeaderDesignerElement;
  viewport: HeaderDeviceViewport;
  isEditorMode: boolean;
  baseBoxStyle: React.CSSProperties;
}

const buildSafeAutoplayEmbedUrl = (
  baseEmbedUrl: string,
  autoplay: boolean,
  muted: boolean,
  loop: boolean,
  showControls: boolean
): string => {
  try {
    const parsed = new URL(baseEmbedUrl);
    if (parsed.hostname === 'www.youtube-nocookie.com' || parsed.hostname === 'www.youtube.com') {
      parsed.searchParams.set('autoplay', autoplay ? '1' : '0');
      parsed.searchParams.set('mute', autoplay || muted ? '1' : '0');
      parsed.searchParams.set('playsinline', '1');
      parsed.searchParams.set('controls', showControls ? '1' : '0');
      parsed.searchParams.set('rel', '0');
      if (loop) {
        const vidId = parsed.pathname.split('/').filter(Boolean).pop();
        parsed.searchParams.set('loop', '1');
        if (vidId) parsed.searchParams.set('playlist', vidId);
      }
      return parsed.toString();
    }
    if (parsed.hostname === 'player.vimeo.com') {
      parsed.searchParams.set('autoplay', autoplay ? '1' : '0');
      parsed.searchParams.set('muted', autoplay || muted ? '1' : '0');
      parsed.searchParams.set('loop', loop ? '1' : '0');
      parsed.searchParams.set('playsinline', '1');
      parsed.searchParams.set('background', !showControls && autoplay ? '1' : '0');
      return parsed.toString();
    }
    return baseEmbedUrl;
  } catch {
    return baseEmbedUrl;
  }
};

const HeaderVideoPlayer: React.FC<HeaderVideoPlayerProps> = ({
  element,
  viewport,
  isEditorMode,
  baseBoxStyle
}) => {
  const { props } = element;
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const shouldAutoplay = props.autoplay !== false;
  const shouldMute = shouldAutoplay ? true : props.muted !== false;
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [videoError, setVideoError] = useState(false);

  const rawVideoUrl = (props.videoUrl || '').trim();
  const isFirestoreAsset = isFirestoreVideoUri(rawVideoUrl);
  const cachedFirestoreSrc = isFirestoreAsset ? getCachedFirestoreVideoUrl(rawVideoUrl) || '' : '';
  const [resolvedFirestoreSrc, setResolvedFirestoreSrc] = useState<string>(cachedFirestoreSrc);

  const resolvedSource = resolveSafeVideoInputUrl(rawVideoUrl);
  const isBlobPreview = isEditorMode && rawVideoUrl.startsWith('blob:');
  const safeDirectVideoUrl = isBlobPreview
    ? rawVideoUrl
    : isFirestoreAsset
    ? cachedFirestoreSrc || resolvedFirestoreSrc
    : resolvedSource.valid && resolvedSource.sourceType === 'direct'
    ? resolvedSource.videoUrl || ''
    : '';
  const safeEmbedBaseUrl =
    props.videoEmbedUrl && (props.videoSourceType === 'embed' || resolvedSource.sourceType === 'embed')
      ? sanitizeClipboardUrl(props.videoEmbedUrl, false)
      : resolvedSource.valid && resolvedSource.sourceType === 'embed'
      ? resolvedSource.videoEmbedUrl || ''
      : '';

  const effectiveSourceType = safeEmbedBaseUrl ? 'embed' : 'direct';

  const rawPoster = (props.posterUrl || '').trim();
  const safePosterUrl =
    isEditorMode && rawPoster.startsWith('blob:')
      ? rawPoster
      : sanitizeClipboardUrl(rawPoster, true) || sanitizeSafeColumnUrl(rawPoster, true);

  useEffect(() => {
    setVideoError(false);
    setAutoplayBlocked(false);
  }, [rawVideoUrl, safeEmbedBaseUrl]);

  useEffect(() => {
    if (!isFirestoreAsset) {
      setResolvedFirestoreSrc('');
      return;
    }

    const cached = getCachedFirestoreVideoUrl(rawVideoUrl);
    if (cached) {
      setResolvedFirestoreSrc(cached);
      return;
    }

    let active = true;
    resolveFirestoreVideoPlaybackUrl(rawVideoUrl, props.videoMimeType)
      .then((blobUrl) => {
        if (!active) return;
        setResolvedFirestoreSrc(blobUrl);
      })
      .catch(() => {
        if (!active) return;
        setResolvedFirestoreSrc('');
        setVideoError(true);
      });

    return () => {
      active = false;
    };
  }, [isFirestoreAsset, rawVideoUrl, props.videoMimeType]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.defaultMuted = shouldMute;
      videoRef.current.muted = shouldMute;
    }
  }, [shouldMute]);

  const attemptMutedAutoplay = (videoEl: HTMLVideoElement | null) => {
    if (!videoEl || !shouldAutoplay) return;
    videoEl.defaultMuted = true;
    videoEl.muted = true;
    const playPromise = videoEl.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          setAutoplayBlocked(false);
          setIsPlaying(true);
        })
        .catch(() => {
          setAutoplayBlocked(true);
          setIsPlaying(false);
        });
    }
  };

  // Trigger muted autoplay reliably on mount / source update
  useEffect(() => {
    if (effectiveSourceType !== 'direct' || !safeDirectVideoUrl) return;
    const videoEl = videoRef.current;
    if (!videoEl) return;

    if (!shouldAutoplay) {
      videoEl.pause();
      setIsPlaying(false);
      return;
    }

    attemptMutedAutoplay(videoEl);
  }, [effectiveSourceType, safeDirectVideoUrl, shouldAutoplay]);

  // Pause offscreen videos cleanly via IntersectionObserver on public site to save bandwidth/CPU
  useEffect(() => {
    if (isEditorMode || effectiveSourceType !== 'direct' || !safeDirectVideoUrl) return;
    if (props.pauseWhenOffscreen === false) return;
    if (typeof IntersectionObserver === 'undefined') return;
    const node = containerRef.current;
    const videoEl = videoRef.current;
    if (!node || !videoEl) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (!entry.isIntersecting || entry.intersectionRatio < 0.15) {
          if (!videoEl.paused) {
            videoEl.pause();
          }
        } else if (shouldAutoplay && videoEl.paused && !autoplayBlocked) {
          videoEl.play().catch(() => {});
        }
      },
      { threshold: [0, 0.25, 0.75] }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [isEditorMode, effectiveSourceType, safeDirectVideoUrl, props.pauseWhenOffscreen, shouldAutoplay, autoplayBlocked]);

  const handleManualPlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const videoEl = videoRef.current;
    if (!videoEl) return;
    videoEl
      .play()
      .then(() => {
        setAutoplayBlocked(false);
        setIsPlaying(true);
      })
      .catch(() => {
        videoEl.muted = true;
        videoEl.play().catch(() => {});
      });
  };

  if (effectiveSourceType === 'embed' && safeEmbedBaseUrl) {
    const embedSrc = buildSafeAutoplayEmbedUrl(
      safeEmbedBaseUrl,
      shouldAutoplay,
      shouldMute,
      props.loop !== false,
      false
    );
    return (
      <div
        ref={containerRef}
        style={baseBoxStyle}
        data-testid={`header-video-element-${element.id}`}
        className="w-full h-full relative overflow-hidden bg-slate-950"
      >
        <iframe
          src={embedSrc}
          title={props.imageAlt || element.name || 'Header Video'}
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen={false}
          referrerPolicy="strict-origin-when-cross-origin"
          loading={viewport === 'mobile' ? 'lazy' : 'eager'}
          className={`w-full h-full border-0 ${isEditorMode ? 'pointer-events-none' : ''}`}
        />
      </div>
    );
  }

  if (isFirestoreAsset && !safeDirectVideoUrl && !videoError) {
    return (
      <div
        ref={containerRef}
        style={safePosterUrl ? baseBoxStyle : { ...baseBoxStyle, backgroundColor: 'transparent' }}
        data-testid={`header-video-loading-${element.id}`}
        className={`w-full h-full relative overflow-hidden flex items-center justify-center ${
          safePosterUrl ? 'bg-slate-950/90' : 'bg-transparent'
        }`}
      >
        {safePosterUrl ? (
          <img
            src={safePosterUrl}
            alt={props.imageAlt || element.name || 'Header video preview'}
            className={`w-full h-full ${props.videoFit === 'contain' ? 'object-contain' : 'object-cover'}`}
          />
        ) : null}
      </div>
    );
  }

  if (!safeDirectVideoUrl || videoError) {
    if (!isEditorMode) return null;
    return (
      <div
        style={baseBoxStyle}
        data-testid={`header-video-placeholder-${element.id}`}
        className="w-full h-full flex flex-col items-center justify-center gap-1 px-2 text-center bg-slate-900/90 text-slate-200 pointer-events-none"
      >
        <Film className="w-4 h-4 text-teal-400 shrink-0" />
        <span className="text-[10px] font-semibold leading-tight truncate max-w-full">
          {videoError ? 'Video failed to load' : 'Drop MP4 / Upload Video / URL'}
        </span>
      </div>
    );
  }

  const effectivePreload = props.preloadMode || 'metadata';
  const objectPos = props.objectPosition || 'center';

  return (
    <div
      ref={containerRef}
      style={baseBoxStyle}
      data-testid={`header-video-element-${element.id}`}
      className="w-full h-full relative overflow-hidden bg-slate-950 group"
    >
      <video
        ref={videoRef}
        src={safeDirectVideoUrl}
        poster={safePosterUrl || undefined}
        autoPlay={shouldAutoplay}
        muted={shouldMute}
        loop={props.loop !== false}
        playsInline={props.playsInline !== false}
        controls={false}
        preload={effectivePreload}
        aria-label={props.imageAlt || element.name || 'Header video'}
        onLoadedData={() => {
          if (shouldAutoplay && videoRef.current?.paused) {
            attemptMutedAutoplay(videoRef.current);
          }
        }}
        onPlay={() => {
          setIsPlaying(true);
          setAutoplayBlocked(false);
        }}
        onPause={() => setIsPlaying(false)}
        onError={() => setVideoError(true)}
        style={{ objectPosition: objectPos }}
        className={`w-full h-full ${props.videoFit === 'contain' ? 'object-contain' : 'object-cover'} ${
          isEditorMode ? 'pointer-events-none' : ''
        }`}
      />

      {/* Fallback Play button ONLY when autoplay failed/blocked OR autoplay is disabled */}
      {!isEditorMode && (autoplayBlocked || (!shouldAutoplay && !isPlaying)) && (
        <button
          type="button"
          onClick={handleManualPlay}
          aria-label={`Play ${element.name}`}
          data-testid={`header-video-play-fallback-${element.id}`}
          className="absolute inset-0 flex items-center justify-center bg-slate-950/35 text-white hover:bg-slate-950/45 transition-colors cursor-pointer"
        >
          <span className="w-9 h-9 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow-lg">
            <Play className="w-4 h-4 fill-current ml-0.5" />
          </span>
        </button>
      )}
    </div>
  );
};

const INTERNAL_PAGES = new Set<string>([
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

const ICON_MAP: Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  Newspaper,
  Globe,
  Bell,
  Search,
  Menu,
  Mail,
  Phone,
  Calendar,
  MapPin,
  Shield,
  Star,
  Sparkles,
  Radio,
  Bookmark,
  ExternalLink,
  User
};

export interface HeaderElementRendererProps {
  element: HeaderDesignerElement;
  viewport: HeaderDeviceViewport;
  previewWidthPx?: number;
  isEditorMode?: boolean;
  isInHeaderDesigner?: boolean;
  hasSeparateLogoElement?: boolean;
  childElements?: HeaderDesignerElement[];
  renderChildWrapper?: (child: HeaderDesignerElement) => React.ReactNode;
  currentPage?: string;
  onNavigate?: (page: WebsitePage) => void;
  onSelectAnnouncement?: (announcement: PushAnnouncement) => void;
  newsCategories?: BlogCategory[];
  selectedCategory?: string;
  onSelectCategory?: (category: string) => void;
  searchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
}

export const HeaderElementRenderer: React.FC<HeaderElementRendererProps> = ({
  element,
  viewport,
  previewWidthPx,
  isEditorMode = false,
  isInHeaderDesigner = false,
  hasSeparateLogoElement = false,
  childElements = [],
  renderChildWrapper,
  currentPage = 'home',
  onNavigate,
  onSelectAnnouncement,
  newsCategories = [],
  selectedCategory = 'All Categories',
  onSelectCategory,
  searchQuery = '',
  onSearchQueryChange
}) => {
  const { language, setLanguage, t } = useLanguage();
  const { user, isAdmin, signOutUser } = useAuth();
  const { logoUrl, logoSettings, colors, typography, branding, categoryNav } = useWebsiteDesign();
  const [logoError, setLogoError] = useState(false);
  const [imgError, setImgError] = useState(false);

  // Interactive Hamburger Menu state (active on public site)
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isLangDropdownOpen, setIsLangDropdownOpen] = useState(false);
  const [isStandaloneLangOpen, setIsStandaloneLangOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const standaloneLangRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLogoError(false);
  }, [logoUrl, element.props.imageUrl]);

  useEffect(() => {
    setImgError(false);
  }, [element.props.imageUrl]);

  useEffect(() => {
    if (isEditorMode) return;
    if (!isMenuOpen && !isLangDropdownOpen && !isStandaloneLangOpen) return;

    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (menuRef.current && !menuRef.current.contains(target)) {
        setIsLangDropdownOpen(false);
        setIsMenuOpen(false);
      }
      if (standaloneLangRef.current && !standaloneLangRef.current.contains(target)) {
        setIsStandaloneLangOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMenuOpen(false);
        setIsLangDropdownOpen(false);
        setIsStandaloneLangOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isEditorMode, isMenuOpen, isLangDropdownOpen, isStandaloneLangOpen]);

  const bpLayout = element.layout[viewport];
  const { style, props, type } = element;
  const allNewsLabel = resolveAllNewsLabel(branding);
  const isNewsFeedPage = currentPage === 'home' || currentPage === 'blog';

  const languageOptions: { code: Language; short: string; label: string; flag: string }[] = [
    { code: 'en', short: 'EN', label: 'English', flag: '🇺🇸' },
    { code: 'rw', short: 'RW', label: 'Kinyarwanda', flag: '🇷🇼' },
    { code: 'fr', short: 'FR', label: 'Français', flag: '🇫🇷' }
  ];
  const activeLanguageOption =
    languageOptions.find((opt) => opt.code === language) || languageOptions[0];

  const handleLinkAction = (href?: string, openInNewTab?: boolean) => {
    if (isEditorMode) return;
    const clean = sanitizeSafeColumnUrl(href || '', false);
    if (!clean) return;
    const lowered = clean.toLowerCase();
    if (INTERNAL_PAGES.has(lowered)) {
      if (lowered === 'home') {
        onSelectCategory?.('All Categories');
      }
      onNavigate?.(lowered as WebsitePage);
      return;
    }
    if (clean.startsWith('http://') || clean.startsWith('https://')) {
      if (openInNewTab) {
        window.open(clean, '_blank', 'noopener,noreferrer');
      } else {
        window.location.assign(clean);
      }
      return;
    }
    if (clean.startsWith('/') || clean.startsWith('mailto:') || clean.startsWith('tel:') || clean.startsWith('#')) {
      window.location.assign(clean);
    }
  };

  const effectiveFontSize = bpLayout.fontSizePx ?? style.fontSizePx;
  const effectiveTextAlign = bpLayout.textAlign ?? style.textAlign;
  const effectivePadding = bpLayout.paddingPx ?? style.paddingPx;

  const baseBoxStyle: React.CSSProperties = {
    backgroundColor: style.backgroundColor,
    color: style.textColor,
    fontSize: `${effectiveFontSize}px`,
    fontWeight: Number(style.fontWeight) || 600,
    ...(style.fontFamily ? { fontFamily: style.fontFamily } : {}),
    ...(style.lineHeight ? { lineHeight: style.lineHeight } : {}),
    textAlign: effectiveTextAlign,
    borderWidth: `${style.borderWidthPx}px`,
    borderStyle: style.borderWidthPx > 0 ? 'solid' : 'none',
    borderColor: style.borderColor,
    borderRadius: `${style.borderRadiusPx}px`,
    padding: `${effectivePadding}px`,
    margin: `${style.marginPx}px`,
    opacity: style.opacity,
    ...(style.rotationDeg ? { transform: `rotate(${style.rotationDeg}deg)` } : {}),
    boxShadow:
      style.shadow === 'md'
        ? '0 4px 12px rgba(15, 23, 42, 0.12)'
        : style.shadow === 'sm'
        ? '0 1px 3px rgba(15, 23, 42, 0.08)'
        : undefined
  };

  switch (type) {
    case 'hamburger_menu':
      return (
        <div ref={menuRef} className="relative w-full h-full flex items-center justify-center overflow-visible">
          <button
            type="button"
            disabled={isEditorMode}
            data-testid={!isEditorMode ? 'header-hamburger-button' : undefined}
            onClick={() => {
              if (!isEditorMode) setIsMenuOpen((p) => !p);
            }}
            aria-label="More sections menu"
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
            style={{
              ...baseBoxStyle,
              backgroundColor: isMenuOpen
                ? 'var(--app-primary)'
                : style.backgroundColor && style.backgroundColor !== 'transparent'
                ? style.backgroundColor
                : 'var(--app-card-bg)',
              color: isMenuOpen
                ? 'var(--app-primary-btn-text)'
                : style.textColor || 'var(--app-header-text)'
            }}
            className={`w-full h-full flex items-center justify-center gap-1.5 transition-all ${
              isEditorMode ? 'pointer-events-none' : 'cursor-pointer hover:opacity-90'
            }`}
          >
            <Menu className="w-5 h-5 shrink-0" aria-hidden="true" />
            {isAdmin && (
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            )}
          </button>

          {!isEditorMode && isMenuOpen && (
            <div
              className="absolute left-0 top-full mt-2 w-72 sm:w-80 max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-5.5rem)] overflow-y-auto shadow-2xl border py-2 z-50"
              style={{
                backgroundColor: 'var(--app-card-bg)',
                borderColor: 'var(--app-border-color)',
                color: 'var(--app-body-text)',
                borderRadius: 'var(--app-radius-card)'
              }}
              role="menu"
            >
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
                        <span className="text-[10px] px-1.5 rounded font-extrabold uppercase bg-amber-100 text-amber-900">
                          Admin
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate font-mono">{user.email}</p>
                    </div>
                  </div>
                </div>
              )}

              <div className="px-4 pt-2 pb-1">
                <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--app-muted-text)' }}>
                  Sections &amp; Pages
                </p>
              </div>
              <div className="px-1.5 py-0.5 space-y-0.5">
                {(['home', 'about', 'contact'] as WebsitePage[]).map((pg) => {
                  const IconComp = pg === 'home' ? Newspaper : pg === 'about' ? Info : Mail;
                  const label =
                    pg === 'home'
                      ? `${allNewsLabel} (Front Page)`
                      : pg === 'about'
                      ? t.navAbout || 'About Us'
                      : t.navContact || 'Contact Us';
                  return (
                    <button
                      key={pg}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsMenuOpen(false);
                        if (pg === 'home') onSelectCategory?.('All Categories');
                        onNavigate?.(pg);
                      }}
                      style={
                        currentPage === pg
                          ? { backgroundColor: 'var(--app-primary-soft)', color: 'var(--app-primary)', borderRadius: 'var(--app-radius-btn)' }
                          : { color: 'var(--app-body-text)', borderRadius: 'var(--app-radius-btn)' }
                      }
                      className="w-full flex items-center justify-between px-3.5 py-2 text-xs font-bold text-left cursor-pointer hover:opacity-85"
                    >
                      <span className="flex items-center space-x-3">
                        <IconComp className="w-4 h-4 shrink-0" style={{ color: pg === 'home' ? 'var(--app-primary)' : 'var(--app-muted-text)' }} />
                        <span>{label}</span>
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                    </button>
                  );
                })}
              </div>

              <div className="my-1.5 border-t" style={{ borderColor: 'var(--app-border-color)' }} />
              <div className="px-3.5 py-2 space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--app-muted-text)' }}>
                  Language / Ururimi
                </p>
                <button
                  type="button"
                  data-testid="language-dropdown-trigger"
                  onClick={() => setIsLangDropdownOpen((p) => !p)}
                  aria-haspopup="menu"
                  aria-expanded={isLangDropdownOpen}
                  style={{
                    backgroundColor: 'var(--app-body-bg)',
                    borderColor: 'var(--app-border-color)',
                    color: 'var(--app-body-text)',
                    borderRadius: 'var(--app-radius-btn)'
                  }}
                  className="w-full min-h-[40px] px-3 py-2 border text-left flex items-center justify-between gap-2.5 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <span className="text-[16px] leading-none">{activeLanguageOption.flag}</span>
                    <span className="text-xs font-bold">{activeLanguageOption.label}</span>
                  </span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${isLangDropdownOpen ? 'rotate-180' : ''}`} />
                </button>
                {isLangDropdownOpen && (
                  <div
                    data-testid="language-dropdown-menu"
                    role="menu"
                    aria-label="Language options"
                    className="border shadow-lg overflow-hidden divide-y rounded-lg"
                    style={{ borderColor: 'var(--app-border-color)' }}
                  >
                    {languageOptions.map((opt) => (
                      <button
                        key={opt.code}
                        type="button"
                        role="menuitemradio"
                        aria-checked={language === opt.code}
                        onClick={() => {
                          setLanguage(opt.code);
                          setIsLangDropdownOpen(false);
                        }}
                        className="w-full px-3 py-2 text-xs flex items-center justify-between text-left cursor-pointer hover:opacity-90"
                        style={{
                          backgroundColor: language === opt.code ? 'var(--app-primary-soft)' : 'var(--app-card-bg)',
                          color: language === opt.code ? 'var(--app-primary)' : 'var(--app-body-text)'
                        }}
                      >
                        <span className="flex items-center gap-2">
                          <span>{opt.flag}</span>
                          <span className="font-semibold">{opt.label}</span>
                        </span>
                        {language === opt.code && <Check className="w-4 h-4" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="my-1.5 border-t" style={{ borderColor: 'var(--app-border-color)' }} />
              <div className="px-1.5 py-0.5 space-y-0.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onNavigate?.('admin');
                  }}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-bold text-left cursor-pointer hover:opacity-85"
                >
                  <span className="flex items-center space-x-3">
                    <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: 'var(--app-primary)' }} />
                    <span>{isAdmin ? 'Admin Dashboard' : 'Admin Portal'}</span>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                </button>
                {isAdmin && user && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={async () => {
                      setIsMenuOpen(false);
                      await signOutUser();
                      onNavigate?.('home');
                    }}
                    className="w-full flex items-center space-x-3 px-3.5 py-2 text-xs font-semibold text-rose-600 text-left cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 text-rose-600" />
                    <span>Sign Out</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      );

    case 'logo': {
      const effectiveLogoUrl = sanitizeSafeColumnUrl(props.imageUrl || logoUrl, true);
      return (
        <div
          onClick={() => !isEditorMode && handleLinkAction(props.href || 'home', props.openInNewTab)}
          style={baseBoxStyle}
          className={`w-full h-full flex items-center justify-center overflow-hidden ${
            isEditorMode ? 'pointer-events-none' : 'cursor-pointer'
          }`}
          title={props.imageAlt || branding?.platformTitle || 'Website Logo'}
        >
          {effectiveLogoUrl && !logoError ? (
            <img
              src={effectiveLogoUrl}
              alt={props.imageAlt || logoSettings?.altText || branding?.platformTitle || 'Website Logo'}
              className={`w-full h-full ${props.imageFit === 'contain' ? 'object-contain' : 'object-cover'}`}
              referrerPolicy="no-referrer"
              onError={() => setLogoError(true)}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-teal-50 text-teal-700 font-serif font-extrabold text-sm">
              IO
            </div>
          )}
        </div>
      );
    }

    case 'site_title': {
      const websiteNameFont =
        style.fontFamily ||
        typography?.websiteNameFontFamily ||
        "'Times New Roman', Times, Baskerville, Georgia, serif";
      const rawTitleText = props.text || branding?.platformTitle || 'ISEZERANO NEWS';
      const allowWrap = props.allowWrap !== false || viewport === 'mobile';
      const effectiveVpWidth =
        previewWidthPx ||
        (typeof window !== 'undefined' ? window.innerWidth : viewport === 'mobile' ? 390 : 1200);
      const containerPct = Math.max(20, bpLayout.widthPercent || 65);
      const estimatedBoxWidthPx = Math.max(
        115,
        ((effectiveVpWidth - 20) * containerPct) / 100 - effectivePadding * 2
      );
      const charFactor = Math.max(8, rawTitleText.length * 0.62);
      const adaptiveMobilePx = Math.floor((estimatedBoxWidthPx / charFactor) * 10) / 10;
      const adminMobileMaxPx = bpLayout.fontSizePx ?? 16;
      const computedMobilePx = Math.max(
        10.5,
        bpLayout.fontSizePx !== undefined
          ? Math.min(adminMobileMaxPx, Math.max(12, adaptiveMobilePx + 4))
          : Math.min(18, Math.max(12, adaptiveMobilePx))
      );
      const titleFontCss =
        viewport === 'mobile' ? `${computedMobilePx}px` : `${effectiveFontSize || 24}px`;

      const inlineLogoUrl = sanitizeSafeColumnUrl(logoUrl, true);
      const showInlineLogo =
        props.showLogo !== false &&
        !hasSeparateLogoElement &&
        logoSettings?.showInHeader !== false &&
        Boolean(inlineLogoUrl) &&
        !logoError;

      const justifyHorizontal =
        effectiveTextAlign === 'center'
          ? 'justify-center'
          : effectiveTextAlign === 'right'
          ? 'justify-end'
          : 'justify-start';
      const alignItemsClass =
        effectiveTextAlign === 'center'
          ? 'items-center'
          : effectiveTextAlign === 'right'
          ? 'items-end'
          : 'items-start';

      const showDesc =
        props.showDescription !== false &&
        branding?.showWebsiteDescription !== false &&
        Boolean(branding?.websiteDescription?.trim()) &&
        !(viewport === 'mobile' && bpLayout.heightPx < 54);
      const showSub =
        props.showSubtitle !== false &&
        Boolean(props.subtitle || branding?.platformSubtitle) &&
        !(viewport === 'mobile' && bpLayout.heightPx < 44);

      return (
        <div
          onClick={() => !isEditorMode && handleLinkAction(props.href || 'home')}
          style={{
            ...baseBoxStyle
          }}
          className={`w-full min-h-full flex items-center ${justifyHorizontal} gap-2 select-none ${
            allowWrap ? 'overflow-visible' : 'overflow-hidden'
          } ${isEditorMode ? 'pointer-events-none' : 'cursor-pointer'}`}
        >
          {showInlineLogo && (
            <span
              className={`shrink-0 overflow-hidden bg-white border shadow-2xs flex items-center justify-center ${
                logoSettings?.borderRadius || 'rounded-full'
              }`}
              style={{
                borderColor: 'var(--app-border-color)',
                height: `${Math.min(Math.max(logoSettings?.displayHeight || 32, 24), Math.max(24, bpLayout.heightPx - 6))}px`,
                width: `${Math.min(Math.max(logoSettings?.displayHeight || 32, 24), Math.max(24, bpLayout.heightPx - 6))}px`
              }}
            >
              <img
                src={inlineLogoUrl}
                alt={logoSettings?.altText || branding?.platformTitle || 'Website Logo'}
                className={`w-full h-full ${logoSettings?.displayFit === 'contain' ? 'object-contain p-0.5' : 'object-cover'}`}
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
              />
            </span>
          )}
          <div className={`min-w-0 max-w-full flex flex-col justify-center ${alignItemsClass}`}>
            {branding?.showWebsiteName !== false && (
              <span
                data-testid={`header-site-title-text-${element.id}`}
                className={`font-extrabold tracking-tight block max-w-full ${
                  allowWrap
                    ? 'whitespace-normal break-words leading-[1.1]'
                    : 'leading-tight truncate'
                }`}
                style={{
                  fontFamily: websiteNameFont,
                  fontSize: titleFontCss,
                  fontWeight: Number(style.fontWeight) || 800,
                  color: style.textColor || typography?.websiteNameColor || colors.headerText || '#0f172a',
                  textAlign: effectiveTextAlign
                }}
              >
                {rawTitleText}
              </span>
            )}
            {showSub && (
              <span
                className="font-semibold tracking-wider uppercase leading-none mt-0.5 text-[10px] sm:text-[11px] truncate block max-w-full"
                style={{
                  color: 'var(--app-nav-link-active)',
                  textAlign: effectiveTextAlign
                }}
              >
                {props.subtitle || branding?.platformSubtitle}
              </span>
            )}
            {showDesc && (
              <span
                className="text-[11px] leading-snug truncate block mt-0.5 max-w-full"
                style={{
                  color: 'var(--app-muted-text)',
                  textAlign: effectiveTextAlign
                }}
              >
                {branding?.websiteDescription}
              </span>
            )}
          </div>
        </div>
      );
    }

    case 'category_nav': {
      const wrapOnDesktop = viewport === 'desktop' && bpLayout.heightPx >= 64;
      const navScrollStyle = {
        ...baseBoxStyle,
        scrollbarWidth: 'none',
        msOverflowStyle: 'none'
      } as React.CSSProperties;
      return (
        <div
          style={navScrollStyle}
          className={`w-full h-full flex items-center ${
            wrapOnDesktop
              ? 'overflow-x-hidden overflow-y-auto header-nav-scroll'
              : 'overflow-x-auto overflow-y-hidden touch-pan-x header-nav-scroll'
          } ${isEditorMode ? 'pointer-events-none' : ''}`}
        >
          <nav
            aria-label="News categories"
            className={
              wrapOnDesktop
                ? 'flex flex-wrap items-center gap-x-2 gap-y-1.5 w-full min-w-0'
                : 'flex items-center gap-2 sm:gap-3 min-w-max'
            }
          >
            <button
              type="button"
              disabled={isEditorMode}
              onClick={() => {
                if (isEditorMode) return;
                onSelectCategory?.('All Categories');
                if (currentPage !== 'home') onNavigate?.('home');
              }}
              style={resolveCategoryNavItemStyle(
                'All Categories',
                categoryNav,
                isNewsFeedPage && selectedCategory === 'All Categories'
              )}
              className="px-2.5 sm:px-3 py-1 rounded-lg border-b-2 transition-all cursor-pointer inline-flex items-center whitespace-nowrap shrink-0"
            >
              {allNewsLabel}
            </button>
            {newsCategories.map((category) => {
              const isCurrent = isNewsFeedPage && selectedCategory === category.name;
              return (
                <button
                  key={category.id || category.name}
                  type="button"
                  disabled={isEditorMode}
                  onClick={() => {
                    if (isEditorMode) return;
                    onSelectCategory?.(category.name);
                    if (currentPage !== 'home') onNavigate?.('home');
                  }}
                  style={resolveCategoryNavItemStyle(category.name, categoryNav, isCurrent)}
                  className="px-2.5 sm:px-3 py-1 rounded-lg border-b-2 transition-all cursor-pointer inline-flex items-center whitespace-nowrap shrink-0"
                >
                  {category.name}
                </button>
              );
            })}
          </nav>
        </div>
      );
    }

    case 'notification_bell': {
      const bellJustify =
        effectiveTextAlign === 'left'
          ? 'justify-start'
          : effectiveTextAlign === 'center'
          ? 'justify-center'
          : 'justify-end';
      const customBellStyle: React.CSSProperties = {
        ...(style.backgroundColor && style.backgroundColor !== 'transparent'
          ? { backgroundColor: style.backgroundColor }
          : {}),
        ...(style.textColor ? { color: style.textColor } : {}),
        borderWidth: `${style.borderWidthPx ?? 1}px`,
        borderStyle: (style.borderWidthPx ?? 1) > 0 ? 'solid' : 'none',
        ...(style.borderColor ? { borderColor: style.borderColor } : {}),
        borderRadius: `${style.borderRadiusPx ?? 10}px`,
        ...(effectivePadding ? { padding: `${effectivePadding}px` } : {}),
        ...(baseBoxStyle.boxShadow ? { boxShadow: baseBoxStyle.boxShadow } : {})
      };
      return (
        <div
          style={{
            margin: baseBoxStyle.margin,
            opacity: baseBoxStyle.opacity,
            ...(baseBoxStyle.transform ? { transform: baseBoxStyle.transform } : {})
          }}
          className={`w-full h-full flex items-center ${bellJustify} overflow-visible ${
            isEditorMode ? 'pointer-events-none' : ''
          }`}
        >
          <NotificationBell
            fillContainer
            buttonStyle={customBellStyle}
            onSelectAnnouncement={onSelectAnnouncement}
          />
        </div>
      );
    }

    case 'language_selector':
      return (
        <div ref={standaloneLangRef} className="relative w-full h-full flex items-center">
          <button
            type="button"
            disabled={isEditorMode}
            onClick={() => {
              if (!isEditorMode) setIsStandaloneLangOpen((p) => !p);
            }}
            style={baseBoxStyle}
            className={`w-full h-full flex items-center justify-between gap-1.5 px-2.5 truncate ${
              isEditorMode ? 'pointer-events-none' : 'cursor-pointer hover:opacity-90'
            }`}
          >
            <span className="flex items-center gap-1.5 truncate">
              {props.showLanguageFlags !== false && <span>{activeLanguageOption.flag}</span>}
              <span className="truncate">{activeLanguageOption.short}</span>
            </span>
            <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
          </button>

          {!isEditorMode && isStandaloneLangOpen && (
            <div
              className="absolute right-0 top-full mt-1.5 w-40 border shadow-xl rounded-lg overflow-hidden z-50 divide-y"
              style={{
                backgroundColor: 'var(--app-card-bg)',
                borderColor: 'var(--app-border-color)'
              }}
            >
              {languageOptions.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => {
                    setLanguage(opt.code);
                    setIsStandaloneLangOpen(false);
                  }}
                  className="w-full px-3 py-2 text-xs flex items-center justify-between text-left cursor-pointer hover:opacity-85"
                  style={{
                    color: language === opt.code ? 'var(--app-primary)' : 'var(--app-body-text)',
                    fontWeight: language === opt.code ? 700 : 500
                  }}
                >
                  <span className="flex items-center gap-2">
                    <span>{opt.flag}</span>
                    <span>{opt.label}</span>
                  </span>
                  {language === opt.code && <Check className="w-3.5 h-3.5" />}
                </button>
              ))}
            </div>
          )}
        </div>
      );

    case 'search':
      return (
        <div
          style={baseBoxStyle}
          className={`w-full h-full flex items-center relative ${
            isEditorMode ? 'pointer-events-none' : ''
          }`}
        >
          <Search
            className="w-4 h-4 shrink-0 mr-2 opacity-60"
            style={{ color: style.textColor }}
            aria-hidden="true"
          />
          <input
            type="text"
            readOnly={isEditorMode}
            value={isEditorMode ? '' : searchQuery}
            onChange={(e) => {
              if (isEditorMode) return;
              onSearchQueryChange?.(e.target.value);
              if (currentPage !== 'home') {
                onNavigate?.('home');
              }
            }}
            placeholder={props.placeholderText || 'Search news...'}
            aria-label="Search news from header"
            className="w-full bg-transparent outline-none text-inherit placeholder:opacity-60 min-w-0"
          />
          {!isEditorMode && searchQuery && (
            <button
              type="button"
              onClick={() => onSearchQueryChange?.('')}
              aria-label="Clear header search"
              className="ml-1 opacity-60 hover:opacity-100 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      );

    case 'nav_link':
      return (
        <button
          type="button"
          disabled={isEditorMode}
          onClick={() => handleLinkAction(props.href || 'home', props.openInNewTab)}
          style={baseBoxStyle}
          className={`w-full h-full flex items-center truncate ${
            style.textAlign === 'center'
              ? 'justify-center'
              : style.textAlign === 'right'
              ? 'justify-end'
              : 'justify-start'
          } ${isEditorMode ? 'pointer-events-none' : 'cursor-pointer hover:underline'}`}
        >
          <span className="truncate">{props.text || 'Navigation Link'}</span>
        </button>
      );

    case 'lesson_prep': {
      const isLessonPrepActive = currentPage === 'create' || currentPage === 'saved';
      return (
        <button
          type="button"
          data-testid="header-lesson-prep-link"
          disabled={isEditorMode}
          onClick={() => handleLinkAction(props.href || 'create', props.openInNewTab)}
          style={{
            backgroundColor: 'transparent',
            border: 'none',
            boxShadow: 'none',
            color: isLessonPrepActive ? 'var(--app-primary)' : style.textColor || 'var(--app-header-text)',
            fontSize: `${effectiveFontSize}px`,
            fontWeight: style.fontWeight || '600',
            fontFamily: style.fontFamily || undefined,
            lineHeight: style.lineHeight ?? 1.2,
            textAlign: effectiveTextAlign,
            padding: `${effectivePadding}px`,
            margin: `${style.marginPx ?? 0}px`,
            opacity: style.opacity ?? 1,
            ...(baseBoxStyle.transform ? { transform: baseBoxStyle.transform } : {})
          }}
          className={`w-full h-full flex items-center bg-transparent border-0 shadow-none focus-visible:outline-none ${
            effectiveTextAlign === 'center'
              ? 'justify-center'
              : effectiveTextAlign === 'right'
              ? 'justify-end'
              : 'justify-start'
          } ${
            props.allowWrap !== false ? 'whitespace-normal break-words leading-tight' : 'truncate whitespace-nowrap'
          } ${
            isLessonPrepActive ? 'underline underline-offset-4' : ''
          } ${
            isEditorMode ? 'pointer-events-none' : 'cursor-pointer hover:underline underline-offset-4'
          }`}
        >
          {props.text || 'Lesson Preparation'}
        </button>
      );
    }

    case 'nursery_report_card': {
      const isNurseryActive = currentPage === 'nursery';
      const hasCustomBg = Boolean(style.backgroundColor && style.backgroundColor !== 'transparent');
      return (
        <button
          type="button"
          data-testid="header-nursery-report-card-link"
          disabled={isEditorMode}
          onClick={() => handleLinkAction(props.href || 'nursery', props.openInNewTab)}
          style={{
            ...baseBoxStyle,
            backgroundColor: style.backgroundColor || '#0f766e',
            color: style.textColor || '#ffffff',
            fontSize: `${effectiveFontSize}px`,
            fontWeight: style.fontWeight || '700',
            fontFamily: style.fontFamily || undefined,
            lineHeight: style.lineHeight ?? 1.2,
            textAlign: effectiveTextAlign,
            padding: `${effectivePadding}px`,
            margin: `${style.marginPx ?? 0}px`,
            opacity: style.opacity ?? 1
          }}
          className={`w-full h-full inline-flex items-center gap-1.5 overflow-hidden focus-visible:outline-none transition-opacity ${
            effectiveTextAlign === 'center'
              ? 'justify-center'
              : effectiveTextAlign === 'right'
              ? 'justify-end'
              : 'justify-start'
          } ${
            props.allowWrap !== false ? 'whitespace-normal break-words leading-tight' : 'truncate whitespace-nowrap'
          } ${
            isNurseryActive ? 'ring-2 ring-emerald-400/70' : ''
          } ${
            isEditorMode
              ? 'pointer-events-none'
              : hasCustomBg
              ? 'cursor-pointer hover:opacity-90'
              : 'cursor-pointer hover:underline underline-offset-4'
          }`}
        >
          <GraduationCap className="w-4 h-4 shrink-0" />
          <span className={props.allowWrap !== false ? 'break-words' : 'truncate'}>
            {props.text || 'Nursery Report Card'}
          </span>
        </button>
      );
    }

    case 'import_students': {
      // Always visible inside Visual Header Designer (Editor & Clean Preview); live only on /nursery
      if (!isEditorMode && !isInHeaderDesigner && currentPage !== 'nursery') {
        return null;
      }
      const hasCustomBg = Boolean(style.backgroundColor && style.backgroundColor !== 'transparent');
      return (
        <button
          type="button"
          data-testid="header-import-students-btn"
          disabled={isEditorMode}
          onClick={() => {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('isezerano:open-bulk-import'));
            }
          }}
          style={{
            ...baseBoxStyle,
            backgroundColor: style.backgroundColor || '#0f172a',
            color: style.textColor || '#ffffff',
            fontSize: `${effectiveFontSize}px`,
            fontWeight: style.fontWeight || '700',
            fontFamily: style.fontFamily || undefined,
            lineHeight: style.lineHeight ?? 1.2,
            textAlign: effectiveTextAlign,
            padding: `${effectivePadding}px`,
            margin: `${style.marginPx ?? 0}px`,
            opacity: style.opacity ?? 1
          }}
          className={`w-full h-full inline-flex items-center gap-1.5 overflow-hidden focus-visible:outline-none transition-opacity ${
            effectiveTextAlign === 'center'
              ? 'justify-center'
              : effectiveTextAlign === 'right'
              ? 'justify-end'
              : 'justify-start'
          } ${
            props.allowWrap !== false ? 'whitespace-normal break-words leading-tight' : 'truncate whitespace-nowrap'
          } ${
            isEditorMode
              ? 'pointer-events-none'
              : hasCustomBg
              ? 'cursor-pointer hover:opacity-90'
              : 'cursor-pointer hover:underline underline-offset-4'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4 shrink-0 text-teal-300" />
          <span className={props.allowWrap !== false ? 'break-words' : 'truncate'}>
            {props.text || 'Import Students / Upload Student List'}
          </span>
        </button>
      );
    }

    case 'menu':
      return (
        <nav
          aria-label={element.name}
          style={{
            ...baseBoxStyle,
            scrollbarWidth: 'none',
            msOverflowStyle: 'none'
          } as React.CSSProperties}
          className={`w-full h-full flex items-center gap-3 overflow-x-auto overflow-y-hidden touch-pan-x header-nav-scroll ${
            style.textAlign === 'center'
              ? 'justify-center'
              : style.textAlign === 'right'
              ? 'justify-end'
              : 'justify-start'
          } ${isEditorMode ? 'pointer-events-none' : ''}`}
        >
          {(props.menuLinks || []).map((lnk) => (
            <button
              key={lnk.id}
              type="button"
              disabled={isEditorMode}
              onClick={() => handleLinkAction(lnk.href, lnk.openInNewTab)}
              className="whitespace-nowrap hover:underline cursor-pointer shrink-0"
            >
              {lnk.label}
            </button>
          ))}
        </nav>
      );

    case 'heading':
    case 'text': {
      const Tag = type === 'heading' ? 'h2' : 'span';
      const clickable = Boolean(props.href) && !isEditorMode;
      const runs = Array.isArray(props.formattedRuns) && props.formattedRuns.length > 0 ? props.formattedRuns : null;
      const wrapClass = props.allowWrap !== false ? 'whitespace-pre-wrap break-words leading-tight' : 'truncate leading-tight';

      const renderRuns = () =>
        runs!.map((run, idx) => {
          let node: React.ReactNode = run.text;
          if (run.underline) node = <u>{node}</u>;
          if (run.italic) node = <em>{node}</em>;
          if (run.bold) node = <strong>{node}</strong>;
          if (run.href) {
            const safeRunUrl = sanitizeClipboardUrl(run.href, false);
            if (safeRunUrl) {
              return (
                <a
                  key={idx}
                  href={isEditorMode ? undefined : safeRunUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    if (isEditorMode) e.preventDefault();
                    else e.stopPropagation();
                  }}
                  className="underline hover:opacity-80"
                >
                  {node}
                </a>
              );
            }
          }
          return <React.Fragment key={idx}>{node}</React.Fragment>;
        });

      return (
        <div
          onClick={() => clickable && handleLinkAction(props.href, props.openInNewTab)}
          style={baseBoxStyle}
          className={`w-full h-full flex items-center overflow-hidden ${
            effectiveTextAlign === 'center'
              ? 'justify-center'
              : effectiveTextAlign === 'right'
              ? 'justify-end'
              : 'justify-start'
          } ${clickable ? 'cursor-pointer hover:opacity-85' : isEditorMode ? 'pointer-events-none' : ''}`}
        >
          <Tag
            className={`${wrapClass} w-full`}
            style={{
              fontWeight: Number(style.fontWeight) || 600,
              fontFamily: style.fontFamily || undefined,
              textAlign: effectiveTextAlign
            }}
          >
            {runs ? renderRuns() : props.text || (type === 'heading' ? 'Heading Text' : 'Text Label')}
          </Tag>
        </div>
      );
    }

    case 'button':
      return (
        <button
          type="button"
          disabled={isEditorMode}
          onClick={() => handleLinkAction(props.href || 'contact', props.openInNewTab)}
          style={baseBoxStyle}
          className={`w-full h-full flex items-center justify-center truncate transition-opacity ${
            isEditorMode ? 'pointer-events-none' : 'cursor-pointer hover:opacity-90'
          }`}
        >
          <span className="truncate">{props.text || 'Button'}</span>
        </button>
      );

    case 'video':
      return (
        <HeaderVideoPlayer
          element={element}
          viewport={viewport}
          isEditorMode={isEditorMode}
          baseBoxStyle={baseBoxStyle}
        />
      );

    case 'image': {
      const rawUrl = (props.imageUrl || '').trim();
      const src =
        isEditorMode && rawUrl.startsWith('blob:')
          ? rawUrl
          : sanitizeClipboardUrl(rawUrl, true) || sanitizeSafeColumnUrl(rawUrl, true);
      if (!src || imgError) {
        if (!isEditorMode) return null;
        return (
          <div
            style={baseBoxStyle}
            className="w-full h-full flex items-center justify-center gap-1.5 text-[11px] text-slate-500 pointer-events-none"
          >
            <ImageIcon className="w-4 h-4 shrink-0" />
            <span className="truncate">Image</span>
          </div>
        );
      }
      const cTop = Math.min(45, Math.max(0, Number(props.cropTopPercent) || 0));
      const cRight = Math.min(45, Math.max(0, Number(props.cropRightPercent) || 0));
      const cBottom = Math.min(45, Math.max(0, Number(props.cropBottomPercent) || 0));
      const cLeft = Math.min(45, Math.max(0, Number(props.cropLeftPercent) || 0));
      const hasCrop = cTop > 0 || cRight > 0 || cBottom > 0 || cLeft > 0;

      return (
        <div
          onClick={() => !isEditorMode && props.href && handleLinkAction(props.href, props.openInNewTab)}
          style={baseBoxStyle}
          className={`w-full h-full overflow-hidden flex items-center justify-center ${
            isEditorMode ? 'pointer-events-none' : props.href ? 'cursor-pointer' : ''
          }`}
        >
          <img
            src={src}
            alt={props.imageAlt || element.name}
            style={
              hasCrop
                ? { clipPath: `inset(${cTop}% ${cRight}% ${cBottom}% ${cLeft}%)` }
                : undefined
            }
            className={`w-full h-full ${props.imageFit === 'contain' ? 'object-contain' : 'object-cover'}`}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
          />
        </div>
      );
    }

    case 'icon': {
      const IconComp = ICON_MAP[props.iconName || 'Newspaper'] || Newspaper;
      const iconPx = Math.max(14, Math.min(48, Math.round(bpLayout.heightPx * 0.6)));
      return (
        <button
          type="button"
          disabled={isEditorMode || !props.href}
          onClick={() => !isEditorMode && props.href && handleLinkAction(props.href, props.openInNewTab)}
          style={baseBoxStyle}
          className={`w-full h-full flex items-center justify-center ${
            isEditorMode ? 'pointer-events-none' : props.href ? 'cursor-pointer hover:opacity-85' : ''
          }`}
          aria-label={element.name}
        >
          <IconComp style={{ width: `${iconPx}px`, height: `${iconPx}px`, color: style.textColor }} />
        </button>
      );
    }

    case 'container':
      return (
        <div
          style={baseBoxStyle}
          className="w-full h-full relative overflow-hidden"
        >
          {isEditorMode && childElements.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center text-[10px] font-medium text-slate-400 pointer-events-none">
              Container ({element.name})
            </div>
          )}
          {childElements
            .filter(
              (child) =>
                child.layout[viewport]?.visible !== false &&
                (isEditorMode || child.type !== 'video' || hasValidHeaderVideoSource(child))
            )
            .sort((a, b) => a.zIndex - b.zIndex)
            .map((child) => {
              if (renderChildWrapper) {
                return renderChildWrapper(child);
              }
              const cl = child.layout[viewport];
              return (
                <div
                  key={child.id}
                  style={{
                    position: 'absolute',
                    left: `${cl.xPercent}%`,
                    top: `${cl.yPercent}%`,
                    width: `${cl.widthPercent}%`,
                    height: `${cl.heightPx}px`,
                    zIndex: child.zIndex
                  }}
                >
                  <HeaderElementRenderer
                    element={child}
                    viewport={viewport}
                    previewWidthPx={previewWidthPx}
                    isEditorMode={isEditorMode}
                    isInHeaderDesigner={isInHeaderDesigner}
                    currentPage={currentPage}
                    onNavigate={onNavigate}
                    onSelectAnnouncement={onSelectAnnouncement}
                    newsCategories={newsCategories}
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

    case 'spacer':
      return (
        <div
          style={baseBoxStyle}
          className={`w-full h-full ${
            isEditorMode ? 'border border-dashed border-slate-300/80 bg-slate-100/30 pointer-events-none' : ''
          }`}
          aria-hidden="true"
        />
      );

    case 'divider':
      return (
        <div className="w-full h-full flex items-center justify-center pointer-events-none">
          <div
            style={{
              backgroundColor: style.backgroundColor === 'transparent' ? '#cbd5e1' : style.backgroundColor,
              opacity: style.opacity,
              borderRadius: `${style.borderRadiusPx}px`,
              width: props.dividerOrientation === 'horizontal' ? '100%' : '2px',
              height: props.dividerOrientation === 'horizontal' ? '2px' : '100%'
            }}
          />
        </div>
      );

    case 'background':
      return (
        <div
          style={baseBoxStyle}
          className="w-full h-full pointer-events-none"
          aria-hidden="true"
        />
      );

    case 'ad_placeholder': {
      const adImg = sanitizeSafeColumnUrl(props.imageUrl || '', true);
      return (
        <div
          onClick={() => !isEditorMode && props.href && handleLinkAction(props.href, props.openInNewTab)}
          style={baseBoxStyle}
          className={`w-full h-full flex items-center justify-center overflow-hidden ${
            isEditorMode ? 'pointer-events-none' : props.href ? 'cursor-pointer hover:opacity-95' : ''
          }`}
          data-testid={`header-ad-placeholder-${element.id}`}
        >
          {adImg ? (
            <img
              src={adImg}
              alt={props.imageAlt || props.adLabel || 'Sponsor Banner'}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="flex items-center gap-2 px-2 truncate">
              <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded bg-slate-200 text-slate-700 shrink-0">
                {props.adLabel || 'Sponsor'}
              </span>
              <span className="truncate">{props.text || 'Header Banner Placeholder'}</span>
            </div>
          )}
        </div>
      );
    }

    default:
      return null;
  }
};
