/**
 * Verification Suite: Three Fixed Teaching Stages + Automatic Merged CBC Competences Column
 */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { unzipSync, strFromU8 } from 'fflate';
import fs from 'node:fs';
import path from 'node:path';
import {
  SPECIAL_NEEDS_CATEGORIES,
  buildP4EnglishCurriculumUnits,
  createEmptyLessonPlan,
  formatSpecialNeedsSelections,
  generateCbcLessonPlanOutline,
  getFixedStageLabel,
  normalizeLessonPlanStages,
  normalizeSpecialNeedsCount,
  normalizeSpecialNeedsSelections,
  parseSpecialNeedsFromText,
  resolveSpecialNeedsDisplayText,
  saveLessonPlanLocal,
  getSavedLessonPlans,
  type LessonPlan
} from '../src/services/lessonPlanStorageService';
import {
  DEFAULT_CBC_LIBRARY_ITEMS,
  formatAutomaticCbcColumn,
  formatAutomaticCbcForStage,
  selectAutomaticCbcContent
} from '../src/services/cbcCompetencesService';
import {
  buildLessonPlanWordBytes,
  buildMultiCopyPrintHtml,
  getLessonPlanLabels
} from '../src/services/lessonPlanExportService';
import {
  LESSON_PLAN_LANGUAGE_OPTIONS,
  extractTranslatablePlanSegments,
  getLessonPlanUiStrings,
  getStandardStageName,
  localizeAssessmentLabel,
  localizeTermLabel,
  localizeUnitCode
} from '../src/services/lessonPlanTranslationService';
import { LessonPlanDocument } from '../src/components/PrintLessonPlanModal';
import { CreateLessonPlanView } from '../src/views/CreateLessonPlanView';
import { AuthProvider } from '../src/context/AuthContext';
import {
  applyCbcDisplayModeToTemplate,
  createDefaultLessonPlanTemplate,
  detectLessonVenueLanguage,
  getLessonVenueFieldLabel,
  getLessonVenueOptions
} from '../src/services/lessonPlanTemplateService';

function assert(name: string, condition: boolean, detail?: string) {
  if (!condition) {
    throw new Error(`[FAIL] ${name}${detail ? ` — ${detail}` : ''}`);
  }
  console.log(`[PASS] ${name}`);
}

async function run() {
  console.log('===========================================================');
  console.log('THREE-STAGE + AUTOMATIC CBC LESSON PLAN VERIFICATION SUITE');
  console.log('===========================================================');

  // 1. New empty lesson plan initializes with exact 3 fixed stages
  const emptyPlan = createEmptyLessonPlan();
  assert(
    'Empty lesson plan has exactly 3 fixed stages (introduction, development, conclusion)',
    emptyPlan.stages.length === 3 &&
      emptyPlan.stages[0].stageKey === 'introduction' &&
      emptyPlan.stages[1].stageKey === 'development' &&
      emptyPlan.stages[2].stageKey === 'conclusion'
  );

  // 2. Auto-generated CBC outline returns exact 3 fixed stages
  const outline = generateCbcLessonPlanOutline({
    subject: 'English',
    classGrade: 'P4',
    unitTopic: 'Our School',
    lessonTitle: 'Talking about subjects and timetable',
    duration: '40 min',
    term: 'Term 1',
    language: 'en'
  });
  assert(
    'generateCbcLessonPlanOutline produces exactly 3 fixed stages with stageKey and non-empty activities',
    Array.isArray(outline.stages) &&
      outline.stages.length === 3 &&
      outline.stages.map((s) => s.stageKey).join(',') === 'introduction,development,conclusion' &&
      outline.stages.every((s) => Boolean(s.teacherActivities.trim()) && Boolean(s.learnerActivities.trim()))
  );

  // 3. Non-destructive migration for 0, 1, 2, 3, and 5 legacy stages
  const makeLegacyPlan = (stages: LessonPlan['stages']): LessonPlan => ({
    ...emptyPlan,
    id: 'legacy-test-1',
    subject: 'English',
    classGrade: 'P4',
    unitTopic: 'My Friends and I',
    lessonTitle: 'Describing my hobbies',
    stages
  });

  const m0 = normalizeLessonPlanStages(makeLegacyPlan([]));
  assert('0 legacy stages -> 3 fixed stages', m0.stages.length === 3);

  const m1 = normalizeLessonPlanStages(
    makeLegacyPlan([
      {
        id: 'old-1',
        stageName: 'Warm up',
        duration: '10 min',
        teacherActivities: 'Teacher greets learners.',
        learnerActivities: 'Learners respond.',
        competencesAndCrossCutting: 'Legacy CBC text 1'
      }
    ])
  );
  assert(
    '1 legacy stage -> 3 fixed stages preserving teacher text & archiving legacy CBC',
    m1.stages.length === 3 &&
      m1.stages[0].teacherActivities.includes('Teacher greets learners.') &&
      (m1.legacyCompetencesArchive || '').includes('Legacy CBC text 1') &&
      m1.migratedFromLegacyStages === true &&
      (m1.legacyStagesArchive?.length || 0) === 1
  );

  const m2 = normalizeLessonPlanStages(
    makeLegacyPlan([
      {
        id: 'old-a',
        stageName: 'Intro',
        duration: '5 min',
        teacherActivities: 'Intro T',
        learnerActivities: 'Intro L'
      },
      {
        id: 'old-b',
        stageName: 'Main',
        duration: '35 min',
        teacherActivities: 'Main T',
        learnerActivities: 'Main L'
      }
    ])
  );
  assert(
    '2 legacy stages -> 3 fixed stages preserving Intro & Main text',
    m2.stages.length === 3 &&
      m2.stages[0].teacherActivities.includes('Intro T') &&
      m2.stages[1].teacherActivities.includes('Main T')
  );

  const m5 = normalizeLessonPlanStages(
    makeLegacyPlan([
      { id: 's1', stageName: 'Introduction', duration: '5 min', teacherActivities: 'T1', learnerActivities: 'L1', competencesAndCrossCutting: 'CBC-A' },
      { id: 's2', stageName: 'Presentation', duration: '10 min', teacherActivities: 'T2', learnerActivities: 'L2', competencesAndCrossCutting: 'CBC-B' },
      { id: 's3', stageName: 'Practice', duration: '10 min', teacherActivities: 'T3', learnerActivities: 'L3' },
      { id: 's4', stageName: 'Application', duration: '10 min', teacherActivities: 'T4', learnerActivities: 'L4' },
      { id: 's5', stageName: 'Conclusion & Assessment', duration: '5 min', teacherActivities: 'T5', learnerActivities: 'L5', competencesAndCrossCutting: 'CBC-C' }
    ])
  );
  assert(
    '5 legacy stages -> exactly 3 stages; T2, T3, T4 combined into Development; T1 in Intro; T5 in Conclusion; full archive preserved',
    m5.stages.length === 3 &&
      m5.stages[0].teacherActivities.includes('T1') &&
      m5.stages[1].teacherActivities.includes('T2') &&
      m5.stages[1].teacherActivities.includes('T3') &&
      m5.stages[1].teacherActivities.includes('T4') &&
      m5.stages[1].duration === '30 min' &&
      m5.stages[2].teacherActivities.includes('T5') &&
      (m5.legacyStagesArchive?.length || 0) === 5 &&
      (m5.legacyCompetencesArchive || '').includes('CBC-A') &&
      (m5.legacyCompetencesArchive || '').includes('CBC-B') &&
      (m5.legacyCompetencesArchive || '').includes('CBC-C')
  );

  // 4. Automatic CBC selection & fallback
  assert(
    'Verified baseline CBC library has 6 Generic Competences and 8 Cross-Cutting Issues',
    DEFAULT_CBC_LIBRARY_ITEMS.filter((i) => i.category === 'generic_competence').length === 6 &&
      DEFAULT_CBC_LIBRARY_ITEMS.filter((i) => i.category === 'cross_cutting_issue').length === 8
  );
  const climateSel = selectAutomaticCbcContent({
    subject: 'Geography',
    classGrade: 'S2',
    unitTitle: 'Climate and Vegetation',
    lessonTitle: 'Protecting rivers and trees',
    learningObjectives: 'Learners explain how climate affects environment and water.'
  });
  assert(
    'Automatic CBC matches Environment & Sustainability for climate/water lesson',
    climateSel.matchedByContext &&
      climateSel.crossCuttingIssues.some((c) => c.id === 'cci-environment-sustainability')
  );
  const blankSel = selectAutomaticCbcContent({});
  assert(
    'Automatic CBC falls back safely on blank lesson (never empty)',
    blankSel.genericCompetences.length >= 2 && blankSel.crossCuttingIssues.length >= 2
  );
  const financeSel = selectAutomaticCbcContent({
    subject: 'Entrepreneurship',
    lessonTitle: 'Saving money and making a budget',
    learningObjectives: 'Learners prepare a simple shop budget.'
  });
  assert(
    'Automatic CBC matches Financial Education for money/budget lesson',
    financeSel.crossCuttingIssues.some((c) => c.id === 'cci-financial-education')
  );

  // 5. Translation extraction skips manual CBC and fixed stage names
  const richPlan: LessonPlan = normalizeLessonPlanStages({
    ...emptyPlan,
    schoolName: 'GS GITUMBA',
    teacherName: 'Teacher Alice',
    term: 'Term 1',
    date: '2026-12-25',
    subject: 'English',
    classGrade: 'P4',
    unitNo: 'Unit 1',
    lessonNo: '1.1',
    duration: '40 min',
    numberOfLearners: '42',
    numberOfBoys: '20',
    numberOfGirls: '22',
    specialNeedsLearners: '1 learner with low vision seated at the front.',
    unitTopic: 'OUR SCHOOL',
    unitTitle: 'OUR SCHOOL',
    keyUnitCompetence: 'To talk about school subjects and timetables.',
    lessonTitle: 'Talking about subjects and timetable',
    learningObjectives: 'By the end of the lesson learners will be able to name school subjects.',
    lessonLocation: 'Classroom',
    teachingMaterials: 'Flashcards, timetable chart, chalkboard',
    references: 'REB P4 English Pupil Book',
    teacherSelfEvaluation: 'Learners participated actively in pairs.',
    stages: [
      {
        id: 'st-intro',
        stageKey: 'introduction',
        stageName: 'Introduction',
        duration: '5 min',
        teacherActivities: 'Teacher greets learners and asks about favorite subjects.',
        learnerActivities: 'Learners greet teacher and share their favorite subjects.'
      },
      {
        id: 'st-dev',
        stageKey: 'development',
        stageName: 'Development',
        duration: '30 min',
        teacherActivities: 'Teacher presents the weekly timetable chart and models sentences.\nTeacher puts learners in pairs to practise dialogue.',
        learnerActivities: 'Learners read the timetable chart and repeat sentences.\nLearners practise dialogues in pairs.'
      },
      {
        id: 'st-conc',
        stageKey: 'conclusion',
        stageName: 'Conclusion',
        duration: '5 min',
        teacherActivities: 'Teacher asks quick recap questions and gives homework.',
        learnerActivities: 'Learners answer recap questions and copy homework.'
      }
    ]
  });

  const segments = extractTranslatablePlanSegments(richPlan);
  assert(
    'Translation extraction omits competencesAndCrossCutting and stageName (localized natively)',
    !segments.some((s) => s.key.includes('competencesAndCrossCutting') || s.key.includes('stageName')) &&
      segments.some((s) => s.key === 'stage.1.teacherActivities')
  );
  assert(
    'Standard stage name localization matches EN/RW/FR fixed stages',
    getStandardStageName('intro', 'en') === 'Introduction' &&
      getStandardStageName('dev', 'en') === 'Development' &&
      getStandardStageName('conclusion', 'en') === 'Conclusion' &&
      getStandardStageName('dev', 'rw') === 'Isomo nyirizina' &&
      getStandardStageName('dev', 'fr') === 'Développement'
  );

  // 6. Trilingual formatting of automatic CBC column
  const cbcEn = formatAutomaticCbcColumn(richPlan, 'en');
  const cbcRw = formatAutomaticCbcColumn(richPlan, 'rw');
  const cbcFr = formatAutomaticCbcColumn(richPlan, 'fr');
  const cbcBi = formatAutomaticCbcColumn(richPlan, 'bi');
  assert(
    'Automatic CBC column renders localized headings in EN, RW, FR, and Bi',
    cbcEn.genericHeading.includes('Generic Competences') &&
      cbcRw.genericHeading.includes('Ubushobozi Rusange') &&
      cbcFr.genericHeading.includes('Compétences Génériques') &&
      cbcBi.genericHeading.includes('Generic Competences / Ubushobozi Rusange')
  );

  // 7. LessonPlanDocument SSR (desktop official table & mobile stacked preview)
  // Default template uses cbcDisplayMode: 'per_stage' with FULL horizontal borders across all 4 columns (no body col-4 rowSpan).
  const defaultTemplate = createDefaultLessonPlanTemplate('twizerefelix90@gmail.com');
  const sharedMergedTemplate = applyCbcDisplayModeToTemplate(defaultTemplate, 'shared_merged');

  const docHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: richPlan,
      langMode: 'en',
      schoolName: 'GS GITUMBA',
      teacherName: 'Teacher Alice',
      previewResponsive: true,
      template: defaultTemplate
    })
  );
  const autoCbcStageCount = (docHtml.match(/data-testid="auto-cbc-stage-cell"/g) || []).length;
  const autoCbcMergedCount = (docHtml.match(/data-testid="auto-cbc-merged-cell"/g) || []).length;
  const mobileCbcStageCardCount = (docHtml.match(/data-testid="mobile-auto-cbc-stage-card"/g) || []).length;
  assert('LessonPlanDocument has centered LESSON PLAN heading', docHtml.includes('>LESSON PLAN</h2>'));
  assert(
    'LessonPlanDocument default (per_stage) renders 3 separate bordered col-4 CBC cells with NO body rowspan=3',
    autoCbcStageCount === 3 && autoCbcMergedCount === 0 && !/rowspan="3"/i.test(docHtml),
    `stageCells=${autoCbcStageCount}, mergedCells=${autoCbcMergedCount}`
  );
  assert(
    'LessonPlanDocument default (per_stage) renders 3 mobile-auto-cbc-stage-card items',
    mobileCbcStageCardCount === 3,
    `got ${mobileCbcStageCardCount}`
  );

  // Explicit shared_merged mode still supports rowSpan=3 when chosen by Admin
  const mergedDocHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: richPlan,
      langMode: 'en',
      schoolName: 'GS GITUMBA',
      teacherName: 'Teacher Alice',
      previewResponsive: true,
      template: sharedMergedTemplate
    })
  );
  assert(
    'LessonPlanDocument shared_merged mode restores single auto-cbc-merged-cell with rowspan=3',
    (mergedDocHtml.match(/data-testid="auto-cbc-merged-cell"/g) || []).length === 1 &&
      /rowspan="3"/i.test(mergedDocHtml) &&
      (mergedDocHtml.match(/data-testid="mobile-auto-cbc-card"/g) || []).length === 1
  );
  assert(
    'LessonPlanDocument includes required labels and 3 fixed stage names',
    docHtml.includes('Timing for each stage') &&
      /Teacher(?:'|&#x27;|&#39;)s Activity/.test(docHtml) &&
      /Learners(?:'|&#x27;|&#39;) Activity/.test(docHtml) &&
      docHtml.includes('Introduction') &&
      docHtml.includes('Development') &&
      docHtml.includes('Conclusion') &&
      /Teacher(?:'|&#x27;|&#39;)s Self-Evaluation/.test(docHtml)
  );

  // Check exact 3 body rows in the desktop 4-column activities table
  const desktopDocHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: richPlan,
      langMode: 'en',
      schoolName: 'GS GITUMBA',
      teacherName: 'Teacher Alice',
      previewResponsive: false,
      template: defaultTemplate
    })
  );
  const tables = desktopDocHtml.match(/<table[\s\S]*?<\/table>/g) || [];
  const activitiesTable = tables[2] || '';
  const activitiesBodyRows = ((activitiesTable.match(/<tbody[\s\S]*?<\/tbody>/) || [''])[0].match(/<tr/g) || []).length;
  assert(
    'Desktop printable LessonPlanDocument has exactly 4 tables and table 3 has exactly 3 body rows (Introduction, Development, Conclusion)',
    tables.length === 4 && activitiesBodyRows === 3
  );

  // 8. CreateLessonPlanView SSR check (wrapped in AuthProvider as non-admin Teacher)
  const editorHtml = renderToStaticMarkup(
    React.createElement(
      AuthProvider,
      null,
      React.createElement(CreateLessonPlanView, {
        initialPlan: m5,
        onSavePlan: async () => ({ success: true }),
        onPrintPreview: () => {},
        onCancelOrNew: () => {}
      })
    )
  );
  const editorSrc = fs.readFileSync(path.resolve('src/views/CreateLessonPlanView.tsx'), 'utf8');
  assert(
    'CreateLessonPlanView hides Timing, Description & Generic Competences from teacher form while preserving 3 fixed stages, legacy archive notice, NO Add Stage button, and NO manual CBC textarea',
    !editorHtml.includes('data-testid="desktop-editor-auto-cbc-stage-cell"') &&
      !editorHtml.includes('data-testid="desktop-editor-auto-cbc-cell"') &&
      !editorHtml.includes('data-testid="mobile-editor-auto-cbc-introduction"') &&
      !editorHtml.includes('data-testid="mobile-editor-auto-cbc-development"') &&
      !editorHtml.includes('data-testid="mobile-editor-auto-cbc-conclusion"') &&
      !editorHtml.includes('id="d-duration-introduction"') &&
      !editorHtml.includes('id="m-duration-introduction"') &&
      !editorHtml.includes('id="activitiesDescriptionInput"') &&
      !editorHtml.includes('Description of teaching and learning activities') &&
      editorHtml.includes('data-testid="mobile-fixed-stage-introduction"') &&
      editorHtml.includes('data-testid="mobile-fixed-stage-development"') &&
      editorHtml.includes('data-testid="mobile-fixed-stage-conclusion"') &&
      editorHtml.includes('Previous saved stage data') &&
      !editorHtml.includes('+ Add Stage') &&
      !editorHtml.includes('+ Add Another Stage') &&
      !editorHtml.includes('Remove Stage') &&
      !editorHtml.includes('competencesPlaceholder')
  );
  const adminSrc = fs.readFileSync(path.resolve('src/views/AdminDashboardView.tsx'), 'utf8');
  const createViewBody = editorSrc.slice(
    editorSrc.indexOf('export const CreateLessonPlanView'),
    editorSrc.indexOf('export const GeneralActivitiesBankPanel')
  );
  assert(
    'Teacher Lesson Plan Form completely excludes Activities Bank, Save Plan Steps to Bank, and Auto-Number while hosting them exclusively in AdminDashboardView',
    !editorHtml.includes('General Teaching and Learning Activities Bank') &&
      !editorHtml.includes('bank-save-from-plan-btn') &&
      !editorHtml.includes('auto-number-activities-btn') &&
      !editorHtml.includes('Auto-Number (1, 2, 3...)') &&
      !createViewBody.includes('<GeneralActivitiesBankPanel') &&
      !createViewBody.includes('auto-number-activities-btn') &&
      adminSrc.includes('admin-tab-activities-bank') &&
      adminSrc.includes('<GeneralActivitiesBankPanel')
  );

  // 9. Word (.docx) single & multi-copy (×5) verification with real w:vMerge XML
  // Default per_stage mode table 3 has:
  //   - 2 header rowSpan=2 cells (Timing, CBC heading) => 2 restart + 2 continue
  //   - 0 body col-4 merges (full horizontal borders across all 4 columns!)
  //   Total per copy: 2 w:vMerge restart + 2 w:vMerge continue.
  const singleDocx = await buildLessonPlanWordBytes(richPlan, 'Teacher Alice', 'GS GITUMBA', 'en', {
    copies: 1,
    template: defaultTemplate
  });
  const singleArchive = unzipSync(singleDocx);
  const singleXml = strFromU8(singleArchive['word/document.xml']);
  const restartCount1 = (singleXml.match(/<w:vMerge w:val="restart"/g) || []).length;
  const continueCount1 = (singleXml.match(/<w:vMerge\/>/g) || []).length +
    (singleXml.match(/<w:vMerge w:val="continue"/g) || []).length;
  assert(
    'Single Word (.docx) default (per_stage) has centered LESSON PLAN, header-only w:vMerge (2 restarts, 2 continues), 0 body col-4 merges, 3 stages & automatic CBC',
    singleXml.includes('>LESSON PLAN</w:t>') &&
      restartCount1 === 2 &&
      continueCount1 === 2 &&
      singleXml.includes('Introduction') &&
      singleXml.includes('Development') &&
      singleXml.includes('Conclusion') &&
      singleXml.includes('Generic Competences:') &&
      singleXml.includes('Cross-Cutting Issues:'),
    `restarts=${restartCount1}, continues=${continueCount1}, hasTitle=${singleXml.includes('LESSON PLAN')}`
  );

  const mergedDocx = await buildLessonPlanWordBytes(richPlan, 'Teacher Alice', 'GS GITUMBA', 'en', {
    copies: 1,
    template: sharedMergedTemplate
  });
  const mergedXml = strFromU8(unzipSync(mergedDocx)['word/document.xml']);
  const mergedRestarts = (mergedXml.match(/<w:vMerge w:val="restart"/g) || []).length;
  const mergedContinues = (mergedXml.match(/<w:vMerge\/>/g) || []).length +
    (mergedXml.match(/<w:vMerge w:val="continue"/g) || []).length;
  assert(
    'Word (.docx) explicit shared_merged mode emits body col-4 vMerge (3 restarts, 4 continues)',
    mergedRestarts === 3 && mergedContinues === 4,
    `restarts=${mergedRestarts}, continues=${mergedContinues}`
  );

  const multiDocx = await buildLessonPlanWordBytes(richPlan, 'Teacher Alice', 'GS GITUMBA', 'en', {
    copies: 5,
    template: defaultTemplate
  });
  const multiArchive = unzipSync(multiDocx);
  const multiXml = strFromU8(multiArchive['word/document.xml']);
  const restartCount5 = (multiXml.match(/<w:vMerge w:val="restart"/g) || []).length;
  const continueCount5 = (multiXml.match(/<w:vMerge\/>/g) || []).length +
    (multiXml.match(/<w:vMerge w:val="continue"/g) || []).length;
  assert(
    'Multi-copy Word (.docx) ×5 default (per_stage) contains 5 complete copies with full horizontal borders (10 restarts, 10 continues)',
    restartCount5 === 10 &&
      continueCount5 === 10 &&
      multiXml.includes('Copy 1 of 5') &&
      multiXml.includes('Copy 5 of 5') &&
      (multiXml.match(/<w:br w:type="page"\/>/g) || []).length === 4,
    `restarts=${restartCount5}, continues=${continueCount5}`
  );

  // 10. Multi-copy Print HTML ×5 verification
  const printHtml = await buildMultiCopyPrintHtml({
    elementHtml: desktopDocHtml,
    title: 'Test Print',
    orientation: 'portrait',
    htmlLang: 'en',
    copies: 5,
    copyHeaderTemplate: 'Copy {current} of {total}'
  });
  assert(
    'Multi-copy Print HTML ×5 produces 5 complete copies with 15 bordered per-stage CBC cells and centered LESSON PLAN heading styling',
    (printHtml.match(/data-copy-index="/g) || []).length === 5 &&
      (printHtml.match(/data-testid="auto-cbc-stage-cell"/g) || []).length === 15 &&
      printHtml.includes('.lp-doc-heading') &&
      printHtml.includes('Copy 1 of 5') &&
      printHtml.includes('Copy 5 of 5')
  );

  // 11. P4 English curriculum integrity preserved
  const p4Units = buildP4EnglishCurriculumUnits('twizerefelix90@gmail.com');
  assert(
    'P4 English curriculum baseline remains completely intact (10 units)',
    p4Units.length === 10 && p4Units[0].unitTitle === 'OUR SCHOOL'
  );

  // 12. Full Kiswahili ('sw') multilingual integration verification + EN/RW/FR regression checks
  const langCodes = LESSON_PLAN_LANGUAGE_OPTIONS.map((o) => o.code);
  assert(
    'Language selector includes EN, RW, FR, and Kiswahili (sw)',
    langCodes.includes('en') &&
      langCodes.includes('rw') &&
      langCodes.includes('fr') &&
      langCodes.includes('sw') &&
      LESSON_PLAN_LANGUAGE_OPTIONS.some((o) => o.code === 'sw' && o.label === 'Kiswahili')
  );

  const swUi = getLessonPlanUiStrings('sw');
  assert(
    'Kiswahili UI strings, stage labels, term, unit, and assessment helpers work cleanly',
    swUi.generateButton === 'Tengeneza' &&
      swUi.downloadPdfBtn === 'Pakua PDF' &&
      getFixedStageLabel('introduction', 'sw') === 'Utangulizi' &&
      getFixedStageLabel('development', 'sw') === 'Uendelezaji' &&
      getFixedStageLabel('conclusion', 'sw') === 'Hitimisho' &&
      localizeTermLabel('Term 2', 'sw') === 'Muhula wa 2' &&
      localizeUnitCode('Unit 3', 'sw') === 'Mada ya 3' &&
      localizeAssessmentLabel('sw') === 'Tathmini ya mwisho wa mada' &&
      getStandardStageName('dev', 'rw') === 'Isomo nyirizina' &&
      getStandardStageName('dev', 'fr') === 'Développement'
  );

  const swVenueLang = detectLessonVenueLanguage('Kiswahili', 'en');
  const swVenueOpts = getLessonVenueOptions(swVenueLang);
  assert(
    'Kiswahili lesson venue label and 4 predefined options are in Kiswahili only',
    swVenueLang === 'sw' &&
      getLessonVenueFieldLabel('Kiswahili', 'en') === 'Mahali pa Somo' &&
      swVenueOpts.length === 4 &&
      swVenueOpts[0] === 'Darasani' &&
      swVenueOpts[1] === 'Uwanja wa shule' &&
      swVenueOpts[2] === 'Bustani ya shule' &&
      swVenueOpts[3] === 'Maktaba ya shule'
  );

  const swOutline = generateCbcLessonPlanOutline({
    subject: 'Kiswahili',
    classGrade: 'S1',
    unitTopic: 'Mawasiliano',
    lessonTitle: 'Kusoma na ufahamu',
    duration: '40 min',
    term: 'Term 2',
    language: 'sw'
  });
  const swObjectiveLines = (swOutline.learningObjectives || '').split('\n').filter((l) => l.trim());
  const swDevTeacherCount = (swOutline.stages?.[1]?.teacherActivities || '')
    .split('\n')
    .filter((l) => /^\d+\.\s+/.test(l.trim())).length;
  const swDevLearnerCount = (swOutline.stages?.[1]?.learnerActivities || '')
    .split('\n')
    .filter((l) => /^\d+\.\s+/.test(l.trim())).length;
  assert(
    'generateCbcLessonPlanOutline in Kiswahili produces unnumbered objectives, 8/8 Development activities, and Kiswahili stage names',
    swObjectiveLines.length === 3 &&
      swObjectiveLines.every((l) => !/^\s*\d+[.)]/.test(l)) &&
      swObjectiveLines.every((l) => l.includes('Wanafunzi wataweza')) &&
      swDevTeacherCount >= 8 &&
      swDevLearnerCount >= 8 &&
      swOutline.stages?.[0]?.stageName === 'Utangulizi' &&
      swOutline.stages?.[1]?.stageName === 'Uendelezaji' &&
      swOutline.stages?.[2]?.stageName === 'Hitimisho'
  );

  const swPlan: LessonPlan = normalizeLessonPlanStages({
    ...createEmptyLessonPlan(),
    id: 'sw-test-plan',
    schoolName: 'GS KIGALI',
    teacherName: 'Mwalimu Amina',
    subject: 'Kiswahili',
    classGrade: 'S1A',
    term: 'Term 2',
    unitNo: '1',
    lessonNo: '1',
    duration: '40 min',
    numberOfLearners: '36',
    numberOfBoys: '17',
    numberOfGirls: '19',
    lessonLocation: 'Darasani',
    language: 'sw',
    ...swOutline
  });
  assert(
    'normalizeLessonPlanStages preserves saved language: "sw" and Swahili stage names',
    swPlan.language === 'sw' &&
      swPlan.stages[0].stageName === 'Utangulizi' &&
      swPlan.stages[1].stageName === 'Uendelezaji' &&
      swPlan.stages[2].stageName === 'Hitimisho'
  );

  const swCbc = formatAutomaticCbcColumn(swPlan, 'sw');
  const swCbcStage = formatAutomaticCbcForStage(swPlan, 'development', 'sw');
  assert(
    'Automatic CBC column and stage formatters render Kiswahili headings and entries',
    swCbc.genericHeading === 'a) Umahiri wa Jumla:' &&
      swCbc.crossCuttingHeading === 'b) Masuala Mtambuka:' &&
      swCbcStage.genericHeading === 'a) Umahiri wa Jumla:' &&
      swCbcStage.genericEntries.length > 0 &&
      swCbcStage.genericEntries.every((e) => e.title.length > 0 && e.explanation.length > 0)
  );

  const swLabels = getLessonPlanLabels('sw');
  const swDocHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: swPlan,
      langMode: 'sw',
      schoolName: 'GS KIGALI',
      teacherName: 'Mwalimu Amina',
      previewResponsive: true,
      template: defaultTemplate
    })
  );
  const swDesktopHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: swPlan,
      langMode: 'sw',
      schoolName: 'GS KIGALI',
      teacherName: 'Mwalimu Amina',
      previewResponsive: false,
      template: defaultTemplate
    })
  );
  const swPrintHtml = await buildMultiCopyPrintHtml({
    elementHtml: swDesktopHtml,
    title: 'Mpango wa Somo Test',
    orientation: 'portrait',
    htmlLang: 'sw',
    copies: 1,
    copyHeaderTemplate: swUi.copyHeaderLabel
  });
  const swDocxBytes = await buildLessonPlanWordBytes(swPlan, 'Mwalimu Amina', 'GS KIGALI', 'sw', {
    copies: 1,
    template: defaultTemplate
  });
  const swDocxXml = strFromU8(unzipSync(swDocxBytes)['word/document.xml']);
  assert(
    'Kiswahili exports render correctly in Preview, Print HTML, and Word (.docx) without reintroducing Education Level',
    swLabels.docTitle === 'MPANGO WA SOMO' &&
      swDocHtml.includes('MPANGO WA SOMO') &&
      swDocHtml.includes('Mahali pa Somo') &&
      swDocHtml.includes('Darasani') &&
      swDocHtml.includes('Shughuli za Mwalimu') &&
      swDocHtml.includes('Shughuli za Wanafunzi') &&
      swDocHtml.includes('Tathmini ya Mwalimu') &&
      swDocHtml.includes('Utangulizi') &&
      swDocHtml.includes('Uendelezaji') &&
      swDocHtml.includes('Hitimisho') &&
      swPrintHtml.includes('<html lang="sw">') &&
      swPrintHtml.includes('MPANGO WA SOMO') &&
      swDocxXml.includes('MPANGO WA SOMO') &&
      swDocxXml.includes('Shughuli za Mwalimu') &&
      swDocxXml.includes('Umahiri wa Jumla') &&
      swDocxXml.includes('Tathmini ya Mwalimu') &&
      !swDocxXml.includes('Education Level') &&
      !swDocHtml.includes('Education Level')
  );

  const swEditorHtml = renderToStaticMarkup(
    React.createElement(
      AuthProvider,
      null,
      React.createElement(CreateLessonPlanView, {
        initialPlan: swPlan,
        onSavePlan: async () => ({ success: true }),
        onPrintPreview: () => {},
        onCancelOrNew: () => {}
      })
    )
  );
  assert(
    'CreateLessonPlanView renders Kiswahili option, localized labels, and still hides Activities Bank & Auto-Number for teachers',
    swEditorHtml.includes('Kiswahili') &&
      swEditorHtml.includes('Mahali pa Somo') &&
      swEditorHtml.includes('Tengeneza') &&
      !swEditorHtml.includes('General Teaching and Learning Activities Bank') &&
      !swEditorHtml.includes('auto-number-activities-btn')
  );

  const apiSrc = fs.readFileSync(path.resolve('server/lessonTranslationApi.ts'), 'utf8');
  assert(
    'lessonTranslationApi supports Kiswahili (sw) and PrintLessonPlanModal includes SW button',
    apiSrc.includes("new Set<string>(['en', 'rw', 'fr', 'sw'])") &&
      apiSrc.includes("sw: 'Kiswahili (Swahili)'") &&
      fs.readFileSync(path.resolve('src/components/PrintLessonPlanModal.tsx'), 'utf8').includes("handleLangModeChange('sw')")
  );

  // 14. Structured Special Educational Needs (5 categories + integer counts >= 1 + export parity)
  assert(
    'SPECIAL_NEEDS_CATEGORIES defines the exact 5 categories in canonical order',
    SPECIAL_NEEDS_CATEGORIES.length === 5 &&
      SPECIAL_NEEDS_CATEGORIES.map((c) => c.label).join('|') ===
        'Visual impairment|Hearing impairment|Physical disabilities / mobility difficulties|Intellectual disabilities|Specific learning difficulties'
  );

  const senSelections = [
    { categoryId: 'specific_learning_difficulties' as const, count: 3 },
    { categoryId: 'visual_impairment' as const, count: 2 },
    { categoryId: 'hearing_impairment' as const, count: 1 }
  ];
  const expectedSenSentence =
    'Visual impairment – 2 learners; Hearing impairment – 1 learner; Specific learning difficulties – 3 learners.';
  assert(
    'formatSpecialNeedsSelections produces exact required English sentence with singular/plural and canonical order',
    formatSpecialNeedsSelections(senSelections) === expectedSenSentence
  );

  assert(
    'normalizeSpecialNeedsCount and normalizeSpecialNeedsSelections enforce integers >= 1 and drop invalid/zero/negative entries',
    normalizeSpecialNeedsCount(0) === null &&
      normalizeSpecialNeedsCount(-3) === null &&
      normalizeSpecialNeedsCount('') === null &&
      normalizeSpecialNeedsCount('abc') === null &&
      normalizeSpecialNeedsCount(2.9) === 2 &&
      normalizeSpecialNeedsCount('4') === 4 &&
      normalizeSpecialNeedsSelections([
        { categoryId: 'visual_impairment', count: 0 },
        { categoryId: 'hearing_impairment', count: -2 },
        { categoryId: 'intellectual_disabilities', count: 2.8 },
        { categoryId: 'intellectual_disabilities', count: 5 }
      ]).length === 1 &&
      formatSpecialNeedsSelections([
        { categoryId: 'visual_impairment', count: 0 },
        { categoryId: 'hearing_impairment', count: -2 },
        { categoryId: 'intellectual_disabilities', count: 2.8 },
        { categoryId: 'intellectual_disabilities', count: 5 }
      ]) === 'Intellectual disabilities – 5 learners.'
  );

  const updatedAfterRemove = senSelections.filter((s) => s.categoryId !== 'hearing_impairment');
  assert(
    'Removing a category excludes it completely from formatted output; empty selection falls back cleanly',
    formatSpecialNeedsSelections(updatedAfterRemove) ===
      'Visual impairment – 2 learners; Specific learning difficulties – 3 learners.' &&
      formatSpecialNeedsSelections([]) === '' &&
      resolveSpecialNeedsDisplayText({ specialNeedsCategories: [], specialNeedsLearners: '' }) === '' &&
      resolveSpecialNeedsDisplayText({
        specialNeedsCategories: [],
        specialNeedsLearners: 'Legacy custom note: 2 learners seated in front.'
      }) === 'Legacy custom note: 2 learners seated in front.'
  );

  // Parse round-trip
  const parsedSen = parseSpecialNeedsFromText(expectedSenSentence);
  assert(
    'parseSpecialNeedsFromText restores structured selections accurately from formatted sentence',
    parsedSen.length === 3 &&
      parsedSen[0].categoryId === 'visual_impairment' &&
      parsedSen[0].count === 2 &&
      parsedSen[1].categoryId === 'hearing_impairment' &&
      parsedSen[1].count === 1 &&
      parsedSen[2].categoryId === 'specific_learning_difficulties' &&
      parsedSen[2].count === 3
  );

  // Save & Reload persistence using temporary localStorage polyfill
  const memMap = new Map<string, string>();
  const origLocalStorage = (globalThis as any).localStorage;
  (globalThis as any).localStorage = {
    getItem: (k: string) => (memMap.has(k) ? memMap.get(k)! : null),
    setItem: (k: string, v: string) => memMap.set(k, v),
    removeItem: (k: string) => memMap.delete(k)
  };
  try {
    const senTestUid = 'sen-test-teacher';
    const senPlan: LessonPlan = {
      ...richPlan,
      id: 'sen-test-plan-1',
      ownerUid: senTestUid,
      specialNeedsCategories: normalizeSpecialNeedsSelections(senSelections),
      specialNeedsLearners: formatSpecialNeedsSelections(senSelections)
    };
    const saveRes = saveLessonPlanLocal(senPlan, senTestUid);
    const reloadedPlan = getSavedLessonPlans(senTestUid).find((p) => p.id === 'sen-test-plan-1');
    assert(
      'Saving and reloading a LessonPlan preserves structured specialNeedsCategories and formatted text',
      saveRes.success &&
        Boolean(reloadedPlan) &&
        reloadedPlan!.specialNeedsCategories?.length === 3 &&
        reloadedPlan!.specialNeedsLearners === expectedSenSentence &&
        resolveSpecialNeedsDisplayText(reloadedPlan!) === expectedSenSentence
    );

    // Modify count on reopen & re-save
    const editedPlan: LessonPlan = {
      ...reloadedPlan!,
      specialNeedsCategories: [
        { categoryId: 'visual_impairment', count: 4 },
        { categoryId: 'physical_mobility', count: 1 }
      ],
      specialNeedsLearners: formatSpecialNeedsSelections([
        { categoryId: 'visual_impairment', count: 4 },
        { categoryId: 'physical_mobility', count: 1 }
      ])
    };
    saveLessonPlanLocal(editedPlan, senTestUid);
    const reloadedEdited = getSavedLessonPlans(senTestUid).find((p) => p.id === 'sen-test-plan-1');
    assert(
      'Updating counts and categories after reopen persists cleanly on re-save',
      reloadedEdited!.specialNeedsCategories?.length === 2 &&
        resolveSpecialNeedsDisplayText(reloadedEdited!) ===
          'Visual impairment – 4 learners; Physical disabilities / mobility difficulties – 1 learner.'
    );
  } finally {
    if (origLocalStorage === undefined) {
      delete (globalThis as any).localStorage;
    } else {
      (globalThis as any).localStorage = origLocalStorage;
    }
  }

  // CreateLessonPlanView UI test: shows all 5 categories, count input ONLY for selected categories, formatted preview
  const senPlanForUi: LessonPlan = {
    ...richPlan,
    specialNeedsCategories: normalizeSpecialNeedsSelections(senSelections),
    specialNeedsLearners: '' // verify resolveSpecialNeedsDisplayText works even if legacy string is blank
  };
  const senEditorHtml = renderToStaticMarkup(
    React.createElement(
      AuthProvider,
      null,
      React.createElement(CreateLessonPlanView, {
        initialPlan: senPlanForUi,
        onSavePlan: async () => ({ success: true }),
        onPrintPreview: () => {},
        onCancelOrNew: () => {}
      })
    )
  );
  assert(
    'CreateLessonPlanView renders all 5 SEN checkboxes, shows learner count inputs ONLY for checked categories, and previews exact sentence',
    senEditorHtml.includes('data-testid="sen-categories-selector"') &&
      senEditorHtml.includes('data-testid="sen-checkbox-visual_impairment"') &&
      senEditorHtml.includes('data-testid="sen-checkbox-hearing_impairment"') &&
      senEditorHtml.includes('data-testid="sen-checkbox-physical_mobility"') &&
      senEditorHtml.includes('data-testid="sen-checkbox-intellectual_disabilities"') &&
      senEditorHtml.includes('data-testid="sen-checkbox-specific_learning_difficulties"') &&
      senEditorHtml.includes('data-testid="sen-count-visual_impairment"') &&
      senEditorHtml.includes('data-testid="sen-count-hearing_impairment"') &&
      senEditorHtml.includes('data-testid="sen-count-specific_learning_difficulties"') &&
      !senEditorHtml.includes('data-testid="sen-count-physical_mobility"') &&
      !senEditorHtml.includes('data-testid="sen-count-intellectual_disabilities"') &&
      senEditorHtml.includes(expectedSenSentence)
  );

  // Preview, Print HTML & Word (.docx) export parity (unselected categories must NEVER appear)
  const senPreviewHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: senPlanForUi,
      langMode: 'en',
      schoolName: senPlanForUi.schoolName,
      teacherName: senPlanForUi.teacherName,
      template: defaultTemplate
    })
  );
  const senPrintHtml = await buildMultiCopyPrintHtml({
    elementHtml: senPreviewHtml,
    title: 'SEN Test Print',
    orientation: 'portrait',
    htmlLang: 'en',
    copies: 1,
    copyHeaderTemplate: 'Copy {current} of {total}'
  });
  const senDocxBytes = await buildLessonPlanWordBytes(
    senPlanForUi,
    senPlanForUi.teacherName,
    senPlanForUi.schoolName,
    'en',
    { copies: 1, template: defaultTemplate }
  );
  const senDocxXml = strFromU8(unzipSync(senDocxBytes)['word/document.xml']);
  assert(
    'Final Document Preview, Print HTML & Word (.docx) show exact SEN sentence and omit unselected categories',
    senPreviewHtml.includes(expectedSenSentence) &&
      !senPreviewHtml.includes('Physical disabilities / mobility difficulties') &&
      !senPreviewHtml.includes('Intellectual disabilities') &&
      senPrintHtml.includes(expectedSenSentence) &&
      senDocxXml.includes(expectedSenSentence) &&
      !senDocxXml.includes('Physical disabilities / mobility difficulties') &&
      !senDocxXml.includes('Intellectual disabilities')
  );

  // Blank SEN plan shows standard empty marker and zero categories
  const emptySenPreviewHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: { ...richPlan, specialNeedsCategories: [], specialNeedsLearners: '' },
      langMode: 'en',
      schoolName: richPlan.schoolName,
      teacherName: richPlan.teacherName,
      template: defaultTemplate
    })
  );
  assert(
    'Final Lesson Plan with no selected SEN category shows none of the 5 category names',
    !emptySenPreviewHtml.includes('Visual impairment') &&
      !emptySenPreviewHtml.includes('Hearing impairment') &&
      !emptySenPreviewHtml.includes('Physical disabilities / mobility difficulties') &&
      !emptySenPreviewHtml.includes('Intellectual disabilities') &&
      !emptySenPreviewHtml.includes('Specific learning difficulties')
  );

  console.log('===========================================================');
  console.log('ALL THREE-STAGE + AUTOMATIC CBC + KISWAHILI + SEN TESTS PASSED!');
  console.log('===========================================================');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
