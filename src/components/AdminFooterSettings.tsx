import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  RotateCcw,
  Save,
  ShieldAlert
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWebsiteDesign } from '../context/WebsiteDesignContext';
import {
  DEFAULT_WEBSITE_BRANDING,
  DEFAULT_WEBSITE_FOOTER_SETTINGS,
  WebsiteBrandingSettings,
  WebsiteFooterSettings
} from '../types/websiteDesign';
import {
  normalizeFooterSettings,
  resolveInheritedFooterCopyright,
  resolveInheritedFooterIntro
} from '../utils/websiteDesignUtils';

interface FooterFormState {
  introDescription: string;
  portalNotice: string;
  additionalNotice: string;
  adminLinkLabel: string;
  sectionsHeading: string;
  legalHeading: string;
  contactLinkLabel: string;
  privacyLinkLabel: string;
  termsLinkLabel: string;
  copyrightText: string;
}

const buildFormStateFromSettings = (
  footerSettings: WebsiteFooterSettings,
  branding: WebsiteBrandingSettings
): FooterFormState => {
  const normalized = normalizeFooterSettings(footerSettings);
  return {
    introDescription:
      normalized.introDescription || resolveInheritedFooterIntro(branding),
    portalNotice: normalized.portalNotice,
    additionalNotice: normalized.additionalNotice,
    adminLinkLabel: normalized.adminLinkLabel,
    sectionsHeading: normalized.sectionsHeading,
    legalHeading: normalized.legalHeading,
    contactLinkLabel: normalized.contactLinkLabel,
    privacyLinkLabel: normalized.privacyLinkLabel,
    termsLinkLabel: normalized.termsLinkLabel,
    copyrightText:
      normalized.copyrightText || resolveInheritedFooterCopyright(branding)
  };
};

export const AdminFooterSettings: React.FC = () => {
  const { isAdmin } = useAuth();
  const {
    footerSettings,
    branding,
    saveFooterSettings,
    isPublishing
  } = useWebsiteDesign();

  const [formState, setFormState] = useState<FooterFormState>(() =>
    buildFormStateFromSettings(footerSettings, branding)
  );
  const [isDirty, setIsDirty] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!isDirty) {
      setFormState(buildFormStateFromSettings(footerSettings, branding));
    }
  }, [footerSettings, branding, isDirty]);

  if (!isAdmin) {
    return (
      <div
        data-testid="footer-settings-access-denied"
        className="bg-white rounded-2xl border border-red-200 p-8 text-center space-y-3"
      >
        <ShieldAlert className="w-10 h-10 text-red-600 mx-auto" />
        <h3 className="text-base font-bold text-slate-900">
          Administrator Access Required
        </h3>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          Only the authorized administrator can inspect or modify Footer Settings.
        </p>
      </div>
    );
  }

  const updateField = <K extends keyof FooterFormState>(
    key: K,
    value: FooterFormState[K]
  ) => {
    setFormState((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
    setFeedback(null);
  };

  const buildPayloadForSave = (state: FooterFormState): WebsiteFooterSettings => {
    const inheritedIntro = resolveInheritedFooterIntro(branding).trim();
    const typedIntro = state.introDescription.trim();
    const effectiveIntro =
      !typedIntro || typedIntro === inheritedIntro ? '' : typedIntro;

    const typedCopyright = state.copyrightText.trim();
    const defaultCopyright = DEFAULT_WEBSITE_BRANDING.footerCopyright.trim();
    const effectiveCopyright =
      !typedCopyright || typedCopyright === defaultCopyright ? '' : typedCopyright;

    return normalizeFooterSettings({
      introDescription: effectiveIntro,
      portalNotice:
        state.portalNotice.trim() || DEFAULT_WEBSITE_FOOTER_SETTINGS.portalNotice,
      additionalNotice: state.additionalNotice.trim(),
      adminLinkLabel:
        state.adminLinkLabel.trim() ||
        DEFAULT_WEBSITE_FOOTER_SETTINGS.adminLinkLabel,
      sectionsHeading:
        state.sectionsHeading.trim() ||
        DEFAULT_WEBSITE_FOOTER_SETTINGS.sectionsHeading,
      legalHeading:
        state.legalHeading.trim() ||
        DEFAULT_WEBSITE_FOOTER_SETTINGS.legalHeading,
      contactLinkLabel: state.contactLinkLabel.trim(),
      privacyLinkLabel: state.privacyLinkLabel.trim(),
      termsLinkLabel: state.termsLinkLabel.trim(),
      copyrightText: effectiveCopyright
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const payload = buildPayloadForSave(formState);
    const result = await saveFooterSettings(
      payload,
      'Updated Footer Settings from Admin Dashboard'
    );

    if (result.success) {
      setFormState(
        buildFormStateFromSettings(payload, {
          ...branding,
          footerCopyright:
            payload.copyrightText || DEFAULT_WEBSITE_BRANDING.footerCopyright
        })
      );
      setIsDirty(false);
      setFeedback({
        type: 'success',
        message: 'Footer settings saved and published to the public website.'
      });
    } else {
      setFeedback({
        type: 'error',
        message: result.error || 'Failed to save footer settings.'
      });
    }
  };

  const handleRestoreDefaults = async () => {
    setFeedback(null);
    setIsRestoring(true);
    try {
      const defaults: WebsiteFooterSettings = {
        ...DEFAULT_WEBSITE_FOOTER_SETTINGS
      };
      const result = await saveFooterSettings(
        defaults,
        'Restored default website footer text'
      );

      if (result.success) {
        setFormState(
          buildFormStateFromSettings(defaults, {
            ...branding,
            footerCopyright: DEFAULT_WEBSITE_BRANDING.footerCopyright
          })
        );
        setIsDirty(false);
        setFeedback({
          type: 'success',
          message:
            'Default footer text has been restored and published to the public website.'
        });
      } else {
        setFeedback({
          type: 'error',
          message: result.error || 'Failed to restore default footer text.'
        });
      }
    } finally {
      setIsRestoring(false);
    }
  };

  const handleDiscard = () => {
    setFormState(buildFormStateFromSettings(footerSettings, branding));
    setIsDirty(false);
    setFeedback(null);
  };

  const isBusy = isPublishing || isRestoring;

  return (
    <div className="space-y-6" data-testid="admin-footer-settings">
      {/* Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start space-x-3">
          <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              Footer Settings
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 max-w-2xl">
              Edit the introductory description, portal notices, column headings, link labels, and copyright text shown in the website footer. Saving updates the live public site immediately and persists in Cloud Firestore.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRestoreDefaults}
          disabled={isBusy}
          data-testid="footer-restore-defaults-btn"
          className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors cursor-pointer disabled:opacity-50 self-start lg:self-auto"
        >
          <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
          <span>
            {isRestoring ? 'Restoring Defaults...' : 'Restore Default Footer Text'}
          </span>
        </button>
      </div>

      {/* Feedback Message */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          data-testid="footer-settings-feedback"
          className={`p-4 rounded-xl border flex items-center space-x-2.5 text-xs font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Editable Form */}
      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6"
      >
        {/* Primary Footer Content */}
        <div className="space-y-4">
          <div className="border-b border-slate-100 pb-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Footer Description &amp; Notices
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Customize the introductory text and notices displayed in the main footer column.
            </p>
          </div>

          <div>
            <label
              htmlFor="footer-intro-description"
              className="block text-xs font-bold text-slate-800 mb-1"
            >
              Website Description / Introductory Text
            </label>
            <textarea
              id="footer-intro-description"
              rows={3}
              maxLength={600}
              value={formState.introDescription}
              onChange={(e) => updateField('introDescription', e.target.value)}
              placeholder={resolveInheritedFooterIntro(branding)}
              className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500 leading-relaxed"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Leave blank to inherit the default website description automatically without affecting page SEO metadata.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="footer-portal-notice"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Portal Tagline / Notice
              </label>
              <input
                id="footer-portal-notice"
                type="text"
                maxLength={160}
                value={formState.portalNotice}
                onChange={(e) => updateField('portalNotice', e.target.value)}
                placeholder={DEFAULT_WEBSITE_FOOTER_SETTINGS.portalNotice}
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label
                htmlFor="footer-copyright-text"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Copyright Text
              </label>
              <input
                id="footer-copyright-text"
                type="text"
                maxLength={200}
                value={formState.copyrightText}
                onChange={(e) => updateField('copyrightText', e.target.value)}
                placeholder={DEFAULT_WEBSITE_BRANDING.footerCopyright}
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="footer-additional-notice"
              className="block text-xs font-bold text-slate-800 mb-1"
            >
              Additional Footer Message or Notice (Optional)
            </label>
            <textarea
              id="footer-additional-notice"
              rows={2}
              maxLength={600}
              value={formState.additionalNotice}
              onChange={(e) => updateField('additionalNotice', e.target.value)}
              placeholder="Optional editorial notice, publishing schedule, or announcement shown under the portal notice (leave blank to hide)"
              className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500 leading-relaxed"
            />
          </div>
        </div>

        {/* Headings & Link Labels */}
        <div className="space-y-4 pt-2 border-t border-slate-100">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Footer Headings &amp; Link Labels
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Customize section headings and link labels displayed in the footer columns and bottom bar.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="footer-sections-heading"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                News &amp; Sections Heading
              </label>
              <input
                id="footer-sections-heading"
                type="text"
                maxLength={80}
                value={formState.sectionsHeading}
                onChange={(e) => updateField('sectionsHeading', e.target.value)}
                placeholder={DEFAULT_WEBSITE_FOOTER_SETTINGS.sectionsHeading}
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label
                htmlFor="footer-legal-heading"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Contact &amp; Legal Heading
              </label>
              <input
                id="footer-legal-heading"
                type="text"
                maxLength={80}
                value={formState.legalHeading}
                onChange={(e) => updateField('legalHeading', e.target.value)}
                placeholder={DEFAULT_WEBSITE_FOOTER_SETTINGS.legalHeading}
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label
                htmlFor="footer-admin-link-label"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Admin Portal Link Label
              </label>
              <input
                id="footer-admin-link-label"
                type="text"
                maxLength={60}
                value={formState.adminLinkLabel}
                onChange={(e) => updateField('adminLinkLabel', e.target.value)}
                placeholder={DEFAULT_WEBSITE_FOOTER_SETTINGS.adminLinkLabel}
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label
                htmlFor="footer-contact-link-label"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Contact Link Label (Optional)
              </label>
              <input
                id="footer-contact-link-label"
                type="text"
                maxLength={60}
                value={formState.contactLinkLabel}
                onChange={(e) => updateField('contactLinkLabel', e.target.value)}
                placeholder="Contact Us (Default)"
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label
                htmlFor="footer-privacy-link-label"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Privacy Policy Link Label (Optional)
              </label>
              <input
                id="footer-privacy-link-label"
                type="text"
                maxLength={60}
                value={formState.privacyLinkLabel}
                onChange={(e) => updateField('privacyLinkLabel', e.target.value)}
                placeholder="Privacy Policy (Default)"
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label
                htmlFor="footer-terms-link-label"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Terms &amp; Conditions Label (Optional)
              </label>
              <input
                id="footer-terms-link-label"
                type="text"
                maxLength={60}
                value={formState.termsLinkLabel}
                onChange={(e) => updateField('termsLinkLabel', e.target.value)}
                placeholder="Terms & Conditions (Default)"
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>
        </div>

        {/* Form Actions */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="text-[11px] text-slate-500">
            {isDirty ? (
              <span className="text-amber-700 font-semibold">
                You have unsaved footer text changes.
              </span>
            ) : (
              <span>All saved footer text is synced with the live public website.</span>
            )}
          </div>

          <div className="flex items-center space-x-2.5">
            {isDirty && (
              <button
                type="button"
                onClick={handleDiscard}
                disabled={isBusy}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
              >
                Discard Changes
              </button>
            )}

            <button
              type="submit"
              disabled={isBusy}
              data-testid="footer-save-changes-btn"
              className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-extrabold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              {isPublishing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving Changes...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
