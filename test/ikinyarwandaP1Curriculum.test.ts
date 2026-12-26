/**
 * Verification Suite: Ikinyarwanda P1 Curriculum Integration
 */

import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { unzipSync, strFromU8 } from 'fflate';
import {
  buildAllBaselineCurriculumUnits,
  buildIkinyarwandaP1CurriculumUnits,
  buildP4EnglishCurriculumUnits,
  createEmptyLessonPlan,
  filterCurriculumUnits,
  normalizeCurriculumTermKey,
  sortCurriculumLessons,
  sortCurriculumUnits
} from '../src/services/lessonPlanStorageService';
import {
  buildNativeCurriculumDisplayMap,
  curriculumUnitsNeedTranslation,
  localizeAssessmentLabel,
  translateCurriculumDisplayMap
} from '../src/services/lessonPlanTranslationService';
import { buildLessonPlanWordBytes, buildMultiCopyPrintHtml } from '../src/services/lessonPlanExportService';
import { LessonPlanDocument } from '../src/components/PrintLessonPlanModal';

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
    'P4 English baseline remains intact (10 units, 43 lessons, 10 assessments) alongside Ikinyarwanda P1',
    p4Count === 10 &&
      p4Lessons === 43 &&
      p4Assess === 10 &&
      combined.length === 19 &&
      combined.some((u) => u.subject === 'English' && u.classGrade === 'P4') &&
      combined.some((u) => u.subject === 'Ikinyarwanda P1' && u.classGrade === 'P1')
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
      editorSrc.includes('const fromTax = selLevel ? [] : curriculumTaxonomy.classes;') &&
      editorSrc.includes('const fromTax = selLevel || selClass ? [] : curriculumTaxonomy.subjects;') &&
      !editorSrc.includes('|| curriculumUnits.find(')
  );

  console.log('===========================================================');
  console.log('ALL IKINYARWANDA P1 CURRICULUM TESTS PASSED!');
  console.log('===========================================================');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
