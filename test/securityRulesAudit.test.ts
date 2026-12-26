/**
 * Security Rules Audit Test Suite for ISEZERANO ONLINE (News-Only, Admin-Only Platform)
 *
 * Verifies:
 * 1. Strict single administrator: ONLY twizerefelix90@gmail.com with verified Google auth.
 *    Any other user (even with admin: true claim or non-Google/unverified session) is REJECTED.
 * 2. Users collection is Admin-only (no public/teacher registration or profile self-service).
 * 3. Deleted educational collections (lesson_plans, nursery_students, nursery_school_settings,
 *    nursery_assessments, teacher_profiles, school_directory) are absent from firestore.rules and default-denied.
 * 4. Instant public comments & replies (`published` + legacy `approved` readable publicly without email/phone/ownerToken;
 *    private optional email & ownership tokens isolated in Admin-only subcollections; owner-only edit/delete
 *    with immutable name/postId/parentId/createdAt/status; post-publication Admin moderation).
 * 5. Post view counter exact +1 increment only.
 * 6. News collections, static pages, branding & announcements (public read, Admin-only write).
 * 7. Breaking news FCM token subscriptions (public create validated, read/list/update/delete Admin-only).
 * 8. Storage upload rules restricted exclusively to verified Admin.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  formatFirestoreCommentError,
  sha256Hex,
  buildCommentOwnershipVerifier
} from '../src/services/commentService';

interface AuthContext {
  uid?: string;
  token?: {
    email?: string;
    email_verified?: boolean;
    admin?: boolean;
    firebase?: {
      sign_in_provider?: string;
    };
  };
}

class FirestoreRulesEngine {
  private documents: Map<string, Record<string, any>>;

  constructor(initialDocs?: Record<string, any>) {
    this.documents = new Map();
    if (initialDocs) {
      for (const [docPath, data] of Object.entries(initialDocs)) {
        this.documents.set(docPath, JSON.parse(JSON.stringify(data)));
      }
    }
  }

  public getDoc(docPath: string): Record<string, any> | null {
    return this.documents.get(docPath) || null;
  }

  public setDoc(docPath: string, data: Record<string, any>): void {
    this.documents.set(docPath, JSON.parse(JSON.stringify(data)));
  }

  private isAuthenticated(auth: AuthContext | null): boolean {
    return auth !== null && auth.uid !== undefined;
  }

  private isGoogleAuth(auth: AuthContext | null): boolean {
    return (
      this.isAuthenticated(auth) &&
      auth?.token?.firebase?.sign_in_provider === 'google.com' &&
      auth?.token?.email_verified === true
    );
  }

  private isAdmin(auth: AuthContext | null): boolean {
    if (!this.isGoogleAuth(auth)) return false;
    const email = auth?.token?.email;
    if (!email) return false;
    return /^twizerefelix90@gmail\.com$/i.test(email);
  }

  private isValidCommentId(id: string): boolean {
    return typeof id === 'string' && id.length > 0 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
  }

  private isValidPublicCommentCreate(data: any): boolean {
    if (!data || typeof data !== 'object') return false;
    const requiredAndAllowed = [
      'postId',
      'parentId',
      'replyToName',
      'name',
      'content',
      'status',
      'createdAt',
      'updatedAt',
      'edited',
      'publicSafe'
    ];
    const keys = Object.keys(data);
    if (!requiredAndAllowed.every((k) => k in data)) return false;
    if (!keys.every((k) => requiredAndAllowed.includes(k))) return false;
    if (data.publicSafe !== true) return false;
    if (typeof data.postId !== 'string' || data.postId.length === 0 || data.postId.length > 120) return false;
    if (!(data.parentId === null || this.isValidCommentId(data.parentId))) return false;
    if (data.parentId !== null) {
      const parentDoc = this.getDoc(`comments/${data.parentId}`);
      if (!parentDoc || parentDoc.postId !== data.postId) return false;
      if (parentDoc.status !== 'published' && parentDoc.status !== 'approved') return false;
      if (parentDoc.publicSafe !== true) return false;
    }
    if (data.parentId === null && data.replyToName !== null) return false;
    if (
      data.parentId !== null &&
      !(
        data.replyToName === null ||
        (typeof data.replyToName === 'string' && data.replyToName.length >= 1 && data.replyToName.length <= 80)
      )
    ) {
      return false;
    }
    if (typeof data.name !== 'string' || data.name.length < 2 || data.name.length > 80) return false;
    if (typeof data.content !== 'string' || data.content.length < 2 || data.content.length > 2000) return false;
    if (data.status !== 'published') return false;
    if (typeof data.createdAt !== 'string' || data.createdAt.length < 10 || data.createdAt.length > 60) return false;
    if (typeof data.updatedAt !== 'string' || data.updatedAt !== data.createdAt) return false;
    if (data.edited !== false) return false;
    return true;
  }

  private isValidPublicFcmToken(auth: AuthContext | null, data: any): boolean {
    if (!data || typeof data !== 'object') return false;
    if (typeof data.id !== 'string' || data.id.length === 0 || data.id.length > 128) return false;
    if (typeof data.token !== 'string' || data.token.length < 10 || data.token.length > 4096) return false;
    if ('ownerUid' in data) {
      if (data.ownerUid === 'guest_device') return true;
      return this.isAuthenticated(auth) && data.ownerUid === auth?.uid;
    }
    return true;
  }

  // 1. Users (Admin-only)
  public canAccessUser(auth: AuthContext | null): boolean {
    return this.isAdmin(auth);
  }

  // 2. Removed Educational Collections -> Default Deny
  public canAccessRemovedEducationalCollection(): boolean {
    return false;
  }

  // 3. Posts
  public canReadPost(): boolean {
    return true;
  }

  public canCreateOrDeletePost(auth: AuthContext | null): boolean {
    return this.isAdmin(auth);
  }

  public canUpdatePost(auth: AuthContext | null, existing: any, updated: any): boolean {
    if (this.isAdmin(auth)) return true;
    const updatedKeys = Object.keys(updated);
    const changedKeys = updatedKeys.filter((k) => updated[k] !== existing[k]);
    if (changedKeys.length !== 1 || changedKeys[0] !== 'views') return false;
    if (typeof updated.views !== 'number' || !Number.isInteger(updated.views)) return false;
    if (!('views' in existing)) return updated.views === 1;
    return updated.views === existing.views + 1;
  }

  // 4. Instant Comments & Discussion Security
  public canReadComment(auth: AuthContext | null, commentId: string): boolean {
    const existing = this.getDoc(`comments/${commentId}`);
    if (!existing) return false;
    if (this.isAdmin(auth)) return true;
    return (
      (existing.status === 'published' || existing.status === 'approved') &&
      existing.publicSafe === true &&
      !('email' in existing) &&
      !('phone' in existing) &&
      !('ownerToken' in existing)
    );
  }

  public canListComments(auth: AuthContext | null, constrainedStatus?: string, constrainedPublicSafe?: boolean): boolean {
    if (this.isAdmin(auth)) return true;
    return (constrainedStatus === 'published' || constrainedStatus === 'approved') && constrainedPublicSafe === true;
  }

  public canReadPrivateCommentSubdoc(auth: AuthContext | null): boolean {
    return this.isAdmin(auth);
  }

  public canCreateCommentBatch(
    auth: AuthContext | null,
    commentId: string,
    commentData: any,
    ownershipData?: any,
    rawToken?: string,
    includeTokenDoc: boolean = true
  ): boolean {
    if (this.isAdmin(auth)) {
      this.setDoc(`comments/${commentId}`, commentData);
      return true;
    }
    if (!this.isValidCommentId(commentId)) return false;
    if (!this.isValidPublicCommentCreate(commentData)) return false;
    if (this.getDoc(`comments/${commentId}`) || this.getDoc(`comments/${commentId}/private/ownership`)) {
      return false;
    }
    if (!ownershipData || !rawToken || !/^[a-fA-F0-9]{32,128}$/.test(rawToken)) return false;
    if (!includeTokenDoc) return false;
    const tokenHash = crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
    if (typeof ownershipData.tokenHash !== 'string' || !/^[a-f0-9]{64}$/.test(ownershipData.tokenHash)) {
      return false;
    }
    if (ownershipData.tokenHash !== tokenHash) return false;
    if (ownershipData.postId !== commentData.postId) return false;
    if (ownershipData.createdAt !== commentData.createdAt) return false;
    if (ownershipData.lastSyncedAt !== ownershipData.createdAt || ownershipData.verifier !== '') return false;
    if ('email' in ownershipData && (typeof ownershipData.email !== 'string' || ownershipData.email.length > 160)) {
      return false;
    }

    this.setDoc(`comments/${commentId}`, commentData);
    this.setDoc(`comments/${commentId}/tokens/${tokenHash}`, {
      tokenHash,
      postId: commentData.postId,
      createdAt: commentData.createdAt
    });
    this.setDoc(`comments/${commentId}/private/ownership`, ownershipData);
    return true;
  }

  public canForgeTokenOnExistingComment(auth: AuthContext | null, commentId: string): boolean {
    if (this.isAdmin(auth)) return true;
    // Rule requires !exists(comments/$(commentId)) so attaching a token to an existing comment fails
    return !this.getDoc(`comments/${commentId}`);
  }

  private hasValidVerifier(
    commentId: string,
    verifier: unknown,
    commentData: any,
    syncedAt: unknown
  ): boolean {
    if (typeof verifier !== 'string' || !/^[a-fA-F0-9]{32,128}:[a-f0-9]{64}$/.test(verifier)) {
      return false;
    }
    if (typeof syncedAt !== 'string' || syncedAt.length < 10) return false;
    const [rawToken, proof] = verifier.split(':');
    const tokenHash = crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
    const ownDoc = this.getDoc(`comments/${commentId}/private/ownership`);
    if (!ownDoc || ownDoc.tokenHash !== tokenHash) return false;
    const tokenDoc = this.getDoc(`comments/${commentId}/tokens/${tokenHash}`);
    if (!tokenDoc) return false;
    if (tokenDoc.tokenHash !== tokenHash) return false;
    if (tokenDoc.postId !== commentData.postId || tokenDoc.createdAt !== commentData.createdAt) {
      return false;
    }
    const expectedProof = crypto
      .createHash('sha256')
      .update(`${rawToken}:${commentData.postId}:${commentData.createdAt}:${syncedAt}`, 'utf8')
      .digest('hex');
    return proof === expectedProof;
  }

  public canEditCommentBatch(
    auth: AuthContext | null,
    commentId: string,
    nextCommentData: any,
    verifier?: string
  ): boolean {
    const existing = this.getDoc(`comments/${commentId}`);
    if (!existing) return false;
    if (this.isAdmin(auth)) {
      this.setDoc(`comments/${commentId}`, nextCommentData);
      return true;
    }

    const own = this.getDoc(`comments/${commentId}/private/ownership`);
    if (!own) return false;
    if (verifier === own.verifier) return false;

    const allKeys = new Set([...Object.keys(existing), ...Object.keys(nextCommentData)]);
    const changedKeys = Array.from(allKeys).filter(
      (k) => JSON.stringify(existing[k]) !== JSON.stringify(nextCommentData[k])
    );
    const allowedDiff = new Set(['content', 'updatedAt', 'edited']);
    if (!changedKeys.every((k) => allowedDiff.has(k))) return false;
    if (
      typeof nextCommentData.content !== 'string' ||
      nextCommentData.content.length < 2 ||
      nextCommentData.content.length > 2000
    ) {
      return false;
    }
    if (nextCommentData.edited !== true) return false;
    if (
      typeof nextCommentData.updatedAt !== 'string' ||
      nextCommentData.updatedAt === existing.updatedAt ||
      nextCommentData.updatedAt === own.lastSyncedAt
    ) {
      return false;
    }
    if (!(existing.status === 'published' || existing.status === 'approved')) return false;
    if (!this.hasValidVerifier(commentId, verifier, existing, nextCommentData.updatedAt)) {
      return false;
    }

    this.setDoc(`comments/${commentId}`, nextCommentData);
    this.setDoc(`comments/${commentId}/private/ownership`, {
      ...own,
      verifier,
      lastSyncedAt: nextCommentData.updatedAt
    });
    return true;
  }

  public canDeleteCommentBatch(
    auth: AuthContext | null,
    commentId: string,
    verifier?: string,
    deleteMarker?: string
  ): boolean {
    const existing = this.getDoc(`comments/${commentId}`);
    if (!existing) return false;
    if (this.isAdmin(auth)) {
      this.documents.delete(`comments/${commentId}`);
      return true;
    }

    const own = this.getDoc(`comments/${commentId}/private/ownership`);
    if (!own) return false;
    if (verifier === own.verifier) return false;
    if (typeof deleteMarker !== 'string' || deleteMarker.length < 10 || deleteMarker === own.lastSyncedAt) {
      return false;
    }
    if (!this.hasValidVerifier(commentId, verifier, existing, deleteMarker)) {
      return false;
    }

    this.setDoc(`comments/${commentId}/private/ownership`, {
      ...own,
      verifier,
      lastSyncedAt: deleteMarker
    });
    this.documents.delete(`comments/${commentId}`);
    return true;
  }

  public canModerateComment(auth: AuthContext | null): boolean {
    return this.isAdmin(auth);
  }

  // 5. Public CMS collections
  public canReadPublicCms(): boolean {
    return true;
  }

  public canWritePublicCms(auth: AuthContext | null): boolean {
    return this.isAdmin(auth);
  }

  // 6. FCM Tokens
  public canCreateFcmToken(auth: AuthContext | null, data: any): boolean {
    if (this.isAdmin(auth)) return true;
    return this.isValidPublicFcmToken(auth, data);
  }

  public canReadOrManageFcmToken(auth: AuthContext | null): boolean {
    return this.isAdmin(auth);
  }

  // 7. Storage upload rule evaluation
  public canUploadStorageMedia(
    auth: AuthContext | null,
    contentType: string,
    sizeBytes: number,
    maxBytes: number
  ): boolean {
    return (
      this.isAdmin(auth) &&
      contentType.startsWith('image/') &&
      sizeBytes < maxBytes
    );
  }

  public canUploadHeaderVideo(
    auth: AuthContext | null,
    contentType: string,
    sizeBytes: number
  ): boolean {
    return (
      this.isAdmin(auth) &&
      /^video\/(mp4|webm|quicktime)$/.test(contentType) &&
      sizeBytes < 25 * 1024 * 1024
    );
  }

  public isValidCurriculumId(id: string): boolean {
    return typeof id === 'string' && id.length > 0 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
  }

  public canReadCurriculumTaxonomy(): boolean {
    return true;
  }

  public canWriteCurriculumTaxonomy(auth: AuthContext | null, data: any): boolean {
    if (!this.isAdmin(auth) || !data || typeof data !== 'object') return false;
    const keys = ['levels', 'classes', 'subjects', 'academicYears', 'terms', 'updatedAt', 'updatedBy'];
    const actualKeys = Object.keys(data);
    if (!keys.every((k) => k in data) || !actualKeys.every((k) => keys.includes(k))) return false;
    const checkStrList = (arr: any, max: number) =>
      Array.isArray(arr) && arr.length <= max && (arr.length === 0 || typeof arr[0] === 'string');
    return (
      checkStrList(data.levels, 40) &&
      checkStrList(data.classes, 80) &&
      checkStrList(data.subjects, 120) &&
      checkStrList(data.academicYears, 40) &&
      checkStrList(data.terms, 15) &&
      typeof data.updatedAt === 'string' &&
      data.updatedAt.length >= 10 &&
      data.updatedAt.length <= 60 &&
      typeof data.updatedBy === 'string' &&
      data.updatedBy.length >= 1 &&
      data.updatedBy.length <= 160
    );
  }

  public canReadCurriculumUnit(unitId: string): boolean {
    return this.isValidCurriculumId(unitId);
  }

  public canWriteCurriculumUnit(
    auth: AuthContext | null,
    unitId: string,
    data: any,
    existing?: any
  ): boolean {
    if (!this.isAdmin(auth) || !this.isValidCurriculumId(unitId) || !data || typeof data !== 'object') {
      return false;
    }
    const keys = [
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
    ];
    const actualKeys = Object.keys(data);
    if (!keys.every((k) => k in data) || !actualKeys.every((k) => keys.includes(k))) return false;
    if (data.id !== unitId) return false;
    if (existing && data.createdAt !== existing.createdAt) return false;
    if (
      typeof data.educationLevel !== 'string' || data.educationLevel.length < 1 || data.educationLevel.length > 80 ||
      typeof data.classGrade !== 'string' || data.classGrade.length < 1 || data.classGrade.length > 80 ||
      typeof data.subject !== 'string' || data.subject.length < 1 || data.subject.length > 120 ||
      typeof data.academicYear !== 'string' || data.academicYear.length > 40 ||
      typeof data.term !== 'string' || data.term.length > 40 ||
      typeof data.unitNumber !== 'string' || data.unitNumber.length > 40 ||
      typeof data.unitTitle !== 'string' || data.unitTitle.length < 1 || data.unitTitle.length > 240 ||
      typeof data.keyUnitCompetence !== 'string' || data.keyUnitCompetence.length > 1200 ||
      typeof data.order !== 'number' || data.order < 0 || data.order > 100000 ||
      !Array.isArray(data.lessons) || data.lessons.length > 200
    ) {
      return false;
    }
    if (data.lessons.length > 0) {
      const l0 = data.lessons[0];
      const lReqKeys = ['id', 'lessonNumber', 'lessonTitle', 'order'];
      const lAllowedKeys = ['id', 'lessonNumber', 'lessonTitle', 'order', 'entryType'];
      if (
        !l0 || typeof l0 !== 'object' ||
        !lReqKeys.every((k) => k in l0) || !Object.keys(l0).every((k) => lAllowedKeys.includes(k)) ||
        ('entryType' in l0 && l0.entryType !== 'lesson' && l0.entryType !== 'assessment') ||
        typeof l0.id !== 'string' ||
        typeof l0.lessonTitle !== 'string' || l0.lessonTitle.length < 1 || l0.lessonTitle.length > 300
      ) {
        return false;
      }
    }
    return (
      typeof data.createdAt === 'string' && data.createdAt.length >= 10 && data.createdAt.length <= 60 &&
      typeof data.updatedAt === 'string' && data.updatedAt.length >= 10 && data.updatedAt.length <= 60 &&
      typeof data.updatedBy === 'string' && data.updatedBy.length >= 1 && data.updatedBy.length <= 160
    );
  }

  // 8. Lesson Preparation Independent Analytics Counters
  public isValidLessonPlanDateKey(dateKey: string): boolean {
    return typeof dateKey === 'string' && dateKey.length === 10 && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dateKey);
  }

  public canReadLessonPlanSummary(isList: boolean, auth: AuthContext | null): boolean {
    return isList ? this.isAdmin(auth) : true;
  }

  public canWriteLessonPlanSummary(auth: AuthContext | null, newData: any, oldData?: any): boolean {
    if (this.isAdmin(auth)) return true;
    if (!newData || typeof newData !== 'object') return false;
    const keys = ['totalViews', 'uniqueVisitors', 'updatedAt'];
    const actualKeys = Object.keys(newData);
    if (!keys.every((k) => k in newData) || !actualKeys.every((k) => keys.includes(k))) return false;
    if (typeof newData.updatedAt !== 'string' || newData.updatedAt.length < 10 || newData.updatedAt.length > 60) {
      return false;
    }
    if (!oldData) {
      return (
        Number.isInteger(newData.totalViews) &&
        newData.totalViews === 1 &&
        Number.isInteger(newData.uniqueVisitors) &&
        (newData.uniqueVisitors === 0 || newData.uniqueVisitors === 1)
      );
    }
    return (
      Number.isInteger(oldData.totalViews) &&
      Number.isInteger(oldData.uniqueVisitors) &&
      Number.isInteger(newData.totalViews) &&
      newData.totalViews === oldData.totalViews + 1 &&
      Number.isInteger(newData.uniqueVisitors) &&
      (newData.uniqueVisitors === oldData.uniqueVisitors ||
        newData.uniqueVisitors === oldData.uniqueVisitors + 1)
    );
  }

  public canReadLessonPlanDaily(auth: AuthContext | null): boolean {
    return this.isAdmin(auth);
  }

  public canWriteLessonPlanDaily(
    auth: AuthContext | null,
    dateKey: string,
    newData: any,
    oldData?: any
  ): boolean {
    if (this.isAdmin(auth)) return true;
    if (!this.isValidLessonPlanDateKey(dateKey) || !newData || typeof newData !== 'object') return false;
    const keys = ['dateKey', 'monthKey', 'views', 'uniqueVisitors', 'updatedAt'];
    const actualKeys = Object.keys(newData);
    if (!keys.every((k) => k in newData) || !actualKeys.every((k) => keys.includes(k))) return false;
    if (newData.dateKey !== dateKey) return false;
    if (typeof newData.monthKey !== 'string' || !/^[0-9]{4}-[0-9]{2}$/.test(newData.monthKey)) return false;
    if (dateKey.slice(0, 7) !== newData.monthKey) return false;
    if (typeof newData.updatedAt !== 'string' || newData.updatedAt.length < 10 || newData.updatedAt.length > 60) {
      return false;
    }
    if (!oldData) {
      return (
        Number.isInteger(newData.views) &&
        newData.views === 1 &&
        Number.isInteger(newData.uniqueVisitors) &&
        (newData.uniqueVisitors === 0 || newData.uniqueVisitors === 1)
      );
    }
    return (
      newData.dateKey === oldData.dateKey &&
      newData.monthKey === oldData.monthKey &&
      Number.isInteger(oldData.views) &&
      Number.isInteger(oldData.uniqueVisitors) &&
      Number.isInteger(newData.views) &&
      newData.views === oldData.views + 1 &&
      Number.isInteger(newData.uniqueVisitors) &&
      (newData.uniqueVisitors === oldData.uniqueVisitors ||
        newData.uniqueVisitors === oldData.uniqueVisitors + 1)
    );
  }

  public canReadCbcCompetences(isList: boolean, auth: AuthContext | null): boolean {
    return isList ? this.isAdmin(auth) : true;
  }

  public canWriteCbcCompetences(auth: AuthContext | null, data: any): boolean {
    if (!this.isAdmin(auth) || !data || typeof data !== 'object') return false;
    const keys = ['version', 'items', 'updatedAt', 'updatedBy'];
    const actualKeys = Object.keys(data);
    if (!keys.every((k) => k in data) || !actualKeys.every((k) => keys.includes(k))) return false;
    if (data.version !== 1) return false;
    if (!Array.isArray(data.items) || data.items.length < 1 || data.items.length > 60) return false;
    if (typeof data.updatedAt !== 'string' || data.updatedAt.length < 10 || data.updatedAt.length > 60) return false;
    if (typeof data.updatedBy !== 'string' || data.updatedBy.length < 1 || data.updatedBy.length > 160) return false;
    return true;
  }

  public canReadLessonPlanTemplate(isList: boolean, auth: AuthContext | null): boolean {
    return isList ? this.isAdmin(auth) : true;
  }

  public canWriteLessonPlanTemplate(auth: AuthContext | null, data: any): boolean {
    if (!this.isAdmin(auth) || !data || typeof data !== 'object') return false;
    const keys = ['schemaVersion', 'version', 'cbcDisplayMode', 'payload', 'updatedAt', 'updatedBy'];
    const actualKeys = Object.keys(data);
    if (!keys.every((k) => k in data) || !actualKeys.every((k) => keys.includes(k))) return false;
    if (data.schemaVersion !== 1 || !Number.isInteger(data.schemaVersion)) return false;
    if (!Number.isInteger(data.version) || data.version < 1 || data.version > 100000) return false;
    if (!['per_stage', 'repeat_all', 'shared_merged'].includes(data.cbcDisplayMode)) return false;
    if (typeof data.payload !== 'string' || data.payload.length < 10 || data.payload.length > 450000) return false;
    if (typeof data.updatedAt !== 'string' || data.updatedAt.length < 10 || data.updatedAt.length > 60) return false;
    if (typeof data.updatedBy !== 'string' || data.updatedBy.length < 1 || data.updatedBy.length > 160) return false;
    return true;
  }

  public canReadLessonPlanTemplateHistory(auth: AuthContext | null): boolean {
    return this.isAdmin(auth);
  }

  public canWriteLessonPlanTemplateHistory(auth: AuthContext | null, data: any): boolean {
    if (!this.isAdmin(auth) || !data || typeof data !== 'object') return false;
    const keys = ['updatedAt', 'updatedBy', 'entries'];
    const actualKeys = Object.keys(data);
    if (!keys.every((k) => k in data) || !actualKeys.every((k) => keys.includes(k))) return false;
    if (typeof data.updatedAt !== 'string' || data.updatedAt.length < 10 || data.updatedAt.length > 60) return false;
    if (typeof data.updatedBy !== 'string' || data.updatedBy.length < 1 || data.updatedBy.length > 160) return false;
    if (!Array.isArray(data.entries) || data.entries.length > 20) return false;
    return true;
  }
}

export function runSecurityAuditTests() {
  console.log('===========================================================');
  console.log('STARTING FIRESTORE & STORAGE SECURITY AUDIT (NEWS-ONLY)');
  console.log('===========================================================');

  let passed = 0;
  let failed = 0;

  function assert(testName: string, condition: boolean, reason?: string) {
    if (condition) {
      console.log(`[PASS] ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] ${testName}${reason ? ` - ${reason}` : ''}`);
      failed++;
    }
  }

  const admin: AuthContext = {
    uid: 'admin-felix-uid',
    token: {
      email: 'twizerefelix90@gmail.com',
      email_verified: true,
      admin: true,
      firebase: { sign_in_provider: 'google.com' }
    }
  };

  const unverifiedAdminEmail: AuthContext = {
    uid: 'unverified-admin-uid',
    token: {
      email: 'twizerefelix90@gmail.com',
      email_verified: false,
      firebase: { sign_in_provider: 'password' }
    }
  };

  const maliciousAdminClaim: AuthContext = {
    uid: 'fake-admin-uid',
    token: {
      email: 'fake.admin@gmail.com',
      email_verified: true,
      admin: true,
      firebase: { sign_in_provider: 'google.com' }
    }
  };

  const randomGoogleUser: AuthContext = {
    uid: 'visitor-google-uid',
    token: {
      email: 'reader@gmail.com',
      email_verified: true,
      firebase: { sign_in_provider: 'google.com' }
    }
  };

  const engine = new FirestoreRulesEngine({
    'posts/post-1': {
      title: 'Rwanda Economic Growth Outlook',
      content: '<p>Full report</p>',
      views: 42
    },
    'posts/post-2': {
      title: 'Regional Infrastructure Update',
      content: '<p>Bridge project opens</p>'
    },
    'comments/comment-approved-clean': {
      name: 'John Doe',
      content: 'Very informative report!',
      postId: 'post-1',
      status: 'approved',
      publicSafe: true
    },
    'comments/comment-approved-with-email': {
      name: 'Jane Smith',
      content: 'Great coverage!',
      postId: 'post-1',
      email: 'jane@example.com',
      status: 'approved'
    },
    'comments/comment-pending': {
      name: 'Pending Commenter',
      content: 'Awaiting moderation',
      postId: 'post-1',
      status: 'pending'
    },
    'comments/comment-hidden': {
      name: 'Hidden Author',
      content: 'Hidden post-publication',
      postId: 'post-1',
      status: 'hidden'
    },
    'comments/comment-rejected': {
      name: 'Spam Author',
      content: 'Rejected content',
      postId: 'post-1',
      status: 'rejected'
    }
  });

  // 1. Strict Single Admin Verification
  console.log('\n--- 1. STRICT SINGLE ADMINISTRATOR TESTS ---');
  assert('Verified Google Admin twizerefelix90@gmail.com CAN manage users', engine.canAccessUser(admin));
  assert('Unverified non-Google admin email CANNOT access users', !engine.canAccessUser(unverifiedAdminEmail));
  assert('Attacker with token.admin == true claim CANNOT access users', !engine.canAccessUser(maliciousAdminClaim));
  assert('Random authenticated Google user CANNOT access users', !engine.canAccessUser(randomGoogleUser));
  assert('Unauthenticated visitor CANNOT access users', !engine.canAccessUser(null));

  // 2. Removed Educational Collections Check (Static Rules Inspection + Default Deny)
  console.log('\n--- 2. EDUCATIONAL RULES PERMANENT REMOVAL TESTS ---');
  const firestoreRulesSrc = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
  const storageRulesSrc = fs.readFileSync(path.resolve('storage.rules'), 'utf8');

  for (const legacyCollection of [
    'lesson_plans',
    'nursery_students',
    'nursery_school_settings',
    'nursery_assessments',
    'teacher_profiles',
    'school_directory'
  ]) {
    assert(
      `firestore.rules no longer exposes legacy educational collection "${legacyCollection}"`,
      !firestoreRulesSrc.includes(legacyCollection)
    );
  }
  assert('Legacy educational collections default-denied', !engine.canAccessRemovedEducationalCollection());
  assert(
    'storage.rules removes token.admin claim bypass and open isAuthenticated() write bypass',
    !storageRulesSrc.includes('token.admin == true') && !storageRulesSrc.includes('|| isAuthenticated()')
  );

  // 3. Instant Comments, Replies, Private Optional Email & Author-Only Edit/Delete
  console.log('\n--- 3. INSTANT COMMENTS, REPLIES, PRIVACY & OWNERSHIP TESTS ---');
  assert('Public visitor CAN read legacy approved clean comment', engine.canReadComment(null, 'comment-approved-clean'));
  assert('Public visitor CANNOT read approved comment with private email', !engine.canReadComment(null, 'comment-approved-with-email'));
  assert('Public visitor CANNOT read legacy pending comment', !engine.canReadComment(null, 'comment-pending'));
  assert('Public visitor CANNOT read hidden/rejected comment', !engine.canReadComment(null, 'comment-hidden') && !engine.canReadComment(null, 'comment-rejected'));
  assert('Admin CAN read hidden/pending/rejected/private comments', engine.canReadComment(admin, 'comment-hidden') && engine.canReadComment(admin, 'comment-pending'));

  const aliceToken = 'a1b2c3d4e5f678901234567890abcdef1234567890abcdef';
  const aliceTokenHash = sha256Hex(aliceToken);
  const aliceTs = '2026-11-18T08:00:00.000Z';
  const aliceComment = {
    postId: 'post-1',
    parentId: null,
    replyToName: null,
    name: 'Alice Mukamana',
    content: 'Thank you for this clear news report.',
    status: 'published',
    createdAt: aliceTs,
    updatedAt: aliceTs,
    edited: false,
    publicSafe: true
  };

  assert(
    'Public visitor CAN publish instant comment + private optional email atomically without exposing email in public doc',
    engine.canCreateCommentBatch(
      null,
      'comment_alice_1',
      aliceComment,
      {
        tokenHash: aliceTokenHash,
        postId: 'post-1',
        createdAt: aliceTs,
        lastSyncedAt: aliceTs,
        verifier: '',
        email: 'alice@example.com'
      },
      aliceToken
    )
  );
  assert('Public visitor CAN immediately read newly published comment', engine.canReadComment(null, 'comment_alice_1'));
  assert('Public/non-admin visitor CANNOT read private email or token subcollection', !engine.canReadPrivateCommentSubdoc(null) && !engine.canReadPrivateCommentSubdoc(randomGoogleUser));
  assert('Admin CAN inspect private subcollections when needed', engine.canReadPrivateCommentSubdoc(admin));

  const bobToken = 'b1c2d3e4f5a678901234567890abcdef1234567890abcdef';
  const bobTokenHash = sha256Hex(bobToken);
  const bobTs = '2026-11-18T08:05:00.000Z';
  assert(
    'Public visitor CAN publish instant reply referencing parentId and replyToName',
    engine.canCreateCommentBatch(
      null,
      'comment_bob_reply_1',
      {
        postId: 'post-1',
        parentId: 'comment_alice_1',
        replyToName: 'Alice Mukamana',
        name: 'Bob Niyonsenga',
        content: 'I agree with your point!',
        status: 'published',
        createdAt: bobTs,
        updatedAt: bobTs,
        edited: false,
        publicSafe: true
      },
      {
        tokenHash: bobTokenHash,
        postId: 'post-1',
        createdAt: bobTs,
        lastSyncedAt: bobTs,
        verifier: ''
      },
      bobToken
    )
  );
  assert('Public visitor CAN read instant reply immediately', engine.canReadComment(null, 'comment_bob_reply_1'));

  assert(
    'Public visitor CANNOT put email directly on public /comments doc',
    !engine.canCreateCommentBatch(
      null,
      'comment_leak',
      { ...aliceComment, email: 'leak@example.com' },
      { tokenHash: aliceTokenHash, postId: 'post-1', createdAt: aliceTs, lastSyncedAt: aliceTs, verifier: '' },
      aliceToken
    )
  );
  assert(
    'Public visitor CANNOT create comment without ownership subdoc',
    !engine.canCreateCommentBatch(null, 'comment_no_own', aliceComment, undefined, undefined)
  );
  assert(
    'Public visitor CANNOT create comment without /tokens/{tokenHash} document or with mismatched tokenHash',
    !engine.canCreateCommentBatch(
      null,
      'comment_no_token_doc',
      aliceComment,
      { tokenHash: aliceTokenHash, postId: 'post-1', createdAt: aliceTs, lastSyncedAt: aliceTs, verifier: '' },
      aliceToken,
      false
    ) &&
      !engine.canCreateCommentBatch(
        null,
        'comment_mismatch_tokenhash',
        aliceComment,
        { tokenHash: bobTokenHash, postId: 'post-1', createdAt: aliceTs, lastSyncedAt: aliceTs, verifier: '' },
        aliceToken,
        true
      )
  );
  assert(
    'Public visitor CANNOT attach forged token onto existing legacy comment',
    !engine.canForgeTokenOnExistingComment(null, 'comment-approved-clean')
  );

  // Verify commentService.ts SHA-256 matches Node crypto
  assert(
    'commentService.ts sha256Hex matches Node crypto SHA-256 bit-for-bit',
    sha256Hex(aliceToken) === crypto.createHash('sha256').update(aliceToken, 'utf8').digest('hex')
  );

  // Author edits own comment using cryptographic proof
  const aliceEditTs = '2026-11-18T08:10:00.000Z';
  const validAliceEditVerifier = buildCommentOwnershipVerifier({
    ownerToken: aliceToken,
    postId: 'post-1',
    createdAt: aliceTs,
    syncedAt: aliceEditTs
  });
  assert(
    'Original author WITH cryptographic ownerToken+proof CAN edit own comment content & edited flag',
    engine.canEditCommentBatch(
      null,
      'comment_alice_1',
      {
        ...aliceComment,
        content: 'Updated insight on this clear report.',
        updatedAt: aliceEditTs,
        edited: true
      },
      validAliceEditVerifier
    )
  );
  assert(
    'Fake or unhashed actionProof part in verifier is REJECTED even with valid ownerToken',
    !engine.canEditCommentBatch(
      null,
      'comment_alice_1',
      {
        ...aliceComment,
        content: 'Tampered nonce proof',
        updatedAt: '2026-11-18T08:10:30.000Z',
        edited: true
      },
      `${aliceToken}:${'0'.repeat(64)}`
    )
  );
  assert(
    'Original author CANNOT mutate immutable name, postId, parentId, or status on edit',
    !engine.canEditCommentBatch(
      null,
      'comment_alice_1',
      {
        ...aliceComment,
        name: 'Impersonated Admin',
        content: 'Tampered',
        updatedAt: '2026-11-18T08:11:00.000Z',
        edited: true
      },
      buildCommentOwnershipVerifier({
        ownerToken: aliceToken,
        postId: 'post-1',
        createdAt: aliceTs,
        syncedAt: '2026-11-18T08:11:00.000Z'
      })
    )
  );
  assert(
    'Another visitor (Bob / attacker with same name "Alice Mukamana") WITHOUT Alice ownerToken CANNOT edit Alice comment',
    !engine.canEditCommentBatch(
      null,
      'comment_alice_1',
      {
        ...aliceComment,
        content: 'Hijacked comment',
        updatedAt: '2026-11-18T08:12:00.000Z',
        edited: true
      },
      buildCommentOwnershipVerifier({
        ownerToken: bobToken,
        postId: 'post-1',
        createdAt: aliceTs,
        syncedAt: '2026-11-18T08:12:00.000Z'
      })
    )
  );
  assert(
    'Another visitor CANNOT replay stale verifier after edit',
    !engine.canEditCommentBatch(
      null,
      'comment_alice_1',
      {
        ...aliceComment,
        content: 'Replay exploit',
        updatedAt: '2026-11-18T08:13:00.000Z',
        edited: true
      },
      validAliceEditVerifier
    )
  );

  // Delete authorization
  const badDelMarker = 'deleted_10000_del001';
  assert(
    'Non-owner CANNOT delete Alice comment',
    !engine.canDeleteCommentBatch(
      null,
      'comment_alice_1',
      buildCommentOwnershipVerifier({
        ownerToken: bobToken,
        postId: 'post-1',
        createdAt: aliceTs,
        syncedAt: badDelMarker
      }),
      badDelMarker
    )
  );
  const validBobDelMarker = 'deleted_10001_del002';
  assert(
    'Original author WITH valid cryptographic verifier CAN delete own reply',
    engine.canDeleteCommentBatch(
      null,
      'comment_bob_reply_1',
      buildCommentOwnershipVerifier({
        ownerToken: bobToken,
        postId: 'post-1',
        createdAt: bobTs,
        syncedAt: validBobDelMarker
      }),
      validBobDelMarker
    )
  );
  const resurrectToken = 'c1d2e3f4a5b678901234567890abcdef1234567890abcdef';
  assert(
    'Attacker CANNOT resurrect a deleted comment ID to overwrite ownership',
    !engine.canCreateCommentBatch(
      null,
      'comment_bob_reply_1',
      aliceComment,
      { tokenHash: sha256Hex(resurrectToken), postId: 'post-1', createdAt: aliceTs, lastSyncedAt: aliceTs, verifier: '' },
      resurrectToken
    )
  );
  assert('Public/Google non-admin CANNOT hide or moderate comments', !engine.canModerateComment(randomGoogleUser));
  assert('Admin CAN hide, restore, or delete any comment after publication', engine.canModerateComment(admin));

  assert(
    'Public visitor CAN list comments when querying status == published/approved AND publicSafe == true, and CANNOT run unfiltered or publicSafe-missing list queries',
    engine.canListComments(null, 'published', true) &&
      engine.canListComments(null, 'approved', true) &&
      !engine.canListComments(null, 'published', false) &&
      !engine.canListComments(null, undefined, true) &&
      !engine.canListComments(null, 'pending', true) &&
      !engine.canListComments(null, 'hidden', true) &&
      engine.canListComments(admin, undefined, undefined)
  );

  const ownershipPeerFnSrc = (firestoreRulesSrc.match(/function hasValidPeerDocsAfterForOwnership[\s\S]*?\n\s*\}/) || [''])[0];
  const ownershipTokenFnSrc = (firestoreRulesSrc.match(/function hasValidTokenAfterForOwnership[\s\S]*?\n\s*\}/) || [''])[0];
  const ownershipUpdateFnSrc = (firestoreRulesSrc.match(/function isValidPublicOwnershipUpdate[\s\S]*?\n\s*\}/) || [''])[0];
  const tokensMatchSrc = (firestoreRulesSrc.match(/match \/tokens\/\{tokenId\}[\s\S]*?\n\s*\}/) || [''])[0];

  assert(
    'firestore.rules defines cryptographic hashing.sha256 verifier without get().id, strictly acyclic 1-way DAG across create/edit/delete, hasOnly list guards, and /private isolation',
    firestoreRulesSrc.includes('match /tokens/{tokenId}') &&
      firestoreRulesSrc.includes('match /private/{ownershipId}') &&
      firestoreRulesSrc.includes('hashing.sha256') &&
      !firestoreRulesSrc.includes('.id ==') &&
      firestoreRulesSrc.includes('hasOnlyPublicCommentFields(resource.data)') &&
      firestoreRulesSrc.includes("resource.data.status in ['published', 'approved']") &&
      firestoreRulesSrc.includes('ownershipBefore.data.verifier != ownershipAfter.data.verifier') &&
      firestoreRulesSrc.includes('existsAfter(/databases/$(database)/documents/comments/$(commentId)/private/ownership)') &&
      firestoreRulesSrc.includes('exists(/databases/$(database)/documents/comments/$(commentId))') &&
      firestoreRulesSrc.includes('!exists(/databases/$(database)/documents/comments/$(commentId)/private/ownership)') &&
      !firestoreRulesSrc.includes('function hasValidOwnershipAfterForToken(') &&
      !/getAfter\(/.test(ownershipPeerFnSrc) &&
      !/comments\/\$\(commentId\)\)/.test(ownershipPeerFnSrc) &&
      !/comments\/\$\(commentId\)\)/.test(ownershipTokenFnSrc) &&
      !/(?:existsAfter|getAfter)\(/.test(ownershipUpdateFnSrc) &&
      !/(?:existsAfter|getAfter)\(/.test(tokensMatchSrc) &&
      tokensMatchSrc.includes('!exists(/databases/$(database)/documents/comments/$(commentId))') &&
      tokensMatchSrc.includes('!exists(/databases/$(database)/documents/comments/$(commentId)/private/ownership)') &&
      /isValidCommentId\(data\.parentId\)[\s\S]*?exists\([^)]*comments\/\$\(data\.parentId\)\)[\s\S]*?hasValidParentComment\(data\)/.test(
        firestoreRulesSrc
      )
  );
  assert(
    'formatFirestoreCommentError translates permission-denied, unauthenticated, failed-precondition, invalid-argument, and unavailable cleanly without losing fallback messages',
    /server permissions/i.test(
      formatFirestoreCommentError({ code: 'permission-denied', message: 'Missing or insufficient permissions.' }, 'Fallback')
    ) &&
      /session expired/i.test(
        formatFirestoreCommentError({ code: 'unauthenticated', message: 'Unauthenticated' }, 'Fallback')
      ) &&
      /thread state changed/i.test(
        formatFirestoreCommentError({ code: 'failed-precondition', message: 'Precondition failed' }, 'Fallback')
      ) &&
      /could not be validated/i.test(
        formatFirestoreCommentError({ code: 'invalid-argument', message: 'Invalid argument' }, 'Fallback')
      ) &&
      /Network connection/i.test(
        formatFirestoreCommentError({ code: 'unavailable', message: 'client is offline' }, 'Fallback')
      ) &&
      formatFirestoreCommentError(new Error('Custom validation failure'), 'Fallback') === 'Custom validation failure'
  );

  // 4. Post View Counter Increment (+1 only)
  console.log('\n--- 4. POST VIEW-COUNTER & CMS WRITE TESTS ---');
  const post1 = engine.getDoc('posts/post-1')!;
  const post2 = engine.getDoc('posts/post-2')!;
  assert('Public visitor CAN read posts', engine.canReadPost());
  assert('Public visitor CAN increment views +1', engine.canUpdatePost(null, post1, { ...post1, views: 43 }));
  assert('Public visitor CAN initialize views to 1', engine.canUpdatePost(null, post2, { ...post2, views: 1 }));
  assert('Public visitor CANNOT jump views +2', !engine.canUpdatePost(null, post1, { ...post1, views: 44 }));
  assert('Public visitor CANNOT decrement views', !engine.canUpdatePost(null, post1, { ...post1, views: 41 }));
  assert('Public visitor CANNOT alter title along with views', !engine.canUpdatePost(null, post1, { ...post1, title: 'Hacked', views: 43 }));
  assert('Non-admin Google user CANNOT create/delete posts or edit CMS pages', !engine.canCreateOrDeletePost(randomGoogleUser) && !engine.canWritePublicCms(randomGoogleUser));
  assert('Admin CAN create/delete posts & edit CMS pages/categories/ads', engine.canCreateOrDeletePost(admin) && engine.canWritePublicCms(admin));

  // 5. FCM Breaking News Subscriptions & Storage Admin Enforcement
  console.log('\n--- 5. FCM PUSH SUBSCRIPTIONS & STORAGE RULES TESTS ---');
  assert(
    'Public news reader CAN register breaking news push subscription token without login',
    engine.canCreateFcmToken(null, {
      id: 'tok_guest_1',
      token: 'fcm_public_device_token_123456',
      ownerUid: 'guest_device'
    })
  );
  assert(
    'Public reader CANNOT spoof another UID in FCM token creation',
    !engine.canCreateFcmToken(null, {
      id: 'tok_spoof',
      token: 'fcm_public_device_token_123456',
      ownerUid: 'admin-felix-uid'
    })
  );
  assert('Public / non-admin reader CANNOT read, list, update, or delete FCM tokens', !engine.canReadOrManageFcmToken(null) && !engine.canReadOrManageFcmToken(randomGoogleUser));
  assert('Admin CAN read, list, and prune FCM tokens', engine.canReadOrManageFcmToken(admin));
  assert('Verified Admin CAN upload valid post image (<15MB)', engine.canUploadStorageMedia(admin, 'image/jpeg', 500_000, 15 * 1024 * 1024));
  assert('Random authenticated Google user CANNOT upload to Storage', !engine.canUploadStorageMedia(randomGoogleUser, 'image/jpeg', 500_000, 15 * 1024 * 1024));
  assert('Attacker with spoofed token.admin claim CANNOT upload to Storage', !engine.canUploadStorageMedia(maliciousAdminClaim, 'image/jpeg', 500_000, 15 * 1024 * 1024));
  assert(
    'storage.rules permits verified Admin video uploads (mp4/webm/quicktime < 25MB) under website_assets/header-videos/ and rejects non-admin/oversized/invalid formats',
    storageRulesSrc.includes('match /website_assets/header-videos/{allPaths=**}') &&
      storageRulesSrc.includes("video/(mp4|webm|quicktime)") &&
      engine.canUploadHeaderVideo(admin, 'video/mp4', 5 * 1024 * 1024) &&
      engine.canUploadHeaderVideo(admin, 'video/webm', 5 * 1024 * 1024) &&
      !engine.canUploadHeaderVideo(randomGoogleUser, 'video/mp4', 5 * 1024 * 1024) &&
      !engine.canUploadHeaderVideo(admin, 'video/mp4', 26 * 1024 * 1024) &&
      !engine.canUploadHeaderVideo(admin, 'application/x-msdownload', 5000)
  );

  // 6. Removed Mini Shop / Top Showcase Collection Default-Deny & AppSettings Isolation
  console.log('\n--- 6. REMOVED MINI SHOP SHOWCASE DEFAULT-DENY & SETTINGS ISOLATION ---');
  assert(
    'firestore.rules permanently removes mini_shop_products & showcase helpers so collection falls under default-deny, while preserving appSettings/fcm_config isolation',
    !firestoreRulesSrc.includes('mini_shop_products') &&
      !firestoreRulesSrc.includes('hasOnlyMiniShopPublicFields') &&
      !firestoreRulesSrc.includes('hasRequiredMiniShopPublicFields') &&
      !firestoreRulesSrc.includes('isValidMiniShopProductWrite') &&
      firestoreRulesSrc.includes('match /appSettings/fcm_config')
  );

  // 7. Admin Curriculum Management Rules (Public Read, Strict Admin Write)
  console.log('\n--- 7. CURRICULUM MANAGEMENT SECURITY TESTS ---');
  const validTax = {
    levels: ['Primary'],
    classes: ['P5'],
    subjects: ['Mathematics'],
    academicYears: ['2026-2027'],
    terms: ['Term 1'],
    updatedAt: '2026-12-20T10:00:00.000Z',
    updatedBy: 'twizerefelix90@gmail.com'
  };
  const validUnit = {
    id: 'u-p5-math-1',
    educationLevel: 'Primary',
    classGrade: 'P5',
    subject: 'Mathematics',
    academicYear: '2026-2027',
    term: 'Term 1',
    unitNumber: 'Unit 1',
    unitTitle: 'Test Unit',
    keyUnitCompetence: '',
    order: 0,
    lessons: [{ id: 'l-1', lessonNumber: '1', lessonTitle: 'Test Lesson', order: 0 }],
    createdAt: '2026-12-20T10:00:00.000Z',
    updatedAt: '2026-12-20T10:00:00.000Z',
    updatedBy: 'twizerefelix90@gmail.com'
  };
  assert(
    'firestore.rules defines curriculum_meta/taxonomy and curriculum_units/{unitId} with strict isAdmin() writes',
    firestoreRulesSrc.includes('match /curriculum_meta/taxonomy') &&
      firestoreRulesSrc.includes('match /curriculum_units/{unitId}') &&
      firestoreRulesSrc.includes('isValidCurriculumTaxonomy') &&
      firestoreRulesSrc.includes('isValidCurriculumUnit')
  );
  assert(
    'Teachers & visitors CAN read curriculum taxonomy and valid unit IDs',
    engine.canReadCurriculumTaxonomy() && engine.canReadCurriculumUnit('u-p5-math-1') && !engine.canReadCurriculumUnit('bad/id space!')
  );
  assert(
    'Verified Admin CAN write valid curriculum taxonomy & units',
    engine.canWriteCurriculumTaxonomy(admin, validTax) && engine.canWriteCurriculumUnit(admin, 'u-p5-math-1', validUnit)
  );
  assert(
    'Unauthenticated visitor, random Google user, and spoofed token.admin claim CANNOT write curriculum records',
    !engine.canWriteCurriculumTaxonomy(null, validTax) &&
      !engine.canWriteCurriculumTaxonomy(randomGoogleUser, validTax) &&
      !engine.canWriteCurriculumTaxonomy(maliciousAdminClaim, validTax) &&
      !engine.canWriteCurriculumUnit(null, 'u-p5-math-1', validUnit) &&
      !engine.canWriteCurriculumUnit(randomGoogleUser, 'u-p5-math-1', validUnit) &&
      !engine.canWriteCurriculumUnit(maliciousAdminClaim, 'u-p5-math-1', validUnit)
  );
  assert(
    'Curriculum rules reject shadow fields, ID mismatch, oversized lessons array, and mutated createdAt',
    !engine.canWriteCurriculumUnit(admin, 'u-p5-math-1', { ...validUnit, extraHack: true }) &&
      !engine.canWriteCurriculumUnit(admin, 'different-id', validUnit) &&
      !engine.canWriteCurriculumUnit(admin, 'u-p5-math-1', { ...validUnit, lessons: new Array(201).fill(validUnit.lessons[0]) }) &&
      !engine.canWriteCurriculumUnit(admin, 'u-p5-math-1', { ...validUnit, createdAt: '2026-12-21T10:00:00.000Z' }, validUnit)
  );
  assert(
    'Curriculum rules allow valid entryType ("assessment" / "lesson") for Admin and reject invalid entryType',
    engine.canWriteCurriculumUnit(admin, 'u-p5-math-1', {
      ...validUnit,
      lessons: [{ id: 'a-1', lessonNumber: '', lessonTitle: 'End of unit assessment', order: 0, entryType: 'assessment' }]
    }) &&
      engine.canWriteCurriculumUnit(admin, 'u-p5-math-1', {
        ...validUnit,
        lessons: [{ id: 'l-1', lessonNumber: '1.1', lessonTitle: 'Talking about subjects', order: 0, entryType: 'lesson' }]
      }) &&
      !engine.canWriteCurriculumUnit(admin, 'u-p5-math-1', {
        ...validUnit,
        lessons: [{ id: 'l-bad', lessonNumber: '1.1', lessonTitle: 'Invalid', order: 0, entryType: 'hack' }]
      }) &&
      firestoreRulesSrc.includes("entryType in ['lesson', 'assessment']")
  );

  // 8. Lesson Preparation Independent Page-View Analytics Rules
  console.log('\n--- 8. LESSON PREPARATION ANALYTICS SECURITY TESTS ---');
  assert(
    'firestore.rules defines hardened lesson_plan_stats/summary and lesson_plan_stats_daily/{dateKey} without exposing legacy lesson_plans',
    firestoreRulesSrc.includes('match /lesson_plan_stats/summary') &&
      firestoreRulesSrc.includes('match /lesson_plan_stats_daily/{dateKey}') &&
      firestoreRulesSrc.includes('isValidLessonPlanSummaryCreate') &&
      firestoreRulesSrc.includes('isValidLessonPlanSummaryUpdate') &&
      firestoreRulesSrc.includes('isValidLessonPlanDailyCreate') &&
      firestoreRulesSrc.includes('isValidLessonPlanDailyUpdate') &&
      !firestoreRulesSrc.includes('match /lesson_plans/')
  );
  assert(
    'Summary totalViews is get-readable publicly, list is Admin-only, daily breakdowns are strictly Admin-only to read',
    engine.canReadLessonPlanSummary(false, null) &&
      !engine.canReadLessonPlanSummary(true, null) &&
      engine.canReadLessonPlanSummary(true, admin) &&
      !engine.canReadLessonPlanDaily(null) &&
      !engine.canReadLessonPlanDaily(randomGoogleUser) &&
      engine.canReadLessonPlanDaily(admin)
  );
  const lpSummaryInit = { totalViews: 1, uniqueVisitors: 1, updatedAt: '2026-12-24T10:00:00.000Z' };
  const lpSummaryOld = { totalViews: 10, uniqueVisitors: 7, updatedAt: '2026-12-24T09:00:00.000Z' };
  assert(
    'Public visitor CAN increment lesson_plan_stats/summary by exactly +1 (and unique +0/+1)',
    engine.canWriteLessonPlanSummary(null, lpSummaryInit) &&
      engine.canWriteLessonPlanSummary(null, { totalViews: 1, uniqueVisitors: 0, updatedAt: '2026-12-24T10:00:00.000Z' }) &&
      engine.canWriteLessonPlanSummary(null, { totalViews: 11, uniqueVisitors: 7, updatedAt: '2026-12-24T10:00:00.000Z' }, lpSummaryOld) &&
      engine.canWriteLessonPlanSummary(null, { totalViews: 11, uniqueVisitors: 8, updatedAt: '2026-12-24T10:00:00.000Z' }, lpSummaryOld)
  );
  assert(
    'Summary rejects +2 jumps, decrements, shadow fields, and non-integer values for public visitors',
    !engine.canWriteLessonPlanSummary(null, { totalViews: 12, uniqueVisitors: 7, updatedAt: '2026-12-24T10:00:00.000Z' }, lpSummaryOld) &&
      !engine.canWriteLessonPlanSummary(null, { totalViews: 9, uniqueVisitors: 7, updatedAt: '2026-12-24T10:00:00.000Z' }, lpSummaryOld) &&
      !engine.canWriteLessonPlanSummary(null, { totalViews: 11, uniqueVisitors: 9, updatedAt: '2026-12-24T10:00:00.000Z' }, lpSummaryOld) &&
      !engine.canWriteLessonPlanSummary(null, { ...lpSummaryInit, email: 'leak@example.com' }) &&
      !engine.canWriteLessonPlanSummary(null, { totalViews: 1.5, uniqueVisitors: 1, updatedAt: '2026-12-24T10:00:00.000Z' })
  );
  const lpDailyOld = {
    dateKey: '2026-12-24',
    monthKey: '2026-12',
    views: 5,
    uniqueVisitors: 4,
    updatedAt: '2026-12-24T09:00:00.000Z'
  };
  assert(
    'Daily doc enforces YYYY-MM-DD key, matching monthKey, +1 views, immutable keys, and zero shadow fields',
    engine.canWriteLessonPlanDaily(null, '2026-12-24', { ...lpDailyOld, views: 1, uniqueVisitors: 1 }) &&
      engine.canWriteLessonPlanDaily(null, '2026-12-24', { ...lpDailyOld, views: 6, uniqueVisitors: 4 }, lpDailyOld) &&
      !engine.canWriteLessonPlanDaily(null, 'bad-date', { ...lpDailyOld, dateKey: 'bad-date', views: 1, uniqueVisitors: 1 }) &&
      !engine.canWriteLessonPlanDaily(null, '2026-12-24', { ...lpDailyOld, monthKey: '2026-11', views: 1, uniqueVisitors: 1 }) &&
      !engine.canWriteLessonPlanDaily(null, '2026-12-24', { ...lpDailyOld, views: 7, uniqueVisitors: 4 }, lpDailyOld) &&
      !engine.canWriteLessonPlanDaily(null, '2026-12-24', { ...lpDailyOld, views: 6, uniqueVisitors: 4, ip: '1.2.3.4' }, lpDailyOld) &&
      !engine.canWriteLessonPlanDaily(null, '2026-12-24', { ...lpDailyOld, dateKey: '2026-12-25', views: 6 }, lpDailyOld)
  );

  // 9. Centralized CBC Competences Library Rules (Public get, Strict Admin write)
  console.log('\n--- 9. CBC COMPETENCES LIBRARY SECURITY TESTS ---');
  const validCbcDoc = {
    version: 1,
    items: [{ id: 'gc-critical-thinking', category: 'generic_competence' }],
    updatedAt: '2026-12-25T05:00:00.000Z',
    updatedBy: 'twizerefelix90@gmail.com'
  };
  assert(
    'firestore.rules defines curriculum_meta/cbc_competences with public get, admin-only list/create/update/delete, and schema validator',
    firestoreRulesSrc.includes('match /curriculum_meta/cbc_competences') &&
      firestoreRulesSrc.includes('isValidCbcCompetencesDoc') &&
      firestoreRulesSrc.includes('allow get: if true;') &&
      !firestoreRulesSrc.includes('match /lesson_plans/')
  );
  assert(
    'CBC library allows public get, restricts list/write strictly to verified Admin, and rejects shadow fields or empty items',
    engine.canReadCbcCompetences(false, null) &&
      !engine.canReadCbcCompetences(true, null) &&
      engine.canReadCbcCompetences(true, admin) &&
      engine.canWriteCbcCompetences(admin, validCbcDoc) &&
      !engine.canWriteCbcCompetences(null, validCbcDoc) &&
      !engine.canWriteCbcCompetences(randomGoogleUser, validCbcDoc) &&
      !engine.canWriteCbcCompetences(maliciousAdminClaim, validCbcDoc) &&
      !engine.canWriteCbcCompetences(admin, { ...validCbcDoc, items: [] }) &&
      !engine.canWriteCbcCompetences(admin, { ...validCbcDoc, extraHack: true })
  );

  // 10. Lesson Plan Template Designer & History Rules (Public get template, Strict Admin write/history)
  console.log('\n--- 10. LESSON PLAN TEMPLATE DESIGNER SECURITY TESTS ---');
  const validTemplateDoc = {
    schemaVersion: 1,
    version: 2,
    cbcDisplayMode: 'per_stage',
    payload: JSON.stringify({ schemaVersion: 1, version: 2, cbcDisplayMode: 'per_stage' }),
    updatedAt: '2026-12-25T07:00:00.000Z',
    updatedBy: 'twizerefelix90@gmail.com'
  };
  const validHistoryDoc = {
    updatedAt: '2026-12-25T07:00:00.000Z',
    updatedBy: 'twizerefelix90@gmail.com',
    entries: [{ version: 2, savedAt: '2026-12-25T07:00:00.000Z', savedBy: 'twizerefelix90@gmail.com', note: 'v2', payload: '{}' }]
  };
  assert(
    'firestore.rules defines curriculum_meta/lesson_plan_template and lesson_plan_template_history with strict isAdmin() writes and zero lesson_plans exposure',
    firestoreRulesSrc.includes('match /curriculum_meta/lesson_plan_template') &&
      firestoreRulesSrc.includes('match /curriculum_meta/lesson_plan_template_history') &&
      firestoreRulesSrc.includes('isValidLessonPlanTemplateDoc') &&
      firestoreRulesSrc.includes('isValidLessonPlanTemplateHistoryDoc') &&
      firestoreRulesSrc.includes("data.cbcDisplayMode in ['per_stage', 'repeat_all', 'shared_merged']") &&
      !firestoreRulesSrc.includes('match /lesson_plans/')
  );
  assert(
    'Template allows public get, restricts list/write strictly to verified Admin, rejects invalid mode/schema/shadow fields',
    engine.canReadLessonPlanTemplate(false, null) &&
      !engine.canReadLessonPlanTemplate(true, null) &&
      engine.canReadLessonPlanTemplate(true, admin) &&
      engine.canWriteLessonPlanTemplate(admin, validTemplateDoc) &&
      !engine.canWriteLessonPlanTemplate(null, validTemplateDoc) &&
      !engine.canWriteLessonPlanTemplate(randomGoogleUser, validTemplateDoc) &&
      !engine.canWriteLessonPlanTemplate(maliciousAdminClaim, validTemplateDoc) &&
      !engine.canWriteLessonPlanTemplate(admin, { ...validTemplateDoc, cbcDisplayMode: 'invalid_mode' }) &&
      !engine.canWriteLessonPlanTemplate(admin, { ...validTemplateDoc, schemaVersion: 2 }) &&
      !engine.canWriteLessonPlanTemplate(admin, { ...validTemplateDoc, extraField: true })
  );
  assert(
    'Template history is strictly Admin-only for read and write and enforces max 20 entries',
    !engine.canReadLessonPlanTemplateHistory(null) &&
      !engine.canReadLessonPlanTemplateHistory(randomGoogleUser) &&
      !engine.canReadLessonPlanTemplateHistory(maliciousAdminClaim) &&
      engine.canReadLessonPlanTemplateHistory(admin) &&
      engine.canWriteLessonPlanTemplateHistory(admin, validHistoryDoc) &&
      !engine.canWriteLessonPlanTemplateHistory(null, validHistoryDoc) &&
      !engine.canWriteLessonPlanTemplateHistory(randomGoogleUser, validHistoryDoc) &&
      !engine.canWriteLessonPlanTemplateHistory(admin, { ...validHistoryDoc, entries: new Array(21).fill({}) }) &&
      !engine.canWriteLessonPlanTemplateHistory(admin, { ...validHistoryDoc, shadow: true })
  );

  // 11. Audited CRUD / Delete / Legacy Edge-Case Rule Assertions
  console.log('\n--- 11. STORAGE DELETE SPLIT & FIRESTORE EDGE-CASE FIXES ---');
  assert(
    'storage.rules splits create/update from delete across all media paths so request.resource is never evaluated on delete',
    !storageRulesSrc.includes('allow write: if isAdmin()') &&
      storageRulesSrc.includes('allow delete: if isAdmin();') &&
      storageRulesSrc.includes('request.resource != null') &&
      storageRulesSrc.includes('folder != \'header-videos\'') &&
      (storageRulesSrc.match(/allow create, update:/g) || []).length === 7 &&
      (storageRulesSrc.match(/allow delete: if isAdmin\(\);/g) || []).length === 7
  );
  assert(
    'storage.rules checks token claim keys safely before reading sign_in_provider/email_verified/email',
    storageRulesSrc.includes("'firebase' in request.auth.token") &&
      storageRulesSrc.includes("'sign_in_provider' in request.auth.token.firebase") &&
      storageRulesSrc.includes("'email_verified' in request.auth.token") &&
      storageRulesSrc.includes('request.auth.token.email is string')
  );
  assert(
    'firestore.rules allows partial branding updates, published-only public view increments, legacy comment hiding by Admin, tokenId binding, and legacy curriculum_units without createdAt',
    firestoreRulesSrc.includes("!('logoData' in request.resource.data)") &&
      firestoreRulesSrc.includes("(!('status' in resource.data) || resource.data.status == 'published')") &&
      firestoreRulesSrc.includes("!(request.resource.data.status in ['published', 'approved'])") &&
      firestoreRulesSrc.includes('tokenId == data.id') &&
      firestoreRulesSrc.includes("!('createdAt' in resource.data) || request.resource.data.createdAt == resource.data.createdAt")
  );

  console.log('===========================================================');
  console.log(`AUDIT TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('===========================================================');

  if (failed > 0) {
    throw new Error(`Security rules audit failed with ${failed} failed tests!`);
  }
}

runSecurityAuditTests();
