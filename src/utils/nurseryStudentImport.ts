/**
 * Bulk Student Upload Engine (Excel .xlsx & CSV .csv)
 * - Uses already-installed `fflate` for safe, zero-vulnerability OOXML (.xlsx) reading & template generation.
 * - Enforces strict file-type, magic-byte, macro-rejection, zip-bomb, row-limit, and URL validations.
 * - Validates Student Name, Gender, Date of Birth, Parent Contact, Photo URL, and Class mismatch.
 * - Detects duplicates both against existing class records and inside the uploaded file.
 * - Produces formula-injection-safe CSV reports for skipped/failed rows.
 */

import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate';
import type { NurseryGender, NurseryStudent } from '../types/nurseryReport';

export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB compressed
export const MAX_UNZIPPED_BYTES = 15 * 1024 * 1024; // 15 MB total decompressed cap
export const MAX_IMPORT_ROWS = 500;
export const ALLOWED_IMPORT_EXTENSIONS = ['.xlsx', '.csv'] as const;

export const STUDENT_TEMPLATE_HEADERS = [
  'Student Name',
  'Gender',
  'Date of Birth',
  'Parent/Guardian Name',
  'Parent Contact',
  'Student Photo URL'
] as const;

export type ImportColumnField =
  | 'fullName'
  | 'gender'
  | 'dateOfBirth'
  | 'parentName'
  | 'parentContact'
  | 'photoUrl'
  | 'classGrade'
  | 'ignoredRegNo';

export type DuplicateResolution = 'skip' | 'import_anyway';

export interface ParsedStudentDraft {
  /** Stable local row ID for React list keys & editing */
  tempId: string;
  /** Original 1-based row number in the spreadsheet (header = row 1, first student = row 2) */
  sourceRowNumber: number;
  fullName: string;
  gender: string;
  dateOfBirth: string;
  parentName: string;
  parentContact: string;
  photoUrl: string;
  /** Optional class value if the uploaded file included a Class/Grade column */
  sourceClassGrade?: string;
  /** Admin's explicit resolution when flagged as a possible duplicate */
  duplicateAction: DuplicateResolution;
}

export interface EvaluatedStudentRow extends ParsedStudentDraft {
  normalizedGender: NurseryGender | null;
  normalizedDob: string;
  normalizedContact: string;
  normalizedPhotoUrl: string;
  importKey: string;
  errors: string[];
  warnings: string[];
  isDuplicateExisting: boolean;
  isDuplicateInFile: boolean;
  duplicateReason: string | null;
  existingMatchName?: string;
  existingMatchRegNo?: string;
  /** True when the row has no blocking validation errors and is not skipped as a duplicate */
  willImport: boolean;
}

export interface ParsedStudentFileResult {
  fileName: string;
  fileType: 'xlsx' | 'csv';
  rows: ParsedStudentDraft[];
  ignoredRegColumnDetected: boolean;
  classColumnDetected: boolean;
  warnings: string[];
  error?: string;
}

export interface BulkImportRowOutcome {
  sourceRowNumber: number;
  fullName: string;
  gender: string;
  dateOfBirth: string;
  parentName: string;
  parentContact: string;
  photoUrl: string;
  status: 'imported' | 'skipped_duplicate' | 'failed';
  registrationNumber?: string;
  reason?: string;
}

export interface BulkImportResult {
  success: boolean;
  error?: string;
  targetClass: string;
  academicYear: string;
  importedCount: number;
  skippedDuplicateCount: number;
  failedCount: number;
  storageMode?: 'localStorage';
  outcomes: BulkImportRowOutcome[];
}

/* =========================================================================
   1. STRING, URL, DATE & SECURITY SANITIZATION HELPERS
   ========================================================================= */

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export const cleanCellText = (raw: unknown): string => {
  if (raw === null || raw === undefined) return '';
  return String(raw)
    .replace(/\uFEFF/g, '')
    .replace(CONTROL_CHARS_RE, '')
    .replace(/\s+/g, ' ')
    .trim();
};

const normalizeToken = (value: string): string =>
  cleanCellText(value).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const normalizeHeader = (header: string): string =>
  cleanCellText(header).toLowerCase().replace(/[^a-z0-9]+/g, '');

const decodeXmlEntities = (input: string): string =>
  input.replace(/&(#x[0-9a-fA-F]+|#\d+|lt|gt|amp|quot|apos);/g, (_match, entity: string) => {
    switch (entity) {
      case 'lt': return '<';
      case 'gt': return '>';
      case 'amp': return '&';
      case 'quot': return '"';
      case 'apos': return "'";
      default: {
        const isHex = entity.startsWith('#x');
        const code = parseInt(isHex ? entity.slice(2) : entity.slice(1), isHex ? 16 : 10);
        if (Number.isFinite(code) && code >= 9 && code <= 0x10ffff) {
          try {
            return String.fromCodePoint(code);
          } catch {
            return '';
          }
        }
        return '';
      }
    }
  });

const escapeXml = (input: string): string =>
  input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

/**
 * Neutralize spreadsheet formula prefixes (CWE-1236) when exporting CSV cells
 * so downloaded error reports can be safely opened in Excel or Google Sheets.
 */
export const escapeCsvCell = (value: unknown): string => {
  const str = cleanCellText(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r;]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
};

/**
 * Validates photo URL strictly allowing only http:// or https:// URLs.
 */
export const validatePhotoUrl = (raw: string): { valid: boolean; normalized: string; error?: string } => {
  const trimmed = cleanCellText(raw);
  if (!trimmed) return { valid: true, normalized: '' };
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    return { valid: false, normalized: '', error: 'URL y\'ifoto ntiyemewe (http/https gusa).' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, normalized: '', error: 'URL y\'ifoto igomba gutangira na http:// cyangwa https://.' };
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return { valid: false, normalized: '', error: 'URL y\'ifoto ntigaragara neza.' };
    }
    if (trimmed.length > 1000) {
      return { valid: false, normalized: '', error: 'URL y\'ifoto ni ndende cyane.' };
    }
    return { valid: true, normalized: parsed.toString() };
  } catch {
    return { valid: false, normalized: '', error: 'URL y\'ifoto si yo (e.g. https://...).' };
  }
};

/**
 * Normalizes Gender against allowed system values.
 */
export const normalizeGender = (raw: string): NurseryGender | null => {
  const token = normalizeToken(raw);
  if (!token) return null;
  if (['boy', 'b', 'm', 'male', 'gabo', 'umuhungu', 'garcon', 'garçon'].includes(token)) {
    return 'Boy';
  }
  if (['girl', 'g', 'f', 'female', 'gore', 'umukobwa', 'fille'].includes(token)) {
    return 'Girl';
  }
  return null;
};

const isValidCalendarDate = (year: number, month: number, day: number): boolean => {
  const maxYear = new Date().getFullYear();
  if (year < 1990 || year > maxYear) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
};

const formatDateIso = (year: number, month: number, day: number): string =>
  `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

/**
 * Converts Excel serial date number (1900 date system) to YYYY-MM-DD.
 */
const excelSerialToIso = (serial: number): string | null => {
  if (!Number.isFinite(serial) || serial < 32874 || serial > 60000) return null; // ~1990..2064
  const excelEpochUtc = Date.UTC(1899, 11, 30);
  const dt = new Date(excelEpochUtc + Math.floor(serial) * 86400000);
  const y = dt.getUTCFullYear();
  const m = dt.getUTCMonth() + 1;
  const d = dt.getUTCDate();
  return isValidCalendarDate(y, m, d) ? formatDateIso(y, m, d) : null;
};

/**
 * Parses and validates Date of Birth in YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, or Excel serial format.
 */
export const validateDateOfBirth = (raw: string): { valid: boolean; normalized: string; error?: string } => {
  const trimmed = cleanCellText(raw);
  if (!trimmed) return { valid: true, normalized: '' };

  // Excel serial number (e.g. "44330")
  if (/^\d{5}(\.\d+)?$/.test(trimmed)) {
    const iso = excelSerialToIso(Number(trimmed));
    if (iso) return { valid: true, normalized: iso };
    return { valid: false, normalized: '', error: `Itariki "${trimmed}" ntisobanutse (koresha YYYY-MM-DD).` };
  }

  // ISO: YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = trimmed.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (isValidCalendarDate(y, m, d)) {
      return { valid: true, normalized: formatDateIso(y, m, d) };
    }
    return { valid: false, normalized: '', error: `Itariki "${trimmed}" ntiyemewe cyangwa ntibaho.` };
  }

  // Day-first: DD/MM/YYYY or DD-MM-YYYY (common in Rwanda/East Africa)
  const dmyMatch = trimmed.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmyMatch) {
    const first = Number(dmyMatch[1]);
    const second = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    // Prefer DD/MM/YYYY; fallback to MM/DD/YYYY only if first <= 12 and second > 12
    if (isValidCalendarDate(year, second, first)) {
      return { valid: true, normalized: formatDateIso(year, second, first) };
    }
    if (first <= 12 && second > 12 && isValidCalendarDate(year, first, second)) {
      return { valid: true, normalized: formatDateIso(year, first, second) };
    }
    return { valid: false, normalized: '', error: `Itariki "${trimmed}" ntiyemewe (koresha YYYY-MM-DD cyangwa DD/MM/YYYY).` };
  }

  return { valid: false, normalized: '', error: `Itariki "${trimmed}" ntiri mu buryo bwemewe (YYYY-MM-DD cyangwa DD/MM/YYYY).` };
};

/**
 * Validates optional Parent Contact phone number (preserves leading zeros safely).
 */
export const validateParentContact = (raw: string): { valid: boolean; normalized: string; error?: string } => {
  const trimmed = cleanCellText(raw);
  if (!trimmed) return { valid: true, normalized: '' };

  if (/[a-zA-Z]/.test(trimmed)) {
    return { valid: false, normalized: '', error: `Telefoni "${trimmed}" irimo inyuguti.` };
  }

  const compact = trimmed.replace(/[\s\-().]/g, '');
  if (!/^\+?\d{7,15}$/.test(compact)) {
    return { valid: false, normalized: '', error: `Telefoni "${trimmed}" ntiyuzuye cyangwa si yo.` };
  }

  // Normalize common Excel-dropped leading zero on 9-digit Rwanda mobile numbers (e.g. 788123456 -> 0788123456)
  if (/^7[2389]\d{7}$/.test(compact)) {
    return { valid: true, normalized: `0${compact}` };
  }

  return { valid: true, normalized: compact };
};

/* =========================================================================
   2. DETERMINISTIC IMPORT KEY & HASH (IDEMPOTENT RETRY SAFETY)
   ========================================================================= */

export const buildStudentImportKey = (
  classGrade: string,
  academicYear: string,
  fullName: string,
  gender: string,
  dateOfBirth: string = ''
): string => {
  return [
    normalizeToken(classGrade),
    normalizeToken(academicYear),
    normalizeToken(fullName),
    normalizeToken(gender),
    cleanCellText(dateOfBirth)
  ].join('|');
};

/**
 * FNV-1a 64-bit-like dual 32-bit hash (pure JS, SSR & browser safe) for deterministic student IDs.
 */
export const deterministicStudentIdFromKey = (importKey: string, ownerUid: string): string => {
  const input = `${ownerUid}::${importKey}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const p1 = (h1 >>> 0).toString(36).padStart(7, '0');
  const p2 = (h2 >>> 0).toString(36).padStart(7, '0');
  return `nur-imp-${p1}${p2}`;
};

/* =========================================================================
   3. HEADER MAPPING & RAW MATRIX CONVERSION
   ========================================================================= */

const mapHeaderToField = (rawHeader: string): ImportColumnField | null => {
  const h = normalizeHeader(rawHeader);
  if (!h) return null;

  // Ignored registration / roll number column (assigned automatically)
  if (
    h === 'reg' ||
    h === 'regno' ||
    h === 'regnumber' ||
    h === 'registrationnumber' ||
    h === 'regrollno' ||
    h === 'regrollnumber' ||
    h === 'rollno' ||
    h === 'rollnumber' ||
    h === 'studentid' ||
    h === 'no' ||
    h === 'number' ||
    h === 'nimero'
  ) {
    return 'ignoredRegNo';
  }

  if (
    h.includes('studentname') ||
    h.includes('fullname') ||
    h.includes('learnername') ||
    h === 'name' ||
    h.includes('amazina')
  ) {
    return 'fullName';
  }

  if (h === 'gender' || h === 'sex' || h.includes('igitsina')) {
    return 'gender';
  }

  if (
    h.includes('dateofbirth') ||
    h === 'dob' ||
    h.includes('birthdate') ||
    h.includes('amavuko')
  ) {
    return 'dateOfBirth';
  }

  if (
    h.includes('parentguardianname') ||
    h.includes('parentname') ||
    h.includes('guardianname') ||
    h === 'parent' ||
    h === 'guardian' ||
    h.includes('umubyeyi')
  ) {
    return 'parentName';
  }

  if (
    h.includes('parentcontact') ||
    h.includes('parentphone') ||
    h.includes('guardianphone') ||
    h.includes('guardiancontact') ||
    h === 'phone' ||
    h === 'contact' ||
    h === 'tel' ||
    h === 'telephone' ||
    h.includes('telefoni')
  ) {
    return 'parentContact';
  }

  if (
    h.includes('photourl') ||
    h.includes('studentphoto') ||
    h === 'photo' ||
    h === 'image' ||
    h.includes('ifoto')
  ) {
    return 'photoUrl';
  }

  if (
    h === 'class' ||
    h === 'grade' ||
    h === 'classgrade' ||
    h.includes('icyiciro')
  ) {
    return 'classGrade';
  }

  return null;
};

const convertMatrixToDrafts = (
  matrix: string[][],
  fileName: string,
  fileType: 'xlsx' | 'csv'
): ParsedStudentFileResult => {
  const warnings: string[] = [];
  if (!matrix || matrix.length === 0) {
    return {
      fileName,
      fileType,
      rows: [],
      ignoredRegColumnDetected: false,
      classColumnDetected: false,
      warnings,
      error: 'Iyi file ntirimo amakuru (empty file).'
    };
  }

  // Find header row (first non-empty row within first 5 rows)
  let headerRowIdx = -1;
  for (let i = 0; i < Math.min(matrix.length, 5); i++) {
    if (matrix[i] && matrix[i].some(cell => cleanCellText(cell).length > 0)) {
      headerRowIdx = i;
      break;
    }
  }

  if (headerRowIdx < 0) {
    return {
      fileName,
      fileType,
      rows: [],
      ignoredRegColumnDetected: false,
      classColumnDetected: false,
      warnings,
      error: 'Ntihabonetse umutwe w\'inkingi (header row) muri iyi file.'
    };
  }

  const headerRow = matrix[headerRowIdx];
  const columnMap = new Map<number, ImportColumnField>();
  let ignoredRegColumnDetected = false;
  let classColumnDetected = false;
  let hasNameCol = false;

  headerRow.forEach((cell, colIdx) => {
    const field = mapHeaderToField(cell);
    if (!field) return;
    if (field === 'ignoredRegNo') {
      ignoredRegColumnDetected = true;
      return;
    }
    if (field === 'classGrade') {
      classColumnDetected = true;
    }
    if (field === 'fullName') {
      hasNameCol = true;
    }
    if (!Array.from(columnMap.values()).includes(field)) {
      columnMap.set(colIdx, field);
    }
  });

  if (!hasNameCol) {
    return {
      fileName,
      fileType,
      rows: [],
      ignoredRegColumnDetected,
      classColumnDetected,
      warnings,
      error:
        'Inkingi ya "Student Name" ntiyabonetse. Nyamuneka koresha template yemewe (Student Name, Gender, Date of Birth, Parent/Guardian Name, Parent Contact, Student Photo URL).'
    };
  }

  if (ignoredRegColumnDetected) {
    warnings.push(
      'Inkingi ya Reg / Roll Number yasanganywe muri file yarirengagijwe — system izatanga nimero zikurikirana automatically.'
    );
  }

  const rows: ParsedStudentDraft[] = [];
  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const rawRow = matrix[r] || [];
    const nonEmpty = rawRow.some(cell => cleanCellText(cell).length > 0);
    if (!nonEmpty) continue;

    if (rows.length >= MAX_IMPORT_ROWS) {
      warnings.push(
        `Urutonde rurimo abanyeshuri barenze ${MAX_IMPORT_ROWS}. Hatoranyijwe gusa aba mbere ${MAX_IMPORT_ROWS}.`
      );
      break;
    }

    const getField = (target: ImportColumnField): string => {
      for (const [colIdx, field] of columnMap.entries()) {
        if (field === target) {
          return cleanCellText(rawRow[colIdx] ?? '');
        }
      }
      return '';
    };

    rows.push({
      tempId: `imp-row-${r + 1}-${rows.length}`,
      sourceRowNumber: r + 1,
      fullName: getField('fullName'),
      gender: getField('gender'),
      dateOfBirth: getField('dateOfBirth'),
      parentName: getField('parentName'),
      parentContact: getField('parentContact'),
      photoUrl: getField('photoUrl'),
      sourceClassGrade: classColumnDetected ? getField('classGrade') : undefined,
      duplicateAction: 'skip'
    });
  }

  if (rows.length === 0) {
    return {
      fileName,
      fileType,
      rows: [],
      ignoredRegColumnDetected,
      classColumnDetected,
      warnings,
      error: 'Nta banyeshuri babonetse munsi y\'umutwe w\'inkingi.'
    };
  }

  return {
    fileName,
    fileType,
    rows,
    ignoredRegColumnDetected,
    classColumnDetected,
    warnings
  };
};

/* =========================================================================
   4. CSV PARSER (RFC 4180, BOM, COMMA / SEMICOLON AUTO-DETECT)
   ========================================================================= */

const detectCsvDelimiter = (sample: string): ',' | ';' => {
  const firstLine = sample.split(/\r?\n/)[0] || '';
  let commas = 0;
  let semis = 0;
  let inQuotes = false;
  for (let i = 0; i < firstLine.length; i++) {
    const ch = firstLine[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && ch === ',') commas++;
    else if (!inQuotes && ch === ';') semis++;
  }
  return semis > commas ? ';' : ',';
};

export const parseCsvToMatrix = (text: string): string[][] => {
  const cleaned = text.replace(/^\uFEFF/, '');
  const delimiter = detectCsvDelimiter(cleaned);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
};

/* =========================================================================
   5. HARDENED OOXML (.xlsx) PARSER USING fflate
   ========================================================================= */

const colLettersToIndex = (letters: string): number => {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    const code = letters.toUpperCase().charCodeAt(i);
    if (code < 65 || code > 90) return -1;
    idx = idx * 26 + (code - 64);
  }
  return idx - 1;
};

const extractSharedStrings = (xml: string): string[] => {
  const strings: string[] = [];
  const siMatches = xml.match(/<si(?:\s[^>]*)?>[\s\S]*?<\/si>/g) || [];
  for (const si of siMatches) {
    const textParts: string[] = [];
    const tRegex = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
    let m: RegExpExecArray | null;
    while ((m = tRegex.exec(si)) !== null) {
      textParts.push(decodeXmlEntities(m[1]));
    }
    strings.push(textParts.join(''));
  }
  return strings;
};

/**
 * Extracts cell style indices that represent date formats from xl/styles.xml.
 */
const extractDateStyleIndices = (stylesXml?: string): Set<number> => {
  const dateStyleIndexes = new Set<number>();
  if (!stylesXml) return dateStyleIndexes;

  // Built-in Excel date/time numFmtIds
  const dateFmtIds = new Set<number>([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 30, 36, 45, 46, 47, 50, 57]);

  // Custom numFmts
  const numFmtRegex = /<numFmt\b[^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"[^>]*\/?>/g;
  let m: RegExpExecArray | null;
  while ((m = numFmtRegex.exec(stylesXml)) !== null) {
    const id = Number(m[1]);
    const code = decodeXmlEntities(m[2]).replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '').toLowerCase();
    if (/[ymd]/.test(code) && !/^[0#.,%]+$/.test(code)) {
      dateFmtIds.add(id);
    }
  }

  // cellXfs
  const cellXfsMatch = stylesXml.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/);
  if (cellXfsMatch) {
    const xfMatches = cellXfsMatch[1].match(/<xf\b[^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g) || [];
    xfMatches.forEach((xf, index) => {
      const fmtMatch = xf.match(/\bnumFmtId="(\d+)"/);
      if (fmtMatch && dateFmtIds.has(Number(fmtMatch[1]))) {
        dateStyleIndexes.add(index);
      }
    });
  }

  return dateStyleIndexes;
};

const resolveFirstSheetPath = (files: Record<string, Uint8Array>): string | null => {
  const candidates = Object.keys(files).filter(name => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name));
  if (files['xl/workbook.xml'] && files['xl/_rels/workbook.xml.rels']) {
    const wbXml = strFromU8(files['xl/workbook.xml']);
    const relsXml = strFromU8(files['xl/_rels/workbook.xml.rels']);
    const firstSheetMatch = wbXml.match(/<sheet\b[^>]*\br:id="([^"]+)"/);
    if (firstSheetMatch) {
      const targetId = firstSheetMatch[1];
      const relRegex = new RegExp(`<Relationship\\b[^>]*Id="${targetId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*Target="([^"]+)"`, 'i');
      const relMatch = relsXml.match(relRegex);
      if (relMatch) {
        let target = relMatch[1].replace(/^\/+/, '');
        if (!target.startsWith('xl/')) {
          target = `xl/${target}`;
        }
        if (files[target]) return target;
      }
    }
  }
  if (files['xl/worksheets/sheet1.xml']) return 'xl/worksheets/sheet1.xml';
  candidates.sort();
  return candidates[0] || null;
};

const parseWorksheetXmlToMatrix = (
  sheetXml: string,
  sharedStrings: string[],
  dateStyles: Set<number>
): string[][] => {
  const rows: string[][] = [];
  const rowRegex = /<row\b([^>]*)>([\s\S]*?)<\/row>/g;
  let rowMatch: RegExpExecArray | null;

  while ((rowMatch = rowRegex.exec(sheetXml)) !== null) {
    const rowAttrs = rowMatch[1] || '';
    const rowContent = rowMatch[2] || '';
    const rAttr = rowAttrs.match(/\br="(\d+)"/);
    const rowIdx = rAttr ? Math.max(0, parseInt(rAttr[1], 10) - 1) : rows.length;

    const currentRow: string[] = [];
    const cellRegex = /<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cellMatch: RegExpExecArray | null;
    let fallbackColIdx = 0;

    while ((cellMatch = cellRegex.exec(rowContent)) !== null) {
      const attrs = cellMatch[1] || '';
      const inner = cellMatch[2] || '';

      const refMatch = attrs.match(/\br="([A-Za-z]+)\d+"/);
      const colIdx = refMatch ? colLettersToIndex(refMatch[1]) : fallbackColIdx;
      fallbackColIdx = colIdx >= 0 ? colIdx + 1 : fallbackColIdx + 1;
      if (colIdx < 0 || colIdx > 50) continue;

      const typeMatch = attrs.match(/\bt="([^"]+)"/);
      const cellType = typeMatch ? typeMatch[1] : '';
      const styleMatch = attrs.match(/\bs="(\d+)"/);
      const styleIdx = styleMatch ? Number(styleMatch[1]) : -1;

      let value = '';
      if (cellType === 'inlineStr') {
        const parts: string[] = [];
        const tRegex = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
        let tMatch: RegExpExecArray | null;
        while ((tMatch = tRegex.exec(inner)) !== null) {
          parts.push(decodeXmlEntities(tMatch[1]));
        }
        value = parts.join('');
      } else {
        const vMatch = inner.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/);
        const rawV = vMatch ? decodeXmlEntities(vMatch[1]) : '';
        if (cellType === 's') {
          const sIdx = parseInt(rawV, 10);
          value = Number.isFinite(sIdx) && sharedStrings[sIdx] !== undefined ? sharedStrings[sIdx] : '';
        } else if (cellType === 'b') {
          value = rawV === '1' ? 'TRUE' : 'FALSE';
        } else if (rawV && dateStyles.has(styleIdx) && /^\d+(\.\d+)?$/.test(rawV)) {
          value = excelSerialToIso(Number(rawV)) || rawV;
        } else {
          value = rawV;
        }
      }

      while (currentRow.length <= colIdx) currentRow.push('');
      currentRow[colIdx] = value;
    }

    rows[rowIdx] = currentRow;
  }

  return rows.filter((r): r is string[] => Array.isArray(r));
};

export const parseXlsxBytesToMatrix = (bytes: Uint8Array): { matrix: string[][]; error?: string } => {
  // Check ZIP magic bytes: PK\x03\x04
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 0x03 || bytes[3] !== 0x04) {
    return {
      matrix: [],
      error: 'Iyi file si Excel (.xlsx) nyayo cyangwa yarangiritse.'
    };
  }

  let totalDecompressed = 0;
  let macroDetected = false;
  let zipBombDetected = false;

  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: (entry) => {
        const lower = entry.name.toLowerCase();
        if (lower.includes('vbaproject') || lower.endsWith('.bin') || lower.endsWith('.exe')) {
          macroDetected = true;
          return false;
        }
        totalDecompressed += entry.originalSize || 0;
        if (totalDecompressed > MAX_UNZIPPED_BYTES) {
          zipBombDetected = true;
          return false;
        }
        return (
          lower === 'xl/workbook.xml' ||
          lower === 'xl/_rels/workbook.xml.rels' ||
          lower === 'xl/sharedstrings.xml' ||
          lower === 'xl/styles.xml' ||
          /^xl\/worksheets\/sheet\d+\.xml$/.test(lower)
        );
      }
    });
  } catch {
    return {
      matrix: [],
      error: 'Ntibyashobotse gusoma iyi Excel (.xlsx) file. Reba ko itari password-protected cyangwa yangiritse.'
    };
  }

  if (macroDetected) {
    return {
      matrix: [],
      error: 'Iyi file irimo macros/binary zitemewe kubera umutekano. Bika file nka .xlsx isanzwe (itarimo macros).'
    };
  }

  if (zipBombDetected) {
    return {
      matrix: [],
      error: 'Iyi file ni nini cyane imbere (exceeds 15 MB safety limit). Gabanya umubare w\'ibirimo.'
    };
  }

  const sheetPath = resolveFirstSheetPath(files);
  if (!sheetPath || !files[sheetPath]) {
    return {
      matrix: [],
      error: 'Ntihabonetse worksheet muri iyi Excel (.xlsx) file.'
    };
  }

  const sharedStringsXml = files['xl/sharedStrings.xml'] ? strFromU8(files['xl/sharedStrings.xml']) : '';
  const stylesXml = files['xl/styles.xml'] ? strFromU8(files['xl/styles.xml']) : '';
  const sheetXml = strFromU8(files[sheetPath]);

  const sharedStrings = sharedStringsXml ? extractSharedStrings(sharedStringsXml) : [];
  const dateStyles = extractDateStyleIndices(stylesXml);
  const matrix = parseWorksheetXmlToMatrix(sheetXml, sharedStrings, dateStyles);

  return { matrix };
};

/* =========================================================================
   6. UNIFIED FILE ENTRY POINT (BROWSER & NODE TESTABLE)
   ========================================================================= */

export const parseStudentImportBuffer = (
  fileName: string,
  bytes: Uint8Array
): ParsedStudentFileResult => {
  const safeName = cleanCellText(fileName) || 'students';
  const lowerName = safeName.toLowerCase();

  if (bytes.byteLength === 0) {
    return {
      fileName: safeName,
      fileType: lowerName.endsWith('.csv') ? 'csv' : 'xlsx',
      rows: [],
      ignoredRegColumnDetected: false,
      classColumnDetected: false,
      warnings: [],
      error: 'Iyi file irimo ubusa (0 bytes).'
    };
  }

  if (bytes.byteLength > MAX_IMPORT_FILE_BYTES) {
    return {
      fileName: safeName,
      fileType: lowerName.endsWith('.csv') ? 'csv' : 'xlsx',
      rows: [],
      ignoredRegColumnDetected: false,
      classColumnDetected: false,
      warnings: [],
      error: 'Iyi file irenze 5 MB zemewe. Koresha file ntoya (.xlsx cyangwa .csv).'
    };
  }

  if (lowerName.endsWith('.xlsx')) {
    const { matrix, error } = parseXlsxBytesToMatrix(bytes);
    if (error) {
      return {
        fileName: safeName,
        fileType: 'xlsx',
        rows: [],
        ignoredRegColumnDetected: false,
        classColumnDetected: false,
        warnings: [],
        error
      };
    }
    return convertMatrixToDrafts(matrix, safeName, 'xlsx');
  }

  if (lowerName.endsWith('.csv')) {
    // Reject binary files renamed to .csv
    for (let i = 0; i < Math.min(bytes.length, 4096); i++) {
      if (bytes[i] === 0x00) {
        return {
          fileName: safeName,
          fileType: 'csv',
          rows: [],
          ignoredRegColumnDetected: false,
          classColumnDetected: false,
          warnings: [],
          error: 'Iyi file si CSV nyayo (binary content detected).'
        };
      }
    }
    const text = strFromU8(bytes);
    const matrix = parseCsvToMatrix(text);
    return convertMatrixToDrafts(matrix, safeName, 'csv');
  }

  return {
    fileName: safeName,
    fileType: 'csv',
    rows: [],
    ignoredRegColumnDetected: false,
    classColumnDetected: false,
    warnings: [],
    error: 'Ubwoko bwa file ntibwemewe. Hitamo Excel (.xlsx) cyangwa CSV (.csv) gusa.'
  };
};

export const parseStudentImportFile = async (file: File): Promise<ParsedStudentFileResult> => {
  if (!file) {
    return {
      fileName: '',
      fileType: 'csv',
      rows: [],
      ignoredRegColumnDetected: false,
      classColumnDetected: false,
      warnings: [],
      error: 'Nta file yatoranyijwe.'
    };
  }
  const buffer = await file.arrayBuffer();
  return parseStudentImportBuffer(file.name, new Uint8Array(buffer));
};

/* =========================================================================
   7. ROW VALIDATION & DUPLICATE DETECTION
   ========================================================================= */

export const evaluateImportRows = (
  drafts: ParsedStudentDraft[],
  existingStudents: NurseryStudent[],
  targetClass: string,
  academicYear: string
): EvaluatedStudentRow[] => {
  const normTargetClass = normalizeToken(targetClass);
  const normTargetYear = normalizeToken(academicYear);

  // Scope existing students to the selected class (and academic year if set on the record)
  const existingInClass = existingStudents.filter((s) => {
    if (normalizeToken(s.classGrade) !== normTargetClass) return false;
    if (s.academicYear && normTargetYear && normalizeToken(s.academicYear) !== normTargetYear) {
      return false;
    }
    return true;
  });

  const existingByImportKey = new Map<string, NurseryStudent>();
  const existingByNameGender = new Map<string, NurseryStudent>();
  const existingByNameDob = new Map<string, NurseryStudent>();
  const existingByName = new Map<string, NurseryStudent>();

  for (const st of existingInClass) {
    if (st.importKey) {
      existingByImportKey.set(st.importKey, st);
    }
    const nameKey = normalizeToken(st.fullName);
    const genderKey = normalizeToken(normalizeGender(st.gender || '') || st.gender || '');
    const dobKey = cleanCellText(st.dateOfBirth || '');
    const derivedKey = buildStudentImportKey(
      targetClass,
      st.academicYear || academicYear,
      st.fullName,
      normalizeGender(st.gender || '') || st.gender || '',
      dobKey
    );
    existingByImportKey.set(derivedKey, st);
    if (nameKey && genderKey) {
      existingByNameGender.set(`${nameKey}|${genderKey}`, st);
    }
    if (nameKey && dobKey) {
      existingByNameDob.set(`${nameKey}|${dobKey}`, st);
    }
    if (nameKey && !existingByName.has(nameKey)) {
      existingByName.set(nameKey, st);
    }
  }

  const seenInFile = new Map<string, number>();

  return drafts.map((draft) => {
    const errors: string[] = [];
    const warnings: string[] = [];

    const fullName = cleanCellText(draft.fullName);
    if (!fullName) {
      errors.push('Student Name irakenewe (missing name).');
    } else if (fullName.length < 2) {
      errors.push('Student Name ni ngufi cyane (min 2 chars).');
    } else if (fullName.length > 120) {
      errors.push('Student Name ni ndende cyane (max 120 chars).');
    }

    const normalizedGender = normalizeGender(draft.gender);
    if (!cleanCellText(draft.gender)) {
      errors.push('Gender irakenewe (Boy cyangwa Girl).');
    } else if (!normalizedGender) {
      errors.push(`Gender "${cleanCellText(draft.gender)}" ntiyemewe (koresha Boy/Girl cyangwa Gabo/Gore).`);
    }

    const dobCheck = validateDateOfBirth(draft.dateOfBirth);
    if (!dobCheck.valid && dobCheck.error) {
      errors.push(dobCheck.error);
    }

    const parentName = cleanCellText(draft.parentName);
    if (parentName.length > 120) {
      errors.push('Parent/Guardian Name ni ndende cyane (max 120 chars).');
    }

    const contactCheck = validateParentContact(draft.parentContact);
    if (!contactCheck.valid && contactCheck.error) {
      errors.push(contactCheck.error);
    }

    const photoCheck = validatePhotoUrl(draft.photoUrl);
    if (!photoCheck.valid && photoCheck.error) {
      errors.push(photoCheck.error);
    }

    // Class-mixing guard: if source file had a Class column, block rows targeting a different class
    if (draft.sourceClassGrade && normalizeToken(draft.sourceClassGrade) !== normTargetClass) {
      errors.push(
        `Umunyeshuri ari muri class "${draft.sourceClassGrade}" itandukanye na "${targetClass}" watoranyije.`
      );
    }

    const effectiveGenderStr = normalizedGender || cleanCellText(draft.gender);
    const importKey = buildStudentImportKey(
      targetClass,
      academicYear,
      fullName,
      effectiveGenderStr,
      dobCheck.normalized
    );

    let isDuplicateExisting = false;
    let isDuplicateInFile = false;
    let duplicateReason: string | null = null;
    let existingMatch: NurseryStudent | undefined;

    if (fullName) {
      const nameKey = normalizeToken(fullName);
      const genderKey = normalizeToken(effectiveGenderStr);

      if (existingByImportKey.has(importKey)) {
        existingMatch = existingByImportKey.get(importKey);
        isDuplicateExisting = true;
        duplicateReason = `Asanzwe ari muri ${targetClass} (Reg No. ${existingMatch?.registrationNumber || '—'}).`;
      } else if (dobCheck.normalized && existingByNameDob.has(`${nameKey}|${dobCheck.normalized}`)) {
        existingMatch = existingByNameDob.get(`${nameKey}|${dobCheck.normalized}`);
        isDuplicateExisting = true;
        duplicateReason = `Amazina n'itariki y'amavuko bihuye na "${existingMatch?.fullName}" (Reg No. ${existingMatch?.registrationNumber || '—'}).`;
      } else if (genderKey && existingByNameGender.has(`${nameKey}|${genderKey}`)) {
        existingMatch = existingByNameGender.get(`${nameKey}|${genderKey}`);
        isDuplicateExisting = true;
        duplicateReason = `Amazina n'igitsina bihuye n'umunyeshuri usanzwe muri ${targetClass} (Reg No. ${existingMatch?.registrationNumber || '—'}).`;
      } else if (existingByName.has(nameKey)) {
        existingMatch = existingByName.get(nameKey);
        warnings.push(
          `Izina risa n'irya "${existingMatch?.fullName}" (Reg No. ${existingMatch?.registrationNumber || '—'}) usanzwe muri ${targetClass}.`
        );
      }

      const fileDupeKey = `${nameKey}|${genderKey}|${dobCheck.normalized}`;
      if (seenInFile.has(fileDupeKey)) {
        isDuplicateInFile = true;
        const firstRow = seenInFile.get(fileDupeKey)!;
        duplicateReason = duplicateReason
          ? `${duplicateReason} Nanone yasubiwemo ku murongo wa ${firstRow} muri iyi file.`
          : `Uyu munyeshuri yasubiwemo muri iyi file (ahuye n'umurongo wa ${firstRow}).`;
      } else {
        seenInFile.set(fileDupeKey, draft.sourceRowNumber);
      }
    }

    const isDuplicate = isDuplicateExisting || isDuplicateInFile;
    const willImport =
      errors.length === 0 && (!isDuplicate || draft.duplicateAction === 'import_anyway');

    return {
      ...draft,
      fullName,
      parentName,
      normalizedGender,
      normalizedDob: dobCheck.normalized,
      normalizedContact: contactCheck.normalized,
      normalizedPhotoUrl: photoCheck.normalized,
      importKey,
      errors,
      warnings,
      isDuplicateExisting,
      isDuplicateInFile,
      duplicateReason,
      existingMatchName: existingMatch?.fullName,
      existingMatchRegNo: existingMatch?.registrationNumber,
      willImport
    };
  });
};

/* =========================================================================
   8. REAL EXCEL (.xlsx) TEMPLATE GENERATOR
   ========================================================================= */

const indexToColLetter = (colIdx: number): string => {
  let n = colIdx + 1;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
};

const buildInlineStringSheetXml = (
  rows: string[][],
  colWidths: number[],
  headerStyleIndex?: number
): string => {
  const colsXml = colWidths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join('');

  const rowsXml = rows
    .map((row, rIdx) => {
      const rowNum = rIdx + 1;
      const cellsXml = row
        .map((cell, cIdx) => {
          const ref = `${indexToColLetter(cIdx)}${rowNum}`;
          const styleAttr = rIdx === 0 && headerStyleIndex !== undefined ? ` s="${headerStyleIndex}"` : '';
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${escapeXml(cell)}</t></is></c>`;
        })
        .join('');
      const heightAttr = rIdx === 0 ? ' ht="22" customHeight="1"' : '';
      return `<row r="${rowNum}"${heightAttr}>${cellsXml}</row>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml}</sheetData>
</worksheet>`;
};

/**
 * Generates a valid, styled Microsoft Excel (.xlsx) Student Import Template with:
 * - Sheet 1 ("Students"): exact 6 columns + 1 example student row
 * - Sheet 2 ("Instructions"): concise guidance (Reg No is auto-assigned)
 */
export const generateStudentTemplateXlsxBytes = (): Uint8Array => {
  const studentSheetRows: string[][] = [
    [...STUDENT_TEMPLATE_HEADERS],
    ['KEZA Aline', 'Girl', '2021-05-14', 'MUKAMANA Marie', '0788123456', '']
  ];

  const instructionsRows: string[][] = [
    ['Column', 'Required?', 'Notes & Format'],
    ['Student Name', 'YES', 'Full name of the student (e.g. KEZA Aline).'],
    ['Gender', 'YES', 'Use Boy or Girl (Gabo / Gore also accepted).'],
    ['Date of Birth', 'Optional', 'Format YYYY-MM-DD (e.g. 2021-05-14) or DD/MM/YYYY.'],
    ['Parent/Guardian Name', 'Optional', 'Name of parent or guardian.'],
    ['Parent Contact', 'Optional', 'Valid phone number (e.g. 0788123456).'],
    ['Student Photo URL', 'Optional', 'Direct https:// image link, or leave blank.'],
    ['Reg / Roll Number', 'AUTO', 'Do NOT add in Excel. System assigns unique sequential numbers automatically.'],
    ['Example Row', 'INFO', 'Replace or delete the example student row (KEZA Aline) before uploading your real list.']
  ];

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Students" sheetId="1" r:id="rId1"/>
    <sheet name="Instructions" sheetId="2" r:id="rId2"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F766E"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="1">
    <border><left/><right/><top/><bottom/><diagonal/></border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1">
      <alignment vertical="center"/>
    </xf>
  </cellXfs>
</styleSheet>`;

  const sheet1Xml = buildInlineStringSheetXml(studentSheetRows, [28, 12, 16, 26, 18, 36], 1);
  const sheet2Xml = buildInlineStringSheetXml(instructionsRows, [24, 14, 68], 1);

  return zipSync({
    '[Content_Types].xml': strToU8(contentTypesXml),
    '_rels/.rels': strToU8(rootRelsXml),
    'xl/workbook.xml': strToU8(workbookXml),
    'xl/_rels/workbook.xml.rels': strToU8(workbookRelsXml),
    'xl/styles.xml': strToU8(stylesXml),
    'xl/worksheets/sheet1.xml': strToU8(sheet1Xml),
    'xl/worksheets/sheet2.xml': strToU8(sheet2Xml)
  });
};

export const triggerDownloadBlob = (bytes: Uint8Array, fileName: string, mimeType: string): void => {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 500);
};

export const downloadStudentTemplateXlsx = (): void => {
  const bytes = generateStudentTemplateXlsxBytes();
  triggerDownloadBlob(
    bytes,
    'Student_Import_Template.xlsx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
};

/* =========================================================================
   9. IMPORT REPORT CSV GENERATOR (FORMULA-INJECTION-SAFE)
   ========================================================================= */

export const generateImportReportCsv = (outcomes: BulkImportRowOutcome[], onlyFailedOrSkipped = true): string => {
  const list = onlyFailedOrSkipped
    ? outcomes.filter(o => o.status !== 'imported')
    : outcomes;

  const header = [
    'Row',
    'Student Name',
    'Gender',
    'Date of Birth',
    'Parent/Guardian Name',
    'Parent Contact',
    'Student Photo URL',
    'Status',
    'Reg / Roll No',
    'Reason'
  ].map(escapeCsvCell).join(',');

  const lines = list.map((item) => {
    const statusLabel =
      item.status === 'imported'
        ? 'Imported'
        : item.status === 'skipped_duplicate'
          ? 'Skipped (Duplicate)'
          : 'Failed';
    return [
      item.sourceRowNumber,
      item.fullName,
      item.gender,
      item.dateOfBirth,
      item.parentName,
      item.parentContact,
      item.photoUrl,
      statusLabel,
      item.registrationNumber || '',
      item.reason || ''
    ].map(escapeCsvCell).join(',');
  });

  return `\uFEFF${[header, ...lines].join('\r\n')}`;
};

export const downloadImportReportCsv = (
  outcomes: BulkImportRowOutcome[],
  targetClass: string,
  onlyFailedOrSkipped = true
): void => {
  const csv = generateImportReportCsv(outcomes, onlyFailedOrSkipped);
  const safeClass = targetClass.replace(/[^a-zA-Z0-9_-]/g, '_') || 'Class';
  const suffix = onlyFailedOrSkipped ? 'Failed_And_Skipped' : 'Full_Report';
  triggerDownloadBlob(
    strToU8(csv),
    `Student_Import_${safeClass}_${suffix}.csv`,
    'text/csv;charset=utf-8;'
  );
};
