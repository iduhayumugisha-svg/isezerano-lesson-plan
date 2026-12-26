import { initFirestoreAsync } from '../config/firebase';

export const LESSON_PLAN_STATS_COLLECTION = 'lesson_plan_stats';
export const LESSON_PLAN_SUMMARY_DOC = 'summary';
export const LESSON_PLAN_DAILY_COLLECTION = 'lesson_plan_stats_daily';

const LP_LOCAL_CACHE_KEY = 'isezerano_lp_analytics_cache_v1';
const LP_SESSION_VIEWED_KEY = 'isezerano_lp_session_viewed_v1';
const LP_UV_DAY_KEY = 'isezerano_lp_uv_day_v1';
const LP_UV_EVER_KEY = 'isezerano_lp_uv_ever_v1';

// 30-minute session deduplication window so re-renders, tab switches (/create <-> /saved),
// React StrictMode double mounts, and page refreshes inside the same visit never inflate views.
export const LESSON_PLAN_SESSION_DEDUPE_MS = 30 * 60 * 1000;

export interface LessonPlanSummaryStats {
  totalViews: number;
  uniqueVisitors: number;
  updatedAt: string;
}

export interface LessonPlanDailyStats {
  dateKey: string; // YYYY-MM-DD (Africa/Kigali)
  monthKey: string; // YYYY-MM
  views: number;
  uniqueVisitors: number;
  updatedAt: string;
}

export interface LessonPlanMonthlyRollup {
  monthKey: string; // YYYY-MM
  label: string; // e.g. Dec 2026
  views: number;
  uniqueVisitors: number; // sum of daily unique visitors (labeled honestly in UI)
  activeDays: number;
}

export interface LessonPlanAdminAnalytics {
  summary: LessonPlanSummaryStats;
  todayDateKey: string;
  currentMonthKey: string;
  todayViews: number;
  todayUniqueVisitors: number;
  thisMonthViews: number;
  dailyRows: LessonPlanDailyStats[];
  monthlyRollups: LessonPlanMonthlyRollup[];
  dataSource: 'firestore' | 'local_fallback';
  error?: string;
}

interface LocalAnalyticsCache {
  summary: LessonPlanSummaryStats;
  daily: Record<string, LessonPlanDailyStats>;
}

const BOT_UA_PATTERN =
  /\b(bot|crawler|spider|crawling|googlebot|bingbot|slurp|duckduckbot|baiduspider|yandexbot|facebookexternalhit|twitterbot|rogerbot|linkedinbot|embedly|quora link preview|showyoubot|outbrain|pinterest|slackbot|vkshare|w3c_validator|whatsapp|telegrambot|discordbot|applebot|semrushbot|ahrefsbot|mj12bot|dotbot|petalbot|bytespider|headlesschrome|phantomjs|puppeteer|playwright|lighthouse|chrome-lighthouse|pagespeed|gtmetrix|pingdom|uptimerobot|statuscake|curl|wget|python-requests|python-urllib|axios|node-fetch|go-http-client|java\/|okhttp|httpclient)\b/i;

// In-memory session guard (survives React StrictMode double mounts even without sessionStorage)
let memoryLastCountedTs = 0;
let memoryInFlight = false;
const statsSubscribers = new Set<(stats: LessonPlanSummaryStats) => void>();

export const __resetLessonPlanAnalyticsForTests = (): void => {
  memoryLastCountedTs = 0;
  memoryInFlight = false;
  statsSubscribers.clear();
};

export const isLikelyBot = (userAgent?: string, webdriver?: boolean): boolean => {
  if (webdriver === true) return true;
  if (typeof userAgent !== 'string') return false;
  const trimmed = userAgent.trim();
  if (!trimmed) return false;
  return BOT_UA_PATTERN.test(trimmed);
};

export const getRwandaDateKey = (date: Date = new Date()): string => {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Kigali',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    const formatted = formatter.format(date);
    if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) {
      return formatted;
    }
  } catch {
    // Fall back to UTC ISO slice when Intl timezone data is unavailable
  }
  return date.toISOString().slice(0, 10);
};

export const getMonthKeyFromDateKey = (dateKey: string): string => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return dateKey.slice(0, 7);
  }
  return new Date().toISOString().slice(0, 7);
};

const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
];

export const formatMonthKeyLabel = (monthKey: string): string => {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const name = MONTH_SHORT_NAMES[monthIdx] || match[2];
  return `${name} ${year}`;
};

export const aggregateMonthlyRollups = (
  dailyRows: LessonPlanDailyStats[]
): LessonPlanMonthlyRollup[] => {
  const buckets = new Map<string, LessonPlanMonthlyRollup>();
  for (const row of dailyRows) {
    if (!row || !/^\d{4}-\d{2}-\d{2}$/.test(row.dateKey)) continue;
    const mKey = /^\d{4}-\d{2}$/.test(row.monthKey)
      ? row.monthKey
      : getMonthKeyFromDateKey(row.dateKey);
    const existing = buckets.get(mKey);
    const views = Number.isFinite(row.views) && row.views > 0 ? Math.floor(row.views) : 0;
    const uniqueVisitors =
      Number.isFinite(row.uniqueVisitors) && row.uniqueVisitors > 0
        ? Math.floor(row.uniqueVisitors)
        : 0;
    if (existing) {
      existing.views += views;
      existing.uniqueVisitors += uniqueVisitors;
      existing.activeDays += views > 0 ? 1 : 0;
    } else {
      buckets.set(mKey, {
        monthKey: mKey,
        label: formatMonthKeyLabel(mKey),
        views,
        uniqueVisitors,
        activeDays: views > 0 ? 1 : 0
      });
    }
  }
  return Array.from(buckets.values()).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
};

const createEmptySummary = (): LessonPlanSummaryStats => ({
  totalViews: 0,
  uniqueVisitors: 0,
  updatedAt: ''
});

const readLocalCache = (): LocalAnalyticsCache => {
  if (typeof localStorage === 'undefined') {
    return { summary: createEmptySummary(), daily: {} };
  }
  try {
    const raw = localStorage.getItem(LP_LOCAL_CACHE_KEY);
    if (!raw) return { summary: createEmptySummary(), daily: {} };
    const parsed = JSON.parse(raw);
    const totalViews =
      typeof parsed?.summary?.totalViews === 'number' && Number.isFinite(parsed.summary.totalViews)
        ? Math.max(0, Math.floor(parsed.summary.totalViews))
        : 0;
    const uniqueVisitors =
      typeof parsed?.summary?.uniqueVisitors === 'number' &&
      Number.isFinite(parsed.summary.uniqueVisitors)
        ? Math.max(0, Math.floor(parsed.summary.uniqueVisitors))
        : 0;
    const updatedAt = typeof parsed?.summary?.updatedAt === 'string' ? parsed.summary.updatedAt : '';
    const daily: Record<string, LessonPlanDailyStats> = {};
    if (parsed?.daily && typeof parsed.daily === 'object') {
      for (const [key, val] of Object.entries(parsed.daily)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !val || typeof val !== 'object') continue;
        const row = val as Partial<LessonPlanDailyStats>;
        daily[key] = {
          dateKey: key,
          monthKey: getMonthKeyFromDateKey(key),
          views: typeof row.views === 'number' && Number.isFinite(row.views) ? Math.max(0, Math.floor(row.views)) : 0,
          uniqueVisitors:
            typeof row.uniqueVisitors === 'number' && Number.isFinite(row.uniqueVisitors)
              ? Math.max(0, Math.floor(row.uniqueVisitors))
              : 0,
          updatedAt: typeof row.updatedAt === 'string' ? row.updatedAt : ''
        };
      }
    }
    return {
      summary: { totalViews, uniqueVisitors, updatedAt },
      daily
    };
  } catch {
    return { summary: createEmptySummary(), daily: {} };
  }
};

const writeLocalCache = (cache: LocalAnalyticsCache): void => {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(LP_LOCAL_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore storage quota errors
  }
};

const notifySubscribers = (summary: LessonPlanSummaryStats): void => {
  statsSubscribers.forEach((cb) => {
    try {
      cb(summary);
    } catch {
      // keep other subscribers alive
    }
  });
};

const hasActiveSessionDedupe = (nowMs: number): boolean => {
  if (memoryLastCountedTs > 0 && nowMs - memoryLastCountedTs < LESSON_PLAN_SESSION_DEDUPE_MS) {
    return true;
  }
  if (typeof sessionStorage !== 'undefined') {
    try {
      const raw = sessionStorage.getItem(LP_SESSION_VIEWED_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const ts = typeof parsed?.ts === 'number' ? parsed.ts : 0;
        if (ts > 0 && nowMs - ts < LESSON_PLAN_SESSION_DEDUPE_MS) {
          memoryLastCountedTs = ts;
          return true;
        }
      }
    } catch {
      // ignore storage errors
    }
  }
  return false;
};

const markSessionCounted = (nowMs: number): void => {
  memoryLastCountedTs = nowMs;
  if (typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.setItem(LP_SESSION_VIEWED_KEY, JSON.stringify({ ts: nowMs }));
    } catch {
      // ignore storage errors
    }
  }
};

const consumeUniqueVisitorFlags = (
  dateKey: string
): { isUniqueToday: boolean; isUniqueEver: boolean } => {
  if (typeof localStorage === 'undefined') {
    return { isUniqueToday: false, isUniqueEver: false };
  }
  let isUniqueToday = false;
  let isUniqueEver = false;
  try {
    const lastDay = localStorage.getItem(LP_UV_DAY_KEY);
    if (lastDay !== dateKey) {
      isUniqueToday = true;
      localStorage.setItem(LP_UV_DAY_KEY, dateKey);
    }
  } catch {
    isUniqueToday = false;
  }
  try {
    const seenEver = localStorage.getItem(LP_UV_EVER_KEY);
    if (seenEver !== '1') {
      isUniqueEver = true;
      localStorage.setItem(LP_UV_EVER_KEY, '1');
    }
  } catch {
    isUniqueEver = false;
  }
  return { isUniqueToday, isUniqueEver };
};

export interface TrackLessonPlanVisitOptions {
  isAdmin?: boolean;
  page?: 'create' | 'saved';
  nowMs?: number;
  userAgent?: string;
  webdriver?: boolean;
  skipRemoteWrite?: boolean;
}

export interface TrackLessonPlanVisitResult {
  counted: boolean;
  reason: 'counted' | 'admin_excluded' | 'bot_excluded' | 'session_deduped' | 'in_flight' | 'non_browser';
  isUniqueToday?: boolean;
  isUniqueEver?: boolean;
  dateKey?: string;
  summary?: LessonPlanSummaryStats;
}

/**
 * Counts one genuine Lesson Preparation visit with zero PII:
 * - Excludes bots / crawlers / headless automation
 * - Excludes signed-in admin preview activity
 * - Deduplicates within a 30-minute session (immune to React re-renders, StrictMode, /create <-> /saved)
 * - Uses anonymous browser-local flags (never transmitted to Firestore) for estimated unique visitors
 * - Writes strictly separate from ordinary newsroom counters (`lesson_plan_stats/summary` & `lesson_plan_stats_daily/{dateKey}`)
 */
export const trackLessonPlanVisit = async (
  opts: TrackLessonPlanVisitOptions = {}
): Promise<TrackLessonPlanVisitResult> => {
  if (typeof window === 'undefined' && opts.userAgent === undefined) {
    return { counted: false, reason: 'non_browser' };
  }

  if (opts.isAdmin) {
    return { counted: false, reason: 'admin_excluded' };
  }

  const ua = opts.userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const wd = opts.webdriver ?? (typeof navigator !== 'undefined' ? Boolean(navigator.webdriver) : false);
  if (isLikelyBot(ua, wd)) {
    return { counted: false, reason: 'bot_excluded' };
  }

  const nowMs = opts.nowMs ?? Date.now();
  if (memoryInFlight) {
    return { counted: false, reason: 'in_flight' };
  }
  if (hasActiveSessionDedupe(nowMs)) {
    return { counted: false, reason: 'session_deduped' };
  }

  // Reserve session marker immediately before async Firestore call to eliminate StrictMode race conditions
  memoryInFlight = true;
  markSessionCounted(nowMs);

  const nowDate = new Date(nowMs);
  const nowIso = nowDate.toISOString();
  const dateKey = getRwandaDateKey(nowDate);
  const monthKey = getMonthKeyFromDateKey(dateKey);
  const { isUniqueToday, isUniqueEver } = consumeUniqueVisitorFlags(dateKey);

  // Update local cache so workspace and offline fallback reflect the genuine visit immediately
  const cache = readLocalCache();
  const updatedSummary: LessonPlanSummaryStats = {
    totalViews: cache.summary.totalViews + 1,
    uniqueVisitors: cache.summary.uniqueVisitors + (isUniqueEver ? 1 : 0),
    updatedAt: nowIso
  };
  const existingDay = cache.daily[dateKey];
  cache.daily[dateKey] = {
    dateKey,
    monthKey,
    views: (existingDay?.views || 0) + 1,
    uniqueVisitors: (existingDay?.uniqueVisitors || 0) + (isUniqueToday ? 1 : 0),
    updatedAt: nowIso
  };
  cache.summary = updatedSummary;
  writeLocalCache(cache);
  notifySubscribers(updatedSummary);

  // Fire optional GA4 event kept distinctly labeled for Lesson Preparation
  if (typeof window !== 'undefined' && typeof (window as any).gtag === 'function') {
    try {
      (window as any).gtag('event', 'lesson_prep_visit', {
        page_path: opts.page === 'saved' ? '/saved' : '/create',
        is_unique_today: isUniqueToday
      });
    } catch {
      // ignore GA4 dispatch errors
    }
  }

  try {
    if (!opts.skipRemoteWrite) {
      const db = await initFirestoreAsync();
      if (db) {
        const { doc, setDoc, increment } = await import('firebase/firestore');
        const summaryRef = doc(db, LESSON_PLAN_STATS_COLLECTION, LESSON_PLAN_SUMMARY_DOC);
        const dailyRef = doc(db, LESSON_PLAN_DAILY_COLLECTION, dateKey);

        await Promise.allSettled([
          setDoc(
            summaryRef,
            {
              totalViews: increment(1),
              uniqueVisitors: increment(isUniqueEver ? 1 : 0),
              updatedAt: nowIso
            },
            { merge: true }
          ),
          setDoc(
            dailyRef,
            {
              dateKey,
              monthKey,
              views: increment(1),
              uniqueVisitors: increment(isUniqueToday ? 1 : 0),
              updatedAt: nowIso
            },
            { merge: true }
          )
        ]);
      }
    }
  } catch {
    // Gracefully keep local cache if Firestore rules aren't deployed yet or network is offline
  } finally {
    memoryInFlight = false;
  }

  return {
    counted: true,
    reason: 'counted',
    isUniqueToday,
    isUniqueEver,
    dateKey,
    summary: updatedSummary
  };
};

const parseFirestoreRestInt = (val: any): number => {
  if (!val || typeof val !== 'object') return 0;
  if ('integerValue' in val) return Math.max(0, Math.floor(Number(val.integerValue) || 0));
  if ('doubleValue' in val) return Math.max(0, Math.floor(Number(val.doubleValue) || 0));
  return 0;
};

const fetchSummaryViaRest = async (): Promise<LessonPlanSummaryStats | null> => {
  if (typeof fetch !== 'function') return null;
  try {
    const res = await fetch(
      `https://firestore.googleapis.com/v1/projects/isezerano-news/databases/(default)/documents/${LESSON_PLAN_STATS_COLLECTION}/${LESSON_PLAN_SUMMARY_DOC}`,
      { method: 'GET', cache: 'no-store' }
    );
    if (!res.ok) return null;
    const json = await res.json();
    const fields = json?.fields;
    if (!fields) return null;
    return {
      totalViews: parseFirestoreRestInt(fields.totalViews),
      uniqueVisitors: parseFirestoreRestInt(fields.uniqueVisitors),
      updatedAt: typeof fields.updatedAt?.stringValue === 'string' ? fields.updatedAt.stringValue : ''
    };
  } catch {
    return null;
  }
};

export const getCachedLessonPlanSummarySync = (): LessonPlanSummaryStats =>
  readLocalCache().summary;

export const getLessonPlanTotalViews = async (): Promise<LessonPlanSummaryStats> => {
  const local = readLocalCache().summary;
  const remoteRest = await fetchSummaryViaRest();
  if (remoteRest) {
    const merged: LessonPlanSummaryStats = {
      totalViews: Math.max(remoteRest.totalViews, local.totalViews),
      uniqueVisitors: Math.max(remoteRest.uniqueVisitors, local.uniqueVisitors),
      updatedAt: remoteRest.updatedAt || local.updatedAt
    };
    const cache = readLocalCache();
    cache.summary = merged;
    writeLocalCache(cache);
    return merged;
  }

  try {
    const db = await initFirestoreAsync();
    if (db) {
      const { doc, getDoc } = await import('firebase/firestore');
      const snap = await getDoc(doc(db, LESSON_PLAN_STATS_COLLECTION, LESSON_PLAN_SUMMARY_DOC));
      if (snap.exists()) {
        const data = snap.data() as Partial<LessonPlanSummaryStats>;
        const remote: LessonPlanSummaryStats = {
          totalViews:
            typeof data.totalViews === 'number' && Number.isFinite(data.totalViews)
              ? Math.max(0, Math.floor(data.totalViews))
              : 0,
          uniqueVisitors:
            typeof data.uniqueVisitors === 'number' && Number.isFinite(data.uniqueVisitors)
              ? Math.max(0, Math.floor(data.uniqueVisitors))
              : 0,
          updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : ''
        };
        const cache = readLocalCache();
        cache.summary = {
          totalViews: Math.max(remote.totalViews, local.totalViews),
          uniqueVisitors: Math.max(remote.uniqueVisitors, local.uniqueVisitors),
          updatedAt: remote.updatedAt || local.updatedAt
        };
        writeLocalCache(cache);
        return cache.summary;
      }
    }
  } catch {
    // Fallback to local cache cleanly
  }

  return local;
};

export const subscribeToLessonPlanStats = (
  callback: (stats: LessonPlanSummaryStats) => void
): (() => void) => {
  statsSubscribers.add(callback);
  callback(getCachedLessonPlanSummarySync());

  let active = true;
  let unsubSnapshot: (() => void) | null = null;

  getLessonPlanTotalViews()
    .then((fresh) => {
      if (active) callback(fresh);
    })
    .catch(() => {});

  initFirestoreAsync()
    .then(async (db) => {
      if (!active || !db) return;
      const { doc, onSnapshot } = await import('firebase/firestore');
      if (!active) return;
      const ref = doc(db, LESSON_PLAN_STATS_COLLECTION, LESSON_PLAN_SUMMARY_DOC);
      unsubSnapshot = onSnapshot(
        ref,
        (snap) => {
          if (!active || !snap.exists()) return;
          const data = snap.data() as Partial<LessonPlanSummaryStats>;
          const remote: LessonPlanSummaryStats = {
            totalViews:
              typeof data.totalViews === 'number' && Number.isFinite(data.totalViews)
                ? Math.max(0, Math.floor(data.totalViews))
                : 0,
            uniqueVisitors:
              typeof data.uniqueVisitors === 'number' && Number.isFinite(data.uniqueVisitors)
                ? Math.max(0, Math.floor(data.uniqueVisitors))
                : 0,
            updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : ''
          };
          const cache = readLocalCache();
          cache.summary = remote;
          writeLocalCache(cache);
          callback(remote);
        },
        () => {
          // Ignore snapshot listener permission/offline errors silently
        }
      );
    })
    .catch(() => {});

  return () => {
    active = false;
    statsSubscribers.delete(callback);
    unsubSnapshot?.();
  };
};

/**
 * Admin-only loader for full Lesson Preparation analytics (summary + daily + monthly rollups).
 * Never mixes ordinary news article views with Lesson Preparation traffic.
 */
export const loadLessonPlanAdminAnalytics = async (): Promise<LessonPlanAdminAnalytics> => {
  const todayDateKey = getRwandaDateKey();
  const currentMonthKey = getMonthKeyFromDateKey(todayDateKey);
  const localCache = readLocalCache();

  let summary: LessonPlanSummaryStats = localCache.summary;
  let dailyRows: LessonPlanDailyStats[] = Object.values(localCache.daily).sort((a, b) =>
    b.dateKey.localeCompare(a.dateKey)
  );
  let dataSource: 'firestore' | 'local_fallback' = 'local_fallback';
  let error: string | undefined;

  try {
    const db = await initFirestoreAsync();
    if (db) {
      const { collection, doc, getDoc, getDocs, limit, orderBy, query } = await import(
        'firebase/firestore'
      );
      const summarySnap = await getDoc(
        doc(db, LESSON_PLAN_STATS_COLLECTION, LESSON_PLAN_SUMMARY_DOC)
      );
      const dailyQuery = query(
        collection(db, LESSON_PLAN_DAILY_COLLECTION),
        orderBy('dateKey', 'desc'),
        limit(400)
      );
      const dailySnap = await getDocs(dailyQuery);

      if (summarySnap.exists()) {
        const d = summarySnap.data() as Partial<LessonPlanSummaryStats>;
        summary = {
          totalViews:
            typeof d.totalViews === 'number' && Number.isFinite(d.totalViews)
              ? Math.max(0, Math.floor(d.totalViews))
              : 0,
          uniqueVisitors:
            typeof d.uniqueVisitors === 'number' && Number.isFinite(d.uniqueVisitors)
              ? Math.max(0, Math.floor(d.uniqueVisitors))
              : 0,
          updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : ''
        };
      }

      if (!dailySnap.empty) {
        dailyRows = dailySnap.docs
          .map((docSnap) => {
            const d = docSnap.data() as Partial<LessonPlanDailyStats>;
            const dateKey =
              typeof d.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.dateKey)
                ? d.dateKey
                : docSnap.id;
            return {
              dateKey,
              monthKey: getMonthKeyFromDateKey(dateKey),
              views:
                typeof d.views === 'number' && Number.isFinite(d.views)
                  ? Math.max(0, Math.floor(d.views))
                  : 0,
              uniqueVisitors:
                typeof d.uniqueVisitors === 'number' && Number.isFinite(d.uniqueVisitors)
                  ? Math.max(0, Math.floor(d.uniqueVisitors))
                  : 0,
              updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : ''
            };
          })
          .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.dateKey))
          .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
      }

      if (summarySnap.exists() || !dailySnap.empty) {
        dataSource = 'firestore';
      }
    }
  } catch (err: any) {
    error =
      err?.code === 'permission-denied'
        ? 'Cloud Lesson Prep analytics rules are not yet deployed; showing cached local visit data only.'
        : 'Could not reach Cloud Firestore right now; showing cached local visit data.';
  }

  const todayRow = dailyRows.find((r) => r.dateKey === todayDateKey);
  const monthlyRollups = aggregateMonthlyRollups(dailyRows);
  const currentMonthRollup = monthlyRollups.find((m) => m.monthKey === currentMonthKey);

  return {
    summary,
    todayDateKey,
    currentMonthKey,
    todayViews: todayRow?.views || 0,
    todayUniqueVisitors: todayRow?.uniqueVisitors || 0,
    thisMonthViews: currentMonthRollup?.views || 0,
    dailyRows,
    monthlyRollups,
    dataSource,
    error
  };
};
