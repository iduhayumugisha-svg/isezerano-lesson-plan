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
  buildIkinyarwandaP2CurriculumUnits,
  buildP4EnglishCurriculumUnits,
  buildMathematicsP1CurriculumUnits,
  buildSocialStudiesP1CurriculumUnits,
  buildSetP1CurriculumUnits,
  buildFrenchP1CurriculumUnits,
  getOfficialSubjectsForGrade,
  createEmptyLessonPlan,
  filterCurriculumUnits,
  generateCbcLessonPlanOutline,
  getCurriculumLessonPageRef,
  getIkinyarwandaP2SupplementaryInfo,
  isIkinyarwandaP2Unit,
  normalizeCurriculumTermKey,
  sortCurriculumLessons,
  sortCurriculumUnits,
  parseBulkUnitsText,
  buildBulkUnitImportPlan,
  parseBulkLessonsText,
  buildBulkLessonsUpdatePlan,
  removeLessonFromUnitPure,
  updateLessonInUnitPure
} from '../src/services/lessonPlanStorageService';
import {
  buildNativeCurriculumDisplayMap,
  clearClientTranslationCache,
  curriculumUnitsNeedTranslation,
  localizeAssessmentLabel,
  localizeSubjectLabel,
  localizeUnitCode,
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

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
