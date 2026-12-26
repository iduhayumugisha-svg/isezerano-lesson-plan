import React, {
  useState,
  useEffect,
  useRef
} from 'react';
import {
  Share2,
  Copy,
  Check,
  MessageCircle,
  Send as SendIcon,
  Globe,
  FileText,
  User,
  Eye
} from 'lucide-react';
import {
  BlogPost,
  BlogAuthor,
  AuthorProfile
} from '../types/platform';
import {
  DEFAULT_CANONICAL_ORIGIN
} from '../services/seoService';
import {
  resolveAuthorDisplay,
  formatCompactViewCount,
  formatExactViewCountLabel
} from '../utils/authorAndViewUtils';

export interface ArticleShareLinks {
  canonicalUrl: string;
  whatsappUrl: string;
  facebookUrl: string;
  telegramUrl: string;
}

export const getPublicShareOrigin = (): string => DEFAULT_CANONICAL_ORIGIN;

export const normalizePublicShareOrigin = (origin?: string): string => {
  const candidate = (origin || '').trim().replace(/\/+$/, '');
  if (!candidate) return DEFAULT_CANONICAL_ORIGIN;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' && parsed.hostname.toLowerCase() === 'isezerano.online') {
      return DEFAULT_CANONICAL_ORIGIN;
    }
  } catch {
    // fallback to canonical origin
  }
  return DEFAULT_CANONICAL_ORIGIN;
};

export const getCanonicalArticleUrl = (slugOrId: string, origin?: string): string => {
  const base = normalizePublicShareOrigin(origin);
  const cleanSlug = encodeURIComponent((slugOrId || '').trim());
  return `${base}/blog/${cleanSlug}`;
};

export const buildArticleShareLinks = (
  post: Pick<BlogPost, 'slug' | 'id' | 'title'>,
  origin?: string
): ArticleShareLinks => {
  const canonicalUrl = getCanonicalArticleUrl(post.slug || post.id, origin);
  const title = (post.title || 'ISEZERANO ONLINE').trim();

  return {
    canonicalUrl,
    whatsappUrl: `https://wa.me/?text=${encodeURIComponent(`${title}\n${canonicalUrl}`)}`,
    facebookUrl: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(canonicalUrl)}`,
    telegramUrl: `https://t.me/share/url?url=${encodeURIComponent(canonicalUrl)}&text=${encodeURIComponent(title)}`
  };
};

const copyTextToClipboard = async (text: string): Promise<boolean> => {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }
  return false;
};

const isTouchSharePreferred = (): boolean => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if (typeof navigator.share !== 'function') return false;
  return Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
};

interface ArticleShareButtonProps {
  post: Pick<BlogPost, 'slug' | 'id' | 'title'>;
  variant?: 'compact' | 'button';
  align?: 'left' | 'right';
}

export const ArticleShareButton: React.FC<ArticleShareButtonProps> = ({
  post,
  variant = 'compact',
  align = 'right'
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const copiedTimerRef = useRef<number | null>(null);

  const shareLinks = buildArticleShareLinks(post);
  const supportsNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleToggleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();

    if (isTouchSharePreferred() && !isOpen) {
      try {
        await navigator.share({
          title: post.title,
          text: post.title,
          url: shareLinks.canonicalUrl
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          return;
        }
        // Fallback to popover menu if Web Share API fails
      }
    }

    setIsOpen((prev) => !prev);
  };

  const handleCopyLink = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const ok = await copyTextToClipboard(shareLinks.canonicalUrl);
    if (ok) {
      setCopied(true);
      if (copiedTimerRef.current !== null) {
        clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => {
        copiedTimerRef.current = null;
        setCopied(false);
        setIsOpen(false);
      }, 1400);
    }
  };

  const handleNativeShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!supportsNativeShare) return;
    try {
      await navigator.share({
        title: post.title,
        text: post.title,
        url: shareLinks.canonicalUrl
      });
      setIsOpen(false);
    } catch {
      // ignore abort or blocked share dialog
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative inline-block"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={handleToggleShare}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={`Share ${post.title}`}
        title="Share article"
        className={
          variant === 'button'
            ? 'inline-flex items-center space-x-1.5 px-3 py-1.5 border text-xs font-semibold hover:opacity-90 transition-all cursor-pointer'
            : 'inline-flex items-center space-x-1 px-2 py-1 text-xs font-medium hover:opacity-80 transition-opacity cursor-pointer'
        }
        style={
          variant === 'button'
            ? {
                backgroundColor: 'var(--app-card-bg)',
                borderColor: 'var(--app-border-color)',
                color: 'var(--app-body-text)',
                borderRadius: 'var(--app-radius-btn)'
              }
            : {
                color: 'var(--app-muted-text)',
                borderRadius: 'var(--app-radius-btn)'
              }
        }
      >
        <Share2 className="w-3.5 h-3.5" style={variant === 'button' ? { color: 'var(--app-primary)' } : undefined} />
        <span>Share</span>
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label="Share options"
          className={`theme-card absolute bottom-full mb-2 ${
            align === 'left' ? 'left-0' : 'right-0'
          } z-40 w-52 border shadow-lg p-1.5 space-y-0.5 text-left`}
        >
          <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider border-b mb-1" style={{ color: 'var(--app-muted-text)', borderColor: 'var(--app-border-color)' }}>
            Share Article
          </div>

          <a
            role="menuitem"
            href={shareLinks.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              e.stopPropagation();
              setIsOpen(false);
            }}
            className="flex items-center space-x-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold hover:opacity-80 transition-opacity"
            style={{ color: 'var(--app-body-text)' }}
          >
            <MessageCircle className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>WhatsApp</span>
          </a>

          <a
            role="menuitem"
            href={shareLinks.facebookUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              e.stopPropagation();
              setIsOpen(false);
            }}
            className="flex items-center space-x-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold hover:opacity-80 transition-opacity"
            style={{ color: 'var(--app-body-text)' }}
          >
            <Globe className="w-4 h-4 text-blue-500 shrink-0" />
            <span>Facebook</span>
          </a>

          <a
            role="menuitem"
            href={shareLinks.telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              e.stopPropagation();
              setIsOpen(false);
            }}
            className="flex items-center space-x-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold hover:opacity-80 transition-opacity"
            style={{ color: 'var(--app-body-text)' }}
          >
            <SendIcon className="w-4 h-4 text-sky-500 shrink-0" />
            <span>Telegram</span>
          </a>

          <button
            role="menuitem"
            type="button"
            onClick={handleCopyLink}
            className="w-full flex items-center space-x-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold hover:opacity-80 transition-opacity cursor-pointer"
            style={{ color: 'var(--app-body-text)' }}
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 shrink-0" style={{ color: 'var(--app-primary)' }} />
                <span style={{ color: 'var(--app-primary)' }}>Link Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 shrink-0" style={{ color: 'var(--app-muted-text)' }} />
                <span>Copy article link</span>
              </>
            )}
          </button>

          {supportsNativeShare && (
            <button
              role="menuitem"
              type="button"
              onClick={handleNativeShare}
              className="w-full flex items-center space-x-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold hover:opacity-80 border-t mt-1 pt-2 transition-opacity cursor-pointer"
              style={{ color: 'var(--app-body-text)', borderColor: 'var(--app-border-color)' }}
            >
              <Share2 className="w-4 h-4 shrink-0" style={{ color: 'var(--app-primary)' }} />
              <span>More share options</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

interface ArticleThumbnailImageProps {
  src: string;
  alt: string;
  className?: string;
  compact?: boolean;
  priority?: boolean;
}

export const ArticleThumbnailImage: React.FC<ArticleThumbnailImageProps> = ({
  src,
  alt,
  className = '',
  compact = false,
  priority = false
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (!src || hasError) {
    return (
      <div
        role="img"
        aria-label={alt || 'Article placeholder'}
        className={`w-full h-full bg-gradient-to-br from-slate-100 to-slate-200/70 flex items-center justify-center text-slate-400 text-center ${
          compact ? 'p-2' : 'p-4'
        }`}
      >
        <FileText className={compact ? 'w-5 h-5 opacity-55' : 'w-7 h-7 opacity-55'} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      referrerPolicy="no-referrer"
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding="async"
      onError={() => setHasError(true)}
    />
  );
};

// --- Merged from src/components/AuthorAvatarBadge.tsx ---

export interface AuthorAvatarBadgeProps {
  author?: Partial<BlogAuthor> | null;
  authorProfiles?: AuthorProfile[];
  fallbackName?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showRole?: boolean;
  truncateName?: boolean;
  nameColor?: string;
  roleColor?: string;
  className?: string;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg', { avatar: string; text: string; icon: string }> = {
  xs: { avatar: 'w-6 h-6 text-[10px]', text: 'text-xs', icon: 'w-3.5 h-3.5' },
  sm: { avatar: 'w-6 h-6 text-[10px]', text: 'text-xs', icon: 'w-3.5 h-3.5' },
  md: { avatar: 'w-7 h-7 text-[11px]', text: 'text-xs', icon: 'w-4 h-4' },
  lg: { avatar: 'w-9 h-9 text-xs', text: 'text-xs sm:text-sm', icon: 'w-4 h-4' }
};

export const AuthorAvatarBadge: React.FC<AuthorAvatarBadgeProps> = ({
  author,
  authorProfiles = [],
  fallbackName = 'ISEZERANO Newsroom',
  size = 'sm',
  showRole = false,
  truncateName = false,
  nameColor,
  roleColor,
  className = ''
}) => {
  const resolved = resolveAuthorDisplay(author, authorProfiles, fallbackName);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [resolved.photoUrl]);

  const sizeCfg = SIZE_CLASSES[size];
  const hasPhoto = Boolean(resolved.photoUrl && !imageFailed);

  return (
    <span
      className={`inline-flex items-center gap-1.5 min-w-0 ${className}`}
      data-testid="author-avatar-badge"
    >
      {hasPhoto ? (
        <img
          src={resolved.photoUrl}
          alt={resolved.name}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          onError={() => setImageFailed(true)}
          className={`${sizeCfg.avatar} aspect-square rounded-full object-cover object-center shrink-0 border`}
          style={{
            borderColor: 'var(--app-border-color, #e2e8f0)',
            backgroundColor: 'var(--app-accent-bg, #f1f5f9)'
          }}
        />
      ) : (
        <span
          aria-hidden="true"
          data-testid="author-default-avatar"
          className={`${sizeCfg.avatar} aspect-square rounded-full shrink-0 border inline-flex items-center justify-center select-none`}
          style={{
            backgroundColor: 'var(--app-accent-bg, #f1f5f9)',
            borderColor: 'var(--app-border-color, #cbd5e1)',
            color: 'var(--app-muted-text, #64748b)'
          }}
        >
          <User className={sizeCfg.icon} />
        </span>
      )}

      <span
        className={`${sizeCfg.text} font-medium leading-snug ${truncateName ? 'truncate' : 'break-words'}`}
        style={{ color: nameColor || 'var(--app-body-text, #1e293b)' }}
      >
        {resolved.name}
      </span>

      {showRole && resolved.role && (
        <span
          className={`${sizeCfg.text} shrink-0`}
          style={{ color: roleColor || 'var(--app-muted-text, #64748b)' }}
        >
          ({resolved.role})
        </span>
      )}
    </span>
  );
};

// ==================== ARTICLE VIEW COUNT ====================
export interface ArticleViewCountProps {
  views?: number | null;
  size?: 'xs' | 'sm' | 'md';
  textColor?: string;
  className?: string;
  showLabel?: boolean;
}

export const ArticleViewCount: React.FC<ArticleViewCountProps> = ({
  views,
  size = 'sm',
  textColor,
  className = '',
  showLabel = false
}) => {
  const formatted = formatCompactViewCount(views);
  const exactLabel = formatExactViewCountLabel(views);
  const textClass =
    size === 'xs' ? 'text-[11px]' : size === 'md' ? 'text-xs sm:text-sm' : 'text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1 tabular-nums whitespace-nowrap shrink-0 font-medium ${textClass} ${className}`}
      style={{ color: textColor || 'var(--app-muted-text, #64748b)' }}
      title={exactLabel}
      aria-label={exactLabel}
      data-testid="article-view-count"
    >
      <Eye className="w-3.5 h-3.5 opacity-80 shrink-0" aria-hidden="true" />
      <span>{formatted}</span>
      {showLabel && (
        <span>{Number(views) === 1 ? 'view' : 'views'}</span>
      )}
    </span>
  );
};
