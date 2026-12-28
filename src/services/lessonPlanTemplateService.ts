import {
  getFixedStageLabel,
  normalizeLessonPlanStages,
  resolveSpecialNeedsDisplayText,
  type LessonPlan
} from './lessonPlanStorageService';
import {
  formatAutomaticCbcColumn,
  formatAutomaticCbcForStage,
  type CbcCompetencesLibrary,
  type CbcStageKey,
  type FormattedCbcSection
} from './cbcCompetencesService';
import {
  localizeTermLabel
} from './lessonPlanTranslationService';
import type {
  ExportLangMode
} from './lessonPlanExportService';

/**
 * Centralized Lesson Plan Template Configuration, Table Grid Engine,
 * Validation, Versioning & Firestore Persistence.
 *
 * Single source of truth consumed by:
 *  - LessonPlanDocument (Preview & PDF capture)
 *  - buildMultiCopyPrintHtml (Print single & multi-copy)
 *  - buildLessonPlanWordBytes (Word .docx single & multi-copy)
 *  - CreateLessonPlanView (Teacher editor reflects approved template)
 *  - AdminLessonPlanTemplateDesigner (Admin-only visual editor)
 */

export type CbcDisplayMode = 'per_stage' | 'repeat_all' | 'shared_merged';

export type TemplateBorderStyle = 'solid' | 'dashed' | 'dotted' | 'double' | 'none';

export interface TemplateBorderSide {
  visible: boolean;
  widthPx: number;
  style: TemplateBorderStyle;
  color: string;
}

export interface TemplateBorders {
  top?: TemplateBorderSide;
  right?: TemplateBorderSide;
  bottom?: TemplateBorderSide;
  left?: TemplateBorderSide;
}

export type TemplateTextAlign = 'left' | 'center' | 'right' | 'justify';
export type TemplateVerticalAlign = 'top' | 'middle' | 'bottom';
export type TemplateTextWrap = 'normal' | 'pre-wrap' | 'nowrap';

export interface TemplateCellStyle {
  fontFamily?: string;
  fontSizePt?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  textAlign?: TemplateTextAlign;
  verticalAlign?: TemplateVerticalAlign;
  color?: string;
  backgroundColor?: string;
  lineHeight?: number;
  paddingTopPx?: number;
  paddingRightPx?: number;
  paddingBottomPx?: number;
  paddingLeftPx?: number;
  paragraphSpacingPx?: number;
  wrap?: TemplateTextWrap;
  letterSpacingPx?: number;
  indentPx?: number;
  borders?: TemplateBorders;
}

export type TemplateCoreSectionId =
  | 'header_bar'
  | 'title'
  | 'meta_grid'
  | 'context_table'
  | 'activities_table'
  | 'evaluation_table';

export type TemplateSectionId = TemplateCoreSectionId | string;

export interface TemplateSectionConfig {
  id: TemplateSectionId;
  label: string;
  visible: boolean;
  spacingBottomPx: number;
  style?: TemplateCellStyle;
  /** Optional custom heading or text block metadata (when id starts with 'blk_') */
  blockKind?: 'heading' | 'subheading' | 'text';
  text?: string;
  textRw?: string;
  textFr?: string;
  isCustomBlock?: boolean;
  duplicatedFrom?: string;
}

export type TemplateTableId =
  | 'meta_grid'
  | 'context_table'
  | 'activities_table'
  | 'evaluation_table';

export type TemplateLabelKey =
  | 'docTitle'
  | 'school'
  | 'teacherName'
  | 'country'
  | 'province'
  | 'district'
  | 'academicYear'
  | 'teacherQualification'
  | 'term'
  | 'date'
  | 'subject'
  | 'classGrade'
  | 'unitNo'
  | 'lessonNo'
  | 'duration'
  | 'classSize'
  | 'specialNeeds'
  | 'unitTopic'
  | 'keyUnitCompetence'
  | 'lessonTitle'
  | 'learningObjectives'
  | 'lessonLocation'
  | 'teachingMaterials'
  | 'references'
  | 'timing'
  | 'activitiesGroup'
  | 'teacherActivities'
  | 'learnerActivities'
  | 'competences'
  | 'stageIntroduction'
  | 'stageDevelopment'
  | 'stageConclusion'
  | 'selfEvaluation'
  | 'cbcGenericHeading'
  | 'cbcCrossCuttingHeading'
  | 'standardNote';

export interface TemplateColumnDef {
  id: string;
  label: string;
  widthPct: number;
  minWidthPct?: number;
  maxWidthPct?: number;
  isCustom?: boolean;
  role?: string;
}

export interface TemplateHiddenByMerge {
  masterRowId: string;
  masterColId: string;
}

export interface TemplateCellDef {
  id: string;
  colId: string;
  /** Semantic binding used to inject dynamic lesson plan data safely */
  binding?: string;
  /** Static text override (used for custom cells, custom headings, or edited boilerplate) */
  staticText?: string;
  colSpan: number;
  rowSpan: number;
  hiddenByMerge?: TemplateHiddenByMerge;
  style?: TemplateCellStyle;
}

export interface TemplateRowDef {
  id: string;
  kind: 'header' | 'data' | 'custom';
  heightPx?: number;
  minHeightPx?: number;
  isCustom?: boolean;
  stageKey?: 'introduction' | 'development' | 'conclusion';
  cells: Record<string, TemplateCellDef>;
}

export interface TemplateTableDef {
  id: TemplateTableId;
  title: string;
  columns: TemplateColumnDef[];
  rows: TemplateRowDef[];
  tableStyle?: TemplateCellStyle;
}

export interface LessonPlanTemplatePageSettings {
  fontFamily: string;
  baseFontSizePt: number;
  tableWidthPct: number;
  borderWidthPx: number;
  borderStyle: TemplateBorderStyle;
  borderColor: string;
  sectionSpacingPx: number;
  defaultOrientation: 'portrait' | 'landscape';
  showStandardNote: boolean;
}

export interface TemplateStageDefaults {
  activitiesDescription?: string;
  stageTimings?: Partial<Record<'introduction' | 'development' | 'conclusion', string>>;
}

export interface LessonPlanTemplateConfig {
  schemaVersion: number;
  version: number;
  updatedAt: string;
  updatedBy: string;
  note?: string;
  /**
   * Default MUST be 'per_stage' so every row (Introduction, Development, Conclusion)
   * renders 4 distinct bordered cells and horizontal lines run 100% left-to-right.
   * Admin may also select 'repeat_all' (full borders) or 'shared_merged' (rowSpan=3).
   */
  cbcDisplayMode: CbcDisplayMode;
  page: LessonPlanTemplatePageSettings;
  sections: TemplateSectionConfig[];
  labels: Record<TemplateLabelKey, string>;
  labelOverridesRw?: Partial<Record<TemplateLabelKey, string>>;
  labelOverridesFr?: Partial<Record<TemplateLabelKey, string>>;
  /** Internal tombstones so permanently deleted headings/labels are never resurrected from defaults on reload */
  deletedLabels?: Partial<Record<TemplateLabelKey, boolean>>;
  /** Internal tombstones so permanently deleted core sections are never resurrected from defaults on reload */
  deletedSections?: Partial<Record<TemplateCoreSectionId, boolean>>;
  /** Per-heading typography/color/border/alignment overrides for core labels & titles */
  labelStyles?: Partial<Record<TemplateLabelKey, TemplateCellStyle>>;
  /** Admin-only defaults hidden from teacher editor form and automatically shown after Generate / in Final Document */
  adminStageDefaults?: TemplateStageDefaults;
  tables: Record<TemplateTableId, TemplateTableDef>;
}

export interface TemplateHistoryEntry {
  version: number;
  savedAt: string;
  savedBy: string;
  note: string;
  snapshot: LessonPlanTemplateConfig;
}

export const TEMPLATE_META_COLLECTION = 'curriculum_meta';
export const TEMPLATE_DOC_ID = 'lesson_plan_template';
export const TEMPLATE_HISTORY_DOC_ID = 'lesson_plan_template_history';
export const TEMPLATE_CACHE_KEY = 'isezerano_lesson_plan_template_v1';
export const TEMPLATE_HISTORY_MAX_ITEMS = 12;

export const ALLOWED_FONT_FAMILIES = [
  { label: 'Times New Roman', value: "'Times New Roman', Times, Georgia, serif", docxName: 'Times New Roman' },
  { label: 'Georgia', value: "Georgia, 'Times New Roman', serif", docxName: 'Georgia' },
  { label: 'Arial', value: 'Arial, Helvetica, sans-serif', docxName: 'Arial' },
  { label: 'Calibri', value: "Calibri, Arial, sans-serif", docxName: 'Calibri' },
  { label: 'Verdana', value: 'Verdana, Geneva, sans-serif', docxName: 'Verdana' },
  { label: 'Tahoma', value: 'Tahoma, Geneva, sans-serif', docxName: 'Tahoma' }
] as const;

export const resolveDocxFontName = (fontFamily?: string): string => {
  if (!fontFamily) return 'Times New Roman';
  const lower = fontFamily.toLowerCase();
  if (lower.includes('calibri')) return 'Calibri';
  if (lower.includes('arial') || lower.includes('helvetica')) return 'Arial';
  if (lower.includes('verdana')) return 'Verdana';
  if (lower.includes('tahoma')) return 'Tahoma';
  if (lower.includes('georgia') && !lower.includes('times new roman')) return 'Georgia';
  return 'Times New Roman';
};

export const DEFAULT_TEMPLATE_LABELS: Record<TemplateLabelKey, string> = {
  docTitle: 'LESSON PLAN',
  school: 'School:',
  teacherName: "Teacher's Name:",
  country: 'Country',
  province: 'Province',
  district: 'District',
  academicYear: 'Academic Year',
  teacherQualification: 'Qualification',
  term: 'Term',
  date: 'Date',
  subject: 'Subject',
  classGrade: 'Class',
  unitNo: 'Unit Number',
  lessonNo: 'Lesson Number',
  duration: 'Duration',
  classSize: 'Class Size',
  specialNeeds: 'Type of special educational needs in this lesson and number of learners in each category',
  unitTopic: 'Unit Title',
  keyUnitCompetence: 'Key Unit Competence',
  lessonTitle: 'Title of the Lesson',
  learningObjectives: 'Instructional Objectives',
  lessonLocation: 'Plan of this Class (Location)',
  teachingMaterials: 'Learning Materials',
  references: 'References',
  timing: 'Timing for each stage',
  activitiesGroup: 'Description of Teaching and Learning Activities',
  teacherActivities: "Teacher's Activity",
  learnerActivities: "Learners' Activity",
  competences: 'Generic Competences and Cross-Cutting Issues + Short Explanations',
  stageIntroduction: 'Introduction',
  stageDevelopment: 'Development',
  stageConclusion: 'Conclusion',
  selfEvaluation: "Teacher's Self-Evaluation",
  cbcGenericHeading: 'a) Generic Competences:',
  cbcCrossCuttingHeading: 'b) Cross-Cutting Issues:',
  standardNote: ''
};

export const TEMPLATE_LABEL_META: Array<{
  key: TemplateLabelKey;
  group: string;
  label: string;
  multiline?: boolean;
}> = [
  { key: 'docTitle', group: 'Document Header', label: 'Main Document Title' },
  { key: 'school', group: 'Document Header', label: 'School Label' },
  { key: 'teacherName', group: 'Document Header', label: "Teacher's Name Label" },
  { key: 'country', group: 'Document Header', label: 'Country Label' },
  { key: 'province', group: 'Document Header', label: 'Province Label' },
  { key: 'district', group: 'Document Header', label: 'District Label' },
  { key: 'academicYear', group: 'Document Header', label: 'Academic Year Label' },
  { key: 'teacherQualification', group: 'Document Header', label: 'Teacher Qualification Label' },
  { key: 'term', group: 'Identification Table', label: 'Term Heading' },
  { key: 'date', group: 'Identification Table', label: 'Date Heading' },
  { key: 'subject', group: 'Identification Table', label: 'Subject Heading' },
  { key: 'classGrade', group: 'Identification Table', label: 'Class Heading' },
  { key: 'unitNo', group: 'Identification Table', label: 'Unit Number Heading' },
  { key: 'lessonNo', group: 'Identification Table', label: 'Lesson Number Heading' },
  { key: 'duration', group: 'Identification Table', label: 'Duration Heading' },
  { key: 'classSize', group: 'Identification Table', label: 'Class Size Heading' },
  { key: 'specialNeeds', group: 'Context & Objectives', label: 'Special Educational Needs Heading', multiline: true },
  { key: 'unitTopic', group: 'Context & Objectives', label: 'Unit Title Heading' },
  { key: 'keyUnitCompetence', group: 'Context & Objectives', label: 'Key Unit Competence Heading' },
  { key: 'lessonTitle', group: 'Context & Objectives', label: 'Title of the Lesson Heading' },
  { key: 'learningObjectives', group: 'Context & Objectives', label: 'Instructional Objectives Heading' },
  { key: 'lessonLocation', group: 'Context & Objectives', label: 'Plan of this Class (Location) Heading' },
  { key: 'teachingMaterials', group: 'Context & Objectives', label: 'Learning Materials Heading' },
  { key: 'references', group: 'Context & Objectives', label: 'References Heading' },
  { key: 'timing', group: 'Teaching & Learning Activities', label: 'Timing Column Heading' },
  { key: 'activitiesGroup', group: 'Teaching & Learning Activities', label: 'Activities Group Heading' },
  { key: 'teacherActivities', group: 'Teaching & Learning Activities', label: "Teacher's Activity Heading" },
  { key: 'learnerActivities', group: 'Teaching & Learning Activities', label: "Learners' Activity Heading" },
  { key: 'competences', group: 'Teaching & Learning Activities', label: 'Generic Competences & CCI Heading', multiline: true },
  { key: 'stageIntroduction', group: 'Teaching Stages', label: 'Stage 1 Label (Introduction)' },
  { key: 'stageDevelopment', group: 'Teaching Stages', label: 'Stage 2 Label (Development)' },
  { key: 'stageConclusion', group: 'Teaching Stages', label: 'Stage 3 Label (Conclusion)' },
  { key: 'cbcGenericHeading', group: 'CBC Standard Text', label: 'Generic Competences Subheading' },
  { key: 'cbcCrossCuttingHeading', group: 'CBC Standard Text', label: 'Cross-Cutting Issues Subheading' },
  { key: 'selfEvaluation', group: 'Evaluation & Notes', label: "Teacher's Self-Evaluation Heading" },
  { key: 'standardNote', group: 'Evaluation & Notes', label: 'Optional Standard Explanatory Footer Note', multiline: true }
];

const mkCell = (
  rowId: string,
  colId: string,
  binding?: string,
  overrides: Partial<TemplateCellDef> = {}
): TemplateCellDef => ({
  id: `${rowId}__${colId}`,
  colId,
  binding,
  colSpan: 1,
  rowSpan: 1,
  ...overrides
});

/**
 * Generates the familiar default ISEZERANO Lesson Plan template,
 * with the horizontal border alignment fixed in the Teaching Activities table
 * (cbcDisplayMode: 'per_stage', 4 independent bordered cells on every stage row).
 */
export const createDefaultLessonPlanTemplate = (updatedBy = 'system'): LessonPlanTemplateConfig => {
  const metaCols: TemplateColumnDef[] = [
    { id: 'c_term', label: 'Term', widthPct: 9, role: 'term' },
    { id: 'c_date', label: 'Date', widthPct: 12, role: 'date' },
    { id: 'c_subject', label: 'Subject', widthPct: 16, role: 'subject' },
    { id: 'c_class', label: 'Class', widthPct: 10, role: 'classGrade' },
    { id: 'c_unit', label: 'Unit No', widthPct: 12, role: 'unitNo' },
    { id: 'c_lesson', label: 'Lesson No', widthPct: 15, role: 'lessonNo' },
    { id: 'c_duration', label: 'Duration', widthPct: 11, role: 'duration' },
    { id: 'c_size', label: 'Class Size', widthPct: 15, role: 'classSize' }
  ];

  const metaHeaderCells: Record<string, TemplateCellDef> = {};
  const metaDataCells: Record<string, TemplateCellDef> = {};
  const metaLabelKeys: Record<string, TemplateLabelKey> = {
    c_term: 'term',
    c_date: 'date',
    c_subject: 'subject',
    c_class: 'classGrade',
    c_unit: 'unitNo',
    c_lesson: 'lessonNo',
    c_duration: 'duration',
    c_size: 'classSize'
  };
  for (const col of metaCols) {
    metaHeaderCells[col.id] = mkCell('meta_hdr', col.id, `label:${metaLabelKeys[col.id]}`, {
      style: { bold: true, textAlign: 'center', verticalAlign: 'middle', backgroundColor: '#f1f5f9' }
    });
    metaDataCells[col.id] = mkCell('meta_row', col.id, col.role, {
      style: {
        bold: col.role === 'subject' || col.role === 'classGrade',
        textAlign: 'center',
        verticalAlign: 'middle'
      }
    });
  }

  const contextDefs: Array<{ rowId: string; labelKey: TemplateLabelKey; binding: string; boldValue?: boolean }> = [
    { rowId: 'ctx_special_needs', labelKey: 'specialNeeds', binding: 'specialNeeds' },
    { rowId: 'ctx_unit_topic', labelKey: 'unitTopic', binding: 'unitTopic' },
    { rowId: 'ctx_key_comp', labelKey: 'keyUnitCompetence', binding: 'keyUnitCompetence' },
    { rowId: 'ctx_lesson_title', labelKey: 'lessonTitle', binding: 'lessonTitle', boldValue: true },
    { rowId: 'ctx_objectives', labelKey: 'learningObjectives', binding: 'learningObjectives' },
    { rowId: 'ctx_location', labelKey: 'lessonLocation', binding: 'lessonLocation' },
    { rowId: 'ctx_materials', labelKey: 'teachingMaterials', binding: 'teachingMaterials' },
    { rowId: 'ctx_references', labelKey: 'references', binding: 'references' }
  ];

  const actHeader1: TemplateRowDef = {
    id: 'act_hdr_1',
    kind: 'header',
    cells: {
      c_timing: mkCell('act_hdr_1', 'c_timing', 'label:timing', {
        rowSpan: 2,
        style: { bold: true, textAlign: 'center', verticalAlign: 'middle', backgroundColor: '#f1f5f9' }
      }),
      c_teacher: mkCell('act_hdr_1', 'c_teacher', 'label:activitiesGroup', {
        colSpan: 2,
        style: { bold: true, textAlign: 'center', verticalAlign: 'middle', backgroundColor: '#f1f5f9' }
      }),
      c_learner: mkCell('act_hdr_1', 'c_learner', 'empty', {
        hiddenByMerge: { masterRowId: 'act_hdr_1', masterColId: 'c_teacher' }
      }),
      c_cbc: mkCell('act_hdr_1', 'c_cbc', 'label:competences', {
        rowSpan: 2,
        style: { bold: true, textAlign: 'center', verticalAlign: 'middle', backgroundColor: '#f1f5f9' }
      })
    }
  };

  const actHeader2: TemplateRowDef = {
    id: 'act_hdr_2',
    kind: 'header',
    cells: {
      c_timing: mkCell('act_hdr_2', 'c_timing', 'empty', {
        hiddenByMerge: { masterRowId: 'act_hdr_1', masterColId: 'c_timing' }
      }),
      c_teacher: mkCell('act_hdr_2', 'c_teacher', 'label:teacherActivities', {
        style: { bold: true, textAlign: 'center', verticalAlign: 'middle', backgroundColor: '#f8fafc' }
      }),
      c_learner: mkCell('act_hdr_2', 'c_learner', 'label:learnerActivities', {
        style: { bold: true, textAlign: 'center', verticalAlign: 'middle', backgroundColor: '#f8fafc' }
      }),
      c_cbc: mkCell('act_hdr_2', 'c_cbc', 'empty', {
        hiddenByMerge: { masterRowId: 'act_hdr_1', masterColId: 'c_cbc' }
      })
    }
  };

  const stageRow = (
    stageKey: 'introduction' | 'development' | 'conclusion',
    rowId: string
  ): TemplateRowDef => ({
    id: rowId,
    kind: 'data',
    stageKey,
    cells: {
      c_timing: mkCell(rowId, 'c_timing', `stage_${stageKey}_timing`, {
        style: { bold: true, backgroundColor: '#f8fafc', verticalAlign: 'top', textAlign: 'left' }
      }),
      c_teacher: mkCell(rowId, 'c_teacher', `stage_${stageKey}_teacher`, {
        style: { verticalAlign: 'top', textAlign: 'left', wrap: 'pre-wrap' }
      }),
      c_learner: mkCell(rowId, 'c_learner', `stage_${stageKey}_learner`, {
        style: { verticalAlign: 'top', textAlign: 'left', wrap: 'pre-wrap' }
      }),
      // Individual bordered cell per stage so horizontal borders extend completely left-to-right across all 4 columns!
      c_cbc: mkCell(rowId, 'c_cbc', `stage_${stageKey}_cbc`, {
        style: { verticalAlign: 'top', textAlign: 'left', backgroundColor: '#ffffff', wrap: 'pre-wrap' }
      })
    }
  });

  return {
    schemaVersion: 1,
    version: 1,
    updatedAt: '2026-12-25T00:00:00.000Z',
    updatedBy,
    note: 'Default official CBC template with full-width horizontal row borders across all 4 columns.',
    cbcDisplayMode: 'per_stage',
    page: {
      fontFamily: "'Times New Roman', Times, Georgia, serif",
      baseFontSizePt: 7.5,
      tableWidthPct: 100,
      borderWidthPx: 1,
      borderStyle: 'solid',
      borderColor: '#000000',
      sectionSpacingPx: 5,
      defaultOrientation: 'portrait',
      showStandardNote: false
    },
    sections: [
      {
        id: 'header_bar',
        label: 'School & Teacher Header Bar',
        visible: true,
        spacingBottomPx: 4,
        style: { bold: true, fontSizePt: 8.5, color: '#000000' }
      },
      {
        id: 'title',
        label: 'Lesson Plan Title',
        visible: true,
        spacingBottomPx: 5,
        style: { bold: true, fontSizePt: 11, textAlign: 'center', color: '#000000', letterSpacingPx: 1 }
      },
      {
        id: 'meta_grid',
        label: 'Identification Table (Term / Date / Subject / Class...)',
        visible: true,
        spacingBottomPx: 5
      },
      {
        id: 'context_table',
        label: 'Context & Objectives Table',
        visible: true,
        spacingBottomPx: 5
      },
      {
        id: 'activities_table',
        label: 'Teaching & Learning Activities Table (3 Stages, 4 Columns)',
        visible: true,
        spacingBottomPx: 7
      },
      {
        id: 'evaluation_table',
        label: "Teacher's Self-Evaluation Table",
        visible: true,
        spacingBottomPx: 0
      }
    ],
    adminStageDefaults: {
      activitiesDescription: '',
      stageTimings: {
        introduction: '5 min',
        development: '30 min',
        conclusion: '5 min'
      }
    },
    labels: { ...DEFAULT_TEMPLATE_LABELS },
    labelOverridesRw: {},
    labelOverridesFr: {},
    deletedLabels: {},
    tables: {
      meta_grid: {
        id: 'meta_grid',
        title: 'Identification Table',
        columns: metaCols,
        rows: [
          { id: 'meta_hdr', kind: 'header', cells: metaHeaderCells },
          { id: 'meta_row', kind: 'data', cells: metaDataCells }
        ]
      },
      context_table: {
        id: 'context_table',
        title: 'Context & Objectives Table',
        columns: [
          { id: 'c_label', label: 'Field Heading', widthPct: 28, role: 'label' },
          { id: 'c_value', label: 'Lesson Content', widthPct: 72, role: 'value' }
        ],
        rows: contextDefs.map((def) => ({
          id: def.rowId,
          kind: 'data' as const,
          cells: {
            c_label: mkCell(def.rowId, 'c_label', `label:${def.labelKey}`, {
              style: { bold: true, backgroundColor: '#f1f5f9', verticalAlign: 'top', textAlign: 'left' }
            }),
            c_value: mkCell(def.rowId, 'c_value', def.binding, {
              style: { bold: Boolean(def.boldValue), verticalAlign: 'top', textAlign: 'left', wrap: 'pre-wrap' }
            })
          }
        }))
      },
      activities_table: {
        id: 'activities_table',
        title: 'Teaching & Learning Activities Table',
        columns: [
          { id: 'c_timing', label: 'Timing', widthPct: 11, role: 'timing' },
          { id: 'c_teacher', label: "Teacher's Activity", widthPct: 31, role: 'teacher' },
          { id: 'c_learner', label: "Learners' Activity", widthPct: 31, role: 'learner' },
          { id: 'c_cbc', label: 'Generic Competences & CCI', widthPct: 27, role: 'cbc' }
        ],
        rows: [
          actHeader1,
          actHeader2,
          stageRow('introduction', 'act_stage_intro'),
          stageRow('development', 'act_stage_dev'),
          stageRow('conclusion', 'act_stage_conc')
        ]
      },
      evaluation_table: {
        id: 'evaluation_table',
        title: "Teacher's Self-Evaluation Table",
        columns: [
          { id: 'c_label', label: 'Heading', widthPct: 24, role: 'label' },
          { id: 'c_value', label: 'Evaluation Notes', widthPct: 76, role: 'value' }
        ],
        rows: [
          {
            id: 'eval_self',
            kind: 'data',
            minHeightPx: 62,
            cells: {
              c_label: mkCell('eval_self', 'c_label', 'label:selfEvaluation', {
                style: { bold: true, backgroundColor: '#f1f5f9', verticalAlign: 'top', textAlign: 'left' }
              }),
              c_value: mkCell('eval_self', 'c_value', 'selfEvaluation', {
                style: { verticalAlign: 'top', textAlign: 'left', wrap: 'pre-wrap' }
              })
            }
          }
        ]
      }
    }
  };
};

// ==================== DEEP CLONE & SANITIZATION ====================

export const cloneTemplateConfig = (cfg: LessonPlanTemplateConfig): LessonPlanTemplateConfig =>
  JSON.parse(JSON.stringify(cfg)) as LessonPlanTemplateConfig;

const sanitizeHexColor = (raw: unknown, fallback: string): string => {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
};

const clampNum = (raw: unknown, min: number, max: number, fallback: number): number => {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.max(min, Math.min(max, raw));
};

const sanitizeBorderStyle = (raw: unknown, fallback: TemplateBorderStyle = 'solid'): TemplateBorderStyle => {
  if (raw === 'solid' || raw === 'dashed' || raw === 'dotted' || raw === 'double' || raw === 'none') {
    return raw;
  }
  return fallback;
};

const sanitizeBorderSide = (raw: unknown): TemplateBorderSide | undefined => {
  if (!raw || typeof raw !== 'object') return undefined;
  const b = raw as Partial<TemplateBorderSide>;
  return {
    visible: b.visible !== false,
    widthPx: clampNum(b.widthPx, 0, 6, 1),
    style: sanitizeBorderStyle(b.style, 'solid'),
    color: sanitizeHexColor(b.color, '#000000')
  };
};

const sanitizeCellStyle = (raw: unknown): TemplateCellStyle | undefined => {
  if (!raw || typeof raw !== 'object') return undefined;
  const s = raw as Partial<TemplateCellStyle>;
  const out: TemplateCellStyle = {};
  if (typeof s.fontFamily === 'string' && s.fontFamily.trim()) out.fontFamily = s.fontFamily.trim().slice(0, 120);
  if (typeof s.fontSizePt === 'number' && Number.isFinite(s.fontSizePt)) out.fontSizePt = clampNum(s.fontSizePt, 5, 28, 7.5);
  if (typeof s.bold === 'boolean') out.bold = s.bold;
  if (typeof s.italic === 'boolean') out.italic = s.italic;
  if (typeof s.underline === 'boolean') out.underline = s.underline;
  if (s.textAlign === 'left' || s.textAlign === 'center' || s.textAlign === 'right' || s.textAlign === 'justify') out.textAlign = s.textAlign;
  if (s.verticalAlign === 'top' || s.verticalAlign === 'middle' || s.verticalAlign === 'bottom') out.verticalAlign = s.verticalAlign;
  if (typeof s.color === 'string') out.color = sanitizeHexColor(s.color, '#000000');
  if (typeof s.backgroundColor === 'string') out.backgroundColor = sanitizeHexColor(s.backgroundColor, '#ffffff');
  if (typeof s.lineHeight === 'number' && Number.isFinite(s.lineHeight)) out.lineHeight = clampNum(s.lineHeight, 0.9, 3, 1.25);
  if (typeof s.paddingTopPx === 'number' && Number.isFinite(s.paddingTopPx)) out.paddingTopPx = clampNum(s.paddingTopPx, 0, 40, 4);
  if (typeof s.paddingRightPx === 'number' && Number.isFinite(s.paddingRightPx)) out.paddingRightPx = clampNum(s.paddingRightPx, 0, 40, 6);
  if (typeof s.paddingBottomPx === 'number' && Number.isFinite(s.paddingBottomPx)) out.paddingBottomPx = clampNum(s.paddingBottomPx, 0, 40, 4);
  if (typeof s.paddingLeftPx === 'number' && Number.isFinite(s.paddingLeftPx)) out.paddingLeftPx = clampNum(s.paddingLeftPx, 0, 40, 6);
  if (typeof s.paragraphSpacingPx === 'number' && Number.isFinite(s.paragraphSpacingPx)) out.paragraphSpacingPx = clampNum(s.paragraphSpacingPx, 0, 30, 2);
  if (s.wrap === 'normal' || s.wrap === 'pre-wrap' || s.wrap === 'nowrap') out.wrap = s.wrap;
  if (typeof s.letterSpacingPx === 'number' && Number.isFinite(s.letterSpacingPx)) out.letterSpacingPx = clampNum(s.letterSpacingPx, -2, 10, 0);
  if (typeof s.indentPx === 'number' && Number.isFinite(s.indentPx)) out.indentPx = clampNum(s.indentPx, 0, 80, 0);
  if (s.borders && typeof s.borders === 'object') {
    const borders: TemplateBorders = {};
    const top = sanitizeBorderSide(s.borders.top);
    const right = sanitizeBorderSide(s.borders.right);
    const bottom = sanitizeBorderSide(s.borders.bottom);
    const left = sanitizeBorderSide(s.borders.left);
    if (top) borders.top = top;
    if (right) borders.right = right;
    if (bottom) borders.bottom = bottom;
    if (left) borders.left = left;
    if (Object.keys(borders).length > 0) out.borders = borders;
  }
  return Object.keys(out).length > 0 ? out : undefined;
};

export const normalizeColumnWidths = (columns: TemplateColumnDef[]): TemplateColumnDef[] => {
  if (columns.length === 0) return columns;
  const clamped = columns.map((c) => Math.max(4, Math.min(92, Number.isFinite(c.widthPct) ? c.widthPct : 100 / columns.length)));
  const sum = clamped.reduce((a, b) => a + b, 0);
  if (sum <= 0) {
    const eq = Number((100 / columns.length).toFixed(2));
    return columns.map((c, i) => ({
      ...c,
      widthPct: i === columns.length - 1 ? Number((100 - eq * (columns.length - 1)).toFixed(2)) : eq
    }));
  }
  let running = 0;
  return columns.map((c, i) => {
    if (i === columns.length - 1) {
      return { ...c, widthPct: Math.max(4, Number((100 - running).toFixed(2))) };
    }
    const w = Math.max(4, Number(((clamped[i] / sum) * 100).toFixed(2)));
    running += w;
    return { ...c, widthPct: w };
  });
};

const repairTableMerges = (table: TemplateTableDef): TemplateTableDef => {
  const rowIds = table.rows.map((r) => r.id);
  const colIds = table.columns.map((c) => c.id);
  const rowIdxMap = new Map(rowIds.map((id, i) => [id, i]));
  const colIdxMap = new Map(colIds.map((id, i) => [id, i]));

  // Start clean: clear hiddenByMerge and ensure every cell slot exists
  const rows: TemplateRowDef[] = table.rows.map((row) => {
    const cells: Record<string, TemplateCellDef> = {};
    for (const col of table.columns) {
      const existing = row.cells?.[col.id];
      cells[col.id] = existing
        ? {
            id: existing.id || `${row.id}__${col.id}`,
            colId: col.id,
            binding:
              typeof existing.binding === 'string' &&
              existing.binding !== 'educationLevel' &&
              existing.binding !== 'label:educationLevel'
                ? existing.binding.slice(0, 80)
                : existing.binding === 'educationLevel' || existing.binding === 'label:educationLevel'
                  ? 'empty'
                  : undefined,
            staticText: typeof existing.staticText === 'string' ? existing.staticText.slice(0, 1000) : undefined,
            colSpan: Math.max(1, Math.min(table.columns.length, Math.round(existing.colSpan || 1))),
            rowSpan: Math.max(1, Math.min(table.rows.length, Math.round(existing.rowSpan || 1))),
            style: sanitizeCellStyle(existing.style)
          }
        : mkCell(row.id, col.id, 'empty');
    }
    return {
      ...row,
      heightPx: typeof row.heightPx === 'number' && Number.isFinite(row.heightPx)
        ? clampNum(row.heightPx, 18, 500, 0) || undefined
        : undefined,
      minHeightPx: typeof row.minHeightPx === 'number' && Number.isFinite(row.minHeightPx)
        ? clampNum(row.minHeightPx, 18, 500, 0) || undefined
        : undefined,
      cells
    };
  });

  // Re-apply valid spans deterministically so overlaps can never corrupt HTML/Word output
  const occupied = new Set<string>();
  for (let rIdx = 0; rIdx < rows.length; rIdx++) {
    const row = rows[rIdx];
    for (let cIdx = 0; cIdx < colIds.length; cIdx++) {
      const colId = colIds[cIdx];
      const cell = row.cells[colId];
      const coordKey = `${rIdx}:${cIdx}`;
      if (occupied.has(coordKey)) {
        cell.colSpan = 1;
        cell.rowSpan = 1;
        continue;
      }

      const maxRowSpan = Math.min(cell.rowSpan || 1, rows.length - rIdx);
      const maxColSpan = Math.min(cell.colSpan || 1, colIds.length - cIdx);
      let validColSpan = 1;
      let validRowSpan = 1;

      // Expand colSpan while free
      while (validColSpan < maxColSpan && !occupied.has(`${rIdx}:${cIdx + validColSpan}`)) {
        validColSpan++;
      }
      // Expand rowSpan while full rectangle free
      outer: while (validRowSpan < maxRowSpan) {
        for (let dc = 0; dc < validColSpan; dc++) {
          if (occupied.has(`${rIdx + validRowSpan}:${cIdx + dc}`)) break outer;
        }
        validRowSpan++;
      }

      cell.colSpan = validColSpan;
      cell.rowSpan = validRowSpan;
      delete cell.hiddenByMerge;

      for (let dr = 0; dr < validRowSpan; dr++) {
        for (let dc = 0; dc < validColSpan; dc++) {
          const targetKey = `${rIdx + dr}:${cIdx + dc}`;
          occupied.add(targetKey);
          if (dr === 0 && dc === 0) continue;
          const targetCell = rows[rIdx + dr].cells[colIds[cIdx + dc]];
          targetCell.colSpan = 1;
          targetCell.rowSpan = 1;
          targetCell.hiddenByMerge = { masterRowId: row.id, masterColId: colId };
        }
      }
    }
  }

  // Ensure rowIds/colIds maps referenced cleanly (keeps TS strict unused clean)
  void rowIdxMap;
  void colIdxMap;

  return {
    ...table,
    columns: normalizeColumnWidths(table.columns),
    rows,
    tableStyle: sanitizeCellStyle(table.tableStyle)
  };
};

const sanitizeTable = (
  raw: unknown,
  fallback: TemplateTableDef
): TemplateTableDef => {
  if (!raw || typeof raw !== 'object') return fallback;
  const t = raw as Partial<TemplateTableDef>;
  if (!Array.isArray(t.columns) || t.columns.length === 0 || t.columns.length > 16) return fallback;
  if (!Array.isArray(t.rows) || t.rows.length === 0 || t.rows.length > 40) return fallback;

  const seenCols = new Set<string>();
  const cols: TemplateColumnDef[] = [];
  for (const col of t.columns) {
    if (!col || typeof col !== 'object' || typeof col.id !== 'string') continue;
    const cleanId = col.id.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
    if (!cleanId || seenCols.has(cleanId)) continue;
    seenCols.add(cleanId);
    cols.push({
      id: cleanId,
      label: (typeof col.label === 'string' && col.label.trim() ? col.label.trim() : cleanId).slice(0, 80),
      widthPct: clampNum(col.widthPct, 4, 92, 100 / t.columns.length),
      minWidthPct: typeof col.minWidthPct === 'number' && Number.isFinite(col.minWidthPct) ? clampNum(col.minWidthPct, 4, 80, 5) : undefined,
      maxWidthPct: typeof col.maxWidthPct === 'number' && Number.isFinite(col.maxWidthPct) ? clampNum(col.maxWidthPct, 10, 92, 85) : undefined,
      isCustom: Boolean(col.isCustom),
      role: typeof col.role === 'string' ? col.role.slice(0, 40) : undefined
    });
  }
  if (cols.length === 0) return fallback;

  const seenRows = new Set<string>();
  const rows: TemplateRowDef[] = [];
  for (const row of t.rows) {
    if (!row || typeof row !== 'object' || typeof row.id !== 'string') continue;
    const cleanId = row.id.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
    if (!cleanId || seenRows.has(cleanId)) continue;
    seenRows.add(cleanId);
    const kind: TemplateRowDef['kind'] =
      row.kind === 'header' || row.kind === 'custom' ? row.kind : 'data';
    const stageKey =
      row.stageKey === 'introduction' || row.stageKey === 'development' || row.stageKey === 'conclusion'
        ? row.stageKey
        : undefined;
    rows.push({
      id: cleanId,
      kind,
      stageKey,
      isCustom: Boolean(row.isCustom),
      heightPx: typeof row.heightPx === 'number' && Number.isFinite(row.heightPx) ? row.heightPx : undefined,
      minHeightPx: typeof row.minHeightPx === 'number' && Number.isFinite(row.minHeightPx) ? row.minHeightPx : undefined,
      cells: row.cells && typeof row.cells === 'object' ? row.cells : {}
    });
  }
  if (rows.length === 0) return fallback;

  return repairTableMerges({
    id: fallback.id,
    title: (typeof t.title === 'string' && t.title.trim() ? t.title.trim() : fallback.title).slice(0, 120),
    columns: cols,
    rows,
    tableStyle: sanitizeCellStyle(t.tableStyle)
  });
};

export interface TemplateValidationResult {
  valid: boolean;
  config: LessonPlanTemplateConfig;
  recoveredFromError: boolean;
  warnings: string[];
}

export const validateAndNormalizeTemplate = (
  raw: unknown,
  actorEmail = 'system'
): TemplateValidationResult => {
  const fallback = createDefaultLessonPlanTemplate(actorEmail);
  const warnings: string[] = [];

  if (!raw || typeof raw !== 'object') {
    return {
      valid: false,
      config: fallback,
      recoveredFromError: true,
      warnings: ['Invalid or empty template payload; restored default template.']
    };
  }

  const r = raw as Partial<LessonPlanTemplateConfig>;
  const cbcDisplayMode: CbcDisplayMode =
    r.cbcDisplayMode === 'repeat_all' || r.cbcDisplayMode === 'shared_merged' || r.cbcDisplayMode === 'per_stage'
      ? r.cbcDisplayMode
      : 'per_stage';

  const rawPage = (r.page && typeof r.page === 'object' ? r.page : {}) as Partial<LessonPlanTemplatePageSettings>;
  const page: LessonPlanTemplatePageSettings = {
    fontFamily: typeof rawPage.fontFamily === 'string' && rawPage.fontFamily.trim()
      ? rawPage.fontFamily.trim().slice(0, 120)
      : fallback.page.fontFamily,
    baseFontSizePt: clampNum(rawPage.baseFontSizePt, 5.5, 16, fallback.page.baseFontSizePt),
    tableWidthPct: clampNum(rawPage.tableWidthPct, 60, 100, fallback.page.tableWidthPct),
    borderWidthPx: clampNum(rawPage.borderWidthPx, 0, 5, fallback.page.borderWidthPx),
    borderStyle: sanitizeBorderStyle(rawPage.borderStyle, fallback.page.borderStyle),
    borderColor: sanitizeHexColor(rawPage.borderColor, fallback.page.borderColor),
    sectionSpacingPx: clampNum(rawPage.sectionSpacingPx, 0, 32, fallback.page.sectionSpacingPx),
    defaultOrientation: rawPage.defaultOrientation === 'landscape' ? 'landscape' : 'portrait',
    showStandardNote: Boolean(rawPage.showStandardNote)
  };

  // Parse permanently deleted core section tombstones BEFORE normalizing sections
  // so permanently deleted core sections are never resurrected from defaults on reload.
  const validCoreSectionIds: TemplateCoreSectionId[] = [
    'header_bar',
    'title',
    'meta_grid',
    'context_table',
    'activities_table',
    'evaluation_table'
  ];
  const deletedSections: Partial<Record<TemplateCoreSectionId, boolean>> = {};
  if (r.deletedSections && typeof r.deletedSections === 'object') {
    for (const id of validCoreSectionIds) {
      if ((r.deletedSections as Record<string, unknown>)[id] === true) {
        deletedSections[id] = true;
      }
    }
  }

  // Validate sections while omitting permanently deleted core sections, preserving
  // Admin-edited labels, and keeping any Admin-added custom heading/text blocks (up to 30).
  const defaultSectionsById = new Map(fallback.sections.map((s) => [s.id, s]));
  const sections: TemplateSectionConfig[] = [];
  const seenSections = new Set<string>();
  let customBlockCount = 0;
  if (Array.isArray(r.sections)) {
    for (const s of r.sections) {
      if (!s || typeof s !== 'object' || typeof s.id !== 'string') continue;
      const id = s.id.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
      if (!id || seenSections.has(id)) continue;

      if (validCoreSectionIds.includes(id as TemplateCoreSectionId)) {
        if (deletedSections[id as TemplateCoreSectionId]) {
          continue;
        }
        seenSections.add(id);
        const def = defaultSectionsById.get(id)!;
        sections.push({
          id,
          label: (typeof s.label === 'string' && s.label.trim() ? s.label.trim() : def.label).slice(0, 120),
          visible: s.visible !== false,
          spacingBottomPx: clampNum(s.spacingBottomPx, 0, 48, def.spacingBottomPx),
          style: sanitizeCellStyle(s.style) ?? def.style
        });
      } else if ((s.isCustomBlock || id.startsWith('blk_')) && customBlockCount < 30) {
        seenSections.add(id);
        customBlockCount++;
        const blockKind: TemplateSectionConfig['blockKind'] =
          s.blockKind === 'subheading' || s.blockKind === 'text' ? s.blockKind : 'heading';
        sections.push({
          id,
          label: (typeof s.label === 'string' && s.label.trim() ? s.label.trim() : (blockKind === 'text' ? 'Custom Text Block' : 'Custom Heading')).slice(0, 120),
          visible: s.visible !== false,
          spacingBottomPx: clampNum(s.spacingBottomPx, 0, 48, 6),
          style: sanitizeCellStyle(s.style),
          blockKind,
          isCustomBlock: true,
          text: typeof s.text === 'string' ? s.text.slice(0, 1500) : '',
          textRw: typeof s.textRw === 'string' ? s.textRw.slice(0, 1500) : undefined,
          textFr: typeof s.textFr === 'string' ? s.textFr.slice(0, 1500) : undefined,
          duplicatedFrom: typeof s.duplicatedFrom === 'string' ? s.duplicatedFrom.slice(0, 64) : undefined
        });
      }
    }
  }
  for (const id of validCoreSectionIds) {
    if (!seenSections.has(id) && !deletedSections[id]) {
      sections.push(defaultSectionsById.get(id)!);
      warnings.push(`Missing section "${id}" restored from default.`);
    }
  }

  // Parse permanently deleted label tombstones BEFORE normalizing labels/overrides/styles
  // so deleted headings are never resurrected from DEFAULT_TEMPLATE_LABELS on save/reload.
  const deletedLabels: Partial<Record<TemplateLabelKey, boolean>> = {};
  if (r.deletedLabels && typeof r.deletedLabels === 'object') {
    for (const key of Object.keys(DEFAULT_TEMPLATE_LABELS) as TemplateLabelKey[]) {
      if ((r.deletedLabels as Record<string, unknown>)[key] === true) {
        deletedLabels[key] = true;
      }
    }
  }

  // Keep title section hidden if docTitle was permanently deleted
  const normalizedSections = deletedLabels.docTitle
    ? sections.map((s) => (s.id === 'title' ? { ...s, visible: false } : s))
    : sections;

  // Labels (omit permanently deleted keys so they are truly absent from config.labels)
  const labels = {} as Record<TemplateLabelKey, string>;
  const rawLabelsObj = r.labels && typeof r.labels === 'object'
    ? (r.labels as Record<string, unknown>)
    : null;
  for (const key of Object.keys(DEFAULT_TEMPLATE_LABELS) as TemplateLabelKey[]) {
    if (deletedLabels[key]) {
      continue;
    }
    const val = rawLabelsObj ? rawLabelsObj[key] : undefined;
    if (typeof val === 'string') {
      const trimmed = val.trim().slice(0, key === 'standardNote' ? 600 : 240);
      if (key === 'standardNote' || trimmed.length > 0) {
        labels[key] = trimmed;
      } else {
        labels[key] = DEFAULT_TEMPLATE_LABELS[key];
      }
    } else {
      labels[key] = DEFAULT_TEMPLATE_LABELS[key];
    }
  }

  const sanitizeOptionalLabels = (obj: unknown): Partial<Record<TemplateLabelKey, string>> => {
    const out: Partial<Record<TemplateLabelKey, string>> = {};
    if (!obj || typeof obj !== 'object') return out;
    for (const key of Object.keys(DEFAULT_TEMPLATE_LABELS) as TemplateLabelKey[]) {
      if (deletedLabels[key]) continue;
      const val = (obj as Record<string, unknown>)[key];
      if (typeof val === 'string' && val.trim()) {
        out[key] = val.trim().slice(0, key === 'standardNote' ? 600 : 240);
      }
    }
    return out;
  };

  const rawTables = (r.tables && typeof r.tables === 'object' ? r.tables : {}) as Record<string, unknown>;
  const normalizedMetaGrid = sanitizeTable(rawTables.meta_grid, fallback.tables.meta_grid);
  // Upgrade unmodified legacy default widths so saved templates also keep "Lesson Number" on one line
  const legacyDefaultWidths: Record<string, number> = {
    c_term: 10,
    c_date: 12,
    c_subject: 18,
    c_class: 11,
    c_unit: 11,
    c_lesson: 11,
    c_duration: 12,
    c_size: 15
  };
  const isLegacyUnmodifiedMeta =
    normalizedMetaGrid.columns.length === 8 &&
    normalizedMetaGrid.columns.every(
      (col) => legacyDefaultWidths[col.id] !== undefined && Math.abs(col.widthPct - legacyDefaultWidths[col.id]) < 0.05
    );
  if (isLegacyUnmodifiedMeta) {
    const updatedWidths: Record<string, number> = {
      c_term: 9,
      c_date: 12,
      c_subject: 16,
      c_class: 10,
      c_unit: 12,
      c_lesson: 15,
      c_duration: 11,
      c_size: 15
    };
    normalizedMetaGrid.columns = normalizedMetaGrid.columns.map((col) => ({
      ...col,
      widthPct: updatedWidths[col.id] ?? col.widthPct
    }));
  }

  const normalizedActivitiesTable = sanitizeTable(rawTables.activities_table, fallback.tables.activities_table);
  // Upgrade unmodified legacy 15/29/29/27 widths to balanced 11/31/31/27 for tighter single-page A4 portrait fit
  const legacyActivitiesWidths: Record<string, number> = {
    c_timing: 15,
    c_teacher: 29,
    c_learner: 29,
    c_cbc: 27
  };
  const isLegacyUnmodifiedActivities =
    normalizedActivitiesTable.columns.length === 4 &&
    normalizedActivitiesTable.columns.every(
      (col) => legacyActivitiesWidths[col.id] !== undefined && Math.abs(col.widthPct - legacyActivitiesWidths[col.id]) < 0.05
    );
  if (isLegacyUnmodifiedActivities) {
    const compactActWidths: Record<string, number> = {
      c_timing: 11,
      c_teacher: 31,
      c_learner: 31,
      c_cbc: 27
    };
    normalizedActivitiesTable.columns = normalizedActivitiesTable.columns.map((col) => ({
      ...col,
      widthPct: compactActWidths[col.id] ?? col.widthPct
    }));
  }

  const tables: Record<TemplateTableId, TemplateTableDef> = {
    meta_grid: normalizedMetaGrid,
    context_table: sanitizeTable(rawTables.context_table, fallback.tables.context_table),
    activities_table: normalizedActivitiesTable,
    evaluation_table: sanitizeTable(rawTables.evaluation_table, fallback.tables.evaluation_table)
  };

  if (!rawTables.activities_table || !rawTables.meta_grid) {
    warnings.push('One or more tables missing; restored defaults safely.');
  }

  const rawStageDefaults =
    r.adminStageDefaults && typeof r.adminStageDefaults === 'object'
      ? (r.adminStageDefaults as TemplateStageDefaults)
      : undefined;
  const rawTimings =
    rawStageDefaults?.stageTimings && typeof rawStageDefaults.stageTimings === 'object'
      ? rawStageDefaults.stageTimings
      : undefined;
  const adminStageDefaults: TemplateStageDefaults = {
    activitiesDescription:
      typeof rawStageDefaults?.activitiesDescription === 'string'
        ? rawStageDefaults.activitiesDescription.slice(0, 1200)
        : '',
    stageTimings: {
      introduction:
        typeof rawTimings?.introduction === 'string'
          ? rawTimings.introduction.trim().slice(0, 40)
          : fallback.adminStageDefaults?.stageTimings?.introduction || '5 min',
      development:
        typeof rawTimings?.development === 'string'
          ? rawTimings.development.trim().slice(0, 40)
          : fallback.adminStageDefaults?.stageTimings?.development || '30 min',
      conclusion:
        typeof rawTimings?.conclusion === 'string'
          ? rawTimings.conclusion.trim().slice(0, 40)
          : fallback.adminStageDefaults?.stageTimings?.conclusion || '5 min'
    }
  };

  const labelStyles: Partial<Record<TemplateLabelKey, TemplateCellStyle>> = {};
  if (r.labelStyles && typeof r.labelStyles === 'object') {
    for (const key of Object.keys(DEFAULT_TEMPLATE_LABELS) as TemplateLabelKey[]) {
      if (deletedLabels[key]) continue;
      const cleaned = sanitizeCellStyle((r.labelStyles as Record<string, unknown>)[key]);
      if (cleaned) labelStyles[key] = cleaned;
    }
  }

  const config: LessonPlanTemplateConfig = {
    schemaVersion: 1,
    version: Math.max(1, Math.round(clampNum(r.version, 1, 100000, 1))),
    updatedAt: typeof r.updatedAt === 'string' && r.updatedAt.length >= 10 ? r.updatedAt.slice(0, 60) : new Date().toISOString(),
    updatedBy: (typeof r.updatedBy === 'string' && r.updatedBy.trim() ? r.updatedBy.trim() : actorEmail).slice(0, 160),
    note: typeof r.note === 'string' ? r.note.trim().slice(0, 240) : undefined,
    cbcDisplayMode,
    page,
    sections: normalizedSections,
    labels,
    labelOverridesRw: sanitizeOptionalLabels(r.labelOverridesRw),
    labelOverridesFr: sanitizeOptionalLabels(r.labelOverridesFr),
    deletedLabels,
    deletedSections,
    labelStyles,
    adminStageDefaults,
    tables
  };

  return {
    valid: warnings.length === 0,
    config,
    recoveredFromError: false,
    warnings
  };
};

// ==================== IMMUTABLE GRID MANIPULATION HELPERS ====================

const makeUid = (prefix: string): string =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

export const insertTableRow = (
  table: TemplateTableDef,
  refRowId: string | null,
  position: 'above' | 'below',
  options?: { isCustom?: boolean; label?: string; text?: string }
): TemplateTableDef => {
  const newRowId = makeUid('row');
  const cells: Record<string, TemplateCellDef> = {};
  table.columns.forEach((col, cIdx) => {
    cells[col.id] = mkCell(
      newRowId,
      col.id,
      'static_text',
      {
        staticText:
          cIdx === 0
            ? (options?.label ?? 'Custom Row')
            : cIdx === 1
              ? (options?.text ?? '')
              : '',
        style:
          cIdx === 0 && table.id !== 'meta_grid'
            ? { bold: true, backgroundColor: '#f1f5f9', verticalAlign: 'top' }
            : { verticalAlign: 'top' }
      }
    );
  });

  const newRow: TemplateRowDef = {
    id: newRowId,
    kind: 'custom',
    isCustom: options?.isCustom !== false,
    cells
  };

  const rows = [...table.rows];
  if (!refRowId) {
    if (position === 'above') rows.unshift(newRow);
    else rows.push(newRow);
  } else {
    const idx = rows.findIndex((r) => r.id === refRowId);
    if (idx === -1) rows.push(newRow);
    else rows.splice(position === 'above' ? idx : idx + 1, 0, newRow);
  }

  return repairTableMerges({ ...table, rows });
};

export const deleteTableRow = (table: TemplateTableDef, rowId: string): TemplateTableDef => {
  if (table.rows.length <= 1) return table;
  const rows = table.rows.filter((r) => r.id !== rowId);
  if (rows.length === table.rows.length) return table;
  return repairTableMerges({ ...table, rows });
};

export const moveTableRow = (
  table: TemplateTableDef,
  rowId: string,
  targetIndexOrDir: number | 'up' | 'down'
): TemplateTableDef => {
  const idx = table.rows.findIndex((r) => r.id === rowId);
  if (idx === -1) return table;
  const targetIdx =
    typeof targetIndexOrDir === 'number'
      ? Math.max(0, Math.min(table.rows.length - 1, targetIndexOrDir))
      : targetIndexOrDir === 'up'
        ? Math.max(0, idx - 1)
        : Math.min(table.rows.length - 1, idx + 1);
  if (targetIdx === idx) return table;

  const rows = [...table.rows];
  const [moved] = rows.splice(idx, 1);
  rows.splice(targetIdx, 0, moved);
  return repairTableMerges({ ...table, rows });
};

export const insertTableColumn = (
  table: TemplateTableDef,
  refColId: string | null,
  position: 'left' | 'right',
  label = 'New Column'
): TemplateTableDef => {
  if (table.columns.length >= 14) return table;
  const newColId = makeUid('col');
  const newCol: TemplateColumnDef = {
    id: newColId,
    label: label.trim().slice(0, 60) || 'Column',
    widthPct: Math.max(8, Number((100 / (table.columns.length + 1)).toFixed(2))),
    isCustom: true
  };

  const columns = [...table.columns];
  if (!refColId) {
    if (position === 'left') columns.unshift(newCol);
    else columns.push(newCol);
  } else {
    const idx = columns.findIndex((c) => c.id === refColId);
    if (idx === -1) columns.push(newCol);
    else columns.splice(position === 'left' ? idx : idx + 1, 0, newCol);
  }

  let topHeaderCount = 0;
  for (const r of table.rows) {
    if (r.kind === 'header') topHeaderCount++;
    else break;
  }
  const firstHeaderRowId = topHeaderCount > 0 ? table.rows[0].id : null;

  const rows = table.rows.map((row, rIdx) => {
    const isTopHeader = rIdx === 0 && topHeaderCount > 0;
    const isCoveredSubHeader = topHeaderCount > 1 && rIdx > 0 && rIdx < topHeaderCount;
    return {
      ...row,
      cells: {
        ...row.cells,
        [newColId]: mkCell(row.id, newColId, 'static_text', {
          staticText: isTopHeader ? newCol.label : row.kind === 'header' && !isCoveredSubHeader ? newCol.label : '',
          rowSpan: isTopHeader ? topHeaderCount : 1,
          hiddenByMerge:
            isCoveredSubHeader && firstHeaderRowId
              ? { masterRowId: firstHeaderRowId, masterColId: newColId }
              : undefined,
          style:
            row.kind === 'header'
              ? { bold: true, textAlign: 'center', verticalAlign: 'middle', backgroundColor: '#f1f5f9' }
              : { verticalAlign: 'top' }
        })
      }
    };
  });

  return repairTableMerges({ ...table, columns: normalizeColumnWidths(columns), rows });
};

export const deleteTableColumn = (table: TemplateTableDef, colId: string): TemplateTableDef => {
  if (table.columns.length <= 1) return table;
  const columns = table.columns.filter((c) => c.id !== colId);
  if (columns.length === table.columns.length) return table;
  const rows = table.rows.map((row) => {
    const nextCells = { ...row.cells };
    delete nextCells[colId];
    return { ...row, cells: nextCells };
  });
  return repairTableMerges({ ...table, columns: normalizeColumnWidths(columns), rows });
};

export const moveTableColumn = (
  table: TemplateTableDef,
  colId: string,
  targetIndexOrDir: number | 'left' | 'right'
): TemplateTableDef => {
  const idx = table.columns.findIndex((c) => c.id === colId);
  if (idx === -1) return table;
  const targetIdx =
    typeof targetIndexOrDir === 'number'
      ? Math.max(0, Math.min(table.columns.length - 1, targetIndexOrDir))
      : targetIndexOrDir === 'left'
        ? Math.max(0, idx - 1)
        : Math.min(table.columns.length - 1, idx + 1);
  if (targetIdx === idx) return table;

  const columns = [...table.columns];
  const [moved] = columns.splice(idx, 1);
  columns.splice(targetIdx, 0, moved);
  return repairTableMerges({ ...table, columns });
};

export const resizeTableColumn = (
  table: TemplateTableDef,
  colId: string,
  newWidthPct: number
): TemplateTableDef => {
  const idx = table.columns.findIndex((c) => c.id === colId);
  if (idx === -1 || table.columns.length < 2) return table;

  const col = table.columns[idx];
  const minW = col.minWidthPct ?? 5;
  const maxW = col.maxWidthPct ?? 85;
  const targetWidth = clampNum(newWidthPct, minW, maxW, col.widthPct);
  const delta = targetWidth - col.widthPct;
  const neighborIdx = idx < table.columns.length - 1 ? idx + 1 : idx - 1;
  const neighbor = table.columns[neighborIdx];
  const neighborMin = neighbor.minWidthPct ?? 5;
  const neighborNext = neighbor.widthPct - delta;

  const columns = table.columns.map((c, i) => {
    if (i === idx) return { ...c, widthPct: targetWidth };
    if (i === neighborIdx && neighborNext >= neighborMin) return { ...c, widthPct: neighborNext };
    return c;
  });

  return { ...table, columns: normalizeColumnWidths(columns) };
};

export const resizeTableRowHeight = (
  table: TemplateTableDef,
  rowId: string,
  heightPx: number | undefined
): TemplateTableDef => ({
  ...table,
  rows: table.rows.map((r) =>
    r.id === rowId
      ? { ...r, heightPx: heightPx && heightPx > 0 ? clampNum(heightPx, 18, 400, 32) : undefined }
      : r
  )
});

export const setTableRowMinHeight = (
  table: TemplateTableDef,
  rowId: string,
  minHeightPx: number | undefined
): TemplateTableDef => ({
  ...table,
  rows: table.rows.map((r) =>
    r.id === rowId
      ? { ...r, minHeightPx: minHeightPx && minHeightPx > 0 ? clampNum(minHeightPx, 18, 400, 32) : undefined }
      : r
  )
});

export const duplicateTableRow = (
  table: TemplateTableDef,
  rowId: string,
  resolveText?: (cell: TemplateCellDef) => string
): TemplateTableDef => {
  const idx = table.rows.findIndex((r) => r.id === rowId);
  if (idx === -1) return table;
  const src = table.rows[idx];
  const newRowId = makeUid('row');
  const nextCells: Record<string, TemplateCellDef> = {};
  table.columns.forEach((col) => {
    const sc = src.cells[col.id];
    const resolved = sc && resolveText ? resolveText(sc) : sc?.staticText ?? '';
    nextCells[col.id] = mkCell(newRowId, col.id, 'static_text', {
      staticText: resolved,
      style: sc?.style ? JSON.parse(JSON.stringify(sc.style)) : undefined
    });
  });
  const dupRow: TemplateRowDef = {
    id: newRowId,
    kind: src.kind === 'header' ? 'header' : 'custom',
    isCustom: true,
    heightPx: src.heightPx,
    minHeightPx: src.minHeightPx,
    cells: nextCells
  };
  const rows = [...table.rows];
  rows.splice(idx + 1, 0, dupRow);
  return repairTableMerges({ ...table, rows });
};

export const setTableColumnBounds = (
  table: TemplateTableDef,
  colId: string,
  bounds: { minWidthPct?: number; maxWidthPct?: number }
): TemplateTableDef => ({
  ...table,
  columns: table.columns.map((c) => {
    if (c.id !== colId) return c;
    const minWidthPct =
      bounds.minWidthPct !== undefined
        ? clampNum(bounds.minWidthPct, 4, 80, 5)
        : c.minWidthPct;
    const maxWidthPct =
      bounds.maxWidthPct !== undefined
        ? clampNum(bounds.maxWidthPct, Math.max(minWidthPct ?? 5, 10), 92, 85)
        : c.maxWidthPct;
    const widthPct = clampNum(c.widthPct, minWidthPct ?? 4, maxWidthPct ?? 92, c.widthPct);
    return { ...c, minWidthPct, maxWidthPct, widthPct };
  })
});

export const setTableColumnAlignment = (
  table: TemplateTableDef,
  colId: string,
  textAlign: TemplateTextAlign
): TemplateTableDef => ({
  ...table,
  rows: table.rows.map((r) => {
    const cur = r.cells[colId];
    if (!cur) return r;
    return {
      ...r,
      cells: {
        ...r.cells,
        [colId]: { ...cur, style: { ...(cur.style || {}), textAlign } }
      }
    };
  })
});

export type TableBorderScope = 'cell' | 'row' | 'column' | 'table';
export type TableBorderPreset =
  | 'all'
  | 'outside'
  | 'inside'
  | 'top'
  | 'bottom'
  | 'left'
  | 'right'
  | 'none';

export const applyTableBordersPreset = (
  table: TemplateTableDef,
  scope: TableBorderScope,
  preset: TableBorderPreset,
  borderDef: TemplateBorderSide,
  targets: Array<{ rowId: string; colId: string }>,
  pageDefaults: LessonPlanTemplatePageSettings
): TemplateTableDef => {
  const targetSet = new Set<string>();
  const rCount = table.rows.length;
  const cCount = table.columns.length;
  const rowIndexMap = new Map(table.rows.map((r, i) => [r.id, i]));
  const colIndexMap = new Map(table.columns.map((c, i) => [c.id, i]));

  if (scope === 'table') {
    for (let r = 0; r < rCount; r++) {
      for (let c = 0; c < cCount; c++) {
        targetSet.add(`${r}:${c}`);
      }
    }
  } else if (scope === 'row') {
    const rSet = new Set(targets.map((t) => rowIndexMap.get(t.rowId)).filter((i): i is number => i !== undefined));
    rSet.forEach((r) => {
      for (let c = 0; c < cCount; c++) targetSet.add(`${r}:${c}`);
    });
  } else if (scope === 'column') {
    const cSet = new Set(targets.map((t) => colIndexMap.get(t.colId)).filter((i): i is number => i !== undefined));
    cSet.forEach((c) => {
      for (let r = 0; r < rCount; r++) targetSet.add(`${r}:${c}`);
    });
  } else {
    targets.forEach((t) => {
      const r = rowIndexMap.get(t.rowId);
      const c = colIndexMap.get(t.colId);
      if (r !== undefined && c !== undefined) {
        const cell = table.rows[r].cells[t.colId];
        const rs = cell?.rowSpan || 1;
        const cs = cell?.colSpan || 1;
        for (let dr = 0; dr < rs; dr++) {
          for (let dc = 0; dc < cs; dc++) {
            targetSet.add(`${r + dr}:${c + dc}`);
          }
        }
      }
    });
  }

  if (targetSet.size === 0) return table;

  let minR = rCount;
  let maxR = -1;
  let minC = cCount;
  let maxC = -1;
  targetSet.forEach((key) => {
    const [rs, cs] = key.split(':').map(Number);
    if (rs < minR) minR = rs;
    if (rs > maxR) maxR = rs;
    if (cs < minC) minC = cs;
    if (cs > maxC) maxC = cs;
  });

  const noneSide: TemplateBorderSide = { visible: false, widthPx: 0, style: 'none', color: borderDef.color || '#000000' };
  const makeSide = (cur: TemplateBorderSide | undefined): TemplateBorderSide =>
    cur ?? {
      visible: pageDefaults.borderStyle !== 'none' && pageDefaults.borderWidthPx > 0,
      widthPx: pageDefaults.borderWidthPx,
      style: pageDefaults.borderStyle,
      color: pageDefaults.borderColor
    };

  const rows = table.rows.map((row, rIdx) => {
    const nextCells = { ...row.cells };
    let changed = false;
    table.columns.forEach((col, cIdx) => {
      if (!targetSet.has(`${rIdx}:${cIdx}`)) return;
      const cell = nextCells[col.id];
      if (!cell) return;
      changed = true;
      const endR = rIdx + (cell.rowSpan || 1) - 1;
      const endC = cIdx + (cell.colSpan || 1) - 1;
      const b: TemplateBorders = { ...(cell.style?.borders || {}) };
      b.top = makeSide(b.top);
      b.right = makeSide(b.right);
      b.bottom = makeSide(b.bottom);
      b.left = makeSide(b.left);

      if (preset === 'all') {
        b.top = { ...borderDef };
        b.right = { ...borderDef };
        b.bottom = { ...borderDef };
        b.left = { ...borderDef };
      } else if (preset === 'none') {
        b.top = { ...noneSide };
        b.right = { ...noneSide };
        b.bottom = { ...noneSide };
        b.left = { ...noneSide };
      } else if (preset === 'top' && rIdx === minR) {
        b.top = { ...borderDef };
      } else if (preset === 'bottom' && endR >= maxR) {
        b.bottom = { ...borderDef };
      } else if (preset === 'left' && cIdx === minC) {
        b.left = { ...borderDef };
      } else if (preset === 'right' && endC >= maxC) {
        b.right = { ...borderDef };
      } else if (preset === 'outside') {
        if (rIdx === minR) b.top = { ...borderDef };
        if (endR >= maxR) b.bottom = { ...borderDef };
        if (cIdx === minC) b.left = { ...borderDef };
        if (endC >= maxC) b.right = { ...borderDef };
      } else if (preset === 'inside') {
        if (rIdx > minR) b.top = { ...borderDef };
        if (endR < maxR) b.bottom = { ...borderDef };
        if (cIdx > minC) b.left = { ...borderDef };
        if (endC < maxC) b.right = { ...borderDef };
      }

      nextCells[col.id] = {
        ...cell,
        style: { ...(cell.style || {}), borders: b }
      };
    });
    return changed ? { ...row, cells: nextCells } : row;
  });

  return { ...table, rows };
};

/**
 * Splits a merged cell (unmerges it) OR splits an unmerged cell horizontally/vertically
 * by inserting a fresh row/column so neighboring structure stays valid without losing content.
 */
export const splitTableCell = (
  table: TemplateTableDef,
  rowId: string,
  colId: string,
  direction: 'horizontal' | 'vertical' = 'vertical'
): TemplateTableDef => {
  const rIdx = table.rows.findIndex((r) => r.id === rowId);
  const cIdx = table.columns.findIndex((c) => c.id === colId);
  if (rIdx === -1 || cIdx === -1) return table;
  const cell = table.rows[rIdx].cells[colId];
  if (!cell) return table;
  if ((cell.colSpan || 1) > 1 || (cell.rowSpan || 1) > 1) {
    return unmergeTableCell(table, rowId, colId);
  }
  if (direction === 'horizontal') {
    return insertTableRow(table, rowId, 'below', { isCustom: true, label: '' });
  }
  if (table.columns.length >= 14) return table;
  return insertTableColumn(table, colId, 'right', 'Split Col');
};

/**
 * Safely moves content between two visible cells using SWAP semantics
 * so no text or dynamic binding is ever overwritten or lost.
 */
export const moveCellContent = (
  table: TemplateTableDef,
  from: { rowId: string; colId: string },
  directionOrTarget: 'left' | 'right' | 'up' | 'down' | { rowId: string; colId: string }
): { table: TemplateTableDef; targetCoord?: { rowId: string; colId: string }; error?: string } => {
  const rIdx = table.rows.findIndex((r) => r.id === from.rowId);
  const cIdx = table.columns.findIndex((c) => c.id === from.colId);
  if (rIdx === -1 || cIdx === -1) return { table, error: 'Source cell not found.' };

  let targetR = rIdx;
  let targetC = cIdx;

  if (typeof directionOrTarget === 'string') {
    const dr = directionOrTarget === 'up' ? -1 : directionOrTarget === 'down' ? 1 : 0;
    const dc = directionOrTarget === 'left' ? -1 : directionOrTarget === 'right' ? 1 : 0;
    let nr = rIdx + dr;
    let nc = cIdx + dc;
    while (nr >= 0 && nr < table.rows.length && nc >= 0 && nc < table.columns.length) {
      const candidate = table.rows[nr].cells[table.columns[nc].id];
      if (candidate && !candidate.hiddenByMerge) {
        targetR = nr;
        targetC = nc;
        break;
      }
      nr += dr;
      nc += dc;
    }
    if (targetR === rIdx && targetC === cIdx) {
      return { table, error: `No neighboring cell available to the ${directionOrTarget}.` };
    }
  } else {
    targetR = table.rows.findIndex((r) => r.id === directionOrTarget.rowId);
    targetC = table.columns.findIndex((c) => c.id === directionOrTarget.colId);
    if (targetR === -1 || targetC === -1) return { table, error: 'Target cell not found.' };
    if (targetR === rIdx && targetC === cIdx) return { table, targetCoord: from };
  }

  const fromColId = table.columns[cIdx].id;
  const toColId = table.columns[targetC].id;
  const fromCell = table.rows[rIdx].cells[fromColId];
  const toCell = table.rows[targetR].cells[toColId];
  if (!fromCell || !toCell) return { table, error: 'Cells cannot be swapped.' };

  const fromPayload = { binding: fromCell.binding, staticText: fromCell.staticText };
  const toPayload = { binding: toCell.binding, staticText: toCell.staticText };

  const rows = table.rows.map((row, ri) => {
    if (ri !== rIdx && ri !== targetR) return row;
    const nextCells = { ...row.cells };
    if (ri === rIdx) {
      nextCells[fromColId] = { ...nextCells[fromColId], ...toPayload };
    }
    if (ri === targetR) {
      nextCells[toColId] = { ...nextCells[toColId], ...fromPayload };
    }
    return { ...row, cells: nextCells };
  });

  return {
    table: { ...table, rows },
    targetCoord: { rowId: table.rows[targetR].id, colId: toColId }
  };
};

export const addCustomSectionBlock = (
  config: LessonPlanTemplateConfig,
  block: {
    blockKind: 'heading' | 'subheading' | 'text';
    text: string;
    textRw?: string;
    textFr?: string;
    label?: string;
    style?: TemplateCellStyle;
    afterSectionId?: string;
    beforeSectionId?: string;
    position?: 'before' | 'after';
    duplicatedFrom?: string;
  }
): { config: LessonPlanTemplateConfig; newSectionId: string } => {
  const next = cloneTemplateConfig(config);
  const newId = makeUid('blk');
  const defaultStyle: TemplateCellStyle =
    block.blockKind === 'heading'
      ? { bold: true, fontSizePt: 10.5, textAlign: 'left', color: '#000000' }
      : block.blockKind === 'subheading'
        ? { bold: true, fontSizePt: 9, textAlign: 'left', color: '#1e293b' }
        : { bold: false, fontSizePt: 8, textAlign: 'left', color: '#0f172a', wrap: 'pre-wrap' };

  const section: TemplateSectionConfig = {
    id: newId,
    label: (block.label || (block.blockKind === 'text' ? 'Custom Text Block' : 'Custom Heading')).slice(0, 100),
    visible: true,
    spacingBottomPx: 6,
    style: block.style ? { ...defaultStyle, ...block.style } : defaultStyle,
    blockKind: block.blockKind,
    isCustomBlock: true,
    text: block.text,
    textRw: block.textRw,
    textFr: block.textFr,
    duplicatedFrom: block.duplicatedFrom
  };

  if (block.beforeSectionId) {
    const idx = next.sections.findIndex((s) => s.id === block.beforeSectionId);
    if (idx >= 0) next.sections.splice(idx, 0, section);
    else next.sections.unshift(section);
  } else if (block.afterSectionId) {
    const idx = next.sections.findIndex((s) => s.id === block.afterSectionId);
    if (idx >= 0) {
      next.sections.splice(block.position === 'before' ? idx : idx + 1, 0, section);
    } else {
      next.sections.push(section);
    }
  } else if (block.position === 'before') {
    next.sections.unshift(section);
  } else {
    next.sections.push(section);
  }

  return { config: next, newSectionId: newId };
};

export const duplicateCustomOrCoreSectionBlock = (
  config: LessonPlanTemplateConfig,
  sectionId: string
): { config: LessonPlanTemplateConfig; newSectionId?: string } => {
  const src = config.sections.find((s) => s.id === sectionId);
  if (!src) return { config };

  if (src.isCustomBlock) {
    return addCustomSectionBlock(config, {
      blockKind: src.blockKind || 'heading',
      text: src.text || src.label,
      textRw: src.textRw,
      textFr: src.textFr,
      label: `${src.label} (Copy)`,
      style: src.style ? JSON.parse(JSON.stringify(src.style)) : undefined,
      afterSectionId: src.id,
      duplicatedFrom: src.id
    });
  }

  if (src.id === 'title') {
    return addCustomSectionBlock(config, {
      blockKind: 'heading',
      text: config.labels.docTitle || DEFAULT_TEMPLATE_LABELS.docTitle,
      textRw: config.labelOverridesRw?.docTitle,
      textFr: config.labelOverridesFr?.docTitle,
      label: 'Lesson Plan Title (Copy)',
      style: src.style ? JSON.parse(JSON.stringify(src.style)) : undefined,
      afterSectionId: src.id,
      duplicatedFrom: src.id
    });
  }

  return { config };
};

export const deleteCustomSectionBlock = (
  config: LessonPlanTemplateConfig,
  sectionId: string
): LessonPlanTemplateConfig => {
  const target = config.sections.find((s) => s.id === sectionId);
  if (!target) return config;
  const next = cloneTemplateConfig(config);
  // Permanently remove the section from config.sections (no soft delete / no restore)
  next.sections = next.sections.filter((s) => s.id !== sectionId);

  const coreIds: TemplateCoreSectionId[] = [
    'header_bar',
    'title',
    'meta_grid',
    'context_table',
    'activities_table',
    'evaluation_table'
  ];
  if (!target.isCustomBlock && coreIds.includes(sectionId as TemplateCoreSectionId)) {
    next.deletedSections = {
      ...(next.deletedSections || {}),
      [sectionId as TemplateCoreSectionId]: true
    };
    if (sectionId === 'title') {
      return deleteTemplateLabel(next, 'docTitle');
    }
  }
  return next;
};

export const deleteTemplateLabel = (
  config: LessonPlanTemplateConfig,
  key: TemplateLabelKey
): LessonPlanTemplateConfig => {
  const next = cloneTemplateConfig(config);
  // Permanently remove key from labels, localized overrides, and labelStyles
  delete (next.labels as Partial<Record<TemplateLabelKey, string>>)[key];
  if (next.labelOverridesRw) {
    delete next.labelOverridesRw[key];
  }
  if (next.labelOverridesFr) {
    delete next.labelOverridesFr[key];
  }
  if (next.labelStyles) {
    delete next.labelStyles[key];
  }
  // Persist internal tombstone so reload/normalization never resurrects the default label
  next.deletedLabels = { ...(next.deletedLabels || {}), [key]: true };
  // Clear any staticText override left on cells bound specifically to this label
  for (const tbl of Object.values(next.tables)) {
    for (const row of tbl.rows) {
      for (const cell of Object.values(row.cells)) {
        if (cell.binding === `label:${key}`) {
          delete cell.staticText;
        }
      }
    }
  }
  if (key === 'docTitle') {
    next.sections = next.sections.map((s) => (s.id === 'title' ? { ...s, visible: false } : s));
  }
  return next;
};

export const mergeSelectedCells = (
  table: TemplateTableDef,
  coords: Array<{ rowId: string; colId: string }>
): { table: TemplateTableDef; error?: string } => {
  if (coords.length < 2) {
    return { table, error: 'Select at least two adjacent cells to merge.' };
  }

  const rIndices = coords.map((c) => table.rows.findIndex((r) => r.id === c.rowId));
  const cIndices = coords.map((c) => table.columns.findIndex((col) => col.id === c.colId));
  if (rIndices.some((i) => i < 0) || cIndices.some((i) => i < 0)) {
    return { table, error: 'Invalid cell selection.' };
  }

  // Expand bounding box to cover any existing merged spans inside selection
  let minR = Math.min(...rIndices);
  let maxR = Math.max(...rIndices);
  let minC = Math.min(...cIndices);
  let maxC = Math.max(...cIndices);

  for (let i = 0; i < coords.length; i++) {
    const cell = table.rows[rIndices[i]].cells[table.columns[cIndices[i]].id];
    if (cell) {
      maxR = Math.max(maxR, rIndices[i] + (cell.rowSpan || 1) - 1);
      maxC = Math.max(maxC, cIndices[i] + (cell.colSpan || 1) - 1);
    }
  }

  const masterRow = table.rows[minR];
  const masterCol = table.columns[minC];

  const rows = table.rows.map((row, rIdx) => {
    if (rIdx < minR || rIdx > maxR) return row;
    const nextCells = { ...row.cells };
    for (let cIdx = minC; cIdx <= maxC; cIdx++) {
      const colId = table.columns[cIdx].id;
      const existing = nextCells[colId] || mkCell(row.id, colId, 'empty');
      if (rIdx === minR && cIdx === minC) {
        nextCells[colId] = {
          ...existing,
          colSpan: maxC - minC + 1,
          rowSpan: maxR - minR + 1,
          hiddenByMerge: undefined
        };
      } else {
        nextCells[colId] = {
          ...existing,
          colSpan: 1,
          rowSpan: 1,
          hiddenByMerge: { masterRowId: masterRow.id, masterColId: masterCol.id }
        };
      }
    }
    return { ...row, cells: nextCells };
  });

  return { table: repairTableMerges({ ...table, rows }) };
};

export const unmergeTableCell = (
  table: TemplateTableDef,
  rowId: string,
  colId: string
): TemplateTableDef => {
  const rIdx = table.rows.findIndex((r) => r.id === rowId);
  const cIdx = table.columns.findIndex((c) => c.id === colId);
  if (rIdx === -1 || cIdx === -1) return table;
  const master = table.rows[rIdx].cells[colId];
  if (!master || ((master.colSpan || 1) <= 1 && (master.rowSpan || 1) <= 1)) return table;

  const endR = Math.min(table.rows.length - 1, rIdx + (master.rowSpan || 1) - 1);
  const endC = Math.min(table.columns.length - 1, cIdx + (master.colSpan || 1) - 1);

  const rows = table.rows.map((row, ri) => {
    if (ri < rIdx || ri > endR) return row;
    const nextCells = { ...row.cells };
    for (let ci = cIdx; ci <= endC; ci++) {
      const cid = table.columns[ci].id;
      const cell = nextCells[cid] || mkCell(row.id, cid, 'empty');
      nextCells[cid] = {
        ...cell,
        colSpan: 1,
        rowSpan: 1,
        hiddenByMerge: undefined
      };
    }
    return { ...row, cells: nextCells };
  });

  return repairTableMerges({ ...table, rows });
};

/**
 * Switches column 4 CBC display mode in the Teaching & Learning Activities table.
 * - 'per_stage': 3 independent bordered cells (DEFAULT — full horizontal borders across all 4 columns!)
 * - 'repeat_all': 3 independent bordered cells showing the full auto CBC block in each stage
 * - 'shared_merged': 1 merged rowSpan=3 cell (only if Admin explicitly selects merged mode)
 */
export const applyCbcDisplayModeToTemplate = (
  config: LessonPlanTemplateConfig,
  mode: CbcDisplayMode
): LessonPlanTemplateConfig => {
  const next = cloneTemplateConfig(config);
  next.cbcDisplayMode = mode;

  const act = next.tables.activities_table;
  const cbcCol = act.columns.find((c) => c.role === 'cbc' || c.id === 'c_cbc');
  if (!cbcCol) return next;

  const stageRows = act.rows.filter((r) => r.kind === 'data' && r.stageKey);
  if (stageRows.length === 0) return next;

  // Always reset col 4 stage cells first
  stageRows.forEach((row) => {
    const existing = row.cells[cbcCol.id] || mkCell(row.id, cbcCol.id, `stage_${row.stageKey}_cbc`);
    row.cells[cbcCol.id] = {
      ...existing,
      binding: `stage_${row.stageKey}_cbc`,
      colSpan: 1,
      rowSpan: 1,
      hiddenByMerge: undefined
    };
  });

  if (mode === 'shared_merged' && stageRows.length >= 2) {
    const first = stageRows[0];
    first.cells[cbcCol.id].rowSpan = stageRows.length;
    first.cells[cbcCol.id].binding = 'stage_shared_cbc';
    for (let i = 1; i < stageRows.length; i++) {
      stageRows[i].cells[cbcCol.id].hiddenByMerge = {
        masterRowId: first.id,
        masterColId: cbcCol.id
      };
    }
  }

  next.tables.activities_table = repairTableMerges(act);
  return next;
};

export const moveTemplateSection = (
  config: LessonPlanTemplateConfig,
  sectionId: TemplateSectionId,
  targetIndexOrDir: number | 'up' | 'down'
): LessonPlanTemplateConfig => {
  const idx = config.sections.findIndex((s) => s.id === sectionId);
  if (idx === -1) return config;
  const targetIdx =
    typeof targetIndexOrDir === 'number'
      ? Math.max(0, Math.min(config.sections.length - 1, targetIndexOrDir))
      : targetIndexOrDir === 'up'
        ? Math.max(0, idx - 1)
        : Math.min(config.sections.length - 1, idx + 1);
  if (targetIdx === idx) return config;

  const next = cloneTemplateConfig(config);
  const [moved] = next.sections.splice(idx, 1);
  next.sections.splice(targetIdx, 0, moved);
  return next;
};

// ==================== STYLE & LABEL RESOLUTION HELPERS ====================

export const resolveTemplateLabel = (
  template: LessonPlanTemplateConfig | null | undefined,
  key: TemplateLabelKey,
  langMode: 'en' | 'rw' | 'fr' | 'sw' | 'bi',
  localizedFallback: string
): string => {
  if (!template) return localizedFallback;
  if (template.deletedLabels?.[key]) return '';
  if (template.labels && !(key in template.labels)) return '';
  const defaultEn = DEFAULT_TEMPLATE_LABELS[key];
  const customEn = template.labels?.[key];

  if (langMode === 'rw' && template.labelOverridesRw?.[key]?.trim()) {
    return template.labelOverridesRw[key]!.trim();
  }
  if (langMode === 'fr' && template.labelOverridesFr?.[key]?.trim()) {
    return template.labelOverridesFr[key]!.trim();
  }
  if (langMode === 'sw') {
    const swOverride = (template as { labelOverridesSw?: Partial<Record<TemplateLabelKey, string>> })
      .labelOverridesSw?.[key];
    if (swOverride?.trim()) return swOverride.trim();
  }
  if (langMode === 'en') {
    return customEn !== undefined && customEn.trim() ? customEn : localizedFallback;
  }
  // If Admin explicitly customized the English heading away from default, show it in bilingual mode too
  if (langMode === 'bi' && customEn && customEn.trim() && customEn.trim() !== defaultEn.trim()) {
    return customEn.trim();
  }
  // For RW/FR when no localized override was set, keep automatic translation working
  return localizedFallback;
};

const formatBorderSideCss = (
  side: TemplateBorderSide | undefined,
  page: LessonPlanTemplatePageSettings
): string => {
  const effective: TemplateBorderSide = side ?? {
    visible: page.borderStyle !== 'none' && page.borderWidthPx > 0,
    widthPx: page.borderWidthPx,
    style: page.borderStyle,
    color: page.borderColor
  };
  if (!effective.visible || effective.style === 'none' || effective.widthPx <= 0) {
    return 'none';
  }
  return `${effective.widthPx}px ${effective.style} ${effective.color}`;
};

export const buildCellInlineStyle = (
  cellStyle: TemplateCellStyle | undefined,
  page: LessonPlanTemplatePageSettings,
  options?: { isPrintCompact?: boolean; defaultBg?: string; defaultPadding?: string }
): Record<string, string | number | undefined> => {
  const borders = cellStyle?.borders;
  const fontSizePt = cellStyle?.fontSizePt ?? page.baseFontSizePt;
  const effectiveFontSize = options?.isPrintCompact
    ? `${fontSizePt}pt`
    : `${Math.max(fontSizePt, 8.5)}pt`;

  const padTop = cellStyle?.paddingTopPx !== undefined ? `${cellStyle.paddingTopPx}px` : undefined;
  const padRight = cellStyle?.paddingRightPx !== undefined ? `${cellStyle.paddingRightPx}px` : undefined;
  const padBottom = cellStyle?.paddingBottomPx !== undefined ? `${cellStyle.paddingBottomPx}px` : undefined;
  const padLeft = cellStyle?.paddingLeftPx !== undefined ? `${cellStyle.paddingLeftPx}px` : undefined;

  return {
    fontFamily: cellStyle?.fontFamily || page.fontFamily,
    fontSize: effectiveFontSize,
    fontWeight: cellStyle?.bold ? 700 : 400,
    fontStyle: cellStyle?.italic ? 'italic' : 'normal',
    textDecoration: cellStyle?.underline ? 'underline' : 'none',
    textAlign: cellStyle?.textAlign || 'left',
    verticalAlign: cellStyle?.verticalAlign || 'top',
    color: cellStyle?.color || '#000000',
    backgroundColor: cellStyle?.backgroundColor || options?.defaultBg || '#ffffff',
    lineHeight: cellStyle?.lineHeight !== undefined ? cellStyle.lineHeight : (options?.isPrintCompact ? 1.18 : 1.22),
    paddingTop: padTop ?? options?.defaultPadding ?? (options?.isPrintCompact ? '3.2px' : '4.5px'),
    paddingRight: padRight ?? options?.defaultPadding ?? (options?.isPrintCompact ? '4.5px' : '5px'),
    paddingBottom: padBottom ?? options?.defaultPadding ?? (options?.isPrintCompact ? '3.2px' : '4.5px'),
    paddingLeft: padLeft ?? options?.defaultPadding ?? (options?.isPrintCompact ? '4.5px' : '5px'),
    textIndent: cellStyle?.indentPx ? `${cellStyle.indentPx}px` : undefined,
    whiteSpace: cellStyle?.wrap || 'pre-wrap',
    wordBreak: 'break-word',
    overflowWrap: 'break-word',
    letterSpacing: cellStyle?.letterSpacingPx ? `${cellStyle.letterSpacingPx}px` : undefined,
    borderTop: formatBorderSideCss(borders?.top, page),
    borderRight: formatBorderSideCss(borders?.right, page),
    borderBottom: formatBorderSideCss(borders?.bottom, page),
    borderLeft: formatBorderSideCss(borders?.left, page)
  };
};

// ==================== CACHE & SUBSCRIBER PATTERN ====================

let memoryTemplateCache: LessonPlanTemplateConfig | null = null;
const templateListeners = new Set<(tpl: LessonPlanTemplateConfig) => void>();

const notifyTemplateListeners = (tpl: LessonPlanTemplateConfig): void => {
  templateListeners.forEach((cb) => {
    try {
      cb(tpl);
    } catch {
      // ignore listener error
    }
  });
};

const writeTemplateCache = (tpl: LessonPlanTemplateConfig): void => {
  memoryTemplateCache = tpl;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(TEMPLATE_CACHE_KEY, JSON.stringify(tpl));
    }
  } catch {
    // ignore storage quota errors
  }
  notifyTemplateListeners(tpl);
};

export const getCachedTemplateSync = (): LessonPlanTemplateConfig => {
  if (memoryTemplateCache) return memoryTemplateCache;
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(TEMPLATE_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const validated = validateAndNormalizeTemplate(parsed);
        memoryTemplateCache = validated.config;
        return validated.config;
      }
    }
  } catch {
    // fall through to safe default
  }
  memoryTemplateCache = createDefaultLessonPlanTemplate('system');
  return memoryTemplateCache;
};

export const subscribeToLessonPlanTemplate = (
  listener: (tpl: LessonPlanTemplateConfig) => void
): (() => void) => {
  templateListeners.add(listener);
  return () => {
    templateListeners.delete(listener);
  };
};

// ==================== FIRESTORE PERSISTENCE & VERSIONING ====================

export interface TemplateLoadResult {
  template: LessonPlanTemplateConfig;
  source: 'firestore' | 'default';
  error?: string;
}

export const loadLessonPlanTemplate = async (): Promise<TemplateLoadResult> => {
  try {
    const { initFirestoreAsync } = await import('../config/firebase');
    const db = await initFirestoreAsync();
    if (!db) {
      return { template: getCachedTemplateSync(), source: 'default', error: 'Firestore not initialized.' };
    }
    const { doc, getDoc } = await import('firebase/firestore');
    const snap = await getDoc(doc(db, TEMPLATE_META_COLLECTION, TEMPLATE_DOC_ID));
    if (snap.exists()) {
      const data = snap.data() as { payload?: string; version?: number; updatedAt?: string; updatedBy?: string };
      const parsed = typeof data.payload === 'string' ? JSON.parse(data.payload) : data;
      const validated = validateAndNormalizeTemplate(parsed, data.updatedBy || 'admin');
      writeTemplateCache(validated.config);
      return { template: validated.config, source: 'firestore' };
    }
    return { template: getCachedTemplateSync(), source: 'default' };
  } catch (err: unknown) {
    return {
      template: getCachedTemplateSync(),
      source: 'default',
      error: err instanceof Error ? err.message : 'Could not load template from Firestore.'
    };
  }
};

export const loadTemplateHistory = async (): Promise<TemplateHistoryEntry[]> => {
  try {
    const { initFirestoreAsync } = await import('../config/firebase');
    const db = await initFirestoreAsync();
    if (!db) return [];
    const { doc, getDoc } = await import('firebase/firestore');
    const snap = await getDoc(doc(db, TEMPLATE_META_COLLECTION, TEMPLATE_HISTORY_DOC_ID));
    if (!snap.exists()) return [];
    const data = snap.data() as { entries?: Array<{ version: number; savedAt: string; savedBy: string; note: string; payload: string }> };
    if (!Array.isArray(data.entries)) return [];
    return data.entries
      .map((entry) => {
        try {
          const parsed = JSON.parse(entry.payload);
          const validated = validateAndNormalizeTemplate(parsed, entry.savedBy);
          return {
            version: entry.version,
            savedAt: entry.savedAt,
            savedBy: entry.savedBy,
            note: entry.note || `Version ${entry.version}`,
            snapshot: validated.config
          };
        } catch {
          return null;
        }
      })
      .filter((e): e is TemplateHistoryEntry => Boolean(e));
  } catch {
    return [];
  }
};

export const saveLessonPlanTemplate = async (
  draft: LessonPlanTemplateConfig,
  actorEmail: string,
  note = 'Updated Lesson Plan Template'
): Promise<{ success: boolean; template: LessonPlanTemplateConfig; error?: string }> => {
  const prev = getCachedTemplateSync();
  const nextVersion = Math.max(prev.version, draft.version || 0) + 1;
  const validated = validateAndNormalizeTemplate(
    {
      ...draft,
      version: nextVersion,
      updatedAt: new Date().toISOString(),
      updatedBy: actorEmail || 'admin',
      note
    },
    actorEmail || 'admin'
  );

  const normalized = validated.config;
  const payload = JSON.stringify(normalized);
  if (payload.length > 450000) {
    return {
      success: false,
      template: prev,
      error: 'Template configuration exceeds maximum allowed size (450 KB).'
    };
  }

  try {
    const { initFirestoreAsync } = await import('../config/firebase');
    const db = await initFirestoreAsync();
    if (!db) {
      writeTemplateCache(normalized);
      return {
        success: false,
        template: normalized,
        error: 'Firestore is not initialized. Saved locally in this browser for preview.'
      };
    }

    const { doc, getDoc, setDoc } = await import('firebase/firestore');

    // Save main live template document (public get, strict Admin write)
    await setDoc(doc(db, TEMPLATE_META_COLLECTION, TEMPLATE_DOC_ID), {
      schemaVersion: 1,
      version: normalized.version,
      cbcDisplayMode: normalized.cbcDisplayMode,
      payload,
      updatedAt: normalized.updatedAt,
      updatedBy: normalized.updatedBy
    });

    // Backup previous version into strictly Admin-only history document
    try {
      const historyRef = doc(db, TEMPLATE_META_COLLECTION, TEMPLATE_HISTORY_DOC_ID);
      const historySnap = await getDoc(historyRef);
      const existingEntries =
        historySnap.exists() && Array.isArray(historySnap.data()?.entries)
          ? (historySnap.data().entries as Array<{ version: number; savedAt: string; savedBy: string; note: string; payload: string }>)
          : [];
      const newEntry = {
        version: normalized.version,
        savedAt: normalized.updatedAt,
        savedBy: normalized.updatedBy,
        note: note.slice(0, 160),
        payload
      };
      const updatedEntries = [newEntry, ...existingEntries.filter((e) => e.version !== normalized.version)].slice(
        0,
        TEMPLATE_HISTORY_MAX_ITEMS
      );
      await setDoc(historyRef, {
        updatedAt: normalized.updatedAt,
        updatedBy: normalized.updatedBy,
        entries: updatedEntries
      });
    } catch {
      // Do not fail the main save if optional history backup write fails
    }

    writeTemplateCache(normalized);
    return { success: true, template: normalized };
  } catch (err: unknown) {
    writeTemplateCache(normalized);
    return {
      success: false,
      template: normalized,
      error: err instanceof Error ? err.message : 'Could not save template to Firestore.'
    };
  }
};

export const resetLessonPlanTemplateToDefault = async (
  actorEmail: string
): Promise<{ success: boolean; template: LessonPlanTemplateConfig; error?: string }> => {
  const def = createDefaultLessonPlanTemplate(actorEmail || 'admin');
  return saveLessonPlanTemplate(def, actorEmail || 'admin', 'Reset to default template');
};

export const restoreTemplateVersion = async (
  entry: TemplateHistoryEntry,
  actorEmail: string
): Promise<{ success: boolean; template: LessonPlanTemplateConfig; error?: string }> => {
  return saveLessonPlanTemplate(
    entry.snapshot,
    actorEmail || 'admin',
    `Restored version ${entry.version}`
  );
};

// --- Merged from src/services/lessonPlanTemplateRenderer.ts ---

export interface ResolvedTemplateLabels {
  docTitle: string;
  school: string;
  teacherName: string;
  country: string;
  province: string;
  district: string;
  academicYear: string;
  teacherQualification: string;
  term: string;
  date: string;
  subject: string;
  classGrade: string;
  unitNo: string;
  lessonNo: string;
  duration: string;
  classSize: string;
  specialNeeds: string;
  unitTopic: string;
  keyUnitCompetence: string;
  lessonTitle: string;
  learningObjectives: string;
  lessonLocation: string;
  teachingMaterials: string;
  references: string;
  timing: string;
  activitiesGroup: string;
  teacherActivities: string;
  learnerActivities: string;
  competences: string;
  stageIntroduction: string;
  stageDevelopment: string;
  stageConclusion: string;
  selfEvaluation: string;
  cbcGenericHeading: string;
  cbcCrossCuttingHeading: string;
  standardNote: string;
}

export const resolveAllTemplateLabels = (
  template: LessonPlanTemplateConfig | null | undefined,
  langMode: ExportLangMode,
  baseLabels: Record<string, string>
): ResolvedTemplateLabels => {
  const get = (key: TemplateLabelKey, fallback: string) =>
    resolveTemplateLabel(template, key, langMode, fallback);

  const stageFallback = (stageKey: CbcStageKey) =>
    langMode === 'bi'
      ? `${getFixedStageLabel(stageKey, 'en')} / ${getFixedStageLabel(stageKey, 'rw')}`
      : getFixedStageLabel(stageKey, langMode);

  const cbcGenFallback =
    langMode === 'rw'
      ? 'a) Ubushobozi Rusange:'
      : langMode === 'fr'
        ? 'a) Compétences Génériques :'
        : langMode === 'sw'
          ? 'a) Umahiri wa Jumla:'
          : langMode === 'bi'
            ? 'a) Generic Competences / Ubushobozi Rusange:'
            : 'a) Generic Competences:';

  const cbcCciFallback =
    langMode === 'rw'
      ? 'b) Insanganyamatsiko Zambukiranya Amasomo:'
      : langMode === 'fr'
        ? 'b) Thèmes Transversaux :'
        : langMode === 'sw'
          ? 'b) Masuala Mtambuka:'
          : langMode === 'bi'
            ? 'b) Cross-Cutting Issues / Insanganyamatsiko:'
            : 'b) Cross-Cutting Issues:';

  return {
    docTitle: get('docTitle', baseLabels.docTitle || 'LESSON PLAN'),
    school: get('school', baseLabels.school || 'School:'),
    teacherName: get('teacherName', baseLabels.teacherName || "Teacher's Name:"),
    country: get('country', baseLabels.country || 'Country'),
    province: get('province', baseLabels.province || 'Province'),
    district: get('district', baseLabels.district || 'District'),
    academicYear: get('academicYear', baseLabels.academicYear || 'Academic Year'),
    teacherQualification: get('teacherQualification', baseLabels.teacherQualification || 'Qualification'),
    term: get('term', baseLabels.term || 'Term'),
    date: get('date', baseLabels.date || 'Date'),
    subject: get('subject', baseLabels.subject || 'Subject'),
    classGrade: get('classGrade', baseLabels.classGrade || 'Class'),
    unitNo: get('unitNo', baseLabels.unitNo || 'Unit Number'),
    lessonNo: get('lessonNo', baseLabels.lessonNo || 'Lesson Number'),
    duration: get('duration', baseLabels.duration || 'Duration'),
    classSize: get('classSize', baseLabels.classSize || 'Class Size'),
    specialNeeds: get('specialNeeds', baseLabels.specialNeeds || 'Special Educational Needs'),
    unitTopic: get('unitTopic', baseLabels.unitTopic || 'Unit Title'),
    keyUnitCompetence: get('keyUnitCompetence', baseLabels.keyUnitCompetence || 'Key Unit Competence'),
    lessonTitle: get('lessonTitle', baseLabels.lessonTitle || 'Title of the Lesson'),
    learningObjectives: get('learningObjectives', baseLabels.learningObjectives || 'Instructional Objectives'),
    lessonLocation: get('lessonLocation', baseLabels.lessonLocation || 'Plan of this Class (Location)'),
    teachingMaterials: get('teachingMaterials', baseLabels.teachingMaterials || 'Learning Materials'),
    references: get('references', baseLabels.references || 'References'),
    timing: get('timing', baseLabels.timing || 'Timing for each stage'),
    activitiesGroup: get('activitiesGroup', baseLabels.activitiesGroup || 'Description of Teaching and Learning Activities'),
    teacherActivities: get('teacherActivities', baseLabels.teacherActivities || "Teacher's Activity"),
    learnerActivities: get('learnerActivities', baseLabels.learnerActivities || "Learners' Activity"),
    competences: get('competences', baseLabels.competences || 'Generic Competences and Cross-Cutting Issues + Short Explanations'),
    stageIntroduction: get('stageIntroduction', stageFallback('introduction')),
    stageDevelopment: get('stageDevelopment', stageFallback('development')),
    stageConclusion: get('stageConclusion', stageFallback('conclusion')),
    selfEvaluation: get('selfEvaluation', baseLabels.selfEvaluation || "Teacher's Self-Evaluation"),
    cbcGenericHeading: get('cbcGenericHeading', cbcGenFallback),
    cbcCrossCuttingHeading: get('cbcCrossCuttingHeading', cbcCciFallback),
    standardNote: template?.labels?.standardNote?.trim() || ''
  };
};

export interface ResolvedCellContent {
  kind: 'text' | 'multiline' | 'class_size' | 'stage_timing' | 'cbc_block';
  text?: string;
  lines?: string[];
  stageLabel?: string;
  stageDuration?: string;
  cbc?: FormattedCbcSection;
  classSizeTotal?: string;
  classSizeBreakdown?: string;
}

const getStageFromPlan = (plan: LessonPlan, stageKey: CbcStageKey) => {
  const normalized = normalizeLessonPlanStages(plan);
  const idx = stageKey === 'introduction' ? 0 : stageKey === 'development' ? 1 : 2;
  return normalized.stages.find((s) => s.stageKey === stageKey) || normalized.stages[idx];
};

const applyCustomCbcHeadings = (
  section: FormattedCbcSection,
  resolvedLabels: ResolvedTemplateLabels,
  template?: LessonPlanTemplateConfig | null
): FormattedCbcSection => {
  const genericDeleted = Boolean(
    template?.deletedLabels?.cbcGenericHeading ||
      (template?.labels && !('cbcGenericHeading' in template.labels))
  );
  const crossCuttingDeleted = Boolean(
    template?.deletedLabels?.cbcCrossCuttingHeading ||
      (template?.labels && !('cbcCrossCuttingHeading' in template.labels))
  );
  return {
    ...section,
    genericHeading: genericDeleted
      ? ''
      : (resolvedLabels.cbcGenericHeading || section.genericHeading),
    crossCuttingHeading: crossCuttingDeleted
      ? ''
      : (resolvedLabels.cbcCrossCuttingHeading || section.crossCuttingHeading)
  };
};

export const resolveCustomBlockText = (
  section: TemplateSectionConfig,
  langMode: ExportLangMode
): string => {
  if (langMode === 'rw' && section.textRw?.trim()) return section.textRw.trim();
  if (langMode === 'fr' && section.textFr?.trim()) return section.textFr.trim();
  if (langMode === 'sw') {
    const swText = (section as { textSw?: string }).textSw;
    if (swText?.trim()) return swText.trim();
  }
  return section.text ?? '';
};

export const resolveTemplateActivityDescription = (
  plan: LessonPlan,
  template?: LessonPlanTemplateConfig | null
): string => {
  const planDesc = plan.activitiesDescription?.trim();
  if (planDesc) return planDesc;
  return template?.adminStageDefaults?.activitiesDescription?.trim() || '';
};

/**
 * Resolves stage timing preserving explicit per-plan durations, then Admin template defaults,
 * and finally falling back to the normalized default stage duration.
 */
export const resolveTemplateStageDuration = (
  rawPlan: LessonPlan,
  stageKey: 'introduction' | 'development' | 'conclusion',
  template?: LessonPlanTemplateConfig | null,
  normalizedFallback = ''
): string => {
  const rawStages = Array.isArray(rawPlan.stages) ? rawPlan.stages : [];
  const rawMatch = rawStages.find((s, idx) => {
    const key = s?.stageKey || (idx === 0 ? 'introduction' : idx === 1 ? 'development' : idx === 2 ? 'conclusion' : undefined);
    return key === stageKey;
  });
  const rawDuration = rawMatch?.duration?.trim();
  if (rawDuration) return rawDuration;
  const adminTiming = template?.adminStageDefaults?.stageTimings?.[stageKey]?.trim();
  if (adminTiming) return adminTiming;
  return normalizedFallback;
};

export const resolveTemplateCellContent = (
  cell: TemplateCellDef,
  rawPlan: LessonPlan,
  langMode: ExportLangMode,
  resolvedLabels: ResolvedTemplateLabels,
  template: LessonPlanTemplateConfig | null | undefined,
  cbcLibrary?: CbcCompetencesLibrary | null
): ResolvedCellContent => {
  const effectiveTemplate = template || createDefaultLessonPlanTemplate('system');
  const plan = normalizeLessonPlanStages(rawPlan);
  const binding = cell.binding || '';

  // Static custom text override wins for custom cells or explicitly edited cells
  if (binding === 'static_text') {
    return { kind: 'multiline', text: cell.staticText ?? '' };
  }
  if (binding === 'empty') {
    return { kind: 'text', text: cell.staticText ?? '' };
  }

  // Label bindings
  if (binding.startsWith('label:')) {
    const key = binding.slice('label:'.length) as TemplateLabelKey;
    if (
      effectiveTemplate.deletedLabels?.[key] ||
      (effectiveTemplate.labels && !(key in effectiveTemplate.labels))
    ) {
      return { kind: 'text', text: '' };
    }
    if (key === 'lessonLocation' && isExplicitVenueSubject(plan.subject || '')) {
      return {
        kind: 'text',
        text: getLessonVenueFieldLabel(
          plan.subject || '',
          langMode === 'rw' ? 'rw' : langMode === 'sw' ? 'sw' : 'en'
        )
      };
    }
    const text =
      (typeof cell.staticText === 'string' && cell.staticText.trim()
        ? cell.staticText
        : (resolvedLabels as unknown as Record<string, string>)[key]) || '';
    return { kind: 'text', text };
  }

  // If Admin explicitly entered static text on a non-data label cell, respect it
  if (cell.staticText && cell.staticText.trim() && !binding.startsWith('stage_') && binding !== 'classSize') {
    return { kind: 'multiline', text: cell.staticText };
  }

  const termDisplay = plan.term ? localizeTermLabel(plan.term, langMode) : '—';

  // Identification metadata bindings
  switch (binding) {
    case 'term':
      return { kind: 'text', text: termDisplay };
    case 'date':
      return { kind: 'text', text: plan.date || '—' };
    case 'subject':
      return { kind: 'text', text: plan.subject || '—' };
    case 'classGrade':
      return { kind: 'text', text: plan.classGrade || '—' };
    case 'unitNo':
      return { kind: 'text', text: plan.unitNo || '—' };
    case 'lessonNo':
      return { kind: 'text', text: plan.lessonNo || '—' };
    case 'duration':
      return { kind: 'text', text: plan.duration || '—' };
    case 'classSize': {
      const parts: string[] = [];
      if (plan.numberOfBoys) parts.push(`♂ ${plan.numberOfBoys}`);
      if (plan.numberOfGirls) parts.push(`♀ ${plan.numberOfGirls}`);
      return {
        kind: 'class_size',
        classSizeTotal: plan.numberOfLearners ? `${plan.numberOfLearners}` : '—',
        classSizeBreakdown: parts.join(' | ')
      };
    }
    case 'specialNeeds':
      return { kind: 'multiline', text: resolveSpecialNeedsDisplayText(plan) || '—' };
    case 'unitTopic':
      return { kind: 'multiline', text: plan.unitTopic || plan.unitTitle || '—' };
    case 'keyUnitCompetence':
      return { kind: 'multiline', text: plan.keyUnitCompetence || '—' };
    case 'lessonTitle':
      return { kind: 'multiline', text: plan.lessonTitle || '—' };
    case 'learningObjectives':
      return { kind: 'multiline', text: plan.learningObjectives || '—' };
    case 'lessonLocation': {
      const venueLang = detectLessonVenueLanguage(
        plan.subject || '',
        langMode === 'rw' ? 'rw' : langMode === 'sw' ? 'sw' : 'en'
      );
      const localizedVenue = plan.lessonLocation
        ? localizeLessonVenueValue(plan.lessonLocation, venueLang)
        : '';
      return { kind: 'multiline', text: localizedVenue || '—' };
    }
    case 'teachingMaterials':
      return { kind: 'multiline', text: plan.teachingMaterials || '—' };
    case 'references':
      return { kind: 'multiline', text: plan.references || '—' };
    case 'selfEvaluation': {
      const val = (
        plan.teacherSelfEvaluation ||
        plan.teacherReflection ||
        plan.assessmentSummary ||
        ''
      ).trim();
      return { kind: 'multiline', text: val || '—' };
    }
    default:
      break;
  }

  // Stage bindings (Introduction / Development / Conclusion)
  const stageMatch = binding.match(/^stage_(introduction|development|conclusion)_(timing|teacher|learner|cbc)$/);
  if (stageMatch) {
    const stageKey = stageMatch[1] as CbcStageKey;
    const part = stageMatch[2];
    const stage = getStageFromPlan(plan, stageKey);
    const stageLabel =
      stageKey === 'introduction'
        ? resolvedLabels.stageIntroduction
        : stageKey === 'development'
          ? resolvedLabels.stageDevelopment
          : resolvedLabels.stageConclusion;

    if (part === 'timing') {
      return {
        kind: 'stage_timing',
        stageLabel,
        stageDuration: resolveTemplateStageDuration(
          rawPlan,
          stageKey,
          effectiveTemplate,
          stage?.duration?.trim() || ''
        )
      };
    }
    if (part === 'teacher') {
      return { kind: 'multiline', text: stage?.teacherActivities || '—' };
    }
    if (part === 'learner') {
      return { kind: 'multiline', text: stage?.learnerActivities || '—' };
    }
    if (part === 'cbc') {
      const mode = effectiveTemplate.cbcDisplayMode || 'per_stage';
      const rawCbc =
        mode === 'per_stage'
          ? formatAutomaticCbcForStage(plan, stageKey, langMode, cbcLibrary)
          : formatAutomaticCbcColumn(plan, langMode, cbcLibrary);
      return {
        kind: 'cbc_block',
        cbc: applyCustomCbcHeadings(rawCbc, resolvedLabels, effectiveTemplate)
      };
    }
  }

  if (binding === 'stage_shared_cbc') {
    return {
      kind: 'cbc_block',
      cbc: applyCustomCbcHeadings(formatAutomaticCbcColumn(plan, langMode, cbcLibrary), resolvedLabels, effectiveTemplate)
    };
  }

  return { kind: 'multiline', text: cell.staticText ?? '' };
};

export const getSamplePreviewLessonPlan = (): LessonPlan => ({
  id: 'sample-template-preview',
  createdAt: '2026-12-25T00:00:00.000Z',
  updatedAt: '2026-12-25T00:00:00.000Z',
  schoolName: 'GS GITUMBA',
  schoolLogoUrl: '',
  country: 'Rwanda',
  province: 'Northern',
  district: 'Gicumbi',
  academicYear: '2026-2027',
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
  teacherName: 'Alice Uwimana',
  teacherQualification: 'A1',
  educationLevel: '',
  specialNeedsLearners: '1 learner with low vision seated at the front row.',
  unitTopic: 'OUR SCHOOL',
  unitTitle: 'OUR SCHOOL',
  keyUnitCompetence: 'To use language appropriately in the context of school subjects and timetables.',
  lessonTitle: 'Talking about subjects and timetable',
  learningObjectives: 'By the end of the lesson, learners will be able to name school subjects and talk about their timetable.',
  lessonLocation: 'Classroom',
  teachingMaterials: 'Flashcards, weekly timetable chart, chalkboard, notebooks',
  references: "REB P4 English Pupil's Book & Teacher's Guide",
  stages: [
    {
      id: 'sample-intro',
      stageKey: 'introduction',
      stageName: 'Introduction',
      duration: '5 min',
      teacherActivities: 'Greets learners and asks them to name subjects they like studying at school.',
      learnerActivities: 'Greet teacher and name their favourite school subjects.'
    },
    {
      id: 'sample-dev',
      stageKey: 'development',
      stageName: 'Development',
      duration: '30 min',
      teacherActivities: 'Displays the timetable chart, models sentences, and organizes pair practice.',
      learnerActivities: 'Read the timetable chart, repeat target sentences, and practise asking and answering in pairs.'
    },
    {
      id: 'sample-conc',
      stageKey: 'conclusion',
      stageName: 'Conclusion',
      duration: '5 min',
      teacherActivities: 'Asks quick recap questions and assigns a short homework task.',
      learnerActivities: 'Answer recap questions and copy homework into their notebooks.'
    }
  ],
  teacherSelfEvaluation: 'Learners participated actively; extra practice will be given on pronunciation.',
  language: 'en',
  status: 'draft'
});

// ==================== DYNAMIC SUBJECT-LANGUAGE LESSON VENUE ====================

export type LessonVenueLanguage = 'rw' | 'en' | 'sw';

export interface LessonVenueOption {
  key: 'classroom' | 'playground' | 'garden' | 'library';
  rw: string;
  en: string;
  sw: string;
  legacy?: ReadonlyArray<string>;
}

export const LESSON_VENUE_OPTIONS: ReadonlyArray<LessonVenueOption> = [
  {
    key: 'classroom',
    rw: 'Mu ishuri',
    en: 'In the classroom',
    sw: 'Darasani',
    legacy: ['Mu ishuri (Classroom)']
  },
  {
    key: 'playground',
    rw: "Ku kibuga cy'ishuri",
    en: 'On the school playground',
    sw: 'Uwanja wa shule',
    legacy: ['Ku kibuga cy’ishuri (School Playground)', "Ku kibuga cy'ishuri (School Playground)"]
  },
  {
    key: 'garden',
    rw: "Mu busitani bw'ishuri",
    en: 'In the school garden',
    sw: 'Bustani ya shule',
    legacy: ['Mu busitani bw’ishuri (School Garden)', "Mu busitani bw'ishuri (School Garden)"]
  },
  {
    key: 'library',
    rw: 'Mu isomero',
    en: 'In the school library',
    sw: 'Maktaba ya shule',
    legacy: ['Mu isomero (School Library)']
  }
];

const normalizeVenueString = (value: string): string =>
  (value || '').replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Returns the explicit venue language when the subject name clearly identifies
 * Ikinyarwanda ('rw'), Kiswahili ('sw'), or English ('en'), or null otherwise.
 */
export const detectExplicitVenueSubjectLanguage = (subject: string): LessonVenueLanguage | null => {
  const clean = normalizeVenueString(subject);
  if (!clean) return null;
  if (clean.includes('ikinyarwanda') || clean.includes('kinyarwanda')) return 'rw';
  if (clean.includes('kiswahili') || clean.includes('swahili')) return 'sw';
  if (clean.includes('english') || clean.includes('icyongereza')) return 'en';
  return null;
};

export const isExplicitVenueSubject = (subject: string): boolean =>
  detectExplicitVenueSubjectLanguage(subject) !== null;

export const detectLessonVenueLanguage = (
  subject: string,
  fallbackLang: string = 'en'
): LessonVenueLanguage => {
  const explicit = detectExplicitVenueSubjectLanguage(subject);
  if (explicit) return explicit;
  if (fallbackLang === 'rw') return 'rw';
  if (fallbackLang === 'sw') return 'sw';
  return 'en';
};

export const getLessonVenueFieldLabel = (
  subject: string,
  fallbackLang: string = 'en'
): string => {
  const lang = detectLessonVenueLanguage(subject, fallbackLang);
  if (lang === 'rw') return 'Aho isomo ribera';
  if (lang === 'sw') return 'Mahali pa Somo';
  return 'Lesson Venue';
};

export const getLessonVenueOptions = (lang: LessonVenueLanguage): ReadonlyArray<string> =>
  LESSON_VENUE_OPTIONS.map((opt) => opt[lang]);

export const findMatchingVenueOption = (value: string): LessonVenueOption | undefined => {
  const norm = normalizeVenueString(value);
  if (!norm) return undefined;
  return LESSON_VENUE_OPTIONS.find(
    (opt) =>
      normalizeVenueString(opt.rw) === norm ||
      normalizeVenueString(opt.en) === norm ||
      normalizeVenueString(opt.sw) === norm ||
      (opt.legacy || []).some((l) => normalizeVenueString(l) === norm)
  );
};

export const localizeLessonVenueValue = (
  rawValue: string,
  targetLang: LessonVenueLanguage
): string => {
  const trimmed = (rawValue || '').trim();
  if (!trimmed) return '';
  const matched = findMatchingVenueOption(trimmed);
  return matched ? matched[targetLang] : trimmed;
};

