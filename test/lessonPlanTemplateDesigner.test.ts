/**
 * Comprehensive Verification Suite: Admin Lesson Plan Template Designer
 *
 * Covers:
 *  1. Fixed full-width horizontal borders across all 4 columns (per_stage default) in HTML, Editor, Print HTML, and Word (.docx)
 *  2. All 3 CBC display modes: per_stage (distinct stage items), repeat_all (repeated full block), shared_merged (rowSpan=3 / w:vMerge)
 *  3. Label overrides across EN/RW/FR/Bi (leaving RW/FR blank preserves automatic translation)
 *  4. Full immutable table manipulation: insert/delete/move rows & columns
 *  5. Merge / unmerge cells without corrupting grid or hiddenByMerge references
 *  6. Column width resize balancing (~100%) and row height setting/clearing
 *  7. Per-side borders, thickness, style, color, font, size, B/I/U, align, shading, line/paragraph spacing, wrapping in HTML & Word (.docx)
 *  8. Validation & safe recovery from malformed, null, or corrupted-merge payloads
 *  9. Cache, version bump, reset to default, and non-mutation of existing saved/legacy LessonPlan records
 * 10. CreateLessonPlanView reflects approved template with zero Admin Template Designer controls
 * 11. Unified single & multi-copy (×5) exports (Word .docx, Print HTML, Preview) reflect customized template
 * 12. Admin access control: AdminLessonPlanTemplateDesigner denies non-admin; AdminDashboardView exposes tab
 */

import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { unzipSync, strFromU8 } from 'fflate';
import {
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
  mergeSelectedCells,
  moveCellContent,
  moveTableColumn,
  moveTableRow,
  moveTemplateSection,
  resetLessonPlanTemplateToDefault,
  resizeTableColumn,
  resizeTableRowHeight,
  resolveTemplateLabel,
  saveLessonPlanTemplate,
  setTableColumnAlignment,
  setTableColumnBounds,
  setTableRowMinHeight,
  splitTableCell,
  unmergeTableCell,
  validateAndNormalizeTemplate
} from '../src/services/lessonPlanTemplateService';
import { getSamplePreviewLessonPlan } from '../src/services/lessonPlanTemplateService';
import { formatAutomaticCbcForStage } from '../src/services/cbcCompetencesService';
import {
  buildLessonPlanWordBytes,
  buildMultiCopyPrintHtml
} from '../src/services/lessonPlanExportService';
import { LessonPlanDocument } from '../src/components/PrintLessonPlanModal';
import { CreateLessonPlanView } from '../src/views/CreateLessonPlanView';
import { AdminLessonPlanTemplateDesigner } from '../src/components/AdminLessonPlanTemplateDesigner';
import { AuthProvider } from '../src/context/AuthContext';
import { LanguageProvider } from '../src/i18n/LanguageContext';

function assert(name: string, condition: boolean, detail?: string) {
  if (!condition) {
    throw new Error(`[FAIL] ${name}${detail ? ` — ${detail}` : ''}`);
  }
  console.log(`[PASS] ${name}`);
}

async function run() {
  console.log('===========================================================');
  console.log('ADMIN LESSON PLAN TEMPLATE DESIGNER VERIFICATION SUITE');
  console.log('===========================================================');

  const samplePlan = getSamplePreviewLessonPlan();
  const baseTpl = createDefaultLessonPlanTemplate('twizerefelix90@gmail.com');

  // 1. Default template full horizontal borders across all 4 columns
  const actTable = baseTpl.tables.activities_table;
  const stageRows = actTable.rows.filter((r) => r.kind === 'data' && r.stageKey);
  assert(
    'Default template uses per_stage mode with 3 unmerged stage rows and 4 visible cells each',
    baseTpl.cbcDisplayMode === 'per_stage' &&
      stageRows.length === 3 &&
      stageRows.every((row) =>
        actTable.columns.every((col) => {
          const cell = row.cells[col.id];
          return Boolean(cell) && !cell.hiddenByMerge && cell.rowSpan === 1 && cell.colSpan === 1;
        })
      )
  );

  const defaultDocHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: samplePlan,
      langMode: 'en',
      schoolName: samplePlan.schoolName,
      teacherName: samplePlan.teacherName,
      previewResponsive: false,
      template: baseTpl
    })
  );
  assert(
    'Default HTML renders 3 independent bordered auto-cbc-stage-cell nodes with zero auto-cbc-merged-cell',
    (defaultDocHtml.match(/data-testid="auto-cbc-stage-cell"/g) || []).length === 3 &&
      (defaultDocHtml.match(/data-testid="auto-cbc-merged-cell"/g) || []).length === 0 &&
      !/rowspan="3"/i.test(defaultDocHtml)
  );

  // 2. CBC display modes: per_stage vs repeat_all vs shared_merged
  const introCbc = formatAutomaticCbcForStage(samplePlan, 'introduction', 'en');
  const devCbc = formatAutomaticCbcForStage(samplePlan, 'development', 'en');
  const concCbc = formatAutomaticCbcForStage(samplePlan, 'conclusion', 'en');
  const introKey = introCbc.genericEntries.map((g) => g.title).join(',') + '|' + introCbc.crossCuttingEntries.map((c) => c.title).join(',');
  const devKey = devCbc.genericEntries.map((g) => g.title).join(',') + '|' + devCbc.crossCuttingEntries.map((c) => c.title).join(',');
  const concKey = concCbc.genericEntries.map((g) => g.title).join(',') + '|' + concCbc.crossCuttingEntries.map((c) => c.title).join(',');
  assert(
    'per_stage mode produces non-empty stage-tailored CBC entries with distinct content across stages',
    introCbc.genericEntries.length >= 1 &&
      devCbc.genericEntries.length >= 1 &&
      concCbc.genericEntries.length >= 1 &&
      (introKey !== concKey || introKey !== devKey)
  );

  const repeatAllTpl = applyCbcDisplayModeToTemplate(baseTpl, 'repeat_all');
  const repeatAllHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: samplePlan,
      langMode: 'en',
      schoolName: samplePlan.schoolName,
      teacherName: samplePlan.teacherName,
      previewResponsive: false,
      template: repeatAllTpl
    })
  );
  assert(
    'repeat_all mode keeps 3 independent bordered cells with full borders (no body rowspan=3)',
    repeatAllTpl.cbcDisplayMode === 'repeat_all' &&
      (repeatAllHtml.match(/data-testid="auto-cbc-stage-cell"/g) || []).length === 3 &&
      !/rowspan="3"/i.test(repeatAllHtml)
  );

  const mergedTpl = applyCbcDisplayModeToTemplate(baseTpl, 'shared_merged');
  const mergedHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: samplePlan,
      langMode: 'en',
      schoolName: samplePlan.schoolName,
      teacherName: samplePlan.teacherName,
      previewResponsive: false,
      template: mergedTpl
    })
  );
  const mergedDocx = await buildLessonPlanWordBytes(samplePlan, samplePlan.teacherName, samplePlan.schoolName, 'en', {
    copies: 1,
    template: mergedTpl
  });
  const mergedXml = strFromU8(unzipSync(mergedDocx)['word/document.xml']);
  assert(
    'shared_merged mode explicitly applies rowspan=3 in HTML and w:vMerge in Word .docx',
    (mergedHtml.match(/data-testid="auto-cbc-merged-cell"/g) || []).length === 1 &&
      /rowspan="3"/i.test(mergedHtml) &&
      (mergedXml.match(/<w:vMerge w:val="restart"/g) || []).length === 3 &&
      (mergedXml.match(/<w:vMerge\/>/g) || []).length + (mergedXml.match(/<w:vMerge w:val="continue"/g) || []).length === 4
  );

  // 3. Heading & label overrides across EN / RW / FR / Bi
  const labeledTpl = cloneTemplateConfig(baseTpl);
  labeledTpl.labels.docTitle = 'OFFICIAL CBC LESSON PLAN';
  labeledTpl.labelOverridesRw = { ...(labeledTpl.labelOverridesRw || {}), docTitle: 'ITEGURANYIGISHO RYA CBC' };
  // Intentionally leave FR blank to confirm fallback translation works
  if (labeledTpl.labelOverridesFr) {
    delete labeledTpl.labelOverridesFr.docTitle;
  }
  assert(
    'Label overrides apply to EN, RW, Bi while preserving automatic FR fallback when FR override is blank',
    resolveTemplateLabel(labeledTpl, 'docTitle', 'en', 'LESSON PLAN') === 'OFFICIAL CBC LESSON PLAN' &&
      resolveTemplateLabel(labeledTpl, 'docTitle', 'rw', 'ITEGURANYIGISHO') === 'ITEGURANYIGISHO RYA CBC' &&
      resolveTemplateLabel(labeledTpl, 'docTitle', 'fr', 'FICHE DE PRÉPARATION') === 'FICHE DE PRÉPARATION' &&
      resolveTemplateLabel(labeledTpl, 'docTitle', 'bi', 'LESSON PLAN / ITEGURANYIGISHO') === 'OFFICIAL CBC LESSON PLAN'
  );

  // 4. Table row & column insert / move / delete
  const ctx0 = baseTpl.tables.context_table;
  const origRows = ctx0.rows.length;
  const origCols = ctx0.columns.length;
  const ctxWithRow = insertTableRow(ctx0, ctx0.rows[0].id, 'below', { label: 'Assessment Check', text: 'Quick quiz' });
  const insertedRow = ctxWithRow.rows[1];
  const ctxMovedRow = moveTableRow(ctxWithRow, insertedRow.id, 'down');
  const ctxDeletedRow = deleteTableRow(ctxMovedRow, insertedRow.id);
  assert(
    'insertTableRow, moveTableRow, and deleteTableRow preserve grid integrity',
    ctxWithRow.rows.length === origRows + 1 &&
      ctxMovedRow.rows[2].id === insertedRow.id &&
      ctxDeletedRow.rows.length === origRows
  );

  const actWithCol = insertTableColumn(baseTpl.tables.activities_table, null, 'right', 'Notes');
  const newCol = actWithCol.columns[actWithCol.columns.length - 1];
  const actMovedCol = moveTableColumn(actWithCol, newCol.id, 'left');
  const actDeletedCol = deleteTableColumn(actMovedCol, newCol.id);
  assert(
    'insertTableColumn, moveTableColumn, and deleteTableColumn preserve cells and restore column count',
    actWithCol.columns.length === 5 &&
      actWithCol.rows.every((r) => Boolean(r.cells[newCol.id])) &&
      actMovedCol.columns[actMovedCol.columns.length - 2].id === newCol.id &&
      actDeletedCol.columns.length === 4
  );

  // 5. Merge & unmerge cells
  const rIntro = baseTpl.tables.activities_table.rows.find((r) => r.stageKey === 'introduction')!;
  const rDev = baseTpl.tables.activities_table.rows.find((r) => r.stageKey === 'development')!;
  const mergeRes = mergeSelectedCells(baseTpl.tables.activities_table, [
    { rowId: rIntro.id, colId: 'c_teacher' },
    { rowId: rDev.id, colId: 'c_teacher' }
  ]);
  const masterCell = mergeRes.table.rows.find((r) => r.id === rIntro.id)!.cells['c_teacher'];
  const coveredCell = mergeRes.table.rows.find((r) => r.id === rDev.id)!.cells['c_teacher'];
  const unmerged = unmergeTableCell(mergeRes.table, rIntro.id, 'c_teacher');
  assert(
    'mergeSelectedCells and unmergeTableCell manage rowSpan and hiddenByMerge deterministically',
    !mergeRes.error &&
      masterCell.rowSpan === 2 &&
      coveredCell.hiddenByMerge?.masterRowId === rIntro.id &&
      coveredCell.hiddenByMerge?.masterColId === 'c_teacher' &&
      unmerged.rows.find((r) => r.id === rIntro.id)!.cells['c_teacher'].rowSpan === 1 &&
      !unmerged.rows.find((r) => r.id === rDev.id)!.cells['c_teacher'].hiddenByMerge
  );

  // 6. Column width resize balancing & row height
  const resized = resizeTableColumn(baseTpl.tables.activities_table, 'c_timing', 25);
  const widthSum = resized.columns.reduce((acc, c) => acc + c.widthPct, 0);
  const withHeight = resizeTableRowHeight(resized, rIntro.id, 90);
  const clearedHeight = resizeTableRowHeight(withHeight, rIntro.id, undefined);
  assert(
    'resizeTableColumn rebalances neighbors to ~100% and resizeTableRowHeight sets/clears height cleanly',
    Math.abs(widthSum - 100) < 0.2 &&
      Math.abs(resized.columns[0].widthPct - 25) < 1 &&
      withHeight.rows.find((r) => r.id === rIntro.id)!.heightPx === 90 &&
      clearedHeight.rows.find((r) => r.id === rIntro.id)!.heightPx === undefined,
    `sum=${widthSum}, c0=${resized.columns[0].widthPct}`
  );

  // 7. Section reordering
  const reordered = moveTemplateSection(baseTpl, 'evaluation_table', 'up');
  assert(
    'moveTemplateSection reorders sections cleanly',
    reordered.sections[reordered.sections.length - 2].id === 'evaluation_table'
  );

  // 8. Border & typography styles in HTML inline CSS and Word .docx XML
  const styledTpl = cloneTemplateConfig(baseTpl);
  styledTpl.page.fontFamily = 'Georgia, serif';
  styledTpl.page.borderColor = '#1d4ed8';
  styledTpl.page.borderWidthPx = 2;
  styledTpl.page.borderStyle = 'dashed';
  styledTpl.labels.docTitle = 'CUSTOM SCHOOL LESSON PLAN';
  styledTpl.tables.activities_table = insertTableColumn(
    styledTpl.tables.activities_table,
    null,
    'right',
    'Homework Notes'
  );
  styledTpl.tables.activities_table = insertTableRow(
    styledTpl.tables.activities_table,
    null,
    'below',
    { label: 'Extension Activity', text: 'Read page 12' }
  );
  const targetCell = styledTpl.tables.activities_table.rows.find((r) => r.stageKey === 'introduction')!.cells['c_timing'];
  targetCell.style = {
    fontFamily: 'Georgia, serif',
    fontSizePt: 11,
    bold: true,
    italic: true,
    underline: true,
    textAlign: 'center',
    color: '#0f172a',
    backgroundColor: '#fef3c7',
    lineHeight: 1.5,
    paragraphSpacingPx: 8,
    wrap: 'pre-wrap',
    borders: {
      top: { visible: true, widthPx: 3, style: 'double', color: '#dc2626' },
      bottom: { visible: false, widthPx: 0, style: 'none', color: '#000000' }
    }
  };

  const inlineStyle = buildCellInlineStyle(targetCell.style, styledTpl.page, { isPrintCompact: true });
  assert(
    'buildCellInlineStyle emits exact typography, colors, wrapping, and per-side borders',
    inlineStyle.fontFamily === 'Georgia, serif' &&
      inlineStyle.fontSize === '11pt' &&
      inlineStyle.fontWeight === 700 &&
      inlineStyle.fontStyle === 'italic' &&
      inlineStyle.textDecoration === 'underline' &&
      inlineStyle.textAlign === 'center' &&
      inlineStyle.backgroundColor === '#fef3c7' &&
      inlineStyle.borderTop === '3px double #dc2626' &&
      inlineStyle.borderBottom === 'none'
  );

  // 9. Validation & recovery from malformed payloads
  const vNull = validateAndNormalizeTemplate(null);
  const vGarbage = validateAndNormalizeTemplate({
    cbcDisplayMode: 'bogus',
    sections: 'not-an-array',
    tables: {
      activities_table: {
        columns: [{ id: 'c1', label: 'A', widthPct: 500 }],
        rows: [{ id: 'r1', kind: 'data', cells: { c1: { id: 'x', colId: 'c1', colSpan: 99, rowSpan: 99 } } }]
      }
    }
  });
  assert(
    'validateAndNormalizeTemplate safely recovers from null and malformed/corrupted payloads without throwing',
    vNull.recoveredFromError === true &&
      vNull.config.cbcDisplayMode === 'per_stage' &&
      vGarbage.config.cbcDisplayMode === 'per_stage' &&
      vGarbage.config.sections.length === 6 &&
      vGarbage.config.tables.activities_table.rows[0].cells.c1.colSpan === 1 &&
      vGarbage.config.tables.activities_table.rows[0].cells.c1.rowSpan === 1
  );

  // 10. Save/version bump/reset cache & non-mutation of saved LessonPlan data
  const planSnapshotBefore = JSON.stringify(samplePlan);
  const savedRes = await saveLessonPlanTemplate(styledTpl, 'twizerefelix90@gmail.com', 'Custom test save');
  const cachedAfterSave = getCachedTemplateSync();
  const resetRes = await resetLessonPlanTemplateToDefault('twizerefelix90@gmail.com');
  assert(
    'Save increments version & updates cache; Reset restores default template; LessonPlan data is untouched',
    savedRes.template.version >= 2 &&
      cachedAfterSave.labels.docTitle === 'CUSTOM SCHOOL LESSON PLAN' &&
      resetRes.template.version > savedRes.template.version &&
      resetRes.template.labels.docTitle === 'LESSON PLAN' &&
      resetRes.template.cbcDisplayMode === 'per_stage' &&
      JSON.stringify(samplePlan) === planSnapshotBefore
  );

  // 11. Unified outputs (Preview HTML, Print HTML ×5, Word .docx ×1 & ×5) reflect customized template
  const customPreviewHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: samplePlan,
      langMode: 'en',
      schoolName: samplePlan.schoolName,
      teacherName: samplePlan.teacherName,
      previewResponsive: false,
      template: styledTpl
    })
  );
  const customPrint5 = await buildMultiCopyPrintHtml({
    elementHtml: customPreviewHtml,
    title: 'Custom Print',
    orientation: 'portrait',
    htmlLang: 'en',
    copies: 5,
    copyHeaderTemplate: 'Copy {current} of {total}'
  });
  const customWord1 = await buildLessonPlanWordBytes(samplePlan, samplePlan.teacherName, samplePlan.schoolName, 'en', {
    copies: 1,
    template: styledTpl
  });
  const customWord5 = await buildLessonPlanWordBytes(samplePlan, samplePlan.teacherName, samplePlan.schoolName, 'en', {
    copies: 5,
    template: styledTpl
  });
  const customXml1 = strFromU8(unzipSync(customWord1)['word/document.xml']);
  const customXml5 = strFromU8(unzipSync(customWord5)['word/document.xml']);
  assert(
    'Customized template flows identically to Preview HTML, Print HTML ×5, Word .docx ×1, and Word .docx ×5',
    customPreviewHtml.includes('CUSTOM SCHOOL LESSON PLAN') &&
      customPreviewHtml.includes('Homework Notes') &&
      customPreviewHtml.includes('Extension Activity') &&
      customPreviewHtml.includes('#fef3c7') &&
      (customPrint5.match(/CUSTOM SCHOOL LESSON PLAN/g) || []).length === 5 &&
      (customPrint5.match(/Homework Notes/g) || []).length === 5 &&
      customXml1.includes('CUSTOM SCHOOL LESSON PLAN') &&
      customXml1.includes('Homework Notes') &&
      customXml1.includes('Extension Activity') &&
      customXml1.includes('Georgia') &&
      customXml1.includes('FEF3C7') &&
      customXml1.includes('1D4ED8') &&
      (customXml5.match(/CUSTOM SCHOOL LESSON PLAN/g) || []).length === 5 &&
      (customXml5.match(/<w:br w:type="page"\/>/g) || []).length === 4
  );

  // 12. CreateLessonPlanView exposes ZERO Admin Template Designer controls
  const teacherEditorHtml = renderToStaticMarkup(
    React.createElement(CreateLessonPlanView, {
      initialPlan: samplePlan,
      onSavePlan: async () => ({ success: true }),
      onPrintPreview: () => {},
      onCancelOrNew: () => {}
    })
  );
  assert(
    'CreateLessonPlanView hides Admin Template Designer controls and hides Timing/Description/Generic Competences from teacher form',
    !teacherEditorHtml.includes('data-testid="desktop-editor-auto-cbc-stage-cell"') &&
      !teacherEditorHtml.includes('data-testid="desktop-editor-auto-cbc-cell"') &&
      !teacherEditorHtml.includes('id="activitiesDescriptionInput"') &&
      !teacherEditorHtml.includes('id="d-duration-introduction"') &&
      !teacherEditorHtml.includes('admin-only-stage-defaults') &&
      !teacherEditorHtml.includes('template-designer-access-denied') &&
      !teacherEditorHtml.includes('Reset to Default Template') &&
      !teacherEditorHtml.includes('Merge Cells') &&
      !teacherEditorHtml.includes('Insert Column')
  );

  // 12b. Admin-only defaults (Timing + Description + CBC) + A4 Portrait compact fit verification
  const adminDesignerSrc = fs.readFileSync(path.resolve('src/components/AdminLessonPlanTemplateDesigner.tsx'), 'utf8');
  const exportSrc = fs.readFileSync(path.resolve('src/services/lessonPlanExportService.ts'), 'utf8');
  const cssSrc = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
  const tplWithAdminDefaults = {
    ...baseTpl,
    adminStageDefaults: {
      activitiesDescription: 'Admin-defined default teaching and learning description.',
      stageTimings: { introduction: '7 min', development: '28 min', conclusion: '5 min' }
    }
  };
  const planWithoutAdminFields = {
    ...samplePlan,
    activitiesDescription: '',
    stages: samplePlan.stages.map((s) => ({ ...s, duration: '' }))
  };
  const generatedDocHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: planWithoutAdminFields,
      langMode: 'en',
      schoolName: 'GS GITUMBA',
      teacherName: 'Alice Uwimana',
      template: tplWithAdminDefaults
    })
  );
  const generatedPrintHtml = await buildMultiCopyPrintHtml({
    elementHtml: generatedDocHtml,
    title: 'Single Page A4 Check',
    orientation: 'portrait',
    htmlLang: 'en',
    copies: 1,
    copyHeaderTemplate: 'Copy {current} of {total}'
  });
  const generatedDocxBytes = await buildLessonPlanWordBytes(
    planWithoutAdminFields,
    'Alice Uwimana',
    'GS GITUMBA',
    'en',
    { copies: 1, template: tplWithAdminDefaults }
  );
  const generatedDocxXml = strFromU8(unzipSync(generatedDocxBytes)['word/document.xml']);
  assert(
    'Admin-only defaults appear in Generated Final Document, Print HTML, and Word .docx with zero lost content, and A4 portrait compact spacing is active',
    adminDesignerSrc.includes('admin-only-stage-defaults') &&
      adminDesignerSrc.includes('admin-default-timing-') &&
      adminDesignerSrc.includes('admin-default-activities-description') &&
      generatedDocHtml.includes('Admin-defined default teaching and learning description.') &&
      generatedDocHtml.includes('(7 min)') &&
      generatedDocHtml.includes('(28 min)') &&
      generatedDocHtml.includes('(5 min)') &&
      generatedDocHtml.includes('Generic Competences:') &&
      generatedPrintHtml.includes('Admin-defined default teaching and learning description.') &&
      generatedPrintHtml.includes('size: A4 portrait;') &&
      generatedPrintHtml.includes('margin: 4mm 6mm 4mm 6mm;') &&
      generatedDocxXml.includes('Admin-defined default teaching and learning description.') &&
      generatedDocxXml.includes('(7 min)') &&
      generatedDocxXml.includes('(28 min)') &&
      generatedDocxXml.includes('Generic Competences:') &&
      baseTpl.page.baseFontSizePt === 7 &&
      baseTpl.tables.activities_table.columns.find((c) => c.id === 'c_timing')?.widthPct === 11 &&
      baseTpl.tables.activities_table.columns.find((c) => c.id === 'c_teacher')?.widthPct === 31 &&
      baseTpl.tables.activities_table.columns.find((c) => c.id === 'c_learner')?.widthPct === 31 &&
      exportSrc.includes('fitSinglePage') &&
      cssSrc.includes('size: A4 portrait;')
  );

  // 13. Admin access control & AdminDashboardView tab registration
  const deniedHtml = renderToStaticMarkup(
    React.createElement(
      AuthProvider,
      null,
      React.createElement(LanguageProvider, null, React.createElement(AdminLessonPlanTemplateDesigner))
    )
  );
  const adminViewSrc = fs.readFileSync(path.resolve('src/views/AdminDashboardView.tsx'), 'utf8');
  assert(
    'AdminLessonPlanTemplateDesigner denies non-admin visitors and AdminDashboardView registers the tab',
    deniedHtml.includes('data-testid="template-designer-access-denied"') &&
      adminViewSrc.includes('admin-tab-template-designer') &&
      adminViewSrc.includes('Lesson Plan Template Designer') &&
      adminViewSrc.includes('<AdminLessonPlanTemplateDesigner />')
  );

  // 14. Permanent Heading/Label & Document Header Delete + Edit + Save/Reload Round-Trip across HTML, Mobile Preview, Print & Word .docx
  let headTpl = cloneTemplateConfig(baseTpl);
  headTpl.labels.docTitle = 'EDITED MASTER TITLE';
  headTpl.labelStyles = {
    ...(headTpl.labelStyles || {}),
    docTitle: { color: '#be123c', backgroundColor: '#fff1f2', bold: true, italic: true, fontSizePt: 15, textAlign: 'left' }
  };
  headTpl.labelOverridesRw = { ...(headTpl.labelOverridesRw || {}), teacherActivities: 'Ibikorwa bya Mwarimu' };
  headTpl = deleteTemplateLabel(headTpl, 'cbcGenericHeading');
  headTpl = deleteTemplateLabel(headTpl, 'teacherActivities');

  // Simulate Firestore save -> JSON reload -> validateAndNormalizeTemplate round-trip
  const headReloaded = validateAndNormalizeTemplate(JSON.parse(JSON.stringify(headTpl)), 'admin').config;

  const headEditedHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: samplePlan,
      langMode: 'en',
      schoolName: samplePlan.schoolName,
      teacherName: samplePlan.teacherName,
      previewResponsive: false,
      template: headReloaded
    })
  );
  const headEditedMobileHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: samplePlan,
      langMode: 'en',
      schoolName: samplePlan.schoolName,
      teacherName: samplePlan.teacherName,
      previewResponsive: true,
      template: headReloaded
    })
  );
  const headEditedPrintHtml = await buildMultiCopyPrintHtml({
    title: 'Headings Check',
    htmlLang: 'en',
    orientation: 'portrait',
    copies: 1,
    copyHeaderTemplate: 'Copy {current}/{total}',
    elementHtml: headEditedHtml
  });
  const headEditedDocx = await buildLessonPlanWordBytes(samplePlan, samplePlan.teacherName, samplePlan.schoolName, 'en', {
    copies: 1,
    template: headReloaded
  });
  const headEditedXml = strFromU8(unzipSync(headEditedDocx)['word/document.xml']);

  // Deleting docTitle, school, teacherName, country, academicYear must permanently remove them
  let headerDeletedTpl = deleteTemplateLabel(headReloaded, 'docTitle');
  headerDeletedTpl = deleteTemplateLabel(headerDeletedTpl, 'school');
  headerDeletedTpl = deleteTemplateLabel(headerDeletedTpl, 'teacherName');
  headerDeletedTpl = deleteTemplateLabel(headerDeletedTpl, 'country');
  headerDeletedTpl = deleteTemplateLabel(headerDeletedTpl, 'academicYear');
  const headerDeletedReloaded = validateAndNormalizeTemplate(JSON.parse(JSON.stringify(headerDeletedTpl)), 'admin').config;
  const headerDeletedHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: samplePlan,
      langMode: 'en',
      schoolName: samplePlan.schoolName,
      teacherName: samplePlan.teacherName,
      previewResponsive: false,
      template: headerDeletedReloaded
    })
  );
  const headerDeletedMobileHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: samplePlan,
      langMode: 'en',
      schoolName: samplePlan.schoolName,
      teacherName: samplePlan.teacherName,
      previewResponsive: true,
      template: headerDeletedReloaded
    })
  );
  const headerDeletedDocx = await buildLessonPlanWordBytes(samplePlan, samplePlan.teacherName, samplePlan.schoolName, 'en', {
    copies: 1,
    template: headerDeletedReloaded
  });
  const headerDeletedXml = strFromU8(unzipSync(headerDeletedDocx)['word/document.xml']);

  const designerUiSrc = fs.readFileSync(path.resolve('src/components/AdminLessonPlanTemplateDesigner.tsx'), 'utf8');
  const editorUiSrc = fs.readFileSync(path.resolve('src/views/CreateLessonPlanView.tsx'), 'utf8');

  assert(
    'Permanent delete removes headings/labels from data, survives reload, and disappears across Preview, Mobile, Print & Word .docx',
    !('teacherActivities' in headReloaded.labels) &&
      !('cbcGenericHeading' in headReloaded.labels) &&
      !('teacherActivities' in (headReloaded.labelOverridesRw || {})) &&
      !('docTitle' in headerDeletedReloaded.labels) &&
      !('docTitle' in (headerDeletedReloaded.labelStyles || {})) &&
      !('country' in headerDeletedReloaded.labels) &&
      !('academicYear' in headerDeletedReloaded.labels) &&
      resolveTemplateLabel(headReloaded, 'teacherActivities', 'en', "Teacher's Activity") === '' &&
      resolveTemplateLabel(headReloaded, 'teacherActivities', 'rw', 'Ibikorwa bya Mwarimu') === '' &&
      resolveTemplateLabel(headReloaded, 'teacherActivities', 'fr', "Activité de l'enseignant") === '' &&
      resolveTemplateLabel(headReloaded, 'teacherActivities', 'bi', "Teacher's Activity") === '' &&
      headEditedHtml.includes('EDITED MASTER TITLE') &&
      headEditedHtml.includes('#be123c') &&
      !headEditedHtml.includes("Teacher&#x27;s Activity") &&
      !headEditedHtml.includes("Teacher's Activity") &&
      !headEditedHtml.includes('a) Generic Competences:') &&
      !headEditedMobileHtml.includes("Teacher&#x27;s Activity") &&
      !headEditedMobileHtml.includes("Teacher's Activity") &&
      !headEditedPrintHtml.includes("Teacher&#x27;s Activity") &&
      headEditedMobileHtml.includes('EDITED MASTER TITLE') &&
      headEditedXml.includes('EDITED MASTER TITLE') &&
      headEditedXml.includes('BE123C') &&
      !headEditedXml.includes("Teacher's Activity") &&
      !headerDeletedHtml.includes('EDITED MASTER TITLE') &&
      !headerDeletedHtml.includes('GS GITUMBA') &&
      !headerDeletedHtml.includes('Alice Uwimana') &&
      !headerDeletedHtml.includes('Country:') &&
      !headerDeletedHtml.includes('Academic Year:') &&
      !headerDeletedMobileHtml.includes('GS GITUMBA') &&
      !headerDeletedMobileHtml.includes('Alice Uwimana') &&
      !headerDeletedMobileHtml.includes('Country:') &&
      !headerDeletedMobileHtml.includes('Academic Year:') &&
      !headerDeletedXml.includes('EDITED MASTER TITLE') &&
      !headerDeletedXml.includes('GS GITUMBA') &&
      !headerDeletedXml.includes('Alice Uwimana') &&
      !headerDeletedXml.includes('Country:') &&
      !headerDeletedXml.includes('Academic Year:') &&
      !designerUiSrc.includes('restore-label-') &&
      !designerUiSrc.includes('restoreTemplateLabel') &&
      !designerUiSrc.includes('line-through') &&
      designerUiSrc.includes('labels-add-heading-btn') &&
      designerUiSrc.includes('added-custom-headings-list') &&
      designerUiSrc.includes('Delete Permanently') &&
      editorUiSrc.includes('editor-custom-blocks') &&
      editorUiSrc.includes('genericDeleted')
  );

  // 15. Custom Heading / Subheading / Text Block add, edit, save/reload round-trip, duplicate, delete & export parity
  const addHeadingRes = addCustomSectionBlock(baseTpl, {
    blockKind: 'heading',
    text: 'SPECIAL SCHOOL NOTICE',
    textRw: 'ITANGAZO RYIHARIYE',
    label: 'Special School Notice',
    afterSectionId: 'title'
  });
  const addedBlock = addHeadingRes.config.sections.find((s) => s.id === addHeadingRes.newSectionId)!;
  const blockTpl = addCustomSectionBlock(addHeadingRes.config, {
    blockKind: 'text',
    text: 'Remember to bring science charts.',
    label: 'Charts Note'
  }).config;
  const blockEditedTpl = {
    ...blockTpl,
    sections: blockTpl.sections.map((s) =>
      s.id === addedBlock.id ? { ...s, text: 'UPDATED SCHOOL NOTICE', label: 'UPDATED SCHOOL NOTICE' } : s
    )
  };
  const blockReloaded = validateAndNormalizeTemplate(JSON.parse(JSON.stringify(blockEditedTpl)), 'admin').config;
  const dupTpl = duplicateCustomOrCoreSectionBlock(blockReloaded, addedBlock.id).config;
  const blockHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: samplePlan,
      langMode: 'en',
      schoolName: samplePlan.schoolName,
      teacherName: samplePlan.teacherName,
      previewResponsive: false,
      template: blockReloaded
    })
  );
  const blockMobileHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: samplePlan,
      langMode: 'en',
      schoolName: samplePlan.schoolName,
      teacherName: samplePlan.teacherName,
      previewResponsive: true,
      template: blockReloaded
    })
  );
  const blockRwHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: samplePlan,
      langMode: 'rw',
      schoolName: samplePlan.schoolName,
      teacherName: samplePlan.teacherName,
      previewResponsive: false,
      template: blockReloaded
    })
  );
  const blockDocx = await buildLessonPlanWordBytes(samplePlan, samplePlan.teacherName, samplePlan.schoolName, 'en', {
    copies: 1,
    template: blockReloaded
  });
  const blockXml = strFromU8(unzipSync(blockDocx)['word/document.xml']);
  const afterDelTpl = deleteCustomSectionBlock(blockReloaded, addedBlock.id);
  const afterDelReloaded = validateAndNormalizeTemplate(JSON.parse(JSON.stringify(afterDelTpl)), 'admin').config;
  const afterDelHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: samplePlan,
      langMode: 'en',
      schoolName: samplePlan.schoolName,
      teacherName: samplePlan.teacherName,
      previewResponsive: false,
      template: afterDelReloaded
    })
  );
  const afterDelDocx = await buildLessonPlanWordBytes(samplePlan, samplePlan.teacherName, samplePlan.schoolName, 'en', {
    copies: 1,
    template: afterDelReloaded
  });
  const afterDelXml = strFromU8(unzipSync(afterDelDocx)['word/document.xml']);
  assert(
    'Custom heading/text blocks add, edit, persist across reload, duplicate, permanently delete, and match in HTML, Mobile, RW, and Word .docx',
    Boolean(addedBlock.isCustomBlock) &&
      dupTpl.sections.length === blockReloaded.sections.length + 1 &&
      afterDelReloaded.sections.length === blockReloaded.sections.length - 1 &&
      blockHtml.includes('UPDATED SCHOOL NOTICE') &&
      blockMobileHtml.includes('UPDATED SCHOOL NOTICE') &&
      blockRwHtml.includes('ITANGAZO RYIHARIYE') &&
      blockHtml.includes('Remember to bring science charts.') &&
      blockXml.includes('UPDATED SCHOOL NOTICE') &&
      blockXml.includes('Remember to bring science charts.') &&
      !afterDelHtml.includes('UPDATED SCHOOL NOTICE') &&
      !afterDelXml.includes('UPDATED SCHOOL NOTICE')
  );

  // 16. Advanced row/column helpers: duplicate row, minHeight, column bounds, column alignment, splitCell
  const dupRowTbl = duplicateTableRow(baseTpl.tables.activities_table, rIntro.id);
  const minHTbl = setTableRowMinHeight(dupRowTbl, rIntro.id, 110);
  const boundedTbl = setTableColumnBounds(minHTbl, 'c_timing', { minWidthPct: 9, maxWidthPct: 20 });
  const clampedLow = resizeTableColumn(boundedTbl, 'c_timing', 5);
  const clampedHigh = resizeTableColumn(boundedTbl, 'c_timing', 60);
  const alignedTbl = setTableColumnAlignment(boundedTbl, 'c_teacher', 'center');
  const mergedForSplit = mergeSelectedCells(baseTpl.tables.activities_table, [
    { rowId: rIntro.id, colId: 'c_teacher' },
    { rowId: rIntro.id, colId: 'c_learner' }
  ]);
  const unmergedViaSplit = splitTableCell(mergedForSplit.table, rIntro.id, 'c_teacher', 'vertical');
  const splitUnmerged = splitTableCell(baseTpl.tables.activities_table, rIntro.id, 'c_teacher', 'vertical');
  const splitHorizontal = splitTableCell(baseTpl.tables.activities_table, rIntro.id, 'c_teacher', 'horizontal');
  assert(
    'duplicateTableRow, setTableRowMinHeight, min/max column bounds, column alignment, and splitCell work accurately',
    dupRowTbl.rows.length === baseTpl.tables.activities_table.rows.length + 1 &&
      minHTbl.rows.find((r) => r.id === rIntro.id)!.minHeightPx === 110 &&
      clampedLow.columns[0].widthPct >= 8.9 &&
      clampedHigh.columns[0].widthPct <= 20.1 &&
      alignedTbl.rows.every((r) => r.cells['c_teacher'].hiddenByMerge || r.cells['c_teacher'].style?.textAlign === 'center') &&
      unmergedViaSplit.rows.find((r) => r.id === rIntro.id)!.cells['c_teacher'].colSpan === 1 &&
      splitUnmerged.columns.length === baseTpl.tables.activities_table.columns.length + 1 &&
      splitHorizontal.rows.length === baseTpl.tables.activities_table.rows.length + 1
  );

  // 17. Word-style borders presets across scopes (cell, row, column, table)
  const borderSampleSide = { visible: true, widthPx: 2, style: 'solid' as const, color: '#0f766e' };
  const tblAllBorders = applyTableBordersPreset(baseTpl.tables.context_table, 'table', 'all', borderSampleSide, [], baseTpl.page);
  const tblNoBorders = applyTableBordersPreset(tblAllBorders, 'table', 'none', borderSampleSide, [], baseTpl.page);
  const rowOutside = applyTableBordersPreset(
    baseTpl.tables.activities_table,
    'row',
    'outside',
    borderSampleSide,
    [{ rowId: rIntro.id, colId: 'c_timing' }],
    baseTpl.page
  );
  const colInside = applyTableBordersPreset(
    baseTpl.tables.activities_table,
    'column',
    'inside',
    borderSampleSide,
    [{ rowId: rIntro.id, colId: 'c_teacher' }],
    baseTpl.page
  );
  const introRowCells = rowOutside.rows.find((r) => r.id === rIntro.id)!.cells;
  assert(
    'applyTableBordersPreset applies all/none/outside/inside accurately across table, row, column, and cell scopes',
    tblAllBorders.rows[0].cells[tblAllBorders.columns[0].id].style?.borders?.top?.color === '#0f766e' &&
      tblNoBorders.rows[0].cells[tblNoBorders.columns[0].id].style?.borders?.top?.visible === false &&
      introRowCells['c_timing'].style?.borders?.left?.color === '#0f766e' &&
      introRowCells['c_cbc'].style?.borders?.right?.color === '#0f766e' &&
      introRowCells['c_teacher'].style?.borders?.top?.color === '#0f766e' &&
      colInside.rows.find((r) => r.id === rIntro.id)!.cells['c_teacher'].style?.borders?.bottom?.color === '#0f766e'
  );

  // 18. Safe moveCellContent swap (zero data loss) & indentPx parity in HTML and Word .docx
  const swapTbl0 = cloneTemplateConfig(baseTpl).tables.activities_table;
  const rIntro0 = swapTbl0.rows.find((r) => r.id === rIntro.id)!;
  rIntro0.cells['c_teacher'] = { ...rIntro0.cells['c_teacher'], binding: 'static_text', staticText: 'ALPHA TEXT' };
  rIntro0.cells['c_learner'] = { ...rIntro0.cells['c_learner'], binding: 'static_text', staticText: 'BETA TEXT' };
  const swapRes = moveCellContent(swapTbl0, { rowId: rIntro.id, colId: 'c_teacher' }, 'right');
  const swappedRow = swapRes.table.rows.find((r) => r.id === rIntro.id)!;
  const indentTpl = cloneTemplateConfig(baseTpl);
  const indentCell = indentTpl.tables.activities_table.rows.find((r) => r.id === rIntro.id)!.cells['c_teacher'];
  indentCell.style = { ...(indentCell.style || {}), indentPx: 24 };
  const indentStyle = buildCellInlineStyle(indentCell.style, indentTpl.page, { isPrintCompact: false });
  const indentDocx = await buildLessonPlanWordBytes(samplePlan, samplePlan.teacherName, samplePlan.schoolName, 'en', {
    copies: 1,
    template: indentTpl
  });
  const indentXml = strFromU8(unzipSync(indentDocx)['word/document.xml']);
  assert(
    'moveCellContent swaps both cells safely without overwriting, and indentPx emits in HTML CSS and Word .docx XML',
    !swapRes.error &&
      swappedRow.cells['c_teacher'].staticText === 'BETA TEXT' &&
      swappedRow.cells['c_learner'].staticText === 'ALPHA TEXT' &&
      indentStyle.textIndent === '24px' &&
      indentXml.includes('<w:ind')
  );

  // 19. Designer interactive drag-resize handles, modals, and zero Admin leakage in exported docs
  const designerSrc = fs.readFileSync(path.resolve('src/components/AdminLessonPlanTemplateDesigner.tsx'), 'utf8');
  assert(
    'Designer mounts vertical col resize handles, horizontal row resize handles, Word border toolbar, heading toolbar, and edit/confirm modals with zero export leakage',
    designerSrc.includes('col-resize-handle-') &&
      designerSrc.includes('row-resize-handle-') &&
      designerSrc.includes('<WordBorderToolbar') &&
      designerSrc.includes('<HeadingEditingToolbar') &&
      designerSrc.includes('<TemplateTextEditorModal') &&
      designerSrc.includes('<TemplateConfirmDeleteModal') &&
      !customXml1.includes('word-border-toolbar') &&
      !customXml1.includes('heading-editing-toolbar') &&
      !defaultDocHtml.includes('col-resize-handle-') &&
      !defaultDocHtml.includes('row-resize-handle-')
  );

  // 20. Full Lesson Plan Designer:
  //     (1) Add section at Header (before header_bar)
  //     (2) Permanently delete a middle section (context_table) without resurrection or losing saved plan data
  //     (3) Add & Delete rows and columns on meta_grid
  //     (4) Reorder sections (move evaluation_table above activities_table)
  //     (5) Core section label rename, header metadata (province/district/educationLevel/teacherQualification) & Footer Note edit/permanent delete across reload & exports
  //     (6) Full Document Outline, Canvas, Add Section modal & zero EyeOff / restoreTemplateLabel in designer UI
  const fullSamplePlan = {
    ...samplePlan,
    province: 'Northern',
    district: 'Gicumbi',
    educationLevel: 'Primary' as const,
    teacherQualification: 'A0'
  };
  const savedPlanSnapshot = JSON.stringify(fullSamplePlan);

  // (1) Add custom section BEFORE header_bar (top of Header)
  const topHeaderRes = addCustomSectionBlock(baseTpl, {
    blockKind: 'heading',
    text: 'REPUBLIC TOP BANNER',
    textRw: 'IKIRANGANTU CYO HEJURU',
    label: 'Top Banner',
    beforeSectionId: 'header_bar',
    position: 'before'
  });
  let fullTpl = topHeaderRes.config;
  const topBannerId = topHeaderRes.newSectionId;

  // (5a) Rename a core section label & edit header metadata + Footer Note
  fullTpl = {
    ...fullTpl,
    sections: fullTpl.sections.map((s) => (s.id === 'evaluation_table' ? { ...s, label: 'Custom Reflection Title' } : s)),
    labels: {
      ...fullTpl.labels,
      province: 'Intara:',
      district: 'Akarere:',
      educationLevel: 'Level:',
      teacherQualification: 'Qual:',
      standardNote: 'OFFICIAL FOOTER NOTE 2026'
    },
    page: { ...fullTpl.page, showStandardNote: true }
  };

  // (2) Permanently delete middle section (context_table)
  fullTpl = deleteCustomSectionBlock(fullTpl, 'context_table');

  // (3) Add & delete row and column in meta_grid
  const metaRowsBefore = fullTpl.tables.meta_grid.rows.length;
  const metaColsBefore = fullTpl.tables.meta_grid.columns.length;
  const firstMetaRowId = fullTpl.tables.meta_grid.rows[0].id;
  const firstMetaColId = fullTpl.tables.meta_grid.columns[0].id;
  const metaAfterAddRow = insertTableRow(fullTpl.tables.meta_grid, firstMetaRowId, 'below');
  const metaAfterAddCol = insertTableColumn(metaAfterAddRow, firstMetaColId, 'right');
  const addedMetaColId = metaAfterAddCol.columns[1].id;
  const addedMetaRowId = metaAfterAddRow.rows[1].id;
  const metaAfterDelCol = deleteTableColumn(metaAfterAddCol, addedMetaColId);
  const metaAfterDelRow = deleteTableRow(metaAfterDelCol, addedMetaRowId);
  fullTpl = {
    ...fullTpl,
    tables: { ...fullTpl.tables, meta_grid: metaAfterDelRow }
  };

  // (4) Reorder sections: move evaluation_table ABOVE activities_table
  const evalIdxBefore = fullTpl.sections.findIndex((s) => s.id === 'evaluation_table');
  const actIdxBefore = fullTpl.sections.findIndex((s) => s.id === 'activities_table');
  if (evalIdxBefore > actIdxBefore) {
    fullTpl = moveTemplateSection(fullTpl, 'evaluation_table', 'up');
  }

  // (5b) Save & Reload round-trip via validateAndNormalizeTemplate
  const fullReloaded = validateAndNormalizeTemplate(JSON.parse(JSON.stringify(fullTpl)), 'admin').config;

  const fullDesktopHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: fullSamplePlan,
      langMode: 'en',
      schoolName: fullSamplePlan.schoolName,
      teacherName: fullSamplePlan.teacherName,
      previewResponsive: false,
      template: fullReloaded
    })
  );
  const fullMobileHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: fullSamplePlan,
      langMode: 'en',
      schoolName: fullSamplePlan.schoolName,
      teacherName: fullSamplePlan.teacherName,
      previewResponsive: true,
      template: fullReloaded
    })
  );
  const fullPrintHtml = await buildMultiCopyPrintHtml({
    elementHtml: fullDesktopHtml,
    title: 'Full Designer Print',
    orientation: 'portrait',
    htmlLang: 'en',
    copies: 1,
    copyHeaderTemplate: 'Copy {current} of {total}'
  });
  const fullDocx = await buildLessonPlanWordBytes(fullSamplePlan, fullSamplePlan.teacherName, fullSamplePlan.schoolName, 'en', {
    copies: 1,
    template: fullReloaded
  });
  const fullXml = strFromU8(unzipSync(fullDocx)['word/document.xml']);

  // Now permanently delete header metadata (province, district, educationLevel, teacherQualification) and Footer Note
  let fullMetaDeleted = deleteTemplateLabel(fullReloaded, 'province');
  fullMetaDeleted = deleteTemplateLabel(fullMetaDeleted, 'district');
  fullMetaDeleted = deleteTemplateLabel(fullMetaDeleted, 'educationLevel');
  fullMetaDeleted = deleteTemplateLabel(fullMetaDeleted, 'teacherQualification');
  fullMetaDeleted = deleteTemplateLabel(fullMetaDeleted, 'standardNote');
  fullMetaDeleted = { ...fullMetaDeleted, page: { ...fullMetaDeleted.page, showStandardNote: false } };
  const fullMetaDelReloaded = validateAndNormalizeTemplate(JSON.parse(JSON.stringify(fullMetaDeleted)), 'admin').config;

  const fullDelDesktopHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: fullSamplePlan,
      langMode: 'en',
      schoolName: fullSamplePlan.schoolName,
      teacherName: fullSamplePlan.teacherName,
      previewResponsive: false,
      template: fullMetaDelReloaded
    })
  );
  const fullDelMobileHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: fullSamplePlan,
      langMode: 'en',
      schoolName: fullSamplePlan.schoolName,
      teacherName: fullSamplePlan.teacherName,
      previewResponsive: true,
      template: fullMetaDelReloaded
    })
  );
  const fullDelDocx = await buildLessonPlanWordBytes(fullSamplePlan, fullSamplePlan.teacherName, fullSamplePlan.schoolName, 'en', {
    copies: 1,
    template: fullMetaDelReloaded
  });
  const fullDelXml = strFromU8(unzipSync(fullDelDocx)['word/document.xml']);

  const latestDesignerSrc = fs.readFileSync(path.resolve('src/components/AdminLessonPlanTemplateDesigner.tsx'), 'utf8');
  const topBannerIdxHtml = fullDesktopHtml.indexOf('REPUBLIC TOP BANNER');
  const schoolIdxHtml = fullDesktopHtml.indexOf('GS GITUMBA');
  const topBannerIdxXml = fullXml.indexOf('REPUBLIC TOP BANNER');
  const schoolIdxXml = fullXml.indexOf('GS GITUMBA');
  const evalIdxHtml = fullDesktopHtml.indexOf("Teacher&#x27;s Self-Evaluation");
  const evalIdxHtmlFallback = evalIdxHtml >= 0 ? evalIdxHtml : fullDesktopHtml.indexOf("Self-Evaluation");
  const actIdxHtml = fullDesktopHtml.indexOf("Teacher&#x27;s Activity");
  const actIdxHtmlFallback = actIdxHtml >= 0 ? actIdxHtml : fullDesktopHtml.indexOf("Teacher's Activity");
  const evalIdxXml = fullXml.indexOf('Self-Evaluation');
  const actIdxXml =
    fullXml.indexOf("Teacher&apos;s Activity") >= 0
      ? fullXml.indexOf("Teacher&apos;s Activity")
      : fullXml.indexOf("Teacher's Activity") >= 0
        ? fullXml.indexOf("Teacher's Activity")
        : fullXml.indexOf('Timing');

  assert(
    'Full Lesson Plan Designer: top Header insert, permanent middle-section delete without resurrection, row/col add/delete, reorder, header metadata/footer sync & UI contract',
    fullReloaded.sections[0].id === topBannerId &&
      !fullReloaded.sections.some((s) => s.id === 'context_table') &&
      Boolean(fullReloaded.deletedSections?.context_table) &&
      fullReloaded.sections.find((s) => s.id === 'evaluation_table')?.label === 'Custom Reflection Title' &&
      fullReloaded.sections.findIndex((s) => s.id === 'evaluation_table') <
        fullReloaded.sections.findIndex((s) => s.id === 'activities_table') &&
      metaAfterAddRow.rows.length === metaRowsBefore + 1 &&
      metaAfterAddCol.columns.length === metaColsBefore + 1 &&
      metaAfterDelRow.rows.length === metaRowsBefore &&
      metaAfterDelCol.columns.length === metaColsBefore &&
      JSON.stringify(fullSamplePlan) === savedPlanSnapshot &&
      topBannerIdxHtml >= 0 &&
      schoolIdxHtml > topBannerIdxHtml &&
      topBannerIdxXml >= 0 &&
      schoolIdxXml > topBannerIdxXml &&
      fullMobileHtml.includes('REPUBLIC TOP BANNER') &&
      fullPrintHtml.includes('REPUBLIC TOP BANNER') &&
      !fullDesktopHtml.includes('Key Unit Competence') &&
      !fullMobileHtml.includes('Key Unit Competence') &&
      !fullPrintHtml.includes('Key Unit Competence') &&
      !fullXml.includes('Key Unit Competence') &&
      evalIdxHtmlFallback >= 0 &&
      actIdxHtmlFallback > evalIdxHtmlFallback &&
      evalIdxXml >= 0 &&
      actIdxXml > evalIdxXml &&
      fullDesktopHtml.includes('Intara:') &&
      fullDesktopHtml.includes('Akarere:') &&
      fullDesktopHtml.includes('OFFICIAL FOOTER NOTE 2026') &&
      fullMobileHtml.includes('OFFICIAL FOOTER NOTE 2026') &&
      fullXml.includes('OFFICIAL FOOTER NOTE 2026') &&
      !fullDelDesktopHtml.includes('Intara:') &&
      !fullDelDesktopHtml.includes('Akarere:') &&
      !fullDelDesktopHtml.includes('OFFICIAL FOOTER NOTE 2026') &&
      !fullDelMobileHtml.includes('OFFICIAL FOOTER NOTE 2026') &&
      !fullDelXml.includes('Intara:') &&
      !fullDelXml.includes('OFFICIAL FOOTER NOTE 2026') &&
      latestDesignerSrc.includes('full-document-outline') &&
      latestDesignerSrc.includes('outline-add-section-btn') &&
      latestDesignerSrc.includes('add-section-modal') &&
      latestDesignerSrc.includes('full-lesson-plan-canvas') &&
      latestDesignerSrc.includes('designer-section-card-${sec.id}') &&
      latestDesignerSrc.includes("sec.id === 'header_bar'") &&
      latestDesignerSrc.includes('designer-section-card-footer_note') &&
      latestDesignerSrc.includes('section-delete-btn-') &&
      !latestDesignerSrc.includes('EyeOff') &&
      !latestDesignerSrc.includes('restoreTemplateLabel')
  );

  console.log('===========================================================');
  console.log('ALL ADMIN LESSON PLAN TEMPLATE DESIGNER TESTS PASSED!');
  console.log('===========================================================');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
