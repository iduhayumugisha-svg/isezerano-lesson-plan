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
  sortCurriculumLessons,
  sortCurriculumUnits
} from '../src/services/lessonPlanStorageService';
import { translateCurriculumDisplayMap } from '../src/services/lessonPlanTranslationService';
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

  console.log('===========================================================');
  console.log('ALL IKINYARWANDA P1 CURRICULUM TESTS PASSED!');
  console.log('===========================================================');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
