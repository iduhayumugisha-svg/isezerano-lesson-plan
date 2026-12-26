import {
  getFixedStageLabel,
  normalizeLessonPlanStages,
  type CurriculumUnit,
  type FixedStageKey,
  type LessonPlan
} from './lessonPlanStorageService';

export type LessonPlanLanguage = 'en' | 'rw' | 'fr';

export interface LessonPlanLanguageOption {
  code: LessonPlanLanguage;
  label: string;
  shortLabel: string;
}

export const LESSON_PLAN_LANGUAGE_OPTIONS: readonly LessonPlanLanguageOption[] = [
  { code: 'en', label: 'English', shortLabel: 'EN' },
  { code: 'rw', label: 'Kinyarwanda (Ikinyarwanda)', shortLabel: 'RW' },
  { code: 'fr', label: 'French (Français)', shortLabel: 'FR' }
];

export const getLanguageOptionLabel = (code: LessonPlanLanguage): string =>
  LESSON_PLAN_LANGUAGE_OPTIONS.find((opt) => opt.code === code)?.label || 'English';

const TRANSLATION_CACHE_KEY = 'isezerano_lp_translation_cache_v1';
const MAX_CACHE_ENTRIES = 600;
const TRANSLATION_ENDPOINT = '/api/lesson-plan/translate';

// ==================== CLIENT TRANSLATION CACHE ====================

let memoryCache: Map<string, string> | null = null;

function hashText(text: string): string {
  // Fast deterministic FNV-1a 32-bit hash + length suffix (sufficient for local cache key)
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${(h >>> 0).toString(36)}_${text.length}`;
}

function makeCacheKey(targetLang: LessonPlanLanguage, text: string): string {
  return `${targetLang}::${hashText(text)}`;
}

function loadCache(): Map<string, string> {
  if (memoryCache) return memoryCache;
  memoryCache = new Map<string, string>();
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(TRANSLATION_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === 'string') {
              memoryCache.set(k, v);
            }
          }
        }
      }
    }
  } catch {
    // Ignore storage read errors (private mode / quota)
  }
  return memoryCache;
}

function persistCache(cache: Map<string, string>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    while (cache.size > MAX_CACHE_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      if (!oldestKey) break;
      cache.delete(oldestKey);
    }
    const obj: Record<string, string> = {};
    for (const [k, v] of cache.entries()) {
      obj[k] = v;
    }
    localStorage.setItem(TRANSLATION_CACHE_KEY, JSON.stringify(obj));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearClientTranslationCache(): void {
  memoryCache = new Map<string, string>();
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(TRANSLATION_CACHE_KEY);
    }
  } catch {
    // Ignore
  }
}

export function getCachedTextTranslation(targetLang: LessonPlanLanguage, text: string): string | null {
  const trimmed = (text || '').trim();
  if (!trimmed) return text;
  const cache = loadCache();
  const key = makeCacheKey(targetLang, trimmed);
  const val = cache.get(key);
  return typeof val === 'string' ? val : null;
}

function setCachedTextTranslation(targetLang: LessonPlanLanguage, sourceText: string, translatedText: string): void {
  const trimmed = (sourceText || '').trim();
  if (!trimmed) return;
  const cache = loadCache();
  const key = makeCacheKey(targetLang, trimmed);
  cache.delete(key);
  cache.set(key, translatedText);
  persistCache(cache);
}

/**
 * Returns true if the value contains zero translatable letters (empty, numbers, dates, URLs).
 */
export function isNonTranslatableText(value: string): boolean {
  const trimmed = (value || '').trim();
  if (!trimmed) return true;
  if (/^https?:\/\/\S+$/i.test(trimmed)) return true;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return true;
  if (!/\p{L}/u.test(trimmed)) return true;
  return false;
}

// ==================== STANDARD CBC LOCALIZATION HELPERS ====================

export const localizeTermLabel = (term: string, lang: LessonPlanLanguage | 'bi'): string => {
  const clean = (term || '').trim();
  if (!clean) return '';
  const match = clean.match(/^(?:Term|Igihembwe(?:\s+cya)?|Trimestre)\s*(\d+)$/i);
  if (!match) return clean;
  const num = match[1];
  if (lang === 'rw') return `Igihembwe cya ${num}`;
  if (lang === 'fr') return `Trimestre ${num}`;
  if (lang === 'bi') return `Term ${num} / Igihembwe cya ${num}`;
  return `Term ${num}`;
};

export const localizeEducationLevel = (level: string, lang: LessonPlanLanguage | 'bi'): string => {
  const clean = (level || '').trim().toLowerCase();
  if (clean === 'primary' || clean === 'amashuri abanza' || clean === 'primaire') {
    if (lang === 'rw') return 'Amashuri Abanza';
    if (lang === 'fr') return 'Primaire';
    if (lang === 'bi') return 'Primary / Amashuri Abanza';
    return 'Primary';
  }
  if (clean === 'secondary' || clean === 'amashuri ayisumbuye' || clean === 'secondaire') {
    if (lang === 'rw') return 'Amashuri Ayisumbuye';
    if (lang === 'fr') return 'Secondaire';
    if (lang === 'bi') return 'Secondary / Amashuri Ayisumbuye';
    return 'Secondary';
  }
  return level;
};

export const getStandardStageName = (
  stageType: 'intro' | 'dev' | 'conclusion',
  lang: LessonPlanLanguage
): string => {
  const key: FixedStageKey =
    stageType === 'intro' ? 'introduction' : stageType === 'dev' ? 'development' : 'conclusion';
  return getFixedStageLabel(key, lang);
};

export const localizeAssessmentLabel = (lang: LessonPlanLanguage): string =>
  lang === 'rw'
    ? "Isuzuma ry'umusozo w'umutwe"
    : lang === 'fr'
      ? "Évaluation de fin d'unité"
      : 'End of unit assessment';

export const localizeUnitCode = (unitNo: string, lang: LessonPlanLanguage | 'bi'): string => {
  const clean = (unitNo || '').trim();
  const match = clean.match(/^(?:Unit|Umutwe|Unité)\s*(\d+)$/i);
  if (!match) return clean;
  const num = match[1];
  if (lang === 'rw') return `Umutwe wa ${num}`;
  if (lang === 'fr') return `Unité ${num}`;
  if (lang === 'bi') return `Unit ${num} / Umutwe ${num}`;
  return `Unit ${num}`;
};

// ==================== FULL UI STRINGS FOR LESSON FORM & MODAL ====================

export interface LessonPlanUiStrings {
  selectLanguageTitle: string;
  selectLanguageHelp: string;
  translatingContent: string;
  translationDone: string;
  translationCached: string;
  translationFailed: string;
  retryTranslation: string;
  revertContent: string;
  revertedNotice: string;
  generateButton: string;
  generateTooltip: string;
  generateMissingTopicError: string;
  generateSuccess: string;
  lessonTitleRequired: string;
  actionsHeader: string;
  yesRemove: string;
  stageRemovedNotice: string;
  stageRestoredNotice: string;
  lessonDocHeading: string;
  lessonPlanCenteredHeading: string;
  autoCbcHeading: string;
  autoCbcBadge: string;
  autoCbcNote: string;
  legacyPreservedNotice: string;

  // Curriculum picker
  curriculumSectionTitle: string;
  curriculumLoading: string;
  curriculumAvailable: string;
  curriculumEmpty: string;
  curriculumTranslating: string;
  curriculumOriginalDbNote: string;
  curriculumTranslationFallback: string;
  educationLevelLabel: string;
  selectLevelPlaceholder: string;
  classGradeLabel: string;
  selectClassPlaceholder: string;
  subjectLabel: string;
  selectSubjectPlaceholder: string;
  academicYearOptional: string;
  allAcademicYears: string;
  termOptional: string;
  allTerms: string;
  unitTitleLabel: string;
  noMatchingUnits: string;
  selectUnitPlaceholder: string;
  lessonAssessmentLabel: string;
  noLessonsInUnit: string;
  selectLessonPlaceholder: string;
  lessonsGroupLabel: string;
  unitAssessmentGroupLabel: string;
  browseShow: string;
  browseHide: string;
  browsePlaceholder: string;
  browseEmpty: string;
  useUnitBtn: string;
  assessmentBadge: string;
  selectedLessonNotice: string;
  selectedAssessmentNotice: string;
  lessonSingular: string;
  assessmentSingular: string;
  noStagesYetShort: string;
  stageLabelShort: string;

  // Export/Print modal
  exportModalTitle: string;
  exportModalSubtitle: string;
  portraitLabel: string;
  landscapeLabel: string;
  bilingualLabel: string;
  downloadPdfBtn: string;
  generatingPdf: string;
  downloadWordBtn: string;
  generatingWord: string;
  printBtn: string;
  teacherNameAboveTable: string;
  teacherNamePlaceholder: string;
  schoolNameTopLeft: string;
  schoolNamePlaceholder: string;
  autoSavedAcrossExports: string;
  savedBadge: string;
  compactPreviewHeading: string;
  untitledLesson: string;
  objectivesExcerpt: string;
  teachingStagesLabel: string;
  fullTablesOnExport: string;
  completeDocNoteTitle: string;
  completeDocNoteBody: string;
  formatPrefix: string;
  teachingStagesCount: string;
  pdfSuccess: string;
  wordSuccess: string;
  translatingDocument: string;
  documentTranslated: string;
  documentTranslationFailed: string;
  savedLangBadgeLabel: string;
  fullPreviewBadge: string;
  previewScrollHint: string;
  headerDetailsToggle: string;
  hideDetailsLabel: string;
  editDetailsLabel: string;
  numberOfCopiesLabel: string;
  presetCopiesLabel: string;
  copyHeaderLabel: string;
  copySingularWord: string;
  copyPluralWord: string;
  copyValidationWholeNumber: string;
  copyValidationRange: string;
  largeCopyWarning: string;
  veryLargePdfWarning: string;
  generatingCopyProgress: string;
  preparingPrintCopies: string;
  multiCopyPdfSuccess: string;
  multiCopyWordSuccess: string;
  printStartedSuccess: string;
  closeLabel: string;
}

export const LESSON_PLAN_UI_STRINGS: Record<LessonPlanLanguage, LessonPlanUiStrings> = {
  en: {
    selectLanguageTitle: 'Select Lesson Plan Language',
    selectLanguageHelp: 'Choose the language for the form, lesson content, curriculum display, print preview, and downloads.',
    translatingContent: 'Translating lesson content to {lang}...',
    translationDone: 'Lesson content translated to {lang}. Review and adjust any field if needed.',
    translationCached: 'Switched to {lang} using cached translation.',
    translationFailed: 'Could not translate lesson content to {lang}. Your original content was preserved.',
    retryTranslation: 'Retry Translation',
    revertContent: 'Restore Previous Text',
    revertedNotice: 'Previous lesson text restored.',
    generateButton: 'Generate',
    generateTooltip: 'Auto-generate official REB objectives and 3-stage lesson activities (Introduction, Development, Conclusion)',
    generateMissingTopicError: 'Please enter a Subject, Unit Topic, or Lesson Title first to generate a customized CBC outline.',
    generateSuccess: 'CBC Lesson Plan structure and 3 fixed stages successfully generated! You can review and adjust any field.',
    lessonTitleRequired: 'Lesson Title or Subject is required.',
    actionsHeader: 'Actions',
    yesRemove: 'Yes, Remove',
    stageRemovedNotice: 'Stage {index} ("{name}") removed.',
    stageRestoredNotice: 'Stage "{name}" restored.',
    lessonDocHeading: 'LESSON PLAN GENERATOR / IMBATA Y\'ISOMO',
    lessonPlanCenteredHeading: 'LESSON PLAN',
    autoCbcHeading: 'Generic Competences and Cross-Cutting Issues + Short Explanations',
    autoCbcBadge: 'Automatic CBC Content',
    autoCbcNote: 'Automatically selected from the centralized Rwanda CBC library based on Class, Subject, Unit, Lesson Title, and Objectives. Spans all 3 stages in Preview, PDF, Word (.docx), and Print.',
    legacyPreservedNotice: 'Previous saved stage data / manual CBC notes were preserved safely without deleting your work.',

    curriculumSectionTitle: 'Select from Official Curriculum',
    curriculumLoading: 'Loading curriculum...',
    curriculumAvailable: '{count} unit(s) available — auto-fill Unit & Lesson Title below, or type your own.',
    curriculumEmpty: 'No admin curriculum entries yet — you can enter Unit Title and Lesson Title manually below.',
    curriculumTranslating: 'Translating curriculum titles to {lang} for display...',
    curriculumOriginalDbNote: 'Curriculum titles are translated for display only. Original database records and IDs remain unchanged.',
    curriculumTranslationFallback: 'Could not translate curriculum titles right now; showing original curriculum titles.',
    educationLevelLabel: 'Education Level',
    selectLevelPlaceholder: 'Select Level...',
    classGradeLabel: 'Class / Grade',
    selectClassPlaceholder: 'Select Class...',
    subjectLabel: 'Subject',
    selectSubjectPlaceholder: 'Select Subject...',
    academicYearOptional: 'Academic Year (Optional)',
    allAcademicYears: 'All Academic Years',
    termOptional: 'Term (Optional)',
    allTerms: 'All Terms',
    unitTitleLabel: 'Unit Title ({count})',
    noMatchingUnits: 'No matching units (type custom below)',
    selectUnitPlaceholder: 'Select Unit Title...',
    lessonAssessmentLabel: 'Lesson / Assessment under "{unit}"',
    noLessonsInUnit: 'No lessons under this unit yet — type custom Lesson Title below',
    selectLessonPlaceholder: 'Select Lesson Title or Unit Assessment to auto-fill...',
    lessonsGroupLabel: 'Lessons',
    unitAssessmentGroupLabel: 'Unit Assessment',
    browseShow: 'Browse & Search All Units & Lessons',
    browseHide: 'Hide Curriculum Browser',
    browsePlaceholder: 'Search by class, subject, unit, or lesson title...',
    browseEmpty: 'No curriculum units match "{query}".',
    useUnitBtn: 'Use Unit',
    assessmentBadge: 'Assessment',
    selectedLessonNotice: 'Selected Unit "{unit}" and Lesson {num}"{lesson}". You can adjust any field below.',
    selectedAssessmentNotice: 'Selected Unit "{unit}" — "{lesson}". You can adjust any field below.',
    lessonSingular: 'lesson(s)',
    assessmentSingular: 'assessment',
    noStagesYetShort: 'No stages added yet.',
    stageLabelShort: 'Stage',

    exportModalTitle: 'Lesson Plan Export & Print',
    exportModalSubtitle: 'Select an action: Download PDF, Download Word (.docx), or Print directly.',
    portraitLabel: 'Portrait',
    landscapeLabel: 'Landscape',
    bilingualLabel: 'Bilingual',
    downloadPdfBtn: 'Download PDF',
    generatingPdf: 'Generating PDF...',
    downloadWordBtn: 'Download Word (.docx)',
    generatingWord: 'Generating Word...',
    printBtn: 'Print',
    teacherNameAboveTable: "Teacher's Name (shown at top-right above table)",
    teacherNamePlaceholder: "Enter teacher's name...",
    schoolNameTopLeft: 'School Name (shown at top-left)',
    schoolNamePlaceholder: 'Enter school name (e.g. GS GITUMBA)...',
    autoSavedAcrossExports: 'Saved automatically and applied across PDF, Word (.docx), and Print.',
    savedBadge: 'Saved',
    compactPreviewHeading: 'Compact Preview — Ready to Export',
    untitledLesson: 'Untitled Lesson Plan',
    objectivesExcerpt: 'Instructional Objectives (excerpt)',
    teachingStagesLabel: 'Teaching Stages',
    fullTablesOnExport: 'Full 4-column table exported on download/print',
    completeDocNoteTitle: 'Complete final document on Download / Print:',
    completeDocNoteBody:
      'includes School & Teacher identification, centered LESSON PLAN heading, all metadata fields, special needs, unit title & key unit competence, title of the lesson, instructional objectives, plan of this class (location), learning materials, references, the 3 fixed teaching stages (Introduction, Development, Conclusion) in the 4-column table with one shared merged CBC Generic Competences & Cross-Cutting Issues column, and Teacher\'s Self-Evaluation.',
    formatPrefix: 'Format',
    teachingStagesCount: '3 fixed teaching stages (Introduction, Development, Conclusion)',
    pdfSuccess: 'Full lesson PDF downloaded successfully!',
    wordSuccess: 'Word document (.docx) downloaded in Portrait format! Columns and text fit cleanly.',
    translatingDocument: 'Translating complete lesson document to {lang}...',
    documentTranslated: 'Complete lesson document is now ready in {lang}.',
    documentTranslationFailed: 'Could not translate the document to {lang}. Original content preserved.',
    savedLangBadgeLabel: 'Language',
    fullPreviewBadge: 'Complete Preview — Full Document',
    previewScrollHint: 'Scroll vertically to inspect every section from header to self-evaluation.',
    headerDetailsToggle: 'School & Teacher',
    hideDetailsLabel: 'Hide',
    editDetailsLabel: 'Edit',
    numberOfCopiesLabel: 'Number of Copies',
    presetCopiesLabel: 'Quick copy presets',
    copyHeaderLabel: 'Copy {current} of {total}',
    copySingularWord: 'copy',
    copyPluralWord: 'copies',
    copyValidationWholeNumber: 'Please enter a valid whole number between 1 and 1000.',
    copyValidationRange: 'Number of copies must be between 1 and 1000.',
    largeCopyWarning: 'Generating {count} complete copies in one document may take a few seconds and produce a large file.',
    veryLargePdfWarning: 'Large batch selected (×{count}). Word (.docx) and Print stay fast; PDF uses optimized shared pages to prevent browser freeze.',
    generatingCopyProgress: 'Generating {format}: copy {current} of {total}...',
    preparingPrintCopies: 'Preparing {count} copies for printing...',
    multiCopyPdfSuccess: 'PDF downloaded with {count} complete lesson plan copies (each on a new page)!',
    multiCopyWordSuccess: 'Word document (.docx) downloaded with {count} independently editable copies!',
    printStartedSuccess: 'Print dialog prepared with {count} complete lesson plan copies.',
    closeLabel: 'Close'
  },

  rw: {
    selectLanguageTitle: "Hitamo Ururimi rw'Imbata y'Isomo",
    selectLanguageHelp: "Hitamo ururimi rukoreshwa ku ifishi, ibikubiye mu isomo, amasomo ya gahunda, incamake, gucapa no kubika.",
    translatingContent: 'Guhindura ibikubiye mu isomo mu {lang}...',
    translationDone: "Ibikubiye mu isomo byahinduwe mu {lang}. Ushobora kugenzura no kunoza ahakenewe.",
    translationCached: 'Byahinduwe mu {lang} hakoreshejwe ububiko bwihuse.',
    translationFailed: 'Ntibyakunze guhindura ibikubiye mu isomo mu {lang}. Umwimerere wabyo wabitswe uko wari uri.',
    retryTranslation: 'Ongera ugerageze guhindura',
    revertContent: 'Garura inyandiko ya mbere',
    revertedNotice: 'Inyandiko ya mbere yagaruwe.',
    generateButton: 'Kora Imbata',
    generateTooltip: "Kora mu buryo bwikora intego n'ibyiciro 3 by'isomo bya REB (Intangiriro, Isomo nyirizina, Umusuzo)",
    generateMissingTopicError: "Nyamuneka banza wandike Isomo, Umutwe w'inyigisho cyangwa Umutwe w'isomo mbere yo gukora imbata ya CBC.",
    generateSuccess: "Imiterere n'ibyiciro 3 by'imbata y'isomo CBC byakozwe neza! Ushobora kugenzura no guhindura ahakenewe.",
    lessonTitleRequired: "Umutwe w'isomo cyangwa Isomo birakenewe.",
    actionsHeader: 'Ibikorwa',
    yesRemove: 'Yego, Siba',
    stageRemovedNotice: 'Icyiciro cya {index} ("{name}") cyasibwe.',
    stageRestoredNotice: 'Icyiciro "{name}" cyagaruwe.',
    lessonDocHeading: "IMBATA Y'ISOMO / LESSON PLAN",
    lessonPlanCenteredHeading: "IMBATA Y'ISOMO",
    autoCbcHeading: "Ubushobozi Rusange n'Insanganyamatsiko Zambukiranya Amasomo + Ibisobanuro Bigufi",
    autoCbcBadge: 'Byuzuzwa mu buryo bwikora (CBC)',
    autoCbcNote: "Bihitwamo mu buryo bwikora mu bubiko bwemewe bwa CBC ya Rwanda hashingiwe ku Mwaka, Isomo, Umutwe n'Intego. Bigaragara mu nkingi imwe ihujwe ku byiciro 3 muri PDF, Word (.docx), na Gucapa.",
    legacyPreservedNotice: "Amakuru y'ibyiciro bya kera n'ubushobozi wari waranditse byabitswe neza nta na kimwe gisibwe.",

    curriculumSectionTitle: 'Hitamo mu Nteganyanyigisho Yemewe',
    curriculumLoading: 'Tegereza, integanyanyigisho irimo gutangwa...',
    curriculumAvailable: "Imitwe {count} iraboneka — hitamo ngo ihite yuzuzwa hasi cyangwa wandike iyawe.",
    curriculumEmpty: "Nta mitwe irashyirwamo n'ubuyobozi — ushobora kwandika Umutwe w'isomo n'uw'inyigisho hasi.",
    curriculumTranslating: "Guhindura imitwe y'integanyanyigisho mu {lang} kugira ngo igaragare...",
    curriculumOriginalDbNote: "Imitwe y'integanyanyigisho ihindurwa ku igaragazwa gusa. Amakuru y'umwimerere mu bubiko ntahinduka.",
    curriculumTranslationFallback: "Ntibyakunze guhindura imitwe y'integanyanyigisho ubu; hagaragajwe umwimerere wayo.",
    educationLevelLabel: "Icyiciro cy'Amashuri",
    selectLevelPlaceholder: 'Hitamo Icyiciro...',
    classGradeLabel: 'Umwaka / Icyiciro',
    selectClassPlaceholder: 'Hitamo Umwaka...',
    subjectLabel: 'Isomo',
    selectSubjectPlaceholder: 'Hitamo Isomo...',
    academicYearOptional: "Umwaka w'Amashuri (Ntabwo ari itegeko)",
    allAcademicYears: "Imyaka Yose y'Amashuri",
    termOptional: 'Igihembwe (Ntabwo ari itegeko)',
    allTerms: 'Ibihembwe Byose',
    unitTitleLabel: "Umutwe w'Inyigisho ({count})",
    noMatchingUnits: 'Nta mutwe uhuye (andika uwawe hasi)',
    selectUnitPlaceholder: "Hitamo Umutwe w'Inyigisho...",
    lessonAssessmentLabel: 'Isomo / Isuzuma riri munsi ya "{unit}"',
    noLessonsInUnit: "Nta masomo arimo muri uyu mutwe — andika umutwe w'isomo hasi",
    selectLessonPlaceholder: "Hitamo Umutwe w'Isomo cyangwa Isuzuma ngo byuzuzwe...",
    lessonsGroupLabel: 'Amasomo',
    unitAssessmentGroupLabel: "Isuzuma ry'Umutwe",
    browseShow: "Reba kandi Ushakishe Imitwe n'Amasomo Yose",
    browseHide: 'Hisha Urutonde rw’Integanyanyigisho',
    browsePlaceholder: "Shakisha ku mwaka, isomo, umutwe cyangwa izina ry'isomo...",
    browseEmpty: 'Nta mutwe uhuye na "{query}".',
    useUnitBtn: 'Koresha Umutwe',
    assessmentBadge: 'Isuzuma',
    selectedLessonNotice: 'Wahisemo Umutwe "{unit}" n\'Isomo {num}"{lesson}". Ushobora guhindura ibyo ushaka hasi.',
    selectedAssessmentNotice: 'Wahisemo Umutwe "{unit}" — "{lesson}". Ushobora guhindura ibyo ushaka hasi.',
    lessonSingular: 'isomo/amasomo',
    assessmentSingular: 'isuzuma',
    noStagesYetShort: 'Nta cyiciro kirashyirwamo.',
    stageLabelShort: 'Icyiciro',

    exportModalTitle: "Gusohora no Gucapa Imbata y'Isomo",
    exportModalSubtitle: 'Hitamo igikorwa: Kuramo PDF, Kuramo Word (.docx), cyangwa Gucapa.',
    portraitLabel: 'Bihagaze',
    landscapeLabel: 'Birambitse',
    bilingualLabel: 'Indimi ebyiri',
    downloadPdfBtn: 'Kuramo PDF',
    generatingPdf: 'Birimo gukora PDF...',
    downloadWordBtn: 'Kuramo Word (.docx)',
    generatingWord: 'Birimo gukora Word...',
    printBtn: 'Gucapa',
    teacherNameAboveTable: "Izina rya Mwarimu (rigaragara iburyo hejuru y'imbonerahamwe)",
    teacherNamePlaceholder: 'Andika izina rya mwarimu...',
    schoolNameTopLeft: "Izina ry'Ishuri (rigaragara ibumoso hejuru)",
    schoolNamePlaceholder: "Andika izina ry'ishuri (urugero: GS GITUMBA)...",
    autoSavedAcrossExports: 'Bibikwa mu buryo bwikora kuri PDF, Word (.docx), no Gucapa.',
    savedBadge: 'Byabitswe',
    compactPreviewHeading: 'Incamake Yiteguye Gusohorwa',
    untitledLesson: "Imbata y'Isomo Itagira Izina",
    objectivesExcerpt: "Intego z'isomo (incamake)",
    teachingStagesLabel: "Ibyiciro by'Isomo",
    fullTablesOnExport: "Imbonerahamwe yuzuye y'inkingi 4 isohoka mu gucapa/gukura",
    completeDocNoteTitle: 'Inyandiko yuzuye mu gihe cyo gucapa / gukura:',
    completeDocNoteBody:
      "ikubiyemo umwirondoro w'ishuri n'umwarimu, umutwe uri hagati (IMBATA Y'ISOMO), ibiranga isomo byose, abanyeshuri bafite ibyifuzo byihariye, umutwe n'ubushobozi bw'ingenzi, intego, aho isomo ribera, ibikoresho, ibitabo byifashishijwe, ibyiciro 3 bihoraho (Intangiriro, Isomo nyirizina, Umusuzo) hamwe n'inkingi imwe y'Ubushobozi Rusange n'Insanganyamatsiko, n'isuzuma mwarimu yikora.",
    formatPrefix: 'Imiterere',
    teachingStagesCount: "ibyiciro 3 bihoraho (Intangiriro, Isomo nyirizina, Umusuzo)",
    pdfSuccess: 'Dosiye ya PDF yuzuye yakuruwe neza!',
    wordSuccess: 'Dosiye ya Word (.docx) yakuruwe neza mu buryo buhagaze (Portrait)!',
    translatingDocument: "Guhindura inyandiko yose y'isomo mu {lang}...",
    documentTranslated: "Inyandiko yose y'isomo ubu iri mu {lang}.",
    documentTranslationFailed: "Ntibyakunze guhindura inyandiko mu {lang}. Umwimerere wabitswe.",
    savedLangBadgeLabel: 'Ururimi',
    fullPreviewBadge: 'Inyandiko Yuzuye — Incamake Yose',
    previewScrollHint: "Zengurutsa hasi ngo urebe buri gice kuva ku mutwe kugeza ku isuzuma mwarimu yikora.",
    headerDetailsToggle: "Ishuri & Mwarimu",
    hideDetailsLabel: 'Hisha',
    editDetailsLabel: 'Hindura',
    numberOfCopiesLabel: 'Umubare wa Kopi',
    presetCopiesLabel: 'Hitamo vuba umubare wa kopi',
    copyHeaderLabel: 'Kopi {current} kuri {total}',
    copySingularWord: 'kopi',
    copyPluralWord: 'kopi',
    copyValidationWholeNumber: 'Nyamuneka andika umubare wuzuye hagati ya 1 na 1000.',
    copyValidationRange: 'Umubare wa kopi ugomba kuba hagati ya 1 na 1000.',
    largeCopyWarning: 'Gukora kopi {count} zuzuye mu nyandiko imwe bishobora gufata amasegonda make kandi dosiye ikaba nini.',
    veryLargePdfWarning: 'Wahisemo kopi nyinshi (×{count}). Word (.docx) na Gucapa birihuta; PDF ikoresha paji zisangiwe ngo itazimya mudasobwa.',
    generatingCopyProgress: 'Gukora {format}: kopi {current} kuri {total}...',
    preparingPrintCopies: 'Gutegura kopi {count} zo gucapa...',
    multiCopyPdfSuccess: 'PDF yakuruwe ifite kopi {count} zuzuye (buri kopi kuri paji nshya)!',
    multiCopyWordSuccess: 'Dosiye ya Word (.docx) yakuruwe ifite kopi {count} zihindurwa buri imwe ukwiryo!',
    printStartedSuccess: 'Ifishi yo gucapa yateguwe na kopi {count} zuzuye.',
    closeLabel: 'Funga'
  },

  fr: {
    selectLanguageTitle: 'Select Lesson Plan Language',
    selectLanguageHelp: 'Choisissez la langue de la fiche, du contenu de la leçon, du programme affiché, de l’aperçu et des téléchargements.',
    translatingContent: 'Traduction du contenu de la leçon en {lang}...',
    translationDone: 'Contenu de la leçon traduit en {lang}. Vérifiez et ajustez les champs si nécessaire.',
    translationCached: 'Basculé en {lang} depuis le cache de traduction.',
    translationFailed: "Impossible de traduire le contenu de la leçon en {lang}. Le contenu d'origine a été conservé.",
    retryTranslation: 'Réessayer la traduction',
    revertContent: 'Restaurer le texte précédent',
    revertedNotice: 'Le texte précédent de la leçon a été restauré.',
    generateButton: 'Générer',
    generateTooltip: 'Générer automatiquement les objectifs et les 3 étapes CBC (Introduction, Développement, Conclusion)',
    generateMissingTopicError: "Veuillez d'abord saisir une Matière, un Thème d'unité ou un Titre de leçon pour générer une fiche CBC.",
    generateSuccess: 'Structure et 3 étapes fixes de la fiche pédagogique CBC générées ! Vous pouvez ajuster chaque champ.',
    lessonTitleRequired: 'Le titre de la leçon ou la matière est requis.',
    actionsHeader: 'Actions',
    yesRemove: 'Oui, Supprimer',
    stageRemovedNotice: 'Étape {index} ("{name}") supprimée.',
    stageRestoredNotice: 'Étape "{name}" restaurée.',
    lessonDocHeading: 'FICHE PÉDAGOGIQUE / IMBATA Y\'ISOMO',
    lessonPlanCenteredHeading: 'FICHE PÉDAGOGIQUE',
    autoCbcHeading: 'Compétences Génériques et Thèmes Transversaux + Brèves Explications',
    autoCbcBadge: 'Contenu CBC Automatique',
    autoCbcNote: 'Sélectionné automatiquement depuis la bibliothèque CBC officielle du Rwanda selon la classe, la matière, l’unité, le titre et les objectifs. Fusionné sur les 3 étapes dans l’aperçu, PDF, Word (.docx) et Impression.',
    legacyPreservedNotice: 'Les anciennes étapes enregistrées et notes CBC manuelles ont été archivées en toute sécurité sans perte de données.',

    curriculumSectionTitle: 'Sélectionner dans le Programme Officiel',
    curriculumLoading: 'Chargement du programme...',
    curriculumAvailable: '{count} unité(s) disponible(s) — remplissez automatiquement le titre ou saisissez le vôtre.',
    curriculumEmpty: 'Aucune unité enregistrée — saisissez le titre de l’unité et de la leçon manuellement ci-dessous.',
    curriculumTranslating: 'Traduction des titres du programme en {lang} pour affichage...',
    curriculumOriginalDbNote: "Les titres du programme sont traduits à l'affichage uniquement. Les données originales en base restent inchangées.",
    curriculumTranslationFallback: "Impossible de traduire les titres du programme pour le moment ; affichage des titres d'origine.",
    educationLevelLabel: "Niveau d'Enseignement",
    selectLevelPlaceholder: 'Sélectionner le niveau...',
    classGradeLabel: 'Classe / Niveau',
    selectClassPlaceholder: 'Sélectionner la classe...',
    subjectLabel: 'Matière',
    selectSubjectPlaceholder: 'Sélectionner la matière...',
    academicYearOptional: 'Année scolaire (Optionnel)',
    allAcademicYears: 'Toutes les années scolaires',
    termOptional: 'Trimestre (Optionnel)',
    allTerms: 'Tous les trimestres',
    unitTitleLabel: "Titre de l'Unité ({count})",
    noMatchingUnits: 'Aucune unité correspondante (saisir ci-dessous)',
    selectUnitPlaceholder: "Sélectionner le titre de l'unité...",
    lessonAssessmentLabel: 'Leçon / Évaluation sous « {unit} »',
    noLessonsInUnit: 'Aucune leçon dans cette unité — saisissez le titre manuellement ci-dessous',
    selectLessonPlaceholder: 'Sélectionner une leçon ou une évaluation pour remplir...',
    lessonsGroupLabel: 'Leçons',
    unitAssessmentGroupLabel: "Évaluation d'Unité",
    browseShow: 'Parcourir et Rechercher Toutes les Unités et Leçons',
    browseHide: 'Masquer le Navigateur de Programme',
    browsePlaceholder: 'Rechercher par classe, matière, unité ou leçon...',
    browseEmpty: 'Aucune unité ne correspond à « {query} ».',
    useUnitBtn: "Utiliser l'Unité",
    assessmentBadge: 'Évaluation',
    selectedLessonNotice: 'Unité « {unit} » et Leçon {num}« {lesson} » sélectionnées. Vous pouvez ajuster les champs ci-dessous.',
    selectedAssessmentNotice: 'Unité « {unit} » — « {lesson} » sélectionnée. Vous pouvez ajuster les champs ci-dessous.',
    lessonSingular: 'leçon(s)',
    assessmentSingular: 'évaluation',
    noStagesYetShort: 'Aucune étape ajoutée pour le moment.',
    stageLabelShort: 'Étape',

    exportModalTitle: 'Export & Impression de la Fiche',
    exportModalSubtitle: 'Choisissez une action : Télécharger PDF, Télécharger Word (.docx) ou Imprimer.',
    portraitLabel: 'Portrait',
    landscapeLabel: 'Paysage',
    bilingualLabel: 'Bilingue',
    downloadPdfBtn: 'Télécharger PDF',
    generatingPdf: 'Génération PDF...',
    downloadWordBtn: 'Télécharger Word (.docx)',
    generatingWord: 'Génération Word...',
    printBtn: 'Imprimer',
    teacherNameAboveTable: "Nom de l'enseignant(e) (affiché en haut à droite)",
    teacherNamePlaceholder: "Saisissez le nom de l'enseignant...",
    schoolNameTopLeft: "Nom de l'école (affiché en haut à gauche)",
    schoolNamePlaceholder: "Saisissez le nom de l'école (ex: GS GITUMBA)...",
    autoSavedAcrossExports: 'Enregistré automatiquement pour PDF, Word (.docx) et Impression.',
    savedBadge: 'Enregistré',
    compactPreviewHeading: 'Aperçu Compact — Prêt à Exporter',
    untitledLesson: 'Fiche Pédagogique Sans Titre',
    objectivesExcerpt: 'Objectifs pédagogiques (extrait)',
    teachingStagesLabel: 'Étapes pédagogiques',
    fullTablesOnExport: "Tableau complet à 4 colonnes exporté au téléchargement/à l'impression",
    completeDocNoteTitle: "Document final complet au téléchargement / à l'impression :",
    completeDocNoteBody:
      "inclut l'identification de l'école et de l'enseignant, le titre centré FICHE PÉDAGOGIQUE, toutes les métadonnées, besoins particuliers, thème et compétence clé, titre de la leçon, objectifs, lieu, matériel, références, les 3 étapes fixes (Introduction, Développement, Conclusion) en tableau à 4 colonnes avec une cellule fusionnée pour les compétences génériques et thèmes transversaux, et l'auto-évaluation de l'enseignant.",
    formatPrefix: 'Format',
    teachingStagesCount: '3 étapes fixes (Introduction, Développement, Conclusion)',
    pdfSuccess: 'PDF complet téléchargé avec succès !',
    wordSuccess: 'Document Word (.docx) téléchargé au format Portrait !',
    translatingDocument: 'Traduction complète du document en {lang}...',
    documentTranslated: 'Le document complet est prêt en {lang}.',
    documentTranslationFailed: "Impossible de traduire le document en {lang}. Contenu d'origine conservé.",
    savedLangBadgeLabel: 'Langue',
    fullPreviewBadge: 'Aperçu Complet — Document Entier',
    previewScrollHint: "Faites défiler verticalement pour vérifier chaque section de l'en-tête jusqu'à l'auto-évaluation.",
    headerDetailsToggle: 'École & Enseignant',
    hideDetailsLabel: 'Masquer',
    editDetailsLabel: 'Modifier',
    numberOfCopiesLabel: 'Nombre de Copies',
    presetCopiesLabel: 'Sélection rapide des copies',
    copyHeaderLabel: 'Copie {current} sur {total}',
    copySingularWord: 'copie',
    copyPluralWord: 'copies',
    copyValidationWholeNumber: 'Veuillez saisir un nombre entier valide entre 1 et 1000.',
    copyValidationRange: 'Le nombre de copies doit être compris entre 1 et 1000.',
    largeCopyWarning: 'La génération de {count} copies complètes dans un seul document peut prendre quelques secondes.',
    veryLargePdfWarning: 'Volume élevé (×{count}). Word (.docx) et Impression restent rapides ; le PDF réutilise des pages partagées pour éviter tout blocage.',
    generatingCopyProgress: 'Génération {format} : copie {current} sur {total}...',
    preparingPrintCopies: 'Préparation de {count} copies pour impression...',
    multiCopyPdfSuccess: 'PDF téléchargé avec {count} copies complètes (chacune sur une nouvelle page) !',
    multiCopyWordSuccess: 'Document Word (.docx) téléchargé avec {count} copies modifiables indépendamment !',
    printStartedSuccess: "Boîte d'impression préparée avec {count} copies complètes.",
    closeLabel: 'Fermer'
  }
};

// Keep exact requested label "Select Lesson Plan Language" visible alongside translated helper in every language
LESSON_PLAN_UI_STRINGS.rw.selectLanguageTitle = "Select Lesson Plan Language / Hitamo Ururimi rw'Imbata y'Isomo";
LESSON_PLAN_UI_STRINGS.fr.selectLanguageTitle = 'Select Lesson Plan Language / Langue de la Fiche Pédagogique';

export const getLessonPlanUiStrings = (lang: LessonPlanLanguage | 'bi'): LessonPlanUiStrings => {
  if (lang === 'rw') return LESSON_PLAN_UI_STRINGS.rw;
  if (lang === 'fr') return LESSON_PLAN_UI_STRINGS.fr;
  return LESSON_PLAN_UI_STRINGS.en;
};

// ==================== NETWORK TRANSLATION CALL ====================

export interface TranslationSegment {
  key: string;
  text: string;
}

export interface TranslateSegmentsResult {
  translations: Record<string, string>;
  translatedCount: number;
  cachedCount: number;
}

export async function translateTextSegments(
  segments: TranslationSegment[],
  targetLanguage: LessonPlanLanguage,
  sourceLanguage: LessonPlanLanguage | 'auto' = 'auto',
  signal?: AbortSignal
): Promise<TranslateSegmentsResult> {
  const result: Record<string, string> = {};
  const pending: TranslationSegment[] = [];
  const pendingByText = new Map<string, string[]>();
  let cachedCount = 0;

  for (const seg of segments) {
    const raw = seg.text || '';
    if (isNonTranslatableText(raw)) {
      result[seg.key] = raw;
      continue;
    }

    const cached = getCachedTextTranslation(targetLanguage, raw);
    if (cached !== null) {
      result[seg.key] = cached;
      cachedCount += 1;
      continue;
    }

    const trimmed = raw.trim();
    const existingKeys = pendingByText.get(trimmed);
    if (existingKeys) {
      existingKeys.push(seg.key);
    } else {
      pendingByText.set(trimmed, [seg.key]);
      pending.push({ key: seg.key, text: raw });
    }
  }

  if (pending.length === 0) {
    return { translations: result, translatedCount: 0, cachedCount };
  }

  const response = await fetch(TRANSLATION_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      targetLanguage,
      sourceLanguage,
      segments: pending
    }),
    signal
  });

  let data: {
    success?: boolean;
    error?: string;
    translations?: Record<string, string>;
    translatedCount?: number;
    cachedCount?: number;
  } | null = null;

  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok || !data?.success || !data.translations) {
    const errMsg =
      data?.error ||
      `Translation request failed (HTTP ${response.status}). Original content has been preserved.`;
    throw new Error(errMsg);
  }

  let translatedCount = 0;
  for (const seg of pending) {
    const translated = data.translations[seg.key];
    if (typeof translated !== 'string') {
      throw new Error(`Translation response was incomplete (missing "${seg.key}").`);
    }
    const trimmed = seg.text.trim();
    setCachedTextTranslation(targetLanguage, trimmed, translated);
    const allKeysForText = pendingByText.get(trimmed) || [seg.key];
    for (const k of allKeysForText) {
      result[k] = translated;
    }
    translatedCount += 1;
  }

  return { translations: result, translatedCount, cachedCount };
}

// ==================== FULL LESSON PLAN CONTENT TRANSLATION ====================

const TOP_LEVEL_TRANSLATABLE_FIELDS: ReadonlyArray<keyof LessonPlan> = [
  'subject',
  'specialNeedsLearners',
  'unitTopic',
  'unitTitle',
  'keyUnitCompetence',
  'lessonTitle',
  'learningObjectives',
  'lessonLocation',
  'teachingMaterials',
  'references',
  'knowledgeAndSkills',
  'attitudesAndValues',
  'genericCompetences',
  'crossCuttingIssues',
  'prerequisiteKnowledge',
  'lessonIntroduction',
  'teacherSelfEvaluation',
  'lessonConclusion',
  'assessmentSummary',
  'teacherReflection',
  'challengesEncountered',
  'remedialActivities',
  'extensionActivities',
  'nextLessonPreparation'
];

const STAGE_TRANSLATABLE_FIELDS: ReadonlyArray<
  'teacherActivities' | 'learnerActivities' | 'materials' | 'assessment'
> = [
  'teacherActivities',
  'learnerActivities',
  'materials',
  'assessment'
];

export function hasTranslatableLessonContent(plan: LessonPlan): boolean {
  for (const field of TOP_LEVEL_TRANSLATABLE_FIELDS) {
    const val = plan[field];
    if (typeof val === 'string' && !isNonTranslatableText(val)) return true;
  }
  if (Array.isArray(plan.stages)) {
    for (const stage of plan.stages) {
      for (const sf of STAGE_TRANSLATABLE_FIELDS) {
        const val = stage[sf];
        if (typeof val === 'string' && !isNonTranslatableText(val)) return true;
      }
    }
  }
  return false;
}

export function extractTranslatablePlanSegments(plan: LessonPlan): TranslationSegment[] {
  const segments: TranslationSegment[] = [];

  for (const field of TOP_LEVEL_TRANSLATABLE_FIELDS) {
    const val = plan[field];
    if (typeof val === 'string' && !isNonTranslatableText(val)) {
      segments.push({ key: `plan.${String(field)}`, text: val });
    }
  }

  if (Array.isArray(plan.stages)) {
    plan.stages.forEach((stage, idx) => {
      for (const sf of STAGE_TRANSLATABLE_FIELDS) {
        const val = stage[sf];
        if (typeof val === 'string' && !isNonTranslatableText(val)) {
          segments.push({ key: `stage.${idx}.${sf}`, text: val });
        }
      }
    });
  }

  return segments;
}

export function computePlanContentSignature(plan: LessonPlan): string {
  const segments = extractTranslatablePlanSegments(plan);
  return hashText(
    segments.map((s) => `${s.key}=${s.text}`).join('\u0001') +
      `|term=${plan.term || ''}|lvl=${plan.educationLevel || ''}`
  );
}

export interface TranslateLessonPlanResult {
  plan: LessonPlan;
  translatedCount: number;
  cachedCount: number;
}

export async function translateLessonPlan(
  plan: LessonPlan,
  targetLanguage: LessonPlanLanguage,
  sourceLanguage: LessonPlanLanguage | 'auto' = 'auto',
  signal?: AbortSignal
): Promise<TranslateLessonPlanResult> {
  const normalizedPlan = normalizeLessonPlanStages(plan);
  const segments = extractTranslatablePlanSegments(normalizedPlan);

  const nextTerm = normalizedPlan.term
    ? localizeTermLabel(normalizedPlan.term, targetLanguage)
    : normalizedPlan.term;
  const nextEducationLevel = normalizedPlan.educationLevel
    ? (localizeEducationLevel(normalizedPlan.educationLevel, 'en') === 'Primary'
        ? 'Primary'
        : localizeEducationLevel(normalizedPlan.educationLevel, 'en') === 'Secondary'
          ? 'Secondary'
          : normalizedPlan.educationLevel)
    : normalizedPlan.educationLevel;

  const localizeFixedStages = (stages: LessonPlan['stages']) =>
    stages.map((stage) => {
      const stageKey: FixedStageKey = stage.stageKey || 'development';
      return {
        ...stage,
        stageKey,
        stageName: getFixedStageLabel(stageKey, targetLanguage)
      };
    });

  if (segments.length === 0) {
    return {
      plan: {
        ...normalizedPlan,
        language: targetLanguage,
        term: nextTerm,
        educationLevel: nextEducationLevel,
        stages: localizeFixedStages(normalizedPlan.stages)
      },
      translatedCount: 0,
      cachedCount: 0
    };
  }

  const { translations, translatedCount, cachedCount } = await translateTextSegments(
    segments,
    targetLanguage,
    sourceLanguage,
    signal
  );

  const nextPlan: LessonPlan = {
    ...normalizedPlan,
    language: targetLanguage,
    term: nextTerm,
    educationLevel: nextEducationLevel,
    // Keep original curriculum IDs and source titles intact
    curriculumUnitId: normalizedPlan.curriculumUnitId,
    curriculumLessonId: normalizedPlan.curriculumLessonId,
    sourceUnitTitle:
      normalizedPlan.sourceUnitTitle || normalizedPlan.unitTitle || normalizedPlan.unitTopic || undefined,
    sourceLessonTitle: normalizedPlan.sourceLessonTitle || normalizedPlan.lessonTitle || undefined,
    sourceLanguage: normalizedPlan.sourceLanguage || (normalizedPlan.language || 'en')
  };

  for (const field of TOP_LEVEL_TRANSLATABLE_FIELDS) {
    const k = `plan.${String(field)}`;
    if (typeof translations[k] === 'string') {
      (nextPlan as unknown as Record<string, unknown>)[field] = translations[k];
    }
  }

  // Keep unitTopic and unitTitle synchronized if only one was set originally
  if (!nextPlan.unitTopic && nextPlan.unitTitle) nextPlan.unitTopic = nextPlan.unitTitle;
  if (!nextPlan.unitTitle && nextPlan.unitTopic) nextPlan.unitTitle = nextPlan.unitTopic;

  nextPlan.stages = normalizedPlan.stages.map((stage, idx) => {
    const stageKey: FixedStageKey = stage.stageKey || 'development';
    const updated = {
      ...stage,
      stageKey,
      stageName: getFixedStageLabel(stageKey, targetLanguage)
    };
    for (const sf of STAGE_TRANSLATABLE_FIELDS) {
      const k = `stage.${idx}.${sf}`;
      if (typeof translations[k] === 'string') {
        updated[sf] = translations[k];
      }
    }
    return updated;
  });

  return { plan: nextPlan, translatedCount, cachedCount };
}

// ==================== DISPLAY-ONLY CURRICULUM TRANSLATION ====================

export interface TranslatedCurriculumDisplay {
  units: Record<string, string>; // unit.id -> display title
  lessons: Record<string, string>; // lesson.id -> display title
  subjects: Record<string, string>; // original subject -> display subject
}

export function buildNativeCurriculumDisplayMap(
  units: CurriculumUnit[],
  targetLanguage: LessonPlanLanguage
): TranslatedCurriculumDisplay {
  const display: TranslatedCurriculumDisplay = {
    units: {},
    lessons: {},
    subjects: {}
  };
  for (const u of units) {
    display.units[u.id] = u.unitTitle;
    display.subjects[u.subject] = u.subject;
    for (const l of u.lessons) {
      if (targetLanguage !== 'en' && l.lessonTitle.trim().toLowerCase() === 'end of unit assessment') {
        display.lessons[l.id] = localizeAssessmentLabel(targetLanguage);
      } else {
        display.lessons[l.id] = l.lessonTitle;
      }
    }
  }
  return display;
}

export function curriculumUnitsNeedTranslation(
  units: CurriculumUnit[],
  targetLanguage: LessonPlanLanguage
): boolean {
  if (units.length === 0 || targetLanguage === 'en') return false;
  for (const u of units) {
    const isKinyarwandaCurriculum = u.subject.trim().toLowerCase().includes('ikinyarwanda');
    if (isKinyarwandaCurriculum && targetLanguage === 'rw') continue;
    if (u.unitTitle && !isNonTranslatableText(u.unitTitle)) return true;
    if (!isKinyarwandaCurriculum && u.subject && !isNonTranslatableText(u.subject)) return true;
    for (const l of u.lessons) {
      if (l.lessonTitle.trim().toLowerCase() === 'end of unit assessment') continue;
      if (l.lessonTitle && !isNonTranslatableText(l.lessonTitle)) return true;
    }
  }
  return false;
}

/**
 * Translates curriculum unit/lesson/subject titles strictly for display without mutating DB records or IDs.
 * Always keeps native Kinyarwanda curriculum entries verbatim in rw and localizes assessments without API calls.
 */
export async function translateCurriculumDisplayMap(
  units: CurriculumUnit[],
  targetLanguage: LessonPlanLanguage,
  signal?: AbortSignal
): Promise<TranslatedCurriculumDisplay> {
  const display = buildNativeCurriculumDisplayMap(units, targetLanguage);

  if (units.length === 0 || targetLanguage === 'en') {
    return display;
  }

  const segments: TranslationSegment[] = [];
  const seenSubjects = new Set<string>();

  for (const u of units) {
    const isKinyarwandaCurriculum = u.subject.trim().toLowerCase().includes('ikinyarwanda');
    if (isKinyarwandaCurriculum && targetLanguage === 'rw') {
      continue;
    }
    if (u.unitTitle && !isNonTranslatableText(u.unitTitle)) {
      segments.push({ key: `unit.${u.id}`, text: u.unitTitle });
    }
    if (!isKinyarwandaCurriculum && u.subject && !seenSubjects.has(u.subject) && !isNonTranslatableText(u.subject)) {
      seenSubjects.add(u.subject);
      segments.push({ key: `subj.${u.subject}`, text: u.subject });
    }
    for (const l of u.lessons) {
      if (l.lessonTitle.trim().toLowerCase() === 'end of unit assessment') {
        continue;
      }
      if (l.lessonTitle && !isNonTranslatableText(l.lessonTitle)) {
        segments.push({ key: `lesson.${l.id}`, text: l.lessonTitle });
      }
    }
  }

  if (segments.length === 0) {
    return display;
  }

  const { translations } = await translateTextSegments(segments, targetLanguage, 'auto', signal);

  for (const u of units) {
    if (translations[`unit.${u.id}`]) {
      display.units[u.id] = translations[`unit.${u.id}`];
    }
    if (translations[`subj.${u.subject}`]) {
      display.subjects[u.subject] = translations[`subj.${u.subject}`];
    }
    for (const l of u.lessons) {
      if (translations[`lesson.${l.id}`]) {
        display.lessons[l.id] = translations[`lesson.${l.id}`];
      }
    }
  }

  return display;
}
