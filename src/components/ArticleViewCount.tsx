import React from 'react';
import { Eye } from 'lucide-react';
import {
  formatCompactViewCount,
  formatExactViewCountLabel
} from '../utils/authorAndViewUtils';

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
