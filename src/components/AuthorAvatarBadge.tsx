import React, { useEffect, useState } from 'react';
import { User, Eye } from 'lucide-react';
import { BlogAuthor } from '../types/blog';
import { AuthorProfile } from '../types/websiteDesign';
import { resolveAuthorDisplay, formatCompactViewCount, formatExactViewCountLabel } from '../utils/authorAndViewUtils';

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
