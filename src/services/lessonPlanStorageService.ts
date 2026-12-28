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
  specialNeedsCategories?: SpecialNeedsSelection[]; // Structured SEN category selections and learner counts (>= 1)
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
  language?: 'en' | 'rw' | 'fr' | 'sw';
  sourceLanguage?: 'en' | 'rw' | 'fr' | 'sw';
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
  lang: 'en' | 'rw' | 'fr' | 'sw' | 'bi' = 'en'
): string => {
  if (stageKey === 'introduction') {
    if (lang === 'rw') return 'Intangiriro';
    if (lang === 'fr') return 'Introduction';
    if (lang === 'sw') return 'Utangulizi';
    if (lang === 'bi') return 'Introduction / Intangiriro';
    return 'Introduction';
  }
  if (stageKey === 'development') {
    if (lang === 'rw') return 'Isomo nyirizina';
    if (lang === 'fr') return 'Développement';
    if (lang === 'sw') return 'Uendelezaji';
    if (lang === 'bi') return 'Development / Isomo nyirizina';
    return 'Development';
  }
  if (lang === 'rw') return 'Umusuzo';
  if (lang === 'fr') return 'Conclusion';
  if (lang === 'sw') return 'Hitimisho';
  if (lang === 'bi') return 'Conclusion / Umusuzo';
  return 'Conclusion';
};

export const createDefaultThreeStages = (
  lang: 'en' | 'rw' | 'fr' | 'sw' = 'en',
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
  if (/intro|intangiriro|utangulizi|warm[- ]?up|starter|hook/.test(name)) return 'introduction';
  if (/conclu|umusuzo|umwanzuro|hitimisho|summary|wrap[- ]?up|eval|isuzuma|tathmini|closing|plenary/.test(name)) {
    return 'conclusion';
  }
  if (/develop|isomo nyirizina|uendelezaji|d[ée]velop|body|main|practice|applic|activity|exploration/.test(name)) {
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
  lang: 'en' | 'rw' | 'fr' | 'sw' = 'en',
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
  const lang: 'en' | 'rw' | 'fr' | 'sw' =
    plan.language === 'rw' || plan.language === 'fr' || plan.language === 'sw'
      ? plan.language
      : 'en';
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
  language?: 'en' | 'rw' | 'fr' | 'sw';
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
  const subjectLower = subject.trim().toLowerCase();
  const topicLower = topicOrTitle.toLowerCase();
  const gradeUpper = classGrade.trim().toUpperCase();

  // Subject language takes strict precedence so activities never mix languages.
  const lessonLang: 'rw' | 'en' | 'fr' | 'sw' =
    subjectLower.includes('ikinyarwanda') || subjectLower.includes('kinyarwanda')
      ? 'rw'
      : subjectLower.includes('kiswahili') || subjectLower.includes('swahili')
        ? 'sw'
        : subjectLower.includes('english') || subjectLower.includes('icyongereza')
          ? 'en'
          : subjectLower.includes('français') || subjectLower.includes('francais') || subjectLower.includes('french')
            ? 'fr'
            : language === 'rw'
              ? 'rw'
              : language === 'fr'
                ? 'fr'
                : language === 'sw'
                  ? 'sw'
                  : 'en';

  const isKinyarwanda = lessonLang === 'rw';
  const isFrench = lessonLang === 'fr';
  const isKiswahili = lessonLang === 'sw';
  const isLowerPrimary = /^(P1|P2|P3)$/i.test(gradeUpper);
  const isAssessmentTopic =
    topicLower.includes('isuzuma') ||
    topicLower.includes('end of unit assessment') ||
    topicLower.includes('assessment') ||
    topicLower.includes('évaluation') ||
    topicLower.includes('tathmini');
  const isMathSubject =
    subjectLower.includes('math') ||
    subjectLower.includes('imibare') ||
    subjectLower.includes('mathématique');
  const isScienceSubject =
    subjectLower.includes('science') ||
    subjectLower.includes('set') ||
    subjectLower.includes('physics') ||
    subjectLower.includes('chemistry') ||
    subjectLower.includes('biology') ||
    subjectLower.includes('siyansi');
  const isRwPhonicsTopic =
    isKinyarwanda &&
    /(inyajwi|ingombajwi|igihekane)/i.test(topicOrTitle);

  // Extract clean phonics sound label (e.g., "bw/Bw", "i I", "r R") if present
  const phonicsMatch = topicOrTitle.match(/(?:inyajwi|ingombajwi|igihekane)\s+(.+)$/i);
  const phonicsSound = phonicsMatch ? phonicsMatch[1].trim() : topicOrTitle;

  const formatNumbered = (items: ReadonlyArray<string>): string =>
    items.map((step, i) => `${i + 1}. ${step}`).join('\n');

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

  const isIkinyarwandaP2 = gradeUpper === 'P2' && isKinyarwanda;
  const isIkinyarwandaP1 = gradeUpper === 'P1' && isKinyarwanda;

  if (isIkinyarwandaP2) {
    keyCompetence = `Gusoma, kwandika no gukoresha neza ${topicOrTitle} mu magambo no mu nteruro ngufi bijyanye n'ubuzima bwa buri munsi bwa P2. (Icyitegererezo gishobora guhindurwa n'umwarimu)`;
    objectives =
      `Abanyeshuri bazaba bashobora gutahura no kuvuga neza amajwi cyangwa imyitozo yerekeye ${topicOrTitle}.\n` +
      `Abanyeshuri bazaba bashobora gusoma no kwandika neza imigemo, amagambo n'interuro ngufi birimo ${topicOrTitle}.\n` +
      `Abanyeshuri bazaba bashobora kugaragaza ubwitange, gukorana n'abandi no kubahana mu matsinda.`;
    materials = `Igitabo cy'umunyeshuri (Ikinyarwanda P2, REB 2023), amakarita y'imigemo n'amagambo, ibishushanyo, ikibaho, ingwa n'amakaye y'abanyeshuri.`;
    references = `Ikinyarwanda – Igitabo cy'umunyeshuri, Umwaka wa kabiri w'amashuri abanza, Icapwa rya kabiri (REB, 2023).`;
    specialNeeds = `Abanyeshuri bafite intege nke mu gusoma no kwandika bahabwa ubufasha bwihariye bwo kuvuga no kwandika imigemo buhoro buhoro bafashijwe n'umwarimu na bagenzi babo.`;
    evaluation = `Isuzuma rya nyuma y'isomo ryerekanwa n'uburyo abanyeshuri basoma kandi bakandika amagambo n'interuro bijyanye na ${topicOrTitle}. Abafite ingorane bazahabwa imyitozo y'ubufasha.`;
  } else if (isIkinyarwandaP1) {
    keyCompetence = `Gutahura, gusoma no kwandika neza ${topicOrTitle} mu migemo no mu magambo y'ibanze ya P1.`;
    objectives =
      `Abanyeshuri bazaba bashobora kumenya isura n'ijwi rya ${topicOrTitle} no kubitandukanya n'andi majwi.\n` +
      `Abanyeshuri bazaba bashobora gusoma no kwandika neza ${topicOrTitle} mu migemo n'amagambo magufi.\n` +
      `Abanyeshuri bazaba bashobora kwitabira isomo neza, gushishikara no gufashanya na bagenzi babo.`;
    materials = `Igitabo cy'umunyeshuri (Ikinyarwanda P1), amakarita y'inyuguti n'imigemo, ibishushanyo, ikibaho, ingwa n'amakaye.`;
    references = `Integanyanyigisho y'Ikinyarwanda P1 (REB), Igitabo cy'umwarimu n'icy'umunyeshuri.`;
    specialNeeds = `Abana bagifite imbogamizi mu kumenya amajwi n'inyuguti bahabwa amakarita manini, ubufasha bwa hafi no kwimenyereza mu matsinda mato.`;
    evaluation = `Abanyeshuri bageze ku ntego basoma kandi bakandika ${topicOrTitle} neza. Abafite intege nke bazahabwa imyitozo yo gusubiramo.`;
  } else if (isKinyarwanda) {
    keyCompetence = `Gushyira mu bikorwa ubumenyi n'ubushobozi bwerekeye ${topicOrTitle} mu buzima bwa buri munsi no gukemura ibibazo bijyanye nabyo.`;
    objectives =
      `Abanyeshuri bazaba bashobora gusobanura neza ibyerekeye ${topicOrTitle}.\n` +
      `Abanyeshuri bazaba bashobora kugaragaza, gusesengura no gukoresha ubumenyi bwa ${topicOrTitle} mu gukora imyitozo.\n` +
      `Abanyeshuri bazaba bashobora kugaragaza umwete, ubufatanye no kubahana mu matsinda y'abanyeshuri.`;
    materials = `Igitabo cy'umunyeshuri, ikibaho, ingwa, amafoto cyangwa ibishushanyo bisobanura ${topicOrTitle}, n'ibikoresho bifatika.`;
    references = `Integanyanyigisho y'u Rwanda (REB / MINEDUC), Igitabo cy'umwarimu n'icy'umunyeshuri, n'inkoranyamagambo.`;
    specialNeeds = `Abanyeshuri bafite intege nke mu gusoma no kwandika barahabwa ubufasha bwite no kwegerezwa bagenzi babo babafasha mu matsinda.`;
    evaluation = `Abanyeshuri hafi ya bose bageze ku ntego y'isomo. Bashoboye gusobanura neza ${topicOrTitle} no gukora imyitozo bahawe. Abanyeshuri bake bagize ingorane bazongera gufashwa mu myitozo yo gukomeza.`;
  } else if (isFrench) {
    keyCompetence = `Appliquer les compétences et concepts relatifs à « ${topicOrTitle} » dans la résolution de problèmes du quotidien.`;
    objectives =
      `Les apprenants seront capables de définir et d'expliquer clairement les notions liées à ${topicOrTitle}.\n` +
      `Les apprenants seront capables d'analyser et de résoudre avec précision les activités liées à ${topicOrTitle}.\n` +
      `Les apprenants seront capables de faire preuve de collaboration, d'écoute active et de respect mutuel lors du travail en groupe.`;
    materials = `Manuel de l'élève, tableau noir, craie, fiches pédagogiques illustrées, matériel concret.`;
    references = `Programme national CBC (REB / MINEDUC), Guide de l'enseignant et livre de l'élève.`;
    specialNeeds = `Les apprenants ayant des difficultés d'apprentissage bénéficient d'un soutien personnalisé et sont intégrés au sein de groupes hétérogènes.`;
    evaluation = `La majorité des apprenants ont atteint les objectifs pédagogiques. Ils ont participé activement aux activités sur ${topicOrTitle}. Une remédiation ciblée sera proposée aux élèves en difficulté.`;
  } else if (isKiswahili) {
    keyCompetence = `Kutumia maarifa na stadi kuhusu "${topicOrTitle}" katika mazingira halisi na utatuzi wa matatizo ya kila siku.`;
    objectives =
      `Wanafunzi wataweza kutambua, kueleza na kufafanua dhana kuu za ${topicOrTitle}.\n` +
      `Wanafunzi wataweza kutumia na kuonyesha stadi zinazohusiana na ${topicOrTitle} kupitia mazoezi ya vitendo.\n` +
      `Wanafunzi wataweza kujibu maswali kuhusu ${topicOrTitle} kwa usahihi huku wakishirikiana kwa heshima na wenzao.`;
    materials = `Kitabu cha mwanafunzi, ubao, chaki, chati, picha za maelezo, kadi za maneno na vifaa halisi vya darasani.`;
    references = `Mtaala wa Rwanda Unaolenga Umahiri (MINEDUC / REB), Mwongozo wa Mwalimu na Kitabu cha Mwanafunzi.`;
    specialNeeds = `Wanafunzi wenye changamoto za kujifunza hupewa usaidizi wa karibu kutoka kwa mwalimu na hushirikishwa na wenzao katika vikundi vyenye uwezo mseto.`;
    evaluation = `Wanafunzi wengi walifikia malengo ya somo kwa kukamilisha vizuri shughuli kuhusu ${topicOrTitle}. Wale wanaohitaji msaada wa ziada watapewa mazoezi ya marudio.`;
  } else {
    keyCompetence = `Apply foundational concepts and skills related to "${topicOrTitle}" in practical situations and problem-solving scenarios.`;
    objectives =
      `Learners will be able to identify, describe, and explain the key concepts of ${topicOrTitle}.\n` +
      `Learners will be able to apply and demonstrate the skills involved in ${topicOrTitle} through guided practice.\n` +
      `Learners will be able to answer questions about ${topicOrTitle} accurately while collaborating respectfully with peers.`;
    materials = `Student's Book, chalkboard, chalk/markers, charts, illustrative diagrams, flashcards, and local concrete realia.`;
    references = `Rwanda Competence-Based Curriculum Syllabus (MINEDUC / REB), Teacher's Guide and Student's Textbooks.`;
    specialNeeds = `Learners with learning difficulties are assigned supportive peers in mixed-ability groups and receive scaffolded instructions from the teacher.`;
    evaluation = `The vast majority of learners achieved the lesson objectives by successfully completing the tasks on ${topicOrTitle}. Follow-up remedial support will be provided during the practice session.`;
  }

  // Build stage-numbered activities (strictly single-language per subject, >= 8 distinct paired Development steps)
  let introTeacher: string[];
  let introLearner: string[];
  let devTeacher: string[];
  let devLearner: string[];
  let concTeacher: string[];
  let concLearner: string[];

  if (isKinyarwanda) {
    const sampleNote = isIkinyarwandaP2 ? ' (Icyitegererezo gishobora guhindurwa)' : '';
    introTeacher = [
      `Gusuhuza abanyeshuri no kugenzura isuku y'ishuri n'ubwitabire.`,
      `Kubaza ibibazo byibutsa isomo riheruka bifitanye isano na ${topicOrTitle}.`,
      `Kwerekana ishusho cyangwa ikarita igaragaza ${topicOrTitle} no gutangaza umutwe n'intego z'isomo.${sampleNote}`
    ];
    introLearner = [
      `Gusubiza indamutso y'umwarimu no kwitegura gutangira isomo.`,
      `Gusubiza mu magambo ibibazo byibutsa isomo ryashize.`,
      `Kwitegereza ibikoresho byerekanwe no kuvuga icyo babona ku nsanganyamatsiko ya ${topicOrTitle}.`
    ];

    if (isAssessmentTopic) {
      devTeacher = [
        `Gusobanurira abanyeshuri intego n'amabwiriza y'isuzuma rya ${topicOrTitle}.`,
        `Kwereka abanyeshuri uburyo bwo gukora buri mwitozo akoresheje urugero rumwe ku kibaho.`,
        `Gutanga impapuro cyangwa kugaragaza ibibazo byo gusoma, kwandika no kumva byateguwe.`,
        `Kubaza ibibazo bisuzuma ko buri munyeshuri yumvise neza amabwiriza mbere yo gutangira.`,
        `Kugenzura ko abanyeshuri bose bakora ku giti cyabo nta kwigana no guha ubufasha abafite ibibazo byihariye.`,
        `Gukusanya imyitozo yakozwe cyangwa gutoza abanyeshuri gusuzumirana ibisubizo mu matsinda.`,
        `Gukosora ibibazo ku kibaho asobanura ibisubizo bikwiye kuri buri gice cy'isuzuma.`,
        `Gutanga amanota, ibitekerezo byubaka no gutegura imyitozo y'ubufasha ku bagize ingorane.`
      ];
      devLearner = [
        `Gutega amatwi amabwiriza y'isuzuma ryerekeye ${topicOrTitle}.`,
        `Gukurikirana urugero umwarimu yerekanye ku kibaho no kumenya uko basubiza.`,
        `Kwakira ibibazo by'isuzuma no kubisoma bitonze.`,
        `Kubaza ikibazo cyo gusobanuza ahantu batasobanukiwe neza mbere yo gutangira.`,
        `Gukora imyitozo yose ku giti cyabo bagaragaza ubumenyi bize mu mutwe.`,
        `Gusangira cyangwa gusuzumana ibisubizo na bagenzi babo bakurikije amabwiriza.`,
        `Gukurikirana ikosora ku kibaho no gukosora amakosa mu makaye yabo.`,
        `Kwakira inama z'umwarimu no kwitoza ku bibazo byabagoye.`
      ];
    } else if (isRwPhonicsTopic) {
      const levelPractice = isIkinyarwandaP1
        ? `Gutoza abanyeshuri kwandika ${phonicsSound} mu kirere, ku meza no mu makaye bafata ikaramu neza.`
        : `Gutoza abanyeshuri kwandika neza amagambo n'interuro ngufi birimo ${phonicsSound} mu makaye yabo.`;
      devTeacher = [
        `Kwereka abanyeshuri amakarita n'ishusho irimo ijwi ${phonicsSound} no kurivuga neza inshuro nyinshi.`,
        `Kwandika ${phonicsSound} mu nyuguti nto n'inkuru ku kibaho asobanura uko gisomwa n'uko cyandikwa.`,
        `Kwerekana uko ${phonicsSound} gihuza n'inyajwi cyangwa kigakora imigemo n'amagambo y'umwimerere.`,
        `Kubaza abanyeshuri ibibazo bibafasha gutahura amagambo basanzwe bazi arimo ${phonicsSound}.`,
        `Kwereka abanyeshuri uko bakora umwitozo wo gutandukanya no gusoma imigemo irimo ${phonicsSound}.`,
        `Gushyira abanyeshuri mu matsinda cyangwa babiri babiri, abaha amakarita yo gukora no gusoma amagambo.`,
        `${levelPractice} Kuzenguruka agenzura kandi afasha abafite intege nke.`,
        `Gusaba abanyeshuri gusoma ibyo bakoze ku kibaho, gukosora amakosa no gutanga ibitekerezo bishimira umuhate wabo.`
      ];
      devLearner = [
        `Kwitegereza ishusho n'amakarita no gutega amatwi uko umwarimu avuga ${phonicsSound}.`,
        `Gusubiramo uko ${phonicsSound} kivugwa no kwitegereza imiterere y'inyuguti ku kibaho.`,
        `Gusoma imigemo n'amagambo birimo ${phonicsSound} hamwe n'umwarimu mu ijwi riranguruye.`,
        `Gusubiza ibibazo batanga ingero z'andi magambo bazi arimo ${phonicsSound}.`,
        `Gukurikirana urugero rw'umwitozo no gutahura ${phonicsSound} mu magambo yatanzwe.`,
        `Gufatanya mu matsinda cyangwa babiri babiri bapanga amakarita bagasoma amagambo arimo ${phonicsSound}.`,
        `Kwandika ${phonicsSound}, imigemo n'amagambo cyangwa interuro mu makaye yabo bita ku mukono mwiza.`,
        `Gusomera ishuri ibyo bagezeho, gusubiza ibibazo no gukosora aho bibeshye.`
      ];
    } else {
      devTeacher = [
        `Gutangiza ikiganiro cyaguye kigaragaza ingingo nyamukuru za ${topicOrTitle}.`,
        `Gusobanura ibikubiye mu isomo akoresheje ingero zifatika zijyanye n'ubuzima bw'abanyeshuri.`,
        `Kwereka abanyeshuri ibikoresho by'isomo, ibishushanyo cyangwa umwandiko ufite aho uhuriye na ${topicOrTitle}.`,
        `Kubaza ibibazo biyobora abanyeshuri mu gusesengura no gusobanukirwa ${topicOrTitle}.`,
        `Kwerekana ku kibaho uko umwitozo cyangwa igikorwa giteganyijwe gikorwa neza.`,
        `Gushyira abanyeshuri mu matsinda mato adaheza no gutanga amabwiriza asobanutse kuri buri tsinda.`,
        `Kuyobora abanyeshuri mu myitozo ngiro azenguruka mu matsinda afasha abakeneye ubufasha bwihariye.`,
        `Kugenzura imyumvire y'abanyeshuri, gukosora ibisubizo ku kibaho no gutanga ibitekerezo byubaka.`
      ];
      devLearner = [
        `Gutega amatwi bitonze no kwinjira mu kiganiro kuri ${topicOrTitle}.`,
        `Gukurikirana ibisobanuro n'ingero zatanzwe no kubaza aho bidasobanutse.`,
        `Kwitegereza ibikoresho, ibishushanyo cyangwa umwandiko werekanwe n'umwarimu.`,
        `Gutekereza no gusubiza ibibazo biyobora isomo bakoresheje ubumenyi bafite.`,
        `Kureba neza uko umwitozo ukorwa no kwandika ingero z'ingenzi mu makaye yabo.`,
        `Kujya mu matsinda no gukorana na bagenzi babo kungurana ibitekerezo mu bwubahane.`,
        `Gukora imyitozo ngiro bahawe no kugaragaza ibyo bagezeho ku mpapuro cyangwa ku kibaho.`,
        `Gusangiza ishuri ibisubizo byabo, gusubiza ibibazo by'isuzuma no gukosora amakosa.`
      ];
    }

    concTeacher = [
      `Guhuza ibyavuye mu matsinda no gufasha abanyeshuri kuvuga incamake ya ${topicOrTitle}.`,
      `Gutanga isuzuma rigufi ryo mu magambo cyangwa ryo kwandika risuzuma intego z'isomo.`,
      `Gutanga umukoro wo mu rugo usobanutse no gushima abanyeshuri bose bitwaye neza.`
    ];
    concLearner = [
      `Kuvuga mu magambo yabo ingingo z'ingenzi bize kuri ${topicOrTitle}.`,
      `Gukora isuzuma rigufi ku giti cyabo bagaragaza ko basobanukiwe.`,
      `Kwandika umukoro wo mu rugo mu makaye yabo no kwitegura gusoza isomo.`
    ];
  } else if (isFrench) {
    introTeacher = [
      `Saluer les élèves, vérifier la présence et assurer un climat de classe propice.`,
      `Poser des questions de révision liant la leçon précédente à « ${topicOrTitle} ».`,
      `Présenter un support visuel d'accroche et annoncer clairement le titre et les objectifs.`
    ];
    introLearner = [
      `Répondre aux salutations et se préparer activement pour la leçon.`,
      `Répondre oralement aux questions de révision posées par l'enseignant.`,
      `Observer le support présenté et exprimer leurs idées initiales sur « ${topicOrTitle} ».`
    ];
    devTeacher = [
      `Introduire et démontrer la notion principale de « ${topicOrTitle} » au tableau.`,
      `Expliquer les règles et idées essentielles à l'aide d'exemples concrets et progressifs.`,
      `Présenter les supports pédagogiques (manuel, cartes illustrées, schémas ou textes).`,
      `Poser des questions de guidage pour vérifier la compréhension et stimuler la réflexion.`,
      `Démontrer étape par étape comment réaliser l'exercice attendu.`,
      `Organiser les élèves en binômes ou petits groupes hétérogènes avec des consignes claires.`,
      `Accompagner la pratique en circulant dans les groupes et en soutenant les élèves en difficulté.`,
      `Inviter les groupes à présenter leurs résultats, corriger collectivement et donner un feedback constructif.`
    ];
    devLearner = [
      `Observer attentivement la démonstration initiale de « ${topicOrTitle} ».`,
      `Écouter les explications, noter les exemples clés et poser des questions de clarification.`,
      `Examiner les documents, images ou matériels distribués par l'enseignant.`,
      `Réfléchir et répondre aux questions de guidage en mobilisant leurs connaissances.`,
      `Suivre le modèle présenté pour comprendre les attentes de la tâche.`,
      `Échanger des idées et coopérer avec leurs pairs en binômes ou en petits groupes.`,
      `Réaliser les exercices pratiques dans leurs cahiers avec soin et exactitude.`,
      `Présenter leurs réponses à la classe, comparer les résultats et corriger leurs erreurs.`
    ];
    concTeacher = [
      `Synthétiser les points essentiels de « ${topicOrTitle} » avec la participation de la classe.`,
      `Administrer une courte évaluation formative orale ou écrite.`,
      `Donner un devoir à domicile pertinent et féliciter les apprenants pour leurs efforts.`
    ];
    concLearner = [
      `Résumer les apprentissages essentiels avec leurs propres mots.`,
      `Compléter individuellement la question ou l'exercice d'évaluation rapide.`,
      `Noter le devoir à domicile dans leurs cahiers.`
    ];
  } else if (isKiswahili) {
    introTeacher = [
      `Kuwakaribisha wanafunzi, kukagua mahudhurio na kuhakikisha darasa liko tayari kwa somo.`,
      `Kuuliza maswali mafupi ya marudio yanayounganisha somo lililopita na "${topicOrTitle}".`,
      `Kuonyesha picha au kuuliza swali la kuchochea fikra ili kutambulisha "${topicOrTitle}" na malengo ya somo.`
    ];
    introLearner = [
      `Kujibu salamu za mwalimu na kuandaa vifaa vya kujifunzia.`,
      `Kukumbuka na kujibu maswali ya marudio kuhusu somo lililopita.`,
      `Kutazama kichocheo kilichoonyeshwa na kushirikisha mawazo yao kuhusu "${topicOrTitle}".`
    ];
    if (isAssessmentTopic) {
      devTeacher = [
        `Kueleza madhumuni, muda na maelekezo ya wazi kwa tathmini ya "${topicOrTitle}".`,
        `Kuonyesha mfano mmoja ubaoni ili kufafanua namna sahihi ya kujibu maswali.`,
        `Kugawa karatasi za tathmini au kuandika maswali ya kusoma, kuandika na ufahamu ubaoni.`,
        `Kuuliza maswali ya uhakiki kuhakikisha kila mwanafunzi ameelewa maelekezo kabla ya kuanza.`,
        `Kusimamia wanafunzi wakifanya kazi binafsi na kuwasaidia wenye mahitaji maalum.`,
        `Kukusanya kazi zilizokamilika au kuwaongoza wanafunzi kukaguana inapofaa.`,
        `Kurekebisha kila swali ubaoni na kufafanua majibu sahihi.`,
        `Kurekodi matokeo, kutoa maoni ya kujenga na kupanga mazoezi ya msaada.`
      ];
      devLearner = [
        `Kusikiliza kwa makini madhumuni na maelekezo ya tathmini ya "${topicOrTitle}".`,
        `Kufuatilia mfano uliotolewa ubaoni ili kuelewa namna ya kujibu.`,
        `Kusoma kila swali la tathmini kwa utulivu kabla ya kuandika.`,
        `Kuuliza maswali ya ufafanuzi iwapo kuna jambo lisiloeleweka.`,
        `Kufanya kazi za tathmini binafsi kuonyesha uelewa wao wa mada.`,
        `Kukabidhi kazi au kushiriki katika ukaguzi wa wenzao kulingana na maelekezo.`,
        `Kufuatilia masahihisho ubaoni na kurekebisha makosa katika madaftari yao.`,
        `Kupokea maoni ya mwalimu na kufanya mazoezi katika sehemu zilizowatatiza.`
      ];
    } else {
      devTeacher = [
        `Kutambulisha na kuonyesha dhana kuu na msamiati muhimu wa "${topicOrTitle}".`,
        `Kueleza mada hatua kwa hatua kwa kutumia mifano halisi inayofaa kiwango cha wanafunzi.`,
        `Kuonyesha vifaa vya kufundishia kama vitabu, kadi za maneno, chati au picha.`,
        `Kuuliza maswali ya wazi yanayoongoza wanafunzi kufikiri kwa kina na kuelewa zaidi.`,
        `Kuonyesha mfano wa jinsi ya kufanya zoezi la kusoma, kuandika au kutatua swali ubaoni.`,
        `Kuwapanga wanafunzi katika jozi au vikundi vidogo vyenye uwezo mseto na majukumu bayana.`,
        `Kuzunguka darasani kusimamia mazoezi ya vitendo na kuwasaidia wanafunzi wanaohitaji msaada.`,
        `Kuwakaribisha wanafunzi au vikundi kuwasilisha majibu yao, kusahihisha na kutoa maoni ya kujenga.`
      ];
      devLearner = [
        `Kutazama maonyesho na kunakili dhana kuu na msamiati wa "${topicOrTitle}".`,
        `Kusikiliza kwa makini mifano ya mwalimu na kuuliza maswali palipo na utata.`,
        `Kuchunguza vitabu, chati, kadi za maneno au picha zilizotolewa.`,
        `Kujibu maswali ya mwongozo kwa kutumia maarifa yao ya awali na ushahidi wa somo.`,
        `Kufuatilia kwa makini mfano wa ubaoni ili kuelewa hatua za kazi inayotarajiwa.`,
        `Kujadili mawazo kwa ushirikiano na kupeana zamu katika jozi au vikundi vidogo.`,
        `Kukamilisha mazoezi ya vitendo binafsi au pamoja na wanakikundi.`,
        `Kuwasilisha majibu darasani, kusikiliza maoni na kurekebisha makosa katika madaftari yao.`
      ];
    }
    concTeacher = [
      `Kuwaongoza wanafunzi kufanya muhtasari wa mambo muhimu ya "${topicOrTitle}" kwa maneno yao.`,
      `Kutoa tathmini fupi ya mwisho (maswali ya mdomo au ya maandishi) kuhakiki malengo ya somo.`,
      `Kutoa kazi ya nyumbani iliyo wazi na kuwapongeza wanafunzi kwa ushiriki mzuri.`
    ];
    concLearner = [
      `Kutoa muhtasari mfupi wa yale waliyojifunza kuhusu "${topicOrTitle}".`,
      `Kujibu maswali mafupi ya tathmini binafsi.`,
      `Kunakili kazi ya nyumbani katika madaftari yao na kupanga vifaa vyao.`
    ];
  } else {
    // Pure English (subject-tailored: Assessment, Math, Science, English Literacy, General)
    introTeacher = [
      `Greet learners warmly, check attendance, and ensure classroom readiness.`,
      `Ask quick review questions connecting the previous lesson to "${topicOrTitle}".`,
      `Display a visual prompt or ask an engaging opening question to introduce "${topicOrTitle}" and share the lesson objectives.`
    ];
    introLearner = [
      `Respond to the greeting and get learning materials ready.`,
      `Recall and answer review questions about the previous lesson.`,
      `Observe the opening prompt and share prior ideas related to "${topicOrTitle}".`
    ];

    if (isAssessmentTopic) {
      devTeacher = [
        `Explain the purpose, timing, and clear instructions for the "${topicOrTitle}" tasks.`,
        `Model one sample item on the chalkboard to show how responses should be structured.`,
        `Distribute assessment papers or display the reading, writing, and comprehension questions clearly.`,
        `Ask quick checking questions to ensure every learner understands the instructions before starting.`,
        `Supervise learners working independently and provide quiet accommodations for learners with special needs.`,
        `Collect completed work or guide structured peer-checking where appropriate.`,
        `Review each question on the chalkboard, explaining correct answers and common misconceptions.`,
        `Record performance notes, offer constructive feedback, and assign targeted follow-up support.`
      ];
      devLearner = [
        `Listen carefully to the purpose and instructions for "${topicOrTitle}".`,
        `Follow the sample demonstration on the chalkboard to see how to answer correctly.`,
        `Read each assessment question calmly and carefully before writing.`,
        `Ask clarifying questions about instructions if anything is unclear.`,
        `Complete the assessment tasks independently to demonstrate unit mastery.`,
        `Submit work or take part in guided peer-checking according to instructions.`,
        `Follow the chalkboard review and correct any errors in their notebooks.`,
        `Note teacher feedback and practise areas that need extra improvement.`
      ];
    } else if (isMathSubject) {
      devTeacher = [
        `Introduce the key mathematical concept and vocabulary for "${topicOrTitle}" using concrete objects or diagrams.`,
        `Work through two step-by-step examples on the chalkboard, explaining the reasoning at each stage.`,
        `Present number cards, charts, or visual aids demonstrating patterns and strategies for "${topicOrTitle}".`,
        `Ask guiding questions to help learners identify the rule, operation, or problem-solving steps.`,
        `Demonstrate how to check an answer for accuracy and avoid common calculation errors.`,
        `Organize learners into mixed-ability pairs or small groups to solve real-life word problems.`,
        `Circulate during guided practice, checking notebook work and scaffolding struggling learners.`,
        `Invite learners to show their solutions on the chalkboard, compare methods, and give constructive feedback.`
      ];
      devLearner = [
        `Observe the concrete objects or visual diagrams introducing "${topicOrTitle}".`,
        `Follow the worked examples on the chalkboard and copy key steps into notebooks.`,
        `Examine the charts or number cards to notice patterns and relationships.`,
        `Answer guiding questions by explaining the rule or strategy in their own words.`,
        `Practise checking sample solutions to spot and correct possible mistakes.`,
        `Work in pairs or small groups to discuss and solve assigned word problems.`,
        `Complete individual practice exercises accurately showing all working steps.`,
        `Present solutions on the chalkboard, compare approaches with peers, and revise errors.`
      ];
    } else if (isScienceSubject) {
      devTeacher = [
        `Introduce "${topicOrTitle}" using a real-world phenomenon, specimen, or simple demonstration.`,
        `Explain the key scientific terms, principles, and safety reminders using clear examples.`,
        `Present charts, diagrams, or simple locally available materials for hands-on observation.`,
        `Ask prediction and guiding questions encouraging learners to form simple hypotheses.`,
        `Demonstrate the investigation or labelling procedure step by step.`,
        `Organize learners into small cooperative groups to observe, test, or sort the materials.`,
        `Move between groups to monitor safe handling, guide inquiry, and support learners recording results.`,
        `Lead group presentations, clarify scientific conclusions, and provide accurate feedback.`
      ];
      devLearner = [
        `Observe the demonstration or specimen carefully as "${topicOrTitle}" is introduced.`,
        `Listen to explanations, note key scientific terms, and follow safety guidelines.`,
        `Inspect the charts, diagrams, or hands-on materials provided to their table.`,
        `Respond to prediction questions and share hypotheses with the class.`,
        `Watch the step-by-step procedure to understand what to observe and record.`,
        `Collaborate in small groups to carry out observations, sorting, or simple tests.`,
        `Record observations, labelled drawings, or findings neatly in their notebooks.`,
        `Present group conclusions, answer follow-up questions, and refine their notes from feedback.`
      ];
    } else if (subjectLower.includes('english') && isLowerPrimary) {
      devTeacher = [
        `Introduce the target vocabulary, sounds, or expressions for "${topicOrTitle}" using flashcards and clear pronunciation.`,
        `Model correct speaking, reading, or sentence patterns through short, age-appropriate examples.`,
        `Show pictures, word cards, or textbook illustrations connected to "${topicOrTitle}".`,
        `Ask simple oral questions to check that learners understand the meaning of new words and pictures.`,
        `Demonstrate how to read aloud or complete a short matching and writing activity on the board.`,
        `Pair learners for interactive speaking, repetition, or picture-word matching practice.`,
        `Guide small groups through hands-on reading or writing tasks while supporting slower learners.`,
        `Call on volunteers to share answers, read aloud, and receive encouraging corrective feedback.`
      ];
      devLearner = [
        `Look at the flashcards and listen carefully to the pronunciation of new words for "${topicOrTitle}".`,
        `Repeat target sounds, words, and short sentences aloud after the teacher.`,
        `Observe the pictures and textbook illustrations to connect words with meaning.`,
        `Answer simple oral questions by pointing to pictures or naming objects.`,
        `Watch the board demonstration to understand how to match, trace, or write the task.`,
        `Practise speaking, repeating, and matching words with a partner in pairs.`,
        `Complete short guided reading or writing exercises neatly in their notebooks.`,
        `Share answers, read aloud for the class, and correct mistakes with teacher support.`
      ];
    } else {
      devTeacher = [
        `Introduce and demonstrate the main concept and key vocabulary for "${topicOrTitle}".`,
        `Explain the topic step by step using clear, realistic examples suited to the learners' grade.`,
        `Present teaching and learning materials such as textbooks, flashcards, charts, or visual prompts.`,
        `Ask open-ended guiding questions to deepen comprehension and encourage active thinking.`,
        `Model the expected reading, writing, speaking, or problem-solving task on the chalkboard.`,
        `Organize learners into mixed-ability pairs or small groups with clearly defined roles.`,
        `Circulate around the room to guide practical exercises, monitor participation, and support struggling learners.`,
        `Invite learners or groups to present their findings, check understanding, and give constructive feedback.`
      ];
      devLearner = [
        `Observe the demonstration and note the key ideas and vocabulary of "${topicOrTitle}".`,
        `Listen actively to the teacher's examples and ask questions where clarification is needed.`,
        `Examine the textbooks, charts, flashcards, or visual prompts presented.`,
        `Respond thoughtfully to guiding questions using prior knowledge and evidence from the lesson.`,
        `Follow the chalkboard model carefully to understand the steps of the expected task.`,
        `Discuss ideas cooperatively and take turns during pair or small-group activities.`,
        `Complete the assigned practical exercises independently or with group members.`,
        `Present answers to the class, listen to peer feedback, and make corrections in their notebooks.`
      ];
    }

    concTeacher = [
      `Guide learners to summarize the key takeaways of "${topicOrTitle}" in their own words.`,
      `Administer a brief formative exit check (oral questions or short written item) to verify objectives.`,
      `Assign clear, manageable homework and commend learners for active participation.`
    ];
    concLearner = [
      `Share a brief summary of what they learned about "${topicOrTitle}".`,
      `Answer the quick formative check questions independently.`,
      `Copy the homework task into their notebooks and tidy up materials.`
    ];
  }

  // Construct EXACTLY 3 fixed CBC Learning Stages: Introduction, Development, Conclusion
  // Note: Teacher's Activities & Learners' Activities each start from number 1 within every stage.
  const stages: LessonStage[] = [
    {
      id: `stage-introduction-${Date.now()}`,
      stageKey: 'introduction',
      stageName: getFixedStageLabel('introduction', lessonLang),
      duration: `${introTime} min`,
      teacherActivities: formatNumbered(introTeacher),
      learnerActivities: formatNumbered(introLearner),
      materials: isKinyarwanda
        ? isIkinyarwandaP2 || isIkinyarwandaP1
          ? 'Amakarita, ibishushanyo, ikibaho'
          : 'Ikibaho, ibishushanyo, ibikoresho bifatika'
        : isFrench
          ? 'Tableau noir, cartes illustrées'
          : isKiswahili
            ? 'Ubao, chati, kadi za picha, vifaa halisi'
            : 'Chalkboard, visual prompts, realia',
      assessment: isKinyarwanda
        ? 'Ibibazo byo mu magambo'
        : isFrench
          ? 'Questions orales diagnostiques'
          : isKiswahili
            ? 'Maswali ya mdomo na ukaguzi wa awali'
            : 'Oral questions & diagnostic check'
    },
    {
      id: `stage-development-${Date.now()}`,
      stageKey: 'development',
      stageName: getFixedStageLabel('development', lessonLang),
      duration: `${devTime} min`,
      teacherActivities: formatNumbered(devTeacher),
      learnerActivities: formatNumbered(devLearner),
      materials: isKinyarwanda
        ? isIkinyarwandaP2
          ? "Igitabo cy'umunyeshuri (P2), amakarita y'imigemo, amakaye"
          : "Igitabo cy'umunyeshuri, amakarita, ikibaho, amakaye"
        : isFrench
          ? "Manuel de l'élève, fiches, cahiers"
          : isKiswahili
            ? 'Kitabu cha mwanafunzi, chati, karatasi za kazi, madaftari'
            : "Student's Book, charts, worksheets, notebooks",
      assessment: isKinyarwanda
        ? isAssessmentTopic
          ? "Ikosora ry'isuzuma n'ubusesenguzi bw'ibisubizo"
          : "Ikurikirana ry'imyitozo mu matsinda no gusoma cyangwa kwandika"
        : isFrench
          ? 'Observation du travail de groupe et présentation'
          : isKiswahili
            ? 'Uchunguzi wa kazi za vikundi, uwasilishaji na ukaguzi wa usahihi'
            : 'Observation of pair/group work, presentation & accuracy check'
    },
    {
      id: `stage-conclusion-${Date.now()}`,
      stageKey: 'conclusion',
      stageName: getFixedStageLabel('conclusion', lessonLang),
      duration: `${concTime} min`,
      teacherActivities: formatNumbered(concTeacher),
      learnerActivities: formatNumbered(concLearner),
      materials: isKinyarwanda
        ? 'Ikibaho, amakaye'
        : isFrench
          ? 'Tableau noir, cahiers'
          : isKiswahili
            ? 'Ubao, madaftari'
            : 'Chalkboard, notebooks',
      assessment: isKinyarwanda
        ? "Isuzuma rigufi n'umukoro wo mu rugo"
        : isFrench
          ? 'Évaluation formative et devoirs'
          : isKiswahili
            ? 'Maswali mafupi ya tathmini na kazi ya nyumbani'
            : 'Formative exit questions & homework'
    }
  ];

  return {
    subject,
    classGrade,
    lessonTitle: lessonTitle || topicOrTitle,
    unitTopic: unitTopic || topicOrTitle,
    duration,
    term,
    educationLevel: educationLevel ? '' : '',
    keyUnitCompetence: keyCompetence,
    learningObjectives: stripObjectiveNumbering(objectives),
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

export const ALL_RWANDA_GRADES = [
  'P1', 'P2', 'P3', 'P4', 'P5', 'P6',
  'S1', 'S2', 'S3', 'S4', 'S5', 'S6'
] as const;

export type RwandaGrade = (typeof ALL_RWANDA_GRADES)[number];

const LOWER_PRIMARY_SUBJECTS: ReadonlyArray<string> = [
  'Ikinyarwanda',
  'English',
  'French',
  'Mathematics',
  'Science and Elementary Technology (SET)',
  'Social and Religious Studies',
  'Creative Arts',
  'Physical Education and Sports (PES)'
];

const UPPER_PRIMARY_SUBJECTS: ReadonlyArray<string> = [
  'Ikinyarwanda',
  'English',
  'French',
  'Mathematics',
  'Science and Elementary Technology (SET)',
  'Social and Religious Studies',
  'Creative Arts',
  'Physical Education and Sports (PES)'
];

const LOWER_SECONDARY_SUBJECTS: ReadonlyArray<string> = [
  'Mathematics',
  'English',
  'Ikinyarwanda',
  'French',
  'Kiswahili',
  'Literature in English',
  'Physics',
  'Chemistry',
  'Biology and Health Sciences',
  'Geography and Environment',
  'History and Citizenship',
  'Entrepreneurship',
  'Information and Communication Technology (ICT)',
  'Religion and Ethics',
  'Physical Education and Sports (PES)',
  'Music, Dance and Drama (MDD)',
  'Fine Arts and Crafts',
  'Home Sciences',
  'Agriculture'
];

const UPPER_SECONDARY_SUBJECTS: ReadonlyArray<string> = [
  'Mathematics',
  'Subsidiary Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Computer Science',
  'Economics',
  'Geography',
  'History',
  'Literature in English',
  'English',
  'French',
  'Kiswahili',
  'Ikinyarwanda',
  'Entrepreneurship',
  'General Studies and Communication Skills',
  'Information and Communication Technology (ICT)',
  'Physical Education and Sports (PES)',
  'Psychology',
  'Philosophy',
  'Sociology',
  'Agriculture',
  'Accounting',
  'Religion and Ethics'
];

/**
 * Verified official REB subject lists mapped directly to each grade P1–S6.
 * Sources: REB eLearning platform (elearning.reb.rw), REB official website (reb.gov.rw),
 * and NESA subject frameworks (nesa.gov.rw).
 */
export const OFFICIAL_REB_SUBJECTS_BY_GRADE: Readonly<Record<RwandaGrade, ReadonlyArray<string>>> = {
  P1: LOWER_PRIMARY_SUBJECTS,
  P2: LOWER_PRIMARY_SUBJECTS,
  P3: LOWER_PRIMARY_SUBJECTS,
  P4: UPPER_PRIMARY_SUBJECTS,
  P5: UPPER_PRIMARY_SUBJECTS,
  P6: UPPER_PRIMARY_SUBJECTS,
  S1: LOWER_SECONDARY_SUBJECTS,
  S2: LOWER_SECONDARY_SUBJECTS,
  S3: LOWER_SECONDARY_SUBJECTS,
  S4: UPPER_SECONDARY_SUBJECTS,
  S5: UPPER_SECONDARY_SUBJECTS,
  S6: UPPER_SECONDARY_SUBJECTS
};

export const ALL_OFFICIAL_REB_SUBJECTS: ReadonlyArray<string> = Array.from(
  new Set([
    ...LOWER_PRIMARY_SUBJECTS,
    ...UPPER_PRIMARY_SUBJECTS,
    ...LOWER_SECONDARY_SUBJECTS,
    ...UPPER_SECONDARY_SUBJECTS
  ])
);

/**
 * Internal helper used strictly for backwards compatibility with Firestore
 * curriculum_units rules that require an educationLevel string. Never shown in UI or exports.
 */
export const inferEducationLevelFromGrade = (classGrade?: string): 'Primary' | 'Secondary' | '' => {
  const g = String(classGrade || '').trim().toUpperCase();
  if (/^P[1-6]$/.test(g)) return 'Primary';
  if (/^S[1-6]$/.test(g)) return 'Secondary';
  return '';
};

export const getOfficialSubjectsForGrade = (classGrade?: string): string[] => {
  const g = String(classGrade || '').trim().toUpperCase() as RwandaGrade;
  if (g in OFFICIAL_REB_SUBJECTS_BY_GRADE) {
    return [...OFFICIAL_REB_SUBJECTS_BY_GRADE[g]];
  }
  return [...ALL_OFFICIAL_REB_SUBJECTS];
};

export const subjectMatchesFilter = (unitSubject: string, filterSubject: string): boolean => {
  const u = normFilterVal(unitSubject);
  const f = normFilterVal(filterSubject);
  if (!f) return true;
  if (u === f) return true;
  // Treat legacy "Ikinyarwanda P1" records as belonging to "Ikinyarwanda" when filtering by subject.
  if (f === 'ikinyarwanda' && /^ikinyarwanda\s+p[1-6]$/.test(u)) return true;
  if (u === 'ikinyarwanda' && /^ikinyarwanda\s+p[1-6]$/.test(f)) return true;
  return false;
};

/**
 * Removes leading numeric list prefixes (e.g. "1. ", "2) ", "• ", "- ") from objective lines
 * so Instructional Objectives appear strictly as clean, unnumbered complete sentences.
 */
export const stripObjectiveNumbering = (text: string): string => {
  if (!text) return '';
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) =>
      line
        .replace(/^\d+[.)]\s+/, '')
        .replace(/^[-•*]\s+/, '')
    )
    .join('\n');
};

/**
 * Filters official curriculum units strictly by the teacher's selected Class/Grade, Subject,
 * optional Academic Year, optional Term, and optional internal educationLevel.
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
      if (subj && !subjectMatchesFilter(u.subject, criteria.subject || '')) return false;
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

/**
 * REB Ikinyarwanda P2 curriculum (Second Edition, 2023): Primary -> P2 -> Ikinyarwanda (8 Units, 46 Lessons, 8 Assessments).
 * Supplementary section "Imyandiko y’inyongera" is exposed separately and is NOT a ninth unit.
 * Uses deterministic IDs so importing more than once never creates duplicates.
 * Strict accuracy rule: page numbers are stored ONLY where verified directly from indexed REB textbook pages (Unit 2: pp. 40, 43, 48, 51, 56).
 * Direct PDF URL returned HTTP 502 during verification; unverified page numbers and supplementary titles are NOT invented.
 */
export interface CurriculumSupplementaryInfo {
  title: string;
  isSupplementaryOnly: true;
  educationLevel: string;
  classGrade: string;
  subject: string;
  edition: string;
  sourceTitle: string;
  sourcePdfUrl: string;
  items: ReadonlyArray<{ title: string; page?: number }>;
  unverifiedNotes: ReadonlyArray<string>;
}

export const IKINYARWANDA_P2_SUPPLEMENTARY_INFO: CurriculumSupplementaryInfo = {
  title: 'Imyandiko y’inyongera',
  isSupplementaryOnly: true,
  educationLevel: 'Primary',
  classGrade: 'P2',
  subject: 'Ikinyarwanda',
  edition: 'REB Second Edition, 2023',
  sourceTitle: 'Ikinyarwanda – Igitabo cy’umunyeshuri, Umwaka wa kabiri w’amashuri abanza, Icapwa rya kabiri (2023)',
  sourcePdfUrl: 'https://uat-coremis.reb.rw/pluginfile.php/11836/mod_resource/content/2/Ikinyarwanda%20P2.pdf?forcedownload=1',
  items: [],
  unverifiedNotes: [
    'The official REB PDF download endpoint returned HTTP 502 during integration, so only indexed REB/textbook entries were imported without fabricating missing details.',
    'Unit 2 (Inshingano z’abana) page numbers are verified (pp. 40, 43, 48, 51, 56). Page numbers for Units 1 and 3–8 remain unverified and are left blank.',
    'Unit 1 may begin with a P1 review section ("Isubiramo") whose exact title/page was not verified.',
    'Unit 4 assessment vocabulary referenced "zw" (kugeragezwa); whether "Igihekane zw/Zw" is a separate lesson heading in the 2023 edition was not verified.',
    'Individual story/poem titles and page numbers inside "Imyandiko y’inyongera" were not verified and are not fabricated.'
  ]
};

const IKINYARWANDA_P2_RAW_UNITS: ReadonlyArray<{
  unitNo: number;
  unitNumber: string;
  unitTitle: string;
  lessons: ReadonlyArray<{ title: string; page?: number }>;
  assessment: { title: string; page?: number };
}> = [
  {
    unitNo: 1,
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
    unitNo: 2,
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
    unitNo: 3,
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
    unitNo: 4,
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
    unitNo: 5,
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
    unitNo: 6,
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
    unitNo: 7,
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
    unitNo: 8,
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

/**
 * Verified textbook page references stored outside Firestore lesson objects
 * so firestore.rules lesson schema stays strictly untouched.
 */
const IKINYARWANDA_P2_LESSON_PAGE_REFS: Readonly<Record<string, number>> = (() => {
  const map: Record<string, number> = {};
  for (const u of IKINYARWANDA_P2_RAW_UNITS) {
    u.lessons.forEach((l, lIdx) => {
      if (typeof l.page === 'number') {
        map[`l-p2-rw-u${u.unitNo}-${lIdx + 1}`] = l.page;
      }
    });
    if (typeof u.assessment.page === 'number') {
      map[`l-p2-rw-u${u.unitNo}-assessment`] = u.assessment.page;
    }
  }
  return map;
})();

export const getCurriculumLessonPageRef = (lessonId: string): number | undefined =>
  lessonId ? IKINYARWANDA_P2_LESSON_PAGE_REFS[lessonId] : undefined;

export const getIkinyarwandaP2SupplementaryInfo = (): CurriculumSupplementaryInfo =>
  IKINYARWANDA_P2_SUPPLEMENTARY_INFO;

export const isIkinyarwandaP2Unit = (
  unit: Pick<CurriculumUnit, 'classGrade' | 'subject'>
): boolean =>
  unit.classGrade.trim().toUpperCase() === 'P2' &&
  unit.subject.trim().toLowerCase() === 'ikinyarwanda';

export const buildIkinyarwandaP2CurriculumUnits = (
  actorEmail = 'twizerefelix90@gmail.com'
): CurriculumUnit[] => {
  const baselineCreatedAt = '2026-12-27T02:45:00.000Z';
  return IKINYARWANDA_P2_RAW_UNITS.map((u, idx) => {
    const unitId = `u-primary-p2-ikinyarwanda-unit-${u.unitNo}`;
    const lessons: CurriculumLesson[] = [
      ...u.lessons.map((lesson, lIdx) => ({
        id: `l-p2-rw-u${u.unitNo}-${lIdx + 1}`,
        lessonNumber: '',
        lessonTitle: lesson.title,
        order: lIdx,
        entryType: 'lesson' as const
      })),
      {
        id: `l-p2-rw-u${u.unitNo}-assessment`,
        lessonNumber: '',
        lessonTitle: u.assessment.title,
        order: u.lessons.length,
        entryType: 'assessment' as const
      }
    ];
    return normalizeCurriculumUnit(
      {
        id: unitId,
        educationLevel: 'Primary',
        classGrade: 'P2',
        subject: 'Ikinyarwanda',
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

/**
 * REB P1 Mathematics curriculum (2026-2027 Scheme of Work & 2026 Third Edition Syllabus):
 * Primary -> P1 -> Mathematics (11 Units, 110 Lessons, 11 Assessments = 121 entries; 165 header periods, 166 row sum).
 * Uses deterministic IDs so syncing multiple times never creates duplicates.
 */
const MATHEMATICS_P1_RAW_UNITS: ReadonlyArray<{
  unitNo: number;
  unitNumber: string;
  unitTitle: string;
  keyUnitCompetence: string;
  lessons: ReadonlyArray<{ lessonNumber: string; lessonTitle: string; entryType?: 'lesson' | 'assessment' }>;
}> = [
  {
    unitNo: 1,
    unitNumber: 'Unit 1',
    unitTitle: 'Numbers from 1 to 5',
    keyUnitCompetence:
      'Pupils will be able to count, read, write, order, compare, add, and subtract whole numbers from 1 to 5.',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Introduction of the unit' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Counting 1 to 2 objects' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'Reading and writing the number 1' },
      { lessonNumber: 'Lesson 4', lessonTitle: 'Reading and writing the numbers 1 and 2' },
      { lessonNumber: 'Lesson 5', lessonTitle: 'Counting 1 to 3 objects' },
      { lessonNumber: 'Lesson 6', lessonTitle: 'Reading and writing the numbers 1, 2, and 3' },
      { lessonNumber: 'Lesson 7', lessonTitle: 'Counting 1 to 4 objects' },
      { lessonNumber: 'Lesson 8', lessonTitle: 'Reading and writing the numbers 1, 2, 3, and 4' },
      { lessonNumber: 'Lesson 9', lessonTitle: 'Counting 1 to 5 objects' },
      { lessonNumber: 'Lesson 10', lessonTitle: 'Reading and writing the numbers 1, 2, 3, 4, and 5' },
      { lessonNumber: 'Lesson 11', lessonTitle: 'Comparing numbers of 5 or fewer than 5 objects' },
      { lessonNumber: 'Lesson 12', lessonTitle: 'Ascending order of numbers from 1 to 5' },
      { lessonNumber: 'Lesson 13', lessonTitle: 'Descending order of numbers from 1 to 5' },
      { lessonNumber: 'Lesson 14', lessonTitle: 'Addition of numbers whose sum is less than or equal to 5' },
      { lessonNumber: 'Lesson 15', lessonTitle: 'Word problems on the addition of numbers whose sum does not exceed 5' },
      { lessonNumber: 'Lesson 16', lessonTitle: 'Subtraction of numbers less than 5' },
      { lessonNumber: 'Lesson 17', lessonTitle: 'Word problem on subtraction of numbers less than 5' },
      { lessonNumber: '', lessonTitle: 'End unit assessment', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 2,
    unitNumber: 'Unit 2',
    unitTitle: 'Numbers from 1 to 9',
    keyUnitCompetence:
      'Pupils will be able to count, read, write, order, compare, add, and subtract whole numbers from 1 to 9.',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Introduction of the unit' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Counting 1 to 6 objects' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'Reading and writing the numbers from 1 to 6' },
      { lessonNumber: 'Lesson 4', lessonTitle: 'Counting 1 to 7 objects' },
      { lessonNumber: 'Lesson 5', lessonTitle: 'Reading and writing the numbers from 1 to 7' },
      { lessonNumber: 'Lesson 6', lessonTitle: 'Counting 1 to 8 objects' },
      { lessonNumber: 'Lesson 7', lessonTitle: 'Reading and writing the numbers from 1 to 8' },
      { lessonNumber: 'Lesson 8', lessonTitle: 'Counting 1 to 9 objects' },
      { lessonNumber: 'Lesson 9', lessonTitle: 'Reading and writing the numbers from 1 to 9' },
      { lessonNumber: 'Lesson 10', lessonTitle: 'Comparing numbers of 9 or fewer than 9 objects' },
      { lessonNumber: 'Lesson 11', lessonTitle: 'Comparing numbers from 1 to 9' },
      { lessonNumber: 'Lesson 12', lessonTitle: 'Ascending order of numbers from 1 to 9' },
      { lessonNumber: 'Lesson 13', lessonTitle: 'Descending order of numbers from 9 to 1' },
      { lessonNumber: 'Lesson 14', lessonTitle: 'Addition of numbers whose sum does not exceed 9' },
      { lessonNumber: 'Lesson 15', lessonTitle: 'Word problems on the addition of numbers whose sum does not exceed 9' },
      { lessonNumber: 'Lesson 16', lessonTitle: 'Subtraction of numbers whose difference is less than 9' },
      { lessonNumber: 'Lesson 17', lessonTitle: 'Word problems on subtraction of numbers less than 9' },
      { lessonNumber: '', lessonTitle: 'End unit assessment', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 3,
    unitNumber: 'Unit 3',
    unitTitle: 'Numbers from 0 to 10',
    keyUnitCompetence:
      'Pupils will be able to count, read, write, order, compare, add, and subtract whole numbers from 0 to 10.',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Introduction of the unit and the concept of zero' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Counting, reading, and writing the numbers from 0 to 10' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'Comparing numbers from 1 to 10' },
      { lessonNumber: 'Lesson 4', lessonTitle: 'Addition and subtraction of numbers less than or equal to 10' },
      { lessonNumber: '', lessonTitle: 'End of unit assessment', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 4,
    unitNumber: 'Unit 4',
    unitTitle: 'Numbers from 0 to 20',
    keyUnitCompetence:
      'Pupils will be able to count, read, write, order, compare, add, and subtract whole numbers from 0 up to 20.',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Introduction of the unit' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Counting 1 to 20 objects' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'Reading and writing the numbers from 0 to 20' },
      { lessonNumber: 'Lesson 4', lessonTitle: 'Decomposition of numbers from 10 to 20 into ones and tens' },
      { lessonNumber: 'Lesson 5', lessonTitle: 'Comparing numbers from 0 to 20' },
      { lessonNumber: 'Lesson 6', lessonTitle: 'Ascending and descending order of numbers from 0 to 20' },
      { lessonNumber: 'Lesson 7', lessonTitle: 'Addition of numbers whose sum does not exceed 20' },
      { lessonNumber: 'Lesson 8', lessonTitle: 'Word problems on the addition of numbers whose sum does not exceed 20' },
      { lessonNumber: 'Lesson 9', lessonTitle: 'Subtraction of numbers less than 20' },
      { lessonNumber: 'Lesson 10', lessonTitle: 'Addition and subtraction of 2 numbers less than 20' },
      { lessonNumber: 'Lesson 11', lessonTitle: 'Word problem on subtraction of numbers less than 20' },
      { lessonNumber: '', lessonTitle: 'End unit assessment', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 5,
    unitNumber: 'Unit 5',
    unitTitle: 'Numbers from 0 to 50',
    keyUnitCompetence:
      'Pupils will be able to count, read, write, order, compare, add, and subtract whole numbers from 0 up to 50.',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Introduction of the unit' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Counting 1 to 30 objects' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'Reading and writing numbers from 0 to 30' },
      { lessonNumber: 'Lesson 4', lessonTitle: 'Counting 1 to 40 objects' },
      { lessonNumber: 'Lesson 5', lessonTitle: 'Reading and writing numbers from 0 to 40' },
      { lessonNumber: 'Lesson 6', lessonTitle: 'Counting 1 to 50 objects' },
      { lessonNumber: 'Lesson 7', lessonTitle: 'Reading and writing the numbers from 0 to 50' },
      { lessonNumber: 'Lesson 8', lessonTitle: 'Decomposition of numbers from 10 to 50 into ones and tens' },
      { lessonNumber: 'Lesson 9', lessonTitle: 'Comparing numbers from 0 to 50 and arranging them in ascending and descending order' },
      { lessonNumber: 'Lesson 10', lessonTitle: 'Addition of numbers whose sum does not exceed 50' },
      { lessonNumber: 'Lesson 11', lessonTitle: 'Word problems involving the addition of numbers whose sum does not exceed 50' },
      { lessonNumber: 'Lesson 12', lessonTitle: 'Subtraction of numbers less than 50' },
      { lessonNumber: 'Lesson 13', lessonTitle: 'Word problem involving subtraction of numbers less than 50' },
      { lessonNumber: '', lessonTitle: 'End of unit assessment', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 6,
    unitNumber: 'Unit 6',
    unitTitle: 'Numbers from 0 to 100',
    keyUnitCompetence:
      'Pupils will be able to count, read, write, order, compare, add and subtract whole numbers from 0 up to 99.',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Introduction of the unit' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Counting 1 to 60 objects' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'Reading and writing the numbers from 0 to 60' },
      { lessonNumber: 'Lesson 4', lessonTitle: 'Counting 1 to 70 objects' },
      { lessonNumber: 'Lesson 5', lessonTitle: 'Reading and writing the numbers from 0 to 70' },
      { lessonNumber: 'Lesson 6', lessonTitle: 'Counting 1 to 80 objects' },
      { lessonNumber: 'Lesson 7', lessonTitle: 'Reading and writing numbers from 0 to 80' },
      { lessonNumber: 'Lesson 8', lessonTitle: 'Counting 1 to 99 objects' },
      { lessonNumber: 'Lesson 9', lessonTitle: 'Reading and writing the numbers from 0 to 99' },
      { lessonNumber: 'Lesson 10', lessonTitle: 'Counting 1 to 100 objects and reading and writing numbers from 0 to 99' },
      { lessonNumber: 'Lesson 11', lessonTitle: 'Decomposition of 2-digit numbers from 10 to 99 into ones and tens' },
      { lessonNumber: 'Lesson 12', lessonTitle: 'Comparing and arranging in ascending and descending orders numbers from 1 to 99' },
      { lessonNumber: 'Lesson 13', lessonTitle: 'Addition and Word problems on addition of numbers whose sum does not exceed 99' },
      { lessonNumber: 'Lesson 14', lessonTitle: 'Subtraction of numbers less than 99 and word problems' },
      { lessonNumber: '', lessonTitle: 'End unit assessment', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 7,
    unitNumber: 'Unit 7',
    unitTitle: 'Number Patterns',
    keyUnitCompetence:
      'Pupils will be able to find the missing number in a number pattern of 1-digit numbers or 2-digits numbers.',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Introductory activity' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Ordinal numbers' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'Meaning of a number pattern and common difference in a number pattern involving addition' },
      { lessonNumber: 'Lesson 4', lessonTitle: 'Completing a missing number in a number pattern (repeated addition)' },
      { lessonNumber: 'Lesson 5', lessonTitle: 'Meaning of a number pattern and common difference in a number pattern involving subtraction' },
      { lessonNumber: 'Lesson 6', lessonTitle: 'Completing a missing number in a pattern (repeated subtraction)' },
      { lessonNumber: '', lessonTitle: 'End unit assessment', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 8,
    unitNumber: 'Unit 8',
    unitTitle: 'Measuring the length less than or equal to 10 m',
    keyUnitCompetence:
      'Pupils will be able to measure and compare length of various objects having the length not exceeding 10 m, add and subtract length less than or equal to 10m.',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Introduction of the unit' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Concept of lengths' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'Instruments of measuring the length of objects' },
      { lessonNumber: 'Lesson 4', lessonTitle: 'Reading and writing meter “m”' },
      { lessonNumber: 'Lesson 5', lessonTitle: 'Measuring lengths of 10 m using a meter ruler' },
      { lessonNumber: 'Lesson 6', lessonTitle: 'Comparing lengths less than 10 m' },
      { lessonNumber: 'Lesson 7', lessonTitle: 'Addition of lengths whose sum does not exceed 10 m and word problems' },
      { lessonNumber: 'Lesson 8', lessonTitle: 'Subtraction of lengths whose difference does not exceed 10 m and word problems' },
      { lessonNumber: '', lessonTitle: 'End of unit assessment', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 9,
    unitNumber: 'Unit 9',
    unitTitle: 'Rwandan currency from 1Frw to 100Frw',
    keyUnitCompetence:
      'Pupils will be able to differentiate Rwandan currency from 1Frw to 100Frw and solve various problems involving the use of Rwandan currency from 1Frw to 100Frw.',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Introduction of the unit' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Rwandan Coins and their values and features' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'Exchange of Rwandan currency from 1Frw up to 100Frw' },
      { lessonNumber: 'Lesson 4', lessonTitle: 'Addition of Rwandan currency from 1Frw up to 100Frw' },
      { lessonNumber: 'Lesson 5', lessonTitle: 'Word problems involving addition of Rwandan currency from 1Frw up to 100Frw' },
      { lessonNumber: 'Lesson 6', lessonTitle: 'Subtraction of Rwandan currency from 1Frw up to 100Frw' },
      { lessonNumber: 'Lesson 7', lessonTitle: 'Word problems involving subtraction of Rwandan currency from 1Frw up to 100Frw' },
      { lessonNumber: 'Lesson 8', lessonTitle: 'Selecting items to buy from the given table' },
      { lessonNumber: '', lessonTitle: 'End of Unit assessment', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 10,
    unitNumber: 'Unit 10',
    unitTitle: 'Location of objects, and lines',
    keyUnitCompetence:
      'Pupils will be able to locate objects on or out of the line and define types of lines.',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Introduction of the unit' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Location of a point: In front of, between, back of/behind, on, above, Left side, right side of the line' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'Types of lines: Horizontal, vertical, and oblique straight lines' },
      { lessonNumber: 'Lesson 4', lessonTitle: 'Types of lines: Closed, open, zigzag and curved lines' },
      { lessonNumber: '', lessonTitle: 'End of unit assessment', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 11,
    unitNumber: 'Unit 11',
    unitTitle: 'Right angle, square and rectangle',
    keyUnitCompetence:
      'Pupils will be able to identify the right angle, square and rectangle from other shapes and accurately draw them.',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Introductory activity' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Right angle and its characteristics' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'Drawing the Right angle on a gridded sheet of paper' },
      { lessonNumber: 'Lesson 4', lessonTitle: 'A square and its characteristics' },
      { lessonNumber: 'Lesson 5', lessonTitle: 'Drawing a square on a gridded sheet of paper' },
      { lessonNumber: 'Lesson 6', lessonTitle: 'A rectangle and its characteristics' },
      { lessonNumber: 'Lesson 7', lessonTitle: 'Drawing a rectangle on a gridded sheet of paper' },
      { lessonNumber: 'Lesson 8', lessonTitle: 'Identifying square and rectangle from other shapes and describing them' },
      { lessonNumber: '', lessonTitle: 'End of unit Assessment', entryType: 'assessment' }
    ]
  }
];

export const buildMathematicsP1CurriculumUnits = (
  actorEmail = 'twizerefelix90@gmail.com'
): CurriculumUnit[] => {
  const baselineCreatedAt = '2026-12-28T07:45:00.000Z';
  return MATHEMATICS_P1_RAW_UNITS.map((u, idx) => {
    const unitId = `u-primary-p1-mathematics-unit-${u.unitNo}`;
    const lessons: CurriculumLesson[] = u.lessons.map((l, lIdx) => ({
      id: l.entryType === 'assessment'
        ? `l-p1-math-u${u.unitNo}-assessment`
        : `l-p1-math-u${u.unitNo}-${lIdx + 1}`,
      lessonNumber: l.entryType === 'assessment' ? '' : l.lessonNumber,
      lessonTitle: l.lessonTitle,
      order: lIdx,
      entryType: l.entryType || 'lesson'
    }));
    return normalizeCurriculumUnit(
      {
        id: unitId,
        educationLevel: 'Primary',
        classGrade: 'P1',
        subject: 'Mathematics',
        academicYear: '',
        term: '',
        unitNumber: u.unitNumber,
        unitTitle: u.unitTitle,
        keyUnitCompetence: u.keyUnitCompetence,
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
 * REB P1 Social and Religious Studies curriculum (2026-2027 P1 SST Scheme of Work & 2025 Second Edition Syllabus):
 * Primary -> P1 -> Social and Religious Studies (14 Units, 46 teaching/remediation rows + 14 End-of-Unit Assessments + 1 Remediation row = 61 entries; 60 SoW periods / 69 Syllabus periods).
 * Unit sequence follows the official 2026-2027 P1 SST Scheme of Work (Term 1 -> Term 2 -> Term 3).
 * Uses deterministic IDs so syncing multiple times never creates duplicates.
 */
const SOCIAL_STUDIES_P1_RAW_UNITS: ReadonlyArray<{
  unitNo: number;
  unitNumber: string;
  unitTitle: string;
  keyUnitCompetence: string;
  lessons: ReadonlyArray<{ idSuffix?: string; lessonNumber: string; lessonTitle: string; entryType?: 'lesson' | 'assessment' }>;
}> = [
  {
    unitNo: 1,
    unitNumber: 'Unit 1',
    unitTitle: 'My family members',
    keyUnitCompetence: 'Name the family members of the nuclear family',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Family members' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Nuclear family' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'Roles and responsibilities of each family members: Parents, Children' },
      { lessonNumber: '', lessonTitle: 'End of unit assessment / Remedial session', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 2,
    unitNumber: 'Unit 2',
    unitTitle: 'Local government organization',
    keyUnitCompetence: 'To identify the village leaders and their duties',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Name of my village - Village leaders' },
      { lessonNumber: '', lessonTitle: 'End unit assessment and remediation', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 3,
    unitNumber: 'Unit 3',
    unitTitle: 'God’s Creation',
    keyUnitCompetence: 'A learner will be able to explain how and when God created the world',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'God created the world in the first 4 days' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'God created the world in first 2 days of creation' },
      { lessonNumber: 'Lessons 3 and 4', lessonTitle: 'God created human and the difference between humans and other creatures' },
      { lessonNumber: 'Lesson 5', lessonTitle: 'Importance of God’s Creation' },
      { lessonNumber: '', lessonTitle: 'End of unit assessment and remedial', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 4,
    unitNumber: 'Unit 4',
    unitTitle: 'National symbols',
    keyUnitCompetence:
      'Sing the Rwanda national anthem, say the Rwanda national motto and distinguish the Rwanda national flag from other flags',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'The Rwanda national anthem - Rwanda Nziza' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Rwanda national flag - Stripes of Rwanda national flag' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'Names of the colours of Rwanda national flag from top to bottom - National Coat of Arms' },
      { lessonNumber: '', lessonTitle: 'End-of-unit assessment and remediation', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 5,
    unitNumber: 'Unit 5',
    unitTitle: 'School leaders and school symbols',
    keyUnitCompetence: 'Distinguish school symbols from symbols of other schools and their school leaders',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'School leaders' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Roles of school leaders' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'School symbols' },
      { lessonNumber: '', lessonTitle: 'End unit assessment and remedial', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 6,
    unitNumber: 'Unit 6',
    unitTitle: 'Prayers',
    keyUnitCompetence: 'A Learner will be able to perform personal prayers.',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Meaning of a prayer' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Moments for prayer' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'Importance of Prayer (5 importance)' },
      { lessonNumber: 'Lesson 4', lessonTitle: 'Importance of Prayer (next importance)' },
      { lessonNumber: 'Lesson 5', lessonTitle: 'Importance of Prayer (next importance)' },
      { lessonNumber: '', lessonTitle: 'End unit assessment and remedial', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 7,
    unitNumber: 'Unit 7',
    unitTitle: 'Personal Hygiene',
    keyUnitCompetence: 'Apply proper personal hygiene',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Hygiene of the body' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Materials used for personal hygiene' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'Hygiene at home and at school' },
      { lessonNumber: '', lessonTitle: 'End unit assessment and remedial', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 8,
    unitNumber: 'Unit 8',
    unitTitle: 'Living in harmony and good behaviours',
    keyUnitCompetence: 'Apply honesty and respect',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Peaceful living' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Supporting each other' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'Sharing' },
      { lessonNumber: '', lessonTitle: 'End of unit assessment and remedial', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 9,
    unitNumber: 'Unit 9',
    unitTitle: 'Politeness',
    keyUnitCompetence: 'Show good behaviours',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Show good behaviours to the visitors / At table' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'In speech' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'In greeting' },
      { lessonNumber: '', lessonTitle: 'End unit assessment and remedial', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 10,
    unitNumber: 'Unit 10',
    unitTitle: 'Family property',
    keyUnitCompetence: 'State the types of family property and how they are managed.',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Basic necessities of the family' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Money and its importance' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'Proper management of personal and family properties' },
      { lessonNumber: '', lessonTitle: 'End of unit assessment and remedial', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 11,
    unitNumber: 'Unit 11',
    unitTitle: 'Promotion of Peace and Honesty',
    keyUnitCompetence: 'The learner will be able to practice good actions that promote peace and integrity',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Meaning of peace and honesty' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Signs of peace and honesty' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'Consequences of lack of peace' },
      { lessonNumber: 'Lesson 4', lessonTitle: 'Importance of peace and honesty' },
      { lessonNumber: 'Lesson 5', lessonTitle: 'Consequences of a lack of integrity' },
      { lessonNumber: 'Lesson 6', lessonTitle: 'Importance of peace' },
      { lessonNumber: 'Lesson 7', lessonTitle: 'Importance of integrity' },
      { lessonNumber: '', lessonTitle: 'End unit assessment and remedial', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 12,
    unitNumber: 'Unit 12',
    unitTitle: 'Environment',
    keyUnitCompetence: 'Identify and take care of school and home surroundings',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Home surroundings' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'School Surroundings' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'School surrounding (school rules)' },
      { lessonNumber: '', lessonTitle: 'End of unit assessment', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 13,
    unitNumber: 'Unit 13',
    unitTitle: 'Transport and Communication',
    keyUnitCompetence: 'To use the road and communication equipment well',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Types of roads' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Importance of the road' },
      { lessonNumber: 'Lessons 3 and 4', lessonTitle: 'Communication equipment' },
      { lessonNumber: '', lessonTitle: 'End of unit assessment and remedial', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 14,
    unitNumber: 'Unit 14',
    unitTitle: 'Family historical events',
    keyUnitCompetence: 'To identify different family historical events and their importance.',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Introduction to historical events' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Family historical events' },
      { lessonNumber: '', lessonTitle: 'End unit assessment', entryType: 'assessment' },
      { idSuffix: 'remediation', lessonNumber: 'Lesson 2', lessonTitle: 'Remediation', entryType: 'lesson' }
    ]
  }
];

export const buildSocialStudiesP1CurriculumUnits = (
  actorEmail = 'twizerefelix90@gmail.com'
): CurriculumUnit[] => {
  const baselineCreatedAt = '2026-12-28T07:45:00.000Z';
  return SOCIAL_STUDIES_P1_RAW_UNITS.map((u, idx) => {
    const unitId = `u-primary-p1-srs-unit-${u.unitNo}`;
    const lessons: CurriculumLesson[] = u.lessons.map((l, lIdx) => ({
      id: l.idSuffix
        ? `l-p1-srs-u${u.unitNo}-${l.idSuffix}`
        : l.entryType === 'assessment'
          ? `l-p1-srs-u${u.unitNo}-assessment`
          : `l-p1-srs-u${u.unitNo}-${lIdx + 1}`,
      lessonNumber: l.entryType === 'assessment' ? '' : l.lessonNumber,
      lessonTitle: l.lessonTitle,
      order: lIdx,
      entryType: l.entryType || 'lesson'
    }));
    return normalizeCurriculumUnit(
      {
        id: unitId,
        educationLevel: 'Primary',
        classGrade: 'P1',
        subject: 'Social and Religious Studies',
        academicYear: '',
        term: '',
        unitNumber: u.unitNumber,
        unitTitle: u.unitTitle,
        keyUnitCompetence: u.keyUnitCompetence,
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
 * REB P1 Science and Elementary Technology (SET) curriculum (2026-2027 Scheme of Work & 2026 Second Edition Syllabus):
 * Primary -> P1 -> Science and Elementary Technology (SET) (6 Units, 31 lessons/exercises + 6 Assessments = 37 entries; 66 periods).
 * Uses deterministic IDs so syncing multiple times never creates duplicates.
 */
const SET_P1_RAW_UNITS: ReadonlyArray<{
  unitNo: number;
  unitNumber: string;
  unitTitle: string;
  keyUnitCompetence: string;
  lessons: ReadonlyArray<{ lessonNumber: string; lessonTitle: string; entryType?: 'lesson' | 'assessment' }>;
}> = [
  {
    unitNo: 1,
    unitNumber: 'Unit 1',
    unitTitle: 'Materials Used at School and at Home',
    keyUnitCompetence: 'Name things we use at home and at school and identify their uses',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Writing materials' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Drawing materials' },
      { lessonNumber: 'Lesson 3 & 4', lessonTitle: 'Reading materials and Time telling materials' },
      { lessonNumber: 'Lesson 5', lessonTitle: 'Storing materials' },
      { lessonNumber: 'Lesson 6', lessonTitle: 'Cleaning materials' },
      { lessonNumber: 'Lesson 7', lessonTitle: 'Kitchen and dining materials' },
      { lessonNumber: 'Lesson 8 & 9', lessonTitle: 'Sitting room materials and Bedroom materials' },
      { lessonNumber: 'Lesson 10 & 11', lessonTitle: 'Home storage and home cleaning materials' },
      { lessonNumber: '', lessonTitle: 'End of unit assessment and remedial session', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 2,
    unitNumber: 'Unit 2',
    unitTitle: 'ICT Tools',
    keyUnitCompetence: 'Identify various ICT tools, their uses and use a radio and a television effectively.',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Names of ICT tools' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Uses of ICT tools' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'Using a radio' },
      { lessonNumber: 'Lesson 4', lessonTitle: 'Using a television' },
      { lessonNumber: '', lessonTitle: 'End of unit assessment and remedial session', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 3,
    unitNumber: 'Unit 3',
    unitTitle: 'Water',
    keyUnitCompetence: 'Name where water comes from and why water is important.',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Sources of water' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Types of water' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'Importance of water' },
      { lessonNumber: '', lessonTitle: 'Exercises/activities on the content' },
      { lessonNumber: '', lessonTitle: 'End of unit assessment and remedial session', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 4,
    unitNumber: 'Unit 4',
    unitTitle: 'Animals',
    keyUnitCompetence: 'Identify domestic, wild and aquatic animals and their importance.',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Domestic animals and their importance' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Wild animals and their importance' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'Aquatic animals' },
      { lessonNumber: '', lessonTitle: 'Exercises/activities on the content' },
      { lessonNumber: '', lessonTitle: 'End of unit assessment and remedial session', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 5,
    unitNumber: 'Unit 5',
    unitTitle: 'Plants',
    keyUnitCompetence: 'Name plants that people grow and plants that grow on their own.',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Cultivated plants' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Non-cultivated plants' },
      { lessonNumber: '', lessonTitle: 'Exercises/activities on the content' },
      { lessonNumber: '', lessonTitle: 'End of unit assessment', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 6,
    unitNumber: 'Unit 6',
    unitTitle: 'Main Parts of the Human Body',
    keyUnitCompetence: 'Name main body parts, say what they do, and keep them clean.',
    lessons: [
      { lessonNumber: 'Lesson 1', lessonTitle: 'Main parts of human body' },
      { lessonNumber: 'Lesson 2', lessonTitle: 'Parts of the head' },
      { lessonNumber: 'Lesson 3', lessonTitle: 'Taking care of human body parts: Washing our body' },
      { lessonNumber: 'Lesson 4', lessonTitle: 'Taking care of human body parts: Washing hands' },
      { lessonNumber: 'Lesson 5', lessonTitle: 'Taking care of human body parts: Brushing the teeth' },
      { lessonNumber: 'Lesson 6', lessonTitle: 'Taking care of human body parts: Cleaning the nose' },
      { lessonNumber: 'Lesson 7', lessonTitle: 'Taking care of human body parts: Doing sports' },
      { lessonNumber: '', lessonTitle: 'Exercises/activities on the content' },
      { lessonNumber: '', lessonTitle: 'End of unit assessment and remedial session', entryType: 'assessment' }
    ]
  }
];

export const buildSetP1CurriculumUnits = (
  actorEmail = 'twizerefelix90@gmail.com'
): CurriculumUnit[] => {
  const baselineCreatedAt = '2026-12-28T07:45:00.000Z';
  return SET_P1_RAW_UNITS.map((u, idx) => {
    const unitId = `u-primary-p1-set-unit-${u.unitNo}`;
    const lessons: CurriculumLesson[] = u.lessons.map((l, lIdx) => ({
      id: l.entryType === 'assessment'
        ? `l-p1-set-u${u.unitNo}-assessment`
        : `l-p1-set-u${u.unitNo}-${lIdx + 1}`,
      lessonNumber: l.entryType === 'assessment' ? '' : l.lessonNumber,
      lessonTitle: l.lessonTitle,
      order: lIdx,
      entryType: l.entryType || 'lesson'
    }));
    return normalizeCurriculumUnit(
      {
        id: unitId,
        educationLevel: 'Primary',
        classGrade: 'P1',
        subject: 'Science and Elementary Technology (SET)',
        academicYear: '',
        term: '',
        unitNumber: u.unitNumber,
        unitTitle: u.unitTitle,
        keyUnitCompetence: u.keyUnitCompetence,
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
 * REB P1 French curriculum (2026-2027 Répartition des contenus & 2026 Nouvelle édition Programme de français):
 * Primary -> P1 -> French (6 Unités, 30 Leçons + 6 Évaluations = 36 entries; 66 header périodes / 69 row sum).
 * Uses deterministic IDs so syncing multiple times never creates duplicates.
 */
const FRENCH_P1_RAW_UNITS: ReadonlyArray<{
  unitNo: number;
  unitNumber: string;
  unitTitle: string;
  keyUnitCompetence: string;
  lessons: ReadonlyArray<{ lessonNumber: string; lessonTitle: string; entryType?: 'lesson' | 'assessment' }>;
}> = [
  {
    unitNo: 1,
    unitNumber: 'Unité 1',
    unitTitle: 'Salutations',
    keyUnitCompetence: 'Utiliser des formules simples de salutation et de politesse pour entrer en contact.',
    lessons: [
      { lessonNumber: 'Leçon 1', lessonTitle: 'Mise en route' },
      { lessonNumber: 'Leçon 2', lessonTitle: 'J’observe et j’écoute' },
      { lessonNumber: 'Leçon 3', lessonTitle: 'Vocabulaire' },
      { lessonNumber: 'Leçon 4', lessonTitle: 'Grammaire et phonétique' },
      { lessonNumber: 'Leçon 5', lessonTitle: 'Production orale' },
      { lessonNumber: '', lessonTitle: 'Leçon 6 – Évaluation de l’unité', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 2,
    unitNumber: 'Unité 2',
    unitTitle: 'Se présenter',
    keyUnitCompetence: 'Se présenter aux membres de sa famille et aux membres de sa classe.',
    lessons: [
      { lessonNumber: 'Leçon 1', lessonTitle: 'Mise en route' },
      { lessonNumber: 'Leçon 2', lessonTitle: 'Je lis et j’écoute' },
      { lessonNumber: 'Leçon 3', lessonTitle: 'Vocabulaire' },
      { lessonNumber: 'Leçon 4', lessonTitle: 'Grammaire et phonétique' },
      { lessonNumber: 'Leçon 5', lessonTitle: 'Production orale' },
      { lessonNumber: '', lessonTitle: 'Leçon 6 – Évaluation', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 3,
    unitNumber: 'Unité 3',
    unitTitle: 'Poser des questions',
    keyUnitCompetence: 'Poser des questions en employant les mots interrogatifs.',
    lessons: [
      { lessonNumber: 'Leçon 1', lessonTitle: 'Mise en route' },
      { lessonNumber: 'Leçon 2', lessonTitle: 'J’observe et j’écoute' },
      { lessonNumber: 'Leçon 3', lessonTitle: 'Vocabulaire' },
      { lessonNumber: 'Leçon 4', lessonTitle: 'Grammaire et phonétique' },
      { lessonNumber: 'Leçon 5', lessonTitle: 'Interaction orale' },
      { lessonNumber: '', lessonTitle: 'Leçon 6 – Évaluation', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 4,
    unitNumber: 'Unité 4',
    unitTitle: 'Présenter quelqu’un',
    keyUnitCompetence:
      'Être capable de présenter une personne (réelle ou imaginaire) en utilisant des expressions simples.',
    lessons: [
      { lessonNumber: 'Leçon 1', lessonTitle: 'Mise en route' },
      { lessonNumber: 'Leçon 2', lessonTitle: 'J’observe/J’écoute et je réponds' },
      { lessonNumber: 'Leçon 3', lessonTitle: 'Vocabulaire' },
      { lessonNumber: 'Leçon 4', lessonTitle: 'Grammaire et phonétique' },
      { lessonNumber: 'Leçon 5', lessonTitle: 'Interaction orale' },
      { lessonNumber: '', lessonTitle: 'Leçon 6 – Évaluation', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 5,
    unitNumber: 'Unité 5',
    unitTitle: 'Ma famille',
    keyUnitCompetence: 'Nommer et présenter les membres de la famille simple.',
    lessons: [
      { lessonNumber: 'Leçon 1', lessonTitle: 'Mise en route' },
      { lessonNumber: 'Leçon 2', lessonTitle: 'J’observe et j’écoute' },
      { lessonNumber: 'Leçon 3', lessonTitle: 'Vocabulaire' },
      { lessonNumber: 'Leçon 4', lessonTitle: 'Grammaire et phonétique' },
      { lessonNumber: 'Leçon 5', lessonTitle: 'Production orale' },
      { lessonNumber: '', lessonTitle: 'Leçon 6 – Évaluation', entryType: 'assessment' }
    ]
  },
  {
    unitNo: 6,
    unitNumber: 'Unité 6',
    unitTitle: 'Les objets de la classe',
    keyUnitCompetence:
      'Identifier, nommer et utiliser les objets de la classe à l’oral dans des situations de communication simple.',
    lessons: [
      { lessonNumber: 'Leçon 1', lessonTitle: 'Mise en route' },
      { lessonNumber: 'Leçon 2', lessonTitle: 'J’observe et j’écoute' },
      { lessonNumber: 'Leçon 3', lessonTitle: 'Vocabulaire' },
      { lessonNumber: 'Leçon 4', lessonTitle: 'Grammaire et phonétique' },
      { lessonNumber: 'Leçon 5', lessonTitle: 'Production orale' },
      { lessonNumber: '', lessonTitle: 'Leçon 6 – Évaluation', entryType: 'assessment' }
    ]
  }
];

export const buildFrenchP1CurriculumUnits = (
  actorEmail = 'twizerefelix90@gmail.com'
): CurriculumUnit[] => {
  const baselineCreatedAt = '2026-12-28T07:45:00.000Z';
  return FRENCH_P1_RAW_UNITS.map((u, idx) => {
    const unitId = `u-primary-p1-french-unit-${u.unitNo}`;
    const lessons: CurriculumLesson[] = u.lessons.map((l, lIdx) => ({
      id: l.entryType === 'assessment'
        ? `l-p1-fr-u${u.unitNo}-assessment`
        : `l-p1-fr-u${u.unitNo}-${lIdx + 1}`,
      lessonNumber: l.entryType === 'assessment' ? '' : l.lessonNumber,
      lessonTitle: l.lessonTitle,
      order: lIdx,
      entryType: l.entryType || 'lesson'
    }));
    return normalizeCurriculumUnit(
      {
        id: unitId,
        educationLevel: 'Primary',
        classGrade: 'P1',
        subject: 'French',
        academicYear: '',
        term: '',
        unitNumber: u.unitNumber,
        unitTitle: u.unitTitle,
        keyUnitCompetence: u.keyUnitCompetence,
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
    ...buildIkinyarwandaP1CurriculumUnits(actorEmail),
    ...buildIkinyarwandaP2CurriculumUnits(actorEmail),
    ...buildMathematicsP1CurriculumUnits(actorEmail),
    ...buildSocialStudiesP1CurriculumUnits(actorEmail),
    ...buildSetP1CurriculumUnits(actorEmail),
    ...buildFrenchP1CurriculumUnits(actorEmail)
  ]);

const hasIkinyarwandaP1 = (units: CurriculumUnit[]): boolean =>
  units.some(
    (u) =>
      u.classGrade.trim().toUpperCase() === 'P1' &&
      u.subject.trim().toLowerCase() === 'ikinyarwanda p1'
  );

const hasIkinyarwandaP2 = (units: CurriculumUnit[]): boolean =>
  units.some((u) => isIkinyarwandaP2Unit(u));

const hasP1SubjectUnits = (units: CurriculumUnit[], targetSubject: string): boolean => {
  const needle = targetSubject.trim().toLowerCase();
  return units.some(
    (u) =>
      u.classGrade.trim().toUpperCase() === 'P1' &&
      u.subject.trim().toLowerCase() === needle
  );
};

export interface CurriculumSnapshot {
  taxonomy: CurriculumTaxonomy;
  units: CurriculumUnit[];
  source: 'firestore' | 'baseline';
  firestoreError?: string;
}

const getBaselineCurriculumTaxonomy = (): CurriculumTaxonomy =>
  normalizeCurriculumTaxonomy(
    {
      levels: ['Primary', 'Secondary'],
      classes: [...ALL_RWANDA_GRADES],
      subjects: [...ALL_OFFICIAL_REB_SUBJECTS, 'Ikinyarwanda P1'],
      academicYears: [],
      terms: [],
      updatedAt: '2026-12-28T07:45:00.000Z',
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
      // Firestore is reachable & empty — display verified baselines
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

    const missingBaselines: CurriculumUnit[] = [
      ...(!hasIkinyarwandaP1(items) ? buildIkinyarwandaP1CurriculumUnits() : []),
      ...(!hasIkinyarwandaP2(items) ? buildIkinyarwandaP2CurriculumUnits() : []),
      ...(!hasP1SubjectUnits(items, 'Mathematics') ? buildMathematicsP1CurriculumUnits() : []),
      ...(!hasP1SubjectUnits(items, 'Social and Religious Studies') ? buildSocialStudiesP1CurriculumUnits() : []),
      ...(!hasP1SubjectUnits(items, 'Science and Elementary Technology (SET)') ? buildSetP1CurriculumUnits() : []),
      ...(!hasP1SubjectUnits(items, 'French') ? buildFrenchP1CurriculumUnits() : [])
    ];

    if (missingBaselines.length > 0) {
      return {
        taxonomy: mergeUnitsIntoTaxonomy(baseTaxFromSnap, missingBaselines),
        units: sortCurriculumUnits([...items, ...missingBaselines]),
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
  const inferredLevel = unit.educationLevel?.trim() || inferEducationLevelFromGrade(unit.classGrade);
  const normalized = normalizeCurriculumUnit(
    { ...unit, educationLevel: inferredLevel },
    actorEmail,
    existingCreatedAt
  );
  if (!normalized.classGrade || !normalized.subject || !normalized.unitTitle) {
    throw new Error('Class/Grade, Subject, and Unit Title are required.');
  }
  if (!normalized.educationLevel) {
    normalized.educationLevel = inferEducationLevelFromGrade(normalized.classGrade) || 'Primary';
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

// ==================== COPY & PASTE BULK UNIT & LESSON HELPERS ====================

export type BulkUnitDuplicateMode = 'skip' | 'update' | 'add_new';

export type BulkUnitDuplicateKind =
  | 'none'
  | 'in_batch'
  | 'same_number_and_title'
  | 'same_title'
  | 'same_number';

export interface ParsedBulkUnitDraft {
  draftId: string;
  unitNumber: string;
  unitTitle: string;
  duplicateKind: BulkUnitDuplicateKind;
  matchedExistingId?: string;
  matchedExistingTitle?: string;
}

export type BulkLessonDuplicateKind = 'none' | 'in_unit' | 'in_batch';

export interface ParsedBulkLessonDraft {
  draftId: string;
  lessonNumber: string;
  lessonTitle: string;
  entryType: 'lesson' | 'assessment';
  duplicateKind: BulkLessonDuplicateKind;
}

const normalizeCompareText = (value?: string): string =>
  String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const normalizeUnitOrdinalKey = (unitNumber?: string): string => {
  const m = String(unitNumber || '').trim().match(/(\d+[a-z]?)/i);
  return m ? m[1].toLowerCase() : '';
};

const makeScopedBulkId = (prefix: string, seed: string, index: number): string => {
  const base = seed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  const rand = Math.random().toString(36).slice(2, 7);
  return sanitizeCurriculumId(`${prefix}-${base ? `${base}-` : ''}${Date.now()}-${index}-${rand}`, prefix);
};

export const extractUnitNumberAndTitle = (rawLine: string): { unitNumber: string; unitTitle: string } => {
  const cleaned = String(rawLine || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return { unitNumber: '', unitTitle: '' };

  // Patterns like: "UNIT 1: Numbers from 1 to 5", "Unit 2 - Shapes", "Umutwe wa 1: Umuco", "Unité 3: ..."
  const labelled = cleaned.match(
    /^(unit[eé]?|umutwe(?:\s+wa)?)\s+(\d+[a-z]?)\s*[:.\-–—]\s*(.+)$/i
  );
  if (labelled) {
    const rawPrefix = labelled[1].trim();
    const num = labelled[2].trim();
    const title = labelled[3].trim();
    const normalizedPrefix = /^umutwe/i.test(rawPrefix)
      ? 'Umutwe wa'
      : /^unit[eé]$/i.test(rawPrefix) && /[eé]$/i.test(rawPrefix)
        ? 'Unité'
        : 'Unit';
    return {
      unitNumber: `${normalizedPrefix} ${num}`.slice(0, CURRICULUM_LIMITS.maxUnitNumberLen),
      unitTitle: title.slice(0, CURRICULUM_LIMITS.maxUnitTitleLen)
    };
  }

  // Patterns like: "1. Numbers from 1 to 5" or "1: Numbers from 1 to 5"
  const numbered = cleaned.match(/^(\d+[a-z]?)\s*[:.)\-–—]\s+(.+)$/);
  if (numbered) {
    return {
      unitNumber: `Unit ${numbered[1].trim()}`.slice(0, CURRICULUM_LIMITS.maxUnitNumberLen),
      unitTitle: numbered[2].trim().slice(0, CURRICULUM_LIMITS.maxUnitTitleLen)
    };
  }

  // Strip bullet prefix if pasted from a bullet list
  const unbulleted = cleaned.replace(/^[-•*]\s+/, '').trim();
  return {
    unitNumber: '',
    unitTitle: unbulleted.slice(0, CURRICULUM_LIMITS.maxUnitTitleLen)
  };
};

const classifyUnitAgainstExisting = (
  unitNumber: string,
  unitTitle: string,
  existingUnits: CurriculumUnit[]
): { kind: BulkUnitDuplicateKind; match?: CurriculumUnit } => {
  const normTitle = normalizeCompareText(unitTitle);
  const normNum = normalizeUnitOrdinalKey(unitNumber);
  if (!normTitle) return { kind: 'none' };

  const exactBoth = existingUnits.find(
    (u) =>
      normalizeCompareText(u.unitTitle) === normTitle &&
      Boolean(normNum) &&
      normalizeUnitOrdinalKey(u.unitNumber) === normNum
  );
  if (exactBoth) return { kind: 'same_number_and_title', match: exactBoth };

  const sameTitle = existingUnits.find((u) => normalizeCompareText(u.unitTitle) === normTitle);
  if (sameTitle) return { kind: 'same_title', match: sameTitle };

  if (normNum) {
    const sameNumber = existingUnits.find((u) => normalizeUnitOrdinalKey(u.unitNumber) === normNum);
    if (sameNumber) return { kind: 'same_number', match: sameNumber };
  }

  return { kind: 'none' };
};

export const recheckBulkUnitDrafts = (
  drafts: ParsedBulkUnitDraft[],
  existingUnitsInClassSubject: CurriculumUnit[]
): ParsedBulkUnitDraft[] => {
  const seenTitles = new Set<string>();
  return drafts.map((d) => {
    const titleKey = normalizeCompareText(d.unitTitle);
    if (!titleKey) {
      return { ...d, duplicateKind: 'none', matchedExistingId: undefined, matchedExistingTitle: undefined };
    }
    const existingCheck = classifyUnitAgainstExisting(d.unitNumber, d.unitTitle, existingUnitsInClassSubject);
    if (seenTitles.has(titleKey)) {
      return {
        ...d,
        duplicateKind: 'in_batch',
        matchedExistingId: existingCheck.match?.id,
        matchedExistingTitle: existingCheck.match?.unitTitle
      };
    }
    seenTitles.add(titleKey);
    return {
      ...d,
      duplicateKind: existingCheck.kind,
      matchedExistingId: existingCheck.match?.id,
      matchedExistingTitle: existingCheck.match?.unitTitle
    };
  });
};

export const parseBulkUnitsText = (
  rawText: string,
  existingUnitsInClassSubject: CurriculumUnit[] = []
): ParsedBulkUnitDraft[] => {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rawDrafts: ParsedBulkUnitDraft[] = [];
  lines.forEach((line, idx) => {
    const { unitNumber, unitTitle } = extractUnitNumberAndTitle(line);
    if (!unitTitle) return;
    rawDrafts.push({
      draftId: makeScopedBulkId('udraft', unitTitle, idx),
      unitNumber,
      unitTitle,
      duplicateKind: 'none'
    });
  });

  return recheckBulkUnitDrafts(rawDrafts, existingUnitsInClassSubject);
};

export interface BuildBulkUnitImportPlanParams {
  drafts: ParsedBulkUnitDraft[];
  classGrade: string;
  subject: string;
  academicYear?: string;
  term?: string;
  existingUnits: CurriculumUnit[];
  duplicateMode: BulkUnitDuplicateMode;
  actorEmail: string;
}

export interface BulkUnitImportPlan {
  toWrite: CurriculumUnit[];
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
}

export const buildBulkUnitImportPlan = ({
  drafts,
  classGrade,
  subject,
  academicYear = '',
  term = '',
  existingUnits,
  duplicateMode,
  actorEmail
}: BuildBulkUnitImportPlanParams): BulkUnitImportPlan => {
  const cleanClass = classGrade.trim().slice(0, CURRICULUM_LIMITS.maxClassLen);
  const cleanSubject = subject.trim().slice(0, CURRICULUM_LIMITS.maxSubjectLen);
  const cleanYear = academicYear.trim().slice(0, CURRICULUM_LIMITS.maxYearLen);
  const cleanTerm = term.trim().slice(0, CURRICULUM_LIMITS.maxTermLen);
  const silentLevel = inferEducationLevelFromGrade(cleanClass) || 'Primary';

  const groupExisting = existingUnits.filter(
    (u) =>
      normFilterVal(u.classGrade) === normFilterVal(cleanClass) &&
      subjectMatchesFilter(u.subject, cleanSubject)
  );

  let nextOrder = groupExisting.reduce((max, u) => Math.max(max, u.order), -1) + 1;
  const seenBatchTitleKeys = new Set<string>();
  const usedIds = new Set(existingUnits.map((u) => u.id));
  const toWrite: CurriculumUnit[] = [];
  let createdCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  drafts.forEach((draft, idx) => {
    const cleanTitle = draft.unitTitle.trim().slice(0, CURRICULUM_LIMITS.maxUnitTitleLen);
    const cleanNum = draft.unitNumber.trim().slice(0, CURRICULUM_LIMITS.maxUnitNumberLen);
    if (!cleanTitle) {
      skippedCount += 1;
      return;
    }

    const titleKey = normalizeCompareText(cleanTitle);
    const isBatchDup = seenBatchTitleKeys.has(titleKey);
    if (isBatchDup && duplicateMode !== 'add_new') {
      skippedCount += 1;
      return;
    }
    seenBatchTitleKeys.add(titleKey);

    const matchInfo = classifyUnitAgainstExisting(cleanNum, cleanTitle, groupExisting);
    const existing = matchInfo.match;

    if (
      existing &&
      (matchInfo.kind === 'same_number_and_title' || matchInfo.kind === 'same_title') &&
      duplicateMode === 'skip'
    ) {
      skippedCount += 1;
      return;
    }

    if (existing && duplicateMode === 'update') {
      const updated = normalizeCurriculumUnit(
        {
          ...existing,
          educationLevel: existing.educationLevel || silentLevel,
          classGrade: cleanClass,
          subject: cleanSubject,
          academicYear: cleanYear || existing.academicYear,
          term: cleanTerm || existing.term,
          unitNumber: cleanNum || existing.unitNumber,
          unitTitle: cleanTitle,
          lessons: existing.lessons
        },
        actorEmail || 'admin',
        existing.createdAt
      );
      toWrite.push(updated);
      updatedCount += 1;
      return;
    }

    let newId = makeScopedBulkId('u', `${cleanClass}-${cleanSubject}-${cleanTitle}`, idx);
    let bump = 0;
    while (usedIds.has(newId)) {
      bump += 1;
      newId = makeScopedBulkId('u', `${cleanClass}-${cleanSubject}-${bump}`, idx + bump);
    }
    usedIds.add(newId);

    const created = normalizeCurriculumUnit(
      {
        id: newId,
        educationLevel: silentLevel,
        classGrade: cleanClass,
        subject: cleanSubject,
        academicYear: cleanYear,
        term: cleanTerm,
        unitNumber: cleanNum,
        unitTitle: cleanTitle,
        keyUnitCompetence: '',
        order: nextOrder,
        lessons: []
      },
      actorEmail || 'admin'
    );
    nextOrder += 1;
    toWrite.push(created);
    createdCount += 1;
  });

  return { toWrite, createdCount, updatedCount, skippedCount };
};

export const commitBulkUnitImport = async (
  params: BuildBulkUnitImportPlanParams & { currentTaxonomy: CurriculumTaxonomy }
): Promise<{
  savedUnits: CurriculumUnit[];
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  taxonomy: CurriculumTaxonomy;
}> => {
  const { currentTaxonomy, actorEmail, ...planParams } = params;
  const plan = buildBulkUnitImportPlan({ ...planParams, actorEmail });
  if (plan.toWrite.length === 0) {
    return {
      savedUnits: [],
      createdCount: 0,
      updatedCount: 0,
      skippedCount: plan.skippedCount,
      taxonomy: currentTaxonomy
    };
  }

  const { initFirestoreAsync } = await import('../config/firebase');
  const db = await initFirestoreAsync();
  if (!db) {
    throw new Error('Firebase Firestore is not initialized. Please check your connection.');
  }
  const { doc, writeBatch } = await import('firebase/firestore');
  const CHUNK_SIZE = 400;
  for (let i = 0; i < plan.toWrite.length; i += CHUNK_SIZE) {
    const chunk = plan.toWrite.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const unit of chunk) {
      batch.set(doc(db, CURRICULUM_UNITS_COLLECTION, unit.id), unit);
    }
    await batch.commit();
  }

  const nextTaxonomy = mergeUnitsIntoTaxonomy(currentTaxonomy, plan.toWrite, actorEmail || 'admin');
  await saveCurriculumTaxonomy(nextTaxonomy, actorEmail || 'admin');

  return {
    savedUnits: plan.toWrite,
    createdCount: plan.createdCount,
    updatedCount: plan.updatedCount,
    skippedCount: plan.skippedCount,
    taxonomy: nextTaxonomy
  };
};

export const extractLessonNumberAndTitle = (
  rawLine: string
): { lessonNumber: string; lessonTitle: string; entryType: 'lesson' | 'assessment' } => {
  const cleaned = String(rawLine || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return { lessonNumber: '', lessonTitle: '', entryType: 'lesson' };

  const unbulleted = cleaned.replace(/^[-•*]\s+/, '').trim();

  // Check dotted lesson numbers like "1.1 Talking about hobbies" or "1.2: Reading"
  const dottedMatch = unbulleted.match(/^(\d+\.\d+[a-z]?)\s*[:.\-–—]?\s+(.+)$/i);
  if (dottedMatch) {
    const title = dottedMatch[2].trim().slice(0, CURRICULUM_LIMITS.maxLessonTitleLen);
    const isAssess = title.toLowerCase() === 'end of unit assessment';
    return {
      lessonNumber: isAssess ? '' : dottedMatch[1].trim().slice(0, 40),
      lessonTitle: title,
      entryType: isAssess ? 'assessment' : 'lesson'
    };
  }

  // Strip simple list prefixes like "1. ", "2) ", "1 - " while letting auto-numbering remain clean
  const simpleNumMatch = unbulleted.match(/^(\d+)\s*[.)\-–—]\s+(.+)$/);
  if (simpleNumMatch) {
    const title = simpleNumMatch[2].trim().slice(0, CURRICULUM_LIMITS.maxLessonTitleLen);
    const isAssess = title.toLowerCase() === 'end of unit assessment';
    return {
      lessonNumber: '',
      lessonTitle: title,
      entryType: isAssess ? 'assessment' : 'lesson'
    };
  }

  const title = unbulleted.slice(0, CURRICULUM_LIMITS.maxLessonTitleLen);
  const isAssess = title.toLowerCase() === 'end of unit assessment';
  return {
    lessonNumber: '',
    lessonTitle: title,
    entryType: isAssess ? 'assessment' : 'lesson'
  };
};

export const recheckBulkLessonDrafts = (
  drafts: ParsedBulkLessonDraft[],
  existingLessons: CurriculumLesson[]
): ParsedBulkLessonDraft[] => {
  const existingKeys = new Set(
    existingLessons.map(
      (l) => `${normalizeCompareText(l.lessonTitle)}||${isCurriculumAssessment(l) ? 'assessment' : 'lesson'}`
    )
  );
  const seenBatchKeys = new Set<string>();
  return drafts.map((d) => {
    const titleKey = normalizeCompareText(d.lessonTitle);
    const entryKey = `${titleKey}||${d.entryType}`;
    if (!titleKey) return { ...d, duplicateKind: 'none' };
    if (existingKeys.has(entryKey)) {
      return { ...d, duplicateKind: 'in_unit' };
    }
    if (seenBatchKeys.has(entryKey)) {
      return { ...d, duplicateKind: 'in_batch' };
    }
    seenBatchKeys.add(entryKey);
    return { ...d, duplicateKind: 'none' };
  });
};

export const parseBulkLessonsText = (
  rawText: string,
  existingLessons: CurriculumLesson[] = []
): ParsedBulkLessonDraft[] => {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rawDrafts: ParsedBulkLessonDraft[] = [];
  lines.forEach((line, idx) => {
    const { lessonNumber, lessonTitle, entryType } = extractLessonNumberAndTitle(line);
    if (!lessonTitle) return;
    rawDrafts.push({
      draftId: makeScopedBulkId('ldraft', lessonTitle, idx),
      lessonNumber,
      lessonTitle,
      entryType,
      duplicateKind: 'none'
    });
  });

  return recheckBulkLessonDrafts(rawDrafts, existingLessons);
};

export interface BuildBulkLessonsUpdatePlanParams {
  targetUnit: CurriculumUnit;
  drafts: ParsedBulkLessonDraft[];
  skipDuplicates: boolean;
  actorEmail: string;
}

export interface BulkLessonsUpdatePlan {
  updatedUnit: CurriculumUnit;
  addedCount: number;
  skippedCount: number;
  truncatedCount: number;
}

export const buildBulkLessonsUpdatePlan = ({
  targetUnit,
  drafts,
  skipDuplicates,
  actorEmail
}: BuildBulkLessonsUpdatePlanParams): BulkLessonsUpdatePlan => {
  const existingSorted = sortCurriculumLessons(targetUnit.lessons).map((l, idx) => ({
    ...l,
    order: idx
  }));
  const existingKeys = new Set(
    existingSorted.map(
      (l) => `${normalizeCompareText(l.lessonTitle)}||${isCurriculumAssessment(l) ? 'assessment' : 'lesson'}`
    )
  );
  const usedLessonIds = new Set(existingSorted.map((l) => l.id));
  const seenBatchKeys = new Set<string>();
  const nextLessons: CurriculumLesson[] = [...existingSorted];
  let lessonCounter = existingSorted.filter((l) => !isCurriculumAssessment(l)).length;
  let addedCount = 0;
  let skippedCount = 0;
  let truncatedCount = 0;

  drafts.forEach((draft, idx) => {
    const cleanTitle = draft.lessonTitle.trim().slice(0, CURRICULUM_LIMITS.maxLessonTitleLen);
    if (!cleanTitle) {
      skippedCount += 1;
      return;
    }
    const entryType: 'lesson' | 'assessment' =
      draft.entryType === 'assessment' || cleanTitle.toLowerCase() === 'end of unit assessment'
        ? 'assessment'
        : 'lesson';
    const entryKey = `${normalizeCompareText(cleanTitle)}||${entryType}`;

    if (skipDuplicates && (existingKeys.has(entryKey) || seenBatchKeys.has(entryKey))) {
      skippedCount += 1;
      return;
    }

    if (nextLessons.length >= CURRICULUM_LIMITS.maxLessonsPerUnit) {
      truncatedCount += 1;
      return;
    }

    seenBatchKeys.add(entryKey);
    let newId = makeScopedBulkId('l', targetUnit.id, idx);
    let bump = 0;
    while (usedLessonIds.has(newId)) {
      bump += 1;
      newId = makeScopedBulkId('l', `${targetUnit.id}-${bump}`, idx + bump);
    }
    usedLessonIds.add(newId);

    if (entryType === 'lesson') {
      lessonCounter += 1;
    }
    nextLessons.push({
      id: newId,
      lessonNumber:
        entryType === 'assessment'
          ? ''
          : (draft.lessonNumber.trim() || String(lessonCounter)).slice(0, 40),
      lessonTitle: cleanTitle,
      order: nextLessons.length,
      entryType
    });
    addedCount += 1;
  });

  const silentLevel =
    targetUnit.educationLevel?.trim() || inferEducationLevelFromGrade(targetUnit.classGrade) || 'Primary';

  const updatedUnit = normalizeCurriculumUnit(
    {
      ...targetUnit,
      educationLevel: silentLevel,
      lessons: nextLessons
    },
    actorEmail || 'admin',
    targetUnit.createdAt
  );

  return { updatedUnit, addedCount, skippedCount, truncatedCount };
};

export const commitBulkLessonsToUnit = async (
  params: BuildBulkLessonsUpdatePlanParams
): Promise<BulkLessonsUpdatePlan> => {
  const plan = buildBulkLessonsUpdatePlan(params);
  if (plan.addedCount === 0) {
    return plan;
  }
  const savedUnit = await saveCurriculumUnit(
    plan.updatedUnit,
    params.actorEmail || 'admin',
    params.targetUnit.createdAt
  );
  return { ...plan, updatedUnit: savedUnit };
};

export const removeLessonFromUnitPure = (
  unit: CurriculumUnit,
  lessonId: string,
  actorEmail = 'admin'
): CurriculumUnit => {
  const remaining = sortCurriculumLessons(unit.lessons)
    .filter((l) => l.id !== lessonId)
    .map((l, idx) => ({ ...l, order: idx }));
  const silentLevel =
    unit.educationLevel?.trim() || inferEducationLevelFromGrade(unit.classGrade) || 'Primary';
  return normalizeCurriculumUnit(
    { ...unit, educationLevel: silentLevel, lessons: remaining },
    actorEmail,
    unit.createdAt
  );
};

export const updateLessonInUnitPure = (
  unit: CurriculumUnit,
  lessonId: string,
  updates: Partial<Pick<CurriculumLesson, 'lessonNumber' | 'lessonTitle' | 'entryType'>>,
  actorEmail = 'admin'
): CurriculumUnit => {
  const updatedLessons = sortCurriculumLessons(unit.lessons).map((l, idx) => {
    if (l.id !== lessonId) return { ...l, order: idx };
    const nextTitle =
      updates.lessonTitle !== undefined ? updates.lessonTitle.trim() : l.lessonTitle;
    const nextType: 'lesson' | 'assessment' =
      updates.entryType ||
      (nextTitle.toLowerCase() === 'end of unit assessment' ? 'assessment' : l.entryType || 'lesson');
    return {
      ...l,
      lessonNumber:
        nextType === 'assessment'
          ? ''
          : (updates.lessonNumber !== undefined ? updates.lessonNumber.trim() : l.lessonNumber),
      lessonTitle: nextTitle,
      entryType: nextType,
      order: idx
    };
  });
  const silentLevel =
    unit.educationLevel?.trim() || inferEducationLevelFromGrade(unit.classGrade) || 'Primary';
  return normalizeCurriculumUnit(
    { ...unit, educationLevel: silentLevel, lessons: updatedLessons },
    actorEmail,
    unit.createdAt
  );
};

export const deleteCurriculumLessonFromUnit = async (
  unit: CurriculumUnit,
  lessonId: string,
  actorEmail: string
): Promise<CurriculumUnit> => {
  const nextUnit = removeLessonFromUnitPure(unit, lessonId, actorEmail || 'admin');
  return saveCurriculumUnit(nextUnit, actorEmail || 'admin', unit.createdAt);
};

export const updateCurriculumLessonInUnit = async (
  unit: CurriculumUnit,
  lessonId: string,
  updates: Partial<Pick<CurriculumLesson, 'lessonNumber' | 'lessonTitle' | 'entryType'>>,
  actorEmail: string
): Promise<CurriculumUnit> => {
  if (updates.lessonTitle !== undefined && !updates.lessonTitle.trim()) {
    throw new Error('Lesson Title cannot be empty.');
  }
  const nextUnit = updateLessonInUnitPure(unit, lessonId, updates, actorEmail || 'admin');
  return saveCurriculumUnit(nextUnit, actorEmail || 'admin', unit.createdAt);
};

export const renameCurriculumSubjectInClass = async (params: {
  classGrade: string;
  oldSubject: string;
  newSubject: string;
  allUnits: CurriculumUnit[];
  currentTaxonomy: CurriculumTaxonomy;
  actorEmail: string;
}): Promise<{ updatedUnits: CurriculumUnit[]; taxonomy: CurriculumTaxonomy }> => {
  const cleanClass = params.classGrade.trim();
  const cleanOld = params.oldSubject.trim();
  const cleanNew = params.newSubject.trim().slice(0, CURRICULUM_LIMITS.maxSubjectLen);
  if (!cleanClass || !cleanOld || !cleanNew) {
    throw new Error('Class, current Subject name, and new Subject name are required.');
  }

  const affected = params.allUnits.filter(
    (u) =>
      normFilterVal(u.classGrade) === normFilterVal(cleanClass) &&
      normFilterVal(u.subject) === normFilterVal(cleanOld)
  );

  const otherSubjectExistsInClass = params.allUnits.some(
    (u) =>
      normFilterVal(u.classGrade) === normFilterVal(cleanClass) &&
      normFilterVal(u.subject) === normFilterVal(cleanNew) &&
      normFilterVal(u.subject) !== normFilterVal(cleanOld)
  );
  if (otherSubjectExistsInClass) {
    throw new Error(`Subject "${cleanNew}" already exists in ${cleanClass}.`);
  }

  const updatedUnits: CurriculumUnit[] = [];
  if (affected.length > 0) {
    const { initFirestoreAsync } = await import('../config/firebase');
    const db = await initFirestoreAsync();
    if (!db) {
      throw new Error('Firebase Firestore is not initialized. Please check your connection.');
    }
    const { doc, writeBatch } = await import('firebase/firestore');
    const CHUNK_SIZE = 400;
    for (let i = 0; i < affected.length; i += CHUNK_SIZE) {
      const chunk = affected.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const u of chunk) {
        const silentLevel =
          u.educationLevel?.trim() || inferEducationLevelFromGrade(u.classGrade) || 'Primary';
        const next = normalizeCurriculumUnit(
          { ...u, educationLevel: silentLevel, subject: cleanNew },
          params.actorEmail || 'admin',
          u.createdAt
        );
        batch.set(doc(db, CURRICULUM_UNITS_COLLECTION, next.id), next);
        updatedUnits.push(next);
      }
      await batch.commit();
    }
  }

  const stillUsedElsewhere = params.allUnits.some(
    (u) =>
      normFilterVal(u.classGrade) !== normFilterVal(cleanClass) &&
      normFilterVal(u.subject) === normFilterVal(cleanOld)
  );
  const nextSubjects = [
    ...params.currentTaxonomy.subjects.filter(
      (s) => stillUsedElsewhere || normFilterVal(s) !== normFilterVal(cleanOld)
    ),
    cleanNew
  ];
  const nextTaxonomy = await saveCurriculumTaxonomy(
    { ...params.currentTaxonomy, subjects: nextSubjects },
    params.actorEmail || 'admin'
  );

  return { updatedUnits, taxonomy: nextTaxonomy };
};

export const deleteCurriculumSubjectInClass = async (params: {
  classGrade: string;
  subject: string;
  allUnits: CurriculumUnit[];
  currentTaxonomy: CurriculumTaxonomy;
  deleteUnits: boolean;
  actorEmail: string;
}): Promise<{ deletedUnitIds: string[]; taxonomy: CurriculumTaxonomy }> => {
  const cleanClass = params.classGrade.trim();
  const cleanSubject = params.subject.trim();
  const matching = params.allUnits.filter(
    (u) =>
      normFilterVal(u.classGrade) === normFilterVal(cleanClass) &&
      normFilterVal(u.subject) === normFilterVal(cleanSubject)
  );

  const deletedUnitIds: string[] = [];
  if (params.deleteUnits && matching.length > 0) {
    const { initFirestoreAsync } = await import('../config/firebase');
    const db = await initFirestoreAsync();
    if (!db) {
      throw new Error('Firebase Firestore is not initialized. Please check your connection.');
    }
    const { doc, writeBatch } = await import('firebase/firestore');
    const CHUNK_SIZE = 400;
    for (let i = 0; i < matching.length; i += CHUNK_SIZE) {
      const chunk = matching.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const u of chunk) {
        batch.delete(doc(db, CURRICULUM_UNITS_COLLECTION, sanitizeCurriculumId(u.id, 'u')));
        deletedUnitIds.push(u.id);
      }
      await batch.commit();
    }
  }

  const remainingUnits = params.allUnits.filter((u) => !deletedUnitIds.includes(u.id));
  const stillUsed = remainingUnits.some(
    (u) => normFilterVal(u.subject) === normFilterVal(cleanSubject)
  );
  let nextTaxonomy = params.currentTaxonomy;
  if (!stillUsed) {
    nextTaxonomy = await saveCurriculumTaxonomy(
      {
        ...params.currentTaxonomy,
        subjects: params.currentTaxonomy.subjects.filter(
          (s) => normFilterVal(s) !== normFilterVal(cleanSubject)
        )
      },
      params.actorEmail || 'admin'
    );
  }

  return { deletedUnitIds, taxonomy: nextTaxonomy };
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
  language: 'en' | 'rw' | 'fr' | 'sw' = 'en'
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

// ==================== STRUCTURED SPECIAL EDUCATIONAL NEEDS ====================

export type SpecialNeedsCategoryId =
  | 'visual_impairment'
  | 'hearing_impairment'
  | 'physical_mobility'
  | 'intellectual_disabilities'
  | 'specific_learning_difficulties';

export interface SpecialNeedsCategoryOption {
  id: SpecialNeedsCategoryId;
  label: string;
}

export interface SpecialNeedsSelection {
  categoryId: SpecialNeedsCategoryId;
  count: number;
}

export const SPECIAL_NEEDS_CATEGORIES: ReadonlyArray<SpecialNeedsCategoryOption> = [
  { id: 'visual_impairment', label: 'Visual impairment' },
  { id: 'hearing_impairment', label: 'Hearing impairment' },
  { id: 'physical_mobility', label: 'Physical disabilities / mobility difficulties' },
  { id: 'intellectual_disabilities', label: 'Intellectual disabilities' },
  { id: 'specific_learning_difficulties', label: 'Specific learning difficulties' }
];

const SPECIAL_NEEDS_ORDER_MAP = new Map<SpecialNeedsCategoryId, number>(
  SPECIAL_NEEDS_CATEGORIES.map((c, idx) => [c.id, idx])
);

const SPECIAL_NEEDS_LABEL_MAP = new Map<SpecialNeedsCategoryId, string>(
  SPECIAL_NEEDS_CATEGORIES.map((c) => [c.id, c.label])
);

const SPECIAL_NEEDS_LABEL_TO_ID = new Map<string, SpecialNeedsCategoryId>(
  SPECIAL_NEEDS_CATEGORIES.map((c) => [c.label.toLowerCase(), c.id])
);

/**
 * Validates and normalizes a learner count to a positive integer (>= 1).
 * Returns null for empty, non-numeric, zero, negative, or non-finite values.
 */
export const normalizeSpecialNeedsCount = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const num = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(num)) return null;
  const intVal = Math.floor(num);
  return intVal >= 1 ? intVal : null;
};

/**
 * Deduplicates, validates (integer >= 1), and sorts SEN selections into the canonical 5-category order.
 */
export const normalizeSpecialNeedsSelections = (
  items?: ReadonlyArray<Partial<SpecialNeedsSelection>> | null
): SpecialNeedsSelection[] => {
  if (!Array.isArray(items) || items.length === 0) return [];
  const byId = new Map<SpecialNeedsCategoryId, number>();
  for (const item of items) {
    if (!item || !item.categoryId || !SPECIAL_NEEDS_LABEL_MAP.has(item.categoryId)) continue;
    const validCount = normalizeSpecialNeedsCount(item.count);
    if (validCount === null) continue;
    byId.set(item.categoryId, validCount);
  }
  return Array.from(byId.entries())
    .sort((a, b) => (SPECIAL_NEEDS_ORDER_MAP.get(a[0]) ?? 99) - (SPECIAL_NEEDS_ORDER_MAP.get(b[0]) ?? 99))
    .map(([categoryId, count]) => ({ categoryId, count }));
};

/**
 * Formats selected SEN categories into the required single English sentence:
 * "Visual impairment – 2 learners; Hearing impairment – 1 learner; Specific learning difficulties – 3 learners."
 * Returns empty string when no category is selected.
 */
export const formatSpecialNeedsSelections = (
  items?: ReadonlyArray<Partial<SpecialNeedsSelection>> | null
): string => {
  const normalized = normalizeSpecialNeedsSelections(items);
  if (normalized.length === 0) return '';
  const parts = normalized.map(({ categoryId, count }) => {
    const label = SPECIAL_NEEDS_LABEL_MAP.get(categoryId) || categoryId;
    return `${label} – ${count} ${count === 1 ? 'learner' : 'learners'}`;
  });
  return `${parts.join('; ')}.`;
};

/**
 * Attempts to parse an existing formatted SEN sentence back into structured selections
 * so older saved plans formatted with the 5 standard categories reopen seamlessly.
 */
export const parseSpecialNeedsFromText = (text?: string | null): SpecialNeedsSelection[] => {
  if (!text || typeof text !== 'string') return [];
  const cleaned = text.trim().replace(/\.+$/, '');
  if (!cleaned) return [];
  const segments = cleaned.split(';').map((s) => s.trim()).filter(Boolean);
  const parsed: SpecialNeedsSelection[] = [];
  for (const seg of segments) {
    const match = seg.match(/^(.+?)\s*[–—-]\s*(\d+)\s+learners?$/i);
    if (!match) continue;
    const labelKey = match[1].trim().toLowerCase();
    const categoryId = SPECIAL_NEEDS_LABEL_TO_ID.get(labelKey);
    const count = normalizeSpecialNeedsCount(match[2]);
    if (categoryId && count !== null) {
      parsed.push({ categoryId, count });
    }
  }
  return normalizeSpecialNeedsSelections(parsed);
};

/**
 * Resolves the exact Special Educational Needs text for Preview, Final Document, Print & Word/PDF export.
 * Prioritizes structured selected categories when present; otherwise falls back to legacy free-text value.
 */
export const resolveSpecialNeedsDisplayText = (
  plan: Pick<LessonPlan, 'specialNeedsLearners' | 'specialNeedsCategories'>
): string => {
  const formatted = formatSpecialNeedsSelections(plan.specialNeedsCategories);
  if (formatted) return formatted;
  return (plan.specialNeedsLearners || '').trim();
};

