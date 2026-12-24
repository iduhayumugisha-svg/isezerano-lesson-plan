import React, { useState, useEffect, useMemo, useRef, useLayoutEffect } from 'react';
import {
  LessonPlan,
  LessonStage,
  AppSettings,
  CurriculumTaxonomy,
  CurriculumUnit,
  RWANDA_TERMS,
  getAppSettings,
  generateCbcLessonPlanOutline,
  createEmptyCurriculumTaxonomy,
  fetchCurriculumTaxonomy,
  fetchCurriculumUnits,
  isCurriculumAssessment,
  sortCurriculumLessons,
  sortCurriculumUnits
} from '../services/lessonPlanStorageService';
import {
  Save,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Printer,
  CheckCircle2,
  AlertCircle,
  Clock,
  BookOpen,
  Users,
  Sparkles,
  Search,
  ChevronDown,
  ChevronRight,
  Library
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

interface CreateLessonPlanViewProps {
  initialPlan?: LessonPlan | null;
  onSavePlan: (plan: LessonPlan) => Promise<{ success: boolean; error?: string }>;
  onPrintPreview: (plan: LessonPlan) => void;
  onCancelOrNew: () => void;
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
  onCancelOrNew
}) => {
  const { t, language } = useLanguage();

  const [plan, setPlan] = useState<LessonPlan>(() => {
    if (initialPlan) return { ...initialPlan };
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
      duration: '',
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
      stages: [],
      teacherSelfEvaluation: '',
      status: 'draft'
    };
  });

  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [appSettings, setAppSettings] = useState<AppSettings | null>(null);
  const [lastRemovedStage, setLastRemovedStage] = useState<{ stage: LessonStage; index: number } | null>(null);
  const [confirmDeleteStageId, setConfirmDeleteStageId] = useState<string | null>(null);

  // Admin-managed Curriculum state (read-only for teachers & public visitors)
  const [curriculumTaxonomy, setCurriculumTaxonomy] = useState<CurriculumTaxonomy>(() =>
    createEmptyCurriculumTaxonomy()
  );
  const [curriculumUnits, setCurriculumUnits] = useState<CurriculumUnit[]>([]);
  const [curriculumLoading, setCurriculumLoading] = useState(true);
  const [curriculumOpen, setCurriculumOpen] = useState(true);
  const [browseAllOpen, setBrowseAllOpen] = useState(false);
  const [curriculumSearch, setCurriculumSearch] = useState('');

  // Cascading Curriculum selection state
  const [selLevel, setSelLevel] = useState(initialPlan?.educationLevel || '');
  const [selClass, setSelClass] = useState(initialPlan?.classGrade || '');
  const [selSubject, setSelSubject] = useState(initialPlan?.subject || '');
  const [selYear, setSelYear] = useState(initialPlan?.academicYear || '');
  const [selTerm, setSelTerm] = useState(initialPlan?.term || '');
  const [selUnitId, setSelUnitId] = useState('');
  const [selLessonId, setSelLessonId] = useState('');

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
    Promise.all([fetchCurriculumTaxonomy(), fetchCurriculumUnits()])
      .then(([tax, units]) => {
        if (!active) return;
        setCurriculumTaxonomy(tax);
        setCurriculumUnits(sortCurriculumUnits(units));
      })
      .finally(() => {
        if (active) setCurriculumLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Derive available cascading options from admin curriculum records
  const levelOptions = useMemo(
    () =>
      Array.from(
        new Set([
          ...curriculumTaxonomy.levels,
          ...curriculumUnits.map((u) => u.educationLevel)
        ].filter(Boolean))
      ).sort(),
    [curriculumTaxonomy.levels, curriculumUnits]
  );

  const classOptions = useMemo(() => {
    const filteredUnits = selLevel
      ? curriculumUnits.filter((u) => u.educationLevel === selLevel)
      : curriculumUnits;
    const fromUnits = filteredUnits.map((u) => u.classGrade);
    const fromTax = selLevel && fromUnits.length > 0 ? [] : curriculumTaxonomy.classes;
    return Array.from(new Set([...fromUnits, ...fromTax].filter(Boolean))).sort();
  }, [curriculumTaxonomy.classes, curriculumUnits, selLevel]);

  const subjectOptions = useMemo(() => {
    const filteredUnits = curriculumUnits.filter(
      (u) => (!selLevel || u.educationLevel === selLevel) && (!selClass || u.classGrade === selClass)
    );
    const fromUnits = filteredUnits.map((u) => u.subject);
    const fromTax = (selLevel || selClass) && fromUnits.length > 0 ? [] : curriculumTaxonomy.subjects;
    return Array.from(new Set([...fromUnits, ...fromTax].filter(Boolean))).sort();
  }, [curriculumTaxonomy.subjects, curriculumUnits, selLevel, selClass]);

  const yearOptions = useMemo(() => {
    const filteredUnits = curriculumUnits.filter(
      (u) =>
        (!selLevel || u.educationLevel === selLevel) &&
        (!selClass || u.classGrade === selClass) &&
        (!selSubject || u.subject === selSubject)
    );
    return Array.from(
      new Set([...filteredUnits.map((u) => u.academicYear), ...curriculumTaxonomy.academicYears].filter(Boolean))
    ).sort();
  }, [curriculumTaxonomy.academicYears, curriculumUnits, selLevel, selClass, selSubject]);

  const termOptions = useMemo(() => {
    const filteredUnits = curriculumUnits.filter(
      (u) =>
        (!selLevel || u.educationLevel === selLevel) &&
        (!selClass || u.classGrade === selClass) &&
        (!selSubject || u.subject === selSubject) &&
        (!selYear || u.academicYear === selYear)
    );
    return Array.from(
      new Set([...filteredUnits.map((u) => u.term), ...curriculumTaxonomy.terms, ...RWANDA_TERMS].filter(Boolean))
    );
  }, [curriculumTaxonomy.terms, curriculumUnits, selLevel, selClass, selSubject, selYear]);

  const availableUnits = useMemo(
    () =>
      sortCurriculumUnits(
        curriculumUnits.filter((u) => {
          if (selLevel && u.educationLevel !== selLevel) return false;
          if (selClass && u.classGrade !== selClass) return false;
          if (selSubject && u.subject !== selSubject) return false;
          if (selYear && u.academicYear && u.academicYear !== selYear) return false;
          if (selTerm && u.term && u.term !== selTerm) return false;
          return true;
        })
      ),
    [curriculumUnits, selLevel, selClass, selSubject, selYear, selTerm]
  );

  const selectedUnit = useMemo(
    () => availableUnits.find((u) => u.id === selUnitId) || curriculumUnits.find((u) => u.id === selUnitId) || null,
    [availableUnits, curriculumUnits, selUnitId]
  );

  const availableLessons = useMemo(
    () => (selectedUnit ? sortCurriculumLessons(selectedUnit.lessons) : []),
    [selectedUnit]
  );

  const browsableUnits = useMemo(() => {
    const q = curriculumSearch.trim().toLowerCase();
    return sortCurriculumUnits(
      curriculumUnits.filter((u) => {
        if (!q) return true;
        const unitMatch =
          u.unitTitle.toLowerCase().includes(q) ||
          u.unitNumber.toLowerCase().includes(q) ||
          u.subject.toLowerCase().includes(q) ||
          u.classGrade.toLowerCase().includes(q) ||
          u.educationLevel.toLowerCase().includes(q) ||
          u.term.toLowerCase().includes(q);
        const lessonMatch = u.lessons.some(
          (l) =>
            l.lessonTitle.toLowerCase().includes(q) ||
            l.lessonNumber.toLowerCase().includes(q)
        );
        return unitMatch || lessonMatch;
      })
    );
  }, [curriculumUnits, curriculumSearch]);

  const handleFieldChange = (field: keyof LessonPlan, value: any) => {
    setPlan((prev) => ({ ...prev, [field]: value }));
    setSaveMessage(null);
  };

  const applyUnitSelection = (unit: CurriculumUnit) => {
    setSelLevel(unit.educationLevel);
    setSelClass(unit.classGrade);
    setSelSubject(unit.subject);
    if (unit.academicYear) setSelYear(unit.academicYear);
    if (unit.term) setSelTerm(unit.term);
    setSelUnitId(unit.id);
    setSelLessonId('');

    setPlan((prev) => ({
      ...prev,
      educationLevel: (unit.educationLevel === 'Primary' || unit.educationLevel === 'Secondary'
        ? unit.educationLevel
        : prev.educationLevel),
      classGrade: unit.classGrade,
      subject: unit.subject,
      academicYear: unit.academicYear || prev.academicYear,
      term: unit.term || prev.term,
      unitNo: unit.unitNumber || prev.unitNo,
      unitTopic: unit.unitTitle,
      unitTitle: unit.unitTitle,
      keyUnitCompetence: unit.keyUnitCompetence || prev.keyUnitCompetence
    }));
    setSaveMessage(null);
  };

  const applyLessonSelection = (unit: CurriculumUnit, lessonId: string) => {
    const lesson = unit.lessons.find((l) => l.id === lessonId);
    if (!lesson) return;
    const isAssess = isCurriculumAssessment(lesson);
    setSelLevel(unit.educationLevel);
    setSelClass(unit.classGrade);
    setSelSubject(unit.subject);
    if (unit.academicYear) setSelYear(unit.academicYear);
    if (unit.term) setSelTerm(unit.term);
    setSelUnitId(unit.id);
    setSelLessonId(lesson.id);

    setPlan((prev) => ({
      ...prev,
      educationLevel: (unit.educationLevel === 'Primary' || unit.educationLevel === 'Secondary'
        ? unit.educationLevel
        : prev.educationLevel),
      classGrade: unit.classGrade,
      subject: unit.subject,
      academicYear: unit.academicYear || prev.academicYear,
      term: unit.term || prev.term,
      unitNo: unit.unitNumber || prev.unitNo,
      unitTopic: unit.unitTitle,
      unitTitle: unit.unitTitle,
      keyUnitCompetence: unit.keyUnitCompetence || prev.keyUnitCompetence,
      lessonNo: isAssess ? '' : (lesson.lessonNumber || prev.lessonNo),
      lessonTitle: lesson.lessonTitle
    }));
    setSaveMessage({
      type: 'success',
      text: isAssess
        ? `Selected Unit "${unit.unitTitle}" — "${lesson.lessonTitle}". You can adjust any field below.`
        : `Selected Unit "${unit.unitTitle}" and Lesson ${lesson.lessonNumber ? `${lesson.lessonNumber} ` : ''}"${lesson.lessonTitle}". You can adjust any field below.`
    });
    setBrowseAllOpen(false);
  };

  const handleAutoGenerateCbcPlan = () => {
    const topic = plan.lessonTitle || plan.unitTopic || plan.subject;
    if (!topic.trim()) {
      setSaveMessage({
        type: 'error',
        text: 'Please enter a Subject, Unit Topic, or Lesson Title first to generate a customized CBC outline.'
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
      term: plan.term || 'Term 1',
      educationLevel: plan.educationLevel,
      language
    });

    setPlan((prev) => ({
      ...prev,
      keyUnitCompetence: prev.keyUnitCompetence || outline.keyUnitCompetence || '',
      learningObjectives: prev.learningObjectives || outline.learningObjectives || '',
      teachingMaterials: prev.teachingMaterials || outline.teachingMaterials || '',
      references: prev.references || outline.references || '',
      specialNeedsLearners: prev.specialNeedsLearners || outline.specialNeedsLearners || '',
      teacherSelfEvaluation: prev.teacherSelfEvaluation || outline.teacherSelfEvaluation || '',
      stages: prev.stages.length > 0 ? prev.stages : (outline.stages || [])
    }));

    setSaveMessage({
      type: 'success',
      text: 'CBC Lesson Plan structure and stages successfully generated! You can review and adjust any field.'
    });
  };

  // STAGES MANAGEMENT
  const handleAddStage = (stageName = '', duration = '') => {
    const newStage: LessonStage = {
      id: `stage-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      stageName,
      duration,
      teacherActivities: '',
      learnerActivities: '',
      competencesAndCrossCutting: '',
      materials: '',
      assessment: ''
    };
    setPlan((prev) => ({
      ...prev,
      stages: [...prev.stages, newStage]
    }));
  };

  const handleUpdateStage = (id: string, field: keyof LessonStage, value: string) => {
    setPlan((prev) => ({
      ...prev,
      stages: prev.stages.map((s) => (s.id === id ? { ...s, [field]: value } : s))
    }));
  };

  const handleRequestRemoveStage = (id: string) => {
    const stage = plan.stages.find((s) => s.id === id);
    if (!stage) return;

    const hasContent = Boolean(
      (stage.stageName && stage.stageName.trim()) ||
      (stage.duration && stage.duration.trim()) ||
      (stage.teacherActivities && stage.teacherActivities.trim()) ||
      (stage.learnerActivities && stage.learnerActivities.trim()) ||
      (stage.competencesAndCrossCutting && stage.competencesAndCrossCutting.trim()) ||
      (stage.materials && stage.materials.trim()) ||
      (stage.assessment && stage.assessment.trim())
    );

    if (hasContent) {
      setConfirmDeleteStageId(id);
    } else {
      executeRemoveStage(id);
    }
  };

  const executeRemoveStage = (id: string) => {
    const stageIndex = plan.stages.findIndex((s) => s.id === id);
    const stageToRemove = plan.stages[stageIndex];
    if (!stageToRemove) return;

    setLastRemovedStage({ stage: stageToRemove, index: stageIndex });
    setConfirmDeleteStageId(null);

    setPlan((prev) => ({
      ...prev,
      stages: prev.stages.filter((s) => s.id !== id)
    }));

    setSaveMessage({
      type: 'success',
      text: `Stage ${stageIndex + 1} ("${stageToRemove.stageName || 'Stage'}") removed.`
    });
  };

  const handleUndoRemoveStage = () => {
    if (!lastRemovedStage) return;
    const { stage, index } = lastRemovedStage;

    setPlan((prev) => {
      const nextStages = [...prev.stages];
      const insertAt = Math.min(index, nextStages.length);
      nextStages.splice(insertAt, 0, stage);
      return { ...prev, stages: nextStages };
    });

    setLastRemovedStage(null);
    setSaveMessage({
      type: 'success',
      text: `Stage "${stage.stageName || 'Stage'}" restored.`
    });
  };

  const handleMoveStage = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= plan.stages.length) return;

    setPlan((prev) => {
      const newStages = [...prev.stages];
      const temp = newStages[index];
      newStages[index] = newStages[targetIndex];
      newStages[targetIndex] = temp;
      return { ...prev, stages: newStages };
    });
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!plan.lessonTitle.trim() && !plan.subject.trim()) {
      setSaveMessage({ type: 'error', text: `${t.lessonTitleLabel} is required.` });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setIsSaving(true);
    setSaveMessage(null);

    const syncedPlan: LessonPlan = {
      ...plan,
      unitTopic: plan.unitTopic || plan.unitTitle || '',
      unitTitle: plan.unitTitle || plan.unitTopic || ''
    };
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
              {t.editorSubtext.replace('{stages}', String(plan.stages.length))}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAutoGenerateCbcPlan}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-lg text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 transition-colors border border-emerald-300 shadow-2xs cursor-pointer"
            title="Auto-generate official REB objectives, competencies, and 3-stage lesson activities"
          >
            <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Generate</span>
          </button>

          <button
            type="button"
            onClick={() => onPrintPreview({ ...plan, unitTopic: plan.unitTopic || plan.unitTitle || '', unitTitle: plan.unitTitle || plan.unitTopic || '' })}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors border border-slate-300 cursor-pointer"
            title={t.printPreviewPdf}
          >
            <Printer className="w-4 h-4 text-slate-600 shrink-0" />
            <span>{t.printPreviewPdf}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSave()}
            disabled={isSaving}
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

          {lastRemovedStage && (
            <button
              type="button"
              onClick={handleUndoRemoveStage}
              className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-xs shrink-0"
            >
              {t.undoRemove || 'Undo'}
            </button>
          )}
        </div>
      )}

      {/* ================= OFFICIAL FORMAT: IMBATA Y'ISOMO ================= */}
      <div className="bg-white rounded-xl border border-slate-300 shadow-md p-3.5 sm:p-6 lg:p-7 space-y-6 w-full min-w-0">
        {/* Title Header */}
        <div className="text-center pb-2 border-b border-slate-200">
          <h2 className="text-lg sm:text-xl font-extrabold uppercase tracking-wider sm:tracking-widest text-slate-900 break-words">
            {t.lessonPlanAppTitle.toUpperCase()} / IMBATA Y&apos;ISOMO
          </h2>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            {t.curriculumSubtitle}
          </p>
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
                  Select from Official Curriculum
                </span>
                <span className="block text-[11px] text-emerald-800/80">
                  {curriculumLoading
                    ? 'Loading curriculum...'
                    : curriculumUnits.length > 0
                      ? `${curriculumUnits.length} unit(s) available — auto-fill Unit & Lesson Title below, or type your own.`
                      : 'No admin curriculum entries yet — you can enter Unit Title and Lesson Title manually below.'}
                </span>
              </div>
            </div>
            {curriculumOpen ? (
              <ChevronDown className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <ChevronRight className="w-4 h-4 text-emerald-700 shrink-0" />
            )}
          </button>

          {curriculumOpen && curriculumUnits.length > 0 && (
            <div className="p-3.5 sm:p-4 space-y-3.5">
              {/* Cascading dropdowns: Level -> Class -> Subject -> Year -> Term -> Unit -> Lesson */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="cur-sel-level" className="block text-xs font-bold text-slate-800 mb-1">
                    Education Level
                  </label>
                  <select
                    id="cur-sel-level"
                    value={selLevel}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelLevel(val);
                      setSelClass('');
                      setSelSubject('');
                      setSelUnitId('');
                      setSelLessonId('');
                      if (val === 'Primary' || val === 'Secondary') {
                        handleFieldChange('educationLevel', val);
                      }
                    }}
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm sm:text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="">Select Level...</option>
                    {levelOptions.map((lv) => (
                      <option key={lv} value={lv}>
                        {lv}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="cur-sel-class" className="block text-xs font-bold text-slate-800 mb-1">
                    Class / Grade
                  </label>
                  <select
                    id="cur-sel-class"
                    value={selClass}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelClass(val);
                      setSelSubject('');
                      setSelUnitId('');
                      setSelLessonId('');
                      if (val) handleFieldChange('classGrade', val);
                    }}
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm sm:text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="">Select Class...</option>
                    {classOptions.map((cl) => (
                      <option key={cl} value={cl}>
                        {cl}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="cur-sel-subject" className="block text-xs font-bold text-slate-800 mb-1">
                    Subject
                  </label>
                  <select
                    id="cur-sel-subject"
                    value={selSubject}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelSubject(val);
                      setSelUnitId('');
                      setSelLessonId('');
                      if (val) handleFieldChange('subject', val);
                    }}
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm sm:text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="">Select Subject...</option>
                    {subjectOptions.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                {yearOptions.length > 0 && (
                  <div>
                    <label htmlFor="cur-sel-year" className="block text-xs font-bold text-slate-800 mb-1">
                      Academic Year (Optional)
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
                      <option value="">All Academic Years</option>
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
                    Term (Optional)
                  </label>
                  <select
                    id="cur-sel-term"
                    value={selTerm}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelTerm(val);
                      setSelUnitId('');
                      setSelLessonId('');
                      if (val) handleFieldChange('term', val);
                    }}
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm sm:text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="">All Terms</option>
                    {termOptions.map((tm) => (
                      <option key={tm} value={tm}>
                        {tm}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="cur-sel-unit" className="block text-xs font-bold text-slate-800 mb-1">
                    Unit Title ({availableUnits.length})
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
                      {availableUnits.length === 0 ? 'No matching units (type custom below)' : 'Select Unit Title...'}
                    </option>
                    {availableUnits.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.unitNumber ? `${u.unitNumber}: ` : ''}
                        {u.unitTitle} ({u.classGrade} • {u.subject})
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
                      Lesson / Assessment under &ldquo;{selectedUnit.unitTitle}&rdquo; ({numberedLessons.length} lesson(s)
                      {assessmentEntries.length > 0 ? `, ${assessmentEntries.length} assessment` : ''})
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
                        {availableLessons.length === 0
                          ? 'No lessons under this unit yet — type custom Lesson Title below'
                          : 'Select Lesson Title or Unit Assessment to auto-fill...'}
                      </option>
                      {numberedLessons.length > 0 && (
                        <optgroup label="Lessons">
                          {numberedLessons.map((l, idx) => (
                            <option key={l.id} value={l.id}>
                              {l.lessonNumber ? `${l.lessonNumber} ` : `${idx + 1}. `}
                              {l.lessonTitle}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {assessmentEntries.length > 0 && (
                        <optgroup label="Unit Assessment">
                          {assessmentEntries.map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.lessonTitle}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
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
                  <span>{browseAllOpen ? 'Hide Curriculum Browser' : 'Browse & Search All Units & Lessons'}</span>
                </button>

                {browseAllOpen && (
                  <div className="mt-2.5 space-y-2.5">
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={curriculumSearch}
                        onChange={(e) => setCurriculumSearch(e.target.value)}
                        placeholder="Search by class, subject, unit, or lesson title..."
                        className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-lg border border-slate-300 bg-white text-sm sm:text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>

                    <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                      {browsableUnits.length === 0 ? (
                        <p className="text-xs text-slate-500 italic py-2">
                          No curriculum units match &ldquo;{curriculumSearch}&rdquo;.
                        </p>
                      ) : (
                        browsableUnits.map((u) => {
                          const lessons = sortCurriculumLessons(u.lessons);
                          return (
                            <div
                              key={u.id}
                              className="rounded-lg border border-slate-200 bg-white p-3 space-y-2"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap gap-1 text-[10px] font-bold text-slate-600 mb-0.5">
                                    <span>{u.educationLevel}</span>
                                    <span>•</span>
                                    <span>{u.classGrade}</span>
                                    <span>•</span>
                                    <span>{u.subject}</span>
                                    {u.term && (
                                      <>
                                        <span>•</span>
                                        <span>{u.term}</span>
                                      </>
                                    )}
                                  </div>
                                  <p className="text-xs font-bold text-slate-900 break-words">
                                    {u.unitNumber ? `${u.unitNumber}: ` : ''}
                                    {u.unitTitle}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => applyUnitSelection(u)}
                                  className="px-2.5 py-1 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-900 text-[11px] font-bold cursor-pointer shrink-0"
                                >
                                  Use Unit
                                </button>
                              </div>
                              {lessons.length > 0 && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                  {lessons.map((l, idx) => {
                                    const isAssess = isCurriculumAssessment(l);
                                    return (
                                      <button
                                        key={l.id}
                                        type="button"
                                        onClick={() => applyLessonSelection(u, l.id)}
                                        className={`text-left px-2.5 py-1.5 rounded-md border text-xs cursor-pointer break-words ${
                                          isAssess
                                            ? 'border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 font-semibold'
                                            : 'border-slate-200 hover:border-emerald-400 hover:bg-emerald-50 text-slate-800'
                                        }`}
                                      >
                                        {isAssess ? (
                                          <span className="inline-block mr-1.5 px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-950 text-[10px] font-bold uppercase">
                                            Assessment
                                          </span>
                                        ) : (
                                          <span className="font-bold text-emerald-700 mr-1">
                                            {l.lessonNumber ? `${l.lessonNumber}` : `${idx + 1}.`}
                                          </span>
                                        )}{' '}
                                        {l.lessonTitle}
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
            </div>
          )}
        </div>

        {/* ================= 1. STUDENTS IDENTIFICATION ================= */}
        <div className="rounded-lg border border-slate-300 overflow-hidden">
          <div className="bg-slate-100 px-4 py-2.5 border-b border-slate-300 font-bold text-xs uppercase text-slate-800 flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>1. {t.studentsIdTitle}</span>
          </div>

          {/* School Name Field */}
          <div className="bg-slate-50 px-4 py-3 border-b border-slate-300 flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
            <label htmlFor="schoolNameInput" className="font-bold text-slate-800 shrink-0">
              {t.schoolNameLabel}:
            </label>
            <input
              id="schoolNameInput"
              type="text"
              value={plan.schoolName || ''}
              onChange={(e) => handleFieldChange('schoolName', e.target.value)}
              placeholder={t.schoolNamePlaceholder || 'Enter school name (e.g., GS GITUMBA)'}
              className="w-full sm:flex-1 sm:max-w-lg min-h-[42px] sm:min-h-0 px-3 py-2 sm:py-1.5 rounded border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm sm:text-xs font-semibold text-slate-900 bg-white"
            />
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
                {termOptions.map((termItem) => (
                  <option key={termItem} value={termItem}>
                    {termItem}
                  </option>
                ))}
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
                      {termOptions.map((termItem) => (
                        <option key={termItem} value={termItem}>
                          {termItem}
                        </option>
                      ))}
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
                  <AutoGrowingTextarea
                    minRows={3}
                    value={plan.specialNeedsLearners}
                    onChange={(e) => handleFieldChange('specialNeedsLearners', e.target.value)}
                    placeholder={t.specialNeedsPlaceholder}
                    className="min-h-[84px] md:min-h-[60px] p-2.5 md:p-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 md:focus:ring-1 focus:ring-emerald-500 text-sm md:text-xs text-slate-900 bg-white"
                  />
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

              {/* Row 6: Lesson Location */}
              <tr className="block md:table-row hover:bg-slate-50/50">
                <td className="block md:table-cell w-full md:w-[34%] px-3.5 py-2.5 md:p-3 font-bold text-slate-900 bg-slate-50/90 border-b md:border-b-0 md:border-r border-slate-200 align-top">
                  {t.locationLabel}
                </td>
                <td className="block md:table-cell w-full px-3.5 py-3 md:p-3">
                  <input
                    type="text"
                    value={plan.lessonLocation}
                    onChange={(e) => handleFieldChange('lessonLocation', e.target.value)}
                    placeholder={t.locationPlaceholder}
                    className="w-full min-h-[44px] md:min-h-0 p-2.5 md:p-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 md:focus:ring-1 focus:ring-emerald-500 text-sm md:text-xs text-slate-900 bg-white"
                  />
                </td>
              </tr>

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

        {/* ================= TABLE 3: MAIN LESSON PLAN TABLE ================= */}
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

            <button
              type="button"
              onClick={() => handleAddStage('', '')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4 text-slate-950" />
              <span>{t.addStageBtn}</span>
            </button>
          </div>

          {/* Quick Add Buttons */}
          <div className="bg-emerald-50/80 border-b border-emerald-100 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-emerald-950">
              {t.quickAddLabel}
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => handleAddStage('Intangiriro', '5 min')}
                className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-white hover:bg-emerald-600 hover:text-white text-emerald-900 transition-colors border border-emerald-300 cursor-pointer"
              >
                {t.addIntroStage}
              </button>
              <button
                type="button"
                onClick={() => handleAddStage('Isomo nyirizina', '30 min')}
                className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-white hover:bg-emerald-600 hover:text-white text-emerald-900 transition-colors border border-emerald-300 cursor-pointer"
              >
                {t.addDevStage}
              </button>
              <button
                type="button"
                onClick={() => handleAddStage("Umusuzo w'isomo", '5 min')}
                className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-white hover:bg-emerald-600 hover:text-white text-emerald-900 transition-colors border border-emerald-300 cursor-pointer"
              >
                {t.addConclusionStage}
              </button>
            </div>
          </div>

          <div className="p-3 sm:p-5">
            {plan.stages.length === 0 ? (
              <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 sm:p-8 text-center bg-slate-50/50">
                <Clock className="w-10 h-10 text-slate-400 mx-auto mb-2" />
                <h4 className="text-sm font-bold text-slate-700">
                  {t.zeroStagesTitle}
                </h4>
                <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 mb-4">
                  {t.zeroStagesSubtext}
                </p>
                <button
                  type="button"
                  onClick={() => handleAddStage('', '')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t.addFirstStageBtn}</span>
                </button>
              </div>
            ) : (
              <>
                {/* Mobile & Tablet vertically stacked stage cards (no squeezed columns / no horizontal scroll) */}
                <div className="space-y-4 lg:hidden" data-testid="lesson-stages-mobile-cards">
                  {plan.stages.map((stage, idx) => (
                    <div
                      key={stage.id}
                      className="rounded-xl border border-slate-300 bg-white overflow-hidden shadow-xs"
                    >
                      <div className="bg-slate-100 border-b border-slate-300 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-extrabold uppercase text-slate-800">
                          {t.stepNumberPrefix} {idx + 1}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveStage(idx, 'up')}
                            className="p-2 rounded-lg text-slate-600 bg-white border border-slate-300 disabled:opacity-30 cursor-pointer"
                            title={t.moveUp}
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === plan.stages.length - 1}
                            onClick={() => handleMoveStage(idx, 'down')}
                            className="p-2 rounded-lg text-slate-600 bg-white border border-slate-300 disabled:opacity-30 cursor-pointer"
                            title={t.moveDown}
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRequestRemoveStage(stage.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-bold text-red-700 bg-red-50 border border-red-200 cursor-pointer"
                            title={`Remove Stage ${idx + 1}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {confirmDeleteStageId === stage.id && (
                        <div className="bg-red-50 border-b border-red-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-red-800">
                            {t.confirmRemoveStage || 'Remove this stage?'}
                          </span>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => executeRemoveStage(stage.id)}
                              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-red-600 text-white cursor-pointer"
                            >
                              Yes, Remove
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteStageId(null)}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="p-3.5 space-y-3.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-bold text-slate-800 mb-1">
                              {t.stageAndTimeHeader}
                            </label>
                            <input
                              type="text"
                              value={stage.stageName}
                              onChange={(e) => handleUpdateStage(stage.id, 'stageName', e.target.value)}
                              placeholder={t.stageNamePlaceholder}
                              className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-bold text-slate-900 bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-800 mb-1">
                              {t.durationCol}
                            </label>
                            <input
                              type="text"
                              value={stage.duration}
                              onChange={(e) => handleUpdateStage(stage.id, 'duration', e.target.value)}
                              placeholder={t.durationInputPlaceholder}
                              className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm text-slate-900 bg-white"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-800 mb-1">
                            {t.teacherActivitiesHeader}
                          </label>
                          <AutoGrowingTextarea
                            minRows={4}
                            value={stage.teacherActivities}
                            onChange={(e) => handleUpdateStage(stage.id, 'teacherActivities', e.target.value)}
                            placeholder={t.teacherActPlaceholder}
                            className="min-h-[110px] p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm text-slate-900 bg-white"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-800 mb-1">
                            {t.learnerActivitiesHeader}
                          </label>
                          <AutoGrowingTextarea
                            minRows={4}
                            value={stage.learnerActivities}
                            onChange={(e) => handleUpdateStage(stage.id, 'learnerActivities', e.target.value)}
                            placeholder={t.learnerActPlaceholder}
                            className="min-h-[110px] p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm text-slate-900 bg-white"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-800 mb-1">
                            {t.competencesCrossCuttingHeader}
                          </label>
                          <AutoGrowingTextarea
                            minRows={4}
                            value={stage.competencesAndCrossCutting || ''}
                            onChange={(e) =>
                              handleUpdateStage(stage.id, 'competencesAndCrossCutting', e.target.value)
                            }
                            placeholder={t.competencesPlaceholder}
                            className="min-h-[110px] p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm text-slate-900 bg-white"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop 5-column table */}
                <div className="hidden lg:block overflow-x-auto rounded-lg border border-slate-300">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-900 font-bold border-b border-slate-300 text-center">
                        <th rowSpan={2} className="border-r border-slate-300 p-2.5 w-[18%] align-middle">
                          {t.stageAndTimeHeader}
                        </th>
                        <th colSpan={2} className="border-r border-slate-300 p-2.5 w-[48%]">
                          {t.activitiesGroupHeader}
                        </th>
                        <th rowSpan={2} className="border-r border-slate-300 p-2.5 w-[26%] align-middle">
                          {t.competencesCrossCuttingHeader}
                        </th>
                        <th rowSpan={2} className="p-2.5 w-[80px] align-middle">
                          Actions
                        </th>
                      </tr>
                      <tr className="bg-slate-200 text-slate-900 font-bold border-b border-slate-300 text-center">
                        <th className="border-r border-slate-300 p-2 w-[24%]">
                          {t.teacherActivitiesHeader}
                        </th>
                        <th className="border-r border-slate-300 p-2 w-[24%]">
                          {t.learnerActivitiesHeader}
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-300 bg-white">
                      {plan.stages.map((stage, idx) => (
                        <tr key={stage.id} className="hover:bg-slate-50/80 transition-colors align-top">
                          <td className="border-r border-slate-300 p-2.5 bg-slate-50/70">
                            <div className="space-y-1.5">
                              <span className="text-[10px] font-bold uppercase text-slate-500 block">
                                {t.stepNumberPrefix} {idx + 1}
                              </span>
                              <input
                                type="text"
                                value={stage.stageName}
                                onChange={(e) => handleUpdateStage(stage.id, 'stageName', e.target.value)}
                                placeholder={t.stageNamePlaceholder}
                                className="w-full px-2 py-1.5 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-xs font-bold text-slate-900 bg-white"
                              />
                              <input
                                type="text"
                                value={stage.duration}
                                onChange={(e) => handleUpdateStage(stage.id, 'duration', e.target.value)}
                                placeholder={t.durationInputPlaceholder}
                                className="w-full px-2 py-1 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-[11px] text-slate-700 bg-white"
                              />

                              {confirmDeleteStageId === stage.id ? (
                                <div className="mt-2 p-1.5 rounded-lg bg-red-50 border border-red-200 text-center">
                                  <p className="text-[10px] font-bold text-red-800 mb-1 leading-tight">
                                    {t.confirmRemoveStage || 'Remove this stage?'}
                                  </p>
                                  <div className="flex items-center justify-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => executeRemoveStage(stage.id)}
                                      className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-600 text-white hover:bg-red-700 cursor-pointer"
                                    >
                                      Yes, Remove
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteStageId(null)}
                                      className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-200 text-slate-700 hover:bg-slate-300 cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleRequestRemoveStage(stage.id)}
                                  className="w-full mt-2 inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 transition-colors cursor-pointer"
                                  title={`Remove Stage ${idx + 1}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5 text-red-600 shrink-0" />
                                  <span>{t.removeStageBtn || 'Remove Stage'}</span>
                                </button>
                              )}
                            </div>
                          </td>

                          <td className="border-r border-slate-300 p-2.5">
                            <AutoGrowingTextarea
                              minRows={5}
                              value={stage.teacherActivities}
                              onChange={(e) => handleUpdateStage(stage.id, 'teacherActivities', e.target.value)}
                              placeholder={t.teacherActPlaceholder}
                              className="p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-xs text-slate-900 min-h-[110px]"
                            />
                          </td>

                          <td className="border-r border-slate-300 p-2.5">
                            <AutoGrowingTextarea
                              minRows={5}
                              value={stage.learnerActivities}
                              onChange={(e) => handleUpdateStage(stage.id, 'learnerActivities', e.target.value)}
                              placeholder={t.learnerActPlaceholder}
                              className="p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-xs text-slate-900 min-h-[110px]"
                            />
                          </td>

                          <td className="border-r border-slate-300 p-2.5">
                            <AutoGrowingTextarea
                              minRows={5}
                              value={stage.competencesAndCrossCutting || ''}
                              onChange={(e) =>
                                handleUpdateStage(stage.id, 'competencesAndCrossCutting', e.target.value)
                              }
                              placeholder={t.competencesPlaceholder}
                              className="p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-xs text-slate-900 min-h-[110px]"
                            />
                          </td>

                          <td className="p-2.5 text-center align-middle">
                            <div className="flex flex-col items-center gap-1.5">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveStage(idx, 'up')}
                                className="p-1 rounded text-slate-500 hover:text-slate-800 hover:bg-slate-200 disabled:opacity-20 transition-colors cursor-pointer"
                                title={t.moveUp}
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === plan.stages.length - 1}
                                onClick={() => handleMoveStage(idx, 'down')}
                                className="p-1 rounded text-slate-500 hover:text-slate-800 hover:bg-slate-200 disabled:opacity-20 transition-colors cursor-pointer"
                                title={t.moveDown}
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              {confirmDeleteStageId !== stage.id && (
                                <button
                                  type="button"
                                  onClick={() => handleRequestRemoveStage(stage.id)}
                                  className="p-1 rounded text-red-500 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                                  title={t.removeStageBtn || 'Remove Stage'}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {plan.stages.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-500 font-medium">
                  {t.stagesCountSummary.replace('{count}', String(plan.stages.length))}
                </span>
                <button
                  type="button"
                  onClick={() => handleAddStage('', '')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-300 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.addAnotherStageBtn}</span>
                </button>
              </div>
            )}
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
              onClick={() => onPrintPreview({ ...plan, unitTopic: plan.unitTopic || plan.unitTitle || '', unitTitle: plan.unitTitle || plan.unitTopic || '' })}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 transition-colors border border-slate-300 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-slate-600" />
              <span>{t.printPreviewPdf}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSave()}
              disabled={isSaving}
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
