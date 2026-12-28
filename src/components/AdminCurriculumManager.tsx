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
  RotateCcw,
  ClipboardPaste,
  GraduationCap,
  Check
} from 'lucide-react';
import {
  useAuth
} from '../context/AuthContext';
import {
  ALL_RWANDA_GRADES,
  CurriculumLesson,
  CurriculumTaxonomy,
  CurriculumUnit,
  CURRICULUM_LIMITS,
  RWANDA_TERMS,
  BulkUnitDuplicateMode,
  ParsedBulkUnitDraft,
  ParsedBulkLessonDraft,
  createEmptyCurriculumTaxonomy,
  getOfficialSubjectsForGrade,
  inferEducationLevelFromGrade,
  subjectMatchesFilter,
  loadCurriculumSnapshot,
  saveCurriculumTaxonomy,
  saveCurriculumUnit,
  deleteCurriculumUnit,
  reorderCurriculumUnits,
  bulkImportCurriculumUnits,
  buildP4EnglishCurriculumUnits,
  buildIkinyarwandaP1CurriculumUnits,
  buildIkinyarwandaP2CurriculumUnits,
  buildMathematicsP1CurriculumUnits,
  buildSocialStudiesP1CurriculumUnits,
  buildSetP1CurriculumUnits,
  buildFrenchP1CurriculumUnits,
  isCurriculumAssessment,
  makeCurriculumLessonId,
  makeCurriculumUnitId,
  mergeUnitsIntoTaxonomy,
  parseBulkCurriculumInput,
  parseBulkUnitsText,
  recheckBulkUnitDrafts,
  commitBulkUnitImport,
  parseBulkLessonsText,
  recheckBulkLessonDrafts,
  commitBulkLessonsToUnit,
  deleteCurriculumLessonFromUnit,
  updateCurriculumLessonInUnit,
  renameCurriculumSubjectInClass,
  deleteCurriculumSubjectInClass,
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

type ImportModeTab = 'units' | 'lessons' | 'file';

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

const CSV_TEMPLATE_HEADER =
  'educationLevel,classGrade,subject,academicYear,term,unitNumber,unitTitle,keyUnitCompetence,lessonNumber,lessonTitle\n';

const gradeSortIndex = (grade: string): number => {
  const idx = (ALL_RWANDA_GRADES as ReadonlyArray<string>).indexOf(grade.trim().toUpperCase());
  return idx === -1 ? 999 : idx;
};

export const AdminCurriculumManager: React.FC = () => {
  const { user, isAdmin } = useAuth();
  const actorEmail = (user?.email || '').trim();

  const [taxonomy, setTaxonomy] = useState<CurriculumTaxonomy>(() => createEmptyCurriculumTaxonomy(actorEmail || 'admin'));
  const [units, setUnits] = useState<CurriculumUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Filters & active Class selection (P1-P6, S1-S6)
  const [filterClass, setFilterClass] = useState('');
  const [filterSubject, setFilterSubject] = useState('');
  const [filterYear, setFilterYear] = useState('');
  const [filterTerm, setFilterTerm] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Per-class Subject Management panel
  const [showSubjectPanel, setShowSubjectPanel] = useState(true);
  const [newSubjectInput, setNewSubjectInput] = useState('');
  const [renamingSubject, setRenamingSubject] = useState<string | null>(null);
  const [renameSubjectValue, setRenameSubjectValue] = useState('');
  const [confirmDeleteSubject, setConfirmDeleteSubject] = useState<string | null>(null);

  // Expanded units in list
  const [expandedUnitIds, setExpandedUnitIds] = useState<Record<string, boolean>>({});

  // Single-lesson inline editing & delete confirmation inside expanded unit card
  const [editingLessonKey, setEditingLessonKey] = useState<string | null>(null);
  const [editLessonNumDraft, setEditLessonNumDraft] = useState('');
  const [editLessonTitleDraft, setEditLessonTitleDraft] = useState('');
  const [confirmDeleteLessonKey, setConfirmDeleteLessonKey] = useState<string | null>(null);

  // Unit form modal/panel state
  const [editingUnit, setEditingUnit] = useState<UnitDraft | null>(null);
  const [newLessonNumber, setNewLessonNumber] = useState('');
  const [newLessonTitle, setNewLessonTitle] = useState('');
  const [newEntryType, setNewEntryType] = useState<'lesson' | 'assessment'>('lesson');
  const [dataSource, setDataSource] = useState<'firestore' | 'baseline'>('firestore');
  const [firestoreNotice, setFirestoreNotice] = useState<string | null>(null);
  const [confirmDeleteUnitId, setConfirmDeleteUnitId] = useState<string | null>(null);

  // Copy & Paste Bulk Import Panel
  const [showImportPanel, setShowImportPanel] = useState(false);
  const [importMode, setImportMode] = useState<ImportModeTab>('units');

  // Bulk Add Units state
  const [bulkUnitClass, setBulkUnitClass] = useState<string>('P1');
  const [bulkUnitSubject, setBulkUnitSubject] = useState<string>('Mathematics');
  const [bulkUnitYear, setBulkUnitYear] = useState<string>('');
  const [bulkUnitTerm, setBulkUnitTerm] = useState<string>('');
  const [bulkUnitText, setBulkUnitText] = useState<string>('');
  const [bulkUnitDrafts, setBulkUnitDrafts] = useState<ParsedBulkUnitDraft[]>([]);
  const [bulkUnitDuplicateMode, setBulkUnitDuplicateMode] = useState<BulkUnitDuplicateMode>('skip');

  // Bulk Add Lessons state
  const [bulkLessonClass, setBulkLessonClass] = useState<string>('');
  const [bulkLessonSubject, setBulkLessonSubject] = useState<string>('');
  const [bulkLessonUnitId, setBulkLessonUnitId] = useState<string>('');
  const [bulkLessonText, setBulkLessonText] = useState<string>('');
  const [bulkLessonDrafts, setBulkLessonDrafts] = useState<ParsedBulkLessonDraft[]>([]);
  const [bulkLessonSkipDuplicates, setBulkLessonSkipDuplicates] = useState<boolean>(true);

  // CSV/JSON import state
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
      }, 5000);
    }
  };

  // Options derived from P1-S6 + taxonomy + existing units
  const allClasses = useMemo(() => {
    const merged = Array.from(
      new Set([
        ...ALL_RWANDA_GRADES,
        ...taxonomy.classes,
        ...units.map((u) => u.classGrade)
      ].filter(Boolean))
    );
    return merged.sort((a, b) => {
      const ia = gradeSortIndex(a);
      const ib = gradeSortIndex(b);
      if (ia !== ib) return ia - ib;
      return a.localeCompare(b);
    });
  }, [taxonomy.classes, units]);

  const unitCountsByClass = useMemo(() => {
    const map = new Map<string, number>();
    units.forEach((u) => {
      const key = u.classGrade.trim().toUpperCase();
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [units]);

  const allSubjects = useMemo(() => {
    const merged = new Set<string>();
    taxonomy.subjects.forEach((s) => s && merged.add(s));
    units.forEach((u) => {
      if (u.subject && !/^ikinyarwanda\s+p[1-6]$/i.test(u.subject.trim())) {
        merged.add(u.subject);
      }
    });
    return Array.from(merged).sort((a, b) => a.localeCompare(b));
  }, [taxonomy.subjects, units]);

  const getSubjectsForClass = useCallback(
    (classGrade: string): string[] => {
      const official = classGrade ? getOfficialSubjectsForGrade(classGrade) : [];
      const fromUnits = units
        .filter((u) => !classGrade || u.classGrade.toLowerCase() === classGrade.toLowerCase())
        .map((u) => u.subject)
        .filter((s) => Boolean(s) && !/^ikinyarwanda\s+p[1-6]$/i.test(s.trim()));
      const fromTax = classGrade
        ? taxonomy.subjects.filter((s) => Boolean(s) && !/^ikinyarwanda\s+p[1-6]$/i.test(s.trim()))
        : allSubjects;
      // Show official + units first, plus custom taxonomy subjects so admin can see newly added ones
      return Array.from(new Set([...official, ...fromUnits, ...fromTax]));
    },
    [units, taxonomy.subjects, allSubjects]
  );

  const selectedClassSubjects = useMemo(() => {
    if (!filterClass) return allSubjects;
    const official = getOfficialSubjectsForGrade(filterClass);
    const fromUnits = units
      .filter((u) => u.classGrade.toLowerCase() === filterClass.toLowerCase())
      .map((u) => u.subject)
      .filter((s) => Boolean(s) && !/^ikinyarwanda\s+p[1-6]$/i.test(s.trim()));
    // Include custom taxonomy subjects that aren't only for upper secondary when managing primary
    const merged = new Set<string>([...official, ...fromUnits]);
    taxonomy.subjects.forEach((s) => {
      if (s && !/^ikinyarwanda\s+p[1-6]$/i.test(s.trim())) {
        merged.add(s);
      }
    });
    return Array.from(merged);
  }, [filterClass, allSubjects, units, taxonomy.subjects]);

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
        if (filterClass && u.classGrade.toLowerCase() !== filterClass.toLowerCase()) return false;
        if (filterSubject && !subjectMatchesFilter(u.subject, filterSubject)) return false;
        if (filterYear && u.academicYear !== filterYear) return false;
        if (filterTerm && u.term !== filterTerm) return false;
        if (q) {
          const unitMatch =
            u.unitTitle.toLowerCase().includes(q) ||
            u.unitNumber.toLowerCase().includes(q) ||
            u.subject.toLowerCase().includes(q) ||
            u.classGrade.toLowerCase().includes(q) ||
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
  }, [units, filterClass, filterSubject, filterYear, filterTerm, searchQuery]);

  // Existing units inside selected Bulk Unit Class + Subject
  const existingUnitsInBulkTarget = useMemo(
    () =>
      units.filter(
        (u) =>
          u.classGrade.toLowerCase() === bulkUnitClass.trim().toLowerCase() &&
          subjectMatchesFilter(u.subject, bulkUnitSubject.trim())
      ),
    [units, bulkUnitClass, bulkUnitSubject]
  );

  // Re-evaluate duplicate badges whenever target class/subject or unit list updates
  useEffect(() => {
    if (bulkUnitDrafts.length > 0) {
      setBulkUnitDrafts((prev) => recheckBulkUnitDrafts(prev, existingUnitsInBulkTarget));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bulkUnitClass, bulkUnitSubject, units]);

  // Bulk Lesson target unit options & selected unit
  const bulkLessonUnitOptions = useMemo(
    () =>
      sortCurriculumUnits(
        units.filter((u) => {
          if (bulkLessonClass && u.classGrade.toLowerCase() !== bulkLessonClass.toLowerCase()) return false;
          if (bulkLessonSubject && !subjectMatchesFilter(u.subject, bulkLessonSubject)) return false;
          return true;
        })
      ),
    [units, bulkLessonClass, bulkLessonSubject]
  );

  const selectedBulkLessonUnit = useMemo(
    () => units.find((u) => u.id === bulkLessonUnitId) || null,
    [units, bulkLessonUnitId]
  );

  useEffect(() => {
    if (bulkLessonDrafts.length > 0) {
      setBulkLessonDrafts((prev) =>
        recheckBulkLessonDrafts(prev, selectedBulkLessonUnit?.lessons || [])
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bulkLessonUnitId, selectedBulkLessonUnit?.lessons.length]);

  // CSV/JSON preview
  const importPreview = useMemo(() => {
    if (!showImportPanel || importMode !== 'file' || !importText.trim()) return null;
    return parseBulkCurriculumInput(importText, actorEmail || 'admin');
  }, [showImportPanel, importMode, importText, actorEmail]);

  const totalLessonsCount = useMemo(
    () => units.reduce((acc, u) => acc + u.lessons.filter((l) => !isCurriculumAssessment(l)).length, 0),
    [units]
  );
  const totalAssessmentsCount = useMemo(
    () => units.reduce((acc, u) => acc + u.lessons.filter((l) => isCurriculumAssessment(l)).length, 0),
    [units]
  );
  const activeClassCount = useMemo(
    () => new Set(units.map((u) => u.classGrade.trim().toUpperCase()).filter(Boolean)).size,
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

  // ==================== SUBJECT MANAGEMENT HANDLERS ====================
  const handleAddSubject = async () => {
    const val = newSubjectInput.trim();
    if (!val) return;
    const existsInTax = taxonomy.subjects.some((s) => s.toLowerCase() === val.toLowerCase());
    const existsInClass =
      Boolean(filterClass) &&
      getOfficialSubjectsForGrade(filterClass).some((s) => s.toLowerCase() === val.toLowerCase());
    if (existsInTax || existsInClass) {
      showToast('error', `Subject "${val}" already exists${filterClass ? ` in ${filterClass}` : ''}.`);
      return;
    }
    if (taxonomy.subjects.length >= CURRICULUM_LIMITS.maxSubjects) {
      showToast('error', `Maximum limit (${CURRICULUM_LIMITS.maxSubjects}) reached.`);
      return;
    }

    setSaving(true);
    try {
      const next = await saveCurriculumTaxonomy(
        { ...taxonomy, subjects: [...taxonomy.subjects, val] },
        actorEmail || 'admin'
      );
      setTaxonomy(next);
      setNewSubjectInput('');
      if (filterClass) {
        setBulkUnitClass(filterClass);
        setBulkUnitSubject(val);
      }
      showToast('success', `Added subject "${val}". Now add Units to make it appear under ${filterClass || 'a class'}.`);
    } catch (err: any) {
      showToast('error', err?.message || 'Permission denied or failed to save subject.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmRenameSubject = async (oldSubject: string) => {
    const nextName = renameSubjectValue.trim();
    if (!nextName || nextName.toLowerCase() === oldSubject.toLowerCase()) {
      setRenamingSubject(null);
      return;
    }
    const targetClass = filterClass || units.find((u) => u.subject === oldSubject)?.classGrade || '';
    if (!targetClass) {
      showToast('error', 'Select a Class (e.g. P1–S6) first to rename a subject.');
      return;
    }

    setSaving(true);
    try {
      const res = await renameCurriculumSubjectInClass({
        classGrade: targetClass,
        oldSubject,
        newSubject: nextName,
        allUnits: units,
        currentTaxonomy: taxonomy,
        actorEmail: actorEmail || 'admin'
      });
      if (res.updatedUnits.length > 0) {
        const map = new Map(res.updatedUnits.map((u) => [u.id, u]));
        setUnits((prev) => sortCurriculumUnits(prev.map((u) => map.get(u.id) || u)));
      }
      setTaxonomy(res.taxonomy);
      if (filterSubject === oldSubject) setFilterSubject(nextName);
      setRenamingSubject(null);
      setRenameSubjectValue('');
      showToast(
        'success',
        `Renamed "${oldSubject}" to "${nextName}" in ${targetClass} (${res.updatedUnits.length} unit(s) updated).`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to rename subject.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDeleteSubject = async (subject: string, deleteUnits: boolean) => {
    const targetClass = filterClass;
    setSaving(true);
    try {
      const res = await deleteCurriculumSubjectInClass({
        classGrade: targetClass || '',
        subject,
        allUnits: units,
        currentTaxonomy: taxonomy,
        deleteUnits,
        actorEmail: actorEmail || 'admin'
      });
      if (res.deletedUnitIds.length > 0) {
        const delSet = new Set(res.deletedUnitIds);
        setUnits((prev) => prev.filter((u) => !delSet.has(u.id)));
      }
      setTaxonomy(res.taxonomy);
      if (filterSubject === subject) setFilterSubject('');
      setConfirmDeleteSubject(null);
      showToast(
        'success',
        deleteUnits
          ? `Deleted "${subject}" and ${res.deletedUnitIds.length} unit(s) in ${targetClass}.`
          : `Removed "${subject}" from saved subjects.`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to delete subject.');
    } finally {
      setSaving(false);
    }
  };

  // ==================== BULK IMPORT PANEL OPENERS ====================
  const openBulkMode = (mode: ImportModeTab, prefillUnit?: CurriculumUnit) => {
    setImportMode(mode);
    setShowImportPanel(true);
    setEditingUnit(null);
    if (mode === 'units') {
      if (filterClass) setBulkUnitClass(filterClass);
      if (filterSubject) setBulkUnitSubject(filterSubject);
      else if (filterClass) {
        const list = getSubjectsForClass(filterClass);
        if (list[0]) setBulkUnitSubject(list[0]);
      }
    }
    if (mode === 'lessons') {
      if (prefillUnit) {
        setBulkLessonClass(prefillUnit.classGrade);
        setBulkLessonSubject(prefillUnit.subject);
        setBulkLessonUnitId(prefillUnit.id);
        if (bulkLessonText.trim()) {
          setBulkLessonDrafts(parseBulkLessonsText(bulkLessonText, prefillUnit.lessons));
        }
      } else {
        if (filterClass) setBulkLessonClass(filterClass);
        if (filterSubject) setBulkLessonSubject(filterSubject);
      }
    }
  };

  // ==================== COPY & PASTE BULK UNIT HANDLERS ====================
  const handleBulkUnitTextChange = (value: string) => {
    setBulkUnitText(value);
    if (!value.trim()) {
      setBulkUnitDrafts([]);
      return;
    }
    setBulkUnitDrafts(parseBulkUnitsText(value, existingUnitsInBulkTarget));
  };

  const handleUpdateBulkUnitDraft = (
    draftId: string,
    field: 'unitNumber' | 'unitTitle',
    value: string
  ) => {
    setBulkUnitDrafts((prev) =>
      recheckBulkUnitDrafts(
        prev.map((d) => (d.draftId === draftId ? { ...d, [field]: value } : d)),
        existingUnitsInBulkTarget
      )
    );
  };

  const handleRemoveBulkUnitDraft = (draftId: string) => {
    setBulkUnitDrafts((prev) =>
      recheckBulkUnitDrafts(
        prev.filter((d) => d.draftId !== draftId),
        existingUnitsInBulkTarget
      )
    );
  };

  const handleAddEmptyBulkUnitDraft = () => {
    setBulkUnitDrafts((prev) =>
      recheckBulkUnitDrafts(
        [
          ...prev,
          {
            draftId: `udraft-manual-${Date.now()}-${prev.length}`,
            unitNumber: `Unit ${prev.length + 1}`,
            unitTitle: '',
            duplicateKind: 'none'
          }
        ],
        existingUnitsInBulkTarget
      )
    );
  };

  const handleClearBulkUnits = () => {
    setBulkUnitText('');
    setBulkUnitDrafts([]);
  };

  const handleSaveBulkUnits = async () => {
    if (!bulkUnitClass.trim() || !bulkUnitSubject.trim()) {
      showToast('error', 'Select both Class (P1–S6) and Subject before saving units.');
      return;
    }
    const validDrafts = bulkUnitDrafts.filter((d) => d.unitTitle.trim().length > 0);
    if (validDrafts.length === 0) {
      showToast('error', 'Paste at least one Unit line before saving.');
      return;
    }

    setSaving(true);
    try {
      const result = await commitBulkUnitImport({
        drafts: validDrafts,
        classGrade: bulkUnitClass.trim(),
        subject: bulkUnitSubject.trim(),
        academicYear: bulkUnitYear.trim(),
        term: bulkUnitTerm.trim(),
        existingUnits: units,
        duplicateMode: bulkUnitDuplicateMode,
        actorEmail: actorEmail || 'admin',
        currentTaxonomy: taxonomy
      });

      if (result.savedUnits.length > 0) {
        const savedMap = new Map(result.savedUnits.map((u) => [u.id, u]));
        setUnits((prev) =>
          sortCurriculumUnits([...prev.filter((u) => !savedMap.has(u.id)), ...result.savedUnits])
        );
      }
      setTaxonomy(result.taxonomy);
      setFilterClass(bulkUnitClass.trim());
      setFilterSubject(bulkUnitSubject.trim());
      setBulkUnitText('');
      setBulkUnitDrafts([]);
      showToast(
        'success',
        `Saved ${bulkUnitClass} • ${bulkUnitSubject}: ${result.createdCount} added, ${result.updatedCount} updated, ${result.skippedCount} skipped.`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to save units to Firestore. Verify admin permissions.');
    } finally {
      setSaving(false);
    }
  };

  // ==================== COPY & PASTE BULK LESSON HANDLERS ====================
  const handleBulkLessonTextChange = (value: string) => {
    setBulkLessonText(value);
    if (!value.trim()) {
      setBulkLessonDrafts([]);
      return;
    }
    setBulkLessonDrafts(parseBulkLessonsText(value, selectedBulkLessonUnit?.lessons || []));
  };

  const handleUpdateBulkLessonDraft = (
    draftId: string,
    field: 'lessonNumber' | 'lessonTitle',
    value: string
  ) => {
    setBulkLessonDrafts((prev) =>
      recheckBulkLessonDrafts(
        prev.map((d) =>
          d.draftId === draftId
            ? {
                ...d,
                [field]: value,
                entryType:
                  field === 'lessonTitle' && value.trim().toLowerCase() === 'end of unit assessment'
                    ? 'assessment'
                    : d.entryType
              }
            : d
        ),
        selectedBulkLessonUnit?.lessons || []
      )
    );
  };

  const handleMoveBulkLessonDraft = (idx: number, dir: 'up' | 'down') => {
    setBulkLessonDrafts((prev) => {
      const target = dir === 'up' ? idx - 1 : idx + 1;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const tmp = next[idx];
      next[idx] = next[target];
      next[target] = tmp;
      return recheckBulkLessonDrafts(next, selectedBulkLessonUnit?.lessons || []);
    });
  };

  const handleRemoveBulkLessonDraft = (draftId: string) => {
    setBulkLessonDrafts((prev) =>
      recheckBulkLessonDrafts(
        prev.filter((d) => d.draftId !== draftId),
        selectedBulkLessonUnit?.lessons || []
      )
    );
  };

  const handleAddEmptyBulkLessonDraft = () => {
    setBulkLessonDrafts((prev) =>
      recheckBulkLessonDrafts(
        [
          ...prev,
          {
            draftId: `ldraft-manual-${Date.now()}-${prev.length}`,
            lessonNumber: '',
            lessonTitle: '',
            entryType: 'lesson',
            duplicateKind: 'none'
          }
        ],
        selectedBulkLessonUnit?.lessons || []
      )
    );
  };

  const handleClearBulkLessons = () => {
    setBulkLessonText('');
    setBulkLessonDrafts([]);
  };

  const handleSaveBulkLessons = async () => {
    if (!selectedBulkLessonUnit) {
      showToast('error', 'Select a target Unit first so lessons are placed in the correct unit.');
      return;
    }
    const validDrafts = bulkLessonDrafts.filter((d) => d.lessonTitle.trim().length > 0);
    if (validDrafts.length === 0) {
      showToast('error', 'Paste at least one Lesson Title before saving.');
      return;
    }

    setSaving(true);
    try {
      const res = await commitBulkLessonsToUnit({
        targetUnit: selectedBulkLessonUnit,
        drafts: validDrafts,
        skipDuplicates: bulkLessonSkipDuplicates,
        actorEmail: actorEmail || 'admin'
      });
      if (res.addedCount > 0) {
        setUnits((prev) =>
          sortCurriculumUnits(prev.map((u) => (u.id === res.updatedUnit.id ? res.updatedUnit : u)))
        );
        setExpandedUnitIds((prev) => ({ ...prev, [res.updatedUnit.id]: true }));
        setFilterClass(res.updatedUnit.classGrade);
        setFilterSubject(res.updatedUnit.subject);
      }
      setBulkLessonText('');
      setBulkLessonDrafts([]);
      const label = `${selectedBulkLessonUnit.unitNumber ? `${selectedBulkLessonUnit.unitNumber}: ` : ''}${selectedBulkLessonUnit.unitTitle}`;
      showToast(
        'success',
        `Saved to "${label}": ${res.addedCount} lesson(s) added, ${res.skippedCount} skipped${res.truncatedCount > 0 ? `, ${res.truncatedCount} exceeded unit limit` : ''}.`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to save lessons to Firestore.');
    } finally {
      setSaving(false);
    }
  };

  // ==================== SINGLE UNIT EDITOR HANDLERS ====================
  const handleOpenNewUnit = () => {
    const cls = filterClass || 'P1';
    const subj = filterSubject || getSubjectsForClass(cls)[0] || '';
    const groupUnits = units.filter(
      (u) =>
        u.classGrade.toLowerCase() === cls.toLowerCase() &&
        subjectMatchesFilter(u.subject, subj)
    );
    setEditingUnit({
      id: makeCurriculumUnitId(`${cls}-${subj}`),
      educationLevel: inferEducationLevelFromGrade(cls) || 'Primary',
      classGrade: cls,
      subject: subj,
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
      educationLevel: unit.educationLevel || inferEducationLevelFromGrade(unit.classGrade) || 'Primary',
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
      lessonNumber:
        newEntryType === 'assessment'
          ? ''
          : (newLessonNumber.trim() || String(editingUnit.lessons.filter((l) => !isCurriculumAssessment(l)).length + 1)),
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
      !editingUnit.classGrade.trim() ||
      !editingUnit.subject.trim() ||
      !editingUnit.unitTitle.trim()
    ) {
      showToast('error', 'Class, Subject, and Unit Title are required.');
      return;
    }

    const silentLevel =
      editingUnit.educationLevel?.trim() || inferEducationLevelFromGrade(editingUnit.classGrade) || 'Primary';

    setSaving(true);
    try {
      const savedUnit = await saveCurriculumUnit(
        {
          id: editingUnit.id,
          educationLevel: silentLevel,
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
      if (bulkLessonUnitId === unitId) setBulkLessonUnitId('');
      showToast('success', `Deleted unit "${unitTitle}".`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to delete unit.');
    } finally {
      setSaving(false);
    }
  };

  const handleReorderUnit = async (unit: CurriculumUnit, direction: 'up' | 'down') => {
    const groupKey = (u: CurriculumUnit) =>
      [u.classGrade, u.subject, u.academicYear || '', u.term || '']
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
        {
          ...unit,
          educationLevel: unit.educationLevel || inferEducationLevelFromGrade(unit.classGrade) || 'Primary',
          lessons: reindexed
        },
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

  const handleStartEditSavedLesson = (unitId: string, lesson: CurriculumLesson) => {
    setEditingLessonKey(`${unitId}::${lesson.id}`);
    setEditLessonNumDraft(lesson.lessonNumber || '');
    setEditLessonTitleDraft(lesson.lessonTitle || '');
    setConfirmDeleteLessonKey(null);
  };

  const handleSaveInlineLesson = async (unit: CurriculumUnit, lessonId: string) => {
    if (!editLessonTitleDraft.trim()) {
      showToast('error', 'Lesson Title cannot be empty.');
      return;
    }
    setSaving(true);
    try {
      const saved = await updateCurriculumLessonInUnit(
        unit,
        lessonId,
        {
          lessonNumber: editLessonNumDraft,
          lessonTitle: editLessonTitleDraft
        },
        actorEmail || 'admin'
      );
      setUnits((prev) => sortCurriculumUnits(prev.map((u) => (u.id === saved.id ? saved : u))));
      setEditingLessonKey(null);
      showToast('success', 'Lesson updated.');
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to update lesson.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSavedLesson = async (unit: CurriculumUnit, lesson: CurriculumLesson) => {
    setSaving(true);
    try {
      const saved = await deleteCurriculumLessonFromUnit(unit, lesson.id, actorEmail || 'admin');
      setUnits((prev) => sortCurriculumUnits(prev.map((u) => (u.id === saved.id ? saved : u))));
      setConfirmDeleteLessonKey(null);
      showToast('success', `Deleted lesson "${lesson.lessonTitle}".`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to delete lesson.');
    } finally {
      setSaving(false);
    }
  };

  // ==================== CSV / JSON IMPORT / EXPORT ====================
  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setImportText(text);
    setImportMode('file');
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
        `Could not write P4 English to Firestore yet: ${err?.message || 'Permission denied.'}`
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
        `Could not write Ikinyarwanda P1 to Firestore yet: ${err?.message || 'Permission denied.'}`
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
        `Could not write Ikinyarwanda P2 to Firestore yet: ${err?.message || 'Permission denied.'}`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSyncP1SubjectBaselineToFirestore = async (
    label: string,
    summary: string,
    builder: (actor: string) => CurriculumUnit[]
  ) => {
    setSaving(true);
    try {
      const unitsToSync = builder(actorEmail || 'twizerefelix90@gmail.com');
      const result = await bulkImportCurriculumUnits(
        unitsToSync,
        taxonomy,
        actorEmail || 'twizerefelix90@gmail.com'
      );
      setTaxonomy(result.taxonomy);
      await loadCurriculum();
      showToast('success', `Synced ${label} (${summary}) to Firestore without duplicates.`);
    } catch (err: any) {
      showToast(
        'error',
        `Could not write ${label} to Firestore yet: ${err?.message || 'Permission denied.'}`
      );
    } finally {
      setSaving(false);
    }
  };

  // Counts for bulk import previews
  const bulkUnitDupCount = bulkUnitDrafts.filter((d) => d.duplicateKind !== 'none').length;
  const bulkLessonDupCount = bulkLessonDrafts.filter((d) => d.duplicateKind !== 'none').length;
  const bulkUnitSubjectChoices = getSubjectsForClass(bulkUnitClass);
  const bulkLessonSubjectChoices = getSubjectsForClass(bulkLessonClass);

  return (
    <div className="space-y-5" data-testid="admin-curriculum-manager">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                Curriculum Management System
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Class (P1–S6) → Subject → Unit → Title of the Lesson. Paste Units or Lessons in bulk to update immediately across Lesson Preparation.
              </p>
              <div className="flex flex-wrap gap-2.5 mt-2 text-xs font-semibold text-slate-600">
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800">{activeClassCount} / 12 Classes</span>
                <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800">{allSubjects.length} Subject(s)</span>
                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800">{units.length} Unit(s)</span>
                <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800">{totalLessonsCount} Lesson(s)</span>
                <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800">{totalAssessmentsCount} Assessment(s)</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openBulkMode('units')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm cursor-pointer"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>Bulk Add Units</span>
            </button>

            <button
              type="button"
              onClick={() => openBulkMode('lessons')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white shadow-sm cursor-pointer"
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span>Bulk Add Lessons</span>
            </button>

            <button
              type="button"
              onClick={handleOpenNewUnit}
              data-testid="curriculum-add-unit-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Unit</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (showImportPanel && importMode === 'file') {
                  setShowImportPanel(false);
                } else {
                  openBulkMode('file');
                }
              }}
              data-testid="curriculum-bulk-import-toggle"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>CSV / JSON</span>
            </button>

            {units.length > 0 && (
              <button
                type="button"
                onClick={handleExportCurrentJson}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Backup</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void loadCurriculum()}
              disabled={loading || saving}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Verified Baseline Sync Row */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide mr-1">
            Official Sync:
          </span>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSyncP4EnglishToFirestore()}
            data-testid="curriculum-sync-p4-english-btn"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3 h-3" />
            <span>Sync P4 English (10 Units)</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSyncIkinyarwandaP1ToFirestore()}
            data-testid="curriculum-sync-ikinyarwanda-p1-btn"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-300 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3 h-3" />
            <span>Sync Ikinyarwanda P1 (9 Units)</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSyncIkinyarwandaP2ToFirestore()}
            data-testid="curriculum-sync-ikinyarwanda-p2-btn"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-300 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3 h-3" />
            <span>Sync Ikinyarwanda P2 (8 Units)</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() =>
              void handleSyncP1SubjectBaselineToFirestore(
                'Mathematics P1',
                '11 Units, 110 Lessons, 11 Assessments',
                buildMathematicsP1CurriculumUnits
              )
            }
            data-testid="curriculum-sync-math-p1-btn"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3 h-3" />
            <span>Sync Math P1 (11 Units)</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() =>
              void handleSyncP1SubjectBaselineToFirestore(
                'Social & Religious Studies P1',
                '14 Units, 47 Lessons/Remediation, 14 Assessments',
                buildSocialStudiesP1CurriculumUnits
              )
            }
            data-testid="curriculum-sync-srs-p1-btn"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-300 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3 h-3" />
            <span>Sync Social Studies P1 (14 Units)</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() =>
              void handleSyncP1SubjectBaselineToFirestore(
                'SET P1',
                '6 Units, 31 Lessons/Exercises, 6 Assessments',
                buildSetP1CurriculumUnits
              )
            }
            data-testid="curriculum-sync-set-p1-btn"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-purple-50 hover:bg-purple-100 text-purple-900 border border-purple-300 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3 h-3" />
            <span>Sync SET P1 (6 Units)</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() =>
              void handleSyncP1SubjectBaselineToFirestore(
                'French P1',
                '6 Units, 30 Lessons, 6 Assessments',
                buildFrenchP1CurriculumUnits
              )
            }
            data-testid="curriculum-sync-french-p1-btn"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-900 border border-rose-300 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3 h-3" />
            <span>Sync French P1 (6 Units)</span>
          </button>
        </div>
      </div>

      {/* Baseline Notice */}
      {dataSource === 'baseline' && (
        <div
          className="p-3.5 rounded-xl border border-amber-300 bg-amber-50 text-xs text-amber-900"
          data-testid="curriculum-baseline-notice"
        >
          Showing verified REB baselines: <strong>P4 → English</strong> (10 Units, 43 Lessons, 10 Assessments),{' '}
          <strong>P1 → Ikinyarwanda</strong> (9 Units, 30 Lessons),{' '}
          <strong>P2 → Ikinyarwanda</strong> (REB 2023: 8 Units, 46 Lessons, 8 Assessments),{' '}
          <strong>P1 → Mathematics</strong> (11 Units, 110 Lessons, 11 Assessments),{' '}
          <strong>P1 → Social and Religious Studies</strong> (14 Units, 47 Lessons/Remediation, 14 Assessments),{' '}
          <strong>P1 → SET</strong> (6 Units, 31 Lessons/Exercises, 6 Assessments), and{' '}
          <strong>P1 → French</strong> (6 Units, 30 Lessons, 6 Assessments).
          {firestoreNotice
            ? ' Live Firestore persistence requires active admin sign-in and deployed rules.'
            : ' Click the Sync buttons above to save these records into Firestore.'}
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

      {/* ==================== COPY & PASTE IMPORT WORKSPACE ==================== */}
      {showImportPanel && (
        <div className="bg-white rounded-2xl border-2 border-indigo-300 shadow-md overflow-hidden">
          <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setImportMode('units')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
                  importMode === 'units'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
                }`}
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>Bulk Add Units (Copy &amp; Paste)</span>
              </button>
              <button
                type="button"
                onClick={() => setImportMode('lessons')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
                  importMode === 'lessons'
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
                }`}
              >
                <ListChecks className="w-3.5 h-3.5" />
                <span>Bulk Add Lessons (Copy &amp; Paste)</span>
              </button>
              <button
                type="button"
                onClick={() => setImportMode('file')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
                  importMode === 'file'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>CSV / JSON</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowImportPanel(false)}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
              title="Close import panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* TAB 1: BULK ADD UNITS */}
          {importMode === 'units' && (
            <div className="p-4 sm:p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    1. Class <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={bulkUnitClass}
                    onChange={(e) => {
                      const nextCls = e.target.value;
                      setBulkUnitClass(nextCls);
                      const validSubjects = getSubjectsForClass(nextCls);
                      if (validSubjects.length > 0 && !validSubjects.includes(bulkUnitSubject)) {
                        setBulkUnitSubject(validSubjects[0]);
                      }
                    }}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-900"
                  >
                    {allClasses.map((cl) => (
                      <option key={cl} value={cl}>{cl}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    2. Subject <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    list="bulk-unit-subjects"
                    value={bulkUnitSubject}
                    onChange={(e) => setBulkUnitSubject(e.target.value)}
                    placeholder="Select or type Subject"
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-900"
                  />
                  <datalist id="bulk-unit-subjects">
                    {bulkUnitSubjectChoices.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Academic Year (Optional)</label>
                  <input
                    type="text"
                    value={bulkUnitYear}
                    onChange={(e) => setBulkUnitYear(e.target.value)}
                    placeholder="e.g. 2026-2027"
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Term (Optional)</label>
                  <select
                    value={bulkUnitTerm}
                    onChange={(e) => setBulkUnitTerm(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900"
                  >
                    <option value="">Any / Not Specified</option>
                    {allTerms.map((tm) => (
                      <option key={tm} value={tm}>{tm}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label className="text-xs font-bold text-slate-700">
                    3. Paste Unit Lines (one Unit per line — auto-extracts Unit No. &amp; Title)
                  </label>
                  <span className="text-[11px] font-semibold text-slate-500">
                    Target: <strong className="text-indigo-700">{bulkUnitClass}</strong> •{' '}
                    <strong className="text-indigo-700">{bulkUnitSubject || '—'}</strong> ({existingUnitsInBulkTarget.length} existing)
                  </span>
                </div>
                <textarea
                  rows={6}
                  value={bulkUnitText}
                  onChange={(e) => handleBulkUnitTextChange(e.target.value)}
                  placeholder={`UNIT 1: Numbers from 1 to 5\nUNIT 2: Numbers from 1 to 9\nUNIT 3: Addition of numbers whose sum does not exceed 9\n(or: Umutwe wa 1: Umuco, 1. Geometry, or plain Unit titles)`}
                  className="w-full p-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-xs sm:text-sm font-mono text-slate-900 bg-slate-50"
                />
              </div>

              {/* Duplicate Handling Mode */}
              <div className="flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
                <span className="text-xs font-bold text-slate-700 mr-1">If a unit already exists:</span>
                {([
                  { id: 'skip', label: 'Skip Existing' },
                  { id: 'update', label: 'Update Existing' },
                  { id: 'add_new', label: 'Add as New Unit' }
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBulkUnitDuplicateMode(opt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border ${
                      bulkUnitDuplicateMode === opt.id
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Editable Preview */}
              {bulkUnitDrafts.length > 0 && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-900">
                      Preview: {bulkUnitDrafts.length} unit(s)
                      {bulkUnitDupCount > 0 && (
                        <span className="ml-2 px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                          {bulkUnitDupCount} match existing / duplicate
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleAddEmptyBulkUnitDraft}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Row</span>
                    </button>
                  </div>

                  <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                    {bulkUnitDrafts.map((draft, idx) => {
                      const isDup = draft.duplicateKind !== 'none';
                      const dupLabel =
                        draft.duplicateKind === 'same_number_and_title'
                          ? 'Exists'
                          : draft.duplicateKind === 'same_title'
                            ? 'Same Title'
                            : draft.duplicateKind === 'same_number'
                              ? 'Same No.'
                              : draft.duplicateKind === 'in_batch'
                                ? 'Duplicate'
                                : 'New';
                      return (
                        <div
                          key={draft.draftId}
                          className={`flex flex-col sm:flex-row sm:items-center gap-2 p-2 rounded-lg border ${
                            isDup ? 'bg-amber-50 border-amber-300' : 'bg-white border-slate-200'
                          }`}
                        >
                          <span className="text-[11px] font-bold text-slate-500 sm:w-7 shrink-0">
                            {idx + 1}.
                          </span>
                          <input
                            type="text"
                            value={draft.unitNumber}
                            onChange={(e) => handleUpdateBulkUnitDraft(draft.draftId, 'unitNumber', e.target.value)}
                            placeholder="Unit No."
                            className="sm:w-28 px-2 py-1.5 rounded border border-slate-300 text-xs font-semibold text-slate-900 bg-white"
                          />
                          <input
                            type="text"
                            value={draft.unitTitle}
                            onChange={(e) => handleUpdateBulkUnitDraft(draft.draftId, 'unitTitle', e.target.value)}
                            placeholder="Unit Title"
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded border border-slate-300 text-xs font-medium text-slate-900 bg-white"
                          />
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase shrink-0 ${
                              isDup ? 'bg-amber-200 text-amber-950' : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {dupLabel}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveBulkUnitDraft(draft.draftId)}
                            className="p-1.5 rounded text-red-600 hover:bg-red-50 cursor-pointer shrink-0 self-end sm:self-center"
                            title="Remove row"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={handleClearBulkUnits}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Clear All</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleClearBulkUnits();
                      setShowImportPanel(false);
                    }}
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={saving || bulkUnitDrafts.length === 0 || !bulkUnitClass || !bulkUnitSubject.trim()}
                    onClick={() => void handleSaveBulkUnits()}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    <span>Save Once ({bulkUnitDrafts.length} Unit(s))</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: BULK ADD LESSONS */}
          {importMode === 'lessons' && (
            <div className="p-4 sm:p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">1. Filter Class</label>
                  <select
                    value={bulkLessonClass}
                    onChange={(e) => {
                      setBulkLessonClass(e.target.value);
                      setBulkLessonSubject('');
                      setBulkLessonUnitId('');
                    }}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900"
                  >
                    <option value="">All Classes</option>
                    {allClasses.map((cl) => (
                      <option key={cl} value={cl}>{cl}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">2. Filter Subject</label>
                  <select
                    value={bulkLessonSubject}
                    onChange={(e) => {
                      setBulkLessonSubject(e.target.value);
                      setBulkLessonUnitId('');
                    }}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900"
                  >
                    <option value="">All Subjects</option>
                    {bulkLessonSubjectChoices.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    3. Target Unit <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={bulkLessonUnitId}
                    onChange={(e) => setBulkLessonUnitId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-teal-400 bg-white text-xs sm:text-sm font-semibold text-slate-900"
                  >
                    <option value="">Select target Unit...</option>
                    {bulkLessonUnitOptions.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.classGrade} • {u.subject} — {u.unitNumber ? `${u.unitNumber}: ` : ''}{u.unitTitle} ({u.lessons.length})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Clear Confirmation Banner for Selected Target Unit */}
              {selectedBulkLessonUnit ? (
                <div className="p-3 rounded-xl bg-teal-50 border border-teal-300 text-xs text-teal-950 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold uppercase tracking-wide text-teal-700 mr-2">Target Unit:</span>
                    <strong>{selectedBulkLessonUnit.classGrade}</strong> •{' '}
                    <strong>{selectedBulkLessonUnit.subject}</strong> •{' '}
                    <strong>
                      {selectedBulkLessonUnit.unitNumber ? `${selectedBulkLessonUnit.unitNumber}: ` : ''}
                      {selectedBulkLessonUnit.unitTitle}
                    </strong>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-white border border-teal-200 font-bold text-teal-800">
                    Currently {selectedBulkLessonUnit.lessons.length} / {CURRICULUM_LIMITS.maxLessonsPerUnit} entries
                  </span>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  Choose a specific <strong>Target Unit</strong> above so lessons are never added to the wrong unit.
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  4. Paste Lesson Titles (one Lesson per line — optional numbering like &quot;1. &quot; or &quot;1.1 &quot; supported)
                </label>
                <textarea
                  rows={7}
                  value={bulkLessonText}
                  onChange={(e) => handleBulkLessonTextChange(e.target.value)}
                  placeholder={`Counting 1 to 2 objects\nReading and writing the number 1\nReading and writing the numbers 1 and 2\nCounting 1 to 3 objects\nEnd of unit assessment`}
                  className="w-full p-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500 text-xs sm:text-sm font-mono text-slate-900 bg-slate-50"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={bulkLessonSkipDuplicates}
                  onChange={(e) => setBulkLessonSkipDuplicates(e.target.checked)}
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <span>Skip duplicate lessons that already exist inside this Unit or repeat in this paste</span>
              </label>

              {/* Editable Preview */}
              {bulkLessonDrafts.length > 0 && (
                <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-900">
                      Preview: {bulkLessonDrafts.length} lesson(s)
                      {bulkLessonDupCount > 0 && (
                        <span className="ml-2 px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                          {bulkLessonDupCount} duplicate(s) detected
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleAddEmptyBulkLessonDraft}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Lesson Row</span>
                    </button>
                  </div>

                  <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
                    {bulkLessonDrafts.map((draft, idx) => {
                      const isDup = draft.duplicateKind !== 'none';
                      const isAssess = draft.entryType === 'assessment';
                      return (
                        <div
                          key={draft.draftId}
                          className={`flex flex-col sm:flex-row sm:items-center gap-2 p-2 rounded-lg border ${
                            isDup
                              ? 'bg-amber-50 border-amber-300'
                              : isAssess
                                ? 'bg-amber-50/60 border-amber-200'
                                : 'bg-white border-slate-200'
                          }`}
                        >
                          <span className="text-[11px] font-bold text-slate-500 sm:w-7 shrink-0">
                            {idx + 1}.
                          </span>
                          {isAssess ? (
                            <span className="sm:w-20 px-2 py-1 rounded bg-amber-200 text-amber-950 text-[10px] font-bold text-center uppercase shrink-0">
                              Assess.
                            </span>
                          ) : (
                            <input
                              type="text"
                              value={draft.lessonNumber}
                              onChange={(e) => handleUpdateBulkLessonDraft(draft.draftId, 'lessonNumber', e.target.value)}
                              placeholder="Auto"
                              className="sm:w-20 px-2 py-1 rounded border border-slate-300 text-xs text-slate-800 bg-white"
                            />
                          )}
                          <input
                            type="text"
                            value={draft.lessonTitle}
                            onChange={(e) => handleUpdateBulkLessonDraft(draft.draftId, 'lessonTitle', e.target.value)}
                            className="flex-1 min-w-0 px-2.5 py-1 rounded border border-slate-300 text-xs font-medium text-slate-900 bg-white"
                          />
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase shrink-0 ${
                              isDup ? 'bg-amber-200 text-amber-950' : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {draft.duplicateKind === 'in_unit'
                              ? 'In Unit'
                              : draft.duplicateKind === 'in_batch'
                                ? 'Duplicate'
                                : 'New'}
                          </span>
                          <div className="flex items-center gap-0.5 shrink-0 self-end sm:self-center">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveBulkLessonDraft(idx, 'up')}
                              className="p-1 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                              title="Move up"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === bulkLessonDrafts.length - 1}
                              onClick={() => handleMoveBulkLessonDraft(idx, 'down')}
                              className="p-1 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                              title="Move down"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveBulkLessonDraft(draft.draftId)}
                              className="p-1 rounded text-red-600 hover:bg-red-50 cursor-pointer"
                              title="Remove row"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={handleClearBulkLessons}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Clear All</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleClearBulkLessons();
                      setShowImportPanel(false);
                    }}
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={saving || !selectedBulkLessonUnit || bulkLessonDrafts.length === 0}
                    onClick={() => void handleSaveBulkLessons()}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white shadow-sm disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    <span>Save Once ({bulkLessonDrafts.length} Lesson(s))</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: EXISTING CSV / JSON IMPORT */}
          {importMode === 'file' && (
            <div className="p-4 sm:p-5 space-y-4">
              <p className="text-xs text-slate-600">
                Upload a verified CSV or JSON backup file, or paste it below.
              </p>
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
        </div>
      )}

      {/* ==================== A. CLASS MANAGEMENT (P1–P6, S1–S6) ==================== */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-emerald-600" />
            <span className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wide">
              1. Select Class (P1–P6 &amp; S1–S6)
            </span>
          </div>
          {filterClass && (
            <button
              type="button"
              onClick={() => {
                setFilterClass('');
                setFilterSubject('');
              }}
              className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              Show All Classes
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              setFilterClass('');
              setFilterSubject('');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
              filterClass === ''
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            All ({units.length})
          </button>
          {ALL_RWANDA_GRADES.map((grade) => {
            const count = unitCountsByClass.get(grade) || 0;
            const active = filterClass.toUpperCase() === grade;
            return (
              <button
                key={grade}
                type="button"
                onClick={() => {
                  setFilterClass(grade);
                  setFilterSubject('');
                  setBulkUnitClass(grade);
                  setBulkLessonClass(grade);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                    : count > 0
                      ? 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span>{grade}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                    active ? 'bg-white/25 text-white' : count > 0 ? 'bg-emerald-200/70 text-emerald-950' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ==================== B. SUBJECT MANAGEMENT (PER CLASS) ==================== */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => setShowSubjectPanel((prev) => !prev)}
          className="w-full px-4 sm:px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-left cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-emerald-600" />
            <span className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wide">
              2. Subjects {filterClass ? `in ${filterClass}` : '(All Classes)'}
            </span>
            <span className="text-[11px] font-semibold text-slate-500">
              ({selectedClassSubjects.length})
            </span>
          </div>
          {showSubjectPanel ? (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-500" />
          )}
        </button>

        {showSubjectPanel && (
          <div className="p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newSubjectInput}
                onChange={(e) => setNewSubjectInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddSubject();
                  }
                }}
                placeholder={`Add a new Subject${filterClass ? ` for ${filterClass}` : ''} (e.g. Computer Literacy)...`}
                className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="button"
                disabled={saving || !newSubjectInput.trim()}
                onClick={() => void handleAddSubject()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-40 cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Add Subject</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-1">
              {selectedClassSubjects.map((subj) => {
                const matchingUnits = units.filter(
                  (u) =>
                    (!filterClass || u.classGrade.toLowerCase() === filterClass.toLowerCase()) &&
                    subjectMatchesFilter(u.subject, subj)
                );
                const lessonSum = matchingUnits.reduce(
                  (acc, u) => acc + u.lessons.filter((l) => !isCurriculumAssessment(l)).length,
                  0
                );
                const isSelected = filterSubject && subjectMatchesFilter(subj, filterSubject);
                const isRenaming = renamingSubject === subj;
                const isConfirmDel = confirmDeleteSubject === subj;

                return (
                  <div
                    key={subj}
                    className={`rounded-lg border p-2.5 flex flex-col gap-2 transition ${
                      isSelected ? 'bg-teal-50 border-teal-400' : 'bg-slate-50/70 border-slate-200'
                    }`}
                  >
                    {isRenaming ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={renameSubjectValue}
                          onChange={(e) => setRenameSubjectValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void handleConfirmRenameSubject(subj);
                            if (e.key === 'Escape') setRenamingSubject(null);
                          }}
                          className="flex-1 min-w-0 px-2 py-1 rounded border border-emerald-400 bg-white text-xs text-slate-900"
                          autoFocus
                        />
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleConfirmRenameSubject(subj)}
                          className="p-1.5 rounded bg-emerald-600 text-white cursor-pointer"
                          title="Save rename"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingSubject(null)}
                          className="p-1.5 rounded bg-slate-200 text-slate-700 cursor-pointer"
                          title="Cancel"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const next = isSelected ? '' : subj;
                            setFilterSubject(next);
                            if (next) {
                              setBulkUnitSubject(next);
                              setBulkLessonSubject(next);
                            }
                          }}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <p className="text-xs font-bold text-slate-900 truncate">{subj}</p>
                          <p className="text-[10px] text-slate-500">
                            {matchingUnits.length} unit(s) • {lessonSum} lesson(s)
                          </p>
                        </button>
                        <div className="flex items-center gap-0.5 shrink-0">
                          {filterClass && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => {
                                setRenamingSubject(subj);
                                setRenameSubjectValue(subj);
                                setConfirmDeleteSubject(null);
                              }}
                              className="p-1 rounded text-slate-500 hover:text-emerald-700 hover:bg-white cursor-pointer"
                              title={`Rename ${subj} in ${filterClass}`}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => {
                              setConfirmDeleteSubject(isConfirmDel ? null : subj);
                              setRenamingSubject(null);
                            }}
                            className="p-1 rounded text-slate-500 hover:text-red-600 hover:bg-white cursor-pointer"
                            title={`Delete ${subj}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {isConfirmDel && (
                      <div className="p-2 rounded bg-red-50 border border-red-200 text-[11px] space-y-1.5">
                        <p className="text-red-900 font-semibold">
                          {matchingUnits.length > 0 && filterClass
                            ? `Delete "${subj}" and its ${matchingUnits.length} unit(s) in ${filterClass}?`
                            : `Remove "${subj}" from saved subjects?`}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() =>
                              void handleConfirmDeleteSubject(subj, Boolean(filterClass && matchingUnits.length > 0))
                            }
                            className="px-2 py-1 rounded bg-red-600 text-white font-bold cursor-pointer"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSubject(null)}
                            className="px-2 py-1 rounded bg-white border border-slate-300 text-slate-700 cursor-pointer"
                          >
                            Cancel
                          </button>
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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Class <span className="text-red-500">*</span>
              </label>
              <select
                required
                value={editingUnit.classGrade}
                onChange={(e) => {
                  const nextGrade = e.target.value;
                  setEditingUnit((prev) =>
                    prev
                      ? {
                          ...prev,
                          classGrade: nextGrade,
                          educationLevel: inferEducationLevelFromGrade(nextGrade) || prev.educationLevel || 'Primary'
                        }
                      : prev
                  );
                }}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="">Select Class</option>
                {allClasses.map((cl) => (
                  <option key={cl} value={cl}>{cl}</option>
                ))}
              </select>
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
                {getSubjectsForClass(editingUnit.classGrade).map((s) => (
                  <option key={s} value={s} />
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
                placeholder="Optional key unit competence (auto-fills in Lesson Preparation if entered)"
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
                placeholder={newEntryType === 'assessment' ? 'End of unit assessment' : 'Enter Lesson Title'}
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
                No lessons added yet. Add lessons above or save this Unit first and use &quot;Bulk Add Lessons&quot;.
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

      {/* Search & Filter Bar */}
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <select
            value={filterClass}
            onChange={(e) => {
              setFilterClass(e.target.value);
              setFilterSubject('');
            }}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
          >
            <option value="">All Classes (P1–S6)</option>
            {allClasses.map((cl) => (
              <option key={cl} value={cl}>{cl}</option>
            ))}
          </select>

          <select
            value={filterSubject}
            onChange={(e) => setFilterSubject(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
          >
            <option value="">All Subjects</option>
            {selectedClassSubjects.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
          >
            <option value="">All Academic Years</option>
            {allYears.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>

          <select
            value={filterTerm}
            onChange={(e) => setFilterTerm(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
          >
            <option value="">All Terms</option>
            {allTerms.map((tm) => (
              <option key={tm} value={tm}>{tm}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Curriculum Units & Lessons List */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <Loader2 className="w-6 h-6 text-emerald-600 animate-spin mx-auto" />
          <p className="text-xs font-semibold text-slate-600">Loading curriculum records...</p>
        </div>
      ) : filteredUnits.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-3">
          <BookOpen className="w-10 h-10 text-slate-400 mx-auto" />
          <h3 className="text-sm font-bold text-slate-800">
            {units.length === 0 ? 'No curriculum units added yet' : 'No units match the current filter'}
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {units.length === 0
              ? 'Use "Bulk Add Units" to paste all Units for a class & subject at once.'
              : 'Try clearing your search or choose another Class / Subject.'}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => openBulkMode('units')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer"
            >
              <ClipboardPaste className="w-4 h-4" />
              <span>Bulk Add Units</span>
            </button>
            <button
              type="button"
              onClick={handleOpenNewUnit}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Single Unit</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredUnits.map((unit) => {
            const isExpanded = Boolean(expandedUnitIds[unit.id]);
            const sortedLessons = sortCurriculumLessons(unit.lessons);
            const sameGroup = sortCurriculumUnits(
              units.filter(
                (u) =>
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
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-bold">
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
                        {unit.keyUnitCompetence ? ` • ${unit.keyUnitCompetence.slice(0, 90)}${unit.keyUnitCompetence.length > 90 ? '...' : ''}` : ''}
                      </p>
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center gap-1 shrink-0 self-end sm:self-start">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => openBulkMode('lessons', unit)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 cursor-pointer mr-1"
                      title="Paste multiple lessons directly into this unit"
                    >
                      <ListChecks className="w-3.5 h-3.5" />
                      <span>+ Bulk Lessons</span>
                    </button>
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
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-lg border border-dashed border-slate-300 p-3">
                        <p className="text-xs text-slate-500 italic">No lessons assigned to this unit yet.</p>
                        <button
                          type="button"
                          onClick={() => openBulkMode('lessons', unit)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer"
                        >
                          <ClipboardPaste className="w-3.5 h-3.5" />
                          <span>Paste Lessons Here</span>
                        </button>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200 bg-white rounded-lg border border-slate-200 overflow-hidden">
                        {sortedLessons.map((lesson, lIdx) => {
                          const isAssess = isCurriculumAssessment(lesson);
                          const rowKey = `${unit.id}::${lesson.id}`;
                          const isEditingThis = editingLessonKey === rowKey;
                          const isConfirmDelThis = confirmDeleteLessonKey === rowKey;

                          return (
                            <div
                              key={lesson.id}
                              className={`px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                                isAssess ? 'bg-amber-50/70' : ''
                              }`}
                            >
                              {isEditingThis ? (
                                <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-1.5 min-w-0">
                                  {!isAssess && (
                                    <input
                                      type="text"
                                      value={editLessonNumDraft}
                                      onChange={(e) => setEditLessonNumDraft(e.target.value)}
                                      placeholder="No."
                                      className="sm:w-20 px-2 py-1 rounded border border-emerald-400 bg-white text-xs text-slate-900"
                                    />
                                  )}
                                  <input
                                    type="text"
                                    value={editLessonTitleDraft}
                                    onChange={(e) => setEditLessonTitleDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') void handleSaveInlineLesson(unit, lesson.id);
                                      if (e.key === 'Escape') setEditingLessonKey(null);
                                    }}
                                    className="flex-1 min-w-0 px-2.5 py-1 rounded border border-emerald-400 bg-white text-xs font-medium text-slate-900"
                                    autoFocus
                                  />
                                  <div className="flex items-center gap-1 justify-end shrink-0">
                                    <button
                                      type="button"
                                      disabled={saving}
                                      onClick={() => void handleSaveInlineLesson(unit, lesson.id)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                                    >
                                      <Check className="w-3 h-3" />
                                      <span>Save</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingLessonKey(null)}
                                      className="px-2 py-1 rounded bg-slate-100 text-slate-700 cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <>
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
                                  <div className="flex items-center gap-0.5 shrink-0 self-end sm:self-center">
                                    <button
                                      type="button"
                                      disabled={saving || lIdx === 0}
                                      onClick={() => void handleReorderSavedLesson(unit, lIdx, 'up')}
                                      className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                                      title="Move lesson up"
                                    >
                                      <ArrowUp className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={saving || lIdx === sortedLessons.length - 1}
                                      onClick={() => void handleReorderSavedLesson(unit, lIdx, 'down')}
                                      className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                                      title="Move lesson down"
                                    >
                                      <ArrowDown className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={saving}
                                      onClick={() => handleStartEditSavedLesson(unit.id, lesson)}
                                      className="p-1 rounded text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                                      title="Edit lesson"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    {isConfirmDelThis ? (
                                      <div className="flex items-center gap-1 bg-red-50 border border-red-200 rounded px-1.5 py-0.5 ml-1">
                                        <button
                                          type="button"
                                          disabled={saving}
                                          onClick={() => void handleDeleteSavedLesson(unit, lesson)}
                                          className="text-[10px] font-bold text-red-700 hover:underline cursor-pointer"
                                        >
                                          Delete
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteLessonKey(null)}
                                          className="text-[10px] text-slate-600 hover:underline cursor-pointer"
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={saving}
                                        onClick={() => {
                                          setConfirmDeleteLessonKey(rowKey);
                                          setEditingLessonKey(null);
                                        }}
                                        className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                        title="Delete lesson"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </>
                              )}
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
