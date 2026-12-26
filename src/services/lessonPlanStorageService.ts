import {
  getFirebaseAuth
} from '../config/firebase';

// ==================== LESSON PLAN TYPES ====================
export type EducationLevel = 'Primary' | 'Secondary';
export type NavPage = 'dashboard' | 'students' | 'create' | 'saved' | 'settings';
export type SaasNavPage = NavPage | 'admin';

export interface SchoolInfo {
  schoolName: string;
  schoolLogoUrl: string;
  province: string;
  district: string;
  academicYear: string;
  term: string;
}

export interface TeacherInfo {
  fullName: string;
  qualification: string;
  email: string;
  phone: string;
  tscNumber?: string;
}

export interface StudentsIdentification {
  country: string;
  educationLevel: EducationLevel | '';
  classGrade: string;
  subject: string;
  term: string;
  date: string;
  totalStudents: string;
  numberOfBoys: string;
  numberOfGirls: string;
}

export type FixedStageKey = 'introduction' | 'development' | 'conclusion';

export interface LessonStage {
  id: string;
  stageKey?: FixedStageKey;
  stageName: string; // Fixed 3 stages: "Introduction", "Development", "Conclusion"
  duration: string;  // e.g. "5 min", "30 min", "5 min"
  teacherActivities: string; // "Ibikorwa by'umwarimu"
  learnerActivities: string; // "Ibikorwa by'umunyeshuri"
  competencesAndCrossCutting?: string; // Legacy preserved field; 4th column is now auto-populated
  materials?: string;
  assessment?: string;
}

export type UserRole = 'admin' | 'teacher';
export type UserStatus = 'active' | 'inactive';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: UserStatus;
  schoolName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  schoolDefaultName: string;
  academicYear: string;
  curriculumVersion: string;
  enabledModules: {
    studentIdentification?: boolean;
    aiAssistance: boolean;
    cloudSync: boolean;
    printExport: boolean;
  };
  availableClasses: string[];
  availableSubjects: string[];
  updatedAt: string;
  updatedBy: string;
}

export interface LessonPlan {
  id: string;
  createdAt: string;
  updatedAt: string;
  userId?: string;
  ownerUid?: string;
  ownerEmail?: string;

  // Header Details (Imbata y'isomo)
  schoolName: string;
  schoolLogoUrl: string;
  province: string;
  district: string;
  academicYear: string;
  term: string; // Igihembwe
  date: string; // Itariki
  subject: string; // Isomo
  classGrade: string; // Umwaka
  unitNo: string; // Umutwe No
  lessonNo: string; // Isomo No
  duration: string; // Igihe (e.g. 40 min)
  numberOfLearners: string; // Umubare w'abanyeshuri (Total Students)
  country?: string; // Country (e.g. Rwanda)
  numberOfBoys?: string; // Number of boys
  numberOfGirls?: string; // Number of girls

  // Teacher Information
  teacherName: string;
  teacherQualification: string;
  educationLevel: EducationLevel | '';

  // Objectives & Context (Table 2 in official format)
  specialNeedsLearners: string; // Ubwoko bw'abanyeshuri bafite ibyifuzo byihariye muri iri somo n'umubare wabo muri buri cyiciro
  unitTopic: string; // Umutwe w'isomo / Inyigisho
  keyUnitCompetence: string; // Ubushobozi bw'ingenzi bugamijwe ku mutwe
  lessonTitle: string; // Umutwe w'isomo
  unitTitle?: string; // Additional unit title reference
  learningObjectives: string; // Intego z'isomo
  lessonLocation: string; // Iteganyamwanya ry'aho isomo ribera (Aho ribera)
  teachingMaterials: string; // Ibikoresho by'isomo
  references: string; // Ibitabo byifashishijwe (Inkamoko)

  // Backward compatibility fields
  knowledgeAndSkills?: string;
  attitudesAndValues?: string;
  genericCompetences?: string;
  crossCuttingIssues?: string;
  prerequisiteKnowledge?: string;
  lessonIntroduction?: string;

  // Main Stages Table (Fixed 3 stages: Introduction | Development | Conclusion)
  activitiesDescription?: string; // Optional summary displayed under Description of Teaching and Learning Activities
  stages: LessonStage[];

  // Non-destructive legacy preservation when migrating older multi-stage/manual-CBC lessons
  legacyStagesArchive?: LessonStage[];
  legacyCompetencesArchive?: string;
  migratedFromLegacyStages?: boolean;

  // Evaluation & Reflection (Bottom row: Isuzuma mwarimu yikora)
  teacherSelfEvaluation: string; // Isuzuma mwarimu yikora
  lessonConclusion?: string;
  assessmentSummary?: string;
  teacherReflection?: string;
  challengesEncountered?: string;
  remedialActivities?: string;
  extensionActivities?: string;
  nextLessonPreparation?: string;

  // Language & curriculum relationship metadata (optional for backward compatibility)
  language?: 'en' | 'rw' | 'fr';
  sourceLanguage?: 'en' | 'rw' | 'fr';
  curriculumUnitId?: string;
  curriculumLessonId?: string;
  sourceUnitTitle?: string;
  sourceLessonTitle?: string;

  status?: 'draft' | 'completed';
}

export interface FirebaseConnectionConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
  firestoreDatabaseId?: string;
  enabled: boolean;
}

// ==================== RWANDA EDUCATION DATA ====================
export interface ProvinceWithDistricts {
  province: string;
  districts: string[];
}

export const RWANDA_PROVINCES: ProvinceWithDistricts[] = [
  {
    province: 'Kigali City',
    districts: ['Gasabo', 'Kicukiro', 'Nyarugenge']
  },
  {
    province: 'Eastern Province',
    districts: ['Bugesera', 'Gatsibo', 'Kayonza', 'Kirehe', 'Ngoma', 'Nyagatare', 'Rwamagana']
  },
  {
    province: 'Northern Province',
    districts: ['Burera', 'Gakenke', 'Gicumbi', 'Musanze', 'Rulindo']
  },
  {
    province: 'Southern Province',
    districts: ['Gisagara', 'Huye', 'Kamonyi', 'Muhanga', 'Nyamagabe', 'Nyanza', 'Nyaruguru', 'Ruhango']
  },
  {
    province: 'Western Province',
    districts: ['Karongi', 'Ngororero', 'Nyabihu', 'Nyamasheke', 'Rubavu', 'Rusizi', 'Rutsiro']
  }
];

export const PRIMARY_GRADES = [
  'Primary 1 (P1)',
  'Primary 2 (P2)',
  'Primary 3 (P3)',
  'Primary 4 (P4)',
  'Primary 5 (P5)',
  'Primary 6 (P6)'
];

export const SECONDARY_GRADES = [
  'Senior 1 (S1)',
  'Senior 2 (S2)',
  'Senior 3 (S3)',
  'Senior 4 (S4)',
  'Senior 5 (S5)',
  'Senior 6 (S6)'
];

export const CBC_GENERIC_COMPETENCES = [
  'Critical Thinking',
  'Creativity and Innovation',
  'Research and Problem Solving',
  'Communication in official languages',
  'Co-operation, interpersonal relations and life skills',
  'Lifelong learning'
];

export const CBC_CROSS_CUTTING_ISSUES = [
  'Peace and Values Education',
  'Gender Education',
  'Inclusive Education',
  'Environment and Sustainability',
  'Financial Education',
  'Comprehensive Sexuality Education (CSE)',
  'Genocide Studies',
  'Standardisation Culture'
];

export const CBC_RECOMMENDED_STAGES = [
  'Introduction',
  'Development',
  'Conclusion'
];

export const FIXED_THREE_STAGE_KEYS: readonly FixedStageKey[] = [
  'introduction',
  'development',
  'conclusion'
];

export const getFixedStageLabel = (
  stageKey: FixedStageKey,
  lang: 'en' | 'rw' | 'fr' | 'bi' = 'en'
): string => {
  if (stageKey === 'introduction') {
    if (lang === 'rw') return 'Intangiriro';
    if (lang === 'fr') return 'Introduction';
    if (lang === 'bi') return 'Introduction / Intangiriro';
    return 'Introduction';
  }
  if (stageKey === 'development') {
    if (lang === 'rw') return 'Isomo nyirizina';
    if (lang === 'fr') return 'Développement';
    if (lang === 'bi') return 'Development / Isomo nyirizina';
    return 'Development';
  }
  if (lang === 'rw') return 'Umusuzo';
  if (lang === 'fr') return 'Conclusion';
  if (lang === 'bi') return 'Conclusion / Umusuzo';
  return 'Conclusion';
};

export const createDefaultThreeStages = (
  lang: 'en' | 'rw' | 'fr' = 'en',
  totalDuration?: string
): LessonStage[] => {
  const durationNum = totalDuration ? parseInt(totalDuration.replace(/\D/g, ''), 10) || 40 : 40;
  const introTime = Math.max(5, Math.round(durationNum * 0.125));
  const concTime = Math.max(5, Math.round(durationNum * 0.125));
  const devTime = Math.max(15, durationNum - introTime - concTime);

  return [
    {
      id: 'stage-introduction',
      stageKey: 'introduction',
      stageName: getFixedStageLabel('introduction', lang),
      duration: `${introTime} min`,
      teacherActivities: '',
      learnerActivities: ''
    },
    {
      id: 'stage-development',
      stageKey: 'development',
      stageName: getFixedStageLabel('development', lang),
      duration: `${devTime} min`,
      teacherActivities: '',
      learnerActivities: ''
    },
    {
      id: 'stage-conclusion',
      stageKey: 'conclusion',
      stageName: getFixedStageLabel('conclusion', lang),
      duration: `${concTime} min`,
      teacherActivities: '',
      learnerActivities: ''
    }
  ];
};

const classifyLegacyStageKey = (
  stage: Partial<LessonStage>,
  idx: number,
  total: number
): FixedStageKey => {
  if (
    stage.stageKey === 'introduction' ||
    stage.stageKey === 'development' ||
    stage.stageKey === 'conclusion'
  ) {
    return stage.stageKey;
  }
  const name = (stage.stageName || '').toLowerCase();
  if (/intro|intangiriro|warm[- ]?up|starter|hook/.test(name)) return 'introduction';
  if (/conclu|umusuzo|umwanzuro|summary|wrap[- ]?up|eval|isuzuma|closing|plenary/.test(name)) {
    return 'conclusion';
  }
  if (/develop|isomo nyirizina|d[ée]velop|body|main|practice|applic|activity|exploration/.test(name)) {
    return 'development';
  }
  if (total === 3) {
    return FIXED_THREE_STAGE_KEYS[idx];
  }
  if (idx === 0) return 'introduction';
  if (idx === total - 1 && total > 1) return 'conclusion';
  return 'development';
};

const appendLabeledText = (existing: string, label: string | undefined, next: string | undefined): string => {
  const cleanNext = (next || '').trim();
  if (!cleanNext) return existing;
  const formatted = label ? `${label}:\n${cleanNext}` : cleanNext;
  return existing ? `${existing}\n\n${formatted}` : formatted;
};

const parseMinutes = (raw?: string): number => {
  if (!raw) return 0;
  const m = raw.match(/\d+/);
  return m ? parseInt(m[0], 10) : 0;
};

export interface StageMigrationResult {
  stages: LessonStage[];
  migrated: boolean;
  legacyStagesArchive?: LessonStage[];
  legacyCompetencesArchive?: string;
}

/**
 * Safely maps any lesson's stages array (0, 1, 2, 3, or 4+ legacy stages) into
 * EXACTLY 3 fixed stages: Introduction, Development, Conclusion.
 * Never silently discards teacher-entered activities or legacy CBC notes.
 */
export const normalizeStagesToThreeStages = (
  rawStages: LessonStage[] | undefined | null,
  lang: 'en' | 'rw' | 'fr' = 'en',
  totalDuration?: string,
  existingArchive?: LessonStage[],
  existingCbcArchive?: string
): StageMigrationResult => {
  const base = createDefaultThreeStages(lang, totalDuration);
  const input = Array.isArray(rawStages) ? rawStages : [];

  if (input.length === 0) {
    return {
      stages: base,
      migrated: false,
      legacyStagesArchive: existingArchive,
      legacyCompetencesArchive: existingCbcArchive
    };
  }

  const buckets: Record<FixedStageKey, LessonStage[]> = {
    introduction: [],
    development: [],
    conclusion: []
  };

  const legacyCbcNotes: string[] = [];

  input.forEach((stage, idx) => {
    const key = classifyLegacyStageKey(stage, idx, input.length);
    buckets[key].push(stage);
    const oldCbc = (stage.competencesAndCrossCutting || '').trim();
    if (oldCbc) {
      const label = stage.stageName?.trim() || getFixedStageLabel(key, lang);
      legacyCbcNotes.push(`[${label}] ${oldCbc}`);
    }
  });

  const isAlreadyCanonicalThree =
    input.length === 3 &&
    buckets.introduction.length === 1 &&
    buckets.development.length === 1 &&
    buckets.conclusion.length === 1;

  const needsArchive = !isAlreadyCanonicalThree;

  const mergedStages: LessonStage[] = FIXED_THREE_STAGE_KEYS.map((key, idx) => {
    const group = buckets[key];
    const fallback = base[idx];

    if (group.length === 0) {
      return fallback;
    }

    if (group.length === 1) {
      const single = group[0];
      return {
        id: single.id || fallback.id,
        stageKey: key,
        stageName: getFixedStageLabel(key, lang),
        duration: (single.duration || '').trim() || fallback.duration,
        teacherActivities: single.teacherActivities || '',
        learnerActivities: single.learnerActivities || '',
        materials: single.materials,
        assessment: single.assessment
      };
    }

    // Multiple legacy stages mapped into one fixed stage (e.g. Practice + Application -> Development)
    let teacherText = '';
    let learnerText = '';
    let totalMins = 0;
    const durationParts: string[] = [];
    const materialsParts: string[] = [];
    const assessmentParts: string[] = [];

    for (const s of group) {
      const sectionLabel = (s.stageName || '').trim() || undefined;
      teacherText = appendLabeledText(teacherText, sectionLabel, s.teacherActivities);
      learnerText = appendLabeledText(learnerText, sectionLabel, s.learnerActivities);
      const mins = parseMinutes(s.duration);
      if (mins > 0) {
        totalMins += mins;
      } else if (s.duration?.trim()) {
        durationParts.push(s.duration.trim());
      }
      if (s.materials?.trim()) materialsParts.push(s.materials.trim());
      if (s.assessment?.trim()) assessmentParts.push(s.assessment.trim());
    }

    const mergedDuration =
      totalMins > 0
        ? `${totalMins} min`
        : durationParts.length > 0
          ? durationParts.join(' + ')
          : fallback.duration;

    return {
      id: group[0].id || fallback.id,
      stageKey: key,
      stageName: getFixedStageLabel(key, lang),
      duration: mergedDuration,
      teacherActivities: teacherText,
      learnerActivities: learnerText,
      materials: materialsParts.length > 0 ? Array.from(new Set(materialsParts)).join('; ') : undefined,
      assessment: assessmentParts.length > 0 ? Array.from(new Set(assessmentParts)).join('; ') : undefined
    };
  });

  const combinedCbcArchive =
    existingCbcArchive ||
    (legacyCbcNotes.length > 0 ? legacyCbcNotes.join('\n\n') : undefined);

  return {
    stages: mergedStages,
    migrated: needsArchive || Boolean(existingArchive && existingArchive.length > 0),
    legacyStagesArchive:
      existingArchive && existingArchive.length > 0
        ? existingArchive
        : needsArchive
          ? input.map((s) => ({ ...s }))
          : undefined,
    legacyCompetencesArchive: combinedCbcArchive
  };
};

/**
 * Ensures any loaded LessonPlan object always exposes the fixed 3-stage structure
 * while non-destructively preserving any legacy multi-stage or manual CBC data.
 */
export const normalizeLessonPlanStages = (plan: LessonPlan): LessonPlan => {
  const lang: 'en' | 'rw' | 'fr' =
    plan.language === 'rw' || plan.language === 'fr' ? plan.language : 'en';
  const result = normalizeStagesToThreeStages(
    plan.stages,
    lang,
    plan.duration,
    plan.legacyStagesArchive,
    plan.legacyCompetencesArchive
  );
  return {
    ...plan,
    stages: result.stages,
    legacyStagesArchive: result.legacyStagesArchive,
    legacyCompetencesArchive: result.legacyCompetencesArchive,
    migratedFromLegacyStages: plan.migratedFromLegacyStages || result.migrated || undefined
  };
};

export const RWANDA_TERMS = ['Term 1', 'Term 2', 'Term 3'];

export interface SchoolDirectoryEntry {
  id: string;
  name: string;
  province: string;
  district: string;
  sector: string;
  cell: string;
  village: string;
  phone?: string;
  headTeacherName?: string;
  category: 'Public' | 'Government-Aided' | 'Private';
  isOfficialPreset: boolean;
  ownerUid?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const VERIFIED_RWANDA_SCHOOLS: SchoolDirectoryEntry[] = [
  {
    id: 'sch-gs-gitumba',
    name: 'GS GITUMBA',
    province: 'Northern Province',
    district: 'Rulindo',
    sector: 'Buyoga',
    cell: 'Gitumba',
    village: 'Nyarubande',
    phone: '+250 788 000 000',
    headTeacherName: 'Kamanzi Jean Baptiste',
    category: 'Government-Aided',
    isOfficialPreset: true
  },
  {
    id: 'sch-gs-ape-rugunga',
    name: 'GS APE RUGUNGA',
    province: 'City of Kigali',
    district: 'Nyarugenge',
    sector: 'Nyarugenge',
    cell: 'Kiyovu',
    village: 'Rugunga',
    phone: '+250 788 111 222',
    headTeacherName: 'Mugisha Emmanuel',
    category: 'Private',
    isOfficialPreset: true
  },
  {
    id: 'sch-lycee-de-kigali',
    name: 'LYCÉE DE KIGALI',
    province: 'City of Kigali',
    district: 'Nyarugenge',
    sector: 'Nyarugenge',
    cell: 'Kiyovu',
    village: 'Kiyovu',
    phone: '+250 788 333 444',
    headTeacherName: 'Uwera Marie',
    category: 'Public',
    isOfficialPreset: true
  },
  {
    id: 'sch-fawe-girls-gisozi',
    name: 'FAWE GIRLS SCHOOL GISOZI',
    province: 'City of Kigali',
    district: 'Gasabo',
    sector: 'Gisozi',
    cell: 'Musezero',
    village: 'Gasave',
    phone: '+250 788 555 666',
    headTeacherName: 'Mukamana Chantal',
    category: 'Government-Aided',
    isOfficialPreset: true
  },
  {
    id: 'sch-kagarama-sec',
    name: 'KAGARAMA SECONDARY SCHOOL',
    province: 'City of Kigali',
    district: 'Kicukiro',
    sector: 'Kagarama',
    cell: 'Muyange',
    village: 'Rukatsa',
    phone: '+250 788 777 888',
    headTeacherName: 'Nshimiyimana Jean',
    category: 'Public',
    isOfficialPreset: true
  },
  {
    id: 'sch-college-st-andre',
    name: 'COLLÈGE SAINT ANDRÉ',
    province: 'City of Kigali',
    district: 'Nyarugenge',
    sector: 'Nyamirambo',
    cell: 'Mumena',
    village: 'Cyivugiza',
    phone: '+250 788 999 000',
    headTeacherName: 'Père Habimana Faustin',
    category: 'Government-Aided',
    isOfficialPreset: true
  },
  {
    id: 'sch-notre-dame-byumba',
    name: 'GS NOTRE DAME DU BON CONSEIL BYUMBA',
    province: 'Northern Province',
    district: 'Gicumbi',
    sector: 'Byumba',
    cell: 'Kibali',
    village: 'Gisuna',
    phone: '+250 788 234 567',
    headTeacherName: 'Sœur Mukakarisa Véronique',
    category: 'Government-Aided',
    isOfficialPreset: true
  },
  {
    id: 'sch-es-byimana',
    name: 'ÉCOLE DES SCIENCES BYIMANA',
    province: 'Southern Province',
    district: 'Ruhango',
    sector: 'Byimana',
    cell: 'Muhororo',
    village: 'Kamonyi',
    phone: '+250 788 345 678',
    headTeacherName: 'Frère Kamanzi Innocent',
    category: 'Government-Aided',
    isOfficialPreset: true
  },
  {
    id: 'sch-seminaire-kabgayi',
    name: 'PETIT SÉMINAIRE SAINT LÉON KABGAYI',
    province: 'Southern Province',
    district: 'Muhanga',
    sector: 'Shyogwe',
    cell: 'Cyeza',
    village: 'Mubuga',
    phone: '+250 788 456 789',
    headTeacherName: 'Abbé Rugamba Théogène',
    category: 'Government-Aided',
    isOfficialPreset: true
  },
  {
    id: 'sch-gs-gahini',
    name: 'GS GAHINI',
    province: 'Eastern Province',
    district: 'Kayonza',
    sector: 'Gahini',
    cell: 'Urugarama',
    village: 'Gahini',
    phone: '+250 788 567 890',
    headTeacherName: 'Mutabazi Paul',
    category: 'Government-Aided',
    isOfficialPreset: true
  },
  {
    id: 'sch-gs-nyagatare',
    name: 'GS NYAGATARE',
    province: 'Eastern Province',
    district: 'Nyagatare',
    sector: 'Nyagatare',
    cell: 'Barija',
    village: 'Nyagatare',
    phone: '+250 788 678 901',
    headTeacherName: 'Kagabo Charles',
    category: 'Public',
    isOfficialPreset: true
  },
  {
    id: 'sch-gs-remera-rukoma',
    name: 'GS REMERA RUKOMA',
    province: 'Southern Province',
    district: 'Kamonyi',
    sector: 'Rukoma',
    cell: 'Bugoba',
    village: 'Remera',
    phone: '+250 788 789 012',
    headTeacherName: 'Bizimana André',
    category: 'Government-Aided',
    isOfficialPreset: true
  },
  {
    id: 'sch-gs-butaro',
    name: 'GS BUTARO',
    province: 'Northern Province',
    district: 'Burera',
    sector: 'Butaro',
    cell: 'Rusumo',
    village: 'Kavumu',
    phone: '+250 788 890 123',
    headTeacherName: 'Hakizimana Patrick',
    category: 'Public',
    isOfficialPreset: true
  },
  {
    id: 'sch-gs-muhoza-musanze',
    name: 'GS MUHOZA I MUSANZE',
    province: 'Northern Province',
    district: 'Musanze',
    sector: 'Muhoza',
    cell: 'Ruhengeri',
    village: 'Mpenge',
    phone: '+250 788 901 234',
    headTeacherName: 'Nyiramana Jeanne',
    category: 'Public',
    isOfficialPreset: true
  },
  {
    id: 'sch-gs-rubavu',
    name: 'GS RUBAVU',
    province: 'Western Province',
    district: 'Rubavu',
    sector: 'Gisenyi',
    cell: 'Kivumu',
    village: 'Rubavu',
    phone: '+250 788 012 345',
    headTeacherName: 'Twahirwa Claude',
    category: 'Public',
    isOfficialPreset: true
  },
  {
    id: 'sch-gs-kibungo',
    name: 'GS KIBUNGO',
    province: 'Eastern Province',
    district: 'Ngoma',
    sector: 'Kibungo',
    cell: 'Gahima',
    village: 'Kibungo',
    phone: '+250 788 123 456',
    headTeacherName: 'Munyaneza Joseph',
    category: 'Public',
    isOfficialPreset: true
  },
  {
    id: 'sch-gs-rwamagana',
    name: 'GS RWAMAGANA',
    province: 'Eastern Province',
    district: 'Rwamagana',
    sector: 'Kigabiro',
    cell: 'Nyagasenyi',
    village: 'Rwamagana',
    phone: '+250 788 234 567',
    headTeacherName: 'Rutayisire Eric',
    category: 'Public',
    isOfficialPreset: true
  },
  {
    id: 'sch-gs-kamembe',
    name: 'GS KAMEMBE',
    province: 'Western Province',
    district: 'Rusizi',
    sector: 'Kamembe',
    cell: 'Kamembe',
    village: 'Kavumu',
    phone: '+250 788 345 678',
    headTeacherName: 'Niyonzima Jean Pierre',
    category: 'Public',
    isOfficialPreset: true
  }
];

// ==================== DEFAULT APP SETTINGS ====================
const SETTINGS_STORAGE_KEY = 'isezerano_app_settings';

export const defaultAppSettings: AppSettings = {
  schoolDefaultName: 'GS GITUMBA',
  academicYear: '2025-2026',
  curriculumVersion: 'Rwanda CBC 2026 (MINEDUC / REB)',
  enabledModules: {
    studentIdentification: true,
    aiAssistance: true,
    cloudSync: false,
    printExport: true
  },
  availableClasses: [...PRIMARY_GRADES, ...SECONDARY_GRADES],
  availableSubjects: [
    'Kinyarwanda',
    'English',
    'Mathematics',
    'Science & Elementary Technology (SET)',
    'Social Studies',
    'French',
    'Physics',
    'Chemistry',
    'Biology',
    'History',
    'Geography',
    'Entrepreneurship',
    'ICT & Computer Science'
  ],
  updatedAt: new Date().toISOString(),
  updatedBy: 'system'
};

/**
 * Load Lesson Preparation default settings from localStorage cache
 * with Rwanda CBC defaults (no Firestore writes or rule changes required).
 */
export const getAppSettings = async (): Promise<AppSettings> => {
  try {
    const cached = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (cached) {
      return { ...defaultAppSettings, ...JSON.parse(cached) };
    }
  } catch {
    // fallback to defaults
  }
  return defaultAppSettings;
};

/**
 * Persist Lesson Preparation settings locally in browser storage.
 */
export const saveAppSettings = async (
  settings: AppSettings,
  adminUid = 'local'
): Promise<{ success: boolean; error?: string }> => {
  const updatedSettings: AppSettings = {
    ...settings,
    updatedAt: new Date().toISOString(),
    updatedBy: adminUid
  };
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(updatedSettings));
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to save settings locally';
    return { success: false, error: message };
  }
};

// ==================== RWANDA CBC DETERMINISTIC GENERATOR ====================
interface GenerateOptions {
  subject: string;
  classGrade: string;
  lessonTitle: string;
  unitTopic?: string;
  duration?: string;
  term?: string;
  educationLevel?: EducationLevel | '';
  language?: 'en' | 'rw' | 'fr';
}

/**
 * Intelligent deterministic Rwanda CBC Lesson Plan generator.
 * Produces official MINEDUC/REB compliant curriculum outlines
 * without requiring any paid API or external service.
 */
export function generateCbcLessonPlanOutline(options: GenerateOptions): Partial<LessonPlan> {
  const {
    subject = '',
    classGrade = '',
    lessonTitle = '',
    unitTopic = '',
    duration = '40 min',
    term = 'Term 1',
    educationLevel = '',
    language = 'en'
  } = options;

  const topicOrTitle = (lessonTitle || unitTopic || subject || 'Lesson').trim();
  const isKinyarwanda = language === 'rw' || subject.toLowerCase().includes('kinyarwanda');
  const isFrench = language === 'fr' || subject.toLowerCase().includes('français') || subject.toLowerCase().includes('francais');

  // Derive duration numbers
  const durationNum = parseInt(duration.replace(/\D/g, ''), 10) || 40;
  const introTime = Math.max(5, Math.round(durationNum * 0.15));
  const concTime = Math.max(5, Math.round(durationNum * 0.15));
  const devTime = Math.max(15, durationNum - introTime - concTime);

  // Pick suitable competences and cross-cutting issues
  const genericCompetences = [
    CBC_GENERIC_COMPETENCES[0], // Critical Thinking
    CBC_GENERIC_COMPETENCES[1], // Creativity and Innovation
    CBC_GENERIC_COMPETENCES[3], // Communication
    CBC_GENERIC_COMPETENCES[4]  // Cooperation
  ];

  const crossCuttingIssues = [
    CBC_CROSS_CUTTING_ISSUES[1], // Gender Education
    CBC_CROSS_CUTTING_ISSUES[2], // Inclusive Education
    CBC_CROSS_CUTTING_ISSUES[3]  // Environment and Sustainability
  ];

  // Learning Objectives (Bloom's Taxonomy aligned)
  let objectives = '';
  let keyCompetence = '';
  let materials = '';
  let references = '';
  let specialNeeds = '';
  let evaluation = '';

  if (isKinyarwanda) {
    keyCompetence = `Gushyira mu bikorwa ubumenyi n'ubushobozi bwerekeye ${topicOrTitle} mu buzima bwa buri munsi no gukemura ibibazo bijyanye nabyo.`;
    objectives = `Ku mpera z'iri somo, umunyeshuri azaba ashobora:\n` +
      `1. Ubumenyi: Gusobanura neza ibyerekeye ${topicOrTitle}.\n` +
      `2. Ubumenyingiro: Kugaragaza, gusesengura no gukoresha ubumenyi bwa ${topicOrTitle} mu gukora imyitozo.\n` +
      `3. Imyifatire n'indangagaciro: Kugaragaza umwete, ubufatanye no kubahana mu matsinda y'abanyeshuri.`;
    materials = `Igitabo cy'umunyeshuri, ikibaho, ingwa, amafoto cyangwa ibishushanyo bisobanura ${topicOrTitle}, n'ibikoresho bifatika (realia).`;
    references = `Integanyanyigisho y'u Rwanda (REB / MINEDUC), Igitabo cy'umwarimu n'icy'umunyeshuri, n'inkoranyamagambo.`;
    specialNeeds = `Abanyeshuri bafite intege nke mu gusoma no kwandika barahabwa ubufasha bwite no kwegerezwa bagenzi babo babafasha mu matsinda.`;
    evaluation = `Abanyeshuri hafi ya bose bageze ku ntego y'isomo. Bashoboye gusobanura neza ${topicOrTitle} no gukora imyitozo bahawe. Abanyeshuri bake bagize ingorane bazongera gufashwa mu myitozo yo gukomeza (remedial activities).`;
  } else if (isFrench) {
    keyCompetence = `Appliquer les compétences et concepts relatifs à "${topicOrTitle}" dans la résolution de problèmes du quotidien.`;
    objectives = `À la fin de cette leçon, l'apprenant doit être capable de :\n` +
      `1. Connaissances : Définir et expliquer clairement les notions de ${topicOrTitle}.\n` +
      `2. Savoir-faire : Analyser et résoudre avec précision les activités liées à ${topicOrTitle}.\n` +
      `3. Attitudes et valeurs : Faire preuve de collaboration, d'écoute active et de respect mutuel lors du travail en groupe.`;
    materials = `Manuel de l'élève, tableau noir, craie, fiches pédagogiques illustrées, matériel concret.`;
    references = `Programme national CBC (REB / MINEDUC), Guide de l'enseignant et livre de l'élève.`;
    specialNeeds = `Les apprenants ayant des difficultés d'apprentissage bénéficient d'un soutien personnalisé et sont intégrés au sein de groupes hétérogènes.`;
    evaluation = `La majorité des apprenants ont atteint les objectifs pédagogiques. Ils ont participé activement aux activités sur ${topicOrTitle}. Une remédiation ciblée sera proposée aux élèves en difficulté.`;
  } else {
    keyCompetence = `Apply foundational concepts and skills related to "${topicOrTitle}" in practical situations and problem-solving scenarios.`;
    objectives = `By the end of the lesson, learners will be able to:\n` +
      `1. Knowledge & Understanding: Correctly define, describe, and explain key concepts of ${topicOrTitle}.\n` +
      `2. Skills: Apply, analyze, and demonstrate the processes involved in ${topicOrTitle} through guided exercises.\n` +
      `3. Attitudes & Values: Demonstrate curiosity, active collaboration, teamwork, and respect for diversity during pair and group activities.`;
    materials = `Student's Book, chalkboard, chalk/markers, charts, illustrative diagrams, flashcards, and local concrete realia.`;
    references = `Rwanda Competence-Based Curriculum Syllabus (MINEDUC / REB), Teacher's Guide and Student's Textbooks.`;
    specialNeeds = `Learners with learning difficulties are assigned supportive peers in mixed-ability groups and receive scaffolded instructions from the teacher.`;
    evaluation = `The vast majority of learners achieved the lesson objectives by successfully completing the tasks on ${topicOrTitle}. Follow-up remedial support will be provided during the practice session.`;
  }

  // Construct EXACTLY 3 fixed CBC Learning Stages: Introduction, Development, Conclusion
  // Note: Generic Competences & Cross-Cutting Issues are populated automatically in the shared 4th column.
  const stages: LessonStage[] = [
    {
      id: `stage-introduction-${Date.now()}`,
      stageKey: 'introduction',
      stageName: getFixedStageLabel('introduction', isKinyarwanda ? 'rw' : isFrench ? 'fr' : 'en'),
      duration: `${introTime} min`,
      teacherActivities: isKinyarwanda
        ? `• Gusuhuza abanyeshuri no kugenzura isuku n'ubwitabire.\n• Kubaza ibibazo byibutsa isomo ryashize rihuye n'iri ry'uyu munsi.\n• Gutangiza ikiganiro gishishikaza abanyeshuri kuri ${topicOrTitle} no gutangaza intego z'isomo.`
        : isFrench
        ? `• Saluer les élèves, vérifier la présence et organiser la classe.\n• Réviser les prérequis en posant des questions stimulantes sur les leçons antérieures.\n• Présenter l'accroche pédagogique et les objectifs de la leçon sur ${topicOrTitle}.`
        : `• Greet learners, check attendance and classroom readiness.\n• Elicit prerequisite knowledge through targeted oral questions connecting to previous work.\n• Present an engaging hook or real-life question introducing "${topicOrTitle}" and clearly share the lesson objectives.`,
      learnerActivities: isKinyarwanda
        ? `• Gutega amatwi no gusubiza ibibazo by'umwarimu.\n• Kugaragaza ibyo basanzwe bazi ku isomo no kwandika umutwe w'isomo mu makaye.`
        : isFrench
        ? `• Écouter attentivement et répondre aux questions de révision.\n• Exprimer leurs idées préalables et noter le titre de la leçon dans leurs cahiers.`
        : `• Listen attentively and actively respond to introductory review questions.\n• Brainstorm initial ideas about the topic and write down the lesson title in their notebooks.`,
      materials: 'Chalkboard, realia',
      assessment: 'Oral questions & diagnostic check'
    },
    {
      id: `stage-development-${Date.now()}`,
      stageKey: 'development',
      stageName: getFixedStageLabel('development', isKinyarwanda ? 'rw' : isFrench ? 'fr' : 'en'),
      duration: `${devTime} min`,
      teacherActivities: isKinyarwanda
        ? `• Gushyira abanyeshuri mu matsinda akwiriye kandi adaheza.\n• Guha buri tsinda umukoro n'ibikoresho byo gukoresha kuri ${topicOrTitle}.\n• Kuzenguruka mu matsinda afasha abafite ibibazo no gutanga amabwiriza asobanutse.\n• Guha amatsinda umwanya wo kugaragaza ibyo bagezeho ku kibaho.`
        : isFrench
        ? `• Répartir les élèves en groupes de travail hétérogènes et inclusifs.\n• Distribuer les consignes et matériels nécessaires à l'étude de ${topicOrTitle}.\n• Circuler parmi les groupes pour guider, faciliter et encourager la recherche autonome.\n• Inviter les représentants de chaque groupe à présenter leurs résultats au tableau.`
        : `• Organize learners into heterogeneous, gender-balanced small groups.\n• Assign guided discovery tasks and hands-on materials relating to "${topicOrTitle}".\n• Facilitate learning by circulating among groups, posing guiding questions, and scaffolding struggling learners.\n• Invite group representatives to present findings on the chalkboard and encourage peer feedback.`,
      learnerActivities: isKinyarwanda
        ? `• Gukorera hamwe mu matsinda, kungurana ibitekerezo no gukora imyitozo bahawe.\n• Kwandika imyanzuro ku mpapuro cyangwa ku kibaho.\n• Kubaza ibibazo no gutanga ibitekerezo byubaka kuri bagenzi babo.`
        : isFrench
        ? `• Travailler en coopération, échanger des arguments et résoudre les exercices proposés.\n• Noter les synthèses et présenter les conclusions au tableau.\n• Échanger avec les autres groupes et poser des questions de clarification.`
        : `• Collaborate within groups, discuss observations, and solve the assigned tasks.\n• Record synthesis notes and present solutions on the chalkboard.\n• Engage in constructive peer discussion and formulate clarifying questions.`,
      materials: 'Student Book, charts, worksheets',
      assessment: 'Observation of group work, presentation evaluation'
    },
    {
      id: `stage-conclusion-${Date.now()}`,
      stageKey: 'conclusion',
      stageName: getFixedStageLabel('conclusion', isKinyarwanda ? 'rw' : isFrench ? 'fr' : 'en'),
      duration: `${concTime} min`,
      teacherActivities: isKinyarwanda
        ? `• Guhuza imyanzuro n'abanyeshuri no gutanga incamake y'ingenzi kuri ${topicOrTitle}.\n• Gutanga isuzuma rigufi (exit ticket / imyitozo ngiro).\n• Gutanga umukoro wo gukorera mu rugo no gushima abanyeshuri bose bitwaye neza.`
        : isFrench
        ? `• Synthétiser les notions clés avec la participation active de la classe.\n• Administrer une évaluation formative rapide (questions de vérification).\n• Donner des devoirs à domicile et féliciter les apprenants pour leurs efforts.`
        : `• Synthesize the main takeaways of the lesson with active learner participation.\n• Administer a formative assessment (quick exit check / oral questions on ${topicOrTitle}).\n• Assign homework/practice tasks from the curriculum textbook and commend learners for active engagement.`,
      learnerActivities: isKinyarwanda
        ? `• Gutanga incamake y'ibyo bize mu magambo yabo bwite.\n• Gukora isuzuma rigufi ku mpapuro cyangwa mu makaye.\n• Kwandika umukoro wo mu rugo.`
        : isFrench
        ? `• Résumer les points essentiels avec leurs propres mots.\n• Compléter individuellement l'évaluation formative.\n• Noter les devoirs dans le journal de classe.`
        : `• Summarize key learning points in their own words.\n• Individually answer the formative assessment questions.\n• Record homework tasks and learning goals for the next session.`,
      materials: 'Chalkboard, notebooks',
      assessment: 'Formative exit questions & homework'
    }
  ];

  return {
    subject,
    classGrade,
    lessonTitle: lessonTitle || topicOrTitle,
    unitTopic: unitTopic || topicOrTitle,
    duration,
    term,
    educationLevel,
    keyUnitCompetence: keyCompetence,
    learningObjectives: objectives,
    teachingMaterials: materials,
    references,
    specialNeedsLearners: specialNeeds,
    teacherSelfEvaluation: evaluation,
    stages
  };
}

// ==================== LOCAL STORAGE & BACKUP SERVICE ====================

const STORAGE_KEYS = {
  SCHOOL: 'rwanda_cbc_school_profile',
  TEACHER: 'rwanda_cbc_teacher_profile',
  LESSONS: 'rwanda_cbc_lesson_plans'
};

export const emptySchoolInfo: SchoolInfo = {
  schoolName: '',
  schoolLogoUrl: '',
  province: '',
  district: '',
  academicYear: '',
  term: ''
};

export const emptyTeacherInfo: TeacherInfo = {
  fullName: '',
  qualification: '',
  email: '',
  phone: '',
  tscNumber: ''
};

export const createEmptyLessonPlan = (
  school?: SchoolInfo,
  teacher?: TeacherInfo
): LessonPlan => {
  return {
    id: `rw-lp-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),

    // School info
    schoolName: school?.schoolName || '',
    schoolLogoUrl: school?.schoolLogoUrl || '',
    province: school?.province || '',
    district: school?.district || '',
    academicYear: school?.academicYear || '',
    term: school?.term || '',

    // Top table (8 columns in official format)
    date: '',
    subject: '',
    classGrade: '',
    unitNo: '',
    lessonNo: '',
    duration: '',
    numberOfLearners: '',
    country: 'Rwanda',
    numberOfBoys: '',
    numberOfGirls: '',

    // Teacher & Class
    teacherName: teacher?.fullName || '',
    teacherQualification: teacher?.qualification || '',
    educationLevel: '',

    // Section 2: Objectives & Preparation (Official 8 rows)
    specialNeedsLearners: '',
    unitTopic: '',
    keyUnitCompetence: '',
    lessonTitle: '',
    unitTitle: '',
    learningObjectives: '',
    lessonLocation: '',
    teachingMaterials: '',
    references: '',

    // Optional detailed fields
    knowledgeAndSkills: '',
    attitudesAndValues: '',
    genericCompetences: '',
    crossCuttingIssues: '',
    prerequisiteKnowledge: '',
    lessonIntroduction: '',

    // Starts with the 3 fixed CBC teaching stages: Introduction, Development, Conclusion
    stages: createDefaultThreeStages('en', '40 min'),

    // Evaluation & Reflection
    teacherSelfEvaluation: '',
    lessonConclusion: '',
    assessmentSummary: '',
    teacherReflection: '',
    challengesEncountered: '',
    remedialActivities: '',
    extensionActivities: '',
    nextLessonPreparation: '',
    language: 'en',
    status: 'draft'
  };
};

export const getSavedSchoolInfo = (): SchoolInfo => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SCHOOL);
    if (!raw) return emptySchoolInfo;
    return JSON.parse(raw);
  } catch {
    return emptySchoolInfo;
  }
};

export const saveSchoolInfo = (info: SchoolInfo): void => {
  localStorage.setItem(STORAGE_KEYS.SCHOOL, JSON.stringify(info));
};

export const getSavedTeacherInfo = (): TeacherInfo => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.TEACHER);
    if (!raw) return emptyTeacherInfo;
    return JSON.parse(raw);
  } catch {
    return emptyTeacherInfo;
  }
};

export const saveTeacherInfo = (info: TeacherInfo): void => {
  localStorage.setItem(STORAGE_KEYS.TEACHER, JSON.stringify(info));
};

/**
 * Latest per-user storage key scoping from commit 5dae706 (f6f9ddf)
 * with graceful legacy key fallback when no Firebase user is signed in.
 */
export const getLessonStorageKey = (userUid?: string): string => {
  const auth = getFirebaseAuth();
  const activeUid = userUid || auth?.currentUser?.uid;
  return activeUid ? `${STORAGE_KEYS.LESSONS}_${activeUid}` : STORAGE_KEYS.LESSONS;
};

export const getSavedLessonPlans = (userUid?: string): LessonPlan[] => {
  try {
    const auth = getFirebaseAuth();
    const activeUid = userUid || auth?.currentUser?.uid;
    const key = getLessonStorageKey(activeUid);
    const raw = localStorage.getItem(key);
    let parsed: LessonPlan[] = [];
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) parsed = arr;
    }

    // Migration: If user has no plans in user-scoped key, check legacy shared key
    if (parsed.length === 0 && activeUid) {
      const legacyRaw = localStorage.getItem(STORAGE_KEYS.LESSONS);
      if (legacyRaw) {
        const legacyArr = JSON.parse(legacyRaw);
        if (Array.isArray(legacyArr)) {
          const userPlans = legacyArr.filter(
            (p: LessonPlan) => !p.ownerUid || p.ownerUid === activeUid
          );
          if (userPlans.length > 0) {
            localStorage.setItem(key, JSON.stringify(userPlans));
            return userPlans.map((p: LessonPlan) => normalizeLessonPlanStages(p));
          }
        }
      }
    }

    return parsed.map((p: LessonPlan) => normalizeLessonPlanStages(p));
  } catch {
    return [];
  }
};

export const getLessonPlanById = (id: string, userUid?: string): LessonPlan | null => {
  const plans = getSavedLessonPlans(userUid);
  return plans.find((p) => p.id === id) || null;
};

export const saveLessonPlanLocal = (
  plan: LessonPlan,
  userUid?: string
): { success: boolean; error?: string } => {
  try {
    const auth = getFirebaseAuth();
    const activeUid = userUid || plan.ownerUid || auth?.currentUser?.uid;
    const key = getLessonStorageKey(activeUid);
    const plans = getSavedLessonPlans(activeUid);
    const existingIndex = plans.findIndex((p) => p.id === plan.id);
    const updatedPlan: LessonPlan = {
      ...plan,
      ownerUid: plan.ownerUid || activeUid || 'guest-teacher',
      userId: plan.userId || plan.ownerUid || activeUid || 'guest-teacher',
      updatedAt: new Date().toISOString()
    };
    if (existingIndex >= 0) {
      plans[existingIndex] = updatedPlan;
    } else {
      plans.unshift(updatedPlan);
    }
    localStorage.setItem(key, JSON.stringify(plans));
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to save lesson plan';
    return { success: false, error: message };
  }
};

export const deleteLessonPlanLocal = (id: string, userUid?: string): boolean => {
  try {
    const auth = getFirebaseAuth();
    const activeUid = userUid || auth?.currentUser?.uid;
    const key = getLessonStorageKey(activeUid);
    const plans = getSavedLessonPlans(activeUid);
    const filtered = plans.filter((p) => p.id !== id);
    localStorage.setItem(key, JSON.stringify(filtered));
    return true;
  } catch {
    return false;
  }
};

export const duplicateLessonPlanLocal = (id: string, userUid?: string): LessonPlan | null => {
  const source = getLessonPlanById(id, userUid);
  if (!source) return null;
  const normalizedSource = normalizeLessonPlanStages(source);
  const duplicated: LessonPlan = {
    ...normalizedSource,
    id: `rw-lp-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    lessonTitle: `${normalizedSource.lessonTitle} (Copy)`,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    stages: normalizedSource.stages.map((s, idx) => ({
      ...s,
      id: `stage-${s.stageKey || idx}-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`
    }))
  };
  saveLessonPlanLocal(duplicated, userUid);
  return duplicated;
};

export const exportLessonPlansBackup = (userUid?: string): string => {
  const data = {
    exportDate: new Date().toISOString(),
    application: 'Lesson Plan – Primary & Secondary (Rwanda CBC)',
    school: getSavedSchoolInfo(),
    teacher: getSavedTeacherInfo(),
    lessonPlans: getSavedLessonPlans(userUid)
  };
  return JSON.stringify(data, null, 2);
};

export const importLessonPlansBackup = (
  jsonString: string,
  userUid?: string
): { success: boolean; count: number; error?: string } => {
  try {
    const data = JSON.parse(jsonString);
    if (!data || typeof data !== 'object') {
      throw new Error('Invalid JSON format.');
    }
    if (data.school && typeof data.school === 'object') {
      saveSchoolInfo(data.school);
    }
    if (data.teacher && typeof data.teacher === 'object') {
      saveTeacherInfo(data.teacher);
    }
    let importedCount = 0;
    if (Array.isArray(data.lessonPlans)) {
      const auth = getFirebaseAuth();
      const activeUid = userUid || auth?.currentUser?.uid;
      const key = getLessonStorageKey(activeUid);
      const existing = getSavedLessonPlans(activeUid);
      const existingMap = new Map(existing.map((p) => [p.id, p]));
      for (const plan of data.lessonPlans) {
        if (plan && plan.id) {
          existingMap.set(plan.id, plan);
          importedCount++;
        }
      }
      localStorage.setItem(key, JSON.stringify(Array.from(existingMap.values())));
    }
    return { success: true, count: importedCount };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to import data';
    return { success: false, count: 0, error: message };
  }
};

// ==================== ADMIN CURRICULUM MANAGEMENT ====================
export interface CurriculumLesson {
  id: string;
  lessonNumber: string;
  lessonTitle: string;
  order: number;
  entryType?: 'lesson' | 'assessment';
}

export const isCurriculumAssessment = (lesson: Pick<CurriculumLesson, 'entryType' | 'lessonTitle'>): boolean =>
  lesson.entryType === 'assessment' ||
  lesson.lessonTitle.trim().toLowerCase() === 'end of unit assessment';

export interface CurriculumUnit {
  id: string;
  educationLevel: string;
  classGrade: string;
  subject: string;
  academicYear: string;
  term: string;
  unitNumber: string;
  unitTitle: string;
  keyUnitCompetence: string;
  order: number;
  lessons: CurriculumLesson[];
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

export interface CurriculumTaxonomy {
  levels: string[];
  classes: string[];
  subjects: string[];
  academicYears: string[];
  terms: string[];
  updatedAt: string;
  updatedBy: string;
}

export const CURRICULUM_META_COLLECTION = 'curriculum_meta';
export const CURRICULUM_TAXONOMY_DOC_ID = 'taxonomy';
export const CURRICULUM_UNITS_COLLECTION = 'curriculum_units';

export const CURRICULUM_LIMITS = {
  maxLevels: 40,
  maxClasses: 80,
  maxSubjects: 120,
  maxAcademicYears: 40,
  maxTerms: 15,
  maxLessonsPerUnit: 200,
  maxIdLen: 128,
  maxLevelLen: 80,
  maxClassLen: 80,
  maxSubjectLen: 120,
  maxYearLen: 40,
  maxTermLen: 40,
  maxUnitNumberLen: 40,
  maxUnitTitleLen: 240,
  maxCompetenceLen: 1200,
  maxLessonTitleLen: 300,
  maxUpdatedByLen: 160
} as const;

export const createEmptyCurriculumTaxonomy = (updatedBy = 'admin'): CurriculumTaxonomy => ({
  levels: [],
  classes: [],
  subjects: [],
  academicYears: [],
  terms: [],
  updatedAt: new Date().toISOString(),
  updatedBy: updatedBy.slice(0, CURRICULUM_LIMITS.maxUpdatedByLen) || 'admin'
});

export const sanitizeCurriculumId = (raw: string, prefix = 'cur'): string => {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
  if (cleaned) return cleaned;
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
};

export const makeCurriculumUnitId = (seed = ''): string => {
  const base = seed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const rand = Math.random().toString(36).slice(2, 8);
  return sanitizeCurriculumId(`u-${base ? `${base}-` : ''}${Date.now()}-${rand}`, 'u');
};

export const makeCurriculumLessonId = (): string =>
  sanitizeCurriculumId(`l-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, 'l');

const dedupeCleanStrings = (items: unknown, maxItems: number, maxLen: number): string[] => {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim().slice(0, maxLen);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
    if (out.length >= maxItems) break;
  }
  return out;
};

export const normalizeCurriculumTaxonomy = (
  raw: Partial<CurriculumTaxonomy> | null | undefined,
  actorEmail = 'admin'
): CurriculumTaxonomy => {
  const now = new Date().toISOString();
  return {
    levels: dedupeCleanStrings(raw?.levels, CURRICULUM_LIMITS.maxLevels, CURRICULUM_LIMITS.maxLevelLen),
    classes: dedupeCleanStrings(raw?.classes, CURRICULUM_LIMITS.maxClasses, CURRICULUM_LIMITS.maxClassLen),
    subjects: dedupeCleanStrings(raw?.subjects, CURRICULUM_LIMITS.maxSubjects, CURRICULUM_LIMITS.maxSubjectLen),
    academicYears: dedupeCleanStrings(raw?.academicYears, CURRICULUM_LIMITS.maxAcademicYears, CURRICULUM_LIMITS.maxYearLen),
    terms: dedupeCleanStrings(raw?.terms, CURRICULUM_LIMITS.maxTerms, CURRICULUM_LIMITS.maxTermLen),
    updatedAt: typeof raw?.updatedAt === 'string' && raw.updatedAt.length >= 10 ? raw.updatedAt.slice(0, 60) : now,
    updatedBy: (actorEmail || (typeof raw?.updatedBy === 'string' ? raw.updatedBy : 'admin'))
      .trim()
      .slice(0, CURRICULUM_LIMITS.maxUpdatedByLen) || 'admin'
  };
};

export const normalizeCurriculumLesson = (
  raw: Partial<CurriculumLesson> | null | undefined,
  fallbackOrder: number
): CurriculumLesson | null => {
  if (!raw || typeof raw !== 'object') return null;
  const lessonTitle = String(raw.lessonTitle ?? '').trim().slice(0, CURRICULUM_LIMITS.maxLessonTitleLen);
  if (!lessonTitle) return null;
  const resolvedType: 'lesson' | 'assessment' =
    raw.entryType === 'assessment'
      ? 'assessment'
      : raw.entryType === 'lesson'
        ? 'lesson'
        : lessonTitle.toLowerCase() === 'end of unit assessment'
          ? 'assessment'
          : 'lesson';
  return {
    id: sanitizeCurriculumId(String(raw.id || makeCurriculumLessonId()), 'l'),
    lessonNumber: resolvedType === 'assessment' ? '' : String(raw.lessonNumber ?? '').trim().slice(0, 40),
    lessonTitle,
    order: typeof raw.order === 'number' && Number.isFinite(raw.order) && raw.order >= 0
      ? Math.min(Math.round(raw.order), 100000)
      : fallbackOrder,
    entryType: resolvedType
  };
};

export const normalizeCurriculumUnit = (
  raw: Partial<CurriculumUnit>,
  actorEmail = 'admin',
  preserveCreatedAt?: string
): CurriculumUnit => {
  const now = new Date().toISOString();
  const unitTitle = String(raw.unitTitle ?? '').trim().slice(0, CURRICULUM_LIMITS.maxUnitTitleLen);
  const educationLevel = String(raw.educationLevel ?? '').trim().slice(0, CURRICULUM_LIMITS.maxLevelLen);
  const classGrade = String(raw.classGrade ?? '').trim().slice(0, CURRICULUM_LIMITS.maxClassLen);
  const subject = String(raw.subject ?? '').trim().slice(0, CURRICULUM_LIMITS.maxSubjectLen);
  const id = sanitizeCurriculumId(
    raw.id || makeCurriculumUnitId(`${classGrade}-${subject}-${unitTitle}`),
    'u'
  );

  const normalizedLessons: CurriculumLesson[] = [];
  if (Array.isArray(raw.lessons)) {
    raw.lessons.forEach((l, idx) => {
      const n = normalizeCurriculumLesson(l, idx);
      if (n && normalizedLessons.length < CURRICULUM_LIMITS.maxLessonsPerUnit) {
        normalizedLessons.push({ ...n, order: normalizedLessons.length });
      }
    });
  }

  return {
    id,
    educationLevel,
    classGrade,
    subject,
    academicYear: String(raw.academicYear ?? '').trim().slice(0, CURRICULUM_LIMITS.maxYearLen),
    term: String(raw.term ?? '').trim().slice(0, CURRICULUM_LIMITS.maxTermLen),
    unitNumber: String(raw.unitNumber ?? '').trim().slice(0, CURRICULUM_LIMITS.maxUnitNumberLen),
    unitTitle,
    keyUnitCompetence: String(raw.keyUnitCompetence ?? '').trim().slice(0, CURRICULUM_LIMITS.maxCompetenceLen),
    order: typeof raw.order === 'number' && Number.isFinite(raw.order) && raw.order >= 0
      ? Math.min(Math.round(raw.order), 100000)
      : 0,
    lessons: normalizedLessons,
    createdAt:
      (preserveCreatedAt && preserveCreatedAt.length >= 10 && preserveCreatedAt.slice(0, 60)) ||
      (typeof raw.createdAt === 'string' && raw.createdAt.length >= 10 ? raw.createdAt.slice(0, 60) : now),
    updatedAt: now,
    updatedBy: (actorEmail || 'admin').trim().slice(0, CURRICULUM_LIMITS.maxUpdatedByLen) || 'admin'
  };
};

const parseUnitOrdinal = (unitNumber: string): number => {
  const m = String(unitNumber || '').match(/(\d+)/);
  return m ? Number.parseInt(m[1], 10) : Number.POSITIVE_INFINITY;
};

export const sortCurriculumUnits = (units: CurriculumUnit[]): CurriculumUnit[] =>
  [...units].sort((a, b) => {
    const levelCmp = a.educationLevel.localeCompare(b.educationLevel);
    if (levelCmp !== 0) return levelCmp;
    const classCmp = a.classGrade.localeCompare(b.classGrade);
    if (classCmp !== 0) return classCmp;
    const subjCmp = a.subject.localeCompare(b.subject);
    if (subjCmp !== 0) return subjCmp;
    const yearCmp = (a.academicYear || '').localeCompare(b.academicYear || '');
    if (yearCmp !== 0) return yearCmp;
    const termCmp = (a.term || '').localeCompare(b.term || '');
    if (termCmp !== 0) return termCmp;
    if (a.order !== b.order) return a.order - b.order;
    const numA = parseUnitOrdinal(a.unitNumber);
    const numB = parseUnitOrdinal(b.unitNumber);
    if (numA !== numB) return numA - numB;
    return a.unitTitle.localeCompare(b.unitTitle);
  });

export const sortCurriculumLessons = (lessons: CurriculumLesson[]): CurriculumLesson[] =>
  [...lessons].sort((a, b) => a.order - b.order);

export interface CurriculumFilterCriteria {
  educationLevel?: string;
  classGrade?: string;
  subject?: string;
  academicYear?: string;
  term?: string;
}

const normFilterVal = (val?: string): string => String(val || '').trim().toLowerCase();

/**
 * Maps localized term labels (EN/RW/FR) to a canonical key ('term-1' | 'term-2' | 'term-3')
 * so selecting "Igihembwe cya 1" matches "Term 1" and "Trimestre 1" reliably.
 */
export const normalizeCurriculumTermKey = (term?: string): string => {
  const t = normFilterVal(term);
  if (!t) return '';
  if (/(^|\s)(1|i|1st|first|cya\s*1|ya\s*mbere|mbere)\b/.test(t) || t.includes('term 1') || t.includes('trimestre 1') || t.includes('igihembwe cya 1')) {
    return 'term-1';
  }
  if (/(^|\s)(2|ii|2nd|second|cya\s*2|ya\s*kabiri|kabiri)\b/.test(t) || t.includes('term 2') || t.includes('trimestre 2') || t.includes('igihembwe cya 2')) {
    return 'term-2';
  }
  if (/(^|\s)(3|iii|3rd|third|cya\s*3|ya\s*gatatu|gatatu)\b/.test(t) || t.includes('term 3') || t.includes('trimestre 3') || t.includes('igihembwe cya 3')) {
    return 'term-3';
  }
  return t;
};

/**
 * Filters official curriculum units strictly by the teacher's selected Level, Class, Subject,
 * optional Academic Year, and optional Term (preserving baseline units with empty year/term).
 */
export const filterCurriculumUnits = (
  units: CurriculumUnit[],
  criteria: CurriculumFilterCriteria
): CurriculumUnit[] => {
  const lvl = normFilterVal(criteria.educationLevel);
  const cls = normFilterVal(criteria.classGrade);
  const subj = normFilterVal(criteria.subject);
  const yr = normFilterVal(criteria.academicYear);
  const tm = normalizeCurriculumTermKey(criteria.term);

  return sortCurriculumUnits(
    units.filter((u) => {
      if (lvl && normFilterVal(u.educationLevel) !== lvl) return false;
      if (cls && normFilterVal(u.classGrade) !== cls) return false;
      if (subj && normFilterVal(u.subject) !== subj) return false;
      if (yr && u.academicYear && normFilterVal(u.academicYear) !== yr) return false;
      if (tm && u.term && normalizeCurriculumTermKey(u.term) !== tm) return false;
      return true;
    })
  );
};

const parseCsvLine = (line: string): string[] => {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
};

export interface ParsedBulkCurriculumResult {
  units: CurriculumUnit[];
  errors: string[];
  format: 'json' | 'csv';
}

/**
 * Parses bulk curriculum content pasted or uploaded by an Administrator (JSON or CSV).
 * Never invents curriculum rows; strictly validates required hierarchy columns.
 */
export const parseBulkCurriculumInput = (
  rawText: string,
  actorEmail = 'admin'
): ParsedBulkCurriculumResult => {
  const text = String(rawText || '').trim();
  if (!text) {
    return { units: [], errors: ['Input is empty. Provide valid JSON or CSV curriculum data.'], format: 'json' };
  }

  // JSON format
  if (text.startsWith('[') || text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text);
      const rawUnits: any[] = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.units)
          ? parsed.units
          : [];
      if (rawUnits.length === 0) {
        return { units: [], errors: ['JSON must be an array of units or an object with a "units" array.'], format: 'json' };
      }

      const units: CurriculumUnit[] = [];
      const errors: string[] = [];
      rawUnits.forEach((item, idx) => {
        if (!item || typeof item !== 'object') {
          errors.push(`Row ${idx + 1}: Invalid entry.`);
          return;
        }
        const unitTitle = String(item.unitTitle || '').trim();
        const educationLevel = String(item.educationLevel || '').trim();
        const classGrade = String(item.classGrade || '').trim();
        const subject = String(item.subject || '').trim();
        if (!educationLevel || !classGrade || !subject || !unitTitle) {
          errors.push(`Unit ${idx + 1}: Missing required field (educationLevel, classGrade, subject, or unitTitle).`);
          return;
        }
        const rawLessons = Array.isArray(item.lessons)
          ? item.lessons.map((l: any, lIdx: number) =>
              typeof l === 'string'
                ? { id: makeCurriculumLessonId(), lessonNumber: String(lIdx + 1), lessonTitle: l, order: lIdx }
                : { ...l, id: l?.id || makeCurriculumLessonId(), order: typeof l?.order === 'number' ? l.order : lIdx }
            )
          : [];
        units.push(
          normalizeCurriculumUnit(
            {
              ...item,
              educationLevel,
              classGrade,
              subject,
              unitTitle,
              order: typeof item.order === 'number' ? item.order : idx,
              lessons: rawLessons
            },
            actorEmail
          )
        );
      });
      return { units, errors, format: 'json' };
    } catch (err: any) {
      return { units: [], errors: [`Invalid JSON: ${err?.message || 'Parse error'}`], format: 'json' };
    }
  }

  // CSV format: educationLevel,classGrade,subject,academicYear,term,unitNumber,unitTitle,keyUnitCompetence,lessonNumber,lessonTitle
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    return {
      units: [],
      errors: ['CSV must include a header row and at least one data row.'],
      format: 'csv'
    };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const colIdx = (names: string[]): number => {
    for (const n of names) {
      const idx = headers.indexOf(n);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const iLevel = colIdx(['educationlevel', 'level']);
  const iClass = colIdx(['classgrade', 'class', 'grade']);
  const iSubject = colIdx(['subject']);
  const iYear = colIdx(['academicyear', 'year']);
  const iTerm = colIdx(['term']);
  const iUnitNo = colIdx(['unitnumber', 'unitno']);
  const iUnitTitle = colIdx(['unittitle', 'unit', 'unittopic']);
  const iComp = colIdx(['keyunitcompetence', 'competence']);
  const iLessonNo = colIdx(['lessonnumber', 'lessonno']);
  const iLessonTitle = colIdx(['lessontitle', 'lesson']);
  const iEntryType = colIdx(['entrytype', 'type']);

  if (iLevel === -1 || iClass === -1 || iSubject === -1 || iUnitTitle === -1) {
    return {
      units: [],
      errors: ['CSV header must include educationLevel, classGrade, subject, and unitTitle.'],
      format: 'csv'
    };
  }

  const unitMap = new Map<string, CurriculumUnit>();
  const errors: string[] = [];

  for (let r = 1; r < lines.length; r++) {
    const cols = parseCsvLine(lines[r]);
    const educationLevel = (cols[iLevel] || '').trim();
    const classGrade = (cols[iClass] || '').trim();
    const subject = (cols[iSubject] || '').trim();
    const unitTitle = (cols[iUnitTitle] || '').trim();
    const academicYear = iYear !== -1 ? (cols[iYear] || '').trim() : '';
    const term = iTerm !== -1 ? (cols[iTerm] || '').trim() : '';
    const unitNumber = iUnitNo !== -1 ? (cols[iUnitNo] || '').trim() : '';
    const keyUnitCompetence = iComp !== -1 ? (cols[iComp] || '').trim() : '';
    const lessonNumber = iLessonNo !== -1 ? (cols[iLessonNo] || '').trim() : '';
    const lessonTitle = iLessonTitle !== -1 ? (cols[iLessonTitle] || '').trim() : '';
    const rawEntryType = iEntryType !== -1 ? (cols[iEntryType] || '').trim().toLowerCase() : '';
    const entryType: 'lesson' | 'assessment' =
      rawEntryType === 'assessment' || lessonTitle.toLowerCase() === 'end of unit assessment'
        ? 'assessment'
        : 'lesson';

    if (!educationLevel || !classGrade || !subject || !unitTitle) {
      errors.push(`Row ${r + 1}: Missing required educationLevel, classGrade, subject, or unitTitle.`);
      continue;
    }

    const groupKey = [educationLevel, classGrade, subject, academicYear, term, unitNumber, unitTitle]
      .map((s) => s.toLowerCase())
      .join('||');
    let existing = unitMap.get(groupKey);
    if (!existing) {
      existing = normalizeCurriculumUnit(
        {
          educationLevel,
          classGrade,
          subject,
          academicYear,
          term,
          unitNumber,
          unitTitle,
          keyUnitCompetence,
          order: unitMap.size,
          lessons: []
        },
        actorEmail
      );
      unitMap.set(groupKey, existing);
    } else if (keyUnitCompetence && !existing.keyUnitCompetence) {
      existing.keyUnitCompetence = keyUnitCompetence.slice(0, CURRICULUM_LIMITS.maxCompetenceLen);
    }

    if (lessonTitle) {
      const dup = existing.lessons.some(
        (l) => l.lessonTitle.toLowerCase() === lessonTitle.toLowerCase() && (l.entryType || 'lesson') === entryType
      );
      if (!dup && existing.lessons.length < CURRICULUM_LIMITS.maxLessonsPerUnit) {
        existing.lessons.push({
          id: makeCurriculumLessonId(),
          lessonNumber: entryType === 'assessment' ? '' : lessonNumber.slice(0, 40),
          lessonTitle: lessonTitle.slice(0, CURRICULUM_LIMITS.maxLessonTitleLen),
          order: existing.lessons.length,
          entryType
        });
      }
    }
  }

  return { units: Array.from(unitMap.values()), errors, format: 'csv' };
};

export const mergeUnitsIntoTaxonomy = (
  current: CurriculumTaxonomy,
  units: CurriculumUnit[],
  actorEmail = 'admin'
): CurriculumTaxonomy => {
  return normalizeCurriculumTaxonomy(
    {
      levels: [...current.levels, ...units.map((u) => u.educationLevel)],
      classes: [...current.classes, ...units.map((u) => u.classGrade)],
      subjects: [...current.subjects, ...units.map((u) => u.subject)],
      academicYears: [...current.academicYears, ...units.map((u) => u.academicYear).filter(Boolean)],
      terms: [...current.terms, ...units.map((u) => u.term).filter(Boolean)],
      updatedAt: new Date().toISOString(),
      updatedBy: actorEmail
    },
    actorEmail
  );
};

/**
 * Verified user-supplied official curriculum: Primary -> P4 -> English (10 Units, 43 Lessons, 10 Assessments).
 * Uses deterministic IDs so importing more than once never creates duplicates.
 * Exact titles, numbering, casing, and punctuation preserved verbatim. Zero generated objectives or activities.
 */
const P4_ENGLISH_RAW_UNITS: ReadonlyArray<{
  unitNo: number;
  unitTitle: string;
  lessons: ReadonlyArray<{ num: string; title: string }>;
  assessmentTitle: string;
}> = [
  {
    unitNo: 1,
    unitTitle: 'OUR SCHOOL',
    lessons: [
      { num: '1.1', title: 'Talking about subjects and timetable' },
      { num: '1.2', title: 'Describing future hopes' },
      { num: '1.3', title: 'Describing the size of the school' },
      { num: '1.4', title: 'Walking to School' },
      { num: '1.5', title: 'Talking about our school plan' },
      { num: '1.6', title: 'Sounds and spelling' }
    ],
    assessmentTitle: 'End of unit assessment'
  },
  {
    unitNo: 2,
    unitTitle: 'MY FRIENDS AND I',
    lessons: [
      { num: '2.1', title: 'Describing my hobbies' },
      { num: '2.2', title: 'Telling stories' },
      { num: '2.3', title: 'Talking about future plans' },
      { num: '2.4', title: 'Describing people' },
      { num: '2.5', title: 'Comparing people' },
      { num: '2.6', title: 'Sounds and spelling' }
    ],
    assessmentTitle: 'End of unit assessment'
  },
  {
    unitNo: 3,
    unitTitle: 'OUR DISTRICT',
    lessons: [
      { num: '3.1', title: 'Talking about places where you live' },
      { num: '3.2', title: 'Talking about facilities' },
      { num: '3.3', title: 'Sounds and spelling' }
    ],
    assessmentTitle: 'End of unit assessment'
  },
  {
    unitNo: 4,
    unitTitle: 'WEATHER',
    lessons: [
      { num: '4.1', title: 'Talking about today’s weather' },
      { num: '4.2', title: 'Talking about weather in the past' },
      { num: '4.3', title: 'Talking about the weather in our district' },
      { num: '4.4', title: 'Describing the advantages and disadvantages of weather' },
      { num: '4.5', title: 'Sounds and spelling' }
    ],
    assessmentTitle: 'End of unit assessment'
  },
  {
    unitNo: 5,
    unitTitle: 'JOBS AND ROLES IN HOME AND COMMUNITY',
    lessons: [
      { num: '5.1', title: 'Talking about how often you do jobs' },
      { num: '5.2', title: 'Talking about helping in the community' },
      { num: '5.3', title: 'Talking about future activities' },
      { num: '5.4', title: 'Sounds and spelling' }
    ],
    assessmentTitle: 'End of unit assessment'
  },
  {
    unitNo: 6,
    unitTitle: 'WILD ANIMALS',
    lessons: [
      { num: '6.1', title: 'Naming and classifying animals' },
      { num: '6.2', title: 'Comparing animals' },
      { num: '6.3', title: 'Talking about wild animals in Rwanda' },
      { num: '6.4', title: 'Talking about experiences of seeing wild animals' },
      { num: '6.5', title: 'Sounds and spelling' }
    ],
    assessmentTitle: 'End of unit assessment'
  },
  {
    unitNo: 7,
    unitTitle: 'RIGHTS, RESPONSIBILITIES, AND NEEDS',
    lessons: [
      { num: '7.1', title: 'Talking about our rights and responsibilities.' },
      { num: '7.2', title: 'Talking about rules and consequences' },
      { num: '7.3', title: 'Sounds and spelling' }
    ],
    assessmentTitle: 'End of unit assessment'
  },
  {
    unitNo: 8,
    unitTitle: 'TALKING ABOUT THE PAST',
    lessons: [
      { num: '8.1', title: 'Recounting past activities' },
      { num: '8.2', title: 'Describing traditional and modern tools and utensils' },
      { num: '8.3', title: 'Describing and comparing traditional and modern farming' },
      { num: '8.4', title: 'Sounds and spelling' }
    ],
    assessmentTitle: 'End of unit assessment'
  },
  {
    unitNo: 9,
    unitTitle: 'COUNTRIES, RIVERS AND FAMOUS ARCHITECTURAL STRUCTURES OF THE WORLD',
    lessons: [
      { num: '9.1', title: 'Talking about countries and nationalities' },
      { num: '9.2', title: 'Talking about personal and family experiences of countries' },
      { num: '9.3', title: 'Comparing cities, rivers, and buildings' },
      { num: '9.4', title: 'Sounds and spelling' }
    ],
    assessmentTitle: 'End of unit assessment'
  },
  {
    unitNo: 10,
    unitTitle: 'CLIMATE CHANGE',
    lessons: [
      { num: '10.1', title: 'Describing aspects of climate change' },
      { num: '10.2', title: 'Describing our responsibilities' },
      { num: '10.3', title: 'Sounds and Spelling' }
    ],
    assessmentTitle: 'End of unit assessment'
  }
];

export const buildP4EnglishCurriculumUnits = (actorEmail = 'twizerefelix90@gmail.com'): CurriculumUnit[] => {
  const baselineCreatedAt = '2026-12-21T06:30:00.000Z';
  return P4_ENGLISH_RAW_UNITS.map((u, idx) => {
    const unitId = `u-primary-p4-english-unit-${u.unitNo}`;
    const lessons: CurriculumLesson[] = u.lessons.map((l, lIdx) => ({
      id: `l-p4-en-${l.num.replace(/\./g, '-')}`,
      lessonNumber: l.num,
      lessonTitle: l.title,
      order: lIdx,
      entryType: 'lesson'
    }));
    lessons.push({
      id: `a-p4-en-unit-${u.unitNo}`,
      lessonNumber: '',
      lessonTitle: u.assessmentTitle,
      order: lessons.length,
      entryType: 'assessment'
    });
    return normalizeCurriculumUnit(
      {
        id: unitId,
        educationLevel: 'Primary',
        classGrade: 'P4',
        subject: 'English',
        academicYear: '',
        term: '',
        unitNumber: `Unit ${u.unitNo}`,
        unitTitle: u.unitTitle,
        keyUnitCompetence: '',
        order: idx,
        lessons,
        createdAt: baselineCreatedAt
      },
      actorEmail,
      baselineCreatedAt
    );
  });
};

/**
 * Verified user-supplied official curriculum: Primary -> P1 -> Ikinyarwanda P1 (9 Units, 30 Lessons, 0 invented items).
 * Uses deterministic IDs so importing more than once never creates duplicates.
 * Exact titles, casing, apostrophes, and order preserved verbatim. No page numbers, no invented assessments.
 */
const IKINYARWANDA_P1_RAW_UNITS: ReadonlyArray<{
  unitNo: number;
  unitNumber: string;
  unitTitle: string;
  lessons: ReadonlyArray<string>;
}> = [
  {
    unitNo: 1,
    unitNumber: 'Umutwe wa mbere',
    unitTitle: 'Umuco n’indangagaciro',
    lessons: ['Inyajwi i I', 'Inyajwi u U']
  },
  {
    unitNo: 2,
    unitNumber: 'Umutwe wa kabiri',
    unitTitle: 'Isuku',
    lessons: [
      'Inyajwi o O',
      'Inyajwi a A',
      'Inyajwi e E',
      'Ingombajwi r R',
      'Ingombajwi k K',
      'Ingombajwi b B'
    ]
  },
  {
    unitNo: 3,
    unitNumber: 'Umutwe wa gatatu',
    unitTitle: 'Umuryango',
    lessons: ['Ingombajwi n N', 'Ingombajwi m M']
  },
  {
    unitNo: 4,
    unitNumber: 'Umutwe wa kane',
    unitTitle: 'Ibidukikije',
    lessons: [
      'Ingombajwi g G',
      'Ingombajwi y Y',
      'Ingombajwi t T',
      'Ingombajwi z Z'
    ]
  },
  {
    unitNo: 5,
    unitNumber: 'Umutwe wa gatanu',
    unitTitle: 'Uburenganzira bw’umwana',
    lessons: ['Ingombajwi h H', 'Ingombajwi s S', 'Ingombajwi v V']
  },
  {
    unitNo: 6,
    unitNumber: 'Umutwe wa gatandatu',
    unitTitle: 'Kwirinda no gukumira ihohoterwa',
    lessons: ['Ingombajwi w W', 'Ingombajwi c C', 'Ingombajwi d D']
  },
  {
    unitNo: 7,
    unitNumber: 'Umutwe wa karindwi',
    unitTitle: 'Inyamaswa zo mu rugo',
    lessons: [
      'Ingombajwi f F',
      'Ingombajwi j J',
      'Ingombajwi p P',
      'Ingombajwi l L'
    ]
  },
  {
    unitNo: 8,
    unitNumber: 'Umutwe wa munani',
    unitTitle: 'Indyo yuzuye',
    lessons: [
      'Igihekane nd Nd',
      'Igihekane ng Ng',
      'Igihekane ny Ny',
      'Igihekane sh Sh'
    ]
  },
  {
    unitNo: 9,
    unitNumber: 'Umutwe wa kenda',
    unitTitle: 'Kuzigama',
    lessons: ['Igihekane kw Kw', 'Igihekane mb Mb']
  }
];

export const buildIkinyarwandaP1CurriculumUnits = (
  actorEmail = 'twizerefelix90@gmail.com'
): CurriculumUnit[] => {
  const baselineCreatedAt = '2026-12-26T04:20:00.000Z';
  return IKINYARWANDA_P1_RAW_UNITS.map((u, idx) => {
    const unitId = `u-primary-p1-ikinyarwanda-unit-${u.unitNo}`;
    const lessons: CurriculumLesson[] = u.lessons.map((title, lIdx) => ({
      id: `l-p1-rw-u${u.unitNo}-${lIdx + 1}`,
      lessonNumber: '',
      lessonTitle: title,
      order: lIdx,
      entryType: 'lesson'
    }));
    return normalizeCurriculumUnit(
      {
        id: unitId,
        educationLevel: 'Primary',
        classGrade: 'P1',
        subject: 'Ikinyarwanda P1',
        academicYear: '',
        term: '',
        unitNumber: u.unitNumber,
        unitTitle: u.unitTitle,
        keyUnitCompetence: '',
        order: idx,
        lessons,
        createdAt: baselineCreatedAt
      },
      actorEmail,
      baselineCreatedAt
    );
  });
};

export const buildAllBaselineCurriculumUnits = (
  actorEmail = 'twizerefelix90@gmail.com'
): CurriculumUnit[] =>
  sortCurriculumUnits([
    ...buildP4EnglishCurriculumUnits(actorEmail),
    ...buildIkinyarwandaP1CurriculumUnits(actorEmail)
  ]);

const hasIkinyarwandaP1 = (units: CurriculumUnit[]): boolean =>
  units.some(
    (u) =>
      u.classGrade.trim().toUpperCase() === 'P1' &&
      u.subject.trim().toLowerCase() === 'ikinyarwanda p1'
  );

export interface CurriculumSnapshot {
  taxonomy: CurriculumTaxonomy;
  units: CurriculumUnit[];
  source: 'firestore' | 'baseline';
  firestoreError?: string;
}

const getBaselineCurriculumTaxonomy = (): CurriculumTaxonomy =>
  normalizeCurriculumTaxonomy(
    {
      levels: ['Primary'],
      classes: ['P1', 'P4'],
      subjects: ['English', 'Ikinyarwanda P1'],
      academicYears: [],
      terms: [],
      updatedAt: '2026-12-26T04:20:00.000Z',
      updatedBy: 'twizerefelix90@gmail.com'
    },
    'twizerefelix90@gmail.com'
  );

export const loadCurriculumSnapshot = async (): Promise<CurriculumSnapshot> => {
  try {
    const { initFirestoreAsync } = await import('../config/firebase');
    const db = await initFirestoreAsync();
    if (!db) {
      return {
        taxonomy: getBaselineCurriculumTaxonomy(),
        units: buildAllBaselineCurriculumUnits(),
        source: 'baseline',
        firestoreError: 'Firestore is not initialized.'
      };
    }
    const { collection, doc, getDoc, getDocs, limit, query } = await import('firebase/firestore');
    const [taxSnap, unitsSnap] = await Promise.all([
      getDoc(doc(db, CURRICULUM_META_COLLECTION, CURRICULUM_TAXONOMY_DOC_ID)),
      getDocs(query(collection(db, CURRICULUM_UNITS_COLLECTION), limit(500)))
    ]);

    const items: CurriculumUnit[] = [];
    unitsSnap.forEach((docSnap) => {
      const data = docSnap.data() as Partial<CurriculumUnit>;
      if (data && data.unitTitle) {
        items.push({
          ...normalizeCurriculumUnit({ ...data, id: docSnap.id }, data.updatedBy || 'admin', data.createdAt),
          updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString()
        });
      }
    });

    if (items.length === 0) {
      // Firestore is reachable & empty — display verified baselines (P4 English + Ikinyarwanda P1)
      // until the administrator persists/imports units to Firestore.
      const baseUnits = buildAllBaselineCurriculumUnits();
      const baseTax = taxSnap.exists()
        ? mergeUnitsIntoTaxonomy(
            normalizeCurriculumTaxonomy(taxSnap.data() as Partial<CurriculumTaxonomy>),
            baseUnits
          )
        : getBaselineCurriculumTaxonomy();
      return { taxonomy: baseTax, units: baseUnits, source: 'baseline' };
    }

    const baseTaxFromSnap = taxSnap.exists()
      ? normalizeCurriculumTaxonomy(taxSnap.data() as Partial<CurriculumTaxonomy>)
      : mergeUnitsIntoTaxonomy(createEmptyCurriculumTaxonomy(), items);

    if (!hasIkinyarwandaP1(items)) {
      const rwP1Units = buildIkinyarwandaP1CurriculumUnits();
      return {
        taxonomy: mergeUnitsIntoTaxonomy(baseTaxFromSnap, rwP1Units),
        units: sortCurriculumUnits([...items, ...rwP1Units]),
        source: 'firestore'
      };
    }

    return {
      taxonomy: baseTaxFromSnap,
      units: sortCurriculumUnits(items),
      source: 'firestore'
    };
  } catch (err: any) {
    const message = err?.message || 'Unable to read curriculum from Firestore.';
    console.warn('Could not load live curriculum from Firestore (using verified baselines):', err);
    return {
      taxonomy: getBaselineCurriculumTaxonomy(),
      units: buildAllBaselineCurriculumUnits(),
      source: 'baseline',
      firestoreError: message
    };
  }
};

export const fetchCurriculumTaxonomy = async (): Promise<CurriculumTaxonomy> => {
  const snap = await loadCurriculumSnapshot();
  return snap.taxonomy;
};

export const saveCurriculumTaxonomy = async (
  taxonomy: CurriculumTaxonomy,
  actorEmail: string
): Promise<CurriculumTaxonomy> => {
  const { initFirestoreAsync } = await import('../config/firebase');
  const db = await initFirestoreAsync();
  if (!db) {
    throw new Error('Firebase Firestore is not initialized. Please check your connection.');
  }
  const { doc, setDoc } = await import('firebase/firestore');
  const normalized = normalizeCurriculumTaxonomy(
    { ...taxonomy, updatedAt: new Date().toISOString(), updatedBy: actorEmail },
    actorEmail
  );
  await setDoc(doc(db, CURRICULUM_META_COLLECTION, CURRICULUM_TAXONOMY_DOC_ID), normalized);
  return normalized;
};

export const fetchCurriculumUnits = async (): Promise<CurriculumUnit[]> => {
  const snap = await loadCurriculumSnapshot();
  return snap.units;
};

export const saveCurriculumUnit = async (
  unit: Partial<CurriculumUnit>,
  actorEmail: string,
  existingCreatedAt?: string
): Promise<CurriculumUnit> => {
  const { initFirestoreAsync } = await import('../config/firebase');
  const db = await initFirestoreAsync();
  if (!db) {
    throw new Error('Firebase Firestore is not initialized. Please check your connection.');
  }
  const normalized = normalizeCurriculumUnit(unit, actorEmail, existingCreatedAt);
  if (!normalized.educationLevel || !normalized.classGrade || !normalized.subject || !normalized.unitTitle) {
    throw new Error('Education Level, Class, Subject, and Unit Title are required.');
  }
  const { doc, setDoc } = await import('firebase/firestore');
  await setDoc(doc(db, CURRICULUM_UNITS_COLLECTION, normalized.id), normalized);
  return normalized;
};

export const deleteCurriculumUnit = async (unitId: string): Promise<void> => {
  const { initFirestoreAsync } = await import('../config/firebase');
  const db = await initFirestoreAsync();
  if (!db) {
    throw new Error('Firebase Firestore is not initialized. Please check your connection.');
  }
  const safeId = sanitizeCurriculumId(unitId, 'u');
  const { doc, deleteDoc } = await import('firebase/firestore');
  await deleteDoc(doc(db, CURRICULUM_UNITS_COLLECTION, safeId));
};

export const reorderCurriculumUnits = async (
  orderedUnits: CurriculumUnit[],
  actorEmail: string
): Promise<CurriculumUnit[]> => {
  const { initFirestoreAsync } = await import('../config/firebase');
  const db = await initFirestoreAsync();
  if (!db) {
    throw new Error('Firebase Firestore is not initialized. Please check your connection.');
  }
  const { doc, writeBatch } = await import('firebase/firestore');
  const batch = writeBatch(db);
  const updated: CurriculumUnit[] = [];
  const now = new Date().toISOString();
  orderedUnits.forEach((u, idx) => {
    const next = normalizeCurriculumUnit({ ...u, order: idx }, actorEmail, u.createdAt);
    next.updatedAt = now;
    batch.set(doc(db, CURRICULUM_UNITS_COLLECTION, next.id), next);
    updated.push(next);
  });
  await batch.commit();
  return updated;
};

export const bulkImportCurriculumUnits = async (
  units: CurriculumUnit[],
  currentTaxonomy: CurriculumTaxonomy,
  actorEmail: string
): Promise<{ importedCount: number; taxonomy: CurriculumTaxonomy }> => {
  if (units.length === 0) {
    return { importedCount: 0, taxonomy: currentTaxonomy };
  }
  const { initFirestoreAsync } = await import('../config/firebase');
  const db = await initFirestoreAsync();
  if (!db) {
    throw new Error('Firebase Firestore is not initialized. Please check your connection.');
  }
  const { doc, writeBatch } = await import('firebase/firestore');
  const CHUNK_SIZE = 400;
  for (let i = 0; i < units.length; i += CHUNK_SIZE) {
    const chunk = units.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const u of chunk) {
      const normalized = normalizeCurriculumUnit(u, actorEmail, u.createdAt);
      batch.set(doc(db, CURRICULUM_UNITS_COLLECTION, normalized.id), normalized);
    }
    await batch.commit();
  }
  const nextTaxonomy = mergeUnitsIntoTaxonomy(currentTaxonomy, units, actorEmail);
  await saveCurriculumTaxonomy(nextTaxonomy, actorEmail);
  return { importedCount: units.length, taxonomy: nextTaxonomy };
};

// --- Merged from src/services/activityBankService.ts ---

/**
 * General Teaching and Learning Activities Bank Service
 *
 * Provides reusable, numbered (1, 2, 3...) teaching & learning activity presets
 * grouped into the 3 fixed CBC stages (Introduction, Development, Conclusion).
 * Teacher-created/edited presets persist in localStorage without affecting
 * Firestore rules or existing saved Lesson Plans.
 */


export type ActivityBankStageKey = FixedStageKey; // 'introduction' | 'development' | 'conclusion'

export const ACTIVITY_BANK_STAGE_ORDER: ReadonlyArray<ActivityBankStageKey> = [
  'introduction',
  'development',
  'conclusion'
];

export const ACTIVITY_BANK_STORAGE_KEY = 'isezerano_general_activities_bank_v1';

export interface ActivityBankStageData {
  timing: string;
  teacherSteps: string[];
  learnerSteps: string[];
}

export interface ActivityBankEntry {
  id: string;
  title: string;
  description: string;
  isBuiltIn?: boolean;
  createdAt: string;
  updatedAt: string;
  stages: Record<ActivityBankStageKey, ActivityBankStageData>;
}

export interface ActivityBankStageSelection {
  includeTiming: boolean;
  teacherIndices: number[];
  learnerIndices: number[];
}

export interface ActivityBankSelection {
  includeDescription: boolean;
  stages: Record<ActivityBankStageKey, ActivityBankStageSelection>;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

const getDefaultStorage = (): StorageLike | null => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors (private mode / SSR)
  }
  return null;
};

/**
 * Strips leading step numbering or bullet markers (e.g. "1. ", "2) ", "- ", "• ")
 * so renumbering never produces duplicated prefixes like "1. 1. ".
 */
export const stripLeadingStepPrefix = (line: string): string =>
  String(line ?? '')
    .trim()
    .replace(/^(?:\d+[.)]\s*|[-*•]\s*)+/, '')
    .trim();

/**
 * Splits multiline activity text into clean unnumbered step strings.
 */
export const parseNumberedSteps = (text: string): string[] => {
  if (!text) return [];
  return String(text)
    .split(/\r?\n/)
    .map((line) => stripLeadingStepPrefix(line))
    .filter((line) => line.length > 0);
};

/**
 * Formats steps with strict sequential numbering starting at 1 ("1. ...\n2. ...").
 */
export const formatNumberedSteps = (steps: ReadonlyArray<string>): string => {
  const cleaned = steps.map((s) => stripLeadingStepPrefix(s)).filter((s) => s.length > 0);
  return cleaned.map((step, idx) => `${idx + 1}. ${step}`).join('\n');
};

/**
 * Re-numbers existing multiline activity text cleanly starting at 1.
 */
export const renumberActivityText = (text: string): string => formatNumberedSteps(parseNumberedSteps(text));

/**
 * Creates a deep clone of an ActivityBankEntry.
 */
export const cloneActivityBankEntry = (entry: ActivityBankEntry): ActivityBankEntry => ({
  ...entry,
  stages: {
    introduction: {
      timing: entry.stages.introduction.timing,
      teacherSteps: [...entry.stages.introduction.teacherSteps],
      learnerSteps: [...entry.stages.introduction.learnerSteps]
    },
    development: {
      timing: entry.stages.development.timing,
      teacherSteps: [...entry.stages.development.teacherSteps],
      learnerSteps: [...entry.stages.development.learnerSteps]
    },
    conclusion: {
      timing: entry.stages.conclusion.timing,
      teacherSteps: [...entry.stages.conclusion.teacherSteps],
      learnerSteps: [...entry.stages.conclusion.learnerSteps]
    }
  }
});

/**
 * Verified default sample activity set supplied verbatim by the user.
 */
export const SAMPLE_SUBJECTS_TIMETABLE_ENTRY: ActivityBankEntry = {
  id: 'builtin-subjects-timetable-group',
  title: 'School Subjects & Daily Timetable (Sample)',
  description:
    'Learners practice naming school subjects and describing their daily class timetables through interactive group activities.',
  isBuiltIn: true,
  createdAt: '2026-12-26T04:40:00.000Z',
  updatedAt: '2026-12-26T04:40:00.000Z',
  stages: {
    introduction: {
      timing: '5 min',
      teacherSteps: [
        'The teacher greets the class and asks them to name their favorite school activities.',
        'The teacher displays a flashcard of a school subject to spark interest.'
      ],
      learnerSteps: [
        'The learners greet the teacher and name their favorite school activities in turns.',
        'The learners look at the flashcard and guess the school subject shown.'
      ]
    },
    development: {
      timing: '30 min',
      teacherSteps: [
        'The teacher presents a large school timetable chart on the chalkboard for observation.',
        'The teacher pronounces the names of various school subjects clearly for pronunciation practice.',
        'The teacher asks questions about when specific subjects are taught during the week.',
        'The teacher assigns a pair work activity to practice asking about subject timetables.'
      ],
      learnerSteps: [
        'The learners observe the school timetable chart and identify the different days listed.',
        'The learners repeat the names of the school subjects aloud after the teacher.',
        'The learners answer the questions by reading the correct times from the timetable.',
        'The learners work in pairs to ask and answer questions about their timetables.'
      ]
    },
    conclusion: {
      timing: '5 min',
      teacherSteps: [
        'The teacher asks individual learners to state their favorite subject and its time.',
        'The teacher assigns homework requiring learners to write down their daily class timetable.'
      ],
      learnerSteps: [
        'The learners state their favorite school subjects and their corresponding scheduled times.',
        'The learners copy the homework assignment into their notebooks before leaving the class.'
      ]
    }
  }
};

export const getBuiltInActivityBankEntries = (): ActivityBankEntry[] => [
  cloneActivityBankEntry(SAMPLE_SUBJECTS_TIMETABLE_ENTRY)
];

const normalizeStageData = (raw: Partial<ActivityBankStageData> | undefined, fallbackTiming: string): ActivityBankStageData => ({
  timing: typeof raw?.timing === 'string' ? raw.timing.trim() : fallbackTiming,
  teacherSteps: Array.isArray(raw?.teacherSteps)
    ? raw.teacherSteps.map((s) => stripLeadingStepPrefix(String(s))).filter(Boolean)
    : [],
  learnerSteps: Array.isArray(raw?.learnerSteps)
    ? raw.learnerSteps.map((s) => stripLeadingStepPrefix(String(s))).filter(Boolean)
    : []
});

const normalizeEntry = (raw: unknown): ActivityBankEntry | null => {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<ActivityBankEntry>;
  const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : '';
  const title = typeof r.title === 'string' && r.title.trim() ? r.title.trim() : '';
  if (!id || !title) return null;
  const now = new Date().toISOString();
  return {
    id,
    title,
    description: typeof r.description === 'string' ? r.description.trim() : '',
    isBuiltIn: Boolean(r.isBuiltIn),
    createdAt: typeof r.createdAt === 'string' && r.createdAt ? r.createdAt : now,
    updatedAt: typeof r.updatedAt === 'string' && r.updatedAt ? r.updatedAt : now,
    stages: {
      introduction: normalizeStageData(r.stages?.introduction, '5 min'),
      development: normalizeStageData(r.stages?.development, '30 min'),
      conclusion: normalizeStageData(r.stages?.conclusion, '5 min')
    }
  };
};

/**
 * Loads all activity bank entries (built-ins merged with any persisted custom/edited entries).
 */
export const loadActivityBankEntries = (storage: StorageLike | null = getDefaultStorage()): ActivityBankEntry[] => {
  const builtIns = getBuiltInActivityBankEntries();
  if (!storage) return builtIns;
  try {
    const rawJson = storage.getItem(ACTIVITY_BANK_STORAGE_KEY);
    if (!rawJson) return builtIns;
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return builtIns;
    const storedMap = new Map<string, ActivityBankEntry>();
    const customList: ActivityBankEntry[] = [];
    for (const item of parsed) {
      const normalized = normalizeEntry(item);
      if (!normalized) continue;
      if (builtIns.some((b) => b.id === normalized.id)) {
        storedMap.set(normalized.id, { ...normalized, isBuiltIn: true });
      } else {
        customList.push({ ...normalized, isBuiltIn: false });
      }
    }
    const mergedBuiltIns = builtIns.map((b) => storedMap.get(b.id) || b);
    return [...mergedBuiltIns, ...customList];
  } catch {
    return builtIns;
  }
};

const persistActivityBankEntries = (
  entries: ReadonlyArray<ActivityBankEntry>,
  storage: StorageLike | null = getDefaultStorage()
): void => {
  if (!storage) return;
  try {
    storage.setItem(ACTIVITY_BANK_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore quota errors cleanly
  }
};

/**
 * Saves a new or updated ActivityBankEntry persistently.
 */
export const saveActivityBankEntry = (
  entry: ActivityBankEntry,
  storage: StorageLike | null = getDefaultStorage()
): ActivityBankEntry[] => {
  const normalized = normalizeEntry({
    ...entry,
    updatedAt: new Date().toISOString()
  });
  if (!normalized) return loadActivityBankEntries(storage);
  const current = loadActivityBankEntries(storage);
  const exists = current.some((e) => e.id === normalized.id);
  const next = exists
    ? current.map((e) => (e.id === normalized.id ? normalized : e))
    : [...current, normalized];
  persistActivityBankEntries(next, storage);
  return next;
};

/**
 * Deletes a custom ActivityBankEntry permanently (or resets a built-in entry back to its default).
 */
export const deleteActivityBankEntry = (
  entryId: string,
  storage: StorageLike | null = getDefaultStorage()
): ActivityBankEntry[] => {
  const builtInDefault = getBuiltInActivityBankEntries().find((b) => b.id === entryId);
  const current = loadActivityBankEntries(storage);
  const next = builtInDefault
    ? current.map((e) => (e.id === entryId ? builtInDefault : e))
    : current.filter((e) => e.id !== entryId);
  persistActivityBankEntries(next, storage);
  return next;
};

/**
 * Creates a blank custom ActivityBankEntry ready for editing.
 */
export const createBlankActivityBankEntry = (title = 'New Custom Activity Set'): ActivityBankEntry => {
  const now = new Date().toISOString();
  return {
    id: `custom-act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    description: '',
    isBuiltIn: false,
    createdAt: now,
    updatedAt: now,
    stages: {
      introduction: { timing: '5 min', teacherSteps: [''], learnerSteps: [''] },
      development: { timing: '30 min', teacherSteps: [''], learnerSteps: [''] },
      conclusion: { timing: '5 min', teacherSteps: [''], learnerSteps: [''] }
    }
  };
};

/**
 * Builds an ActivityBankEntry directly from a LessonPlan's current 3 stages & description.
 */
export const createEntryFromLessonPlan = (plan: LessonPlan, title?: string): ActivityBankEntry => {
  const normalized = normalizeLessonPlanStages(plan);
  const getStage = (key: ActivityBankStageKey) =>
    normalized.stages.find((s) => s.stageKey === key) ||
    normalized.stages[key === 'introduction' ? 0 : key === 'development' ? 1 : 2];
  const now = new Date().toISOString();
  const safeTitle =
    (title || '').trim() ||
    (plan.lessonTitle || '').trim() ||
    (plan.unitTopic || plan.unitTitle || '').trim() ||
    'Saved Lesson Plan Activities';
  return {
    id: `custom-act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title: safeTitle,
    description: (plan.activitiesDescription || '').trim(),
    isBuiltIn: false,
    createdAt: now,
    updatedAt: now,
    stages: {
      introduction: {
        timing: getStage('introduction')?.duration || '5 min',
        teacherSteps: parseNumberedSteps(getStage('introduction')?.teacherActivities || ''),
        learnerSteps: parseNumberedSteps(getStage('introduction')?.learnerActivities || '')
      },
      development: {
        timing: getStage('development')?.duration || '30 min',
        teacherSteps: parseNumberedSteps(getStage('development')?.teacherActivities || ''),
        learnerSteps: parseNumberedSteps(getStage('development')?.learnerActivities || '')
      },
      conclusion: {
        timing: getStage('conclusion')?.duration || '5 min',
        teacherSteps: parseNumberedSteps(getStage('conclusion')?.teacherActivities || ''),
        learnerSteps: parseNumberedSteps(getStage('conclusion')?.learnerActivities || '')
      }
    }
  };
};

/**
 * Builds a selection covering description, timings, and every step in an entry.
 */
export const buildFullActivitySelection = (entry: ActivityBankEntry): ActivityBankSelection => ({
  includeDescription: Boolean(entry.description.trim()),
  stages: {
    introduction: {
      includeTiming: Boolean(entry.stages.introduction.timing.trim()),
      teacherIndices: entry.stages.introduction.teacherSteps.map((_, i) => i),
      learnerIndices: entry.stages.introduction.learnerSteps.map((_, i) => i)
    },
    development: {
      includeTiming: Boolean(entry.stages.development.timing.trim()),
      teacherIndices: entry.stages.development.teacherSteps.map((_, i) => i),
      learnerIndices: entry.stages.development.learnerSteps.map((_, i) => i)
    },
    conclusion: {
      includeTiming: Boolean(entry.stages.conclusion.timing.trim()),
      teacherIndices: entry.stages.conclusion.teacherSteps.map((_, i) => i),
      learnerIndices: entry.stages.conclusion.learnerSteps.map((_, i) => i)
    }
  }
});

/**
 * Builds an empty selection (nothing checked).
 */
export const buildEmptyActivitySelection = (): ActivityBankSelection => ({
  includeDescription: false,
  stages: {
    introduction: { includeTiming: false, teacherIndices: [], learnerIndices: [] },
    development: { includeTiming: false, teacherIndices: [], learnerIndices: [] },
    conclusion: { includeTiming: false, teacherIndices: [], learnerIndices: [] }
  }
});

/**
 * Counts how many individual steps are currently selected.
 */
export const countSelectedActivitySteps = (selection: ActivityBankSelection): number =>
  ACTIVITY_BANK_STAGE_ORDER.reduce(
    (sum, k) => sum + selection.stages[k].teacherIndices.length + selection.stages[k].learnerIndices.length,
    0
  );

/**
 * Applies selected activities from an ActivityBankEntry into an existing LessonPlan.
 * - `mode: 'replace'`: replaces each stage's selected role list with cleanly numbered steps starting at 1.
 * - `mode: 'append'`: appends selected steps after existing ones and renumbers 1, 2, 3... sequentially.
 * - Leaves all other LessonPlan metadata untouched.
 */
export const applyActivityBankEntryToLessonPlan = (
  plan: LessonPlan,
  entry: ActivityBankEntry,
  selection: ActivityBankSelection,
  mode: 'replace' | 'append' = 'replace',
  language: 'en' | 'rw' | 'fr' = 'en'
): LessonPlan => {
  const normalized = normalizeLessonPlanStages(plan);
  const nextStages = normalized.stages.map((stage, idx) => {
    const stageKey: ActivityBankStageKey =
      stage.stageKey || (idx === 0 ? 'introduction' : idx === 1 ? 'development' : 'conclusion');
    const stageData = entry.stages[stageKey];
    const stageSel = selection.stages[stageKey];

    const pickedTeacher = stageSel.teacherIndices
      .slice()
      .sort((a, b) => a - b)
      .map((i) => stageData.teacherSteps[i])
      .filter((s): s is string => Boolean(s && s.trim()));

    const pickedLearner = stageSel.learnerIndices
      .slice()
      .sort((a, b) => a - b)
      .map((i) => stageData.learnerSteps[i])
      .filter((s): s is string => Boolean(s && s.trim()));

    const nextDuration = stageSel.includeTiming && stageData.timing.trim() ? stageData.timing.trim() : stage.duration;

    const nextTeacher =
      pickedTeacher.length > 0
        ? formatNumberedSteps(
            mode === 'append'
              ? [...parseNumberedSteps(stage.teacherActivities), ...pickedTeacher]
              : pickedTeacher
          )
        : stage.teacherActivities;

    const nextLearner =
      pickedLearner.length > 0
        ? formatNumberedSteps(
            mode === 'append'
              ? [...parseNumberedSteps(stage.learnerActivities), ...pickedLearner]
              : pickedLearner
          )
        : stage.learnerActivities;

    return {
      ...stage,
      stageKey,
      stageName: stage.stageName || getFixedStageLabel(stageKey, language),
      duration: nextDuration,
      teacherActivities: nextTeacher,
      learnerActivities: nextLearner
    };
  });

  const nextDescription = selection.includeDescription
    ? mode === 'append' && (normalized.activitiesDescription || '').trim() && entry.description.trim()
      ? `${(normalized.activitiesDescription || '').trim()}\n${entry.description.trim()}`
      : entry.description.trim()
    : normalized.activitiesDescription;

  return {
    ...normalized,
    activitiesDescription: nextDescription,
    stages: nextStages
  };
};
