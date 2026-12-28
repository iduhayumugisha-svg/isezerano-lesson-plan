import React, {
  useState,
  useEffect,
  useMemo,
  useRef,
  useLayoutEffect
} from 'react';
import {
  LessonPlan,
  AppSettings,
  CurriculumTaxonomy,
  CurriculumUnit,
  FixedStageKey,
  RWANDA_TERMS,
  getAppSettings,
  generateCbcLessonPlanOutline,
  createEmptyCurriculumTaxonomy,
  createDefaultThreeStages,
  filterCurriculumUnits,
  getCurriculumLessonPageRef,
  getIkinyarwandaP2SupplementaryInfo,
  isIkinyarwandaP2Unit,
  loadCurriculumSnapshot,
  getFixedStageLabel,
  isCurriculumAssessment,
  ALL_RWANDA_GRADES,
  getOfficialSubjectsForGrade,
  normalizeLessonPlanStages,
  sortCurriculumLessons,
  sortCurriculumUnits,
  ActivityBankEntry,
  ActivityBankSelection,
  ACTIVITY_BANK_STAGE_ORDER,
  ActivityBankStageKey,
  buildEmptyActivitySelection,
  buildFullActivitySelection,
  cloneActivityBankEntry,
  countSelectedActivitySteps,
  createBlankActivityBankEntry,
  createEntryFromLessonPlan,
  deleteActivityBankEntry,
  loadActivityBankEntries,
  saveActivityBankEntry,
  stripLeadingStepPrefix,
  SPECIAL_NEEDS_CATEGORIES,
  SpecialNeedsCategoryId,
  SpecialNeedsSelection,
  formatSpecialNeedsSelections,
  normalizeSpecialNeedsCount,
  normalizeSpecialNeedsSelections,
  parseSpecialNeedsFromText
} from '../services/lessonPlanStorageService';
import {
  formatAutomaticCbcColumn,
  formatAutomaticCbcForStage,
  getCachedCbcLibrarySync,
  loadCbcCompetencesLibrary,
  subscribeToCbcLibrary,
  type CbcCompetencesLibrary,
  type FormattedCbcSection
} from '../services/cbcCompetencesService';
import {
  getCachedTemplateSync,
  loadLessonPlanTemplate,
  subscribeToLessonPlanTemplate,
  type LessonPlanTemplateConfig,
  resolveAllTemplateLabels,
  resolveCustomBlockText,
  detectExplicitVenueSubjectLanguage,
  detectLessonVenueLanguage,
  findMatchingVenueOption,
  getLessonVenueFieldLabel,
  getLessonVenueOptions
} from '../services/lessonPlanTemplateService';
import {
  getLessonPlanLabels
} from '../services/lessonPlanExportService';
import {
  Save,
  Printer,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  Users,
  Sparkles,
  Search,
  ChevronDown,
  ChevronRight,
  Library,
  Languages,
  Loader2,
  RotateCcw,
  RefreshCw,
  ShieldCheck,
  BookOpenCheck,
  Plus,
  Trash2,
  Edit3,
  CheckSquare,
  Square,
  X
} from 'lucide-react';
import {
  lessonPlanTranslations
} from '../i18n/LanguageContext';
import {
  LessonPlanLanguage,
  LESSON_PLAN_LANGUAGE_OPTIONS,
  TranslatedCurriculumDisplay,
  buildNativeCurriculumDisplayMap,
  computePlanContentSignature,
  curriculumUnitsNeedTranslation,
  getLanguageOptionLabel,
  getLessonPlanUiStrings,
  hasTranslatableLessonContent,
  localizeAssessmentLabel,
  localizeSubjectLabel,
  localizeTermLabel,
  localizeUnitCode,
  translateCurriculumDisplayMap,
  translateLessonPlan
} from '../services/lessonPlanTranslationService';
import {
  LessonPlanAdSlot
} from '../components/LessonPlanAdSlot';
import { useAuth } from '../context/AuthContext';

const CUSTOM_VENUE_OPTION_VALUE = '__custom__';

interface CreateLessonPlanViewProps {
  initialPlan?: LessonPlan | null;
  onSavePlan: (plan: LessonPlan) => Promise<{ success: boolean; error?: string }>;
  onPrintPreview: (plan: LessonPlan) => void;
  onCancelOrNew: () => void;
  onLanguageChange?: (lang: LessonPlanLanguage) => void;
}

interface AutoGrowingTextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  minRows?: number;
}

/**
 * Full-width multiline textarea that grows vertically to keep typed text visible
 * and wrapped cleanly on small Android phones, tablets, and desktop screens.
 */
const AutoGrowingTextarea: React.FC<AutoGrowingTextareaProps> = ({
  value,
  onChange,
  minRows = 3,
  className = '',
  style,
  ...rest
}) => {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = el.scrollHeight;
    if (nextHeight > 0) {
      el.style.height = `${nextHeight}px`;
    }
  }, [value]);

  return (
    <textarea
      ref={ref}
      rows={minRows}
      value={value}
      onChange={(e) => {
        if (ref.current) {
          ref.current.style.height = 'auto';
          ref.current.style.height = `${ref.current.scrollHeight}px`;
        }
        onChange?.(e);
      }}
      style={style}
      className={`block w-full min-w-0 max-w-full whitespace-pre-wrap break-words overflow-y-auto resize-y leading-relaxed ${className}`}
      {...rest}
    />
  );
};

export const CreateLessonPlanView: React.FC<CreateLessonPlanViewProps> = ({
  initialPlan,
  onSavePlan,
  onPrintPreview,
  onCancelOrNew,
  onLanguageChange
}) => {
  const initialLang: LessonPlanLanguage =
    initialPlan?.language === 'rw' ||
    initialPlan?.language === 'fr' ||
    initialPlan?.language === 'sw'
      ? initialPlan.language
      : 'en';
  const [selectedLanguage, setSelectedLanguage] = useState<LessonPlanLanguage>(initialLang);
  const t = lessonPlanTranslations[selectedLanguage] || lessonPlanTranslations.en;
  const ui = getLessonPlanUiStrings(selectedLanguage);

  const [plan, setPlan] = useState<LessonPlan>(() => {
    if (initialPlan) return normalizeLessonPlanStages({ ...initialPlan, language: initialLang });
    return {
      id: `rw-lp-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      schoolName: '',
      schoolLogoUrl: '',
      province: '',
      district: '',
      academicYear: '',
      term: '',
      date: '',
      subject: '',
      classGrade: '',
      unitNo: '',
      lessonNo: '',
      duration: '40 min',
      numberOfLearners: '',
      country: 'Rwanda',
      numberOfBoys: '',
      numberOfGirls: '',
      teacherName: '',
      teacherQualification: '',
      educationLevel: '',
      specialNeedsLearners: '',
      unitTopic: '',
      keyUnitCompetence: '',
      lessonTitle: '',
      unitTitle: '',
      learningObjectives: '',
      lessonLocation: '',
      teachingMaterials: '',
      references: '',
      stages: createDefaultThreeStages('en', '40 min'),
      teacherSelfEvaluation: '',
      language: 'en',
      status: 'draft'
    };
  });

  const [cbcLibrary, setCbcLibrary] = useState<CbcCompetencesLibrary>(() => getCachedCbcLibrarySync());
  const [activeTemplate, setActiveTemplate] = useState<LessonPlanTemplateConfig>(() => getCachedTemplateSync());
  const [showLegacyArchive, setShowLegacyArchive] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [customVenueMode, setCustomVenueMode] = useState(false);
  const [venueChangePrompt, setVenueChangePrompt] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [appSettings, setAppSettings] = useState<AppSettings | null>(null);

  // Automatic translation state (content + display-only curriculum)
  const [isTranslating, setIsTranslating] = useState(false);
  const [translatingTargetLang, setTranslatingTargetLang] = useState<LessonPlanLanguage | null>(null);
  const [translationError, setTranslationError] = useState<{
    targetLang: LessonPlanLanguage;
    previousLang: LessonPlanLanguage;
    message: string;
  } | null>(null);
  const [previousPlanSnapshot, setPreviousPlanSnapshot] = useState<LessonPlan | null>(null);
  const contentAbortRef = useRef<AbortController | null>(null);
  const curriculumAbortRef = useRef<AbortController | null>(null);
  // Tracks snapshots by language so switching back & forth between unchanged versions is instant
  const planByLangRef = useRef<Partial<Record<LessonPlanLanguage, { signature: string; plan: LessonPlan }>>>({});
  const activeContentLangRef = useRef<LessonPlanLanguage>(initialLang);

  // Admin-managed Curriculum state (read-only for teachers & public visitors)
  const [curriculumTaxonomy, setCurriculumTaxonomy] = useState<CurriculumTaxonomy>(() =>
    createEmptyCurriculumTaxonomy()
  );
  const [curriculumUnits, setCurriculumUnits] = useState<CurriculumUnit[]>([]);
  const [curriculumLoading, setCurriculumLoading] = useState(true);
  const [curriculumLoadError, setCurriculumLoadError] = useState<string | null>(null);
  const [curriculumLoadRetryNonce, setCurriculumLoadRetryNonce] = useState(0);
  const [curriculumTranslateRetryNonce, setCurriculumTranslateRetryNonce] = useState(0);
  const [curriculumOpen, setCurriculumOpen] = useState(true);
  const [browseAllOpen, setBrowseAllOpen] = useState(false);
  const [expandedBrowseUnitIds, setExpandedBrowseUnitIds] = useState<string[]>([]);
  const [curriculumSearch, setCurriculumSearch] = useState('');
  const [translatedCurriculum, setTranslatedCurriculum] = useState<TranslatedCurriculumDisplay>({
    units: {},
    lessons: {},
    subjects: {}
  });
  const [isTranslatingCurriculum, setIsTranslatingCurriculum] = useState(false);
  const [curriculumTranslateNotice, setCurriculumTranslateNotice] = useState<string | null>(null);

  // Cascading Curriculum selection state (Class/Grade P1–S6 -> Subject -> Term -> Unit -> Lesson)
  const [selClass, setSelClass] = useState(initialPlan?.classGrade || '');
  const [selSubject, setSelSubject] = useState(initialPlan?.subject || '');
  const [selYear, setSelYear] = useState(initialPlan?.academicYear || '');
  const [selTerm, setSelTerm] = useState(initialPlan?.term || '');
  const [selUnitId, setSelUnitId] = useState(initialPlan?.curriculumUnitId || '');
  const [selLessonId, setSelLessonId] = useState(initialPlan?.curriculumLessonId || '');
  const [senDraftCounts, setSenDraftCounts] = useState<Partial<Record<SpecialNeedsCategoryId, string>>>({});

  // Keep synced when editing a different saved plan
  useEffect(() => {
    const nextLang: LessonPlanLanguage =
      initialPlan?.language === 'rw' ||
      initialPlan?.language === 'fr' ||
      initialPlan?.language === 'sw'
        ? initialPlan.language
        : 'en';
    contentAbortRef.current?.abort();
    setIsTranslating(false);
    setTranslatingTargetLang(null);
    setTranslationError(null);
    setPreviousPlanSnapshot(null);
    planByLangRef.current = {};
    activeContentLangRef.current = nextLang;
    setSelectedLanguage(nextLang);
    onLanguageChange?.(nextLang);
    if (initialPlan) {
      setPlan(normalizeLessonPlanStages({ ...initialPlan, language: nextLang }));
      setShowLegacyArchive(false);
      setSelClass(initialPlan.classGrade || '');
      setSelSubject(initialPlan.subject || '');
      setSelYear(initialPlan.academicYear || '');
      setSelTerm(initialPlan.term ? localizeTermLabel(initialPlan.term, 'en') : '');
      setSelUnitId(initialPlan.curriculumUnitId || '');
      setSelLessonId(initialPlan.curriculumLessonId || '');
      setSenDraftCounts({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPlan?.id]);

  // Subscribe to centralized admin-managed Rwanda CBC competences library & approved template
  useEffect(() => {
    const unsubscribeCbc = subscribeToCbcLibrary((nextLib) => setCbcLibrary(nextLib));
    const unsubscribeTpl = subscribeToLessonPlanTemplate((nextTpl) => setActiveTemplate(nextTpl));
    void loadCbcCompetencesLibrary().then((res) => setCbcLibrary(res.library));
    void loadLessonPlanTemplate().then((res) => setActiveTemplate(res.template));
    return () => {
      unsubscribeCbc();
      unsubscribeTpl();
      contentAbortRef.current?.abort();
      curriculumAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    getAppSettings().then((s) => {
      setAppSettings(s);
      if (!initialPlan && s.schoolDefaultName) {
        setPlan((prev) => ({
          ...prev,
          schoolName: prev.schoolName || s.schoolDefaultName,
          academicYear: prev.academicYear || s.academicYear
        }));
      }
    });
  }, [initialPlan]);

  useEffect(() => {
    let active = true;
    setCurriculumLoading(true);
    setCurriculumLoadError(null);
    loadCurriculumSnapshot()
      .then((snap) => {
        if (!active) return;
        setCurriculumTaxonomy(snap.taxonomy);
        setCurriculumUnits(sortCurriculumUnits(snap.units));
        if (snap.firestoreError) {
          console.warn('Curriculum Firestore read fallback:', snap.firestoreError);
        }
      })
      .catch((err) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : String(err || 'Unable to load curriculum.');
        console.warn('Failed to load official curriculum snapshot:', err);
        setCurriculumLoadError(msg);
      })
      .finally(() => {
        if (active) setCurriculumLoading(false);
      });
    return () => {
      active = false;
    };
  }, [curriculumLoadRetryNonce]);

  // Derive available cascading options directly from Grade P1–S6 -> Official REB Subjects -> Units
  const classOptions = useMemo(() => {
    const merged = Array.from(
      new Set([
        ...ALL_RWANDA_GRADES,
        ...curriculumTaxonomy.classes,
        ...curriculumUnits.map((u) => u.classGrade)
      ].filter(Boolean))
    );
    const gradeOrder = new Map<string, number>(ALL_RWANDA_GRADES.map((g, i) => [g, i]));
    return merged.sort((a, b) => {
      const ia = gradeOrder.has(a.toUpperCase()) ? gradeOrder.get(a.toUpperCase())! : 999;
      const ib = gradeOrder.has(b.toUpperCase()) ? gradeOrder.get(b.toUpperCase())! : 999;
      if (ia !== ib) return ia - ib;
      return a.localeCompare(b);
    });
  }, [curriculumTaxonomy.classes, curriculumUnits]);

  const subjectOptions = useMemo(() => {
    const officialForGrade = getOfficialSubjectsForGrade(selClass);
    const filteredUnits = filterCurriculumUnits(curriculumUnits, {
      classGrade: selClass
    });
    // Fold legacy "Ikinyarwanda P1" labels into canonical "Ikinyarwanda" while preserving unit matching
    const fromUnits = filteredUnits
      .map((u) => u.subject)
      .filter((s) => !/^ikinyarwanda\s+p[1-6]$/i.test(s.trim()));
    const fromTax = selClass
      ? []
      : curriculumTaxonomy.subjects.filter((s) => !/^ikinyarwanda\s+p[1-6]$/i.test(s.trim()));
    return Array.from(new Set([...officialForGrade, ...fromUnits, ...fromTax].filter(Boolean)));
  }, [curriculumTaxonomy.subjects, curriculumUnits, selClass]);

  const yearOptions = useMemo(() => {
    const filteredUnits = filterCurriculumUnits(curriculumUnits, {
      classGrade: selClass,
      subject: selSubject
    });
    return Array.from(
      new Set([...filteredUnits.map((u) => u.academicYear), ...curriculumTaxonomy.academicYears].filter(Boolean))
    ).sort();
  }, [curriculumTaxonomy.academicYears, curriculumUnits, selClass, selSubject]);

  const termOptions = useMemo(() => {
    const filteredUnits = filterCurriculumUnits(curriculumUnits, {
      classGrade: selClass,
      subject: selSubject,
      academicYear: selYear
    });
    return Array.from(
      new Set([...filteredUnits.map((u) => u.term), ...curriculumTaxonomy.terms, ...RWANDA_TERMS].filter(Boolean))
    );
  }, [curriculumTaxonomy.terms, curriculumUnits, selClass, selSubject, selYear]);

  const availableUnits = useMemo(
    () =>
      filterCurriculumUnits(curriculumUnits, {
        classGrade: selClass,
        subject: selSubject,
        academicYear: selYear,
        term: selTerm
      }),
    [curriculumUnits, selClass, selSubject, selYear, selTerm]
  );

  // Translate ONLY the active filtered units (and skip native Kinyarwanda curricula in rw)
  // and defer API calls until a class/subject/year/term filter is selected so opening in rw
  // or choosing P1 + Ikinyarwanda performs zero translation calls and shows zero warning.
  useEffect(() => {
    curriculumAbortRef.current?.abort();
    setCurriculumTranslateNotice(null);

    const hasNarrowFilter = Boolean(selClass || selSubject || selYear || selTerm);
    const includeLessons = Boolean(selSubject || selUnitId);
    const unitsForDisplay = hasNarrowFilter ? availableUnits : curriculumUnits;

    const nativeDisplay = buildNativeCurriculumDisplayMap(unitsForDisplay, selectedLanguage);

    if (
      !hasNarrowFilter ||
      unitsForDisplay.length === 0 ||
      selectedLanguage === 'en' ||
      !curriculumUnitsNeedTranslation(unitsForDisplay, selectedLanguage, includeLessons)
    ) {
      setIsTranslatingCurriculum(false);
      setTranslatedCurriculum(nativeDisplay);
      return;
    }

    const controller = new AbortController();
    curriculumAbortRef.current = controller;
    setIsTranslatingCurriculum(true);
    setTranslatedCurriculum(nativeDisplay);

    let latestDisplay = nativeDisplay;

    translateCurriculumDisplayMap(unitsForDisplay, selectedLanguage, controller.signal, {
      includeLessons,
      prioritizeUnitId: selUnitId || undefined,
      onProgress: (partial) => {
        if (controller.signal.aborted) return;
        latestDisplay = partial;
        setTranslatedCurriculum(partial);
      }
    })
      .then((displayMap) => {
        if (controller.signal.aborted) return;
        latestDisplay = displayMap;
        setTranslatedCurriculum(displayMap);
        setCurriculumTranslateNotice(null);
      })
      .catch((err) => {
        if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) return;
        console.warn('Curriculum display translation failed (keeping original headings):', err);
        setTranslatedCurriculum(latestDisplay);
        const baseMsg = getLessonPlanUiStrings(selectedLanguage).curriculumTranslationFallback;
        const detail = err instanceof Error && err.message ? err.message.trim() : '';
        setCurriculumTranslateNotice(
          detail && detail.length <= 180 && !baseMsg.includes(detail)
            ? `${baseMsg} (${detail})`
            : baseMsg
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsTranslatingCurriculum(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [
    curriculumUnits,
    availableUnits,
    selClass,
    selSubject,
    selYear,
    selTerm,
    selUnitId,
    selectedLanguage,
    curriculumTranslateRetryNonce
  ]);

  const selectedUnit = useMemo(
    () => availableUnits.find((u) => u.id === selUnitId) || null,
    [availableUnits, selUnitId]
  );

  const availableLessons = useMemo(
    () => (selectedUnit ? sortCurriculumLessons(selectedUnit.lessons) : []),
    [selectedUnit]
  );

  const getDisplayUnitTitle = (unit: CurriculumUnit): string =>
    selectedLanguage === 'en' ? unit.unitTitle : translatedCurriculum.units[unit.id] || unit.unitTitle;

  const getDisplayLessonTitle = (unitLesson: CurriculumUnit['lessons'][number]): string => {
    if (selectedLanguage === 'en') return unitLesson.lessonTitle;
    if (isCurriculumAssessment(unitLesson)) return localizeAssessmentLabel(selectedLanguage);
    return translatedCurriculum.lessons[unitLesson.id] || unitLesson.lessonTitle;
  };

  const getDisplaySubject = (subject: string): string => {
    if (selectedLanguage === 'en') return subject;
    const mapped = translatedCurriculum.subjects[subject];
    if (mapped && mapped !== subject) return mapped;
    return localizeSubjectLabel(subject, selectedLanguage);
  };

  const browsableUnits = useMemo(() => {
    const q = curriculumSearch.trim().toLowerCase();
    return sortCurriculumUnits(
      curriculumUnits.filter((u) => {
        if (!q) return true;
        const displayUnit = translatedCurriculum.units[u.id] || '';
        const unitMatch =
          u.unitTitle.toLowerCase().includes(q) ||
          displayUnit.toLowerCase().includes(q) ||
          u.unitNumber.toLowerCase().includes(q) ||
          u.subject.toLowerCase().includes(q) ||
          (translatedCurriculum.subjects[u.subject] || '').toLowerCase().includes(q) ||
          u.classGrade.toLowerCase().includes(q) ||
          u.term.toLowerCase().includes(q);
        const lessonMatch = u.lessons.some((l) => {
          const displayLesson = translatedCurriculum.lessons[l.id] || '';
          return (
            l.lessonTitle.toLowerCase().includes(q) ||
            displayLesson.toLowerCase().includes(q) ||
            l.lessonNumber.toLowerCase().includes(q)
          );
        });
        return unitMatch || lessonMatch;
      })
    );
  }, [curriculumUnits, curriculumSearch, translatedCurriculum]);

  const reconcileVenueForSubjectChange = (
    prevSubject: string,
    nextSubject: string,
    currentVenue: string
  ): string => {
    const trimmedVenue = (currentVenue || '').trim();
    if (!trimmedVenue) return currentVenue;

    const prevLang = detectExplicitVenueSubjectLanguage(prevSubject);
    const nextLang = detectExplicitVenueSubjectLanguage(nextSubject);
    if (!nextLang) return currentVenue;

    const matched = findMatchingVenueOption(trimmedVenue);
    if (matched) {
      setVenueChangePrompt(null);
      return matched[nextLang];
    }

    // Switching explicitly between Ikinyarwanda <-> English with a custom venue:
    // prompt the teacher to choose a new venue matching the new subject language.
    if (prevLang && prevLang !== nextLang) {
      setCustomVenueMode(false);
      setVenueChangePrompt(
        nextLang === 'rw'
          ? 'Isomo ryahindutse. Nyamuneka hitamo aho isomo ribera hashya mu Kinyarwanda.'
          : nextLang === 'sw'
            ? 'Somo limebadilika. Tafadhali chagua mahali papya pa somo kwa Kiswahili.'
            : 'The selected subject changed. Please select a new lesson venue in English.'
      );
      return '';
    }

    return currentVenue;
  };

  const handleFieldChange = (field: keyof LessonPlan, value: any) => {
    if (field === 'subject') {
      const nextSubject = String(value ?? '');
      setPlan((prev) => ({
        ...prev,
        subject: nextSubject,
        lessonLocation: reconcileVenueForSubjectChange(prev.subject, nextSubject, prev.lessonLocation)
      }));
      setSaveMessage(null);
      return;
    }
    if (field === 'lessonLocation') {
      setVenueChangePrompt(null);
    }
    setPlan((prev) => ({ ...prev, [field]: value }));
    setSaveMessage(null);
  };

  const handleLanguageSelect = async (nextLang: LessonPlanLanguage, forceRetry = false) => {
    const prevLang = activeContentLangRef.current;
    if (!forceRetry && nextLang === selectedLanguage && nextLang === prevLang && !translationError) {
      return;
    }

    const nextUi = getLessonPlanUiStrings(nextLang);
    const nextLangLabel = getLanguageOptionLabel(nextLang);

    // 1. Switch form interface language immediately
    setSelectedLanguage(nextLang);
    onLanguageChange?.(nextLang);
    setTranslationError(null);
    setSaveMessage(null);

    // Cancel any previous in-flight translation request
    contentAbortRef.current?.abort();

    if (!hasTranslatableLessonContent(plan)) {
      activeContentLangRef.current = nextLang;
      setIsTranslating(false);
      setTranslatingTargetLang(null);
      setPlan((prev) => {
        const normalized = normalizeLessonPlanStages(prev);
        return {
          ...normalized,
          language: nextLang,
          term: normalized.term ? localizeTermLabel(normalized.term, nextLang) : normalized.term,
          stages: normalized.stages.map((stage, idx) => {
            const key: FixedStageKey =
              stage.stageKey || (idx === 0 ? 'introduction' : idx === 1 ? 'development' : 'conclusion');
            return {
              ...stage,
              stageKey: key,
              stageName: getFixedStageLabel(key, nextLang)
            };
          })
        };
      });
      return;
    }

    // Save current version in snapshot map for instant switching back later
    const currentSignature = computePlanContentSignature(plan);
    planByLangRef.current[prevLang] = { signature: currentSignature, plan: { ...plan } };

    // Reuse in-memory translated snapshot if switching back to an unchanged version
    const cachedSnapshot = !forceRetry ? planByLangRef.current[nextLang] : undefined;
    if (cachedSnapshot && nextLang !== prevLang) {
      const restored: LessonPlan = {
        ...cachedSnapshot.plan,
        // Always keep latest structural/identifying fields entered by teacher
        schoolName: plan.schoolName,
        teacherName: plan.teacherName,
        date: plan.date,
        classGrade: plan.classGrade,
        unitNo: plan.unitNo,
        lessonNo: plan.lessonNo,
        duration: plan.duration,
        numberOfLearners: plan.numberOfLearners,
        numberOfBoys: plan.numberOfBoys,
        numberOfGirls: plan.numberOfGirls,
        academicYear: plan.academicYear,
        curriculumUnitId: plan.curriculumUnitId,
        curriculumLessonId: plan.curriculumLessonId,
        sourceUnitTitle: plan.sourceUnitTitle,
        sourceLessonTitle: plan.sourceLessonTitle,
        language: nextLang
      };
      setPreviousPlanSnapshot({ ...plan });
      setPlan(restored);
      activeContentLangRef.current = nextLang;
      setIsTranslating(false);
      setTranslatingTargetLang(null);
      setSaveMessage({
        type: 'success',
        text: nextUi.translationCached.replace('{lang}', nextLangLabel)
      });
      return;
    }

    // 2. Translate actual lesson plan content via server-side Gemini endpoint
    const snapshotBeforeTranslate: LessonPlan = {
      ...plan,
      stages: plan.stages.map((s) => ({ ...s }))
    };
    setPreviousPlanSnapshot(snapshotBeforeTranslate);

    const controller = new AbortController();
    contentAbortRef.current = controller;
    setIsTranslating(true);
    setTranslatingTargetLang(nextLang);

    try {
      const { plan: translatedPlan, translatedCount, cachedCount } = await translateLessonPlan(
        snapshotBeforeTranslate,
        nextLang,
        prevLang,
        controller.signal
      );

      if (controller.signal.aborted) return;

      const finalPlan: LessonPlan = {
        ...translatedPlan,
        language: nextLang
      };
      setPlan(finalPlan);
      activeContentLangRef.current = nextLang;
      planByLangRef.current[nextLang] = {
        signature: computePlanContentSignature(finalPlan),
        plan: { ...finalPlan }
      };

      setSaveMessage({
        type: 'success',
        text:
          translatedCount === 0 && cachedCount > 0
            ? nextUi.translationCached.replace('{lang}', nextLangLabel)
            : nextUi.translationDone.replace('{lang}', nextLangLabel)
      });
    } catch (err) {
      if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
        return;
      }
      // Preserve original lesson content untouched on failure
      const message =
        err instanceof Error && err.message
          ? err.message
          : nextUi.translationFailed.replace('{lang}', nextLangLabel);
      setTranslationError({
        targetLang: nextLang,
        previousLang: prevLang,
        message
      });
    } finally {
      if (!controller.signal.aborted) {
        setIsTranslating(false);
        setTranslatingTargetLang(null);
      }
    }
  };

  const handleRevertPreviousContent = () => {
    if (!previousPlanSnapshot) return;
    const restoredLang: LessonPlanLanguage =
      previousPlanSnapshot.language === 'rw' ||
      previousPlanSnapshot.language === 'fr' ||
      previousPlanSnapshot.language === 'sw'
        ? previousPlanSnapshot.language
        : 'en';
    contentAbortRef.current?.abort();
    setIsTranslating(false);
    setTranslatingTargetLang(null);
    setTranslationError(null);
    setPlan(previousPlanSnapshot);
    setSelectedLanguage(restoredLang);
    activeContentLangRef.current = restoredLang;
    onLanguageChange?.(restoredLang);
    setPreviousPlanSnapshot(null);
    setSaveMessage({
      type: 'success',
      text: getLessonPlanUiStrings(restoredLang).revertedNotice
    });
  };

  const applyUnitSelection = (unit: CurriculumUnit) => {
    setSelClass(unit.classGrade);
    setSelSubject(unit.subject);
    if (unit.academicYear) setSelYear(unit.academicYear);
    if (unit.term) setSelTerm(unit.term);
    setSelUnitId(unit.id);
    setSelLessonId('');

    const displayUnitTitle = getDisplayUnitTitle(unit);
    const displaySubject = getDisplaySubject(unit.subject);

    setPlan((prev) => ({
      ...prev,
      educationLevel: '',
      classGrade: unit.classGrade,
      subject: displaySubject,
      lessonLocation: reconcileVenueForSubjectChange(prev.subject, displaySubject, prev.lessonLocation),
      academicYear: unit.academicYear || prev.academicYear,
      term: unit.term ? localizeTermLabel(unit.term, selectedLanguage) : prev.term,
      unitNo: unit.unitNumber || prev.unitNo,
      unitTopic: displayUnitTitle,
      unitTitle: displayUnitTitle,
      keyUnitCompetence: unit.keyUnitCompetence || prev.keyUnitCompetence,
      curriculumUnitId: unit.id,
      curriculumLessonId: '',
      sourceUnitTitle: unit.unitTitle,
      language: selectedLanguage
    }));
    setSaveMessage(null);
  };

  const applyLessonSelection = (unit: CurriculumUnit, lessonId: string) => {
    const lesson = unit.lessons.find((l) => l.id === lessonId);
    if (!lesson) return;
    const isAssess = isCurriculumAssessment(lesson);
    setSelClass(unit.classGrade);
    setSelSubject(unit.subject);
    if (unit.academicYear) setSelYear(unit.academicYear);
    if (unit.term) setSelTerm(unit.term);
    setSelUnitId(unit.id);
    setSelLessonId(lesson.id);

    const displayUnitTitle = getDisplayUnitTitle(unit);
    const displayLessonTitle = getDisplayLessonTitle(lesson);
    const displaySubject = getDisplaySubject(unit.subject);
    const isP2Rw = isIkinyarwandaP2Unit(unit);
    const verifiedPage = getCurriculumLessonPageRef(lesson.id);
    const pageCitation = isP2Rw && typeof verifiedPage === 'number'
      ? `Ikinyarwanda P2 (REB, 2023), p. ${verifiedPage}`
      : '';

    setPlan((prev) => {
      let nextReferences = prev.references;
      if (pageCitation) {
        const cleaned = (prev.references || '').trim();
        if (!cleaned) {
          nextReferences = pageCitation;
        } else if (!cleaned.includes(pageCitation)) {
          // Replace any stale auto-added P2 page citation while keeping other teacher notes
          const withoutOldP2 = cleaned
            .replace(/\s*\|\s*Ikinyarwanda P2 \(REB, 2023\), p\. \d+/g, '')
            .replace(/Ikinyarwanda P2 \(REB, 2023\), p\. \d+\s*\|\s*/g, '')
            .replace(/Ikinyarwanda P2 \(REB, 2023\), p\. \d+/g, '')
            .trim();
          nextReferences = withoutOldP2 ? `${withoutOldP2} | ${pageCitation}` : pageCitation;
        }
      }

      return {
        ...prev,
        educationLevel: '',
        classGrade: unit.classGrade,
        subject: displaySubject,
        lessonLocation: reconcileVenueForSubjectChange(prev.subject, displaySubject, prev.lessonLocation),
        academicYear: unit.academicYear || prev.academicYear,
        term: unit.term ? localizeTermLabel(unit.term, selectedLanguage) : prev.term,
        unitNo: unit.unitNumber || prev.unitNo,
        unitTopic: displayUnitTitle,
        unitTitle: displayUnitTitle,
        keyUnitCompetence: unit.keyUnitCompetence || prev.keyUnitCompetence,
        lessonNo: isAssess
          ? ''
          : lesson.lessonNumber || (prev.curriculumLessonId && prev.curriculumLessonId !== lesson.id ? '' : prev.lessonNo),
        lessonTitle: displayLessonTitle,
        references: nextReferences,
        curriculumUnitId: unit.id,
        curriculumLessonId: lesson.id,
        sourceUnitTitle: unit.unitTitle,
        sourceLessonTitle: lesson.lessonTitle,
        language: selectedLanguage
      };
    });
    const pageSuffix = typeof verifiedPage === 'number' ? ` (p. ${verifiedPage})` : '';
    setSaveMessage({
      type: 'success',
      text: (isAssess
        ? ui.selectedAssessmentNotice
            .replace('{unit}', displayUnitTitle)
            .replace('{lesson}', displayLessonTitle)
        : ui.selectedLessonNotice
            .replace('{unit}', displayUnitTitle)
            .replace('{num}', lesson.lessonNumber ? `${lesson.lessonNumber} ` : '')
            .replace('{lesson}', displayLessonTitle)) + pageSuffix
    });
    setBrowseAllOpen(false);
  };

  const handleAutoGenerateCbcPlan = () => {
    const topic = plan.lessonTitle || plan.unitTopic || plan.subject;
    if (!topic.trim()) {
      setSaveMessage({
        type: 'error',
        text: ui.generateMissingTopicError
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const outline = generateCbcLessonPlanOutline({
      subject: plan.subject,
      classGrade: plan.classGrade,
      lessonTitle: plan.lessonTitle,
      unitTopic: plan.unitTopic,
      duration: plan.duration || '40 min',
      term: plan.term || localizeTermLabel('Term 1', selectedLanguage),
      language: selectedLanguage
    });

    const rawStages = Array.isArray(plan.stages) ? plan.stages : [];
    const normalizedPrev = normalizeLessonPlanStages(plan);
    const hasAnyActivity = normalizedPrev.stages.some(
      (s) => Boolean(s.teacherActivities?.trim()) || Boolean(s.learnerActivities?.trim())
    );
    const adminTimings = activeTemplate.adminStageDefaults?.stageTimings || {};
    const adminDesc = activeTemplate.adminStageDefaults?.activitiesDescription?.trim() || '';
    const outlineStages = normalizeLessonPlanStages({
      ...normalizedPrev,
      stages: outline.stages || []
    }).stages;
    const baseStages = hasAnyActivity ? normalizedPrev.stages : outlineStages;
    const mergedStages = baseStages.map((stage, idx) => {
      const stageKey: FixedStageKey =
        stage.stageKey || (idx === 0 ? 'introduction' : idx === 1 ? 'development' : 'conclusion');
      const rawMatch = rawStages.find((rs, rIdx) => {
        const key = rs?.stageKey || (rIdx === 0 ? 'introduction' : rIdx === 1 ? 'development' : rIdx === 2 ? 'conclusion' : undefined);
        return key === stageKey;
      });
      const outlineMatch = outlineStages.find((os) => os.stageKey === stageKey);
      return {
        ...stage,
        duration: rawMatch?.duration?.trim() || adminTimings[stageKey]?.trim() || outlineMatch?.duration || stage.duration || ''
      };
    });

    const normalizedSen = normalizeSpecialNeedsSelections(
      normalizedPrev.specialNeedsCategories !== undefined
        ? normalizedPrev.specialNeedsCategories
        : parseSpecialNeedsFromText(normalizedPrev.specialNeedsLearners)
    );
    const resolvedSpecialNeeds =
      normalizedSen.length > 0
        ? formatSpecialNeedsSelections(normalizedSen)
        : normalizedPrev.specialNeedsLearners || outline.specialNeedsLearners || '';

    const generatedPlan: LessonPlan = normalizeLessonPlanStages({
      ...normalizedPrev,
      language: selectedLanguage,
      unitTopic: normalizedPrev.unitTopic || normalizedPrev.unitTitle || '',
      unitTitle: normalizedPrev.unitTitle || normalizedPrev.unitTopic || '',
      keyUnitCompetence: normalizedPrev.keyUnitCompetence || outline.keyUnitCompetence || '',
      learningObjectives: normalizedPrev.learningObjectives || outline.learningObjectives || '',
      teachingMaterials: normalizedPrev.teachingMaterials || outline.teachingMaterials || '',
      references: normalizedPrev.references || outline.references || '',
      specialNeedsCategories: normalizedSen.length > 0 ? normalizedSen : normalizedPrev.specialNeedsCategories,
      specialNeedsLearners: resolvedSpecialNeeds,
      teacherSelfEvaluation: normalizedPrev.teacherSelfEvaluation || outline.teacherSelfEvaluation || '',
      activitiesDescription: normalizedPrev.activitiesDescription?.trim() || adminDesc,
      stages: mergedStages
    });

    setPlan(generatedPlan);
    activeContentLangRef.current = selectedLanguage;
    setSaveMessage({
      type: 'success',
      text: ui.generateSuccess
    });
    // Open Generated Final Document immediately so Timing, Description, and Generic Competences appear right away
    onPrintPreview(generatedPlan);
  };

  // FIXED THREE-STAGE MANAGEMENT (Introduction, Development, Conclusion)
  const handleUpdateFixedStage = (
    stageKey: FixedStageKey,
    field: 'duration' | 'teacherActivities' | 'learnerActivities',
    value: string
  ) => {
    setPlan((prev) => {
      const normalized = normalizeLessonPlanStages(prev);
      return {
        ...normalized,
        stages: normalized.stages.map((s, idx) => {
          const currentKey: FixedStageKey =
            s.stageKey || (idx === 0 ? 'introduction' : idx === 1 ? 'development' : 'conclusion');
          if (currentKey !== stageKey) return s;
          return {
            ...s,
            stageKey: currentKey,
            stageName: getFixedStageLabel(currentKey, selectedLanguage),
            [field]: value
          };
        })
      };
    });
    setSaveMessage(null);
  };

  // Structured Special Educational Needs (5 categories with integer learner counts >= 1)
  const activeSenSelections: SpecialNeedsSelection[] = useMemo(() => {
    if (Array.isArray(plan.specialNeedsCategories)) {
      return normalizeSpecialNeedsSelections(plan.specialNeedsCategories);
    }
    return parseSpecialNeedsFromText(plan.specialNeedsLearners);
  }, [plan.specialNeedsCategories, plan.specialNeedsLearners]);

  const activeSenMap = useMemo(() => {
    const map = new Map<SpecialNeedsCategoryId, number>();
    for (const sel of activeSenSelections) {
      map.set(sel.categoryId, sel.count);
    }
    return map;
  }, [activeSenSelections]);

  const senFormattedSummary = useMemo(
    () => formatSpecialNeedsSelections(activeSenSelections),
    [activeSenSelections]
  );

  const commitSenSelections = (nextRaw: SpecialNeedsSelection[]) => {
    const next = normalizeSpecialNeedsSelections(nextRaw);
    const formatted = formatSpecialNeedsSelections(next);
    setPlan((prev) => ({
      ...prev,
      specialNeedsCategories: next,
      specialNeedsLearners: formatted
    }));
    setSaveMessage(null);
  };

  const handleToggleSenCategory = (categoryId: SpecialNeedsCategoryId, checked: boolean) => {
    if (checked) {
      const existingCount = activeSenMap.get(categoryId) ?? 1;
      const next = [
        ...activeSenSelections.filter((s) => s.categoryId !== categoryId),
        { categoryId, count: Math.max(1, existingCount) }
      ];
      setSenDraftCounts((prev) => ({ ...prev, [categoryId]: String(Math.max(1, existingCount)) }));
      commitSenSelections(next);
    } else {
      const next = activeSenSelections.filter((s) => s.categoryId !== categoryId);
      setSenDraftCounts((prev) => {
        const copy = { ...prev };
        delete copy[categoryId];
        return copy;
      });
      commitSenSelections(next);
    }
  };

  const handleSenCountChange = (categoryId: SpecialNeedsCategoryId, rawValue: string) => {
    const digitsOnly = rawValue.replace(/[^\d]/g, '');
    setSenDraftCounts((prev) => ({ ...prev, [categoryId]: digitsOnly }));
    const parsed = normalizeSpecialNeedsCount(digitsOnly);
    if (parsed !== null) {
      const next = [
        ...activeSenSelections.filter((s) => s.categoryId !== categoryId),
        { categoryId, count: parsed }
      ];
      commitSenSelections(next);
    }
  };

  const handleSenCountBlur = (categoryId: SpecialNeedsCategoryId) => {
    const currentValid = activeSenMap.get(categoryId) ?? 1;
    const rawDraft = senDraftCounts[categoryId];
    const parsed = normalizeSpecialNeedsCount(rawDraft);
    const finalCount = parsed !== null ? parsed : Math.max(1, currentValid);
    setSenDraftCounts((prev) => ({ ...prev, [categoryId]: String(finalCount) }));
    const next = [
      ...activeSenSelections.filter((s) => s.categoryId !== categoryId),
      { categoryId, count: finalCount }
    ];
    commitSenSelections(next);
  };

  const fixedStages = useMemo(() => normalizeLessonPlanStages(plan).stages, [plan]);

  const tplLabels = useMemo(
    () => resolveAllTemplateLabels(activeTemplate, selectedLanguage, getLessonPlanLabels(selectedLanguage)),
    [activeTemplate, selectedLanguage]
  );

  const autoCbc = useMemo(
    () => formatAutomaticCbcColumn(plan, selectedLanguage, cbcLibrary),
    [
      plan.classGrade,
      plan.subject,
      plan.unitTopic,
      plan.unitTitle,
      plan.lessonTitle,
      plan.learningObjectives,
      selectedLanguage,
      cbcLibrary
    ]
  );

  const getCbcForStage = (stageKey: FixedStageKey): FormattedCbcSection => {
    const raw =
      activeTemplate.cbcDisplayMode === 'per_stage'
        ? formatAutomaticCbcForStage(plan, stageKey, selectedLanguage, cbcLibrary)
        : autoCbc;
    const genericDeleted = Boolean(
      activeTemplate.deletedLabels?.cbcGenericHeading ||
        !('cbcGenericHeading' in activeTemplate.labels)
    );
    const crossCuttingDeleted = Boolean(
      activeTemplate.deletedLabels?.cbcCrossCuttingHeading ||
        !('cbcCrossCuttingHeading' in activeTemplate.labels)
    );
    return {
      ...raw,
      genericHeading: genericDeleted
        ? ''
        : (tplLabels.cbcGenericHeading || raw.genericHeading),
      crossCuttingHeading: crossCuttingDeleted
        ? ''
        : (tplLabels.cbcCrossCuttingHeading || raw.crossCuttingHeading)
    };
  };

  const actColWidths = useMemo(() => {
    const cols = activeTemplate.tables.activities_table?.columns || [];
    const findW = (role: string, fallback: number) =>
      cols.find((c) => c.role === role)?.widthPct ?? fallback;
    return {
      timing: findW('timing', 15),
      teacher: findW('teacher', 29),
      learner: findW('learner', 29),
      cbc: findW('cbc', 27)
    };
  }, [activeTemplate]);

  const isSharedMergedCbc = activeTemplate.cbcDisplayMode === 'shared_merged';

  const hasLegacyArchive = Boolean(
    plan.migratedFromLegacyStages ||
      (plan.legacyStagesArchive && plan.legacyStagesArchive.length > 0) ||
      (plan.legacyCompetencesArchive && plan.legacyCompetencesArchive.trim().length > 0)
  );

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!plan.lessonTitle.trim() && !plan.subject.trim()) {
      setSaveMessage({ type: 'error', text: ui.lessonTitleRequired });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setIsSaving(true);
    setSaveMessage(null);

    const syncedPlan: LessonPlan = normalizeLessonPlanStages({
      ...plan,
      language: activeContentLangRef.current,
      unitTopic: plan.unitTopic || plan.unitTitle || '',
      unitTitle: plan.unitTitle || plan.unitTopic || ''
    });
    const result = await onSavePlan(syncedPlan);
    setIsSaving(false);

    if (result.success) {
      setSaveMessage({ type: 'success', text: t.saveSuccess });
      setTimeout(() => setSaveMessage(null), 4000);
    } else {
      setSaveMessage({
        type: 'error',
        text: result.error || t.saveError
      });
    }
  };

  const subjectDatalistOptions = useMemo(
    () =>
      Array.from(
        new Set([...(appSettings?.availableSubjects || []), ...curriculumTaxonomy.subjects, ...curriculumUnits.map((u) => u.subject)].filter(Boolean))
      ),
    [appSettings?.availableSubjects, curriculumTaxonomy.subjects, curriculumUnits]
  );

  const classDatalistOptions = useMemo(
    () =>
      Array.from(
        new Set([...(appSettings?.availableClasses || []), ...curriculumTaxonomy.classes, ...curriculumUnits.map((u) => u.classGrade)].filter(Boolean))
      ),
    [appSettings?.availableClasses, curriculumTaxonomy.classes, curriculumUnits]
  );

  return (
    <div className="space-y-5 sm:space-y-6 pb-28 sm:pb-20 w-full min-w-0 max-w-full overflow-x-clip">
      {/* Action Bar — normal flow on mobile so it never hides form content beneath the sticky site header */}
      <div className="bg-white rounded-xl p-3.5 sm:p-5 border border-slate-200 shadow-sm relative md:sticky md:top-20 z-20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-slate-900 leading-tight break-words">
              {plan.lessonTitle.trim() ? plan.lessonTitle : t.editorTitleDefault}
            </h1>
            <p className="text-xs text-slate-500">
              {t.editorSubtext}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAutoGenerateCbcPlan}
            disabled={isTranslating}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-lg text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 transition-colors border border-emerald-300 shadow-2xs cursor-pointer disabled:opacity-50"
            title={ui.generateTooltip}
          >
            <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{ui.generateButton}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onPrintPreview({
                ...plan,
                language: activeContentLangRef.current,
                unitTopic: plan.unitTopic || plan.unitTitle || '',
                unitTitle: plan.unitTitle || plan.unitTopic || ''
              })
            }
            disabled={isTranslating}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors border border-slate-300 cursor-pointer disabled:opacity-50"
            title={t.printPreviewPdf}
          >
            <Printer className="w-4 h-4 text-slate-600 shrink-0" />
            <span>{t.printPreviewPdf}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSave()}
            disabled={isSaving || isTranslating}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 sm:py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition-all disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4 shrink-0" />
            <span>{isSaving ? t.saving : t.save}</span>
          </button>
        </div>
      </div>

      {/* Notifications banner */}
      {saveMessage && (
        <div
          className={`p-3.5 sm:p-4 rounded-xl text-xs sm:text-sm font-semibold flex flex-wrap items-center justify-between gap-2 shadow-sm ${
            saveMessage.type === 'success'
              ? 'bg-emerald-50 border border-emerald-300 text-emerald-800'
              : 'bg-red-50 border border-red-300 text-red-800'
          }`}
        >
          <div className="flex items-start gap-2 min-w-0 flex-1">
            {saveMessage.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            )}
            <span className="break-words">{saveMessage.text}</span>
          </div>
        </div>
      )}

      {/* ================= OFFICIAL FORMAT: IMBATA Y'ISOMO ================= */}
      <div className="bg-white rounded-xl border border-slate-300 shadow-md p-3.5 sm:p-6 lg:p-7 space-y-6 w-full min-w-0">
        {/* Title Header (respects permanent deletion or hidden title section) */}
        {(() => {
          const titleSection = activeTemplate.sections.find((s) => s.id === 'title');
          const showTitle =
            titleSection?.visible !== false &&
            !activeTemplate.deletedLabels?.docTitle &&
            'docTitle' in activeTemplate.labels &&
            Boolean(tplLabels.docTitle);
          const customBlocks = activeTemplate.sections.filter(
            (s) => s.isCustomBlock && s.visible && resolveCustomBlockText(s, selectedLanguage).trim()
          );
          if (!showTitle && customBlocks.length === 0) return null;
          return (
            <div className="pb-2 border-b border-slate-200 space-y-2">
              {showTitle && (
                <div className="text-center">
                  <h2
                    data-testid="editor-doc-title"
                    className="text-lg sm:text-xl font-extrabold uppercase tracking-wider sm:tracking-widest text-slate-900 break-words"
                  >
                    {tplLabels.docTitle}
                  </h2>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    {t.curriculumSubtitle}
                  </p>
                </div>
              )}
              {customBlocks.length > 0 && (
                <div className="space-y-1.5 pt-1" data-testid="editor-custom-blocks">
                  {customBlocks.map((sec) => {
                    const text = resolveCustomBlockText(sec, selectedLanguage);
                    const bs = sec.style || {};
                    const Tag = sec.blockKind === 'heading' ? 'h3' : sec.blockKind === 'subheading' ? 'h4' : 'div';
                    return (
                      <Tag
                        key={sec.id}
                        data-testid={`editor-custom-block-${sec.id}`}
                        className="whitespace-pre-wrap break-words"
                        style={{
                          fontWeight: bs.bold ? 700 : sec.blockKind === 'text' ? 400 : 700,
                          fontStyle: bs.italic ? 'italic' : 'normal',
                          textDecoration: bs.underline ? 'underline' : 'none',
                          textAlign: bs.textAlign || 'left',
                          color: bs.color || '#0f172a',
                          backgroundColor: bs.backgroundColor || undefined,
                          fontSize:
                            sec.blockKind === 'heading'
                              ? '0.95rem'
                              : sec.blockKind === 'subheading'
                                ? '0.85rem'
                                : '0.8rem'
                        }}
                      >
                        {text}
                      </Tag>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* ================= SELECT LESSON PLAN LANGUAGE ================= */}
        <div
          className="rounded-xl border border-slate-300 bg-slate-50 p-3.5 sm:p-4 space-y-3"
          data-testid="lesson-language-selector"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0 mt-0.5">
                <Languages className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <label
                  htmlFor="lesson-plan-language-select"
                  className="block text-xs sm:text-sm font-bold text-slate-900 leading-snug"
                >
                  {ui.selectLanguageTitle}
                </label>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                  {ui.selectLanguageHelp}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
              <select
                id="lesson-plan-language-select"
                value={selectedLanguage}
                onChange={(e) => handleLanguageSelect(e.target.value as LessonPlanLanguage)}
                disabled={isTranslating}
                className="w-full sm:w-60 min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-lg border-2 border-slate-400 bg-white text-sm sm:text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60 cursor-pointer"
              >
                {LESSON_PLAN_LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {isTranslating && (
            <div
              data-testid="lesson-translation-loading"
              className="flex items-center gap-2.5 rounded-lg bg-sky-50 border border-sky-200 px-3 py-2 text-xs font-semibold text-sky-900"
            >
              <Loader2 className="w-4 h-4 text-sky-600 animate-spin shrink-0" />
              <span>
                {ui.translatingContent.replace(
                  '{lang}',
                  getLanguageOptionLabel(translatingTargetLang || selectedLanguage)
                )}
              </span>
            </div>
          )}

          {translationError && (
            <div
              data-testid="lesson-translation-error"
              className="rounded-lg bg-rose-50 border border-rose-300 px-3.5 py-2.5 text-xs text-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
            >
              <div className="flex items-start gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span className="font-semibold break-words">{translationError.message}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleLanguageSelect(translationError.targetLang, true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{ui.retryTranslation}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTranslationError(null);
                    setSelectedLanguage(translationError.previousLang);
                    onLanguageChange?.(translationError.previousLang);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-rose-300 text-rose-800 hover:bg-rose-100 font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{getLanguageOptionLabel(translationError.previousLang)}</span>
                </button>
              </div>
            </div>
          )}

          {!isTranslating && !translationError && previousPlanSnapshot && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 pt-0.5 border-t border-slate-200/80">
              <span>
                {ui.curriculumOriginalDbNote}
              </span>
              <button
                type="button"
                onClick={handleRevertPreviousContent}
                className="inline-flex items-center gap-1 font-bold text-slate-700 hover:text-emerald-700 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{ui.revertContent}</span>
              </button>
            </div>
          )}
        </div>

        {/* ================= CURRICULUM PICKER (Connected to Admin Curriculum Management) ================= */}
        <div
          className="rounded-xl border border-emerald-200 bg-emerald-50/50 overflow-hidden"
          data-testid="lesson-curriculum-selector"
        >
          <button
            type="button"
            onClick={() => setCurriculumOpen((prev) => !prev)}
            className="w-full px-4 py-3 bg-emerald-50 border-b border-emerald-200/80 flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Library className="w-4 h-4 text-emerald-700 shrink-0" />
              <div className="min-w-0">
                <span className="block text-xs sm:text-sm font-bold text-emerald-950">
                  {ui.curriculumSectionTitle}
                </span>
                <span className="block text-[11px] text-emerald-800/80" data-testid="curriculum-available-count">
                  {curriculumLoading
                    ? ui.curriculumLoading
                    : curriculumLoadError
                      ? 'Could not load official curriculum.'
                      : isTranslatingCurriculum
                        ? ui.curriculumTranslating.replace('{lang}', getLanguageOptionLabel(selectedLanguage))
                        : availableUnits.length > 0
                          ? ui.curriculumAvailable.replace('{count}', String(availableUnits.length))
                          : curriculumUnits.length > 0
                            ? ui.noMatchingUnits
                            : ui.curriculumEmpty}
                </span>
              </div>
            </div>
            {curriculumOpen ? (
              <ChevronDown className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <ChevronRight className="w-4 h-4 text-emerald-700 shrink-0" />
            )}
          </button>

          {curriculumOpen && curriculumLoadError && (
            <div className="m-3.5 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2.5 text-[11px] font-medium text-rose-900 flex flex-wrap items-center justify-between gap-2">
              <span>{curriculumLoadError}</span>
              <button
                type="button"
                data-testid="curriculum-retry-load-btn"
                onClick={() => setCurriculumLoadRetryNonce((n) => n + 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-rose-300 text-rose-800 hover:bg-rose-100 font-bold cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {curriculumOpen && curriculumUnits.length > 0 && (
            <div className="p-3.5 sm:p-4 space-y-3.5">
              {curriculumTranslateNotice && (
                <div
                  data-testid="curriculum-translate-notice"
                  className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] font-medium text-amber-900 flex flex-wrap items-center justify-between gap-2"
                >
                  <span>{curriculumTranslateNotice}</span>
                  <button
                    type="button"
                    data-testid="curriculum-retry-translate-btn"
                    onClick={() => setCurriculumTranslateRetryNonce((n) => n + 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 font-bold cursor-pointer shrink-0"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>{ui.retryTranslation}</span>
                  </button>
                </div>
              )}

              {/* Cascading dropdowns: Class/Grade (P1–S6) -> Subject -> Year -> Term -> Unit -> Lesson */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="cur-sel-class" className="block text-xs font-bold text-slate-800 mb-1">
                    {ui.classGradeLabel}
                  </label>
                  <select
                    id="cur-sel-class"
                    value={selClass}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelClass(val);
                      setSelSubject('');
                      setSelYear('');
                      setSelUnitId('');
                      setSelLessonId('');
                      if (val) handleFieldChange('classGrade', val);
                    }}
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm sm:text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="">{ui.selectClassPlaceholder}</option>
                    {classOptions.map((cl) => (
                      <option key={cl} value={cl}>
                        {cl}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="cur-sel-subject" className="block text-xs font-bold text-slate-800 mb-1">
                    {ui.subjectLabel}
                  </label>
                  <select
                    id="cur-sel-subject"
                    value={selSubject}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelSubject(val);
                      setSelYear('');
                      setSelUnitId('');
                      setSelLessonId('');
                      if (val) handleFieldChange('subject', getDisplaySubject(val));
                    }}
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm sm:text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="">{ui.selectSubjectPlaceholder}</option>
                    {subjectOptions.map((s) => (
                      <option key={s} value={s}>
                        {getDisplaySubject(s)}
                      </option>
                    ))}
                  </select>
                </div>

                {yearOptions.length > 0 && (
                  <div>
                    <label htmlFor="cur-sel-year" className="block text-xs font-bold text-slate-800 mb-1">
                      {ui.academicYearOptional}
                    </label>
                    <select
                      id="cur-sel-year"
                      value={selYear}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSelYear(val);
                        setSelUnitId('');
                        setSelLessonId('');
                        if (val) handleFieldChange('academicYear', val);
                      }}
                      className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm sm:text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="">{ui.allAcademicYears}</option>
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label htmlFor="cur-sel-term" className="block text-xs font-bold text-slate-800 mb-1">
                    {ui.termOptional}
                  </label>
                  <select
                    id="cur-sel-term"
                    value={selTerm}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelTerm(val);
                      setSelUnitId('');
                      setSelLessonId('');
                      if (val) handleFieldChange('term', localizeTermLabel(val, selectedLanguage));
                    }}
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm sm:text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="">{ui.allTerms}</option>
                    {termOptions.map((tm) => (
                      <option key={tm} value={tm}>
                        {localizeTermLabel(tm, selectedLanguage)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="cur-sel-unit" className="block text-xs font-bold text-slate-800 mb-1">
                    {ui.unitTitleLabel.replace('{count}', String(availableUnits.length))}
                  </label>
                  <select
                    id="cur-sel-unit"
                    value={selUnitId}
                    onChange={(e) => {
                      const chosen = availableUnits.find((u) => u.id === e.target.value);
                      if (chosen) {
                        applyUnitSelection(chosen);
                      } else {
                        setSelUnitId('');
                        setSelLessonId('');
                      }
                    }}
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-emerald-400 bg-white text-sm sm:text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="">
                      {availableUnits.length === 0 ? ui.noMatchingUnits : ui.selectUnitPlaceholder}
                    </option>
                    {availableUnits.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.unitNumber ? `${localizeUnitCode(u.unitNumber, selectedLanguage)}: ` : ''}
                        {getDisplayUnitTitle(u)} ({u.classGrade} • {getDisplaySubject(u.subject)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Lesson & Assessment selector under selected Unit */}
              {selectedUnit && (() => {
                const numberedLessons = availableLessons.filter((l) => !isCurriculumAssessment(l));
                const assessmentEntries = availableLessons.filter((l) => isCurriculumAssessment(l));
                return (
                  <div>
                    <label htmlFor="cur-sel-lesson" className="block text-xs font-bold text-slate-800 mb-1">
                      {ui.lessonAssessmentLabel.replace('{unit}', getDisplayUnitTitle(selectedUnit))} ({numberedLessons.length} {ui.lessonSingular}
                      {assessmentEntries.length > 0 ? `, ${assessmentEntries.length} ${ui.assessmentSingular}` : ''})
                    </label>
                    <select
                      id="cur-sel-lesson"
                      value={selLessonId}
                      onChange={(e) => {
                        if (e.target.value) {
                          applyLessonSelection(selectedUnit, e.target.value);
                        } else {
                          setSelLessonId('');
                        }
                      }}
                      className="w-full min-h-[44px] px-3 py-2 rounded-lg border-2 border-emerald-500 bg-white text-sm sm:text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="">
                        {availableLessons.length === 0 ? ui.noLessonsInUnit : ui.selectLessonPlaceholder}
                      </option>
                      {numberedLessons.length > 0 && (
                        <optgroup label={ui.lessonsGroupLabel}>
                          {numberedLessons.map((l, idx) => (
                            <option key={l.id} value={l.id}>
                              {l.lessonNumber ? `${l.lessonNumber} ` : `${idx + 1}. `}
                              {getDisplayLessonTitle(l)}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {assessmentEntries.length > 0 && (
                        <optgroup label={ui.unitAssessmentGroupLabel}>
                          {assessmentEntries.map((l) => (
                            <option key={l.id} value={l.id}>
                              {getDisplayLessonTitle(l)}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                    {isIkinyarwandaP2Unit(selectedUnit) && selLessonId && (() => {
                      const pageRef = getCurriculumLessonPageRef(selLessonId);
                      return (
                        <div
                          data-testid="curriculum-lesson-page-ref"
                          className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-emerald-900 bg-emerald-50/80 border border-emerald-200 rounded-md px-2.5 py-1.5"
                        >
                          <BookOpen className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span>REB Second Edition, 2023</span>
                          <span>•</span>
                          <span>
                            {typeof pageRef === 'number'
                              ? selectedLanguage === 'rw'
                                ? `Urupapuro rw'igitabo: ${pageRef}`
                                : selectedLanguage === 'fr'
                                  ? `Page du manuel : ${pageRef}`
                                  : selectedLanguage === 'sw'
                                    ? `Ukurasa wa kitabu: ${pageRef}`
                                    : `Textbook page: p. ${pageRef}`
                              : selectedLanguage === 'rw'
                                ? "Urupapuro rw'igitabo ntiruragenzurwa"
                                : selectedLanguage === 'fr'
                                  ? 'Page du manuel à vérifier'
                                  : selectedLanguage === 'sw'
                                    ? 'Ukurasa wa kitabu unasubiri uthibitisho'
                                    : 'Textbook page pending verification'}
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                );
              })()}

              {/* Browse & search all units/lessons */}
              <div className="pt-1 border-t border-emerald-200/70">
                <button
                  type="button"
                  onClick={() => setBrowseAllOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 hover:text-emerald-950 cursor-pointer py-1"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{browseAllOpen ? ui.browseHide : ui.browseShow}</span>
                </button>

                {browseAllOpen && (
                  <div className="mt-2.5 space-y-2.5">
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={curriculumSearch}
                        onChange={(e) => setCurriculumSearch(e.target.value)}
                        placeholder={ui.browsePlaceholder}
                        className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-lg border border-slate-300 bg-white text-sm sm:text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>

                    <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                      {browsableUnits.length === 0 ? (
                        <p className="text-xs text-slate-500 italic py-2">
                          {ui.browseEmpty.replace('{query}', curriculumSearch)}
                        </p>
                      ) : (
                        browsableUnits.map((u) => {
                          const lessons = sortCurriculumLessons(u.lessons);
                          const isExpanded =
                            Boolean(curriculumSearch.trim()) ||
                            expandedBrowseUnitIds.includes(u.id) ||
                            selUnitId === u.id;
                          const toggleUnitExpanded = () => {
                            setExpandedBrowseUnitIds((prev) =>
                              prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                            );
                          };
                          return (
                            <div
                              key={u.id}
                              data-testid={`curriculum-browse-unit-${u.id}`}
                              className="rounded-lg border border-slate-200 bg-white overflow-hidden"
                            >
                              <div className="p-3 flex flex-wrap items-start justify-between gap-2 bg-slate-50/60 hover:bg-emerald-50/50 transition-colors">
                                <button
                                  type="button"
                                  onClick={toggleUnitExpanded}
                                  aria-expanded={isExpanded}
                                  data-testid={`curriculum-browse-unit-toggle-${u.id}`}
                                  className="flex items-start gap-2 min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                                  ) : (
                                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                                  )}
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap gap-1 text-[10px] font-bold text-slate-600 mb-0.5">
                                      <span>{u.classGrade}</span>
                                      <span>•</span>
                                      <span>{getDisplaySubject(u.subject)}</span>
                                      {u.term && (
                                        <>
                                          <span>•</span>
                                          <span>{localizeTermLabel(u.term, selectedLanguage)}</span>
                                        </>
                                      )}
                                      <span>•</span>
                                      <span className="text-emerald-700">{lessons.length}</span>
                                    </div>
                                    <p className="text-xs font-bold text-slate-900 break-words">
                                      {u.unitNumber ? `${u.unitNumber}: ` : ''}
                                      {getDisplayUnitTitle(u)}
                                    </p>
                                  </div>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    applyUnitSelection(u);
                                    setExpandedBrowseUnitIds((prev) =>
                                      prev.includes(u.id) ? prev : [...prev, u.id]
                                    );
                                  }}
                                  className="px-2.5 py-1 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-900 text-[11px] font-bold cursor-pointer shrink-0"
                                >
                                  {ui.useUnitBtn}
                                </button>
                              </div>
                              {isExpanded && lessons.length > 0 && (
                                <div className="p-3 pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                  {lessons.map((l, idx) => {
                                    const isAssess = isCurriculumAssessment(l);
                                    return (
                                      <button
                                        key={l.id}
                                        type="button"
                                        onClick={() => applyLessonSelection(u, l.id)}
                                        data-testid={`curriculum-browse-lesson-${l.id}`}
                                        className={`text-left px-2.5 py-1.5 rounded-md border text-xs cursor-pointer break-words ${
                                          isAssess
                                            ? 'border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 font-semibold'
                                            : selLessonId === l.id
                                              ? 'border-emerald-500 bg-emerald-50 text-emerald-950 font-bold'
                                              : 'border-slate-200 hover:border-emerald-400 hover:bg-emerald-50 text-slate-800'
                                        }`}
                                      >
                                        {isAssess ? (
                                          <span className="inline-block mr-1.5 px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-950 text-[10px] font-bold uppercase">
                                            {ui.assessmentBadge}
                                          </span>
                                        ) : (
                                          <span className="font-bold text-emerald-700 mr-1">
                                            {l.lessonNumber ? `${l.lessonNumber}` : `${idx + 1}.`}
                                          </span>
                                        )}{' '}
                                        {getDisplayLessonTitle(l)}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Separate Supplementary Material section for Ikinyarwanda P2 (NOT a 9th unit) */}
              {((selClass.trim().toUpperCase() === 'P2' &&
                selSubject.trim().toLowerCase() === 'ikinyarwanda') ||
                (selectedUnit && isIkinyarwandaP2Unit(selectedUnit))) && (() => {
                const supp = getIkinyarwandaP2SupplementaryInfo();
                return (
                  <div
                    data-testid="ikinyarwanda-p2-supplementary-section"
                    className="rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2.5 text-xs text-sky-950 space-y-1"
                  >
                    <div className="flex flex-wrap items-center gap-2 font-bold">
                      <BookOpenCheck className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                      <span>{supp.title}</span>
                      <span className="text-[10px] font-semibold text-sky-800 bg-sky-100 border border-sky-200 px-1.5 py-0.5 rounded">
                        {selectedLanguage === 'rw'
                          ? "Inyongera (si umutwe wa 9)"
                          : selectedLanguage === 'fr'
                            ? 'Supplémentaire (pas une 9e unité)'
                            : selectedLanguage === 'sw'
                              ? 'Ziada (si mada ya 9)'
                              : 'Supplementary (not Unit 9)'}
                      </span>
                    </div>
                    <p className="text-[11px] text-sky-900 leading-snug">
                      {selectedLanguage === 'rw'
                        ? `Iki gice cyo mu gitabo ${supp.edition} kigenewe imyandiko y'inyongera yo kwitoza gusoma. Imitwe n'impapuro z'imyandiko imwe n'imwe ntibiragenzurwa kuko PDF ya REB itabonekaga (HTTP 502).`
                        : selectedLanguage === 'sw'
                          ? `Sehemu ya ziada ya kusoma kutoka ${supp.edition}. Vichwa na nambari za kurasa zinasubiri uthibitisho.`
                          : `Supplementary reading section from ${supp.edition}. Individual reading titles and page numbers are pending verification because the REB PDF returned HTTP 502.`}
                    </p>
                  </div>
                );
              })()}
            </div>
          )}
        </div>

        {/* ================= 1. STUDENTS IDENTIFICATION ================= */}
        <div className="rounded-lg border border-slate-300 overflow-hidden">
          <div className="bg-slate-100 px-4 py-2.5 border-b border-slate-300 font-bold text-xs uppercase text-slate-800 flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>1. {t.studentsIdTitle}</span>
          </div>

          {/* School Name & Teacher's Name Fields (single source of truth: plan.schoolName & plan.teacherName) */}
          <div className="bg-slate-50 px-4 py-3 border-b border-slate-300 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 min-w-0">
              <label htmlFor="schoolNameInput" className="font-bold text-slate-800 shrink-0">
                {t.schoolNameLabel}:
              </label>
              <input
                id="schoolNameInput"
                type="text"
                value={plan.schoolName || ''}
                onChange={(e) => handleFieldChange('schoolName', e.target.value)}
                placeholder={t.schoolNamePlaceholder || 'Enter school name (e.g., GS GITUMBA)'}
                className="w-full sm:flex-1 min-h-[42px] sm:min-h-0 px-3 py-2 sm:py-1.5 rounded border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm sm:text-xs font-semibold text-slate-900 bg-white"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 min-w-0">
              <label htmlFor="teacherNameInput" className="font-bold text-slate-800 shrink-0">
                {t.teacherNameLabel}:
              </label>
              <input
                id="teacherNameInput"
                data-testid="teacher-name-input"
                type="text"
                value={plan.teacherName || ''}
                onChange={(e) => handleFieldChange('teacherName', e.target.value)}
                placeholder={t.teacherNamePlaceholder || "Enter teacher's full name"}
                className="w-full sm:flex-1 min-h-[42px] sm:min-h-0 px-3 py-2 sm:py-1.5 rounded border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm sm:text-xs font-semibold text-slate-900 bg-white"
              />
            </div>
          </div>

          {/* Mobile & small tablet stacked grid (no horizontal scroll) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-4 md:hidden bg-white">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">{t.termCol}</label>
              <select
                value={plan.term}
                onChange={(e) => handleFieldChange('term', e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-semibold bg-white text-slate-900"
              >
                <option value="">{t.termPlaceholder}</option>
                {termOptions.map((termItem) => {
                  const localizedTerm = localizeTermLabel(termItem, selectedLanguage);
                  return (
                    <option key={termItem} value={localizedTerm}>
                      {localizedTerm}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">{t.dateCol}</label>
              <input
                type="date"
                value={plan.date}
                onChange={(e) => handleFieldChange('date', e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm bg-white text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">{t.subjectCol}</label>
              <input
                type="text"
                list="admin-subjects-list"
                value={plan.subject}
                onChange={(e) => handleFieldChange('subject', e.target.value)}
                placeholder={t.subjectPlaceholder}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-medium bg-white text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">{t.classCol}</label>
              <input
                type="text"
                list="admin-classes-list"
                value={plan.classGrade}
                onChange={(e) => handleFieldChange('classGrade', e.target.value)}
                placeholder={t.classPlaceholder}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-medium bg-white text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">{t.unitNoCol}</label>
              <input
                type="text"
                value={plan.unitNo}
                onChange={(e) => handleFieldChange('unitNo', e.target.value)}
                placeholder={t.unitNoPlaceholder}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-medium bg-white text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">{t.lessonNoCol}</label>
              <input
                type="text"
                value={plan.lessonNo}
                onChange={(e) => handleFieldChange('lessonNo', e.target.value)}
                placeholder={t.lessonNoPlaceholder}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-medium bg-white text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">{t.durationCol}</label>
              <input
                type="text"
                value={plan.duration}
                onChange={(e) => handleFieldChange('duration', e.target.value)}
                placeholder={t.durationPlaceholder}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-medium bg-white text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">{t.learnersCol}</label>
              <input
                type="text"
                value={plan.numberOfLearners}
                onChange={(e) => handleFieldChange('numberOfLearners', e.target.value)}
                placeholder={t.learnersPlaceholder}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-medium bg-white text-slate-900"
              />
            </div>
          </div>

          {/* Desktop 8-column metadata table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-800 font-bold border-b border-slate-300 text-center">
                  <th className="border-r border-slate-300 p-2.5">{t.termCol}</th>
                  <th className="border-r border-slate-300 p-2.5">{t.dateCol}</th>
                  <th className="border-r border-slate-300 p-2.5">{t.subjectCol}</th>
                  <th className="border-r border-slate-300 p-2.5">{t.classCol}</th>
                  <th className="border-r border-slate-300 p-2.5">{t.unitNoCol}</th>
                  <th className="border-r border-slate-300 p-2.5">{t.lessonNoCol}</th>
                  <th className="border-r border-slate-300 p-2.5">{t.durationCol}</th>
                  <th className="p-2.5">{t.learnersCol}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border-r border-slate-300 p-2 bg-slate-50/50">
                    <select
                      value={plan.term}
                      onChange={(e) => handleFieldChange('term', e.target.value)}
                      className="w-full px-2 py-1.5 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-xs font-semibold bg-white"
                    >
                      <option value="">{t.termPlaceholder}</option>
                      {termOptions.map((termItem) => {
                        const localizedTerm = localizeTermLabel(termItem, selectedLanguage);
                        return (
                          <option key={termItem} value={localizedTerm}>
                            {localizedTerm}
                          </option>
                        );
                      })}
                    </select>
                  </td>
                  <td className="border-r border-slate-300 p-2">
                    <input
                      type="date"
                      value={plan.date}
                      onChange={(e) => handleFieldChange('date', e.target.value)}
                      className="w-full px-2 py-1 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-xs bg-white"
                    />
                  </td>
                  <td className="border-r border-slate-300 p-2">
                    <input
                      type="text"
                      list="admin-subjects-list"
                      value={plan.subject}
                      onChange={(e) => handleFieldChange('subject', e.target.value)}
                      placeholder={t.subjectPlaceholder}
                      className="w-full px-2 py-1.5 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-xs font-medium"
                    />
                  </td>
                  <td className="border-r border-slate-300 p-2">
                    <input
                      type="text"
                      list="admin-classes-list"
                      value={plan.classGrade}
                      onChange={(e) => handleFieldChange('classGrade', e.target.value)}
                      placeholder={t.classPlaceholder}
                      className="w-full px-2 py-1.5 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-xs font-medium"
                    />
                  </td>
                  <td className="border-r border-slate-300 p-2">
                    <input
                      type="text"
                      value={plan.unitNo}
                      onChange={(e) => handleFieldChange('unitNo', e.target.value)}
                      placeholder={t.unitNoPlaceholder}
                      className="w-full px-2 py-1.5 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-xs text-center font-medium"
                    />
                  </td>
                  <td className="border-r border-slate-300 p-2">
                    <input
                      type="text"
                      value={plan.lessonNo}
                      onChange={(e) => handleFieldChange('lessonNo', e.target.value)}
                      placeholder={t.lessonNoPlaceholder}
                      className="w-full px-2 py-1.5 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-xs text-center font-medium"
                    />
                  </td>
                  <td className="border-r border-slate-300 p-2">
                    <input
                      type="text"
                      value={plan.duration}
                      onChange={(e) => handleFieldChange('duration', e.target.value)}
                      placeholder={t.durationPlaceholder}
                      className="w-full px-2 py-1.5 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-xs text-center font-medium"
                    />
                  </td>
                  <td className="p-2">
                    <input
                      type="text"
                      value={plan.numberOfLearners}
                      onChange={(e) => handleFieldChange('numberOfLearners', e.target.value)}
                      placeholder={t.learnersPlaceholder}
                      className="w-full px-2 py-1.5 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-xs text-center font-medium"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <datalist id="admin-subjects-list">
            {subjectDatalistOptions.map((sub) => (
              <option key={sub} value={sub} />
            ))}
          </datalist>
          <datalist id="admin-classes-list">
            {classDatalistOptions.map((cls) => (
              <option key={cls} value={cls} />
            ))}
          </datalist>
        </div>

        {/* ================= TABLE 2: OBJECTIVES & CONTEXT ================= */}
        {/* Stacked vertically on mobile (label on top, full-width input below); table-row on md+ */}
        <div className="rounded-lg border border-slate-300 overflow-hidden">
          <div className="bg-slate-100 px-4 py-2.5 border-b border-slate-300 font-bold text-xs uppercase text-slate-800">
            2. {t.section2Title}
          </div>
          <table className="block md:table w-full text-sm md:text-xs border-collapse" data-testid="lesson-section2-table">
            <tbody className="block md:table-row-group divide-y divide-slate-200">
              {/* Row 1: Special Needs */}
              <tr className="block md:table-row hover:bg-slate-50/50">
                <td className="block md:table-cell w-full md:w-[34%] px-3.5 py-2.5 md:p-3 font-bold text-slate-900 bg-slate-50/90 border-b md:border-b-0 md:border-r border-slate-200 align-top">
                  {t.specialNeedsLabel}
                </td>
                <td className="block md:table-cell w-full px-3.5 py-3 md:p-3">
                  <div className="space-y-1.5" data-testid="sen-categories-selector">
                    {SPECIAL_NEEDS_CATEGORIES.map((category) => {
                      const isChecked = activeSenMap.has(category.id);
                      const countValue = activeSenMap.get(category.id) ?? 1;
                      const draftValue = senDraftCounts[category.id];
                      const displayedCount = draftValue !== undefined ? draftValue : String(countValue);
                      return (
                        <div
                          key={category.id}
                          data-testid={`sen-option-${category.id}`}
                          className={`flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border transition-colors ${
                            isChecked
                              ? 'border-emerald-400 bg-emerald-50/60'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer select-none min-w-0 flex-1 py-0.5">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => handleToggleSenCategory(category.id, e.target.checked)}
                              data-testid={`sen-checkbox-${category.id}`}
                              className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 accent-emerald-600 shrink-0 cursor-pointer"
                            />
                            <span className="leading-snug">{category.label}</span>
                          </label>

                          {isChecked && (
                            <div className="flex items-center gap-1.5 shrink-0 pl-6 sm:pl-0">
                              <input
                                type="number"
                                min={1}
                                step={1}
                                inputMode="numeric"
                                aria-label={`Number of learners for ${category.label}`}
                                data-testid={`sen-count-${category.id}`}
                                value={displayedCount}
                                onChange={(e) => handleSenCountChange(category.id, e.target.value)}
                                onBlur={() => handleSenCountBlur(category.id)}
                                className="w-16 px-2 py-1 rounded-md border border-emerald-400 bg-white text-xs font-bold text-slate-900 text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                              />
                              <span className="text-[11px] font-medium text-slate-600 whitespace-nowrap">
                                {countValue === 1 ? 'learner' : 'learners'}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {senFormattedSummary ? (
                      <div
                        data-testid="sen-formatted-preview"
                        className="mt-1.5 px-2.5 py-1.5 rounded-md bg-slate-50 border border-slate-200 text-[11px] text-slate-700 leading-snug"
                      >
                        <span className="font-semibold text-slate-900">Final Lesson Plan:</span>{' '}
                        {senFormattedSummary}
                      </div>
                    ) : plan.specialNeedsLearners.trim() ? (
                      <div
                        data-testid="sen-legacy-text-note"
                        className="mt-1.5 px-2.5 py-1.5 rounded-md bg-amber-50/70 border border-amber-200 text-[11px] text-slate-700 flex items-start justify-between gap-2"
                      >
                        <span className="leading-snug">
                          <span className="font-semibold text-slate-900">Saved note:</span>{' '}
                          {plan.specialNeedsLearners}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleFieldChange('specialNeedsLearners', '')}
                          className="text-[11px] font-semibold text-slate-500 hover:text-rose-600 shrink-0 cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    ) : null}
                  </div>
                </td>
              </tr>

              {/* Row 2: Unit Topic / Title */}
              <tr className="block md:table-row hover:bg-slate-50/50">
                <td className="block md:table-cell w-full md:w-[34%] px-3.5 py-2.5 md:p-3 font-bold text-slate-900 bg-slate-50/90 border-b md:border-b-0 md:border-r border-slate-200 align-top">
                  {t.unitTopicLabel}
                </td>
                <td className="block md:table-cell w-full px-3.5 py-3 md:p-3">
                  <AutoGrowingTextarea
                    minRows={3}
                    value={plan.unitTopic || plan.unitTitle || ''}
                    onChange={(e) => {
                      const v = e.target.value;
                      setPlan((prev) => ({ ...prev, unitTopic: v, unitTitle: v }));
                      setSaveMessage(null);
                    }}
                    placeholder={t.unitTopicPlaceholder}
                    className="min-h-[84px] md:min-h-[60px] p-2.5 md:p-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 md:focus:ring-1 focus:ring-emerald-500 text-sm md:text-xs text-slate-900 bg-white"
                  />
                </td>
              </tr>

              {/* Row 3: Key Unit Competence */}
              <tr className="block md:table-row hover:bg-slate-50/50">
                <td className="block md:table-cell w-full md:w-[34%] px-3.5 py-2.5 md:p-3 font-bold text-slate-900 bg-slate-50/90 border-b md:border-b-0 md:border-r border-slate-200 align-top">
                  {t.keyCompetenceLabel}
                </td>
                <td className="block md:table-cell w-full px-3.5 py-3 md:p-3">
                  <AutoGrowingTextarea
                    minRows={3}
                    value={plan.keyUnitCompetence}
                    onChange={(e) => handleFieldChange('keyUnitCompetence', e.target.value)}
                    placeholder={t.keyCompetencePlaceholder}
                    className="min-h-[84px] md:min-h-[60px] p-2.5 md:p-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 md:focus:ring-1 focus:ring-emerald-500 text-sm md:text-xs text-slate-900 bg-white"
                  />
                </td>
              </tr>

              {/* Row 4: Lesson Title */}
              <tr className="block md:table-row hover:bg-slate-50/50">
                <td className="block md:table-cell w-full md:w-[34%] px-3.5 py-2.5 md:p-3 font-bold text-slate-900 bg-slate-50/90 border-b md:border-b-0 md:border-r border-slate-200 align-top">
                  {t.lessonTitleLabel} <span className="text-red-500">*</span>
                </td>
                <td className="block md:table-cell w-full px-3.5 py-3 md:p-3">
                  <AutoGrowingTextarea
                    minRows={2}
                    value={plan.lessonTitle}
                    onChange={(e) => handleFieldChange('lessonTitle', e.target.value)}
                    placeholder={t.lessonTitlePlaceholder}
                    className="min-h-[64px] md:min-h-[54px] p-2.5 md:p-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 md:focus:ring-1 focus:ring-emerald-500 text-sm md:text-xs font-semibold text-slate-900 bg-white"
                    required
                  />
                </td>
              </tr>

              {/* Row 5: Learning Objectives */}
              <tr className="block md:table-row hover:bg-slate-50/50">
                <td className="block md:table-cell w-full md:w-[34%] px-3.5 py-2.5 md:p-3 font-bold text-slate-900 bg-slate-50/90 border-b md:border-b-0 md:border-r border-slate-200 align-top">
                  {t.learningObjectivesLabel}
                </td>
                <td className="block md:table-cell w-full px-3.5 py-3 md:p-3">
                  <AutoGrowingTextarea
                    minRows={3}
                    value={plan.learningObjectives}
                    onChange={(e) => handleFieldChange('learningObjectives', e.target.value)}
                    placeholder={t.learningObjectivesPlaceholder}
                    className="min-h-[92px] md:min-h-[64px] p-2.5 md:p-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 md:focus:ring-1 focus:ring-emerald-500 text-sm md:text-xs text-slate-900 bg-white"
                  />
                </td>
              </tr>

              {/* Row 6: Lesson Location (dynamic single-language by selected subject) */}
              {(() => {
                const activeVenueSubject = (plan.subject || selSubject || '').trim();
                const venueLang = detectLessonVenueLanguage(activeVenueSubject, selectedLanguage);
                const venueLabel = getLessonVenueFieldLabel(activeVenueSubject, selectedLanguage);
                const venueOptions = getLessonVenueOptions(venueLang);

                const rawVenue = plan.lessonLocation || '';
                const matchedOption = findMatchingVenueOption(rawVenue);
                const currentVenueDisplay = matchedOption ? matchedOption[venueLang] : rawVenue;
                const isPredefinedVenue = Boolean(matchedOption);
                const showCustomVenueInput =
                  customVenueMode || (Boolean(rawVenue.trim()) && !isPredefinedVenue);
                const venueSelectValue = showCustomVenueInput
                  ? CUSTOM_VENUE_OPTION_VALUE
                  : isPredefinedVenue
                    ? currentVenueDisplay
                    : '';

                const venuePlaceholder =
                  venueLang === 'rw'
                    ? '-- Hitamo aho isomo ribera --'
                    : venueLang === 'sw'
                      ? '-- Chagua mahali pa somo --'
                      : '-- Select lesson venue --';
                const customOptionLabel =
                  venueLang === 'rw' ? 'Ikindi' : venueLang === 'sw' ? 'Nyingine' : 'Other';
                const customInputPlaceholder =
                  venueLang === 'rw'
                    ? 'Andika aho isomo ribera...'
                    : venueLang === 'sw'
                      ? 'Andika mahali pa somo...'
                      : 'Enter custom lesson venue...';

                return (
                  <tr className="block md:table-row hover:bg-slate-50/50">
                    <td className="block md:table-cell w-full md:w-[34%] px-3.5 py-2.5 md:p-3 font-bold text-slate-900 bg-slate-50/90 border-b md:border-b-0 md:border-r border-slate-200 align-top">
                      <label htmlFor="lesson-venue-select" data-testid="lesson-venue-label">
                        {venueLabel}
                      </label>
                    </td>
                    <td className="block md:table-cell w-full px-3.5 py-3 md:p-3 space-y-2">
                      <select
                        id="lesson-venue-select"
                        data-testid="lesson-venue-select"
                        value={venueSelectValue}
                        onChange={(e) => {
                          const val = e.target.value;
                          setVenueChangePrompt(null);
                          if (val === CUSTOM_VENUE_OPTION_VALUE) {
                            setCustomVenueMode(true);
                            if (isPredefinedVenue) {
                              handleFieldChange('lessonLocation', '');
                            }
                          } else {
                            setCustomVenueMode(false);
                            handleFieldChange('lessonLocation', val);
                          }
                        }}
                        className="w-full min-h-[44px] md:min-h-0 p-2.5 md:p-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 md:focus:ring-1 focus:ring-emerald-500 text-sm md:text-xs text-slate-900 bg-white"
                      >
                        <option value="">{venuePlaceholder}</option>
                        {venueOptions.map((venue) => (
                          <option key={venue} value={venue}>
                            {venue}
                          </option>
                        ))}
                        <option value={CUSTOM_VENUE_OPTION_VALUE}>{customOptionLabel}</option>
                      </select>

                      {venueChangePrompt && (
                        <p
                          data-testid="lesson-venue-language-prompt"
                          className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5"
                        >
                          {venueChangePrompt}
                        </p>
                      )}

                      {showCustomVenueInput && (
                        <input
                          type="text"
                          data-testid="lesson-venue-custom-input"
                          aria-label={customInputPlaceholder}
                          value={rawVenue}
                          onChange={(e) => handleFieldChange('lessonLocation', e.target.value)}
                          placeholder={customInputPlaceholder}
                          className="w-full min-h-[44px] md:min-h-0 p-2.5 md:p-2 rounded-lg border border-emerald-400 focus:outline-none focus:ring-2 md:focus:ring-1 focus:ring-emerald-500 text-sm md:text-xs text-slate-900 bg-white"
                        />
                      )}
                    </td>
                  </tr>
                );
              })()}

              {/* Row 7: Teaching Materials */}
              <tr className="block md:table-row hover:bg-slate-50/50">
                <td className="block md:table-cell w-full md:w-[34%] px-3.5 py-2.5 md:p-3 font-bold text-slate-900 bg-slate-50/90 border-b md:border-b-0 md:border-r border-slate-200 align-top">
                  {t.materialsLabel}
                </td>
                <td className="block md:table-cell w-full px-3.5 py-3 md:p-3">
                  <AutoGrowingTextarea
                    minRows={3}
                    value={plan.teachingMaterials}
                    onChange={(e) => handleFieldChange('teachingMaterials', e.target.value)}
                    placeholder={t.materialsPlaceholder}
                    className="min-h-[84px] md:min-h-[60px] p-2.5 md:p-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 md:focus:ring-1 focus:ring-emerald-500 text-sm md:text-xs text-slate-900 bg-white"
                  />
                </td>
              </tr>

              {/* Row 8: References */}
              <tr className="block md:table-row hover:bg-slate-50/50">
                <td className="block md:table-cell w-full md:w-[34%] px-3.5 py-2.5 md:p-3 font-bold text-slate-900 bg-slate-50/90 border-b md:border-b-0 md:border-r border-slate-200 align-top">
                  {t.referencesLabel}
                </td>
                <td className="block md:table-cell w-full px-3.5 py-3 md:p-3">
                  <AutoGrowingTextarea
                    minRows={3}
                    value={plan.references}
                    onChange={(e) => handleFieldChange('references', e.target.value)}
                    placeholder={t.referencesPlaceholder}
                    className="min-h-[84px] md:min-h-[60px] p-2.5 md:p-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 md:focus:ring-1 focus:ring-emerald-500 text-sm md:text-xs text-slate-900 bg-white"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* ================= TABLE 3: MAIN 3-STAGE 4-COLUMN LESSON PLAN TABLE ================= */}
        <div className="rounded-xl border-2 border-slate-400 overflow-hidden shadow-sm">
          {/* Main Table Toolbar */}
          <div className="bg-slate-900 text-white px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wide">
                3. {t.mainTableTitle}
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                {t.mainTableSubtext}
              </p>
            </div>
          </div>

          {/* Read-only notice for non-destructively migrated legacy plans */}
          {hasLegacyArchive && (
            <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-xs text-amber-950">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{ui.legacyPreservedNotice}</span>
                <button
                  type="button"
                  onClick={() => setShowLegacyArchive((prev) => !prev)}
                  className="text-xs font-bold text-amber-900 underline cursor-pointer"
                >
                  {showLegacyArchive ? ui.hideDetailsLabel : 'View archived notes'}
                </button>
              </div>
              {showLegacyArchive && (
                <div className="mt-2.5 space-y-2 border-t border-amber-200 pt-2 text-[11px] leading-relaxed">
                  {plan.legacyCompetencesArchive && (
                    <div className="bg-white rounded-lg border border-amber-200 p-2.5">
                      <div className="font-bold text-slate-900 mb-1">Archived Previous Competences / Cross-Cutting Notes:</div>
                      <pre className="whitespace-pre-wrap break-words font-sans text-slate-700">{plan.legacyCompetencesArchive}</pre>
                    </div>
                  )}
                  {plan.legacyStagesArchive && plan.legacyStagesArchive.length > 0 && (
                    <div className="bg-white rounded-lg border border-amber-200 p-2.5 space-y-1.5">
                      <div className="font-bold text-slate-900">
                        Archived Previous Stage Entries ({plan.legacyStagesArchive.length}):
                      </div>
                      {plan.legacyStagesArchive.map((ls, lIdx) => (
                        <div key={ls.id || lIdx} className="border-t border-slate-100 pt-1.5 first:border-t-0 first:pt-0">
                          <div className="font-bold text-slate-800">
                            {lIdx + 1}. {ls.stageName || 'Stage'} {ls.duration ? `(${ls.duration})` : ''}
                          </div>
                          {ls.teacherActivities && (
                            <div className="text-slate-700 whitespace-pre-wrap break-words">
                              <strong>Teacher:</strong> {ls.teacherActivities}
                            </div>
                          )}
                          {ls.learnerActivities && (
                            <div className="text-slate-700 whitespace-pre-wrap break-words">
                              <strong>Learners:</strong> {ls.learnerActivities}
                            </div>
                          )}
                          {ls.competencesAndCrossCutting && (
                            <div className="text-slate-700 whitespace-pre-wrap break-words">
                              <strong>CBC:</strong> {ls.competencesAndCrossCutting}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="p-3 sm:p-5 space-y-4">
            {/* Mobile & Tablet vertically stacked fixed 3 sections (Teacher's & Learners' Activities only) */}
            <div className="space-y-4 lg:hidden" data-testid="lesson-stages-mobile-cards">
              {fixedStages.map((stage, idx) => {
                const stageKey: FixedStageKey =
                  stage.stageKey || (idx === 0 ? 'introduction' : idx === 1 ? 'development' : 'conclusion');
                const stageHeading =
                  stageKey === 'introduction'
                    ? tplLabels.stageIntroduction
                    : stageKey === 'development'
                      ? tplLabels.stageDevelopment
                      : tplLabels.stageConclusion;
                return (
                  <div
                    key={stageKey}
                    data-testid={`mobile-fixed-stage-${stageKey}`}
                    className="rounded-xl border border-slate-300 bg-white overflow-hidden shadow-xs"
                  >
                    <div className="bg-slate-100 border-b border-slate-300 px-3.5 py-2.5">
                      <span className="text-xs font-extrabold uppercase text-slate-900">
                        {idx + 1}. {stageHeading}
                      </span>
                    </div>

                    <div className="p-3.5 space-y-3.5">
                      <div>
                        <label
                          htmlFor={`m-teacher-${stageKey}`}
                          className="block text-xs font-bold text-slate-800 mb-1"
                        >
                          {tplLabels.teacherActivities}
                        </label>
                        <AutoGrowingTextarea
                          id={`m-teacher-${stageKey}`}
                          minRows={4}
                          value={stage.teacherActivities}
                          onChange={(e) => handleUpdateFixedStage(stageKey, 'teacherActivities', e.target.value)}
                          placeholder={t.teacherActPlaceholder}
                          className="min-h-[110px] p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm text-slate-900 bg-white"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`m-learner-${stageKey}`}
                          className="block text-xs font-bold text-slate-800 mb-1"
                        >
                          {tplLabels.learnerActivities}
                        </label>
                        <AutoGrowingTextarea
                          id={`m-learner-${stageKey}`}
                          minRows={4}
                          value={stage.learnerActivities}
                          onChange={(e) => handleUpdateFixedStage(stageKey, 'learnerActivities', e.target.value)}
                          placeholder={t.learnerActPlaceholder}
                          className="min-h-[110px] p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm text-slate-900 bg-white"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop teacher activities table (Stage | Teacher's Activity | Learners' Activity) */}
            <div className="hidden lg:block overflow-x-auto rounded-lg border border-slate-300">
              <table className="w-full text-xs text-left border-collapse table-fixed" data-testid="lesson-fixed-stages-table">
                <thead>
                  <tr className="bg-slate-100 text-slate-900 font-bold border-b border-slate-300 text-center">
                    <th
                      rowSpan={2}
                      className="border-r border-slate-300 p-2.5 align-middle"
                      style={{ width: '16%' }}
                    >
                      Lesson Stage
                    </th>
                    <th
                      colSpan={2}
                      className="p-2.5"
                      style={{ width: '84%' }}
                    >
                      {tplLabels.activitiesGroup}
                    </th>
                  </tr>
                  <tr className="bg-slate-200 text-slate-900 font-bold border-b border-slate-300 text-center">
                    <th
                      className="border-r border-slate-300 p-2"
                      style={{ width: '42%' }}
                    >
                      {tplLabels.teacherActivities}
                    </th>
                    <th
                      className="p-2"
                      style={{ width: '42%' }}
                    >
                      {tplLabels.learnerActivities}
                    </th>
                  </tr>
                </thead>

                <tbody className="bg-white">
                  {fixedStages.map((stage, idx) => {
                    const stageKey: FixedStageKey =
                      stage.stageKey || (idx === 0 ? 'introduction' : idx === 1 ? 'development' : 'conclusion');
                    const stageHeading =
                      stageKey === 'introduction'
                        ? tplLabels.stageIntroduction
                        : stageKey === 'development'
                          ? tplLabels.stageDevelopment
                          : tplLabels.stageConclusion;
                    const rowMinHeight = stageKey === 'development' ? 'min-h-[190px]' : 'min-h-[120px]';
                    const rowBorderClass = idx < 2 ? 'border-b border-slate-400' : '';

                    return (
                      <tr key={stageKey} className="hover:bg-slate-50/60 transition-colors align-top">
                        <td className={`border-r border-slate-300 ${rowBorderClass} p-2.5 bg-slate-50/80`}>
                          <span className="text-[11px] font-extrabold uppercase text-slate-900 block leading-snug">
                            {idx + 1}. {stageHeading}
                          </span>
                        </td>

                        <td className={`border-r border-slate-300 ${rowBorderClass} p-2.5`}>
                          <AutoGrowingTextarea
                            aria-label={`${stageHeading} ${tplLabels.teacherActivities}`}
                            minRows={stageKey === 'development' ? 8 : 5}
                            value={stage.teacherActivities}
                            onChange={(e) => handleUpdateFixedStage(stageKey, 'teacherActivities', e.target.value)}
                            placeholder={t.teacherActPlaceholder}
                            className={`p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-xs text-slate-900 ${rowMinHeight}`}
                          />
                        </td>

                        <td className={`${rowBorderClass} p-2.5`}>
                          <AutoGrowingTextarea
                            aria-label={`${stageHeading} ${tplLabels.learnerActivities}`}
                            minRows={stageKey === 'development' ? 8 : 5}
                            value={stage.learnerActivities}
                            onChange={(e) => handleUpdateFixedStage(stageKey, 'learnerActivities', e.target.value)}
                            placeholder={t.learnerActPlaceholder}
                            className={`p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-xs text-slate-900 ${rowMinHeight}`}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 font-medium">
              <span>{t.stagesCountSummary}</span>
            </div>
          </div>

          {/* ================= BOTTOM ROW: ISUZUMA MWARIMU YIKORA ================= */}
          <div className="border-t border-slate-300 p-3.5 sm:p-4 bg-slate-50/80">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-800 mb-1.5">
              {t.selfEvaluationLabel}
            </label>
            <AutoGrowingTextarea
              minRows={3}
              value={plan.teacherSelfEvaluation}
              onChange={(e) => handleFieldChange('teacherSelfEvaluation', e.target.value)}
              placeholder={t.selfEvaluationPlaceholder}
              className="min-h-[92px] md:min-h-[72px] p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 md:focus:ring-1 focus:ring-emerald-500 text-sm md:text-xs text-slate-900 bg-white"
            />
          </div>
        </div>

        {/* Optional Non-Intrusive Bottom Ad Placement (after form, before final Print/Preview/Save controls; hidden on print/export) */}
        <LessonPlanAdSlot placement="bottom" className="my-2" />

        {/* Bottom Actions */}
        <div className="pt-4 border-t border-slate-200 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={onCancelOrNew}
            className="w-full sm:w-auto px-4 py-2.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 border border-slate-200 sm:border-transparent transition-colors cursor-pointer"
          >
            {t.resetNewPlan}
          </button>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                onPrintPreview({
                  ...plan,
                  language: activeContentLangRef.current,
                  unitTopic: plan.unitTopic || plan.unitTitle || '',
                  unitTitle: plan.unitTitle || plan.unitTopic || ''
                })
              }
              disabled={isTranslating}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 transition-colors border border-slate-300 cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-4 h-4 text-slate-600" />
              <span>{t.printPreviewPdf}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSave()}
              disabled={isSaving || isTranslating}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 sm:py-2.5 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? t.saving : t.save}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// --- Merged from src/components/GeneralActivitiesBankPanel.tsx ---

interface GeneralActivitiesBankPanelProps {
  currentPlan: LessonPlan;
  stageLabels: Record<ActivityBankStageKey, string>;
  defaultOpen?: boolean;
  onApplyToLessonPlan: (
    entry: ActivityBankEntry,
    selection: ActivityBankSelection,
    mode: 'replace' | 'append'
  ) => void;
}

export const GeneralActivitiesBankPanel: React.FC<GeneralActivitiesBankPanelProps> = ({
  currentPlan,
  stageLabels,
  defaultOpen = false,
  onApplyToLessonPlan
}) => {
  const { isAdmin } = useAuth();
  const [open, setOpen] = useState(defaultOpen);
  const [entries, setEntries] = useState<ActivityBankEntry[]>(() =>
    isAdmin ? loadActivityBankEntries() : []
  );
  const [activeId, setActiveId] = useState<string>(() =>
    isAdmin ? loadActivityBankEntries()[0]?.id || '' : ''
  );
  const [selection, setSelection] = useState<ActivityBankSelection>(() => {
    if (!isAdmin) return buildEmptyActivitySelection();
    const first = loadActivityBankEntries()[0];
    return first ? buildFullActivitySelection(first) : buildEmptyActivitySelection();
  });
  const [applyMode, setApplyMode] = useState<'replace' | 'append'>('replace');
  const [editingEntry, setEditingEntry] = useState<ActivityBankEntry | null>(null);
  const [newStepDrafts, setNewStepDrafts] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) {
      setOpen(false);
      setEntries([]);
      setActiveId('');
      setSelection(buildEmptyActivitySelection());
      setEditingEntry(null);
      setNewStepDrafts({});
      setNotice(null);
      setConfirmDeleteId(null);
      return;
    }
    const loaded = loadActivityBankEntries();
    setEntries(loaded);
    setActiveId((prev) => (prev && loaded.some((e) => e.id === prev) ? prev : loaded[0]?.id || ''));
  }, [isAdmin]);

  const activeEntry = useMemo(
    () => (isAdmin ? entries.find((e) => e.id === activeId) || entries[0] || null : null),
    [isAdmin, entries, activeId]
  );

  useEffect(() => {
    if (isAdmin && activeEntry && !editingEntry) {
      setSelection(buildFullActivitySelection(activeEntry));
    }
  }, [isAdmin, activeEntry?.id]);

  const showNotice = (msg: string) => {
    if (!isAdmin) return;
    setNotice(msg);
    setTimeout(() => setNotice((prev) => (prev === msg ? null : prev)), 4000);
  };

  const selectedCount = countSelectedActivitySteps(selection);

  const handleSelectEntry = (id: string) => {
    if (!isAdmin) return;
    setActiveId(id);
    setEditingEntry(null);
    setConfirmDeleteId(null);
    const found = entries.find((e) => e.id === id);
    if (found) setSelection(buildFullActivitySelection(found));
  };

  const toggleStep = (stageKey: ActivityBankStageKey, role: 'teacher' | 'learner', idx: number) => {
    if (!isAdmin) return;
    setSelection((prev) => {
      const listKey = role === 'teacher' ? 'teacherIndices' : 'learnerIndices';
      const cur = prev.stages[stageKey][listKey];
      const next = cur.includes(idx) ? cur.filter((x) => x !== idx) : [...cur, idx].sort((a, b) => a - b);
      return {
        ...prev,
        stages: {
          ...prev.stages,
          [stageKey]: {
            ...prev.stages[stageKey],
            [listKey]: next
          }
        }
      };
    });
  };

  const toggleStageAll = (stageKey: ActivityBankStageKey, checked: boolean) => {
    if (!isAdmin || !activeEntry) return;
    setSelection((prev) => ({
      ...prev,
      stages: {
        ...prev.stages,
        [stageKey]: {
          includeTiming: checked && Boolean(activeEntry.stages[stageKey].timing.trim()),
          teacherIndices: checked ? activeEntry.stages[stageKey].teacherSteps.map((_, i) => i) : [],
          learnerIndices: checked ? activeEntry.stages[stageKey].learnerSteps.map((_, i) => i) : []
        }
      }
    }));
  };

  const handleStartEdit = () => {
    if (!isAdmin || !activeEntry) return;
    setEditingEntry(cloneActivityBankEntry(activeEntry));
    setNewStepDrafts({});
    setConfirmDeleteId(null);
  };

  const handleCreateBlankPreset = () => {
    if (!isAdmin) return;
    const blank = createBlankActivityBankEntry('New General Activity Set');
    setEditingEntry(blank);
    setNewStepDrafts({});
    setOpen(true);
    setConfirmDeleteId(null);
  };

  const handleSaveCurrentPlanAsPreset = () => {
    if (!isAdmin) return;
    const fromPlan = createEntryFromLessonPlan(currentPlan);
    const hasAny = ACTIVITY_BANK_STAGE_ORDER.some(
      (k) => fromPlan.stages[k].teacherSteps.length > 0 || fromPlan.stages[k].learnerSteps.length > 0
    );
    if (!hasAny && !fromPlan.description) {
      showNotice('Enter at least one activity step or description in your Lesson Plan first.');
      return;
    }
    const nextEntries = saveActivityBankEntry(fromPlan);
    setEntries(nextEntries);
    setActiveId(fromPlan.id);
    setSelection(buildFullActivitySelection(fromPlan));
    setEditingEntry(null);
    setOpen(true);
    showNotice(`Saved "${fromPlan.title}" to your Activities Bank for reuse.`);
  };

  const handleSaveEditedPreset = (saveAsCopy = false) => {
    if (!isAdmin || !editingEntry) return;
    const cleanTitle = editingEntry.title.trim() || 'Untitled Activity Set';
    const baseEntry: ActivityBankEntry = saveAsCopy
      ? {
          ...cloneActivityBankEntry(editingEntry),
          id: `custom-act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          title: `${cleanTitle} (Copy)`,
          isBuiltIn: false,
          createdAt: new Date().toISOString()
        }
      : { ...cloneActivityBankEntry(editingEntry), title: cleanTitle };

    ACTIVITY_BANK_STAGE_ORDER.forEach((k) => {
      baseEntry.stages[k].teacherSteps = baseEntry.stages[k].teacherSteps
        .map((s) => stripLeadingStepPrefix(s))
        .filter(Boolean);
      baseEntry.stages[k].learnerSteps = baseEntry.stages[k].learnerSteps
        .map((s) => stripLeadingStepPrefix(s))
        .filter(Boolean);
    });

    const nextEntries = saveActivityBankEntry(baseEntry);
    setEntries(nextEntries);
    setActiveId(baseEntry.id);
    setSelection(buildFullActivitySelection(baseEntry));
    setEditingEntry(null);
    showNotice(`Saved "${baseEntry.title}" to Activities Bank.`);
  };

  const handleConfirmDelete = (entryId: string) => {
    if (!isAdmin) return;
    const nextEntries = deleteActivityBankEntry(entryId);
    setEntries(nextEntries);
    setConfirmDeleteId(null);
    setEditingEntry(null);
    const fallback = nextEntries.find((e) => e.id === entryId) || nextEntries[0];
    if (fallback) {
      setActiveId(fallback.id);
      setSelection(buildFullActivitySelection(fallback));
    }
    showNotice(
      entries.find((e) => e.id === entryId)?.isBuiltIn
        ? 'Sample activity set restored to its original default.'
        : 'Custom activity set deleted from your bank.'
    );
  };

  const updateEditingStep = (
    stageKey: ActivityBankStageKey,
    role: 'teacher' | 'learner',
    idx: number,
    value: string
  ) => {
    if (!isAdmin) return;
    setEditingEntry((prev) => {
      if (!prev) return prev;
      const listKey = role === 'teacher' ? 'teacherSteps' : 'learnerSteps';
      const nextList = [...prev.stages[stageKey][listKey]];
      nextList[idx] = value;
      return {
        ...prev,
        stages: {
          ...prev.stages,
          [stageKey]: {
            ...prev.stages[stageKey],
            [listKey]: nextList
          }
        }
      };
    });
  };

  const addEditingStep = (stageKey: ActivityBankStageKey, role: 'teacher' | 'learner') => {
    if (!isAdmin) return;
    const draftKey = `${stageKey}_${role}`;
    const raw = stripLeadingStepPrefix(newStepDrafts[draftKey] || '');
    setEditingEntry((prev) => {
      if (!prev) return prev;
      const listKey = role === 'teacher' ? 'teacherSteps' : 'learnerSteps';
      return {
        ...prev,
        stages: {
          ...prev.stages,
          [stageKey]: {
            ...prev.stages[stageKey],
            [listKey]: [...prev.stages[stageKey][listKey], raw]
          }
        }
      };
    });
    setNewStepDrafts((prev) => ({ ...prev, [draftKey]: '' }));
  };

  const deleteEditingStep = (stageKey: ActivityBankStageKey, role: 'teacher' | 'learner', idx: number) => {
    if (!isAdmin) return;
    setEditingEntry((prev) => {
      if (!prev) return prev;
      const listKey = role === 'teacher' ? 'teacherSteps' : 'learnerSteps';
      const nextList = prev.stages[stageKey][listKey].filter((_, i) => i !== idx);
      return {
        ...prev,
        stages: {
          ...prev.stages,
          [stageKey]: {
            ...prev.stages[stageKey],
            [listKey]: nextList
          }
        }
      };
    });
  };

  const handleApply = () => {
    if (!isAdmin || !activeEntry) return;
    if (selectedCount === 0) {
      showNotice('Select at least one activity step to add.');
      return;
    }
    // Never mutate Admin-only Timing or Description fields from teacher bank panel
    const teacherSafeSelection: ActivityBankSelection = {
      includeDescription: false,
      stages: {
        introduction: { ...selection.stages.introduction, includeTiming: false },
        development: { ...selection.stages.development, includeTiming: false },
        conclusion: { ...selection.stages.conclusion, includeTiming: false }
      }
    };
    onApplyToLessonPlan(activeEntry, teacherSafeSelection, applyMode);
    showNotice(
      `Added ${selectedCount} numbered step(s) from "${activeEntry.title}" to your Lesson Plan (${applyMode === 'append' ? 'appended & renumbered' : 'replaced'}).`
    );
  };

  if (!isAdmin) {
    return null;
  }

  return (
    <div
      className="rounded-xl border border-indigo-200 bg-indigo-50/40 overflow-hidden"
      data-testid="general-activities-bank-panel"
    >
      {/* Header / Toggle */}
      <div className="px-3.5 sm:px-4 py-3 bg-indigo-50 border-b border-indigo-200/80 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          data-testid="activities-bank-toggle"
          className="flex items-center gap-2 text-left cursor-pointer min-w-0 flex-1"
        >
          <BookOpenCheck className="w-4 h-4 text-indigo-700 shrink-0" />
          <div className="min-w-0">
            <span className="block text-xs sm:text-sm font-extrabold text-indigo-950">
              General Teaching and Learning Activities Bank
            </span>
            <span className="block text-[11px] text-indigo-800/80">
              {entries.length} reusable set(s) — Preview, select all or specific steps (1, 2, 3...), edit, save, and add to Lesson Plan
            </span>
          </div>
          {open ? (
            <ChevronDown className="w-4 h-4 text-indigo-700 shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-indigo-700 shrink-0" />
          )}
        </button>

        <button
          type="button"
          onClick={handleSaveCurrentPlanAsPreset}
          data-testid="bank-save-from-plan-btn"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-indigo-300 hover:bg-indigo-100 text-indigo-900 text-[11px] font-bold cursor-pointer shrink-0"
        >
          <Save className="w-3.5 h-3.5" />
          <span>Save Plan Steps to Bank</span>
        </button>
      </div>

      {open && (
        <div className="p-3.5 sm:p-4 space-y-3.5 text-xs">
          {notice && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 font-semibold flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                {notice}
              </span>
              <button type="button" onClick={() => setNotice(null)} className="cursor-pointer p-0.5">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Preset selector toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
              <label htmlFor="activity-bank-select" className="font-bold text-slate-800 shrink-0">
                Activity Set:
              </label>
              <select
                id="activity-bank-select"
                value={activeEntry?.id || ''}
                onChange={(e) => handleSelectEntry(e.target.value)}
                className="min-w-[200px] max-w-full flex-1 sm:flex-none min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
              >
                {entries.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title} {e.isBuiltIn ? '(Sample)' : '(Custom)'}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {!editingEntry && activeEntry && (
                <button
                  type="button"
                  onClick={handleStartEdit}
                  data-testid="bank-edit-preset-btn"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 font-bold text-slate-800 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Set</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleCreateBlankPreset}
                data-testid="bank-new-preset-btn"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-indigo-300 hover:bg-indigo-50 font-bold text-indigo-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Set</span>
              </button>
              {activeEntry && !editingEntry && (
                confirmDeleteId === activeEntry.id ? (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleConfirmDelete(activeEntry.id)}
                      data-testid="bank-confirm-delete-btn"
                      className="px-2 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                    >
                      {activeEntry.isBuiltIn ? 'Restore Default' : 'Confirm Delete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2 py-1.5 rounded-lg bg-slate-200 text-slate-800 font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(activeEntry.id)}
                    data-testid="bank-delete-preset-btn"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-rose-200 hover:bg-rose-50 font-bold text-rose-700 cursor-pointer"
                  >
                    {activeEntry.isBuiltIn ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Sample</span>
                      </>
                    ) : (
                      <>
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </>
                    )}
                  </button>
                )
              )}
            </div>
          </div>

          {/* EDIT MODE */}
          {editingEntry ? (
            <div
              className="rounded-xl border-2 border-indigo-300 bg-white p-3.5 space-y-4"
              data-testid="bank-edit-form"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-800 mb-1">Set Title</label>
                  <input
                    type="text"
                    value={editingEntry.title}
                    onChange={(e) => setEditingEntry({ ...editingEntry, title: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900"
                  />
                </div>
              </div>

              {ACTIVITY_BANK_STAGE_ORDER.map((stageKey, sIdx) => {
                const st = editingEntry.stages[stageKey];
                return (
                  <div key={stageKey} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-slate-900 uppercase">
                        {sIdx + 1}. {stageLabels[stageKey]}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                      {(['teacher', 'learner'] as const).map((role) => {
                        const steps = role === 'teacher' ? st.teacherSteps : st.learnerSteps;
                        const draftKey = `${stageKey}_${role}`;
                        return (
                          <div key={role} className="bg-white rounded-lg border border-slate-200 p-2.5 space-y-2">
                            <div className="font-bold text-slate-800">
                              {role === 'teacher' ? "Teacher's Activity" : "Learner's Activity"} ({steps.length})
                            </div>
                            <div className="space-y-1.5">
                              {steps.map((step, idx) => (
                                <div key={`${stageKey}-${role}-${idx}`} className="flex items-start gap-1.5">
                                  <span className="w-5 text-right font-bold text-indigo-700 pt-1.5 shrink-0">
                                    {idx + 1}.
                                  </span>
                                  <input
                                    type="text"
                                    value={step}
                                    onChange={(e) => updateEditingStep(stageKey, role, idx, e.target.value)}
                                    className="flex-1 min-w-0 px-2 py-1 rounded border border-slate-300 text-xs text-slate-900"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => deleteEditingStep(stageKey, role, idx)}
                                    title="Delete step"
                                    className="p-1.5 rounded text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                            <div className="flex items-center gap-1.5 pt-1 border-t border-slate-100">
                              <input
                                type="text"
                                value={newStepDrafts[draftKey] || ''}
                                onChange={(e) => setNewStepDrafts((prev) => ({ ...prev, [draftKey]: e.target.value }))}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    addEditingStep(stageKey, role);
                                  }
                                }}
                                placeholder={`Add step ${steps.length + 1}...`}
                                className="flex-1 min-w-0 px-2 py-1 rounded border border-dashed border-slate-300 text-xs text-slate-900"
                              />
                              <button
                                type="button"
                                onClick={() => addEditingStep(stageKey, role)}
                                className="inline-flex items-center gap-0.5 px-2 py-1 rounded bg-indigo-100 hover:bg-indigo-200 text-indigo-900 font-bold cursor-pointer shrink-0"
                              >
                                <Plus className="w-3.5 h-3.5" /> Add
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingEntry(null)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveEditedPreset(true)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-indigo-300 hover:bg-indigo-50 font-bold text-indigo-800 cursor-pointer"
                >
                  Save as New Copy
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveEditedPreset(false)}
                  data-testid="bank-save-edit-btn"
                  className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-600 text-white font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Changes</span>
                </button>
              </div>
            </div>
          ) : activeEntry ? (
            /* PREVIEW & SELECT MODE */
            <div className="space-y-3">
              {/* Selection mode & Select All / Clear */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelection(buildFullActivitySelection(activeEntry))}
                    data-testid="bank-select-all-btn"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-slate-300 hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
                  >
                    <CheckSquare className="w-3.5 h-3.5 text-indigo-700" />
                    <span>Select All</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelection(buildEmptyActivitySelection())}
                    data-testid="bank-clear-selection-btn"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-slate-300 hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 text-slate-400" />
                    <span>Clear</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="radio"
                      name="bankApplyMode"
                      checked={applyMode === 'replace'}
                      onChange={() => setApplyMode('replace')}
                    />
                    <span>Replace selected stages</span>
                  </label>
                  <label className="inline-flex items-center gap-1 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="radio"
                      name="bankApplyMode"
                      checked={applyMode === 'append'}
                      onChange={() => setApplyMode('append')}
                    />
                    <span>Append &amp; renumber</span>
                  </label>
                </div>
              </div>

              {/* 3 Stage Previews */}
              <div className="space-y-2.5">
                {ACTIVITY_BANK_STAGE_ORDER.map((stageKey, sIdx) => {
                  const st = activeEntry.stages[stageKey];
                  const stSel = selection.stages[stageKey];
                  const totalStageSteps = st.teacherSteps.length + st.learnerSteps.length;
                  const pickedStageSteps = stSel.teacherIndices.length + stSel.learnerIndices.length;
                  const allStageChecked = totalStageSteps > 0 && pickedStageSteps === totalStageSteps;
                  return (
                    <div key={stageKey} className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                      <div className="px-3 py-2 bg-slate-100/90 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={allStageChecked}
                            onChange={(e) => toggleStageAll(stageKey, e.target.checked)}
                            aria-label={`Select all ${stageLabels[stageKey]} activities`}
                            className="accent-indigo-700"
                          />
                          <span className="font-extrabold text-slate-900">
                            {sIdx + 1}. {stageLabels[stageKey]}
                          </span>
                        </div>
                        <span className="text-[11px] font-bold text-indigo-700">
                          {pickedStageSteps}/{totalStageSteps} selected
                        </span>
                      </div>

                      <div className="p-2.5 grid grid-cols-1 lg:grid-cols-2 gap-3">
                        {/* Teacher */}
                        <div className="space-y-1">
                          <div className="font-bold text-slate-800">Teacher&apos;s Activity</div>
                          {st.teacherSteps.map((step, idx) => (
                            <label
                              key={`${stageKey}-t-${idx}`}
                              className="flex items-start gap-2 p-1.5 rounded hover:bg-indigo-50/60 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={stSel.teacherIndices.includes(idx)}
                                onChange={() => toggleStep(stageKey, 'teacher', idx)}
                                className="mt-0.5 accent-indigo-700 shrink-0"
                              />
                              <span className="text-slate-800 break-words">
                                <strong className="text-indigo-800">{idx + 1}.</strong> {step}
                              </span>
                            </label>
                          ))}
                        </div>

                        {/* Learner */}
                        <div className="space-y-1">
                          <div className="font-bold text-slate-800">Learner&apos;s Activity</div>
                          {st.learnerSteps.map((step, idx) => (
                            <label
                              key={`${stageKey}-l-${idx}`}
                              className="flex items-start gap-2 p-1.5 rounded hover:bg-indigo-50/60 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={stSel.learnerIndices.includes(idx)}
                                onChange={() => toggleStep(stageKey, 'learner', idx)}
                                className="mt-0.5 accent-indigo-700 shrink-0"
                              />
                              <span className="text-slate-800 break-words">
                                <strong className="text-indigo-800">{idx + 1}.</strong> {step}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Add to Lesson Plan Action */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-slate-600">
                  Selected steps keep sequential numbering (1, 2, 3...) and remain fully editable in both the Editor and downloaded Word (.docx) file.
                </span>
                <button
                  type="button"
                  onClick={handleApply}
                  data-testid="bank-add-to-lesson-plan-btn"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-extrabold shadow-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add to Lesson Plan ({selectedCount})</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};
