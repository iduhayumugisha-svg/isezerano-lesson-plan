import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  Info,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
  XCircle
} from 'lucide-react';
import type { NurseryStudent } from '../types/nurseryReport';
import {
  bulkImportNurseryStudents,
  getNextNurseryRegistrationNumber
} from '../services/nurseryStorageService';
import {
  BulkImportResult,
  DuplicateResolution,
  MAX_IMPORT_FILE_BYTES,
  ParsedStudentDraft,
  STUDENT_TEMPLATE_HEADERS,
  downloadImportReportCsv,
  downloadStudentTemplateXlsx,
  evaluateImportRows,
  parseStudentImportFile
} from '../utils/nurseryStudentImport';

interface NurseryBulkImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  userUid: string;
  userEmail: string;
  isAdmin: boolean;
  availableClasses: string[];
  defaultClass: string;
  defaultAcademicYear: string;
  existingStudents: NurseryStudent[];
  onImportComplete: (result: BulkImportResult) => void;
}

type ModalStep = 'upload' | 'preview' | 'results';

const getTopHeaderOffsetPx = (): number => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 0;
  const headerEl =
    document.querySelector('[data-testid="top-header-sticky-group"]') ||
    document.querySelector('header');
  if (!headerEl) return 0;
  const rect = headerEl.getBoundingClientRect();
  const rawBottom = Math.max(0, Math.round(rect.bottom));
  const maxAllowed = Math.max(0, Math.round(window.innerHeight * 0.4));
  return Math.min(rawBottom, maxAllowed);
};

export const NurseryBulkImportModal: React.FC<NurseryBulkImportModalProps> = ({
  isOpen,
  onClose,
  userUid,
  userEmail,
  isAdmin,
  availableClasses,
  defaultClass,
  defaultAcademicYear,
  existingStudents,
  onImportComplete
}) => {
  const [step, setStep] = useState<ModalStep>('upload');
  const [targetClass, setTargetClass] = useState<string>(defaultClass || 'N1');
  const [academicYear, setAcademicYear] = useState<string>(defaultAcademicYear || '');
  const [confirmClassYear, setConfirmClassYear] = useState<boolean>(false);

  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [parseWarnings, setParseWarnings] = useState<string[]>([]);
  const [isParsing, setIsParsing] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const [draftRows, setDraftRows] = useState<ParsedStudentDraft[]>([]);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const isImportingRef = useRef<boolean>(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<BulkImportResult | null>(null);

  const [topOffsetPx, setTopOffsetPx] = useState<number>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollBodyRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  const classOptions = useMemo(() => {
    const base = new Set<string>(['N1', 'N2', 'N3', ...availableClasses]);
    if (defaultClass && defaultClass !== 'ALL') base.add(defaultClass);
    return Array.from(base);
  }, [availableClasses, defaultClass]);

  // Reset modal cleanly each time it opens
  useEffect(() => {
    if (!isOpen) return;
    setStep('upload');
    setTargetClass(defaultClass && defaultClass !== 'ALL' ? defaultClass : 'N1');
    setAcademicYear(defaultAcademicYear || '');
    setConfirmClassYear(false);
    setSelectedFileName('');
    setFileError(null);
    setParseWarnings([]);
    setDraftRows([]);
    setImportError(null);
    setImportResult(null);
    setIsParsing(false);
    setIsImporting(false);
    isImportingRef.current = false;
    setTopOffsetPx(getTopHeaderOffsetPx());
  }, [isOpen, defaultClass, defaultAcademicYear]);

  // Keep scroll anchored at top when switching steps
  useEffect(() => {
    if (!isOpen) return;
    if (overlayRef.current) overlayRef.current.scrollTop = 0;
    if (scrollBodyRef.current) scrollBodyRef.current.scrollTop = 0;
  }, [isOpen, step]);

  // Track visible top header height & handle Escape key
  useEffect(() => {
    if (!isOpen) return;
    const updateOffset = () => setTopOffsetPx(getTopHeaderOffsetPx());
    updateOffset();

    const headerEl =
      document.querySelector('[data-testid="top-header-sticky-group"]') ||
      document.querySelector('header');
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && headerEl) {
      ro = new ResizeObserver(updateOffset);
      ro.observe(headerEl);
    }

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isImportingRef.current) {
        onClose();
      }
    };

    window.addEventListener('resize', updateOffset, { passive: true });
    window.addEventListener('scroll', updateOffset, { passive: true });
    window.addEventListener('keydown', handleKey);

    return () => {
      window.removeEventListener('resize', updateOffset);
      window.removeEventListener('scroll', updateOffset);
      window.removeEventListener('keydown', handleKey);
      ro?.disconnect();
    };
  }, [isOpen, onClose]);

  // Scope duplicates & Reg No calculation strictly to THIS user's/school's records
  const scopedExistingStudents = useMemo(
    () => existingStudents.filter((s) => !s.ownerUid || s.ownerUid === userUid),
    [existingStudents, userUid]
  );

  const evaluatedRows = useMemo(
    () => evaluateImportRows(draftRows, scopedExistingStudents, targetClass, academicYear),
    [draftRows, scopedExistingStudents, targetClass, academicYear]
  );

  const summary = useMemo(() => {
    let readyCount = 0;
    let duplicateCount = 0;
    let skippedDuplicateCount = 0;
    let errorCount = 0;
    for (const r of evaluatedRows) {
      if (r.errors.length > 0) errorCount++;
      if (r.isDuplicateExisting || r.isDuplicateInFile) {
        duplicateCount++;
        if (r.duplicateAction === 'skip') skippedDuplicateCount++;
      }
      if (r.willImport) readyCount++;
    }
    return {
      total: evaluatedRows.length,
      readyCount,
      duplicateCount,
      skippedDuplicateCount,
      errorCount
    };
  }, [evaluatedRows]);

  const nextStartRegNo = useMemo(
    () => parseInt(getNextNurseryRegistrationNumber(scopedExistingStudents, userUid), 10) || 1,
    [scopedExistingStudents, userUid]
  );

  // Assign previewed sequential Reg Nos strictly for display on rows that will import
  const previewRegByTempId = useMemo(() => {
    const map = new Map<string, number>();
    let seq = nextStartRegNo;
    for (const r of evaluatedRows) {
      if (r.willImport) {
        map.set(r.tempId, seq);
        seq += 1;
      }
    }
    return map;
  }, [evaluatedRows, nextStartRegNo]);

  // Require authenticated Teacher or Admin session (never unauthenticated)
  if (!isOpen || !userUid || !userEmail || typeof document === 'undefined') {
    return null;
  }

  const handleSelectedFile = async (file: File | null | undefined) => {
    if (!file) return;
    setFileError(null);
    setImportError(null);
    setParseWarnings([]);

    if (file.size > MAX_IMPORT_FILE_BYTES) {
      setFileError('Iyi file irenze 5 MB zemewe. Koresha file ntoya (.xlsx cyangwa .csv).');
      return;
    }

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.csv')) {
      setFileError('Ubwoko bwa file ntibwemewe. Hitamo Excel (.xlsx) cyangwa CSV (.csv) gusa.');
      return;
    }

    setIsParsing(true);
    try {
      const parsed = await parseStudentImportFile(file);
      if (parsed.error) {
        setFileError(parsed.error);
        setDraftRows([]);
        return;
      }
      setSelectedFileName(parsed.fileName);
      setParseWarnings(parsed.warnings);
      setDraftRows(parsed.rows);
      setConfirmClassYear(false);
      setStep('preview');
    } catch (err: any) {
      setFileError(err?.message || 'Ntibyashobotse gusoma iyi file.');
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleUpdateDraft = (
    tempId: string,
    patch: Partial<Pick<ParsedStudentDraft, 'fullName' | 'gender' | 'dateOfBirth' | 'parentName' | 'parentContact' | 'photoUrl' | 'duplicateAction'>>
  ) => {
    setDraftRows((prev) =>
      prev.map((row) => (row.tempId === tempId ? { ...row, ...patch } : row))
    );
  };

  const handleRemoveDraft = (tempId: string) => {
    setDraftRows((prev) => prev.filter((row) => row.tempId !== tempId));
  };

  const handleConfirmImport = async () => {
    if (isImportingRef.current) return;
    if (!academicYear.trim()) {
      setImportError('Nyamuneka andika Academic Year mbere yo gukora Import.');
      return;
    }
    if (!targetClass.trim()) {
      setImportError('Hitamo Class/Grade mbere yo gukora Import.');
      return;
    }
    if (!confirmClassYear) {
      setImportError('Banza wemeze ko Class na Academic Year bihuye n\'uru rutonde.');
      return;
    }
    if (summary.readyCount === 0) {
      setImportError('Nta munyeshuri wujuje ibisabwa uhari wo kwinjiza.');
      return;
    }

    isImportingRef.current = true;
    setIsImporting(true);
    setImportError(null);

    try {
      const result = await bulkImportNurseryStudents({
        rows: evaluatedRows,
        targetClass: targetClass.trim(),
        academicYear: academicYear.trim(),
        userUid,
        userEmail,
        extraKnownStudents: scopedExistingStudents
      });

      if (!result.success) {
        setImportError(result.error || 'Import ntiyashoboye gukorwa.');
        return;
      }

      setImportResult(result);
      setStep('results');
      onImportComplete(result);
    } catch (err: any) {
      setImportError(err?.message || 'Habaye ikosa mu gukora import.');
    } finally {
      isImportingRef.current = false;
      setIsImporting(false);
    }
  };

  return createPortal(
    <div
      ref={overlayRef}
      className="no-print fixed inset-x-0 bottom-0 z-[120] bg-slate-900/55 backdrop-blur-xs flex items-start justify-center p-2.5 sm:p-5 overflow-y-auto overscroll-contain"
      style={{ top: `${topOffsetPx}px` }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-import-modal-title"
      data-testid="bulk-import-modal-overlay"
    >
      <div
        data-testid="bulk-import-modal-card"
        className="bg-white rounded-2xl sm:rounded-3xl max-w-6xl w-full max-h-full flex flex-col overflow-hidden shadow-2xl border border-slate-200 my-0 sm:my-auto"
      >
        {/* FIXED HEADER */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-200 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5 text-teal-700" />
            </div>
            <div className="min-w-0">
              <h2
                id="bulk-import-modal-title"
                className="text-sm sm:text-base font-bold text-slate-900 truncate flex items-center gap-2"
              >
                <span>Import Students / Upload Student List</span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                    isAdmin
                      ? 'bg-amber-100 text-amber-900 border-amber-200'
                      : 'bg-teal-100 text-teal-900 border-teal-200'
                  }`}
                >
                  <ShieldCheck className="w-3 h-3" />
                  {isAdmin ? 'Admin' : 'Teacher'}
                </span>
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                {step === 'upload' && 'Hitamo Class, Academic Year, na file ya Excel (.xlsx) cyangwa CSV (.csv)'}
                {step === 'preview' && `Igenzura mbere yo kubika — ${selectedFileName} (${summary.total} imirongo)`}
                {step === 'results' && 'Raporo ya nyuma y\'abanyeshuri binjiye, abasibwe n\'abatashoboye kwinjira'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!isImportingRef.current) onClose();
            }}
            disabled={isImporting}
            aria-label="Close bulk import modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* STEP INDICATOR */}
        <div className="shrink-0 bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-2 flex items-center gap-2 text-[11px] font-semibold overflow-x-auto">
          {[
            { id: 'upload', label: '1. File & Class' },
            { id: 'preview', label: '2. Preview & Validate' },
            { id: 'results', label: '3. Import Report' }
          ].map((item, idx) => {
            const active = step === item.id;
            const done =
              (step === 'preview' && idx === 0) || (step === 'results' && idx < 2);
            return (
              <div
                key={item.id}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg whitespace-nowrap ${
                  active
                    ? 'bg-teal-600 text-white font-bold'
                    : done
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'text-slate-500'
                }`}
              >
                {done && <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>{item.label}</span>
              </div>
            );
          })}
        </div>

        {/* SCROLLABLE BODY */}
        <div
          ref={scrollBodyRef}
          className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 py-5 space-y-5 text-xs"
        >
          {/* ======================== STEP 1: UPLOAD ======================== */}
          {step === 'upload' && (
            <div className="space-y-5">
              {/* Target Class & Academic Year */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded-2xl p-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Class / Grade (Icyiciro cy'abanyeshuri) *
                  </label>
                  <select
                    value={targetClass}
                    onChange={(e) => setTargetClass(e.target.value)}
                    data-testid="bulk-import-class-select"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    {classOptions.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                  <p className="text-[10px] text-slate-500 mt-1">
                    Abanyeshuri bose bari muri iyi file bazashyirwa muri <strong>{targetClass}</strong> gusa.
                  </p>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Academic Year (Umwaka w'Amashuri) *
                  </label>
                  <input
                    type="text"
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    placeholder="Urugero: 2026-2027"
                    data-testid="bulk-import-year-input"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    Next automatic Reg No: <strong className="font-mono text-teal-800">{nextStartRegNo}</strong> (ntuzisubiramo).
                  </p>
                </div>
              </div>

              {/* Download Excel Template */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border border-teal-200 bg-teal-50/70">
                <div className="space-y-1">
                  <h3 className="font-bold text-teal-950 flex items-center gap-1.5">
                    <FileSpreadsheet className="w-4 h-4 text-teal-700" />
                    <span>Excel Template (.xlsx)</span>
                  </h3>
                  <p className="text-[11px] text-teal-900/80 leading-relaxed">
                    Inkingi: <strong>{STUDENT_TEMPLATE_HEADERS.join(' • ')}</strong>. Reg / Roll Number ntigomba kuba muri Excel — system iyitanga automatically.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={downloadStudentTemplateXlsx}
                  data-testid="download-student-template-btn"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-teal-700 hover:bg-teal-600 text-white shadow-xs cursor-pointer shrink-0 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Student Template</span>
                </button>
              </div>

              {/* File Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const dropped = e.dataTransfer.files?.[0];
                  void handleSelectedFile(dropped);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-8 sm:p-10 text-center cursor-pointer transition-all space-y-3 ${
                  isDragging
                    ? 'border-teal-600 bg-teal-50'
                    : 'border-slate-300 hover:border-teal-500 hover:bg-slate-50'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                  data-testid="bulk-import-file-input"
                  onChange={(e) => void handleSelectedFile(e.target.files?.[0])}
                  className="hidden"
                />
                <div className="w-14 h-14 mx-auto rounded-2xl bg-teal-100 text-teal-700 flex items-center justify-center">
                  {isParsing ? (
                    <Loader2 className="w-7 h-7 animate-spin" />
                  ) : (
                    <Upload className="w-7 h-7" />
                  )}
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-slate-900">
                    {isParsing
                      ? 'Iri gusoma file yawe...'
                      : 'Kanda hano cyangwa ushyiremo file y\'urutonde rw\'abanyeshuri'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Formats zemewe: <strong>Excel (.xlsx)</strong> cyangwa <strong>CSV (.csv)</strong> • Ntirenze 5 MB • Max 500 students per batch
                  </p>
                </div>
              </div>

              {fileError && (
                <div
                  role="alert"
                  data-testid="bulk-import-file-error"
                  className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 flex items-start gap-2.5 text-xs font-semibold"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{fileError}</span>
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950 space-y-1.5">
                <p className="font-bold text-amber-900 flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>Aho amakuru abikwa (localStorage gusa):</span>
                </p>
                <p className="leading-relaxed">
                  Abanyeshuri binjijwe bakoresheje iyi Bulk Import babikwa muri <strong>localStorage</strong> y'iyi browser/mudasobwa gusa. <strong>Ntibabikwa kuri Cloud Firestore</strong> kandi ntibagaragara ku zindi telefoni, mudasobwa cyangwa browser z'abandi barimu kugeza igihe Firestore rules zizavugururwa.
                </p>
                <p className="text-amber-900/90 leading-relaxed">
                  • Ntacyo kibikwa mbere yo kwemeza Preview. • Files zirimo macros cyangwa ubwoko butemewe zanga gufungurwa. • Abanyeshuri basanzwe muri iyi browser ntibasibwa kandi ntibasimbuzwa automatically.
                </p>
              </div>
            </div>
          )}

          {/* ======================== STEP 2: PREVIEW ======================== */}
          {step === 'preview' && (
            <div className="space-y-4">
              {/* Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="block text-[10px] font-bold uppercase text-slate-500">Total Rows</span>
                  <span className="text-lg font-extrabold text-slate-900 font-mono">{summary.total}</span>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <span className="block text-[10px] font-bold uppercase text-emerald-700">Ready to Import</span>
                  <span className="text-lg font-extrabold text-emerald-800 font-mono">{summary.readyCount}</span>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <span className="block text-[10px] font-bold uppercase text-amber-800">Duplicates</span>
                  <span className="text-lg font-extrabold text-amber-900 font-mono">{summary.duplicateCount}</span>
                </div>
                <div className="p-3 rounded-xl bg-red-50 border border-red-200">
                  <span className="block text-[10px] font-bold uppercase text-red-700">Errors / Incomplete</span>
                  <span className="text-lg font-extrabold text-red-800 font-mono">{summary.errorCount}</span>
                </div>
              </div>

              {/* Editable Class & Academic Year Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 items-end">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">Target Class *</label>
                  <select
                    value={targetClass}
                    onChange={(e) => {
                      setTargetClass(e.target.value);
                      setConfirmClassYear(false);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-slate-900 text-xs"
                  >
                    {classOptions.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">Academic Year *</label>
                  <input
                    type="text"
                    value={academicYear}
                    onChange={(e) => {
                      setAcademicYear(e.target.value);
                      setConfirmClassYear(false);
                    }}
                    placeholder="2026-2027"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-900 text-xs"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setStep('upload')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-semibold text-slate-700 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Hindura File</span>
                  </button>
                  <span className="text-[10px] font-mono text-slate-500 text-right">
                    Auto Reg: <strong>{nextStartRegNo}+</strong>
                  </span>
                </div>
              </div>

              {/* Parse Warnings */}
              {parseWarnings.length > 0 && (
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-[11px] space-y-1">
                  {parseWarnings.map((w, idx) => (
                    <p key={idx} className="flex items-start gap-1.5">
                      <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-blue-600" />
                      <span>{w}</span>
                    </p>
                  ))}
                </div>
              )}

              {/* Preview Table (Inline Editable) */}
              {evaluatedRows.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-slate-300 rounded-2xl text-slate-500">
                  Wakuyemo imirongo yose. Subira inyuma uhitemo indi file.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-2xl overflow-x-auto bg-white">
                  <table className="w-full min-w-[920px] border-collapse text-left text-[11px]">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold">
                        <th className="py-2.5 px-2 w-12">Row</th>
                        <th className="py-2.5 px-2 w-16">Auto Reg</th>
                        <th className="py-2.5 px-2 min-w-[165px]">Student Name *</th>
                        <th className="py-2.5 px-2 w-24">Gender *</th>
                        <th className="py-2.5 px-2 w-32">Date of Birth</th>
                        <th className="py-2.5 px-2 min-w-[130px]">Parent/Guardian</th>
                        <th className="py-2.5 px-2 w-32">Parent Contact</th>
                        <th className="py-2.5 px-2 min-w-[140px]">Photo URL</th>
                        <th className="py-2.5 px-2 min-w-[175px]">Status & Action</th>
                        <th className="py-2.5 px-2 w-10 text-center">Del</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {evaluatedRows.map((row) => {
                        const isDuplicate = row.isDuplicateExisting || row.isDuplicateInFile;
                        const hasErrors = row.errors.length > 0;
                        const previewReg = previewRegByTempId.get(row.tempId);

                        const rowBg = hasErrors
                          ? 'bg-red-50/60'
                          : isDuplicate && row.duplicateAction === 'skip'
                            ? 'bg-amber-50/60'
                            : 'hover:bg-slate-50';

                        return (
                          <tr key={row.tempId} className={rowBg} data-testid={`preview-row-${row.sourceRowNumber}`}>
                            <td className="py-2 px-2 font-mono text-slate-500">{row.sourceRowNumber}</td>
                            <td className="py-2 px-2 font-mono font-bold text-teal-800">
                              {previewReg ? `#${previewReg}` : '—'}
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="text"
                                value={row.fullName}
                                onChange={(e) => handleUpdateDraft(row.tempId, { fullName: e.target.value })}
                                className={`w-full px-2 py-1 rounded border text-[11px] font-semibold bg-white ${
                                  !row.fullName.trim() ? 'border-red-400' : 'border-slate-300'
                                }`}
                              />
                            </td>
                            <td className="py-2 px-2">
                              <select
                                value={row.normalizedGender || ''}
                                onChange={(e) => handleUpdateDraft(row.tempId, { gender: e.target.value })}
                                className={`w-full px-1.5 py-1 rounded border text-[11px] bg-white ${
                                  !row.normalizedGender ? 'border-red-400' : 'border-slate-300'
                                }`}
                              >
                                <option value="">{row.gender ? `? (${row.gender})` : 'Select'}</option>
                                <option value="Boy">Boy</option>
                                <option value="Girl">Girl</option>
                              </select>
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="text"
                                value={row.dateOfBirth}
                                placeholder="YYYY-MM-DD"
                                onChange={(e) => handleUpdateDraft(row.tempId, { dateOfBirth: e.target.value })}
                                className="w-full px-2 py-1 rounded border border-slate-300 text-[11px] bg-white font-mono"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="text"
                                value={row.parentName}
                                placeholder="Optional"
                                onChange={(e) => handleUpdateDraft(row.tempId, { parentName: e.target.value })}
                                className="w-full px-2 py-1 rounded border border-slate-300 text-[11px] bg-white"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="text"
                                value={row.parentContact}
                                placeholder="078..."
                                onChange={(e) => handleUpdateDraft(row.tempId, { parentContact: e.target.value })}
                                className="w-full px-2 py-1 rounded border border-slate-300 text-[11px] bg-white font-mono"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="text"
                                value={row.photoUrl}
                                placeholder="https://..."
                                onChange={(e) => handleUpdateDraft(row.tempId, { photoUrl: e.target.value })}
                                className="w-full px-2 py-1 rounded border border-slate-300 text-[11px] bg-white font-mono"
                              />
                            </td>
                            <td className="py-2 px-2 space-y-1">
                              {hasErrors ? (
                                <div className="text-[10px] text-red-700 font-semibold leading-snug">
                                  {row.errors.map((err, i) => (
                                    <p key={i} className="flex items-start gap-1">
                                      <XCircle className="w-3 h-3 shrink-0 mt-0.5" />
                                      <span>{err}</span>
                                    </p>
                                  ))}
                                </div>
                              ) : isDuplicate ? (
                                <div className="space-y-1">
                                  <p className="text-[10px] font-semibold text-amber-800 leading-snug">
                                    {row.duplicateReason}
                                  </p>
                                  <select
                                    value={row.duplicateAction}
                                    onChange={(e) =>
                                      handleUpdateDraft(row.tempId, {
                                        duplicateAction: e.target.value as DuplicateResolution
                                      })
                                    }
                                    className="w-full px-1.5 py-0.5 rounded border border-amber-400 bg-white text-[10px] font-bold text-amber-900"
                                  >
                                    <option value="skip">Skip (Keep existing)</option>
                                    <option value="import_anyway">Import anyway</option>
                                  </select>
                                </div>
                              ) : (
                                <div className="space-y-0.5">
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Ready
                                  </span>
                                  {row.warnings.map((w, i) => (
                                    <p key={i} className="text-[10px] text-amber-700 leading-snug">
                                      {w}
                                    </p>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-2 text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveDraft(row.tempId)}
                                title="Remove row from import"
                                aria-label={`Remove row ${row.sourceRowNumber}`}
                                className="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Explicit Class & Year Confirmation */}
              <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-teal-50/70 border border-teal-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={confirmClassYear}
                  onChange={(e) => setConfirmClassYear(e.target.checked)}
                  data-testid="bulk-import-confirm-checkbox"
                  className="mt-0.5 w-4 h-4 rounded border-teal-400 text-teal-600 focus:ring-teal-500"
                />
                <span className="text-[11px] font-semibold text-teal-950 leading-relaxed">
                  Ndageneje ko aba banyeshuri <strong>{summary.readyCount}</strong> bose bagomba kwinjizwa muri Class <strong>{targetClass}</strong>, Academic Year <strong>{academicYear || '—'}</strong>. Abanyeshuri basanzwe muri system ntibasibwa.
                </span>
              </label>

              {importError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{importError}</span>
                </div>
              )}
            </div>
          )}

          {/* ======================== STEP 3: RESULTS ======================== */}
          {step === 'results' && importResult && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-3">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 shrink-0" />
                  <div>
                    <p className="text-[10px] font-bold uppercase text-emerald-700">Binjiye neza (Imported)</p>
                    <p className="text-2xl font-extrabold text-emerald-900 font-mono">{importResult.importedCount}</p>
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-center gap-3">
                  <Users className="w-8 h-8 text-amber-600 shrink-0" />
                  <div>
                    <p className="text-[10px] font-bold uppercase text-amber-700">Duplicates (Skipped)</p>
                    <p className="text-2xl font-extrabold text-amber-900 font-mono">{importResult.skippedDuplicateCount}</p>
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center gap-3">
                  <XCircle className="w-8 h-8 text-red-600 shrink-0" />
                  <div>
                    <p className="text-[10px] font-bold uppercase text-red-700">Batinjiye (Failed)</p>
                    <p className="text-2xl font-extrabold text-red-900 font-mono">{importResult.failedCount}</p>
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950 flex items-start gap-2.5" data-testid="bulk-import-storage-notice">
                <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>Babitswe muri localStorage gusa:</strong> Aba banyeshuri babitswe muri iyi browser/mudasobwa gusa ({importResult.storageMode || 'localStorage'}). <strong>Ntiboherejwe kuri Cloud Firestore</strong> kandi ntibagaragara ku zindi devices cyangwa kuri browser z'abandi barimu kugeza igihe Firestore rules zizavugururwa.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-700">
                  Class: <strong>{importResult.targetClass}</strong> • Academic Year: <strong>{importResult.academicYear}</strong>
                </p>
                {(importResult.skippedDuplicateCount > 0 || importResult.failedCount > 0) && (
                  <button
                    type="button"
                    onClick={() => downloadImportReportCsv(importResult.outcomes, importResult.targetClass, true)}
                    data-testid="download-failed-report-btn"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Failed / Skipped Report (.csv)</span>
                  </button>
                )}
              </div>

              <div className="border border-slate-200 rounded-2xl overflow-x-auto bg-white">
                <table className="w-full min-w-[680px] border-collapse text-left text-[11px]">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold">
                      <th className="py-2.5 px-3">Row</th>
                      <th className="py-2.5 px-3">Student Name</th>
                      <th className="py-2.5 px-3">Gender</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Reg / Roll No</th>
                      <th className="py-2.5 px-3">Impamvu (Reason)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {importResult.outcomes.map((o, i) => (
                      <tr key={`${o.sourceRowNumber}-${i}`}>
                        <td className="py-2 px-3 font-mono text-slate-500">{o.sourceRowNumber}</td>
                        <td className="py-2 px-3 font-bold text-slate-900">{o.fullName || '—'}</td>
                        <td className="py-2 px-3 text-slate-600">{o.gender || '—'}</td>
                        <td className="py-2 px-3">
                          {o.status === 'imported' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              <CheckCircle2 className="w-3 h-3" />
                              Imported
                            </span>
                          )}
                          {o.status === 'skipped_duplicate' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                              <AlertTriangle className="w-3 h-3" />
                              Duplicate
                            </span>
                          )}
                          {o.status === 'failed' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-800">
                              <XCircle className="w-3 h-3" />
                              Failed
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-teal-800">
                          {o.registrationNumber || '—'}
                        </td>
                        <td className="py-2 px-3 text-slate-600 leading-snug">
                          {o.reason || (o.status === 'imported' ? 'Yabitswe neza.' : '—')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* FIXED FOOTER */}
        <div className="shrink-0 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] text-slate-500">
            {step === 'preview' && (
              <span>
                Will import: <strong className="text-emerald-700 font-mono">{summary.readyCount}</strong>
                {summary.skippedDuplicateCount > 0 && ` • Skip duplicates: ${summary.skippedDuplicateCount}`}
                {summary.errorCount > 0 && ` • Errors: ${summary.errorCount}`}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {step === 'upload' && (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
              >
                Reka (Cancel)
              </button>
            )}

            {step === 'preview' && (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isImporting}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmImport()}
                  disabled={isImporting || summary.readyCount === 0 || !academicYear.trim() || !confirmClassYear}
                  data-testid="confirm-bulk-import-btn"
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isImporting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Iri kubika...</span>
                    </>
                  ) : (
                    <>
                      <FileUp className="w-4 h-4" />
                      <span>Confirm Import ({summary.readyCount})</span>
                    </>
                  )}
                </button>
              </>
            )}

            {step === 'results' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setStep('upload');
                    setDraftRows([]);
                    setSelectedFileName('');
                    setImportResult(null);
                    setConfirmClassYear(false);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                >
                  Import Another File
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white shadow-sm cursor-pointer"
                >
                  Byarangiye (Done)
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
