import React, {
  useState,
  useEffect,
  useRef
} from 'react';
import {
  ShieldAlert,
  Undo2,
  Redo2,
  Save,
  RotateCcw,
  Eye,
  X,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Merge,
  Split,
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Type,
  Table as TableIcon,
  LayoutTemplate,
  BookOpen,
  History,
  CheckCircle2,
  AlertCircle,
  Loader2,
  GripVertical,
  Columns,
  Rows,
  Square,
  Edit3,
  Copy,
  MoveLeft,
  MoveRight,
  MoveUp,
  MoveDown,
  IndentIncrease,
  IndentDecrease,
  AlertTriangle,
  Check
} from 'lucide-react';
import {
  useAuth
} from '../context/AuthContext';
import {
  ALLOWED_FONT_FAMILIES,
  DEFAULT_TEMPLATE_LABELS,
  TEMPLATE_LABEL_META,
  addCustomSectionBlock,
  applyCbcDisplayModeToTemplate,
  applyTableBordersPreset,
  buildCellInlineStyle,
  cloneTemplateConfig,
  createDefaultLessonPlanTemplate,
  deleteCustomSectionBlock,
  deleteTableColumn,
  deleteTableRow,
  deleteTemplateLabel,
  duplicateCustomOrCoreSectionBlock,
  duplicateTableRow,
  getCachedTemplateSync,
  insertTableColumn,
  insertTableRow,
  loadLessonPlanTemplate,
  loadTemplateHistory,
  mergeSelectedCells,
  moveCellContent,
  moveTableColumn,
  moveTableRow,
  moveTemplateSection,
  resetLessonPlanTemplateToDefault,
  resizeTableColumn,
  resizeTableRowHeight,
  restoreTemplateVersion,
  saveLessonPlanTemplate,
  setTableColumnAlignment,
  setTableColumnBounds,
  setTableRowMinHeight,
  splitTableCell,
  unmergeTableCell,
  type CbcDisplayMode,
  type LessonPlanTemplateConfig,
  type TableBorderPreset,
  type TableBorderScope,
  type TemplateBorderSide,
  type TemplateBorderStyle,
  type TemplateCellStyle,
  type TemplateHistoryEntry,
  type TemplateLabelKey,
  type TemplateSectionId,
  type TemplateTableId,
  getSamplePreviewLessonPlan,
  resolveAllTemplateLabels,
  resolveCustomBlockText,
  resolveTemplateCellContent
} from '../services/lessonPlanTemplateService';
import {
  getLessonPlanLabels
} from '../services/lessonPlanExportService';
import {
  getCachedCbcLibrarySync,
  loadCbcCompetencesLibrary,
  subscribeToCbcLibrary,
  type CbcCompetencesLibrary
} from '../services/cbcCompetencesService';
import {
  LessonPlanDocument,
  PrintLessonPlanModal
} from './PrintLessonPlanModal';
import {
  AdminCbcCompetencesPanel
} from './AdminCurriculumManager';

type ToolTab = 'layout' | 'format' | 'labels' | 'cbc';
type LabelLangTab = 'en' | 'rw' | 'fr';
type BorderSideKey = 'top' | 'right' | 'bottom' | 'left';

interface SelectedCellCoord {
  tableId: TemplateTableId;
  rowId: string;
  colId: string;
}

const TABLE_OPTIONS: Array<{ id: TemplateTableId; label: string }> = [
  { id: 'activities_table', label: 'Teaching Activities (4 cols)' },
  { id: 'meta_grid', label: 'Identification Table (8 cols)' },
  { id: 'context_table', label: 'Context & Objectives' },
  { id: 'evaluation_table', label: "Teacher's Self-Evaluation" }
];

const BORDER_STYLES: Array<{ value: TemplateBorderStyle; label: string }> = [
  { value: 'solid', label: 'Solid' },
  { value: 'dashed', label: 'Dashed' },
  { value: 'dotted', label: 'Dotted' },
  { value: 'double', label: 'Double' },
  { value: 'none', label: 'None' }
];

const MAX_UNDO_STACK = 40;

export const AdminLessonPlanTemplateDesigner: React.FC = () => {
  const { user, isAdmin } = useAuth();
  const actorEmail = (user?.email || '').trim() || 'admin';

  const [savedTemplate, setSavedTemplate] = useState<LessonPlanTemplateConfig>(() => getCachedTemplateSync());
  const [draft, setDraft] = useState<LessonPlanTemplateConfig>(() => cloneTemplateConfig(getCachedTemplateSync()));
  const [undoStack, setUndoStack] = useState<LessonPlanTemplateConfig[]>([]);
  const [redoStack, setRedoStack] = useState<LessonPlanTemplateConfig[]>([]);
  const [isDirty, setIsDirty] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [saveNote, setSaveNote] = useState('');

  const [toolTab, setToolTab] = useState<ToolTab>('layout');
  const [labelLangTab, setLabelLangTab] = useState<LabelLangTab>('en');
  const [mobilePane, setMobilePane] = useState<'tools' | 'canvas'>('tools');
  const [canvasMode, setCanvasMode] = useState<'interactive' | 'preview'>('interactive');

  const [activeTableId, setActiveTableId] = useState<TemplateTableId>('activities_table');
  const [activeSectionId, setActiveSectionId] = useState<TemplateSectionId>('activities_table');
  const [selectedCells, setSelectedCells] = useState<SelectedCellCoord[]>([
    { tableId: 'activities_table', rowId: 'act_stage_intro', colId: 'c_cbc' }
  ]);
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [formatScope, setFormatScope] = useState<'cell' | 'section'>('cell');
  const [addSectionModal, setAddSectionModal] = useState<{
    blockKind: 'heading' | 'subheading' | 'text';
    position: 'before' | 'after';
    anchorSectionId: string;
    text: string;
    textRw: string;
    textFr: string;
  } | null>(null);

  const [cbcLibrary, setCbcLibrary] = useState<CbcCompetencesLibrary>(() => getCachedCbcLibrarySync());
  const [showFullPreviewModal, setShowFullPreviewModal] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [historyEntries, setHistoryEntries] = useState<TemplateHistoryEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Drag state for columns, rows, & sections with visual drop targets
  const [dragColId, setDragColId] = useState<string | null>(null);
  const [dragOverColId, setDragOverColId] = useState<string | null>(null);
  const [dragRowId, setDragRowId] = useState<string | null>(null);
  const [dragOverRowId, setDragOverRowId] = useState<string | null>(null);
  const [dragSectionId, setDragSectionId] = useState<TemplateSectionId | null>(null);
  const [dragOverSectionId, setDragOverSectionId] = useState<TemplateSectionId | null>(null);

  // Selected heading key for independent HeadingEditingToolbar
  const [selectedLabelKey, setSelectedLabelKey] = useState<TemplateLabelKey | null>(null);

  // Modals for text editing & delete confirmation
  const [textEditorTarget, setTextEditorTarget] = useState<TextEditorModalTarget | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ConfirmDeleteRequest | null>(null);

  // Live drag-resize indicator tooltip
  const [resizeHint, setResizeHint] = useState<string | null>(null);

  // Column boundary vertical resize pointer tracking
  const resizeStateRef = useRef<{
    tableId: TemplateTableId;
    colId: string;
    startX: number;
    startWidthPct: number;
    tablePixelWidth: number;
  } | null>(null);

  // Row boundary horizontal resize pointer tracking
  const rowResizeStateRef = useRef<{
    tableId: TemplateTableId;
    rowId: string;
    startY: number;
    startHeightPx: number;
  } | null>(null);

  // Layout & independent scroll containers (prevents sticky header overlap & trapped scrollbars)
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const leftPanelScrollRef = useRef<HTMLDivElement | null>(null);
  const rightPanelScrollRef = useRef<HTMLDivElement | null>(null);
  const [stickyTopPx, setStickyTopPx] = useState(16);
  const [useIndependentDesktopScroll, setUseIndependentDesktopScroll] = useState(true);

  const samplePlan = useRef(getSamplePreviewLessonPlan()).current;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const measureHeaderOffset = () => {
      const stickyHeader = document.querySelector<HTMLElement>('[data-testid="top-header-sticky-group"]');
      let nextTop = 16;
      if (stickyHeader) {
        const pos = window.getComputedStyle(stickyHeader).position;
        if (pos === 'sticky' || pos === 'fixed') {
          const rect = stickyHeader.getBoundingClientRect();
          if (rect.height > 0) {
            nextTop = Math.round(rect.height) + 12;
          }
        }
      }
      setStickyTopPx(nextTop);
      setUseIndependentDesktopScroll(window.innerHeight - nextTop - 16 >= 320);
    };

    measureHeaderOffset();
    window.addEventListener('resize', measureHeaderOffset);

    let observer: ResizeObserver | null = null;
    const stickyHeader = document.querySelector<HTMLElement>('[data-testid="top-header-sticky-group"]');
    if (stickyHeader && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measureHeaderOffset);
      observer.observe(stickyHeader);
    }

    return () => {
      window.removeEventListener('resize', measureHeaderOffset);
      observer?.disconnect();
    };
  }, []);

  useEffect(() => {
    if (leftPanelScrollRef.current) {
      leftPanelScrollRef.current.scrollTop = 0;
    }
  }, [toolTab]);

  useEffect(() => {
    if (rightPanelScrollRef.current) {
      rightPanelScrollRef.current.scrollTop = 0;
    }
  }, [canvasMode]);

  const handleSwitchMobilePane = (nextPane: 'tools' | 'canvas') => {
    setMobilePane(nextPane);
    if (typeof window !== 'undefined' && workspaceRef.current) {
      const rect = workspaceRef.current.getBoundingClientRect();
      if (rect.top < stickyTopPx) {
        const targetY = Math.max(0, window.scrollY + rect.top - stickyTopPx);
        window.scrollTo({ top: targetY, behavior: 'smooth' });
      }
    }
  };

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    let active = true;
    const unsubCbc = subscribeToCbcLibrary((nextLib) => setCbcLibrary(nextLib));
    void Promise.all([loadLessonPlanTemplate(), loadCbcCompetencesLibrary()])
      .then(([tplRes, cbcRes]) => {
        if (!active) return;
        setSavedTemplate(tplRes.template);
        setDraft(cloneTemplateConfig(tplRes.template));
        setCbcLibrary(cbcRes.library);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      unsubCbc();
    };
  }, [isAdmin]);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const rs = resizeStateRef.current;
      if (rs && rs.tablePixelWidth > 0) {
        const dxPct = ((e.clientX - rs.startX) / rs.tablePixelWidth) * 100;
        const nextWidth = Math.max(4, Math.min(85, Number((rs.startWidthPct + dxPct).toFixed(1))));
        setResizeHint(`Column width: ${Math.round(nextWidth)}%`);
        setDraft((prev) => ({
          ...prev,
          tables: {
            ...prev.tables,
            [rs.tableId]: resizeTableColumn(prev.tables[rs.tableId], rs.colId, nextWidth)
          }
        }));
        setIsDirty(true);
        return;
      }

      const rrs = rowResizeStateRef.current;
      if (rrs) {
        const dy = e.clientY - rrs.startY;
        const nextHeight = Math.max(22, Math.min(400, Math.round(rrs.startHeightPx + dy)));
        setResizeHint(`Row height: ${nextHeight}px`);
        setDraft((prev) => ({
          ...prev,
          tables: {
            ...prev.tables,
            [rrs.tableId]: resizeTableRowHeight(prev.tables[rrs.tableId], rrs.rowId, nextHeight)
          }
        }));
        setIsDirty(true);
      }
    };
    const onPointerUp = () => {
      if (resizeStateRef.current || rowResizeStateRef.current) {
        resizeStateRef.current = null;
        rowResizeStateRef.current = null;
        setResizeHint(null);
      }
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, []);

  if (!isAdmin) {
    return (
      <div
        data-testid="template-designer-access-denied"
        className="bg-white rounded-2xl border border-red-200 p-8 text-center space-y-3"
      >
        <ShieldAlert className="w-10 h-10 text-red-600 mx-auto" />
        <h3 className="text-base font-bold text-slate-900">
          Administrator Access Required
        </h3>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          Only the verified administrator can access or modify the Lesson Plan Template Designer.
        </p>
      </div>
    );
  }

  const pushDraftChange = (updater: (prev: LessonPlanTemplateConfig) => LessonPlanTemplateConfig) => {
    setUndoStack((u) => [...u.slice(-(MAX_UNDO_STACK - 1)), cloneTemplateConfig(draft)]);
    setRedoStack([]);
    setDraft((prev) => updater(cloneTemplateConfig(prev)));
    setIsDirty(true);
    setFeedback(null);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, cloneTemplateConfig(draft)]);
    setDraft(previous);
    setIsDirty(true);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, cloneTemplateConfig(draft)]);
    setDraft(next);
    setIsDirty(true);
  };

  const handleCancelChanges = () => {
    setDraft(cloneTemplateConfig(savedTemplate));
    setUndoStack([]);
    setRedoStack([]);
    setIsDirty(false);
    setFeedback({ type: 'success', message: 'Unsaved template edits discarded.' });
  };

  const handleSaveChanges = async () => {
    setSaving(true);
    setFeedback(null);
    const result = await saveLessonPlanTemplate(
      draft,
      actorEmail,
      saveNote.trim() || 'Customized template in Admin Designer'
    );
    setSaving(false);
    if (result.success) {
      setSavedTemplate(result.template);
      setDraft(cloneTemplateConfig(result.template));
      setUndoStack([]);
      setRedoStack([]);
      setIsDirty(false);
      setSaveNote('');
      setFeedback({
        type: 'success',
        message: `Template v${result.template.version} saved! Preview, PDF, Word, Print, and the Lesson Preparation form now use this approved layout.`
      });
    } else {
      setFeedback({
        type: 'error',
        message: result.error || 'Could not save template to Firestore.'
      });
    }
  };

  const handleConfirmResetDefault = async () => {
    setShowResetConfirm(false);
    setSaving(true);
    setFeedback(null);
    const result = await resetLessonPlanTemplateToDefault(actorEmail);
    setSaving(false);
    if (result.success) {
      setSavedTemplate(result.template);
      setDraft(cloneTemplateConfig(result.template));
      setUndoStack([]);
      setRedoStack([]);
      setIsDirty(false);
      setFeedback({
        type: 'success',
        message: `Default Lesson Plan Template restored (saved as v${result.template.version}) with full-width horizontal row borders.`
      });
    } else {
      // Even if Firestore write fails offline, allow local restore in editor preview
      const def = createDefaultLessonPlanTemplate(actorEmail);
      setDraft(def);
      setIsDirty(true);
      setFeedback({
        type: 'error',
        message: result.error || 'Could not persist reset to Firestore; restored locally in editor.'
      });
    }
  };

  const handleOpenHistory = async () => {
    setShowHistoryDrawer(true);
    setLoadingHistory(true);
    const entries = await loadTemplateHistory();
    setHistoryEntries(entries);
    setLoadingHistory(false);
  };

  const handleRestoreVersion = async (entry: TemplateHistoryEntry) => {
    setSaving(true);
    setFeedback(null);
    const res = await restoreTemplateVersion(entry, actorEmail);
    setSaving(false);
    if (res.success) {
      setSavedTemplate(res.template);
      setDraft(cloneTemplateConfig(res.template));
      setUndoStack([]);
      setRedoStack([]);
      setIsDirty(false);
      setShowHistoryDrawer(false);
      setFeedback({
        type: 'success',
        message: `Restored version ${entry.version} (saved as v${res.template.version}).`
      });
    } else {
      setFeedback({ type: 'error', message: res.error || 'Could not restore template version.' });
    }
  };

  const activeTable = draft.tables[activeTableId];
  const primaryCoord =
    selectedCells.find((c) => c.tableId === activeTableId) ||
    (activeTable.rows[0] && activeTable.columns[0]
      ? { tableId: activeTableId, rowId: activeTable.rows[0].id, colId: activeTable.columns[0].id }
      : null);

  const selectedCell = primaryCoord
    ? activeTable.rows.find((r) => r.id === primaryCoord.rowId)?.cells[primaryCoord.colId] || null
    : null;
  const selectedRow = primaryCoord
    ? activeTable.rows.find((r) => r.id === primaryCoord.rowId) || null
    : null;
  const selectedCol = primaryCoord
    ? activeTable.columns.find((c) => c.id === primaryCoord.colId) || null
    : null;
  const activeSection = draft.sections.find((s) => s.id === activeSectionId) || draft.sections[0];

  const handleCellClick = (tableId: TemplateTableId, rowId: string, colId: string, e: React.MouseEvent) => {
    setActiveTableId(tableId);
    setActiveSectionId(tableId);
    const isMulti = multiSelectMode || e.shiftKey || e.metaKey || e.ctrlKey;
    if (isMulti) {
      setSelectedCells((prev) => {
        const sameTable = prev.filter((c) => c.tableId === tableId);
        const exists = sameTable.some((c) => c.rowId === rowId && c.colId === colId);
        if (exists) {
          return sameTable.length > 1 ? sameTable.filter((c) => !(c.rowId === rowId && c.colId === colId)) : sameTable;
        }
        return [...sameTable, { tableId, rowId, colId }];
      });
    } else {
      setSelectedCells([{ tableId, rowId, colId }]);
    }
  };

  const applyStylePatch = (patch: Partial<TemplateCellStyle>) => {
    if (formatScope === 'section') {
      pushDraftChange((prev) => ({
        ...prev,
        sections: prev.sections.map((s) =>
          s.id === activeSectionId
            ? { ...s, style: { ...(s.style || {}), ...patch } }
            : s
        )
      }));
      return;
    }

    const targets = selectedCells.filter((c) => c.tableId === activeTableId);
    if (targets.length === 0) return;

    pushDraftChange((prev) => {
      const tbl = prev.tables[activeTableId];
      const nextRows = tbl.rows.map((row) => {
        const rowTargets = targets.filter((t) => t.rowId === row.id);
        if (rowTargets.length === 0) return row;
        const nextCells = { ...row.cells };
        for (const t of rowTargets) {
          const cur = nextCells[t.colId];
          if (!cur) continue;
          nextCells[t.colId] = {
            ...cur,
            style: { ...(cur.style || {}), ...patch }
          };
        }
        return { ...row, cells: nextCells };
      });
      return {
        ...prev,
        tables: {
          ...prev.tables,
          [activeTableId]: { ...tbl, rows: nextRows }
        }
      };
    });
  };

  const applyBorderPatch = (side: BorderSideKey | 'all', patch: Partial<TemplateBorderSide>) => {
    const targets = selectedCells.filter((c) => c.tableId === activeTableId);
    if (targets.length === 0) return;
    pushDraftChange((prev) => {
      const tbl = prev.tables[activeTableId];
      const sides: BorderSideKey[] = side === 'all' ? ['top', 'right', 'bottom', 'left'] : [side];
      const nextRows = tbl.rows.map((row) => {
        const rowTargets = targets.filter((t) => t.rowId === row.id);
        if (rowTargets.length === 0) return row;
        const nextCells = { ...row.cells };
        for (const t of rowTargets) {
          const cur = nextCells[t.colId];
          if (!cur) continue;
          const nextBorders = { ...(cur.style?.borders || {}) };
          for (const sk of sides) {
            const existing: TemplateBorderSide = nextBorders[sk] ?? {
              visible: prev.page.borderStyle !== 'none' && prev.page.borderWidthPx > 0,
              widthPx: prev.page.borderWidthPx,
              style: prev.page.borderStyle,
              color: prev.page.borderColor
            };
            nextBorders[sk] = { ...existing, ...patch };
          }
          nextCells[t.colId] = {
            ...cur,
            style: { ...(cur.style || {}), borders: nextBorders }
          };
        }
        return { ...row, cells: nextCells };
      });
      return { ...prev, tables: { ...prev.tables, [activeTableId]: { ...tbl, rows: nextRows } } };
    });
  };

  const currentStyle: TemplateCellStyle =
    formatScope === 'section'
      ? activeSection?.style || {}
      : selectedCell?.style || {};

  const getLabelValue = (key: TemplateLabelKey): string => {
    if (labelLangTab === 'rw') return draft.labelOverridesRw?.[key] || '';
    if (labelLangTab === 'fr') return draft.labelOverridesFr?.[key] || '';
    return draft.labels[key] ?? DEFAULT_TEMPLATE_LABELS[key];
  };

  const setLabelValue = (key: TemplateLabelKey, value: string) => {
    pushDraftChange((prev) => {
      if (labelLangTab === 'rw') {
        return { ...prev, labelOverridesRw: { ...(prev.labelOverridesRw || {}), [key]: value } };
      }
      if (labelLangTab === 'fr') {
        return { ...prev, labelOverridesFr: { ...(prev.labelOverridesFr || {}), [key]: value } };
      }
      return { ...prev, labels: { ...prev.labels, [key]: value } };
    });
  };

  const handleMergeSelection = () => {
    const targets = selectedCells.filter((c) => c.tableId === activeTableId);
    const res = mergeSelectedCells(activeTable, targets);
    if (res.error) {
      setFeedback({ type: 'error', message: res.error });
      return;
    }
    pushDraftChange((prev) => ({
      ...prev,
      tables: { ...prev.tables, [activeTableId]: res.table }
    }));
    setMultiSelectMode(false);
    setFeedback({ type: 'success', message: 'Selected cells merged cleanly.' });
  };

  const handleUnmergeOrSplit = (direction?: 'horizontal' | 'vertical') => {
    if (!primaryCoord) return;
    pushDraftChange((prev) => ({
      ...prev,
      tables: {
        ...prev.tables,
        [activeTableId]: direction
          ? splitTableCell(prev.tables[activeTableId], primaryCoord.rowId, primaryCoord.colId, direction)
          : unmergeTableCell(prev.tables[activeTableId], primaryCoord.rowId, primaryCoord.colId)
      }
    }));
  };

  const handleApplyBorderPreset = (scope: TableBorderScope, preset: TableBorderPreset, side: TemplateBorderSide) => {
    const targets = selectedCells.filter((c) => c.tableId === activeTableId);
    pushDraftChange((prev) => ({
      ...prev,
      tables: {
        ...prev.tables,
        [activeTableId]: applyTableBordersPreset(
          prev.tables[activeTableId],
          scope,
          preset,
          side,
          targets,
          prev.page
        )
      }
    }));
  };

  const handleMoveContent = (direction: 'left' | 'right' | 'up' | 'down') => {
    if (!primaryCoord) return;
    const res = moveCellContent(activeTable, { rowId: primaryCoord.rowId, colId: primaryCoord.colId }, direction);
    if (res.error) {
      setFeedback({ type: 'error', message: res.error });
      return;
    }
    pushDraftChange((prev) => ({
      ...prev,
      tables: { ...prev.tables, [activeTableId]: res.table }
    }));
    if (res.targetCoord) {
      setSelectedCells([{ tableId: activeTableId, ...res.targetCoord }]);
    }
    setFeedback({ type: 'success', message: `Content moved ${direction} safely (swapped without losing any text).` });
  };

  const openCellTextEditor = (rowId: string, colId: string) => {
    const tbl = draft.tables[activeTableId];
    const row = tbl.rows.find((r) => r.id === rowId);
    const cell = row?.cells[colId];
    if (!cell) return;

    if (cell.binding?.startsWith('label:')) {
      const labelKey = cell.binding.slice('label:'.length) as TemplateLabelKey;
      const meta = TEMPLATE_LABEL_META.find((m) => m.key === labelKey);
      setTextEditorTarget({
        title: `Edit Heading: ${meta?.label || labelKey}`,
        subtitle: 'Changes apply across Preview, Print, PDF, and Word (.docx).',
        text: draft.labels[labelKey] ?? DEFAULT_TEMPLATE_LABELS[labelKey],
        textRw: draft.labelOverridesRw?.[labelKey] || '',
        textFr: draft.labelOverridesFr?.[labelKey] || '',
        showTranslations: true,
        multiline: meta?.multiline,
        onSave: ({ text, textRw, textFr }) => {
          pushDraftChange((prev) => {
            const nextDeleted = { ...(prev.deletedLabels || {}) };
            delete nextDeleted[labelKey];
            return {
              ...prev,
              labels: { ...prev.labels, [labelKey]: text },
              labelOverridesRw: { ...(prev.labelOverridesRw || {}), [labelKey]: textRw || '' },
              labelOverridesFr: { ...(prev.labelOverridesFr || {}), [labelKey]: textFr || '' },
              deletedLabels: nextDeleted
            };
          });
          setFeedback({ type: 'success', message: `Updated "${meta?.label || labelKey}".` });
        }
      });
      return;
    }

    const resolvedCurrent = resolveTemplateCellContent(
      cell,
      samplePlan,
      'en',
      resolvedPreviewLabels,
      draft,
      cbcLibrary
    );
    const isDynamic = Boolean(cell.binding && !['static_text', 'empty'].includes(cell.binding));
    setTextEditorTarget({
      title: isDynamic ? 'Set Custom Static Text for Cell' : 'Edit Cell Text',
      subtitle: isDynamic
        ? 'Note: Dynamic lesson data cells display teachers’ entered content unless replaced with static text.'
        : 'Updates this cell across all previews and exports.',
      text: cell.staticText ?? (isDynamic ? '' : resolvedCurrent.text || ''),
      multiline: true,
      onSave: ({ text }) => {
        pushDraftChange((prev) => {
          const t = prev.tables[activeTableId];
          return {
            ...prev,
            tables: {
              ...prev.tables,
              [activeTableId]: {
                ...t,
                rows: t.rows.map((r) =>
                  r.id === rowId
                    ? {
                        ...r,
                        cells: {
                          ...r.cells,
                          [colId]: {
                            ...r.cells[colId],
                            binding: isDynamic ? (text.trim() ? 'static_text' : r.cells[colId].binding) : 'static_text',
                            staticText: text
                          }
                        }
                      }
                    : r
                )
              }
            }
          };
        });
      }
    });
  };

  const openHeadingEditor = (key: TemplateLabelKey) => {
    const meta = TEMPLATE_LABEL_META.find((m) => m.key === key);
    setSelectedLabelKey(key);
    setTextEditorTarget({
      title: `Edit Heading: ${meta?.label || key}`,
      subtitle: 'Edit wording independently in English, Kinyarwanda, and French.',
      text: draft.labels[key] ?? DEFAULT_TEMPLATE_LABELS[key],
      textRw: draft.labelOverridesRw?.[key] || '',
      textFr: draft.labelOverridesFr?.[key] || '',
      showTranslations: true,
      multiline: meta?.multiline,
      onSave: ({ text, textRw, textFr }) => {
        pushDraftChange((prev) => {
          const nextDeleted = { ...(prev.deletedLabels || {}) };
          delete nextDeleted[key];
          return {
            ...prev,
            labels: { ...prev.labels, [key]: text },
            labelOverridesRw: { ...(prev.labelOverridesRw || {}), [key]: textRw || '' },
            labelOverridesFr: { ...(prev.labelOverridesFr || {}), [key]: textFr || '' },
            deletedLabels: nextDeleted
          };
        });
      }
    });
  };

  const requestDeleteHeading = (key: TemplateLabelKey) => {
    const meta = TEMPLATE_LABEL_META.find((m) => m.key === key);
    setConfirmDelete({
      title: `Delete "${meta?.label || key}" permanently?`,
      description: 'This heading/label will be permanently removed from the Lesson Plan editor, Preview, Print, PDF, and Word exports. Save your template to keep this change.',
      confirmLabel: 'Delete Permanently',
      onConfirm: () => {
        pushDraftChange((prev) => deleteTemplateLabel(prev, key));
        setSelectedLabelKey((cur) => (cur === key ? null : cur));
        setFeedback({ type: 'success', message: `Permanently removed "${meta?.label || key}". Click Save to persist.` });
      }
    });
  };

  const updateHeadingStyle = (key: TemplateLabelKey, patch: Partial<TemplateCellStyle>) => {
    pushDraftChange((prev) => ({
      ...prev,
      labelStyles: {
        ...(prev.labelStyles || {}),
        [key]: { ...(prev.labelStyles?.[key] || {}), ...patch }
      }
    }));
  };

  const openCustomBlockEditor = (sectionId: string) => {
    const sec = draft.sections.find((s) => s.id === sectionId);
    if (!sec || !sec.isCustomBlock) return;
    setTextEditorTarget({
      title: `Edit ${sec.blockKind === 'text' ? 'Text Block' : sec.blockKind === 'subheading' ? 'Subheading / Label' : 'Heading'}: ${sec.label}`,
      subtitle: 'Custom element renders identically in Editor, Preview, Print, PDF, and Word (.docx).',
      text: sec.text || '',
      textRw: sec.textRw || '',
      textFr: sec.textFr || '',
      showTranslations: true,
      multiline: sec.blockKind === 'text',
      onSave: ({ text, textRw, textFr }) => {
        const clean = text.trim();
        if (!clean) {
          setFeedback({ type: 'error', message: 'Text cannot be empty. Use Delete to remove this element.' });
          return;
        }
        pushDraftChange((prev) => ({
          ...prev,
          sections: prev.sections.map((s) =>
            s.id === sectionId
              ? { ...s, text: clean, textRw: textRw?.trim() || undefined, textFr: textFr?.trim() || undefined, label: clean.slice(0, 48) }
              : s
          )
        }));
        setFeedback({ type: 'success', message: `Updated "${clean.slice(0, 40)}". Click Save to persist.` });
      }
    });
  };

  const isTableSectionId = (id: string): id is TemplateTableId =>
    id === 'meta_grid' || id === 'context_table' || id === 'activities_table' || id === 'evaluation_table';

  const selectAndScrollToSection = (sectionId: string, options?: { switchToCanvasOnMobile?: boolean }) => {
    setActiveSectionId(sectionId);
    if (isTableSectionId(sectionId)) {
      setActiveTableId(sectionId);
      const tbl = draft.tables[sectionId];
      if (tbl?.rows[0] && tbl?.columns[0]) {
        const hasSel = selectedCells.some((c) => c.tableId === sectionId);
        if (!hasSel) {
          setSelectedCells([{ tableId: sectionId, rowId: tbl.rows[0].id, colId: tbl.columns[0].id }]);
        }
      }
    }
    if (options?.switchToCanvasOnMobile) {
      setMobilePane('canvas');
    }
    setCanvasMode('interactive');
    setTimeout(() => {
      const container = rightPanelScrollRef.current;
      const targetEl = document.querySelector<HTMLElement>(`[data-section-card-id="${sectionId}"]`);
      if (targetEl) {
        if (container && useIndependentDesktopScroll && window.innerWidth >= 1280) {
          const cRect = container.getBoundingClientRect();
          const tRect = targetEl.getBoundingClientRect();
          const nextTop = container.scrollTop + (tRect.top - cRect.top) - 12;
          container.scrollTo({ top: Math.max(0, nextTop), behavior: 'smooth' });
        } else {
          const rect = targetEl.getBoundingClientRect();
          const y = Math.max(0, window.scrollY + rect.top - stickyTopPx - 12);
          window.scrollTo({ top: y, behavior: 'smooth' });
        }
      }
    }, 40);
  };

  const openAddSectionDialog = (
    anchorSectionId?: string,
    position: 'before' | 'after' = 'after',
    defaultKind: 'heading' | 'subheading' | 'text' = 'subheading'
  ) => {
    const fallbackAnchor =
      anchorSectionId ||
      activeSectionId ||
      draft.sections[0]?.id ||
      '__top__';
    setAddSectionModal({
      blockKind: defaultKind,
      position,
      anchorSectionId: fallbackAnchor === 'footer_note' ? '__bottom__' : fallbackAnchor,
      text: '',
      textRw: '',
      textFr: ''
    });
  };

  const handleConfirmAddSection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addSectionModal) return;
    const clean = addSectionModal.text.trim();
    if (!clean) {
      setFeedback({ type: 'error', message: 'Please enter a title or text for the new section.' });
      return;
    }
    let createdId = '';
    pushDraftChange((prev) => {
      const anchor = addSectionModal.anchorSectionId;
      const res = addCustomSectionBlock(prev, {
        blockKind: addSectionModal.blockKind,
        text: clean,
        textRw: addSectionModal.textRw.trim() || undefined,
        textFr: addSectionModal.textFr.trim() || undefined,
        label: clean.slice(0, 48),
        beforeSectionId:
          anchor !== '__top__' && anchor !== '__bottom__' && addSectionModal.position === 'before'
            ? anchor
            : undefined,
        afterSectionId:
          anchor !== '__top__' && anchor !== '__bottom__' && addSectionModal.position === 'after'
            ? anchor
            : undefined,
        position: anchor === '__top__' ? 'before' : anchor === '__bottom__' ? 'after' : addSectionModal.position
      });
      createdId = res.newSectionId;
      return res.config;
    });
    setAddSectionModal(null);
    if (createdId) {
      setActiveSectionId(createdId);
      setTimeout(() => selectAndScrollToSection(createdId), 60);
    }
    setFeedback({ type: 'success', message: `Added section "${clean.slice(0, 40)}". Click Save Changes to persist.` });
  };

  const openSectionEditModal = (sectionId: string) => {
    if (sectionId === 'footer_note') {
      openFooterNoteEditor();
      return;
    }
    const sec = draft.sections.find((s) => s.id === sectionId);
    if (!sec) return;
    if (sec.isCustomBlock) {
      openCustomBlockEditor(sectionId);
      return;
    }
    if (sec.id === 'title') {
      openHeadingEditor('docTitle');
      return;
    }
    setTextEditorTarget({
      title: `Rename Section: ${sec.label}`,
      subtitle: 'Updates this section label in the Designer Outline. Save changes to keep permanently.',
      text: sec.label,
      showTranslations: false,
      multiline: false,
      onSave: ({ text }) => {
        const clean = text.trim();
        if (!clean) {
          setFeedback({ type: 'error', message: 'Section name cannot be empty.' });
          return;
        }
        pushDraftChange((prev) => ({
          ...prev,
          sections: prev.sections.map((s) =>
            s.id === sectionId ? { ...s, label: clean.slice(0, 100) } : s
          )
        }));
        setFeedback({ type: 'success', message: `Renamed section to "${clean.slice(0, 40)}".` });
      }
    });
  };

  const requestDeleteSection = (sectionId: string) => {
    if (sectionId === 'footer_note') {
      requestDeleteFooterNote();
      return;
    }
    const sec = draft.sections.find((s) => s.id === sectionId);
    if (!sec) return;
    setConfirmDelete({
      title: `Delete "${sec.label}" permanently?`,
      description: sec.isCustomBlock
        ? 'This custom section will be permanently removed from the Designer, Preview, Print, PDF, and Word exports. Saved Lesson Plans will NOT lose any data.'
        : 'This section will be permanently removed from the Lesson Plan template across Preview, Print, PDF, and Word exports (no Soft Delete / no Restore). Teachers’ saved Lesson Plan data will NOT be deleted. Click Save Changes to persist.',
      confirmLabel: 'Delete Permanently',
      onConfirm: () => {
        pushDraftChange((prev) => deleteCustomSectionBlock(prev, sectionId));
        if (activeSectionId === sectionId) {
          const remaining = draft.sections.filter((s) => s.id !== sectionId);
          const nextSec = remaining[0];
          if (nextSec) {
            setActiveSectionId(nextSec.id);
            if (isTableSectionId(nextSec.id)) {
              setActiveTableId(nextSec.id);
            } else {
              const firstRemainingTable = remaining.find((s) => isTableSectionId(s.id));
              if (firstRemainingTable && isTableSectionId(firstRemainingTable.id)) {
                setActiveTableId(firstRemainingTable.id);
              }
            }
          }
        }
        setFeedback({ type: 'success', message: `Permanently removed "${sec.label}". Click Save Changes to persist.` });
      }
    });
  };

  const openFooterNoteEditor = () => {
    setTextEditorTarget({
      title: 'Edit Document Footer Note',
      subtitle: 'Displayed at the bottom of the Final Document (Preview, Print, PDF, Word).',
      text: draft.labels.standardNote || '',
      textRw: draft.labelOverridesRw?.standardNote || '',
      textFr: draft.labelOverridesFr?.standardNote || '',
      showTranslations: true,
      multiline: true,
      onSave: ({ text, textRw, textFr }) => {
        const clean = text.trim();
        pushDraftChange((prev) => {
          const nextDeleted = { ...(prev.deletedLabels || {}) };
          delete nextDeleted.standardNote;
          return {
            ...prev,
            deletedLabels: nextDeleted,
            labels: { ...prev.labels, standardNote: clean },
            labelOverridesRw: { ...(prev.labelOverridesRw || {}), standardNote: textRw?.trim() || '' },
            labelOverridesFr: { ...(prev.labelOverridesFr || {}), standardNote: textFr?.trim() || '' },
            page: { ...prev.page, showStandardNote: Boolean(clean) }
          };
        });
        setFeedback({ type: 'success', message: clean ? 'Updated Footer Note. Click Save Changes to persist.' : 'Footer Note cleared.' });
      }
    });
  };

  const requestDeleteFooterNote = () => {
    setConfirmDelete({
      title: 'Delete Document Footer Note permanently?',
      description: 'Removes the optional Footer Note permanently from Preview, Print, PDF, and Word exports. Click Save Changes to persist.',
      confirmLabel: 'Delete Permanently',
      onConfirm: () => {
        pushDraftChange((prev) => {
          const cleaned = deleteTemplateLabel(prev, 'standardNote');
          return { ...cleaned, page: { ...cleaned.page, showStandardNote: false } };
        });
        setFeedback({ type: 'success', message: 'Permanently removed Footer Note. Click Save Changes to persist.' });
      }
    });
  };

  const openNewCustomElementModal = (blockKind: 'heading' | 'subheading' | 'text') => {
    openAddSectionDialog(
      blockKind === 'heading' || blockKind === 'subheading'
        ? (draft.sections.some((s) => s.id === 'title') ? 'title' : draft.sections[0]?.id || '__top__')
        : '__bottom__',
      'after',
      blockKind
    );
  };

  const resolvedPreviewLabels = resolveAllTemplateLabels(draft, 'en', getLessonPlanLabels('en'));

  const renderInteractiveTableEditor = () => {
    const tbl = activeTable;
    const isSelected = (rowId: string, colId: string) =>
      selectedCells.some((c) => c.tableId === activeTableId && c.rowId === rowId && c.colId === colId);

    return (
      <div className="space-y-3" data-testid="template-interactive-grid">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-slate-800">{tbl.title}</span>
            <span className="text-slate-500">
              {tbl.columns.length} cols × {tbl.rows.length} rows
            </span>
            {resizeHint && (
              <span className="px-2 py-0.5 rounded bg-teal-700 text-white font-mono text-[10.5px] font-bold">
                {resizeHint}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {primaryCoord && (
              <button
                type="button"
                onClick={() => openCellTextEditor(primaryCoord.rowId, primaryCoord.colId)}
                data-testid="canvas-edit-cell-btn"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-teal-700 text-white hover:bg-teal-600 cursor-pointer"
                title="Edit text of selected cell"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Cell</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMultiSelectMode((v) => !v)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                multiSelectMode
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
              }`}
              title="Tap multiple cells to merge them (or hold Shift + Click on desktop)"
            >
              {multiSelectMode ? `Multi-Select ON (${selectedCells.filter((c) => c.tableId === activeTableId).length})` : 'Multi-Select'}
            </button>
            <button
              type="button"
              onClick={handleMergeSelection}
              disabled={selectedCells.filter((c) => c.tableId === activeTableId).length < 2}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white border border-slate-300 text-slate-700 hover:bg-teal-50 hover:border-teal-400 disabled:opacity-40 cursor-pointer"
              title="Merge selected cells"
            >
              <Merge className="w-3.5 h-3.5" />
              <span>Merge</span>
            </button>
            <button
              type="button"
              onClick={() => handleUnmergeOrSplit()}
              disabled={!selectedCell || ((selectedCell.colSpan || 1) <= 1 && (selectedCell.rowSpan || 1) <= 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white border border-slate-300 text-slate-700 hover:bg-amber-50 hover:border-amber-400 disabled:opacity-40 cursor-pointer"
              title="Unmerge selected merged cell"
            >
              <Split className="w-3.5 h-3.5" />
              <span>Unmerge</span>
            </button>
          </div>
        </div>

        {/* Quick Move Content & Indent Bar (Zero Data Loss) */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-white border border-slate-200 rounded-xl px-3 py-1.5">
          <div className="flex flex-wrap items-center gap-1">
            <span className="font-bold text-slate-600 mr-1">Move Content (Swap Safely):</span>
            <button
              type="button"
              onClick={() => handleMoveContent('left')}
              data-testid="move-content-left"
              className="p-1 rounded border border-slate-300 hover:bg-teal-50 cursor-pointer"
              title="Swap content with cell on the left"
            >
              <MoveLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleMoveContent('right')}
              data-testid="move-content-right"
              className="p-1 rounded border border-slate-300 hover:bg-teal-50 cursor-pointer"
              title="Swap content with cell on the right"
            >
              <MoveRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleMoveContent('up')}
              data-testid="move-content-up"
              className="p-1 rounded border border-slate-300 hover:bg-teal-50 cursor-pointer"
              title="Swap content with cell above"
            >
              <MoveUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleMoveContent('down')}
              data-testid="move-content-down"
              className="p-1 rounded border border-slate-300 hover:bg-teal-50 cursor-pointer"
              title="Swap content with cell below"
            >
              <MoveDown className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center gap-1">
            <span className="font-bold text-slate-600 mr-0.5">Indent:</span>
            <button
              type="button"
              onClick={() => applyStylePatch({ indentPx: Math.max(0, (selectedCell?.style?.indentPx || 0) - 6) })}
              className="p-1 rounded border border-slate-300 hover:bg-slate-100 cursor-pointer"
              title="Decrease indent"
            >
              <IndentDecrease className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => applyStylePatch({ indentPx: Math.min(72, (selectedCell?.style?.indentPx || 0) + 6) })}
              className="p-1 rounded border border-slate-300 hover:bg-slate-100 cursor-pointer"
              title="Increase indent"
            >
              <IndentIncrease className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono text-[10px] text-slate-500 w-7 text-center">
              {selectedCell?.style?.indentPx || 0}px
            </span>
          </div>
        </div>

        <p className="text-[11px] text-slate-500">
          <strong>Click</strong> to select • <strong>Double-click</strong> to edit wording • Drag <strong>column headers</strong> or <strong>row handles (R1, R2…)</strong> to reorder • Drag <strong>vertical</strong> or <strong>horizontal borders</strong> to resize live.
        </p>

        <div className="overflow-x-auto border border-slate-300 rounded-xl bg-white p-3">
          {/* Draggable / Resizable column header & row bar */}
          <table
            className="border-collapse table-fixed mx-auto min-w-[540px]"
            style={{ width: `${draft.page.tableWidthPct || 100}%`, fontFamily: draft.page.fontFamily }}
          >
            <colgroup>
              <col style={{ width: '50px' }} />
              {tbl.columns.map((col) => (
                <col key={`hdr-col-${col.id}`} style={{ width: `${col.widthPct}%` }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                <th className="bg-slate-100 border border-slate-300 p-1 text-[10px] text-slate-500 font-semibold">
                  #
                </th>
                {tbl.columns.map((col, cIdx) => {
                  const isActiveCol = primaryCoord?.colId === col.id;
                  const isDropTarget = dragOverColId === col.id && dragColId !== col.id;
                  return (
                    <th
                      key={col.id}
                      draggable
                      onDragStart={() => setDragColId(col.id)}
                      onDragEnd={() => {
                        setDragColId(null);
                        setDragOverColId(null);
                      }}
                      onDragOver={(e) => {
                        if (!dragColId) return;
                        e.preventDefault();
                        setDragOverColId(col.id);
                      }}
                      onDragLeave={() => setDragOverColId((cur) => (cur === col.id ? null : cur))}
                      onDrop={() => {
                        if (dragColId && dragColId !== col.id) {
                          pushDraftChange((prev) => ({
                            ...prev,
                            tables: {
                              ...prev.tables,
                              [activeTableId]: moveTableColumn(prev.tables[activeTableId], dragColId, cIdx)
                            }
                          }));
                        }
                        setDragColId(null);
                        setDragOverColId(null);
                      }}
                      className={`relative border border-slate-300 px-2 py-1.5 text-[10px] select-none cursor-grab active:cursor-grabbing transition-all ${
                        isDropTarget
                          ? 'bg-teal-200 ring-2 ring-inset ring-teal-700'
                          : dragColId === col.id
                            ? 'opacity-50 bg-slate-200'
                            : isActiveCol
                              ? 'bg-teal-100 text-teal-950 font-bold'
                              : 'bg-slate-100 text-slate-700 font-semibold'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-0.5 truncate">
                          <GripVertical className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate">{col.label}</span>
                        </span>
                        <span className="font-mono text-[9.5px] text-slate-600 shrink-0">
                          {Math.round(col.widthPct)}%
                        </span>
                      </div>
                      {/* Vertical column border drag-resize handle (mouse + touch) */}
                      {cIdx < tbl.columns.length - 1 && (
                        <div
                          role="separator"
                          aria-orientation="vertical"
                          aria-label={`Resize ${col.label} column`}
                          data-testid={`col-resize-handle-${col.id}`}
                          onPointerDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            e.currentTarget.setPointerCapture?.(e.pointerId);
                            const tableEl = e.currentTarget.closest('table');
                            const rect = tableEl?.getBoundingClientRect();
                            if (!rect) return;
                            resizeStateRef.current = {
                              tableId: activeTableId,
                              colId: col.id,
                              startX: e.clientX,
                              startWidthPct: col.widthPct,
                              tablePixelWidth: Math.max(200, rect.width - 50)
                            };
                          }}
                          className="absolute top-0 right-[-4px] h-full w-2.5 cursor-col-resize hover:bg-teal-500/70 active:bg-teal-600 z-20 touch-none"
                          title="Drag left or right to resize column width"
                        />
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {tbl.rows.map((row, rIdx) => {
                const isActiveRow = primaryCoord?.rowId === row.id;
                const isRowDropTarget = dragOverRowId === row.id && dragRowId !== row.id;
                const effectiveRowH = row.heightPx || row.minHeightPx;
                return (
                  <tr
                    key={row.id}
                    style={effectiveRowH ? { height: `${effectiveRowH}px` } : undefined}
                    className={isRowDropTarget ? 'outline-2 outline-teal-600' : dragRowId === row.id ? 'opacity-50' : ''}
                  >
                    {/* Draggable row handle + horizontal row resize handle */}
                    <td
                      draggable
                      onDragStart={() => setDragRowId(row.id)}
                      onDragEnd={() => {
                        setDragRowId(null);
                        setDragOverRowId(null);
                      }}
                      onDragOver={(e) => {
                        if (!dragRowId) return;
                        e.preventDefault();
                        setDragOverRowId(row.id);
                      }}
                      onDragLeave={() => setDragOverRowId((cur) => (cur === row.id ? null : cur))}
                      onDrop={() => {
                        if (dragRowId && dragRowId !== row.id) {
                          pushDraftChange((prev) => ({
                            ...prev,
                            tables: {
                              ...prev.tables,
                              [activeTableId]: moveTableRow(prev.tables[activeTableId], dragRowId, rIdx)
                            }
                          }));
                        }
                        setDragRowId(null);
                        setDragOverRowId(null);
                      }}
                      className={`relative border border-slate-300 text-center text-[10px] font-mono select-none cursor-grab active:cursor-grabbing ${
                        isRowDropTarget
                          ? 'bg-teal-200 text-teal-950 font-bold'
                          : isActiveRow
                            ? 'bg-teal-100 text-teal-900 font-bold'
                            : 'bg-slate-50 text-slate-500'
                      }`}
                      title="Drag up or down to reorder row"
                    >
                      <div className="flex flex-col items-center justify-center">
                        <GripVertical className="w-2.5 h-2.5 text-slate-400" />
                        <span>R{rIdx + 1}</span>
                        {effectiveRowH && <span className="text-[8px]">{effectiveRowH}px</span>}
                      </div>
                      {/* Horizontal border drag handle to adjust row height live (mouse + touch) */}
                      <div
                        role="separator"
                        aria-orientation="horizontal"
                        aria-label={`Resize row ${rIdx + 1} height`}
                        data-testid={`row-resize-handle-${row.id}`}
                        onPointerDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          e.currentTarget.setPointerCapture?.(e.pointerId);
                          const tr = e.currentTarget.closest('tr');
                          const startHeightPx = row.heightPx || row.minHeightPx || tr?.getBoundingClientRect().height || 36;
                          rowResizeStateRef.current = {
                            tableId: activeTableId,
                            rowId: row.id,
                            startY: e.clientY,
                            startHeightPx: Math.round(startHeightPx)
                          };
                        }}
                        className="absolute bottom-[-4px] left-0 w-full h-2.5 cursor-row-resize hover:bg-teal-500/70 active:bg-teal-600 z-20 touch-none"
                        title="Drag up or down to resize row height"
                      />
                    </td>
                    {tbl.columns.map((col, cIdx) => {
                      const cell = row.cells[col.id];
                      if (!cell || cell.hiddenByMerge) return null;
                      const content = resolveTemplateCellContent(
                        cell,
                        samplePlan,
                        'en',
                        resolvedPreviewLabels,
                        draft,
                        cbcLibrary
                      );
                      const labelOverrideKey = cell.binding?.startsWith('label:')
                        ? (cell.binding.slice('label:'.length) as TemplateLabelKey)
                        : undefined;
                      const mergedStyle = labelOverrideKey && draft.labelStyles?.[labelOverrideKey]
                        ? { ...(cell.style || {}), ...draft.labelStyles[labelOverrideKey] }
                        : cell.style;
                      const inlineStyle = buildCellInlineStyle(mergedStyle, draft.page, {
                        isPrintCompact: true,
                        defaultBg: row.kind === 'header' ? '#f1f5f9' : '#ffffff',
                        defaultPadding: '5px'
                      });
                      const sel = isSelected(row.id, col.id);

                      return (
                        <td
                          key={cell.id}
                          colSpan={cell.colSpan > 1 ? cell.colSpan : undefined}
                          rowSpan={cell.rowSpan > 1 ? cell.rowSpan : undefined}
                          onClick={(e) => {
                            handleCellClick(activeTableId, row.id, col.id, e);
                            if (labelOverrideKey) setSelectedLabelKey(labelOverrideKey);
                          }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            handleCellClick(activeTableId, row.id, col.id, e);
                            openCellTextEditor(row.id, col.id);
                          }}
                          style={{
                            ...(inlineStyle as React.CSSProperties),
                            outline: sel ? '2px solid #0f766e' : undefined,
                            outlineOffset: sel ? '-2px' : undefined,
                            cursor: 'pointer',
                            position: 'relative'
                          }}
                          data-testid={`designer-cell-${activeTableId}-${row.id}-${col.id}`}
                        >
                          {content.kind === 'cbc_block' && content.cbc ? (
                            <div className="space-y-1 text-[7.5pt] leading-tight">
                              {content.cbc.genericHeading && (
                                <div className="font-bold">{content.cbc.genericHeading}</div>
                              )}
                              {content.cbc.genericEntries.slice(0, 2).map((en) => (
                                <div key={en.title}>
                                  <strong>• {en.title}:</strong> {en.explanation}
                                </div>
                              ))}
                              {content.cbc.crossCuttingHeading && (
                                <div className="font-bold pt-0.5">{content.cbc.crossCuttingHeading}</div>
                              )}
                              {content.cbc.crossCuttingEntries.slice(0, 1).map((en) => (
                                <div key={en.title}>
                                  <strong>• {en.title}:</strong> {en.explanation}
                                </div>
                              ))}
                            </div>
                          ) : content.kind === 'stage_timing' ? (
                            <div>
                              {content.stageLabel && <div className="font-bold">{content.stageLabel}</div>}
                              {content.stageDuration && <div className="font-normal">({content.stageDuration})</div>}
                            </div>
                          ) : content.kind === 'class_size' ? (
                            <div>
                              <div>{content.classSizeTotal}</div>
                              {content.classSizeBreakdown && (
                                <div className="text-[7pt] text-slate-700">{content.classSizeBreakdown}</div>
                              )}
                            </div>
                          ) : (
                            content.text || (
                              <span className="text-slate-300 italic">
                                {labelOverrideKey && (draft.deletedLabels?.[labelOverrideKey] || !(labelOverrideKey in draft.labels)) ? '' : '(empty)'}
                              </span>
                            )
                          )}
                          {/* Inline vertical border drag handle inside body rows too */}
                          {cIdx + (cell.colSpan || 1) < tbl.columns.length && (
                            <div
                              role="separator"
                              aria-orientation="vertical"
                              onPointerDown={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                e.currentTarget.setPointerCapture?.(e.pointerId);
                                const tableEl = e.currentTarget.closest('table');
                                const rect = tableEl?.getBoundingClientRect();
                                if (!rect) return;
                                const rightColIdx = cIdx + (cell.colSpan || 1) - 1;
                                const targetCol = tbl.columns[rightColIdx];
                                resizeStateRef.current = {
                                  tableId: activeTableId,
                                  colId: targetCol.id,
                                  startX: e.clientX,
                                  startWidthPct: targetCol.widthPct,
                                  tablePixelWidth: Math.max(200, rect.width - 50)
                                };
                              }}
                              className="absolute top-0 right-[-3px] h-full w-2 cursor-col-resize hover:bg-teal-500/40 z-10 touch-none"
                              title="Drag vertical border to resize column"
                            />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Editable Custom Headings & Text Blocks quick strip */}
        {draft.sections.some((s) => s.isCustomBlock) && (
          <div className="space-y-1.5 pt-1">
            <div className="text-[10.5px] font-bold uppercase tracking-wide text-slate-600">
              Added Custom Headings &amp; Text Blocks
            </div>
            {draft.sections
              .filter((s) => s.isCustomBlock)
              .map((blk) => (
                <div
                  key={blk.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg border border-teal-200 bg-teal-50/50 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <span className="text-[9.5px] uppercase font-bold text-teal-800 mr-1.5">
                      {blk.blockKind}
                    </span>
                    <span className="font-semibold text-slate-900 truncate">
                      {resolveCustomBlockText(blk, 'en') || blk.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openCustomBlockEditor(blk.id)}
                      className="px-2 py-1 rounded bg-white border border-slate-300 text-[10.5px] font-bold hover:bg-teal-50 cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        pushDraftChange((prev) => duplicateCustomOrCoreSectionBlock(prev, blk.id).config)
                      }
                      className="px-2 py-1 rounded bg-white border border-slate-300 text-[10.5px] font-bold hover:bg-slate-100 cursor-pointer"
                    >
                      Dup
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDelete({
                          title: `Delete "${blk.label}"?`,
                          description: 'This custom block will be removed from the template.',
                          onConfirm: () => pushDraftChange((prev) => deleteCustomSectionBlock(prev, blk.id))
                        })
                      }
                      className="px-2 py-1 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[10.5px] font-bold hover:bg-rose-100 cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className="space-y-5 min-w-0"
      style={{ scrollMarginTop: `${stickyTopPx}px` }}
      data-testid="admin-lesson-plan-template-designer"
    >
      {/* Header & Main Action Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4 min-w-0">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
              <LayoutTemplate className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                Lesson Plan Template Designer
              </h2>
              <p className="text-xs text-slate-600 mt-0.5 max-w-2xl">
                Customize headings, table rows/columns, borders, merges, column widths, formatting, section order, and automatic CBC display across Preview, PDF, Word (.docx), Print, and the teacher editor.
              </p>
              <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px] text-slate-500">
                <span className="font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded">
                  Template v{draft.version}
                </span>
                <span>CBC Mode: <strong>{draft.cbcDisplayMode === 'per_stage' ? 'Per Stage (Full Borders)' : draft.cbcDisplayMode === 'repeat_all' ? 'Repeat All (Full Borders)' : 'Merged Block'}</strong></span>
                {isDirty && (
                  <span className="font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                    Unsaved changes
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              data-testid="template-undo-btn"
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
              title="Undo last change"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Undo</span>
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              data-testid="template-redo-btn"
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
              title="Redo change"
            >
              <Redo2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Redo</span>
            </button>
            <button
              type="button"
              onClick={() => void handleOpenHistory()}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
              title="View previous template versions"
            >
              <History className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">History</span>
            </button>
            <button
              type="button"
              onClick={() => setShowFullPreviewModal(true)}
              data-testid="template-preview-modal-btn"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 text-xs font-bold text-teal-900 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview Final Document</span>
            </button>
            <button
              type="button"
              onClick={() => setShowResetConfirm(true)}
              disabled={saving}
              data-testid="template-reset-default-btn"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-bold text-amber-900 disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset to Default</span>
            </button>
            {isDirty && (
              <button
                type="button"
                onClick={handleCancelChanges}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleSaveChanges()}
              disabled={saving}
              data-testid="template-save-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </div>

        {isDirty && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-slate-100">
            <label htmlFor="tpl-save-note" className="text-[11px] font-bold text-slate-600 shrink-0">
              Version note (optional):
            </label>
            <input
              id="tpl-save-note"
              type="text"
              value={saveNote}
              onChange={(e) => setSaveNote(e.target.value)}
              placeholder="e.g. Updated border thickness and column widths"
              className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
            />
          </div>
        )}

        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            data-testid="template-designer-feedback"
            className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-semibold ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
          <span>Loading Lesson Plan Template...</span>
        </div>
      ) : (
        <>
          {/* Full Lesson Plan Navigation Outline (Header -> End -> Footer) */}
          <div
            data-testid="full-document-outline"
            style={{ scrollMarginTop: `${stickyTopPx}px` }}
            className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4 shadow-xs space-y-2.5 min-w-0"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-extrabold uppercase tracking-wide text-slate-900 flex items-center gap-1.5">
                  <LayoutTemplate className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span>Full Lesson Plan Outline ({draft.sections.length} Sections + Footer)</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Click any section to jump directly to it and edit, add, reorder, or permanently delete.
                </p>
              </div>
              <button
                type="button"
                data-testid="outline-add-section-btn"
                onClick={() => openAddSectionDialog(draft.sections[0]?.id || '__top__', 'before', 'heading')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Section</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {draft.sections.map((sec, sIdx) => {
                const isActive = activeSectionId === sec.id;
                const badge =
                  sec.id === 'header_bar'
                    ? 'Header'
                    : sec.id === 'title'
                      ? 'Title'
                      : isTableSectionId(sec.id)
                        ? 'Table'
                        : sec.blockKind === 'text'
                          ? 'Text'
                          : 'Custom';
                return (
                  <div
                    key={`nav-${sec.id}`}
                    data-testid={`outline-item-${sec.id}`}
                    className={`inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-lg border text-[11px] transition-colors max-w-full ${
                      isActive
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-teal-400'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectAndScrollToSection(sec.id, { switchToCanvasOnMobile: true })}
                      className="inline-flex items-center gap-1.5 font-bold cursor-pointer min-w-0 text-left"
                    >
                      <span className={`font-mono text-[10px] ${isActive ? 'text-teal-200' : 'text-slate-400'}`}>
                        {sIdx + 1}.
                      </span>
                      <span className="truncate max-w-[160px] sm:max-w-[200px]">{sec.label}</span>
                      <span className={`text-[9px] uppercase px-1 py-0.5 rounded font-semibold shrink-0 ${
                        isActive ? 'bg-teal-800 text-teal-100' : 'bg-white border border-slate-200 text-slate-500'
                      }`}>
                        {badge}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openAddSectionDialog(sec.id, 'after', 'subheading')}
                      title={`Add section after "${sec.label}"`}
                      data-testid={`outline-add-after-${sec.id}`}
                      className={`p-0.5 rounded cursor-pointer ${isActive ? 'hover:bg-teal-600 text-white' : 'hover:bg-teal-100 text-teal-700'}`}
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openSectionEditModal(sec.id)}
                      title={`Edit "${sec.label}"`}
                      data-testid={`outline-edit-${sec.id}`}
                      className={`p-0.5 rounded cursor-pointer ${isActive ? 'hover:bg-teal-600 text-white' : 'hover:bg-slate-200 text-slate-600'}`}
                    >
                      <Edit3 className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => requestDeleteSection(sec.id)}
                      title={`Permanently delete "${sec.label}"`}
                      data-testid={`outline-delete-${sec.id}`}
                      className={`p-0.5 rounded cursor-pointer ${isActive ? 'hover:bg-rose-500 text-white' : 'hover:bg-rose-100 text-rose-600'}`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}

              {/* Footer Note Entry */}
              <div
                data-testid="outline-item-footer_note"
                className={`inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-lg border text-[11px] transition-colors ${
                  activeSectionId === 'footer_note'
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-teal-400'
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectAndScrollToSection('footer_note', { switchToCanvasOnMobile: true })}
                  className="inline-flex items-center gap-1.5 font-bold cursor-pointer"
                >
                  <span className={`font-mono text-[10px] ${activeSectionId === 'footer_note' ? 'text-teal-200' : 'text-slate-400'}`}>
                    {draft.sections.length + 1}.
                  </span>
                  <span>Footer Note</span>
                  <span className={`text-[9px] uppercase px-1 py-0.5 rounded font-semibold ${
                    activeSectionId === 'footer_note'
                      ? 'bg-teal-800 text-teal-100'
                      : draft.page.showStandardNote && !draft.deletedLabels?.standardNote && draft.labels.standardNote
                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                        : 'bg-white border border-slate-200 text-slate-500'
                  }`}>
                    Footer
                  </span>
                </button>
                <button
                  type="button"
                  onClick={openFooterNoteEditor}
                  title="Edit Footer Note"
                  data-testid="outline-edit-footer_note"
                  className={`p-0.5 rounded cursor-pointer ${activeSectionId === 'footer_note' ? 'hover:bg-teal-600 text-white' : 'hover:bg-slate-200 text-slate-600'}`}
                >
                  <Edit3 className="w-3 h-3" />
                </button>
                {!draft.deletedLabels?.standardNote && (
                  <button
                    type="button"
                    onClick={requestDeleteFooterNote}
                    title="Permanently delete Footer Note"
                    data-testid="outline-delete-footer_note"
                    className={`p-0.5 rounded cursor-pointer ${activeSectionId === 'footer_note' ? 'hover:bg-rose-500 text-white' : 'hover:bg-rose-100 text-rose-600'}`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Mobile / Tablet switcher between Tools and Canvas */}
          <div
            className="flex xl:hidden bg-white p-1 rounded-xl border border-slate-200 gap-1"
            style={{ scrollMarginTop: `${stickyTopPx}px` }}
          >
            <button
              type="button"
              onClick={() => handleSwitchMobilePane('tools')}
              className={`flex-1 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                mobilePane === 'tools' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              Toolbar &amp; Settings
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMobilePane('canvas')}
              className={`flex-1 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                mobilePane === 'canvas' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              Visual Editor &amp; Preview
            </button>
          </div>

          <div
            ref={workspaceRef}
            style={
              {
                '--designer-sticky-top': `${stickyTopPx}px`,
                scrollMarginTop: `${stickyTopPx}px`
              } as React.CSSProperties
            }
            className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start min-w-0"
          >
            {/* LEFT PANEL: Word-like Editing Toolbar */}
            <div
              data-testid="template-designer-left-panel"
              style={{ scrollMarginTop: `${stickyTopPx}px` }}
              className={`xl:col-span-5 min-w-0 w-full bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col ${
                useIndependentDesktopScroll
                  ? 'xl:sticky xl:top-[var(--designer-sticky-top)] xl:max-h-[calc(100dvh-var(--designer-sticky-top)-1rem)]'
                  : ''
              } ${mobilePane === 'canvas' ? 'hidden xl:flex' : ''}`}
            >
              {/* Tool tabs */}
              <div className="shrink-0 grid grid-cols-4 border-b border-slate-200 bg-slate-50 text-[11px] font-bold rounded-t-2xl overflow-hidden sticky top-[var(--designer-sticky-top)] z-20 xl:static xl:z-auto">
                <button
                  type="button"
                  onClick={() => setToolTab('layout')}
                  className={`py-2.5 px-1.5 flex items-center justify-center gap-1 border-b-2 cursor-pointer ${
                    toolTab === 'layout' ? 'border-teal-700 text-teal-900 bg-white' : 'border-transparent text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <TableIcon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Tables</span>
                </button>
                <button
                  type="button"
                  onClick={() => setToolTab('format')}
                  className={`py-2.5 px-1.5 flex items-center justify-center gap-1 border-b-2 cursor-pointer ${
                    toolTab === 'format' ? 'border-teal-700 text-teal-900 bg-white' : 'border-transparent text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Type className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Format</span>
                </button>
                <button
                  type="button"
                  onClick={() => setToolTab('labels')}
                  className={`py-2.5 px-1.5 flex items-center justify-center gap-1 border-b-2 cursor-pointer ${
                    toolTab === 'labels' ? 'border-teal-700 text-teal-900 bg-white' : 'border-transparent text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <LayoutTemplate className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Headings</span>
                </button>
                <button
                  type="button"
                  onClick={() => setToolTab('cbc')}
                  className={`py-2.5 px-1.5 flex items-center justify-center gap-1 border-b-2 cursor-pointer ${
                    toolTab === 'cbc' ? 'border-teal-700 text-teal-900 bg-white' : 'border-transparent text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">CBC</span>
                </button>
              </div>

              <div
                ref={leftPanelScrollRef}
                data-testid="template-designer-left-panel-scroll"
                className={`min-h-0 flex-1 rounded-b-2xl text-xs ${
                  useIndependentDesktopScroll ? 'xl:overflow-y-auto xl:overscroll-contain' : ''
                } ${toolTab === 'cbc' ? 'p-2 sm:p-3' : 'p-4 space-y-5'}`}
              >
                {/* ---------- TAB 1: TABLES, LAYOUT, SECTIONS & CBC MODE ---------- */}
                {toolTab === 'layout' && (
                  <>
                    {/* CBC Display Mode */}
                    <div className="space-y-2 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
                      <div className="font-extrabold text-emerald-950 uppercase tracking-wide text-[11px]">
                        Generic Competences Column Mode (Col 4)
                      </div>
                      <div className="space-y-1.5">
                        {([
                          {
                            mode: 'per_stage' as CbcDisplayMode,
                            title: 'Per Stage — Full Horizontal Borders (Default)',
                            desc: 'Separate cell for Introduction, Development, and Conclusion with complete lines across all 4 columns.'
                          },
                          {
                            mode: 'repeat_all' as CbcDisplayMode,
                            title: 'Repeat Across All Stages — Full Borders',
                            desc: 'Same automatic CBC block shown cleanly inside each of the 3 bordered rows.'
                          },
                          {
                            mode: 'shared_merged' as CbcDisplayMode,
                            title: 'Single Merged Block (rowSpan = 3)',
                            desc: 'Combines column 4 vertically across the 3 stages (optional).'
                          }
                        ]).map((opt) => (
                          <button
                            key={opt.mode}
                            type="button"
                            onClick={() => pushDraftChange((prev) => applyCbcDisplayModeToTemplate(prev, opt.mode))}
                            data-testid={`cbc-mode-${opt.mode}`}
                            className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                              draft.cbcDisplayMode === opt.mode
                                ? 'bg-white border-emerald-600 ring-1 ring-emerald-500'
                                : 'bg-white/70 border-emerald-200 hover:bg-white'
                            }`}
                          >
                            <div className="font-bold text-slate-900 text-[11.5px]">{opt.title}</div>
                            <div className="text-[10.5px] text-slate-600 mt-0.5">{opt.desc}</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Admin-Only Teacher-Hidden Defaults (Shown in Generate / Final Document / Print / PDF / Word) */}
                    <div
                      className="space-y-3 p-3 rounded-xl bg-indigo-50/70 border border-indigo-200"
                      data-testid="admin-only-stage-defaults"
                    >
                      <div>
                        <div className="font-extrabold text-indigo-950 uppercase tracking-wide text-[11px]">
                          Admin-Only Stage Defaults (Hidden from Teacher Form)
                        </div>
                        <p className="text-[10.5px] text-indigo-900/80 mt-0.5 leading-snug">
                          <strong>Timing of Each Stage</strong>, <strong>Description of Teaching and Learning Activities</strong>, and <strong>Generic Competences</strong> are hidden while teachers fill the form and appear automatically after clicking Generate and in Final Document, Print, PDF &amp; Word export.
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        <div className="font-bold text-slate-800 text-[11px]">Timing of Each Stage</div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {([
                            { key: 'introduction', label: 'Intro', placeholder: '5 min' },
                            { key: 'development', label: 'Dev', placeholder: '30 min' },
                            { key: 'conclusion', label: 'Conc', placeholder: '5 min' }
                          ] as const).map((st) => (
                            <label key={st.key} className="block">
                              <span className="block text-[10px] font-semibold text-slate-700 mb-0.5">
                                {st.label}
                              </span>
                              <input
                                type="text"
                                data-testid={`admin-default-timing-${st.key}`}
                                value={draft.adminStageDefaults?.stageTimings?.[st.key] ?? ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  pushDraftChange((prev) => ({
                                    ...prev,
                                    adminStageDefaults: {
                                      ...(prev.adminStageDefaults || {}),
                                      stageTimings: {
                                        ...(prev.adminStageDefaults?.stageTimings || {}),
                                        [st.key]: val
                                      }
                                    }
                                  }));
                                }}
                                placeholder={st.placeholder}
                                className="w-full px-2 py-1.5 rounded-lg border border-indigo-200 bg-white text-[11px] font-medium text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                              />
                            </label>
                          ))}
                        </div>
                      </div>

                      <label className="block space-y-1">
                        <span className="block font-bold text-slate-800 text-[11px]">
                          Description of Teaching and Learning Activities
                        </span>
                        <textarea
                          rows={3}
                          data-testid="admin-default-activities-description"
                          value={draft.adminStageDefaults?.activitiesDescription ?? ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            pushDraftChange((prev) => ({
                              ...prev,
                              adminStageDefaults: {
                                ...(prev.adminStageDefaults || {}),
                                activitiesDescription: val
                              }
                            }));
                          }}
                          placeholder="Default overall description shown automatically in Generated Lesson Plan, Print, PDF & Word..."
                          className="w-full px-2.5 py-2 rounded-lg border border-indigo-200 bg-white text-[11px] text-slate-900 leading-snug focus:outline-none focus:ring-1 focus:ring-indigo-500 resize-y"
                        />
                      </label>
                    </div>

                    {/* Active Table Selector */}
                    <div className="space-y-2">
                      <label className="block font-extrabold uppercase tracking-wide text-[11px] text-slate-700">
                        Active Table to Edit
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {TABLE_OPTIONS.filter((tOpt) => draft.sections.some((s) => s.id === tOpt.id)).map((tOpt) => (
                          <button
                            key={tOpt.id}
                            type="button"
                            onClick={() => {
                              setActiveTableId(tOpt.id);
                              setActiveSectionId(tOpt.id);
                              const tbl = draft.tables[tOpt.id];
                              if (tbl.rows[0] && tbl.columns[0]) {
                                setSelectedCells([{ tableId: tOpt.id, rowId: tbl.rows[0].id, colId: tbl.columns[0].id }]);
                              }
                            }}
                            className={`px-2.5 py-2 rounded-lg border text-left font-bold text-[11px] cursor-pointer ${
                              activeTableId === tOpt.id
                                ? 'bg-teal-700 text-white border-teal-700'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            {tOpt.label}
                          </button>
                        ))}
                        {TABLE_OPTIONS.every((tOpt) => !draft.sections.some((s) => s.id === tOpt.id)) && (
                          <div className="col-span-2 text-[11px] text-slate-500 italic p-2 rounded border border-dashed border-slate-300 bg-slate-50">
                            All table sections have been deleted from this template.
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Row Tools */}
                    <div className="space-y-2 p-3 rounded-xl border border-slate-200 bg-slate-50/60">
                      <div className="flex items-center gap-1.5 font-extrabold uppercase tracking-wide text-[11px] text-slate-800">
                        <Rows className="w-3.5 h-3.5 text-teal-700" />
                        <span>Row Controls</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            pushDraftChange((prev) => ({
                              ...prev,
                              tables: {
                                ...prev.tables,
                                [activeTableId]: insertTableRow(prev.tables[activeTableId], primaryCoord?.rowId || null, 'above', {
                                  label: 'New Row'
                                })
                              }
                            }))
                          }
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-teal-50 font-semibold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Insert Above
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            pushDraftChange((prev) => ({
                              ...prev,
                              tables: {
                                ...prev.tables,
                                [activeTableId]: insertTableRow(prev.tables[activeTableId], primaryCoord?.rowId || null, 'below', {
                                  label: 'New Row'
                                })
                              }
                            }))
                          }
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-teal-50 font-semibold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Insert Below
                        </button>
                        <button
                          type="button"
                          disabled={!primaryCoord}
                          onClick={() =>
                            primaryCoord &&
                            pushDraftChange((prev) => ({
                              ...prev,
                              tables: { ...prev.tables, [activeTableId]: moveTableRow(prev.tables[activeTableId], primaryCoord.rowId, 'up') }
                            }))
                          }
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" /> Move Up
                        </button>
                        <button
                          type="button"
                          disabled={!primaryCoord}
                          onClick={() =>
                            primaryCoord &&
                            pushDraftChange((prev) => ({
                              ...prev,
                              tables: { ...prev.tables, [activeTableId]: moveTableRow(prev.tables[activeTableId], primaryCoord.rowId, 'down') }
                            }))
                          }
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" /> Move Down
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <label className="text-[10.5px] font-semibold text-slate-600 flex items-center gap-1">
                          <span>Height (px):</span>
                          <input
                            type="number"
                            min={0}
                            max={400}
                            placeholder="Auto"
                            value={selectedRow?.heightPx ?? ''}
                            onChange={(e) => {
                              if (!primaryCoord) return;
                              const val = e.target.value ? Number(e.target.value) : undefined;
                              pushDraftChange((prev) => ({
                                ...prev,
                                tables: { ...prev.tables, [activeTableId]: resizeTableRowHeight(prev.tables[activeTableId], primaryCoord.rowId, val) }
                              }));
                            }}
                            className="w-16 px-1.5 py-1 rounded border border-slate-300 bg-white text-xs"
                          />
                        </label>
                        <label className="text-[10.5px] font-semibold text-slate-600 flex items-center gap-1">
                          <span>Min (px):</span>
                          <input
                            type="number"
                            min={0}
                            max={400}
                            placeholder="Auto"
                            value={selectedRow?.minHeightPx ?? ''}
                            onChange={(e) => {
                              if (!primaryCoord) return;
                              const val = e.target.value ? Number(e.target.value) : undefined;
                              pushDraftChange((prev) => ({
                                ...prev,
                                tables: { ...prev.tables, [activeTableId]: setTableRowMinHeight(prev.tables[activeTableId], primaryCoord.rowId, val) }
                              }));
                            }}
                            data-testid="row-min-height-input"
                            className="w-16 px-1.5 py-1 rounded border border-slate-300 bg-white text-xs"
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 pt-1">
                        <button
                          type="button"
                          disabled={!primaryCoord}
                          data-testid="row-duplicate-btn"
                          onClick={() =>
                            primaryCoord &&
                            pushDraftChange((prev) => ({
                              ...prev,
                              tables: { ...prev.tables, [activeTableId]: duplicateTableRow(prev.tables[activeTableId], primaryCoord.rowId) }
                            }))
                          }
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-teal-50 font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" /> Duplicate Row
                        </button>
                        <button
                          type="button"
                          disabled={!primaryCoord || activeTable.rows.length <= 1}
                          data-testid="row-delete-btn"
                          onClick={() => {
                            if (!primaryCoord || !selectedRow) return;
                            const rowToDeleteId = primaryCoord.rowId;
                            const isImportantRow = selectedRow.kind === 'header' || Boolean(selectedRow.stageKey);
                            const rowLabel = selectedRow.stageKey
                              ? `${selectedRow.stageKey.toUpperCase()} stage row`
                              : selectedRow.kind === 'header'
                                ? 'Header row'
                                : 'selected row';
                            setConfirmDelete({
                              title: `Delete ${rowLabel}?`,
                              description: isImportantRow
                                ? 'This is a header or teaching stage row. Deleting it will remove this row from Preview, Print, PDF, and Word exports until you undo or reset.'
                                : 'All cells in this row will be removed from the template. You can use Undo to recover it.',
                              confirmLabel: 'Delete Row',
                              onConfirm: () => {
                                pushDraftChange((prev) => ({
                                  ...prev,
                                  tables: { ...prev.tables, [activeTableId]: deleteTableRow(prev.tables[activeTableId], rowToDeleteId) }
                                }));
                              }
                            });
                          }}
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 font-bold disabled:opacity-40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete Row
                        </button>
                      </div>
                    </div>

                    {/* Column Tools */}
                    <div className="space-y-2 p-3 rounded-xl border border-slate-200 bg-slate-50/60">
                      <div className="flex items-center gap-1.5 font-extrabold uppercase tracking-wide text-[11px] text-slate-800">
                        <Columns className="w-3.5 h-3.5 text-teal-700" />
                        <span>Column Controls</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            pushDraftChange((prev) => ({
                              ...prev,
                              tables: {
                                ...prev.tables,
                                [activeTableId]: insertTableColumn(prev.tables[activeTableId], primaryCoord?.colId || null, 'left', 'Notes')
                              }
                            }))
                          }
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-teal-50 font-semibold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Insert Left
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            pushDraftChange((prev) => ({
                              ...prev,
                              tables: {
                                ...prev.tables,
                                [activeTableId]: insertTableColumn(prev.tables[activeTableId], primaryCoord?.colId || null, 'right', 'Notes')
                              }
                            }))
                          }
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-teal-50 font-semibold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Insert Right
                        </button>
                        <button
                          type="button"
                          disabled={!primaryCoord}
                          onClick={() =>
                            primaryCoord &&
                            pushDraftChange((prev) => ({
                              ...prev,
                              tables: { ...prev.tables, [activeTableId]: moveTableColumn(prev.tables[activeTableId], primaryCoord.colId, 'left') }
                            }))
                          }
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" /> Move Left
                        </button>
                        <button
                          type="button"
                          disabled={!primaryCoord}
                          onClick={() =>
                            primaryCoord &&
                            pushDraftChange((prev) => ({
                              ...prev,
                              tables: { ...prev.tables, [activeTableId]: moveTableColumn(prev.tables[activeTableId], primaryCoord.colId, 'right') }
                            }))
                          }
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          <ArrowRight className="w-3.5 h-3.5" /> Move Right
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <label className="text-[10.5px] font-semibold text-slate-600 flex items-center gap-1">
                          <span>Width (%):</span>
                          <input
                            type="number"
                            min={4}
                            max={85}
                            step={1}
                            value={selectedCol ? Math.round(selectedCol.widthPct) : 25}
                            onChange={(e) => {
                              if (!primaryCoord) return;
                              pushDraftChange((prev) => ({
                                ...prev,
                                tables: { ...prev.tables, [activeTableId]: resizeTableColumn(prev.tables[activeTableId], primaryCoord.colId, Number(e.target.value)) }
                              }));
                            }}
                            className="w-14 px-1.5 py-1 rounded border border-slate-300 bg-white text-xs"
                          />
                        </label>
                        <label className="text-[10.5px] font-semibold text-slate-600 flex items-center gap-1">
                          <span>Min (%):</span>
                          <input
                            type="number"
                            min={4}
                            max={80}
                            placeholder="4"
                            value={selectedCol?.minWidthPct ?? ''}
                            onChange={(e) => {
                              if (!primaryCoord) return;
                              const minVal = e.target.value ? Number(e.target.value) : undefined;
                              pushDraftChange((prev) => ({
                                ...prev,
                                tables: {
                                  ...prev.tables,
                                  [activeTableId]: setTableColumnBounds(prev.tables[activeTableId], primaryCoord.colId, {
                                    minWidthPct: minVal,
                                    maxWidthPct: selectedCol?.maxWidthPct
                                  })
                                }
                              }));
                            }}
                            data-testid="col-min-width-input"
                            className="w-12 px-1.5 py-1 rounded border border-slate-300 bg-white text-xs"
                          />
                        </label>
                        <label className="text-[10.5px] font-semibold text-slate-600 flex items-center gap-1">
                          <span>Max (%):</span>
                          <input
                            type="number"
                            min={5}
                            max={90}
                            placeholder="85"
                            value={selectedCol?.maxWidthPct ?? ''}
                            onChange={(e) => {
                              if (!primaryCoord) return;
                              const maxVal = e.target.value ? Number(e.target.value) : undefined;
                              pushDraftChange((prev) => ({
                                ...prev,
                                tables: {
                                  ...prev.tables,
                                  [activeTableId]: setTableColumnBounds(prev.tables[activeTableId], primaryCoord.colId, {
                                    minWidthPct: selectedCol?.minWidthPct,
                                    maxWidthPct: maxVal
                                  })
                                }
                              }));
                            }}
                            data-testid="col-max-width-input"
                            className="w-12 px-1.5 py-1 rounded border border-slate-300 bg-white text-xs"
                          />
                        </label>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-1">
                          <span className="text-[10.5px] font-semibold text-slate-600 mr-0.5">Align Col:</span>
                          {([
                            { val: 'left' as const, icon: AlignLeft },
                            { val: 'center' as const, icon: AlignCenter },
                            { val: 'right' as const, icon: AlignRight },
                            { val: 'justify' as const, icon: AlignJustify }
                          ]).map((a) => {
                            const Icon = a.icon;
                            return (
                              <button
                                key={a.val}
                                type="button"
                                disabled={!primaryCoord}
                                onClick={() =>
                                  primaryCoord &&
                                  pushDraftChange((prev) => ({
                                    ...prev,
                                    tables: { ...prev.tables, [activeTableId]: setTableColumnAlignment(prev.tables[activeTableId], primaryCoord.colId, a.val) }
                                  }))
                                }
                                title={`Align entire column ${a.val}`}
                                className="p-1.5 rounded bg-white border border-slate-300 hover:bg-teal-50 disabled:opacity-40 cursor-pointer"
                              >
                                <Icon className="w-3 h-3" />
                              </button>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          disabled={!primaryCoord || activeTable.columns.length <= 1}
                          data-testid="col-delete-btn"
                          onClick={() => {
                            if (!primaryCoord || !selectedCol) return;
                            const colToDeleteId = primaryCoord.colId;
                            const colLabel = selectedCol.label || 'selected column';
                            setConfirmDelete({
                              title: `Delete column "${colLabel}"?`,
                              description: 'Deleting this column removes all cells in the column across every row. Remaining column widths will rebalance to 100%. You can undo immediately if needed.',
                              confirmLabel: 'Delete Column',
                              onConfirm: () => {
                                pushDraftChange((prev) => ({
                                  ...prev,
                                  tables: { ...prev.tables, [activeTableId]: deleteTableColumn(prev.tables[activeTableId], colToDeleteId) }
                                }));
                              }
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 font-bold disabled:opacity-40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete Col
                        </button>
                      </div>
                    </div>

                    {/* Global Table & Page Defaults */}
                    <div className="space-y-2.5 p-3 rounded-xl border border-slate-200 bg-white">
                      <div className="font-extrabold uppercase tracking-wide text-[11px] text-slate-800">
                        Page &amp; Default Table Settings
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10.5px] font-bold text-slate-600 mb-0.5">Default Font</label>
                          <select
                            value={draft.page.fontFamily}
                            onChange={(e) => pushDraftChange((prev) => ({ ...prev, page: { ...prev.page, fontFamily: e.target.value } }))}
                            className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs"
                          >
                            {ALLOWED_FONT_FAMILIES.map((f) => (
                              <option key={f.label} value={f.value}>{f.label}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10.5px] font-bold text-slate-600 mb-0.5">Base Font Size (pt)</label>
                          <input
                            type="number"
                            min={6}
                            max={14}
                            step={0.5}
                            value={draft.page.baseFontSizePt}
                            onChange={(e) => pushDraftChange((prev) => ({ ...prev, page: { ...prev.page, baseFontSizePt: Number(e.target.value) } }))}
                            className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10.5px] font-bold text-slate-600 mb-0.5">Table Width (%)</label>
                          <input
                            type="number"
                            min={60}
                            max={100}
                            value={draft.page.tableWidthPct}
                            onChange={(e) => pushDraftChange((prev) => ({ ...prev, page: { ...prev.page, tableWidthPct: Number(e.target.value) } }))}
                            className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10.5px] font-bold text-slate-600 mb-0.5">Orientation</label>
                          <select
                            value={draft.page.defaultOrientation}
                            onChange={(e) =>
                              pushDraftChange((prev) => ({
                                ...prev,
                                page: { ...prev.page, defaultOrientation: e.target.value === 'landscape' ? 'landscape' : 'portrait' }
                              }))
                            }
                            className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs"
                          >
                            <option value="portrait">Portrait (A4)</option>
                            <option value="landscape">Landscape (A4)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10.5px] font-bold text-slate-600 mb-0.5">Border Width (px)</label>
                          <input
                            type="number"
                            min={0}
                            max={4}
                            step={0.5}
                            value={draft.page.borderWidthPx}
                            onChange={(e) => pushDraftChange((prev) => ({ ...prev, page: { ...prev.page, borderWidthPx: Number(e.target.value) } }))}
                            className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10.5px] font-bold text-slate-600 mb-0.5">Border Style</label>
                          <select
                            value={draft.page.borderStyle}
                            onChange={(e) =>
                              pushDraftChange((prev) => ({
                                ...prev,
                                page: { ...prev.page, borderStyle: e.target.value as TemplateBorderStyle }
                              }))
                            }
                            className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs"
                          >
                            {BORDER_STYLES.map((bs) => (
                              <option key={bs.value} value={bs.value}>{bs.label}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <label className="text-[11px] font-bold text-slate-600 flex items-center gap-2">
                          <span>Border Color</span>
                          <input
                            type="color"
                            value={draft.page.borderColor}
                            onChange={(e) => pushDraftChange((prev) => ({ ...prev, page: { ...prev.page, borderColor: e.target.value } }))}
                            className="w-7 h-7 rounded border border-slate-300 cursor-pointer"
                          />
                        </label>
                        <label className={`text-[11px] font-semibold flex items-center gap-1.5 ${draft.deletedLabels?.standardNote ? 'text-slate-400 cursor-not-allowed' : 'text-slate-700 cursor-pointer'}`}>
                          <input
                            type="checkbox"
                            disabled={Boolean(draft.deletedLabels?.standardNote)}
                            checked={Boolean(draft.page.showStandardNote && !draft.deletedLabels?.standardNote)}
                            onChange={(e) => pushDraftChange((prev) => ({ ...prev, page: { ...prev.page, showStandardNote: e.target.checked } }))}
                          />
                          <span>Show Footer Note</span>
                        </label>
                      </div>
                    </div>

                    {/* Section Order & Spacing */}
                    <div className="space-y-2 p-3 rounded-xl border border-slate-200 bg-slate-50/60">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-extrabold uppercase tracking-wide text-[11px] text-slate-800">
                          Section Order &amp; Custom Blocks
                        </span>
                        <div className="flex flex-wrap gap-1">
                          <button
                            type="button"
                            onClick={() => openNewCustomElementModal('heading')}
                            data-testid="add-heading-block-btn"
                            className="inline-flex items-center gap-0.5 px-2 py-1 rounded bg-white border border-slate-300 hover:bg-teal-50 text-[10px] font-bold cursor-pointer"
                          >
                            <Plus className="w-3 h-3" /> Heading
                          </button>
                          <button
                            type="button"
                            onClick={() => openNewCustomElementModal('subheading')}
                            data-testid="add-subheading-block-btn"
                            className="inline-flex items-center gap-0.5 px-2 py-1 rounded bg-white border border-slate-300 hover:bg-teal-50 text-[10px] font-bold cursor-pointer"
                          >
                            <Plus className="w-3 h-3" /> Subheading
                          </button>
                          <button
                            type="button"
                            onClick={() => openNewCustomElementModal('text')}
                            data-testid="add-text-block-btn"
                            className="inline-flex items-center gap-0.5 px-2 py-1 rounded bg-white border border-slate-300 hover:bg-teal-50 text-[10px] font-bold cursor-pointer"
                          >
                            <Plus className="w-3 h-3" /> Text
                          </button>
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        {draft.sections.map((sec, sIdx) => (
                          <div
                            key={sec.id}
                            draggable
                            onDragStart={() => setDragSectionId(sec.id)}
                            onDragEnd={() => {
                              setDragSectionId(null);
                              setDragOverSectionId(null);
                            }}
                            onDragOver={(e) => {
                              e.preventDefault();
                              if (dragSectionId && dragSectionId !== sec.id) setDragOverSectionId(sec.id);
                            }}
                            onDragLeave={() => {
                              if (dragOverSectionId === sec.id) setDragOverSectionId(null);
                            }}
                            onDrop={() => {
                              if (dragSectionId && dragSectionId !== sec.id) {
                                pushDraftChange((prev) => moveTemplateSection(prev, dragSectionId, sIdx));
                              }
                              setDragSectionId(null);
                              setDragOverSectionId(null);
                            }}
                            className={`p-2 rounded-lg border flex items-center justify-between gap-2 text-[11px] cursor-grab transition-all ${
                              dragOverSectionId === sec.id
                                ? 'border-t-4 border-t-teal-600 bg-teal-50/80 border-teal-400'
                                : activeSectionId === sec.id
                                  ? 'bg-teal-50 border-teal-400'
                                  : 'bg-white border-slate-200'
                            }`}
                            onClick={() => setActiveSectionId(sec.id)}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className={`font-bold truncate ${sec.visible ? 'text-slate-900' : 'text-slate-400'}`}>
                                {sec.isCustomBlock ? `[${sec.blockKind || 'text'}] ${sec.label}` : sec.label}
                              </span>
                            </div>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <input
                                type="number"
                                min={0}
                                max={32}
                                title="Spacing below section (px)"
                                value={sec.spacingBottomPx}
                                onChange={(e) =>
                                  pushDraftChange((prev) => ({
                                    ...prev,
                                    sections: prev.sections.map((x) =>
                                      x.id === sec.id ? { ...x, spacingBottomPx: Number(e.target.value) || 0 } : x
                                    )
                                  }))
                                }
                                className="w-10 px-1 py-0.5 rounded border border-slate-300 text-[10px] text-center bg-white"
                              />
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openAddSectionDialog(sec.id, 'after', 'subheading');
                                }}
                                className="p-1 rounded hover:bg-teal-100 text-teal-700 cursor-pointer"
                                title="Add section below"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openSectionEditModal(sec.id);
                                }}
                                className="p-1 rounded hover:bg-teal-100 text-teal-700 cursor-pointer"
                                title="Edit section name or wording"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  pushDraftChange((prev) => duplicateCustomOrCoreSectionBlock(prev, sec.id).config);
                                }}
                                className="p-1 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                                title="Duplicate as custom block"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={sIdx === 0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  pushDraftChange((prev) => moveTemplateSection(prev, sec.id, 'up'));
                                }}
                                className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                                title="Move section up"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={sIdx === draft.sections.length - 1}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  pushDraftChange((prev) => moveTemplateSection(prev, sec.id, 'down'));
                                }}
                                className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                                title="Move section down"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                data-testid={`section-delete-btn-${sec.id}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  requestDeleteSection(sec.id);
                                }}
                                className="p-1 rounded hover:bg-rose-100 text-rose-600 cursor-pointer"
                                title="Delete section permanently"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {/* ---------- TAB 2: TEXT, CELL & BORDER FORMATTING ---------- */}
                {toolTab === 'format' && (
                  <>
                    <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setFormatScope('cell')}
                        className={`flex-1 py-1.5 rounded-md font-bold cursor-pointer ${
                          formatScope === 'cell' ? 'bg-white shadow-xs text-teal-900' : 'text-slate-600'
                        }`}
                      >
                        Selected Cell ({selectedCells.filter((c) => c.tableId === activeTableId).length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormatScope('section')}
                        className={`flex-1 py-1.5 rounded-md font-bold cursor-pointer ${
                          formatScope === 'section' ? 'bg-white shadow-xs text-teal-900' : 'text-slate-600'
                        }`}
                      >
                        Section ({activeSection?.id})
                      </button>
                    </div>

                    <div className="space-y-3 p-3 rounded-xl border border-slate-200 bg-white">
                      <div className="font-extrabold uppercase tracking-wide text-[11px] text-slate-800">
                        Typography &amp; Alignment
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10.5px] font-bold text-slate-600 mb-0.5">Font Family</label>
                          <select
                            value={currentStyle.fontFamily || draft.page.fontFamily}
                            onChange={(e) => applyStylePatch({ fontFamily: e.target.value })}
                            className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs"
                          >
                            {ALLOWED_FONT_FAMILIES.map((f) => (
                              <option key={f.label} value={f.value}>{f.label}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10.5px] font-bold text-slate-600 mb-0.5">Font Size (pt)</label>
                          <input
                            type="number"
                            min={6}
                            max={24}
                            step={0.5}
                            value={currentStyle.fontSizePt ?? draft.page.baseFontSizePt}
                            onChange={(e) => applyStylePatch({ fontSizePt: Number(e.target.value) })}
                            className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => applyStylePatch({ bold: !currentStyle.bold })}
                          className={`p-2 rounded border cursor-pointer ${currentStyle.bold ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-slate-300'}`}
                          title="Bold"
                        >
                          <Bold className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => applyStylePatch({ italic: !currentStyle.italic })}
                          className={`p-2 rounded border cursor-pointer ${currentStyle.italic ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-slate-300'}`}
                          title="Italic"
                        >
                          <Italic className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => applyStylePatch({ underline: !currentStyle.underline })}
                          className={`p-2 rounded border cursor-pointer ${currentStyle.underline ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-slate-300'}`}
                          title="Underline"
                        >
                          <Underline className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-px h-6 bg-slate-200 mx-0.5" />
                        {([
                          { val: 'left' as const, icon: AlignLeft },
                          { val: 'center' as const, icon: AlignCenter },
                          { val: 'right' as const, icon: AlignRight },
                          { val: 'justify' as const, icon: AlignJustify }
                        ]).map((a) => {
                          const Icon = a.icon;
                          return (
                            <button
                              key={a.val}
                              type="button"
                              onClick={() => applyStylePatch({ textAlign: a.val })}
                              className={`p-2 rounded border cursor-pointer ${currentStyle.textAlign === a.val ? 'bg-teal-700 text-white border-teal-700' : 'bg-white border-slate-300'}`}
                              title={`Align ${a.val}`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex items-center justify-between px-2 py-1.5 rounded border border-slate-200 text-[11px] font-semibold">
                          <span>Text Color</span>
                          <input
                            type="color"
                            value={currentStyle.color || '#000000'}
                            onChange={(e) => applyStylePatch({ color: e.target.value })}
                            className="w-6 h-6 rounded cursor-pointer"
                          />
                        </label>
                        <label className="flex items-center justify-between px-2 py-1.5 rounded border border-slate-200 text-[11px] font-semibold">
                          <span>Background</span>
                          <input
                            type="color"
                            value={currentStyle.backgroundColor || '#ffffff'}
                            onChange={(e) => applyStylePatch({ backgroundColor: e.target.value })}
                            className="w-6 h-6 rounded cursor-pointer"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10.5px] font-bold text-slate-600 mb-0.5">Vertical Align</label>
                          <select
                            value={currentStyle.verticalAlign || 'top'}
                            onChange={(e) => applyStylePatch({ verticalAlign: e.target.value as 'top' | 'middle' | 'bottom' })}
                            className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs"
                          >
                            <option value="top">Top</option>
                            <option value="middle">Middle</option>
                            <option value="bottom">Bottom</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10.5px] font-bold text-slate-600 mb-0.5">Text Wrapping</label>
                          <select
                            value={currentStyle.wrap || 'pre-wrap'}
                            onChange={(e) => applyStylePatch({ wrap: e.target.value as 'pre-wrap' | 'normal' | 'nowrap' })}
                            className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs"
                          >
                            <option value="pre-wrap">Wrap (Keep line breaks)</option>
                            <option value="normal">Standard Wrap</option>
                            <option value="nowrap">No Wrap</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10.5px] font-bold text-slate-600 mb-0.5">Line Spacing</label>
                          <input
                            type="number"
                            min={1}
                            max={2.5}
                            step={0.1}
                            value={currentStyle.lineHeight ?? 1.25}
                            onChange={(e) => applyStylePatch({ lineHeight: Number(e.target.value) })}
                            className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10.5px] font-bold text-slate-600 mb-0.5">Paragraph Spacing (px)</label>
                          <input
                            type="number"
                            min={0}
                            max={20}
                            value={currentStyle.paragraphSpacingPx ?? 2}
                            onChange={(e) => applyStylePatch({ paragraphSpacingPx: Number(e.target.value) })}
                            className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs"
                          />
                        </div>
                      </div>

                      {formatScope === 'cell' && (
                        <>
                          <div>
                            <div className="text-[10.5px] font-bold text-slate-600 mb-1">Cell Padding (px)</div>
                            <div className="grid grid-cols-4 gap-1.5">
                              {([
                                { k: 'paddingTopPx' as const, l: 'Top' },
                                { k: 'paddingRightPx' as const, l: 'Right' },
                                { k: 'paddingBottomPx' as const, l: 'Btm' },
                                { k: 'paddingLeftPx' as const, l: 'Left' }
                              ]).map((p) => (
                                <label key={p.k} className="text-[10px] text-slate-500 font-semibold">
                                  {p.l}
                                  <input
                                    type="number"
                                    min={0}
                                    max={30}
                                    value={currentStyle[p.k] ?? 5}
                                    onChange={(e) => applyStylePatch({ [p.k]: Number(e.target.value) })}
                                    className="w-full mt-0.5 px-1.5 py-1 rounded border border-slate-300 text-xs text-slate-900"
                                  />
                                </label>
                              ))}
                            </div>
                          </div>

                          {/* Split, Unmerge, Indent & Safe Content Move */}
                          <div className="space-y-2 pt-2 border-t border-slate-200">
                            <div className="font-extrabold uppercase tracking-wide text-[11px] text-slate-800">
                              Cell Split, Indent &amp; Safe Move
                            </div>
                            <div className="grid grid-cols-3 gap-1.5">
                              <button
                                type="button"
                                disabled={!primaryCoord}
                                onClick={() => handleUnmergeOrSplit('vertical')}
                                data-testid="cell-split-vertical-btn"
                                className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-white border border-slate-300 hover:bg-teal-50 text-[10.5px] font-bold disabled:opacity-40 cursor-pointer"
                              >
                                <Split className="w-3 h-3" /> Split V
                              </button>
                              <button
                                type="button"
                                disabled={!primaryCoord}
                                onClick={() => handleUnmergeOrSplit('horizontal')}
                                data-testid="cell-split-horizontal-btn"
                                className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-white border border-slate-300 hover:bg-teal-50 text-[10.5px] font-bold disabled:opacity-40 cursor-pointer"
                              >
                                <Split className="w-3 h-3 rotate-90" /> Split H
                              </button>
                              <button
                                type="button"
                                disabled={!selectedCell || ((selectedCell.colSpan || 1) <= 1 && (selectedCell.rowSpan || 1) <= 1)}
                                onClick={() => handleUnmergeOrSplit()}
                                className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-white border border-slate-300 hover:bg-amber-50 text-[10.5px] font-bold disabled:opacity-40 cursor-pointer"
                              >
                                Unmerge
                              </button>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1">
                                <span className="text-[10.5px] font-bold text-slate-600">Indent (px):</span>
                                <button
                                  type="button"
                                  onClick={() => applyStylePatch({ indentPx: Math.max(0, (currentStyle.indentPx || 0) - 12) })}
                                  className="p-1 rounded bg-white border border-slate-300 hover:bg-slate-100 cursor-pointer"
                                  title="Decrease indent"
                                >
                                  <IndentDecrease className="w-3.5 h-3.5" />
                                </button>
                                <input
                                  type="number"
                                  min={0}
                                  max={96}
                                  value={currentStyle.indentPx ?? 0}
                                  onChange={(e) => applyStylePatch({ indentPx: Math.max(0, Math.min(96, Number(e.target.value) || 0)) })}
                                  className="w-12 px-1 py-0.5 rounded border border-slate-300 text-xs text-center bg-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => applyStylePatch({ indentPx: Math.min(96, (currentStyle.indentPx || 0) + 12) })}
                                  className="p-1 rounded bg-white border border-slate-300 hover:bg-slate-100 cursor-pointer"
                                  title="Increase indent"
                                >
                                  <IndentIncrease className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="flex items-center gap-0.5">
                                <span className="text-[10px] font-bold text-slate-500 mr-1">Move:</span>
                                <button type="button" onClick={() => handleMoveContent('left')} title="Swap left" className="p-1 rounded border border-slate-300 bg-white hover:bg-teal-50 cursor-pointer"><MoveLeft className="w-3 h-3" /></button>
                                <button type="button" onClick={() => handleMoveContent('right')} title="Swap right" className="p-1 rounded border border-slate-300 bg-white hover:bg-teal-50 cursor-pointer"><MoveRight className="w-3 h-3" /></button>
                                <button type="button" onClick={() => handleMoveContent('up')} title="Swap up" className="p-1 rounded border border-slate-300 bg-white hover:bg-teal-50 cursor-pointer"><MoveUp className="w-3 h-3" /></button>
                                <button type="button" onClick={() => handleMoveContent('down')} title="Swap down" className="p-1 rounded border border-slate-300 bg-white hover:bg-teal-50 cursor-pointer"><MoveDown className="w-3 h-3" /></button>
                              </div>
                            </div>
                          </div>

                          {/* Dedicated Word-Style Border Toolbar */}
                          <WordBorderToolbar
                            defaultBorderWidth={draft.page.borderWidthPx}
                            defaultBorderStyle={draft.page.borderStyle}
                            defaultBorderColor={draft.page.borderColor}
                            onApplyPreset={handleApplyBorderPreset}
                          />

                          {/* Fine-grained Per-Side Cell Borders */}
                          <div className="space-y-2 pt-2 border-t border-slate-200">
                            <div className="flex items-center justify-between">
                              <span className="inline-flex items-center gap-1 font-extrabold uppercase tracking-wide text-[10.5px] text-slate-600">
                                <Square className="w-3 h-3 text-teal-700" />
                                Fine-Tune Selected Cell Sides
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              {(['top', 'right', 'bottom', 'left'] as BorderSideKey[]).map((sk) => {
                                const sideObj = selectedCell?.style?.borders?.[sk];
                                const visible = sideObj ? sideObj.visible && sideObj.style !== 'none' : draft.page.borderStyle !== 'none';
                                return (
                                  <div key={sk} className="p-2 rounded border border-slate-200 bg-slate-50 space-y-1">
                                    <div className="flex items-center justify-between">
                                      <span className="capitalize font-bold text-[10.5px]">{sk}</span>
                                      <input
                                        type="checkbox"
                                        checked={visible}
                                        onChange={(e) => applyBorderPatch(sk, { visible: e.target.checked, style: e.target.checked ? 'solid' : 'none', widthPx: e.target.checked ? Math.max(1, sideObj?.widthPx || 1) : 0 })}
                                      />
                                    </div>
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="number"
                                        min={0}
                                        max={5}
                                        step={0.5}
                                        value={sideObj?.widthPx ?? draft.page.borderWidthPx}
                                        onChange={(e) => applyBorderPatch(sk, { widthPx: Number(e.target.value), visible: Number(e.target.value) > 0 })}
                                        className="w-12 px-1 py-0.5 rounded border border-slate-300 bg-white text-[10px]"
                                      />
                                      <select
                                        value={sideObj?.style ?? draft.page.borderStyle}
                                        onChange={(e) => applyBorderPatch(sk, { style: e.target.value as TemplateBorderStyle, visible: e.target.value !== 'none' })}
                                        className="flex-1 px-1 py-0.5 rounded border border-slate-300 bg-white text-[10px]"
                                      >
                                        {BORDER_STYLES.map((bs) => (
                                          <option key={bs.value} value={bs.value}>{bs.label}</option>
                                        ))}
                                      </select>
                                      <input
                                        type="color"
                                        value={sideObj?.color ?? draft.page.borderColor}
                                        onChange={(e) => applyBorderPatch(sk, { color: e.target.value })}
                                        className="w-5 h-5 rounded cursor-pointer"
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* Custom Cell Text Override */}
                          {selectedCell && (selectedCell.binding === 'static_text' || selectedCell.binding?.startsWith('label:') || selectedCell.binding === 'empty') && (
                            <div className="space-y-1 pt-2 border-t border-slate-200">
                              <label className="block text-[10.5px] font-bold text-slate-700">
                                Selected Cell Text
                              </label>
                              <textarea
                                rows={2}
                                value={selectedCell.staticText ?? ''}
                                onChange={(e) => {
                                  if (!primaryCoord) return;
                                  const text = e.target.value;
                                  pushDraftChange((prev) => {
                                    const tbl = prev.tables[activeTableId];
                                    return {
                                      ...prev,
                                      tables: {
                                        ...prev.tables,
                                        [activeTableId]: {
                                          ...tbl,
                                          rows: tbl.rows.map((r) =>
                                            r.id === primaryCoord.rowId
                                              ? {
                                                  ...r,
                                                  cells: {
                                                    ...r.cells,
                                                    [primaryCoord.colId]: {
                                                      ...r.cells[primaryCoord.colId],
                                                      staticText: text
                                                    }
                                                  }
                                                }
                                              : r
                                          )
                                        }
                                      }
                                    };
                                  });
                                }}
                                placeholder="Enter heading or custom standard text..."
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                              />
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </>
                )}

                {/* ---------- TAB 3: HEADINGS, LABELS & STANDARD TEXT ---------- */}
                {toolTab === 'labels' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-extrabold uppercase tracking-wide text-[11px] text-slate-800">
                        Add Heading / Label
                      </span>
                      <div className="flex flex-wrap gap-1">
                        <button
                          type="button"
                          data-testid="labels-add-heading-btn"
                          onClick={() => openNewCustomElementModal('heading')}
                          className="inline-flex items-center gap-0.5 px-2 py-1 rounded bg-teal-700 hover:bg-teal-600 text-white text-[10.5px] font-bold cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> Heading
                        </button>
                        <button
                          type="button"
                          data-testid="labels-add-subheading-btn"
                          onClick={() => openNewCustomElementModal('subheading')}
                          className="inline-flex items-center gap-0.5 px-2 py-1 rounded bg-white border border-slate-300 hover:bg-teal-50 text-[10.5px] font-bold cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> Label
                        </button>
                        <button
                          type="button"
                          data-testid="labels-add-text-btn"
                          onClick={() => openNewCustomElementModal('text')}
                          className="inline-flex items-center gap-0.5 px-2 py-1 rounded bg-white border border-slate-300 hover:bg-teal-50 text-[10.5px] font-bold cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> Text Block
                        </button>
                      </div>
                    </div>

                    {selectedLabelKey && (() => {
                      const selMeta = TEMPLATE_LABEL_META.find((m) => m.key === selectedLabelKey);
                      const isDeleted = Boolean(draft.deletedLabels?.[selectedLabelKey]) || !(selectedLabelKey in draft.labels);
                      if (!selMeta || isDeleted) return null;
                      return (
                        <HeadingEditingToolbar
                          title={selMeta.label}
                          style={draft.labelStyles?.[selectedLabelKey] || {}}
                          defaultFontFamily={draft.page.fontFamily}
                          defaultFontSizePt={draft.page.baseFontSizePt}
                          onEdit={() => openHeadingEditor(selectedLabelKey)}
                          onDelete={() => requestDeleteHeading(selectedLabelKey)}
                          onDuplicate={() =>
                            pushDraftChange((prev) => {
                              const dupText = prev.labels[selectedLabelKey] || DEFAULT_TEMPLATE_LABELS[selectedLabelKey];
                              return addCustomSectionBlock(prev, {
                                blockKind: selectedLabelKey === 'docTitle' ? 'heading' : 'subheading',
                                text: dupText,
                                label: `${selMeta.label} (Copy)`
                              }).config;
                            })
                          }
                          onStyleChange={(patch) => updateHeadingStyle(selectedLabelKey, patch)}
                        />
                      );
                    })()}

                    <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                      {([
                        { id: 'en' as LabelLangTab, label: 'Default (EN)' },
                        { id: 'rw' as LabelLangTab, label: 'Kinyarwanda (RW)' },
                        { id: 'fr' as LabelLangTab, label: 'French (FR)' }
                      ]).map((lt) => (
                        <button
                          key={lt.id}
                          type="button"
                          onClick={() => setLabelLangTab(lt.id)}
                          className={`flex-1 py-1.5 rounded-md font-bold text-[11px] cursor-pointer ${
                            labelLangTab === lt.id ? 'bg-white shadow-xs text-teal-900' : 'text-slate-600'
                          }`}
                        >
                          {lt.label}
                        </button>
                      ))}
                    </div>
                    {labelLangTab !== 'en' && (
                      <p className="text-[10.5px] text-slate-500">
                        Leave blank to keep automatic built-in {labelLangTab === 'rw' ? 'Kinyarwanda' : 'French'} translation.
                      </p>
                    )}

                    {/* Added Custom Headings, Labels & Text Blocks */}
                    {draft.sections.some((s) => s.isCustomBlock) && (
                      <div className="space-y-1.5" data-testid="added-custom-headings-list">
                        <div className="text-[10.5px] font-extrabold uppercase tracking-wide text-teal-800">
                          Added Headings &amp; Labels
                        </div>
                        {draft.sections.map((sec, sIdx) => {
                          if (!sec.isCustomBlock) return null;
                          const displayText =
                            labelLangTab === 'rw' && sec.textRw?.trim()
                              ? sec.textRw
                              : labelLangTab === 'fr' && sec.textFr?.trim()
                                ? sec.textFr
                                : sec.text || sec.label;
                          return (
                            <div
                              key={sec.id}
                              data-testid={`custom-label-item-${sec.id}`}
                              className="p-2 rounded-xl border border-teal-200 bg-teal-50/40 space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-slate-900 truncate">
                                  {sec.label}
                                  <span className="ml-1.5 text-[9.5px] text-teal-700 font-semibold uppercase">
                                    {sec.blockKind === 'subheading' ? 'Label' : sec.blockKind || 'Heading'}
                                  </span>
                                </span>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => openCustomBlockEditor(sec.id)}
                                    title="Edit heading / label"
                                    data-testid={`edit-custom-label-${sec.id}`}
                                    className="p-1 rounded hover:bg-teal-100 text-teal-700 cursor-pointer"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => pushDraftChange((prev) => duplicateCustomOrCoreSectionBlock(prev, sec.id).config)}
                                    title="Duplicate"
                                    className="p-1 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                                  >
                                    <Copy className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={sIdx === 0}
                                    onClick={() => pushDraftChange((prev) => moveTemplateSection(prev, sec.id, 'up'))}
                                    title="Move up"
                                    className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowUp className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={sIdx === draft.sections.length - 1}
                                    onClick={() => pushDraftChange((prev) => moveTemplateSection(prev, sec.id, 'down'))}
                                    title="Move down"
                                    className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowDown className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    data-testid={`delete-custom-label-${sec.id}`}
                                    onClick={() => {
                                      setConfirmDelete({
                                        title: `Delete "${sec.label}" permanently?`,
                                        description: 'This heading/label will be permanently removed from the Lesson Plan editor, Preview, Print, PDF, and Word exports. Save your template to keep this change.',
                                        confirmLabel: 'Delete Permanently',
                                        onConfirm: () => {
                                          pushDraftChange((prev) => deleteCustomSectionBlock(prev, sec.id));
                                          setFeedback({ type: 'success', message: `Permanently removed "${sec.label}". Click Save to persist.` });
                                        }
                                      });
                                    }}
                                    title="Delete permanently"
                                    className="p-1 rounded hover:bg-rose-100 text-rose-600 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                              <div className="text-[11px] text-slate-700 break-words whitespace-pre-wrap bg-white rounded-md border border-teal-100 px-2 py-1">
                                {displayText}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="space-y-2.5">
                      {TEMPLATE_LABEL_META.filter(
                        (meta) => !draft.deletedLabels?.[meta.key] && meta.key in draft.labels
                      ).map((meta) => {
                        const isSelectedLbl = selectedLabelKey === meta.key;
                        return (
                          <div
                            key={meta.key}
                            onClick={() => setSelectedLabelKey(meta.key)}
                            className={`p-2 rounded-xl border transition-colors ${
                              isSelectedLbl
                                ? 'bg-teal-50/60 border-teal-500 ring-1 ring-teal-400'
                                : 'bg-white border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <label
                                htmlFor={`tpl-lbl-${meta.key}`}
                                className="text-[11px] font-bold truncate text-slate-800"
                              >
                                {meta.label}
                                <span className="ml-1.5 text-[9.5px] text-slate-400 font-normal">{meta.group}</span>
                              </label>
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  data-testid={`edit-label-${meta.key}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openHeadingEditor(meta.key);
                                  }}
                                  title="Edit wording (EN/RW/FR)"
                                  className="p-1 rounded hover:bg-teal-100 text-teal-700 cursor-pointer"
                                >
                                  <Edit3 className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedLabelKey(meta.key);
                                  }}
                                  title="Format heading"
                                  className={`p-1 rounded cursor-pointer ${isSelectedLbl ? 'bg-teal-700 text-white' : 'hover:bg-slate-100 text-slate-600'}`}
                                >
                                  <Type className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    pushDraftChange((prev) => {
                                      const dupText = prev.labels[meta.key] || DEFAULT_TEMPLATE_LABELS[meta.key];
                                      return addCustomSectionBlock(prev, {
                                        blockKind: meta.key === 'docTitle' ? 'heading' : 'subheading',
                                        text: dupText,
                                        label: `${meta.label} (Copy)`
                                      }).config;
                                    });
                                  }}
                                  title="Duplicate as custom block"
                                  className="p-1 rounded hover:bg-slate-100 text-slate-600 cursor-pointer"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  data-testid={`delete-label-${meta.key}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    requestDeleteHeading(meta.key);
                                  }}
                                  title="Delete heading permanently"
                                  className="p-1 rounded hover:bg-rose-100 text-rose-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                            {meta.multiline ? (
                              <textarea
                                id={`tpl-lbl-${meta.key}`}
                                rows={2}
                                value={getLabelValue(meta.key)}
                                onChange={(e) => setLabelValue(meta.key, e.target.value)}
                                placeholder={labelLangTab === 'en' ? DEFAULT_TEMPLATE_LABELS[meta.key] : 'Automatic translation'}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                              />
                            ) : (
                              <input
                                id={`tpl-lbl-${meta.key}`}
                                type="text"
                                value={getLabelValue(meta.key)}
                                onChange={(e) => setLabelValue(meta.key, e.target.value)}
                                placeholder={labelLangTab === 'en' ? DEFAULT_TEMPLATE_LABELS[meta.key] : 'Automatic translation'}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ---------- TAB 4: AUTOMATIC CBC DESCRIPTIONS ---------- */}
                {toolTab === 'cbc' && (
                  <AdminCbcCompetencesPanel actorEmail={actorEmail} />
                )}
              </div>
            </div>

            {/* RIGHT PANEL: Live Visual Editing Canvas & Instant Document Preview */}
            <div
              data-testid="template-designer-right-panel"
              style={{ scrollMarginTop: `${stickyTopPx}px` }}
              className={`xl:col-span-7 min-w-0 w-full flex flex-col gap-3 ${
                useIndependentDesktopScroll
                  ? 'xl:sticky xl:top-[var(--designer-sticky-top)] xl:max-h-[calc(100dvh-var(--designer-sticky-top)-1rem)]'
                  : ''
              } ${mobilePane === 'tools' ? 'hidden xl:flex' : ''}`}
            >
              <div className="shrink-0 bg-white rounded-2xl border border-slate-200 p-3 shadow-xs flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => setCanvasMode('interactive')}
                    className={`px-3 py-1.5 rounded-md font-bold cursor-pointer ${
                      canvasMode === 'interactive' ? 'bg-white shadow-xs text-teal-900' : 'text-slate-600'
                    }`}
                  >
                    Interactive Table Editor
                  </button>
                  <button
                    type="button"
                    onClick={() => setCanvasMode('preview')}
                    className={`px-3 py-1.5 rounded-md font-bold cursor-pointer ${
                      canvasMode === 'preview' ? 'bg-white shadow-xs text-teal-900' : 'text-slate-600'
                    }`}
                  >
                    Live Full Document Preview
                  </button>
                </div>
                <span className="text-[11px] text-slate-500 font-medium">
                  Updates live • No refresh required
                </span>
              </div>

              <div
                ref={rightPanelScrollRef}
                data-testid="template-designer-right-panel-scroll"
                className={`min-h-0 flex-1 min-w-0 bg-slate-200/70 rounded-2xl border border-slate-300 p-3 sm:p-4 overflow-x-auto ${
                  useIndependentDesktopScroll ? 'xl:overflow-y-auto xl:overscroll-contain' : ''
                }`}
              >
                {canvasMode === 'interactive' ? (
                  <div className="space-y-3 min-w-0" data-testid="full-lesson-plan-canvas">
                    {draft.sections.map((sec, sIdx) => {
                      const isActiveSec = activeSectionId === sec.id;
                      const isTbl = isTableSectionId(sec.id);
                      const isExpandedTable = isTbl && activeTableId === sec.id;
                      const headerMetaKeys: TemplateLabelKey[] = [
                        'school',
                        'teacherName',
                        'country',
                        'province',
                        'district',
                        'academicYear',
                        'educationLevel',
                        'teacherQualification'
                      ];
                      return (
                        <div
                          key={`card-${sec.id}`}
                          data-section-card-id={sec.id}
                          data-testid={`designer-section-card-${sec.id}`}
                          draggable
                          onDragStart={() => setDragSectionId(sec.id)}
                          onDragEnd={() => {
                            setDragSectionId(null);
                            setDragOverSectionId(null);
                          }}
                          onDragOver={(e) => {
                            if (!dragSectionId) return;
                            e.preventDefault();
                            if (dragSectionId !== sec.id) setDragOverSectionId(sec.id);
                          }}
                          onDragLeave={() => {
                            if (dragOverSectionId === sec.id) setDragOverSectionId(null);
                          }}
                          onDrop={() => {
                            if (dragSectionId && dragSectionId !== sec.id) {
                              pushDraftChange((prev) => moveTemplateSection(prev, dragSectionId, sIdx));
                            }
                            setDragSectionId(null);
                            setDragOverSectionId(null);
                          }}
                          onClick={() => {
                            setActiveSectionId(sec.id);
                            if (isTableSectionId(sec.id) && activeTableId !== sec.id) {
                              setActiveTableId(sec.id);
                            }
                          }}
                          className={`bg-white rounded-xl border shadow-sm min-w-0 transition-all scroll-mt-4 ${
                            dragOverSectionId === sec.id
                              ? 'border-t-4 border-t-teal-600 border-teal-400'
                              : isActiveSec
                                ? 'border-teal-600 ring-1 ring-teal-500/40'
                                : 'border-slate-300 hover:border-slate-400'
                          }`}
                        >
                          {/* Per-section control header */}
                          <div className={`px-3 py-2 border-b rounded-t-xl flex flex-wrap items-center justify-between gap-2 text-xs ${
                            isActiveSec ? 'bg-teal-50/90 border-teal-200' : 'bg-slate-50 border-slate-200'
                          }`}>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0 cursor-grab" />
                              <span className="font-mono text-[10px] font-bold text-slate-500">#{sIdx + 1}</span>
                              <span className="font-extrabold text-slate-900 truncate">{sec.label}</span>
                              <span className="text-[9.5px] uppercase font-bold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 shrink-0">
                                {sec.id === 'header_bar'
                                  ? 'Header'
                                  : sec.id === 'title'
                                    ? 'Title'
                                    : isTbl
                                      ? 'Table'
                                      : sec.blockKind || 'Custom'}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                              {sIdx === 0 && (
                                <button
                                  type="button"
                                  onClick={() => openAddSectionDialog(sec.id, 'before', 'heading')}
                                  className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md bg-white border border-slate-300 hover:bg-teal-50 text-[10.5px] font-bold text-teal-800 cursor-pointer"
                                  title="Add section above Header"
                                >
                                  <Plus className="w-3 h-3" /> Above
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openAddSectionDialog(sec.id, 'after', 'subheading')}
                                data-testid={`section-add-after-${sec.id}`}
                                className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md bg-white border border-slate-300 hover:bg-teal-50 text-[10.5px] font-bold text-teal-800 cursor-pointer"
                                title={`Add section after ${sec.label}`}
                              >
                                <Plus className="w-3 h-3" /> Add
                              </button>
                              <button
                                type="button"
                                onClick={() => openSectionEditModal(sec.id)}
                                data-testid={`section-edit-${sec.id}`}
                                className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md bg-white border border-slate-300 hover:bg-slate-100 text-[10.5px] font-bold text-slate-700 cursor-pointer"
                                title={`Edit ${sec.label}`}
                              >
                                <Edit3 className="w-3 h-3" /> Edit
                              </button>
                              <button
                                type="button"
                                disabled={sIdx === 0}
                                onClick={() => pushDraftChange((prev) => moveTemplateSection(prev, sec.id, 'up'))}
                                className="p-1 rounded-md bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                                title="Move section up"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={sIdx === draft.sections.length - 1}
                                onClick={() => pushDraftChange((prev) => moveTemplateSection(prev, sec.id, 'down'))}
                                className="p-1 rounded-md bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                                title="Move section down"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => requestDeleteSection(sec.id)}
                                data-testid={`section-card-delete-${sec.id}`}
                                className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md bg-rose-50 border border-rose-200 hover:bg-rose-100 text-[10.5px] font-bold text-rose-700 cursor-pointer"
                                title={`Delete ${sec.label} permanently`}
                              >
                                <Trash2 className="w-3 h-3" /> Delete
                              </button>
                            </div>
                          </div>

                          {/* Section Body */}
                          <div className="p-3 sm:p-4 min-w-0">
                            {sec.id === 'header_bar' && (
                              <div className="space-y-3">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {headerMetaKeys.map((hk) => {
                                    const meta = TEMPLATE_LABEL_META.find((m) => m.key === hk);
                                    const isDeleted = Boolean(draft.deletedLabels?.[hk]) || !(hk in draft.labels);
                                    if (isDeleted) return null;
                                    const previewVal =
                                      hk === 'school'
                                        ? samplePlan.schoolName
                                        : hk === 'teacherName'
                                          ? samplePlan.teacherName
                                          : hk === 'country'
                                            ? samplePlan.country
                                            : hk === 'province'
                                              ? samplePlan.province
                                              : hk === 'district'
                                                ? samplePlan.district
                                                : hk === 'academicYear'
                                                  ? samplePlan.academicYear
                                                  : hk === 'educationLevel'
                                                    ? samplePlan.educationLevel
                                                    : samplePlan.teacherQualification;
                                    return (
                                      <div
                                        key={hk}
                                        className="flex items-center justify-between gap-2 p-2 rounded-lg border border-slate-200 bg-slate-50/70 text-xs"
                                      >
                                        <div className="min-w-0">
                                          <div className="font-bold text-slate-900 truncate">
                                            {draft.labels[hk] || DEFAULT_TEMPLATE_LABELS[hk]}
                                          </div>
                                          <div className="text-[11px] text-slate-600 truncate">
                                            {previewVal || '—'}
                                          </div>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openHeadingEditor(hk);
                                            }}
                                            title={`Edit ${meta?.label || hk}`}
                                            className="p-1 rounded bg-white border border-slate-300 hover:bg-teal-50 text-teal-700 cursor-pointer"
                                          >
                                            <Edit3 className="w-3 h-3" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              requestDeleteHeading(hk);
                                            }}
                                            title={`Delete ${meta?.label || hk} permanently`}
                                            className="p-1 rounded bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-600 cursor-pointer"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                                <div className="text-[10.5px] text-slate-500">
                                  Deleted header fields are permanently removed from Header across Preview, Print, PDF, and Word exports.
                                </div>
                              </div>
                            )}

                            {sec.id === 'title' && (
                              <div className="p-3 rounded-lg border border-dashed border-slate-300 bg-slate-50/60">
                                {draft.deletedLabels?.docTitle || !('docTitle' in draft.labels) ? (
                                  <div className="text-xs text-slate-500 italic">Document Title was permanently deleted.</div>
                                ) : (
                                  <div
                                    style={{
                                      fontFamily: draft.labelStyles?.docTitle?.fontFamily || sec.style?.fontFamily || draft.page.fontFamily,
                                      fontSize: `${draft.labelStyles?.docTitle?.fontSizePt ?? sec.style?.fontSizePt ?? 12}pt`,
                                      fontWeight: (draft.labelStyles?.docTitle?.bold ?? sec.style?.bold) === false ? 400 : 700,
                                      fontStyle: (draft.labelStyles?.docTitle?.italic ?? sec.style?.italic) ? 'italic' : 'normal',
                                      textDecoration: (draft.labelStyles?.docTitle?.underline ?? sec.style?.underline) ? 'underline' : 'none',
                                      textAlign: draft.labelStyles?.docTitle?.textAlign || sec.style?.textAlign || 'center',
                                      color: draft.labelStyles?.docTitle?.color || sec.style?.color || '#000000',
                                      backgroundColor: draft.labelStyles?.docTitle?.backgroundColor || sec.style?.backgroundColor || undefined
                                    }}
                                    className="uppercase tracking-wide"
                                  >
                                    {draft.labels.docTitle}
                                  </div>
                                )}
                              </div>
                            )}

                            {sec.isCustomBlock && (
                              <div
                                className="p-2.5 rounded-lg border border-teal-200 bg-teal-50/30 whitespace-pre-wrap break-words"
                                style={{
                                  fontFamily: sec.style?.fontFamily || draft.page.fontFamily,
                                  fontSize: `${sec.style?.fontSizePt ?? (sec.blockKind === 'heading' ? 10.5 : sec.blockKind === 'subheading' ? 9 : 8.5)}pt`,
                                  fontWeight: sec.style?.bold ? 700 : 400,
                                  fontStyle: sec.style?.italic ? 'italic' : 'normal',
                                  textDecoration: sec.style?.underline ? 'underline' : 'none',
                                  textAlign: sec.style?.textAlign || 'left',
                                  color: sec.style?.color || '#0f172a',
                                  backgroundColor: sec.style?.backgroundColor || undefined
                                }}
                              >
                                {resolveCustomBlockText(sec, 'en') || '(Empty custom block)'}
                              </div>
                            )}

                            {isExpandedTable && renderInteractiveTableEditor()}

                            {isTableSectionId(sec.id) && !isExpandedTable && (() => {
                              const tblDef = draft.tables[sec.id];
                              return (
                                <div className="space-y-2">
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                                    <span>
                                      {tblDef.columns.length} columns × {tblDef.rows.length} rows
                                    </span>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        selectAndScrollToSection(sec.id);
                                      }}
                                      className="px-2.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-600 text-white font-bold cursor-pointer"
                                    >
                                      Edit Table (Rows / Cols / Merge)
                                    </button>
                                  </div>
                                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                                    <table className="w-full border-collapse table-fixed text-[10px]">
                                      <tbody>
                                        {tblDef.rows.slice(0, 4).map((r) => (
                                          <tr key={r.id}>
                                            {tblDef.columns.map((c) => {
                                              const cell = r.cells[c.id];
                                              if (!cell || cell.hiddenByMerge) return null;
                                              const content = resolveTemplateCellContent(
                                                cell,
                                                samplePlan,
                                                'en',
                                                resolvedPreviewLabels,
                                                draft,
                                                cbcLibrary
                                              );
                                              return (
                                                <td
                                                  key={cell.id}
                                                  colSpan={cell.colSpan > 1 ? cell.colSpan : undefined}
                                                  rowSpan={cell.rowSpan > 1 ? cell.rowSpan : undefined}
                                                  className={`border border-slate-200 px-1.5 py-1 truncate ${r.kind === 'header' ? 'bg-slate-100 font-bold' : 'bg-white'}`}
                                                >
                                                  {content.kind === 'cbc_block'
                                                    ? 'Auto CBC'
                                                    : content.kind === 'stage_timing'
                                                      ? content.stageLabel
                                                      : content.kind === 'class_size'
                                                        ? content.classSizeTotal
                                                        : content.text || ''}
                                                </td>
                                              );
                                            })}
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                  {tblDef.rows.length > 4 && (
                                    <div className="text-[10.5px] text-slate-400">
                                      + {tblDef.rows.length - 4} more rows — click &ldquo;Edit Table&rdquo; to inspect and edit all rows &amp; columns.
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                      );
                    })}

                    {/* Document Footer Section Card */}
                    <div
                      data-section-card-id="footer_note"
                      data-testid="designer-section-card-footer_note"
                      onClick={() => setActiveSectionId('footer_note')}
                      className={`bg-white rounded-xl border shadow-sm min-w-0 transition-all scroll-mt-4 ${
                        activeSectionId === 'footer_note'
                          ? 'border-teal-600 ring-1 ring-teal-500/40'
                          : 'border-slate-300'
                      }`}
                    >
                      <div className="px-3 py-2 border-b border-slate-200 bg-slate-50 rounded-t-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] font-bold text-slate-500">#{draft.sections.length + 1}</span>
                          <span className="font-extrabold text-slate-900">Document Footer (Optional Note)</span>
                          <span className="text-[9.5px] uppercase font-bold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                            Footer
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => openAddSectionDialog('__bottom__', 'after', 'text')}
                            className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md bg-white border border-slate-300 hover:bg-teal-50 text-[10.5px] font-bold text-teal-800 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" /> Add Block
                          </button>
                          <button
                            type="button"
                            onClick={openFooterNoteEditor}
                            className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md bg-white border border-slate-300 hover:bg-slate-100 text-[10.5px] font-bold text-slate-700 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" /> Edit
                          </button>
                          {!draft.deletedLabels?.standardNote && (
                            <button
                              type="button"
                              onClick={requestDeleteFooterNote}
                              className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md bg-rose-50 border border-rose-200 hover:bg-rose-100 text-[10.5px] font-bold text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" /> Delete
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="p-3 text-xs text-slate-600 space-y-2">
                        <label className={`inline-flex items-center gap-2 font-semibold ${draft.deletedLabels?.standardNote ? 'text-slate-400 cursor-not-allowed' : 'text-slate-800 cursor-pointer'}`}>
                          <input
                            type="checkbox"
                            disabled={Boolean(draft.deletedLabels?.standardNote)}
                            checked={Boolean(draft.page.showStandardNote && !draft.deletedLabels?.standardNote)}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              pushDraftChange((prev) => ({
                                ...prev,
                                page: { ...prev.page, showStandardNote: checked }
                              }));
                            }}
                          />
                          <span>Show Footer Note in Final Document</span>
                        </label>
                        <div className="p-2 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 whitespace-pre-wrap break-words">
                          {draft.deletedLabels?.standardNote
                            ? 'Footer Note permanently deleted. Click Edit to add a new Footer Note.'
                            : draft.labels.standardNote?.trim() || 'No footer note text yet — click Edit to add one.'}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-white rounded-sm shadow-lg border border-slate-300 mx-auto max-w-[210mm]">
                    <LessonPlanDocument
                      plan={samplePlan}
                      langMode="en"
                      schoolName={samplePlan.schoolName || 'GS GITUMBA'}
                      teacherName={samplePlan.teacherName || 'Alice Uwimana'}
                      id="template-designer-live-preview"
                      previewResponsive={false}
                      cbcLibrary={cbcLibrary}
                      template={draft}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Confirmation Modal: Reset to Default Template */}
      {showResetConfirm && (
        <div
          className="fixed inset-0 z-[9998] bg-slate-950/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          data-testid="template-reset-confirm-dialog"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-base font-extrabold text-slate-900">
              Reset to Default Lesson Plan Template?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              This will restore the original default ISEZERANO Lesson Plan layout with full-width horizontal row borders across all 4 columns (Per Stage mode). Your previously saved version will remain backed up in Version History, and existing teachers&apos; lesson plans will not be overwritten.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmResetDefault()}
                data-testid="template-reset-confirm-btn"
                className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Version History Drawer */}
      {showHistoryDrawer && (
        <div
          className="fixed inset-0 z-[9998] bg-slate-950/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[80vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <span className="font-bold text-sm flex items-center gap-2">
                <History className="w-4 h-4 text-teal-400" />
                Template Version History
              </span>
              <button
                type="button"
                onClick={() => setShowHistoryDrawer(false)}
                className="p-1 rounded hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2.5 text-xs">
              {loadingHistory ? (
                <div className="py-8 text-center text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading backups...
                </div>
              ) : historyEntries.length === 0 ? (
                <div className="py-8 text-center text-slate-500">
                  No previous backups stored yet. Each time you save changes, a recovery version is automatically recorded here.
                </div>
              ) : (
                historyEntries.map((entry) => (
                  <div
                    key={`hist-${entry.version}`}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900">
                        Version {entry.version}{' '}
                        <span className="font-normal text-slate-500">
                          • {entry.snapshot.cbcDisplayMode}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 truncate">{entry.note}</div>
                      <div className="text-[10px] text-slate-400">
                        {new Date(entry.savedAt).toLocaleString()} by {entry.savedBy}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleRestoreVersion(entry)}
                      className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white font-bold text-[11px] shrink-0 cursor-pointer"
                    >
                      Restore
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Full Final Document Preview Modal (with live draft template override!) */}
      {showFullPreviewModal && (
        <PrintLessonPlanModal
          plan={samplePlan}
          templateOverride={draft}
          onClose={() => setShowFullPreviewModal(false)}
        />
      )}

      {/* Add Section Placement Modal */}
      {addSectionModal && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          data-testid="add-section-modal"
        >
          <form
            onSubmit={handleConfirmAddSection}
            className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold">Add New Lesson Plan Section</h3>
              <button
                type="button"
                onClick={() => setAddSectionModal(null)}
                className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 font-bold text-slate-700">
                  <span>Section Type</span>
                  <select
                    value={addSectionModal.blockKind}
                    onChange={(e) =>
                      setAddSectionModal((cur) =>
                        cur ? { ...cur, blockKind: e.target.value as 'heading' | 'subheading' | 'text' } : cur
                      )
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-medium"
                  >
                    <option value="heading">Main Heading</option>
                    <option value="subheading">Subheading / Label</option>
                    <option value="text">Text / Note Block</option>
                  </select>
                </label>
                <label className="space-y-1 font-bold text-slate-700">
                  <span>Placement</span>
                  <select
                    value={addSectionModal.position}
                    onChange={(e) =>
                      setAddSectionModal((cur) =>
                        cur ? { ...cur, position: e.target.value as 'before' | 'after' } : cur
                      )
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-medium"
                  >
                    <option value="before">Before selected section</option>
                    <option value="after">After selected section</option>
                  </select>
                </label>
              </div>
              <label className="block space-y-1 font-bold text-slate-700">
                <span>Relative To Section</span>
                <select
                  value={addSectionModal.anchorSectionId}
                  onChange={(e) =>
                    setAddSectionModal((cur) => (cur ? { ...cur, anchorSectionId: e.target.value } : cur))
                  }
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-medium"
                >
                  <option value="__top__">Very Top (Above Header)</option>
                  {draft.sections.map((s, idx) => (
                    <option key={s.id} value={s.id}>
                      {idx + 1}. {s.label}
                    </option>
                  ))}
                  <option value="__bottom__">Very Bottom (Above Footer)</option>
                </select>
              </label>
              <label className="block space-y-1 font-bold text-slate-700">
                <span>Section Text (English / Default) *</span>
                <textarea
                  rows={2}
                  required
                  value={addSectionModal.text}
                  onChange={(e) =>
                    setAddSectionModal((cur) => (cur ? { ...cur, text: e.target.value } : cur))
                  }
                  placeholder="e.g. REPUBLIC OF RWANDA — MINISTRY OF EDUCATION"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-medium"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1 font-semibold text-slate-600">
                  <span>Kinyarwanda (optional)</span>
                  <input
                    type="text"
                    value={addSectionModal.textRw}
                    onChange={(e) =>
                      setAddSectionModal((cur) => (cur ? { ...cur, textRw: e.target.value } : cur))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                </label>
                <label className="block space-y-1 font-semibold text-slate-600">
                  <span>French (optional)</span>
                  <input
                    type="text"
                    value={addSectionModal.textFr}
                    onChange={(e) =>
                      setAddSectionModal((cur) => (cur ? { ...cur, textFr: e.target.value } : cur))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                </label>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setAddSectionModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="confirm-add-section-btn"
                  className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-600 text-white font-bold cursor-pointer"
                >
                  Add Section
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Text / Heading Editor Modal */}
      <TemplateTextEditorModal
        target={textEditorTarget}
        onClose={() => setTextEditorTarget(null)}
      />

      {/* Delete Confirmation Modal */}
      <TemplateConfirmDeleteModal
        request={confirmDelete}
        onClose={() => setConfirmDelete(null)}
      />
    </div>
  );
};

// --- Merged from src/components/TemplateDesignerModals.tsx ---

const MODAL_BORDER_STYLES: Array<{ value: TemplateBorderStyle; label: string }> = [
  { value: 'solid', label: 'Solid' },
  { value: 'dashed', label: 'Dashed' },
  { value: 'dotted', label: 'Dotted' },
  { value: 'double', label: 'Double' },
  { value: 'none', label: 'None' }
];

export interface TextEditorModalTarget {
  title: string;
  subtitle?: string;
  text: string;
  textRw?: string;
  textFr?: string;
  showTranslations?: boolean;
  multiline?: boolean;
  onSave: (payload: { text: string; textRw?: string; textFr?: string }) => void;
}

export const TemplateTextEditorModal: React.FC<{
  target: TextEditorModalTarget | null;
  onClose: () => void;
}> = ({ target, onClose }) => {
  const [text, setText] = useState('');
  const [textRw, setTextRw] = useState('');
  const [textFr, setTextFr] = useState('');
  const [langTab, setLangTab] = useState<'en' | 'rw' | 'fr'>('en');

  useEffect(() => {
    if (target) {
      setText(target.text);
      setTextRw(target.textRw || '');
      setTextFr(target.textFr || '');
      setLangTab('en');
    }
  }, [target]);

  if (!target) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    target.onSave({
      text,
      textRw: target.showTranslations ? textRw : undefined,
      textFr: target.showTranslations ? textFr : undefined
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[9999] bg-slate-950/70 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      data-testid="template-text-editor-modal"
    >
      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden"
      >
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold truncate">{target.title}</h3>
            {target.subtitle && <p className="text-[11px] text-slate-300 truncate">{target.subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
            aria-label="Close editor"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {target.showTranslations && (
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
              {([
                { id: 'en' as const, label: 'English (Default)' },
                { id: 'rw' as const, label: 'Kinyarwanda (RW)' },
                { id: 'fr' as const, label: 'French (FR)' }
              ]).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setLangTab(t.id)}
                  className={`flex-1 py-1.5 rounded-md font-bold text-[11px] cursor-pointer ${
                    langTab === t.id ? 'bg-white text-teal-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}

          <div>
            <label htmlFor="tpl-modal-text-input" className="block font-bold text-slate-800 mb-1.5">
              {target.showTranslations
                ? langTab === 'rw'
                  ? 'Kinyarwanda Text (optional — blank keeps automatic translation)'
                  : langTab === 'fr'
                    ? 'French Text (optional — blank keeps automatic translation)'
                    : 'Heading / Element Text (English Default)'
                : 'Cell / Element Text'}
            </label>
            {target.multiline ? (
              <textarea
                id="tpl-modal-text-input"
                rows={4}
                autoFocus
                value={langTab === 'rw' ? textRw : langTab === 'fr' ? textFr : text}
                onChange={(e) => {
                  const val = e.target.value;
                  if (langTab === 'rw') setTextRw(val);
                  else if (langTab === 'fr') setTextFr(val);
                  else setText(val);
                }}
                placeholder="Enter exact wording..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none"
              />
            ) : (
              <input
                id="tpl-modal-text-input"
                type="text"
                autoFocus
                value={langTab === 'rw' ? textRw : langTab === 'fr' ? textFr : text}
                onChange={(e) => {
                  const val = e.target.value;
                  if (langTab === 'rw') setTextRw(val);
                  else if (langTab === 'fr') setTextFr(val);
                  else setText(val);
                }}
                placeholder="Enter exact wording..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none"
              />
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="template-text-editor-save-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-600 text-white font-bold cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Apply Text</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

export interface ConfirmDeleteRequest {
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void;
}

export const TemplateConfirmDeleteModal: React.FC<{
  request: ConfirmDeleteRequest | null;
  onClose: () => void;
}> = ({ request, onClose }) => {
  if (!request) return null;
  return (
    <div
      className="fixed inset-0 z-[9999] bg-slate-950/70 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      data-testid="template-confirm-delete-modal"
    >
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">{request.title}</h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">{request.description}</p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="template-confirm-delete-btn"
            onClick={() => {
              request.onConfirm();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{request.confirmLabel || 'Delete'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface HeadingToolbarProps {
  title: string;
  style: TemplateCellStyle;
  defaultFontFamily: string;
  defaultFontSizePt: number;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  canDuplicate?: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onDuplicate?: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onStyleChange: (patch: Partial<TemplateCellStyle>) => void;
  onSpacingChange?: (spacingBottomPx: number) => void;
  spacingBottomPx?: number;
}

export const HeadingEditingToolbar: React.FC<HeadingToolbarProps> = ({
  title,
  style,
  defaultFontFamily,
  defaultFontSizePt,
  canMoveUp,
  canMoveDown,
  canDuplicate = true,
  onEdit,
  onDelete,
  onDuplicate,
  onMoveUp,
  onMoveDown,
  onStyleChange,
  onSpacingChange,
  spacingBottomPx
}) => (
  <div
    data-testid="heading-editing-toolbar"
    className="bg-slate-900 text-white rounded-xl p-2.5 shadow-lg space-y-2 text-[11px]"
  >
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="font-extrabold text-teal-300 truncate max-w-[200px]">
        Editing: {title}
      </span>
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={onEdit}
          data-testid="heading-tb-edit"
          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-teal-600 hover:bg-teal-500 font-bold cursor-pointer"
        >
          <Edit3 className="w-3 h-3" /> Edit
        </button>
        {canDuplicate && onDuplicate && (
          <button
            type="button"
            onClick={onDuplicate}
            data-testid="heading-tb-duplicate"
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-700 hover:bg-slate-600 font-semibold cursor-pointer"
            title="Duplicate heading"
          >
            <Copy className="w-3 h-3" /> Dup
          </button>
        )}
        {onMoveUp && (
          <button
            type="button"
            disabled={!canMoveUp}
            onClick={onMoveUp}
            className="p-1 rounded bg-slate-700 hover:bg-slate-600 disabled:opacity-30 cursor-pointer"
            title="Move up"
          >
            <ArrowUp className="w-3 h-3" />
          </button>
        )}
        {onMoveDown && (
          <button
            type="button"
            disabled={!canMoveDown}
            onClick={onMoveDown}
            className="p-1 rounded bg-slate-700 hover:bg-slate-600 disabled:opacity-30 cursor-pointer"
            title="Move down"
          >
            <ArrowDown className="w-3 h-3" />
          </button>
        )}
        <button
          type="button"
          onClick={onDelete}
          data-testid="heading-tb-delete"
          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 font-bold cursor-pointer"
        >
          <Trash2 className="w-3 h-3" /> Delete
        </button>
      </div>
    </div>

    <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-700">
      <select
        aria-label="Heading font family"
        value={style.fontFamily || defaultFontFamily}
        onChange={(e) => onStyleChange({ fontFamily: e.target.value })}
        className="px-1.5 py-1 rounded bg-slate-800 border border-slate-600 text-[10.5px] text-white"
      >
        {ALLOWED_FONT_FAMILIES.map((f) => (
          <option key={f.label} value={f.value}>{f.label}</option>
        ))}
      </select>
      <input
        type="number"
        aria-label="Heading font size (pt)"
        min={6}
        max={26}
        step={0.5}
        value={style.fontSizePt ?? defaultFontSizePt}
        onChange={(e) => onStyleChange({ fontSizePt: Number(e.target.value) })}
        className="w-12 px-1 py-1 rounded bg-slate-800 border border-slate-600 text-[10.5px] text-white text-center"
      />
      <button
        type="button"
        onClick={() => onStyleChange({ bold: !style.bold })}
        className={`p-1 rounded border cursor-pointer ${style.bold ? 'bg-teal-600 border-teal-500' : 'bg-slate-800 border-slate-600'}`}
        title="Bold"
      >
        <Bold className="w-3 h-3" />
      </button>
      <button
        type="button"
        onClick={() => onStyleChange({ italic: !style.italic })}
        className={`p-1 rounded border cursor-pointer ${style.italic ? 'bg-teal-600 border-teal-500' : 'bg-slate-800 border-slate-600'}`}
        title="Italic"
      >
        <Italic className="w-3 h-3" />
      </button>
      <button
        type="button"
        onClick={() => onStyleChange({ underline: !style.underline })}
        className={`p-1 rounded border cursor-pointer ${style.underline ? 'bg-teal-600 border-teal-500' : 'bg-slate-800 border-slate-600'}`}
        title="Underline"
      >
        <Underline className="w-3 h-3" />
      </button>
      {([
        { val: 'left' as const, icon: AlignLeft },
        { val: 'center' as const, icon: AlignCenter },
        { val: 'right' as const, icon: AlignRight },
        { val: 'justify' as const, icon: AlignJustify }
      ]).map((a) => {
        const Icon = a.icon;
        return (
          <button
            key={a.val}
            type="button"
            onClick={() => onStyleChange({ textAlign: a.val })}
            className={`p-1 rounded border cursor-pointer ${style.textAlign === a.val ? 'bg-teal-600 border-teal-500' : 'bg-slate-800 border-slate-600'}`}
            title={`Align ${a.val}`}
          >
            <Icon className="w-3 h-3" />
          </button>
        );
      })}
      <label className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 cursor-pointer" title="Text color">
        <span className="text-[10px]">A</span>
        <input
          type="color"
          value={style.color || '#000000'}
          onChange={(e) => onStyleChange({ color: e.target.value })}
          className="w-4 h-4 rounded cursor-pointer border-0 bg-transparent"
        />
      </label>
      <label className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 cursor-pointer" title="Background color">
        <span className="text-[10px]">BG</span>
        <input
          type="color"
          value={style.backgroundColor || '#ffffff'}
          onChange={(e) => onStyleChange({ backgroundColor: e.target.value })}
          className="w-4 h-4 rounded cursor-pointer border-0 bg-transparent"
        />
      </label>
      {onSpacingChange && (
        <label className="inline-flex items-center gap-1 text-[10px] text-slate-300" title="Spacing below (px)">
          <span>Gap:</span>
          <input
            type="number"
            min={0}
            max={40}
            value={spacingBottomPx ?? 6}
            onChange={(e) => onSpacingChange(Number(e.target.value) || 0)}
            className="w-10 px-1 py-0.5 rounded bg-slate-800 border border-slate-600 text-white text-center"
          />
        </label>
      )}
    </div>
  </div>
);

interface WordBorderToolbarProps {
  defaultBorderWidth: number;
  defaultBorderStyle: TemplateBorderStyle;
  defaultBorderColor: string;
  onApplyPreset: (scope: TableBorderScope, preset: TableBorderPreset, side: TemplateBorderSide) => void;
}

export const WordBorderToolbar: React.FC<WordBorderToolbarProps> = ({
  defaultBorderWidth,
  defaultBorderStyle,
  defaultBorderColor,
  onApplyPreset
}) => {
  const [scope, setScope] = useState<TableBorderScope>('cell');
  const [widthPx, setWidthPx] = useState(Math.max(1, defaultBorderWidth || 1));
  const [style, setStyle] = useState<TemplateBorderStyle>(
    defaultBorderStyle === 'none' ? 'solid' : defaultBorderStyle
  );
  const [color, setColor] = useState(defaultBorderColor || '#000000');

  const presets: Array<{ id: TableBorderPreset; label: string }> = [
    { id: 'all', label: 'All Borders' },
    { id: 'outside', label: 'Outside Borders' },
    { id: 'inside', label: 'Inside Borders' },
    { id: 'top', label: 'Top Border' },
    { id: 'bottom', label: 'Bottom Border' },
    { id: 'left', label: 'Left Border' },
    { id: 'right', label: 'Right Border' },
    { id: 'none', label: 'No Border' }
  ];

  const trigger = (preset: TableBorderPreset) => {
    onApplyPreset(scope, preset, {
      visible: preset !== 'none' && style !== 'none' && widthPx > 0,
      widthPx: preset === 'none' ? 0 : widthPx,
      style: preset === 'none' ? 'none' : style,
      color
    });
  };

  return (
    <div
      data-testid="word-border-toolbar"
      className="space-y-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-extrabold uppercase tracking-wide text-[11px] text-slate-800">
          <Square className="w-3.5 h-3.5 text-teal-700" />
          Word-Style Borders
        </span>
      </div>

      {/* Scope selector */}
      <div className="grid grid-cols-4 gap-1 bg-slate-200/70 p-0.5 rounded-lg text-[10.5px] font-bold">
        {([
          { id: 'cell' as const, label: 'Cell(s)' },
          { id: 'row' as const, label: 'Row' },
          { id: 'column' as const, label: 'Column' },
          { id: 'table' as const, label: 'Table' }
        ]).map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setScope(s.id)}
            data-testid={`border-scope-${s.id}`}
            className={`py-1 rounded-md cursor-pointer ${
              scope === s.id ? 'bg-white text-teal-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Border thickness, style, color */}
      <div className="flex items-center gap-1.5">
        <input
          type="number"
          min={0.5}
          max={5}
          step={0.5}
          value={widthPx}
          onChange={(e) => setWidthPx(Number(e.target.value) || 1)}
          aria-label="Border thickness in px"
          className="w-14 px-1.5 py-1 rounded border border-slate-300 bg-white text-[11px]"
          title="Border thickness (px)"
        />
        <select
          value={style}
          onChange={(e) => setStyle(e.target.value as TemplateBorderStyle)}
          aria-label="Border line style"
          className="flex-1 px-1.5 py-1 rounded border border-slate-300 bg-white text-[11px]"
        >
          {MODAL_BORDER_STYLES.map((bs) => (
            <option key={bs.value} value={bs.value}>{bs.label}</option>
          ))}
        </select>
        <input
          type="color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          aria-label="Border color"
          className="w-7 h-7 rounded border border-slate-300 cursor-pointer"
          title="Border color"
        />
      </div>

      {/* Preset buttons */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
        {presets.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => trigger(p.id)}
            data-testid={`border-preset-${p.id}`}
            className={`py-1.5 px-1.5 rounded-lg border text-[10.5px] font-bold cursor-pointer transition-colors ${
              p.id === 'none'
                ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                : 'bg-white border-slate-300 text-slate-800 hover:bg-teal-50 hover:border-teal-400'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
};
