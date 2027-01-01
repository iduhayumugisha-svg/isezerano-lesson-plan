import React, { useState, useRef, useEffect, useCallback } from 'react';
import { NurseryStudent, StudentTermAssessment, NurserySchoolInfo, NURSERY_ASSESSMENT_CRITERIA, PerformanceLevel, NurserySubjectItem, ReportCardColorSettings, DEFAULT_REPORT_CARD_COLORS, ConfigurablePerformanceLevel, DEFAULT_PERFORMANCE_LEVELS, NurseryEditableElementOverride, NurseryReportLayoutOverrides } from '../types/nurseryReport';
import { buildDefaultHeaderRichHtml, hasVisibleRichHeaderContent, escapeHtmlText, renderSafeHeaderRichNodes, sanitizeHeaderRichHtml } from '../services/nurseryStorageService';
import { AlignLeft, AlignCenter, AlignRight, AlignJustify, Bold, Italic, Underline, ArrowUp, ArrowDown, Undo2, Redo2, RotateCcw, Trash2, CornerDownLeft, Check } from 'lucide-react';

interface NurseryReportCardDocumentProps {
  student: NurseryStudent;
  schoolInfo: NurserySchoolInfo;
  assessment?: StudentTermAssessment | null;
  downloadTimestamp?: string;
  isPrintMode?: boolean;
  subjects?: NurserySubjectItem[];
  colorSettings?: ReportCardColorSettings;
  performanceLevels?: ConfigurablePerformanceLevel[];
  downloadedByName?: string | null;
  /** Optional saved per-element edits, deletions, positions, and sizes. */
  layoutOverrides?: NurseryReportLayoutOverrides | null;
  /** Enables Word-like direct click-to-edit, delete, drag-to-move, and resize controls (Admin only). */
  isEditMode?: boolean;
  /** Currently selected element ID in edit mode (shared across controls if needed). */
  selectedElementId?: string | null;
  onSelectElement?: (id: string | null) => void;
  onUpdateElementOverride?: (id: string, patch: Partial<NurseryEditableElementOverride> | null) => void;
  /** Called when the admin edits, formats, reorders, or clears optional text above the school logo. */
  onUpdateHeaderTopRichHtml?: (html: string | null) => void;
  /** Called when the admin edits, formats, reorders, or resets the Word-like header document. */
  onUpdateHeaderRichHtml?: (html: string | null) => void;
}

/**
 * Visual QR Code representation (SVG vector based)
 */
const SimpleQrCode: React.FC<{ size?: number }> = ({ size = 68 }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
    >
      <rect width="100" height="100" fill="white" />
      <rect x="6" y="6" width="28" height="28" stroke="black" strokeWidth="4" fill="white" />
      <rect x="14" y="14" width="12" height="12" fill="black" />
      <rect x="66" y="6" width="28" height="28" stroke="black" strokeWidth="4" fill="white" />
      <rect x="74" y="14" width="12" height="12" fill="black" />
      <rect x="6" y="66" width="28" height="28" stroke="black" strokeWidth="4" fill="white" />
      <rect x="14" y="74" width="12" height="12" fill="black" />
      <rect x="42" y="10" width="6" height="6" fill="black" />
      <rect x="52" y="10" width="6" height="6" fill="black" />
      <rect x="42" y="24" width="6" height="6" fill="black" />
      <rect x="48" y="32" width="6" height="6" fill="black" />
      <rect x="10" y="42" width="6" height="6" fill="black" />
      <rect x="24" y="48" width="6" height="6" fill="black" />
      <rect x="36" y="44" width="6" height="6" fill="black" />
      <rect x="44" y="44" width="12" height="12" fill="black" />
      <rect x="62" y="42" width="6" height="6" fill="black" />
      <rect x="76" y="46" width="6" height="6" fill="black" />
      <rect x="88" y="42" width="6" height="6" fill="black" />
      <rect x="42" y="62" width="6" height="6" fill="black" />
      <rect x="54" y="68" width="6" height="6" fill="black" />
      <rect x="68" y="62" width="8" height="8" fill="black" />
      <rect x="82" y="64" width="6" height="6" fill="black" />
      <rect x="44" y="78" width="6" height="6" fill="black" />
      <rect x="60" y="80" width="8" height="8" fill="black" />
      <rect x="76" y="78" width="6" height="6" fill="black" />
      <rect x="88" y="86" width="6" height="6" fill="black" />
      <rect x="48" y="88" width="6" height="6" fill="black" />
    </svg>
  );
};

interface EditableItemProps {
  id: string;
  label?: string;
  defaultText?: string;
  allowTextEdit?: boolean;
  allowResize?: boolean;
  multiline?: boolean;
  inline?: boolean;
  className?: string;
  style?: React.CSSProperties;
  override?: NurseryEditableElementOverride;
  isEditMode: boolean;
  isSelected: boolean;
  editingTextId: string | null;
  onSelect: (id: string) => void;
  onStartEditText: (id: string) => void;
  onFinishEditText: () => void;
  onUpdate?: (id: string, patch: Partial<NurseryEditableElementOverride> | null) => void;
  children: (effectiveText: string | undefined) => React.ReactNode;
}

/**
 * Wraps any individual report card element (word, heading, label, number, table cell,
 * logo, QR code, photo, or comment) so it can be edited, deleted, independently dragged,
 * and resized without pushing sibling elements.
 */
const EditableItem: React.FC<EditableItemProps> = ({
  id,
  label,
  defaultText,
  allowTextEdit = true,
  allowResize = true,
  multiline = false,
  inline = false,
  className = '',
  style,
  override,
  isEditMode,
  isSelected,
  editingTextId,
  onSelect,
  onStartEditText,
  onFinishEditText,
  onUpdate,
  children
}) => {
  const wrapperRef = useRef<HTMLSpanElement | HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [draftText, setDraftText] = useState<string>('');
  const dragStateRef = useRef<{
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    originW: number;
    originH: number;
  } | null>(null);

  const isEditingThisText = isEditMode && editingTextId === id && allowTextEdit;

  useEffect(() => {
    if (isEditingThisText) {
      setDraftText(override?.text ?? defaultText ?? '');
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [isEditingThisText, override?.text, defaultText]);

  if (override?.deleted) {
    return null;
  }

  const effectiveText = override?.text !== undefined ? override.text : defaultText;
  const tx = override?.x ?? 0;
  const ty = override?.y ?? 0;
  const hasTransform = tx !== 0 || ty !== 0;

  const mergedStyle: React.CSSProperties = {
    ...(style || {}),
    ...(hasTransform ? { transform: `translate(${tx}px, ${ty}px)` } : {}),
    ...(override?.width ? { width: `${override.width}px`, maxWidth: 'none' } : {}),
    ...(override?.height ? { height: `${override.height}px`, maxHeight: 'none' } : {}),
    ...(override?.fontSize ? { fontSize: `${override.fontSize}px` } : {})
  };

  // Pure read/print mode with zero editor chrome
  if (!isEditMode) {
    const Tag = inline ? 'span' : 'div';
    const needsWrapper = hasTransform || override?.width || override?.height || override?.fontSize || Boolean(className) || Boolean(style);
    if (!needsWrapper) {
      return <>{children(effectiveText)}</>;
    }
    return (
      <Tag
        className={className || undefined}
        style={inline ? { display: 'inline-block', ...mergedStyle } : mergedStyle}
        data-report-element-id={id}
      >
        {children(effectiveText)}
      </Tag>
    );
  }

  const startPointerAction = (e: React.PointerEvent, mode: 'move' | 'resize') => {
    e.stopPropagation();
    e.preventDefault();
    onSelect(id);
    const rect = wrapperRef.current?.getBoundingClientRect();
    dragStateRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      originX: override?.x ?? 0,
      originY: override?.y ?? 0,
      originW: override?.width ?? Math.round(rect?.width || 80),
      originH: override?.height ?? Math.round(rect?.height || 24)
    };

    const handleMove = (ev: PointerEvent) => {
      const state = dragStateRef.current;
      if (!state || !onUpdate) return;
      const dx = Math.round(ev.clientX - state.startX);
      const dy = Math.round(ev.clientY - state.startY);
      if (state.mode === 'move') {
        onUpdate(id, { x: state.originX + dx, y: state.originY + dy });
      } else {
        onUpdate(id, {
          width: Math.max(24, state.originW + dx),
          height: Math.max(16, state.originH + dy)
        });
      }
    };

    const handleUp = () => {
      dragStateRef.current = null;
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const commitText = () => {
    if (onUpdate) {
      onUpdate(id, { text: draftText });
    }
    onFinishEditText();
  };

  const cancelText = () => {
    onFinishEditText();
  };

  const Tag = inline ? 'span' : 'div';
  const currentFontSize = override?.fontSize ?? (typeof style?.fontSize === 'string' ? parseFloat(style.fontSize) || 10 : 10);

  return (
    <Tag
      ref={(node: HTMLSpanElement | HTMLDivElement | null) => {
        wrapperRef.current = node;
      }}
      data-report-element-id={id}
      data-testid={`report-el-${id}`}
      onClick={(e: React.MouseEvent) => {
        e.stopPropagation();
        if (isSelected && allowTextEdit && !isEditingThisText) {
          onStartEditText(id);
        } else {
          onSelect(id);
        }
      }}
      onDoubleClick={(e: React.MouseEvent) => {
        e.stopPropagation();
        if (allowTextEdit) {
          onSelect(id);
          onStartEditText(id);
        }
      }}
      style={{
        ...mergedStyle,
        display: inline ? 'inline-block' : mergedStyle.display,
        position: 'relative',
        outline: isSelected ? '2px solid #0d9488' : '1px dashed rgba(13, 148, 136, 0.35)',
        outlineOffset: '1px',
        borderRadius: '2px',
        cursor: isEditingThisText ? 'text' : 'pointer',
        zIndex: isSelected ? 40 : undefined
      }}
      className={className}
      title={label ? `${label} — Click to select/edit, drag handle to move` : 'Click to edit, drag handle to move'}
    >
      {/* Floating compact Word-like toolbar for selected element */}
      {isSelected && (
        <span
          data-editor-ui="true"
          data-testid={`report-el-toolbar-${id}`}
          onClick={(e) => e.stopPropagation()}
          className="no-print"
          style={{
            position: 'absolute',
            bottom: 'calc(100% + 4px)',
            left: 0,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '2px',
            backgroundColor: '#0f172a',
            color: '#ffffff',
            padding: '2px 4px',
            borderRadius: '6px',
            boxShadow: '0 4px 12px rgba(15,23,42,0.28)',
            fontSize: '10px',
            lineHeight: 1,
            whiteSpace: 'nowrap',
            zIndex: 80,
            fontFamily: 'system-ui, sans-serif',
            fontWeight: 600,
            textTransform: 'none',
            letterSpacing: 'normal'
          }}
        >
          <button
            type="button"
            data-testid={`report-el-move-${id}`}
            onPointerDown={(e) => startPointerAction(e, 'move')}
            title="Drag to move independently"
            style={{
              padding: '2px 4px',
              borderRadius: '4px',
              background: '#1e293b',
              color: '#5eead4',
              cursor: 'grab',
              border: 'none',
              fontSize: '10px'
            }}
          >
            ⋮⋮ Move
          </button>
          {allowTextEdit && (
            <button
              type="button"
              data-testid={`report-el-edit-${id}`}
              onClick={() => onStartEditText(id)}
              title="Edit text"
              style={{
                padding: '2px 5px',
                borderRadius: '4px',
                background: '#0d9488',
                color: '#ffffff',
                cursor: 'pointer',
                border: 'none',
                fontSize: '10px'
              }}
            >
              Edit
            </button>
          )}
          {allowTextEdit && (
            <>
              <button
                type="button"
                onClick={() => onUpdate?.(id, { fontSize: Math.max(6, Math.round(currentFontSize - 1)) })}
                title="Smaller text"
                style={{
                  padding: '2px 4px',
                  borderRadius: '4px',
                  background: '#334155',
                  color: '#ffffff',
                  cursor: 'pointer',
                  border: 'none',
                  fontSize: '10px'
                }}
              >
                A-
              </button>
              <button
                type="button"
                onClick={() => onUpdate?.(id, { fontSize: Math.min(36, Math.round(currentFontSize + 1)) })}
                title="Larger text"
                style={{
                  padding: '2px 4px',
                  borderRadius: '4px',
                  background: '#334155',
                  color: '#ffffff',
                  cursor: 'pointer',
                  border: 'none',
                  fontSize: '10px'
                }}
              >
                A+
              </button>
            </>
          )}
          <button
            type="button"
            data-testid={`report-el-reset-${id}`}
            onClick={() => onUpdate?.(id, null)}
            title="Reset this element"
            style={{
              padding: '2px 4px',
              borderRadius: '4px',
              background: '#334155',
              color: '#e2e8f0',
              cursor: 'pointer',
              border: 'none',
              fontSize: '10px'
            }}
          >
            ↺
          </button>
          <button
            type="button"
            data-testid={`report-el-delete-${id}`}
            onClick={() => {
              onUpdate?.(id, { deleted: true });
              onSelect('');
            }}
            title="Delete this element"
            style={{
              padding: '2px 5px',
              borderRadius: '4px',
              background: '#dc2626',
              color: '#ffffff',
              cursor: 'pointer',
              border: 'none',
              fontSize: '10px'
            }}
          >
            Delete
          </button>
        </span>
      )}

      {isEditingThisText ? (
        <span
          data-editor-ui="true"
          className="no-print"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', minWidth: '80px', width: multiline ? '100%' : 'auto' }}
          onClick={(e) => e.stopPropagation()}
        >
          {multiline ? (
            <textarea
              ref={(node) => { inputRef.current = node; }}
              data-testid={`report-el-input-${id}`}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') cancelText();
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') commitText();
              }}
              onBlur={commitText}
              rows={2}
              style={{
                width: '100%',
                fontSize: 'inherit',
                fontWeight: 'inherit',
                color: '#0f172a',
                backgroundColor: '#f0fdfa',
                border: '1px solid #0d9488',
                borderRadius: '3px',
                padding: '2px 4px',
                outline: 'none'
              }}
            />
          ) : (
            <input
              ref={(node) => { inputRef.current = node; }}
              type="text"
              data-testid={`report-el-input-${id}`}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitText();
                if (e.key === 'Escape') cancelText();
              }}
              onBlur={commitText}
              style={{
                minWidth: '90px',
                width: `${Math.max(90, Math.min(360, draftText.length * 7 + 20))}px`,
                fontSize: 'inherit',
                fontWeight: 'inherit',
                color: '#0f172a',
                backgroundColor: '#f0fdfa',
                border: '1px solid #0d9488',
                borderRadius: '3px',
                padding: '1px 4px',
                outline: 'none'
              }}
            />
          )}
        </span>
      ) : (
        children(effectiveText)
      )}

      {/* Corner resize handle when selected */}
      {isSelected && allowResize && (
        <span
          data-editor-ui="true"
          data-testid={`report-el-resize-${id}`}
          className="no-print"
          onPointerDown={(e) => startPointerAction(e, 'resize')}
          title="Drag corner to resize"
          style={{
            position: 'absolute',
            right: '-4px',
            bottom: '-4px',
            width: '10px',
            height: '10px',
            borderRadius: '2px',
            backgroundColor: '#0d9488',
            border: '1px solid #ffffff',
            cursor: 'nwse-resize',
            zIndex: 85
          }}
        />
      )}
    </Tag>
  );
};

export const NurseryReportCardDocument: React.FC<NurseryReportCardDocumentProps> = ({
  student,
  schoolInfo,
  assessment,
  downloadTimestamp,
  isPrintMode = false,
  subjects,
  colorSettings,
  performanceLevels,
  downloadedByName,
  layoutOverrides,
  isEditMode = false,
  selectedElementId: controlledSelectedId,
  onSelectElement,
  onUpdateElementOverride,
  onUpdateHeaderTopRichHtml,
  onUpdateHeaderRichHtml
}) => {
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);

  const selectedId = controlledSelectedId !== undefined ? controlledSelectedId : internalSelectedId;
  const selectEl = (id: string | null) => {
    const normalized = id || null;
    if (onSelectElement) onSelectElement(normalized);
    else setInternalSelectedId(normalized);
    if (normalized !== editingTextId) {
      setEditingTextId(null);
    }
  };

  const overrides = layoutOverrides?.elements || {};
  const getOv = (id: string) => overrides[id];

  // Format current timestamp if not supplied
  const now = new Date();
  const defaultTimestamp = `${now.toLocaleDateString('en-GB')} at ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}`;
  const displayTimestamp = downloadTimestamp || defaultTimestamp;
  const effectiveDownloadedBy = downloadedByName?.trim() || '';

  const schoolDisplayName = schoolInfo.schoolName?.trim() || 'School';
  const effectiveAcademicYear = schoolInfo.academicYear?.trim() || student.academicYear?.trim() || '2026';

  const effectiveColors = colorSettings || DEFAULT_REPORT_CARD_COLORS;
  const effectiveSubjects = (subjects && subjects.length > 0)
    ? [...subjects].sort((a, b) => a.number - b.number)
    : NURSERY_ASSESSMENT_CRITERIA;

  const effectiveLevels: ConfigurablePerformanceLevel[] = (performanceLevels && performanceLevels.length > 0)
    ? [...performanceLevels].sort((a, b) => a.order - b.order)
    : DEFAULT_PERFORMANCE_LEVELS;

  const edProps = (id: string, label?: string, extra?: Partial<EditableItemProps>) => ({
    id,
    label,
    override: getOv(id),
    isEditMode,
    isSelected: isEditMode && selectedId === id,
    editingTextId,
    onSelect: (elId: string) => selectEl(elId || null),
    onStartEditText: (elId: string) => setEditingTextId(elId),
    onFinishEditText: () => setEditingTextId(null),
    onUpdate: onUpdateElementOverride,
    ...extra
  });

  // Helper to render performance capsule in table cell with dynamic colors
  const renderScoreCapsule = (level: PerformanceLevel | undefined) => {
    if (!level) {
      return <span className="text-slate-400 font-mono text-xs">-</span>;
    }

    const matchedLevel = effectiveLevels.find(
      l => l.id.toUpperCase() === String(level).toUpperCase()
    );

    let colorHex = matchedLevel?.colorHex;
    let label = matchedLevel?.label || String(level);

    if (!colorHex) {
      if (level === 'EXCELLENT') colorHex = effectiveColors.excellentColor || '#48bb78';
      else if (level === 'VERY_GOOD') colorHex = effectiveColors.veryGoodColor || '#3182ce';
      else if (level === 'DEVELOPING') colorHex = effectiveColors.developingColor || '#ecc94b';
      else if (level === 'NEEDS_IMPROVEMENT') colorHex = effectiveColors.needsImprovementColor || '#e53e3e';
      else colorHex = '#cbd5e1';
    }

    return (
      <div
        className="w-10 h-3 mx-auto rounded-full shadow-2xs border border-black/20"
        style={{
          width: '38px',
          height: '11px',
          margin: '0 auto',
          borderRadius: '9999px',
          backgroundColor: colorHex,
          border: '1px solid rgba(0, 0, 0, 0.25)',
          WebkitPrintColorAdjust: 'exact',
          printColorAdjust: 'exact',
          display: 'block'
        }}
        title={label}
      />
    );
  };

  const hasTeacherCommentOverride = Boolean(
    overrides['comments.teacherHeading'] || overrides['comments.teacherText'] || layoutOverrides?.showTeacherComments
  );
  const hasHeadTeacherCommentOverride = Boolean(
    overrides['comments.headTeacherHeading'] || overrides['comments.headTeacherText'] || layoutOverrides?.showHeadTeacherComments
  );
  const showTeacherCommentsSection = isEditMode || hasTeacherCommentOverride;
  const showHeadTeacherCommentsSection = isEditMode || hasHeadTeacherCommentOverride;

  return (
    <div
      onClick={() => {
        if (isEditMode) selectEl(null);
      }}
      className={`nursery-report-page bg-white text-slate-900 font-sans select-text ${
        isPrintMode ? 'p-4 w-full max-w-none' : 'p-5 sm:p-6 max-w-[800px] mx-auto shadow-md border border-slate-200 rounded-lg'
      }`}
      style={{
        pageBreakAfter: 'always',
        breakAfter: 'page',
        pageBreakInside: 'avoid',
        breakInside: 'avoid',
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
        boxSizing: 'border-box',
        backgroundColor: '#ffffff',
        color: '#0f172a',
        fontSize: '10px',
        lineHeight: 1.25
      }}
    >
      {/* 1. HEADER SECTION (Optional Editable Text Above Logo -> Logo + Top-Right Academic Year & QR -> School Details below Logo) */}
      <div
        className="nursery-report-header border-b-2 border-slate-900 pb-2.5"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          borderBottom: '2px solid #0f172a',
          paddingBottom: '8px'
        }}
      >
        {/* Row 0: Optional Admin-editable text strictly ABOVE the School Logo (zero height when empty in preview/print/PDF) */}
        {(isEditMode || hasVisibleRichHeaderContent(layoutOverrides?.headerTopRichHtml)) && (
          <div
            className="nursery-report-header-top-text w-full min-w-0"
            style={{ width: '100%', minWidth: 0, display: 'block' }}
          >
            <NurseryReportCardHeaderEditor
              editorKeyPrefix="header-top-rich"
              headerRichHtml={layoutOverrides?.headerTopRichHtml}
              defaultHeaderHtml=""
              isEditMode={isEditMode}
              onUpdateHeaderRichHtml={onUpdateHeaderTopRichHtml}
              placeholder="Click to add optional text above the school logo..."
              allowEmpty
              compact
            />
          </div>
        )}

        {/* Row 1: Logo alone on the left; Academic Year (top-right) & QR code on the right */}
        <div
          className="nursery-report-header-top flex items-start justify-between gap-3"
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '12px',
            width: '100%'
          }}
        >
          {/* Left: School Logo (own line/area, never stretched) */}
          <EditableItem
            {...edProps('header.logo', 'School Logo', { allowTextEdit: false, allowResize: true })}
            className="school-logo-container shrink-0 flex items-center justify-center bg-white rounded-lg border border-slate-200 p-0.5"
            style={{
              width: '64px',
              height: '64px',
              minWidth: '32px',
              minHeight: '32px',
              boxSizing: 'border-box',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              flexShrink: 0,
              border: '1px solid #e2e8f0',
              backgroundColor: '#ffffff',
              borderRadius: '8px',
              padding: '2px'
            }}
          >
            {() =>
              schoolInfo.logoUrl ? (
                <img
                  src={schoolInfo.logoUrl}
                  alt={schoolDisplayName}
                  className="school-logo-img"
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'contain',
                    objectPosition: 'center',
                    display: 'block'
                  }}
                  crossOrigin="anonymous"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    borderRadius: '50%',
                    backgroundColor: '#0d3b66',
                    color: '#ffffff',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '2px solid #f59e0b',
                    padding: '2px',
                    textAlign: 'center',
                    boxSizing: 'border-box'
                  }}
                >
                  <span style={{ fontSize: '8.5px', fontWeight: 900, textTransform: 'uppercase', lineHeight: 1.1 }}>
                    {schoolDisplayName.substring(0, 10)}
                  </span>
                  <span style={{ fontSize: '6.5px', color: '#fcd34d' }}>EST. 1996</span>
                </div>
              )
            }
          </EditableItem>

          {/* Right: Academic Year (top-right, clear of Logo & school details) + Verification QR code */}
          <div
            className="flex flex-col items-end gap-1.5 shrink-0"
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
              gap: '4px',
              flexShrink: 0,
              textAlign: 'right',
              maxWidth: '60%'
            }}
          >
            {!(layoutOverrides?.headerRichHtml && /academic\s*year/i.test(layoutOverrides.headerRichHtml)) && (
              <EditableItem
                {...edProps('header.academicYearTop', 'Academic Year', { defaultText: `Academic Year: ${effectiveAcademicYear}` })}
                className="text-[10px] font-bold uppercase tracking-wide text-slate-900"
                style={{
                  fontSize: '9.5px',
                  fontWeight: 700,
                  color: '#0f172a',
                  textTransform: 'uppercase',
                  lineHeight: 1.2,
                  textAlign: 'right',
                  whiteSpace: 'normal',
                  wordBreak: 'break-word'
                }}
              >
                {(text) => <span style={{ display: 'inline-block' }}>{text}</span>}
              </EditableItem>
            )}

            <EditableItem
              {...edProps('header.qr', 'QR Code', { allowTextEdit: false, allowResize: true })}
              className="shrink-0 p-0.5 border border-slate-300 bg-white"
              style={{
                width: '52px',
                height: '52px',
                minWidth: '32px',
                minHeight: '32px',
                boxSizing: 'border-box',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                padding: '2px'
              }}
            >
              {() => <SimpleQrCode size={Math.max(24, Math.min(getOv('header.qr')?.width || 48, getOv('header.qr')?.height || 48) - 4)} />}
            </EditableItem>
          </div>
        </div>

        {/* Row 2: School details strictly BELOW the Logo (vertical line break, full width) */}
        <div
          className="nursery-report-header-details w-full min-w-0"
          style={{ width: '100%', minWidth: 0, display: 'block' }}
        >
          {isEditMode || Boolean(layoutOverrides?.headerRichHtml) ? (
            <NurseryReportCardHeaderEditor
              headerRichHtml={layoutOverrides?.headerRichHtml}
              defaultHeaderHtml={buildDefaultHeaderRichHtml(schoolInfo, effectiveAcademicYear, overrides)}
              isEditMode={isEditMode}
              onUpdateHeaderRichHtml={onUpdateHeaderRichHtml}
            />
          ) : (
            <div
              className="w-full min-w-0 space-y-0.5"
              style={{ width: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '2px' }}
            >
              <EditableItem
                {...edProps('header.republic', 'Country Heading', { defaultText: 'REPUBLIC OF RWANDA' })}
                className="text-[11px] font-black uppercase tracking-wider text-slate-900"
                style={{
                  fontSize: '11px',
                  fontWeight: 900,
                  letterSpacing: '0.06em',
                  color: '#0f172a',
                  textTransform: 'uppercase',
                  margin: 0,
                  lineHeight: 1.2
                }}
              >
                {(text) => text}
              </EditableItem>

              <p
                className="text-[10px] text-slate-800 break-words"
                style={{ fontSize: '9.5px', color: '#1e293b', margin: 0, lineHeight: 1.25, wordBreak: 'break-word' }}
              >
                <EditableItem {...edProps('header.districtLabel', 'District Label', { defaultText: 'District:', inline: true })}>
                  {(text) => <>{text}{' '}</>}
                </EditableItem>
                <EditableItem {...edProps('header.districtVal', 'District Value', { defaultText: schoolInfo.district || '______', inline: true })} className="font-semibold">
                  {(text) => text}
                </EditableItem>
                {' | '}
                <EditableItem {...edProps('header.sectorLabel', 'Sector Label', { defaultText: 'Sector:', inline: true })}>
                  {(text) => <>{text}{' '}</>}
                </EditableItem>
                <EditableItem {...edProps('header.sectorVal', 'Sector Value', { defaultText: schoolInfo.sector || '______', inline: true })} className="font-semibold">
                  {(text) => text}
                </EditableItem>
                {(schoolInfo.cell || getOv('header.cellVal')?.text) ? (
                  <>
                    {' | '}
                    <EditableItem {...edProps('header.cellLabel', 'Cell Label', { defaultText: 'Cell:', inline: true })}>
                      {(text) => <>{text}{' '}</>}
                    </EditableItem>
                    <EditableItem {...edProps('header.cellVal', 'Cell Value', { defaultText: schoolInfo.cell || '', inline: true })} className="font-semibold">
                      {(text) => text}
                    </EditableItem>
                  </>
                ) : null}
                {(schoolInfo.village || getOv('header.villageVal')?.text) ? (
                  <>
                    {' | '}
                    <EditableItem {...edProps('header.villageLabel', 'Village Label', { defaultText: 'Village:', inline: true })}>
                      {(text) => <>{text}{' '}</>}
                    </EditableItem>
                    <EditableItem {...edProps('header.villageVal', 'Village Value', { defaultText: schoolInfo.village || '', inline: true })} className="font-semibold">
                      {(text) => text}
                    </EditableItem>
                  </>
                ) : null}
              </p>

              <EditableItem
                {...edProps('header.schoolName', 'School Name', { defaultText: schoolDisplayName })}
                className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 leading-none"
                style={{ fontSize: '16.5px', fontWeight: 800, color: '#0f172a', margin: '1px 0', lineHeight: 1.15 }}
              >
                {(text) => <h1 style={{ margin: 0, fontSize: 'inherit', fontWeight: 'inherit' }}>{text}</h1>}
              </EditableItem>

              <p
                className="text-[10px] text-slate-800 break-words"
                style={{ fontSize: '9.5px', color: '#1e293b', margin: 0, lineHeight: 1.25, wordBreak: 'break-word' }}
              >
                <EditableItem {...edProps('header.phoneLabel', 'Phone Label', { defaultText: 'School Phone:', inline: true })}>
                  {(text) => <>{text}{' '}</>}
                </EditableItem>
                <EditableItem {...edProps('header.phoneVal', 'School Phone', { defaultText: schoolInfo.headTeacherPhone || '______', inline: true })} className="font-semibold">
                  {(text) => text}
                </EditableItem>
              </p>

              <EditableItem
                {...edProps('header.academicYear', 'Report Title', { defaultText: 'ANNUAL PROGRESS REPORT' })}
                className="text-[10px] text-slate-900 font-extrabold uppercase tracking-wide"
                style={{ fontSize: '10px', fontWeight: 800, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.03em', margin: '1px 0 0 0', lineHeight: 1.2 }}
              >
                {(text) => <p style={{ margin: 0 }}>{text}</p>}
              </EditableItem>
            </div>
          )}
        </div>
      </div>

      {/* 2. STUDENT REPORT CARD IDENTIFICATION BOX */}
      <div
        className="mt-2 flex items-start justify-between border-b border-slate-300 pb-2"
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          borderBottom: '1px solid #cbd5e1',
          paddingTop: '6px',
          paddingBottom: '6px'
        }}
      >
        <div className="space-y-0.5">
          <EditableItem
            {...edProps('student.heading', 'Report Card Heading', { defaultText: 'STUDENT REPORT CARD' })}
            className="text-xs font-extrabold uppercase tracking-wide text-slate-900"
            style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: '#0f172a', margin: '0 0 2px 0' }}
          >
            {(text) => <h2 style={{ margin: 0, fontSize: 'inherit', fontWeight: 'inherit' }}>{text}</h2>}
          </EditableItem>

          <div className="space-y-0.5 text-xs text-slate-800" style={{ fontSize: '10px', color: '#1e293b' }}>
            <p style={{ margin: '1px 0' }}>
              <EditableItem {...edProps('student.fullNameLabel', 'Full Name Label', { defaultText: 'Full Name:', inline: true })} className="text-slate-600 font-medium">
                {(text) => <>{text}{' '}</>}
              </EditableItem>
              <EditableItem
                {...edProps('student.fullNameVal', 'Student Full Name', { defaultText: student.fullName || '—', inline: true })}
                className="font-bold text-slate-950 uppercase"
                style={{ fontWeight: 800, color: '#020617' }}
              >
                {(text) => text}
              </EditableItem>
            </p>
            <p style={{ margin: '1px 0' }}>
              <EditableItem {...edProps('student.classLabel', 'Class Label', { defaultText: 'Class:', inline: true })} className="text-slate-600 font-medium">
                {(text) => <>{text}{' '}</>}
              </EditableItem>
              <EditableItem
                {...edProps('student.classVal', 'Student Class', { defaultText: student.classGrade || 'N1', inline: true })}
                className="font-bold text-slate-950 uppercase"
                style={{ fontWeight: 800, color: '#020617' }}
              >
                {(text) => text}
              </EditableItem>
            </p>
            <p style={{ margin: '1px 0' }}>
              <EditableItem {...edProps('student.genderLabel', 'Gender Label', { defaultText: 'Gender:', inline: true })} className="text-slate-600 font-medium">
                {(text) => <>{text}{' '}</>}
              </EditableItem>
              <EditableItem
                {...edProps('student.genderVal', 'Student Gender', { defaultText: student.gender || '—', inline: true })}
                className="font-bold text-slate-950"
                style={{ fontWeight: 800, color: '#020617' }}
              >
                {(text) => text}
              </EditableItem>
            </p>
            {(student.registrationNumber || getOv('student.regVal')?.text) && (
              <p className="text-[9px] text-slate-500 font-mono" style={{ fontSize: '9px', color: '#64748b', margin: '1px 0', fontFamily: 'monospace' }}>
                <EditableItem {...edProps('student.regLabel', 'Reg No Label', { defaultText: 'Reg No:', inline: true })}>
                  {(text) => <>{text}{' '}</>}
                </EditableItem>
                <EditableItem {...edProps('student.regVal', 'Registration Number', { defaultText: student.registrationNumber || '', inline: true })}>
                  {(text) => text}
                </EditableItem>
              </p>
            )}
          </div>
        </div>

        {/* Student Photo Box */}
        <EditableItem
          {...edProps('student.photo', 'Student Photo', { allowTextEdit: true, defaultText: 'No Photo', allowResize: true })}
          className="border border-slate-300 bg-slate-50 flex items-center justify-center text-center p-0.5 shrink-0 overflow-hidden"
          style={{
            width: '64px',
            height: '64px',
            minWidth: '32px',
            minHeight: '32px',
            boxSizing: 'border-box',
            border: '1px solid #cbd5e1',
            backgroundColor: '#f8fafc',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '2px',
            flexShrink: 0
          }}
        >
          {(text) =>
            student.photoUrl ? (
              <img
                src={student.photoUrl}
                alt={student.fullName}
                className="w-full h-full object-cover"
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                crossOrigin="anonymous"
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="text-[10px] text-slate-400 font-semibold select-none" style={{ fontSize: '9px', color: '#94a3b8', fontWeight: 600 }}>
                {text}
              </span>
            )
          }
        </EditableItem>
      </div>

      {/* 3. PERFORMANCE LEGEND */}
      <div
        className="mt-2 mb-1.5"
        style={{ marginTop: '6px', marginBottom: '6px' }}
      >
        <EditableItem
          {...edProps('legend.heading', 'Performance Legend Heading', { defaultText: 'PERFORMANCE LEGEND:' })}
          className="text-[9.5px] font-extrabold uppercase text-slate-900 mb-1 tracking-wider"
          style={{ fontSize: '9.5px', fontWeight: 800, textTransform: 'uppercase', color: '#0f172a', margin: '0 0 3px 0', letterSpacing: '0.05em' }}
        >
          {(text) => <p style={{ margin: 0 }}>{text}</p>}
        </EditableItem>
        <div
          className="flex flex-wrap items-center gap-3 text-[9.5px] font-medium text-slate-800"
          style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px', fontSize: '9.5px', color: '#1e293b' }}
        >
          {effectiveLevels.map((lvl) => (
            <EditableItem
              key={lvl.id}
              {...edProps(`legend.item.${lvl.id}`, `Legend: ${lvl.label}`, { allowTextEdit: false, inline: true })}
              className="flex items-center space-x-1.5"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              {() => (
                <>
                  <span
                    className="w-5 h-2.5 inline-block rounded-2xs border border-black/20"
                    style={{
                      width: '18px',
                      height: '9px',
                      display: 'inline-block',
                      borderRadius: '2px',
                      backgroundColor: lvl.colorHex,
                      border: '1px solid rgba(0,0,0,0.2)',
                      WebkitPrintColorAdjust: 'exact',
                      printColorAdjust: 'exact'
                    }}
                  />
                  <EditableItem {...edProps(`legend.label.${lvl.id}`, `Legend Label: ${lvl.label}`, { defaultText: lvl.label, inline: true })}>
                    {(text) => text}
                  </EditableItem>
                  {lvl.kinyarwandaLabel && (
                    <EditableItem
                      {...edProps(`legend.rw.${lvl.id}`, `Legend RW: ${lvl.kinyarwandaLabel}`, { defaultText: `(${lvl.kinyarwandaLabel})`, inline: true })}
                      style={{ color: '#64748b', fontSize: '8.5px' }}
                    >
                      {(text) => text}
                    </EditableItem>
                  )}
                </>
              )}
            </EditableItem>
          ))}
        </div>
      </div>

      {/* 4. MAIN ASSESSMENT TABLE (IBYIGWA N'IMYITWARIRE) */}
      <div
        className="border-t border-l"
        style={{
          borderTop: `1px solid ${effectiveColors.tableBorderColor || '#0f172a'}`,
          borderLeft: `1px solid ${effectiveColors.tableBorderColor || '#0f172a'}`
        }}
      >
        <table
          className="w-full border-collapse text-[9.5px]"
          style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9.5px', tableLayout: 'fixed' }}
        >
          <thead>
            <tr
              className="font-bold"
              style={{
                backgroundColor: effectiveColors.tableHeaderBg || '#f1f5f9',
                color: effectiveColors.tableHeaderTextColor || '#0f172a',
                WebkitPrintColorAdjust: 'exact',
                printColorAdjust: 'exact'
              }}
            >
              <th
                className="py-0.5 px-2 text-left uppercase w-[58%]"
                style={{
                  borderRight: `1px solid ${effectiveColors.tableBorderColor || '#0f172a'}`,
                  borderBottom: `1px solid ${effectiveColors.tableBorderColor || '#0f172a'}`,
                  padding: '2px 6px',
                  textAlign: 'left',
                  textTransform: 'uppercase',
                  width: '58%'
                }}
              >
                <EditableItem {...edProps('table.col.subject', 'Subjects Column Header', { defaultText: "IBYIGWA N'IMYITWARIRE" })}>
                  {(text) => text}
                </EditableItem>
              </th>
              <th
                className="py-0.5 px-1 text-center uppercase w-[14%]"
                style={{
                  borderRight: `1px solid ${effectiveColors.tableBorderColor || '#0f172a'}`,
                  borderBottom: `1px solid ${effectiveColors.tableBorderColor || '#0f172a'}`,
                  padding: '2px 4px',
                  textAlign: 'center',
                  textTransform: 'uppercase',
                  width: '14%'
                }}
              >
                <EditableItem {...edProps('table.col.term1', 'Term 1 Column Header', { defaultText: 'TERM 1' })}>
                  {(text) => text}
                </EditableItem>
              </th>
              <th
                className="py-0.5 px-1 text-center uppercase w-[14%]"
                style={{
                  borderRight: `1px solid ${effectiveColors.tableBorderColor || '#0f172a'}`,
                  borderBottom: `1px solid ${effectiveColors.tableBorderColor || '#0f172a'}`,
                  padding: '2px 4px',
                  textAlign: 'center',
                  textTransform: 'uppercase',
                  width: '14%'
                }}
              >
                <EditableItem {...edProps('table.col.term2', 'Term 2 Column Header', { defaultText: 'TERM 2' })}>
                  {(text) => text}
                </EditableItem>
              </th>
              <th
                className="py-0.5 px-1 text-center uppercase w-[14%]"
                style={{
                  borderRight: `1px solid ${effectiveColors.tableBorderColor || '#0f172a'}`,
                  borderBottom: `1px solid ${effectiveColors.tableBorderColor || '#0f172a'}`,
                  padding: '2px 4px',
                  textAlign: 'center',
                  textTransform: 'uppercase',
                  width: '14%'
                }}
              >
                <EditableItem {...edProps('table.col.term3', 'Term 3 Column Header', { defaultText: 'TERM 3' })}>
                  {(text) => text}
                </EditableItem>
              </th>
            </tr>
          </thead>
          <tbody>
            {effectiveSubjects.map((criterion) => {
              const showSectionHeader = criterion.sectionTitle !== undefined;
              const t1Val = assessment?.term1Scores?.[criterion.id];
              const t2Val = assessment?.term2Scores?.[criterion.id];
              const t3Val = assessment?.term3Scores?.[criterion.id];
              const isCoreBold = criterion.section === 'CORE';

              return (
                <React.Fragment key={criterion.id}>
                  {showSectionHeader && (
                    <tr
                      className="font-bold uppercase"
                      style={{
                        backgroundColor: effectiveColors.sectionHeaderBg || '#f8fafc',
                        color: effectiveColors.sectionHeaderTextColor || '#0f172a',
                        WebkitPrintColorAdjust: 'exact',
                        printColorAdjust: 'exact'
                      }}
                    >
                      <td
                        className="py-0.5 px-2 font-bold text-[9.5px]"
                        style={{
                          borderRight: `1px solid ${effectiveColors.tableBorderColor || '#0f172a'}`,
                          borderBottom: `1px solid ${effectiveColors.tableBorderColor || '#0f172a'}`,
                          padding: '2px 6px',
                          fontWeight: 700,
                          fontSize: '9.5px'
                        }}
                      >
                        <EditableItem {...edProps(`table.section.${criterion.id}.title`, `Section: ${criterion.sectionTitle}`, { defaultText: criterion.sectionTitle || '' })}>
                          {(text) => text}
                        </EditableItem>
                      </td>
                      {(['t1', 't2', 't3'] as const).map((tKey) => (
                        <td
                          key={tKey}
                          className="py-0.5 px-1 text-center font-mono text-[9px] text-slate-400"
                          style={{
                            borderRight: `1px solid ${effectiveColors.tableBorderColor || '#0f172a'}`,
                            borderBottom: `1px solid ${effectiveColors.tableBorderColor || '#0f172a'}`,
                            padding: '2px 4px',
                            textAlign: 'center',
                            fontFamily: 'monospace',
                            fontSize: '9px',
                            color: '#94a3b8'
                          }}
                        >
                          <EditableItem {...edProps(`table.section.${criterion.id}.${tKey}`, `Section Cell ${tKey.toUpperCase()}`, { defaultText: '-' })}>
                            {(text) => text}
                          </EditableItem>
                        </td>
                      ))}
                    </tr>
                  )}

                  <tr className="hover:bg-slate-50/60" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                    <td
                      className={`py-0.5 px-2 ${isCoreBold ? 'font-bold uppercase' : ''}`}
                      style={{
                        borderRight: `1px solid ${effectiveColors.tableBorderColor || '#0f172a'}`,
                        borderBottom: `1px solid ${effectiveColors.tableBorderColor || '#0f172a'}`,
                        padding: '1.5px 6px',
                        fontWeight: isCoreBold ? 700 : 400,
                        textTransform: isCoreBold ? 'uppercase' : 'none',
                        color: criterion.colorHex || (isCoreBold ? '#020617' : '#1e293b')
                      }}
                    >
                      <EditableItem
                        {...edProps(`table.row.${criterion.id}.label`, `Criterion #${criterion.number}`, {
                          defaultText: `${criterion.number}. ${criterion.label}`
                        })}
                      >
                        {(text) => text}
                      </EditableItem>
                    </td>
                    {([
                      { key: 't1', val: t1Val, label: 'Term 1' },
                      { key: 't2', val: t2Val, label: 'Term 2' },
                      { key: 't3', val: t3Val, label: 'Term 3' }
                    ] as const).map(({ key, val, label }) => {
                      const cellId = `table.row.${criterion.id}.${key}`;
                      const hasCustomCellText = getOv(cellId)?.text !== undefined;
                      return (
                        <td
                          key={key}
                          className="py-0.5 px-1 text-center align-middle"
                          style={{
                            borderRight: `1px solid ${effectiveColors.tableBorderColor || '#0f172a'}`,
                            borderBottom: `1px solid ${effectiveColors.tableBorderColor || '#0f172a'}`,
                            padding: '1.5px 4px',
                            textAlign: 'center',
                            verticalAlign: 'middle'
                          }}
                        >
                          <EditableItem
                            {...edProps(cellId, `${criterion.label} — ${label}`, {
                              defaultText: val ? String(val) : '-'
                            })}
                          >
                            {(text) => (hasCustomCellText ? <span>{text}</span> : renderScoreCapsule(val))}
                          </EditableItem>
                        </td>
                      );
                    })}
                  </tr>
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* OPTIONAL EDITABLE TEACHER & HEAD TEACHER COMMENTS SECTIONS */}
      {(showTeacherCommentsSection || showHeadTeacherCommentsSection) && (
        <div
          className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2"
          style={{
            display: 'grid',
            gridTemplateColumns: showTeacherCommentsSection && showHeadTeacherCommentsSection ? '1fr 1fr' : '1fr',
            gap: '8px',
            marginTop: '6px'
          }}
        >
          {showTeacherCommentsSection && (
            <div style={{ border: '1px solid #cbd5e1', borderRadius: '4px', padding: '5px 8px', backgroundColor: '#fafafa' }}>
              <EditableItem
                {...edProps('comments.teacherHeading', 'Teacher Comments Heading', { defaultText: "Teacher's Comment:" })}
                style={{ fontSize: '9px', fontWeight: 700, color: '#334155', textTransform: 'uppercase', marginBottom: '2px' }}
              >
                {(text) => text}
              </EditableItem>
              <EditableItem
                {...edProps('comments.teacherText', "Teacher's Comment", { defaultText: 'Click to add teacher comment...', multiline: true })}
                style={{ fontSize: '9.5px', color: '#0f172a', minHeight: '18px' }}
              >
                {(text) => text}
              </EditableItem>
            </div>
          )}
          {showHeadTeacherCommentsSection && (
            <div style={{ border: '1px solid #cbd5e1', borderRadius: '4px', padding: '5px 8px', backgroundColor: '#fafafa' }}>
              <EditableItem
                {...edProps('comments.headTeacherHeading', 'Head Teacher Remarks Heading', { defaultText: "Head Teacher's Remarks:" })}
                style={{ fontSize: '9px', fontWeight: 700, color: '#334155', textTransform: 'uppercase', marginBottom: '2px' }}
              >
                {(text) => text}
              </EditableItem>
              <EditableItem
                {...edProps('comments.headTeacherText', "Head Teacher's Remarks", { defaultText: 'Click to add head teacher remark...', multiline: true })}
                style={{ fontSize: '9.5px', color: '#0f172a', minHeight: '18px' }}
              >
                {(text) => text}
              </EditableItem>
            </div>
          )}
        </div>
      )}

      {/* 5. DOWNLOAD ATTRIBUTION (Directly BELOW the report card marks/table) */}
      <div
        className="download-attribution mt-1.5 flex items-center justify-between text-[9px] text-slate-600 font-mono"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginTop: '6px',
          paddingTop: '2px',
          fontSize: '9px',
          color: '#475569',
          fontFamily: 'monospace'
        }}
      >
        <EditableItem
          {...edProps('footer.downloadAttribution', 'Download Attribution', {
            defaultText: effectiveDownloadedBy
              ? `Downloaded by: ${effectiveDownloadedBy} on ${displayTimestamp}`
              : `Downloaded on ${displayTimestamp}`,
            inline: true
          })}
        >
          {(text) =>
            getOv('footer.downloadAttribution')?.text !== undefined ? (
              <span>{text}</span>
            ) : effectiveDownloadedBy ? (
              <span>
                Downloaded by: <strong style={{ color: '#0f172a', fontWeight: 700 }}>{effectiveDownloadedBy}</strong> on {displayTimestamp}
              </span>
            ) : (
              <span>Downloaded on {displayTimestamp}</span>
            )
          }
        </EditableItem>
      </div>

      {/* 6. FOOTER: SCHOOL STAMP & HEAD TEACHER SIGNATURE AREA */}
      <div
        className="mt-3 flex items-end justify-end"
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'flex-end',
          marginTop: '10px',
          pageBreakInside: 'avoid',
          breakInside: 'avoid'
        }}
      >
        <div
          className="text-right space-y-1 text-xs text-slate-800 min-w-[210px]"
          style={{ textAlign: 'right', minWidth: '200px' }}
        >
          <EditableItem
            {...edProps('footer.stampHeading', 'Stamp Heading', { defaultText: 'School Stamp & Signature' })}
            className="text-[10px] text-slate-600 font-semibold uppercase tracking-wider"
            style={{ fontSize: '9.5px', fontWeight: 600, color: '#475569', margin: '0 0 2px 0', textTransform: 'uppercase', letterSpacing: '0.04em' }}
          >
            {(text) => <p style={{ margin: 0 }}>{text}</p>}
          </EditableItem>

          {/* Official Stamp Placement Box */}
          <EditableItem
            {...edProps('footer.stampBox', 'Stamp Box', {
              defaultText: schoolInfo.stampText ? schoolInfo.stampText : 'Place School Stamp Here',
              allowResize: true
            })}
            className="stamp-box border border-dashed border-slate-300 rounded bg-slate-50/60 flex items-center justify-center ml-auto"
            style={{
              height: '52px',
              width: '145px',
              marginLeft: 'auto',
              border: '1px dashed #cbd5e1',
              borderRadius: '4px',
              backgroundColor: 'rgba(248, 250, 252, 0.6)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            {(text) => (
              <span style={{ fontSize: '8.5px', color: '#94a3b8', fontStyle: 'italic' }}>
                {text}
              </span>
            )}
          </EditableItem>

          {/* Head Teacher's full name displayed ONLY below the stamp area */}
          <div
            className="pt-1 text-slate-900"
            style={{ paddingTop: '3px' }}
          >
            <p style={{ margin: 0, fontSize: '10.5px', color: '#0f172a' }}>
              <EditableItem
                {...edProps('footer.headTeacherLabel', 'Head Teacher Label', { defaultText: 'Head Teacher:', inline: true })}
                className="font-bold"
                style={{ fontWeight: 700 }}
              >
                {(text) => <>{text}{' '}</>}
              </EditableItem>
              <EditableItem
                {...edProps('footer.headTeacherName', 'Head Teacher Name', { defaultText: schoolInfo.headTeacherName?.trim() || '____________________', inline: true })}
                className="font-semibold uppercase"
                style={{ fontWeight: 600 }}
              >
                {(text) => text}
              </EditableItem>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

// --- Merged from NurseryReportCardHeaderEditor.tsx ---

interface NurseryReportCardHeaderEditorProps {
  /** Saved sanitized free-form HTML for the header. */
  headerRichHtml?: string;
  /** Default header HTML built from school info & any legacy per-element overrides. */
  defaultHeaderHtml: string;
  /** Whether Admin direct report card editing mode is active. */
  isEditMode: boolean;
  /** Called whenever the admin edits, formats, reorders, or resets the free-text header. */
  onUpdateHeaderRichHtml?: (html: string | null) => void;
  /** Unique prefix for React keys & data-testid attributes when multiple editors are mounted. */
  editorKeyPrefix?: string;
  /** Placeholder prompt displayed only in Edit Mode when content is empty. */
  placeholder?: string;
  /** When true, hides completely (zero blank space) in view/print/PDF if no visible text exists. */
  allowEmpty?: boolean;
  /** Renders a compact height editor (used for the optional text above the logo). */
  compact?: boolean;
}

/**
 * Ensures the editor wraps bare top-level text/inline nodes into individual <div> lines
 * so Enter, alignment, and line reordering always operate cleanly like a Word document.
 */
function findCurrentLineBlock(editor: HTMLElement): HTMLElement | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  let node: Node | null = selection.anchorNode;
  if (!node || !editor.contains(node)) return null;

  while (node && node !== editor) {
    if (
      node.nodeType === 1 &&
      node.parentNode === editor &&
      ['DIV', 'P', 'H1', 'H2', 'H3'].includes((node as HTMLElement).tagName)
    ) {
      return node as HTMLElement;
    }
    node = node.parentNode;
  }
  return null;
}

function getComputedFontSizePx(el: HTMLElement | null, fallback = 10): number {
  if (!el || typeof window === 'undefined') return fallback;
  const raw = window.getComputedStyle(el).fontSize;
  const parsed = parseFloat(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const NurseryReportCardHeaderEditor: React.FC<NurseryReportCardHeaderEditorProps> = ({
  headerRichHtml,
  defaultHeaderHtml,
  isEditMode,
  onUpdateHeaderRichHtml,
  editorKeyPrefix = 'header-rich',
  placeholder = 'Click anywhere to add text...',
  allowEmpty = false,
  compact = false
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const isInitializedRef = useRef(false);
  const lastCommittedHtmlRef = useRef<string | null>(null);
  const [isActive, setIsActive] = useState(false);
  const [activeFontSize, setActiveFontSize] = useState<number>(compact ? 10.5 : 11);
  const [activeColor, setActiveColor] = useState<string>('#0f172a');

  const rawEffective = headerRichHtml ?? defaultHeaderHtml;
  const effectiveHtml = sanitizeHeaderRichHtml(rawEffective);
  const hasVisibleContent = hasVisibleRichHeaderContent(effectiveHtml);

  // Initialize innerHTML only when activating editing (never fight caret while typing).
  // Clear unmanaged innerHTML on cleanup so React never merges imperative DOM nodes with fiber children.
  useEffect(() => {
    if (!isEditMode) {
      if (editorRef.current) {
        editorRef.current.innerHTML = '';
      }
      setIsActive(false);
      isInitializedRef.current = false;
      lastCommittedHtmlRef.current = null;
      return;
    }
    const el = editorRef.current;
    if (isActive && el && !isInitializedRef.current) {
      const sanitized = hasVisibleRichHeaderContent(effectiveHtml) ? effectiveHtml : '';
      el.innerHTML = sanitized;
      isInitializedRef.current = true;
      lastCommittedHtmlRef.current = sanitized;
      try {
        document.execCommand('defaultParagraphSeparator', false, 'div');
      } catch {
        // Ignore unsupported browsers
      }
    }
    return () => {
      if (el && !isActive) {
        el.innerHTML = '';
      }
    };
  }, [isEditMode, isActive, effectiveHtml]);

  const commitEditorHtml = useCallback(() => {
    if (!editorRef.current || !onUpdateHeaderRichHtml) return;
    const sanitized = sanitizeHeaderRichHtml(editorRef.current.innerHTML);
    const normalized = allowEmpty && !hasVisibleRichHeaderContent(sanitized) ? '' : sanitized;
    if (normalized === lastCommittedHtmlRef.current) return;
    lastCommittedHtmlRef.current = normalized;
    onUpdateHeaderRichHtml(normalized.length === 0 && allowEmpty ? null : normalized);
  }, [onUpdateHeaderRichHtml, allowEmpty]);

  const refreshSelectionMetrics = useCallback(() => {
    const editor = editorRef.current;
    if (!editor || typeof window === 'undefined') return;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    let node: Node | null = selection.anchorNode;
    if (!node || !editor.contains(node)) return;
    const el = node.nodeType === 1 ? (node as HTMLElement) : node.parentElement;
    if (el) {
      setActiveFontSize(Math.round(getComputedFontSizePx(el, 10) * 2) / 2);
    }
  }, []);

  const execFormat = (command: string, value?: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    try {
      document.execCommand(command, false, value);
    } catch {
      // Fallback ignored cleanly
    }
    commitEditorHtml();
    refreshSelectionMetrics();
  };

  const applyAlignment = (align: 'left' | 'center' | 'right' | 'justify') => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();

    const line = findCurrentLineBlock(editor);
    if (line) {
      line.style.textAlign = align;
      commitEditorHtml();
      return;
    }

    const commandMap = {
      left: 'justifyLeft',
      center: 'justifyCenter',
      right: 'justifyRight',
      justify: 'justifyFull'
    } as const;
    execFormat(commandMap[align]);
  };

  const adjustFontSize = (delta: number) => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();

    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    if (!editor.contains(range.commonAncestorContainer)) return;

    if (!range.collapsed) {
      const anchorEl =
        range.startContainer.nodeType === 1
          ? (range.startContainer as HTMLElement)
          : range.startContainer.parentElement;
      const basePx = getComputedFontSizePx(anchorEl, 10);
      const nextPx = Math.max(7, Math.min(36, Math.round((basePx + delta) * 2) / 2));

      const span = document.createElement('span');
      span.style.fontSize = `${nextPx}px`;
      try {
        const extracted = range.extractContents();
        span.appendChild(extracted);
        range.insertNode(span);
        const nextRange = document.createRange();
        nextRange.selectNodeContents(span);
        selection.removeAllRanges();
        selection.addRange(nextRange);
        setActiveFontSize(nextPx);
        commitEditorHtml();
      } catch {
        // Ignore invalid cross-boundary range edits gracefully
      }
      return;
    }

    const line = findCurrentLineBlock(editor);
    if (line) {
      const basePx = getComputedFontSizePx(line, 10);
      const nextPx = Math.max(7, Math.min(36, Math.round((basePx + delta) * 2) / 2));
      line.style.fontSize = `${nextPx}px`;
      setActiveFontSize(nextPx);
      commitEditorHtml();
    }
  };

  const moveCurrentLine = (direction: -1 | 1) => {
    const editor = editorRef.current;
    if (!editor) return;
    const line = findCurrentLineBlock(editor);
    if (!line) return;

    if (direction === -1 && line.previousElementSibling) {
      editor.insertBefore(line, line.previousElementSibling);
      commitEditorHtml();
    } else if (direction === 1 && line.nextElementSibling) {
      editor.insertBefore(line.nextElementSibling, line);
      commitEditorHtml();
    }
  };

  const deleteCurrentLine = () => {
    const editor = editorRef.current;
    if (!editor) return;
    const line = findCurrentLineBlock(editor);
    if (!line) return;
    const nextFocus = (line.nextElementSibling || line.previousElementSibling) as HTMLElement | null;
    line.remove();
    if (editor.childNodes.length === 0) {
      editor.innerHTML = '<div><br></div>';
    }
    if (nextFocus && editor.contains(nextFocus)) {
      const range = document.createRange();
      range.selectNodeContents(nextFocus);
      range.collapse(true);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
    commitEditorHtml();
  };

  const insertLineBreak = () => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    try {
      document.execCommand('insertParagraph', false);
    } catch {
      document.execCommand('insertHTML', false, '<div><br></div>');
    }
    commitEditorHtml();
  };

  const handleResetHeader = () => {
    isInitializedRef.current = false;
    const resetClean = sanitizeHeaderRichHtml(defaultHeaderHtml);
    if (editorRef.current) {
      editorRef.current.innerHTML = resetClean;
      isInitializedRef.current = true;
    }
    lastCommittedHtmlRef.current = resetClean;
    onUpdateHeaderRichHtml?.(null);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const htmlData = e.clipboardData?.getData('text/html');
    const plainData = e.clipboardData?.getData('text/plain') || '';
    const safeHtml = htmlData
      ? sanitizeHeaderRichHtml(htmlData)
      : escapeHtmlText(plainData).replace(/\r?\n/g, '<br>');

    try {
      document.execCommand('insertHTML', false, safeHtml);
    } catch {
      document.execCommand('insertText', false, plainData);
    }
    commitEditorHtml();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    // Always stop Enter (and editing keys) from bubbling up to forms or card click handlers.
    if (e.key === 'Enter' || e.key === 'Backspace' || e.key === 'Delete' || e.key === 'Escape') {
      e.stopPropagation();
    }
    if (e.key === 'Escape') {
      commitEditorHtml();
      setIsActive(false);
      isInitializedRef.current = false;
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      // Explicitly preserve paragraph break inside editor without submitting any form.
      // Let browser split the block naturally using defaultParagraphSeparator="div".
      setTimeout(() => {
        commitEditorHtml();
        refreshSelectionMetrics();
      }, 0);
    }
  };

  const handleWrapperBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    const nextFocused = e.relatedTarget as Node | null;
    if (nextFocused && wrapperRef.current?.contains(nextFocused)) {
      return;
    }
    commitEditorHtml();
    setIsActive(false);
    isInitializedRef.current = false;
  };

  // Pure static/print/PDF view (zero editor chrome; zero height if empty & allowEmpty)
  if (!isEditMode) {
    if (allowEmpty && !hasVisibleContent) {
      return null;
    }
    return (
      <div
        data-report-header-rich="true"
        data-header-slot={editorKeyPrefix}
        className="w-full min-w-0"
        style={{
          width: '100%',
          minWidth: 0,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          color: '#0f172a',
          lineHeight: 1.25
        }}
      >
        {renderSafeHeaderRichNodes(effectiveHtml)}
      </div>
    );
  }

  return (
    <div
      ref={wrapperRef}
      data-report-header-rich="true"
      data-header-slot={editorKeyPrefix}
      onClick={(e) => e.stopPropagation()}
      onBlur={handleWrapperBlur}
      className="w-full min-w-0 relative"
      style={{
        width: '100%',
        minWidth: 0,
        position: 'relative'
      }}
    >
      {/* Compact inline Word-like toolbar shown ONLY while editing the header */}
      {isActive && (
        <div
          data-editor-ui="true"
          data-testid={`${editorKeyPrefix}-toolbar`}
          className="no-print fixed bottom-3 left-2 right-2 sm:relative sm:bottom-auto sm:left-auto sm:right-auto sm:mb-2 flex flex-wrap items-center gap-1 bg-slate-900 text-white px-2.5 py-1.5 rounded-xl shadow-xl border border-slate-700"
          style={{
            zIndex: 90,
            fontFamily: 'system-ui, sans-serif',
            fontSize: '11px'
          }}
        >
          <button
            type="button"
            data-testid="header-fmt-bold"
            onMouseDown={(e) => { e.preventDefault(); execFormat('bold'); }}
            title="Bold (Ctrl+B)"
            className="p-1 rounded hover:bg-slate-700 cursor-pointer"
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="header-fmt-italic"
            onMouseDown={(e) => { e.preventDefault(); execFormat('italic'); }}
            title="Italic (Ctrl+I)"
            className="p-1 rounded hover:bg-slate-700 cursor-pointer"
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="header-fmt-underline"
            onMouseDown={(e) => { e.preventDefault(); execFormat('underline'); }}
            title="Underline (Ctrl+U)"
            className="p-1 rounded hover:bg-slate-700 cursor-pointer"
          >
            <Underline className="w-3.5 h-3.5" />
          </button>

          <span className="w-px h-4 bg-slate-700 mx-0.5" />

          <button
            type="button"
            data-testid="header-align-left"
            onMouseDown={(e) => { e.preventDefault(); applyAlignment('left'); }}
            title="Align Left"
            className="p-1 rounded hover:bg-slate-700 cursor-pointer"
          >
            <AlignLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="header-align-center"
            onMouseDown={(e) => { e.preventDefault(); applyAlignment('center'); }}
            title="Align Center"
            className="p-1 rounded hover:bg-slate-700 cursor-pointer"
          >
            <AlignCenter className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="header-align-right"
            onMouseDown={(e) => { e.preventDefault(); applyAlignment('right'); }}
            title="Align Right"
            className="p-1 rounded hover:bg-slate-700 cursor-pointer"
          >
            <AlignRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="header-align-justify"
            onMouseDown={(e) => { e.preventDefault(); applyAlignment('justify'); }}
            title="Justify"
            className="p-1 rounded hover:bg-slate-700 cursor-pointer"
          >
            <AlignJustify className="w-3.5 h-3.5" />
          </button>

          <span className="w-px h-4 bg-slate-700 mx-0.5" />

          <button
            type="button"
            data-testid="header-font-dec"
            onMouseDown={(e) => { e.preventDefault(); adjustFontSize(-1); }}
            title="Decrease font size"
            className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 font-bold text-[10px] cursor-pointer"
          >
            A-
          </button>
          <span className="text-[10px] text-slate-300 tabular-nums min-w-[26px] text-center">
            {activeFontSize}
          </span>
          <button
            type="button"
            data-testid="header-font-inc"
            onMouseDown={(e) => { e.preventDefault(); adjustFontSize(1); }}
            title="Increase font size"
            className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 font-bold text-[10px] cursor-pointer"
          >
            A+
          </button>

          <label
            title="Text color"
            onMouseDown={(e) => e.stopPropagation()}
            className="inline-flex items-center px-1 cursor-pointer"
          >
            <input
              type="color"
              value={activeColor}
              onChange={(e) => {
                setActiveColor(e.target.value);
                execFormat('foreColor', e.target.value);
              }}
              className="w-4 h-4 rounded border border-slate-500 bg-transparent cursor-pointer p-0"
              aria-label="Text color"
            />
          </label>

          <span className="w-px h-4 bg-slate-700 mx-0.5" />

          <button
            type="button"
            data-testid="header-line-enter"
            onMouseDown={(e) => { e.preventDefault(); insertLineBreak(); }}
            title="Insert new line (Enter)"
            className="p-1 rounded hover:bg-slate-700 cursor-pointer"
          >
            <CornerDownLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="header-line-up"
            onMouseDown={(e) => { e.preventDefault(); moveCurrentLine(-1); }}
            title="Move line up"
            className="p-1 rounded hover:bg-slate-700 cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="header-line-down"
            onMouseDown={(e) => { e.preventDefault(); moveCurrentLine(1); }}
            title="Move line down"
            className="p-1 rounded hover:bg-slate-700 cursor-pointer"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="header-line-delete"
            onMouseDown={(e) => { e.preventDefault(); deleteCurrentLine(); }}
            title="Delete current line"
            className="p-1 rounded hover:bg-red-700 text-red-300 hover:text-white cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          <span className="w-px h-4 bg-slate-700 mx-0.5" />

          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); execFormat('undo'); }}
            title="Undo"
            className="p-1 rounded hover:bg-slate-700 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); execFormat('redo'); }}
            title="Redo"
            className="p-1 rounded hover:bg-slate-700 cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="header-reset-btn"
            onMouseDown={(e) => { e.preventDefault(); handleResetHeader(); }}
            title="Reset header to default"
            className="p-1 rounded hover:bg-slate-700 text-amber-300 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            data-testid={`${editorKeyPrefix}-done-btn`}
            onMouseDown={(e) => {
              e.preventDefault();
              commitEditorHtml();
              setIsActive(false);
              isInitializedRef.current = false;
            }}
            className="ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded bg-teal-600 hover:bg-teal-500 text-white font-bold text-[10px] cursor-pointer"
          >
            <Check className="w-3 h-3" />
            <span>Done</span>
          </button>
        </div>
      )}

      {!isActive ? (
        <div
          key={`${editorKeyPrefix}-preview`}
          role="button"
          tabIndex={0}
          data-testid={`${editorKeyPrefix}-preview`}
          onClick={() => setIsActive(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              setIsActive(true);
            }
          }}
          title="Click anywhere to edit header text like a Word document (press Enter for new lines)"
          style={{
            outline: '1px dashed rgba(13, 148, 136, 0.55)',
            outlineOffset: '3px',
            borderRadius: '4px',
            cursor: 'text',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            minHeight: compact ? '22px' : '48px',
            padding: compact && !hasVisibleContent ? '2px 6px' : undefined,
            color: hasVisibleContent ? '#0f172a' : '#64748b',
            fontSize: hasVisibleContent ? undefined : '10px',
            lineHeight: 1.25
          }}
        >
          {hasVisibleContent ? (
            renderSafeHeaderRichNodes(effectiveHtml)
          ) : (
            <span data-editor-ui="true" className="no-print italic">
              {placeholder}
            </span>
          )}
        </div>
      ) : (
        <div
          key={`${editorKeyPrefix}-editor`}
          ref={editorRef}
          role="textbox"
          aria-multiline="true"
          aria-label={compact ? 'Editable text above school logo' : 'Editable report card header'}
          data-testid={`${editorKeyPrefix}-editor`}
          contentEditable
          suppressContentEditableWarning
          onInput={commitEditorHtml}
          onPaste={handlePaste}
          onKeyDown={handleKeyDown}
          onKeyUp={refreshSelectionMetrics}
          onMouseUp={refreshSelectionMetrics}
          onTouchEnd={refreshSelectionMetrics}
          style={{
            outline: '2px solid #0d9488',
            outlineOffset: '3px',
            borderRadius: '4px',
            backgroundColor: 'rgba(240, 253, 250, 0.45)',
            cursor: 'text',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            minHeight: compact ? '28px' : '56px',
            padding: compact ? '2px 4px' : undefined,
            color: '#0f172a',
            lineHeight: 1.25
          }}
        />
      )}
    </div>
  );
};
