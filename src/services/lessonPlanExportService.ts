import {
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  AlignmentType,
  BorderStyle,
  PageOrientation,
  ShadingType,
  VerticalAlign,
  VerticalMergeType,
  HeightRule,
  LineRuleType
} from 'docx';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas-pro';
import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate';
import {
  getFixedStageLabel,
  normalizeLessonPlanStages,
  type LessonPlan
} from './lessonPlanStorageService';
import {
  type CbcCompetencesLibrary,
  type FormattedCbcSection
} from './cbcCompetencesService';
import {
  getLessonPlanUiStrings
} from './lessonPlanTranslationService';
import {
  createDefaultLessonPlanTemplate,
  getCachedTemplateSync,
  resolveDocxFontName,
  type LessonPlanTemplateConfig,
  type TemplateBorderSide,
  type TemplateCellStyle,
  type TemplateTableId
} from './lessonPlanTemplateService';
import {
  resolveAllTemplateLabels,
  resolveCustomBlockText,
  resolveTemplateActivityDescription,
  resolveTemplateCellContent
} from './lessonPlanTemplateService';

export type ExportLangMode = 'en' | 'rw' | 'fr' | 'sw' | 'bi';

export const MIN_LESSON_COPIES = 1;
export const MAX_LESSON_COPIES = 1000;
export const COPY_PRESET_OPTIONS: readonly number[] = [1, 2, 3, 4, 5, 6, 10, 20, 50, 100];

export interface CopyCountValidationResult {
  valid: boolean;
  value: number;
  error?: string;
}

/**
 * Validates whole-number copy quantities strictly within [1, 1000].
 * Never silently clamps or reduces the requested count.
 */
export const validateLessonCopyCount = (raw: string | number): CopyCountValidationResult => {
  const str = typeof raw === 'number' ? String(raw) : (raw || '').trim();
  if (!str || !/^\d+$/.test(str)) {
    return { valid: false, value: 0, error: 'whole_number' };
  }
  const parsed = Number.parseInt(str, 10);
  if (!Number.isSafeInteger(parsed) || parsed < MIN_LESSON_COPIES || parsed > MAX_LESSON_COPIES) {
    return { valid: false, value: parsed, error: 'range' };
  }
  return { valid: true, value: parsed };
};

const yieldToBrowser = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

const escapeXml = (input: string): string =>
  input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const escapeHtml = (input: string): string =>
  input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const makeDocxCopyBannerXml = (labelText: string): string =>
  `<w:p>` +
    `<w:pPr>` +
      `<w:spacing w:before="0" w:after="60"/>` +
      `<w:jc w:val="left"/>` +
      `<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="2" w:color="94A3B8"/></w:pBdr>` +
    `</w:pPr>` +
    `<w:r>` +
      `<w:rPr>` +
        `<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>` +
        `<w:b/>` +
        `<w:color w:val="0F766E"/>` +
        `<w:sz w:val="15"/>` +
        `<w:szCs w:val="15"/>` +
      `</w:rPr>` +
      `<w:t xml:space="preserve">${escapeXml(labelText)}</w:t>` +
    `</w:r>` +
  `</w:p>`;

const DOCX_PAGE_BREAK_XML = `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`;

/**
 * Returns clean, localized labels for lesson plan tables based on selected language mode.
 */
export const getLessonPlanLabels = (langMode: ExportLangMode) => {
  switch (langMode) {
    case 'rw':
      return {
        docTitle: "IMBATA Y'ISOMO",
        school: 'Ishuri:',
        teacherName: 'Izina rya Mwarimu:',
        term: 'Igihembwe',
        date: 'Itariki',
        subject: 'Isomo',
        classGrade: 'Umwaka',
        unitNo: 'Umutwe No',
        lessonNo: 'Isomo No',
        duration: 'Igihe',
        classSize: 'Abanyeshuri',
        boys: '♂',
        girls: '♀',
        specialNeeds: "Ubwoko bw'abanyeshuri bafite ibyifuzo byihariye muri iri somo n'umubare wabo muri buri cyiciro",
        unitTopic: "Umutwe w'inyigisho",
        keyUnitCompetence: "Ubushobozi bw'ingenzi bugamijwe ku mutwe",
        lessonTitle: "Umutwe w'isomo",
        learningObjectives: "Intego z'isomo",
        lessonLocation: "Iteganyamwanya ry'aho isomo ribera",
        teachingMaterials: "Ibikoresho by'isomo",
        references: 'Ibitabo byifashishijwe (Inkamoko)',
        timing: 'Igihe kuri buri cyiciro',
        activitiesGroup: "Ibikorwa byo Kwigisha no Kwiga",
        teacherActivities: "Ibikorwa by'umwarimu",
        learnerActivities: "Ibikorwa by'abanyeshuri",
        competences: "Ubushobozi Rusange n'Insanganyamatsiko Zambukiranya Amasomo + Ibisobanuro Bigufi",
        selfEvaluation: 'Isuzuma mwarimu yikora',
        country: 'Igihugu',
        province: 'Intara',
        district: 'Akarere',
        academicYear: 'Umwaka w’Amashuri',
        teacherQualification: 'Impamyabumenyi',
        knowledgeAndSkills: 'Ubumenyi n’Ubushobozi',
        attitudesAndValues: 'Indangagaciro n’Imyifatire',
        genericCompetences: 'Ubushobozi Rusange',
        crossCuttingIssues: 'Insanganyamatsiko Zambukiranya Amasomo',
        prerequisiteKnowledge: 'Ubumenyi Bubanziriza Isomo',
        lessonIntroduction: 'Intangiriro y’Isomo',
        materials: 'Ibikoresho',
        assessment: 'Isuzuma',
        lessonConclusion: 'Umusuzo w’Isomo',
        assessmentSummary: 'Incamake y’Isuzuma',
        teacherReflection: 'Imitekerereze ya Mwarimu',
        challengesEncountered: 'Imbogamizi Zahuye na zo',
        remedialActivities: 'Ibikorwa by’Ubufasha',
        extensionActivities: 'Ibikorwa by’Inyongera',
        nextLessonPreparation: 'Imyiteguro y’Isomo Rikurikira'
      };
    case 'fr':
      return {
        docTitle: 'FICHE PÉDAGOGIQUE',
        school: 'École :',
        teacherName: "Nom de l'Enseignant(e) :",
        term: 'Trimestre',
        date: 'Date',
        subject: 'Matière',
        classGrade: 'Classe',
        unitNo: 'Unité N°',
        lessonNo: 'Leçon N°',
        duration: 'Durée',
        classSize: 'Apprenants',
        boys: '♂',
        girls: '♀',
        specialNeeds: "Types de besoins éducatifs particuliers dans cette leçon et nombre d'apprenants",
        unitTopic: "Titre de l'unité",
        keyUnitCompetence: "Compétence clé de l'unité",
        lessonTitle: 'Titre de la leçon',
        learningObjectives: 'Objectifs pédagogiques',
        lessonLocation: 'Organisation de la classe (Lieu)',
        teachingMaterials: "Matériel d'apprentissage",
        references: 'Références / Sources',
        timing: 'Durée de chaque étape',
        activitiesGroup: "Description des Activités d'Enseignement et d'Apprentissage",
        teacherActivities: "Activités de l'Enseignant",
        learnerActivities: "Activités des Apprenants",
        competences: 'Compétences Génériques et Thèmes Transversaux + Brèves Explications',
        selfEvaluation: "Auto-évaluation de l'Enseignant",
        country: 'Pays',
        province: 'Province',
        district: 'District',
        academicYear: 'Année scolaire',
        teacherQualification: 'Qualification',
        knowledgeAndSkills: 'Savoirs et Savoir-faire',
        attitudesAndValues: 'Attitudes et Valeurs',
        genericCompetences: 'Compétences Génériques',
        crossCuttingIssues: 'Thèmes Transversaux',
        prerequisiteKnowledge: 'Prérequis',
        lessonIntroduction: 'Introduction de la leçon',
        materials: 'Matériel',
        assessment: 'Évaluation',
        lessonConclusion: 'Conclusion de la leçon',
        assessmentSummary: "Synthèse de l'évaluation",
        teacherReflection: "Réflexion de l'enseignant",
        challengesEncountered: 'Difficultés rencontrées',
        remedialActivities: 'Activités de remédiation',
        extensionActivities: "Activités d'approfondissement",
        nextLessonPreparation: 'Préparation de la prochaine leçon'
      };
    case 'sw':
      return {
        docTitle: 'MPANGO WA SOMO',
        school: 'Shule:',
        teacherName: 'Jina la Mwalimu:',
        term: 'Muhula',
        date: 'Tarehe',
        subject: 'Somo',
        classGrade: 'Darasa',
        unitNo: 'Mada Na.',
        lessonNo: 'Somo Na.',
        duration: 'Muda',
        classSize: 'Idadi ya Wanafunzi',
        boys: '♂',
        girls: '♀',
        specialNeeds: 'Aina za mahitaji maalum ya kielimu katika somo hili na idadi ya wanafunzi katika kila kundi',
        unitTopic: 'Kichwa cha Mada',
        keyUnitCompetence: 'Umahiri Mkuu wa Mada',
        lessonTitle: 'Kichwa cha Somo',
        learningObjectives: 'Malengo ya Somo',
        lessonLocation: 'Mahali pa Somo',
        teachingMaterials: 'Vifaa vya Kujifunzia',
        references: 'Marejeo',
        timing: 'Muda wa kila hatua',
        activitiesGroup: 'Maelezo ya Shughuli za Ufundishaji na Ujifunzaji',
        teacherActivities: 'Shughuli za Mwalimu',
        learnerActivities: 'Shughuli za Wanafunzi',
        competences: 'Umahiri wa Jumla na Masuala Mtambuka + Maelezo Mafupi',
        selfEvaluation: 'Tathmini ya Mwalimu',
        country: 'Nchi',
        province: 'Mkoa',
        district: 'Wilaya',
        academicYear: 'Mwaka wa Masomo',
        teacherQualification: 'Sifa ya Kitaaluma',
        knowledgeAndSkills: 'Maarifa na Stadi',
        attitudesAndValues: 'Mitazamo na Maadili',
        genericCompetences: 'Umahiri wa Jumla',
        crossCuttingIssues: 'Masuala Mtambuka',
        prerequisiteKnowledge: 'Maarifa ya Awali',
        lessonIntroduction: 'Utangulizi wa Somo',
        materials: 'Vifaa',
        assessment: 'Tathmini',
        lessonConclusion: 'Hitimisho la Somo',
        assessmentSummary: 'Muhtasari wa Tathmini',
        teacherReflection: 'Tafakari ya Mwalimu',
        challengesEncountered: 'Changamoto Zilizojitokeza',
        remedialActivities: 'Shughuli za Msaada',
        extensionActivities: 'Shughuli za Nyongeza',
        nextLessonPreparation: 'Maandalizi ya Somo Lijalo'
      };
    case 'bi':
      return {
        docTitle: "LESSON PLAN / IMBATA Y'ISOMO",
        school: 'School / Ishuri:',
        teacherName: "Teacher's Name / Izina rya Mwarimu:",
        term: 'Term / Igihembwe',
        date: 'Date / Itariki',
        subject: 'Subject / Isomo',
        classGrade: 'Class / Umwaka',
        unitNo: 'Unit / Umutwe',
        lessonNo: 'Lesson / Isomo',
        duration: 'Duration / Igihe',
        classSize: 'Learners / Abanyeshuri',
        boys: '♂',
        girls: '♀',
        specialNeeds: "Special Educational Needs / Abanyeshuri bafite ibyifuzo byihariye",
        unitTopic: "Unit Title / Umutwe w'inyigisho",
        keyUnitCompetence: "Key Unit Competence / Ubushobozi bw'ingenzi",
        lessonTitle: "Title of the Lesson / Umutwe w'isomo",
        learningObjectives: "Instructional Objectives / Intego z'isomo",
        lessonLocation: "Plan of this Class (Location) / Aho isomo ribera",
        teachingMaterials: "Learning Materials / Ibikoresho by'isomo",
        references: 'References / Ibitabo byifashishijwe',
        timing: 'Timing for each stage / Igihe kuri buri cyiciro',
        activitiesGroup: "Description of Teaching and Learning Activities / Ibikorwa byo Kwigisha no Kwiga",
        teacherActivities: "Teacher's Activity / Ibikorwa by'umwarimu",
        learnerActivities: "Learners' Activity / Ibikorwa by'abanyeshuri",
        competences: "Generic Competences and Cross-Cutting Issues + Short Explanations / Ubushobozi Rusange n'Insanganyamatsiko",
        selfEvaluation: "Teacher's Self-Evaluation / Isuzuma mwarimu yikora",
        country: 'Country / Igihugu',
        province: 'Province / Intara',
        district: 'District / Akarere',
        academicYear: 'Academic Year / Umwaka',
        teacherQualification: 'Qualification / Impamyabumenyi',
        knowledgeAndSkills: 'Knowledge & Skills / Ubumenyi',
        attitudesAndValues: 'Attitudes & Values / Indangagaciro',
        genericCompetences: 'Generic Competences / Ubushobozi Rusange',
        crossCuttingIssues: 'Cross-Cutting Issues / Insanganyamatsiko',
        prerequisiteKnowledge: 'Prerequisite Knowledge / Ubumenyi Bubanziriza',
        lessonIntroduction: 'Lesson Introduction / Intangiriro',
        materials: 'Materials / Ibikoresho',
        assessment: 'Assessment / Isuzuma',
        lessonConclusion: 'Lesson Conclusion / Umusuzo',
        assessmentSummary: 'Assessment Summary / Incamake',
        teacherReflection: 'Teacher Reflection / Imitekerereze',
        challengesEncountered: 'Challenges / Imbogamizi',
        remedialActivities: 'Remedial Activities / Ubufasha',
        extensionActivities: 'Extension Activities / Inyongera',
        nextLessonPreparation: 'Next Lesson / Isomo Rikurikira'
      };
    case 'en':
    default:
      return {
        docTitle: 'LESSON PLAN',
        school: 'School:',
        teacherName: "Teacher's Name:",
        term: 'Term',
        date: 'Date',
        subject: 'Subject',
        classGrade: 'Class',
        unitNo: 'Unit Number',
        lessonNo: 'Lesson Number',
        duration: 'Duration',
        classSize: 'Class Size',
        boys: '♂',
        girls: '♀',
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
        selfEvaluation: "Teacher's Self-Evaluation",
        country: 'Country',
        province: 'Province',
        district: 'District',
        academicYear: 'Academic Year',
        teacherQualification: 'Qualification',
        knowledgeAndSkills: 'Knowledge and Skills',
        attitudesAndValues: 'Attitudes and Values',
        genericCompetences: 'Generic Competences',
        crossCuttingIssues: 'Cross-Cutting Issues',
        prerequisiteKnowledge: 'Prerequisite Knowledge',
        lessonIntroduction: 'Lesson Introduction',
        materials: 'Materials',
        assessment: 'Assessment',
        lessonConclusion: 'Lesson Conclusion',
        assessmentSummary: 'Assessment Summary',
        teacherReflection: 'Teacher Reflection',
        challengesEncountered: 'Challenges Encountered',
        remedialActivities: 'Remedial Activities',
        extensionActivities: 'Extension Activities',
        nextLessonPreparation: 'Next Lesson Preparation'
      };
  }
};

export const getLessonPlanExtraMetadata = (
  plan: LessonPlan,
  langMode: ExportLangMode,
  template?: LessonPlanTemplateConfig | null
): Array<{ label: string; value: string }> => {
  const labels = getLessonPlanLabels(langMode);
  const resolved = template
    ? resolveAllTemplateLabels(template, langMode, labels)
    : null;
  const isDeleted = (key: 'country' | 'province' | 'district' | 'academicYear' | 'teacherQualification') =>
    Boolean(template?.deletedLabels?.[key] || (template?.labels && !(key in template.labels)));
  const candidates: Array<{ label: string; value?: string }> = [
    ...(isDeleted('country') ? [] : [{ label: resolved ? resolved.country : labels.country, value: plan.country }]),
    ...(isDeleted('province') ? [] : [{ label: resolved ? resolved.province : labels.province, value: plan.province }]),
    ...(isDeleted('district') ? [] : [{ label: resolved ? resolved.district : labels.district, value: plan.district }]),
    ...(isDeleted('academicYear') ? [] : [{ label: resolved ? resolved.academicYear : labels.academicYear, value: plan.academicYear }]),
    ...(isDeleted('teacherQualification') ? [] : [{ label: resolved ? resolved.teacherQualification : labels.teacherQualification, value: plan.teacherQualification }])
  ];
  return candidates
    .map((c) => ({ label: c.label, value: (c.value || '').trim() }))
    .filter((c) => c.label.trim().length > 0 && c.value.length > 0);
};

export const getLessonPlanExtraContextRows = (
  plan: LessonPlan,
  langMode: ExportLangMode
): Array<{ label: string; value: string }> => {
  const labels = getLessonPlanLabels(langMode);
  const candidates: Array<{ label: string; value?: string }> = [
    { label: labels.knowledgeAndSkills, value: plan.knowledgeAndSkills },
    { label: labels.attitudesAndValues, value: plan.attitudesAndValues },
    { label: labels.genericCompetences, value: plan.genericCompetences },
    { label: labels.crossCuttingIssues, value: plan.crossCuttingIssues },
    { label: labels.prerequisiteKnowledge, value: plan.prerequisiteKnowledge },
    { label: labels.lessonIntroduction, value: plan.lessonIntroduction }
  ];
  return candidates
    .map((c) => ({ label: c.label, value: (c.value || '').trim() }))
    .filter((c) => c.value.length > 0);
};

export const getLessonPlanStageDetailsText = (
  stage: LessonPlan['stages'][number],
  langMode: ExportLangMode
): string => {
  const labels = getLessonPlanLabels(langMode);
  const parts: string[] = [];
  if (stage.competencesAndCrossCutting?.trim()) {
    parts.push(stage.competencesAndCrossCutting.trim());
  }
  if (stage.materials?.trim()) {
    parts.push(`${labels.materials}: ${stage.materials.trim()}`);
  }
  if (stage.assessment?.trim()) {
    parts.push(`${labels.assessment}: ${stage.assessment.trim()}`);
  }
  return parts.length > 0 ? parts.join('\n') : '—';
};

export const getLessonPlanEvaluationRows = (
  plan: LessonPlan,
  langMode: ExportLangMode
): Array<{ label: string; value: string }> => {
  const labels = getLessonPlanLabels(langMode);
  const primaryEval = (
    plan.teacherSelfEvaluation ||
    plan.teacherReflection ||
    plan.assessmentSummary ||
    ''
  ).trim();
  const rows: Array<{ label: string; value: string }> = [
    { label: labels.selfEvaluation, value: primaryEval || '—' }
  ];
  const extras: Array<{ label: string; value?: string }> = [
    { label: labels.lessonConclusion, value: plan.lessonConclusion },
    { label: labels.assessmentSummary, value: plan.assessmentSummary },
    { label: labels.teacherReflection, value: plan.teacherReflection },
    { label: labels.challengesEncountered, value: plan.challengesEncountered },
    { label: labels.remedialActivities, value: plan.remedialActivities },
    { label: labels.extensionActivities, value: plan.extensionActivities },
    { label: labels.nextLessonPreparation, value: plan.nextLessonPreparation }
  ];
  for (const extra of extras) {
    const val = (extra.value || '').trim();
    if (val && val !== primaryEval) {
      rows.push({ label: extra.label, value: val });
    }
  }
  return rows;
};

const TABLE_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: '000000'
};

const CELL_PADDING = {
  top: 48,
  bottom: 48,
  left: 68,
  right: 68
};

const HEADER_SHADING = {
  fill: 'F1F5F9',
  type: ShadingType.CLEAR
};

type AlignmentValue = (typeof AlignmentType)[keyof typeof AlignmentType];

const makeCell = (options: {
  text?: string | string[];
  widthDxa: number;
  bold?: boolean;
  align?: AlignmentValue;
  isHeader?: boolean;
  colSpan?: number;
  rowSpan?: number;
  fontSize?: number;
}): TableCell => {
  const {
    text = '',
    widthDxa,
    bold = false,
    align = AlignmentType.LEFT,
    isHeader = false,
    colSpan,
    rowSpan,
    fontSize = 15
  } = options;

  const textLines = Array.isArray(text) ? text : String(text).split('\n');
  const paragraphs = textLines.map(
    (line) =>
      new Paragraph({
        alignment: align,
        spacing: { before: 0, after: 8, line: 195 },
        children: [
          new TextRun({
            text: line,
            font: 'Times New Roman',
            size: fontSize,
            bold: bold || isHeader,
            color: '000000'
          })
        ]
      })
  );

  return new TableCell({
    width: { size: widthDxa, type: WidthType.DXA },
    columnSpan: colSpan,
    rowSpan: rowSpan,
    shading: isHeader ? HEADER_SHADING : undefined,
    verticalAlign: VerticalAlign.TOP,
    margins: CELL_PADDING,
    borders: {
      top: TABLE_BORDER,
      bottom: TABLE_BORDER,
      left: TABLE_BORDER,
      right: TABLE_BORDER
    },
    children: paragraphs.length > 0 ? paragraphs : [new Paragraph({})]
  });
};

const makeAutoCbcMergedCell = (
  widthDxa: number,
  autoCbc: FormattedCbcSection,
  fontSize = 14
): TableCell => {
  const children: Paragraph[] = [];

  children.push(
    new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { before: 0, after: 40, line: 215 },
      children: [
        new TextRun({
          text: autoCbc.genericHeading,
          font: 'Times New Roman',
          size: fontSize,
          bold: true,
          color: '000000'
        })
      ]
    })
  );

  for (const entry of autoCbc.genericEntries) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { before: 0, after: 35, line: 210 },
        children: [
          new TextRun({
            text: `• ${entry.title}: `,
            font: 'Times New Roman',
            size: fontSize,
            bold: true,
            color: '000000'
          }),
          new TextRun({
            text: entry.explanation,
            font: 'Times New Roman',
            size: fontSize,
            color: '000000'
          })
        ]
      })
    );
  }

  children.push(
    new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { before: 70, after: 40, line: 215 },
      children: [
        new TextRun({
          text: autoCbc.crossCuttingHeading,
          font: 'Times New Roman',
          size: fontSize,
          bold: true,
          color: '000000'
        })
      ]
    })
  );

  for (const entry of autoCbc.crossCuttingEntries) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { before: 0, after: 35, line: 210 },
        children: [
          new TextRun({
            text: `• ${entry.title}: `,
            font: 'Times New Roman',
            size: fontSize,
            bold: true,
            color: '000000'
          }),
          new TextRun({
            text: entry.explanation,
            font: 'Times New Roman',
            size: fontSize,
            color: '000000'
          })
        ]
      })
    );
  }

  return new TableCell({
    width: { size: widthDxa, type: WidthType.DXA },
    verticalMerge: VerticalMergeType.RESTART,
    verticalAlign: VerticalAlign.TOP,
    margins: CELL_PADDING,
    borders: {
      top: TABLE_BORDER,
      bottom: TABLE_BORDER,
      left: TABLE_BORDER,
      right: TABLE_BORDER
    },
    children
  });
};

const toDocxBorderStyle = (style?: TemplateBorderSide['style']) => {
  switch (style) {
    case 'dashed':
      return BorderStyle.DASHED;
    case 'dotted':
      return BorderStyle.DOTTED;
    case 'double':
      return BorderStyle.DOUBLE;
    case 'none':
      return BorderStyle.NONE;
    case 'solid':
    default:
      return BorderStyle.SINGLE;
  }
};

const toDocxHex = (hex: string | undefined, fallback = '000000'): string => {
  if (!hex) return fallback;
  const clean = hex.replace('#', '').trim().toUpperCase();
  return /^[0-9A-F]{6}$/.test(clean) ? clean : fallback;
};

const toDocxAlign = (align?: TemplateCellStyle['textAlign']): AlignmentValue => {
  switch (align) {
    case 'center':
      return AlignmentType.CENTER;
    case 'right':
      return AlignmentType.RIGHT;
    case 'justify':
      return AlignmentType.JUSTIFIED;
    case 'left':
    default:
      return AlignmentType.LEFT;
  }
};

const toDocxVAlign = (align?: TemplateCellStyle['verticalAlign']) => {
  switch (align) {
    case 'middle':
      return VerticalAlign.CENTER;
    case 'bottom':
      return VerticalAlign.BOTTOM;
    case 'top':
    default:
      return VerticalAlign.TOP;
  }
};

const makeSideBorder = (
  side: TemplateBorderSide | undefined,
  page: LessonPlanTemplateConfig['page']
) => {
  const effective: TemplateBorderSide = side ?? {
    visible: page.borderStyle !== 'none' && page.borderWidthPx > 0,
    widthPx: page.borderWidthPx,
    style: page.borderStyle,
    color: page.borderColor
  };
  if (!effective.visible || effective.style === 'none' || effective.widthPx <= 0) {
    return { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  }
  return {
    style: toDocxBorderStyle(effective.style),
    size: Math.max(2, Math.min(36, Math.round(effective.widthPx * 4))),
    color: toDocxHex(effective.color, '000000')
  };
};

const buildDocxMargins = (style: TemplateCellStyle | undefined) => ({
  top: style?.paddingTopPx !== undefined ? Math.round(style.paddingTopPx * 15) : CELL_PADDING.top,
  bottom: style?.paddingBottomPx !== undefined ? Math.round(style.paddingBottomPx * 15) : CELL_PADDING.bottom,
  left: style?.paddingLeftPx !== undefined ? Math.round(style.paddingLeftPx * 15) : CELL_PADDING.left,
  right: style?.paddingRightPx !== undefined ? Math.round(style.paddingRightPx * 15) : CELL_PADDING.right
});

const buildDocxShading = (bg?: string) => {
  if (!bg) return undefined;
  const clean = toDocxHex(bg, '');
  if (!clean || clean === 'FFFFFF') return undefined;
  return { fill: clean, type: ShadingType.CLEAR };
};

const buildDocxCbcParagraphs = (
  autoCbc: FormattedCbcSection,
  style: TemplateCellStyle | undefined,
  page: LessonPlanTemplateConfig['page']
): Paragraph[] => {
  const fontName = resolveDocxFontName(style?.fontFamily || page.fontFamily);
  const sizeHalfPt = Math.max(13, Math.round((style?.fontSizePt ?? Math.max(7.2, page.baseFontSizePt - 0.3)) * 2));
  const colorHex = toDocxHex(style?.color, '000000');
  const align = toDocxAlign(style?.textAlign);
  const lineSpacing = Math.round((style?.lineHeight ?? 1.18) * 198);
  const paraAfter = style?.paragraphSpacingPx !== undefined ? Math.round(style.paragraphSpacingPx * 12) : 16;
  const children: Paragraph[] = [];

  if (autoCbc.genericHeading) {
    children.push(
      new Paragraph({
        alignment: align,
        spacing: { before: 0, after: Math.max(22, paraAfter), line: lineSpacing },
        children: [
          new TextRun({
            text: autoCbc.genericHeading,
            font: fontName,
            size: sizeHalfPt,
            bold: true,
            italics: Boolean(style?.italic),
            underline: style?.underline ? {} : undefined,
            color: colorHex
          })
        ]
      })
    );
  }

  for (const entry of autoCbc.genericEntries) {
    children.push(
      new Paragraph({
        alignment: align,
        spacing: { before: 0, after: paraAfter, line: lineSpacing },
        children: [
          new TextRun({
            text: `• ${entry.title}: `,
            font: fontName,
            size: sizeHalfPt,
            bold: true,
            italics: Boolean(style?.italic),
            color: colorHex
          }),
          new TextRun({
            text: entry.explanation,
            font: fontName,
            size: sizeHalfPt,
            bold: Boolean(style?.bold),
            italics: Boolean(style?.italic),
            color: colorHex
          })
        ]
      })
    );
  }

  if (autoCbc.crossCuttingHeading) {
    children.push(
      new Paragraph({
        alignment: align,
        spacing: { before: 52, after: Math.max(22, paraAfter), line: lineSpacing },
        children: [
          new TextRun({
            text: autoCbc.crossCuttingHeading,
            font: fontName,
            size: sizeHalfPt,
            bold: true,
            italics: Boolean(style?.italic),
            underline: style?.underline ? {} : undefined,
            color: colorHex
          })
        ]
      })
    );
  }

  for (const entry of autoCbc.crossCuttingEntries) {
    children.push(
      new Paragraph({
        alignment: align,
        spacing: { before: 0, after: paraAfter, line: lineSpacing },
        children: [
          new TextRun({
            text: `• ${entry.title}: `,
            font: fontName,
            size: sizeHalfPt,
            bold: true,
            italics: Boolean(style?.italic),
            color: colorHex
          }),
          new TextRun({
            text: entry.explanation,
            font: fontName,
            size: sizeHalfPt,
            bold: Boolean(style?.bold),
            italics: Boolean(style?.italic),
            color: colorHex
          })
        ]
      })
    );
  }

  return children;
};

const makeMergedContinueCell = (
  widthDxa: number,
  style: TemplateCellStyle | undefined,
  page: LessonPlanTemplateConfig['page']
): TableCell =>
  new TableCell({
    width: { size: widthDxa, type: WidthType.DXA },
    verticalMerge: VerticalMergeType.CONTINUE,
    verticalAlign: toDocxVAlign(style?.verticalAlign),
    margins: buildDocxMargins(style),
    borders: {
      top: makeSideBorder(style?.borders?.top, page),
      bottom: makeSideBorder(style?.borders?.bottom, page),
      left: makeSideBorder(style?.borders?.left, page),
      right: makeSideBorder(style?.borders?.right, page)
    },
    children: [new Paragraph({ spacing: { before: 0, after: 0 } })]
  });

export interface ExportWordOptions {
  copies?: number;
  copyHeaderTemplate?: string;
  onProgress?: (current: number, total: number) => void;
  cbcLibrary?: CbcCompetencesLibrary | null;
  template?: LessonPlanTemplateConfig | null;
}

/**
 * Builds a complete Word (.docx) binary containing `copies` (1..1000) independently editable
 * lesson plans inside ONE document, each starting on a fresh page.
 */
export const buildLessonPlanWordBytes = async (
  plan: LessonPlan,
  teacherName: string,
  schoolName: string,
  langMode: ExportLangMode,
  options: ExportWordOptions = {}
): Promise<Uint8Array> => {
  const requestedCopies = options.copies ?? 1;
  const check = validateLessonCopyCount(requestedCopies);
  if (!check.valid) {
    throw new Error(`Number of copies must be a whole number between ${MIN_LESSON_COPIES} and ${MAX_LESSON_COPIES}.`);
  }
  const copies = check.value;
  const ui = getLessonPlanUiStrings(langMode);
  const copyTemplate = options.copyHeaderTemplate || ui.copyHeaderLabel;

  const activeTemplate = options.template || getCachedTemplateSync() || createDefaultLessonPlanTemplate('system');
  const doc = buildSingleWordDocument(plan, teacherName, schoolName, langMode, options.cbcLibrary, activeTemplate);
  const singleBlob = await Packer.toBlob(doc);
  const singleBytes = new Uint8Array(await singleBlob.arrayBuffer());

  if (copies === 1) {
    options.onProgress?.(1, 1);
    return singleBytes;
  }

  const archive = unzipSync(singleBytes);
  const docXmlBytes = archive['word/document.xml'];
  if (!docXmlBytes) {
    throw new Error('Could not read Word document body while assembling multiple copies.');
  }

  const xml = strFromU8(docXmlBytes);
  const bodyOpenIdx = xml.indexOf('<w:body>');
  const sectPrIdx = xml.lastIndexOf('<w:sectPr');
  if (bodyOpenIdx === -1 || sectPrIdx === -1 || sectPrIdx <= bodyOpenIdx) {
    throw new Error('Unexpected Word XML structure while assembling multiple copies.');
  }

  const prefix = xml.slice(0, bodyOpenIdx + '<w:body>'.length);
  const singleBodyXml = xml.slice(bodyOpenIdx + '<w:body>'.length, sectPrIdx);
  const suffix = xml.slice(sectPrIdx);

  const parts: string[] = [prefix];
  for (let i = 1; i <= copies; i++) {
    if (i > 1) {
      parts.push(DOCX_PAGE_BREAK_XML);
    }
    const label = copyTemplate
      .replace('{current}', String(i))
      .replace('{total}', String(copies));
    parts.push(makeDocxCopyBannerXml(label));
    parts.push(singleBodyXml);

    if (i % 50 === 0 || i === copies) {
      options.onProgress?.(i, copies);
      if (copies >= 50 && i < copies) {
        await yieldToBrowser();
      }
    }
  }
  parts.push(suffix);

  archive['word/document.xml'] = strToU8(parts.join(''));
  return zipSync(archive, { level: copies >= 100 ? 1 : 6 });
};

const buildSingleWordDocument = (
  rawPlan: LessonPlan,
  teacherName: string,
  schoolName: string,
  langMode: ExportLangMode,
  cbcLibrary?: CbcCompetencesLibrary | null,
  templateInput?: LessonPlanTemplateConfig | null
): Document => {
  const plan = normalizeLessonPlanStages(rawPlan);
  const template = templateInput || getCachedTemplateSync() || createDefaultLessonPlanTemplate('system');
  const page = template.page;
  const baseLabels = getLessonPlanLabels(langMode);
  const labels = resolveAllTemplateLabels(template, langMode, baseLabels);
  const isLandscape = page.defaultOrientation === 'landscape';
  const PAGE_W = isLandscape ? 16838 : 11906;
  const PAGE_H = isLandscape ? 11906 : 16838;
  const MARGIN_X = 340;
  const MARGIN_Y = 240;
  const MAX_CONTENT_W = PAGE_W - MARGIN_X * 2;
  const TOTAL_WIDTH = Math.round(MAX_CONTENT_W * ((page.tableWidthPct || 100) / 100));

  const schoolDisplay = (schoolName || plan.schoolName || 'GS GITUMBA').trim();
  const teacherDisplay = (teacherName || plan.teacherName || '—').trim();
  const extraMetaPairs = getLessonPlanExtraMetadata(plan, langMode, template);
  const extraContextRows = getLessonPlanExtraContextRows(plan, langMode);
  const evaluationRows = getLessonPlanEvaluationRows(plan, langMode);

  const buildDocxTableFromTemplate = (tableId: TemplateTableId): Table => {
    const tableDef = template.tables[tableId];
    const colWidths = tableDef.columns.map((col, idx) => {
      if (idx === tableDef.columns.length - 1) {
        const used = tableDef.columns
          .slice(0, idx)
          .reduce((sum, c) => sum + Math.round((c.widthPct / 100) * TOTAL_WIDTH), 0);
        return Math.max(400, TOTAL_WIDTH - used);
      }
      return Math.max(400, Math.round((col.widthPct / 100) * TOTAL_WIDTH));
    });

    const rows: TableRow[] = tableDef.rows.map((row) => {
      const cells: TableCell[] = [];
      tableDef.columns.forEach((col, cIdx) => {
        const cell = row.cells[col.id];
        if (!cell) return;

        // If hidden by horizontal span, skip emission (Word expects no extra tc).
        // If hidden by vertical span, emit w:vMerge continue cell!
        if (cell.hiddenByMerge) {
          const masterRow = tableDef.rows.find((r) => r.id === cell.hiddenByMerge!.masterRowId);
          const masterCell = masterRow?.cells[cell.hiddenByMerge.masterColId];
          if (masterCell && cell.hiddenByMerge.masterColId === col.id && (masterCell.rowSpan || 1) > 1) {
            cells.push(makeMergedContinueCell(colWidths[cIdx], masterCell.style, page));
          }
          return;
        }

        const spanW = colWidths
          .slice(cIdx, Math.min(colWidths.length, cIdx + (cell.colSpan || 1)))
          .reduce((a, b) => a + b, 0);

        const content = resolveTemplateCellContent(cell, rawPlan, langMode, labels, template, cbcLibrary);
        const labelOverrideKey = cell.binding?.startsWith('label:')
          ? (cell.binding.slice('label:'.length) as keyof NonNullable<LessonPlanTemplateConfig['labelStyles']>)
          : undefined;
        const effectiveStyle: TemplateCellStyle | undefined =
          labelOverrideKey && template.labelStyles?.[labelOverrideKey]
            ? { ...(cell.style || {}), ...template.labelStyles[labelOverrideKey] }
            : cell.style;
        const fontName = resolveDocxFontName(effectiveStyle?.fontFamily || page.fontFamily);
        const sizeHalfPt = Math.max(13, Math.round((effectiveStyle?.fontSizePt ?? page.baseFontSizePt) * 2));
        const colorHex = toDocxHex(effectiveStyle?.color, '000000');
        const align = toDocxAlign(effectiveStyle?.textAlign);
        const lineSpacing = Math.round((effectiveStyle?.lineHeight ?? 1.18) * 198);
        const paraAfter = effectiveStyle?.paragraphSpacingPx !== undefined ? Math.round(effectiveStyle.paragraphSpacingPx * 12) : 14;
        const indentLeft = effectiveStyle?.indentPx ? { left: Math.round(effectiveStyle.indentPx * 15) } : undefined;

        let paragraphs: Paragraph[];
        if (content.kind === 'cbc_block' && content.cbc) {
          paragraphs = buildDocxCbcParagraphs(content.cbc, effectiveStyle, page);
        } else if (content.kind === 'stage_timing') {
          paragraphs = [
            new Paragraph({
              alignment: align,
              indent: indentLeft,
              spacing: { before: 0, after: 15, line: lineSpacing },
              children: [
                new TextRun({
                  text: content.stageLabel || '',
                  font: fontName,
                  size: sizeHalfPt,
                  bold: true,
                  italics: Boolean(effectiveStyle?.italic),
                  underline: effectiveStyle?.underline ? {} : undefined,
                  color: colorHex
                })
              ]
            })
          ];
          if (content.stageDuration) {
            paragraphs.push(
              new Paragraph({
                alignment: align,
                indent: indentLeft,
                spacing: { before: 0, after: 0, line: lineSpacing },
                children: [
                  new TextRun({
                    text: `(${content.stageDuration})`,
                    font: fontName,
                    size: Math.max(10, sizeHalfPt - 2),
                    bold: false,
                    color: colorHex
                  })
                ]
              })
            );
          }
        } else if (content.kind === 'class_size') {
          const lines = [content.classSizeTotal || '—'];
          if (content.classSizeBreakdown) lines.push(content.classSizeBreakdown);
          paragraphs = lines.map(
            (line, li) =>
              new Paragraph({
                alignment: align,
                indent: indentLeft,
                spacing: { before: 0, after: li === 0 ? 10 : 0, line: lineSpacing },
                children: [
                  new TextRun({
                    text: line,
                    font: fontName,
                    size: li === 0 ? sizeHalfPt : Math.max(10, sizeHalfPt - 2),
                    bold: li === 0 && Boolean(effectiveStyle?.bold),
                    color: colorHex
                  })
                ]
              })
          );
        } else {
          const lines = String(content.text ?? '').split('\n');
          const isActivityCell =
            tableId === 'activities_table' &&
            row.kind !== 'header' &&
            /_(teacher|learner)$/.test(cell.binding || '');
          paragraphs = lines.map((line) => {
            const numberedMatch = isActivityCell ? line.match(/^(\d+[.)])\s+(.*)$/) : null;
            if (numberedMatch) {
              return new Paragraph({
                alignment: align,
                indent: { left: 205, hanging: 205 },
                spacing: { before: 0, after: Math.max(22, paraAfter), line: Math.round((effectiveStyle?.lineHeight ?? 1.18) * 200) },
                children: [
                  new TextRun({
                    text: line,
                    font: fontName,
                    size: sizeHalfPt,
                    bold: Boolean(effectiveStyle?.bold),
                    italics: Boolean(effectiveStyle?.italic),
                    underline: effectiveStyle?.underline ? {} : undefined,
                    color: colorHex
                  })
                ]
              });
            }
            return new Paragraph({
              alignment: align,
              indent: indentLeft,
              spacing: { before: 0, after: paraAfter, line: lineSpacing },
              children: [
                new TextRun({
                  text: line,
                  font: fontName,
                  size: sizeHalfPt,
                  bold: Boolean(effectiveStyle?.bold),
                  italics: Boolean(effectiveStyle?.italic),
                  underline: effectiveStyle?.underline ? {} : undefined,
                  color: colorHex
                })
              ]
            });
          });
          const resolvedActivitiesDesc = resolveTemplateActivityDescription(plan, template);
          if (
            tableId === 'activities_table' &&
            cell.binding === 'label:activitiesGroup' &&
            resolvedActivitiesDesc
          ) {
            const descLines = resolvedActivitiesDesc.split('\n');
            descLines.forEach((dLine) => {
              paragraphs.push(
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  spacing: { before: 8, after: 6, line: lineSpacing },
                  children: [
                    new TextRun({
                      text: dLine,
                      font: fontName,
                      size: Math.max(10, sizeHalfPt - 1),
                      bold: false,
                      color: colorHex
                    })
                  ]
                })
              );
            });
          }
        }

        // Only emit w:vMerge RESTART when rowSpan > 1;
        // In default per_stage / repeat_all mode, column 4 has rowSpan=1 so every stage row
        // gets its own independent bordered cell with complete horizontal borders across all 4 columns!
        cells.push(
          new TableCell({
            width: { size: spanW, type: WidthType.DXA },
            columnSpan: (cell.colSpan || 1) > 1 ? cell.colSpan : undefined,
            verticalMerge: (cell.rowSpan || 1) > 1 ? VerticalMergeType.RESTART : undefined,
            shading: buildDocxShading(effectiveStyle?.backgroundColor),
            verticalAlign: toDocxVAlign(effectiveStyle?.verticalAlign),
            margins: buildDocxMargins(effectiveStyle),
            borders: {
              top: makeSideBorder(effectiveStyle?.borders?.top, page),
              bottom: makeSideBorder(effectiveStyle?.borders?.bottom, page),
              left: makeSideBorder(effectiveStyle?.borders?.left, page),
              right: makeSideBorder(effectiveStyle?.borders?.right, page)
            },
            children: paragraphs.length > 0 ? paragraphs : [new Paragraph({})]
          })
        );
      });

      const fallbackMinHeightPx =
        tableId === 'evaluation_table' && row.id === 'eval_self'
          ? 62
          : 0;
      const effectiveRowHeightPx =
        tableId === 'evaluation_table' && row.id === 'eval_self'
          ? Math.max(fallbackMinHeightPx, Math.min(row.heightPx || 0, row.minHeightPx || 0) || 62)
          : tableId === 'activities_table'
            ? 0
            : Math.max(row.heightPx || 0, row.minHeightPx || 0);
      return new TableRow({
        tableHeader: row.kind === 'header',
        height: effectiveRowHeightPx > 0 ? { value: Math.round(effectiveRowHeightPx * 15), rule: HeightRule.ATLEAST } : undefined,
        children: cells
      });
    });

    // Append optional extra dynamic context/evaluation rows when populated
    const extras =
      tableId === 'context_table'
        ? extraContextRows
        : tableId === 'evaluation_table'
          ? evaluationRows.slice(1)
          : [];
    if (extras.length > 0 && tableDef.columns.length >= 2) {
      const labelW = colWidths[0];
      const valW = TOTAL_WIDTH - labelW;
      for (const extra of extras) {
        rows.push(
          new TableRow({
            children: [
              makeCell({ text: extra.label, widthDxa: labelW, isHeader: true }),
              makeCell({
                text: extra.value,
                widthDxa: valW,
                colSpan: tableDef.columns.length - 1 > 1 ? tableDef.columns.length - 1 : undefined
              })
            ]
          })
        );
      }
    }

    return new Table({
      width: { size: TOTAL_WIDTH, type: WidthType.DXA },
      borders: {
        top: makeSideBorder(undefined, page),
        bottom: makeSideBorder(undefined, page),
        left: makeSideBorder(undefined, page),
        right: makeSideBorder(undefined, page),
        insideHorizontal: makeSideBorder(undefined, page),
        insideVertical: makeSideBorder(undefined, page)
      },
      rows
    });
  };

  const spacer = (px: number) =>
    new Paragraph({
      spacing: {
        before: 0,
        after: 0,
        line: Math.max(20, Math.round(px * 15)),
        lineRule: LineRuleType.EXACT
      },
      children: [new TextRun({ text: '', size: 2 })]
    });

  const children: Array<Table | Paragraph> = [];
  for (const section of template.sections) {
    if (!section.visible) continue;
    const rawSpacingAfterPx = section.spacingBottomPx ?? page.sectionSpacingPx;
    const spacingAfterPx =
      section.id === 'activities_table'
        ? Math.min(Math.max(rawSpacingAfterPx, 5), 7)
        : section.id === 'evaluation_table'
          ? 0
          : Math.min(Math.max(rawSpacingAfterPx, 4), 5);

    if (section.id === 'header_bar') {
      const showSchool = !template.deletedLabels?.school && Boolean(labels.school);
      const showTeacher = !template.deletedLabels?.teacherName && Boolean(labels.teacherName);
      if (!showSchool && !showTeacher && extraMetaPairs.length === 0) continue;
      const hdrFont = resolveDocxFontName(section.style?.fontFamily || page.fontFamily);
      const hdrSize = Math.round((section.style?.fontSizePt ?? 8.5) * 2);
      const hdrColor = toDocxHex(section.style?.color, '000000');
      const half = Math.round(TOTAL_WIDTH / 2);
      if (showSchool || showTeacher) {
        const headerCells: TableCell[] = [];
        if (showSchool) {
          headerCells.push(
            new TableCell({
              width: { size: showTeacher ? half : TOTAL_WIDTH, type: WidthType.DXA },
              margins: { top: 40, bottom: 70, left: 40, right: 40 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({ text: `${labels.school} `, font: hdrFont, size: hdrSize, bold: section.style?.bold !== false, color: hdrColor }),
                    new TextRun({ text: schoolDisplay.toUpperCase(), font: hdrFont, size: hdrSize, bold: true, color: hdrColor })
                  ]
                })
              ]
            })
          );
        }
        if (showTeacher) {
          headerCells.push(
            new TableCell({
              width: { size: showSchool ? TOTAL_WIDTH - half : TOTAL_WIDTH, type: WidthType.DXA },
              margins: { top: 40, bottom: 70, left: 40, right: 40 },
              children: [
                new Paragraph({
                  alignment: showSchool ? AlignmentType.RIGHT : AlignmentType.LEFT,
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({ text: `${labels.teacherName} `, font: hdrFont, size: hdrSize, bold: section.style?.bold !== false, color: hdrColor }),
                    new TextRun({ text: teacherDisplay, font: hdrFont, size: hdrSize, bold: true, color: hdrColor })
                  ]
                })
              ]
            })
          );
        }
        children.push(
          new Table({
            width: { size: TOTAL_WIDTH, type: WidthType.DXA },
            borders: {
              top: { style: BorderStyle.NONE },
              bottom: { style: BorderStyle.NONE },
              left: { style: BorderStyle.NONE },
              right: { style: BorderStyle.NONE },
              insideHorizontal: { style: BorderStyle.NONE },
              insideVertical: { style: BorderStyle.NONE }
            },
            rows: [new TableRow({ children: headerCells })]
          })
        );
      }
      if (extraMetaPairs.length > 0) {
        children.push(
          new Paragraph({
            spacing: { before: 30, after: 30 },
            children: [
              new TextRun({
                text: extraMetaPairs.map((m) => `${m.label}: ${m.value}`).join('   |   '),
                font: hdrFont,
                size: 14,
                color: '334155'
              })
            ]
          })
        );
      }
      if (spacingAfterPx > 0) children.push(spacer(spacingAfterPx));
    } else if (section.id === 'title') {
      if (template.deletedLabels?.docTitle || !('docTitle' in template.labels) || !labels.docTitle) continue;
      const ts = { ...(section.style || {}), ...(template.labelStyles?.docTitle || {}) };
      children.push(
        new Paragraph({
          alignment: toDocxAlign(ts.textAlign || 'center'),
          spacing: { before: 10, after: Math.max(40, Math.round(spacingAfterPx * 15)) },
          shading: buildDocxShading(ts.backgroundColor),
          children: [
            new TextRun({
              text: labels.docTitle,
              font: resolveDocxFontName(ts.fontFamily || page.fontFamily),
              size: Math.round((ts.fontSizePt ?? 12) * 2),
              bold: ts.bold !== false,
              italics: Boolean(ts.italic),
              underline: ts.underline ? {} : undefined,
              color: toDocxHex(ts.color, '000000')
            })
          ]
        })
      );
    } else if (section.isCustomBlock || section.id.startsWith('blk_')) {
      const text = resolveCustomBlockText(section, langMode);
      if (!text.trim()) continue;
      const bs = section.style || {};
      const lines = text.split('\n');
      for (const line of lines) {
        children.push(
          new Paragraph({
            alignment: toDocxAlign(bs.textAlign || 'left'),
            indent: bs.indentPx ? { left: Math.round(bs.indentPx * 15) } : undefined,
            shading: buildDocxShading(bs.backgroundColor),
            spacing: { before: 20, after: Math.max(20, Math.round(spacingAfterPx * 10)) },
            children: [
              new TextRun({
                text: line,
                font: resolveDocxFontName(bs.fontFamily || page.fontFamily),
                size: Math.max(11, Math.round((bs.fontSizePt ?? (section.blockKind === 'heading' ? 10.5 : 8.5)) * 2)),
                bold: Boolean(bs.bold),
                italics: Boolean(bs.italic),
                underline: bs.underline ? {} : undefined,
                color: toDocxHex(bs.color, '000000')
              })
            ]
          })
        );
      }
    } else {
      children.push(buildDocxTableFromTemplate(section.id as TemplateTableId));
      if (spacingAfterPx > 0) children.push(spacer(spacingAfterPx));
    }
  }

  if (page.showStandardNote && !template.deletedLabels?.standardNote && labels.standardNote) {
    children.push(
      new Paragraph({
        spacing: { before: 80, after: 0 },
        children: [
          new TextRun({
            text: labels.standardNote,
            font: resolveDocxFontName(page.fontFamily),
            size: Math.max(13, Math.round((page.baseFontSizePt - 0.5) * 2)),
            italics: true,
            color: '334155'
          })
        ]
      })
    );
  }

  void makeAutoCbcMergedCell;

  return new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              orientation: isLandscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
              width: PAGE_W,
              height: PAGE_H
            },
            margin: {
              top: MARGIN_Y,
              bottom: MARGIN_Y,
              left: MARGIN_X,
              right: MARGIN_X
            }
          }
        },
        children
      }
    ]
  });
};

export const exportLessonPlanToWord = async (
  plan: LessonPlan,
  teacherName: string,
  schoolName: string,
  langMode: ExportLangMode,
  fileName: string,
  options: ExportWordOptions = {}
): Promise<void> => {
  const bytes = await buildLessonPlanWordBytes(plan, teacherName, schoolName, langMode, options);
  const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${fileName}.docx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

export interface ExportPdfOptions {
  copies?: number;
  copyHeaderTemplate?: string;
  onProgress?: (current: number, total: number) => void;
}

/**
 * Exports the rendered lesson plan element directly into a high-quality multi-copy A4 PDF.
 * Captures once via html2canvas and stamps cached XObject slices via shared jsPDF aliases.
 */
export const exportLessonPlanToPdf = async (
  element: HTMLElement,
  fileName: string,
  orientation: 'landscape' | 'portrait' = 'portrait',
  options: ExportPdfOptions = {}
): Promise<jsPDF> => {
  const check = validateLessonCopyCount(options.copies ?? 1);
  if (!check.valid) {
    throw new Error(`Number of copies must be a whole number between ${MIN_LESSON_COPIES} and ${MAX_LESSON_COPIES}.`);
  }
  const copies = check.value;
  const copyTemplate = options.copyHeaderTemplate || 'Copy {current} of {total}';

  const scale = copies >= 100 ? 1.7 : copies >= 25 ? 1.9 : 2.2;
  const jpegQuality = copies >= 200 ? 0.8 : copies >= 50 ? 0.86 : 0.96;

  const canvas = await html2canvas(element, {
    scale,
    useCORS: true,
    logging: false,
    backgroundColor: '#ffffff'
  });

  const pdfPageWidth = orientation === 'landscape' ? 297 : 210;
  const pdfPageHeight = orientation === 'landscape' ? 210 : 297;
  const marginMm = 4;
  const topHeaderReserveMm = copies > 1 ? 3.5 : 0;
  const printableWidth = pdfPageWidth - marginMm * 2;
  const printableHeight = pdfPageHeight - marginMm * 2 - topHeaderReserveMm;

  // Smart single-page A4 auto-fit:
  // If natural height overflows moderately (<= 1.45x printable height), scale proportionally
  // onto ONE legible A4 page without truncating or dropping a single word or row.
  // If genuinely very long (> 1.45x), paginate cleanly so text stays readable.
  const naturalHeightMm = (canvas.height / canvas.width) * printableWidth;
  const fitSinglePage = naturalHeightMm <= printableHeight * 1.45;
  const renderWidthMm =
    fitSinglePage && naturalHeightMm > printableHeight
      ? printableWidth * (printableHeight / naturalHeightMm)
      : printableWidth;
  const renderOffsetX = marginMm + (printableWidth - renderWidthMm) / 2;

  const pageSlices: Array<{ imgData: string; heightMm: number; widthMm: number; offsetX: number; alias: string }> = [];

  if (fitSinglePage) {
    const fittedHeightMm = Math.min(printableHeight, (canvas.height / canvas.width) * renderWidthMm);
    pageSlices.push({
      imgData: canvas.toDataURL('image/jpeg', jpegQuality),
      heightMm: fittedHeightMm,
      widthMm: renderWidthMm,
      offsetX: renderOffsetX,
      alias: 'lp_slice_0'
    });
  } else {
    const pxPerMm = canvas.width / printableWidth;
    const sliceHeightPx = Math.max(1, Math.floor(printableHeight * pxPerMm));
    for (let yPx = 0, sliceIdx = 0; yPx < canvas.height; yPx += sliceHeightPx, sliceIdx++) {
      const chunkH = Math.min(sliceHeightPx, canvas.height - yPx);
      const sliceCanvas = document.createElement('canvas');
      sliceCanvas.width = canvas.width;
      sliceCanvas.height = chunkH;
      const ctx = sliceCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
        ctx.drawImage(canvas, 0, yPx, canvas.width, chunkH, 0, 0, canvas.width, chunkH);
      }
      pageSlices.push({
        imgData: sliceCanvas.toDataURL('image/jpeg', jpegQuality),
        heightMm: chunkH / pxPerMm,
        widthMm: printableWidth,
        offsetX: marginMm,
        alias: `lp_slice_${sliceIdx}`
      });
    }
  }

  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4'
  });

  for (let copy = 1; copy <= copies; copy++) {
    for (let p = 0; p < pageSlices.length; p++) {
      if (copy > 1 || p > 0) {
        pdf.addPage('a4', orientation);
      }

      if (copies > 1) {
        const copyLabel = copyTemplate
          .replace('{current}', String(copy))
          .replace('{total}', String(copies));
        pdf.setFont('times', 'bold');
        pdf.setFontSize(7);
        pdf.setTextColor(15, 118, 110);
        pdf.text(copyLabel, marginMm, marginMm + 1.8);
      }

      const slice = pageSlices[p];
      pdf.addImage(
        slice.imgData,
        'JPEG',
        slice.offsetX,
        marginMm + topHeaderReserveMm,
        slice.widthMm,
        slice.heightMm,
        slice.alias,
        'FAST'
      );
    }

    if (copy % 25 === 0 || copy === copies) {
      options.onProgress?.(copy, copies);
      if (copies >= 25 && copy < copies) {
        await yieldToBrowser();
      }
    }
  }

  pdf.save(`${fileName}.pdf`);
  return pdf;
};

export interface BuildMultiCopyPrintHtmlOptions {
  elementHtml: string;
  title: string;
  orientation: 'landscape' | 'portrait';
  htmlLang: string;
  copies: number;
  copyHeaderTemplate: string;
  onProgress?: (current: number, total: number) => void;
}

/**
 * Generates an isolated standalone HTML print document containing `copies` (1..1000) complete
 * lesson plans, each separated onto its own page.
 */
export const buildMultiCopyPrintHtml = async (
  opts: BuildMultiCopyPrintHtmlOptions
): Promise<string> => {
  const check = validateLessonCopyCount(opts.copies);
  if (!check.valid) {
    throw new Error(`Number of copies must be a whole number between ${MIN_LESSON_COPIES} and ${MAX_LESSON_COPIES}.`);
  }
  const copies = check.value;

  const chunks: string[] = [];
  for (let i = 1; i <= copies; i++) {
    const breakClass = i > 1 ? ' copy-page-break' : '';
    const banner =
      copies > 1
        ? `<div class="copy-banner">${escapeHtml(
            opts.copyHeaderTemplate
              .replace('{current}', String(i))
              .replace('{total}', String(copies))
          )}</div>`
        : '';
    chunks.push(`<section class="lesson-copy-block${breakClass}" data-copy-index="${i}">${banner}${opts.elementHtml}</section>`);

    if (copies >= 100 && i % 50 === 0 && i < copies) {
      opts.onProgress?.(i, copies);
      await yieldToBrowser();
    }
  }
  opts.onProgress?.(copies, copies);

  return `<!DOCTYPE html>
<html lang="${escapeHtml(opts.htmlLang)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(opts.title)}</title>
  <style>
    @page {
      size: A4 ${opts.orientation};
      margin: 4mm 6mm 4mm 6mm;
    }
    *, *::before, *::after {
      box-sizing: border-box !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      color: #000000 !important;
      font-family: 'Times New Roman', Times, Georgia, serif !important;
      font-size: 7.5pt !important;
      line-height: 1.18 !important;
      width: 100% !important;
    }
    .lesson-copy-block {
      width: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
    }
    .copy-page-break {
      page-break-before: always !important;
      break-before: page !important;
    }
    .copy-banner {
      font-family: 'Times New Roman', Times, Georgia, serif !important;
      font-size: 7.5pt !important;
      font-weight: bold !important;
      color: #0f766e !important;
      border-bottom: 0.75pt solid #94a3b8 !important;
      padding-bottom: 1px !important;
      margin-bottom: 2px !important;
    }
    .rwanda-cbc-document {
      width: 100% !important;
      max-width: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      color: #000000 !important;
      box-sizing: border-box !important;
    }
    .lp-doc-heading {
      text-align: center;
      font-size: 11pt;
      font-weight: bold;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      color: #000000;
      margin: 1px 0 3px 0;
    }
    table {
      border-collapse: collapse !important;
      table-layout: fixed !important;
      page-break-inside: auto !important;
      margin-bottom: 0 !important;
    }
    [data-testid^="lp-section-"] {
      margin-bottom: 1.35mm !important;
    }
    [data-testid="lp-section-activities_table"] {
      margin-bottom: 1.85mm !important;
    }
    [data-testid="lp-section-evaluation_table"] {
      margin-top: 0 !important;
      margin-bottom: 0 !important;
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
    [data-testid="lp-section-evaluation_table"] tbody tr:first-child td {
      height: 16.4mm !important;
      vertical-align: top !important;
    }
    th, td {
      box-sizing: border-box !important;
      word-break: break-word !important;
      overflow-wrap: break-word !important;
    }
    table:not(.lp-template-table) th,
    table:not(.lp-template-table) td {
      border: 1px solid #000000;
      padding: 3.2px 4.5px;
      font-size: 7.5pt;
      line-height: 1.18;
      white-space: pre-wrap;
      vertical-align: top;
      color: #000000;
    }
    th {
      font-weight: bold;
    }
    thead {
      display: table-header-group !important;
    }
    tfoot {
      display: table-footer-group !important;
    }
    tr {
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
    tr[data-stage-row="development"] {
      page-break-inside: auto !important;
      break-inside: auto !important;
    }
    .avoid-break {
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
  </style>
</head>
<body>
  ${chunks.join('\n')}
</body>
</html>`;
};
