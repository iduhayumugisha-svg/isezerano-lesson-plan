import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { zipSync, strToU8 } from 'fflate';

const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost:3000'
});
(globalThis as any).window = dom.window;
(globalThis as any).document = dom.window.document;
(globalThis as any).localStorage = dom.window.localStorage;

import {
  generateStudentTemplateXlsxBytes,
  parseStudentImportBuffer,
  evaluateImportRows,
  generateImportReportCsv,
  STUDENT_TEMPLATE_HEADERS
} from '../src/utils/nurseryStudentImport';
import {
  bulkImportNurseryStudents,
  deleteNurseryStudent,
  getLocalNurseryStudents,
  getNextNurseryRegistrationNumber
} from '../src/services/nurseryStorageService';

let passed = 0;
let failed = 0;

const check = async (name: string, fn: () => void | Promise<void>) => {
  try {
    await fn();
    console.log(`[PASS] ${name}`);
    passed++;
  } catch (err: any) {
    console.error(`[FAIL] ${name}: ${err?.message || err}`);
    failed++;
  }
};

/** Helper to build a realistic Excel .xlsx with sharedStrings + styles + date serial */
const buildXlsxWithRows = (rows: (string | number)[][], extraFiles: Record<string, Uint8Array> = {}, includeDateSerialStyle = false): Uint8Array => {
  const sharedStrings: string[] = [];
  const ssIndex = new Map<string, number>();
  const getSS = (s: string) => {
    if (!ssIndex.has(s)) {
      ssIndex.set(s, sharedStrings.length);
      sharedStrings.push(s);
    }
    return ssIndex.get(s)!;
  };

  const colLetter = (i: number) => String.fromCharCode(65 + i);
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const rowsXml = rows
    .map((row, rIdx) => {
      const cells = row
        .map((cell, cIdx) => {
          const ref = `${colLetter(cIdx)}${rIdx + 1}`;
          if (typeof cell === 'number') {
            const style = includeDateSerialStyle && cIdx === 2 ? ' s="1"' : '';
            return `<c r="${ref}"${style}><v>${cell}</v></c>`;
          }
          const idx = getSS(cell);
          return `<c r="${ref}" t="s"><v>${idx}</v></c>`;
        })
        .join('');
      return `<row r="${rIdx + 1}">${cells}</row>`;
    })
    .join('');

  const ssXml = `<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${sharedStrings.length}" uniqueCount="${sharedStrings.length}">${sharedStrings.map(s => `<si><t>${esc(s)}</t></si>`).join('')}</sst>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>`;

  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
    'xl/workbook.xml': strToU8('<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Students" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
    'xl/sharedStrings.xml': strToU8(ssXml),
    'xl/styles.xml': strToU8(stylesXml),
    'xl/worksheets/sheet1.xml': strToU8(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowsXml}</sheetData></worksheet>`),
    ...extraFiles
  };

  return zipSync(files);
};

(async () => {
  const adminUid = 'admin-bulk-uid';
  const adminEmail = 'twizerefelix90@gmail.com';
  const teacherUid = 'teacher-bulk-uid';
  const teacherEmail = 'teacher@school.rw';

  console.log('===========================================================');
  console.log('BULK STUDENT UPLOAD (EXCEL / CSV) COMPREHENSIVE TEST SUITE');
  console.log('===========================================================');

  await check('Template .xlsx generates valid zip with exact 6 headers & example row', () => {
    const bytes = generateStudentTemplateXlsxBytes();
    assert.equal(bytes[0], 0x50);
    assert.equal(bytes[1], 0x4b);
    const parsed = parseStudentImportBuffer('Student_Import_Template.xlsx', bytes);
    assert.equal(parsed.error, undefined);
    assert.equal(parsed.fileType, 'xlsx');
    assert.equal(parsed.rows.length, 1);
    assert.equal(parsed.rows[0].fullName, 'KEZA Aline');
    assert.equal(parsed.rows[0].gender, 'Girl');
    assert.equal(parsed.rows[0].dateOfBirth, '2021-05-14');
    assert.equal(parsed.rows[0].parentName, 'MUKAMANA Marie');
    assert.equal(parsed.rows[0].parentContact, '0788123456');
    assert.equal(STUDENT_TEMPLATE_HEADERS.length, 6);
  });

  await check('Test 1: Upload Excel (.xlsx) with 10 complete students -> auto Reg Nos 1..10', async () => {
    const sheetRows: (string | number)[][] = [
      [...STUDENT_TEMPLATE_HEADERS],
      ['KEZA Aline', 'Girl', 44330, 'MUKAMANA Marie', '788123401', 'https://example.com/a1.jpg'],
      ['MANZI Kevin', 'Boy', '2021-03-11', 'NSHIMIYIMANA Jean', '0788123402', ''],
      ['UWASE Sandrine', 'Girl', '15/06/2021', 'UWIMANA Alice', '+250788123403', ''],
      ['MUGISHA Eric', 'Gabo', '2020-12-01', 'HABIMANA Paul', '0788123404', ''],
      ['IRADUKUNDA Diane', 'Gore', '2021-01-20', 'NYIRAMANA Rose', '0788123405', ''],
      ['NKURUNZIZA Samuel', 'Male', '2021-04-09', 'BIZIMANA Claude', '0788123406', ''],
      ['INEZA Bella', 'Female', '2021-07-18', 'MUKANDAYISENGA Chantal', '0788123407', ''],
      ['CYUSA Patrick', 'Boy', '2021-08-25', 'TWAGIRAYEZU David', '0788123408', ''],
      ['INGABIRE Gloria', 'Girl', '2021-09-30', 'MUKAGASANA Grace', '0788123409', ''],
      ['SHYAKA Brian', 'Boy', '2021-10-12', 'RUTAGENGWA Marc', '0788123410', '']
    ];
    const xlsxBytes = buildXlsxWithRows(sheetRows, {}, true);
    const parsed = parseStudentImportBuffer('N1_Students_10.xlsx', xlsxBytes);
    assert.equal(parsed.error, undefined);
    assert.equal(parsed.rows.length, 10);
    // Verify Excel serial date 44330 decoded accurately to 2021-05-14
    assert.equal(parsed.rows[0].dateOfBirth, '2021-05-14');

    const evaluated = evaluateImportRows(parsed.rows, [], 'N1', '2026-2027');
    assert.equal(evaluated.filter(r => r.willImport).length, 10);
    // Rwanda leading zero restored on 9-digit mobile number
    assert.equal(evaluated[0].normalizedContact, '0788123401');

    const result = await bulkImportNurseryStudents({
      rows: evaluated,
      targetClass: 'N1',
      academicYear: '2026-2027',
      userUid: adminUid,
      userEmail: adminEmail
    });
    assert.equal(result.success, true);
    assert.equal(result.importedCount, 10);
    assert.equal(result.failedCount, 0);
    assert.equal(result.skippedDuplicateCount, 0);

    const regs = result.outcomes.map(o => o.registrationNumber);
    assert.deepEqual(regs, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
  });

  await check('Test 2 & 3: Upload CSV with 20 students (semicolon, BOM, quoted commas) into N2', async () => {
    const header = 'Student Name;Gender;Date of Birth;Parent/Guardian Name;Parent Contact;Student Photo URL';
    const dataLines: string[] = [];
    for (let i = 1; i <= 20; i++) {
      dataLines.push(
        `"N2 Student ${i}, Jr";${i % 2 === 0 ? 'Girl' : 'Boy'};2020-05-${String(i).padStart(2, '0')};Parent ${i};07890000${String(i).padStart(2, '0')};https://example.com/n2_${i}.png`
      );
    }
    const csvText = `\uFEFF${header}\r\n${dataLines.join('\r\n')}`;
    const parsed = parseStudentImportBuffer('N2_Bulk_20.csv', strToU8(csvText));
    assert.equal(parsed.error, undefined);
    assert.equal(parsed.rows.length, 20);
    assert.equal(parsed.rows[0].fullName, 'N2 Student 1, Jr');

    const existing = getLocalNurseryStudents(adminUid);
    const evaluated = evaluateImportRows(parsed.rows, existing, 'N2', '2026-2027');
    const result = await bulkImportNurseryStudents({
      rows: evaluated,
      targetClass: 'N2',
      academicYear: '2026-2027',
      userUid: adminUid,
      userEmail: adminEmail
    });
    assert.equal(result.importedCount, 20);
    assert.equal(result.outcomes[0].registrationNumber, '11');
    assert.equal(result.outcomes[19].registrationNumber, '30');
  });

  await check('Test 4 & 5: Missing/invalid data, wrong class mix, and duplicates detected accurately', async () => {
    const csv = [
      'Student Name,Gender,Date of Birth,Parent/Guardian Name,Parent Contact,Student Photo URL,Class',
      ',Boy,2021-01-01,Parent A,0788111111,,N1',                         // Missing name
      'BAD GENDER,Unknown,2021-01-01,Parent B,0788111112,,N1',           // Invalid gender
      'BAD DATE,Girl,2021-02-30,Parent C,0788111113,,N1',                // Non-existent calendar date
      'BAD PHONE,Boy,2021-03-01,Parent D,abc12345,,N1',                  // Corrupted phone
      'BAD URL,Girl,2021-03-01,Parent E,0788111115,javascript:alert(1),N1', // Unsafe URL
      'WRONG CLASS,Boy,2021-03-01,Parent F,0788111116,,P2',              // Class mismatch (P2 in N1)
      'KEZA Aline,Girl,2021-05-14,MUKAMANA Marie,0788123401,,N1',        // Duplicate of existing N1 student #1
      'UNIQUE KID,Boy,2021-11-11,NEW Parent,0788999999,,N1',             // Valid new student
      'UNIQUE KID,Boy,2021-11-11,NEW Parent,0788999999,,N1'              // Duplicate inside file
    ].join('\n');

    const parsed = parseStudentImportBuffer('mixed_validation.csv', strToU8(csv));
    assert.equal(parsed.rows.length, 9);
    const existing = getLocalNurseryStudents(adminUid);
    const evaluated = evaluateImportRows(parsed.rows, existing, 'N1', '2026-2027');

    assert.equal(evaluated[0].errors.length > 0, true);
    assert.equal(evaluated[1].errors.length > 0, true);
    assert.equal(evaluated[2].errors.length > 0, true);
    assert.equal(evaluated[3].errors.length > 0, true);
    assert.equal(evaluated[4].errors.length > 0, true);
    assert.equal(evaluated[5].errors.length > 0, true);
    assert.equal(evaluated[6].isDuplicateExisting, true);
    assert.equal(evaluated[6].willImport, false);
    assert.equal(evaluated[7].willImport, true);
    assert.equal(evaluated[8].isDuplicateInFile, true);
    assert.equal(evaluated[8].willImport, false);

    const result = await bulkImportNurseryStudents({
      rows: evaluated,
      targetClass: 'N1',
      academicYear: '2026-2027',
      userUid: adminUid,
      userEmail: adminEmail
    });
    assert.equal(result.importedCount, 1);
    assert.equal(result.skippedDuplicateCount, 2);
    assert.equal(result.failedCount, 6);
    assert.equal(result.outcomes.find(o => o.fullName === 'UNIQUE KID' && o.status === 'imported')?.registrationNumber, '31');

    // Formula-safe CSV export check
    const reportCsv = generateImportReportCsv([
      {
        sourceRowNumber: 2,
        fullName: '=SUM(1+1)',
        gender: 'Boy',
        dateOfBirth: '',
        parentName: '',
        parentContact: '',
        photoUrl: '',
        status: 'failed',
        reason: 'Missing info'
      }
    ]);
    assert.ok(reportCsv.includes("'=SUM(1+1)"), 'Formula prefix must be neutralized with leading apostrophe');
  });

  await check('Test 6: Re-importing the exact same file adds 0 duplicates (idempotent)', async () => {
    const csv = [
      'Student Name,Gender,Date of Birth,Parent/Guardian Name,Parent Contact,Student Photo URL',
      'UNIQUE KID,Boy,2021-11-11,NEW Parent,0788999999,',
      'KEZA Aline,Girl,2021-05-14,MUKAMANA Marie,0788123401,'
    ].join('\n');
    const parsed = parseStudentImportBuffer('retry.csv', strToU8(csv));
    const existing = getLocalNurseryStudents(adminUid);
    const evaluated = evaluateImportRows(parsed.rows, existing, 'N1', '2026-2027');
    const result = await bulkImportNurseryStudents({
      rows: evaluated,
      targetClass: 'N1',
      academicYear: '2026-2027',
      userUid: adminUid,
      userEmail: adminEmail
    });
    assert.equal(result.importedCount, 0);
    assert.equal(result.skippedDuplicateCount, 2);
    assert.equal(getLocalNurseryStudents(adminUid).length, 31);
  });

  await check('Test 7 & 8: Deleted Reg No never reused; reopen class confirms full persistence', async () => {
    const before = getLocalNurseryStudents(adminUid);
    const student31 = before.find(s => s.registrationNumber === '31')!;
    assert.ok(student31);
    await deleteNurseryStudent(student31.id, adminUid);
    assert.equal(getNextNurseryRegistrationNumber(getLocalNurseryStudents(adminUid), adminUid), '32');

    // Verify Reg column in file is ignored with notice
    const csvWithReg = 'Reg No,Student Name,Gender\n999,NEW FINAL STUDENT,Girl';
    const parsed = parseStudentImportBuffer('with_reg.csv', strToU8(csvWithReg));
    assert.equal(parsed.ignoredRegColumnDetected, true);
    const evaluated = evaluateImportRows(parsed.rows, getLocalNurseryStudents(adminUid), 'N1', '2026-2027');
    const res = await bulkImportNurseryStudents({
      rows: evaluated,
      targetClass: 'N1',
      academicYear: '2026-2027',
      userUid: adminUid,
      userEmail: adminEmail
    });
    assert.equal(res.importedCount, 1);
    assert.equal(res.storageMode, 'localStorage');
    assert.equal(res.outcomes[0].registrationNumber, '32');

    // Reopen N1 and check count & fields
    const n1 = getLocalNurseryStudents(adminUid).filter(s => s.classGrade === 'N1');
    const n2 = getLocalNurseryStudents(adminUid).filter(s => s.classGrade === 'N2');
    assert.equal(n1.length, 11); // 10 original + 1 new (deleted #31)
    assert.equal(n2.length, 20);
    const keza = n1.find(s => s.fullName === 'KEZA Aline')!;
    assert.equal(keza.registrationNumber, '1');
    assert.equal(keza.parentName, 'MUKAMANA Marie');
    assert.equal(keza.parentContact, '0788123401');
    assert.equal(keza.academicYear, '2026-2027');
  });

  await check('Security & Isolation: Teachers A & B import strictly into own schools; unauthenticated rejected', async () => {
    const teacherAUid = 'school-a-teacher-uid';
    const teacherAEmail = 'teacher.a@schoola.rw';
    const teacherBUid = 'school-b-teacher-uid';
    const teacherBEmail = 'teacher.b@schoolb.rw';

    // Teacher A imports 2 students -> gets Reg Nos 1, 2
    const csvA = 'Student Name,Gender,Date of Birth\nALICE School A,Girl,2021-01-10\nBOB School A,Boy,2021-02-15';
    const parsedA = parseStudentImportBuffer('school_a.csv', strToU8(csvA));
    const evalA = evaluateImportRows(parsedA.rows, getLocalNurseryStudents(teacherAUid), 'N1', '2026-2027');
    const resA = await bulkImportNurseryStudents({
      rows: evalA,
      targetClass: 'N1',
      academicYear: '2026-2027',
      userUid: teacherAUid,
      userEmail: teacherAEmail
    });
    assert.equal(resA.success, true);
    assert.equal(resA.storageMode, 'localStorage');
    assert.equal(resA.importedCount, 2);
    assert.deepEqual(resA.outcomes.map(o => o.registrationNumber), ['1', '2']);

    // Teacher B imports same student name into School B -> isolated! Gets Reg No 1 (not blocked by School A)
    const csvB = 'Student Name,Gender,Date of Birth\nALICE School A,Girl,2021-01-10';
    const parsedB = parseStudentImportBuffer('school_b.csv', strToU8(csvB));
    const evalB = evaluateImportRows(
      parsedB.rows,
      [...getLocalNurseryStudents(teacherBUid)],
      'N1',
      '2026-2027'
    );
    const resB = await bulkImportNurseryStudents({
      rows: evalB,
      targetClass: 'N1',
      academicYear: '2026-2027',
      userUid: teacherBUid,
      userEmail: teacherBEmail,
      // Even if someone passes School A records in extraKnownStudents, ownerUid isolation ignores them
      extraKnownStudents: getLocalNurseryStudents(teacherAUid)
    });
    assert.equal(resB.success, true);
    assert.equal(resB.storageMode, 'localStorage');
    assert.equal(resB.importedCount, 1);
    assert.equal(resB.outcomes[0].registrationNumber, '1');
    assert.equal(getLocalNurseryStudents(teacherAUid).length, 2);
    assert.equal(getLocalNurseryStudents(teacherBUid).length, 1);

    // Unauthenticated rejected
    const unauthRes = await bulkImportNurseryStudents({
      rows: evalA,
      targetClass: 'N1',
      academicYear: '2026-2027',
      userUid: '',
      userEmail: ''
    });
    assert.equal(unauthRes.success, false);

    // Unsupported formats
    assert.ok(parseStudentImportBuffer('bad.xlsm', new Uint8Array([1, 2, 3, 4])).error);
    assert.ok(parseStudentImportBuffer('bad.exe', new Uint8Array([1, 2, 3, 4])).error);
    assert.ok(parseStudentImportBuffer('fake.xlsx', strToU8('not a zip')).error);
    assert.ok(parseStudentImportBuffer('fake.csv', new Uint8Array([0x41, 0x00, 0x42])).error);

    // Macro-infected xlsx
    const macroXlsx = buildXlsxWithRows(
      [['Student Name', 'Gender'], ['Test', 'Boy']],
      { 'xl/vbaProject.bin': strToU8('fake macro binary') }
    );
    const macroParsed = parseStudentImportBuffer('macro.xlsx', macroXlsx);
    assert.ok(macroParsed.error && /macro/i.test(macroParsed.error));

    // Oversized file (>5MB)
    const bigBytes = new Uint8Array(5 * 1024 * 1024 + 10);
    assert.ok(parseStudentImportBuffer('huge.csv', bigBytes).error);
  });

  await check('Visual Header Designer: import_students element supports add, move, resize, restyle, hide/show & save', async () => {
    const {
      HEADER_ELEMENT_LIBRARY,
      createHeaderElementFromType,
      moveHeaderElementByDelta,
      resizeHeaderElementByHandle,
      normalizeVisualHeaderDesignConfig,
      createDefaultHeaderDesignerConfig,
      isHeaderElementEffectivelyVisible,
      resolveHeaderImportStudentsState
    } = await import('../src/utils/headerDesignerUtils');
    const fs = await import('node:fs');

    // Registered in existing library
    const meta = HEADER_ELEMENT_LIBRARY.find((item) => item.type === 'import_students');
    assert.ok(meta, 'import_students must exist in HEADER_ELEMENT_LIBRARY');

    const baseConfig = createDefaultHeaderDesignerConfig();
    const row = baseConfig.rows[0];
    const col = row.columns[0];
    const created = createHeaderElementFromType('import_students', row.id, col.id, undefined, 9);
    assert.equal(created.type, 'import_students');
    assert.equal(created.layout.desktop.visible, true);
    assert.equal(created.layout.tablet.visible, true);
    assert.equal(created.layout.mobile.visible, true);

    // Drag-and-drop move on desktop
    const moved = moveHeaderElementByDelta(created, 'desktop', 20, 10, 0);
    assert.ok(moved.layout.desktop.xPercent > created.layout.desktop.xPercent);

    // Resize width & height on desktop
    const resized = resizeHeaderElementByHandle(moved, 'desktop', 'se', 10, 16, 1200, 120);
    assert.ok(resized.layout.desktop.widthPercent > moved.layout.desktop.widthPercent);
    assert.ok(resized.layout.desktop.heightPx > moved.layout.desktop.heightPx);

    // Customize label, color, and hide on mobile while keeping visible on desktop & tablet
    const customized = {
      ...resized,
      props: { ...resized.props, text: 'Upload Class List' },
      style: { ...resized.style, backgroundColor: '#0f766e', textColor: '#ffffff' },
      layout: {
        ...resized.layout,
        mobile: { ...resized.layout.mobile, visible: false }
      }
    };

    // Save & reload normalization check
    const saved = normalizeVisualHeaderDesignConfig({
      ...baseConfig,
      elements: [...baseConfig.elements, customized]
    });
    const reloadedEl = saved.elements.find((e) => e.type === 'import_students');
    assert.ok(reloadedEl, 'Saved import_students element must survive normalizeVisualHeaderDesignConfig');
    assert.equal(reloadedEl!.props.text, 'Upload Class List');
    assert.equal(reloadedEl!.style.backgroundColor, '#0f766e');
    assert.equal(reloadedEl!.layout.desktop.visible, true);
    assert.equal(reloadedEl!.layout.tablet.visible, true);
    assert.equal(reloadedEl!.layout.mobile.visible, false);

    // Verify mutual exclusivity invariant across desktop, tablet, mobile
    const assertExclusive = (cfg: any, vp: 'desktop' | 'tablet' | 'mobile') => {
      const state = resolveHeaderImportStudentsState(cfg, vp);
      assert.equal(
        state.isRenderedInHeader !== state.shouldShowFallbackButton,
        true,
        `Invariant violated on ${vp}: rendered=${state.isRenderedInHeader}, fallback=${state.shouldShowFallbackButton}`
      );
      return state;
    };

    // 1. No element -> fallback shown on all viewports
    for (const vp of ['desktop', 'tablet', 'mobile'] as const) {
      const st = assertExclusive({ ...baseConfig, enabled: true, elements: [] }, vp);
      assert.equal(st.reason, 'no_element');
      assert.equal(st.shouldShowFallbackButton, true);
    }

    // 2. headerDesigner disabled -> fallback shown on all viewports
    for (const vp of ['desktop', 'tablet', 'mobile'] as const) {
      const st = assertExclusive({ ...saved, enabled: false }, vp);
      assert.equal(st.reason, 'designer_disabled');
      assert.equal(st.shouldShowFallbackButton, true);
    }

    // 3. Enabled & hidden on mobile only -> desktop/tablet render in header, mobile uses fallback
    const enabledSaved = { ...saved, enabled: true };
    const deskState = assertExclusive(enabledSaved, 'desktop');
    assert.equal(deskState.isRenderedInHeader, true);
    assert.equal(deskState.shouldShowFallbackButton, false);
    const tabState = assertExclusive(enabledSaved, 'tablet');
    assert.equal(tabState.isRenderedInHeader, true);
    assert.equal(tabState.shouldShowFallbackButton, false);
    const mobState = assertExclusive(enabledSaved, 'mobile');
    assert.equal(mobState.isRenderedInHeader, false);
    assert.equal(mobState.shouldShowFallbackButton, true);

    // 4. Row disabled -> fallback shown on all viewports
    const disabledRowCfg = {
      ...enabledSaved,
      rows: enabledSaved.rows.map((r) => (r.id === row.id ? { ...r, enabled: false } : r))
    };
    for (const vp of ['desktop', 'tablet', 'mobile'] as const) {
      const st = assertExclusive(disabledRowCfg, vp);
      assert.equal(st.isRenderedInHeader, false);
      assert.equal(st.shouldShowFallbackButton, true);
    }

    // 5. Row hidden on tablet only -> desktop in header, tablet fallback
    const tabletHiddenRowCfg = {
      ...enabledSaved,
      rows: enabledSaved.rows.map((r) =>
        r.id === row.id ? { ...r, visible: { ...r.visible, tablet: false } } : r
      )
    };
    assert.equal(assertExclusive(tabletHiddenRowCfg, 'desktop').isRenderedInHeader, true);
    assert.equal(assertExclusive(tabletHiddenRowCfg, 'tablet').shouldShowFallbackButton, true);

    // 6. Missing column -> fallback shown
    const badColEl = { ...reloadedEl!, columnId: 'missing-col' };
    const missingColCfg = {
      ...enabledSaved,
      elements: enabledSaved.elements.map((e) => (e.id === reloadedEl!.id ? badColEl : e))
    };
    assert.equal(assertExclusive(missingColCfg, 'desktop').shouldShowFallbackButton, true);

    // 7. Hidden parent container -> fallback shown
    const containerEl = createHeaderElementFromType('container', row.id, col.id, undefined, 1);
    const hiddenContainer = {
      ...containerEl,
      layout: {
        ...containerEl.layout,
        desktop: { ...containerEl.layout.desktop, visible: false }
      }
    };
    const childEl = { ...reloadedEl!, parentId: hiddenContainer.id };
    const hiddenParentCfg = {
      ...enabledSaved,
      elements: [hiddenContainer, childEl]
    };
    assert.equal(isHeaderElementEffectivelyVisible(hiddenParentCfg, childEl, 'desktop'), false);
    assert.equal(assertExclusive(hiddenParentCfg, 'desktop').shouldShowFallbackButton, true);

    // 8. Non-container parent -> fallback shown (matches WebsiteHeader rendering)
    const textParent = createHeaderElementFromType('text', row.id, col.id, undefined, 1);
    const childOfNonContainer = { ...reloadedEl!, parentId: textParent.id };
    const nonContainerParentCfg = {
      ...enabledSaved,
      elements: [textParent, childOfNonContainer]
    };
    assert.equal(isHeaderElementEffectivelyVisible(nonContainerParentCfg, childOfNonContainer, 'desktop'), false);
    assert.equal(assertExclusive(nonContainerParentCfg, 'desktop').shouldShowFallbackButton, true);

    // 9. Cyclic parent chain -> terminates safely and falls back
    const c1 = { ...containerEl, id: 'cyc-1', parentId: 'cyc-2' };
    const c2 = { ...containerEl, id: 'cyc-2', parentId: 'cyc-1' };
    const cycChild = { ...reloadedEl!, parentId: 'cyc-1' };
    const cyclicCfg = {
      ...enabledSaved,
      elements: [c1, c2, cycChild]
    };
    assert.equal(isHeaderElementEffectivelyVisible(cyclicCfg, cycChild, 'desktop'), false);
    assert.equal(assertExclusive(cyclicCfg, 'desktop').shouldShowFallbackButton, true);

    // Verify WebsiteHeader, VisualHeaderDesigner (Clean Preview), HeaderElementRenderer, NurseryReportsView & Modal wiring
    const headerSrc = fs.readFileSync('src/components/WebsiteHeader.tsx', 'utf8');
    assert.ok(headerSrc.includes('isHeaderElementEffectivelyVisible(headerDesigner, el, activeViewport)'));
    const designerSrc = fs.readFileSync('src/components/VisualHeaderDesigner.tsx', 'utf8');
    assert.ok(designerSrc.includes('isInHeaderDesigner={true}'));
    const rendererSrc = fs.readFileSync('src/components/HeaderElementRenderer.tsx', 'utf8');
    assert.ok(rendererSrc.includes("case 'import_students':"));
    assert.ok(rendererSrc.includes("!isEditorMode && !isInHeaderDesigner && currentPage !== 'nursery'"));
    assert.ok(rendererSrc.includes('isInHeaderDesigner={isInHeaderDesigner}'));
    assert.ok(rendererSrc.includes('isezerano:open-bulk-import'));
    const nurserySrc = fs.readFileSync('src/views/NurseryReportsView.tsx', 'utf8');
    assert.ok(nurserySrc.includes('handleOpenAddStudent'));
    assert.ok(nurserySrc.includes('isezerano:open-bulk-import'));
    assert.ok(nurserySrc.includes('resolveHeaderImportStudentsState'));
    const modalSrc = fs.readFileSync('src/components/NurseryBulkImportModal.tsx', 'utf8');
    assert.ok(modalSrc.includes('localStorage'));
    assert.ok(modalSrc.includes('Ntibabikwa kuri Cloud Firestore') || modalSrc.includes('Ntiboherejwe kuri Cloud Firestore'));
  });

  console.log('===========================================================');
  console.log(`BULK IMPORT TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('===========================================================');
  if (failed > 0) process.exit(1);
})();
