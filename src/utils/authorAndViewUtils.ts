import { BlogAuthor, BlogPost } from '../types/blog';
import { AuthorProfile } from '../types/websiteDesign';
import { isValidPersistentImageSrc } from './thumbnailUtils';

export interface ResolvedAuthorDisplay {
  id?: string;
  name: string;
  role: string;
  photoUrl: string;
  initials: string;
}

export const VIEW_DEDUPE_STORAGE_KEY = 'isezerano_viewed_articles_v1';
export const DEFAULT_VIEW_COOLDOWN_MS = 30 * 60 * 1000; // 30 minutes per browser session

const inMemoryRecordedViews = new Map<string, number>();

export const sanitizeAuthorPhotoUrl = (rawUrl?: string | null): string => {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  return isValidPersistentImageSrc(trimmed) ? trimmed : '';
};

export const createAuthorProfileId = (name: string): string => {
  const slug = String(name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  const rand = Math.random().toString(36).slice(2, 7);
  return `author_${slug || 'writer'}_${rand}`;
};

export const normalizeAuthorProfiles = (raw: unknown): AuthorProfile[] => {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set<string>();
  const out: AuthorProfile[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Record<string, unknown>;
    const name = typeof candidate.name === 'string' ? candidate.name.trim() : '';
    if (!name) continue;

    const rawId = typeof candidate.id === 'string' ? candidate.id.trim() : '';
    const id = rawId && !seenIds.has(rawId) ? rawId : createAuthorProfileId(name);
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const role = typeof candidate.role === 'string' ? candidate.role.trim() : '';
    const photoUrl = sanitizeAuthorPhotoUrl(
      typeof candidate.photoUrl === 'string' ? candidate.photoUrl : ''
    );
    const createdAt =
      typeof candidate.createdAt === 'string' && candidate.createdAt.trim()
        ? candidate.createdAt.trim()
        : undefined;
    const updatedAt =
      typeof candidate.updatedAt === 'string' && candidate.updatedAt.trim()
        ? candidate.updatedAt.trim()
        : undefined;

    out.push({
      id,
      name,
      role: role || 'Journalist',
      photoUrl,
      ...(createdAt ? { createdAt } : {}),
      ...(updatedAt ? { updatedAt } : {})
    });
  }

  return out;
};

export const getAuthorInitials = (name?: string | null): string => {
  const clean = String(name || '').trim();
  if (!clean) return 'IN';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
};

const normalizeAuthorNameKey = (name?: string | null): string =>
  String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

export const resolveAuthorDisplay = (
  author: Partial<BlogAuthor> | null | undefined,
  authorProfiles: AuthorProfile[] = [],
  fallbackName: string = 'ISEZERANO Newsroom'
): ResolvedAuthorDisplay => {
  const authorId = typeof author?.id === 'string' ? author.id.trim() : '';
  const storedName = typeof author?.name === 'string' ? author.name.trim() : '';
  const storedRole = typeof author?.role === 'string' ? author.role.trim() : '';
  const storedPhoto = sanitizeAuthorPhotoUrl(author?.photoUrl);

  let matchedProfile = authorId
    ? authorProfiles.find((profile) => profile.id === authorId)
    : undefined;

  if (!matchedProfile && storedName) {
    const targetNameKey = normalizeAuthorNameKey(storedName);
    matchedProfile = authorProfiles.find(
      (profile) => normalizeAuthorNameKey(profile.name) === targetNameKey
    );
  }

  if (matchedProfile) {
    const resolvedName = matchedProfile.name.trim() || storedName || fallbackName;
    const resolvedRole = (matchedProfile.role || storedRole || '').trim();
    const resolvedPhoto = sanitizeAuthorPhotoUrl(matchedProfile.photoUrl);
    return {
      id: matchedProfile.id,
      name: resolvedName,
      role: resolvedRole,
      photoUrl: resolvedPhoto,
      initials: getAuthorInitials(resolvedName)
    };
  }

  const finalName = storedName || fallbackName;
  return {
    ...(authorId ? { id: authorId } : {}),
    name: finalName,
    role: storedRole,
    photoUrl: storedPhoto,
    initials: getAuthorInitials(finalName)
  };
};

export const getPostViewCount = (post?: Pick<BlogPost, 'views'> | null): number => {
  if (!post) return 0;
  const parsed = Number(post.views);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.floor(parsed);
};

export const formatCompactViewCount = (views?: number | null): string => {
  const count = getPostViewCount(views === undefined || views === null ? null : { views });
  if (count < 1000) {
    return String(count);
  }
  if (count < 1_000_000) {
    if (count >= 10_000) {
      return `${Math.round(count / 1000)}K`;
    }
    const formatted = (count / 1000).toFixed(1).replace(/\.0$/, '');
    return `${formatted}K`;
  }
  if (count >= 10_000_000) {
    return `${Math.round(count / 1_000_000)}M`;
  }
  const formattedM = (count / 1_000_000).toFixed(1).replace(/\.0$/, '');
  return `${formattedM}M`;
};

export const formatExactViewCountLabel = (views?: number | null): string => {
  const count = getPostViewCount(views === undefined || views === null ? null : { views });
  return `${count.toLocaleString('en-US')} ${count === 1 ? 'view' : 'views'}`;
};

const readStoredViewTimestamps = (): Record<string, number> => {
  const merged: Record<string, number> = {};
  const storages: Array<Storage | undefined> = [
    typeof sessionStorage !== 'undefined' ? sessionStorage : undefined,
    typeof localStorage !== 'undefined' ? localStorage : undefined
  ];

  for (const store of storages) {
    if (!store) continue;
    try {
      const raw = store.getItem(VIEW_DEDUPE_STORAGE_KEY);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object') continue;
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          merged[k] = Math.max(merged[k] || 0, v);
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  for (const [k, v] of inMemoryRecordedViews.entries()) {
    merged[k] = Math.max(merged[k] || 0, v);
  }
  return merged;
};

const writeStoredViewTimestamp = (postId: string, nowMs: number, cooldownMs: number): void => {
  inMemoryRecordedViews.set(postId, nowMs);
  const current = readStoredViewTimestamps();
  current[postId] = nowMs;

  // Prune expired entries so storage never grows unbounded
  const pruned: Record<string, number> = {};
  for (const [k, ts] of Object.entries(current)) {
    if (nowMs - ts < cooldownMs) {
      pruned[k] = ts;
    }
  }

  const serialized = JSON.stringify(pruned);
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(VIEW_DEDUPE_STORAGE_KEY, serialized);
    }
  } catch {
    // ignore storage errors
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(VIEW_DEDUPE_STORAGE_KEY, serialized);
    }
  } catch {
    // ignore storage errors
  }
};

/**
 * Prevents duplicate view counting on React StrictMode double-mounts, re-renders,
 * or accidental refreshes within the cooldown window while ensuring legitimate visits count.
 */
export const tryClaimArticleView = (
  postId: string,
  nowMs: number = Date.now(),
  cooldownMs: number = DEFAULT_VIEW_COOLDOWN_MS
): boolean => {
  const cleanId = String(postId || '').trim();
  if (!cleanId) return false;

  const existing = readStoredViewTimestamps();
  const lastRecorded = existing[cleanId] || 0;
  if (lastRecorded > 0 && nowMs - lastRecorded < cooldownMs) {
    return false;
  }

  writeStoredViewTimestamp(cleanId, nowMs, cooldownMs);
  return true;
};

export const resetRecordedArticleViewsForTest = (): void => {
  inMemoryRecordedViews.clear();
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(VIEW_DEDUPE_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(VIEW_DEDUPE_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
};
