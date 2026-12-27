/**
 * Verification Suite: General Teaching and Learning Activities Bank
 *
 * Tests:
 *  - Exact sample preset (Description, Intro 5 min 2+2, Dev 30 min 4+4, Conclusion 5 min 2+2)
 *  - Independent sequential numbering per stage & per role (restarting at 1)
 *  - Add, Edit, Delete steps & custom presets
 *  - Save & Reload persistence via StorageLike
 *  - Save from existing LessonPlan into reusable bank
 *  - Apply to LessonPlan (full replace, partial selection, append & renumber)
 *  - Desktop Preview, Mobile Preview, Print HTML & editable Word (.docx) XML parity
 */

import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { unzipSync, strFromU8 } from 'fflate';
import {
  SAMPLE_SUBJECTS_TIMETABLE_ENTRY,
  StorageLike,
  applyActivityBankEntryToLessonPlan,
  buildEmptyActivitySelection,
  buildFullActivitySelection,
  createBlankActivityBankEntry,
  createEntryFromLessonPlan,
  deleteActivityBankEntry,
  formatNumberedSteps,
  loadActivityBankEntries,
  parseNumberedSteps,
  renumberActivityText,
  saveActivityBankEntry
} from '../src/services/lessonPlanStorageService';
import { createEmptyLessonPlan } from '../src/services/lessonPlanStorageService';
import { buildLessonPlanWordBytes, buildMultiCopyPrintHtml } from '../src/services/lessonPlanExportService';
import { LessonPlanDocument } from '../src/components/PrintLessonPlanModal';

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

  // 8. UI wiring check
  const editorSrc = fs.readFileSync(path.resolve('src/views/CreateLessonPlanView.tsx'), 'utf8');
  const panelSrc = editorSrc;
  assert(
    'CreateLessonPlanView embeds GeneralActivitiesBankPanel & Auto-Number button while hiding description and timing inputs from teacher form',
    editorSrc.includes('<GeneralActivitiesBankPanel') &&
      !editorSrc.includes('activitiesDescriptionInput') &&
      !editorSrc.includes('d-duration-') &&
      !editorSrc.includes('m-duration-') &&
      editorSrc.includes('auto-number-activities-btn') &&
      editorSrc.includes('onPrintPreview(generatedPlan)') &&
      panelSrc.includes('bank-add-to-lesson-plan-btn') &&
      panelSrc.includes('bank-edit-preset-btn') &&
      panelSrc.includes('bank-save-edit-btn') &&
      panelSrc.includes('bank-delete-preset-btn') &&
      panelSrc.includes('bank-save-from-plan-btn')
  );

  console.log('===========================================================');
  console.log('ALL GENERAL ACTIVITIES BANK TESTS PASSED!');
  console.log('===========================================================');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
