import type { LessonPlan } from './lessonPlanStorageService';

export type CbcLanguage = 'en' | 'rw' | 'fr' | 'sw';
export type CbcExportLangMode = CbcLanguage | 'bi';
export type CbcItemCategory = 'generic_competence' | 'cross_cutting_issue';

export interface LocalizedCbcText {
  en: string;
  rw: string;
  fr: string;
  sw?: string;
}

export interface CbcLibraryItem {
  id: string;
  category: CbcItemCategory;
  title: LocalizedCbcText;
  shortExplanation: LocalizedCbcText;
  keywords: string[];
  /** Always-relevant core item used to guarantee the 4th column is never empty */
  isCore: boolean;
  enabled: boolean;
  order: number;
}

export interface CbcCompetencesLibrary {
  version: number;
  items: CbcLibraryItem[];
  updatedAt: string;
  updatedBy: string;
}

export const CBC_META_COLLECTION = 'curriculum_meta';
export const CBC_COMPETENCES_DOC_ID = 'cbc_competences';
export const CBC_LIBRARY_CACHE_KEY = 'isezerano_cbc_competences_library_v1';

/**
 * Verified Rwanda CBC baseline sourced directly from the existing
 * CBC_GENERIC_COMPETENCES, CBC_CROSS_CUTTING_ISSUES, and trilingual
 * explanations already present in Lesson Preparation (lessonPlanStorageService.ts).
 */
export const DEFAULT_CBC_LIBRARY_ITEMS: CbcLibraryItem[] = [
  // ---------- Generic Competences (6 official existing items) ----------
  {
    id: 'gc-critical-thinking',
    category: 'generic_competence',
    title: {
      en: 'Critical Thinking',
      rw: 'Gutekereza byimbitse',
      fr: 'Pensée critique',
      sw: 'Fikra Tunduizi'
    },
    shortExplanation: {
      en: 'Learners think deeply, analyze questions, and justify their answers during lesson tasks.',
      rw: "Abanyeshuri batekereza byimbitse, basesengura ibibazo kandi bagatanga impamvu z'ibisubizo byabo.",
      fr: 'Les apprenants réfléchissent en profondeur, analysent les questions et justifient leurs réponses.',
      sw: 'Wanafunzi wanafikiri kwa kina, kuchambua maswali na kutetea majibu yao wakati wa shughuli za somo.'
    },
    keywords: [
      'analyze', 'analyse', 'compare', 'why', 'reason', 'evaluate', 'explain',
      'debate', 'story', 'stories', 'describe', 'math', 'mathematics', 'science',
      'history', 'geography', 'reading', 'writing', 'physics', 'chemistry', 'biology',
      'gusesengura', 'kugereranya', 'impamvu'
    ],
    isCore: true,
    enabled: true,
    order: 0
  },
  {
    id: 'gc-communication',
    category: 'generic_competence',
    title: {
      en: 'Communication in official languages',
      rw: 'Itumanaho mu ndimi zemewe',
      fr: 'Communication dans les langues officielles',
      sw: 'Mawasiliano katika lugha rasmi'
    },
    shortExplanation: {
      en: 'Learners listen, speak, read, and write clearly while sharing ideas in class.',
      rw: 'Abanyeshuri baratega amatwi, bakavuga, bagasoma kandi bakandika neza igihe basangira ibitekerezo.',
      fr: 'Les apprenants écoutent, parlent, lisent et écrivent clairement en partageant leurs idées.',
      sw: 'Wanafunzi wanasikiliza, wanazungumza, wanasoma na kuandika kwa ufasaha wakishirikisha mawazo darasani.'
    },
    keywords: [
      'english', 'kinyarwanda', 'french', 'français', 'francais', 'talk', 'talking',
      'speak', 'speaking', 'read', 'reading', 'write', 'writing', 'listen', 'tell',
      'story', 'stories', 'sound', 'spelling', 'vocabulary', 'grammar', 'dialogue',
      'present', 'presentation', 'sentence', 'letter', 'communication', 'describe',
      'itumanaho', 'gusoma', 'kwandika', 'kuvuga'
    ],
    isCore: true,
    enabled: true,
    order: 1
  },
  {
    id: 'gc-cooperation',
    category: 'generic_competence',
    title: {
      en: 'Co-operation, interpersonal relations and life skills',
      rw: "Ubufatanye, imibanire myiza n'ubumenyi bw'ubuzima",
      fr: 'Coopération, relations interpersonnelles et compétences de vie',
      sw: 'Ushirikiano, mahusiano mema na stadi za maisha'
    },
    shortExplanation: {
      en: 'Learners work together respectfully in pairs and groups to complete shared tasks.',
      rw: "Abanyeshuri bakorera hamwe bubahana mu matsinda cyangwa babiri babiri bakuzuza ibikorwa bahawe.",
      fr: 'Les apprenants collaborent avec respect en binômes et en groupes pour accomplir les tâches.',
      sw: 'Wanafunzi wanafanya kazi pamoja kwa heshima katika jozi na vikundi kukamilisha kazi za pamoja.'
    },
    keywords: [
      'group', 'pair', 'friend', 'friends', 'team', 'school', 'class', 'community',
      'family', 'share', 'sharing', 'discuss', 'discussion', 'help', 'role', 'play',
      'hobby', 'hobbies', 'plan', 'respect', 'cooperation', 'amatsinda', 'ubufatanye',
      'inshuti', 'ishuri'
    ],
    isCore: true,
    enabled: true,
    order: 2
  },
  {
    id: 'gc-creativity-innovation',
    category: 'generic_competence',
    title: {
      en: 'Creativity and Innovation',
      rw: 'Kurema no guhanga udushya',
      fr: 'Créativité et Innovation',
      sw: 'Ubunifu na Uvumbuzi'
    },
    shortExplanation: {
      en: 'Learners generate original ideas, examples, and solutions during practice activities.',
      rw: "Abanyeshuri batanga ibitekerezo bishya, ingero n'ibisubizo mu bikorwa by'isomo.",
      fr: 'Les apprenants proposent des idées, des exemples et des solutions originales durant les exercices.',
      sw: 'Wanafunzi wanabuni mawazo mapya, mifano na suluhisho wakati wa mazoezi ya somo.'
    },
    keywords: [
      'create', 'draw', 'design', 'compose', 'build', 'make', 'invent', 'craft',
      'story', 'stories', 'dream', 'hope', 'hopes', 'future', 'art', 'music',
      'entrepreneurship', 'project', 'model', 'plan', 'guhanga', 'kurema', 'ishusho'
    ],
    isCore: false,
    enabled: true,
    order: 3
  },
  {
    id: 'gc-research-problem-solving',
    category: 'generic_competence',
    title: {
      en: 'Research and Problem Solving',
      rw: 'Ubushakashatsi no gukemura ibibazo',
      fr: 'Recherche et Résolution de problèmes',
      sw: 'Utafiti na Utatuzi wa Matatizo'
    },
    shortExplanation: {
      en: 'Learners gather information and apply learned knowledge to solve practical problems.',
      rw: "Abanyeshuri bashaka amakuru kandi bagakoresha ibyo bize mu gukemura ibibazo bifatika.",
      fr: 'Les apprenants recherchent des informations et appliquent leurs acquis pour résoudre des problèmes pratiques.',
      sw: 'Wanafunzi wanakusanya taarifa na kutumia maarifa waliyojifunza kutatua matatizo halisi.'
    },
    keywords: [
      'solve', 'problem', 'research', 'find', 'discover', 'investigate', 'measure',
      'calculate', 'map', 'number', 'numbers', 'data', 'experiment', 'ict', 'computer',
      'science', 'set', 'math', 'mathematics', 'physics', 'chemistry', 'biology',
      'geography', 'climate', 'river', 'country', 'countries', 'responsibility',
      'ubushakashatsi', 'gukemura', 'imibare'
    ],
    isCore: false,
    enabled: true,
    order: 4
  },
  {
    id: 'gc-lifelong-learning',
    category: 'generic_competence',
    title: {
      en: 'Lifelong learning',
      rw: 'Kwiga ubuzima bwose',
      fr: 'Apprentissage tout au long de la vie',
      sw: 'Kujifunza maisha yote'
    },
    shortExplanation: {
      en: 'Learners reflect on progress and practise independently through review and homework.',
      rw: "Abanyeshuri basuzuma aho bageze kandi bakitoza ku giti cyabo binyuze mu isubiramo n'umukoro.",
      fr: "Les apprenants réfléchissent à leurs progrès et s'exercent de manière autonome.",
      sw: 'Wanafunzi wanatafakari maendeleo yao na kufanya mazoezi binafsi kupitia marudio na kazi za nyumbani.'
    },
    keywords: [
      'timetable', 'study', 'practice', 'review', 'homework', 'assessment', 'habit',
      'goal', 'goals', 'future', 'career', 'job', 'hope', 'hopes', 'self', 'learn',
      'read', 'reading', 'spell', 'spelling', 'isuzuma', 'umukoro', 'kwiga'
    ],
    isCore: false,
    enabled: true,
    order: 5
  },

  // ---------- Cross-Cutting Issues (8 official existing items) ----------
  {
    id: 'cci-gender-education',
    category: 'cross_cutting_issue',
    title: {
      en: 'Gender Education',
      rw: "Uburezi bw'uburinganire",
      fr: 'Éducation au genre',
      sw: 'Elimu ya Jinsia'
    },
    shortExplanation: {
      en: 'Both boys and girls receive equal opportunities to participate, speak, and lead tasks.',
      rw: "Abahungu n'abakobwa bahabwa amahirwe angana yo kwitabira, kuvuga no kuyobora ibikorwa.",
      fr: 'Filles et garçons bénéficient de chances égales pour participer, parler et diriger les activités.',
      sw: 'Wavulana na wasichana wanapewa fursa sawa za kushiriki, kuzungumza na kuongoza shughuli.'
    },
    keywords: [
      'people', 'friend', 'friends', 'family', 'job', 'role', 'boy', 'girl',
      'man', 'woman', 'equal', 'school', 'class', 'group', 'pair', 'talk', 'describe',
      'uburinganire', 'abahungu', 'abakobwa'
    ],
    isCore: true,
    enabled: true,
    order: 0
  },
  {
    id: 'cci-inclusive-education',
    category: 'cross_cutting_issue',
    title: {
      en: 'Inclusive Education',
      rw: 'Uburezi budaheza',
      fr: 'Éducation inclusive',
      sw: 'Elimu Jumuishi'
    },
    shortExplanation: {
      en: 'Learners of all abilities, including those with special needs, are supported and included.',
      rw: "Abanyeshuri bose, harimo n'abafite ibyifuzo byihariye, bafashwa kandi bagahabwa umwanya mu isomo.",
      fr: 'Tous les apprenants, y compris ceux à besoins éducatifs particuliers, sont soutenus et inclus.',
      sw: 'Wanafunzi wote, wakiwemo wenye mahitaji maalum, wanasaidiwa na kushirikishwa kikamilifu.'
    },
    keywords: [
      'special', 'need', 'needs', 'disability', 'support', 'help', 'group', 'mixed',
      'all', 'every', 'together', 'peer', 'include', 'inclusive', 'school', 'friend',
      'budaheza', 'ibyifuzo byihariye'
    ],
    isCore: true,
    enabled: true,
    order: 1
  },
  {
    id: 'cci-peace-values',
    category: 'cross_cutting_issue',
    title: {
      en: 'Peace and Values Education',
      rw: "Uburezi bw'amahoro n'indangagaciro",
      fr: 'Éducation à la paix et aux valeurs',
      sw: 'Elimu ya Amani na Maadili'
    },
    shortExplanation: {
      en: 'Learners practise mutual respect, patience, honesty, and positive teamwork in class.',
      rw: "Abanyeshuri batozwa kubahana, kwihangana, ubunyangamugayo n'imibanire myiza mu ishuri.",
      fr: "Les apprenants pratiquent le respect mutuel, la tolérance, l'honnêteté et l'entraide.",
      sw: 'Wanafunzi wanafanya mazoezi ya kuheshimiana, uvumilivu, uaminifu na ushirikiano mzuri darasani.'
    },
    keywords: [
      'peace', 'respect', 'friend', 'friends', 'people', 'family', 'community',
      'country', 'countries', 'history', 'social', 'story', 'stories', 'share',
      'responsibility', 'value', 'values', 'amahoro', 'indangagaciro', 'kubahana'
    ],
    isCore: false,
    enabled: true,
    order: 2
  },
  {
    id: 'cci-environment-sustainability',
    category: 'cross_cutting_issue',
    title: {
      en: 'Environment and Sustainability',
      rw: 'Ibidukikije no kubungabunga ubuzima burambye',
      fr: 'Environnement et développement durable',
      sw: 'Mazingira na Uendelevu'
    },
    shortExplanation: {
      en: 'Learners are encouraged to care for their school, surroundings, and natural resources.',
      rw: "Abanyeshuri bashishikarizwa kwita ku ishuri ryabo, ibidukikije n'umutungo kamere.",
      fr: 'Les apprenants sont encouragés à protéger leur école, leur environnement et les ressources naturelles.',
      sw: 'Wanafunzi wanahimizwa kutunza shule yao, mazingira na maliasili.'
    },
    keywords: [
      'environment', 'climate', 'weather', 'tree', 'trees', 'plant', 'plants', 'animal',
      'animals', 'water', 'river', 'rivers', 'forest', 'nature', 'earth', 'clean',
      'hygiene', 'walk', 'walking', 'land', 'farm', 'agriculture', 'soil', 'energy',
      'waste', 'pollution', 'rain', 'sustainability', 'geography', 'science', 'biology',
      'ibidukikije', 'isuku', 'amazi', 'imvura'
    ],
    isCore: false,
    enabled: true,
    order: 3
  },
  {
    id: 'cci-standardisation-culture',
    category: 'cross_cutting_issue',
    title: {
      en: 'Standardisation Culture',
      rw: "Umuco w'ubuziranenge",
      fr: 'Culture de la normalisation',
      sw: 'Utamaduni wa Viwango na Ubora'
    },
    shortExplanation: {
      en: 'Learners aim for accuracy, neatness, and quality standards in oral and written work.',
      rw: "Abanyeshuri baharanira ukuri, isuku n'ubuziranenge mu byo bavuga n'ibyo bandika.",
      fr: "Les apprenants visent la précision, la propreté et le respect des normes dans leur travail.",
      sw: 'Wanafunzi wanalenga usahihi, unadhifu na ubora katika kazi za mdomo na za maandishi.'
    },
    keywords: [
      'sound', 'sounds', 'spelling', 'grammar', 'measure', 'measurement', 'unit',
      'size', 'timetable', 'time', 'number', 'numbers', 'math', 'mathematics',
      'chemistry', 'physics', 'ict', 'format', 'accuracy', 'quality', 'ubuziranenge',
      'imyandikire', 'imibare'
    ],
    isCore: false,
    enabled: true,
    order: 4
  },
  {
    id: 'cci-financial-education',
    category: 'cross_cutting_issue',
    title: {
      en: 'Financial Education',
      rw: "Uburezi bw'imari",
      fr: 'Éducation financière',
      sw: 'Elimu ya Fedha'
    },
    shortExplanation: {
      en: 'Learners connect classroom concepts to responsible saving, budgeting, and resource use.',
      rw: "Abanyeshuri bahuza isomo no gukoresha neza umutungo, kuzigama no gucunga imari.",
      fr: "Les apprenants relient les notions étudiées à l'épargne et à la gestion responsable des ressources.",
      sw: 'Wanafunzi wanahusisha dhana za somo na kuweka akiba, kupanga bajeti na matumizi bora ya rasilimali.'
    },
    keywords: [
      'money', 'buy', 'sell', 'shop', 'market', 'price', 'cost', 'budget', 'save',
      'saving', 'bank', 'trade', 'business', 'entrepreneurship', 'profit', 'economics',
      'resource', 'resources', 'ifanga', 'amafaranga', 'kuzigama', 'ubucuruzi'
    ],
    isCore: false,
    enabled: true,
    order: 5
  },
  {
    id: 'cci-cse',
    category: 'cross_cutting_issue',
    title: {
      en: 'Comprehensive Sexuality Education (CSE)',
      rw: "Uburezi bw'ubuzima bw'imyororokere",
      fr: 'Éducation complète à la sexualité (ECS)',
      sw: 'Elimu ya Kina ya Afya ya Uzazi'
    },
    shortExplanation: {
      en: 'Promotes self-respect, healthy relationships, personal safety, and informed choices.',
      rw: "Guteza imbere kwiyubaha, imibanire myiza, umutekano w'umubiri n'amahitamo mazima.",
      fr: 'Favorise le respect de soi, les relations saines, la sécurité personnelle et les choix éclairés.',
      sw: 'Inakuza kujiheshimu, mahusiano salama, usalama binafsi na maamuzi sahihi.'
    },
    keywords: [
      'body', 'health', 'healthy', 'hygiene', 'puberty', 'reproduction', 'sexuality',
      'safety', 'respect', 'biology', 'adolescent', 'disease', 'hiv', 'aids',
      'ubuzima', 'imyororokere'
    ],
    isCore: false,
    enabled: true,
    order: 6
  },
  {
    id: 'cci-genocide-studies',
    category: 'cross_cutting_issue',
    title: {
      en: 'Genocide Studies',
      rw: 'Amateka ya Jenoside yakorewe Abatutsi',
      fr: 'Études sur le génocide',
      sw: 'Masomo ya Mauaji ya Kimbari'
    },
    shortExplanation: {
      en: 'Reinforces unity, human dignity, and rejection of discrimination and divisionism.',
      rw: "Gushimangira ubumwe, agaciro ka muntu no kurwanya amacakubiri n'ivangura.",
      fr: "Renforce l'unité, la dignité humaine et le rejet de la discrimination et du divisionnisme.",
      sw: 'Inaimarisha umoja, utu wa binadamu na kukataa ubaguzi na mgawanyiko.'
    },
    keywords: [
      'genocide', 'unity', 'reconciliation', 'history', 'rwanda', 'memorial',
      'human rights', 'dignity', 'divisionism', 'discrimination', 'jenoside',
      'ubumwe', 'ubwiyunge', 'amateka'
    ],
    isCore: false,
    enabled: true,
    order: 7
  }
];

export const createDefaultCbcCompetencesLibrary = (
  updatedBy = 'system'
): CbcCompetencesLibrary => ({
  version: 1,
  items: DEFAULT_CBC_LIBRARY_ITEMS.map((item) => ({
    ...item,
    title: { ...item.title },
    shortExplanation: { ...item.shortExplanation },
    keywords: [...item.keywords]
  })),
  updatedAt: '2026-12-25T00:00:00.000Z',
  updatedBy
});

let memoryLibraryCache: CbcCompetencesLibrary | null = null;
const libraryListeners = new Set<(library: CbcCompetencesLibrary) => void>();

const sanitizeLocalizedText = (raw: unknown, fallback: string, maxLen = 500): string => {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().slice(0, maxLen);
  return trimmed || fallback;
};

const sanitizeKeywords = (raw: unknown, fallback: string[] = []): string[] => {
  if (!Array.isArray(raw)) return [...fallback];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const k of raw) {
    if (typeof k !== 'string') continue;
    const clean = k.trim().toLowerCase().slice(0, 60);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= 60) break;
  }
  return out;
};

const sanitizeItemId = (raw: unknown, fallback: string): string => {
  if (typeof raw !== 'string') return fallback;
  const clean = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return clean || fallback;
};

export const normalizeCbcCompetencesLibrary = (
  raw: Partial<CbcCompetencesLibrary> | null | undefined,
  actorEmail = 'system'
): CbcCompetencesLibrary => {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items) || raw.items.length === 0) {
    return createDefaultCbcCompetencesLibrary(actorEmail);
  }

  const defaultsById = new Map(DEFAULT_CBC_LIBRARY_ITEMS.map((item) => [item.id, item]));
  const seenIds = new Set<string>();
  const normalizedItems: CbcLibraryItem[] = [];

  raw.items.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const fallbackId = `cbc-item-${idx + 1}`;
    const id = sanitizeItemId((entry as Partial<CbcLibraryItem>).id, fallbackId);
    if (seenIds.has(id)) return;
    seenIds.add(id);

    const def = defaultsById.get(id);
    const category: CbcItemCategory =
      entry.category === 'cross_cutting_issue' ? 'cross_cutting_issue' : 'generic_competence';

    const titleEn = sanitizeLocalizedText(entry.title?.en, def?.title.en || '', 160);
    if (!titleEn) return;
    const titleRw = sanitizeLocalizedText(entry.title?.rw, def?.title.rw || titleEn, 160);
    const titleFr = sanitizeLocalizedText(entry.title?.fr, def?.title.fr || titleEn, 160);
    const titleSw = sanitizeLocalizedText(entry.title?.sw, def?.title.sw || titleEn, 160);

    const expEn = sanitizeLocalizedText(
      entry.shortExplanation?.en,
      def?.shortExplanation.en || '',
      400
    );
    const expRw = sanitizeLocalizedText(
      entry.shortExplanation?.rw,
      def?.shortExplanation.rw || expEn,
      400
    );
    const expFr = sanitizeLocalizedText(
      entry.shortExplanation?.fr,
      def?.shortExplanation.fr || expEn,
      400
    );
    const expSw = sanitizeLocalizedText(
      entry.shortExplanation?.sw,
      def?.shortExplanation.sw || expEn,
      400
    );

    normalizedItems.push({
      id,
      category,
      title: { en: titleEn, rw: titleRw, fr: titleFr, sw: titleSw },
      shortExplanation: { en: expEn, rw: expRw, fr: expFr, sw: expSw },
      keywords: sanitizeKeywords(entry.keywords, def?.keywords || []),
      isCore: typeof entry.isCore === 'boolean' ? entry.isCore : Boolean(def?.isCore),
      enabled: entry.enabled !== false,
      order:
        typeof entry.order === 'number' && Number.isFinite(entry.order) && entry.order >= 0
          ? Math.min(Math.round(entry.order), 1000)
          : idx
    });
  });

  if (normalizedItems.length === 0) {
    return createDefaultCbcCompetencesLibrary(actorEmail);
  }

  return {
    version: 1,
    items: normalizedItems.slice(0, 60),
    updatedAt:
      typeof raw.updatedAt === 'string' && raw.updatedAt.length >= 10
        ? raw.updatedAt.slice(0, 60)
        : new Date().toISOString(),
    updatedBy:
      (typeof raw.updatedBy === 'string' && raw.updatedBy.trim()
        ? raw.updatedBy.trim()
        : actorEmail
      ).slice(0, 160) || 'system'
  };
};

const notifyListeners = (library: CbcCompetencesLibrary): void => {
  libraryListeners.forEach((cb) => {
    try {
      cb(library);
    } catch {
      // ignore subscriber errors
    }
  });
};

const writeLibraryCache = (library: CbcCompetencesLibrary): void => {
  memoryLibraryCache = library;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CBC_LIBRARY_CACHE_KEY, JSON.stringify(library));
    }
  } catch {
    // ignore storage quota errors
  }
  notifyListeners(library);
};

export const getCachedCbcLibrarySync = (): CbcCompetencesLibrary => {
  if (memoryLibraryCache) return memoryLibraryCache;
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(CBC_LIBRARY_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<CbcCompetencesLibrary>;
        memoryLibraryCache = normalizeCbcCompetencesLibrary(parsed);
        return memoryLibraryCache;
      }
    }
  } catch {
    // fallback to verified baseline
  }
  memoryLibraryCache = createDefaultCbcCompetencesLibrary('system');
  return memoryLibraryCache;
};

export const subscribeToCbcLibrary = (
  listener: (library: CbcCompetencesLibrary) => void
): (() => void) => {
  libraryListeners.add(listener);
  return () => {
    libraryListeners.delete(listener);
  };
};

export interface CbcLibraryLoadResult {
  library: CbcCompetencesLibrary;
  source: 'firestore' | 'baseline';
  error?: string;
}

export const loadCbcCompetencesLibrary = async (): Promise<CbcLibraryLoadResult> => {
  try {
    const { initFirestoreAsync } = await import('../config/firebase');
    const db = await initFirestoreAsync();
    if (!db) {
      return {
        library: getCachedCbcLibrarySync(),
        source: 'baseline',
        error: 'Firestore is not initialized.'
      };
    }
    const { doc, getDoc } = await import('firebase/firestore');
    const snap = await getDoc(doc(db, CBC_META_COLLECTION, CBC_COMPETENCES_DOC_ID));
    if (snap.exists()) {
      const normalized = normalizeCbcCompetencesLibrary(
        snap.data() as Partial<CbcCompetencesLibrary>,
        'admin'
      );
      writeLibraryCache(normalized);
      return { library: normalized, source: 'firestore' };
    }
    const fallback = getCachedCbcLibrarySync();
    return { library: fallback, source: 'baseline' };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to load CBC competences library.';
    return {
      library: getCachedCbcLibrarySync(),
      source: 'baseline',
      error: message
    };
  }
};

export const saveCbcCompetencesLibrary = async (
  library: CbcCompetencesLibrary,
  actorEmail: string
): Promise<{ success: boolean; library: CbcCompetencesLibrary; error?: string }> => {
  const normalized = normalizeCbcCompetencesLibrary(
    {
      ...library,
      version: 1,
      updatedAt: new Date().toISOString(),
      updatedBy: actorEmail || 'admin'
    },
    actorEmail || 'admin'
  );

  try {
    const { initFirestoreAsync } = await import('../config/firebase');
    const db = await initFirestoreAsync();
    if (!db) {
      writeLibraryCache(normalized);
      return {
        success: false,
        library: normalized,
        error: 'Firestore is not initialized. Changes were saved locally for preview.'
      };
    }
    const { doc, setDoc } = await import('firebase/firestore');
    await setDoc(doc(db, CBC_META_COLLECTION, CBC_COMPETENCES_DOC_ID), normalized);
    writeLibraryCache(normalized);
    return { success: true, library: normalized };
  } catch (err: unknown) {
    writeLibraryCache(normalized);
    const message =
      err instanceof Error ? err.message : 'Could not save CBC library to Firestore.';
    return { success: false, library: normalized, error: message };
  }
};

// ==================== AUTOMATIC SELECTION & FORMATTING ====================

export interface AutomaticCbcSelection {
  genericCompetences: CbcLibraryItem[];
  crossCuttingIssues: CbcLibraryItem[];
  matchedByContext: boolean;
}

const MAX_GENERIC_COMPETENCES = 4;
const MAX_CROSS_CUTTING_ISSUES = 3;

const scoreItemRelevance = (item: CbcLibraryItem, contextTokens: string, rawContext: string): number => {
  if (!rawContext) return 0;
  let score = 0;
  for (const kw of item.keywords) {
    const cleanKw = kw.trim().toLowerCase();
    if (!cleanKw) continue;
    if (cleanKw.includes(' ')) {
      if (rawContext.includes(cleanKw)) score += 3;
    } else if (contextTokens.includes(` ${cleanKw} `)) {
      score += 2;
    } else if (cleanKw.length >= 4 && rawContext.includes(cleanKw)) {
      score += 1;
    }
  }
  return score;
};

/**
 * Automatically selects the most relevant approved Rwanda CBC Generic Competences
 * and Cross-Cutting Issues using the lesson's Class, Subject, Unit Title, Lesson Title,
 * and Instructional Objectives. Never returns empty lists if any enabled items exist.
 */
export const selectAutomaticCbcContent = (
  plan: Partial<Pick<LessonPlan, 'classGrade' | 'subject' | 'unitTopic' | 'unitTitle' | 'lessonTitle' | 'learningObjectives'>>,
  library?: CbcCompetencesLibrary | null
): AutomaticCbcSelection => {
  const activeLib = library || getCachedCbcLibrarySync();
  const enabledItems = (activeLib?.items || DEFAULT_CBC_LIBRARY_ITEMS)
    .filter((item) => item.enabled !== false)
    .sort((a, b) => a.order - b.order);

  const rawContext = [
    plan.classGrade || '',
    plan.subject || '',
    plan.unitTopic || '',
    plan.unitTitle || '',
    plan.lessonTitle || '',
    plan.learningObjectives || ''
  ]
    .join(' ')
    .toLowerCase();
  const tokenized = ` ${rawContext.replace(/[^a-z0-9\u00c0-\u024f]+/gi, ' ')} `;

  const pickCategory = (category: CbcItemCategory, maxCount: number): { items: CbcLibraryItem[]; matched: boolean } => {
    const pool = enabledItems.filter((item) => item.category === category);
    if (pool.length === 0) return { items: [], matched: false };

    const scored = pool.map((item) => ({
      item,
      score: scoreItemRelevance(item, tokenized, rawContext)
    }));

    const matchedAny = scored.some((s) => s.score > 0);
    if (!matchedAny) {
      // Standard fallback: always include approved core items first, then remaining items up to maxCount
      const coreFirst = pool.filter((i) => i.isCore);
      const rest = pool.filter((i) => !i.isCore);
      return {
        items: [...coreFirst, ...rest].slice(0, maxCount),
        matched: false
      };
    }

    // Prioritize high-scoring matches, while also giving core items a gentle tie-breaker
    const sorted = [...scored].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.item.isCore !== b.item.isCore) return a.item.isCore ? -1 : 1;
      return a.item.order - b.item.order;
    });

    const chosen: CbcLibraryItem[] = sorted.filter((s) => s.score > 0).slice(0, maxCount).map((s) => s.item);

    // Ensure at least 2 items per category so the shared CBC column is always substantial and helpful
    const minCount = Math.min(2, pool.length);
    if (chosen.length < minCount) {
      for (const fallback of [...pool.filter((i) => i.isCore), ...pool]) {
        if (!chosen.some((c) => c.id === fallback.id)) {
          chosen.push(fallback);
        }
        if (chosen.length >= minCount) break;
      }
    }

    return { items: chosen, matched: true };
  };

  const gc = pickCategory('generic_competence', MAX_GENERIC_COMPETENCES);
  const cci = pickCategory('cross_cutting_issue', MAX_CROSS_CUTTING_ISSUES);

  return {
    genericCompetences: gc.items,
    crossCuttingIssues: cci.items,
    matchedByContext: gc.matched || cci.matched
  };
};

export interface FormattedCbcSection {
  genericHeading: string;
  crossCuttingHeading: string;
  genericEntries: Array<{ title: string; explanation: string }>;
  crossCuttingEntries: Array<{ title: string; explanation: string }>;
  plainText: string;
}

/**
 * Formats automatically selected Generic Competences and Cross-Cutting Issues
 * for the shared fourth column (EN, RW, FR, or Bilingual RW/EN).
 */
export const formatAutomaticCbcColumn = (
  plan: Partial<Pick<LessonPlan, 'classGrade' | 'subject' | 'unitTopic' | 'unitTitle' | 'lessonTitle' | 'learningObjectives'>>,
  langMode: CbcExportLangMode,
  library?: CbcCompetencesLibrary | null
): FormattedCbcSection => {
  const selection = selectAutomaticCbcContent(plan, library);

  const pickTitle = (item: CbcLibraryItem): string => {
    if (langMode === 'bi') {
      return item.title.en === item.title.rw
        ? item.title.en
        : `${item.title.en} / ${item.title.rw}`;
    }
    return item.title[langMode] || item.title.en;
  };

  const pickExplanation = (item: CbcLibraryItem): string => {
    if (langMode === 'bi') {
      return item.shortExplanation.en;
    }
    return item.shortExplanation[langMode] || item.shortExplanation.en;
  };

  const genericHeading =
    langMode === 'rw'
      ? 'a) Ubushobozi Rusange:'
      : langMode === 'fr'
        ? 'a) Compétences Génériques :'
        : langMode === 'sw'
          ? 'a) Umahiri wa Jumla:'
          : langMode === 'bi'
            ? 'a) Generic Competences / Ubushobozi Rusange:'
            : 'a) Generic Competences:';

  const crossCuttingHeading =
    langMode === 'rw'
      ? 'b) Insanganyamatsiko Zambukiranya Amasomo:'
      : langMode === 'fr'
        ? 'b) Thèmes Transversaux :'
        : langMode === 'sw'
          ? 'b) Masuala Mtambuka:'
          : langMode === 'bi'
            ? 'b) Cross-Cutting Issues / Insanganyamatsiko:'
            : 'b) Cross-Cutting Issues:';

  const genericEntries = selection.genericCompetences.map((item) => ({
    title: pickTitle(item),
    explanation: pickExplanation(item)
  }));

  const crossCuttingEntries = selection.crossCuttingIssues.map((item) => ({
    title: pickTitle(item),
    explanation: pickExplanation(item)
  }));

  const lines: string[] = [genericHeading];
  for (const entry of genericEntries) {
    lines.push(`• ${entry.title}: ${entry.explanation}`);
  }
  lines.push('');
  lines.push(crossCuttingHeading);
  for (const entry of crossCuttingEntries) {
    lines.push(`• ${entry.title}: ${entry.explanation}`);
  }

  return {
    genericHeading,
    crossCuttingHeading,
    genericEntries,
    crossCuttingEntries,
    plainText: lines.join('\n')
  };
};

export type CbcStageKey = 'introduction' | 'development' | 'conclusion';

/**
 * Stage-aware automatic Rwanda CBC formatter so each of the three rows
 * (Introduction, Development, Conclusion) can display distinct, stage-relevant
 * approved Generic Competences and Cross-Cutting Issues while preserving full
 * horizontal borders across all four table columns.
 */
export const formatAutomaticCbcForStage = (
  plan: Partial<Pick<LessonPlan, 'classGrade' | 'subject' | 'unitTopic' | 'unitTitle' | 'lessonTitle' | 'learningObjectives'>>,
  stageKey: CbcStageKey,
  langMode: CbcExportLangMode,
  library?: CbcCompetencesLibrary | null
): FormattedCbcSection => {
  const activeLib = library || getCachedCbcLibrarySync();
  const enabledItems = (activeLib?.items || DEFAULT_CBC_LIBRARY_ITEMS)
    .filter((item) => item.enabled !== false)
    .sort((a, b) => a.order - b.order);

  const selection = selectAutomaticCbcContent(plan, activeLib);
  const poolGc = enabledItems.filter((i) => i.category === 'generic_competence');
  const poolCci = enabledItems.filter((i) => i.category === 'cross_cutting_issue');

  const pickByIds = (
    preferredIds: string[],
    fallbackList: CbcLibraryItem[],
    maxCount: number
  ): CbcLibraryItem[] => {
    const out: CbcLibraryItem[] = [];
    for (const id of preferredIds) {
      const found = enabledItems.find((i) => i.id === id);
      if (found && !out.some((o) => o.id === found.id)) {
        out.push(found);
      }
      if (out.length >= maxCount) return out;
    }
    for (const fb of fallbackList) {
      if (!out.some((o) => o.id === fb.id)) {
        out.push(fb);
      }
      if (out.length >= maxCount) return out;
    }
    return out;
  };

  let genericItems: CbcLibraryItem[];
  let crossCuttingItems: CbcLibraryItem[];

  if (stageKey === 'introduction') {
    genericItems = pickByIds(
      ['gc-communication', 'gc-lifelong-learning'],
      [...selection.genericCompetences, ...poolGc],
      2
    );
    crossCuttingItems = pickByIds(
      ['cci-inclusive-education', 'cci-gender-education'],
      [...selection.crossCuttingIssues, ...poolCci],
      1
    );
  } else if (stageKey === 'conclusion') {
    genericItems = pickByIds(
      ['gc-critical-thinking', 'gc-lifelong-learning'],
      [...selection.genericCompetences, ...poolGc],
      2
    );
    crossCuttingItems = pickByIds(
      ['cci-standardisation-culture', 'cci-peace-values'],
      [...selection.crossCuttingIssues, ...poolCci],
      1
    );
  } else {
    // Development: prioritize the lesson's context-matched competences & cross-cutting issues
    genericItems = pickByIds(
      selection.genericCompetences.map((i) => i.id),
      poolGc,
      2
    );
    crossCuttingItems = pickByIds(
      selection.crossCuttingIssues.map((i) => i.id),
      poolCci,
      2
    );
  }

  const pickTitle = (item: CbcLibraryItem): string => {
    if (langMode === 'bi') {
      return item.title.en === item.title.rw
        ? item.title.en
        : `${item.title.en} / ${item.title.rw}`;
    }
    return item.title[langMode] || item.title.en;
  };

  const pickExplanation = (item: CbcLibraryItem): string => {
    if (langMode === 'bi') {
      return item.shortExplanation.en;
    }
    return item.shortExplanation[langMode] || item.shortExplanation.en;
  };

  const genericHeading =
    langMode === 'rw'
      ? 'a) Ubushobozi Rusange:'
      : langMode === 'fr'
        ? 'a) Compétences Génériques :'
        : langMode === 'sw'
          ? 'a) Umahiri wa Jumla:'
          : langMode === 'bi'
            ? 'a) Generic Competences / Ubushobozi Rusange:'
            : 'a) Generic Competences:';

  const crossCuttingHeading =
    langMode === 'rw'
      ? 'b) Insanganyamatsiko Zambukiranya Amasomo:'
      : langMode === 'fr'
        ? 'b) Thèmes Transversaux :'
        : langMode === 'sw'
          ? 'b) Masuala Mtambuka:'
          : langMode === 'bi'
            ? 'b) Cross-Cutting Issues / Insanganyamatsiko:'
            : 'b) Cross-Cutting Issues:';

  const genericEntries = genericItems.map((item) => ({
    title: pickTitle(item),
    explanation: pickExplanation(item)
  }));

  const crossCuttingEntries = crossCuttingItems.map((item) => ({
    title: pickTitle(item),
    explanation: pickExplanation(item)
  }));

  const lines: string[] = [genericHeading];
  for (const entry of genericEntries) {
    lines.push(`• ${entry.title}: ${entry.explanation}`);
  }
  lines.push('');
  lines.push(crossCuttingHeading);
  for (const entry of crossCuttingEntries) {
    lines.push(`• ${entry.title}: ${entry.explanation}`);
  }

  return {
    genericHeading,
    crossCuttingHeading,
    genericEntries,
    crossCuttingEntries,
    plainText: lines.join('\n')
  };
};

