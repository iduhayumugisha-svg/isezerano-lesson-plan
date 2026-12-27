import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef
} from 'react';
import {
  BookOpen,
  Plus,
  Edit3,
  Trash2,
  ArrowUp,
  ArrowDown,
  Search,
  Save,
  X,
  Upload,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Layers,
  ListChecks,
  ShieldAlert,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  RotateCcw
} from 'lucide-react';
import {
  useAuth
} from '../context/AuthContext';
import {
  CurriculumLesson,
  CurriculumTaxonomy,
  CurriculumUnit,
  CURRICULUM_LIMITS,
  RWANDA_TERMS,
  createEmptyCurriculumTaxonomy,
  loadCurriculumSnapshot,
  saveCurriculumTaxonomy,
  saveCurriculumUnit,
  deleteCurriculumUnit,
  reorderCurriculumUnits,
  bulkImportCurriculumUnits,
  buildP4EnglishCurriculumUnits,
  buildIkinyarwandaP1CurriculumUnits,
  buildIkinyarwandaP2CurriculumUnits,
  isCurriculumAssessment,
  makeCurriculumLessonId,
  makeCurriculumUnitId,
  mergeUnitsIntoTaxonomy,
  parseBulkCurriculumInput,
  sortCurriculumLessons,
  sortCurriculumUnits
} from '../services/lessonPlanStorageService';
import {
  type CbcCompetencesLibrary,
  type CbcItemCategory,
  type CbcLibraryItem,
  createDefaultCbcCompetencesLibrary,
  loadCbcCompetencesLibrary,
  saveCbcCompetencesLibrary
} from '../services/cbcCompetencesService';

type TaxonomyListKey = 'levels' | 'classes' | 'subjects' | 'academicYears' | 'terms';

interface UnitDraft {
  id: string;
  existingCreatedAt?: string;
  educationLevel: string;
  classGrade: string;
  subject: string;
  academicYear: string;
  term: string;
  unitNumber: string;
  unitTitle: string;
  keyUnitCompetence: string;
  order: number;
  lessons: CurriculumLesson[];
}

const TAXONOMY_FIELDS: Array<{
  key: TaxonomyListKey;
  label: string;
  placeholder: string;
  maxItems: number;
}> = [
  { key: 'levels', label: 'Education Levels', placeholder: 'e.g. Primary', maxItems: CURRICULUM_LIMITS.maxLevels },
  { key: 'classes', label: 'Classes / Grades', placeholder: 'e.g. P5', maxItems: CURRICULUM_LIMITS.maxClasses },
  { key: 'subjects', label: 'Subjects', placeholder: 'e.g. Mathematics', maxItems: CURRICULUM_LIMITS.maxSubjects },
  { key: 'academicYears', label: 'Academic Years', placeholder: 'e.g. 2026-2027', maxItems: CURRICULUM_LIMITS.maxAcademicYears },
  { key: 'terms', label: 'Terms', placeholder: 'e.g. Term 1', maxItems: CURRICULUM_LIMITS.maxTerms }
];

const CSV_TEMPLATE_HEADER =
  'educationLevel,classGrade,subject,academicYear,term,unitNumber,unitTitle,keyUnitCompetence,lessonNumber,lessonTitle\n';

export const AdminCurriculumManager: React.FC = () => {
  const { user, isAdmin } = useAuth();
  const actorEmail = (user?.email || '').trim();

  const [taxonomy, setTaxonomy] = useState<CurriculumTaxonomy>(() => createEmptyCurriculumTaxonomy(actorEmail || 'admin'));
  const [units, setUnits] = useState<CurriculumUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Taxonomy editor inputs
  const [taxonomyInputs, setTaxonomyInputs] = useState<Record<TaxonomyListKey, string>>({
    levels: '',
    classes: '',
    subjects: '',
    academicYears: '',
    terms: ''
  });
  const [showTaxonomyPanel, setShowTaxonomyPanel] = useState(true);

  // Filters & search
  const [filterLevel, setFilterLevel] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [filterSubject, setFilterSubject] = useState('');
  const [filterYear, setFilterYear] = useState('');
  const [filterTerm, setFilterTerm] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Expanded units in list
  const [expandedUnitIds, setExpandedUnitIds] = useState<Record<string, boolean>>({});

  // Unit form modal/panel state
  const [editingUnit, setEditingUnit] = useState<UnitDraft | null>(null);
  const [newLessonNumber, setNewLessonNumber] = useState('');
  const [newLessonTitle, setNewLessonTitle] = useState('');
  const [newEntryType, setNewEntryType] = useState<'lesson' | 'assessment'>('lesson');
  const [dataSource, setDataSource] = useState<'firestore' | 'baseline'>('firestore');
  const [firestoreNotice, setFirestoreNotice] = useState<string | null>(null);
  const [confirmDeleteUnitId, setConfirmDeleteUnitId] = useState<string | null>(null);

  // Bulk import state
  const [showImportPanel, setShowImportPanel] = useState(false);
  const [importText, setImportText] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadCurriculum = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await loadCurriculumSnapshot();
      setTaxonomy(snap.taxonomy);
      setUnits(sortCurriculumUnits(snap.units));
      setDataSource(snap.source);
      setFirestoreNotice(snap.firestoreError || null);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Failed to load curriculum records from Firestore.'
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) {
      void loadCurriculum();
    } else {
      setLoading(false);
    }
  }, [isAdmin, loadCurriculum]);

  const showToast = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    if (type === 'success') {
      window.setTimeout(() => {
        setFeedback((prev) => (prev?.message === message ? null : prev));
      }, 4500);
    }
  };

  // Options derived from taxonomy + existing units
  const allLevels = useMemo(
    () => Array.from(new Set([...taxonomy.levels, ...units.map((u) => u.educationLevel)].filter(Boolean))).sort(),
    [taxonomy.levels, units]
  );
  const allClasses = useMemo(
    () => Array.from(new Set([...taxonomy.classes, ...units.map((u) => u.classGrade)].filter(Boolean))).sort(),
    [taxonomy.classes, units]
  );
  const allSubjects = useMemo(
    () => Array.from(new Set([...taxonomy.subjects, ...units.map((u) => u.subject)].filter(Boolean))).sort(),
    [taxonomy.subjects, units]
  );
  const allYears = useMemo(
    () => Array.from(new Set([...taxonomy.academicYears, ...units.map((u) => u.academicYear)].filter(Boolean))).sort(),
    [taxonomy.academicYears, units]
  );
  const allTerms = useMemo(
    () => Array.from(new Set([...taxonomy.terms, ...units.map((u) => u.term), ...RWANDA_TERMS].filter(Boolean))),
    [taxonomy.terms, units]
  );

  // Filtered units
  const filteredUnits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortCurriculumUnits(
      units.filter((u) => {
        if (filterLevel && u.educationLevel !== filterLevel) return false;
        if (filterClass && u.classGrade !== filterClass) return false;
        if (filterSubject && u.subject !== filterSubject) return false;
        if (filterYear && u.academicYear !== filterYear) return false;
        if (filterTerm && u.term !== filterTerm) return false;
        if (q) {
          const unitMatch =
            u.unitTitle.toLowerCase().includes(q) ||
            u.unitNumber.toLowerCase().includes(q) ||
            u.subject.toLowerCase().includes(q) ||
            u.classGrade.toLowerCase().includes(q) ||
            u.educationLevel.toLowerCase().includes(q) ||
            u.keyUnitCompetence.toLowerCase().includes(q);
          const lessonMatch = u.lessons.some(
            (l) =>
              l.lessonTitle.toLowerCase().includes(q) ||
              l.lessonNumber.toLowerCase().includes(q)
          );
          if (!unitMatch && !lessonMatch) return false;
        }
        return true;
      })
    );
  }, [units, filterLevel, filterClass, filterSubject, filterYear, filterTerm, searchQuery]);

  // Bulk import live preview
  const importPreview = useMemo(() => {
    if (!showImportPanel || !importText.trim()) return null;
    return parseBulkCurriculumInput(importText, actorEmail || 'admin');
  }, [showImportPanel, importText, actorEmail]);

  const totalLessonsCount = useMemo(
    () => units.reduce((acc, u) => acc + u.lessons.filter((l) => !isCurriculumAssessment(l)).length, 0),
    [units]
  );
  const totalAssessmentsCount = useMemo(
    () => units.reduce((acc, u) => acc + u.lessons.filter((l) => isCurriculumAssessment(l)).length, 0),
    [units]
  );

  // Guard: strictly Administrator-only UI
  if (!isAdmin) {
    return (
      <div className="bg-white rounded-2xl p-8 border border-red-200 text-center space-y-3">
        <ShieldAlert className="w-10 h-10 text-red-600 mx-auto" />
        <h3 className="text-base font-bold text-slate-900">Administrator Access Required</h3>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          Only the authorized administrator can create, edit, reorder, import, or delete curriculum records.
        </p>
      </div>
    );
  }

  // ==================== TAXONOMY HANDLERS ====================
  const handleAddTaxonomyItem = async (key: TaxonomyListKey) => {
    const val = taxonomyInputs[key].trim();
    if (!val) return;
    const currentList = taxonomy[key] || [];
    if (currentList.some((item) => item.toLowerCase() === val.toLowerCase())) {
      showToast('error', `"${val}" already exists.`);
      return;
    }
    const maxLen = TAXONOMY_FIELDS.find((f) => f.key === key)?.maxItems || 40;
    if (currentList.length >= maxLen) {
      showToast('error', `Maximum limit (${maxLen}) reached.`);
      return;
    }

    setSaving(true);
    try {
      const next = await saveCurriculumTaxonomy(
        { ...taxonomy, [key]: [...currentList, val] },
        actorEmail || 'admin'
      );
      setTaxonomy(next);
      setTaxonomyInputs((prev) => ({ ...prev, [key]: '' }));
      showToast('success', `Added "${val}" to curriculum options.`);
    } catch (err: any) {
      showToast('error', err?.message || 'Permission denied or failed to save curriculum options.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveTaxonomyItem = async (key: TaxonomyListKey, itemToRemove: string) => {
    setSaving(true);
    try {
      const nextList = (taxonomy[key] || []).filter((x) => x !== itemToRemove);
      const next = await saveCurriculumTaxonomy(
        { ...taxonomy, [key]: nextList },
        actorEmail || 'admin'
      );
      setTaxonomy(next);
      showToast('success', `Removed "${itemToRemove}".`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to remove curriculum option.');
    } finally {
      setSaving(false);
    }
  };

  // ==================== UNIT EDITOR HANDLERS ====================
  const handleOpenNewUnit = () => {
    const groupUnits = units.filter(
      (u) =>
        (!filterLevel || u.educationLevel === filterLevel) &&
        (!filterClass || u.classGrade === filterClass) &&
        (!filterSubject || u.subject === filterSubject) &&
        (!filterYear || u.academicYear === filterYear) &&
        (!filterTerm || u.term === filterTerm)
    );
    setEditingUnit({
      id: makeCurriculumUnitId(`${filterClass}-${filterSubject}`),
      educationLevel: filterLevel || allLevels[0] || '',
      classGrade: filterClass || allClasses[0] || '',
      subject: filterSubject || allSubjects[0] || '',
      academicYear: filterYear || '',
      term: filterTerm || '',
      unitNumber: '',
      unitTitle: '',
      keyUnitCompetence: '',
      order: groupUnits.length,
      lessons: []
    });
    setNewLessonNumber('');
    setNewLessonTitle('');
    setShowImportPanel(false);
  };

  const handleOpenEditUnit = (unit: CurriculumUnit) => {
    setEditingUnit({
      id: unit.id,
      existingCreatedAt: unit.createdAt,
      educationLevel: unit.educationLevel,
      classGrade: unit.classGrade,
      subject: unit.subject,
      academicYear: unit.academicYear,
      term: unit.term,
      unitNumber: unit.unitNumber,
      unitTitle: unit.unitTitle,
      keyUnitCompetence: unit.keyUnitCompetence,
      order: unit.order,
      lessons: sortCurriculumLessons(unit.lessons).map((l, idx) => ({ ...l, order: idx }))
    });
    setNewLessonNumber('');
    setNewLessonTitle('');
    setShowImportPanel(false);
  };

  const handleAddLessonToDraft = () => {
    if (!editingUnit) return;
    const title = newLessonTitle.trim() || (newEntryType === 'assessment' ? 'End of unit assessment' : '');
    if (!title) return;
    if (editingUnit.lessons.length >= CURRICULUM_LIMITS.maxLessonsPerUnit) {
      showToast('error', `Maximum ${CURRICULUM_LIMITS.maxLessonsPerUnit} entries per unit.`);
      return;
    }
    const nextLesson: CurriculumLesson = {
      id: makeCurriculumLessonId(),
      lessonNumber: newEntryType === 'assessment' ? '' : (newLessonNumber.trim() || String(editingUnit.lessons.filter((l) => !isCurriculumAssessment(l)).length + 1)),
      lessonTitle: title.slice(0, CURRICULUM_LIMITS.maxLessonTitleLen),
      order: editingUnit.lessons.length,
      entryType: newEntryType
    };
    setEditingUnit((prev) =>
      prev ? { ...prev, lessons: [...prev.lessons, nextLesson] } : prev
    );
    setNewLessonNumber('');
    setNewLessonTitle('');
    setNewEntryType('lesson');
  };

  const handleUpdateDraftLesson = (
    lessonId: string,
    field: 'lessonNumber' | 'lessonTitle',
    value: string
  ) => {
    setEditingUnit((prev) =>
      prev
        ? {
            ...prev,
            lessons: prev.lessons.map((l) => (l.id === lessonId ? { ...l, [field]: value } : l))
          }
        : prev
    );
  };

  const handleRemoveDraftLesson = (lessonId: string) => {
    setEditingUnit((prev) =>
      prev
        ? {
            ...prev,
            lessons: prev.lessons
              .filter((l) => l.id !== lessonId)
              .map((l, idx) => ({ ...l, order: idx }))
          }
        : prev
    );
  };

  const handleMoveDraftLesson = (index: number, direction: 'up' | 'down') => {
    setEditingUnit((prev) => {
      if (!prev) return prev;
      const target = direction === 'up' ? index - 1 : index + 1;
      if (target < 0 || target >= prev.lessons.length) return prev;
      const next = [...prev.lessons];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return { ...prev, lessons: next.map((l, idx) => ({ ...l, order: idx })) };
    });
  };

  const handleSaveUnitDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUnit) return;
    if (
      !editingUnit.educationLevel.trim() ||
      !editingUnit.classGrade.trim() ||
      !editingUnit.subject.trim() ||
      !editingUnit.unitTitle.trim()
    ) {
      showToast('error', 'Education Level, Class, Subject, and Unit Title are required.');
      return;
    }

    setSaving(true);
    try {
      const savedUnit = await saveCurriculumUnit(
        {
          id: editingUnit.id,
          educationLevel: editingUnit.educationLevel,
          classGrade: editingUnit.classGrade,
          subject: editingUnit.subject,
          academicYear: editingUnit.academicYear,
          term: editingUnit.term,
          unitNumber: editingUnit.unitNumber,
          unitTitle: editingUnit.unitTitle,
          keyUnitCompetence: editingUnit.keyUnitCompetence,
          order: editingUnit.order,
          lessons: editingUnit.lessons
        },
        actorEmail || 'admin',
        editingUnit.existingCreatedAt
      );

      // Keep taxonomy synced with any newly typed level/class/subject/year/term
      const mergedTax = mergeUnitsIntoTaxonomy(taxonomy, [savedUnit], actorEmail || 'admin');
      const taxChanged =
        mergedTax.levels.length !== taxonomy.levels.length ||
        mergedTax.classes.length !== taxonomy.classes.length ||
        mergedTax.subjects.length !== taxonomy.subjects.length ||
        mergedTax.academicYears.length !== taxonomy.academicYears.length ||
        mergedTax.terms.length !== taxonomy.terms.length;
      if (taxChanged) {
        const savedTax = await saveCurriculumTaxonomy(mergedTax, actorEmail || 'admin');
        setTaxonomy(savedTax);
      }

      setUnits((prev) =>
        sortCurriculumUnits([...prev.filter((u) => u.id !== savedUnit.id), savedUnit])
      );
      setExpandedUnitIds((prev) => ({ ...prev, [savedUnit.id]: true }));
      setEditingUnit(null);
      showToast('success', `Saved unit "${savedUnit.unitTitle}" with ${savedUnit.lessons.length} lesson(s).`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to save unit to Firestore. Verify admin permissions.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUnit = async (unitId: string, unitTitle: string) => {
    setSaving(true);
    try {
      await deleteCurriculumUnit(unitId);
      setUnits((prev) => prev.filter((u) => u.id !== unitId));
      setConfirmDeleteUnitId(null);
      showToast('success', `Deleted unit "${unitTitle}".`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to delete unit.');
    } finally {
      setSaving(false);
    }
  };

  const handleReorderUnit = async (unit: CurriculumUnit, direction: 'up' | 'down') => {
    // Reorder strictly among units in the same Level/Class/Subject/Year/Term group
    const groupKey = (u: CurriculumUnit) =>
      [u.educationLevel, u.classGrade, u.subject, u.academicYear || '', u.term || '']
        .map((s) => s.toLowerCase())
        .join('||');
    const targetGroupKey = groupKey(unit);
    const groupUnits = sortCurriculumUnits(units.filter((u) => groupKey(u) === targetGroupKey));
    const idx = groupUnits.findIndex((u) => u.id === unit.id);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx === -1 || swapIdx < 0 || swapIdx >= groupUnits.length) return;

    const reordered = [...groupUnits];
    const tmp = reordered[idx];
    reordered[idx] = reordered[swapIdx];
    reordered[swapIdx] = tmp;

    setSaving(true);
    try {
      const updated = await reorderCurriculumUnits(reordered, actorEmail || 'admin');
      const updatedMap = new Map(updated.map((u) => [u.id, u]));
      setUnits((prev) =>
        sortCurriculumUnits(prev.map((u) => updatedMap.get(u.id) || u))
      );
      showToast('success', 'Unit order updated.');
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to reorder units.');
    } finally {
      setSaving(false);
    }
  };

  const handleReorderSavedLesson = async (
    unit: CurriculumUnit,
    lessonIndex: number,
    direction: 'up' | 'down'
  ) => {
    const sortedLessons = sortCurriculumLessons(unit.lessons);
    const targetIndex = direction === 'up' ? lessonIndex - 1 : lessonIndex + 1;
    if (targetIndex < 0 || targetIndex >= sortedLessons.length) return;
    const nextLessons = [...sortedLessons];
    const tmp = nextLessons[lessonIndex];
    nextLessons[lessonIndex] = nextLessons[targetIndex];
    nextLessons[targetIndex] = tmp;
    const reindexed = nextLessons.map((l, idx) => ({ ...l, order: idx }));

    setSaving(true);
    try {
      const savedUnit = await saveCurriculumUnit(
        { ...unit, lessons: reindexed },
        actorEmail || 'admin',
        unit.createdAt
      );
      setUnits((prev) =>
        sortCurriculumUnits(prev.map((u) => (u.id === savedUnit.id ? savedUnit : u)))
      );
      showToast('success', 'Lesson order updated.');
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to reorder lessons.');
    } finally {
      setSaving(false);
    }
  };

  // ==================== BULK IMPORT / EXPORT ====================
  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setImportText(text);
    setShowImportPanel(true);
    e.target.value = '';
  };

  const handleDownloadCsvTemplate = () => {
    const blob = new Blob([CSV_TEMPLATE_HEADER], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'curriculum-import-template.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportCurrentJson = () => {
    const payload = JSON.stringify({ taxonomy, units }, null, 2);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `isezerano-curriculum-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCommitBulkImport = async () => {
    if (!importPreview || importPreview.units.length === 0) {
      showToast('error', 'No valid curriculum units found to import.');
      return;
    }
    setSaving(true);
    try {
      const result = await bulkImportCurriculumUnits(
        importPreview.units,
        taxonomy,
        actorEmail || 'admin'
      );
      setTaxonomy(result.taxonomy);
      await loadCurriculum();
      setImportText('');
      setShowImportPanel(false);
      showToast('success', `Imported ${result.importedCount} unit(s) into Firestore.`);
    } catch (err: any) {
      showToast('error', err?.message || 'Bulk import failed. Verify Firestore permissions.');
    } finally {
      setSaving(false);
    }
  };

  const handleSyncP4EnglishToFirestore = async () => {
    setSaving(true);
    try {
      const p4Units = buildP4EnglishCurriculumUnits(actorEmail || 'twizerefelix90@gmail.com');
      const result = await bulkImportCurriculumUnits(p4Units, taxonomy, actorEmail || 'twizerefelix90@gmail.com');
      setTaxonomy(result.taxonomy);
      await loadCurriculum();
      showToast('success', 'Synced P4 English (10 Units, 43 Lessons, 10 Assessments) to Firestore without duplicates.');
    } catch (err: any) {
      showToast(
        'error',
        `Could not write P4 English to Firestore yet: ${err?.message || 'Permission denied.'} Deploy firestore.rules first to persist live edits.`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSyncIkinyarwandaP1ToFirestore = async () => {
    setSaving(true);
    try {
      const rwP1Units = buildIkinyarwandaP1CurriculumUnits(actorEmail || 'twizerefelix90@gmail.com');
      const result = await bulkImportCurriculumUnits(rwP1Units, taxonomy, actorEmail || 'twizerefelix90@gmail.com');
      setTaxonomy(result.taxonomy);
      await loadCurriculum();
      showToast('success', 'Synced Ikinyarwanda P1 (9 Units, 30 Lessons) to Firestore without duplicates.');
    } catch (err: any) {
      showToast(
        'error',
        `Could not write Ikinyarwanda P1 to Firestore yet: ${err?.message || 'Permission denied.'} Deploy firestore.rules first to persist live edits.`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSyncIkinyarwandaP2ToFirestore = async () => {
    setSaving(true);
    try {
      const rwP2Units = buildIkinyarwandaP2CurriculumUnits(actorEmail || 'twizerefelix90@gmail.com');
      const result = await bulkImportCurriculumUnits(rwP2Units, taxonomy, actorEmail || 'twizerefelix90@gmail.com');
      setTaxonomy(result.taxonomy);
      await loadCurriculum();
      showToast('success', 'Synced Ikinyarwanda P2 REB 2023 (8 Units, 46 Lessons, 8 Assessments) to Firestore without duplicates.');
    } catch (err: any) {
      showToast(
        'error',
        `Could not write Ikinyarwanda P2 to Firestore yet: ${err?.message || 'Permission denied.'} Deploy firestore.rules first to persist live edits.`
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="admin-curriculum-manager">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              Curriculum Management
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Enter and organize official Education Levels, Classes, Subjects, Academic Years/Terms, Unit Titles, and Lesson Titles.
              Teachers read and select these records directly inside Lesson Preparation.
            </p>
            <div className="flex flex-wrap gap-3 mt-2 text-xs font-semibold text-slate-500">
              <span>{allLevels.length} Level(s)</span>
              <span>•</span>
              <span>{allClasses.length} Class(es)</span>
              <span>•</span>
              <span>{allSubjects.length} Subject(s)</span>
              <span>•</span>
              <span>{units.length} Unit(s)</span>
              <span>•</span>
              <span>{totalLessonsCount} Lesson(s)</span>
              <span>•</span>
              <span>{totalAssessmentsCount} Assessment(s)</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadCurriculum()}
            disabled={loading || saving}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowImportPanel((prev) => !prev);
              setEditingUnit(null);
            }}
            data-testid="curriculum-bulk-import-toggle"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Bulk Import</span>
          </button>

          {units.length > 0 && (
            <button
              type="button"
              onClick={handleExportCurrentJson}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
          )}

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSyncP4EnglishToFirestore()}
            data-testid="curriculum-sync-p4-english-btn"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 cursor-pointer disabled:opacity-50"
            title="Idempotently saves the verified P4 English (10 Units, 43 Lessons, 10 Assessments) to Firestore using fixed IDs"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Sync P4 English (10 Units)</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSyncIkinyarwandaP1ToFirestore()}
            data-testid="curriculum-sync-ikinyarwanda-p1-btn"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-300 cursor-pointer disabled:opacity-50"
            title="Idempotently saves the verified Ikinyarwanda P1 (9 Units, 30 Lessons) to Firestore using fixed IDs"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Sync Ikinyarwanda P1 (9 Units)</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSyncIkinyarwandaP2ToFirestore()}
            data-testid="curriculum-sync-ikinyarwanda-p2-btn"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-300 cursor-pointer disabled:opacity-50"
            title="Idempotently saves REB Ikinyarwanda P2 Second Edition 2023 (8 Units, 46 Lessons, 8 Assessments) to Firestore using fixed IDs"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Sync Ikinyarwanda P2 (8 Units)</span>
          </button>

          <button
            type="button"
            onClick={handleOpenNewUnit}
            data-testid="curriculum-add-unit-btn"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Unit &amp; Lessons</span>
          </button>
        </div>
      </div>

      {/* Baseline Notice when live Firestore rules are not deployed or empty */}
      {dataSource === 'baseline' && (
        <div
          className="p-3.5 rounded-xl border border-amber-300 bg-amber-50 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2"
          data-testid="curriculum-baseline-notice"
        >
          <span>
            Showing verified baselines: <strong>Primary → P4 → English</strong> (10 Units, 43 Lessons, 10 Assessments),{' '}
            <strong>Primary → P1 → Ikinyarwanda P1</strong> (9 Units, 30 Lessons), and{' '}
            <strong>Primary → P2 → Ikinyarwanda</strong> (REB 2023: 8 Units, 46 Lessons, 8 Assessments).
            {firestoreNotice
              ? ' Live Firestore write/read requires deploying the updated firestore.rules first.'
              : ' Click the Sync buttons above to persist these records into Firestore.'}
          </span>
        </div>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
              : 'bg-red-50 border-red-300 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Bulk Import Panel */}
      {showImportPanel && (
        <div className="bg-white rounded-2xl border border-indigo-200 shadow-sm p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Bulk Import Official Curriculum (CSV or JSON)</h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Upload a verified CSV or JSON file, or paste it below. Required columns: <code className="bg-slate-100 px-1 rounded">educationLevel</code>, <code className="bg-slate-100 px-1 rounded">classGrade</code>, <code className="bg-slate-100 px-1 rounded">subject</code>, <code className="bg-slate-100 px-1 rounded">unitTitle</code>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowImportPanel(false)}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.json,text/csv,application/json"
              onChange={(e) => void handleFileSelected(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Choose CSV / JSON File</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCsvTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Blank CSV Header</span>
            </button>
          </div>

          <textarea
            rows={6}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder="Paste verified CSV rows (with header) or JSON array of units here..."
            className="w-full p-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-xs font-mono text-slate-900 bg-slate-50"
          />

          {importPreview && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <p className="text-xs font-bold text-slate-800">
                Preview ({importPreview.format.toUpperCase()}): {importPreview.units.length} valid unit(s),{' '}
                {importPreview.units.reduce((sum, u) => sum + u.lessons.length, 0)} lesson(s)
              </p>
              {importPreview.errors.length > 0 && (
                <ul className="text-xs text-red-700 list-disc pl-5 space-y-0.5 max-h-28 overflow-y-auto">
                  {importPreview.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={saving || importPreview.units.length === 0}
                  onClick={() => void handleCommitBulkImport()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 cursor-pointer"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>Import {importPreview.units.length} Unit(s) to Firestore</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Taxonomy Manager (Levels, Classes, Subjects, Academic Years, Terms) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => setShowTaxonomyPanel((prev) => !prev)}
          className="w-full px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-left cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-emerald-600" />
            <span className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wide">
              Curriculum Structure Lists (Levels, Classes, Subjects, Years &amp; Terms)
            </span>
          </div>
          {showTaxonomyPanel ? (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-500" />
          )}
        </button>

        {showTaxonomyPanel && (
          <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {TAXONOMY_FIELDS.map((field) => {
              const items = taxonomy[field.key] || [];
              return (
                <div
                  key={field.key}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">{field.label}</span>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {items.length}/{field.maxItems}
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={taxonomyInputs[field.key]}
                      onChange={(e) =>
                        setTaxonomyInputs((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleAddTaxonomyItem(field.key);
                        }
                      }}
                      placeholder={field.placeholder}
                      className="flex-1 min-w-0 px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                    <button
                      type="button"
                      disabled={saving || !taxonomyInputs[field.key].trim()}
                      onClick={() => void handleAddTaxonomyItem(field.key)}
                      className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-40 cursor-pointer shrink-0"
                    >
                      Add
                    </button>
                  </div>
                  {items.length === 0 ? (
                    <p className="text-[11px] text-slate-500 italic">None added yet.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                      {items.map((item) => (
                        <span
                          key={item}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-slate-200 text-xs font-medium text-slate-800"
                        >
                          <span className="truncate max-w-[160px]">{item}</span>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleRemoveTaxonomyItem(field.key, item)}
                            className="text-slate-400 hover:text-red-600 cursor-pointer"
                            title={`Remove ${item}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Unit & Lessons Form */}
      {editingUnit && (
        <form
          onSubmit={(e) => void handleSaveUnitDraft(e)}
          className="bg-white rounded-2xl border-2 border-emerald-400 shadow-md p-4 sm:p-6 space-y-5"
          data-testid="curriculum-unit-form"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
              {editingUnit.existingCreatedAt ? 'Edit Curriculum Unit' : 'Add New Curriculum Unit'}
            </h3>
            <button
              type="button"
              onClick={() => setEditingUnit(null)}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Education Level <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                list="cur-levels-list"
                required
                value={editingUnit.educationLevel}
                onChange={(e) =>
                  setEditingUnit((prev) => (prev ? { ...prev, educationLevel: e.target.value } : prev))
                }
                placeholder="e.g. Primary"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <datalist id="cur-levels-list">
                {allLevels.map((lv) => (
                  <option key={lv} value={lv} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Class / Grade <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                list="cur-classes-list"
                required
                value={editingUnit.classGrade}
                onChange={(e) =>
                  setEditingUnit((prev) => (prev ? { ...prev, classGrade: e.target.value } : prev))
                }
                placeholder="e.g. P5"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <datalist id="cur-classes-list">
                {allClasses.map((cl) => (
                  <option key={cl} value={cl} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Subject <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                list="cur-subjects-list"
                required
                value={editingUnit.subject}
                onChange={(e) =>
                  setEditingUnit((prev) => (prev ? { ...prev, subject: e.target.value } : prev))
                }
                placeholder="e.g. Mathematics"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <datalist id="cur-subjects-list">
                {allSubjects.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Academic Year (Optional)</label>
              <input
                type="text"
                list="cur-years-list"
                value={editingUnit.academicYear}
                onChange={(e) =>
                  setEditingUnit((prev) => (prev ? { ...prev, academicYear: e.target.value } : prev))
                }
                placeholder="e.g. 2026-2027"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <datalist id="cur-years-list">
                {allYears.map((y) => (
                  <option key={y} value={y} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Term (Optional)</label>
              <input
                type="text"
                list="cur-terms-list"
                value={editingUnit.term}
                onChange={(e) =>
                  setEditingUnit((prev) => (prev ? { ...prev, term: e.target.value } : prev))
                }
                placeholder="e.g. Term 1"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <datalist id="cur-terms-list">
                {allTerms.map((tm) => (
                  <option key={tm} value={tm} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Unit Number (Optional)</label>
              <input
                type="text"
                value={editingUnit.unitNumber}
                onChange={(e) =>
                  setEditingUnit((prev) => (prev ? { ...prev, unitNumber: e.target.value } : prev))
                }
                placeholder="e.g. Unit 1"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Unit Title <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={editingUnit.unitTitle}
                onChange={(e) =>
                  setEditingUnit((prev) => (prev ? { ...prev, unitTitle: e.target.value } : prev))
                }
                placeholder="Enter official Unit Title"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Key Unit Competence (Optional)
              </label>
              <textarea
                rows={2}
                value={editingUnit.keyUnitCompetence}
                onChange={(e) =>
                  setEditingUnit((prev) =>
                    prev ? { ...prev, keyUnitCompetence: e.target.value } : prev
                  )
                }
                placeholder="Optional official key unit competence (auto-fills in Lesson Preparation if entered)"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-y"
              />
            </div>
          </div>

          {/* Lessons under this Unit */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <ListChecks className="w-4 h-4 text-emerald-600" />
              <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                Lesson Titles under this Unit ({editingUnit.lessons.length})
              </h4>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={newEntryType}
                onChange={(e) => {
                  const nextType = e.target.value === 'assessment' ? 'assessment' : 'lesson';
                  setNewEntryType(nextType);
                  if (nextType === 'assessment' && !newLessonTitle.trim()) {
                    setNewLessonTitle('End of unit assessment');
                  }
                }}
                className="sm:w-36 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                <option value="lesson">Lesson</option>
                <option value="assessment">Assessment</option>
              </select>
              {newEntryType === 'lesson' && (
                <input
                  type="text"
                  value={newLessonNumber}
                  onChange={(e) => setNewLessonNumber(e.target.value)}
                  placeholder="No. (e.g. 1.1)"
                  className="sm:w-28 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              )}
              <input
                type="text"
                value={newLessonTitle}
                onChange={(e) => setNewLessonTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddLessonToDraft();
                  }
                }}
                placeholder={newEntryType === 'assessment' ? 'End of unit assessment' : 'Enter official Lesson Title'}
                className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
              <button
                type="button"
                onClick={handleAddLessonToDraft}
                disabled={newEntryType === 'lesson' && !newLessonTitle.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-40 cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{newEntryType === 'assessment' ? 'Add Assessment' : 'Add Lesson'}</span>
              </button>
            </div>

            {editingUnit.lessons.length === 0 ? (
              <p className="text-xs text-slate-500 italic">
                No lessons added yet. Add one or more Lesson Titles above.
              </p>
            ) : (
              <div className="space-y-2">
                {editingUnit.lessons.map((lesson, idx) => {
                  const isAssess = isCurriculumAssessment(lesson);
                  return (
                    <div
                      key={lesson.id}
                      className={`flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 rounded-lg border ${
                        isAssess ? 'bg-amber-50/70 border-amber-200' : 'bg-white border-slate-200'
                      }`}
                    >
                      {isAssess ? (
                        <span className="sm:w-24 px-2 py-1 rounded bg-amber-100 text-amber-900 text-[11px] font-bold text-center shrink-0">
                          Assessment
                        </span>
                      ) : (
                        <input
                          type="text"
                          value={lesson.lessonNumber}
                          onChange={(e) =>
                            handleUpdateDraftLesson(lesson.id, 'lessonNumber', e.target.value)
                          }
                          placeholder="No."
                          className="sm:w-20 px-2 py-1.5 rounded border border-slate-300 text-xs text-slate-800"
                        />
                      )}
                      <input
                        type="text"
                        value={lesson.lessonTitle}
                        onChange={(e) =>
                          handleUpdateDraftLesson(lesson.id, 'lessonTitle', e.target.value)
                        }
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded border border-slate-300 bg-white text-xs font-medium text-slate-900"
                      />
                      <div className="flex items-center gap-1 justify-end shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveDraftLesson(idx, 'up')}
                          className="p-1.5 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          title="Move entry up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === editingUnit.lessons.length - 1}
                          onClick={() => handleMoveDraftLesson(idx, 'down')}
                          className="p-1.5 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          title="Move entry down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveDraftLesson(lesson.id)}
                          className="p-1.5 rounded text-red-600 hover:bg-red-50 cursor-pointer"
                          title="Remove entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setEditingUnit(null)}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save Unit to Firestore</span>
            </button>
          </div>
        </form>
      )}

      {/* Search & Hierarchy Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by unit title, lesson title, subject, class, or unit number..."
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <select
            value={filterLevel}
            onChange={(e) => setFilterLevel(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
          >
            <option value="">All Levels</option>
            {allLevels.map((lv) => (
              <option key={lv} value={lv}>
                {lv}
              </option>
            ))}
          </select>

          <select
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
          >
            <option value="">All Classes</option>
            {allClasses.map((cl) => (
              <option key={cl} value={cl}>
                {cl}
              </option>
            ))}
          </select>

          <select
            value={filterSubject}
            onChange={(e) => setFilterSubject(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
          >
            <option value="">All Subjects</option>
            {allSubjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
          >
            <option value="">All Academic Years</option>
            {allYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <select
            value={filterTerm}
            onChange={(e) => setFilterTerm(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
          >
            <option value="">All Terms</option>
            {allTerms.map((tm) => (
              <option key={tm} value={tm}>
                {tm}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Curriculum Hierarchy List */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <Loader2 className="w-6 h-6 text-emerald-600 animate-spin mx-auto" />
          <p className="text-xs font-semibold text-slate-600">Loading curriculum records...</p>
        </div>
      ) : filteredUnits.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-3">
          <BookOpen className="w-10 h-10 text-slate-400 mx-auto" />
          <h3 className="text-sm font-bold text-slate-800">
            {units.length === 0 ? 'No official curriculum units added yet' : 'No units match the current filter'}
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {units.length === 0
              ? 'Click "Add Unit & Lessons" or use "Bulk Import" to enter verified official curriculum content. Teachers will be able to browse and select these Units and Lessons when preparing lessons.'
              : 'Try clearing your search or filter selections.'}
          </p>
          {units.length === 0 && (
            <button
              type="button"
              onClick={handleOpenNewUnit}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add First Unit</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredUnits.map((unit) => {
            const isExpanded = Boolean(expandedUnitIds[unit.id]);
            const sortedLessons = sortCurriculumLessons(unit.lessons);
            const sameGroup = sortCurriculumUnits(
              units.filter(
                (u) =>
                  u.educationLevel === unit.educationLevel &&
                  u.classGrade === unit.classGrade &&
                  u.subject === unit.subject &&
                  (u.academicYear || '') === (unit.academicYear || '') &&
                  (u.term || '') === (unit.term || '')
              )
            );
            const groupIdx = sameGroup.findIndex((u) => u.id === unit.id);

            return (
              <div
                key={unit.id}
                className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden"
              >
                <div className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedUnitIds((prev) => ({ ...prev, [unit.id]: !prev[unit.id] }))
                    }
                    className="flex items-start gap-2.5 text-left flex-1 min-w-0 cursor-pointer"
                  >
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-600 mb-1">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                          {unit.educationLevel}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800">
                          {unit.classGrade}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800">
                          {unit.subject}
                        </span>
                        {unit.academicYear && (
                          <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800">
                            {unit.academicYear}
                          </span>
                        )}
                        {unit.term && (
                          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800">
                            {unit.term}
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 break-words">
                        {unit.unitNumber ? `${unit.unitNumber}: ` : ''}
                        {unit.unitTitle}
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {sortedLessons.filter((l) => !isCurriculumAssessment(l)).length} lesson(s)
                        {sortedLessons.some((l) => isCurriculumAssessment(l))
                          ? ` • ${sortedLessons.filter((l) => isCurriculumAssessment(l)).length} assessment`
                          : ''}
                        {unit.keyUnitCompetence ? ` • ${unit.keyUnitCompetence.slice(0, 100)}${unit.keyUnitCompetence.length > 100 ? '...' : ''}` : ''}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0 self-end sm:self-start">
                    <button
                      type="button"
                      disabled={saving || groupIdx <= 0}
                      onClick={() => void handleReorderUnit(unit, 'up')}
                      className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                      title="Move unit up"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={saving || groupIdx === -1 || groupIdx >= sameGroup.length - 1}
                      onClick={() => void handleReorderUnit(unit, 'down')}
                      className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                      title="Move unit down"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleOpenEditUnit(unit)}
                      className="p-2 rounded-lg text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                      title="Edit unit & lessons"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    {confirmDeleteUnitId === unit.id ? (
                      <div className="flex items-center gap-1 bg-red-50 border border-red-200 rounded-lg px-2 py-1">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleDeleteUnit(unit.id, unit.unitTitle)}
                          className="text-[11px] font-bold text-red-700 hover:underline cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUnitId(null)}
                          className="text-[11px] text-slate-600 hover:underline cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setConfirmDeleteUnitId(unit.id)}
                        className="p-2 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Delete unit"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-slate-200 bg-slate-50/70 px-4 py-3 space-y-2">
                    {unit.keyUnitCompetence && (
                      <p className="text-xs text-slate-700 bg-white rounded-lg border border-slate-200 p-2.5">
                        <span className="font-bold text-slate-900">Key Unit Competence:</span>{' '}
                        {unit.keyUnitCompetence}
                      </p>
                    )}
                    {sortedLessons.length === 0 ? (
                      <p className="text-xs text-slate-500 italic">No lessons assigned to this unit yet.</p>
                    ) : (
                      <div className="divide-y divide-slate-200 bg-white rounded-lg border border-slate-200 overflow-hidden">
                        {sortedLessons.map((lesson, lIdx) => {
                          const isAssess = isCurriculumAssessment(lesson);
                          return (
                            <div
                              key={lesson.id}
                              className={`px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                                isAssess ? 'bg-amber-50/70' : ''
                              }`}
                            >
                              <div className="min-w-0 flex items-center flex-wrap gap-1.5">
                                {isAssess ? (
                                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold uppercase">
                                    Assessment
                                  </span>
                                ) : (
                                  <span className="font-bold text-slate-700">
                                    {lesson.lessonNumber || `${lIdx + 1}`}.
                                  </span>
                                )}
                                <span className={`break-words ${isAssess ? 'font-bold text-amber-950' : 'font-medium text-slate-900'}`}>
                                  {lesson.lessonTitle}
                                </span>
                              </div>
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={saving || lIdx === 0}
                                  onClick={() => void handleReorderSavedLesson(unit, lIdx, 'up')}
                                  className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                                  title="Move entry up"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={saving || lIdx === sortedLessons.length - 1}
                                  onClick={() => void handleReorderSavedLesson(unit, lIdx, 'down')}
                                  className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                                  title="Move entry down"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <AdminCbcCompetencesPanel actorEmail={actorEmail || 'admin'} />
    </div>
  );
};

// --- Merged from src/components/AdminCbcCompetencesPanel.tsx ---

interface AdminCbcCompetencesPanelProps {
  actorEmail: string;
}

export const AdminCbcCompetencesPanel: React.FC<AdminCbcCompetencesPanelProps> = ({
  actorEmail
}) => {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [library, setLibrary] = useState<CbcCompetencesLibrary>(() =>
    createDefaultCbcCompetencesLibrary(actorEmail)
  );
  const [source, setSource] = useState<'firestore' | 'baseline'>('baseline');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [activeCategory, setActiveCategory] = useState<CbcItemCategory>('generic_competence');
  const [editingId, setEditingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadCbcCompetencesLibrary()
      .then((res) => {
        if (!active) return;
        setLibrary(res.library);
        setSource(res.source);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredItems = library.items
    .filter((item) => item.category === activeCategory)
    .sort((a, b) => a.order - b.order);

  const updateItem = (id: string, updater: (prev: CbcLibraryItem) => CbcLibraryItem) => {
    setLibrary((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === id ? updater(item) : item))
    }));
    setFeedback(null);
  };

  const handleAddItem = () => {
    const newId = `cbc-${activeCategory === 'generic_competence' ? 'gc' : 'cci'}-${Date.now()}`;
    const maxOrder = library.items
      .filter((i) => i.category === activeCategory)
      .reduce((acc, item) => Math.max(acc, item.order), -1);
    const nextItem: CbcLibraryItem = {
      id: newId,
      category: activeCategory,
      title: { en: '', rw: '', fr: '' },
      shortExplanation: { en: '', rw: '', fr: '' },
      keywords: [],
      isCore: false,
      enabled: true,
      order: maxOrder + 1
    };
    setLibrary((prev) => ({ ...prev, items: [...prev.items, nextItem] }));
    setEditingId(newId);
    setFeedback(null);
  };

  const handleDeleteItem = (id: string) => {
    setLibrary((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== id)
    }));
    if (editingId === id) setEditingId(null);
    setFeedback(null);
  };

  const handleResetBaseline = () => {
    const fresh = createDefaultCbcCompetencesLibrary(actorEmail);
    setLibrary(fresh);
    setEditingId(null);
    setFeedback({
      type: 'success',
      text: 'Restored verified Rwanda CBC baseline entries in editor. Click "Save CBC Library" to store to Firestore.'
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    const res = await saveCbcCompetencesLibrary(library, actorEmail);
    setSaving(false);
    setLibrary(res.library);
    if (res.success) {
      setSource('firestore');
      setFeedback({
        type: 'success',
        text: 'CBC Generic Competences & Cross-Cutting Issues library saved to Firestore (curriculum_meta/cbc_competences).'
      });
    } else {
      setFeedback({
        type: 'error',
        text: res.error || 'Could not save CBC library to Firestore.'
      });
    }
  };

  return (
    <div
      className="rounded-xl border border-emerald-200 bg-white overflow-hidden shadow-xs"
      data-testid="admin-cbc-competences-panel"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-4 py-3 bg-emerald-50/80 hover:bg-emerald-50 border-b border-emerald-200/80 flex items-center justify-between gap-3 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-bold text-emerald-950">
              Standard CBC Competences &amp; Cross-Cutting Issues
            </h4>
            <p className="text-[11px] text-emerald-800/80 truncate">
              {loading
                ? 'Loading centralized CBC library...'
                : `${library.items.filter((i) => i.category === 'generic_competence').length} Generic Competences • ${library.items.filter((i) => i.category === 'cross_cutting_issue').length} Cross-Cutting Issues • Source: ${source === 'firestore' ? 'Firestore' : 'Verified Baseline'}`}
            </p>
          </div>
        </div>
        {open ? (
          <ChevronDown className="w-4 h-4 text-emerald-700 shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 text-emerald-700 shrink-0" />
        )}
      </button>

      {open && (
        <div className="p-4 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            These approved Rwanda CBC Generic Competences and Cross-Cutting Issues automatically populate the shared 4th column (spanning Introduction, Development, and Conclusion) in every Lesson Plan preview, PDF, Word (.docx), and print output.
          </p>

          {feedback && (
            <div
              className={`rounded-lg px-3 py-2 text-xs font-semibold flex items-start gap-2 border ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setActiveCategory('generic_competence')}
                className={`px-3 py-1.5 rounded-md font-bold cursor-pointer transition-colors ${
                  activeCategory === 'generic_competence'
                    ? 'bg-white text-emerald-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Generic Competences
              </button>
              <button
                type="button"
                onClick={() => setActiveCategory('cross_cutting_issue')}
                className={`px-3 py-1.5 rounded-md font-bold cursor-pointer transition-colors ${
                  activeCategory === 'cross_cutting_issue'
                    ? 'bg-white text-emerald-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Cross-Cutting Issues
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleAddItem}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Entry</span>
              </button>
              <button
                type="button"
                onClick={handleResetBaseline}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-900 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Baseline</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{saving ? 'Saving...' : 'Save CBC Library'}</span>
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {filteredItems.map((item) => {
              const isExpanded = editingId === item.id;
              return (
                <div
                  key={item.id}
                  className={`rounded-lg border ${
                    item.enabled ? 'border-slate-300 bg-white' : 'border-slate-200 bg-slate-50 opacity-75'
                  }`}
                >
                  <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(isExpanded ? null : item.id)}
                      className="flex items-center gap-2 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {item.title.en || '(Untitled entry)'}
                          {item.isCore && (
                            <span className="ml-2 text-[10px] font-bold uppercase text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                              Core Fallback
                            </span>
                          )}
                          {!item.enabled && (
                            <span className="ml-2 text-[10px] font-bold uppercase text-slate-600 bg-slate-200 px-1.5 py-0.5 rounded">
                              Disabled
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {item.shortExplanation.en || 'No description yet.'}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item.id)}
                      className="p-1.5 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Remove entry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-slate-200 p-3.5 space-y-3 bg-slate-50/60 text-xs">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Title (EN)</label>
                          <input
                            type="text"
                            value={item.title.en}
                            onChange={(e) =>
                              updateItem(item.id, (prev) => ({
                                ...prev,
                                title: { ...prev.title, en: e.target.value }
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Title (RW)</label>
                          <input
                            type="text"
                            value={item.title.rw}
                            onChange={(e) =>
                              updateItem(item.id, (prev) => ({
                                ...prev,
                                title: { ...prev.title, rw: e.target.value }
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Title (FR)</label>
                          <input
                            type="text"
                            value={item.title.fr}
                            onChange={(e) =>
                              updateItem(item.id, (prev) => ({
                                ...prev,
                                title: { ...prev.title, fr: e.target.value }
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white text-slate-900"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Short Explanation (EN)</label>
                          <textarea
                            rows={2}
                            value={item.shortExplanation.en}
                            onChange={(e) =>
                              updateItem(item.id, (prev) => ({
                                ...prev,
                                shortExplanation: { ...prev.shortExplanation, en: e.target.value }
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Short Explanation (RW)</label>
                          <textarea
                            rows={2}
                            value={item.shortExplanation.rw}
                            onChange={(e) =>
                              updateItem(item.id, (prev) => ({
                                ...prev,
                                shortExplanation: { ...prev.shortExplanation, rw: e.target.value }
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Short Explanation (FR)</label>
                          <textarea
                            rows={2}
                            value={item.shortExplanation.fr}
                            onChange={(e) =>
                              updateItem(item.id, (prev) => ({
                                ...prev,
                                shortExplanation: { ...prev.shortExplanation, fr: e.target.value }
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white text-slate-900"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Matching Keywords (comma-separated)
                        </label>
                        <input
                          type="text"
                          value={item.keywords.join(', ')}
                          onChange={(e) =>
                            updateItem(item.id, (prev) => ({
                              ...prev,
                              keywords: e.target.value
                                .split(',')
                                .map((k) => k.trim().toLowerCase())
                                .filter(Boolean)
                            }))
                          }
                          placeholder="e.g. english, speaking, group, climate, money"
                          className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white text-slate-900"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-4 pt-1">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-800">
                          <input
                            type="checkbox"
                            checked={item.isCore}
                            onChange={(e) =>
                              updateItem(item.id, (prev) => ({ ...prev, isCore: e.target.checked }))
                            }
                            className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          <span>Core fallback item</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-800">
                          <input
                            type="checkbox"
                            checked={item.enabled}
                            onChange={(e) =>
                              updateItem(item.id, (prev) => ({ ...prev, enabled: e.target.checked }))
                            }
                            className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          <span>Enabled</span>
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
