import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowRight,
  Check,
  Columns,
  Copy,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layout,
  Maximize2,
  Monitor,
  Plus,
  RotateCcw,
  Save,
  ShieldAlert,
  Smartphone,
  Tablet,
  Trash2,
  Upload
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWebsiteDesign } from '../context/WebsiteDesignContext';
import {
  AreaLayoutWidthConfig,
  BreakpointWidthConfig,
  ColumnAlignment,
  ColumnButtonStyle,
  ColumnWidgetType,
  DEFAULT_PAGE_COLUMN_LAYOUTS,
  DEFAULT_WEBSITE_LAYOUT_WIDTHS,
  DynamicPageColumn,
  LayoutBuilderPageId,
  LayoutWidthMode,
  LayoutWidthUnit,
  PageColumnLayoutConfig,
  PageColumnRow,
  WebsiteLayoutWidthSettings
} from '../types/websiteDesign';
import {
  LAYOUT_BUILDER_PAGES,
  MAX_COLUMNS_PER_ROW,
  MIN_COLUMN_WIDTH_PERCENT,
  clampPaddingX,
  clampWidthPercent,
  clampWidthPx,
  createDefaultRow,
  duplicateColumnById,
  insertColumnAt,
  moveColumnById,
  normalizeAreaLayoutWidthConfig,
  normalizePageColumnLayoutConfig,
  normalizeWebsiteLayoutWidthSettings,
  rebalanceColumnWidthsEqually,
  removeColumnById,
  resizeAdjacentColumns,
  resolveContainerInlineStyleForViewport,
  sanitizeSafeColumnUrl,
  updateColumnWidthRatio
} from '../utils/layoutBuilderUtils';
import { compressLogoFile } from '../services/websiteDesignService';
import { DynamicPageColumns } from './DynamicPageColumns';

type BuilderSubTab = 'widths' | 'columns';
type WidthAreaKey = 'header' | 'mainContent' | 'footer' | `page:${LayoutBuilderPageId}`;
type DeviceViewport = 'desktop' | 'tablet' | 'mobile';

const WIDTH_AREA_OPTIONS: Array<{ key: WidthAreaKey; label: string; group: 'global' | 'page' }> = [
  { key: 'header', label: 'Header Width', group: 'global' },
  { key: 'mainContent', label: 'Main Content Width', group: 'global' },
  { key: 'footer', label: 'Footer Width', group: 'global' },
  ...LAYOUT_BUILDER_PAGES.map((p) => ({
    key: `page:${p.id}` as WidthAreaKey,
    label: `${p.label}`,
    group: 'page' as const
  }))
];

const WIDGET_OPTIONS: Array<{ value: ColumnWidgetType; label: string }> = [
  { value: 'none', label: 'None (Text / Image / Link / Button)' },
  { value: 'latest_news', label: 'Latest News Feed' },
  { value: 'category_links', label: 'News Categories List' },
  { value: 'editorial_notice', label: 'Newsroom Editorial Notice' },
  { value: 'contact_summary', label: 'Contact Summary & Link' },
  { value: 'whatsapp_cta', label: 'WhatsApp Contact Button' }
];

export const AdminLayoutBuilder: React.FC = () => {
  const { isAdmin } = useAuth();
  const {
    layoutWidthSettings,
    pageColumnLayouts,
    updateDraftLayoutWidths,
    saveLayoutWidthSettings,
    updateDraftPageColumnLayout,
    saveSinglePageColumnLayout,
    setPreviewingDraft,
    isPublishing
  } = useWebsiteDesign();

  const [subTab, setSubTab] = useState<BuilderSubTab>('widths');
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // ==================== FEATURE 1 STATE: WIDTH SETTINGS ====================
  const [widthDraft, setWidthDraft] = useState<WebsiteLayoutWidthSettings>(() =>
    normalizeWebsiteLayoutWidthSettings(layoutWidthSettings)
  );
  const [selectedWidthArea, setSelectedWidthArea] = useState<WidthAreaKey>('mainContent');
  const [widthDevice, setWidthDevice] = useState<DeviceViewport>('desktop');
  const [isWidthDirty, setIsWidthDirty] = useState(false);

  // ==================== FEATURE 2 STATE: COLUMN BUILDER ====================
  const [selectedPageId, setSelectedPageId] = useState<LayoutBuilderPageId>('home');
  const [pendingPageSwitch, setPendingPageSwitch] = useState<LayoutBuilderPageId | null>(null);
  const [pageLayoutDraft, setPageLayoutDraft] = useState<PageColumnLayoutConfig>(() =>
    normalizePageColumnLayoutConfig('home', pageColumnLayouts?.home)
  );
  const [isColumnsDirty, setIsColumnsDirty] = useState(false);
  const [columnViewport, setColumnViewport] = useState<DeviceViewport>('desktop');
  const [showPublicPreviewMode, setShowPublicPreviewMode] = useState(false);

  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [selectedColumnId, setSelectedColumnId] = useState<string | null>(null);
  const [hoveredColumnId, setHoveredColumnId] = useState<string | null>(null);
  const [confirmDeleteColId, setConfirmDeleteColId] = useState<string | null>(null);
  const [confirmDeleteRowId, setConfirmDeleteRowId] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);

  // Drag-to-resize state
  const rowContainerRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const dragStateRef = useRef<{
    rowId: string;
    leftIndex: number;
    startX: number;
    containerWidth: number;
    initialColumns: DynamicPageColumn[];
  } | null>(null);

  useEffect(() => {
    if (!isWidthDirty) {
      setWidthDraft(normalizeWebsiteLayoutWidthSettings(layoutWidthSettings));
    }
  }, [layoutWidthSettings, isWidthDirty]);

  useEffect(() => {
    if (!isColumnsDirty) {
      const next = normalizePageColumnLayoutConfig(
        selectedPageId,
        pageColumnLayouts?.[selectedPageId]
      );
      setPageLayoutDraft(next);
      setSelectedRowId(next.rows[0]?.id || null);
      setSelectedColumnId(next.rows[0]?.columns[0]?.id || null);
    }
  }, [pageColumnLayouts, selectedPageId, isColumnsDirty]);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag || drag.containerWidth <= 0) return;
      const deltaPx = e.clientX - drag.startX;
      const deltaPercent = (deltaPx / drag.containerWidth) * 100;
      const resized = resizeAdjacentColumns(drag.initialColumns, drag.leftIndex, deltaPercent);
      setPageLayoutDraft((prev) => {
        const next: PageColumnLayoutConfig = {
          ...prev,
          rows: prev.rows.map((r) => (r.id === drag.rowId ? { ...r, columns: resized } : r))
        };
        updateDraftPageColumnLayout(selectedPageId, next);
        return next;
      });
      setIsColumnsDirty(true);
    };

    const handlePointerUp = () => {
      dragStateRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [selectedPageId, updateDraftPageColumnLayout]);

  if (!isAdmin) {
    return (
      <div
        data-testid="layout-builder-access-denied"
        className="rounded-lg border border-red-200 bg-white p-6 text-center space-y-2"
      >
        <ShieldAlert className="w-7 h-7 text-red-600 mx-auto" />
        <h3 className="text-sm font-bold text-slate-900">Administrator Access Required</h3>
        <p className="text-xs text-slate-600">
          Layout &amp; Column Builder controls are strictly restricted to the authorized administrator.
        </p>
      </div>
    );
  }

  // ==================== WIDTH HELPERS ====================
  const getSelectedAreaConfig = (): AreaLayoutWidthConfig => {
    if (selectedWidthArea === 'header') return widthDraft.header;
    if (selectedWidthArea === 'mainContent') return widthDraft.mainContent;
    if (selectedWidthArea === 'footer') return widthDraft.footer;
    const pageId = selectedWidthArea.replace('page:', '') as LayoutBuilderPageId;
    return widthDraft.pages[pageId];
  };

  const updateSelectedAreaConfig = (updater: (curr: AreaLayoutWidthConfig) => AreaLayoutWidthConfig) => {
    setWidthDraft((prev) => {
      const next: WebsiteLayoutWidthSettings = {
        ...prev,
        pages: { ...prev.pages }
      };
      if (selectedWidthArea === 'header') {
        next.header = normalizeAreaLayoutWidthConfig(
          updater(prev.header),
          DEFAULT_WEBSITE_LAYOUT_WIDTHS.header
        );
      } else if (selectedWidthArea === 'mainContent') {
        next.mainContent = normalizeAreaLayoutWidthConfig(
          updater(prev.mainContent),
          DEFAULT_WEBSITE_LAYOUT_WIDTHS.mainContent
        );
      } else if (selectedWidthArea === 'footer') {
        next.footer = normalizeAreaLayoutWidthConfig(
          updater(prev.footer),
          DEFAULT_WEBSITE_LAYOUT_WIDTHS.footer
        );
      } else {
        const pageId = selectedWidthArea.replace('page:', '') as LayoutBuilderPageId;
        next.pages[pageId] = normalizeAreaLayoutWidthConfig(
          updater(prev.pages[pageId]),
          DEFAULT_WEBSITE_LAYOUT_WIDTHS.pages[pageId]
        );
      }
      updateDraftLayoutWidths(next);
      setPreviewingDraft(true);
      return next;
    });
    setIsWidthDirty(true);
    setStatusBanner(null);
  };

  const updateActiveBreakpoint = (patch: Partial<BreakpointWidthConfig>) => {
    updateSelectedAreaConfig((curr) => ({
      ...curr,
      enabled: true,
      [widthDevice]: {
        ...curr[widthDevice],
        ...patch
      }
    }));
  };

  const handleSaveWidths = async () => {
    setStatusBanner(null);
    const result = await saveLayoutWidthSettings(
      widthDraft,
      'Updated Website Layout & Width Settings'
    );
    if (result.success) {
      setIsWidthDirty(false);
      setPreviewingDraft(false);
      setStatusBanner({
        type: 'success',
        text: 'Website layout and width settings saved to Cloud Firestore and applied.'
      });
    } else {
      setStatusBanner({
        type: 'error',
        text: result.error || 'Could not save layout width settings.'
      });
    }
  };

  const handleResetSingleAreaWidth = () => {
    updateSelectedAreaConfig(() => {
      if (selectedWidthArea === 'header') return DEFAULT_WEBSITE_LAYOUT_WIDTHS.header;
      if (selectedWidthArea === 'mainContent') return DEFAULT_WEBSITE_LAYOUT_WIDTHS.mainContent;
      if (selectedWidthArea === 'footer') return DEFAULT_WEBSITE_LAYOUT_WIDTHS.footer;
      const pageId = selectedWidthArea.replace('page:', '') as LayoutBuilderPageId;
      return DEFAULT_WEBSITE_LAYOUT_WIDTHS.pages[pageId];
    });
  };

  const handleResetAllWidths = () => {
    const reset = normalizeWebsiteLayoutWidthSettings(DEFAULT_WEBSITE_LAYOUT_WIDTHS);
    setWidthDraft(reset);
    updateDraftLayoutWidths(reset);
    setIsWidthDirty(true);
    setStatusBanner({
      type: 'success',
      text: 'All section widths reset in draft. Click Save Width Settings to publish.'
    });
  };

  // ==================== COLUMN BUILDER HELPERS ====================
  const commitPageDraft = (nextLayout: PageColumnLayoutConfig) => {
    setPageLayoutDraft(nextLayout);
    updateDraftPageColumnLayout(selectedPageId, nextLayout);
    setPreviewingDraft(true);
    setIsColumnsDirty(true);
    setStatusBanner(null);
  };

  const switchPageImmediate = (targetPage: LayoutBuilderPageId) => {
    setSelectedPageId(targetPage);
    setPendingPageSwitch(null);
    setIsColumnsDirty(false);
    setConfirmDeleteColId(null);
    setConfirmDeleteRowId(null);
    const loaded = normalizePageColumnLayoutConfig(targetPage, pageColumnLayouts?.[targetPage]);
    setPageLayoutDraft(loaded);
    setSelectedRowId(loaded.rows[0]?.id || null);
    setSelectedColumnId(loaded.rows[0]?.columns[0]?.id || null);
  };

  const handleRequestPageSwitch = (targetPage: LayoutBuilderPageId) => {
    if (targetPage === selectedPageId) return;
    if (isColumnsDirty) {
      setPendingPageSwitch(targetPage);
      return;
    }
    switchPageImmediate(targetPage);
  };

  const handleAddRow = () => {
    const newRow = createDefaultRow({
      title: `Column Section ${pageLayoutDraft.rows.length + 1}`,
      placement: pageLayoutDraft.rows.length === 0 ? 'top' : 'bottom'
    });
    const next: PageColumnLayoutConfig = {
      ...pageLayoutDraft,
      rows: [...pageLayoutDraft.rows, newRow]
    };
    commitPageDraft(next);
    setSelectedRowId(newRow.id);
    setSelectedColumnId(newRow.columns[0]?.id || null);
  };

  const updateRowById = (rowId: string, updater: (row: PageColumnRow) => PageColumnRow) => {
    const next: PageColumnLayoutConfig = {
      ...pageLayoutDraft,
      rows: pageLayoutDraft.rows.map((r) => (r.id === rowId ? updater(r) : r))
    };
    commitPageDraft(next);
  };

  const handleDeleteRow = (rowId: string) => {
    const remaining = pageLayoutDraft.rows.filter((r) => r.id !== rowId);
    commitPageDraft({ ...pageLayoutDraft, rows: remaining });
    setConfirmDeleteRowId(null);
    if (selectedRowId === rowId) {
      setSelectedRowId(remaining[0]?.id || null);
      setSelectedColumnId(remaining[0]?.columns[0]?.id || null);
    }
  };

  const handleInsertColumn = (rowId: string, targetIdx: number, side: 'left' | 'right') => {
    const targetRow = pageLayoutDraft.rows.find((r) => r.id === rowId);
    if (!targetRow || targetRow.columns.length >= MAX_COLUMNS_PER_ROW) return;
    const updatedCols = insertColumnAt(targetRow.columns, targetIdx, side);
    const insertedIdx = side === 'left' ? targetIdx : targetIdx + 1;
    const insertedCol = updatedCols[insertedIdx];
    updateRowById(rowId, (r) => ({ ...r, columns: updatedCols }));
    if (insertedCol) {
      setSelectedRowId(rowId);
      setSelectedColumnId(insertedCol.id);
    }
  };

  const handleDuplicateColumn = (rowId: string, colId: string) => {
    const targetRow = pageLayoutDraft.rows.find((r) => r.id === rowId);
    if (!targetRow || targetRow.columns.length >= MAX_COLUMNS_PER_ROW) return;
    const oldIdx = targetRow.columns.findIndex((c) => c.id === colId);
    const updatedCols = duplicateColumnById(targetRow.columns, colId);
    updateRowById(rowId, (r) => ({ ...r, columns: updatedCols }));
    const cloned = updatedCols[oldIdx + 1];
    if (cloned) {
      setSelectedRowId(rowId);
      setSelectedColumnId(cloned.id);
    }
  };

  const handleRemoveColumn = (rowId: string, colId: string) => {
    const targetRow = pageLayoutDraft.rows.find((r) => r.id === rowId);
    if (!targetRow) return;
    const updatedCols = removeColumnById(targetRow.columns, colId);
    setConfirmDeleteColId(null);
    if (updatedCols.length === 0) {
      handleDeleteRow(rowId);
      return;
    }
    updateRowById(rowId, (r) => ({ ...r, columns: updatedCols }));
    if (selectedColumnId === colId) {
      setSelectedColumnId(updatedCols[0]?.id || null);
    }
  };

  const handleMoveColumn = (rowId: string, colId: string, direction: 'left' | 'right') => {
    updateRowById(rowId, (r) => ({
      ...r,
      columns: moveColumnById(r.columns, colId, direction)
    }));
  };

  const updateSelectedColumn = (patch: Partial<DynamicPageColumn>) => {
    if (!selectedRowId || !selectedColumnId) return;
    updateRowById(selectedRowId, (r) => ({
      ...r,
      columns: r.columns.map((c) => (c.id === selectedColumnId ? { ...c, ...patch } : c))
    }));
  };

  const handleUploadColumnImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedRowId || !selectedColumnId) return;
    setImageError(null);
    try {
      let dataUrl = await compressLogoFile(file, 640);
      if (dataUrl.length > 140_000) {
        dataUrl = await compressLogoFile(file, 420);
      }
      if (dataUrl.length > 180_000) {
        setImageError('Image is too large after compression. Choose a smaller image or use an HTTPS URL.');
        return;
      }
      updateSelectedColumn({ imageUrl: dataUrl, imageAlt: file.name.replace(/\.[^.]+$/, '') });
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Failed to process image file.');
    }
  };

  const handleSavePageColumns = async () => {
    setStatusBanner(null);
    const result = await saveSinglePageColumnLayout(
      selectedPageId,
      pageLayoutDraft,
      `Saved dynamic columns for ${selectedPageId} page`
    );
    if (result.success) {
      setIsColumnsDirty(false);
      setPreviewingDraft(false);
      setStatusBanner({
        type: 'success',
        text: `Column layout for "${LAYOUT_BUILDER_PAGES.find((p) => p.id === selectedPageId)?.label || selectedPageId}" saved to Cloud Firestore.`
      });
    } else {
      setStatusBanner({
        type: 'error',
        text: result.error || 'Could not save page column layout.'
      });
    }
  };

  const handleDiscardColumnDraft = () => {
    const published = normalizePageColumnLayoutConfig(
      selectedPageId,
      pageColumnLayouts?.[selectedPageId] || DEFAULT_PAGE_COLUMN_LAYOUTS[selectedPageId]
    );
    setPageLayoutDraft(published);
    updateDraftPageColumnLayout(selectedPageId, published);
    setIsColumnsDirty(false);
    setPreviewingDraft(false);
    setSelectedRowId(published.rows[0]?.id || null);
    setSelectedColumnId(published.rows[0]?.columns[0]?.id || null);
  };

  const activeAreaConfig = getSelectedAreaConfig();
  const activeBreakpoint = activeAreaConfig[widthDevice];
  const selectedRow =
    pageLayoutDraft.rows.find((r) => r.id === selectedRowId) || pageLayoutDraft.rows[0] || null;
  const selectedColumn =
    selectedRow?.columns.find((c) => c.id === selectedColumnId) ||
    selectedRow?.columns[0] ||
    null;

  const previewFrameWidthClass =
    columnViewport === 'mobile'
      ? 'max-w-[375px] mx-auto'
      : columnViewport === 'tablet'
        ? 'max-w-[768px] mx-auto'
        : 'w-full';

  return (
    <div data-testid="admin-layout-builder" className="space-y-4">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Layout className="w-5 h-5 text-teal-700" />
            <span>Website Layout &amp; Dynamic Column Builder</span>
          </h2>
          <p className="text-xs text-slate-600">
            Configure section container widths across devices and build responsive multi-column sections per page.
          </p>
        </div>

        {/* Single-line Sub-tab Switcher */}
        <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200 self-start lg:self-auto">
          <button
            type="button"
            data-testid="subtab-width-settings"
            onClick={() => {
              setSubTab('widths');
              setStatusBanner(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              subTab === 'widths'
                ? 'bg-white text-slate-900 border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5 text-teal-700" />
            <span>Website Layout &amp; Width Settings</span>
          </button>
          <button
            type="button"
            data-testid="subtab-column-builder"
            onClick={() => {
              setSubTab('columns');
              setStatusBanner(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              subTab === 'columns'
                ? 'bg-white text-slate-900 border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Columns className="w-3.5 h-3.5 text-teal-700" />
            <span>Dynamic Page Column Builder</span>
          </button>
        </div>
      </div>

      {statusBanner && (
        <div
          data-testid="layout-builder-status"
          className={`rounded-lg border px-4 py-3 text-xs font-medium flex items-center gap-2 ${
            statusBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {statusBanner.type === 'success' ? (
            <Check className="w-4 h-4 text-emerald-700 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0" />
          )}
          <span>{statusBanner.text}</span>
        </div>
      )}

      {/* ==================== TAB 1: WEBSITE LAYOUT & WIDTH SETTINGS ==================== */}
      {subTab === 'widths' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Left Rail: Target Area Selector */}
          <div className="xl:col-span-3 bg-white border border-slate-200 rounded-lg p-4 space-y-4">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Global Layout Areas
              </h3>
              <div className="space-y-1">
                {WIDTH_AREA_OPTIONS.filter((o) => o.group === 'global').map((opt) => {
                  const cfg =
                    opt.key === 'header'
                      ? widthDraft.header
                      : opt.key === 'mainContent'
                        ? widthDraft.mainContent
                        : widthDraft.footer;
                  const active = selectedWidthArea === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      data-testid={`width-area-${opt.key}`}
                      onClick={() => setSelectedWidthArea(opt.key)}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-teal-50 border-teal-600 text-teal-900'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500">
                        {cfg.enabled
                          ? cfg.desktop.mode === 'full'
                            ? '100%'
                            : `${cfg.desktop.maxWidthValue}${cfg.desktop.maxWidthUnit}`
                          : 'Default'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Individual Page Widths
              </h3>
              <div className="space-y-1">
                {WIDTH_AREA_OPTIONS.filter((o) => o.group === 'page').map((opt) => {
                  const pageId = opt.key.replace('page:', '') as LayoutBuilderPageId;
                  const cfg = widthDraft.pages[pageId];
                  const active = selectedWidthArea === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      data-testid={`width-area-${opt.key}`}
                      onClick={() => setSelectedWidthArea(opt.key)}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-teal-50 border-teal-600 text-teal-900'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500">
                        {cfg.enabled
                          ? cfg.desktop.mode === 'full'
                            ? '100%'
                            : `${cfg.desktop.maxWidthValue}${cfg.desktop.maxWidthUnit}`
                          : 'Default'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Main Panel: Controls & Scaled Live Preview */}
          <div className="xl:col-span-9 space-y-4">
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
              {/* Top Controls Row */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {WIDTH_AREA_OPTIONS.find((o) => o.key === selectedWidthArea)?.label}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Enable custom sizing to override the default container width cleanly across devices.
                  </p>
                </div>

                <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    data-testid="width-area-enable-toggle"
                    checked={activeAreaConfig.enabled}
                    onChange={(e) =>
                      updateSelectedAreaConfig((curr) => ({ ...curr, enabled: e.target.checked }))
                    }
                    className="w-4 h-4 accent-teal-700 rounded cursor-pointer"
                  />
                  <span className="text-xs font-bold text-slate-800">
                    {activeAreaConfig.enabled ? 'Custom Width Enabled' : 'Use Default Theme Width'}
                  </span>
                </label>
              </div>

              {/* Device Selector */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200">
                  {(
                    [
                      { id: 'desktop', label: 'Desktop (>=1024px)', Icon: Monitor },
                      { id: 'tablet', label: 'Tablet (640-1023px)', Icon: Tablet },
                      { id: 'mobile', label: 'Mobile (<640px)', Icon: Smartphone }
                    ] as const
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      data-testid={`width-device-${id}`}
                      onClick={() => setWidthDevice(id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer ${
                        widthDevice === id
                          ? 'bg-white text-slate-900 border border-slate-200'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleResetSingleAreaWidth}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Selected Area</span>
                </button>
              </div>

              {/* Layout Mode Presets */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(
                  [
                    {
                      mode: 'full' as LayoutWidthMode,
                      title: 'Full Width (100%)',
                      desc: 'Stretches across the viewport edge-to-edge, like the footer.'
                    },
                    {
                      mode: 'boxed' as LayoutWidthMode,
                      title: 'Boxed / Contained',
                      desc: 'Centered readable container with balanced side margins.'
                    },
                    {
                      mode: 'custom' as LayoutWidthMode,
                      title: 'Custom Width (px / %)',
                      desc: 'Exact max-width via slider and numeric input.'
                    }
                  ] as const
                ).map((item) => {
                  const isModeActive = activeBreakpoint.mode === item.mode;
                  return (
                    <button
                      key={item.mode}
                      type="button"
                      data-testid={`width-mode-${item.mode}`}
                      onClick={() => {
                        if (item.mode === 'full') {
                          updateActiveBreakpoint({ mode: 'full', maxWidthUnit: '%', maxWidthValue: 100 });
                        } else if (item.mode === 'boxed') {
                          updateActiveBreakpoint({
                            mode: 'boxed',
                            maxWidthUnit: 'px',
                            maxWidthValue: widthDevice === 'mobile' ? 480 : 1200
                          });
                        } else {
                          updateActiveBreakpoint({ mode: 'custom' });
                        }
                      }}
                      className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                        isModeActive
                          ? 'bg-teal-50/70 border-teal-600 text-slate-900'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-bold">{item.title}</div>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{item.desc}</p>
                    </button>
                  );
                })}
              </div>

              {/* Width & Side Padding Controls */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
                {/* Width Control */}
                <div className="space-y-2 border border-slate-200 rounded-lg p-4 bg-slate-50/50">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-800">
                      Container Max Width ({widthDevice})
                    </label>
                    <div className="inline-flex border border-slate-200 rounded-md overflow-hidden bg-white">
                      {(['px', '%'] as LayoutWidthUnit[]).map((unit) => (
                        <button
                          key={unit}
                          type="button"
                          disabled={activeBreakpoint.mode === 'full'}
                          onClick={() =>
                            updateActiveBreakpoint({
                              mode: 'custom',
                              maxWidthUnit: unit,
                              maxWidthValue: unit === '%' ? 92 : 1280
                            })
                          }
                          className={`px-2.5 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-40 ${
                            activeBreakpoint.maxWidthUnit === unit
                              ? 'bg-slate-900 text-white'
                              : 'text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {unit}
                        </button>
                      ))}
                    </div>
                  </div>

                  {activeBreakpoint.mode === 'full' ? (
                    <div className="text-xs text-slate-600 py-2 font-mono tabular-nums">
                      100% Full Viewport Width
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        aria-label="Container width slider"
                        min={activeBreakpoint.maxWidthUnit === '%' ? 30 : 320}
                        max={
                          activeBreakpoint.maxWidthUnit === '%'
                            ? 100
                            : widthDevice === 'mobile'
                              ? 640
                              : 2400
                        }
                        step={activeBreakpoint.maxWidthUnit === '%' ? 1 : 16}
                        value={activeBreakpoint.maxWidthValue}
                        onChange={(e) =>
                          updateActiveBreakpoint({
                            mode: activeBreakpoint.mode === 'boxed' ? 'boxed' : 'custom',
                            maxWidthValue:
                              activeBreakpoint.maxWidthUnit === '%'
                                ? clampWidthPercent(e.target.value)
                                : clampWidthPx(e.target.value)
                          })
                        }
                        className="flex-1 accent-teal-700 cursor-pointer"
                      />
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          data-testid="width-numeric-input"
                          aria-label="Container width value"
                          min={activeBreakpoint.maxWidthUnit === '%' ? 30 : 320}
                          max={
                            activeBreakpoint.maxWidthUnit === '%'
                              ? 100
                              : widthDevice === 'mobile'
                                ? 640
                                : 2400
                          }
                          value={activeBreakpoint.maxWidthValue}
                          onChange={(e) =>
                            updateActiveBreakpoint({
                              mode: activeBreakpoint.mode === 'boxed' ? 'boxed' : 'custom',
                              maxWidthValue:
                                activeBreakpoint.maxWidthUnit === '%'
                                  ? clampWidthPercent(e.target.value)
                                  : clampWidthPx(e.target.value)
                            })
                          }
                          className="w-20 px-2 py-1.5 border border-slate-300 rounded-md text-xs font-mono tabular-nums text-right bg-white"
                        />
                        <span className="text-xs font-semibold text-slate-500">
                          {activeBreakpoint.maxWidthUnit}
                        </span>
                      </div>
                    </div>
                  )}
                  {widthDevice === 'mobile' && (
                    <p className="text-[11px] text-slate-500">
                      Mobile widths are automatically bounded with max-width: 100% to prevent horizontal scrollbars.
                    </p>
                  )}
                </div>

                {/* Horizontal Padding / Minimum Side Spacing */}
                <div className="space-y-2 border border-slate-200 rounded-lg p-4 bg-slate-50/50">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-800">
                      Minimum Side Spacing / Padding
                    </label>
                    <span className="text-xs font-mono tabular-nums text-slate-600">
                      {activeBreakpoint.paddingX}px
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      aria-label="Side padding slider"
                      min={0}
                      max={160}
                      step={2}
                      value={activeBreakpoint.paddingX}
                      onChange={(e) =>
                        updateActiveBreakpoint({ paddingX: clampPaddingX(e.target.value) })
                      }
                      className="flex-1 accent-teal-700 cursor-pointer"
                    />
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        data-testid="padding-numeric-input"
                        aria-label="Side padding px"
                        min={0}
                        max={160}
                        value={activeBreakpoint.paddingX}
                        onChange={(e) =>
                          updateActiveBreakpoint({ paddingX: clampPaddingX(e.target.value) })
                        }
                        className="w-20 px-2 py-1.5 border border-slate-300 rounded-md text-xs font-mono tabular-nums text-right bg-white"
                      />
                      <span className="text-xs font-semibold text-slate-500">px</span>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Horizontal inner spacing applied on the left and right edges of this section.
                  </p>
                </div>
              </div>

              {/* Scaled Wireframe Preview */}
              <div className="border border-slate-200 rounded-lg bg-slate-100 p-4 space-y-2.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                  <span>Live Width Proportions Preview ({widthDevice.toUpperCase()})</span>
                  <span className="font-mono tabular-nums">
                    Header: {widthDraft.header.enabled ? (widthDraft.header[widthDevice].mode === 'full' ? '100%' : `${widthDraft.header[widthDevice].maxWidthValue}${widthDraft.header[widthDevice].maxWidthUnit}`) : 'Default'} | Main: {widthDraft.mainContent.enabled ? (widthDraft.mainContent[widthDevice].mode === 'full' ? '100%' : `${widthDraft.mainContent[widthDevice].maxWidthValue}${widthDraft.mainContent[widthDevice].maxWidthUnit}`) : 'Default'} | Footer: {widthDraft.footer.enabled ? (widthDraft.footer[widthDevice].mode === 'full' ? '100%' : `${widthDraft.footer[widthDevice].maxWidthValue}${widthDraft.footer[widthDevice].maxWidthUnit}`) : 'Default'}
                  </span>
                </div>

                <div className="bg-white border border-slate-300 rounded-md overflow-hidden space-y-3 py-3">
                  {/* Header strip */}
                  <div className="w-full border-y border-slate-200 bg-slate-50">
                    <div
                      style={resolveContainerInlineStyleForViewport(widthDraft.header, widthDevice)}
                      className="py-2"
                    >
                      <div className="h-6 rounded border border-teal-500/40 bg-teal-50 px-2 flex items-center justify-between text-[11px] font-semibold text-teal-900">
                        <span>Header Container</span>
                        <span className="font-mono tabular-nums">
                          {widthDraft.header.enabled
                            ? widthDraft.header[widthDevice].mode === 'full'
                              ? '100%'
                              : `${widthDraft.header[widthDevice].maxWidthValue}${widthDraft.header[widthDevice].maxWidthUnit}`
                            : 'Default (1280px)'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Main Page Area strip */}
                  <div className="w-full">
                    <div
                      style={resolveContainerInlineStyleForViewport(
                        selectedWidthArea.startsWith('page:')
                          ? widthDraft.pages[
                              selectedWidthArea.replace('page:', '') as LayoutBuilderPageId
                            ]
                          : widthDraft.mainContent,
                        widthDevice
                      )}
                    >
                      <div className="h-16 rounded border border-slate-300 bg-slate-50 px-3 py-2 flex flex-col justify-between text-[11px] text-slate-700">
                        <div className="flex items-center justify-between font-semibold">
                          <span>
                            {selectedWidthArea.startsWith('page:')
                              ? `${WIDTH_AREA_OPTIONS.find((o) => o.key === selectedWidthArea)?.label} Container`
                              : 'Main Content Container'}
                          </span>
                          <span className="font-mono tabular-nums">
                            {(() => {
                              const target = selectedWidthArea.startsWith('page:')
                                ? widthDraft.pages[
                                    selectedWidthArea.replace('page:', '') as LayoutBuilderPageId
                                  ]
                                : widthDraft.mainContent;
                              if (!target.enabled) return 'Default';
                              return target[widthDevice].mode === 'full'
                                ? '100%'
                                : `${target[widthDevice].maxWidthValue}${target[widthDevice].maxWidthUnit}`;
                            })()}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-500">
                          Articles, page sections, and dynamic columns align inside this container.
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Footer strip */}
                  <div className="w-full bg-slate-900">
                    <div
                      style={resolveContainerInlineStyleForViewport(widthDraft.footer, widthDevice)}
                      className="py-2"
                    >
                      <div className="h-7 rounded border border-teal-400/40 bg-slate-800 px-2 flex items-center justify-between text-[11px] font-semibold text-slate-100">
                        <span>Footer Container</span>
                        <span className="font-mono tabular-nums">
                          {widthDraft.footer.enabled
                            ? widthDraft.footer[widthDevice].mode === 'full'
                              ? '100%'
                              : `${widthDraft.footer[widthDevice].maxWidthValue}${widthDraft.footer[widthDevice].maxWidthUnit}`
                            : 'Default (1280px)'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Save / Reset Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={handleResetAllWidths}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset All Widths</span>
                </button>

                <button
                  type="button"
                  data-testid="save-layout-widths-btn"
                  disabled={isPublishing}
                  onClick={handleSaveWidths}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-md bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{isPublishing ? 'Saving...' : 'Save Width Settings'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: DYNAMIC PAGE COLUMN BUILDER ==================== */}
      {subTab === 'columns' && (
        <div className="space-y-4">
          {/* Top Bar: Page Selector & Viewport Switcher */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Page Tabs */}
              <div className="flex flex-wrap items-center gap-1.5">
                {LAYOUT_BUILDER_PAGES.map((page) => {
                  const rowCount =
                    page.id === selectedPageId
                      ? pageLayoutDraft.rows.length
                      : (pageColumnLayouts?.[page.id]?.rows?.length || 0);
                  const active = page.id === selectedPageId;
                  return (
                    <button
                      key={page.id}
                      type="button"
                      data-testid={`column-page-tab-${page.id}`}
                      onClick={() => handleRequestPageSwitch(page.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-teal-700 border-teal-700 text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{page.label}</span>
                      <span
                        className={`text-[10px] font-mono tabular-nums ${
                          active ? 'text-teal-100' : 'text-slate-400'
                        }`}
                      >
                        ({rowCount})
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Viewport + Preview Mode + Add Row */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex bg-slate-100 p-1 rounded-md border border-slate-200">
                  {(
                    [
                      { id: 'desktop', Icon: Monitor, label: 'Desktop' },
                      { id: 'tablet', Icon: Tablet, label: 'Tablet' },
                      { id: 'mobile', Icon: Smartphone, label: 'Mobile' }
                    ] as const
                  ).map(({ id, Icon, label }) => (
                    <button
                      key={id}
                      type="button"
                      data-testid={`column-viewport-${id}`}
                      onClick={() => setColumnViewport(id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                        columnViewport === id
                          ? 'bg-white text-slate-900 border border-slate-200'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  data-testid="toggle-column-public-preview"
                  onClick={() => setShowPublicPreviewMode((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                    showPublicPreviewMode
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {showPublicPreviewMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showPublicPreviewMode ? 'Back to Editor' : 'Public Preview'}</span>
                </button>

                <button
                  type="button"
                  data-testid="add-column-row-btn"
                  onClick={handleAddRow}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Column Row</span>
                </button>
              </div>
            </div>

            {pendingPageSwitch && (
              <div className="rounded-md border border-amber-300 bg-amber-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
                <span>
                  You have unsaved column edits on <strong>{selectedPageId}</strong>. Save before switching to{' '}
                  <strong>{pendingPageSwitch}</strong>?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingPageSwitch(null)}
                    className="px-2.5 py-1 rounded border border-amber-300 bg-white font-semibold cursor-pointer"
                  >
                    Stay
                  </button>
                  <button
                    type="button"
                    onClick={() => switchPageImmediate(pendingPageSwitch)}
                    className="px-2.5 py-1 rounded bg-amber-700 text-white font-semibold cursor-pointer"
                  >
                    Discard &amp; Switch
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Public Preview Mode OR Interactive Editor + Inspector */}
          {showPublicPreviewMode ? (
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Public Visitor Preview ({selectedPageId} — {columnViewport})
                </span>
                <span className="text-xs text-slate-500">
                  Admin (+) controls are completely hidden here, matching live visitor rendering.
                </span>
              </div>
              <div className={`border border-slate-200 rounded-lg p-4 bg-slate-50 space-y-6 ${previewFrameWidthClass}`}>
                <DynamicPageColumns
                  pageId={selectedPageId}
                  placement="top"
                  previewRows={pageLayoutDraft.rows}
                  previewViewport={columnViewport}
                />
                <div className="border border-dashed border-slate-300 rounded-md p-6 text-center text-xs text-slate-500 bg-white">
                  Main Content of {LAYOUT_BUILDER_PAGES.find((p) => p.id === selectedPageId)?.label}
                </div>
                <DynamicPageColumns
                  pageId={selectedPageId}
                  placement="bottom"
                  previewRows={pageLayoutDraft.rows}
                  previewViewport={columnViewport}
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
              {/* Interactive Word-Style Column Canvas */}
              <div className="xl:col-span-8 space-y-4">
                {pageLayoutDraft.rows.length === 0 ? (
                  <div className="bg-white border border-dashed border-slate-300 rounded-lg p-10 text-center space-y-3">
                    <Columns className="w-8 h-8 text-slate-400 mx-auto" />
                    <h3 className="text-sm font-bold text-slate-900">
                      No Custom Column Rows on {LAYOUT_BUILDER_PAGES.find((p) => p.id === selectedPageId)?.label}
                    </h3>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Click Add Column Row to create a responsive multi-column section. Hover or select any column to use the (+) Left/Right buttons just like a Word table.
                    </p>
                    <button
                      type="button"
                      onClick={handleAddRow}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Create First Column Row</span>
                    </button>
                  </div>
                ) : (
                  pageLayoutDraft.rows.map((row, rowIdx) => (
                    <div
                      key={row.id}
                      data-testid={`builder-row-${row.id}`}
                      className="bg-white border border-slate-200 rounded-lg p-4 space-y-3"
                    >
                      {/* Row Toolbar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-mono font-bold text-slate-400">
                            #{rowIdx + 1}
                          </span>
                          <input
                            type="text"
                            value={row.title}
                            onChange={(e) =>
                              updateRowById(row.id, (r) => ({ ...r, title: e.target.value }))
                            }
                            aria-label="Row section title"
                            className="px-2.5 py-1 border border-slate-300 rounded-md text-xs font-semibold text-slate-800 w-44"
                          />
                          <select
                            value={row.placement}
                            onChange={(e) =>
                              updateRowById(row.id, (r) => ({
                                ...r,
                                placement: e.target.value === 'top' ? 'top' : 'bottom'
                              }))
                            }
                            aria-label="Row placement on page"
                            className="px-2 py-1 border border-slate-300 rounded-md text-xs font-medium text-slate-700 bg-white"
                          >
                            <option value="top">Top of Page</option>
                            <option value="bottom">Bottom of Page</option>
                          </select>
                          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={row.enabled}
                              onChange={(e) =>
                                updateRowById(row.id, (r) => ({ ...r, enabled: e.target.checked }))
                              }
                              className="accent-teal-700"
                            />
                            <span>Visible</span>
                          </label>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600">
                            <span>Gap</span>
                            <input
                              type="number"
                              min={0}
                              max={48}
                              value={row.gapPx}
                              onChange={(e) =>
                                updateRowById(row.id, (r) => ({
                                  ...r,
                                  gapPx: Math.min(48, Math.max(0, Number(e.target.value) || 0))
                                }))
                              }
                              className="w-12 px-1.5 py-0.5 border border-slate-300 rounded text-xs font-mono tabular-nums text-right"
                            />
                            <span>px</span>
                          </label>

                          <button
                            type="button"
                            onClick={() =>
                              updateRowById(row.id, (r) => ({
                                ...r,
                                columns: rebalanceColumnWidthsEqually(r.columns)
                              }))
                            }
                            className="px-2.5 py-1 rounded border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            Equalize Widths
                          </button>

                          {confirmDeleteRowId === row.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDeleteRow(row.id)}
                                className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteRowId(null)}
                                className="px-2 py-1 rounded border border-slate-200 text-[11px] font-semibold text-slate-600 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteRowId(row.id)}
                              title="Delete row"
                              className="p-1.5 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Word-Style Column Canvas */}
                      <div className={previewFrameWidthClass}>
                        <div
                          ref={(el) => {
                            rowContainerRefs.current[row.id] = el;
                          }}
                          className={`flex ${
                            columnViewport === 'mobile' && row.stackOnMobile
                              ? 'flex-col gap-3'
                              : columnViewport === 'tablet'
                                ? 'flex-wrap gap-3'
                                : 'flex-nowrap items-stretch'
                          }`}
                        >
                          {row.columns.map((col, colIdx) => {
                            const isSelected = selectedColumn?.id === col.id;
                            const isHovered = hoveredColumnId === col.id;
                            const showPlusButtons = isSelected || isHovered;
                            const canAddColumn = row.columns.length < MAX_COLUMNS_PER_ROW;

                            const colFlexStyle: React.CSSProperties =
                              columnViewport === 'desktop'
                                ? { width: `${col.widthPercent}%` }
                                : columnViewport === 'tablet'
                                  ? {
                                      width:
                                        col.tabletWidthPercent >= 100
                                          ? '100%'
                                          : 'calc(50% - 6px)'
                                    }
                                  : { width: '100%' };

                            return (
                              <React.Fragment key={col.id}>
                                <div
                                  data-testid={`builder-col-${col.id}`}
                                  onMouseEnter={() => setHoveredColumnId(col.id)}
                                  onMouseLeave={() =>
                                    setHoveredColumnId((curr) => (curr === col.id ? null : curr))
                                  }
                                  onClick={() => {
                                    setSelectedRowId(row.id);
                                    setSelectedColumnId(col.id);
                                  }}
                                  style={colFlexStyle}
                                  className={`relative rounded-lg border transition-colors p-3 flex flex-col justify-between gap-2 min-w-0 cursor-pointer ${
                                    isSelected
                                      ? 'border-teal-600 ring-2 ring-teal-500/20 bg-teal-50/20'
                                      : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
                                  }`}
                                >
                                  {/* Word-Table-Style (+) Button on LEFT edge */}
                                  {canAddColumn && (
                                    <button
                                      type="button"
                                      data-testid={`insert-left-${col.id}`}
                                      title="Insert column to the left"
                                      aria-label="Insert column left"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleInsertColumn(row.id, colIdx, 'left');
                                      }}
                                      className={`absolute -left-3 top-1/2 -translate-y-1/2 z-20 w-6 h-6 rounded-full bg-teal-700 hover:bg-teal-600 text-white border-2 border-white shadow-sm flex items-center justify-center transition-opacity cursor-pointer ${
                                        showPlusButtons
                                          ? 'opacity-100'
                                          : 'opacity-0 pointer-events-none'
                                      }`}
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                    </button>
                                  )}

                                  {/* Word-Table-Style (+) Button on RIGHT edge */}
                                  {canAddColumn && (
                                    <button
                                      type="button"
                                      data-testid={`insert-right-${col.id}`}
                                      title="Insert column to the right"
                                      aria-label="Insert column right"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleInsertColumn(row.id, colIdx, 'right');
                                      }}
                                      className={`absolute -right-3 top-1/2 -translate-y-1/2 z-20 w-6 h-6 rounded-full bg-teal-700 hover:bg-teal-600 text-white border-2 border-white shadow-sm flex items-center justify-center transition-opacity cursor-pointer ${
                                        showPlusButtons
                                          ? 'opacity-100'
                                          : 'opacity-0 pointer-events-none'
                                      }`}
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                    </button>
                                  )}

                                  {/* Column Card Header Controls */}
                                  <div className="flex items-center justify-between gap-1 border-b border-slate-200 pb-1.5">
                                    <span className="text-[11px] font-mono font-bold tabular-nums text-slate-600">
                                      {col.widthPercent.toFixed(1)}%
                                    </span>

                                    <div className="flex items-center gap-0.5">
                                      <button
                                        type="button"
                                        data-testid={`move-left-${col.id}`}
                                        disabled={colIdx === 0}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleMoveColumn(row.id, col.id, 'left');
                                        }}
                                        title="Move column left"
                                        className="p-1 rounded hover:bg-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                                      >
                                        <ArrowLeft className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        data-testid={`move-right-${col.id}`}
                                        disabled={colIdx === row.columns.length - 1}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleMoveColumn(row.id, col.id, 'right');
                                        }}
                                        title="Move column right"
                                        className="p-1 rounded hover:bg-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                                      >
                                        <ArrowRight className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        data-testid={`duplicate-col-${col.id}`}
                                        disabled={!canAddColumn}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleDuplicateColumn(row.id, col.id);
                                        }}
                                        title="Duplicate column"
                                        className="p-1 rounded hover:bg-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                                      >
                                        <Copy className="w-3 h-3" />
                                      </button>

                                      {confirmDeleteColId === col.id ? (
                                        <button
                                          type="button"
                                          data-testid={`confirm-delete-col-${col.id}`}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleRemoveColumn(row.id, col.id);
                                          }}
                                          className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                                        >
                                          Delete
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          data-testid={`delete-col-${col.id}`}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setConfirmDeleteColId(col.id);
                                          }}
                                          title="Remove column"
                                          className="p-1 rounded hover:bg-rose-100 text-rose-600 cursor-pointer"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  {/* Mini Visual Content Preview */}
                                  <div
                                    className="rounded border p-2.5 space-y-1.5 min-h-[76px]"
                                    style={{
                                      backgroundColor: col.backgroundColor || '#ffffff',
                                      color: col.textColor || '#1e293b',
                                      borderColor: col.borderColor || '#e2e8f0',
                                      textAlign: col.alignment
                                    }}
                                  >
                                    {sanitizeSafeColumnUrl(col.imageUrl, true) && (
                                      <div className="h-12 w-full overflow-hidden rounded border border-black/10">
                                        <img
                                          src={sanitizeSafeColumnUrl(col.imageUrl, true)}
                                          alt={col.imageAlt || col.heading}
                                          className="w-full h-full object-cover"
                                        />
                                      </div>
                                    )}
                                    <div className="text-xs font-bold truncate">
                                      {col.heading || 'Untitled Column'}
                                    </div>
                                    <div className="text-[11px] opacity-80 line-clamp-2">
                                      {col.text || 'Empty text'}
                                    </div>
                                    {col.widgetType !== 'none' && (
                                      <div className="text-[10px] font-mono uppercase tracking-wider opacity-75">
                                        Widget: {col.widgetType.replace('_', ' ')}
                                      </div>
                                    )}
                                  </div>

                                  {/* Device Visibility Indicators */}
                                  <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
                                    <span>
                                      {[
                                        col.visibleDesktop ? 'D' : null,
                                        col.visibleTablet ? 'T' : null,
                                        col.visibleMobile ? 'M' : null
                                      ]
                                        .filter(Boolean)
                                        .join('/') || 'Hidden'}
                                    </span>
                                    <span>ID: {col.id.slice(-6)}</span>
                                  </div>
                                </div>

                                {/* Drag-to-Resize Handle Between Adjacent Columns on Desktop */}
                                {columnViewport === 'desktop' &&
                                  colIdx < row.columns.length - 1 && (
                                    <div
                                      role="separator"
                                      aria-orientation="vertical"
                                      aria-label={`Resize boundary between column ${colIdx + 1} and ${colIdx + 2}`}
                                      tabIndex={0}
                                      data-testid={`resize-handle-${row.id}-${colIdx}`}
                                      onPointerDown={(e) => {
                                        e.preventDefault();
                                        const rect =
                                          rowContainerRefs.current[row.id]?.getBoundingClientRect();
                                        dragStateRef.current = {
                                          rowId: row.id,
                                          leftIndex: colIdx,
                                          startX: e.clientX,
                                          containerWidth: rect?.width || 800,
                                          initialColumns: row.columns
                                        };
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                                          e.preventDefault();
                                          const step = e.key === 'ArrowRight' ? 2 : -2;
                                          const resized = resizeAdjacentColumns(
                                            row.columns,
                                            colIdx,
                                            step
                                          );
                                          updateRowById(row.id, (r) => ({ ...r, columns: resized }));
                                        }
                                      }}
                                      title="Drag left/right to resize adjacent columns"
                                      className="w-3 shrink-0 flex items-center justify-center cursor-col-resize group select-none"
                                    >
                                      <span className="w-1 h-10 rounded-full bg-slate-300 group-hover:bg-teal-600 transition-colors" />
                                    </div>
                                  )}
                              </React.Fragment>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Right Column Inspector */}
              <div className="xl:col-span-4 bg-white border border-slate-200 rounded-lg p-4 space-y-4">
                {!selectedColumn || !selectedRow ? (
                  <div className="text-center py-8 space-y-2">
                    <p className="text-xs font-bold text-slate-700">No Column Selected</p>
                    <p className="text-[11px] text-slate-500">
                      Add a row or click any column in the visual editor to customize its width, content, widget, or styling.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="border-b border-slate-200 pb-2.5 flex items-center justify-between">
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                          Column Inspector
                        </h3>
                        <p className="text-[11px] text-slate-500 font-mono">
                          {selectedColumn.id}
                        </p>
                      </div>
                      <span className="text-xs font-mono font-bold tabular-nums text-teal-800">
                        {selectedColumn.widthPercent.toFixed(1)}%
                      </span>
                    </div>

                    {/* Width & Responsive Visibility */}
                    <div className="space-y-3 border-b border-slate-200 pb-4">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold text-slate-700">
                          Desktop Width (%)
                        </label>
                        <input
                          type="number"
                          min={MIN_COLUMN_WIDTH_PERCENT}
                          max={100}
                          step={1}
                          value={Math.round(selectedColumn.widthPercent)}
                          onChange={(e) => {
                            const updated = updateColumnWidthRatio(
                              selectedRow.columns,
                              selectedColumn.id,
                              Number(e.target.value)
                            );
                            updateRowById(selectedRow.id, (r) => ({ ...r, columns: updated }));
                          }}
                          className="w-16 px-2 py-1 border border-slate-300 rounded text-xs font-mono tabular-nums text-right"
                        />
                      </div>
                      <input
                        type="range"
                        min={MIN_COLUMN_WIDTH_PERCENT}
                        max={100}
                        step={1}
                        disabled={selectedRow.columns.length <= 1}
                        value={Math.round(selectedColumn.widthPercent)}
                        onChange={(e) => {
                          const updated = updateColumnWidthRatio(
                            selectedRow.columns,
                            selectedColumn.id,
                            Number(e.target.value)
                          );
                          updateRowById(selectedRow.id, (r) => ({ ...r, columns: updated }));
                        }}
                        className="w-full accent-teal-700 cursor-pointer disabled:opacity-40"
                      />

                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-700">Tablet Grid</span>
                        <div className="inline-flex border border-slate-200 rounded overflow-hidden">
                          {[
                            { label: '50% (2-Col)', val: 50 },
                            { label: '100% (Full)', val: 100 }
                          ].map((opt) => (
                            <button
                              key={opt.val}
                              type="button"
                              onClick={() => updateSelectedColumn({ tabletWidthPercent: opt.val })}
                              className={`px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                                selectedColumn.tabletWidthPercent === opt.val
                                  ? 'bg-slate-900 text-white'
                                  : 'bg-white text-slate-600'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs pt-1">
                        <span className="font-semibold text-slate-700">Show On</span>
                        <div className="flex items-center gap-3">
                          {(
                            [
                              { key: 'visibleDesktop', label: 'Desktop' },
                              { key: 'visibleTablet', label: 'Tablet' },
                              { key: 'visibleMobile', label: 'Mobile' }
                            ] as const
                          ).map((vis) => (
                            <label key={vis.key} className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={selectedColumn[vis.key]}
                                onChange={(e) =>
                                  updateSelectedColumn({ [vis.key]: e.target.checked })
                                }
                                className="accent-teal-700"
                              />
                              <span className="text-[11px] font-medium text-slate-700">{vis.label}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Content Controls */}
                    <div className="space-y-3 border-b border-slate-200 pb-4">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Column Heading
                        </label>
                        <input
                          type="text"
                          value={selectedColumn.heading}
                          onChange={(e) => updateSelectedColumn({ heading: e.target.value })}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Text / Description
                        </label>
                        <textarea
                          rows={3}
                          value={selectedColumn.text}
                          onChange={(e) => updateSelectedColumn({ text: e.target.value })}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Site Widget
                        </label>
                        <select
                          value={selectedColumn.widgetType}
                          onChange={(e) =>
                            updateSelectedColumn({ widgetType: e.target.value as ColumnWidgetType })
                          }
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-xs bg-white"
                        >
                          {WIDGET_OPTIONS.map((w) => (
                            <option key={w.value} value={w.value}>
                              {w.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Image URL or Upload */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-bold text-slate-600 flex items-center gap-1">
                            <ImageIcon className="w-3.5 h-3.5" />
                            <span>Image URL or Upload</span>
                          </label>
                          <label className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-700 hover:underline cursor-pointer">
                            <Upload className="w-3 h-3" />
                            <span>Upload</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif"
                              onChange={handleUploadColumnImage}
                              className="hidden"
                            />
                          </label>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            placeholder="https://..."
                            value={selectedColumn.imageUrl}
                            onChange={(e) => updateSelectedColumn({ imageUrl: e.target.value })}
                            className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-md text-xs"
                          />
                          {selectedColumn.imageUrl && (
                            <button
                              type="button"
                              onClick={() => updateSelectedColumn({ imageUrl: '' })}
                              className="px-2 py-1.5 border border-slate-300 rounded-md text-[11px] font-semibold text-rose-600 cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        {imageError && <p className="text-[11px] text-rose-600">{imageError}</p>}
                      </div>

                      {/* Link + Button */}
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Link Text
                          </label>
                          <input
                            type="text"
                            placeholder="Read More"
                            value={selectedColumn.linkText}
                            onChange={(e) => updateSelectedColumn({ linkText: e.target.value })}
                            className="w-full px-2 py-1.5 border border-slate-300 rounded-md text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Link URL / Page
                          </label>
                          <input
                            type="text"
                            placeholder="blog or https://..."
                            value={selectedColumn.linkUrl}
                            onChange={(e) => updateSelectedColumn({ linkUrl: e.target.value })}
                            className="w-full px-2 py-1.5 border border-slate-300 rounded-md text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Button Text
                          </label>
                          <input
                            type="text"
                            placeholder="Contact Us"
                            value={selectedColumn.buttonText}
                            onChange={(e) => updateSelectedColumn({ buttonText: e.target.value })}
                            className="w-full px-2 py-1.5 border border-slate-300 rounded-md text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Button URL
                          </label>
                          <input
                            type="text"
                            placeholder="contact"
                            value={selectedColumn.buttonLink}
                            onChange={(e) => updateSelectedColumn({ buttonLink: e.target.value })}
                            className="w-full px-2 py-1.5 border border-slate-300 rounded-md text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Style
                          </label>
                          <select
                            value={selectedColumn.buttonStyle}
                            onChange={(e) =>
                              updateSelectedColumn({
                                buttonStyle: e.target.value as ColumnButtonStyle
                              })
                            }
                            className="w-full px-2 py-1.5 border border-slate-300 rounded-md text-xs bg-white"
                          >
                            <option value="primary">Primary</option>
                            <option value="secondary">Dark</option>
                            <option value="outline">Outline</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* Styling Controls */}
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Background
                          </label>
                          <input
                            type="color"
                            value={
                              selectedColumn.backgroundColor.startsWith('#')
                                ? selectedColumn.backgroundColor
                                : '#ffffff'
                            }
                            onChange={(e) =>
                              updateSelectedColumn({ backgroundColor: e.target.value })
                            }
                            className="w-full h-8 border border-slate-300 rounded cursor-pointer"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Text Color
                          </label>
                          <input
                            type="color"
                            value={
                              selectedColumn.textColor.startsWith('#')
                                ? selectedColumn.textColor
                                : '#1e293b'
                            }
                            onChange={(e) => updateSelectedColumn({ textColor: e.target.value })}
                            className="w-full h-8 border border-slate-300 rounded cursor-pointer"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Border Color
                          </label>
                          <input
                            type="color"
                            value={
                              selectedColumn.borderColor.startsWith('#')
                                ? selectedColumn.borderColor
                                : '#e2e8f0'
                            }
                            onChange={(e) => updateSelectedColumn({ borderColor: e.target.value })}
                            className="w-full h-8 border border-slate-300 rounded cursor-pointer"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Padding (px)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={64}
                            value={selectedColumn.paddingPx}
                            onChange={(e) =>
                              updateSelectedColumn({
                                paddingPx: Math.min(64, Math.max(0, Number(e.target.value) || 0))
                              })
                            }
                            className="w-full px-2 py-1 border border-slate-300 rounded text-xs font-mono tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Border (px)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={8}
                            value={selectedColumn.borderWidth}
                            onChange={(e) =>
                              updateSelectedColumn({
                                borderWidth: Math.min(8, Math.max(0, Number(e.target.value) || 0))
                              })
                            }
                            className="w-full px-2 py-1 border border-slate-300 rounded text-xs font-mono tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Radius (px)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={32}
                            value={selectedColumn.borderRadius}
                            onChange={(e) =>
                              updateSelectedColumn({
                                borderRadius: Math.min(32, Math.max(0, Number(e.target.value) || 0))
                              })
                            }
                            className="w-full px-2 py-1 border border-slate-300 rounded text-xs font-mono tabular-nums"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-600">Text Alignment</span>
                        <div className="inline-flex border border-slate-200 rounded overflow-hidden">
                          {(
                            [
                              { id: 'left' as ColumnAlignment, Icon: AlignLeft },
                              { id: 'center' as ColumnAlignment, Icon: AlignCenter },
                              { id: 'right' as ColumnAlignment, Icon: AlignRight }
                            ] as const
                          ).map(({ id, Icon }) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => updateSelectedColumn({ alignment: id })}
                              className={`p-1.5 cursor-pointer ${
                                selectedColumn.alignment === id
                                  ? 'bg-slate-900 text-white'
                                  : 'bg-white text-slate-600'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Bottom Save / Discard Action Bar */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              Editing page: <strong className="text-slate-900">{LAYOUT_BUILDER_PAGES.find((p) => p.id === selectedPageId)?.label}</strong>
              {isColumnsDirty ? ' (Unsaved changes)' : ' (In sync with published layout)'}
            </div>

            <div className="flex items-center gap-2">
              {isColumnsDirty && (
                <button
                  type="button"
                  onClick={handleDiscardColumnDraft}
                  className="px-3.5 py-2 rounded-md border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Discard Changes
                </button>
              )}
              <button
                type="button"
                data-testid="save-page-columns-btn"
                disabled={isPublishing}
                onClick={handleSavePageColumns}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-md bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{isPublishing ? 'Saving...' : 'Save Page Columns'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
