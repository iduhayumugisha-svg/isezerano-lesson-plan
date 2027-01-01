import { collection, doc, getDocs, getDoc, setDoc, deleteDoc, onSnapshot, query, where } from 'firebase/firestore';
import { NurseryStudent, StudentTermAssessment, NurserySchoolInfo, EMPTY_NURSERY_SCHOOL_INFO, NURSERY_ASSESSMENT_CRITERIA, NurserySubjectsAndColorsSettings, DEFAULT_REPORT_CARD_COLORS, NurserySubjectItem, ConfigurablePerformanceLevel, DEFAULT_PERFORMANCE_LEVELS, NurseryEditableElementOverride } from '../types/nurseryReport';
import { initFirestoreIfConfigured, getFirebaseAuth } from '../config/firebase';
import { BulkImportResult, BulkImportRowOutcome, EvaluatedStudentRow, deterministicStudentIdFromKey } from '../utils/nurseryStudentImport';
import React from 'react';

const FIRESTORE_COLLECTIONS = {
  STUDENTS: 'nursery_students',
  SCHOOL_INFO: 'nursery_school_settings',
  ASSESSMENTS: 'nursery_assessments',
  APP_SETTINGS: 'appSettings'
};

const getLocalKey = (prefix: string, uid?: string | null): string => {
  return uid ? `${prefix}_${uid}` : `${prefix}_unauth`;
};

/* =========================================================================
   1. NURSERY SCHOOL INFO (SEPARATE & PRIVATE PER TEACHER)
   ========================================================================= */

export const getLocalNurserySchoolInfo = (userUid?: string | null): NurserySchoolInfo => {
  try {
    const key = getLocalKey('nursery_real_school_info', userUid);
    const raw = localStorage.getItem(key);
    if (raw) {
      return { ...EMPTY_NURSERY_SCHOOL_INFO, ...JSON.parse(raw) };
    }
  } catch (err) {
    console.warn('Notice reading local nursery school info:', err);
  }
  return { ...EMPTY_NURSERY_SCHOOL_INFO };
};

export const saveNurserySchoolInfo = async (
  info: NurserySchoolInfo,
  userUid?: string | null,
  userEmail?: string | null
): Promise<{ success: boolean; error?: string }> => {
  try {
    const auth = getFirebaseAuth();
    const effectiveUid = userUid || auth?.currentUser?.uid;
    const effectiveEmail = userEmail || auth?.currentUser?.email || '';

    if (!effectiveUid) {
      return { 
        success: false, 
        error: 'Nyamuneka banza winjire na Konti ya Google kugira ngo ubike amakuru y\'ishuri ryawe.' 
      };
    }

    const payload: NurserySchoolInfo = {
      ...info,
      ownerUid: effectiveUid,
      ownerEmail: effectiveEmail,
      updatedAt: new Date().toISOString()
    };

    // 1. Save local per user UID immediately
    const key = getLocalKey('nursery_real_school_info', effectiveUid);
    localStorage.setItem(key, JSON.stringify(payload));

    // 2. Save to Firestore under doc ID = effectiveUid
    const db = initFirestoreIfConfigured();
    if (db) {
      const docRef = doc(db, FIRESTORE_COLLECTIONS.SCHOOL_INFO, effectiveUid);
      await setDoc(docRef, payload, { merge: true });
    }
    return { success: true };
  } catch (err: any) {
    console.warn('Notice saving nursery school info:', err);
    const code = err?.code || '';
    if (code === 'permission-denied') {
      return { 
        success: false, 
        error: "Missing or insufficient permissions: Nyamuneka shyira amategeko mashya ya 'firestore.rules' muri Firebase Console (Firestore Database > Rules)." 
      };
    }
    return { success: false, error: err.message || 'Error saving school info' };
  }
};

export const subscribeToNurserySchoolInfo = (
  callback: (info: NurserySchoolInfo) => void,
  userUid?: string | null,
  isAdmin?: boolean
): (() => void) => {
  // Deliver cached value immediately
  callback(getLocalNurserySchoolInfo(userUid));

  if (!userUid) {
    return () => {};
  }

  const db = initFirestoreIfConfigured();
  if (!db) {
    return () => {};
  }

  try {
    const docRef = doc(db, FIRESTORE_COLLECTIONS.SCHOOL_INFO, userUid);
    const unsubscribe = onSnapshot(docRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data() as NurserySchoolInfo;
        const merged = { ...EMPTY_NURSERY_SCHOOL_INFO, ...data };
        localStorage.setItem(getLocalKey('nursery_real_school_info', userUid), JSON.stringify(merged));
        callback(merged);
      }
    }, (err) => {
      console.warn('Firestore school info sync warning:', err);
    });

    return unsubscribe;
  } catch (err) {
    console.warn('Could not setup school info listener:', err);
    return () => {};
  }
};

/* =========================================================================
   2. NURSERY STUDENTS MANAGEMENT (PRIVATE PER TEACHER; ADMIN SEES ALL)
   ========================================================================= */

const getRegSeqKey = (uid?: string | null): string => getLocalKey('nursery_reg_seq', uid);

const readStoredRegSeq = (uid?: string | null): number => {
  try {
    const raw = localStorage.getItem(getRegSeqKey(uid));
    const parsed = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
};

const writeStoredRegSeq = (uid: string | null | undefined, value: number): void => {
  try {
    if (Number.isFinite(value) && value > 0) {
      const current = readStoredRegSeq(uid);
      localStorage.setItem(getRegSeqKey(uid), String(Math.max(current, Math.floor(value))));
    }
  } catch {
    // Ignore storage quota errors gracefully
  }
};

const extractPositiveRegNumber = (regNo?: string): number => {
  if (!regNo || typeof regNo !== 'string') return 0;
  const trimmed = regNo.trim();
  if (/^\d+$/.test(trimmed)) {
    const n = parseInt(trimmed, 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }
  // Support legacy prefixed formats like "N1-004" without colliding numeric suffixes
  const trailingMatch = trimmed.match(/(\d+)$/);
  if (trailingMatch) {
    const n = parseInt(trailingMatch[1], 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }
  return 0;
};

/**
 * Computes the next unique sequential integer Registration Number (1, 2, 3, ...)
 * without mutating the high-water counter. Safe to call for form preview.
 */
export const getNextNurseryRegistrationNumber = (
  existingStudents: NurseryStudent[] = [],
  userUid?: string | null
): string => {
  const localStudents = getLocalNurseryStudents(userUid);
  const combined = [...existingStudents, ...localStudents];

  const usedExact = new Set<string>();
  let maxNumber = readStoredRegSeq(userUid);

  combined.forEach((student) => {
    const reg = student.registrationNumber?.trim();
    if (!reg) return;
    usedExact.add(reg);
    const parsed = extractPositiveRegNumber(reg);
    if (parsed > maxNumber) {
      maxNumber = parsed;
    }
  });

  let candidate = maxNumber + 1;
  while (usedExact.has(String(candidate))) {
    candidate += 1;
  }
  return String(candidate);
};

/**
 * Synchronously reserves and records the next unique sequential Registration Number
 * so deleted numbers are never reused and rapid back-to-back saves cannot collide.
 */
export const reserveNextNurseryRegistrationNumber = (
  existingStudents: NurseryStudent[] = [],
  userUid?: string | null
): string => {
  const next = getNextNurseryRegistrationNumber(existingStudents, userUid);
  writeStoredRegSeq(userUid, parseInt(next, 10));
  return next;
};

export const getLocalNurseryStudents = (userUid?: string | null): NurseryStudent[] => {
  try {
    const key = getLocalKey('nursery_real_students', userUid);
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn('Notice reading local nursery students:', err);
  }
  return [];
};

export const saveNurseryStudent = async (
  student: NurseryStudent,
  userUid?: string | null,
  userEmail?: string | null,
  extraKnownStudents: NurseryStudent[] = []
): Promise<{ success: boolean; student?: NurseryStudent; error?: string }> => {
  try {
    const auth = getFirebaseAuth();
    const effectiveUid = userUid || auth?.currentUser?.uid || student.ownerUid;
    const effectiveEmail = userEmail || auth?.currentUser?.email || student.ownerEmail || '';

    if (!effectiveUid) {
      return { 
        success: false, 
        error: 'Nyamuneka banza winjire na Konti ya Google kugira ngo wongere cyangwa uhindure umunyeshuri.' 
      };
    }

    const now = new Date().toISOString();

    // 1. Update local cache immediately with synchronous duplicate/sequence checks
    const key = getLocalKey('nursery_real_students', effectiveUid);
    const currentList = getLocalNurseryStudents(effectiveUid);
    const existingIndex = currentList.findIndex(s => s.id === student.id);

    let finalRegistrationNumber: string;
    if (existingIndex >= 0) {
      // Editing an existing student: strictly preserve their original Registration Number
      finalRegistrationNumber = currentList[existingIndex].registrationNumber || student.registrationNumber?.trim() || '';
    } else {
      // Creating a new student: guarantee a unique, monotonic sequential number
      const allKnown = [...currentList, ...extraKnownStudents];
      const usedSet = new Set(
        allKnown
          .map(s => s.registrationNumber?.trim())
          .filter((v): v is string => Boolean(v))
      );
      const requested = student.registrationNumber?.trim() || '';
      if (requested && /^\d+$/.test(requested) && !usedSet.has(requested)) {
        finalRegistrationNumber = requested;
        writeStoredRegSeq(effectiveUid, parseInt(requested, 10));
      } else {
        finalRegistrationNumber = reserveNextNurseryRegistrationNumber(allKnown, effectiveUid);
      }
    }

    const studentToSave: NurseryStudent = {
      ...student,
      registrationNumber: finalRegistrationNumber,
      ownerUid: effectiveUid,
      ownerEmail: effectiveEmail,
      updatedAt: now,
      createdAt: student.createdAt || now
    };

    let updatedList: NurseryStudent[];
    if (existingIndex >= 0) {
      updatedList = [...currentList];
      updatedList[existingIndex] = studentToSave;
    } else {
      updatedList = [studentToSave, ...currentList];
    }
    localStorage.setItem(key, JSON.stringify(updatedList));

    // 2. Save to Firestore
    const db = initFirestoreIfConfigured();
    if (db) {
      const docRef = doc(db, FIRESTORE_COLLECTIONS.STUDENTS, studentToSave.id);
      await setDoc(docRef, studentToSave, { merge: true });
    }

    return { success: true, student: studentToSave };
  } catch (err: any) {
    console.warn('Notice saving nursery student to Firestore:', err);
    const code = err?.code || '';
    if (code === 'permission-denied') {
      return { 
        success: false, 
        error: "Missing or insufficient permissions muri Firestore. Nyamuneka shyira amategeko mashya ya 'firestore.rules' muri Firebase Console (Firestore Database > Rules)." 
      };
    }
    return { success: false, error: err.message || 'Error saving student' };
  }
};

/**
 * Bulk-imports validated students into a single selected class & academic year.
 * - Accessible to authenticated Teachers AND Admin strictly within their own account/school (`ownerUid`).
 * - Blocks unauthenticated callers and prevents cross-school writes by non-admin Teachers.
 * - Never deletes or overwrites existing students.
 * - Idempotent: deterministic IDs + importKey prevent duplicates on retry / network errors.
 * - Assigns unique monotonic sequential Reg / Roll Numbers using reserveNextNurseryRegistrationNumber.
 */
export const bulkImportNurseryStudents = async (params: {
  rows: EvaluatedStudentRow[];
  targetClass: string;
  academicYear: string;
  userUid?: string | null;
  userEmail?: string | null;
  extraKnownStudents?: NurseryStudent[];
}): Promise<BulkImportResult> => {
  const { rows, targetClass, academicYear, userUid, userEmail, extraKnownStudents = [] } = params;
  const cleanClass = (targetClass || '').trim();
  const cleanYear = (academicYear || '').trim();

  const auth = getFirebaseAuth();
  const authUser = auth?.currentUser;
  const authEmail = (authUser?.email || '').trim();
  const isAuthAdmin = authEmail.toLowerCase() === 'twizerefelix90@gmail.com';

  const effectiveUid = (userUid || authUser?.uid || '').trim();
  const effectiveEmail = (userEmail || authEmail || '').trim();

  // Reject unauthenticated callers
  if (!effectiveUid || !effectiveEmail) {
    return {
      success: false,
      error: 'Nyamuneka banza winjire na Konti ya Google kugira ngo ukore import y\'abanyeshuri.',
      targetClass: cleanClass,
      academicYear: cleanYear,
      importedCount: 0,
      skippedDuplicateCount: 0,
      failedCount: 0,
      outcomes: []
    };
  }

  // Cross-school guard: a signed-in non-admin Teacher may ONLY import into their own UID/school
  if (authUser?.uid && !isAuthAdmin && effectiveUid !== authUser.uid) {
    return {
      success: false,
      error: 'Uburenganzira bwihariye: Umwarimu yemerewe kwinjiza abanyeshuri mu ishuri rye gusa.',
      targetClass: cleanClass,
      academicYear: cleanYear,
      importedCount: 0,
      skippedDuplicateCount: 0,
      failedCount: 0,
      outcomes: []
    };
  }

  if (!cleanClass || !cleanYear) {
    return {
      success: false,
      error: 'Hitamo Class na Academic Year mbere yo gukora import.',
      targetClass: cleanClass,
      academicYear: cleanYear,
      importedCount: 0,
      skippedDuplicateCount: 0,
      failedCount: 0,
      outcomes: []
    };
  }

  const key = getLocalKey('nursery_real_students', effectiveUid);
  const currentList = getLocalNurseryStudents(effectiveUid);
  // Scope duplicate/sequence checks strictly to THIS user's/school's records (never mix schools)
  const ownExisting = [
    ...currentList.filter(s => !s.ownerUid || s.ownerUid === effectiveUid),
    ...extraKnownStudents.filter(s => s.ownerUid === effectiveUid)
  ];
  const allKnown: NurseryStudent[] = ownExisting;
  const existingIds = new Set(allKnown.map(s => s.id));
  const existingImportKeys = new Set(
    allKnown.map(s => s.importKey).filter((v): v is string => Boolean(v))
  );

  // Track duplicates inserted during this exact batch (for intra-file overrides / retries)
  const batchCreatedByImportKey = new Map<string, number>();

  const newlyAdded: NurseryStudent[] = [];
  const outcomes: BulkImportRowOutcome[] = [];
  let importedCount = 0;
  let skippedDuplicateCount = 0;
  let failedCount = 0;

  for (const row of rows) {
    const baseOutcome = {
      sourceRowNumber: row.sourceRowNumber,
      fullName: row.fullName,
      gender: row.normalizedGender || row.gender,
      dateOfBirth: row.normalizedDob || row.dateOfBirth,
      parentName: row.parentName,
      parentContact: row.normalizedContact || row.parentContact,
      photoUrl: row.normalizedPhotoUrl || row.photoUrl
    };

    // 1. Validation failures
    if (row.errors.length > 0 || !row.normalizedGender) {
      failedCount += 1;
      outcomes.push({
        ...baseOutcome,
        status: 'failed',
        reason: row.errors.join(' ') || 'Amakuru ntiyuzuye cyangwa si yo.'
      });
      continue;
    }

    // 2. Duplicate skipped by policy / Admin choice
    if ((row.isDuplicateExisting || row.isDuplicateInFile) && row.duplicateAction === 'skip') {
      skippedDuplicateCount += 1;
      outcomes.push({
        ...baseOutcome,
        status: 'skipped_duplicate',
        reason: row.duplicateReason || 'Umunyeshuri ashobora kuba asanzweho (duplicate).'
      });
      continue;
    }

    // 3. Idempotency guard: if this exact deterministic record already exists, skip safely
    const occCount = batchCreatedByImportKey.get(row.importKey) || 0;
    const isAdminForcedDuplicate =
      (row.isDuplicateExisting || row.isDuplicateInFile) && row.duplicateAction === 'import_anyway';

    const studentId = isAdminForcedDuplicate
      ? deterministicStudentIdFromKey(`${row.importKey}#override-${row.sourceRowNumber}-${occCount}`, effectiveUid)
      : deterministicStudentIdFromKey(row.importKey, effectiveUid);

    if (!isAdminForcedDuplicate && (existingIds.has(studentId) || existingImportKeys.has(row.importKey))) {
      skippedDuplicateCount += 1;
      outcomes.push({
        ...baseOutcome,
        status: 'skipped_duplicate',
        reason: 'Umunyeshuri yarabitswe mbere (idempotent retry protection).'
      });
      continue;
    }

    if (isAdminForcedDuplicate && existingIds.has(studentId)) {
      skippedDuplicateCount += 1;
      outcomes.push({
        ...baseOutcome,
        status: 'skipped_duplicate',
        reason: 'Uyu murongo wamaze kwinjizwa mbere (ntushobora kwikuba kabiri).'
      });
      continue;
    }

    // 4. Reserve next unique monotonic sequential Reg / Roll Number
    const combinedForSeq = [...allKnown, ...newlyAdded];
    const assignedRegNo = reserveNextNurseryRegistrationNumber(combinedForSeq, effectiveUid);
    const now = new Date().toISOString();

    const studentToSave: NurseryStudent = {
      id: studentId,
      fullName: row.fullName,
      classGrade: cleanClass,
      gender: row.normalizedGender,
      registrationNumber: assignedRegNo,
      dateOfBirth: row.normalizedDob || '',
      parentName: row.parentName || '',
      parentContact: row.normalizedContact || '',
      photoUrl: row.normalizedPhotoUrl || '',
      academicYear: cleanYear,
      importKey: row.importKey,
      ownerUid: effectiveUid,
      ownerEmail: effectiveEmail,
      createdAt: now,
      updatedAt: now
    };

    try {
      // Persist directly to per-account localStorage (Firestore rules default-deny nursery_students)
      const nextLocalList = [studentToSave, ...newlyAdded.slice().reverse(), ...currentList];
      localStorage.setItem(key, JSON.stringify(nextLocalList));

      newlyAdded.push(studentToSave);
      existingIds.add(studentToSave.id);
      if (!isAdminForcedDuplicate) {
        existingImportKeys.add(row.importKey);
      }
      batchCreatedByImportKey.set(row.importKey, occCount + 1);

      importedCount += 1;
      outcomes.push({
        ...baseOutcome,
        status: 'imported',
        registrationNumber: assignedRegNo
      });
    } catch (err: any) {
      failedCount += 1;
      outcomes.push({
        ...baseOutcome,
        status: 'failed',
        reason: err?.message || 'Ntibyashobotse kubika umunyeshuri muri iyi browser (localStorage).'
      });
    }
  }

  return {
    success: true,
    targetClass: cleanClass,
    academicYear: cleanYear,
    importedCount,
    skippedDuplicateCount,
    failedCount,
    storageMode: 'localStorage',
    outcomes
  };
};

export const deleteNurseryStudent = async (
  studentId: string,
  userUid?: string | null
): Promise<{ success: boolean; error?: string }> => {
  try {
    const auth = getFirebaseAuth();
    const effectiveUid = userUid || auth?.currentUser?.uid;

    // 1. Update local cache immediately (record high-water mark first so deleted numbers are never reused)
    const studentKey = getLocalKey('nursery_real_students', effectiveUid);
    const currentList = getLocalNurseryStudents(effectiveUid);
    const highestExisting = currentList.reduce(
      (max, s) => Math.max(max, extractPositiveRegNumber(s.registrationNumber)),
      readStoredRegSeq(effectiveUid)
    );
    if (highestExisting > 0) {
      writeStoredRegSeq(effectiveUid, highestExisting);
    }

    const updatedList = currentList.filter(s => s.id !== studentId);
    localStorage.setItem(studentKey, JSON.stringify(updatedList));

    // Also remove local assessment
    const assessKey = getLocalKey('nursery_real_assessments', effectiveUid);
    const allAssessments = getLocalNurseryAssessments(effectiveUid);
    const filteredAssessments = allAssessments.filter(a => a.studentId !== studentId);
    localStorage.setItem(assessKey, JSON.stringify(filteredAssessments));

    // 2. Delete from Firestore
    const db = initFirestoreIfConfigured();
    if (db) {
      const studentDocRef = doc(db, FIRESTORE_COLLECTIONS.STUDENTS, studentId);
      await deleteDoc(studentDocRef);

      try {
        const assessmentDocRef = doc(db, FIRESTORE_COLLECTIONS.ASSESSMENTS, `assessment_${studentId}`);
        await deleteDoc(assessmentDocRef);
      } catch {
        // Safe to ignore if not present
      }
    }

    return { success: true };
  } catch (err: any) {
    console.warn('Notice deleting nursery student:', err);
    const code = err?.code || '';
    if (code === 'permission-denied') {
      return { 
        success: false, 
        error: "Missing or insufficient permissions muri Firestore. Nyamuneka shyira amategeko mashya ya 'firestore.rules' muri Firebase Console." 
      };
    }
    return { success: false, error: err.message || 'Error deleting student' };
  }
};

export const subscribeToNurseryStudents = (
  callback: (students: NurseryStudent[]) => void,
  userUid?: string | null,
  isAdmin?: boolean
): (() => void) => {
  // Deliver current local state first immediately
  callback(getLocalNurseryStudents(userUid));

  if (!userUid && !isAdmin) {
    return () => {};
  }

  const db = initFirestoreIfConfigured();
  if (!db) {
    return () => {};
  }

  try {
    // Teachers query ONLY their own students with ownerUid == userUid; Admin queries all students
    let q;
    if (isAdmin) {
      q = collection(db, FIRESTORE_COLLECTIONS.STUDENTS);
    } else {
      q = query(
        collection(db, FIRESTORE_COLLECTIONS.STUDENTS), 
        where('ownerUid', '==', userUid)
      );
    }

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const remoteList: NurseryStudent[] = [];
      snapshot.forEach(docSnap => {
        if (docSnap.exists()) {
          remoteList.push(docSnap.data() as NurseryStudent);
        }
      });

      // Sort by full name alphabetical
      remoteList.sort((a, b) => a.fullName.localeCompare(b.fullName));

      localStorage.setItem(getLocalKey('nursery_real_students', userUid), JSON.stringify(remoteList));
      callback(remoteList);
    }, (err) => {
      console.warn('Firestore students sync warning:', err);
    });

    return unsubscribe;
  } catch (err) {
    console.warn('Could not setup students listener:', err);
    return () => {};
  }
};

/* =========================================================================
   3. NURSERY ASSESSMENTS (TERM SCORES FOR 22 CRITERIA, PRIVATE PER TEACHER)
   ========================================================================= */

export const getLocalNurseryAssessments = (userUid?: string | null): StudentTermAssessment[] => {
  try {
    const key = getLocalKey('nursery_real_assessments', userUid);
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn('Notice reading local nursery assessments:', err);
  }
  return [];
};

export const getStudentAssessment = (studentId: string, userUid?: string | null): StudentTermAssessment | null => {
  const all = getLocalNurseryAssessments(userUid);
  return all.find(a => a.studentId === studentId) || null;
};

export const saveStudentAssessment = async (
  assessment: StudentTermAssessment,
  userUid?: string | null,
  userEmail?: string | null
): Promise<{ success: boolean; error?: string }> => {
  try {
    const auth = getFirebaseAuth();
    const effectiveUid = userUid || auth?.currentUser?.uid || assessment.ownerUid;
    const effectiveEmail = userEmail || auth?.currentUser?.email || assessment.ownerEmail || '';

    if (!effectiveUid) {
      return { 
        success: false, 
        error: 'Nyamuneka banza winjire na Konti ya Google kugira ngo ubike amanota n\'indangamanota.' 
      };
    }

    const payload: StudentTermAssessment = {
      ...assessment,
      ownerUid: effectiveUid,
      ownerEmail: effectiveEmail,
      updatedAt: new Date().toISOString()
    };

    // 1. Update local cache immediately
    const key = getLocalKey('nursery_real_assessments', effectiveUid);
    const currentList = getLocalNurseryAssessments(effectiveUid);
    const existingIndex = currentList.findIndex(a => a.studentId === payload.studentId);
    let updatedList: StudentTermAssessment[];
    if (existingIndex >= 0) {
      updatedList = [...currentList];
      updatedList[existingIndex] = payload;
    } else {
      updatedList = [payload, ...currentList];
    }
    localStorage.setItem(key, JSON.stringify(updatedList));

    // 2. Save to Firestore
    const db = initFirestoreIfConfigured();
    if (db) {
      const docId = `assessment_${payload.studentId}`;
      const docRef = doc(db, FIRESTORE_COLLECTIONS.ASSESSMENTS, docId);
      await setDoc(docRef, payload, { merge: true });
    }

    return { success: true };
  } catch (err: any) {
    console.warn('Notice saving student assessment:', err);
    const code = err?.code || '';
    if (code === 'permission-denied') {
      return { 
        success: false, 
        error: "Missing or insufficient permissions muri Firestore. Nyamuneka shyira amategeko mashya ya 'firestore.rules' muri Firebase Console." 
      };
    }
    return { success: false, error: err.message || 'Error saving assessment' };
  }
};

export const subscribeToNurseryAssessments = (
  callback: (assessments: StudentTermAssessment[]) => void,
  userUid?: string | null,
  isAdmin?: boolean
): (() => void) => {
  // Deliver current local state first immediately
  callback(getLocalNurseryAssessments(userUid));

  if (!userUid && !isAdmin) {
    return () => {};
  }

  const db = initFirestoreIfConfigured();
  if (!db) {
    return () => {};
  }

  try {
    // Teachers query ONLY their own assessments; Admin queries all
    let q;
    if (isAdmin) {
      q = collection(db, FIRESTORE_COLLECTIONS.ASSESSMENTS);
    } else {
      q = query(
        collection(db, FIRESTORE_COLLECTIONS.ASSESSMENTS),
        where('ownerUid', '==', userUid)
      );
    }

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const remoteList: StudentTermAssessment[] = [];
      snapshot.forEach(docSnap => {
        if (docSnap.exists()) {
          remoteList.push(docSnap.data() as StudentTermAssessment);
        }
      });

      localStorage.setItem(getLocalKey('nursery_real_assessments', userUid), JSON.stringify(remoteList));
      callback(remoteList);
    }, (err) => {
      console.warn('Firestore assessments sync warning:', err);
    });

    return unsubscribe;
  } catch (err) {
    console.warn('Could not setup assessments listener:', err);
    return () => {};
  }
};

/* =========================================================================
   4. GLOBAL NURSERY SUBJECTS & COLORS SETTINGS (CENTRALIZED IN FIRESTORE)
   Saved in `appSettings/nursery_subjects_and_colors`
   Managed ONLY by twizerefelix90@gmail.com; read by all teachers & reports
   ========================================================================= */

const NURSERY_SUBJECTS_AND_COLORS_DOC = 'nursery_subjects_and_colors';
const LOCAL_STORAGE_NURSERY_SUBJECTS_KEY = 'isezerano_nursery_subjects_and_colors';

export const getDefaultNurserySubjectsAndColors = (): NurserySubjectsAndColorsSettings => {
  return {
    subjects: NURSERY_ASSESSMENT_CRITERIA.map(c => ({
      id: c.id,
      number: c.number,
      label: c.label,
      section: c.section,
      sectionTitle: c.sectionTitle,
      colorHex: c.section === 'CORE' ? '#0f766e' : undefined,
      isCustom: false
    })),
    colors: { ...DEFAULT_REPORT_CARD_COLORS },
    performanceLevels: [...DEFAULT_PERFORMANCE_LEVELS],
    updatedAt: new Date().toISOString(),
    updatedBy: 'system'
  };
};

export const getLocalNurserySubjectsAndColors = (): NurserySubjectsAndColorsSettings => {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_NURSERY_SUBJECTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.subjects) && parsed.subjects.length > 0) {
        return {
          ...getDefaultNurserySubjectsAndColors(),
          ...parsed,
          colors: { ...DEFAULT_REPORT_CARD_COLORS, ...(parsed.colors || {}) },
          performanceLevels: Array.isArray(parsed?.performanceLevels) && parsed.performanceLevels.length > 0
            ? parsed.performanceLevels
            : [...DEFAULT_PERFORMANCE_LEVELS],
          ...(parsed?.layoutOverrides && typeof parsed.layoutOverrides === 'object'
            ? {
                layoutOverrides: {
                  elements: parsed.layoutOverrides.elements && typeof parsed.layoutOverrides.elements === 'object'
                    ? parsed.layoutOverrides.elements
                    : {},
                  ...(typeof parsed.layoutOverrides.headerTopRichHtml === 'string' && parsed.layoutOverrides.headerTopRichHtml.trim().length > 0
                    ? { headerTopRichHtml: sanitizeHeaderRichHtml(parsed.layoutOverrides.headerTopRichHtml) }
                    : {}),
                  ...(typeof parsed.layoutOverrides.headerRichHtml === 'string' && parsed.layoutOverrides.headerRichHtml.trim().length > 0
                    ? { headerRichHtml: sanitizeHeaderRichHtml(parsed.layoutOverrides.headerRichHtml) }
                    : {}),
                  ...(parsed.layoutOverrides.showTeacherComments !== undefined
                    ? { showTeacherComments: Boolean(parsed.layoutOverrides.showTeacherComments) }
                    : {}),
                  ...(parsed.layoutOverrides.showHeadTeacherComments !== undefined
                    ? { showHeadTeacherComments: Boolean(parsed.layoutOverrides.showHeadTeacherComments) }
                    : {}),
                  ...(typeof parsed.layoutOverrides.updatedAt === 'string'
                    ? { updatedAt: parsed.layoutOverrides.updatedAt }
                    : {}),
                  ...(typeof parsed.layoutOverrides.updatedBy === 'string'
                    ? { updatedBy: parsed.layoutOverrides.updatedBy }
                    : {})
                }
              }
            : {})
        };
      }
    }
  } catch (err) {
    console.warn('Notice reading local nursery subjects & colors:', err);
  }
  return getDefaultNurserySubjectsAndColors();
};

export const saveLocalNurserySubjectsAndColors = (settings: NurserySubjectsAndColorsSettings): void => {
  try {
    localStorage.setItem(LOCAL_STORAGE_NURSERY_SUBJECTS_KEY, JSON.stringify(settings));
  } catch (err) {
    console.warn('Notice saving local nursery subjects & colors:', err);
  }
};

export const saveNurserySubjectsAndColorsSettings = async (
  settings: NurserySubjectsAndColorsSettings,
  userUid?: string | null,
  userEmail?: string | null
): Promise<{ success: boolean; error?: string }> => {
  try {
    const auth = getFirebaseAuth();
    const effectiveEmail = userEmail || auth?.currentUser?.email || '';
    const effectiveUid = userUid || auth?.currentUser?.uid || 'admin';

    // Strict validation: Only designated Admin twizerefelix90@gmail.com
    const isAdminEmail = effectiveEmail.toLowerCase() === 'twizerefelix90@gmail.com';
    if (!isAdminEmail) {
      return {
        success: false,
        error: 'Uburenganzira bwihariye: Umuyobozi w\'urubuga gusa (twizerefelix90@gmail.com) ni we wemerewe guhindura amabara n\'amasomo y\'indangamanota.'
      };
    }

    const payload: NurserySubjectsAndColorsSettings = {
      ...settings,
      updatedAt: new Date().toISOString(),
      updatedBy: effectiveEmail || effectiveUid
    };

    // 1. Save locally for instant offline availability
    localStorage.setItem(LOCAL_STORAGE_NURSERY_SUBJECTS_KEY, JSON.stringify(payload));

    // 2. Save centrally to Firestore `appSettings/nursery_subjects_and_colors`
    const db = initFirestoreIfConfigured();
    if (db) {
      const docRef = doc(db, FIRESTORE_COLLECTIONS.APP_SETTINGS, NURSERY_SUBJECTS_AND_COLORS_DOC);
      await setDoc(docRef, payload, { merge: true });
    }

    return { success: true };
  } catch (err: any) {
    console.warn('Notice saving nursery subjects & colors settings:', err);
    return {
      success: false,
      error: err?.message || 'Failed to save subjects & colors in Firestore'
    };
  }
};

export const subscribeToNurserySubjectsAndColors = (
  callback: (settings: NurserySubjectsAndColorsSettings) => void
): (() => void) => {
  // 1. Immediately emit local cached data
  callback(getLocalNurserySubjectsAndColors());

  const db = initFirestoreIfConfigured();
  if (!db) return () => {};

  try {
    const docRef = doc(db, FIRESTORE_COLLECTIONS.APP_SETTINGS, NURSERY_SUBJECTS_AND_COLORS_DOC);
    const unsubscribe = onSnapshot(docRef, (docSnap) => {
      if (docSnap.exists()) {
        const remoteData = docSnap.data() as NurserySubjectsAndColorsSettings;
        const merged: NurserySubjectsAndColorsSettings = {
          ...getDefaultNurserySubjectsAndColors(),
          ...remoteData,
          colors: { ...DEFAULT_REPORT_CARD_COLORS, ...(remoteData.colors || {}) },
          performanceLevels: Array.isArray(remoteData?.performanceLevels) && remoteData.performanceLevels.length > 0
            ? remoteData.performanceLevels
            : [...DEFAULT_PERFORMANCE_LEVELS],
          ...(remoteData?.layoutOverrides && typeof remoteData.layoutOverrides === 'object'
            ? {
                layoutOverrides: {
                  elements: remoteData.layoutOverrides.elements && typeof remoteData.layoutOverrides.elements === 'object'
                    ? remoteData.layoutOverrides.elements
                    : {},
                  ...(typeof remoteData.layoutOverrides.headerTopRichHtml === 'string' && remoteData.layoutOverrides.headerTopRichHtml.trim().length > 0
                    ? { headerTopRichHtml: sanitizeHeaderRichHtml(remoteData.layoutOverrides.headerTopRichHtml) }
                    : {}),
                  ...(typeof remoteData.layoutOverrides.headerRichHtml === 'string' && remoteData.layoutOverrides.headerRichHtml.trim().length > 0
                    ? { headerRichHtml: sanitizeHeaderRichHtml(remoteData.layoutOverrides.headerRichHtml) }
                    : {}),
                  ...(remoteData.layoutOverrides.showTeacherComments !== undefined
                    ? { showTeacherComments: Boolean(remoteData.layoutOverrides.showTeacherComments) }
                    : {}),
                  ...(remoteData.layoutOverrides.showHeadTeacherComments !== undefined
                    ? { showHeadTeacherComments: Boolean(remoteData.layoutOverrides.showHeadTeacherComments) }
                    : {}),
                  ...(typeof remoteData.layoutOverrides.updatedAt === 'string'
                    ? { updatedAt: remoteData.layoutOverrides.updatedAt }
                    : {}),
                  ...(typeof remoteData.layoutOverrides.updatedBy === 'string'
                    ? { updatedBy: remoteData.layoutOverrides.updatedBy }
                    : {})
                }
              }
            : {})
        };
        try {
          localStorage.setItem(LOCAL_STORAGE_NURSERY_SUBJECTS_KEY, JSON.stringify(merged));
        } catch {}
        callback(merged);
      }
    }, (err) => {
      console.warn('Real-time nursery subjects subscription note:', err);
    });

    return unsubscribe;
  } catch (err) {
    console.warn('Could not setup nursery subjects & colors listener:', err);
    return () => {};
  }
};

// --- Merged from nurseryHeaderRichText.ts ---

const ALLOWED_TAGS = new Set([
  'div',
  'p',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'strike',
  'span',
  'h1',
  'h2',
  'h3'
]);

const VOID_TAGS = new Set(['br']);

const DROPPED_CONTENT_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'noscript',
  'template'
]);

const ALLOWED_STYLE_PROPS = new Set([
  'text-align',
  'font-size',
  'font-weight',
  'font-style',
  'text-decoration',
  'color',
  'background-color',
  'letter-spacing',
  'line-height',
  'text-transform',
  'margin',
  'margin-top',
  'margin-bottom',
  'margin-left',
  'margin-right',
  'padding',
  'padding-left',
  'padding-right',
  'white-space'
]);

export function escapeHtmlText(text: string): string {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function unescapeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, '\u00A0')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    });
}

function isSafeCssValue(prop: string, rawValue: string): boolean {
  const value = rawValue.trim().toLowerCase();
  if (!value || value.length > 80) return false;
  if (
    value.includes('url(') ||
    value.includes('expression(') ||
    value.includes('javascript:') ||
    value.includes('data:') ||
    value.includes('import') ||
    /[;{}<>]/.test(value)
  ) {
    return false;
  }

  switch (prop) {
    case 'text-align':
      return /^(left|center|right|justify|start|end)$/.test(value);
    case 'font-size':
      return /^(\d+(\.\d+)?(px|pt|em|rem|%)|small|medium|large|x-large|xx-large|smaller|larger|inherit)$/.test(value);
    case 'font-weight':
      return /^(normal|bold|bolder|lighter|[1-9]00|inherit)$/.test(value);
    case 'font-style':
      return /^(normal|italic|oblique|inherit)$/.test(value);
    case 'text-decoration':
      return /^(none|underline|line-through|underline line-through|line-through underline|inherit)$/.test(value);
    case 'text-transform':
      return /^(none|uppercase|lowercase|capitalize|inherit)$/.test(value);
    case 'white-space':
      return /^(normal|pre-wrap|pre-line|nowrap|inherit)$/.test(value);
    case 'color':
    case 'background-color':
      return /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(\s*,\s*(0|1|0?\.\d+))?\s*\)|transparent|inherit|[a-z]{3,20})$/.test(value);
    case 'letter-spacing':
    case 'line-height':
    case 'margin':
    case 'margin-top':
    case 'margin-bottom':
    case 'margin-left':
    case 'margin-right':
    case 'padding':
    case 'padding-left':
    case 'padding-right':
      return /^(-?\d+(\.\d+)?(px|pt|em|rem|%)?(\s+-?\d+(\.\d+)?(px|pt|em|rem|%)?){0,3}|0|auto|normal|inherit)$/.test(value);
    default:
      return false;
  }
}

function sanitizeStyleString(rawStyle: string): string {
  const parts: string[] = [];
  rawStyle.split(';').forEach((declaration) => {
    const idx = declaration.indexOf(':');
    if (idx === -1) return;
    const prop = declaration.slice(0, idx).trim().toLowerCase();
    const val = declaration.slice(idx + 1).trim();
    if (!ALLOWED_STYLE_PROPS.has(prop)) return;
    if (!isSafeCssValue(prop, val)) return;
    parts.push(`${prop}:${val}`);
  });
  return parts.join(';');
}

function extractStyleAttribute(attrString: string): string {
  const match = attrString.match(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
  if (!match) return '';
  const raw = unescapeHtmlEntities(match[1] ?? match[2] ?? match[3] ?? '');
  return sanitizeStyleString(raw);
}

interface ParsedNode {
  type: 'text' | 'element';
  text?: string;
  tag?: string;
  style?: string;
  children?: ParsedNode[];
}

/**
 * Pure SSR-safe tokenizer & allowlist sanitizer for the Nursery Report Card header.
 * Converts arbitrary HTML into a strictly validated tree of safe inline/block nodes.
 */
function parseAndSanitizeToTree(rawHtml: string): ParsedNode[] {
  const root: ParsedNode = { type: 'element', tag: 'root', children: [] };
  const stack: ParsedNode[] = [root];
  const tokenRegex = /<!--[\s\S]*?-->|<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>|([^<]+)/g;

  let droppedDepth = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(rawHtml)) !== null) {
    const full = match[0];
    if (full.startsWith('<!--')) continue;

    const tagName = match[1]?.toLowerCase();
    const attrs = match[2] || '';
    const textChunk = match[3];

    if (textChunk !== undefined) {
      if (droppedDepth === 0) {
        const current = stack[stack.length - 1];
        current.children!.push({ type: 'text', text: unescapeHtmlEntities(textChunk) });
      }
      continue;
    }

    if (!tagName) continue;
    const isClosing = full.startsWith('</');
    const isSelfClosing = VOID_TAGS.has(tagName) || /\/\s*>$/.test(full);

    if (DROPPED_CONTENT_TAGS.has(tagName)) {
      if (isClosing) {
        droppedDepth = Math.max(0, droppedDepth - 1);
      } else if (!isSelfClosing) {
        droppedDepth += 1;
      }
      continue;
    }

    if (droppedDepth > 0) continue;
    if (!ALLOWED_TAGS.has(tagName)) continue;

    if (isClosing) {
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === tagName) {
          stack.length = i;
          break;
        }
      }
      continue;
    }

    const sanitizedStyle = extractStyleAttribute(attrs);
    const node: ParsedNode = {
      type: 'element',
      tag: tagName === 'strike' ? 's' : tagName,
      ...(sanitizedStyle ? { style: sanitizedStyle } : {}),
      children: []
    };

    stack[stack.length - 1].children!.push(node);
    if (!isSelfClosing) {
      stack.push(node);
    }
  }

  return root.children || [];
}

function serializeNodesToHtml(nodes: ParsedNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === 'text') {
        return escapeHtmlText(node.text || '');
      }
      const tag = node.tag || 'span';
      const styleAttr = node.style ? ` style="${escapeHtmlText(node.style)}"` : '';
      if (VOID_TAGS.has(tag)) {
        return `<${tag}>`;
      }
      return `<${tag}${styleAttr}>${serializeNodesToHtml(node.children || [])}</${tag}>`;
    })
    .join('');
}

/**
 * Collapses exact back-to-back repeated copies of the full block sequence (e.g. [A,B,C,D, A,B,C,D] -> [A,B,C,D])
 * caused by legacy DOM-node reuse saves, without deleting unique user-authored lines.
 */
function deduplicateRepeatedBlockSequence(nodes: ParsedNode[]): ParsedNode[] {
  const blockNodes = nodes.filter(
    (n) => !(n.type === 'text' && !(n.text || '').trim())
  );
  if (blockNodes.length < 2) return nodes;

  const signatures = blockNodes.map((n) => serializeNodesToHtml([n]).trim());
  const total = signatures.length;

  // Try every divisor from smallest chunk (at least 2 blocks) up to half the list
  for (let chunkSize = 2; chunkSize <= Math.floor(total / 2); chunkSize++) {
    if (total % chunkSize !== 0) continue;
    const repeats = total / chunkSize;
    let allMatch = true;
    for (let r = 1; r < repeats && allMatch; r++) {
      for (let i = 0; i < chunkSize; i++) {
        if (signatures[i] !== signatures[r * chunkSize + i]) {
          allMatch = false;
          break;
        }
      }
    }
    if (allMatch) {
      return blockNodes.slice(0, chunkSize);
    }
  }

  // Also collapse a single exact adjacent duplicate when the whole header is 1 single block duplicated [A, A]
  if (total === 2 && signatures[0].length > 0 && signatures[0] === signatures[1]) {
    return [blockNodes[0]];
  }

  return nodes;
}

/**
 * Strictly sanitizes Word-like header HTML for storage in localStorage and Firestore.
 */
export function sanitizeHeaderRichHtml(rawHtml: string): string {
  if (!rawHtml || typeof rawHtml !== 'string') return '';
  const cleaned = deduplicateRepeatedBlockSequence(parseAndSanitizeToTree(rawHtml));
  return serializeNodesToHtml(cleaned);
}

/**
 * Returns true when sanitized rich header HTML contains any visible non-whitespace text.
 */
export function hasVisibleRichHeaderContent(rawHtml?: string | null): boolean {
  if (!rawHtml || typeof rawHtml !== 'string') return false;
  const sanitized = sanitizeHeaderRichHtml(rawHtml);
  const textOnly = unescapeHtmlEntities(sanitized.replace(/<[^>]*>/g, '')).replace(/\u00A0/g, ' ');
  return textOnly.trim().length > 0;
}

function cssStringToReactStyle(styleStr?: string): React.CSSProperties | undefined {
  if (!styleStr) return undefined;
  const styleObj: Record<string, string> = {};
  styleStr.split(';').forEach((decl) => {
    const idx = decl.indexOf(':');
    if (idx === -1) return;
    const rawProp = decl.slice(0, idx).trim().toLowerCase();
    const val = decl.slice(idx + 1).trim();
    if (!ALLOWED_STYLE_PROPS.has(rawProp) || !isSafeCssValue(rawProp, val)) return;
    const camelProp = rawProp.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
    styleObj[camelProp] = val;
  });
  return Object.keys(styleObj).length > 0 ? (styleObj as React.CSSProperties) : undefined;
}

function nodesToReact(nodes: ParsedNode[], keyPrefix: string): React.ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    if (node.type === 'text') {
      return node.text || '';
    }
    const tag = node.tag || 'span';
    const style = cssStringToReactStyle(node.style);
    if (tag === 'br') {
      return React.createElement('br', { key });
    }
    const props: Record<string, unknown> = { key };
    if (style) {
      props.style = style;
    } else if (tag === 'div' || tag === 'p') {
      props.style = { margin: 0, minHeight: '1.15em' };
    }
    if ((tag === 'div' || tag === 'p') && (!node.children || node.children.length === 0)) {
      return React.createElement(tag, props, React.createElement('br', { key: `${key}-br` }));
    }
    return React.createElement(tag, props, ...nodesToReact(node.children || [], key));
  });
}

/**
 * Safely renders sanitized header HTML as pure React nodes (zero dangerouslySetInnerHTML).
 */
export function renderSafeHeaderRichNodes(rawHtml: string): React.ReactNode[] {
  const tree = parseAndSanitizeToTree(rawHtml);
  return nodesToReact(tree, 'rh');
}

/**
 * Converts legacy/default Nursery header fields (plus any per-element overrides already saved)
 * into clean vertical Word-like editable HTML lines rendered BELOW the School Logo row.
 * Academic Year is rendered separately at the top-right to avoid duplication and overlap.
 */
export function buildDefaultHeaderRichHtml(
  schoolInfo: NurserySchoolInfo,
  _effectiveAcademicYear: string,
  elements?: Record<string, NurseryEditableElementOverride>
): string {
  const ov = (id: string) => elements?.[id];
  const lines: string[] = [];

  if (!ov('header.republic')?.deleted) {
    const text = ov('header.republic')?.text ?? 'REPUBLIC OF RWANDA';
    const fs = ov('header.republic')?.fontSize ?? 11;
    lines.push(
      `<div style="font-size:${fs}px;font-weight:900;letter-spacing:0.06em;text-transform:uppercase;color:#0f172a;line-height:1.2;margin:0 0 2px 0">${escapeHtmlText(text)}</div>`
    );
  }

  const locationSegments: string[] = [];
  if (!ov('header.districtLabel')?.deleted || !ov('header.districtVal')?.deleted) {
    const dLabel = ov('header.districtLabel')?.deleted ? '' : (ov('header.districtLabel')?.text ?? 'District:');
    const dVal = ov('header.districtVal')?.deleted ? '' : (ov('header.districtVal')?.text ?? (schoolInfo.district || '______'));
    const seg = [
      dLabel ? escapeHtmlText(dLabel) : '',
      dVal ? `<b>${escapeHtmlText(dVal)}</b>` : ''
    ].filter(Boolean).join(' ');
    if (seg) locationSegments.push(seg);
  }

  if (!ov('header.sectorLabel')?.deleted || !ov('header.sectorVal')?.deleted) {
    const sLabel = ov('header.sectorLabel')?.deleted ? '' : (ov('header.sectorLabel')?.text ?? 'Sector:');
    const sVal = ov('header.sectorVal')?.deleted ? '' : (ov('header.sectorVal')?.text ?? (schoolInfo.sector || '______'));
    const seg = [
      sLabel ? escapeHtmlText(sLabel) : '',
      sVal ? `<b>${escapeHtmlText(sVal)}</b>` : ''
    ].filter(Boolean).join(' ');
    if (seg) locationSegments.push(seg);
  }

  if ((schoolInfo.cell || ov('header.cellVal')?.text) && (!ov('header.cellLabel')?.deleted || !ov('header.cellVal')?.deleted)) {
    const cLabel = ov('header.cellLabel')?.deleted ? '' : (ov('header.cellLabel')?.text ?? 'Cell:');
    const cVal = ov('header.cellVal')?.deleted ? '' : (ov('header.cellVal')?.text ?? (schoolInfo.cell || ''));
    const seg = [
      cLabel ? escapeHtmlText(cLabel) : '',
      cVal ? `<b>${escapeHtmlText(cVal)}</b>` : ''
    ].filter(Boolean).join(' ');
    if (seg) locationSegments.push(seg);
  }

  if ((schoolInfo.village || ov('header.villageVal')?.text) && (!ov('header.villageLabel')?.deleted || !ov('header.villageVal')?.deleted)) {
    const vLabel = ov('header.villageLabel')?.deleted ? '' : (ov('header.villageLabel')?.text ?? 'Village:');
    const vVal = ov('header.villageVal')?.deleted ? '' : (ov('header.villageVal')?.text ?? (schoolInfo.village || ''));
    const seg = [
      vLabel ? escapeHtmlText(vLabel) : '',
      vVal ? `<b>${escapeHtmlText(vVal)}</b>` : ''
    ].filter(Boolean).join(' ');
    if (seg) locationSegments.push(seg);
  }

  if (locationSegments.length > 0) {
    lines.push(
      `<div style="font-size:9.5px;color:#1e293b;line-height:1.25;margin:0 0 2px 0">${locationSegments.join(' | ')}</div>`
    );
  }

  if (!ov('header.schoolName')?.deleted) {
    const schoolDisplayName = schoolInfo.schoolName?.trim() || 'School';
    const text = ov('header.schoolName')?.text ?? schoolDisplayName;
    const fs = ov('header.schoolName')?.fontSize ?? 16.5;
    lines.push(
      `<div style="font-size:${fs}px;font-weight:800;color:#0f172a;line-height:1.15;margin:1px 0 2px 0">${escapeHtmlText(text)}</div>`
    );
  }

  if (!ov('header.phoneLabel')?.deleted || !ov('header.phoneVal')?.deleted) {
    const pLabel = ov('header.phoneLabel')?.deleted ? '' : (ov('header.phoneLabel')?.text ?? 'School Phone:');
    const pVal = ov('header.phoneVal')?.deleted ? '' : (ov('header.phoneVal')?.text ?? (schoolInfo.headTeacherPhone || '______'));
    const seg = [
      pLabel ? escapeHtmlText(pLabel) : '',
      pVal ? `<b>${escapeHtmlText(pVal)}</b>` : ''
    ].filter(Boolean).join(' ');
    if (seg) {
      lines.push(
        `<div style="font-size:9.5px;color:#1e293b;line-height:1.25;margin:1px 0 0 0">${seg}</div>`
      );
    }
  }

  if (!ov('header.academicYear')?.deleted) {
    const rawReportTitle = ov('header.academicYear')?.text;
    const reportTitleText = rawReportTitle
      ? rawReportTitle.replace(/Academic\s*Year\s*:[^|]*\|\s*/i, '').trim() || 'ANNUAL PROGRESS REPORT'
      : 'ANNUAL PROGRESS REPORT';
    const fs = ov('header.academicYear')?.fontSize ?? 10;
    lines.push(
      `<div style="font-size:${fs}px;font-weight:800;color:#0f172a;text-transform:uppercase;letter-spacing:0.03em;line-height:1.2;margin:2px 0 0 0">${escapeHtmlText(reportTitleText)}</div>`
    );
  }

  return sanitizeHeaderRichHtml(lines.join(''));
}
