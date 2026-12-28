import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  getFixedStageLabel,
  normalizeLessonPlanStages,
  resolveSpecialNeedsDisplayText,
  type LessonPlan
} from '../services/lessonPlanStorageService';
import {
  getCachedCbcLibrarySync,
  loadCbcCompetencesLibrary,
  subscribeToCbcLibrary,
  type CbcCompetencesLibrary,
  type FormattedCbcSection
} from '../services/cbcCompetencesService';
import {
  buildCellInlineStyle,
  getCachedTemplateSync,
  loadLessonPlanTemplate,
  subscribeToLessonPlanTemplate,
  type LessonPlanTemplateConfig,
  type TemplateTableId
} from '../services/lessonPlanTemplateService';
import {
  resolveAllTemplateLabels,
  resolveCustomBlockText,
  resolveTemplateActivityDescription,
  resolveTemplateCellContent,
  resolveTemplateStageDuration,
  detectLessonVenueLanguage,
  isExplicitVenueSubject,
  getLessonVenueFieldLabel,
  localizeLessonVenueValue
} from '../services/lessonPlanTemplateService';
import {
  Printer,
  X,
  FileText,
  Layout,
  User,
  School as SchoolIcon,
  Check,
  CheckCircle2,
  AlertCircle,
  Loader2,
  FileDown,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Copy,
  AlertTriangle
} from 'lucide-react';
import {
  exportLessonPlanToWord,
  exportLessonPlanToPdf,
  buildMultiCopyPrintHtml,
  ExportLangMode,
  MIN_LESSON_COPIES,
  MAX_LESSON_COPIES,
  COPY_PRESET_OPTIONS,
  validateLessonCopyCount,
  getLessonPlanLabels,
  getLessonPlanExtraMetadata,
  getLessonPlanExtraContextRows,
  getLessonPlanEvaluationRows
} from '../services/lessonPlanExportService';
import {
  LessonPlanLanguage,
  computePlanContentSignature,
  getLanguageOptionLabel,
  getLessonPlanUiStrings,
  hasTranslatableLessonContent,
  localizeTermLabel,
  translateLessonPlan
} from '../services/lessonPlanTranslationService';

interface PrintLessonPlanModalProps {
  plan: LessonPlan;
  onClose: () => void;
  templateOverride?: LessonPlanTemplateConfig | null;
}

const PREF_TEACHER_KEY = 'isezerano_pref_teacher_name';
const PREF_SCHOOL_KEY = 'isezerano_pref_school_name';

interface LessonPlanDocumentProps {
  plan: LessonPlan;
  langMode: ExportLangMode;
  schoolName: string;
  teacherName: string;
  id?: string;
  previewResponsive?: boolean;
  cbcLibrary?: CbcCompetencesLibrary | null;
  template?: LessonPlanTemplateConfig | null;
}

const NUMBERED_ACTIVITY_RE = /^(\d+[.)])\s+(.*)$/;

function renderActivityLines(text: string, isCompact: boolean): React.ReactNode {
  const normalized = String(text || '').trim();
  if (!normalized || normalized === '—') {
    return normalized || '';
  }
  const lines = normalized.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const hasNumberedLine = lines.some((line) => NUMBERED_ACTIVITY_RE.test(line));
  if (!hasNumberedLine) {
    return text;
  }
  return (
    <div className={isCompact ? 'space-y-[2.2px]' : 'space-y-1'}>
      {lines.map((line, idx) => {
        const isNumbered = NUMBERED_ACTIVITY_RE.test(line);
        if (!isNumbered) {
          return (
            <div key={idx} className={isCompact ? 'leading-[1.18] break-words' : 'leading-snug break-words'}>
              {line}
            </div>
          );
        }
        return (
          <div
            key={idx}
            className={
              isCompact
                ? 'pl-[13px] -indent-[13px] leading-[1.18] break-words'
                : 'pl-[17px] -indent-[17px] leading-snug break-words'
            }
          >
            {line}
          </div>
        );
      })}
    </div>
  );
}

export const LessonPlanDocument: React.FC<LessonPlanDocumentProps> = ({
  plan: rawPlan,
  langMode,
  schoolName,
  teacherName,
  id = 'printable-lesson-plan',
  previewResponsive = false,
  cbcLibrary,
  template: templateProp
}) => {
  const plan = normalizeLessonPlanStages(rawPlan);
  const template = templateProp || getCachedTemplateSync();
  const baseLabels = getLessonPlanLabels(langMode);
  const labels = resolveAllTemplateLabels(template, langMode, baseLabels);
  const extraMetaPairs = getLessonPlanExtraMetadata(plan, langMode, template);
  const extraContextRows = getLessonPlanExtraContextRows(plan, langMode);
  const rawEvaluationRows = getLessonPlanEvaluationRows(plan, langMode);
  const evaluationRows = rawEvaluationRows.map((row, idx) =>
    idx === 0 ? { ...row, label: labels.selfEvaluation } : row
  );
  const schoolDisplay = (schoolName || plan.schoolName || 'GS GITUMBA').trim();
  const teacherDisplay = (teacherName || plan.teacherName || '—').trim();
  const termDisplay = plan.term ? localizeTermLabel(plan.term, langMode) : '—';

  const getLocalizedStageName = (stageKey: 'introduction' | 'development' | 'conclusion') =>
    stageKey === 'introduction'
      ? labels.stageIntroduction
      : stageKey === 'development'
        ? labels.stageDevelopment
        : labels.stageConclusion;

  const activitiesDescriptionDisplay = resolveTemplateActivityDescription(plan, template);

  const renderCbcBlock = (cbc: FormattedCbcSection, compact = false) => (
    <div className={compact ? 'space-y-1.5 text-xs leading-snug text-black' : 'space-y-0.5 leading-[1.18] text-black'}>
      <div>
        {cbc.genericHeading && (
          <div className="font-bold text-black">{cbc.genericHeading}</div>
        )}
        <ul className="mt-0 space-y-0 list-none pl-0">
          {cbc.genericEntries.map((entry) => (
            <li key={`gc-${entry.title}`} className="break-words">
              <strong className="font-bold">• {entry.title}:</strong> {entry.explanation}
            </li>
          ))}
        </ul>
      </div>
      <div>
        {cbc.crossCuttingHeading && (
          <div className="font-bold text-black">{cbc.crossCuttingHeading}</div>
        )}
        <ul className="mt-0.5 space-y-0.5 list-none pl-0">
          {cbc.crossCuttingEntries.map((entry) => (
            <li key={`cci-${entry.title}`} className="break-words">
              <strong className="font-bold">• {entry.title}:</strong> {entry.explanation}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );

  const renderDynamicTable = (tableId: TemplateTableId, spacingBottomPx: number) => {
    const tableDef = template.tables[tableId];
    if (!tableDef || tableDef.columns.length === 0 || tableDef.rows.length === 0) return null;
    const isHeaderTable = tableId === 'meta_grid' || tableId === 'activities_table';
    const headerRows = isHeaderTable ? tableDef.rows.filter((r) => r.kind === 'header') : [];
    const bodyRows = isHeaderTable ? tableDef.rows.filter((r) => r.kind !== 'header') : tableDef.rows;
    const tableWidthStyle = `${template.page.tableWidthPct || 100}%`;

    const renderRow = (row: (typeof tableDef.rows)[number], isThead: boolean) => {
      const effectiveMinH =
        tableId === 'evaluation_table' && row.id === 'eval_self'
          ? 62
          : tableId === 'activities_table' && !isThead
            ? undefined
            : (row.minHeightPx || row.heightPx || undefined);
      const rowHeightStyle: React.CSSProperties | undefined =
        effectiveMinH
          ? {
              height: `${effectiveMinH}px`,
              minHeight: `${effectiveMinH}px`
            }
          : undefined;
      return (
        <tr
          key={row.id}
          style={rowHeightStyle}
          className="lp-template-row"
          data-stage-row={tableId === 'activities_table' && !isThead ? row.stageKey : undefined}
        >
          {tableDef.columns.map((col) => {
            const cell = row.cells[col.id];
            if (!cell || cell.hiddenByMerge) return null;

            const content = resolveTemplateCellContent(
              cell,
              rawPlan,
              langMode,
              labels,
              template,
              cbcLibrary
            );

            const isAutoCbcMerged = cell.binding === 'stage_shared_cbc' && (cell.rowSpan || 1) > 1;
            const isAutoCbcStage = /^stage_(introduction|development|conclusion)_cbc$/.test(cell.binding || '');

            const labelOverrideKey = cell.binding?.startsWith('label:')
              ? (cell.binding.slice('label:'.length) as keyof NonNullable<LessonPlanTemplateConfig['labelStyles']>)
              : undefined;
            const mergedStyle = labelOverrideKey && template.labelStyles?.[labelOverrideKey]
              ? { ...(cell.style || {}), ...template.labelStyles[labelOverrideKey] }
              : cell.style;

            const inlineStyle = buildCellInlineStyle(mergedStyle, template.page, {
              isPrintCompact: !previewResponsive,
              defaultBg: isThead ? '#f1f5f9' : '#ffffff',
              defaultPadding: previewResponsive ? '5px' : undefined
            });

            const CellTag = isThead ? 'th' : 'td';
            const isActivityTextCell =
              tableId === 'activities_table' &&
              !isThead &&
              /_(teacher|learner)$/.test(cell.binding || '');
            let renderedBody: React.ReactNode = isActivityTextCell
              ? renderActivityLines(content.text || '', !previewResponsive)
              : (content.text || '');

            if (content.kind === 'class_size') {
              renderedBody = (
                <>
                  <div>{content.classSizeTotal || '—'}</div>
                  {content.classSizeBreakdown && (
                    <div className={`${previewResponsive ? 'text-[10px] md:text-[8.5pt]' : 'text-[7.2pt]'} text-slate-800 font-normal`}>
                      {content.classSizeBreakdown}
                    </div>
                  )}
                </>
              );
            } else if (content.kind === 'stage_timing') {
              renderedBody = (
                <>
                  <div className="font-bold">{content.stageLabel}</div>
                  {content.stageDuration && (
                    <div className={`font-normal mt-0.5 text-slate-800 ${previewResponsive ? 'text-[10px] md:text-[8.5pt]' : 'text-[7.2pt]'}`}>
                      ({content.stageDuration})
                    </div>
                  )}
                </>
              );
            } else if (content.kind === 'cbc_block' && content.cbc) {
              renderedBody = renderCbcBlock(content.cbc, false);
            }

            const isMetaLessonHeader = tableId === 'meta_grid' && isThead && cell.binding === 'label:lessonNo';
            const isMetaUnitHeader = tableId === 'meta_grid' && isThead && cell.binding === 'label:unitNo';
            const showActivitiesDesc =
              tableId === 'activities_table' &&
              isThead &&
              cell.binding === 'label:activitiesGroup' &&
              Boolean(activitiesDescriptionDisplay);
            if (showActivitiesDesc) {
              renderedBody = (
                <>
                  <div>{content.text || ''}</div>
                  <div
                    data-testid="doc-activities-description"
                    className={`font-normal mt-0.5 whitespace-pre-wrap break-words text-left leading-[1.12] ${
                      previewResponsive ? 'text-[10.5px] md:text-[8pt]' : 'text-[6.8pt]'
                    }`}
                  >
                    {activitiesDescriptionDisplay}
                  </div>
                </>
              );
            }

            return (
              <CellTag
                key={cell.id}
                colSpan={cell.colSpan > 1 ? cell.colSpan : undefined}
                rowSpan={cell.rowSpan > 1 ? cell.rowSpan : undefined}
                style={{
                  ...(inlineStyle as React.CSSProperties),
                  ...(isMetaLessonHeader || isMetaUnitHeader ? { whiteSpace: 'nowrap' } : {})
                }}
                data-testid={
                  isAutoCbcMerged
                    ? 'auto-cbc-merged-cell'
                    : isAutoCbcStage
                      ? 'auto-cbc-stage-cell'
                      : undefined
                }
                data-stage-cbc={isAutoCbcStage ? row.stageKey : undefined}
                data-template-binding={cell.binding || undefined}
              >
                {renderedBody}
              </CellTag>
            );
          })}
        </tr>
      );
    };

    const extraRows: Array<{ label: string; value: string }> =
      tableId === 'context_table'
        ? extraContextRows
        : tableId === 'evaluation_table'
          ? evaluationRows.slice(1)
          : [];

    const effectiveBottomSpacingPx =
      tableId === 'activities_table'
        ? Math.min(Math.max(spacingBottomPx, 5), 7)
        : tableId === 'evaluation_table'
          ? 0
          : Math.min(Math.max(spacingBottomPx, 4), 5);

    return (
      <div
        className="w-full overflow-x-auto sm:overflow-visible"
        style={{
          marginBottom: `${effectiveBottomSpacingPx}px`
        }}
        data-testid={`lp-section-${tableId}`}
      >
        <table
          className="border-collapse table-fixed mx-auto lp-template-table"
          style={{
            width: tableWidthStyle,
            borderCollapse: 'collapse',
            fontFamily: template.page.fontFamily
          }}
        >
          <colgroup>
            {tableDef.columns.map((col) => (
              <col key={col.id} style={{ width: `${col.widthPct}%` }} />
            ))}
          </colgroup>
          {headerRows.length > 0 && (
            <thead>{headerRows.map((row) => renderRow(row, true))}</thead>
          )}
          <tbody>
            {bodyRows.map((row) => renderRow(row, false))}
            {extraRows.map((extra, idx) => {
              const colCount = tableDef.columns.length;
              const labelStyle = buildCellInlineStyle(
                { bold: true, backgroundColor: '#f1f5f9', verticalAlign: 'top', textAlign: 'left' },
                template.page,
                { isPrintCompact: !previewResponsive, defaultPadding: previewResponsive ? '5px' : undefined }
              );
              const valStyle = buildCellInlineStyle(
                { verticalAlign: 'top', textAlign: 'left', wrap: 'pre-wrap' },
                template.page,
                { isPrintCompact: !previewResponsive, defaultPadding: previewResponsive ? '5px' : undefined }
              );
              return (
                <tr key={`extra-${tableId}-${idx}`}>
                  <td style={labelStyle as React.CSSProperties}>{extra.label}</td>
                  <td
                    colSpan={Math.max(1, colCount - 1)}
                    style={valStyle as React.CSSProperties}
                  >
                    {extra.value}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  const renderOfficialTables = () => (
    <>
      {template.sections.map((section) => {
        if (!section.visible) return null;
        const spacing = section.spacingBottomPx ?? template.page.sectionSpacingPx;

        if (section.id === 'header_bar') {
          const showSchool = !template.deletedLabels?.school && Boolean(labels.school);
          const showTeacher = !template.deletedLabels?.teacherName && Boolean(labels.teacherName);
          if (!showSchool && !showTeacher && extraMetaPairs.length === 0) return null;
          const hdrStyle = section.style;
          return (
            <div
              key={section.id}
              data-testid="lp-section-header_bar"
              className="avoid-break"
              style={{ marginBottom: `${spacing}px` }}
            >
              {(showSchool || showTeacher) && (
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 pb-0.5 ${
                    previewResponsive ? 'text-[13px] md:text-[10pt]' : 'text-[8pt]'
                  }`}
                  style={{
                    fontFamily: hdrStyle?.fontFamily || template.page.fontFamily,
                    fontSize: hdrStyle?.fontSizePt ? `${hdrStyle.fontSizePt}pt` : undefined,
                    fontWeight: hdrStyle?.bold === false ? 400 : 700,
                    fontStyle: hdrStyle?.italic ? 'italic' : 'normal',
                    color: hdrStyle?.color || '#000000',
                    backgroundColor: hdrStyle?.backgroundColor || undefined
                  }}
                >
                  {showSchool && (
                    <div className="flex flex-wrap items-center gap-x-1.5">
                      <span>{labels.school}</span>
                      <span className="font-semibold uppercase">{schoolDisplay}</span>
                    </div>
                  )}
                  {showTeacher && (
                    <div className="flex flex-wrap items-center gap-x-1.5 sm:text-right">
                      <span>{labels.teacherName}</span>
                      <span className="font-semibold">
                        {teacherDisplay}
                      </span>
                    </div>
                  )}
                </div>
              )}
              {extraMetaPairs.length > 0 && (
                <div
                  className={`text-slate-700 mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 avoid-break ${
                    previewResponsive ? 'text-[11px] md:text-[8.5pt]' : 'text-[6.8pt]'
                  }`}
                >
                  {extraMetaPairs.map((item) => (
                    <span key={item.label}>
                      <strong className="text-black">{item.label}:</strong> {item.value}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        }

        if (section.id === 'title') {
          if (template.deletedLabels?.docTitle || !('docTitle' in template.labels) || !labels.docTitle) return null;
          const ts = { ...(section.style || {}), ...(template.labelStyles?.docTitle || {}) };
          return (
            <h2
              key={section.id}
              data-testid="lp-section-title"
              className={`lp-doc-heading uppercase avoid-break ${
                previewResponsive ? 'text-base md:text-lg py-0.5' : 'text-[11pt] py-0'
              }`}
              style={{
                marginTop: '1px',
                marginBottom: `${spacing}px`,
                fontFamily: ts.fontFamily || template.page.fontFamily,
                fontSize: ts.fontSizePt ? `${previewResponsive ? Math.max(ts.fontSizePt, 13.5) : ts.fontSizePt}pt` : undefined,
                fontWeight: ts.bold === false ? 400 : 700,
                fontStyle: ts.italic ? 'italic' : 'normal',
                textDecoration: ts.underline ? 'underline' : 'none',
                textAlign: ts.textAlign || 'center',
                color: ts.color || '#000000',
                backgroundColor: ts.backgroundColor || undefined,
                letterSpacing: ts.letterSpacingPx !== undefined ? `${ts.letterSpacingPx}px` : '0.06em'
              }}
            >
              {labels.docTitle}
            </h2>
          );
        }

        if (section.isCustomBlock || section.id.startsWith('blk_')) {
          const text = resolveCustomBlockText(section, langMode);
          if (!text.trim()) return null;
          const bs = section.style || {};
          const BlockTag = section.blockKind === 'heading' ? 'h3' : section.blockKind === 'subheading' ? 'h4' : 'div';
          return (
            <BlockTag
              key={section.id}
              data-testid={`lp-custom-block-${section.id}`}
              className="avoid-break whitespace-pre-wrap break-words"
              style={{
                marginBottom: `${spacing}px`,
                fontFamily: bs.fontFamily || template.page.fontFamily,
                fontSize: `${bs.fontSizePt ?? (section.blockKind === 'heading' ? 10.5 : section.blockKind === 'subheading' ? 9 : template.page.baseFontSizePt)}pt`,
                fontWeight: bs.bold ? 700 : 400,
                fontStyle: bs.italic ? 'italic' : 'normal',
                textDecoration: bs.underline ? 'underline' : 'none',
                textAlign: bs.textAlign || 'left',
                color: bs.color || '#000000',
                backgroundColor: bs.backgroundColor || undefined,
                lineHeight: bs.lineHeight ?? 1.25,
                paddingTop: bs.paddingTopPx !== undefined ? `${bs.paddingTopPx}px` : undefined,
                paddingRight: bs.paddingRightPx !== undefined ? `${bs.paddingRightPx}px` : undefined,
                paddingBottom: bs.paddingBottomPx !== undefined ? `${bs.paddingBottomPx}px` : undefined,
                paddingLeft: bs.paddingLeftPx !== undefined ? `${bs.paddingLeftPx}px` : undefined,
                textIndent: bs.indentPx ? `${bs.indentPx}px` : undefined
              }}
            >
              {text}
            </BlockTag>
          );
        }

        return (
          <React.Fragment key={section.id}>
            {renderDynamicTable(section.id as TemplateTableId, spacing)}
          </React.Fragment>
        );
      })}

      {template.page.showStandardNote && !template.deletedLabels?.standardNote && labels.standardNote && (
        <div
          className="mt-2 pt-1.5 text-slate-700 border-t border-slate-300 avoid-break"
          style={{
            fontFamily: template.page.fontFamily,
            fontSize: `${Math.max(6.5, template.page.baseFontSizePt - 0.5)}pt`
          }}
        >
          {labels.standardNote}
        </div>
      )}
    </>
  );

  const metaItems = [
    { label: labels.term, value: termDisplay, bold: false },
    { label: labels.date, value: plan.date || '—', bold: false },
    { label: labels.subject, value: plan.subject || '—', bold: true },
    { label: labels.classGrade, value: plan.classGrade || '—', bold: true },
    { label: labels.unitNo, value: plan.unitNo || '—', bold: false },
    { label: labels.lessonNo, value: plan.lessonNo || '—', bold: false },
    { label: labels.duration, value: plan.duration || '—', bold: false }
  ];

  const contextRows: Array<{ label: string; value: string; bold?: boolean }> = [
    { label: labels.specialNeeds, value: resolveSpecialNeedsDisplayText(plan) || '—' },
    { label: labels.unitTopic, value: plan.unitTopic || plan.unitTitle || '—' },
    { label: labels.keyUnitCompetence, value: plan.keyUnitCompetence || '—' },
    { label: labels.lessonTitle, value: plan.lessonTitle || '—', bold: true },
    { label: labels.learningObjectives, value: plan.learningObjectives || '—' },
    {
      label: isExplicitVenueSubject(plan.subject || '')
        ? getLessonVenueFieldLabel(
            plan.subject || '',
            langMode === 'rw' ? 'rw' : langMode === 'sw' ? 'sw' : 'en'
          )
        : labels.lessonLocation,
      value: plan.lessonLocation
        ? localizeLessonVenueValue(
            plan.lessonLocation,
            detectLessonVenueLanguage(
              plan.subject || '',
              langMode === 'rw' ? 'rw' : langMode === 'sw' ? 'sw' : 'en'
            )
          )
        : '—'
    },
    { label: labels.teachingMaterials, value: plan.teachingMaterials || '—' },
    { label: labels.references, value: plan.references || '—' },
    ...extraContextRows
  ];

  const renderMobileStackedPreview = () => (
    <div className="space-y-4 text-[13px] leading-relaxed text-black" style={{ fontFamily: template.page.fontFamily }}>
      {template.sections.map((section) => {
        if (!section.visible) return null;

        if (section.id === 'header_bar') {
          const showSchool = !template.deletedLabels?.school && Boolean(labels.school);
          const showTeacher = !template.deletedLabels?.teacherName && Boolean(labels.teacherName);
          if (!showSchool && !showTeacher && extraMetaPairs.length === 0) return null;
          return (
            <div key={section.id} data-testid="lp-mobile-header_bar" className="pb-1.5 space-y-1">
              {showSchool && (
                <div>
                  <span className="font-bold">{labels.school} </span>
                  <span className="font-semibold uppercase">{schoolDisplay}</span>
                </div>
              )}
              {showTeacher && (
                <div>
                  <span className="font-bold">{labels.teacherName} </span>
                  <span className="font-semibold">{teacherDisplay}</span>
                </div>
              )}
              {extraMetaPairs.length > 0 && (
                <div className="pt-1 text-xs text-slate-700 flex flex-wrap gap-x-3 gap-y-0.5">
                  {extraMetaPairs.map((item) => (
                    <span key={item.label}>
                      <strong className="text-black">{item.label}:</strong> {item.value}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        }

        if (section.id === 'title') {
          if (template.deletedLabels?.docTitle || !('docTitle' in template.labels) || !labels.docTitle) return null;
          const ts = { ...(section.style || {}), ...(template.labelStyles?.docTitle || {}) };
          return (
            <h2
              key={section.id}
              className="font-bold uppercase tracking-wider text-base py-1"
              style={{
                fontFamily: ts.fontFamily || template.page.fontFamily,
                fontStyle: ts.italic ? 'italic' : 'normal',
                textDecoration: ts.underline ? 'underline' : 'none',
                textAlign: ts.textAlign || 'center',
                color: ts.color || '#000000',
                backgroundColor: ts.backgroundColor || undefined
              }}
            >
              {labels.docTitle}
            </h2>
          );
        }

        if (section.isCustomBlock || section.id.startsWith('blk_')) {
          const text = resolveCustomBlockText(section, langMode);
          if (!text.trim()) return null;
          const bs = section.style || {};
          return (
            <div
              key={section.id}
              data-testid={`lp-mobile-custom-block-${section.id}`}
              className="whitespace-pre-wrap break-words"
              style={{
                fontWeight: bs.bold ? 700 : 400,
                fontStyle: bs.italic ? 'italic' : 'normal',
                textDecoration: bs.underline ? 'underline' : 'none',
                textAlign: bs.textAlign || 'left',
                color: bs.color || '#000000',
                backgroundColor: bs.backgroundColor || undefined
              }}
            >
              {text}
            </div>
          );
        }

        if (section.id === 'meta_grid') {
          const visibleMetaItems = metaItems.filter((item) => Boolean(item.label?.trim()));
          const showClassSize = Boolean(labels.classSize?.trim());
          if (visibleMetaItems.length === 0 && !showClassSize) return null;
          return (
            <div key={section.id} className="grid grid-cols-2 border divide-y" style={{ borderColor: template.page.borderColor }}>
              {visibleMetaItems.map((item, idx) => (
                <div
                  key={item.label}
                  className={`p-2 bg-white ${idx % 2 === 0 ? 'border-r' : ''} ${idx < 2 ? 'border-t-0' : ''}`}
                  style={{ borderColor: template.page.borderColor }}
                >
                  <div className="text-[11px] font-bold text-slate-700 uppercase tracking-tight">{item.label}</div>
                  <div className={`text-xs mt-0.5 break-words ${item.bold ? 'font-bold' : 'font-medium'}`}>
                    {item.value}
                  </div>
                </div>
              ))}
              {showClassSize && (
                <div className="p-2 bg-white" style={{ borderColor: template.page.borderColor }}>
                  <div className="text-[11px] font-bold text-slate-700 uppercase tracking-tight">{labels.classSize}</div>
                  <div className="text-xs mt-0.5 font-medium break-words">
                    {plan.numberOfLearners ? `${plan.numberOfLearners}` : '—'}
                    {(plan.numberOfBoys || plan.numberOfGirls) && (
                      <span className="block text-[11px] text-slate-700">
                        {plan.numberOfBoys ? `♂ ${plan.numberOfBoys}` : ''}
                        {plan.numberOfBoys && plan.numberOfGirls ? ' | ' : ''}
                        {plan.numberOfGirls ? `♀ ${plan.numberOfGirls}` : ''}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        }

        if (section.id === 'context_table') {
          const visibleContextRows = contextRows.filter((row) => Boolean(row.label?.trim()));
          if (visibleContextRows.length === 0) return null;
          return (
            <div key={section.id} className="border divide-y" style={{ borderColor: template.page.borderColor }}>
              {visibleContextRows.map((row, idx) => (
                <div key={`m-ctx-${idx}`} className="bg-white" style={{ borderColor: template.page.borderColor }}>
                  <div className="bg-slate-100 px-2.5 py-1.5 text-xs font-bold border-b border-black/40 break-words">
                    {row.label}
                  </div>
                  <div className={`px-2.5 py-2 text-xs whitespace-pre-wrap break-words ${row.bold ? 'font-bold' : ''}`}>
                    {row.value}
                  </div>
                </div>
              ))}
            </div>
          );
        }

        if (section.id === 'activities_table') {
          const isSharedMerged = template.cbcDisplayMode === 'shared_merged';
          return (
            <div key={section.id} className="space-y-2.5">
              {(labels.activitiesGroup || activitiesDescriptionDisplay) && (
                <div className="bg-slate-100 border px-2.5 py-1.5 text-xs text-center space-y-1" style={{ borderColor: template.page.borderColor }}>
                  {labels.activitiesGroup && <div className="font-bold">{labels.activitiesGroup}</div>}
                  {activitiesDescriptionDisplay && (
                    <div className="text-[11px] font-normal text-left whitespace-pre-wrap break-words text-slate-800">
                      {activitiesDescriptionDisplay}
                    </div>
                  )}
                </div>
              )}
              {plan.stages.slice(0, 3).map((stage, idx) => {
                const stageKey =
                  stage.stageKey || (idx === 0 ? 'introduction' : idx === 1 ? 'development' : 'conclusion');
                const stageName = getLocalizedStageName(stageKey);
                const stageCbc = !isSharedMerged
                  ? resolveTemplateCellContent(
                      { id: `m-cbc-${stageKey}`, colId: 'c_cbc', binding: `stage_${stageKey}_cbc`, colSpan: 1, rowSpan: 1 },
                      plan,
                      langMode,
                      labels,
                      template,
                      cbcLibrary
                    ).cbc
                  : undefined;
                const stageDurationDisplay = resolveTemplateStageDuration(
                  rawPlan,
                  stageKey,
                  template,
                  stage.duration?.trim() || ''
                );
                return (
                  <div
                    key={stage.id || stageKey}
                    className="border bg-white divide-y divide-black/40"
                    style={{ borderColor: template.page.borderColor }}
                  >
                    {(stageName || stageDurationDisplay) && (
                      <div className="bg-slate-100 px-2.5 py-1.5 flex items-center justify-between gap-2">
                        {stageName ? (
                          <span className="text-xs font-bold break-words">
                            {idx + 1}. {stageName}
                          </span>
                        ) : <span />}
                        {stageDurationDisplay && (
                          <span className="text-[11px] font-semibold text-slate-700 shrink-0">
                            ({stageDurationDisplay})
                          </span>
                        )}
                      </div>
                    )}
                    <div className="px-2.5 py-2">
                      {labels.teacherActivities && (
                        <div className="text-[11px] font-bold text-slate-700 mb-1">{labels.teacherActivities}</div>
                      )}
                      <div className="text-xs whitespace-pre-wrap break-words">
                        {renderActivityLines(stage.teacherActivities || '—', false)}
                      </div>
                    </div>
                    <div className="px-2.5 py-2">
                      {labels.learnerActivities && (
                        <div className="text-[11px] font-bold text-slate-700 mb-1">{labels.learnerActivities}</div>
                      )}
                      <div className="text-xs whitespace-pre-wrap break-words">
                        {renderActivityLines(stage.learnerActivities || '—', false)}
                      </div>
                    </div>
                    {stageCbc && (
                      <div className="px-2.5 py-2 bg-slate-50/70" data-testid="mobile-auto-cbc-stage-card">
                        {labels.competences && (
                          <div className="text-[11px] font-bold text-slate-800 mb-1">{labels.competences}</div>
                        )}
                        {renderCbcBlock(stageCbc, true)}
                      </div>
                    )}
                  </div>
                );
              })}

              {isSharedMerged && (
                <div className="border bg-white" style={{ borderColor: template.page.borderColor }} data-testid="mobile-auto-cbc-card">
                  {labels.competences && (
                    <div className="bg-slate-100 px-2.5 py-1.5 text-xs font-bold border-b border-black/40 break-words">
                      {labels.competences}
                    </div>
                  )}
                  <div className="px-2.5 py-2">
                    {(() => {
                      const sharedCbc = resolveTemplateCellContent(
                        { id: 'm-cbc-shared', colId: 'c_cbc', binding: 'stage_shared_cbc', colSpan: 1, rowSpan: 3 },
                        plan,
                        langMode,
                        labels,
                        template,
                        cbcLibrary
                      ).cbc;
                      return sharedCbc ? renderCbcBlock(sharedCbc, true) : null;
                    })()}
                  </div>
                </div>
              )}
            </div>
          );
        }

        if (section.id === 'evaluation_table') {
          const visibleEvalRows = evaluationRows.filter((row) => Boolean(row.label?.trim()));
          if (visibleEvalRows.length === 0) return null;
          return (
            <div key={section.id} className="border divide-y" style={{ borderColor: template.page.borderColor }}>
              {visibleEvalRows.map((row) => (
                <div key={`m-eval-${row.label}`} className="bg-white" style={{ borderColor: template.page.borderColor }}>
                  <div className="bg-slate-100 px-2.5 py-1.5 text-xs font-bold border-b border-black/40 break-words">
                    {row.label}
                  </div>
                  <div className="px-2.5 py-2 text-xs whitespace-pre-wrap break-words">
                    {row.value}
                  </div>
                </div>
              ))}
            </div>
          );
        }

        return null;
      })}
      {template.page.showStandardNote && !template.deletedLabels?.standardNote && labels.standardNote && (
        <div className="pt-2 border-t border-slate-300 text-xs text-slate-700">{labels.standardNote}</div>
      )}
    </div>
  );

  const fontSizeClass = previewResponsive ? 'text-[12.5px] md:text-[10pt] leading-relaxed md:leading-snug' : 'text-[7.5pt] leading-[1.18]';
  const paddingClass = previewResponsive ? 'p-3 sm:p-5 md:p-6' : 'p-2 sm:p-3 print:p-0';

  return (
    <div
      id={id}
      className={`rwanda-cbc-document bg-white text-black w-full box-border ${fontSizeClass} ${paddingClass}`}
      style={{ fontFamily: template.page.fontFamily }}
    >
      {previewResponsive ? (
        <>
          <div className="md:hidden" data-testid="lesson-preview-mobile-layout">
            {renderMobileStackedPreview()}
          </div>
          <div className="hidden md:block" data-testid="lesson-preview-desktop-layout">
            {renderOfficialTables()}
          </div>
        </>
      ) : (
        renderOfficialTables()
      )}
    </div>
  );
};

export const PrintLessonPlanModal: React.FC<PrintLessonPlanModalProps> = ({
  plan,
  onClose,
  templateOverride
}) => {
  const initialPlanLang: LessonPlanLanguage =
    plan?.language === 'rw' || plan?.language === 'fr' || plan?.language === 'sw'
      ? plan.language
      : 'en';
  const [langMode, setLangMode] = useState<ExportLangMode>(initialPlanLang);
  const [cbcLibrary, setCbcLibrary] = useState<CbcCompetencesLibrary>(() => getCachedCbcLibrarySync());
  const [loadedTemplate, setLoadedTemplate] = useState<LessonPlanTemplateConfig>(() => getCachedTemplateSync());
  const activeTemplate = templateOverride || loadedTemplate;
  const [activePlan, setActivePlan] = useState<LessonPlan>(() =>
    normalizeLessonPlanStages({
      ...plan,
      language: initialPlanLang
    })
  );
  const [isTranslating, setIsTranslating] = useState(false);
  const [translatingLang, setTranslatingLang] = useState<LessonPlanLanguage | null>(null);
  const [translationError, setTranslationError] = useState<{
    targetLang: LessonPlanLanguage;
    message: string;
  } | null>(null);

  const planCacheByLangRef = useRef<
    Partial<Record<LessonPlanLanguage, { signature: string; plan: LessonPlan }>>
  >({});
  const activeContentLangRef = useRef<LessonPlanLanguage>(initialPlanLang);
  const abortRef = useRef<AbortController | null>(null);

  const ui = getLessonPlanUiStrings(langMode);

  const [orientation, setOrientation] = useState<'landscape' | 'portrait'>('portrait');
  const [showHeaderSettings, setShowHeaderSettings] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 640;
    }
    return true;
  });

  const [copiesInput, setCopiesInput] = useState<string>('1');
  const copyValidation = validateLessonCopyCount(copiesInput);
  const validCopies = copyValidation.valid ? copyValidation.value : 0;
  const copyErrorMessage = !copyValidation.valid
    ? copyValidation.error === 'range'
      ? ui.copyValidationRange
      : ui.copyValidationWholeNumber
    : null;

  const [customTeacherName, setCustomTeacherName] = useState<string>(() => {
    return plan?.teacherName || localStorage.getItem(PREF_TEACHER_KEY) || '';
  });

  const [customSchoolName, setCustomSchoolName] = useState<string>(() => {
    return plan?.schoolName || localStorage.getItem(PREF_SCHOOL_KEY) || 'GS GITUMBA';
  });

  const [teacherSaved, setTeacherSaved] = useState(false);
  const [schoolSaved, setSchoolSaved] = useState(false);

  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingWord, setIsExportingWord] = useState(false);
  const [isPreparingPrint, setIsPreparingPrint] = useState(false);
  const [exportProgress, setExportProgress] = useState<{ format: string; current: number; total: number } | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const previewScrollRef = useRef<HTMLDivElement>(null);
  const isBusyExport = isExportingPdf || isExportingWord || isPreparingPrint;

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    const nextLang: LessonPlanLanguage =
      plan?.language === 'rw' || plan?.language === 'fr' || plan?.language === 'sw'
        ? plan.language
        : 'en';
    abortRef.current?.abort();
    const normalized: LessonPlan = normalizeLessonPlanStages({ ...plan, language: nextLang });
    setActivePlan(normalized);
    setCustomTeacherName(
      plan?.teacherName?.trim()
        ? plan.teacherName
        : localStorage.getItem(PREF_TEACHER_KEY) || ''
    );
    setCustomSchoolName(
      plan?.schoolName?.trim()
        ? plan.schoolName
        : localStorage.getItem(PREF_SCHOOL_KEY) || 'GS GITUMBA'
    );
    setLangMode(nextLang);
    activeContentLangRef.current = nextLang;
    planCacheByLangRef.current = {
      [nextLang]: { signature: computePlanContentSignature(normalized), plan: normalized }
    };
    setTranslationError(null);
    setIsTranslating(false);
    setTranslatingLang(null);
    if (previewScrollRef.current) {
      previewScrollRef.current.scrollTop = 0;
    }
  }, [plan]);

  useEffect(() => {
    const unsubscribeCbc = subscribeToCbcLibrary((nextLib) => setCbcLibrary(nextLib));
    const unsubscribeTpl = subscribeToLessonPlanTemplate((nextTpl) => setLoadedTemplate(nextTpl));
    void loadCbcCompetencesLibrary().then((res) => setCbcLibrary(res.library));
    if (!templateOverride) {
      void loadLessonPlanTemplate().then((res) => setLoadedTemplate(res.template));
    }
    return () => {
      unsubscribeCbc();
      unsubscribeTpl();
      abortRef.current?.abort();
    };
  }, [templateOverride]);

  if (!plan) return null;

  const handleLangModeChange = async (nextMode: ExportLangMode) => {
    abortRef.current?.abort();
    setTranslationError(null);

    if (nextMode === 'bi') {
      setIsTranslating(false);
      setTranslatingLang(null);
      setLangMode('bi');
      return;
    }

    const currentLang = activeContentLangRef.current;
    if (nextMode === currentLang) {
      setIsTranslating(false);
      setTranslatingLang(null);
      setLangMode(nextMode);
      return;
    }

    const currentSig = computePlanContentSignature(activePlan);
    planCacheByLangRef.current[currentLang] = {
      signature: currentSig,
      plan: activePlan
    };

    const cached = planCacheByLangRef.current[nextMode];
    if (cached) {
      setActivePlan(cached.plan);
      activeContentLangRef.current = nextMode;
      setLangMode(nextMode);
      setStatusFeedback({
        type: 'success',
        message: getLessonPlanUiStrings(nextMode).translationCached.replace(
          '{lang}',
          getLanguageOptionLabel(nextMode)
        )
      });
      setTimeout(() => setStatusFeedback(null), 3000);
      return;
    }

    if (!hasTranslatableLessonContent(activePlan)) {
      const updated: LessonPlan = {
        ...activePlan,
        language: nextMode,
        term: activePlan.term ? localizeTermLabel(activePlan.term, nextMode) : activePlan.term
      };
      setActivePlan(updated);
      activeContentLangRef.current = nextMode;
      setLangMode(nextMode);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsTranslating(true);
    setTranslatingLang(nextMode);
    setStatusFeedback(null);

    try {
      const result = await translateLessonPlan(activePlan, nextMode, currentLang, controller.signal);
      if (controller.signal.aborted) return;

      planCacheByLangRef.current[nextMode] = {
        signature: computePlanContentSignature(result.plan),
        plan: result.plan
      };
      setActivePlan(result.plan);
      activeContentLangRef.current = nextMode;
      setLangMode(nextMode);
      setStatusFeedback({
        type: 'success',
        message: getLessonPlanUiStrings(nextMode).documentTranslated.replace(
          '{lang}',
          getLanguageOptionLabel(nextMode)
        )
      });
      setTimeout(() => setStatusFeedback(null), 3500);
    } catch (err) {
      if (controller.signal.aborted) return;
      const errMsg =
        err instanceof Error && err.message
          ? err.message
          : getLessonPlanUiStrings(currentLang).documentTranslationFailed.replace(
              '{lang}',
              getLanguageOptionLabel(nextMode)
            );
      setLangMode(currentLang);
      setTranslationError({ targetLang: nextMode, message: errMsg });
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      if (!controller.signal.aborted) {
        setIsTranslating(false);
        setTranslatingLang(null);
      }
    }
  };

  const handleTeacherNameChange = (name: string) => {
    setCustomTeacherName(name);
    setActivePlan((prev) => ({ ...prev, teacherName: name }));
    try {
      localStorage.setItem(PREF_TEACHER_KEY, name);
      setTeacherSaved(true);
      setTimeout(() => setTeacherSaved(false), 2000);
    } catch {
      // storage unavailable
    }
  };

  const handleSchoolNameChange = (school: string) => {
    setCustomSchoolName(school);
    setActivePlan((prev) => ({ ...prev, schoolName: school }));
    try {
      localStorage.setItem(PREF_SCHOOL_KEY, school);
      setSchoolSaved(true);
      setTimeout(() => setSchoolSaved(false), 2000);
    } catch {
      // storage unavailable
    }
  };

  const getCleanDocumentTitle = (copies: number) => {
    const teacherClean = (customTeacherName || activePlan.teacherName || '').replace(/[^a-zA-Z0-9_-]/g, '_');
    const subjectClean = (activePlan.subject || 'Lesson_Plan').replace(/[^a-zA-Z0-9_-]/g, '_');
    const classClean = (activePlan.classGrade || '').replace(/[^a-zA-Z0-9_-]/g, '_');
    const titleClean = (activePlan.lessonTitle || '').substring(0, 25).replace(/[^a-zA-Z0-9_-]/g, '_');
    const langSuffix = langMode.toUpperCase();
    const copySuffix = copies > 1 ? `_x${copies}` : '';
    return `Rwanda_CBC_${classClean ? classClean + '_' : ''}${subjectClean}${titleClean ? '_' + titleClean : ''}${teacherClean ? '_' + teacherClean : ''}_${langSuffix}${copySuffix}`;
  };

  const ensureValidCopies = (): number | null => {
    const check = validateLessonCopyCount(copiesInput);
    if (!check.valid) {
      setStatusFeedback({
        type: 'error',
        message: check.error === 'range' ? ui.copyValidationRange : ui.copyValidationWholeNumber
      });
      return null;
    }
    return check.value;
  };

  const handleDownloadPdf = async () => {
    if (isBusyExport || isTranslating) return;
    const copies = ensureValidCopies();
    if (!copies) return;

    setIsExportingPdf(true);
    setExportProgress({ format: 'PDF', current: 0, total: copies });
    setStatusFeedback(null);
    let captureHost: HTMLDivElement | null = null;
    try {
      const docTitle = getCleanDocumentTitle(copies);
      const portal = document.getElementById('rwanda-cbc-print-portal');
      const sourceDoc = portal?.querySelector('.rwanda-cbc-document') as HTMLElement | null;

      if (!sourceDoc) {
        throw new Error('Lesson plan document could not be located for PDF generation.');
      }

      captureHost = document.createElement('div');
      captureHost.setAttribute('aria-hidden', 'true');
      captureHost.style.position = 'fixed';
      captureHost.style.left = '-10000px';
      captureHost.style.top = '0';
      captureHost.style.width = orientation === 'landscape' ? '1122px' : '794px';
      captureHost.style.backgroundColor = '#ffffff';
      captureHost.style.color = '#000000';
      captureHost.style.zIndex = '-1';
      captureHost.style.pointerEvents = 'none';
      const clone = sourceDoc.cloneNode(true) as HTMLElement;
      clone.id = 'pdf-capture-lesson-plan';
      clone.style.display = 'block';
      clone.style.visibility = 'visible';
      clone.style.padding = '0px';
      clone.style.margin = '0px';
      captureHost.appendChild(clone);
      document.body.appendChild(captureHost);

      await exportLessonPlanToPdf(clone, docTitle, orientation, {
        copies,
        copyHeaderTemplate: ui.copyHeaderLabel,
        onProgress: (current, total) => setExportProgress({ format: 'PDF', current, total })
      });

      setStatusFeedback({
        type: 'success',
        message:
          copies > 1
            ? ui.multiCopyPdfSuccess.replace('{count}', String(copies))
            : ui.pdfSuccess
      });
      setTimeout(() => setStatusFeedback(null), 4000);
    } catch (err: any) {
      console.error('PDF export error:', err);
      setStatusFeedback({
        type: 'error',
        message: err?.message || 'Could not export PDF. You can also click "Print" and select "Save as PDF".'
      });
    } finally {
      if (captureHost && captureHost.parentNode) {
        captureHost.parentNode.removeChild(captureHost);
      }
      setExportProgress(null);
      setIsExportingPdf(false);
    }
  };

  const handleDownloadWord = async () => {
    if (isBusyExport || isTranslating) return;
    const copies = ensureValidCopies();
    if (!copies) return;

    setIsExportingWord(true);
    setExportProgress({ format: 'Word (.docx)', current: 0, total: copies });
    setStatusFeedback(null);
    try {
      const docTitle = getCleanDocumentTitle(copies);
      await exportLessonPlanToWord(
        activePlan,
        customTeacherName,
        customSchoolName,
        langMode as ExportLangMode,
        docTitle,
        {
          copies,
          copyHeaderTemplate: ui.copyHeaderLabel,
          cbcLibrary,
          template: activeTemplate,
          onProgress: (current, total) => setExportProgress({ format: 'Word (.docx)', current, total })
        }
      );
      setStatusFeedback({
        type: 'success',
        message:
          copies > 1
            ? ui.multiCopyWordSuccess.replace('{count}', String(copies))
            : ui.wordSuccess
      });
      setTimeout(() => setStatusFeedback(null), 4500);
    } catch (err: any) {
      console.error('Word export error:', err);
      setStatusFeedback({
        type: 'error',
        message: err?.message || 'Could not export Word document. Please try again.'
      });
    } finally {
      setExportProgress(null);
      setIsExportingWord(false);
    }
  };

  const handlePrint = async () => {
    if (isBusyExport || isTranslating) return;
    const copies = ensureValidCopies();
    if (!copies) return;

    const portalElement = document.getElementById('rwanda-cbc-print-portal');
    const sourceElement = portalElement || previewScrollRef.current;

    if (!sourceElement) {
      window.print();
      return;
    }

    setIsPreparingPrint(true);
    setExportProgress({ format: 'Print', current: 0, total: copies });
    setStatusFeedback(null);

    try {
      const docTitle = getCleanDocumentTitle(copies);
      const htmlLang = langMode === 'bi' ? 'rw' : langMode;
      const fullHtml = await buildMultiCopyPrintHtml({
        elementHtml: sourceElement.innerHTML,
        title: docTitle,
        orientation,
        htmlLang,
        copies,
        copyHeaderTemplate: ui.copyHeaderLabel,
        onProgress: (current, total) => setExportProgress({ format: 'Print', current, total })
      });

      const oldFrame = document.getElementById('rwanda-cbc-print-frame');
      if (oldFrame && oldFrame.parentNode) {
        oldFrame.parentNode.removeChild(oldFrame);
      }

      const iframe = document.createElement('iframe');
      iframe.id = 'rwanda-cbc-print-frame';
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.style.zIndex = '-9999';
      iframe.setAttribute('aria-hidden', 'true');
      document.body.appendChild(iframe);

      const frameDoc = iframe.contentWindow?.document;
      if (!frameDoc) {
        throw new Error('Print frame document unavailable');
      }

      frameDoc.open();
      frameDoc.write(fullHtml);
      frameDoc.close();

      if (copies > 1) {
        setStatusFeedback({
          type: 'success',
          message: ui.printStartedSuccess.replace('{count}', String(copies))
        });
        setTimeout(() => setStatusFeedback(null), 4000);
      }

      const printDelay = copies >= 100 ? 600 : 350;
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          window.print();
        } finally {
          setTimeout(() => {
            if (iframe.parentNode) {
              iframe.parentNode.removeChild(iframe);
            }
          }, 3000);
        }
      }, printDelay);
    } catch (err: any) {
      setStatusFeedback({
        type: 'error',
        message: err?.message || 'Could not prepare print document. Please try again.'
      });
    } finally {
      setExportProgress(null);
      setIsPreparingPrint(false);
    }
  };

  const presetSelectedValue = COPY_PRESET_OPTIONS.includes(validCopies) ? String(validCopies) : 'custom';
  const copiesBadge = copyValidation.valid ? `×${validCopies}` : '—';
  const copyNoun = validCopies === 1 ? ui.copySingularWord : ui.copyPluralWord;

  return (
    <>
      {createPortal(
        <div id="rwanda-cbc-print-portal">
          <LessonPlanDocument
            plan={activePlan}
            langMode={langMode}
            schoolName={customSchoolName}
            teacherName={customTeacherName}
            id="print-portal-document"
            previewResponsive={false}
            cbcLibrary={cbcLibrary}
            template={activeTemplate}
          />
        </div>,
        document.body
      )}

      <style>{`
        @media print {
          @page {
            size: A4 ${orientation};
            margin: 4mm 6mm 4mm 6mm;
          }
        }
      `}</style>

      {createPortal(
        <div
          data-testid="lesson-preview-modal-backdrop"
          className="fixed inset-0 z-[9999] bg-slate-950/85 backdrop-blur-xs flex items-stretch sm:items-center justify-center p-0 sm:p-3 md:p-5 no-print"
          role="dialog"
          aria-modal="true"
          aria-label={ui.exportModalTitle}
        >
          <div className="w-full max-w-[1180px] h-[100dvh] sm:h-[95dvh] bg-white sm:rounded-2xl shadow-2xl border-0 sm:border border-slate-700/40 flex flex-col overflow-hidden">
            <div className="no-print bg-slate-900 text-white px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 shrink-0">
              <div className="flex items-center space-x-2 min-w-0">
                <FileText className="w-5 h-5 text-teal-400 shrink-0" />
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-sm font-bold text-white leading-tight truncate">
                    {ui.exportModalTitle}
                  </h2>
                  <p className="text-[10px] text-slate-400 hidden sm:block truncate">
                    {ui.previewScrollHint}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <div className="flex items-center bg-slate-800 rounded-lg p-0.5 border border-slate-700 text-xs">
                  <button
                    type="button"
                    onClick={() => setOrientation('portrait')}
                    disabled={isBusyExport}
                    className={`flex items-center space-x-1 px-2 py-1 rounded-md font-bold transition-colors cursor-pointer text-[11px] sm:text-xs disabled:opacity-60 ${
                      orientation === 'portrait'
                        ? 'bg-teal-700 text-white shadow-xs'
                        : 'text-slate-400 hover:text-white'
                    }`}
                    title={ui.portraitLabel}
                  >
                    <Layout className="w-3.5 h-3.5" />
                    <span>{ui.portraitLabel}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrientation('landscape')}
                    disabled={isBusyExport}
                    className={`flex items-center space-x-1 px-2 py-1 rounded-md font-medium transition-colors cursor-pointer text-[11px] sm:text-xs disabled:opacity-60 ${
                      orientation === 'landscape'
                        ? 'bg-teal-700 text-white shadow-xs'
                        : 'text-slate-400 hover:text-white'
                    }`}
                    title={ui.landscapeLabel}
                  >
                    <Layout className="w-3.5 h-3.5 rotate-90" />
                    <span>{ui.landscapeLabel}</span>
                  </button>
                </div>

                <div
                  className="flex items-center bg-slate-800 rounded-lg p-0.5 border border-slate-700 text-xs"
                  data-testid="export-lang-toggle"
                >
                  <button
                    type="button"
                    onClick={() => void handleLangModeChange('en')}
                    disabled={isTranslating || isBusyExport}
                    className={`px-2 py-1 rounded-md font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                      langMode === 'en' ? 'bg-teal-700 text-white shadow-xs' : 'text-slate-300 hover:text-white'
                    }`}
                    title="English"
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleLangModeChange('rw')}
                    disabled={isTranslating || isBusyExport}
                    className={`px-2 py-1 rounded-md font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                      langMode === 'rw' ? 'bg-teal-700 text-white shadow-xs' : 'text-slate-300 hover:text-white'
                    }`}
                    title="Kinyarwanda (Ikinyarwanda)"
                  >
                    RW
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleLangModeChange('fr')}
                    disabled={isTranslating || isBusyExport}
                    className={`px-2 py-1 rounded-md font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                      langMode === 'fr' ? 'bg-teal-700 text-white shadow-xs' : 'text-slate-300 hover:text-white'
                    }`}
                    title="French (Français)"
                  >
                    FR
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleLangModeChange('sw')}
                    disabled={isTranslating || isBusyExport}
                    className={`px-2 py-1 rounded-md font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                      langMode === 'sw' ? 'bg-teal-700 text-white shadow-xs' : 'text-slate-300 hover:text-white'
                    }`}
                    title="Kiswahili"
                  >
                    SW
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleLangModeChange('bi')}
                    disabled={isTranslating || isBusyExport}
                    className={`px-2 py-1 rounded-md font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                      langMode === 'bi' ? 'bg-teal-700 text-white shadow-xs' : 'text-slate-300 hover:text-white'
                    }`}
                    title="Bilingual Kinyarwanda / English"
                  >
                    {ui.bilingualLabel}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowHeaderSettings((v) => !v)}
                  className="flex items-center space-x-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-semibold cursor-pointer transition-colors"
                  title={ui.headerDetailsToggle}
                >
                  <User className="w-3.5 h-3.5 text-teal-400" />
                  <span className="hidden md:inline">{ui.headerDetailsToggle}</span>
                  <span>{showHeaderSettings ? ui.hideDetailsLabel : ui.editDetailsLabel}</span>
                  {showHeaderSettings ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer transition-colors"
                  title={ui.closeLabel}
                  aria-label={ui.closeLabel}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {isTranslating && translatingLang && (
              <div
                data-testid="export-translation-loading"
                className="px-4 py-2 text-xs flex items-center space-x-2 shrink-0 bg-teal-50 text-teal-900 border-b border-teal-200"
              >
                <Loader2 className="w-4 h-4 animate-spin text-teal-700 shrink-0" />
                <span className="font-semibold">
                  {ui.translatingDocument.replace('{lang}', getLanguageOptionLabel(translatingLang))}
                </span>
              </div>
            )}

            {translationError && !isTranslating && (
              <div
                data-testid="export-translation-error"
                className="px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2 shrink-0 bg-rose-50 text-rose-900 border-b border-rose-200"
              >
                <div className="flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span className="font-semibold">{translationError.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleLangModeChange(translationError.targetLang)}
                  className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{ui.retryTranslation}</span>
                </button>
              </div>
            )}

            {exportProgress && (
              <div
                data-testid="export-progress-banner"
                className="px-4 py-2 text-xs shrink-0 bg-sky-50 text-sky-900 border-b border-sky-200 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center space-x-2 font-semibold">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-700 shrink-0" />
                    <span>
                      {exportProgress.format === 'Print'
                        ? ui.preparingPrintCopies.replace('{count}', String(exportProgress.total))
                        : ui.generatingCopyProgress
                            .replace('{format}', exportProgress.format)
                            .replace('{current}', String(exportProgress.current))
                            .replace('{total}', String(exportProgress.total))}
                    </span>
                  </span>
                  <span className="font-bold text-sky-800">
                    {exportProgress.total > 0
                      ? `${Math.round((exportProgress.current / exportProgress.total) * 100)}%`
                      : '0%'}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-sky-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-sky-600 transition-all duration-150"
                    style={{
                      width: `${
                        exportProgress.total > 0
                          ? Math.min(100, Math.round((exportProgress.current / exportProgress.total) * 100))
                          : 0
                      }%`
                    }}
                  />
                </div>
              </div>
            )}

            {statusFeedback && !isTranslating && !exportProgress && (
              <div
                className={`px-4 py-2 text-xs flex items-center space-x-2 shrink-0 ${
                  statusFeedback.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border-b border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border-b border-rose-200'
                }`}
              >
                {statusFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span className="font-semibold">{statusFeedback.message}</span>
              </div>
            )}

            {showHeaderSettings && (
              <div className="no-print bg-slate-50 border-b border-slate-200 px-3 sm:px-5 py-2 shrink-0">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-4 max-w-4xl">
                  <div>
                    <div className="flex items-center justify-between mb-0.5">
                      <label className="text-[11px] font-bold text-slate-800 flex items-center space-x-1.5">
                        <User className="w-3.5 h-3.5 text-teal-700" />
                        <span>{ui.teacherNameAboveTable}</span>
                      </label>
                      {teacherSaved && (
                        <span className="text-[10px] text-emerald-600 font-bold flex items-center space-x-0.5 animate-pulse">
                          <Check className="w-3 h-3" />
                          <span>{ui.savedBadge}</span>
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      value={customTeacherName}
                      onChange={(e) => handleTeacherNameChange(e.target.value)}
                      placeholder={ui.teacherNamePlaceholder}
                      className="w-full px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600 text-slate-900 shadow-2xs"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-0.5">
                      <label className="text-[11px] font-bold text-slate-800 flex items-center space-x-1.5">
                        <SchoolIcon className="w-3.5 h-3.5 text-teal-700" />
                        <span>{ui.schoolNameTopLeft}</span>
                      </label>
                      {schoolSaved && (
                        <span className="text-[10px] text-emerald-600 font-bold flex items-center space-x-0.5 animate-pulse">
                          <Check className="w-3 h-3" />
                          <span>{ui.savedBadge}</span>
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      value={customSchoolName}
                      onChange={(e) => handleSchoolNameChange(e.target.value)}
                      placeholder={ui.schoolNamePlaceholder}
                      className="w-full px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600 text-slate-900 shadow-2xs"
                    />
                  </div>
                </div>
              </div>
            )}

            <div
              ref={previewScrollRef}
              data-testid="lesson-full-preview-scroll"
              className="flex-1 min-h-0 overflow-y-auto overflow-x-auto bg-slate-200/90 px-2.5 sm:px-6 py-4 sm:py-6"
            >
              <div
                className={`mx-auto mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 ${
                  orientation === 'landscape' ? 'max-w-[297mm]' : 'max-w-[210mm]'
                }`}
              >
                <span className="inline-flex items-center space-x-1.5 font-semibold text-slate-700">
                  <span className="w-2 h-2 rounded-full bg-emerald-600" />
                  <span>{ui.fullPreviewBadge}</span>
                  {copyValidation.valid && validCopies > 1 && (
                    <span className="px-1.5 py-0.5 rounded bg-teal-700 text-white text-[10px] font-bold">
                      {ui.copyHeaderLabel.replace('{current}', '1').replace('{total}', String(validCopies))}
                    </span>
                  )}
                </span>
                <span className="font-medium text-slate-600">
                  A4 {orientation === 'landscape' ? ui.landscapeLabel : ui.portraitLabel} • {langMode.toUpperCase()} •{' '}
                  {ui.teachingStagesCount}
                </span>
              </div>

              <div
                data-testid="lesson-full-preview-paper"
                className={`mx-auto bg-white shadow-xl border border-slate-300 rounded-xs w-full mb-4 ${
                  orientation === 'landscape' ? 'max-w-[297mm]' : 'max-w-[210mm]'
                }`}
              >
                {copyValidation.valid && validCopies > 1 && (
                  <div className="px-4 sm:px-6 md:px-8 pt-3 text-[11px] font-bold text-teal-800 border-b border-slate-200 pb-1.5 bg-teal-50/40">
                    {ui.copyHeaderLabel.replace('{current}', '1').replace('{total}', String(validCopies))}
                  </div>
                )}
                <LessonPlanDocument
                  plan={activePlan}
                  langMode={langMode}
                  schoolName={customSchoolName}
                  teacherName={customTeacherName}
                  id="onscreen-preview-lesson-plan"
                  previewResponsive={true}
                  cbcLibrary={cbcLibrary}
                  template={activeTemplate}
                />
              </div>

              <p className="text-center text-[11px] text-slate-500 pb-2">
                {ui.previewScrollHint}
              </p>
            </div>

            <div className="no-print bg-white border-t border-slate-200 px-3 sm:px-5 py-2.5 shrink-0 space-y-2 shadow-[0_-4px_12px_-4px_rgba(15,23,42,0.08)]">
              {copyErrorMessage && (
                <div
                  data-testid="copy-count-error"
                  className="flex items-center space-x-1.5 text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{copyErrorMessage}</span>
                </div>
              )}

              {copyValidation.valid && validCopies >= 25 && (
                <div
                  data-testid="copy-count-warning"
                  className="flex items-center space-x-1.5 text-[11px] font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5"
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>
                    {validCopies >= 50
                      ? ui.veryLargePdfWarning.replace('{count}', String(validCopies))
                      : ui.largeCopyWarning.replace('{count}', String(validCopies))}
                  </span>
                </div>
              )}

              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
                <div
                  className="flex flex-wrap items-center gap-2"
                  data-testid="lesson-copies-control"
                >
                  <label
                    htmlFor="lesson-copies-input"
                    className="inline-flex items-center space-x-1.5 text-xs font-bold text-slate-800 shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5 text-teal-700" />
                    <span>{ui.numberOfCopiesLabel}</span>
                  </label>

                  <div
                    className={`inline-flex items-center rounded-lg border bg-white overflow-hidden shadow-2xs ${
                      copyErrorMessage
                        ? 'border-rose-500 ring-1 ring-rose-400'
                        : 'border-slate-300 focus-within:border-teal-600 focus-within:ring-2 focus-within:ring-teal-600/20'
                    }`}
                  >
                    <span className="px-2 py-1 bg-slate-100 border-r border-slate-300 text-xs font-extrabold text-teal-800 select-none">
                      ×
                    </span>
                    <input
                      id="lesson-copies-input"
                      data-testid="lesson-copies-input"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      aria-invalid={Boolean(copyErrorMessage)}
                      value={copiesInput}
                      disabled={isBusyExport}
                      onChange={(e) => {
                        setCopiesInput(e.target.value);
                        setStatusFeedback(null);
                      }}
                      className="w-16 px-2 py-1 text-xs font-bold text-slate-900 text-center focus:outline-none disabled:opacity-60"
                      placeholder="1"
                    />
                  </div>

                  <select
                    aria-label={ui.presetCopiesLabel}
                    data-testid="lesson-copies-preset"
                    value={presetSelectedValue}
                    disabled={isBusyExport}
                    onChange={(e) => {
                      if (e.target.value !== 'custom') {
                        setCopiesInput(e.target.value);
                        setStatusFeedback(null);
                      }
                    }}
                    className="px-2 py-1 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:opacity-60 cursor-pointer"
                  >
                    {COPY_PRESET_OPTIONS.map((num) => (
                      <option key={num} value={String(num)}>
                        ×{num}
                      </option>
                    ))}
                    {presetSelectedValue === 'custom' && (
                      <option value="custom">
                        {copyValidation.valid ? `×${validCopies}` : '—'}
                      </option>
                    )}
                  </select>

                  <span
                    data-testid="lesson-copies-badge"
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                      copyValidation.valid
                        ? 'bg-teal-50 text-teal-900 border-teal-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}
                  >
                    {copiesBadge}
                    {copyValidation.valid ? ` (${validCopies} ${copyNoun})` : ''}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    data-testid="export-pdf-button"
                    onClick={() => void handleDownloadPdf()}
                    disabled={isBusyExport || isTranslating || !copyValidation.valid}
                    className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold transition-all shadow-xs cursor-pointer active:scale-98 text-xs disabled:opacity-50 disabled:cursor-not-allowed"
                    title={ui.downloadPdfBtn}
                  >
                    {isExportingPdf ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileDown className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isExportingPdf
                        ? ui.generatingPdf
                        : `${ui.downloadPdfBtn}${validCopies > 1 ? ` (×${validCopies})` : ''}`}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="export-word-button"
                    onClick={() => void handleDownloadWord()}
                    disabled={isBusyExport || isTranslating || !copyValidation.valid}
                    className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold transition-all shadow-xs cursor-pointer active:scale-98 text-xs disabled:opacity-50 disabled:cursor-not-allowed"
                    title={ui.downloadWordBtn}
                  >
                    {isExportingWord ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileText className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isExportingWord
                        ? ui.generatingWord
                        : `${ui.downloadWordBtn}${validCopies > 1 ? ` (×${validCopies})` : ''}`}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="export-print-button"
                    onClick={() => void handlePrint()}
                    disabled={isBusyExport || isTranslating || !copyValidation.valid}
                    className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white font-bold transition-all shadow-xs cursor-pointer active:scale-98 text-xs disabled:opacity-50 disabled:cursor-not-allowed"
                    title={ui.printBtn}
                  >
                    {isPreparingPrint ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Printer className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {`${ui.printBtn}${validCopies > 1 ? ` (×${validCopies})` : ''}`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors font-medium cursor-pointer text-xs"
                  >
                    {ui.closeLabel}
                  </button>
                </div>
              </div>

              <div className="hidden sm:flex items-center justify-between text-[10px] text-slate-500">
                <span>
                  {ui.numberOfCopiesLabel}: {MIN_LESSON_COPIES}–{MAX_LESSON_COPIES} ({ui.autoSavedAcrossExports})
                </span>
                <span>
                  {ui.formatPrefix}: A4 {orientation === 'landscape' ? ui.landscapeLabel : ui.portraitLabel}
                </span>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};
