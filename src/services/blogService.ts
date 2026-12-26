import {
  initFirestoreAsync,
  getFirebaseAppAsync,
  getFirebaseConfig,
  getFirebaseAuth,
  getFirebaseAuthAsync
} from '../config/firebase';
import { isAuthorizedAdminEmail } from '../context/AuthContext';
import {
  BlogCategory,
  BlogImageStorageMode,
  BlogImageUploadResult,
  BlogPost,
  DEFAULT_AI_BLOG_CATEGORIES
} from '../types/platform';
import { isValidDateString } from '../utils/authorAndViewUtils';
import {
  estimateUtf8Bytes,
  extractPlainTextExcerpt,
  getArticleCardExcerpt,
  sanitizePostThumbnail
} from '../utils/authorAndViewUtils';
import { sanitizeAuthorPhotoUrl } from '../utils/authorAndViewUtils';

const VALID_STORAGE_MODES: readonly BlogImageStorageMode[] = [
  'firebase_storage',
  'firestore_embedded'
];

/**
 * Recursively strips any keys with `undefined` values from plain objects/arrays
 * so Cloud Firestore `setDoc()` / `updateDoc()` never fail on unsupported `undefined` values.
 */
export const stripUndefinedForFirestore = <T>(value: T): T => {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedForFirestore(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedForFirestore(v);
      }
    }
    return out as T;
  }
  return value;
};

const normalizeBlogStorageMode = (
  mode: unknown
): BlogImageStorageMode | undefined => {
  if (typeof mode === 'string' && (VALID_STORAGE_MODES as readonly string[]).includes(mode)) {
    return mode as BlogImageStorageMode;
  }
  return undefined;
};

// Old blog posts have been permanently removed; never seed sample articles.
export const SEED_BLOG_POSTS: BlogPost[] = [];

// Firestore document max size is 1,048,576 bytes. Keep a safe ceiling below 1 MiB.
export const MAX_FIRESTORE_POST_BYTES = 940_000;
export const MAX_EMBEDDED_THUMBNAIL_BYTES = 380_000;
export const MAX_EMBEDDED_INLINE_IMAGE_BYTES = 200_000;

// Session cache when Firebase Storage bucket is confirmed unprovisioned (404)
// so admin uploads never stall waiting repeatedly on 404.
let storageBucketKnownUnavailable = false;

/**
 * Purges any legacy cached blog posts from localStorage.
 */
export const purgeLocalBlogPosts = (): void => {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('isezerano_blog_posts');
      localStorage.removeItem('isezerano_blog_posts_v1');
      localStorage.removeItem('isezerano_blog_initialized');
      localStorage.removeItem('isezerano_blog_initialized_v1');
    }
  } catch {
    // ignore
  }
};

/**
 * Generates an SEO-friendly URL slug from an article title.
 */
export const generateSlug = (title: string): string => {
  let cleaned = title
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (cleaned.length > 120) {
    cleaned = cleaned.slice(0, 120).replace(/-+[^-]*$/, '').replace(/-+$/g, '') || cleaned.slice(0, 120);
  }
  return cleaned || `article-${Date.now()}`;
};

/**
 * Calculates estimated reading time in minutes from HTML content.
 */
export const calculateReadingTime = (content: string): number => {
  const plainText = content.replace(/<[^>]*>/g, ' ');
  const words = plainText.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
};

const sortPostsChronologically = (posts: BlogPost[]): BlogPost[] => {
  return [...posts].sort((a, b) => {
    const timeA = isValidDateString(a.publishedAt)
      ? new Date(a.publishedAt).getTime()
      : a.updatedAt && isValidDateString(a.updatedAt)
      ? new Date(a.updatedAt).getTime()
      : 0;
    const timeB = isValidDateString(b.publishedAt)
      ? new Date(b.publishedAt).getTime()
      : b.updatedAt && isValidDateString(b.updatedAt)
      ? new Date(b.updatedAt).getTime()
      : 0;
    return timeB - timeA;
  });
};

/**
 * Verifies that the currently signed-in Firebase user is the authorized admin.
 */
const verifyCurrentAdminAuthAsync = async (): Promise<{
  ok: boolean;
  email?: string;
  uid?: string;
  error?: string;
}> => {
  const auth = getFirebaseAuth() || (await getFirebaseAuthAsync());
  const currentUser = auth?.currentUser;
  if (!currentUser) {
    return {
      ok: false,
      error: 'Administrator authentication is required. Please sign in with twizerefelix90@gmail.com.'
    };
  }
  if (!isAuthorizedAdminEmail(currentUser.email)) {
    return {
      ok: false,
      error: `Access denied for ${currentUser.email || 'this account'}. Only twizerefelix90@gmail.com can manage Blog articles.`
    };
  }
  return {
    ok: true,
    email: currentUser.email || undefined,
    uid: currentUser.uid
  };
};

// ==================== LIGHTWEIGHT FIRESTORE REST HELPERS ====================
const getFirestoreRestDocsUrl = (): string | null => {
  const cfg = getFirebaseConfig();
  if (!cfg.projectId) return null;
  const dbId = encodeURIComponent(cfg.firestoreDatabaseId || '(default)');
  return `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${dbId}/documents`;
};

const decodeFirestoreRestValue = (val: any): any => {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    return Array.isArray(val.arrayValue?.values)
      ? val.arrayValue.values.map(decodeFirestoreRestValue)
      : [];
  }
  if ('mapValue' in val) {
    const out: Record<string, any> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreRestValue(v);
    }
    return out;
  }
  return undefined;
};

const decodeFirestoreRestDocument = (docObj: any): Record<string, any> | null => {
  if (!docObj || typeof docObj !== 'object' || !docObj.fields) return null;
  const id = typeof docObj.name === 'string' ? docObj.name.split('/').pop() || '' : '';
  const data: Record<string, any> = {};
  for (const [k, v] of Object.entries(docObj.fields)) {
    const decoded = decodeFirestoreRestValue(v);
    if (decoded !== undefined) {
      data[k] = decoded;
    }
  }
  if (id && !data.id) {
    data.id = id;
  }
  return data;
};

const normalizeRestBlogPost = (raw: Record<string, any>): BlogPost => {
  const status = raw.status === 'published' ? 'published' : 'draft';
  return {
    ...(raw as BlogPost),
    id: String(raw.id || ''),
    title: String(raw.title || ''),
    slug: String(raw.slug || raw.id || ''),
    excerpt: String(raw.excerpt || ''),
    content: typeof raw.content === 'string' ? raw.content : '',
    thumbnailUrl: typeof raw.thumbnailUrl === 'string' ? raw.thumbnailUrl : '',
    thumbnailAlt: typeof raw.thumbnailAlt === 'string' ? raw.thumbnailAlt : '',
    category: typeof raw.category === 'string' && raw.category.trim() ? raw.category : 'General News',
    author:
      raw.author && typeof raw.author === 'object'
        ? raw.author
        : { name: 'ISEZERANO Editorial', role: 'Administrator' },
    publishedAt: typeof raw.publishedAt === 'string' ? raw.publishedAt : '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
    status,
    readTimeMinutes: typeof raw.readTimeMinutes === 'number' ? raw.readTimeMinutes : 1,
    views: typeof raw.views === 'number' ? raw.views : 0
  };
};

const POST_SUMMARY_FIELD_PATHS = [
  'id',
  'title',
  'slug',
  'excerpt',
  'thumbnailUrl',
  'thumbnailAlt',
  'thumbnailIsCustomOverride',
  'thumbnailStorageMode',
  'category',
  'author',
  'publishedAt',
  'updatedAt',
  'status',
  'readTimeMinutes',
  'views',
  'tags'
] as const;

const fullPostCacheById = new Map<string, BlogPost>();
let latestPublicPostsSnapshot: BlogPost[] | null = null;
let pendingSummaryRestFetch: Promise<BlogPost[] | null> | null = null;
const pendingSinglePostRestFetches = new Map<string, Promise<BlogPost | null>>();

export const isSummaryOnlyPost = (post: BlogPost | null | undefined): boolean =>
  Boolean(post && !(post.content || '').trim());

/**
 * Fetches lightweight published article metadata (omitting heavy body HTML & inline images)
 * via Firestore REST :runQuery so the homepage & navigation paint quickly on mobile connections.
 */
export const fetchPublishedPostsSummaryViaRest = async (): Promise<BlogPost[] | null> => {
  if (typeof fetch !== 'function') return null;
  if (pendingSummaryRestFetch) return pendingSummaryRestFetch;

  const docsUrl = getFirestoreRestDocsUrl();
  if (!docsUrl) return null;

  pendingSummaryRestFetch = (async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 5000) : null;

    try {
      const response = await fetch(`${docsUrl}:runQuery`, {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        signal: controller?.signal,
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'posts' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'status' },
                op: 'EQUAL',
                value: { stringValue: 'published' }
              }
            },
            select: {
              fields: POST_SUMMARY_FIELD_PATHS.map((fieldPath) => ({ fieldPath }))
            }
          }
        })
      });

      if (!response.ok) {
        return null;
      }

      const rows = (await response.json()) as Array<{ document?: any }>;
      if (!Array.isArray(rows)) return null;

      const parsed: BlogPost[] = [];
      for (const row of rows) {
        if (!row?.document) continue;
        const decoded = decodeFirestoreRestDocument(row.document);
        if (!decoded) continue;
        const normalized = normalizeRestBlogPost(decoded);
        if (normalized.status !== 'published') continue;
        const cachedFull = fullPostCacheById.get(normalized.id);
        parsed.push(
          cachedFull && cachedFull.updatedAt === normalized.updatedAt ? cachedFull : normalized
        );
      }

      return sortPostsChronologically(parsed);
    } catch {
      return null;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      pendingSummaryRestFetch = null;
    }
  })();

  return pendingSummaryRestFetch;
};

/**
 * Fast single-article REST fetch by slug or document ID.
 * Downloads ONLY the requested article instead of waiting on the entire collection.
 */
export const fetchPublishedPostBySlugViaRest = async (
  slugOrId: string
): Promise<BlogPost | null> => {
  const target = (slugOrId || '').trim().replace(/\/+$/, '').replace(/\.html$/i, '');
  if (!target || typeof fetch !== 'function') return null;

  const lookupKey = target.toLowerCase();
  const cachedExact = Array.from(fullPostCacheById.values()).find(
    (p) =>
      p.status === 'published' &&
      (p.slug.toLowerCase() === lookupKey || p.id.toLowerCase() === lookupKey) &&
      Boolean((p.content || '').trim())
  );
  if (cachedExact) return cachedExact;

  const existing = pendingSinglePostRestFetches.get(lookupKey);
  if (existing) return existing;

  const docsUrl = getFirestoreRestDocsUrl();
  if (!docsUrl) return null;

  const task = (async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 5000) : null;

    try {
      // 1. Try single-field slug query (works without composite index)
      const slugCandidates = target !== lookupKey ? [target, lookupKey] : [target];
      for (const candidate of slugCandidates) {
        const queryRes = await fetch(`${docsUrl}:runQuery`, {
          method: 'POST',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          signal: controller?.signal,
          body: JSON.stringify({
            structuredQuery: {
              from: [{ collectionId: 'posts' }],
              where: {
                fieldFilter: {
                  field: { fieldPath: 'slug' },
                  op: 'EQUAL',
                  value: { stringValue: candidate }
                }
              },
              limit: 2
            }
          })
        });

        if (queryRes.ok) {
          const rows = (await queryRes.json()) as Array<{ document?: any }>;
          if (Array.isArray(rows)) {
            for (const row of rows) {
              if (!row?.document) continue;
              const decoded = decodeFirestoreRestDocument(row.document);
              if (!decoded) continue;
              const post = normalizeRestBlogPost(decoded);
              if (post.status === 'published') {
                fullPostCacheById.set(post.id, post);
                return post;
              }
            }
          }
        }
      }

      // 2. Fallback: direct document GET when link passes document ID
      const docRes = await fetch(`${docsUrl}/posts/${encodeURIComponent(target)}`, {
        cache: 'no-store',
        signal: controller?.signal
      });
      if (docRes.ok) {
        const docJson = await docRes.json();
        const decoded = decodeFirestoreRestDocument(docJson);
        if (decoded) {
          const post = normalizeRestBlogPost(decoded);
          if (post.status === 'published') {
            fullPostCacheById.set(post.id, post);
            return post;
          }
        }
      }

      return null;
    } catch {
      return null;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      pendingSinglePostRestFetches.delete(lookupKey);
    }
  })();

  pendingSinglePostRestFetches.set(lookupKey, task);
  return task;
};

// Shared public blog posts multiplexer so App, HomeView, and BlogView share one pipeline
const publicPostListeners = new Set<(posts: BlogPost[]) => void>();
let publicPostsTearDown: (() => void) | null = null;

function notifyPublicPostListeners(posts: BlogPost[]): void {
  latestPublicPostsSnapshot = posts;
  publicPostListeners.forEach((fn) => fn(posts));
}

function startSharedPublicBlogSubscription(): void {
  if (publicPostsTearDown) return;

  let stopped = false;
  let unsubFirestore = () => {};
  let snapshotArrived = false;
  let attachTimer: ReturnType<typeof setTimeout> | null = null;

  const attachLiveFirestore = () => {
    if (stopped) return;
    Promise.all([initFirestoreAsync(), import('firebase/firestore')])
      .then(([db, { collection, onSnapshot, query, where }]) => {
        if (stopped || !db) {
          if (!latestPublicPostsSnapshot) {
            notifyPublicPostListeners([]);
          }
          return;
        }

        const publishedQuery = query(
          collection(db, 'posts'),
          where('status', '==', 'published')
        );

        unsubFirestore = onSnapshot(
          publishedQuery,
          (snapshot) => {
            snapshotArrived = true;
            const remotePosts: BlogPost[] = [];
            snapshot.forEach((docSnap) => {
              const data = docSnap.data() as BlogPost;
              const post: BlogPost = {
                ...data,
                id: docSnap.id,
                views: typeof data.views === 'number' ? data.views : 0
              };
              fullPostCacheById.set(post.id, post);
              remotePosts.push(post);
            });

            notifyPublicPostListeners(sortPostsChronologically(remotePosts));
          },
          (error) => {
            console.warn('Firestore blog subscription error:', error);
            if (!latestPublicPostsSnapshot) {
              notifyPublicPostListeners([]);
            }
          }
        );
      })
      .catch((err) => {
        console.error('Failed to attach Firestore blog subscription:', err);
        if (!latestPublicPostsSnapshot) {
          notifyPublicPostListeners([]);
        }
      });
  };

  void fetchPublishedPostsSummaryViaRest().then((restPosts) => {
    if (stopped) return;
    if (restPosts !== null && !snapshotArrived) {
      notifyPublicPostListeners(restPosts);
      // After immediate summary REST paint, hydrate live Firestore sync in background
      attachTimer = setTimeout(attachLiveFirestore, 250);
    } else if (!snapshotArrived) {
      attachLiveFirestore();
    }
  });

  publicPostsTearDown = () => {
    stopped = true;
    if (attachTimer) {
      clearTimeout(attachTimer);
      attachTimer = null;
    }
    unsubFirestore();
    publicPostsTearDown = null;
  };
}

/**
 * Real-time subscription to blog posts stored in Cloud Firestore `/posts`.
 * Public mode streams lightweight REST summaries immediately before attaching filtered live sync.
 */
export const subscribeToBlogPosts = (
  callback: (posts: BlogPost[]) => void,
  includeDrafts: boolean = false
): (() => void) => {
  purgeLocalBlogPosts();

  if (!includeDrafts) {
    publicPostListeners.add(callback);
    if (latestPublicPostsSnapshot !== null) {
      callback(latestPublicPostsSnapshot);
    }
    startSharedPublicBlogSubscription();

    return () => {
      publicPostListeners.delete(callback);
      if (publicPostListeners.size === 0 && publicPostsTearDown) {
        publicPostsTearDown();
      }
    };
  }

  let cancelled = false;
  let unsubscribe = () => {};

  Promise.all([initFirestoreAsync(), import('firebase/firestore')])
    .then(([db, { collection, onSnapshot }]) => {
      if (cancelled) return;
      if (!db) {
        callback([]);
        return;
      }

      const postsCol = collection(db, 'posts');
      unsubscribe = onSnapshot(
        postsCol,
        (snapshot) => {
          const remotePosts: BlogPost[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data() as BlogPost;
            const post: BlogPost = {
              ...data,
              id: docSnap.id,
              views: typeof data.views === 'number' ? data.views : 0
            };
            if (post.status === 'published') {
              fullPostCacheById.set(post.id, post);
            }
            remotePosts.push(post);
          });

          callback(sortPostsChronologically(remotePosts));
        },
        (error) => {
          console.warn('Firestore blog subscription error:', error);
          callback([]);
        }
      );
    })
    .catch((err) => {
      console.error('Failed to attach Firestore blog subscription:', err);
      callback([]);
    });

  return () => {
    cancelled = true;
    unsubscribe();
  };
};

/**
 * Real-time subscription to a single post by slug or ID from Cloud Firestore.
 */
export const subscribeToBlogPost = (
  slugOrId: string,
  callback: (post: BlogPost | null) => void,
  includeDraft: boolean = false
): (() => void) => {
  if (!includeDraft) {
    void fetchPublishedPostBySlugViaRest(slugOrId).then((fastPost) => {
      if (fastPost) {
        callback(fastPost);
      }
    });
  }

  return subscribeToBlogPosts((allPosts) => {
    const found = allPosts.find((p) => p.slug === slugOrId || p.id === slugOrId);
    if (!found) {
      callback(null);
      return;
    }
    if (!includeDraft && found.status !== 'published') {
      callback(null);
      return;
    }
    callback(found);
  }, includeDraft);
};

/**
 * Fetches blog posts once from Cloud Firestore (authoritative).
 */
export const getBlogPosts = async (includeDrafts: boolean = false): Promise<BlogPost[]> => {
  purgeLocalBlogPosts();
  const [db, firestoreMod] = await Promise.all([
    initFirestoreAsync(),
    import('firebase/firestore')
  ]);
  if (!db) return [];

  const { collection, getDocs, query, where } = firestoreMod;

  try {
    const postsSource = includeDrafts
      ? collection(db, 'posts')
      : query(collection(db, 'posts'), where('status', '==', 'published'));
    const snap = await getDocs(postsSource);
    const remotePosts: BlogPost[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as BlogPost;
      remotePosts.push({
        ...data,
        id: docSnap.id,
        views: typeof data.views === 'number' ? data.views : 0
      });
    });

    return sortPostsChronologically(remotePosts);
  } catch (err) {
    console.warn('Could not read posts from Firestore:', err);
    return [];
  }
};

/**
 * Fetches a single blog post by slug or ID from Cloud Firestore.
 */
export const getBlogPostBySlug = async (
  slugOrId: string,
  includeDraft: boolean = false
): Promise<BlogPost | null> => {
  if (!includeDraft) {
    const fastRest = await fetchPublishedPostBySlugViaRest(slugOrId);
    if (fastRest) return fastRest;
  }

  const allPosts = await getBlogPosts(includeDraft);
  const found = allPosts.find((p) => p.slug === slugOrId || p.id === slugOrId);
  if (!found) return null;
  if (!includeDraft && found.status !== 'published') return null;
  return found;
};

/**
 * Ensures the article's URL slug is unique across existing Firestore posts.
 */
export const ensureUniqueSlug = (
  candidateSlug: string,
  currentPostId: string,
  existingPosts: Array<{ id: string; slug: string }>
): string => {
  const base = generateSlug(candidateSlug);
  const taken = new Set(
    existingPosts
      .filter((p) => p.id !== currentPostId)
      .map((p) => p.slug.toLowerCase())
  );

  if (!taken.has(base)) return base;

  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) {
    suffix++;
  }
  return `${base}-${suffix}`;
};

/**
 * Validates and prepares a BlogPost payload before persisting to Firestore.
 * Pure helper usable both at runtime and in unit tests.
 */
export const prepareBlogPostPayload = (
  post: BlogPost,
  existingPosts: Array<{ id: string; slug: string }> = []
): { ok: true; post: BlogPost; payloadBytes: number } | { ok: false; error: string } => {
  if (!post.title || !post.title.trim()) {
    return { ok: false, error: 'Article title is required.' };
  }

  const sanitized = sanitizePostThumbnail(post);

  const contentText = extractPlainTextExcerpt(sanitized.content || '', 500);
  if (!contentText) {
    return { ok: false, error: 'Article content cannot be empty.' };
  }

  let resolvedPublishedAt = sanitized.publishedAt || '';
  if (sanitized.status === 'published' && !isValidDateString(resolvedPublishedAt)) {
    resolvedPublishedAt = new Date().toISOString();
  }

  const uniqueSlug = ensureUniqueSlug(
    sanitized.slug || sanitized.title,
    sanitized.id,
    existingPosts
  );

  const normalizedStorageMode = normalizeBlogStorageMode(sanitized.thumbnailStorageMode);
  const normalizedTags = Array.isArray(sanitized.tags)
    ? sanitized.tags
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim())
    : undefined;

  const authorId =
    typeof sanitized.author?.id === 'string' && sanitized.author.id.trim()
      ? sanitized.author.id.trim()
      : undefined;
  const authorPhotoUrl = sanitizeAuthorPhotoUrl(sanitized.author?.photoUrl);
  const authorEmail =
    typeof sanitized.author?.email === 'string' && sanitized.author.email.trim()
      ? sanitized.author.email.trim()
      : undefined;

  const rawPayload: BlogPost = {
    ...sanitized,
    id: sanitized.id || `post_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: sanitized.title.trim(),
    slug: uniqueSlug,
    excerpt: getArticleCardExcerpt(sanitized, 160),
    content: sanitized.content || '',
    thumbnailUrl: sanitized.thumbnailUrl || '',
    thumbnailAlt: (sanitized.thumbnailAlt || `${sanitized.title.trim()} – Featured Image`).trim(),
    thumbnailIsCustomOverride: Boolean(sanitized.thumbnailIsCustomOverride),
    category: (sanitized.category || '').trim() || 'General News',
    author: {
      ...(authorId ? { id: authorId } : {}),
      name: sanitized.author?.name?.trim() || 'ISEZERANO Editorial',
      role: sanitized.author?.role?.trim() || 'Administrator',
      ...(authorPhotoUrl
        ? { photoUrl: authorPhotoUrl }
        : typeof sanitized.author?.photoUrl === 'string'
        ? { photoUrl: '' }
        : {}),
      ...(authorEmail ? { email: authorEmail } : {})
    },
    publishedAt: resolvedPublishedAt,
    updatedAt: new Date().toISOString(),
    status: sanitized.status === 'published' ? 'published' : 'draft',
    readTimeMinutes: calculateReadingTime(sanitized.content || ''),
    views: typeof sanitized.views === 'number' && sanitized.views >= 0 ? sanitized.views : 0
  };

  if (normalizedStorageMode) {
    rawPayload.thumbnailStorageMode = normalizedStorageMode;
  } else {
    delete rawPayload.thumbnailStorageMode;
  }

  if (normalizedTags) {
    rawPayload.tags = normalizedTags;
  } else {
    delete rawPayload.tags;
  }

  const payload = stripUndefinedForFirestore(rawPayload);

  const payloadBytes = estimateUtf8Bytes(payload);
  if (payloadBytes > MAX_FIRESTORE_POST_BYTES) {
    const kb = Math.round(payloadBytes / 1024);
    const maxKb = Math.round(MAX_FIRESTORE_POST_BYTES / 1024);
    return {
      ok: false,
      error: `Article size (${kb} KB) exceeds Firestore's safe single-document ceiling (${maxKb} KB). Reduce the number of embedded images inside the article body.`
    };
  }

  return { ok: true, post: payload, payloadBytes };
};

/**
 * Creates or updates a blog post directly in Cloud Firestore `/posts/{postId}`.
 * Strictly restricted to verified Admin twizerefelix90@gmail.com.
 */
export const saveBlogPost = async (
  post: BlogPost,
  _adminUid?: string
): Promise<{ success: boolean; post?: BlogPost; error?: string }> => {
  const adminCheck = await verifyCurrentAdminAuthAsync();
  if (!adminCheck.ok) {
    return { success: false, error: adminCheck.error };
  }

  const [db, firestoreMod] = await Promise.all([
    initFirestoreAsync(),
    import('firebase/firestore')
  ]);
  if (!db) {
    return {
      success: false,
      error: 'Cloud Firestore is not connected. Check Firebase configuration.'
    };
  }

  const { collection, doc, getDocs, setDoc } = firestoreMod;

  let existingPosts: Array<{ id: string; slug: string }> = [];
  try {
    const snap = await getDocs(collection(db, 'posts'));
    snap.forEach((docSnap) => {
      const data = docSnap.data() as Partial<BlogPost>;
      existingPosts.push({ id: docSnap.id, slug: data.slug || docSnap.id });
    });
  } catch {
    // Non-fatal if collection read fails; preparation still validates payload
  }

  const prepared = prepareBlogPostPayload(post, existingPosts);
  if (!prepared.ok) {
    return { success: false, error: prepared.error };
  }

  try {
    const docRef = doc(db, 'posts', prepared.post.id);
    const firestorePayload = stripUndefinedForFirestore(prepared.post);
    await setDoc(docRef, firestorePayload, { merge: true });
    if (firestorePayload.status === 'published') {
      fullPostCacheById.set(firestorePayload.id, firestorePayload);
    } else {
      fullPostCacheById.delete(firestorePayload.id);
    }
    purgeLocalBlogPosts();
    return { success: true, post: firestorePayload };
  } catch (err: unknown) {
    console.error('Firestore saveBlogPost failed:', err);
    const msg =
      err instanceof Error
        ? err.message
        : 'Failed to save article to Cloud Firestore. Ensure you are signed in as twizerefelix90@gmail.com.';
    return { success: false, error: msg };
  }
};

/**
 * Updates only publication status ('published' or 'draft') on an existing post.
 */
export const setBlogPostPublicationStatus = async (
  post: BlogPost,
  targetStatus: 'published' | 'draft'
): Promise<{ success: boolean; post?: BlogPost; error?: string }> => {
  const updated: BlogPost = {
    ...post,
    status: targetStatus,
    publishedAt:
      targetStatus === 'published'
        ? isValidDateString(post.publishedAt)
          ? post.publishedAt
          : new Date().toISOString()
        : post.publishedAt || '',
    updatedAt: new Date().toISOString()
  };

  return saveBlogPost(updated);
};

/**
 * Permanently deletes a blog post from Cloud Firestore `/posts/{postId}`.
 * Strictly restricted to verified Admin twizerefelix90@gmail.com.
 */
export const deleteBlogPost = async (
  postId: string,
  _adminUid?: string
): Promise<{ success: boolean; error?: string }> => {
  const adminCheck = await verifyCurrentAdminAuthAsync();
  if (!adminCheck.ok) {
    return { success: false, error: adminCheck.error };
  }

  const [db, firestoreMod] = await Promise.all([
    initFirestoreAsync(),
    import('firebase/firestore')
  ]);
  if (!db) {
    return { success: false, error: 'Cloud Firestore is not connected.' };
  }

  const { doc, deleteDoc } = firestoreMod;

  try {
    await deleteDoc(doc(db, 'posts', postId));
    fullPostCacheById.delete(postId);
    purgeLocalBlogPosts();
    return { success: true };
  } catch (err: unknown) {
    console.error('Could not delete post from Firestore:', err);
    const msg =
      err instanceof Error
        ? err.message
        : 'Failed to delete article from Cloud Firestore.';
    return { success: false, error: msg };
  }
};

/**
 * Atomically increments the public view counter (+1) on a published post in Firestore.
 * Matches firestore.rules rule requiring affectedKeys().hasOnly(['views']) and +1 delta.
 */
export const incrementPostViews = async (postId: string): Promise<number | null> => {
  if (!postId) return null;
  const [db, firestoreMod] = await Promise.all([
    initFirestoreAsync(),
    import('firebase/firestore')
  ]);
  if (!db) return null;

  const { doc, getDoc, updateDoc, increment } = firestoreMod;

  try {
    const docRef = doc(db, 'posts', postId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return null;

    const currentViews = snap.data()?.views;
    const nextViews = typeof currentViews === 'number' && currentViews >= 0 ? currentViews + 1 : 1;
    if (typeof currentViews !== 'number') {
      await updateDoc(docRef, { views: 1 });
    } else {
      await updateDoc(docRef, { views: increment(1) });
    }

    const cachedPost = fullPostCacheById.get(postId);
    if (cachedPost) {
      fullPostCacheById.set(postId, { ...cachedPost, views: nextViews });
    }
    if (latestPublicPostsSnapshot) {
      const updatedSnapshot = latestPublicPostsSnapshot.map((p) =>
        p.id === postId ? { ...p, views: nextViews } : p
      );
      notifyPublicPostListeners(updatedSnapshot);
    }

    return nextViews;
  } catch (err) {
    console.warn('Firestore view counter update skipped:', err);
    return null;
  }
};

/**
 * Loads an image File into an HTMLImageElement cleanly for canvas compression.
 */
const loadImageFromFile = (file: File): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not decode the selected image file.'));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error('Could not read the selected image file from device.'));
    reader.readAsDataURL(file);
  });
};

/**
 * Adaptively compresses an image via <canvas> into a persistent Data URI guaranteed to stay <= targetMaxBytes.
 */
export const compressImageToPersistentDataUri = async (
  file: File,
  targetMaxBytes: number = MAX_EMBEDDED_THUMBNAIL_BYTES,
  preferJpeg: boolean = false
): Promise<{ dataUri: string; byteSize: number }> => {
  if (file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')) {
    const svgUri = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error('Could not read SVG file.'));
      reader.readAsDataURL(file);
    });
    const bytes = estimateUtf8Bytes(svgUri);
    if (bytes > targetMaxBytes) {
      throw new Error(
        `SVG image (${Math.round(bytes / 1024)} KB) exceeds the ${Math.round(targetMaxBytes / 1024)} KB Firestore budget.`
      );
    }
    return { dataUri: svgUri, byteSize: bytes };
  }

  const img = await loadImageFromFile(file);
  const dimensionSteps = [1200, 1080, 900, 720, 560, 420];
  const qualitySteps = [0.84, 0.72, 0.6, 0.48, 0.36];
  const mightHaveAlpha =
    !preferJpeg &&
    (file.type === 'image/png' || /\.png$/i.test(file.name));

  let hasTransparency = false;
  if (mightHaveAlpha) {
    try {
      const probeCanvas = document.createElement('canvas');
      const pw = Math.min(64, Math.max(1, img.naturalWidth || img.width || 64));
      const ph = Math.min(64, Math.max(1, img.naturalHeight || img.height || 64));
      probeCanvas.width = pw;
      probeCanvas.height = ph;
      const pCtx = probeCanvas.getContext('2d');
      if (pCtx) {
        pCtx.drawImage(img, 0, 0, pw, ph);
        const data = pCtx.getImageData(0, 0, pw, ph).data;
        for (let i = 3; i < data.length; i += 4) {
          if (data[i] < 245) {
            hasTransparency = true;
            break;
          }
        }
      }
    } catch {
      hasTransparency = false;
    }
  }

  let bestUri = '';
  let bestBytes = Infinity;

  for (const maxDim of dimensionSteps) {
    let width = img.naturalWidth || img.width || maxDim;
    let height = img.naturalHeight || img.height || maxDim;
    if (width > maxDim || height > maxDim) {
      if (width > height) {
        height = Math.max(1, Math.round((height * maxDim) / width));
        width = maxDim;
      } else {
        width = Math.max(1, Math.round((width * maxDim) / height));
        height = maxDim;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas context is unavailable for image optimization.');
    }

    ctx.fillStyle = '#ffffff';
    if (!hasTransparency) {
      ctx.fillRect(0, 0, width, height);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    // Always output JPEG or PNG (never WebP) so WhatsApp, Facebook, Telegram, and LinkedIn render previews reliably
    const mimeCandidates = hasTransparency
      ? ['image/png', 'image/jpeg']
      : ['image/jpeg', 'image/png'];

    for (const mime of mimeCandidates) {
      for (const quality of qualitySteps) {
        const uri = canvas.toDataURL(mime, quality);
        if (!uri.startsWith(`data:${mime}`)) continue;
        const bytes = estimateUtf8Bytes(uri);
        if (bytes < bestBytes) {
          bestBytes = bytes;
          bestUri = uri;
        }
        if (bytes <= targetMaxBytes) {
          return { dataUri: uri, byteSize: bytes };
        }
      }
    }
  }

  if (bestUri && bestBytes <= targetMaxBytes) {
    return { dataUri: bestUri, byteSize: bestBytes };
  }

  throw new Error(
    `Could not compress image under ${Math.round(targetMaxBytes / 1024)} KB while keeping readable quality. Try a different image.`
  );
};

/**
 * Prepares an optimized binary Blob for Firebase Storage upload (when bucket is provisioned).
 */
const optimizeForCloudStorage = async (
  file: File,
  maxDimension: number = 1600
): Promise<{ blob: Blob | File; contentType: string; ext: string }> => {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    file.type === 'image/svg+xml' ||
    file.name.toLowerCase().endsWith('.svg')
  ) {
    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    return { blob: file, contentType: file.type || 'image/jpeg', ext };
  }

  try {
    const img = await loadImageFromFile(file);
    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;

    if (width > maxDimension || height > maxDimension) {
      if (width > height) {
        height = Math.round((height * maxDimension) / width);
        width = maxDimension;
      } else {
        width = Math.round((width * maxDimension) / height);
        height = maxDimension;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      return { blob: file, contentType: file.type || 'image/jpeg', ext };
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    const isPng = file.type === 'image/png' || file.name.toLowerCase().endsWith('.png');
    const isWebpInput = file.type === 'image/webp' || /\.webp$/i.test(file.name);
    const outputType = isPng ? 'image/png' : 'image/jpeg';
    const ext = isPng ? 'png' : 'jpg';

    return await new Promise((resolve) => {
      canvas.toBlob(
        (blob) => {
          if (blob && (isWebpInput || blob.size < file.size)) {
            resolve({ blob, contentType: outputType, ext });
          } else {
            const origExt = file.name.split('.').pop()?.toLowerCase() || ext;
            resolve({ blob: file, contentType: file.type || outputType, ext: origExt });
          }
        },
        outputType,
        0.86
      );
    });
  } catch {
    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    return { blob: file, contentType: file.type || 'image/jpeg', ext };
  }
};

/**
 * Attempts fast upload to Firebase Cloud Storage; if the bucket is unprovisioned (404 on free Spark plan),
 * automatically compresses the image and returns a persistent Data URI for Firestore storage.
 * Never returns temporary blob: URLs or uses localStorage as permanent storage.
 */
export const uploadAndOptimizeBlogImage = async (
  file: File,
  purpose: 'thumbnail' | 'inline' = 'thumbnail',
  onProgress?: (percent: number, stageText?: string) => void
): Promise<BlogImageUploadResult> => {
  const adminCheck = await verifyCurrentAdminAuthAsync();
  if (!adminCheck.ok) {
    return { success: false, error: adminCheck.error };
  }

  const validMime =
    file.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(file.name);
  if (!validMime) {
    return {
      success: false,
      error: 'Invalid file type. Please choose a JPG, PNG, WebP, GIF, or SVG image.'
    };
  }

  if (file.size > 25 * 1024 * 1024) {
    return {
      success: false,
      error: 'Selected image is larger than 25 MB. Please choose a smaller file.'
    };
  }

  onProgress?.(15, 'Inspecting image...');

  const app = await getFirebaseAppAsync();
  const config = getFirebaseConfig();
  const bucketName = config.storageBucket || 'isezerano-news.firebasestorage.app';

  // Step A: Attempt Firebase Storage if not already known to be unprovisioned in this session
  if (app && !storageBucketKnownUnavailable) {
    try {
      onProgress?.(30, 'Checking Firebase Cloud Storage...');
      const { blob, contentType, ext } = await optimizeForCloudStorage(file, 1600);
      const { getStorage, ref, uploadBytesResumable, getDownloadURL } = await import('firebase/storage');
      const storage = getStorage(app, `gs://${bucketName}`);
      try {
        storage.maxUploadRetryTime = 4500;
        storage.maxOperationRetryTime = 4500;
      } catch {
        // ignore
      }

      const safeName = file.name
        .replace(/\.[^/.]+$/, '')
        .replace(/[^\w.-]/g, '_')
        .slice(0, 28);
      const prefix = purpose === 'inline' ? 'inline' : 'thumb';
      const storagePath = `posts/${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${safeName}.${ext}`;
      const storageRef = ref(storage, storagePath);

      const uploadUrl = await new Promise<string | null>((resolve) => {
        let settled = false;
        const task = uploadBytesResumable(storageRef, blob, {
          contentType,
          customMetadata: {
            uploadedBy: adminCheck.email || adminCheck.uid || 'admin',
            uploadedAt: new Date().toISOString()
          }
        });

        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          try {
            task.cancel();
          } catch {
            // ignore
          }
          storageBucketKnownUnavailable = true;
          resolve(null);
        }, 4500);

        task.on(
          'state_changed',
          (snapshot) => {
            if (snapshot.totalBytes > 0) {
              const pct = 35 + Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 55);
              onProgress?.(Math.min(90, pct), 'Uploading to Firebase Storage...');
            }
          },
          (err: any) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            const code = err?.code || '';
            const status = err?.status_ || err?.status;
            if (
              code === 'storage/unknown' ||
              code === 'storage/bucket-not-found' ||
              status === 404 ||
              String(err?.message || '').includes('404')
            ) {
              storageBucketKnownUnavailable = true;
            }
            resolve(null);
          },
          async () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            try {
              const url = await getDownloadURL(task.snapshot.ref);
              resolve(url);
            } catch {
              resolve(null);
            }
          }
        );
      });

      if (uploadUrl) {
        onProgress?.(100, 'Uploaded to Firebase Storage');
        return {
          success: true,
          url: uploadUrl,
          storageMode: 'firebase_storage',
          byteSize: blob.size
        };
      }
    } catch {
      storageBucketKnownUnavailable = true;
    }
  }

  // Step B: Cloud Firestore persistent embedded compression (Spark free-plan compatible)
  try {
    onProgress?.(65, 'Optimizing image for persistent Cloud Firestore storage...');
    const targetBytes =
      purpose === 'inline' ? MAX_EMBEDDED_INLINE_IMAGE_BYTES : MAX_EMBEDDED_THUMBNAIL_BYTES;
    const { dataUri, byteSize } = await compressImageToPersistentDataUri(
      file,
      targetBytes,
      purpose === 'thumbnail'
    );
    onProgress?.(100, 'Ready for Cloud Firestore');
    return {
      success: true,
      url: dataUri,
      storageMode: 'firestore_embedded',
      byteSize,
      fallbackNotice: `Firebase Cloud Storage bucket (${bucketName}) is not provisioned on this Firebase project (404). Image was compressed to ${Math.round(byteSize / 1024)} KB and stored directly inside the Cloud Firestore article document.`
    };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to prepare image for upload.'
    };
  }
};

// ==================== BLOG CATEGORY MANAGEMENT ====================
const CATEGORIES_COLLECTION = 'categories';
const CATEGORY_META_DOC = ['siteSettings', 'blog_categories'] as const;

export const generateCategorySlug = (name: string): string => {
  const cleaned = name
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || `category-${Date.now()}`;
};

export const mergeCategoriesForDisplay = (
  firestoreCategories: BlogCategory[],
  isInitialized: boolean,
  posts: Pick<BlogPost, 'category'>[] = []
): BlogCategory[] => {
  const byLowerName = new Map<string, BlogCategory>();

  for (const cat of firestoreCategories) {
    const cleanName = (cat.name || '').trim();
    if (!cleanName) continue;
    byLowerName.set(cleanName.toLowerCase(), {
      ...cat,
      name: cleanName,
      slug: cat.slug || generateCategorySlug(cleanName),
      description: cat.description || ''
    });
  }

  if (!isInitialized) {
    for (const aiCat of DEFAULT_AI_BLOG_CATEGORIES) {
      const key = aiCat.name.toLowerCase();
      if (!byLowerName.has(key)) {
        byLowerName.set(key, { ...aiCat });
      }
    }
  }

  for (const post of posts) {
    const raw = (post.category || '').trim();
    if (!raw || raw.toLowerCase() === 'all categories' || raw.toLowerCase() === 'uncategorized') {
      continue;
    }
    const key = raw.toLowerCase();
    if (!byLowerName.has(key)) {
      const slug = generateCategorySlug(raw);
      byLowerName.set(key, {
        id: `cat_${slug}`,
        name: raw,
        slug,
        description: '',
        isDefault: DEFAULT_AI_BLOG_CATEGORIES.some((d) => d.name.toLowerCase() === key)
      });
    }
  }

  const defaultOrder = new Map(
    DEFAULT_AI_BLOG_CATEGORIES.map((d, idx) => [d.name.toLowerCase(), idx])
  );

  return Array.from(byLowerName.values()).sort((a, b) => {
    const idxA = defaultOrder.get(a.name.toLowerCase());
    const idxB = defaultOrder.get(b.name.toLowerCase());
    if (idxA !== undefined && idxB !== undefined) return idxA - idxB;
    if (idxA !== undefined) return -1;
    if (idxB !== undefined) return 1;
    return a.name.localeCompare(b.name);
  });
};

export const fetchBlogCategoriesViaRest = async (): Promise<{
  rawCategories: BlogCategory[];
  isInitialized: boolean;
} | null> => {
  if (typeof fetch !== 'function') return null;
  const docsUrl = getFirestoreRestDocsUrl();
  if (!docsUrl) return null;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), 5000) : null;

  try {
    const [catsRes, metaRes] = await Promise.all([
      fetch(`${docsUrl}/${CATEGORIES_COLLECTION}?pageSize=100`, {
        cache: 'no-store',
        signal: controller?.signal
      }),
      fetch(`${docsUrl}/${CATEGORY_META_DOC[0]}/${CATEGORY_META_DOC[1]}`, {
        cache: 'no-store',
        signal: controller?.signal
      })
    ]);

    if (!catsRes.ok && !metaRes.ok) return null;

    const rawCategories: BlogCategory[] = [];
    if (catsRes.ok) {
      const catsJson = (await catsRes.json()) as { documents?: any[] };
      if (Array.isArray(catsJson?.documents)) {
        for (const docObj of catsJson.documents) {
          const data = decodeFirestoreRestDocument(docObj);
          if (data && typeof data.name === 'string' && data.name.trim()) {
            rawCategories.push({
              id: String(data.id || ''),
              name: data.name.trim(),
              slug: data.slug || generateCategorySlug(data.name),
              description: data.description || '',
              isDefault: Boolean(data.isDefault),
              createdAt: data.createdAt,
              updatedAt: data.updatedAt
            });
          }
        }
      }
    }

    let isInitialized = false;
    if (metaRes.ok) {
      const metaJson = await metaRes.json();
      const metaDecoded = decodeFirestoreRestDocument(metaJson);
      isInitialized = Boolean(metaDecoded?.initialized);
    }

    return { rawCategories, isInitialized };
  } catch {
    return null;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
};

export const getBlogCategories = async (
  postsForDiscovery?: Pick<BlogPost, 'category'>[]
): Promise<{ categories: BlogCategory[]; isInitialized: boolean }> => {
  const restResult = await fetchBlogCategoriesViaRest();
  if (restResult) {
    return {
      categories: mergeCategoriesForDisplay(
        restResult.rawCategories,
        restResult.isInitialized,
        postsForDiscovery || []
      ),
      isInitialized: restResult.isInitialized
    };
  }

  const [db, firestoreMod] = await Promise.all([
    initFirestoreAsync(),
    import('firebase/firestore')
  ]);
  if (!db) {
    return {
      categories: mergeCategoriesForDisplay([], false, postsForDiscovery || []),
      isInitialized: false
    };
  }

  const { collection, doc, getDoc, getDocs } = firestoreMod;

  try {
    const [catSnap, metaSnap] = await Promise.all([
      getDocs(collection(db, CATEGORIES_COLLECTION)),
      getDoc(doc(db, CATEGORY_META_DOC[0], CATEGORY_META_DOC[1]))
    ]);

    const firestoreCats: BlogCategory[] = [];
    catSnap.forEach((docSnap) => {
      const data = docSnap.data() as Partial<BlogCategory>;
      if (data.name && data.name.trim()) {
        firestoreCats.push({
          id: docSnap.id,
          name: data.name.trim(),
          slug: data.slug || generateCategorySlug(data.name),
          description: data.description || '',
          isDefault: Boolean(data.isDefault),
          createdAt: data.createdAt,
          updatedAt: data.updatedAt
        });
      }
    });

    const isInitialized = Boolean(metaSnap.exists() && metaSnap.data()?.initialized);
    return {
      categories: mergeCategoriesForDisplay(firestoreCats, isInitialized, postsForDiscovery || []),
      isInitialized
    };
  } catch (err) {
    console.warn('Could not fetch blog categories from Firestore:', err);
    return {
      categories: mergeCategoriesForDisplay([], false, postsForDiscovery || []),
      isInitialized: false
    };
  }
};

// Shared categories subscription multiplexer so App, HomeView, and BlogView share one pipeline
const categoryListeners = new Set<(categories: BlogCategory[], isInitialized: boolean) => void>();
let latestCategoriesSnapshot: { categories: BlogCategory[]; isInitialized: boolean } | null = null;
let categoriesTearDown: (() => void) | null = null;

function startSharedCategoriesSubscription(): void {
  if (categoriesTearDown) return;

  let stopped = false;
  let latestCats: BlogCategory[] = [];
  let isInitialized = false;
  let loadedCats = false;
  let loadedMeta = false;
  let snapshotArrived = false;
  let attachTimer: ReturnType<typeof setTimeout> | null = null;
  let unsubCats = () => {};
  let unsubMeta = () => {};

  const emit = () => {
    if (stopped || (!loadedCats && !loadedMeta)) return;
    const merged = mergeCategoriesForDisplay(latestCats, isInitialized, []);
    latestCategoriesSnapshot = { categories: merged, isInitialized };
    categoryListeners.forEach((fn) => fn(merged, isInitialized));
  };

  const attachLiveFirestore = () => {
    if (stopped) return;
    Promise.all([initFirestoreAsync(), import('firebase/firestore')])
      .then(([db, { collection, doc, onSnapshot }]) => {
        if (stopped || !db) {
          if (!latestCategoriesSnapshot) {
            const fallback = mergeCategoriesForDisplay([], false, []);
            latestCategoriesSnapshot = { categories: fallback, isInitialized: false };
            categoryListeners.forEach((fn) => fn(fallback, false));
          }
          return;
        }

        unsubCats = onSnapshot(
          collection(db, CATEGORIES_COLLECTION),
          (snapshot) => {
            snapshotArrived = true;
            const list: BlogCategory[] = [];
            snapshot.forEach((docSnap) => {
              const data = docSnap.data() as Partial<BlogCategory>;
              if (data.name && data.name.trim()) {
                list.push({
                  id: docSnap.id,
                  name: data.name.trim(),
                  slug: data.slug || generateCategorySlug(data.name),
                  description: data.description || '',
                  isDefault: Boolean(data.isDefault),
                  createdAt: data.createdAt,
                  updatedAt: data.updatedAt
                });
              }
            });
            latestCats = list;
            loadedCats = true;
            emit();
          },
          (error) => {
            console.warn('Firestore categories subscription error:', error);
            loadedCats = true;
            emit();
          }
        );

        unsubMeta = onSnapshot(
          doc(db, CATEGORY_META_DOC[0], CATEGORY_META_DOC[1]),
          (docSnap) => {
            snapshotArrived = true;
            isInitialized = Boolean(docSnap.exists() && docSnap.data()?.initialized);
            loadedMeta = true;
            emit();
          },
          () => {
            loadedMeta = true;
            emit();
          }
        );
      })
      .catch((err) => {
        console.warn('Failed to subscribe to blog categories:', err);
        if (!latestCategoriesSnapshot) {
          const fallback = mergeCategoriesForDisplay([], false, []);
          latestCategoriesSnapshot = { categories: fallback, isInitialized: false };
          categoryListeners.forEach((fn) => fn(fallback, false));
        }
      });
  };

  void fetchBlogCategoriesViaRest().then((rest) => {
    if (stopped) return;
    if (rest && !snapshotArrived) {
      latestCats = rest.rawCategories;
      isInitialized = rest.isInitialized;
      loadedCats = true;
      loadedMeta = true;
      emit();
      attachTimer = setTimeout(attachLiveFirestore, 300);
    } else if (!snapshotArrived) {
      attachLiveFirestore();
    }
  });

  categoriesTearDown = () => {
    stopped = true;
    if (attachTimer) {
      clearTimeout(attachTimer);
      attachTimer = null;
    }
    unsubCats();
    unsubMeta();
    categoriesTearDown = null;
  };
}

export const subscribeToBlogCategories = (
  callback: (categories: BlogCategory[], isInitialized: boolean) => void
): (() => void) => {
  categoryListeners.add(callback);
  if (latestCategoriesSnapshot) {
    callback(latestCategoriesSnapshot.categories, latestCategoriesSnapshot.isInitialized);
  }
  startSharedCategoriesSubscription();

  return () => {
    categoryListeners.delete(callback);
    if (categoryListeners.size === 0 && categoriesTearDown) {
      categoriesTearDown();
    }
  };
};

export const ensureCategoriesInitializedForAdmin = async (
  posts: Pick<BlogPost, 'category'>[] = []
): Promise<{ success: boolean; error?: string }> => {
  const authCheck = await verifyCurrentAdminAuthAsync();
  if (!authCheck.ok) {
    return { success: false, error: authCheck.error };
  }

  const [db, firestoreMod] = await Promise.all([
    initFirestoreAsync(),
    import('firebase/firestore')
  ]);
  if (!db) {
    return { success: false, error: 'Cloud Firestore is not connected.' };
  }

  const { collection, doc, getDoc, getDocs, writeBatch } = firestoreMod;

  try {
    const metaRef = doc(db, CATEGORY_META_DOC[0], CATEGORY_META_DOC[1]);
    const metaSnap = await getDoc(metaRef);
    if (metaSnap.exists() && metaSnap.data()?.initialized) {
      return { success: true };
    }

    const catSnap = await getDocs(collection(db, CATEGORIES_COLLECTION));
    const existingCats: BlogCategory[] = [];
    catSnap.forEach((docSnap) => {
      const data = docSnap.data() as Partial<BlogCategory>;
      if (data.name) {
        existingCats.push({
          id: docSnap.id,
          name: data.name.trim(),
          slug: data.slug || generateCategorySlug(data.name),
          description: data.description || '',
          isDefault: Boolean(data.isDefault)
        });
      }
    });

    const initialList = mergeCategoriesForDisplay(existingCats, false, posts);
    const now = new Date().toISOString();
    const batch = writeBatch(db);

    for (const cat of initialList) {
      const ref = doc(db, CATEGORIES_COLLECTION, cat.id);
      batch.set(
        ref,
        {
          id: cat.id,
          name: cat.name,
          slug: cat.slug,
          description: cat.description || '',
          isDefault: Boolean(cat.isDefault),
          createdAt: cat.createdAt || now,
          updatedAt: now
        },
        { merge: true }
      );
    }

    batch.set(
      metaRef,
      {
        initialized: true,
        updatedAt: now,
        updatedBy: authCheck.email || 'admin'
      },
      { merge: true }
    );

    await batch.commit();
    return { success: true };
  } catch (err: unknown) {
    console.error('Failed to initialize blog categories:', err);
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to initialize categories in Firestore.'
    };
  }
};

export const validateCategoryInput = (
  name: string,
  existingCategories: BlogCategory[],
  editingCategoryId?: string
): { valid: true; trimmedName: string; slug: string } | { valid: false; error: string } => {
  const trimmedName = name.trim();
  if (!trimmedName) {
    return { valid: false, error: 'Category name cannot be empty.' };
  }
  if (trimmedName.toLowerCase() === 'all categories') {
    return { valid: false, error: '"All Categories" is reserved for filtering.' };
  }
  if (trimmedName.length > 60) {
    return { valid: false, error: 'Category name must be 60 characters or fewer.' };
  }

  const duplicate = existingCategories.find(
    (c) =>
      c.id !== editingCategoryId &&
      c.name.trim().toLowerCase() === trimmedName.toLowerCase()
  );
  if (duplicate) {
    return { valid: false, error: `A category named "${duplicate.name}" already exists.` };
  }

  return {
    valid: true,
    trimmedName,
    slug: generateCategorySlug(trimmedName)
  };
};

export const saveBlogCategory = async (
  input: {
    id?: string;
    name: string;
    description: string;
    previousName?: string;
    isDefault?: boolean;
  },
  currentCategories: BlogCategory[],
  allPosts: BlogPost[] = []
): Promise<{ success: boolean; category?: BlogCategory; updatedPostsCount?: number; error?: string }> => {
  const authCheck = await verifyCurrentAdminAuthAsync();
  if (!authCheck.ok) {
    return { success: false, error: authCheck.error };
  }

  const validation = validateCategoryInput(input.name, currentCategories, input.id);
  if (!validation.valid) {
    return { success: false, error: validation.error };
  }

  const [db, firestoreMod] = await Promise.all([
    initFirestoreAsync(),
    import('firebase/firestore')
  ]);
  if (!db) {
    return { success: false, error: 'Cloud Firestore is not connected.' };
  }

  const { doc, setDoc, updateDoc } = firestoreMod;

  const initRes = await ensureCategoriesInitializedForAdmin(allPosts);
  if (!initRes.success) {
    return { success: false, error: initRes.error };
  }

  const now = new Date().toISOString();
  const catId = input.id || `cat_${validation.slug}_${Date.now().toString(36).slice(-4)}`;
  const categoryDoc: BlogCategory = {
    id: catId,
    name: validation.trimmedName,
    slug: validation.slug,
    description: (input.description || '').trim(),
    isDefault: Boolean(input.isDefault),
    updatedAt: now
  };

  if (!input.id) {
    categoryDoc.createdAt = now;
  }

  try {
    await setDoc(doc(db, CATEGORIES_COLLECTION, catId), categoryDoc, { merge: true });

    let updatedPostsCount = 0;
    const oldName = (input.previousName || '').trim();
    if (oldName && oldName !== validation.trimmedName) {
      const affected = allPosts.filter(
        (p) => (p.category || '').trim().toLowerCase() === oldName.toLowerCase()
      );
      for (const post of affected) {
        await updateDoc(doc(db, 'posts', post.id), {
          category: validation.trimmedName,
          updatedAt: now
        });
        updatedPostsCount += 1;
      }
    }

    return { success: true, category: categoryDoc, updatedPostsCount };
  } catch (err: unknown) {
    console.error('Failed to save blog category:', err);
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to save category in Cloud Firestore.'
    };
  }
};

export const deleteBlogCategory = async (
  category: BlogCategory,
  allPosts: BlogPost[] = [],
  reassignToCategory?: string
): Promise<{ success: boolean; reassignedCount?: number; error?: string }> => {
  const authCheck = await verifyCurrentAdminAuthAsync();
  if (!authCheck.ok) {
    return { success: false, error: authCheck.error };
  }

  const [db, firestoreMod] = await Promise.all([
    initFirestoreAsync(),
    import('firebase/firestore')
  ]);
  if (!db) {
    return { success: false, error: 'Cloud Firestore is not connected.' };
  }

  const { deleteDoc, doc, updateDoc } = firestoreMod;

  const initRes = await ensureCategoriesInitializedForAdmin(allPosts);
  if (!initRes.success) {
    return { success: false, error: initRes.error };
  }

  try {
    await deleteDoc(doc(db, CATEGORIES_COLLECTION, category.id));

    let reassignedCount = 0;
    const targetCategory = (reassignToCategory || '').trim();
    if (targetCategory && targetCategory.toLowerCase() !== category.name.toLowerCase()) {
      const affected = allPosts.filter(
        (p) => (p.category || '').trim().toLowerCase() === category.name.toLowerCase()
      );
      const now = new Date().toISOString();
      for (const post of affected) {
        await updateDoc(doc(db, 'posts', post.id), {
          category: targetCategory,
          updatedAt: now
        });
        reassignedCount += 1;
      }
    }

    return { success: true, reassignedCount };
  } catch (err: unknown) {
    console.error('Failed to delete blog category:', err);
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to delete category in Cloud Firestore.'
    };
  }
};

export const updatePostCategory = async (
  postId: string,
  newCategory: string
): Promise<{ success: boolean; error?: string }> => {
  const authCheck = await verifyCurrentAdminAuthAsync();
  if (!authCheck.ok) {
    return { success: false, error: authCheck.error };
  }

  const cleanCat = newCategory.trim();
  if (!cleanCat) {
    return { success: false, error: 'Please select a valid category.' };
  }

  const [db, firestoreMod] = await Promise.all([
    initFirestoreAsync(),
    import('firebase/firestore')
  ]);
  if (!db) {
    return { success: false, error: 'Cloud Firestore is not connected.' };
  }

  const { doc, updateDoc } = firestoreMod;

  try {
    await updateDoc(doc(db, 'posts', postId), {
      category: cleanCat,
      updatedAt: new Date().toISOString()
    });
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to update article category.'
    };
  }
};
