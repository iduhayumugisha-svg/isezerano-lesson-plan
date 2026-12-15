import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  Upload,
  Save,
  X,
  User,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ImageOff
} from 'lucide-react';
import { AuthorProfile } from '../types/websiteDesign';
import { BlogPost } from '../types/blog';
import { useWebsiteDesign } from '../context/WebsiteDesignContext';
import { uploadAuthorProfilePhoto } from '../services/websiteDesignService';
import { createAuthorProfileId } from '../utils/authorAndViewUtils';
import { isValidPersistentImageSrc } from '../utils/thumbnailUtils';

interface AuthorProfileManagerProps {
  posts?: BlogPost[];
  onNotify?: (type: 'success' | 'error', message: string) => void;
}

export const AuthorProfileManager: React.FC<AuthorProfileManagerProps> = ({
  posts = [],
  onNotify
}) => {
  const { authorProfiles, saveAuthorProfiles } = useWebsiteDesign();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingAuthor, setEditingAuthor] = useState<AuthorProfile | null>(null);
  const [authorName, setAuthorName] = useState('');
  const [authorRole, setAuthorRole] = useState('Journalist');
  const [authorPhotoUrl, setAuthorPhotoUrl] = useState('');
  const [localPreviewUrl, setLocalPreviewUrl] = useState('');
  const [previewLoadFailed, setPreviewLoadFailed] = useState(false);
  const [failedListAvatarIds, setFailedListAvatarIds] = useState<Record<string, boolean>>({});
  const [draftAuthorId, setDraftAuthorId] = useState('');

  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDeleteAuthor, setConfirmDeleteAuthor] = useState<AuthorProfile | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [localFeedback, setLocalFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const clearLocalPreview = () => {
    setLocalPreviewUrl((prev) => {
      if (prev && prev.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(prev);
        } catch {
          // ignore
        }
      }
      return '';
    });
  };

  useEffect(() => {
    return () => {
      clearLocalPreview();
    };
  }, []);

  const report = (type: 'success' | 'error', message: string) => {
    setLocalFeedback({ type, message });
    onNotify?.(type, message);
    if (type === 'success') {
      setTimeout(() => setLocalFeedback(null), 5000);
    }
  };

  const openAddForm = () => {
    clearLocalPreview();
    setPreviewLoadFailed(false);
    setEditingAuthor(null);
    setDraftAuthorId(createAuthorProfileId('author'));
    setAuthorName('');
    setAuthorRole('Journalist');
    setAuthorPhotoUrl('');
    setLocalFeedback(null);
    setIsFormOpen(true);
  };

  const openEditForm = (profile: AuthorProfile) => {
    clearLocalPreview();
    setPreviewLoadFailed(false);
    setEditingAuthor(profile);
    setDraftAuthorId(profile.id);
    setAuthorName(profile.name);
    setAuthorRole(profile.role || 'Journalist');
    setAuthorPhotoUrl(profile.photoUrl || '');
    setLocalFeedback(null);
    setIsFormOpen(true);
  };

  const closeForm = () => {
    clearLocalPreview();
    setPreviewLoadFailed(false);
    setIsFormOpen(false);
    setEditingAuthor(null);
    setAuthorName('');
    setAuthorRole('Journalist');
    setAuthorPhotoUrl('');
    setDraftAuthorId('');
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    clearLocalPreview();
    setPreviewLoadFailed(false);
    try {
      const objectUrl = URL.createObjectURL(file);
      setLocalPreviewUrl(objectUrl);
    } catch {
      // ignore preview URL errors
    }

    setIsUploadingPhoto(true);
    setUploadProgress(15);
    setLocalFeedback(null);

    try {
      const targetId = draftAuthorId || createAuthorProfileId(authorName || 'author');
      const res = await uploadAuthorProfilePhoto(file, targetId, (pct) => setUploadProgress(pct));
      if (!res.success || !res.url) {
        clearLocalPreview();
        report('error', res.error || 'Could not upload author profile photo.');
        return;
      }
      clearLocalPreview();
      setAuthorPhotoUrl(res.url);
      setPreviewLoadFailed(false);
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = authorName.trim();
    if (!cleanName) {
      report('error', 'Please enter the author full name.');
      return;
    }

    setIsSaving(true);
    setLocalFeedback(null);

    try {
      const now = new Date().toISOString();
      const cleanRole = authorRole.trim() || 'Journalist';
      const cleanPhoto = isValidPersistentImageSrc(authorPhotoUrl) ? authorPhotoUrl.trim() : '';

      let nextProfiles: AuthorProfile[];
      if (editingAuthor) {
        nextProfiles = authorProfiles.map((p) =>
          p.id === editingAuthor.id
            ? {
                ...p,
                name: cleanName,
                role: cleanRole,
                photoUrl: cleanPhoto,
                updatedAt: now
              }
            : p
        );
      } else {
        const newProfile: AuthorProfile = {
          id: draftAuthorId || createAuthorProfileId(cleanName),
          name: cleanName,
          role: cleanRole,
          photoUrl: cleanPhoto,
          createdAt: now,
          updatedAt: now
        };
        nextProfiles = [newProfile, ...authorProfiles];
      }

      const saveRes = await saveAuthorProfiles(
        nextProfiles,
        editingAuthor
          ? `Updated author profile: ${cleanName}`
          : `Added author profile: ${cleanName}`
      );

      if (!saveRes.success) {
        report('error', saveRes.error || 'Failed to save author profile to Firebase.');
        return;
      }

      report(
        'success',
        editingAuthor
          ? `Author profile "${cleanName}" updated successfully.`
          : `Author profile "${cleanName}" saved permanently.`
      );
      closeForm();
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteAuthor) return;
    setIsDeleting(true);
    try {
      const nextProfiles = authorProfiles.filter((p) => p.id !== confirmDeleteAuthor.id);
      const res = await saveAuthorProfiles(
        nextProfiles,
        `Removed author profile: ${confirmDeleteAuthor.name}`
      );
      if (!res.success) {
        report('error', res.error || 'Could not remove author profile.');
        return;
      }
      report('success', `Author profile "${confirmDeleteAuthor.name}" removed.`);
      setConfirmDeleteAuthor(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const hasValidPhoto = isValidPersistentImageSrc(authorPhotoUrl);
  const activePreviewSrc = localPreviewUrl || (hasValidPhoto ? authorPhotoUrl : '');
  const showPreviewImage = Boolean(activePreviewSrc && !previewLoadFailed);

  return (
    <div className="space-y-4" data-testid="author-profile-manager">
      {/* Header action strip */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-slate-900">
            Newsroom Author Profiles ({authorProfiles.length})
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Create and manage independent author names and profile photos displayed alongside published articles.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddForm}
          data-testid="add-author-profile-btn"
          className="inline-flex items-center justify-center space-x-1.5 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Author Profile</span>
        </button>
      </div>

      {localFeedback && (
        <div
          className={`p-3.5 rounded-xl text-xs font-semibold flex items-start space-x-2 border ${
            localFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {localFeedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          )}
          <span className="flex-1">{localFeedback.message}</span>
        </div>
      )}

      {/* Add / Edit Author Form */}
      {isFormOpen && (
        <form
          onSubmit={handleSaveProfile}
          data-testid="author-profile-form"
          className="bg-white rounded-2xl border border-teal-200 p-5 sm:p-6 space-y-5 shadow-xs"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h4 className="text-sm sm:text-base font-bold text-slate-900">
                {editingAuthor ? `Edit Author: ${editingAuthor.name}` : 'Create New Author Profile'}
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Photos are stored in Firebase and shown cleanly inside circular avatars on every article.
              </p>
            </div>
            <button
              type="button"
              onClick={closeForm}
              className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              aria-label="Close author form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            {/* Circular Profile Photo Preview & Actions */}
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-slate-200 bg-slate-100 flex items-center justify-center shrink-0">
                {showPreviewImage ? (
                  <img
                    src={activePreviewSrc}
                    alt={authorName || 'Author preview'}
                    onError={() => setPreviewLoadFailed(true)}
                    className="w-full h-full object-cover object-center"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span
                    className="w-full h-full flex items-center justify-center text-slate-500 select-none"
                    data-testid="author-preview-default-avatar"
                  >
                    <User className="w-8 h-8" />
                  </span>
                )}
              </div>

              <div className="space-y-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  onChange={handlePhotoFileChange}
                  data-testid="author-photo-file-input"
                  className="hidden"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploadingPhoto}
                    data-testid="upload-author-photo-btn"
                    className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer disabled:opacity-60"
                  >
                    {isUploadingPhoto ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700" />
                    ) : (
                      <Upload className="w-3.5 h-3.5 text-teal-700" />
                    )}
                    <span>
                      {isUploadingPhoto
                        ? `Uploading ${uploadProgress}%`
                        : hasValidPhoto || localPreviewUrl
                        ? 'Replace Photo'
                        : 'Choose Image from Device'}
                    </span>
                  </button>

                  {(hasValidPhoto || localPreviewUrl) && (
                    <button
                      type="button"
                      onClick={() => {
                        clearLocalPreview();
                        setAuthorPhotoUrl('');
                        setPreviewLoadFailed(false);
                      }}
                      data-testid="remove-author-photo-btn"
                      className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 cursor-pointer"
                    >
                      <ImageOff className="w-3.5 h-3.5" />
                      <span>Remove Photo</span>
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  JPG, JPEG, PNG, or WebP from computer or phone. Uploads to Firebase Storage; neutral default avatar appears if removed.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Author Full Name *
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                data-testid="author-name-input"
                placeholder="e.g., Jean Bosco Habimana"
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Editorial Role / Title
              </label>
              <input
                type="text"
                maxLength={60}
                value={authorRole}
                onChange={(e) => setAuthorRole(e.target.value)}
                data-testid="author-role-input"
                placeholder="e.g., Senior Reporter, Editor"
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={closeForm}
              disabled={isSaving}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || isUploadingPhoto}
              data-testid="save-author-profile-btn"
              className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving...' : editingAuthor ? 'Save Changes' : 'Save Author Profile'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Existing Authors List */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
        {authorProfiles.length === 0 ? (
          <div className="p-10 text-center space-y-2.5">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-500 mx-auto flex items-center justify-center">
              <User className="w-6 h-6" />
            </div>
            <h4 className="text-sm font-bold text-slate-900">No author profiles saved yet</h4>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Add author profiles with circular photos so writers can be selected quickly when creating or editing articles.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {authorProfiles.map((profile) => {
              const articleCount = posts.filter(
                (p) =>
                  p.author?.id === profile.id ||
                  (!p.author?.id &&
                    p.author?.name?.trim().toLowerCase() === profile.name.trim().toLowerCase())
              ).length;
              const profilePhotoValid =
                isValidPersistentImageSrc(profile.photoUrl) && !failedListAvatarIds[profile.id];

              return (
                <div
                  key={profile.id}
                  data-testid={`author-profile-row-${profile.id}`}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-full overflow-hidden border border-slate-200 bg-slate-100 flex items-center justify-center shrink-0">
                      {profilePhotoValid ? (
                        <img
                          src={profile.photoUrl}
                          alt={profile.name}
                          onError={() =>
                            setFailedListAvatarIds((prev) => ({ ...prev, [profile.id]: true }))
                          }
                          className="w-full h-full object-cover object-center"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <span className="text-slate-500 flex items-center justify-center">
                          <User className="w-5 h-5" />
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">
                        {profile.name}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                        <span>{profile.role || 'Journalist'}</span>
                        <span className="text-slate-300">·</span>
                        <span className="tabular-nums">
                          {articleCount} {articleCount === 1 ? 'article' : 'articles'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditForm(profile)}
                      className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-white cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-teal-700" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAuthor(profile)}
                      className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {confirmDeleteAuthor && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start space-x-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-bold text-slate-900">Remove Author Profile?</h4>
                <p className="text-xs text-slate-600">
                  Remove <strong className="text-slate-900">"{confirmDeleteAuthor.name}"</strong> from saved author profiles? Existing articles attributed to this author will safely retain their stored name.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDeleteAuthor(null)}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isDeleting ? 'Removing...' : 'Remove Author'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
