/**
 * Consolidated Feature Verification Suite
 * Preserves 100% of assertions from:
 *  - test/generalActivitiesBank.test.ts
 *  - test/ikinyarwandaP1Curriculum.test.ts
 *  - test/lessonPlanTemplateDesigner.test.ts
 *  - test/lessonPlanThreeStageCbc.test.ts
 *  - test/nurseryReportCardLayout.test.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { unzipSync, strFromU8 } from 'fflate';
import { SAMPLE_SUBJECTS_TIMETABLE_ENTRY, StorageLike, applyActivityBankEntryToLessonPlan, buildEmptyActivitySelection, buildFullActivitySelection, createBlankActivityBankEntry, createEntryFromLessonPlan, deleteActivityBankEntry, formatNumberedSteps, loadActivityBankEntries, parseNumberedSteps, renumberActivityText, saveActivityBankEntry, createEmptyLessonPlan, buildAllBaselineCurriculumUnits, buildIkinyarwandaP1CurriculumUnits, buildIkinyarwandaP2CurriculumUnits, buildP4EnglishCurriculumUnits, buildMathematicsP1CurriculumUnits, buildSocialStudiesP1CurriculumUnits, buildSetP1CurriculumUnits, buildFrenchP1CurriculumUnits, getOfficialSubjectsForGrade, filterCurriculumUnits, generateCbcLessonPlanOutline, getCurriculumLessonPageRef, getIkinyarwandaP2SupplementaryInfo, isIkinyarwandaP2Unit, normalizeCurriculumTermKey, sortCurriculumLessons, sortCurriculumUnits, parseBulkUnitsText, buildBulkUnitImportPlan, parseBulkLessonsText, buildBulkLessonsUpdatePlan, removeLessonFromUnitPure, updateLessonInUnitPure, SPECIAL_NEEDS_CATEGORIES, formatSpecialNeedsSelections, getFixedStageLabel, normalizeLessonPlanStages, normalizeSpecialNeedsCount, normalizeSpecialNeedsSelections, parseSpecialNeedsFromText, resolveSpecialNeedsDisplayText, saveLessonPlanLocal, getSavedLessonPlans, type LessonPlan } from '../src/services/lessonPlanStorageService';
import { buildLessonPlanWordBytes, buildMultiCopyPrintHtml, getLessonPlanLabels } from '../src/services/lessonPlanExportService';
import { LessonPlanDocument } from '../src/components/PrintLessonPlanModal';
import { AuthContext, AuthContextType, AuthProvider } from '../src/context/AuthContext';
import { WebsiteDesignProvider } from '../src/context/WebsiteDesignContext';
import { CreateLessonPlanView, GeneralActivitiesBankPanel } from '../src/views/CreateLessonPlanView';
import { AdminDashboardView, AdminActivitiesBankTab } from '../src/views/AdminDashboardView';
import { buildNativeCurriculumDisplayMap, clearClientTranslationCache, curriculumUnitsNeedTranslation, localizeAssessmentLabel, localizeSubjectLabel, localizeUnitCode, translateCurriculumDisplayMap, LESSON_PLAN_LANGUAGE_OPTIONS, extractTranslatablePlanSegments, getLessonPlanUiStrings, getStandardStageName, localizeTermLabel } from '../src/services/lessonPlanTranslationService';
import { addCustomSectionBlock, applyCbcDisplayModeToTemplate, applyTableBordersPreset, buildCellInlineStyle, cloneTemplateConfig, createDefaultLessonPlanTemplate, deleteCustomSectionBlock, deleteTableColumn, deleteTableRow, deleteTemplateLabel, duplicateCustomOrCoreSectionBlock, duplicateTableRow, getCachedTemplateSync, insertTableColumn, insertTableRow, mergeSelectedCells, moveCellContent, moveTableColumn, moveTableRow, moveTemplateSection, resetLessonPlanTemplateToDefault, resizeTableColumn, resizeTableRowHeight, resolveTemplateLabel, saveLessonPlanTemplate, setTableColumnAlignment, setTableColumnBounds, setTableRowMinHeight, splitTableCell, unmergeTableCell, validateAndNormalizeTemplate, getSamplePreviewLessonPlan, detectLessonVenueLanguage, getLessonVenueFieldLabel, getLessonVenueOptions } from '../src/services/lessonPlanTemplateService';
import { formatAutomaticCbcForStage, DEFAULT_CBC_LIBRARY_ITEMS, formatAutomaticCbcColumn, selectAutomaticCbcContent } from '../src/services/cbcCompetencesService';
import { AdminLessonPlanTemplateDesigner } from '../src/components/AdminLessonPlanTemplateDesigner';
import { LanguageProvider } from '../src/i18n/LanguageContext';
import { NurseryReportCardDocument } from '../src/components/NurseryReportCardDocument';
import { NurseryStudent, NurserySchoolInfo, StudentTermAssessment } from '../src/types/nurseryReport';

async function runGeneralActivitiesBankSuite() {
function assert(name: string, cond: boolean, detail?: string) {
  if (!cond) {
    throw new Error(`[FAIL] ${name}${detail ? ` — ${detail}` : ''}`);
  }
  console.log(`[PASS] ${name}`);
}

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => {
      map.set(k, v);
    }
  };
}

async function run() {
  console.log('===========================================================');
  console.log('GENERAL ACTIVITIES BANK VERIFICATION SUITE');
  console.log('===========================================================');

  // 1. Sample entry matches user prompt verbatim
  const s = SAMPLE_SUBJECTS_TIMETABLE_ENTRY;
  assert(
    'Sample preset matches verbatim description, timings, and step counts',
    s.description ===
      'Learners practice naming school subjects and describing their daily class timetables through interactive group activities.' &&
      s.stages.introduction.timing === '5 min' &&
      s.stages.introduction.teacherSteps.length === 2 &&
      s.stages.introduction.learnerSteps.length === 2 &&
      s.stages.development.timing === '30 min' &&
      s.stages.development.teacherSteps.length === 4 &&
      s.stages.development.learnerSteps.length === 4 &&
      s.stages.conclusion.timing === '5 min' &&
      s.stages.conclusion.teacherSteps.length === 2 &&
      s.stages.conclusion.learnerSteps.length === 2 &&
      s.stages.introduction.teacherSteps[0] ===
        'The teacher greets the class and asks them to name their favorite school activities.' &&
      s.stages.conclusion.learnerSteps[1] ===
        'The learners copy the homework assignment into their notebooks before leaving the class.'
  );

  // 2. Numbering helpers prevent duplicate prefixes and renumber cleanly
  const messy = '1. First step\n3) Second step\n- Third step\n1. 1. Fourth step\n\n• Fifth step';
  const parsed = parseNumberedSteps(messy);
  const renumbered = renumberActivityText(messy);
  assert(
    'parseNumberedSteps & renumberActivityText strip duplicate prefixes and renumber 1..N',
    parsed.length === 5 &&
      renumbered === '1. First step\n2. Second step\n3. Third step\n4. Fourth step\n5. Fifth step' &&
      formatNumberedSteps(['Alpha', '', 'Beta']) === '1. Alpha\n2. Beta'
  );

  // 3. Full Add to Lesson Plan (replace mode) preserves existing plan metadata
  const basePlan = {
    ...createEmptyLessonPlan(),
    schoolName: 'GS KIGALI',
    teacherName: 'Alice Uwimana',
    subject: 'English',
    classGrade: 'P4',
    unitNo: 'Unit 1',
    unitTitle: 'OUR SCHOOL',
    unitTopic: 'OUR SCHOOL',
    lessonTitle: 'Talking about subjects and timetable'
  };
  const appliedFull = applyActivityBankEntryToLessonPlan(basePlan, s, buildFullActivitySelection(s), 'replace', 'en');
  const intro = appliedFull.stages.find((st) => st.stageKey === 'introduction')!;
  const dev = appliedFull.stages.find((st) => st.stageKey === 'development')!;
  const concl = appliedFull.stages.find((st) => st.stageKey === 'conclusion')!;

  assert(
    'Full Add to Lesson Plan sets timings, description, independent 1..N numbering per stage & role, and keeps metadata intact',
    appliedFull.schoolName === 'GS KIGALI' &&
      appliedFull.teacherName === 'Alice Uwimana' &&
      appliedFull.lessonTitle === 'Talking about subjects and timetable' &&
      appliedFull.activitiesDescription === s.description &&
      intro.duration === '5 min' &&
      dev.duration === '30 min' &&
      concl.duration === '5 min' &&
      intro.teacherActivities.startsWith('1. The teacher greets the class') &&
      intro.teacherActivities.includes('\n2. The teacher displays a flashcard') &&
      intro.learnerActivities.startsWith('1. The learners greet the teacher') &&
      dev.teacherActivities.includes('\n4. The teacher assigns a pair work activity') &&
      dev.learnerActivities.includes('\n4. The learners work in pairs') &&
      concl.teacherActivities.startsWith('1. The teacher asks individual learners') &&
      concl.learnerActivities.startsWith('1. The learners state their favorite')
  );

  // 4. Partial selection starts numbering at 1
  const partialSel = buildEmptyActivitySelection();
  partialSel.stages.development.teacherIndices = [1, 3];
  partialSel.stages.development.learnerIndices = [2];
  const appliedPartial = applyActivityBankEntryToLessonPlan(basePlan, s, partialSel, 'replace', 'en');
  const pDev = appliedPartial.stages.find((st) => st.stageKey === 'development')!;
  assert(
    'Partial selection picks only selected steps and numbers independently starting at 1',
    pDev.teacherActivities ===
      '1. The teacher pronounces the names of various school subjects clearly for pronunciation practice.\n2. The teacher assigns a pair work activity to practice asking about subject timetables.' &&
      pDev.learnerActivities ===
        '1. The learners answer the questions by reading the correct times from the timetable.'
  );

  // 5. Append mode continues sequential numbering cleanly
  const appendSel = buildEmptyActivitySelection();
  appendSel.stages.introduction.teacherIndices = [0];
  appendSel.stages.introduction.learnerIndices = [1];
  const appended = applyActivityBankEntryToLessonPlan(appliedFull, s, appendSel, 'append', 'en');
  const aIntro = appended.stages.find((st) => st.stageKey === 'introduction')!;
  assert(
    'Append mode continues sequential numbering (1, 2, 3) without duplicate numbers',
    aIntro.teacherActivities.split('\n').length === 3 &&
      aIntro.teacherActivities.split('\n')[2].startsWith('3. The teacher greets the class') &&
      aIntro.learnerActivities.split('\n').length === 3 &&
      aIntro.learnerActivities.split('\n')[2].startsWith('3. The learners look at the flashcard')
  );

  // 6. Add, Edit, Save, Reload & Delete custom presets in storage
  const storage = createMemoryStorage();
  const custom = createBlankActivityBankEntry('Science Group Experiment');
  custom.description = 'Hands-on observation in small groups.';
  custom.stages.introduction.timing = '7 min';
  custom.stages.introduction.teacherSteps = ['Show plant sample.', 'Ask guiding question.'];
  custom.stages.introduction.learnerSteps = ['Observe sample.'];
  saveActivityBankEntry(custom, storage);

  // Edit step & delete first step -> re-check reload
  custom.stages.introduction.teacherSteps.splice(0, 1);
  custom.stages.introduction.teacherSteps.push('Write hypotheses on board.');
  saveActivityBankEntry(custom, storage);

  const reloaded = loadActivityBankEntries(storage);
  const foundCustom = reloaded.find((e) => e.id === custom.id);
  assert(
    'Custom preset Add, Edit, Delete step, Save & Reload persist accurately alongside sample preset',
    reloaded.length === 2 &&
      Boolean(foundCustom) &&
      foundCustom!.stages.introduction.timing === '7 min' &&
      foundCustom!.stages.introduction.teacherSteps.length === 2 &&
      foundCustom!.stages.introduction.teacherSteps[0] === 'Ask guiding question.' &&
      foundCustom!.stages.introduction.teacherSteps[1] === 'Write hypotheses on board.'
  );

  // Save directly from LessonPlan into reusable Bank
  const savedFromPlan = createEntryFromLessonPlan(appliedFull, 'My Timetable Lesson Activities');
  saveActivityBankEntry(savedFromPlan, storage);
  const afterPlanSave = loadActivityBankEntries(storage);
  assert(
    'Save current LessonPlan activities into Bank preserves description, timings, and all steps cleanly',
    afterPlanSave.length === 3 &&
      afterPlanSave.find((e) => e.id === savedFromPlan.id)?.stages.development.teacherSteps.length === 4
  );

  // Delete custom preset
  const afterDelete = deleteActivityBankEntry(custom.id, storage);
  assert(
    'Delete custom preset removes it permanently without affecting built-in sample preset',
    !afterDelete.some((e) => e.id === custom.id) && afterDelete.some((e) => e.id === s.id)
  );

  // 7. Export parity: Desktop Preview, Mobile Preview, Print HTML & editable Word (.docx)
  const desktopHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: appliedFull,
      langMode: 'en',
      schoolName: appliedFull.schoolName,
      teacherName: appliedFull.teacherName,
      previewResponsive: false
    })
  );
  const mobileHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: appliedFull,
      langMode: 'en',
      schoolName: appliedFull.schoolName,
      teacherName: appliedFull.teacherName,
      previewResponsive: true
    })
  );
  const printHtml = await buildMultiCopyPrintHtml({
    elementHtml: desktopHtml,
    title: 'Activities Bank Print Test',
    orientation: 'portrait',
    htmlLang: 'en',
    copies: 1,
    copyHeaderTemplate: 'Copy {current} of {total}'
  });
  const docxBytes = await buildLessonPlanWordBytes(appliedFull, appliedFull.teacherName, appliedFull.schoolName, 'en', {
    copies: 1
  });
  const docxXml = strFromU8(unzipSync(docxBytes)['word/document.xml']);

  // Existing LessonPlan without activitiesDescription renders zero description block
  const emptyDescHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: basePlan,
      langMode: 'en',
      schoolName: basePlan.schoolName,
      teacherName: basePlan.teacherName,
      previewResponsive: false
    })
  );

  const tableCount = (desktopHtml.match(/<table\b/g) || []).length;
  assert(
    'Numbered activities & description export cleanly into Desktop, Mobile, Print HTML & editable Word .docx keeping exact 4 tables',
    tableCount === 4 &&
      desktopHtml.includes('doc-activities-description') &&
      !emptyDescHtml.includes('doc-activities-description') &&
      desktopHtml.includes(s.description) &&
      desktopHtml.includes('1. The teacher greets the class') &&
      desktopHtml.includes('4. The teacher assigns a pair work activity') &&
      mobileHtml.includes(s.description) &&
      mobileHtml.includes('1. The learners copy') === false &&
      mobileHtml.includes('2. The learners copy the homework assignment') &&
      printHtml.includes(s.description) &&
      docxXml.includes(s.description) &&
      docxXml.includes('1. The teacher greets the class') &&
      docxXml.includes('4. The learners work in pairs') &&
      docxXml.includes('2. The learners copy the homework assignment') &&
      docxXml.includes('<w:p')
  );

  // 8. Architectural separation & UI wiring check
  const editorSrc = fs.readFileSync(path.resolve('src/views/CreateLessonPlanView.tsx'), 'utf8');
  const rulesSrc = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
  const adminSrc = fs.readFileSync(path.resolve('src/views/AdminDashboardView.tsx'), 'utf8');
  const createViewBody = editorSrc.slice(
    editorSrc.indexOf('export const CreateLessonPlanView'),
    editorSrc.indexOf('export const GeneralActivitiesBankPanel')
  );
  assert(
    'CreateLessonPlanView no longer mounts GeneralActivitiesBankPanel or Auto-Number; both live exclusively inside AdminDashboardView',
    !createViewBody.includes('<GeneralActivitiesBankPanel') &&
      !createViewBody.includes('auto-number-activities-btn') &&
      !editorSrc.includes('activitiesDescriptionInput') &&
      !editorSrc.includes('d-duration-') &&
      !editorSrc.includes('m-duration-') &&
      editorSrc.includes('onPrintPreview(generatedPlan)') &&
      editorSrc.includes('bank-add-to-lesson-plan-btn') &&
      editorSrc.includes('bank-edit-preset-btn') &&
      editorSrc.includes('bank-save-edit-btn') &&
      editorSrc.includes('bank-delete-preset-btn') &&
      editorSrc.includes('bank-save-from-plan-btn') &&
      adminSrc.includes('admin-tab-activities-bank') &&
      adminSrc.includes('<AdminActivitiesBankTab') &&
      adminSrc.includes('<GeneralActivitiesBankPanel') &&
      adminSrc.includes('auto-number-activities-btn')
  );

  // 9. Role-Based Admin vs. Teacher Access Control Tests (defense-in-depth)
  const makeAuthValue = (overrides: Partial<AuthContextType>): AuthContextType => ({
    user: null,
    isAdmin: false,
    isLoading: false,
    signIn: async () => ({ success: false, error: 'Not configured' }),
    signInWithGoogle: async () => ({ success: false, error: 'Not configured' }),
    signOutUser: async () => {},
    sendResetEmail: async () => ({ success: false, error: 'Not configured' }),
    refreshProfile: async () => {},
    ensureAuthSession: () => {},
    ...overrides
  });

  const teacherAuth = makeAuthValue({ user: null, isAdmin: false });
  const activeNonAdminTeacherAuth = makeAuthValue({
    user: {
      uid: 'active-teacher-uid',
      email: 'teacher@isezerano.online',
      displayName: 'Active Teacher',
      // Simulates an active non-admin account session where AuthContext enforces isAdmin === false
      role: 'teacher' as unknown as 'admin',
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z'
    },
    isAdmin: false
  });
  const verifiedAdminAuth = makeAuthValue({
    user: {
      uid: 'verified-admin-uid',
      email: 'twizerefelix90@gmail.com',
      displayName: 'Verified Admin',
      role: 'admin',
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z'
    },
    isAdmin: true
  });

  const forbiddenTeacherStrings = [
    'general-activities-bank-panel',
    'activities-bank-toggle',
    'General Teaching and Learning Activities Bank',
    'reusable set(s)',
    'Save Plan Steps to Bank',
    'bank-save-from-plan-btn',
    'activity-bank-select',
    'School Subjects &amp; Daily Timetable',
    'School Subjects & Daily Timetable',
    'Edit Set',
    'New Set',
    'Reset Sample',
    'Select All',
    'Replace selected stages',
    'Append &amp; renumber',
    'Add to Lesson Plan',
    'bank-add-to-lesson-plan-btn',
    'auto-number-activities-btn',
    'Auto-Number (1, 2, 3...)'
  ];

  // 9a. CreateLessonPlanView (Teacher page) MUST hide Activity Bank & Auto-Number for ALL roles:
  // unauthenticated Teacher, active non-admin Teacher, AND even signed-in Admin viewing the Teacher page!
  const renderTeacherPage = (authValue: AuthContextType) =>
    renderToStaticMarkup(
      React.createElement(
        AuthContext.Provider,
        { value: authValue },
        React.createElement(CreateLessonPlanView, {
          initialPlan: appliedFull,
          onSavePlan: async () => ({ success: true }),
          onPrintPreview: () => {},
          onCancelOrNew: () => {}
        })
      )
    );

  const unauthTeacherHtml = renderTeacherPage(teacherAuth);
  const activeTeacherHtml = renderTeacherPage(activeNonAdminTeacherAuth);
  const adminOnTeacherPageHtml = renderTeacherPage(verifiedAdminAuth);

  const leakedUnauth = forbiddenTeacherStrings.filter((token) => unauthTeacherHtml.includes(token));
  const leakedActiveTeacher = forbiddenTeacherStrings.filter((token) => activeTeacherHtml.includes(token));
  const leakedOnAdminPreview = forbiddenTeacherStrings.filter((token) => adminOnTeacherPageHtml.includes(token));

  assert(
    'CreateLessonPlanView shows ZERO Activity Bank or Auto-Number UI for unauthenticated Teacher, active non-admin Teacher, AND Admin viewing the Teacher page while preserving 3-stage lesson form',
    leakedUnauth.length === 0 &&
      leakedActiveTeacher.length === 0 &&
      leakedOnAdminPreview.length === 0 &&
      activeTeacherHtml.includes('lesson-stages-mobile-cards') &&
      activeTeacherHtml.includes('lesson-fixed-stages-table') &&
      activeTeacherHtml.includes('Introduction') &&
      activeTeacherHtml.includes('Development') &&
      activeTeacherHtml.includes('Conclusion'),
    `Leaked — unauth: [${leakedUnauth.join(', ')}] | teacher: [${leakedActiveTeacher.join(', ')}] | adminOnTeacherPage: [${leakedOnAdminPreview.join(', ')}]`
  );

  // 9b. Direct render of AdminActivitiesBankTab, GeneralActivitiesBankPanel & AdminDashboardView as Teacher MUST be blocked
  const directPanelTeacherHtml = renderToStaticMarkup(
    React.createElement(
      AuthContext.Provider,
      { value: activeNonAdminTeacherAuth },
      React.createElement(GeneralActivitiesBankPanel, {
        currentPlan: appliedFull,
        stageLabels: {
          introduction: 'Introduction',
          development: 'Development',
          conclusion: 'Conclusion'
        },
        defaultOpen: true,
        onApplyToLessonPlan: () => {
          throw new Error('Teacher must never trigger onApplyToLessonPlan');
        }
      })
    )
  );
  const directAdminTabTeacherHtml = renderToStaticMarkup(
    React.createElement(
      AuthContext.Provider,
      { value: activeNonAdminTeacherAuth },
      React.createElement(AdminActivitiesBankTab)
    )
  );
  const adminDashboardTeacherHtml = renderToStaticMarkup(
    React.createElement(
      AuthContext.Provider,
      { value: activeNonAdminTeacherAuth },
      React.createElement(
        WebsiteDesignProvider,
        null,
        React.createElement(AdminDashboardView, { onNavigate: () => {} })
      )
    )
  );
  assert(
    'Active non-admin Teacher gets empty markup (null) on direct GeneralActivitiesBankPanel/AdminActivitiesBankTab and Access Restricted on AdminDashboardView',
    directPanelTeacherHtml === '' &&
      directAdminTabTeacherHtml === '' &&
      adminDashboardTeacherHtml.includes('Access Restricted') &&
      !adminDashboardTeacherHtml.includes('admin-tab-activities-bank') &&
      !adminDashboardTeacherHtml.includes('General Teaching and Learning Activities Bank')
  );

  // 9c. Verified Admin (isAdmin=true) sees full Activities Bank tab in AdminDashboardView AND full controls inside AdminActivitiesBankTab
  const adminDashboardAdminHtml = renderToStaticMarkup(
    React.createElement(
      AuthContext.Provider,
      { value: verifiedAdminAuth },
      React.createElement(
        WebsiteDesignProvider,
        null,
        React.createElement(AdminDashboardView, { onNavigate: () => {} })
      )
    )
  );
  const adminActivitiesTabHtml = renderToStaticMarkup(
    React.createElement(
      AuthContext.Provider,
      { value: verifiedAdminAuth },
      React.createElement(AdminActivitiesBankTab)
    )
  );
  assert(
    'Verified Admin (isAdmin=true) sees Activities Bank tab in AdminDashboardView and complete Bank + sample preset + Auto-Number inside AdminActivitiesBankTab',
    adminDashboardAdminHtml.includes('data-testid="admin-tab-activities-bank"') &&
      adminActivitiesTabHtml.includes('data-testid="admin-activities-bank-section"') &&
      adminActivitiesTabHtml.includes('data-testid="general-activities-bank-panel"') &&
      adminActivitiesTabHtml.includes('General Teaching and Learning Activities Bank') &&
      adminActivitiesTabHtml.includes('1 reusable set(s)') &&
      adminActivitiesTabHtml.includes('School Subjects &amp; Daily Timetable (Sample)') &&
      adminActivitiesTabHtml.includes('Save Plan Steps to Bank') &&
      adminActivitiesTabHtml.includes('Edit Set') &&
      adminActivitiesTabHtml.includes('New Set') &&
      adminActivitiesTabHtml.includes('Reset Sample') &&
      adminActivitiesTabHtml.includes('Select All') &&
      adminActivitiesTabHtml.includes('Replace selected stages') &&
      adminActivitiesTabHtml.includes('Append &amp; renumber') &&
      adminActivitiesTabHtml.includes('Add to Lesson Plan') &&
      adminActivitiesTabHtml.includes('data-testid="auto-number-activities-btn"') &&
      adminActivitiesTabHtml.includes('Auto-Number (1, 2, 3...)')
  );

  // 9d. Handler-level & component-level defense-in-depth source audit + Firestore non-exposure check
  const panelBlock = editorSrc.slice(editorSrc.indexOf('export const GeneralActivitiesBankPanel'));
  const adminTabBlock = adminSrc.slice(adminSrc.indexOf('export const AdminActivitiesBankTab'));
  const requiredGuardedHandlers = [
    'const showNotice = (msg: string) => {\n    if (!isAdmin) return;',
    'const handleSelectEntry = (id: string) => {\n    if (!isAdmin) return;',
    'const toggleStep = (stageKey: ActivityBankStageKey, role: \'teacher\' | \'learner\', idx: number) => {\n    if (!isAdmin) return;',
    'const toggleStageAll = (stageKey: ActivityBankStageKey, checked: boolean) => {\n    if (!isAdmin || !activeEntry) return;',
    'const handleStartEdit = () => {\n    if (!isAdmin || !activeEntry) return;',
    'const handleCreateBlankPreset = () => {\n    if (!isAdmin) return;',
    'const handleSaveCurrentPlanAsPreset = () => {\n    if (!isAdmin) return;',
    'const handleSaveEditedPreset = (saveAsCopy = false) => {\n    if (!isAdmin || !editingEntry) return;',
    'const handleConfirmDelete = (entryId: string) => {\n    if (!isAdmin) return;',
    'const addEditingStep = (stageKey: ActivityBankStageKey, role: \'teacher\' | \'learner\') => {\n    if (!isAdmin) return;',
    'const deleteEditingStep = (stageKey: ActivityBankStageKey, role: \'teacher\' | \'learner\', idx: number) => {\n    if (!isAdmin) return;',
    'const handleApply = () => {\n    if (!isAdmin || !activeEntry) return;'
  ];
  const missingGuards = requiredGuardedHandlers.filter((sig) => !panelBlock.includes(sig));
  assert(
    'AdminActivitiesBankTab handlers, all GeneralActivitiesBankPanel handlers, AdminDashboardView, and localStorage-only boundary pass defense-in-depth audit',
    panelBlock.includes('const { isAdmin } = useAuth();') &&
      panelBlock.includes('if (!isAdmin) {\n    return null;\n  }') &&
      adminTabBlock.includes('if (!isAdmin) {\n    return null;\n  }') &&
      adminTabBlock.includes('const handleApplyActivityBank = (\n    entry: ActivityBankEntry,\n    selection: ActivityBankSelection,\n    mode: \'replace\' | \'append\'\n  ) => {\n    if (!isAdmin) return;') &&
      adminTabBlock.includes('const handleAutoNumberAllStages = () => {\n    if (!isAdmin) return;') &&
      adminTabBlock.includes('const handleSaveWorkingPlan = () => {\n    if (!isAdmin) return;') &&
      missingGuards.length === 0 &&
      adminSrc.includes('if (!isAdmin)') &&
      !/activity.?bank|general.?activit/i.test(rulesSrc),
    missingGuards.length > 0 ? `Missing guards: ${missingGuards.join(' | ')}` : undefined
  );

  console.log('===========================================================');
  console.log('ALL GENERAL ACTIVITIES BANK TESTS PASSED!');
  console.log('===========================================================');
}
  await run();
}

async function runIkinyarwandaP1CurriculumSuite() {
function assert(name: string, cond: boolean, detail?: string) {
  if (!cond) {
    throw new Error(`[FAIL] ${name}${detail ? ` — ${detail}` : ''}`);
  }
  console.log(`[PASS] ${name}`);
}

const EXPECTED: ReadonlyArray<{
  unitNumber: string;
  unitTitle: string;
  lessons: ReadonlyArray<string>;
}> = [
  {
    unitNumber: 'Umutwe wa mbere',
    unitTitle: 'Umuco n’indangagaciro',
    lessons: ['Inyajwi i I', 'Inyajwi u U']
  },
  {
    unitNumber: 'Umutwe wa kabiri',
    unitTitle: 'Isuku',
    lessons: ['Inyajwi o O', 'Inyajwi a A', 'Inyajwi e E', 'Ingombajwi r R', 'Ingombajwi k K', 'Ingombajwi b B']
  },
  {
    unitNumber: 'Umutwe wa gatatu',
    unitTitle: 'Umuryango',
    lessons: ['Ingombajwi n N', 'Ingombajwi m M']
  },
  {
    unitNumber: 'Umutwe wa kane',
    unitTitle: 'Ibidukikije',
    lessons: ['Ingombajwi g G', 'Ingombajwi y Y', 'Ingombajwi t T', 'Ingombajwi z Z']
  },
  {
    unitNumber: 'Umutwe wa gatanu',
    unitTitle: 'Uburenganzira bw’umwana',
    lessons: ['Ingombajwi h H', 'Ingombajwi s S', 'Ingombajwi v V']
  },
  {
    unitNumber: 'Umutwe wa gatandatu',
    unitTitle: 'Kwirinda no gukumira ihohoterwa',
    lessons: ['Ingombajwi w W', 'Ingombajwi c C', 'Ingombajwi d D']
  },
  {
    unitNumber: 'Umutwe wa karindwi',
    unitTitle: 'Inyamaswa zo mu rugo',
    lessons: ['Ingombajwi f F', 'Ingombajwi j J', 'Ingombajwi p P', 'Ingombajwi l L']
  },
  {
    unitNumber: 'Umutwe wa munani',
    unitTitle: 'Indyo yuzuye',
    lessons: ['Igihekane nd Nd', 'Igihekane ng Ng', 'Igihekane ny Ny', 'Igihekane sh Sh']
  },
  {
    unitNumber: 'Umutwe wa kenda',
    unitTitle: 'Kuzigama',
    lessons: ['Igihekane kw Kw', 'Igihekane mb Mb']
  }
];

async function run() {
  console.log('===========================================================');
  console.log('IKINYARWANDA P1 CURRICULUM VERIFICATION SUITE');
  console.log('===========================================================');

  const units = sortCurriculumUnits(buildIkinyarwandaP1CurriculumUnits());
  assert('Ikinyarwanda P1 has exactly 9 units', units.length === 9, `got ${units.length}`);

  const totalLessons = units.reduce((acc, u) => acc + u.lessons.length, 0);
  const totalAssessments = units.reduce(
    (acc, u) => acc + u.lessons.filter((l) => l.entryType === 'assessment').length,
    0
  );
  assert(
    'Ikinyarwanda P1 has exactly 30 lessons and 0 invented assessments',
    totalLessons === 30 && totalAssessments === 0,
    `lessons=${totalLessons}, assessments=${totalAssessments}`
  );

  const unitIds = new Set<string>();
  const lessonIds = new Set<string>();
  for (let i = 0; i < EXPECTED.length; i++) {
    const exp = EXPECTED[i];
    const got = units[i];
    assert(
      `Unit ${i + 1} metadata matches verbatim (${exp.unitNumber}: ${exp.unitTitle})`,
      got.educationLevel === 'Primary' &&
        got.classGrade === 'P1' &&
        got.subject === 'Ikinyarwanda P1' &&
        got.unitNumber === exp.unitNumber &&
        got.unitTitle === exp.unitTitle &&
        !unitIds.has(got.id) &&
        !/\bp\.\s*\d+|\bpage\s*\d+/i.test(`${got.unitNumber} ${got.unitTitle}`)
    );
    unitIds.add(got.id);

    const gotLessons = sortCurriculumLessons(got.lessons);
    assert(
      `Unit ${i + 1} lessons match verbatim (${exp.lessons.length} lessons)`,
      gotLessons.length === exp.lessons.length &&
        gotLessons.every((l, idx) => {
          const ok =
            l.entryType === 'lesson' &&
            l.lessonNumber === '' &&
            l.lessonTitle === exp.lessons[idx] &&
            !lessonIds.has(l.id) &&
            !/\bp\.\s*\d+|\bpage\s*\d+/i.test(l.lessonTitle);
          lessonIds.add(l.id);
          return ok;
        })
    );
  }

  // Deterministic IDs across repeated calls (no duplicates on re-sync)
  const unitsSecond = buildIkinyarwandaP1CurriculumUnits();
  assert(
    'Repeated buildIkinyarwandaP1CurriculumUnits produces identical deterministic IDs',
    unitsSecond.every((u, i) => u.id === units[i].id && u.lessons.every((l, j) => l.id === units[i].lessons[j].id))
  );

  // Existing P4 English baseline untouched & coexists cleanly
  const p4 = buildP4EnglishCurriculumUnits();
  const combined = buildAllBaselineCurriculumUnits();
  const p4Count = p4.length;
  const p4Lessons = p4.reduce((acc, u) => acc + u.lessons.filter((l) => l.entryType !== 'assessment').length, 0);
  const p4Assess = p4.reduce((acc, u) => acc + u.lessons.filter((l) => l.entryType === 'assessment').length, 0);
  assert(
    'P4 English baseline remains intact (10 units, 43 lessons, 10 assessments) alongside Ikinyarwanda P1/P2 and all 4 new P1 REB subjects (64 total units)',
    p4Count === 10 &&
      p4Lessons === 43 &&
      p4Assess === 10 &&
      combined.length === 64 &&
      combined.some((u) => u.subject === 'English' && u.classGrade === 'P4') &&
      combined.some((u) => u.subject === 'Ikinyarwanda P1' && u.classGrade === 'P1') &&
      combined.some((u) => u.subject === 'Ikinyarwanda' && u.classGrade === 'P2') &&
      combined.some((u) => u.subject === 'Mathematics' && u.classGrade === 'P1') &&
      combined.some((u) => u.subject === 'Social and Religious Studies' && u.classGrade === 'P1') &&
      combined.some((u) => u.subject === 'Science and Elementary Technology (SET)' && u.classGrade === 'P1') &&
      combined.some((u) => u.subject === 'French' && u.classGrade === 'P1')
  );

  // Translation preserves Ikinyarwanda P1 titles verbatim when UI language is rw
  const rwDisplay = await translateCurriculumDisplayMap(units, 'rw');
  assert(
    'translateCurriculumDisplayMap keeps Ikinyarwanda P1 subject, unit titles, and lesson titles verbatim in rw',
    rwDisplay.subjects['Ikinyarwanda P1'] === 'Ikinyarwanda P1' &&
      units.every(
        (u) =>
          rwDisplay.units[u.id] === u.unitTitle &&
          u.lessons.every((l) => rwDisplay.lessons[l.id] === l.lessonTitle)
      )
  );

  // End-to-end selection -> LessonPlan -> Desktop, Mobile, Print HTML, Word .docx
  const pickedUnit = units[4]; // Umutwe wa gatanu: Uburenganzira bw’umwana
  const pickedLesson = pickedUnit.lessons[1]; // Ingombajwi s S
  const plan = {
    ...createEmptyLessonPlan(),
    language: 'rw' as const,
    schoolName: 'EP KIGALI',
    teacherName: 'Jean Bosco',
    educationLevel: 'Primary' as const,
    classGrade: pickedUnit.classGrade,
    subject: pickedUnit.subject,
    unitNo: pickedUnit.unitNumber,
    unitTitle: pickedUnit.unitTitle,
    unitTopic: pickedUnit.unitTitle,
    lessonTitle: pickedLesson.lessonTitle,
    curriculumUnitId: pickedUnit.id,
    curriculumLessonId: pickedLesson.id,
    sourceUnitTitle: pickedUnit.unitTitle,
    sourceLessonTitle: pickedLesson.lessonTitle
  };

  const desktopHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan,
      langMode: 'rw',
      schoolName: plan.schoolName,
      teacherName: plan.teacherName,
      previewResponsive: false
    })
  );
  const mobileHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan,
      langMode: 'rw',
      schoolName: plan.schoolName,
      teacherName: plan.teacherName,
      previewResponsive: true
    })
  );
  const printHtml = await buildMultiCopyPrintHtml({
    elementHtml: desktopHtml,
    title: 'Ikinyarwanda P1 Lesson Plan',
    orientation: 'portrait',
    htmlLang: 'rw',
    copies: 1,
    copyHeaderTemplate: 'Copy {current} of {total}'
  });
  const docxBytes = await buildLessonPlanWordBytes(plan, plan.teacherName, plan.schoolName, 'rw', { copies: 1 });
  const docxXml = strFromU8(unzipSync(docxBytes)['word/document.xml']);

  assert(
    'Selected Ikinyarwanda P1 unit & lesson appear accurately in Desktop Preview, Mobile Preview, Print HTML & Word .docx',
    desktopHtml.includes('Ikinyarwanda P1') &&
      desktopHtml.includes('Uburenganzira bw’umwana') &&
      desktopHtml.includes('Ingombajwi s S') &&
      mobileHtml.includes('Ikinyarwanda P1') &&
      mobileHtml.includes('Uburenganzira bw’umwana') &&
      mobileHtml.includes('Ingombajwi s S') &&
      printHtml.includes('Uburenganzira bw’umwana') &&
      printHtml.includes('Ingombajwi s S') &&
      docxXml.includes('Ikinyarwanda P1') &&
      docxXml.includes('Uburenganzira bw’umwana') &&
      docxXml.includes('Ingombajwi s S')
  );

  // UI hooks exist in CreateLessonPlanView & AdminCurriculumManager
  const editorSrc = fs.readFileSync(path.resolve('src/views/CreateLessonPlanView.tsx'), 'utf8');
  const adminCurSrc = fs.readFileSync(path.resolve('src/components/AdminCurriculumManager.tsx'), 'utf8');
  assert(
    'CreateLessonPlanView supports clickable unit accordion & lesson selection; AdminCurriculumManager supports Sync Ikinyarwanda P1 alongside P4 English',
    editorSrc.includes('curriculum-browse-unit-toggle-') &&
      editorSrc.includes('curriculum-browse-lesson-') &&
      editorSrc.includes('expandedBrowseUnitIds') &&
      adminCurSrc.includes('curriculum-sync-ikinyarwanda-p1-btn') &&
      adminCurSrc.includes('curriculum-sync-p4-english-btn')
  );

  // ==================== CURRICULUM FILTERING & TRANSLATION-ERROR FIX ====================
  // 1) Primary + P1 + Ikinyarwanda P1 (no term, Term 1, Igihembwe cya 1) -> exactly 9 units, 30 lessons, 0 API calls in rw
  const p1RwNoTerm = filterCurriculumUnits(combined, {
    educationLevel: 'Primary',
    classGrade: 'P1',
    subject: 'Ikinyarwanda P1'
  });
  const p1RwTerm1En = filterCurriculumUnits(combined, {
    educationLevel: 'Primary',
    classGrade: 'P1',
    subject: 'Ikinyarwanda P1',
    term: 'Term 1'
  });
  const p1RwTerm1Rw = filterCurriculumUnits(combined, {
    educationLevel: 'Primary',
    classGrade: 'P1',
    subject: 'Ikinyarwanda P1',
    term: 'Igihembwe cya 1'
  });
  assert(
    'Primary + P1 + Ikinyarwanda P1 returns exactly 9 units and 30 lessons with or without term and requires zero translation in rw',
    p1RwNoTerm.length === 9 &&
      p1RwTerm1En.length === 9 &&
      p1RwTerm1Rw.length === 9 &&
      p1RwNoTerm.reduce((sum, u) => sum + u.lessons.length, 0) === 30 &&
      !curriculumUnitsNeedTranslation(p1RwNoTerm, 'rw') &&
      !curriculumUnitsNeedTranslation(p1RwNoTerm, 'en')
  );

  // 2) Primary + P1 + English -> strictly 0 units (no invented P1 English headings, no 19 unrelated units)
  const p1EnNoTerm = filterCurriculumUnits(combined, {
    educationLevel: 'Primary',
    classGrade: 'P1',
    subject: 'English'
  });
  const p1EnTerm1 = filterCurriculumUnits(combined, {
    educationLevel: 'Primary',
    classGrade: 'P1',
    subject: 'English',
    term: 'Term 1'
  });
  assert(
    'Primary + P1 + English returns strictly 0 units (no invented headings or unrelated fallback)',
    p1EnNoTerm.length === 0 && p1EnTerm1.length === 0
  );

  // 3) Primary + P4 + English (no term, Term 2, Igihembwe cya 2) -> 10 units, 43 lessons, 10 assessments
  const p4EnNoTerm = filterCurriculumUnits(combined, {
    educationLevel: 'Primary',
    classGrade: 'P4',
    subject: 'English'
  });
  const p4EnTerm2En = filterCurriculumUnits(combined, {
    educationLevel: 'Primary',
    classGrade: 'P4',
    subject: 'English',
    term: 'Term 2'
  });
  const p4EnTerm2Rw = filterCurriculumUnits(combined, {
    educationLevel: 'Primary',
    classGrade: 'P4',
    subject: 'English',
    term: 'Igihembwe cya 2'
  });
  const p4EnNativeRw = buildNativeCurriculumDisplayMap(p4EnNoTerm, 'rw');
  const p4AssessLesson = p4EnNoTerm.flatMap((u) => u.lessons).find((l) => l.entryType === 'assessment');
  assert(
    'Primary + P4 + English returns 10 units, 43 lessons, 10 assessments and localizes assessment natively without API call',
    p4EnNoTerm.length === 10 &&
      p4EnTerm2En.length === 10 &&
      p4EnTerm2Rw.length === 10 &&
      p4EnNoTerm.reduce((s, u) => s + u.lessons.filter((l) => l.entryType !== 'assessment').length, 0) === 43 &&
      p4EnNoTerm.reduce((s, u) => s + u.lessons.filter((l) => l.entryType === 'assessment').length, 0) === 10 &&
      Boolean(p4AssessLesson) &&
      p4EnNativeRw.lessons[p4AssessLesson!.id] === localizeAssessmentLabel('rw') &&
      p4EnNativeRw.units[p4EnNoTerm[0].id] === p4EnNoTerm[0].unitTitle &&
      curriculumUnitsNeedTranslation(p4EnNoTerm, 'rw') &&
      !curriculumUnitsNeedTranslation(p4EnNoTerm, 'en')
  );

  // 4) Term normalization & strict term-tagged unit filtering (EN/RW/FR equivalence)
  const termTaggedUnits = [
    { ...p1RwNoTerm[0], id: 't1-unit', term: 'Term 1' },
    { ...p1RwNoTerm[1], id: 't2-unit', term: 'Igihembwe cya 2' },
    { ...p1RwNoTerm[2], id: 't3-unit', term: 'Trimestre 3' }
  ];
  assert(
    'normalizeCurriculumTermKey and filterCurriculumUnits match EN/RW/FR terms canonically and exclude mismatches',
    normalizeCurriculumTermKey('Term 1') === 'term-1' &&
      normalizeCurriculumTermKey('Igihembwe cya 1') === 'term-1' &&
      normalizeCurriculumTermKey('Trimestre 1') === 'term-1' &&
      normalizeCurriculumTermKey('Term 2') === 'term-2' &&
      normalizeCurriculumTermKey('Igihembwe cya 2') === 'term-2' &&
      normalizeCurriculumTermKey('Term 3') === 'term-3' &&
      filterCurriculumUnits(termTaggedUnits, { term: 'Igihembwe cya 1' }).map((u) => u.id).join(',') === 't1-unit' &&
      filterCurriculumUnits(termTaggedUnits, { term: 'Term 2' }).map((u) => u.id).join(',') === 't2-unit' &&
      filterCurriculumUnits(termTaggedUnits, { term: 'Igihembwe cya 3' }).map((u) => u.id).join(',') === 't3-unit'
  );

  // 5) CreateLessonPlanView fix contracts (single loadCurriculumSnapshot, no stale unit fallback, retry buttons, scoped options)
  assert(
    'CreateLessonPlanView uses single snapshot loader, strict filtered selection, retry buttons, and deferred translation',
    editorSrc.includes('loadCurriculumSnapshot()') &&
      !editorSrc.includes('fetchCurriculumTaxonomy') &&
      !editorSrc.includes('fetchCurriculumUnits') &&
      editorSrc.includes('filterCurriculumUnits(') &&
      editorSrc.includes('curriculum-available-count') &&
      editorSrc.includes('curriculum-retry-load-btn') &&
      editorSrc.includes('curriculum-retry-translate-btn') &&
      editorSrc.includes('curriculum-translate-notice') &&
      editorSrc.includes('hasNarrowFilter') &&
      editorSrc.includes('ALL_RWANDA_GRADES') &&
      editorSrc.includes('getOfficialSubjectsForGrade(') &&
      !editorSrc.includes('cur-sel-level') &&
      !editorSrc.includes('|| curriculumUnits.find(')
  );

  // ==================== IKINYARWANDA P2 (REB SECOND EDITION, 2023) ====================
  const EXPECTED_P2: ReadonlyArray<{
    unitNumber: string;
    unitTitle: string;
    lessons: ReadonlyArray<{ title: string; page?: number }>;
    assessment: { title: string; page?: number };
  }> = [
    {
      unitNumber: 'Umutwe wa mbere',
      unitTitle: 'Umuco w’amahoro',
      lessons: [
        { title: 'Igihekane ts/Ts' },
        { title: 'Igihekane nz/Nz' },
        { title: 'Igihekane rw/Rw' },
        { title: 'Igihekane by/By' },
        { title: 'Igihekane nt/Nt' },
        { title: 'Igihekane mw/Mw' }
      ],
      assessment: { title: 'Isuzuma risoza umutwe wa mbere' }
    },
    {
      unitNumber: 'Umutwe wa kabiri',
      unitTitle: 'Inshingano z’abana',
      lessons: [
        { title: 'Igihekane tw/Tw', page: 40 },
        { title: 'Igihekane bw/Bw', page: 43 },
        { title: 'Igihekane cy/Cy', page: 48 },
        { title: 'Igihekane ry/Ry', page: 51 }
      ],
      assessment: { title: 'Isuzuma risoza umutwe wa kabiri', page: 56 }
    },
    {
      unitNumber: 'Umutwe wa gatatu',
      unitTitle: 'Uburenganzira bw’abana',
      lessons: [
        { title: 'Igihekane my/My' },
        { title: 'Igihekane nk/Nk' },
        { title: 'Igihekane nj/Nj' },
        { title: 'Igihekane mv/Mv' }
      ],
      assessment: { title: 'Isuzuma risoza umutwe wa gatatu' }
    },
    {
      unitNumber: 'Umutwe wa kane',
      unitTitle: 'Imiyoborere myiza',
      lessons: [
        { title: 'Igihekane mp/Mp' },
        { title: 'Igihekane pf/Pf' },
        { title: 'Igihekane jy/Jy' },
        { title: 'Igihekane nw/Nw' }
      ],
      assessment: { title: 'Isuzuma risoza umutwe wa kane' }
    },
    {
      unitNumber: 'Umutwe wa gatanu',
      unitTitle: 'Isuku',
      lessons: [
        { title: 'Igihekane ns/Ns' },
        { title: 'Igihekane mby/Mby' },
        { title: 'Igihekane shy/Shy' },
        { title: 'Igihekane nsh/Nsh' },
        { title: 'Igihekane gw/Gw' },
        { title: 'Igihekane jw/Jw' }
      ],
      assessment: { title: 'Isuzuma risoza umutwe wa gatanu' }
    },
    {
      unitNumber: 'Umutwe wa gatandatu',
      unitTitle: 'Ikoranabuhanga n’itumanaho',
      lessons: [
        { title: 'Igihekane nny/Nny' },
        { title: 'Igihekane nyw/Nyw' },
        { title: 'Igihekane njy/Njy' },
        { title: 'Igihekane ngw/Ngw' },
        { title: 'Igihekane shw/Shw' }
      ],
      assessment: { title: 'Isuzuma risoza umutwe wa gatandatu' }
    },
    {
      unitNumber: 'Umutwe wa karindwi',
      unitTitle: 'Iterambere',
      lessons: [
        { title: 'Igihekane nzw/Nzw' },
        { title: 'Igihekane sw/Sw' },
        { title: 'Igihekane hw/Hw' },
        { title: 'Igihekane nsw/Nsw' },
        { title: 'Igihekane tsw/Tsw' },
        { title: 'Igihekane ntw/Ntw' },
        { title: 'Igihekane ty/Ty' },
        { title: 'Igihekane nkw/Nkw' },
        { title: 'Igihekane py/Py' }
      ],
      assessment: { title: 'Isuzuma risoza umutwe wa karindwi' }
    },
    {
      unitNumber: 'Umutwe wa munani',
      unitTitle: 'Ubuzima',
      lessons: [
        { title: 'Igihekane njw/Njw' },
        { title: 'Igihekane dw/Dw' },
        { title: 'Igihekane sy/Sy' },
        { title: 'Igihekane fw/Fw' },
        { title: 'Igihekane ndy/Ndy' },
        { title: 'Igihekane cw/Cw' },
        { title: 'Igihekane nshy/Nshy' },
        { title: 'Igihekane nty/Nty' }
      ],
      assessment: { title: 'Isuzuma risoza umutwe wa munani' }
    }
  ];

  const p2Units = sortCurriculumUnits(buildIkinyarwandaP2CurriculumUnits());
  assert('Ikinyarwanda P2 has strictly 8 units (Imyandiko y’inyongera is not Unit 9)', p2Units.length === 8);

  const p2LessonCount = p2Units.reduce(
    (sum, u) => sum + u.lessons.filter((l) => l.entryType !== 'assessment').length,
    0
  );
  const p2AssessCount = p2Units.reduce(
    (sum, u) => sum + u.lessons.filter((l) => l.entryType === 'assessment').length,
    0
  );
  assert(
    'Ikinyarwanda P2 has exactly 46 lessons and 8 end-of-unit assessments',
    p2LessonCount === 46 && p2AssessCount === 8,
    `lessons=${p2LessonCount}, assessments=${p2AssessCount}`
  );

  // Validate every unit, lesson, assessment, Firestore-allowed keys, and verified page refs
  const allowedLessonKeys = new Set(['id', 'lessonNumber', 'lessonTitle', 'order', 'entryType']);
  const p2UnitIds = new Set<string>();
  const p2LessonIds = new Set<string>();
  for (let i = 0; i < EXPECTED_P2.length; i++) {
    const exp = EXPECTED_P2[i];
    const got = p2Units[i];
    assert(
      `P2 Unit ${i + 1} matches (${exp.unitNumber}: ${exp.unitTitle})`,
      isIkinyarwandaP2Unit(got) &&
        got.educationLevel === 'Primary' &&
        got.classGrade === 'P2' &&
        got.subject === 'Ikinyarwanda' &&
        got.unitNumber === exp.unitNumber &&
        got.unitTitle === exp.unitTitle &&
        !p2UnitIds.has(got.id)
    );
    p2UnitIds.add(got.id);

    const gotEntries = sortCurriculumLessons(got.lessons);
    const allMatch =
      gotEntries.length === exp.lessons.length + 1 &&
      exp.lessons.every((el, lIdx) => {
        const l = gotEntries[lIdx];
        const keysOk = Object.keys(l).every((k) => allowedLessonKeys.has(k));
        const pageOk = getCurriculumLessonPageRef(l.id) === el.page;
        const ok =
          keysOk &&
          pageOk &&
          l.entryType === 'lesson' &&
          l.lessonTitle === el.title &&
          !p2LessonIds.has(l.id);
        p2LessonIds.add(l.id);
        return ok;
      }) &&
      (() => {
        const a = gotEntries[exp.lessons.length];
        const keysOk = Object.keys(a).every((k) => allowedLessonKeys.has(k));
        const pageOk = getCurriculumLessonPageRef(a.id) === exp.assessment.page;
        const ok =
          keysOk &&
          pageOk &&
          a.entryType === 'assessment' &&
          a.lessonTitle === exp.assessment.title &&
          !p2LessonIds.has(a.id);
        p2LessonIds.add(a.id);
        return ok;
      })();
    assert(`P2 Unit ${i + 1} lessons, assessment, Firestore schema, and verified page refs match`, allMatch);
  }

  // Deterministic IDs across repeated P2 builds
  const p2UnitsSecond = buildIkinyarwandaP2CurriculumUnits();
  assert(
    'Repeated buildIkinyarwandaP2CurriculumUnits produces identical deterministic IDs',
    p2UnitsSecond.every(
      (u, i) => u.id === p2Units[i].id && u.lessons.every((l, j) => l.id === p2Units[i].lessons[j].id)
    )
  );

  // Supplementary info contract
  const p2Supp = getIkinyarwandaP2SupplementaryInfo();
  assert(
    'Imyandiko y’inyongera is supplementary-only with zero fabricated items',
    p2Supp.title === 'Imyandiko y’inyongera' &&
      p2Supp.isSupplementaryOnly === true &&
      p2Supp.items.length === 0 &&
      p2Supp.unverifiedNotes.length > 0
  );

  // Filtering & zero translation calls in rw
  const p2Filtered = filterCurriculumUnits(combined, {
    educationLevel: 'Primary',
    classGrade: 'P2',
    subject: 'Ikinyarwanda'
  });
  const p2FilteredTerm = filterCurriculumUnits(combined, {
    educationLevel: 'Primary',
    classGrade: 'P2',
    subject: 'Ikinyarwanda',
    term: 'Igihembwe cya 1'
  });
  const p2DisplayRw = await translateCurriculumDisplayMap(p2Filtered, 'rw');
  assert(
    'Primary + P2 + Ikinyarwanda filters to strictly 8 units, needs zero translation in rw, and preserves verbatim titles',
    p2Filtered.length === 8 &&
      p2FilteredTerm.length === 8 &&
      !curriculumUnitsNeedTranslation(p2Filtered, 'rw') &&
      p2DisplayRw.subjects['Ikinyarwanda'] === 'Ikinyarwanda' &&
      p2Filtered.every(
        (u) =>
          p2DisplayRw.units[u.id] === u.unitTitle &&
          u.lessons.every((l) => p2DisplayRw.lessons[l.id] === l.lessonTitle)
      )
  );

  // Sample P2 Kinyarwanda outline & end-to-end document rendering (including verified p. 43 citation)
  const p2PickedUnit = p2Units[1]; // Umutwe wa kabiri: Inshingano z’abana
  const p2PickedLesson = p2PickedUnit.lessons[1]; // Igihekane bw/Bw (p. 43)
  const p2Outline = generateCbcLessonPlanOutline({
    subject: p2PickedUnit.subject,
    classGrade: p2PickedUnit.classGrade,
    lessonTitle: p2PickedLesson.lessonTitle,
    unitTopic: p2PickedUnit.unitTitle,
    language: 'rw',
    educationLevel: 'Primary',
    duration: '40 min',
    term: 'Igihembwe cya 1'
  });
  assert(
    'generateCbcLessonPlanOutline produces editable P2 Kinyarwanda literacy sample activities without claiming verbatim quotes',
    Boolean(p2Outline.references?.includes('REB, 2023')) &&
      Boolean(p2Outline.stages?.length === 3) &&
      Boolean(p2Outline.stages?.[0].teacherActivities?.includes('Icyitegererezo'))
  );

  const p2Plan = {
    ...createEmptyLessonPlan(),
    ...p2Outline,
    language: 'rw' as const,
    schoolName: 'EP MUHANGA',
    teacherName: 'Marie Claire',
    educationLevel: 'Primary' as const,
    classGrade: p2PickedUnit.classGrade,
    subject: p2PickedUnit.subject,
    unitNo: p2PickedUnit.unitNumber,
    unitTitle: p2PickedUnit.unitTitle,
    unitTopic: p2PickedUnit.unitTitle,
    lessonTitle: p2PickedLesson.lessonTitle,
    references: `Ikinyarwanda P2 (REB, 2023), p. ${getCurriculumLessonPageRef(p2PickedLesson.id)}`,
    curriculumUnitId: p2PickedUnit.id,
    curriculumLessonId: p2PickedLesson.id,
    sourceUnitTitle: p2PickedUnit.unitTitle,
    sourceLessonTitle: p2PickedLesson.lessonTitle
  };
  const p2DesktopHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: p2Plan,
      langMode: 'rw',
      schoolName: p2Plan.schoolName,
      teacherName: p2Plan.teacherName,
      previewResponsive: false
    })
  );
  const p2PrintHtml = await buildMultiCopyPrintHtml({
    elementHtml: p2DesktopHtml,
    title: 'Ikinyarwanda P2 Lesson Plan',
    orientation: 'portrait',
    htmlLang: 'rw',
    copies: 1,
    copyHeaderTemplate: 'Copy {current} of {total}'
  });
  const p2DocxBytes = await buildLessonPlanWordBytes(p2Plan, p2Plan.teacherName, p2Plan.schoolName, 'rw', {
    copies: 1
  });
  const p2DocxXml = strFromU8(unzipSync(p2DocxBytes)['word/document.xml']);

  // Manual custom topic override does not mutate official P2 unit record
  const p2CustomPlan = { ...p2Plan, lessonTitle: 'Isomo ryihariye rya mwarimu' };
  const p2CustomHtml = renderToStaticMarkup(
    React.createElement(LessonPlanDocument, {
      plan: p2CustomPlan,
      langMode: 'rw',
      schoolName: p2CustomPlan.schoolName,
      teacherName: p2CustomPlan.teacherName,
      previewResponsive: false
    })
  );
  assert(
    'Selected P2 unit, lesson, and verified page ref render in Preview, Print HTML, and Word .docx; manual override leaves official record untouched',
    p2DesktopHtml.includes('Inshingano z’abana') &&
      p2DesktopHtml.includes('Igihekane bw/Bw') &&
      p2DesktopHtml.includes('p. 43') &&
      p2PrintHtml.includes('Igihekane bw/Bw') &&
      p2DocxXml.includes('Inshingano z’abana') &&
      p2DocxXml.includes('Igihekane bw/Bw') &&
      p2CustomHtml.includes('Isomo ryihariye rya mwarimu') &&
      p2PickedUnit.lessons[1].lessonTitle === 'Igihekane bw/Bw'
  );

  // UI integration hooks for P2
  assert(
    'UI includes Sync Ikinyarwanda P2 button, textbook page badge, and separate Imyandiko y’inyongera supplementary section',
    adminCurSrc.includes('curriculum-sync-ikinyarwanda-p2-btn') &&
      editorSrc.includes('curriculum-lesson-page-ref') &&
      editorSrc.includes('ikinyarwanda-p2-supplementary-section')
  );

  // ==================== COPY & PASTE CURRICULUM MANAGEMENT SYSTEM (10 TESTS) ====================
  const ADMIN_EMAIL = 'twizerefelix90@gmail.com';
  const REQUIRED_UNIT_KEYS = new Set([
    'id',
    'educationLevel',
    'classGrade',
    'subject',
    'academicYear',
    'term',
    'unitNumber',
    'unitTitle',
    'keyUnitCompetence',
    'order',
    'lessons',
    'createdAt',
    'updatedAt',
    'updatedBy'
  ]);
  const isFirestoreRuleCompatibleUnit = (u: any): boolean => {
    const keys = Object.keys(u);
    if (keys.length !== REQUIRED_UNIT_KEYS.size || !keys.every((k) => REQUIRED_UNIT_KEYS.has(k))) return false;
    if (typeof u.id !== 'string' || !u.id.length || u.id.length > 128) return false;
    if (typeof u.educationLevel !== 'string' || u.educationLevel.length < 1 || u.educationLevel.length > 80) return false;
    if (typeof u.classGrade !== 'string' || u.classGrade.length < 1 || u.classGrade.length > 80) return false;
    if (typeof u.subject !== 'string' || u.subject.length < 1 || u.subject.length > 120) return false;
    if (typeof u.unitTitle !== 'string' || u.unitTitle.length < 1 || u.unitTitle.length > 240) return false;
    if (typeof u.order !== 'number' || u.order < 0 || u.order > 100000) return false;
    if (!Array.isArray(u.lessons) || u.lessons.length > 200) return false;
    if (typeof u.createdAt !== 'string' || u.createdAt.length < 10) return false;
    if (typeof u.updatedAt !== 'string' || u.updatedAt.length < 10) return false;
    if (typeof u.updatedBy !== 'string' || u.updatedBy.length < 1) return false;
    return u.lessons.every(
      (l: any) =>
        typeof l.id === 'string' &&
        typeof l.lessonNumber === 'string' &&
        typeof l.lessonTitle === 'string' &&
        l.lessonTitle.length >= 1 &&
        l.lessonTitle.length <= 300 &&
        typeof l.order === 'number' &&
        (l.entryType === 'lesson' || l.entryType === 'assessment')
    );
  };

  // Test 1: Bulk import 10 Units at once
  const tenUnitsText = [
    'UNIT 1: Numbers from 1 to 5',
    'UNIT 2: Numbers from 1 to 9',
    'UNIT 3: Addition of numbers whose sum does not exceed 9',
    'UNIT 4: Subtraction of numbers not exceeding 9',
    'UNIT 5: Numbers from 10 to 20',
    'UNIT 6: Addition and subtraction up to 20',
    'UNIT 7: Numbers from 21 to 50',
    'UNIT 8: Numbers from 51 to 100',
    'UNIT 9: Measurements of length and mass',
    'UNIT 10: Geometry and simple shapes'
  ].join('\n');
  const parsedTenUnits = parseBulkUnitsText(tenUnitsText, []);
  const tenUnitsPlan = buildBulkUnitImportPlan({
    drafts: parsedTenUnits,
    classGrade: 'P1',
    subject: 'Mathematics',
    existingUnits: [],
    duplicateMode: 'skip',
    actorEmail: ADMIN_EMAIL
  });
  assert(
    '[CMS 1] Bulk import 10 Units extracts unitNumber & unitTitle with unique IDs and sequential order',
    parsedTenUnits.length === 10 &&
      tenUnitsPlan.createdCount === 10 &&
      tenUnitsPlan.toWrite.length === 10 &&
      new Set(tenUnitsPlan.toWrite.map((u) => u.id)).size === 10 &&
      tenUnitsPlan.toWrite[0].unitNumber === 'Unit 1' &&
      tenUnitsPlan.toWrite[0].unitTitle === 'Numbers from 1 to 5' &&
      tenUnitsPlan.toWrite[9].unitNumber === 'Unit 10' &&
      tenUnitsPlan.toWrite[9].order === 9 &&
      tenUnitsPlan.toWrite.every((u) => u.educationLevel === 'Primary' && isFirestoreRuleCompatibleUnit(u))
  );

  // Test 2: Bulk import 20 Lessons into 1 Unit at once
  const unitA = tenUnitsPlan.toWrite[0];
  const unitB = tenUnitsPlan.toWrite[1];
  const twentyLessonsText = Array.from({ length: 20 }, (_, i) => `P1 Math Lesson Topic ${i + 1}`).join('\n');
  const parsedTwentyLessons = parseBulkLessonsText(twentyLessonsText, unitA.lessons);
  const twentyLessonsPlan = buildBulkLessonsUpdatePlan({
    targetUnit: unitA,
    drafts: parsedTwentyLessons,
    skipDuplicates: true,
    actorEmail: ADMIN_EMAIL
  });
  const unitAWith20 = twentyLessonsPlan.updatedUnit;
  assert(
    '[CMS 2] Bulk import 20 Lessons into 1 Unit preserves all 20 with unique IDs and sequential order',
    parsedTwentyLessons.length === 20 &&
      twentyLessonsPlan.addedCount === 20 &&
      twentyLessonsPlan.skippedCount === 0 &&
      unitAWith20.lessons.length === 20 &&
      new Set(unitAWith20.lessons.map((l) => l.id)).size === 20 &&
      unitAWith20.lessons[0].order === 0 &&
      unitAWith20.lessons[19].order === 19 &&
      isFirestoreRuleCompatibleUnit(unitAWith20)
  );

  // Test 3: Similar-but-distinct Units ("Numbers from 1 to 5" vs "Numbers from 1 to 9") kept separate
  assert(
    '[CMS 3] Similar-but-distinct Units (Numbers from 1 to 5 vs 1 to 9) stay separate without false collision',
    parsedTenUnits[0].duplicateKind === 'none' &&
      parsedTenUnits[1].duplicateKind === 'none' &&
      tenUnitsPlan.toWrite[0].id !== tenUnitsPlan.toWrite[1].id &&
      tenUnitsPlan.toWrite[0].unitTitle !== tenUnitsPlan.toWrite[1].unitTitle
  );

  // Test 4: Edit Unit Title preserves unit.id, createdAt, and attached lessons
  const editUnitPlan = buildBulkUnitImportPlan({
    drafts: [
      {
        draftId: 'edit-1',
        unitNumber: 'Unit 1',
        unitTitle: 'Numbers from 1 to 5 (Revised)',
        duplicateKind: 'same_number'
      }
    ],
    classGrade: 'P1',
    subject: 'Mathematics',
    existingUnits: [unitAWith20, unitB],
    duplicateMode: 'update',
    actorEmail: ADMIN_EMAIL
  });
  const editedUnitA = editUnitPlan.toWrite[0];
  assert(
    '[CMS 4] Editing Unit Title via update mode preserves unit.id, createdAt, and all 20 attached lessons',
    editUnitPlan.updatedCount === 1 &&
      editedUnitA.id === unitAWith20.id &&
      editedUnitA.createdAt === unitAWith20.createdAt &&
      editedUnitA.unitTitle === 'Numbers from 1 to 5 (Revised)' &&
      editedUnitA.lessons.length === 20 &&
      isFirestoreRuleCompatibleUnit(editedUnitA)
  );

  // Test 5: Permanently delete 1 Lesson leaves remaining lessons & units intact
  const lessonToDeleteId = editedUnitA.lessons[4].id;
  const unitAAfterDelete = removeLessonFromUnitPure(editedUnitA, lessonToDeleteId, ADMIN_EMAIL);
  const editedSingleLesson = updateLessonInUnitPure(
    unitAAfterDelete,
    unitAAfterDelete.lessons[0].id,
    { lessonTitle: 'Counting 1 to 2 objects' },
    ADMIN_EMAIL
  );
  assert(
    '[CMS 5] Deleting 1 Lesson leaves 19 intact with re-indexed order; editing 1 lesson preserves IDs and createdAt',
    unitAAfterDelete.lessons.length === 19 &&
      !unitAAfterDelete.lessons.some((l) => l.id === lessonToDeleteId) &&
      unitAAfterDelete.lessons.every((l, idx) => l.order === idx) &&
      unitAAfterDelete.createdAt === editedUnitA.createdAt &&
      editedSingleLesson.lessons[0].lessonTitle === 'Counting 1 to 2 objects' &&
      editedSingleLesson.lessons[0].id === unitAAfterDelete.lessons[0].id &&
      isFirestoreRuleCompatibleUnit(editedSingleLesson)
  );

  // Test 6: Append new Lessons to existing Unit without losing existing lessons or duplicating
  const appendDrafts = parseBulkLessonsText(
    ['P1 Math Lesson Topic 1', 'Reading and writing the number 1', 'Reading and writing the numbers 1 and 2'].join('\n'),
    unitAWith20.lessons
  );
  const appendPlan = buildBulkLessonsUpdatePlan({
    targetUnit: unitAWith20,
    drafts: appendDrafts,
    skipDuplicates: true,
    actorEmail: ADMIN_EMAIL
  });
  assert(
    '[CMS 6] Appending Lessons to an existing Unit keeps existing 20, skips 1 duplicate, and adds 2 new',
    appendPlan.skippedCount === 1 &&
      appendPlan.addedCount === 2 &&
      appendPlan.updatedUnit.lessons.length === 22 &&
      appendPlan.updatedUnit.lessons[20].lessonTitle === 'Reading and writing the number 1' &&
      appendPlan.updatedUnit.lessons[21].lessonTitle === 'Reading and writing the numbers 1 and 2' &&
      isFirestoreRuleCompatibleUnit(appendPlan.updatedUnit)
  );

  // Test 7: Unit Isolation — Lessons added to Unit A never leak into Unit B
  assert(
    '[CMS 7] Lessons added to Unit A never leak into Unit B',
    appendPlan.updatedUnit.id === unitA.id &&
      appendPlan.updatedUnit.lessons.length === 22 &&
      unitB.lessons.length === 0
  );

  // Test 8: Teacher Curriculum Selector filtering (P1 -> Mathematics -> Unit -> Lesson)
  const cmsCombined = [appendPlan.updatedUnit, ...tenUnitsPlan.toWrite.slice(1)];
  const teacherP1Math = filterCurriculumUnits(cmsCombined, {
    classGrade: 'P1',
    subject: 'Mathematics'
  });
  const nonMathBaseline = combined.filter(
    (u) => !(u.classGrade === 'P1' && u.subject === 'Mathematics')
  );
  const teacherP1MathNoOther = filterCurriculumUnits([...nonMathBaseline, ...cmsCombined], {
    classGrade: 'P1',
    subject: 'Mathematics'
  });
  assert(
    '[CMS 8] Teacher Curriculum Selector filters P1 -> Mathematics cleanly without mixing other subjects',
    teacherP1Math.length === 10 &&
      teacherP1MathNoOther.length === 10 &&
      teacherP1MathNoOther[0].lessons.length === 22 &&
      teacherP1MathNoOther.every((u) => u.classGrade === 'P1' && u.subject === 'Mathematics')
  );

  // Test 9: Saved teacher Lesson Plan immutability after curriculum edits/deletes
  const savedTeacherPlan = {
    ...createEmptyLessonPlan(),
    classGrade: unitAWith20.classGrade,
    subject: unitAWith20.subject,
    unitNo: unitAWith20.unitNumber,
    unitTitle: unitAWith20.unitTitle,
    lessonTitle: unitAWith20.lessons[4].lessonTitle,
    curriculumUnitId: unitAWith20.id,
    curriculumLessonId: unitAWith20.lessons[4].id
  };
  const teacherPlanSnapshot = JSON.stringify(savedTeacherPlan);
  // Simulate curriculum delete of that lesson & rename of unit
  void removeLessonFromUnitPure(editedUnitA, lessonToDeleteId, ADMIN_EMAIL);
  assert(
    '[CMS 9] Saved teacher Lesson Plan remains completely unchanged after curriculum edits/deletes',
    JSON.stringify(savedTeacherPlan) === teacherPlanSnapshot &&
      savedTeacherPlan.lessonTitle === 'P1 Math Lesson Topic 5'
  );

  // Test 10: Admin-only gate, hidden Education Level UI, and Firestore rule schema compatibility
  const secondaryUnitPlan = buildBulkUnitImportPlan({
    drafts: parseBulkUnitsText('UNIT 1: Quadratic Equations', []),
    classGrade: 'S4',
    subject: 'Mathematics',
    existingUnits: [],
    duplicateMode: 'skip',
    actorEmail: ADMIN_EMAIL
  });
  assert(
    '[CMS 10] AdminCurriculumManager enforces isAdmin gate, hides Education Level UI, keeps Copy & Paste workflows, and emits Firestore-valid S4 payloads',
    adminCurSrc.includes('if (!isAdmin)') &&
      adminCurSrc.includes('Administrator Access Required') &&
      adminCurSrc.includes('Bulk Add Units (Copy &amp; Paste)') &&
      adminCurSrc.includes('Bulk Add Lessons (Copy &amp; Paste)') &&
      !adminCurSrc.includes('Education Level <span') &&
      !adminCurSrc.includes('{unit.educationLevel}') &&
      secondaryUnitPlan.toWrite[0].educationLevel === 'Secondary' &&
      isFirestoreRuleCompatibleUnit(secondaryUnitPlan.toWrite[0])
  );

  // ==================== REB 2026-2027 P1 FOUR-SUBJECT VERIFICATION ====================
  const p1Math = sortCurriculumUnits(buildMathematicsP1CurriculumUnits());
  const p1Srs = sortCurriculumUnits(buildSocialStudiesP1CurriculumUnits());
  const p1Set = sortCurriculumUnits(buildSetP1CurriculumUnits());
  const p1Fr = sortCurriculumUnits(buildFrenchP1CurriculumUnits());

  const countParts = (list: typeof p1Math) => ({
    units: list.length,
    lessons: list.reduce((a, u) => a + u.lessons.filter((l) => l.entryType !== 'assessment').length, 0),
    assessments: list.reduce((a, u) => a + u.lessons.filter((l) => l.entryType === 'assessment').length, 0),
    totalEntries: list.reduce((a, u) => a + u.lessons.length, 0)
  });

  const mathCounts = countParts(p1Math);
  const srsCounts = countParts(p1Srs);
  const setCounts = countParts(p1Set);
  const frCounts = countParts(p1Fr);

  assert(
    '[REB P1] Mathematics has 11 units, 110 lessons, and 11 end-of-unit assessments (121 entries)',
    mathCounts.units === 11 && mathCounts.lessons === 110 && mathCounts.assessments === 11 && mathCounts.totalEntries === 121,
    JSON.stringify(mathCounts)
  );
  assert(
    '[REB P1] Social and Religious Studies has 14 units, 47 lessons/remediation entries, and 14 assessments (61 entries)',
    srsCounts.units === 14 && srsCounts.lessons === 47 && srsCounts.assessments === 14 && srsCounts.totalEntries === 61,
    JSON.stringify(srsCounts)
  );
  assert(
    '[REB P1] SET has 6 units, 31 lessons/exercises entries, and 6 assessments (37 entries)',
    setCounts.units === 6 && setCounts.lessons === 31 && setCounts.assessments === 6 && setCounts.totalEntries === 37,
    JSON.stringify(setCounts)
  );
  assert(
    '[REB P1] French has 6 units, 30 lessons, and 6 evaluations (36 entries)',
    frCounts.units === 6 && frCounts.lessons === 30 && frCounts.assessments === 6 && frCounts.totalEntries === 36,
    JSON.stringify(frCounts)
  );

  // Zero duplicate unit or lesson IDs across ALL 64 baseline units
  const allUnitIds = combined.map((u) => u.id);
  const allLessonIds = combined.flatMap((u) => u.lessons.map((l) => l.id));
  assert(
    '[REB P1] Zero duplicate unit IDs or lesson IDs across all 64 baseline curriculum units',
    new Set(allUnitIds).size === allUnitIds.length &&
      new Set(allLessonIds).size === allLessonIds.length,
    `units=${allUnitIds.length}/${new Set(allUnitIds).size}, lessons=${allLessonIds.length}/${new Set(allLessonIds).size}`
  );

  // Deterministic repeated builds
  const math2 = buildMathematicsP1CurriculumUnits();
  const srs2 = buildSocialStudiesP1CurriculumUnits();
  const set2 = buildSetP1CurriculumUnits();
  const fr2 = buildFrenchP1CurriculumUnits();
  assert(
    '[REB P1] Repeated builds of all 4 P1 subjects emit identical deterministic IDs',
    math2.every((u, i) => u.id === p1Math[i].id) &&
      srs2.every((u, i) => u.id === p1Srs[i].id) &&
      set2.every((u, i) => u.id === p1Set[i].id) &&
      fr2.every((u, i) => u.id === p1Fr[i].id)
  );

  // Strict Firestore rules compatibility for all 37 newly added units
  const newUnits = [...p1Math, ...p1Srs, ...p1Set, ...p1Fr];
  assert(
    '[REB P1] All 37 newly added P1 units strictly satisfy firestore.rules curriculum_units schema',
    newUnits.length === 37 && newUnits.every((u) => isFirestoreRuleCompatibleUnit(u))
  );

  // P1 Subject Dropdown & Teacher filtering isolation (no cross-subject bleed)
  const p1DropdownSubjects = getOfficialSubjectsForGrade('P1');
  const expectedP1Subjects = [
    'Mathematics',
    'Social and Religious Studies',
    'Science and Elementary Technology (SET)',
    'French'
  ];
  assert(
    '[REB P1] Official P1 Subject dropdown includes all 4 subjects and Teacher filters isolate each subject accurately',
    expectedP1Subjects.every((s) => p1DropdownSubjects.includes(s)) &&
      filterCurriculumUnits(combined, { classGrade: 'P1', subject: 'Mathematics' }).length === 11 &&
      filterCurriculumUnits(combined, { classGrade: 'P1', subject: 'Social and Religious Studies' }).length === 14 &&
      filterCurriculumUnits(combined, { classGrade: 'P1', subject: 'Science and Elementary Technology (SET)' }).length === 6 &&
      filterCurriculumUnits(combined, { classGrade: 'P1', subject: 'French' }).length === 6 &&
      filterCurriculumUnits(combined, { classGrade: 'P1', subject: 'Mathematics', term: 'Term 1' }).length === 11 &&
      filterCurriculumUnits(combined, { classGrade: 'P1', subject: 'Ikinyarwanda' }).length === 9 &&
      filterCurriculumUnits(combined, { classGrade: 'P2', subject: 'Ikinyarwanda' }).length === 8 &&
      filterCurriculumUnits(combined, { classGrade: 'P4', subject: 'English' }).length === 10
  );

  // Lesson Plan selection simulation across all 4 subjects
  const sampleSelections = [
    { unit: p1Math[0], lesson: p1Math[0].lessons[2] },
    { unit: p1Srs[3], lesson: p1Srs[3].lessons[1] },
    { unit: p1Set[1], lesson: p1Set[1].lessons[2] },
    { unit: p1Fr[4], lesson: p1Fr[4].lessons[1] }
  ];
  assert(
    '[REB P1] Selecting a lesson from each of the 4 subjects populates a valid LessonPlan cleanly',
    sampleSelections.every(({ unit, lesson }) => {
      const lp = {
        ...createEmptyLessonPlan(),
        classGrade: unit.classGrade,
        subject: unit.subject,
        unitNo: unit.unitNumber,
        unitTitle: unit.unitTitle,
        keyUnitCompetence: unit.keyUnitCompetence,
        lessonTitle: lesson.lessonTitle,
        curriculumUnitId: unit.id,
        curriculumLessonId: lesson.id
      };
      return Boolean(lp.classGrade === 'P1' && lp.unitNo && lp.unitTitle && lp.lessonTitle && lp.keyUnitCompetence);
    })
  );

  // Admin sync controls exist inside Admin-gated AdminCurriculumManager
  assert(
    '[REB P1] AdminCurriculumManager exposes Official Sync buttons for all 4 new P1 subjects behind isAdmin gate',
    adminCurSrc.includes('curriculum-sync-math-p1-btn') &&
      adminCurSrc.includes('curriculum-sync-srs-p1-btn') &&
      adminCurSrc.includes('curriculum-sync-set-p1-btn') &&
      adminCurSrc.includes('curriculum-sync-french-p1-btn')
  );

  // ==================== 4-LANGUAGE CURRICULUM TRANSLATION REGRESSION TESTS ====================
  assert(
    '[Translation] localizeSubjectLabel and localizeUnitCode support all 4 languages (en, rw, fr, sw)',
    localizeSubjectLabel('Mathematics', 'en') === 'Mathematics' &&
      localizeSubjectLabel('Mathematics', 'rw') === 'Imibare' &&
      localizeSubjectLabel('Mathematics', 'fr') === 'Mathématiques' &&
      localizeSubjectLabel('Mathematics', 'sw') === 'Hisabati' &&
      localizeSubjectLabel('Social and Religious Studies', 'rw') === 'Imibereho Myiza n’Iyobokamana' &&
      localizeSubjectLabel('Social and Religious Studies', 'fr') === 'Études Sociales et Religieuses' &&
      localizeSubjectLabel('Social and Religious Studies', 'sw') === 'Masomo ya Jamii na Dini' &&
      localizeSubjectLabel('Science and Elementary Technology (SET)', 'fr') === 'Sciences et Technologie Élémentaire (SET)' &&
      localizeSubjectLabel('French', 'rw') === 'Igifaransa' &&
      localizeUnitCode('Unit 1', 'en') === 'Unit 1' &&
      localizeUnitCode('Unit 1', 'rw') === 'Umutwe wa 1' &&
      localizeUnitCode('Unit 1', 'fr') === 'Unité 1' &&
      localizeUnitCode('Unit 1', 'sw') === 'Mada ya 1'
  );

  assert(
    '[Translation] French is skipped in fr mode and Ikinyarwanda is skipped in rw mode (0 API calls)',
    !curriculumUnitsNeedTranslation(p1Fr, 'fr', true) &&
      curriculumUnitsNeedTranslation(p1Fr, 'rw', true) &&
      curriculumUnitsNeedTranslation(p1Fr, 'sw', true) &&
      !curriculumUnitsNeedTranslation(p1RwNoTerm, 'rw', true) &&
      curriculumUnitsNeedTranslation(p1RwNoTerm, 'fr', true) &&
      curriculumUnitsNeedTranslation(p1RwNoTerm, 'sw', true)
  );

  // Verify chunking (>160 segments) never exceeds server max & partial failure preserves cached progress for Retry
  {
    const prevFetch = globalThis.fetch;
    const allP1Units = combined.filter((u) => u.classGrade === 'P1');
    const origSnapshot = JSON.stringify(allP1Units);
    const requestSizes: number[] = [];
    let failOnceOnChunk2 = true;
    let totalCalls = 0;

    clearClientTranslationCache();
    globalThis.fetch = (async (_input: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body || '{}')) as {
        segments: Array<{ key: string; text: string }>;
      };
      totalCalls += 1;
      requestSizes.push(body.segments.length);
      if (failOnceOnChunk2 && totalCalls === 2) {
        failOnceOnChunk2 = false;
        return new Response(
          JSON.stringify({ success: false, error: 'Simulated transient error on chunk 2.' }),
          { status: 502, headers: { 'Content-Type': 'application/json' } }
        );
      }
      const translations: Record<string, string> = {};
      for (const s of body.segments) {
        translations[s.key] = `FR::${s.text}`;
      }
      return new Response(
        JSON.stringify({ success: true, targetLanguage: 'fr', translations }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    try {
      const totalP1Segments = allP1Units.reduce(
        (n, u) => n + 1 + u.lessons.filter((l) => l.lessonTitle.trim().toLowerCase() !== 'end of unit assessment').length,
        0
      );
      let progressCalls = 0;
      let sawExpectedError = false;
      let lastPartialUnitTitle = '';

      try {
        await translateCurriculumDisplayMap(allP1Units, 'fr', undefined, {
          includeLessons: true,
          onProgress: (partial) => {
            progressCalls += 1;
            lastPartialUnitTitle = partial.units[p1Math[0].id] || '';
          }
        });
      } catch (err) {
        sawExpectedError = err instanceof Error && err.message.includes('Simulated transient error');
      }

      const callsBeforeRetry = totalCalls;
      const retryResult = await translateCurriculumDisplayMap(allP1Units, 'fr', undefined, {
        includeLessons: true
      });
      const retryCalls = totalCalls - callsBeforeRetry;

      // Subsequent call hits cache with zero requests
      const callsBeforeCacheCheck = totalCalls;
      await translateCurriculumDisplayMap(allP1Units, 'fr', undefined, { includeLessons: true });
      const cacheCheckCalls = totalCalls - callsBeforeCacheCheck;

      assert(
        '[Translation] Large >160-segment P1 curriculum chunks to <=30 items, reports real error, preserves completed chunks, retries only missing chunk, caches results, and leaves original REB titles unmutated',
        totalP1Segments > 160 &&
          requestSizes.every((sz) => sz > 0 && sz <= 30) &&
          sawExpectedError &&
          progressCalls >= 1 &&
          lastPartialUnitTitle.startsWith('FR::') &&
          retryCalls === 1 &&
          cacheCheckCalls === 0 &&
          retryResult.units[p1Math[0].id] === `FR::${p1Math[0].unitTitle}` &&
          retryResult.units[p1Fr[0].id] === p1Fr[0].unitTitle &&
          JSON.stringify(allP1Units) === origSnapshot
      );
    } finally {
      globalThis.fetch = prevFetch;
      clearClientTranslationCache();
    }
  }

  console.log('===========================================================');
  console.log('ALL IKINYARWANDA P1/P2, REB P1 (4 SUBJECTS) & CMS TESTS PASSED!');
  console.log('===========================================================');
}
  await run();
}

async function runLessonPlanTemplateDesignerSuite() {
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
    React.createElement(
      AuthProvider,
      null,
      React.createElement(CreateLessonPlanView, {
        initialPlan: samplePlan,
        onSavePlan: async () => ({ success: true }),
        onPrintPreview: () => {},
        onCancelOrNew: () => {}
      })
    )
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
      baseTpl.page.baseFontSizePt === 7.5 &&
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
  await run();
}

async function runLessonPlanThreeStageCbcSuite() {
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
  await run();
}

async function runNurseryReportCardLayoutSuite() {
const sampleStudent: NurseryStudent = {
  id: 'student_123',
  fullName: 'Mugisha Christian',
  classGrade: 'N1',
  gender: 'Boy',
  ownerUid: 'teacher_uid_1',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z'
};

const sampleSchoolInfo: NurserySchoolInfo = {
  schoolName: 'GS GITUMBA',
  district: 'Rulindo',
  sector: 'Buyoga',
  cell: 'Gitumba',
  village: 'Nyarubande',
  academicYear: '2026',
  headTeacherName: 'Kamanzi Jean Baptiste',
  headTeacherPhone: '+250 788 123 456',
  logoUrl: '',
  stampText: 'GS GITUMBA OFFICIAL STAMP'
};

const sampleAssessment: StudentTermAssessment = {
  id: 'assessment_123',
  studentId: 'student_123',
  academicYear: '2026',
  term1Scores: { c1: 'EXCELLENT', c2: 'VERY_GOOD' },
  term2Scores: {},
  term3Scores: {},
  ownerUid: 'teacher_uid_1',
  updatedAt: '2026-01-01T00:00:00.000Z'
};

let passed = 0;
let failed = 0;

function assert(condition: boolean, msg: string) {
  if (condition) {
    console.log(`[PASS] ${msg}`);
    passed++;
  } else {
    console.error(`[FAIL] ${msg}`);
    failed++;
  }
}

console.log('===========================================================');
console.log('RUNNING NURSERY REPORT CARD LAYOUT & SCHOOL INFO AUDIT');
console.log('===========================================================');

// Render with authenticated user name
const html = renderToString(
  React.createElement(NurseryReportCardDocument, {
    student: sampleStudent,
    schoolInfo: sampleSchoolInfo,
    assessment: sampleAssessment,
    downloadedByName: 'Uwimana Marie'
  })
);

// 1. School Information Header Tests
assert(html.includes('REPUBLIC OF RWANDA'), 'Header displays REPUBLIC OF RWANDA');
assert(html.includes('GS GITUMBA'), 'Header displays School Name');
assert(html.includes('Rulindo'), 'Header displays District');
assert(html.includes('Buyoga'), 'Header displays Sector');
assert(html.includes('+250 788 123 456'), 'Header displays School Phone');

// Split document into header and footer parts
const tableIndex = html.indexOf('<table');
const headerHtml = html.substring(0, tableIndex);
const postTableHtml = html.substring(tableIndex);

assert(!headerHtml.includes('Kamanzi Jean Baptiste'), 'Head Teacher name is REMOVED from the school information header');
assert(!headerHtml.includes('Head Teacher:'), 'Head Teacher label is REMOVED from the school information header');

// 2. Removal of "Early Childhood CBC Evaluation"
assert(!html.includes('Early Childhood CBC Evaluation'), '"Early Childhood CBC Evaluation" is completely removed from entire document');

// 3. Downloaded By Section
assert(html.includes('Downloaded by:'), 'Document includes "Downloaded by:" label');
assert(html.includes('Uwimana Marie'), 'Document uses authenticated teacher profile name "Uwimana Marie"');
assert(!html.includes('Downloaded by GS GITUMBA APP'), 'Does not use obsolete "Downloaded by [School] APP"');

// Check position: Downloaded by must appear BEFORE the Stamp & Signature block and AFTER the table
const downloadAttributionIndex = postTableHtml.indexOf('download-attribution');
const stampBoxIndex = postTableHtml.indexOf('stamp-box');
assert(downloadAttributionIndex > 0, 'Downloaded by appears after marks table');
assert(downloadAttributionIndex < stampBoxIndex, 'Downloaded by appears directly below marks table before stamp area');

// 4. Head Teacher's name ONLY below the stamp area
const headTeacherInPostTable = postTableHtml.indexOf('Kamanzi Jean Baptiste');
assert(headTeacherInPostTable > stampBoxIndex, 'Head Teacher full name appears strictly below the stamp area');

// Check that Head Teacher name appears exactly once in the entire document
const headTeacherOccurrences = (html.match(/Kamanzi Jean Baptiste/g) || []).length;
assert(headTeacherOccurrences === 1, `Head Teacher name appears exactly once in the document (count: ${headTeacherOccurrences})`);

// 5. Graceful handling when authenticated user name is unavailable
const htmlNoName = renderToString(
  React.createElement(NurseryReportCardDocument, {
    student: sampleStudent,
    schoolInfo: sampleSchoolInfo,
    assessment: sampleAssessment,
    downloadedByName: null
  })
);
assert(!htmlNoName.includes('Downloaded by:'), 'When name is null, "Downloaded by:" is omitted gracefully without inventing a name');
assert(htmlNoName.includes('Downloaded on'), 'When name is null, displays "Downloaded on [timestamp]" cleanly');
assert(!htmlNoName.includes('twizerefelix90@gmail.com'), 'Does not invent admin email as downloader');

console.log('===========================================================');
console.log(`TOTAL AUDIT CHECKS: ${passed} PASSED, ${failed} FAILED`);
console.log('===========================================================');

if (failed > 0) { throw new Error(`Nursery layout suite failed: ${failed} check(s)`); }
}

async function runAllFeatureSuites() {
  await runGeneralActivitiesBankSuite();
  await runIkinyarwandaP1CurriculumSuite();
  await runLessonPlanTemplateDesignerSuite();
  await runLessonPlanThreeStageCbcSuite();
  await runNurseryReportCardLayoutSuite();
  console.log('===========================================================');
  console.log('ALL CONSOLIDATED FEATURE VERIFICATION SUITES PASSED!');
  console.log('===========================================================');
}

runAllFeatureSuites().catch((err) => {
  console.error(err);
  process.exit(1);
});
