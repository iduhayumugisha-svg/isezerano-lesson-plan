import React, { useState, useRef, useEffect } from 'react';
import { Palette, Type, Image as ImageIcon, Eye, Save, RotateCcw, Upload, CheckCircle2, AlertCircle, Trash2, Sparkles, Smartphone, Monitor, Check, ExternalLink, Sliders, RefreshCw, Undo2, ChevronRight, ShieldCheck, FileText, X, ArrowUp, ArrowDown, EyeOff, Plus, History, Menu as MenuIcon, Sun, Moon, AlertTriangle, Monitor as DesktopIcon, ShieldAlert, Layers } from 'lucide-react';
import { useWebsiteDesign } from '../context/WebsiteDesignContext';
import { useAuth } from '../context/AuthContext';
import { DEFAULT_WEBSITE_TYPOGRAPHY, DEFAULT_WEBSITE_LOGO, DEFAULT_NAVIGATION_MENUS, WebsiteTypographySettings, WebsiteLogoSettings, NavigationMenuItem, WebsiteDesignVersion, AppearanceMode, BorderRadiusPreset, DEFAULT_HEADER_BACKGROUND, HeaderBackgroundPosition, HeaderBackgroundSize, LayoutSpacingDensity, WebsiteColorSettings } from '../types/platform';
import { LogoUploadProgress, validateImageUrl, deleteHeaderBackgroundImage, isManagedCloudflareHeaderBgUrl, uploadHeaderBackgroundImage, validateHeaderBackgroundFile } from '../services/websiteDesignService';
import { CategoryAppearanceManager } from './CategoryAppearanceManager';
import { resolveAllNewsLabel, resolveCategoryNavItemStyle, isSafeHeaderBackgroundUrl, normalizeHeaderBackgroundSettings, normalizeHexColor, resolveHeaderBackgroundOverlayRgba, APPEARANCE_THEME_PRESETS, BORDER_RADIUS_MAP, SPACING_DENSITY_MAP, getContrastRatio, getReadableContrastText, hexToRgba, isValidHexColor } from '../utils/appearanceUtils';

const FONT_PRESETS = [
  // Serifs
  { 
    id: 'times', 
    label: 'Times New Roman (Classic Newspaper)', 
    category: 'Serif',
    value: "'Times New Roman', Times, Baskerville, Georgia, serif",
    sample: 'Breaking news, analysis, and public information'
  },
  { 
    id: 'georgia', 
    label: 'Georgia (Editorial Serif)', 
    category: 'Serif',
    value: "Georgia, Cambria, 'Times New Roman', Times, serif",
    sample: 'Amakuru agezweho n’inkuru zicukumbuye mu Rwanda'
  },
  { 
    id: 'garamond', 
    label: 'EB Garamond (Classical Literature)', 
    category: 'Serif',
    value: "'EB Garamond', Garamond, 'Palatino Linotype', serif",
    sample: 'Independent journalism and investigative reporting'
  },
  { 
    id: 'merriweather', 
    label: 'Merriweather (Editorial & Long-form)', 
    category: 'Serif',
    value: "'Merriweather', Georgia, 'Times New Roman', serif",
    sample: 'Inkuru z’ubukungu, umuco n’imibereho myiza'
  },
  { 
    id: 'playfair', 
    label: 'Playfair Display (Prestigious Headline)', 
    category: 'Serif',
    value: "'Playfair Display', Georgia, 'Times New Roman', serif",
    sample: 'ISEZERANO ONLINE — Digital Newsroom'
  },
  { 
    id: 'lora', 
    label: 'Lora (Contemporary Book Serif)', 
    category: 'Serif',
    value: "'Lora', Georgia, 'Times New Roman', serif",
    sample: 'Reliable news reporting and community coverage'
  },
  { 
    id: 'baskerville', 
    label: 'Baskerville (Refined Classical)', 
    category: 'Serif',
    value: "Baskerville, 'Baskerville Old Face', 'Hoefler Text', Garamond, serif",
    sample: 'Editorial clarity and structured news layouts'
  },
  { 
    id: 'palatino', 
    label: 'Palatino Linotype (Book Antiqua)', 
    category: 'Serif',
    value: "'Palatino Linotype', Palatino, 'Book Antiqua', serif",
    sample: 'Inyandiko zizewe n’amakuru y’imvaho'
  },
  // Sans-Serifs
  { 
    id: 'inter', 
    label: 'Inter (Modern Clean Sans)', 
    category: 'Sans-Serif',
    value: "Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    sample: 'Clear digital interfaces for news readers'
  },
  { 
    id: 'roboto', 
    label: 'Roboto (Google Editorial Sans)', 
    category: 'Sans-Serif',
    value: "Roboto, system-ui, -apple-system, sans-serif",
    sample: 'Efficient, readable typography across phone and computer screens'
  },
  { 
    id: 'opensans', 
    label: 'Open Sans (Friendly & Legible)', 
    category: 'Sans-Serif',
    value: "'Open Sans', system-ui, -apple-system, sans-serif",
    sample: 'Amakuru asomeka neza ku gikoresho icyo ari cyo cyose'
  },
  { 
    id: 'montserrat', 
    label: 'Montserrat (Geometric Modern)', 
    category: 'Sans-Serif',
    value: "Montserrat, system-ui, -apple-system, sans-serif",
    sample: 'ISEZERANO ONLINE — News & Information Portal'
  },
  { 
    id: 'poppins', 
    label: 'Poppins (Friendly Geometric)', 
    category: 'Sans-Serif',
    value: "Poppins, system-ui, -apple-system, sans-serif",
    sample: 'Modern layout designed for fast digital reading'
  },
  { 
    id: 'lato', 
    label: 'Lato (Warm & Balanced)', 
    category: 'Sans-Serif',
    value: "Lato, system-ui, -apple-system, sans-serif",
    sample: 'Balanced proportions with high legibility for articles'
  },
  { 
    id: 'segoe', 
    label: 'Segoe UI (Microsoft Standard)', 
    category: 'Sans-Serif',
    value: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
    sample: 'Standard clean interface typography on desktop browsers'
  },
  { 
    id: 'arial', 
    label: 'Arial / Helvetica (Universal Neutral)', 
    category: 'Sans-Serif',
    value: "Arial, Helvetica, sans-serif",
    sample: 'Universal compatibility across every device and browser'
  },
  { 
    id: 'trebuchet', 
    label: 'Trebuchet MS (Humanist Sans)', 
    category: 'Sans-Serif',
    value: "'Trebuchet MS', 'Lucida Sans Unicode', sans-serif",
    sample: 'Dynamic humanistic sans-serif for news headlines'
  },
  // Monospace
  { 
    id: 'fira', 
    label: 'Fira Code (Technical Monospace)', 
    category: 'Monospace',
    value: "'Fira Code', Consolas, Monaco, 'Courier New', monospace",
    sample: 'Structured editorial timestamps and metadata'
  }
];

export const WebsiteDesignManager: React.FC = () => {
  const { isAdmin } = useAuth();
  const {
    draftSettings,
    publishedSettings,
    isDraftDirty,
    isPublishing,
    updateDraftBranding,
    updateDraftTypography,
    updateDraftLogo,
    navigationMenus,
    addNavigationMenuItem,
    updateNavigationMenuItem,
    deleteNavigationMenuItem,
    reorderNavigationMenuItem,
    toggleNavigationMenuItem,
    resetNavigationMenusToDefault,
    versionHistory,
    restoreVersion,
    undoDraftChanges,
    resetSectionToDefault,
    resetSingleField,
    cancelDraft,
    publishSettings,
    uploadLogoFile,
    removeLogoFile,
    setPreviewingDraft,
    isPreviewingDraft
  } = useWebsiteDesign();

  const [activeTab, setActiveTab] = useState<'branding' | 'categories' | 'logo' | 'colors' | 'typography' | 'menus' | 'preview' | 'history'>('branding');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Navigation Menu Item Editing State
  const [isAddingNavMenu, setIsAddingNavMenu] = useState<boolean>(false);
  const [editingNavMenu, setEditingNavMenu] = useState<NavigationMenuItem | null>(null);
  const [newNavLabel, setNewNavLabel] = useState<string>('');
  const [newNavPath, setNewNavPath] = useState<string>('home');
  const [newNavIcon, setNewNavIcon] = useState<string>('BookOpen');
  const [newNavBadge, setNewNavBadge] = useState<string>('');
  const [newNavBadgeColor, setNewNavBadgeColor] = useState<'teal' | 'amber' | 'blue' | 'rose'>('teal');
  const [newNavLocation, setNewNavLocation] = useState<'header' | 'footer' | 'both'>('both');
  const [newNavExternal, setNewNavExternal] = useState<boolean>(false);

  // Version Restore State
  const [selectedVersionToRestore, setSelectedVersionToRestore] = useState<WebsiteDesignVersion | null>(null);
  const [publishSummaryInput, setPublishSummaryInput] = useState<string>('');
  const [showPublishModal, setShowPublishModal] = useState<boolean>(false);

  // Logo upload state
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<LogoUploadProgress | null>(null);
  const [uploadNote, setUploadNote] = useState<string | null>(null);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [confirmResetLogo, setConfirmResetLogo] = useState(false);
  const [customUrlInput, setCustomUrlInput] = useState('');
  const [isTestingUrl, setIsTestingUrl] = useState(false);
  const [urlTestStatus, setUrlTestStatus] = useState<{ status: 'idle' | 'testing' | 'valid' | 'invalid'; message?: string; previewUrl?: string }>({ status: 'idle' });
  const [activeUploadMethod, setActiveUploadMethod] = useState<'upload' | 'url'>('upload');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const showStatus = (type: 'success' | 'error', text: string) => {
    setStatusMessage({ type, text });
    setTimeout(() => setStatusMessage(null), 6000);
  };

  // Handle Logo Upload to Firebase Storage with Cloud Firestore fallback
  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadProgress({
      percent: 10,
      stage: 'validating',
      message: 'Validating image file...'
    });
    setUploadNote(null);

    try {
      const result = await uploadLogoFile(file, (progress) => {
        setUploadProgress(progress);
      });

      if (result.success && result.url) {
        if (result.isFallbackDataUri) {
          setUploadNote('Logo saved directly to Cloud Firestore. Live across all visitor devices!');
          showStatus('success', '🎉 Logo optimized and published to Cloud Firestore! Visible live across the entire website.');
        } else {
          setUploadNote(`Firebase Storage Permanent URL: ${result.url}`);
          showStatus('success', '🎉 Logo uploaded to Firebase Storage and published live across the website!');
        }
      } else {
        const errorText = result.error || 'Upload failed.';
        showStatus('error', errorText);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Upload failed';
      setUploadProgress({
        percent: 0,
        stage: 'error',
        message
      });
      showStatus('error', message);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Test custom public image URL
  const handleTestCustomUrl = async () => {
    if (!customUrlInput.trim()) {
      setUrlTestStatus({ status: 'invalid', message: 'Please enter an image URL to test.' });
      return;
    }

    setIsTestingUrl(true);
    setUrlTestStatus({ status: 'testing', message: 'Testing image accessibility...' });

    const trimmedUrl = customUrlInput.trim();
    const result = await validateImageUrl(trimmedUrl);

    setIsTestingUrl(false);
    if (result.valid) {
      setUrlTestStatus({ 
        status: 'valid', 
        message: 'Image verified successfully! Link is public and ready to apply.',
        previewUrl: trimmedUrl 
      });
    } else {
      setUrlTestStatus({ 
        status: 'invalid', 
        message: result.error || 'Failed to load image from this URL.' 
      });
    }
  };

  // Handle setting custom HTTPS URL
  const handleApplyCustomUrl = async (publishImmediately: boolean = false) => {
    if (!customUrlInput.trim()) {
      showStatus('error', 'Please enter an image URL.');
      return;
    }

    const trimmedUrl = customUrlInput.trim();
    if (!trimmedUrl.startsWith('http://') && !trimmedUrl.startsWith('https://') && !trimmedUrl.startsWith('data:image/')) {
      showStatus('error', 'Please enter a valid HTTP or HTTPS image URL (e.g. https://example.com/logo.png)');
      return;
    }

    updateDraftLogo({
      logoUrl: trimmedUrl,
      isCustomLogo: true
    });

    if (publishImmediately) {
      const publishRes = await publishSettings();
      if (publishRes.success) {
        showStatus('success', '🎉 Custom logo URL published live to Cloud Firestore across all devices!');
      } else {
        showStatus('error', publishRes.error || 'Failed to publish to Cloud Firestore.');
      }
    } else {
      showStatus('success', 'Custom logo URL applied to draft. Click "Publish Changes" to make it live across all devices.');
    }
  };

  // Restore Default / Remove Logo and immediately update Firestore
  const handleRestoreDefaultLogo = async () => {
    setConfirmResetLogo(false);
    const res = await removeLogoFile();
    if (res.success) {
      showStatus('success', 'Uploaded website logo removed and updated in Cloud Firestore.');
    } else {
      showStatus('error', res.error || 'Could not remove website logo.');
    }
  };

  // Handle Publish All Draft Changes
  const handlePublish = async () => {
    const res = await publishSettings();
    if (res.success) {
      showStatus('success', 'Website branding, name, description, design, and logo changes published live to Cloud Firestore!');
    } else {
      showStatus('error', res.error || 'Failed to publish changes.');
    }
  };

  // Handle Reset All Settings with Confirmation
  const handleResetAll = () => {
    resetSectionToDefault('all');
    setConfirmResetAll(false);
    showStatus('success', 'All website appearance, typography & logo settings reset to defaults in draft.');
  };

  if (!isAdmin) {
    return (
      <div className="bg-white p-8 rounded-2xl border border-rose-200 text-center space-y-2">
        <ShieldCheck className="w-8 h-8 text-rose-600 mx-auto" />
        <h3 className="text-base font-bold text-slate-900">Administrator Authorization Required</h3>
        <p className="text-xs text-slate-600">
          Only the authorized administrator can modify website name typography and design settings.
        </p>
      </div>
    );
  }

  const draftNameFont =
    draftSettings.typography?.websiteNameFontFamily || DEFAULT_WEBSITE_TYPOGRAPHY.websiteNameFontFamily;
  const draftNameSize =
    Number(draftSettings.typography?.websiteNameSize) || DEFAULT_WEBSITE_TYPOGRAPHY.websiteNameSize;
  const draftNameColor =
    draftSettings.typography?.websiteNameColor ||
    draftSettings.colors?.headerText ||
    DEFAULT_WEBSITE_TYPOGRAPHY.websiteNameColor;

  return (
    <div className="space-y-6">
      
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-850 to-teal-950 p-6 sm:p-8 rounded-2xl text-white shadow-md relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div className="space-y-1.5">
            <div className="inline-flex items-center space-x-2 px-2.5 py-1 rounded-md bg-teal-500/20 text-teal-300 text-xs font-semibold border border-teal-500/30">
              <Palette className="w-3.5 h-3.5 text-teal-400" />
              <span>Administrator Appearance & Branding Hub</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Website Design, Typography & Logo Manager
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
              Customize colors, font families, responsive text sizes, and the official portal logo directly from your phone or computer. All changes are saved to Firebase and take effect instantly on the live newsroom.
            </p>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isDraftDirty && (
              <button
                type="button"
                onClick={cancelDraft}
                disabled={isPublishing}
                className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer border border-white/20"
                title="Discard uncommitted draft changes"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Discard Draft</span>
              </button>
            )}

            <button
              type="button"
              onClick={handlePublish}
              disabled={isPublishing}
              style={
                !isDraftDirty
                  ? { backgroundColor: 'var(--app-success-bg)', color: 'var(--app-success-text)' }
                  : undefined
              }
              className={`inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all shadow-md cursor-pointer ${
                isDraftDirty 
                  ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 animate-pulse' 
                  : 'hover:opacity-95'
              }`}
            >
              {isPublishing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Publishing Changes...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>{isDraftDirty ? 'Publish Draft Changes' : 'Saved & Published'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Status Toast */}
        {statusMessage && (
          <div
            style={
              statusMessage.type === 'success'
                ? { backgroundColor: 'var(--app-success-bg)', color: 'var(--app-success-text)' }
                : { backgroundColor: 'var(--app-error-bg)', color: 'var(--app-error-text)' }
            }
            className="mt-4 p-3 rounded-xl border border-white/20 text-xs flex items-center space-x-2 animate-in fade-in shadow-sm"
          >
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span className="font-semibold">{statusMessage.text}</span>
          </div>
        )}
      </div>

      {/* Main Tab Navigation */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 pt-2 rounded-t-xl overflow-x-auto shadow-2xs">
        <div className="flex space-x-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('branding')}
            className={`px-4 py-3 text-xs sm:text-sm font-bold inline-flex items-center space-x-2 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'branding'
                ? 'border-teal-600 text-teal-800'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>1. Branding & Identity</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('categories')}
            className={`px-4 py-3 text-xs sm:text-sm font-bold inline-flex items-center space-x-2 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'categories'
                ? 'border-teal-600 text-teal-800'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="w-4 h-4 text-teal-600" />
            <span>2. Categories &amp; Navigation</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('logo')}
            className={`px-4 py-3 text-xs sm:text-sm font-bold inline-flex items-center space-x-2 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'logo'
                ? 'border-teal-600 text-teal-800'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            <span>3. Website Logo</span>
            {draftSettings.logo.isCustomLogo && (
              <span className="w-2 h-2 rounded-full bg-teal-500" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('colors')}
            className={`px-4 py-3 text-xs sm:text-sm font-bold inline-flex items-center space-x-2 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'colors'
                ? 'border-teal-600 text-teal-800'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Palette className="w-4 h-4" />
            <span>4. Colors & Appearance</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('typography')}
            className={`px-4 py-3 text-xs sm:text-sm font-bold inline-flex items-center space-x-2 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'typography'
                ? 'border-teal-600 text-teal-800'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Type className="w-4 h-4" />
            <span>5. Typography & Sizing</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('menus')}
            className={`px-4 py-3 text-xs sm:text-sm font-bold inline-flex items-center space-x-2 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'menus'
                ? 'border-teal-600 text-teal-800'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <MenuIcon className="w-4 h-4 text-teal-600" />
            <span>7. Navigation Menus</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('preview')}
            className={`px-4 py-3 text-xs sm:text-sm font-bold inline-flex items-center space-x-2 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'preview'
                ? 'border-teal-600 text-teal-800'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Eye className="w-4 h-4 text-emerald-600" />
            <span>8. Live Preview</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-4 py-3 text-xs sm:text-sm font-bold inline-flex items-center space-x-2 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'history'
                ? 'border-teal-600 text-teal-800'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="w-4 h-4 text-amber-600" />
            <span>9. Version History</span>
            {(versionHistory?.length || 0) > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-100 text-amber-900 font-extrabold">
                {versionHistory.length}
              </span>
            )}
          </button>
        </div>

        {/* Global Reset Button */}
        <div className="shrink-0 pb-1">
          <button
            type="button"
            onClick={() => setConfirmResetAll(true)}
            className="text-xs font-semibold text-slate-500 hover:text-red-700 inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
            title="Reset all design settings to original defaults"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Reset All</span>
          </button>
        </div>
      </div>

      {/* Confirmation Modal: Reset All Settings */}
      {confirmResetAll && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex items-center space-x-3 text-red-600">
              <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Reset All Website Design Settings?</h3>
                <p className="text-xs text-slate-500">This will restore original defaults for colors, fonts, and the logo.</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Your uncommitted draft changes will be replaced with the default ISEZERANO ONLINE layout. Click &quot;Confirm Reset&quot; to proceed.
            </p>
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmResetAll(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetAll}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold shadow-sm cursor-pointer"
              >
                Confirm Reset All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal: Restore Default Logo */}
      {confirmResetLogo && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex items-center space-x-3 text-amber-600">
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Restore Original Website Logo?</h3>
                <p className="text-xs text-slate-500">Reverts to the default news portal branding.</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to restore the original default ISEZERANO ONLINE logo image?
            </p>
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmResetLogo(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Keep Custom Logo
              </button>
              <button
                type="button"
                onClick={handleRestoreDefaultLogo}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shadow-sm cursor-pointer"
              >
                Yes, Restore Default Logo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: BRANDING & IDENTITY */}
      {activeTab === 'branding' && (
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Website Name, Description, Header Logo &amp; Visibility</h3>
              <p className="text-xs text-slate-500">
                Edit the website name, description, visibility toggles, and top header logo. Saved changes update the live header, footer, browser title, and SEO metadata.
              </p>
            </div>

            <button
              type="button"
              onClick={() => resetSectionToDefault('branding')}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
              <span>Restore Default Branding</span>
            </button>
          </div>

          {/* Website Name & Description with Independent Visibility Toggles */}
          <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Website Name + Visibility Toggle */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-slate-800">
                    Website Name (Main Header Title &amp; Browser Tab)
                  </label>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={draftSettings.branding?.showWebsiteName !== false}
                    onClick={() =>
                      updateDraftBranding({
                        showWebsiteName: !(draftSettings.branding?.showWebsiteName !== false)
                      })
                    }
                    className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                      draftSettings.branding?.showWebsiteName !== false
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-slate-200 border-slate-300 text-slate-700'
                    }`}
                  >
                    {draftSettings.branding?.showWebsiteName !== false ? (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Name Visible</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Name Hidden</span>
                      </>
                    )}
                  </button>
                </div>
                <input
                  type="text"
                  value={draftSettings.branding?.platformTitle ?? ''}
                  onChange={(e) => updateDraftBranding({ platformTitle: e.target.value })}
                  placeholder="ISEZERANO ONLINE"
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white focus:outline-hidden focus:ring-2 focus:ring-teal-500 font-bold"
                />
                <p className="text-[11px] text-slate-500">
                  Displayed to the right of the header logo, in the footer, and in browser tab/SEO titles.
                </p>
              </div>

              {/* Platform Subtitle */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-800">
                  Portal Subtitle Label (Optional)
                </label>
                <input
                  type="text"
                  value={draftSettings.branding?.platformSubtitle ?? ''}
                  onChange={(e) => updateDraftBranding({ platformSubtitle: e.target.value })}
                  placeholder="News & Information Portal"
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white focus:outline-hidden focus:ring-2 focus:ring-teal-500 font-semibold"
                />
                <p className="text-[11px] text-slate-500">
                  Sub-brand label displayed beneath the website name when the website name is visible.
                </p>
              </div>

              {/* Website Description + Independent Visibility Toggle */}
              <div className="md:col-span-2 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-slate-800">
                    Website Description (Public Branding &amp; SEO Meta Description)
                  </label>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={draftSettings.branding?.showWebsiteDescription !== false}
                    onClick={() =>
                      updateDraftBranding({
                        showWebsiteDescription: !(draftSettings.branding?.showWebsiteDescription !== false)
                      })
                    }
                    className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                      draftSettings.branding?.showWebsiteDescription !== false
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-slate-200 border-slate-300 text-slate-700'
                    }`}
                  >
                    {draftSettings.branding?.showWebsiteDescription !== false ? (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Description Visible</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Description Hidden</span>
                      </>
                    )}
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={draftSettings.branding?.websiteDescription ?? ''}
                  onChange={(e) => updateDraftBranding({ websiteDescription: e.target.value })}
                  placeholder="ISEZERANO ONLINE – Independent digital news, breaking updates, features, and community information."
                  className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white focus:outline-hidden focus:ring-2 focus:ring-teal-500 leading-relaxed"
                />
                <p className="text-[11px] text-slate-500">
                  Shown on the public website when Description Visible is enabled, and automatically synced to SEO metadata (`&lt;meta name=&quot;description&quot;&gt;` &amp; OpenGraph).
                </p>
              </div>
            </div>

            {/* Quick Header Branding Preview + Logo Upload */}
            <div className="pt-4 border-t border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5 flex-1 min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                  Header Layout Preview (Logo Left → Website Name → Description)
                </span>
                <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center gap-3 min-w-0">
                  {draftSettings.logo.showInHeader && draftSettings.logo.logoUrl ? (
                    <div
                      className={`shrink-0 overflow-hidden bg-white border border-slate-200 flex items-center justify-center ${draftSettings.logo.borderRadius}`}
                      style={{
                        height: `${Math.min(Math.max(draftSettings.logo.displayHeight || 44, 32), 56)}px`,
                        width: `${Math.min(Math.max(draftSettings.logo.displayHeight || 44, 32), 56)}px`
                      }}
                    >
                      <img
                        src={draftSettings.logo.logoUrl}
                        alt={draftSettings.logo.altText || 'Header logo'}
                        className={`w-full h-full ${draftSettings.logo.displayFit === 'contain' ? 'object-contain p-0.5' : 'object-cover'}`}
                      />
                    </div>
                  ) : (
                    <div className="w-11 h-11 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-slate-400 shrink-0">
                      <ImageIcon className="w-4 h-4" />
                    </div>
                  )}

                  <div className="min-w-0">
                    {draftSettings.branding?.showWebsiteName !== false ? (
                      <>
                        <div
                          className="font-extrabold whitespace-normal break-words leading-tight"
                          style={{
                            fontFamily: draftNameFont,
                            fontSize: `clamp(${Math.min(18, draftNameSize)}px, 4vw, ${draftNameSize}px)`,
                            color: draftNameColor
                          }}
                        >
                          {draftSettings.branding?.platformTitle || 'ISEZERANO ONLINE'}
                        </div>
                        {draftSettings.branding?.platformSubtitle && (
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-teal-700 truncate">
                            {draftSettings.branding.platformSubtitle}
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="text-[11px] italic text-slate-400">(Website name hidden)</div>
                    )}
                    {draftSettings.branding?.showWebsiteDescription !== false && draftSettings.branding?.websiteDescription?.trim() ? (
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {draftSettings.branding.websiteDescription}
                      </div>
                    ) : draftSettings.branding?.showWebsiteDescription === false ? (
                      <div className="text-[11px] italic text-slate-400">(Website description hidden)</div>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleLogoFileChange}
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isUploading ? 'Uploading Logo...' : draftSettings.logo.logoUrl ? 'Replace Header Logo' : 'Upload Logo from Device'}</span>
                </button>
                {draftSettings.logo.logoUrl && (
                  <button
                    type="button"
                    onClick={() => setConfirmResetLogo(true)}
                    className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove Logo</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveTab('logo')}
                  className="inline-flex items-center space-x-1 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Logo Sizing</span>
                </button>
              </div>
            </div>
          </div>

          {/* Dedicated Website Name Typography Controls (Font Family, Size & Color) */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h4 className="text-sm sm:text-base font-bold text-slate-900 flex items-center space-x-2">
                  <Type className="w-4 h-4 text-teal-700" />
                  <span>Website Name Typography (Font Family, Size &amp; Color)</span>
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Customize the typography of the public website name without affecting unrelated typography or layout. Automatically scales proportionally on mobile screens.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateDraftTypography({
                    websiteNameFontFamily: DEFAULT_WEBSITE_TYPOGRAPHY.websiteNameFontFamily,
                    websiteNameSize: DEFAULT_WEBSITE_TYPOGRAPHY.websiteNameSize,
                    websiteNameColor: DEFAULT_WEBSITE_TYPOGRAPHY.websiteNameColor
                  })
                }
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                <span>Reset to Default</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* 1. Website Name Font Family */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                <label
                  htmlFor="website-name-font-select"
                  className="block text-xs font-bold text-slate-800"
                >
                  Font Family
                </label>
                <select
                  id="website-name-font-select"
                  value={draftNameFont}
                  onChange={(e) => updateDraftTypography({ websiteNameFontFamily: e.target.value })}
                  className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 rounded-xl bg-white text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-teal-500 cursor-pointer"
                >
                  {FONT_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.value}>
                      {preset.label} ({preset.category})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500">
                  Applies to the website name in the header, footer, and colophon.
                </p>
              </div>

              {/* 2. Website Name Font Size */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="website-name-size-range"
                    className="block text-xs font-bold text-slate-800"
                  >
                    Font Size
                  </label>
                  <span className="text-xs font-mono font-bold text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded">
                    {draftNameSize}px
                  </span>
                </div>
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    aria-label="Decrease website name font size"
                    onClick={() =>
                      updateDraftTypography({ websiteNameSize: Math.max(16, draftNameSize - 1) })
                    }
                    className="w-8 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-sm cursor-pointer"
                  >
                    -
                  </button>
                  <input
                    id="website-name-size-range"
                    type="range"
                    min={16}
                    max={44}
                    step={1}
                    value={Math.min(44, Math.max(16, draftNameSize))}
                    onChange={(e) => updateDraftTypography({ websiteNameSize: Number(e.target.value) })}
                    className="flex-1 accent-teal-600 cursor-pointer"
                  />
                  <button
                    type="button"
                    aria-label="Increase website name font size"
                    onClick={() =>
                      updateDraftTypography({ websiteNameSize: Math.min(44, draftNameSize + 1) })
                    }
                    className="w-8 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-sm cursor-pointer"
                  >
                    +
                  </button>
                </div>
                <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                  <span>16px</span>
                  <span>26px (Default)</span>
                  <span>44px</span>
                </div>
              </div>

              {/* 3. Website Name Font Color */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                <label
                  htmlFor="website-name-color-hex"
                  className="block text-xs font-bold text-slate-800"
                >
                  Font Color
                </label>
                <div className="flex items-center space-x-2.5">
                  <label
                    className="relative w-10 h-10 rounded-xl border border-slate-300 shadow-2xs overflow-hidden cursor-pointer shrink-0 block"
                    title="Pick Website Name Font Color"
                  >
                    <input
                      type="color"
                      aria-label="Website name color picker"
                      value={normalizeHexColor(draftNameColor, '#0f172a')}
                      onChange={(e) => updateDraftTypography({ websiteNameColor: e.target.value })}
                      className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                    />
                    <span
                      className="block w-full h-full"
                      style={{ backgroundColor: draftNameColor }}
                    />
                  </label>
                  <input
                    id="website-name-color-hex"
                    type="text"
                    value={draftNameColor}
                    onChange={(e) => {
                      let val = e.target.value.trim();
                      if (val && !val.startsWith('#') && /^[0-9A-Fa-f]{3,6}$/.test(val)) {
                        val = `#${val}`;
                      }
                      updateDraftTypography({ websiteNameColor: val });
                    }}
                    placeholder="#0f172a"
                    className="flex-1 px-3 py-2 text-xs font-mono font-bold uppercase border border-slate-300 rounded-xl bg-white focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  Color applied to the website name on light backgrounds.
                </p>
              </div>
            </div>

            {/* Live Preview + Save Row */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-teal-800 flex items-center space-x-1">
                  <Eye className="w-3 h-3" />
                  <span>Live Website Name Preview (Before Saving)</span>
                </span>
                <div
                  className="relative bg-white border border-slate-200 rounded-xl px-4 py-2.5 overflow-hidden"
                  style={{ backgroundColor: draftSettings.colors.headerBg }}
                >
                  {(() => {
                    const hdrBg = normalizeHeaderBackgroundSettings(draftSettings.appearance?.headerBackground);
                    if (hdrBg.mode !== 'image' || !isSafeHeaderBackgroundUrl(hdrBg.imageUrl)) return null;
                    const overlay = resolveHeaderBackgroundOverlayRgba(
                      hdrBg,
                      draftSettings.colors.headerText,
                      draftSettings.colors.headerBg
                    );
                    return (
                      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
                        <div
                          className="absolute inset-0"
                          style={{
                            backgroundImage: `url("${hdrBg.imageUrl}")`,
                            backgroundSize: hdrBg.size,
                            backgroundPosition: hdrBg.position,
                            backgroundRepeat: 'no-repeat'
                          }}
                        />
                        {hdrBg.overlayEnabled && overlay !== 'transparent' && (
                          <div className="absolute inset-0" style={{ backgroundColor: overlay }} />
                        )}
                      </div>
                    );
                  })()}
                  <div
                    className="relative z-10 font-extrabold tracking-tight leading-tight truncate"
                    style={{
                      fontFamily: draftNameFont,
                      fontSize: `clamp(${Math.min(18, draftNameSize)}px, 4.5vw, ${draftNameSize}px)`,
                      color: draftNameColor
                    }}
                  >
                    {draftSettings.branding?.platformTitle || 'ISEZERANO ONLINE'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handlePublish}
                disabled={isPublishing}
                className="inline-flex items-center justify-center space-x-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-teal-700 hover:bg-teal-600 text-white shadow-sm transition-colors cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Save className="w-4 h-4" />
                <span>{isPublishing ? 'Saving...' : 'Save Website Name Settings'}</span>
              </button>
            </div>
          </div>



          {/* Category Label, Fonts & Colors Gateway Card */}
          <div className="bg-gradient-to-r from-teal-50 via-slate-50 to-emerald-50 p-5 rounded-2xl border border-teal-200 space-y-3 shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-teal-100">
              <div className="flex items-center space-x-2">
                <Sparkles className="w-4 h-4 text-teal-700" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-teal-950">
                  Category Navigation Label, Typography &amp; Colors
                </h4>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold self-start sm:self-auto bg-teal-100 text-teal-900 border border-teal-200">
                Primary Label: {resolveAllNewsLabel(draftSettings.branding)}
              </span>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Customize the editable primary category label, adjust category font sizes and weights, set consistent or per-category colors, and preview before saving.
            </p>

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500 font-medium">
                Mode: {draftSettings.categoryNav?.mode === 'individual' ? 'Individual Category Styling' : 'Consistent All-Categories Style'}
              </span>

              <button
                type="button"
                onClick={() => setActiveTab('categories')}
                className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold shadow-2xs transition-all cursor-pointer self-start sm:self-auto"
              >
                <span>Customize Categories &amp; Fonts</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Administrator Homepage Text & Content Controls */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4 shadow-2xs">
            <div className="border-b border-slate-100 pb-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center space-x-1.5">
                <FileText className="w-4 h-4 text-teal-700" />
                <span>Homepage Custom Notice Banner (Admin Controlled)</span>
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Optionally display an editorial headline and note above the homepage news feed. Leave fields empty to show only live published articles.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Custom Welcome Headline (Optional)
                </label>
                <input
                  type="text"
                  value={draftSettings.branding?.homepageWelcomeHeadline || ''}
                  onChange={(e) => updateDraftBranding({ homepageWelcomeHeadline: e.target.value })}
                  placeholder="e.g. Special Editorial Edition (Leave empty to omit)"
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Custom Administrator Note / Message (Optional)
                </label>
                <input
                  type="text"
                  value={draftSettings.branding?.homepageCustomNote || ''}
                  onChange={(e) => updateDraftBranding({ homepageCustomNote: e.target.value })}
                  placeholder="e.g. Live coverage updates from our editorial desk"
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>
          </div>

          {/* Footer Copy */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Footer Tagline &amp; Mission Narrative
              </label>
              <textarea
                rows={3}
                value={draftSettings.branding?.footerTagline || ''}
                onChange={(e) => updateDraftBranding({ footerTagline: e.target.value })}
                placeholder="Brief editorial mission statement shown in the portal footer"
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500 leading-relaxed"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Footer Copyright Statement
              </label>
              <input
                type="text"
                value={draftSettings.branding?.footerCopyright || ''}
                onChange={(e) => updateDraftBranding({ footerCopyright: e.target.value })}
                placeholder="© 2026 ISEZERANO ONLINE. All rights reserved."
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500 font-mono text-[11px]"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CATEGORY LABEL, TYPOGRAPHY & COLOR MANAGER */}
      {activeTab === 'categories' && (
        <CategoryAppearanceManager />
      )}

      {/* TAB 3: WEBSITE LOGO MANAGER */}
      {activeTab === 'logo' && (
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-8">
          
          {/* Logo Section Title */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Official Website Logo Management</h3>
              <p className="text-xs text-slate-500">
                Upload your news portal logo. The logo applies consistently across the header, footer, and admin gateway.
              </p>
            </div>

            {draftSettings.logo.isCustomLogo && (
              <button
                type="button"
                onClick={() => setConfirmResetLogo(true)}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                <span>Restore Original Default Logo</span>
              </button>
            )}
          </div>

          {/* Current Logo Preview Card */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center bg-slate-50 p-6 rounded-2xl border border-slate-200">
            <div className="md:col-span-5 flex flex-col items-center justify-center p-6 bg-white rounded-xl border border-slate-200 shadow-2xs text-center space-y-3">
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Current Active Logo
              </div>
              
              <div 
                className={`overflow-hidden bg-white border border-slate-200 shadow-md flex items-center justify-center ${draftSettings.logo.borderRadius}`}
                style={{
                  height: `${draftSettings.logo.displayHeight}px`,
                  width: `${draftSettings.logo.displayHeight}px`
                }}
              >
                {draftSettings.logo.logoUrl ? (
                  <img 
                    src={draftSettings.logo.logoUrl} 
                    alt={draftSettings.logo.altText || 'Website Logo'} 
                    className={`w-full h-full object-${draftSettings.logo.displayFit}`}
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-slate-400">
                    <ImageIcon className="w-5 h-5 opacity-60" />
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold ${
                  draftSettings.logo.logoUrl 
                    ? 'bg-teal-100 text-teal-800 border border-teal-200' 
                    : 'bg-slate-100 text-slate-700 border border-slate-200'
                }`}>
                  {draftSettings.logo.logoUrl ? 'Uploaded Logo Active' : 'No Logo Uploaded'}
                </span>
                <p className="text-[11px] text-slate-400 font-mono truncate max-w-xs">
                  {draftSettings.logo.logoUrl ? `${draftSettings.logo.logoUrl.slice(0, 48)}...` : 'Upload a PNG, JPG, WebP, or SVG logo'}
                </p>
              </div>
            </div>

            {/* Upload & Replacement Controls */}
            <div className="md:col-span-7 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <h4 className="text-sm font-bold text-slate-800">Choose Logo Source</h4>
                <div className="flex items-center space-x-1 p-0.5 bg-slate-200/70 rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => setActiveUploadMethod('upload')}
                    className={`px-3 py-1 rounded-md font-semibold transition-all cursor-pointer ${
                      activeUploadMethod === 'upload'
                        ? 'bg-white text-teal-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Upload from Device
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveUploadMethod('url')}
                    className={`px-3 py-1 rounded-md font-semibold transition-all cursor-pointer ${
                      activeUploadMethod === 'url'
                        ? 'bg-white text-teal-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Public Image URL
                  </button>
                </div>
              </div>

              {/* METHOD 1: UPLOAD FROM DEVICE */}
              {activeUploadMethod === 'upload' && (
                <div className="space-y-4">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Choose an image from your device. Supported formats: PNG (with transparency), JPEG, WebP, or SVG (max 5 MB). The logo is saved permanently to Firebase and updates across the entire website.
                  </p>

                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handleLogoFileChange}
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    className="hidden" 
                  />

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isUploading}
                      className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold transition-all shadow-sm cursor-pointer disabled:opacity-50"
                    >
                      {isUploading ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Uploading & Processing Logo...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-4 h-4" />
                          <span>Choose Image from Device</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveUploadMethod('url')}
                      className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                      <span>Switch to Public Image URL</span>
                    </button>
                  </div>

                  {/* Upload Progress Bar & Live Status */}
                  {uploadProgress && (
                    <div className={`p-4 rounded-xl border space-y-2.5 transition-all ${
                      uploadProgress.stage === 'error'
                        ? 'bg-rose-50 border-rose-300 text-rose-800'
                        : uploadProgress.stage === 'complete'
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-teal-50 border-teal-200 text-teal-900'
                    }`}>
                      <div className="flex items-center justify-between text-xs font-bold">
                        <div className="flex items-center space-x-2">
                          {uploadProgress.stage === 'error' ? (
                            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                          ) : uploadProgress.stage === 'complete' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <RefreshCw className="w-4 h-4 text-teal-600 animate-spin shrink-0" />
                          )}
                          <span>
                            {uploadProgress.stage === 'validating' && '1. Validating Logo Format'}
                            {uploadProgress.stage === 'uploading' && `2. Cloud Upload (${uploadProgress.percent}%)`}
                            {uploadProgress.stage === 'saving_database' && '3. Saving to Cloud Firestore Database'}
                            {uploadProgress.stage === 'complete' && 'Logo Published Successfully'}
                            {uploadProgress.stage === 'error' && 'Upload Failed'}
                          </span>
                        </div>
                        <span className="font-mono text-[11px]">{uploadProgress.percent}%</span>
                      </div>

                      {/* Progress Bar Track */}
                      <div className="w-full bg-slate-200/80 rounded-full h-2 overflow-hidden">
                        <div 
                          className={`h-2 rounded-full transition-all duration-300 ${
                            uploadProgress.stage === 'error'
                              ? 'bg-rose-500'
                              : uploadProgress.stage === 'complete'
                              ? 'bg-emerald-600'
                              : 'bg-teal-600'
                          }`}
                          style={{ width: `${Math.max(5, uploadProgress.percent)}%` }}
                        />
                      </div>

                      <p className="text-xs leading-relaxed">
                        {uploadProgress.message}
                      </p>

                      {uploadProgress.stage === 'error' && (
                        <div className="pt-2 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-500 cursor-pointer shadow-xs"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Retry Logo Upload</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveUploadMethod('url')}
                            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border border-rose-300 bg-white text-rose-800 text-xs font-semibold hover:bg-rose-100 cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Use Public Image URL Instead</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {uploadNote && !uploadProgress && (
                    <div className="p-3 bg-teal-50 border border-teal-200 rounded-xl text-xs text-teal-800 flex items-start space-x-2">
                      <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold">Logo Status: </span>
                        <span>{uploadNote}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* METHOD 2: USE PUBLIC IMAGE URL (SEPARATE VALIDATED OPTION) */}
              {activeUploadMethod === 'url' && (
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h5 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                        Use Public Image URL (Direct Web Address)
                      </h5>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Link any publicly hosted image URL (HTTPS) for your news portal logo.
                      </p>
                    </div>
                    <span className="text-[10px] bg-teal-100 text-teal-800 font-bold px-2 py-0.5 rounded-md border border-teal-200">
                      Validated Link Option
                    </span>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Direct Image URL (PNG, JPG, WebP, SVG):
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input 
                        type="url" 
                        value={customUrlInput}
                        onChange={(e) => {
                          setCustomUrlInput(e.target.value);
                          if (urlTestStatus.status !== 'idle') {
                            setUrlTestStatus({ status: 'idle' });
                          }
                        }}
                        placeholder="https://example.com/images/portal-logo.png"
                        className="flex-1 px-3.5 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-teal-500 bg-white"
                      />
                      <button
                        type="button"
                        onClick={handleTestCustomUrl}
                        disabled={isTestingUrl || !customUrlInput.trim()}
                        className="inline-flex items-center justify-center space-x-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        {isTestingUrl ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            <span>Testing...</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            <span>Test Image</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* URL Test Feedback & Preview */}
                  {urlTestStatus.status !== 'idle' && (
                    <div className={`p-3 rounded-xl border text-xs flex items-start space-x-2.5 ${
                      urlTestStatus.status === 'valid'
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : urlTestStatus.status === 'invalid'
                        ? 'bg-rose-50 border-rose-300 text-rose-800'
                        : 'bg-sky-50 border-sky-300 text-sky-800'
                    }`}>
                      {urlTestStatus.status === 'valid' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : urlTestStatus.status === 'invalid' ? (
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      ) : (
                        <RefreshCw className="w-4 h-4 text-sky-600 animate-spin shrink-0 mt-0.5" />
                      )}

                      <div className="flex-1">
                        <p className="font-semibold">{urlTestStatus.message}</p>
                        {urlTestStatus.status === 'valid' && urlTestStatus.previewUrl && (
                          <div className="mt-2 flex items-center space-x-3">
                            <div className="w-12 h-12 bg-white rounded-lg border border-slate-200 p-1 flex items-center justify-center overflow-hidden">
                              <img 
                                src={urlTestStatus.previewUrl} 
                                alt="Tested Logo" 
                                className="w-full h-full object-contain"
                              />
                            </div>
                            <span className="text-[11px] text-emerald-700">Preview renders clearly</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Apply Actions */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => handleApplyCustomUrl(true)}
                      disabled={!customUrlInput.trim() || isPublishing}
                      className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold transition-all shadow-xs cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Apply & Publish Live Immediately</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleApplyCustomUrl(false)}
                      disabled={!customUrlInput.trim()}
                      className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                    >
                      <span>Apply to Draft Only</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Logo Geometry & Fitting Controls */}
          <div className="space-y-4 pt-4 border-t border-slate-100">
            <h4 className="text-sm font-bold text-slate-800">Logo Sizing & Display Alignment</h4>
            
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              {/* Height Slider */}
              <div className="space-y-1.5 p-4 rounded-xl border border-slate-200 bg-slate-50/50">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Display Height</span>
                  <span className="font-mono text-teal-800 font-bold">{draftSettings.logo.displayHeight}px</span>
                </div>
                <input 
                  type="range"
                  min="28"
                  max="80"
                  step="2"
                  value={draftSettings.logo.displayHeight}
                  onChange={(e) => updateDraftLogo({ displayHeight: Number(e.target.value) })}
                  className="w-full accent-teal-600 cursor-pointer"
                />
                <span className="text-[10px] text-slate-400">Scale from 28px (compact) to 80px (prominent)</span>
              </div>

              {/* Fit Option */}
              <div className="space-y-1.5 p-4 rounded-xl border border-slate-200 bg-slate-50/50">
                <label className="block text-xs font-semibold text-slate-700">
                  Aspect Ratio Fit
                </label>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => updateDraftLogo({ displayFit: 'cover' })}
                    className={`py-1.5 px-3 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                      draftSettings.logo.displayFit === 'cover'
                        ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Cover (Fill)
                  </button>
                  <button
                    type="button"
                    onClick={() => updateDraftLogo({ displayFit: 'contain' })}
                    className={`py-1.5 px-3 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                      draftSettings.logo.displayFit === 'contain'
                        ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Contain (Full)
                  </button>
                </div>
                <span className="text-[10px] text-slate-400">Preserves original logo proportions</span>
              </div>

              {/* Border Rounding */}
              <div className="space-y-1.5 p-4 rounded-xl border border-slate-200 bg-slate-50/50">
                <label className="block text-xs font-semibold text-slate-700">
                  Corner Styling
                </label>
                <select
                  value={draftSettings.logo.borderRadius}
                  onChange={(e) => updateDraftLogo({ borderRadius: e.target.value as any })}
                  className="w-full px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white cursor-pointer"
                >
                  <option value="rounded-xl">Rounded Square (Default)</option>
                  <option value="rounded-lg">Slightly Rounded</option>
                  <option value="rounded-full">Circular Emblem</option>
                  <option value="rounded-none">Sharp Square</option>
                </select>
                <span className="text-[10px] text-slate-400">Controls container corner radius</span>
              </div>
            </div>
          </div>

          {/* Visibility Checkboxes */}
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <h4 className="text-sm font-bold text-slate-800">Logo Visibility Across Branding Locations</h4>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="flex items-center space-x-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/50 cursor-pointer">
                <input 
                  type="checkbox"
                  checked={draftSettings.logo.showInHeader}
                  onChange={(e) => updateDraftLogo({ showInHeader: e.target.checked })}
                  className="w-4 h-4 text-teal-600 rounded cursor-pointer"
                />
                <span className="text-xs font-semibold text-slate-700">Top Header & Navigation</span>
              </label>

              <label className="flex items-center space-x-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/50 cursor-pointer">
                <input 
                  type="checkbox"
                  checked={draftSettings.logo.showInFooter}
                  onChange={(e) => updateDraftLogo({ showInFooter: e.target.checked })}
                  className="w-4 h-4 text-teal-600 rounded cursor-pointer"
                />
                <span className="text-xs font-semibold text-slate-700">Footer Brand Section</span>
              </label>

              <label className="flex items-center space-x-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/50 cursor-pointer">
                <input 
                  type="checkbox"
                  checked={draftSettings.logo.showInAdminGateway}
                  onChange={(e) => updateDraftLogo({ showInAdminGateway: e.target.checked })}
                  className="w-4 h-4 text-teal-600 rounded cursor-pointer"
                />
                <span className="text-xs font-semibold text-slate-700">Admin Login Gateway</span>
              </label>

              <label className="flex items-center space-x-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/50 cursor-pointer">
                <input 
                  type="checkbox"
                  checked={draftSettings.logo.updateFavicon}
                  onChange={(e) => updateDraftLogo({ updateFavicon: e.target.checked })}
                  className="w-4 h-4 text-teal-600 rounded cursor-pointer"
                />
                <span className="text-xs font-semibold text-slate-700">Sync Browser Favicon</span>
              </label>
            </div>
          </div>

        </div>
      )}

      {/* TAB 2: WEBSITE APPEARANCE & COLORS */}
      {activeTab === 'colors' && (
        <div className="space-y-6">
          <ColorAppearanceManager embedded />
        </div>
      )}

      {/* TAB 3: TYPOGRAPHY & SIZING */}
      {activeTab === 'typography' && (
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-8">
          
          {/* Section Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Typography & Font Sizing Manager</h3>
              <p className="text-xs text-slate-500">
                Guhindura ingano y'inyuguti (Font Size) kuri website yose, amoko y'inyuguti, n'imiterere y'inyandiko kuri mudasobwa no kuri telefoni.
              </p>
            </div>

            <button
              type="button"
              onClick={() => resetSectionToDefault('typography')}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Typography to Default</span>
            </button>
          </div>

          {/* PRIORITY FEATURE: GLOBAL WEBSITE FONT SCALE (INGANO Y'INYUGUTI KURI WEBSITE YOSE) */}
          <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-teal-50/80 via-white to-slate-50 border-2 border-teal-600/40 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-teal-100 pb-3">
              <div>
                <div className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800 text-[11px] font-bold mb-1">
                  <Type className="w-3.5 h-3.5 text-teal-700" />
                  <span>Ingano y'Inyuguti Rusange (Global Font Size)</span>
                </div>
                <h4 className="text-base font-bold text-slate-900">
                  Kongera cyangwa Kugabanya Ingano y'Inyuguti kuri Website Yose
                </h4>
                <p className="text-xs text-slate-600 mt-0.5">
                  Iyi setting ihita igabanya cyangwa yongera ingano y'amagambo yose agaragara ku rubuga (Home, News Articles, Static Pages, Footer) kuri mudasobwa na telefoni.
                </p>
              </div>

              <div className="flex items-center space-x-2 shrink-0">
                <span className="text-xs font-bold text-slate-500">Gipimo kiriho:</span>
                <span className="px-3 py-1 rounded-xl bg-teal-700 text-white font-mono font-extrabold text-sm shadow-xs">
                  {Math.round((draftSettings.typography.fontScale || 1.0) * 100)}%
                </span>
              </div>
            </div>

            {/* Quick Preset Buttons */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
                Hitamo Ingano Byihuse (Quick Presets):
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {[
                  { label: 'Ntoya', scale: 0.88, preset: 'small', desc: '88% (Compact)' },
                  { label: 'Bisanzwe', scale: 1.0, preset: 'normal', desc: '100% (Default)' },
                  { label: 'Nini', scale: 1.12, preset: 'medium', desc: '112% (Medium)' },
                  { label: 'Nini Cyane', scale: 1.25, preset: 'large', desc: '125% (Large)' },
                  { label: 'Ikinyuranye', scale: 1.40, preset: 'extra-large', desc: '140% (XL)' }
                ].map((item) => {
                  const currentScale = draftSettings.typography.fontScale || 1.0;
                  const isCurrent = Math.abs(currentScale - item.scale) < 0.04;
                  return (
                    <button
                      key={item.preset}
                      type="button"
                      onClick={() => updateDraftTypography({ 
                        fontScale: item.scale, 
                        fontSizePreset: item.preset as any 
                      })}
                      className={`p-3 rounded-xl border text-center transition-all cursor-pointer ${
                        isCurrent
                          ? 'bg-teal-700 text-white border-teal-700 shadow-md ring-2 ring-teal-400/40 font-bold'
                          : 'bg-white text-slate-800 border-slate-200 hover:border-teal-400 hover:bg-teal-50/40'
                      }`}
                    >
                      <div className="text-xs font-bold">{item.label}</div>
                      <div className={`text-[10px] ${isCurrent ? 'text-teal-100' : 'text-slate-400'}`}>
                        {item.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive Slider with Increment / Decrement Buttons */}
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Hindura Ingano Buhoro Buhoro (Fine-tune Scale):</span>
                <span className="font-mono text-teal-800 font-bold">
                  {Math.round((draftSettings.typography.fontScale || 1.0) * 100)}% (x{(draftSettings.typography.fontScale || 1.0).toFixed(2)})
                </span>
              </div>

              <div className="flex items-center space-x-3">
                <button
                  type="button"
                  onClick={() => {
                    const current = draftSettings.typography.fontScale || 1.0;
                    const next = Math.max(0.80, Math.round((current - 0.05) * 100) / 100);
                    updateDraftTypography({ fontScale: next });
                  }}
                  className="w-9 h-9 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-sm flex items-center justify-center cursor-pointer shadow-xs active:scale-95"
                  title="Gabanya ingano y'inyuguti (-5%)"
                >
                  -
                </button>

                <div className="flex-1">
                  <input
                    type="range"
                    min="80"
                    max="150"
                    step="5"
                    value={Math.round((draftSettings.typography.fontScale || 1.0) * 100)}
                    onChange={(e) => {
                      const scale = Number(e.target.value) / 100;
                      updateDraftTypography({ fontScale: scale });
                    }}
                    className="w-full accent-teal-600 cursor-pointer h-2 bg-slate-200 rounded-lg"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 px-0.5 mt-1 font-mono">
                    <span>80% (Ntoya)</span>
                    <span>100% (Bisanzwe)</span>
                    <span>120% (Nini)</span>
                    <span>150% (Nini Cyane)</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const current = draftSettings.typography.fontScale || 1.0;
                    const next = Math.min(1.50, Math.round((current + 0.05) * 100) / 100);
                    updateDraftTypography({ fontScale: next });
                  }}
                  className="w-9 h-9 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-sm flex items-center justify-center cursor-pointer shadow-xs active:scale-95"
                  title="Ongera ingano y'inyuguti (+5%)"
                >
                  +
                </button>
              </div>
            </div>

            {/* Live Visual Preview Box */}
            <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-teal-800 flex items-center space-x-1.5">
                <Eye className="w-3.5 h-3.5" />
                <span>Icyitegererezo cy'inyuguti mu buryo bugaragara ako kanya (Live Preview)</span>
              </span>
              <div 
                className="p-3 rounded-lg bg-slate-50 border border-slate-100 space-y-1 transition-all"
                style={{ fontSize: `${15 * (draftSettings.typography.fontScale || 1.0)}px` }}
              >
                <p className="font-bold text-slate-900 leading-snug">
                  ISEZERANO ONLINE — News &amp; Information Portal
                </p>
                <p className="text-slate-600 leading-relaxed text-[0.9em]">
                  Urubuga rw&apos;amakuru agezweho, inkuru zicukumbuye, n&apos;isesengura ryizewe mu Kinyarwanda n&apos;izindi ndimi.
                </p>
              </div>
            </div>
          </div>

          {/* Font Family Selection */}
          <div className="space-y-4">
            <h4 className="text-sm font-bold text-slate-800">Primary Font Family</h4>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {FONT_PRESETS.map((f) => (
                <div
                  key={f.id}
                  onClick={() => updateDraftTypography({ fontFamily: f.value, headingFontFamily: f.value })}
                  className={`p-4 rounded-xl border transition-all cursor-pointer ${
                    draftSettings.typography.fontFamily === f.value
                      ? 'border-teal-600 bg-teal-50/40 shadow-xs ring-1 ring-teal-600'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center space-x-1.5">
                      <span className="text-xs font-bold text-slate-900">{f.label}</span>
                      {f.category && (
                        <span className="text-[10px] text-slate-500 font-mono">({f.category})</span>
                      )}
                    </div>
                    {draftSettings.typography.fontFamily === f.value && (
                      <Check className="w-4 h-4 text-teal-600 shrink-0" />
                    )}
                  </div>
                  <p 
                    className="text-xs text-slate-600 truncate"
                    style={{ fontFamily: f.value }}
                  >
                    {f.sample}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Font Sizing Sliders with Limits */}
          <div className="space-y-4 pt-4 border-t border-slate-100">
            <h4 className="text-sm font-bold text-slate-800">Responsive Font Sizing Controls</h4>
            <p className="text-xs text-slate-500">
              Each size slider includes safe minimum and maximum limits to preserve table layout and phone responsiveness.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <FontSizeSlider
                label="Website Title (Header)"
                value={draftSettings.typography.websiteTitleSize}
                min={16}
                max={30}
                onChange={(val) => updateDraftTypography({ websiteTitleSize: val })}
                onReset={() => resetSingleField('typography', 'websiteTitleSize')}
              />

              <FontSizeSlider
                label="Website Subtitle"
                value={draftSettings.typography.websiteSubtitleSize}
                min={10}
                max={16}
                onChange={(val) => updateDraftTypography({ websiteSubtitleSize: val })}
                onReset={() => resetSingleField('typography', 'websiteSubtitleSize')}
              />

              <FontSizeSlider
                label="Top Navigation Menu"
                value={draftSettings.typography.navMenuSize}
                min={12}
                max={18}
                onChange={(val) => updateDraftTypography({ navMenuSize: val })}
                onReset={() => resetSingleField('typography', 'navMenuSize')}
              />

              <FontSizeSlider
                label="Page Main Title (H1)"
                value={draftSettings.typography.h1Size}
                min={24}
                max={44}
                onChange={(val) => updateDraftTypography({ h1Size: val })}
                onReset={() => resetSingleField('typography', 'h1Size')}
              />

              <FontSizeSlider
                label="Section Headings (H2)"
                value={draftSettings.typography.h2Size}
                min={18}
                max={32}
                onChange={(val) => updateDraftTypography({ h2Size: val })}
                onReset={() => resetSingleField('typography', 'h2Size')}
              />

              <FontSizeSlider
                label="Paragraphs & Table Body"
                value={draftSettings.typography.bodySize}
                min={13}
                max={18}
                onChange={(val) => updateDraftTypography({ bodySize: val })}
                onReset={() => resetSingleField('typography', 'bodySize')}
              />

              <FontSizeSlider
                label="Buttons & Form Controls"
                value={draftSettings.typography.buttonSize}
                min={12}
                max={17}
                onChange={(val) => updateDraftTypography({ buttonSize: val })}
                onReset={() => resetSingleField('typography', 'buttonSize')}
              />

              <FontSizeSlider
                label="Footer Text"
                value={draftSettings.typography.footerSize}
                min={11}
                max={15}
                onChange={(val) => updateDraftTypography({ footerSize: val })}
                onReset={() => resetSingleField('typography', 'footerSize')}
              />
            </div>
          </div>

          {/* Font Weights and Line Height */}
          <div className="space-y-4 pt-4 border-t border-slate-100">
            <h4 className="text-sm font-bold text-slate-800">Font Weight & Line Spacing</h4>
            
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                <label className="block text-xs font-semibold text-slate-700">Heading Weight</label>
                <select
                  value={draftSettings.typography.headingWeight}
                  onChange={(e) => updateDraftTypography({ headingWeight: e.target.value as any })}
                  className="w-full px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white cursor-pointer"
                >
                  <option value="normal">Normal (400)</option>
                  <option value="medium">Medium (500)</option>
                  <option value="semibold">Semi-Bold (600)</option>
                  <option value="bold">Bold (700 - Default)</option>
                </select>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                <label className="block text-xs font-semibold text-slate-700">Body Weight</label>
                <select
                  value={draftSettings.typography.bodyWeight}
                  onChange={(e) => updateDraftTypography({ bodyWeight: e.target.value as any })}
                  className="w-full px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white cursor-pointer"
                >
                  <option value="normal">Normal (400 - Default)</option>
                  <option value="medium">Medium (500)</option>
                </select>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                <label className="block text-xs font-semibold text-slate-700">Line Spacing</label>
                <select
                  value={draftSettings.typography.lineHeight}
                  onChange={(e) => updateDraftTypography({ lineHeight: e.target.value as any })}
                  className="w-full px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white cursor-pointer"
                >
                  <option value="tight">Tight (1.25)</option>
                  <option value="normal">Normal (1.5 - Default)</option>
                  <option value="relaxed">Relaxed (1.75)</option>
                </select>
              </div>
            </div>
          </div>

        </div>
      )}

      {/* TAB 7: NAVIGATION MENUS MANAGER */}
      {activeTab === 'menus' && (
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center space-x-2">
                <MenuIcon className="w-4 h-4 text-teal-700" />
                <span className="text-xs font-bold text-teal-800 uppercase tracking-wider">
                  Navigation Menu Builder • Ibikubiye muri Menu
                </span>
              </div>
              <h3 className="text-lg font-bold text-slate-900 mt-1">
                Guhindura no Kongeramo Imiyoboro ya Menu (Header & Footer Links)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 max-w-2xl">
                Cunga imiyoboro yose igaragara hejuru muri Header no hasi muri Footer. Ushobora kongeraho amashami mashya, guhindura amazina, kwimura ibice hejuru cyangwa hasi, no guhisha amashami udashaka.
              </p>
            </div>

            <div className="flex items-center space-x-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setNewNavLabel('');
                  setNewNavPath('home');
                  setNewNavIcon('BookOpen');
                  setNewNavBadge('');
                  setNewNavBadgeColor('teal');
                  setNewNavLocation('both');
                  setNewNavExternal(false);
                  setIsAddingNavMenu(true);
                }}
                className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-teal-700 hover:bg-teal-600 text-white transition-all shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Ongeramo Umuyoboro Mushya (Add Menu Item)</span>
              </button>

              <button
                type="button"
                onClick={resetNavigationMenusToDefault}
                className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                <span className="hidden sm:inline">Subiza Ku Bisanzwe</span>
              </button>
            </div>
          </div>

          {/* Modal / Panel: Add Navigation Menu Item */}
          {isAddingNavMenu && (
            <div className="p-5 sm:p-6 rounded-2xl bg-teal-50/70 border-2 border-teal-300 space-y-4 animate-in fade-in">
              <div className="flex items-center justify-between border-b border-teal-200 pb-3">
                <div className="flex items-center space-x-2">
                  <Plus className="w-4 h-4 text-teal-800" />
                  <h4 className="text-sm font-bold text-teal-950">Ongeramo Umuyoboro Mushya muri Menu</h4>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddingNavMenu(false)}
                  className="p-1 rounded-lg hover:bg-teal-100 text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-800 mb-1">Izina ry'Umuyoboro (Menu Label)</label>
                  <input
                    type="text"
                    value={newNavLabel}
                    onChange={(e) => setNewNavLabel(e.target.value)}
                    placeholder="urugero: All News cyangwa Business"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-medium"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">Ipaji cyangwa URL (Target Link)</label>
                  <input
                    type="text"
                    value={newNavPath}
                    onChange={(e) => setNewNavPath(e.target.value)}
                    placeholder="home, blog, about, contact, privacy, terms..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">Aho Bizagaragara (Location)</label>
                  <select
                    value={newNavLocation}
                    onChange={(e) => setNewNavLocation(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white cursor-pointer"
                  >
                    <option value="both">Header na Footer (Both)</option>
                    <option value="header">Hejuru muri Header gusa</option>
                    <option value="footer">Hasi muri Footer gusa</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">Ikimenyetso cy'Inyuma (Icon)</label>
                  <select
                    value={newNavIcon}
                    onChange={(e) => setNewNavIcon(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white cursor-pointer"
                  >
                    <option value="FileText">FileText (Inkuru)</option>
                    <option value="BookOpen">BookOpen (Igitabo)</option>
                    <option value="ShieldCheck">ShieldCheck (Umutekano / Admin)</option>
                    <option value="Award">Award (Igihembo)</option>
                    <option value="User">User (Umwirondoro)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">Akarango k'Ibara (Badge / Tag)</label>
                  <input
                    type="text"
                    value={newNavBadge}
                    onChange={(e) => setNewNavBadge(e.target.value)}
                    placeholder="urugero: LIVE, NEW, BREAKING..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">Ibara ry'Akarango (Badge Color)</label>
                  <select
                    value={newNavBadgeColor}
                    onChange={(e) => setNewNavBadgeColor(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white cursor-pointer"
                  >
                    <option value="teal">Teal (Icyatsi kibisi)</option>
                    <option value="amber">Amber (Icyatsi cy'umuhondo)</option>
                    <option value="blue">Sky Blue (Ubururu)</option>
                    <option value="rose">Rose (Umutuku w'iroza)</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsAddingNavMenu(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Reka (Cancel)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!newNavLabel.trim() || !newNavPath.trim()) {
                      showStatus('error', "Shyiramo izina n'ipaji by'umuyoboro.");
                      return;
                    }
                    addNavigationMenuItem({
                      label: newNavLabel.trim(),
                      path: newNavPath.trim(),
                      location: newNavLocation,
                      icon: newNavIcon,
                      badge: newNavBadge.trim() || undefined,
                      badgeColor: newNavBadgeColor,
                      enabled: true,
                      isExternal: newNavPath.startsWith('http://') || newNavPath.startsWith('https://')
                    });
                    setIsAddingNavMenu(false);
                    showStatus('success', `Umuyoboro "${newNavLabel}" wongerewe muri menu.`);
                  }}
                  className="px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold shadow-sm cursor-pointer"
                >
                  Ongeramo Umuyoboro
                </button>
              </div>
            </div>
          )}

          {/* Navigation Items List */}
          <div className="space-y-3">
            {(() => {
              const currentMenus = [...(draftSettings.navigationMenus || DEFAULT_NAVIGATION_MENUS)];
              currentMenus.sort((a, b) => a.order - b.order);

              return currentMenus.map((item, idx) => {
                const isFirst = idx === 0;
                const isLast = idx === currentMenus.length - 1;

                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-4 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      item.enabled
                        ? 'border-slate-200 bg-white shadow-2xs'
                        : 'border-slate-200 bg-slate-50 opacity-70'
                    }`}
                  >
                    <div className="flex items-center space-x-3">
                      <div className="w-8 h-8 rounded-xl font-mono text-xs font-black flex items-center justify-center bg-teal-50 text-teal-800 border border-teal-200 shrink-0">
                        #{idx + 1}
                      </div>

                      <div className="space-y-0.5">
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-sm text-slate-900">{item.label}</span>
                          {item.badge && (
                            <span className="px-2 py-0.2 rounded-full text-[10px] font-extrabold bg-teal-50 text-teal-800 border border-teal-200">
                              {item.badge}
                            </span>
                          )}
                          <span className="px-2 py-0.2 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                            {item.location}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 font-mono">
                          Target: {item.path}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 self-end sm:self-center shrink-0">
                      <button
                        type="button"
                        onClick={() => reorderNavigationMenuItem(item.id, 'up')}
                        disabled={isFirst}
                        className={`p-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                          isFirst ? 'text-slate-300 border-slate-200 bg-slate-50' : 'text-slate-700 border-slate-300 hover:bg-teal-50'
                        }`}
                        title="Move Up"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => reorderNavigationMenuItem(item.id, 'down')}
                        disabled={isLast}
                        className={`p-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                          isLast ? 'text-slate-300 border-slate-200 bg-slate-50' : 'text-slate-700 border-slate-300 hover:bg-teal-50'
                        }`}
                        title="Move Down"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleNavigationMenuItem(item.id)}
                        className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          item.enabled
                            ? 'bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100'
                            : 'bg-teal-700 text-white hover:bg-teal-600'
                        }`}
                      >
                        {item.enabled ? 'Hisha' : 'Garagaza'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Urashaka gusiba umuyoboro "${item.label}"?`)) {
                            deleteNavigationMenuItem(item.id);
                            showStatus('success', `Umuyoboro "${item.label}" wasibwe.`);
                          }
                        }}
                        className="p-2 rounded-xl text-xs font-bold border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Delete Menu Link"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        </div>
      )}

      {/* TAB 9: VERSION HISTORY & RESTORE (1-CLICK UNDO & ROLLBACK) */}
      {activeTab === 'history' && (
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center space-x-2">
                <History className="w-4 h-4 text-amber-600" />
                <span className="text-xs font-bold text-amber-800 uppercase tracking-wider">
                  Version Control &amp; Restore Manager
                </span>
              </div>
              <h3 className="text-lg font-bold text-slate-900 mt-1">
                Amateka y'Ibyahinduwe no Gusubiza Inyuma (Undo &amp; Restore)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 max-w-2xl">
                Buri gihe utangaje impinduka (Publish), ikoranabuhanga rya Firebase ribika ifoto y'amabara, inyuguti, ibice by'urubuga, na menu byariho. Ushobora gusubiza inyuma (Restore) igihe icyo ari cyo cyose ku kanda rimwe gusa.
              </p>
            </div>

            {isDraftDirty && (
              <button
                type="button"
                onClick={() => {
                  undoDraftChanges();
                  showStatus('success', 'Impinduka zose zo muri Draft zahanaguwe! Yasubiye ku byari bisanzwe.');
                }}
                className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-all shadow-xs cursor-pointer shrink-0"
              >
                <Undo2 className="w-4 h-4" />
                <span>Undo Unsaved Draft Changes</span>
              </button>
            )}
          </div>

          {/* Versions List */}
          <div className="space-y-3">
            {(!versionHistory || versionHistory.length === 0) ? (
              <div className="p-8 text-center rounded-2xl border border-dashed border-slate-300 space-y-2">
                <History className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-xs font-bold text-slate-700">Nta mateka y'impinduka arashyirwamo (No versions recorded yet)</p>
                <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                  Iyo uhinduye ikintu ukanda "Publish Draft Changes", version ya mbere ihita ibikwa hano ku buryo bworoshye.
                </p>
              </div>
            ) : (
              versionHistory.map((ver, idx) => {
                const dateObj = new Date(ver.timestamp);
                const formattedDate = dateObj.toLocaleString('en-GB', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit'
                });

                return (
                  <div
                    key={ver.id}
                    className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-white hover:shadow-xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-200">
                          Snapshot #{versionHistory.length - idx}
                        </span>
                        <span className="text-xs font-bold text-slate-900">{formattedDate}</span>
                        <span className="text-[11px] text-slate-500 font-mono">by {ver.publishedBy}</span>
                      </div>
                      <p className="text-xs text-slate-700 font-medium">
                        {ver.note || 'Impinduka zemejwe n\'umuyobozi w\'urubuga (twizerefelix90@gmail.com)'}
                      </p>
                      <div className="flex items-center space-x-4 pt-1 text-[11px] text-slate-500">
                        <span>Palette: <span className="font-semibold text-slate-700">{ver.snapshot.colors.primaryButtonBg}</span></span>
                        <span>•</span>
                        <span>Title: <span className="font-semibold text-slate-700">{ver.snapshot.branding.platformTitle}</span></span>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          if (confirm(`Urashaka koko gusubiza inyuma website ku ifoto yo ku ya ${formattedDate}?`)) {
                            const res = await restoreVersion(ver);
                            if (res.success) {
                              showStatus('success', `🎉 Website yasubijwe ku buryo bwo ku ya ${formattedDate}!`);
                            } else {
                              showStatus('error', res.error || 'Failed to restore version.');
                            }
                          }
                        }}
                        className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-xs transition-all cursor-pointer inline-flex items-center space-x-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Subiza Iyi Version (Restore)</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 7: LIVE PREVIEW (Desktop & Mobile Simulation) */}
      {activeTab === 'preview' && (
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
          
          {/* Preview Viewport Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Live Website Preview</h3>
              <p className="text-xs text-slate-500">
                Inspect how your custom colors, typography, and logo look before publishing live to the public website.
              </p>
            </div>

            <div className="flex items-center space-x-2 bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0">
              <button
                type="button"
                onClick={() => setPreviewDevice('desktop')}
                className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  previewDevice === 'desktop'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Desktop</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice('mobile')}
                className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  previewDevice === 'mobile'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Mobile Phone</span>
              </button>
            </div>
          </div>

          {/* Interactive Mock Viewport */}
          <div className="flex justify-center p-4 bg-slate-100 rounded-2xl border border-slate-200 overflow-hidden">
            <div 
              className={`transition-all duration-300 rounded-2xl overflow-hidden shadow-xl border border-slate-300 ${
                previewDevice === 'mobile' 
                  ? 'max-w-sm w-full ring-8 ring-slate-800' 
                  : 'w-full'
              }`}
              style={{
                backgroundColor: draftSettings.colors.bodyBg,
                color: draftSettings.colors.bodyText,
                fontFamily: draftSettings.typography.fontFamily
              }}
            >
              
              {/* Preview Header */}
              <div 
                className="relative px-4 py-3 border-b"
                style={{
                  backgroundColor: draftSettings.colors.headerBg,
                  borderColor: draftSettings.colors.headerBorder,
                  color: draftSettings.colors.headerText
                }}
              >
                {(() => {
                  const hdrBg = normalizeHeaderBackgroundSettings(draftSettings.appearance?.headerBackground);
                  if (hdrBg.mode !== 'image' || !isSafeHeaderBackgroundUrl(hdrBg.imageUrl)) return null;
                  const overlay = resolveHeaderBackgroundOverlayRgba(
                    hdrBg,
                    draftSettings.colors.headerText,
                    draftSettings.colors.headerBg
                  );
                  return (
                    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
                      <div
                        className="absolute inset-0"
                        style={{
                          backgroundImage: `url("${hdrBg.imageUrl}")`,
                          backgroundSize: hdrBg.size,
                          backgroundPosition: hdrBg.position,
                          backgroundRepeat: 'no-repeat'
                        }}
                      />
                      {hdrBg.overlayEnabled && overlay !== 'transparent' && (
                        <div className="absolute inset-0" style={{ backgroundColor: overlay }} />
                      )}
                    </div>
                  );
                })()}
                <div className="relative z-10 flex items-center justify-between">
                <div className="flex items-center space-x-2.5 min-w-0">
                  {draftSettings.logo.showInHeader && draftSettings.logo.logoUrl && (
                    <div 
                      className={`overflow-hidden shrink-0 bg-white border border-slate-200 ${draftSettings.logo.borderRadius}`}
                      style={{
                        height: `${Math.min(draftSettings.logo.displayHeight, 44)}px`,
                        width: `${Math.min(draftSettings.logo.displayHeight, 44)}px`
                      }}
                    >
                      <img 
                        src={draftSettings.logo.logoUrl} 
                        alt="Logo Preview" 
                        className={`w-full h-full object-${draftSettings.logo.displayFit}`}
                      />
                    </div>
                  )}
                  <div className="min-w-0">
                    {draftSettings.branding?.showWebsiteName !== false && (
                      <>
                        <h5
                          className="font-extrabold leading-tight truncate"
                          style={{
                            fontFamily: draftNameFont,
                            fontSize:
                              previewDevice === 'mobile'
                                ? `${Math.min(20, draftNameSize)}px`
                                : `${draftNameSize}px`,
                            color: draftNameColor
                          }}
                        >
                          {draftSettings.branding?.platformTitle || 'ISEZERANO ONLINE'}
                        </h5>
                        {draftSettings.branding?.platformSubtitle && (
                          <span 
                            className="text-slate-500 block truncate"
                            style={{ fontSize: `${draftSettings.typography.websiteSubtitleSize}px` }}
                          >
                            {draftSettings.branding.platformSubtitle}
                          </span>
                        )}
                      </>
                    )}
                    {draftSettings.branding?.showWebsiteDescription !== false && draftSettings.branding?.websiteDescription?.trim() && (
                      <span className="text-[11px] text-slate-500 block truncate">
                        {draftSettings.branding.websiteDescription}
                      </span>
                    )}
                  </div>
                </div>

                <div className="hidden sm:flex items-center space-x-3 text-xs font-semibold">
                  <span style={{ color: draftSettings.colors.navLinkActive }}>Home</span>
                  <span
                    className="px-2 py-0.5 rounded-md border-b-2"
                    style={resolveCategoryNavItemStyle('All Categories', draftSettings.categoryNav, true)}
                  >
                    {resolveAllNewsLabel(draftSettings.branding)}
                  </span>
                  <span className="text-slate-500">About Us</span>
                  <span className="text-slate-500">Contact Us</span>
                </div>
                </div>
              </div>

              {/* Preview Hero / Content Area */}
              <div className="p-5 sm:p-8 space-y-5">
                <div className="space-y-2">
                  <span 
                    className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider inline-block"
                    style={{
                      backgroundColor: draftSettings.colors.accentBadgeBg,
                      color: draftSettings.colors.accentBadgeText
                    }}
                  >
                    Digital News &amp; Editorial Platform
                  </span>
                  
                  <h1 
                    className="font-bold tracking-tight"
                    style={{
                      fontSize: `${draftSettings.typography.h1Size}px`,
                      color: draftSettings.colors.headingPrimary,
                      fontFamily: draftSettings.typography.headingFontFamily
                    }}
                  >
                    Independent Journalism &amp; Community Updates
                  </h1>

                  <p 
                    className="max-w-xl leading-relaxed"
                    style={{ 
                      fontSize: `${draftSettings.typography.bodySize}px`,
                      color: draftSettings.colors.bodyText 
                    }}
                  >
                    Breaking news, verified reporting, business analysis, technology coverage, and public announcements on ISEZERANO ONLINE.
                  </p>
                </div>

                {/* Buttons Preview */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    className="px-4 py-2 rounded-xl text-xs font-bold shadow-xs"
                    style={{
                      backgroundColor: draftSettings.colors.primaryButtonBg,
                      color: draftSettings.colors.primaryButtonText,
                      fontSize: `${draftSettings.typography.buttonSize}px`
                    }}
                  >
                    Read Latest News
                  </button>

                  <button
                    type="button"
                    className="px-4 py-2 rounded-xl text-xs font-bold"
                    style={{
                      backgroundColor: draftSettings.colors.secondaryButtonBg,
                      color: draftSettings.colors.secondaryButtonText,
                      fontSize: `${draftSettings.typography.buttonSize}px`
                    }}
                  >
                    Browse Categories
                  </button>
                </div>

                {/* Sample Card */}
                <div 
                  className="p-4 rounded-xl border shadow-2xs space-y-2"
                  style={{
                    backgroundColor: draftSettings.colors.cardBg,
                    borderColor: draftSettings.colors.cardBorder
                  }}
                >
                  <h3 
                    className="font-bold text-sm"
                    style={{ color: draftSettings.colors.headingSecondary }}
                  >
                    Featured Editorial Dispatch
                  </h3>
                  <p 
                    className="text-xs leading-relaxed"
                    style={{ 
                      fontSize: `${draftSettings.typography.bodySize - 1}px`,
                      color: draftSettings.colors.bodyText 
                    }}
                  >
                    Timely reporting in Kinyarwanda, English, and French with clear editorial typography across desktop and mobile.
                  </p>
                  <a 
                    href="#preview" 
                    className="text-xs font-semibold underline inline-block"
                    style={{ color: draftSettings.colors.linkColor }}
                  >
                    Read full story →
                  </a>
                </div>
              </div>

              {/* Preview Footer */}
              <div 
                className="p-5 border-t text-xs space-y-3"
                style={{
                  backgroundColor: draftSettings.colors.footerBg,
                  color: draftSettings.colors.footerBodyText
                }}
              >
                <div className="flex items-center space-x-2">
                  {draftSettings.logo.showInFooter && draftSettings.logo.logoUrl && (
                    <div 
                      className={`overflow-hidden bg-white/10 ${draftSettings.logo.borderRadius}`}
                      style={{
                        height: `${Math.min(draftSettings.logo.displayHeight, 32)}px`,
                        width: `${Math.min(draftSettings.logo.displayHeight, 32)}px`
                      }}
                    >
                      <img 
                        src={draftSettings.logo.logoUrl} 
                        alt="Footer Logo" 
                        className={`w-full h-full object-${draftSettings.logo.displayFit}`}
                      />
                    </div>
                  )}
                  {draftSettings.branding?.showWebsiteName !== false && (
                    <h6 
                      className="font-bold"
                      style={{ 
                        color: draftSettings.colors.footerHeadingText,
                        fontSize: `${draftSettings.typography.footerSize}px`
                      }}
                    >
                      {draftSettings.branding?.platformTitle || 'ISEZERANO ONLINE'} – {draftSettings.branding?.platformSubtitle || 'News & Information Portal'}
                    </h6>
                  )}
                </div>
                {draftSettings.branding?.showWebsiteDescription !== false && (
                  <p 
                    className="leading-relaxed opacity-90"
                    style={{ fontSize: `${draftSettings.typography.footerSize - 1}px` }}
                  >
                    {draftSettings.branding?.websiteDescription || draftSettings.branding?.footerTagline || 'Independent Digital News & Information Portal.'}
                  </p>
                )}
              </div>

            </div>
          </div>

          {/* Bottom Publishing Bar */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-xs text-slate-600">
              Satisfied with the live look? Click <strong>Publish Changes</strong> to deploy to the live website.
            </span>
            <button
              type="button"
              onClick={handlePublish}
              disabled={isPublishing}
              className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors cursor-pointer shrink-0"
            >
              {isPublishing ? 'Publishing...' : 'Publish Design Changes'}
            </button>
          </div>

        </div>
      )}

    </div>
  );
};

// Reusable Font Size Slider Component
const FontSizeSlider: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (val: number) => void;
  onReset: () => void;
}> = ({ label, value, min, max, onChange, onReset }) => {
  return (
    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1.5">
      <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
        <span className="truncate pr-1">{label}</span>
        <div className="flex items-center space-x-1.5 shrink-0">
          <span className="font-mono text-teal-800 font-bold">{value}px</span>
          <button
            type="button"
            onClick={onReset}
            className="text-slate-400 hover:text-slate-600 cursor-pointer"
            title="Reset to default"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>
      <input 
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-teal-600 cursor-pointer"
      />
      <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
        <span>{min}px</span>
        <span>{max}px</span>
      </div>
    </div>
  );
};

// --- Merged from ColorAppearanceManager.tsx ---

interface ColorAppearanceManagerProps {
  embedded?: boolean;
}

interface ColorTokenConfig {
  key: keyof WebsiteColorSettings;
  label: string;
  description: string;
}

interface ColorTokenGroup {
  id: string;
  title: string;
  description: string;
  items: ColorTokenConfig[];
}

const COLOR_TOKEN_GROUPS: ColorTokenGroup[] = [
  {
    id: 'brand',
    title: 'Brand & Accent Identity',
    description: 'Core brand identity colors driving highlights, navigation active states, and badges.',
    items: [
      { key: 'primaryColor', label: 'Primary Color', description: 'Main editorial accent & active indicator' },
      { key: 'secondaryColor', label: 'Secondary Color', description: 'Supporting structural tone & dark elements' },
      { key: 'accentColor', label: 'Accent Color', description: 'Hover states, focus rings & subtle highlights' }
    ]
  },
  {
    id: 'surfaces',
    title: 'Surfaces, Chrome & Borders',
    description: 'Page canvas, content cards, top navigation header, footer, and global dividers.',
    items: [
      { key: 'bodyBg', label: 'Website Background Color', description: 'Outer page canvas behind sections' },
      { key: 'cardBg', label: 'Content / Card Background Color', description: 'Article cards, forms & panels' },
      { key: 'headerBg', label: 'Header Background Color', description: 'Sticky top masthead & navigation bar' },
      { key: 'footerBg', label: 'Footer Background Color', description: 'Bottom site directory & copyright bar' },
      { key: 'borderColor', label: 'Border Color', description: 'Cards, inputs, dividers & table lines' }
    ]
  },
  {
    id: 'typography-actions',
    title: 'Typography, Links & Buttons',
    description: 'Primary copy ink, metadata labels, inline links, and primary call-to-action buttons.',
    items: [
      { key: 'bodyText', label: 'Main Text Color', description: 'Headings, paragraphs & primary labels' },
      { key: 'mutedText', label: 'Secondary Text Color', description: 'Dates, author captions & subtitles' },
      { key: 'linkColor', label: 'Link Color', description: 'Clickable article links & section anchors' },
      { key: 'primaryButtonBg', label: 'Button Background Color', description: 'Primary action & submit buttons' },
      { key: 'primaryButtonText', label: 'Button Text Color', description: 'Foreground label on primary buttons' }
    ]
  },
  {
    id: 'feedback-modals',
    title: 'Notifications, Status & Modals',
    description: 'Includes the Saved & Published state, error/warning alerts, and dialog overlay backdrops.',
    items: [
      { key: 'successBg', label: 'Success Notification Background Color', description: 'Background behind "Saved & Published" & success alerts' },
      { key: 'successText', label: 'Success Notification Text Color', description: 'Text/icon color inside success notifications & badges' },
      { key: 'errorBg', label: 'Error Notification Background Color', description: 'Validation errors & critical alert banners' },
      { key: 'warningBg', label: 'Warning Notification Background Color', description: 'Caution & draft notice banners' },
      { key: 'modalOverlayBg', label: 'Modal / Overlay Background Color', description: 'Backdrop tint behind dialogs & popups' }
    ]
  }
];

interface HexColorControlProps {
  tokenKey: keyof WebsiteColorSettings;
  label: string;
  description: string;
  value: string;
  onChange: (key: keyof WebsiteColorSettings, hex: string) => void;
  onReset: (key: keyof WebsiteColorSettings) => void;
  contrastWarning?: string | null;
}

const HexColorControl: React.FC<HexColorControlProps> = ({
  tokenKey,
  label,
  description,
  value,
  onChange,
  onReset,
  contrastWarning
}) => {
  const [hexDraft, setHexDraft] = useState(value);
  const [invalidHex, setInvalidHex] = useState(false);

  useEffect(() => {
    setHexDraft(value);
    setInvalidHex(false);
  }, [value]);

  const handleTextChange = (raw: string) => {
    setHexDraft(raw);
    const trimmed = raw.trim();
    if (isValidHexColor(trimmed)) {
      setInvalidHex(false);
      onChange(tokenKey, normalizeHexColor(trimmed, value));
    } else {
      setInvalidHex(true);
    }
  };

  const handleBlur = () => {
    if (!isValidHexColor(hexDraft)) {
      setHexDraft(value);
      setInvalidHex(false);
    }
  };

  const pickerValue = normalizeHexColor(value, '#0f766e');

  return (
    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-slate-300 transition-colors space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-bold text-slate-900 leading-snug">{label}</div>
          <p className="text-[11px] text-slate-500 leading-tight mt-0.5">{description}</p>
        </div>
        <button
          type="button"
          onClick={() => onReset(tokenKey)}
          title={`Reset ${label} to default`}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex items-center gap-2 pt-0.5">
        <label className="relative flex items-center shrink-0 cursor-pointer" title={`Pick ${label}`}>
          <input
            type="color"
            aria-label={`${label} picker`}
            value={pickerValue}
            onChange={(e) => {
              const nextHex = normalizeHexColor(e.target.value, value);
              setHexDraft(nextHex);
              setInvalidHex(false);
              onChange(tokenKey, nextHex);
            }}
            className="w-9 h-9 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white"
          />
        </label>

        <input
          type="text"
          aria-label={`${label} HEX`}
          value={hexDraft}
          onChange={(e) => handleTextChange(e.target.value)}
          onBlur={handleBlur}
          maxLength={7}
          placeholder="#0f766e"
          className={`flex-1 min-w-0 px-2.5 py-2 text-xs font-mono font-semibold rounded-lg border bg-white text-slate-900 uppercase tracking-wide ${
            invalidHex
              ? 'border-rose-500 ring-1 ring-rose-300'
              : 'border-slate-300 focus:border-teal-600 focus:outline-none'
          }`}
        />
      </div>

      {invalidHex && (
        <p className="text-[10px] font-semibold text-rose-600">
          Enter a valid 6-digit HEX code (e.g. #0f766e).
        </p>
      )}
      {contrastWarning && !invalidHex && (
        <p className="text-[10px] font-semibold text-amber-700 flex items-center gap-1">
          <AlertTriangle className="w-3 h-3 shrink-0" />
          <span>{contrastWarning}</span>
        </p>
      )}
    </div>
  );
};

export const ColorAppearanceManager: React.FC<ColorAppearanceManagerProps> = ({ embedded = false }) => {
  const { isAdmin } = useAuth();
  const {
    publishedSettings,
    colors,
    appearance,
    effectiveMode,
    branding,
    isDraftDirty,
    isPreviewingDraft,
    isPublishing,
    updateDraftColors,
    updateDraftAppearance,
    updateDraftHeaderBackground,
    resetHeaderBackground,
    applyAppearancePreset,
    setAppearanceMode,
    setPreviewingDraft,
    resetSectionToDefault,
    resetSingleField,
    cancelDraft,
    publishSettings
  } = useWebsiteDesign();

  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [statusFeedback, setStatusFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [bgLocalPreviewUrl, setBgLocalPreviewUrl] = useState<string>('');
  const [isUploadingBgImage, setIsUploadingBgImage] = useState<boolean>(false);
  const [bgUploadProgress, setBgUploadProgress] = useState<number>(0);
  const [bgUploadStage, setBgUploadStage] = useState<string>('');
  const [bgUploadMessage, setBgUploadMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (bgLocalPreviewUrl) {
        try {
          URL.revokeObjectURL(bgLocalPreviewUrl);
        } catch {
          // ignore
        }
      }
    };
  }, [bgLocalPreviewUrl]);

  const publishedHeaderBgUrl = normalizeHeaderBackgroundSettings(
    publishedSettings.appearance?.headerBackground
  ).imageUrl;
  const headerBgSettings = normalizeHeaderBackgroundSettings(appearance.headerBackground);
  const activeHeaderBgPreviewUrl =
    bgLocalPreviewUrl || (isSafeHeaderBackgroundUrl(headerBgSettings.imageUrl) ? headerBgSettings.imageUrl : '');
  const showHeaderBgImageInPreview =
    Boolean(activeHeaderBgPreviewUrl) && (headerBgSettings.mode === 'image' || Boolean(bgLocalPreviewUrl));
  const previewOverlayRgba = resolveHeaderBackgroundOverlayRgba(
    headerBgSettings,
    colors.headerText,
    colors.headerBg
  );

  const handleHeaderBgFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const validation = validateHeaderBackgroundFile(file);
    if (!validation.valid) {
      setBgUploadMessage({
        type: 'error',
        text: validation.error || 'Please choose a valid JPEG, PNG, or WebP image under 15 MB.'
      });
      return;
    }

    if (bgLocalPreviewUrl) {
      try {
        URL.revokeObjectURL(bgLocalPreviewUrl);
      } catch {
        // ignore
      }
    }
    const objectUrl = URL.createObjectURL(file);
    setBgLocalPreviewUrl(objectUrl);
    setIsUploadingBgImage(true);
    setBgUploadProgress(5);
    setBgUploadStage('Optimizing image to WebP (max 1600px)...');
    setBgUploadMessage({
      type: 'info',
      text: 'Preview ready. Optimizing to WebP and uploading to Cloudflare KV...'
    });

    const draftBgUrl = headerBgSettings.imageUrl;
    const unsavedDraftUrl =
      draftBgUrl && draftBgUrl !== publishedHeaderBgUrl && isManagedCloudflareHeaderBgUrl(draftBgUrl)
        ? draftBgUrl
        : undefined;

    const res = await uploadHeaderBackgroundImage(
      file,
      (pct, stageText) => {
        setBgUploadProgress(pct);
        if (stageText) setBgUploadStage(stageText);
      },
      { previousUrl: unsavedDraftUrl }
    );
    setIsUploadingBgImage(false);

    if (!res.success || !res.url) {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // ignore
      }
      setBgLocalPreviewUrl('');
      setBgUploadProgress(0);
      setBgUploadStage('');
      setBgUploadMessage({
        type: 'error',
        text: res.error || 'Failed to upload header background image.'
      });
      return;
    }

    updateDraftHeaderBackground({
      mode: 'image',
      imageUrl: res.url
    });
    setBgLocalPreviewUrl('');
    setBgUploadProgress(100);
    setBgUploadStage('');

    const dimsLabel = res.width && res.height ? `${res.width}×${res.height}` : '';
    const sizeLabel = res.byteSize ? `${Math.max(1, Math.round(res.byteSize / 1024))} KB WebP` : 'WebP';
    const metaParts = [dimsLabel, sizeLabel].filter(Boolean).join(' • ');
    setBgUploadMessage({
      type: 'success',
      text: `Background image optimized & stored in Cloudflare KV (${metaParts})! Preview it on the right, then click "Save Appearance Settings" to publish.`
    });
  };

  const handleRemoveHeaderBgImage = () => {
    if (bgLocalPreviewUrl) {
      try {
        URL.revokeObjectURL(bgLocalPreviewUrl);
      } catch {
        // ignore
      }
      setBgLocalPreviewUrl('');
    }
    const currentDraftUrl = headerBgSettings.imageUrl;
    if (
      currentDraftUrl &&
      currentDraftUrl !== publishedHeaderBgUrl &&
      isManagedCloudflareHeaderBgUrl(currentDraftUrl)
    ) {
      void deleteHeaderBackgroundImage(currentDraftUrl);
    }
    updateDraftHeaderBackground({
      mode: 'color',
      imageUrl: ''
    });
    setBgUploadProgress(0);
    setBgUploadStage('');
    setBgUploadMessage({
      type: 'info',
      text: publishedHeaderBgUrl
        ? 'Header background image removed in draft. Click "Save Appearance Settings" to publish Solid Color mode and delete the file from Cloudflare KV.'
        : 'Header background image removed and switched back to Solid Color mode. Click "Save Appearance Settings" to publish.'
    });
  };

  const handleResetHeaderBg = () => {
    if (bgLocalPreviewUrl) {
      try {
        URL.revokeObjectURL(bgLocalPreviewUrl);
      } catch {
        // ignore
      }
      setBgLocalPreviewUrl('');
    }
    const currentDraftUrl = headerBgSettings.imageUrl;
    if (
      currentDraftUrl &&
      currentDraftUrl !== publishedHeaderBgUrl &&
      isManagedCloudflareHeaderBgUrl(currentDraftUrl)
    ) {
      void deleteHeaderBackgroundImage(currentDraftUrl);
    }
    resetHeaderBackground();
    setBgUploadProgress(0);
    setBgUploadStage('');
    setBgUploadMessage({
      type: 'info',
      text: 'Header background reset to Solid Color default in draft. Click "Save Appearance Settings" to publish.'
    });
  };

  if (!isAdmin) {
    return (
      <div className="bg-white rounded-2xl p-8 border border-rose-200 text-center space-y-3 shadow-sm">
        <div className="w-12 h-12 rounded-xl bg-rose-100 text-rose-600 mx-auto flex items-center justify-center">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h3 className="text-base font-bold text-slate-900">Administrator Access Required</h3>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          Color &amp; Appearance customization is restricted to authorized administrators.
        </p>
      </div>
    );
  }

  const handleSave = async () => {
    setStatusFeedback(null);
    const res = await publishSettings('Updated Color & Appearance customization settings');
    if (res.success) {
      setStatusFeedback({
        type: 'success',
        message: 'Appearance settings saved & published globally across ISEZERANO ONLINE.'
      });
    } else {
      setStatusFeedback({
        type: 'error',
        message: res.error || 'Could not publish appearance settings.'
      });
    }
  };

  const handleResetAll = () => {
    resetSectionToDefault('appearance');
    setStatusFeedback({
      type: 'success',
      message: 'Theme reset to Official Teal Light default in draft. Click "Save Appearance Settings" to publish.'
    });
  };

  const radiusTokens = BORDER_RADIUS_MAP[appearance.borderRadius] || BORDER_RADIUS_MAP.medium;
  const spacingTokens = SPACING_DENSITY_MAP[appearance.spacing] || SPACING_DENSITY_MAP.comfortable;
  const errorFg = getReadableContrastText(colors.errorBg);
  const warningFg = getReadableContrastText(colors.warningBg);

  const getContrastWarning = (key: keyof WebsiteColorSettings): string | null => {
    if (key === 'bodyText' && getContrastRatio(colors.bodyText, colors.bodyBg) < 4.5) {
      return 'Low contrast against Website Background Color';
    }
    if (key === 'primaryButtonText' && getContrastRatio(colors.primaryButtonText, colors.primaryButtonBg) < 4.5) {
      return 'Low contrast on Button Background Color';
    }
    if (key === 'successText' && getContrastRatio(colors.successText, colors.successBg) < 4.5) {
      return 'Low contrast on Success Notification Background';
    }
    return null;
  };

  return (
    <div className="space-y-6" data-testid="color-appearance-manager">
      {/* Top Command Bar */}
      {!embedded && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center space-x-2 px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-[11px] font-bold">
                <Palette className="w-3.5 h-3.5 text-teal-600" />
                <span>Global Theme &amp; Design System</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                Color &amp; Appearance
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
                Customize all 18 global colors, Light/Dark/System mode, ready-made presets, corner radii, and layout density across the entire website.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setPreviewingDraft(!isPreviewingDraft)}
                className={`inline-flex items-center space-x-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  isPreviewingDraft
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {isPreviewingDraft ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{isPreviewingDraft ? 'Exit Live Preview' : 'Preview Changes'}</span>
              </button>

              {isDraftDirty && (
                <button
                  type="button"
                  onClick={cancelDraft}
                  disabled={isPublishing}
                  className="inline-flex items-center space-x-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <span>Discard Draft</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleResetAll}
                disabled={isPublishing}
                className="inline-flex items-center space-x-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset to Default</span>
              </button>

              <button
                type="button"
                onClick={handleSave}
                disabled={isPublishing}
                style={
                  !isDraftDirty && !isPublishing
                    ? { backgroundColor: colors.successBg, color: colors.successText }
                    : undefined
                }
                className={`inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-md transition-all cursor-pointer ${
                  isDraftDirty
                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                    : 'hover:opacity-95'
                }`}
              >
                {isPublishing ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Saving Appearance...</span>
                  </>
                ) : isDraftDirty ? (
                  <>
                    <Save className="w-4 h-4" />
                    <span>Save Appearance Settings</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Saved &amp; Published</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {statusFeedback && (
            <div
              role="status"
              style={
                statusFeedback.type === 'success'
                  ? { backgroundColor: colors.successBg, color: colors.successText }
                  : { backgroundColor: colors.errorBg, color: errorFg }
              }
              className="p-3.5 rounded-xl flex items-center justify-between gap-3 text-xs font-bold shadow-xs"
            >
              <div className="flex items-center space-x-2">
                {statusFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{statusFeedback.message}</span>
              </div>
              <span className="text-[11px] opacity-90 uppercase tracking-wider shrink-0">
                {statusFeedback.type === 'success' ? 'Saved & Published' : 'Error'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Main Split Workspace: Controls + Sticky Live Interactive Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Controls */}
        <div className="xl:col-span-7 space-y-6">
          {/* 1. Appearance Mode, Corner Radius & Spacing Density */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Appearance Mode &amp; Structural Geometry</h3>
                <p className="text-xs text-slate-500">
                  Choose Light, Dark, or System Default mode plus global corner radius and layout density.
                </p>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 shrink-0">
                Active: {effectiveMode === 'dark' ? 'Dark' : 'Light'}
                {appearance.mode === 'system' ? ' (System)' : ''}
              </span>
            </div>

            {/* Light / Dark / System Default */}
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                Appearance Mode
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { id: 'light' as AppearanceMode, label: 'Light Mode', icon: Sun, desc: 'Bright paper surface' },
                  { id: 'dark' as AppearanceMode, label: 'Dark Mode', icon: Moon, desc: 'Low-glare dark canvas' },
                  { id: 'system' as AppearanceMode, label: 'System Default', icon: Monitor, desc: 'Follows device OS' }
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = appearance.mode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAppearanceMode(opt.id)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1 ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900 shadow-sm ring-2 ring-teal-500/30'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <Icon className={`w-4 h-4 ${active ? 'text-teal-400' : 'text-slate-500'}`} />
                        {active && <Check className="w-3.5 h-3.5 text-teal-400" />}
                      </div>
                      <span className="text-xs font-bold">{opt.label}</span>
                      <span className={`text-[10px] ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                        {opt.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Border Radius & Spacing */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-slate-100">
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Border Radius Customization
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(Object.keys(BORDER_RADIUS_MAP) as BorderRadiusPreset[]).map((key) => {
                    const item = BORDER_RADIUS_MAP[key];
                    const active = appearance.borderRadius === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => updateDraftAppearance({ borderRadius: key })}
                        className={`px-2.5 py-2 border text-xs font-semibold transition-all cursor-pointer text-center ${
                          active
                            ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white'
                        }`}
                        style={{ borderRadius: item.button }}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Layout Spacing / Density
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {(Object.keys(SPACING_DENSITY_MAP) as LayoutSpacingDensity[]).map((key) => {
                    const item = SPACING_DENSITY_MAP[key];
                    const active = appearance.spacing === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => updateDraftAppearance({ spacing: key })}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white'
                        }`}
                      >
                        <div className="text-xs font-bold">{item.label}</div>
                        <div className={`text-[10px] mt-0.5 ${active ? 'text-teal-100' : 'text-slate-500'}`}>
                          {key === 'compact' ? 'Denser newsroom cards' : 'Spacious editorial breathing room'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* 2. Ready-Made Color Themes / Presets */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-teal-600" />
                  <span>Ready-Made Color Themes &amp; Presets</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Apply a curated Light or Dark palette with balanced WCAG contrast, then fine-tune any token below.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {APPEARANCE_THEME_PRESETS.map((preset) => {
                const selected = appearance.presetId === preset.id;
                const pPrimary = preset.colors.primaryColor || '#0f766e';
                const pBody = preset.colors.bodyBg || '#f8fafc';
                const pCard = preset.colors.cardBg || '#ffffff';
                const pFooter = preset.colors.footerBg || '#090e1a';
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyAppearancePreset(preset.id)}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer space-y-2 ${
                      selected
                        ? 'border-teal-600 bg-teal-50/40 ring-2 ring-teal-500/25 shadow-xs'
                        : 'border-slate-200 bg-slate-50/50 hover:bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center -space-x-1">
                        {[pPrimary, pBody, pCard, pFooter].map((hex, i) => (
                          <span
                            key={i}
                            className="w-4 h-4 rounded-full border border-slate-300 shadow-2xs"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                          preset.mode === 'dark'
                            ? 'bg-slate-800 text-slate-100'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {preset.mode}
                      </span>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900">{preset.name}</div>
                      <p className="text-[11px] text-slate-500 leading-tight mt-0.5">{preset.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2B. Header Background Customization (Solid Color & Background Image) */}
          <div
            data-testid="header-background-customizer"
            className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-5"
          >
            <div className="pb-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-teal-600" />
                  <span>Header Background Customization</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Use a Solid Color or upload a custom Background Image across the entire website Header container.
                </p>
              </div>
              <button
                type="button"
                data-testid="header-bg-reset-btn"
                onClick={handleResetHeaderBg}
                disabled={isUploadingBgImage}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0 disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Background</span>
              </button>
            </div>

            {/* Hidden File Input (supports desktop & mobile file pickers) */}
            <input
              ref={bgFileInputRef}
              data-testid="header-bg-file-input"
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/webp"
              onChange={handleHeaderBgFileChange}
              className="hidden"
            />

            {/* Background Mode: Solid Color / Background Image */}
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                Background Mode
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-testid="header-bg-mode-color"
                  onClick={() => updateDraftHeaderBackground({ mode: 'color' })}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                    headerBgSettings.mode === 'color'
                      ? 'bg-slate-900 text-white border-slate-900 shadow-sm ring-2 ring-teal-500/30'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-5 h-5 rounded-md border border-slate-300 shrink-0"
                      style={{ backgroundColor: colors.headerBg }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">Solid Color</div>
                      <div className={`text-[10px] truncate ${headerBgSettings.mode === 'color' ? 'text-slate-300' : 'text-slate-500'}`}>
                        Clean color header bar
                      </div>
                    </div>
                  </div>
                  {headerBgSettings.mode === 'color' && <Check className="w-4 h-4 text-teal-400 shrink-0" />}
                </button>

                <button
                  type="button"
                  data-testid="header-bg-mode-image"
                  onClick={() => updateDraftHeaderBackground({ mode: 'image' })}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                    headerBgSettings.mode === 'image'
                      ? 'bg-slate-900 text-white border-slate-900 shadow-sm ring-2 ring-teal-500/30'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ImageIcon className={`w-5 h-5 shrink-0 ${headerBgSettings.mode === 'image' ? 'text-teal-400' : 'text-slate-500'}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">Background Image</div>
                      <div className={`text-[10px] truncate ${headerBgSettings.mode === 'image' ? 'text-slate-300' : 'text-slate-500'}`}>
                        Custom photo or banner
                      </div>
                    </div>
                  </div>
                  {headerBgSettings.mode === 'image' && <Check className="w-4 h-4 text-teal-400 shrink-0" />}
                </button>
              </div>
            </div>

            {/* Solid Color Quick Picker synced with colors.headerBg */}
            {headerBgSettings.mode === 'color' && (
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-slate-900">Header Background Color</div>
                  <p className="text-[11px] text-slate-500">
                    Active solid color behind the website logo, name, and category navigation bar.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="color"
                    aria-label="Quick Header Background Color picker"
                    value={normalizeHexColor(colors.headerBg, '#ffffff')}
                    onChange={(e) => updateDraftColors({ headerBg: normalizeHexColor(e.target.value, '#ffffff') })}
                    className="w-9 h-9 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white"
                  />
                  <span className="text-xs font-mono font-bold uppercase text-slate-700 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                    {colors.headerBg}
                  </span>
                </div>
              </div>
            )}

            {/* Image Upload, Preview, Replace & Remove Actions */}
            <div className="space-y-3 pt-1 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-800">Header Image Preview &amp; Upload</div>
                  <p className="text-[11px] text-slate-500">
                    Supports JPEG, PNG, and WebP (up to 15 MB) — auto-converted to WebP (max 1600px) in Cloudflare KV.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="header-bg-upload-btn"
                    onClick={() => bgFileInputRef.current?.click()}
                    disabled={isUploadingBgImage}
                    className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-teal-700 hover:bg-teal-600 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {isUploadingBgImage
                        ? `Uploading (${bgUploadProgress}%)...`
                        : activeHeaderBgPreviewUrl
                        ? 'Replace Image'
                        : 'Upload Image'}
                    </span>
                  </button>

                  {activeHeaderBgPreviewUrl && (
                    <button
                      type="button"
                      data-testid="header-bg-remove-btn"
                      onClick={handleRemoveHeaderBgImage}
                      disabled={isUploadingBgImage}
                      className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove Image</span>
                    </button>
                  )}
                </div>
              </div>

              {isUploadingBgImage && (
                <div className="space-y-1" data-testid="header-bg-upload-progress">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
                    <span>{bgUploadStage || 'Optimizing & uploading...'}</span>
                    <span className="font-mono">{bgUploadProgress}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-teal-600 transition-all duration-200"
                      style={{ width: `${Math.max(5, Math.min(100, bgUploadProgress))}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Dedicated Image Preview Container */}
              <div
                data-testid="header-bg-image-preview"
                className="relative w-full h-28 sm:h-32 rounded-xl border border-slate-200 overflow-hidden flex items-center justify-between px-4"
                style={{ backgroundColor: colors.headerBg }}
              >
                {activeHeaderBgPreviewUrl && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      backgroundImage: `url("${activeHeaderBgPreviewUrl}")`,
                      backgroundSize: headerBgSettings.size,
                      backgroundPosition: headerBgSettings.position,
                      backgroundRepeat: 'no-repeat'
                    }}
                  />
                )}
                {activeHeaderBgPreviewUrl && headerBgSettings.overlayEnabled && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none"
                    style={{ backgroundColor: previewOverlayRgba }}
                  />
                )}
                <div className="relative z-10 flex items-center justify-between w-full gap-3">
                  <div className="min-w-0">
                    <span
                      className="text-xs sm:text-sm font-extrabold block truncate"
                      style={{ color: colors.headerText }}
                    >
                      {branding.platformTitle || 'ISEZERANO NEWS'}
                    </span>
                    <span
                      className="text-[11px] font-medium block truncate opacity-90"
                      style={{ color: colors.headerText }}
                    >
                      {activeHeaderBgPreviewUrl
                        ? `Preview (${headerBgSettings.size} • ${headerBgSettings.position} • Overlay ${
                            headerBgSettings.overlayEnabled
                              ? `${Math.round(headerBgSettings.overlayOpacity * 100)}%`
                              : 'Off'
                          })`
                        : 'No background image uploaded yet — click "Upload Image" above.'}
                    </span>
                  </div>
                  {activeHeaderBgPreviewUrl && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-slate-900/75 text-white shrink-0">
                      {headerBgSettings.mode === 'image' ? 'Image Active' : 'Color Active'}
                    </span>
                  )}
                </div>
              </div>

              {bgUploadMessage && (
                <div
                  role="status"
                  data-testid="header-bg-upload-status"
                  className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                    bgUploadMessage.type === 'error'
                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                      : bgUploadMessage.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-slate-50 text-slate-700 border border-slate-200'
                  }`}
                >
                  {bgUploadMessage.type === 'error' ? (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  ) : bgUploadMessage.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <Layers className="w-4 h-4 shrink-0" />
                  )}
                  <span>{bgUploadMessage.text}</span>
                </div>
              )}

              {/* Background Image Controls: Size, Position, Repeat, Overlay & Opacity */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                {/* Background Size */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                    Background Size
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'cover', label: 'Cover' },
                        { id: 'contain', label: 'Contain' }
                      ] as Array<{ id: HeaderBackgroundSize; label: string }>
                    ).map((opt) => {
                      const active = headerBgSettings.size === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`header-bg-size-${opt.id}`}
                          onClick={() => updateDraftHeaderBackground({ size: opt.id })}
                          className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                            active
                              ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-slate-500">Repeat: no-repeat (default)</p>
                </div>

                {/* Background Position */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                    Background Position
                  </label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {(
                      [
                        { id: 'center', label: 'Center' },
                        { id: 'top', label: 'Top' },
                        { id: 'bottom', label: 'Bottom' },
                        { id: 'left', label: 'Left' },
                        { id: 'right', label: 'Right' }
                      ] as Array<{ id: HeaderBackgroundPosition; label: string }>
                    ).map((opt) => {
                      const active = headerBgSettings.position === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`header-bg-pos-${opt.id}`}
                          onClick={() => updateDraftHeaderBackground({ position: opt.id })}
                          className={`px-2 py-2 rounded-lg border text-[11px] font-bold transition-all cursor-pointer text-center ${
                            active
                              ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Background Overlay Toggle + Opacity Slider */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900">Background Overlay</div>
                    <p className="text-[11px] text-slate-500">
                      Softly tints the background image so header text, logo, and icons stay readable.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={headerBgSettings.overlayEnabled}
                    data-testid="header-bg-overlay-toggle"
                    onClick={() =>
                      updateDraftHeaderBackground({ overlayEnabled: !headerBgSettings.overlayEnabled })
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer shrink-0 ${
                      headerBgSettings.overlayEnabled
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    {headerBgSettings.overlayEnabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <label htmlFor="header-bg-overlay-opacity">Overlay Opacity</label>
                    <span className="font-mono font-bold text-slate-900">
                      {Math.round(headerBgSettings.overlayOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    id="header-bg-overlay-opacity"
                    data-testid="header-bg-overlay-opacity"
                    type="range"
                    min={0}
                    max={90}
                    step={5}
                    disabled={!headerBgSettings.overlayEnabled}
                    value={Math.round(headerBgSettings.overlayOpacity * 100)}
                    onChange={(e) =>
                      updateDraftHeaderBackground({
                        overlayOpacity: Math.max(0, Math.min(0.9, Number(e.target.value) / 100))
                      })
                    }
                    className="w-full accent-teal-700 cursor-pointer disabled:opacity-40"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 3. All 18 Global Color Customization Fields */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-6">
            <div className="pb-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">Global Color Customization (18 Tokens)</h3>
                <p className="text-xs text-slate-500">
                  Pick a swatch or type any valid #RRGGBB HEX value. Changes preview live across cards, menus, forms, and notifications.
                </p>
              </div>
              <button
                type="button"
                onClick={() => resetSectionToDefault('colors')}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Colors</span>
              </button>
            </div>

            {COLOR_TOKEN_GROUPS.map((group) => (
              <div key={group.id} className="space-y-3 pt-2 first:pt-0">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">{group.title}</h4>
                  <p className="text-[11px] text-slate-500">{group.description}</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {group.items.map((item) => (
                    <HexColorControl
                      key={item.key}
                      tokenKey={item.key}
                      label={item.label}
                      description={item.description}
                      value={colors[item.key]}
                      onChange={(k, hex) => updateDraftColors({ [k]: hex })}
                      onReset={(k) => resetSingleField('colors', k)}
                      contrastWarning={getContrastWarning(item.key)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Live Interactive Preview */}
        <div className="xl:col-span-5 xl:sticky xl:top-24 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  Live Theme Preview
                </h3>
                <p className="text-[11px] text-slate-500">Updates immediately as you edit colors, radius &amp; spacing</p>
              </div>
              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewViewport('desktop')}
                  aria-label="Desktop preview"
                  className={`px-2 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                    previewViewport === 'desktop' ? 'bg-slate-900 text-white' : 'text-slate-600'
                  }`}
                >
                  <DesktopIcon className="w-3.5 h-3.5" />
                  <span>Desktop</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewViewport('mobile')}
                  aria-label="Mobile preview"
                  className={`px-2 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                    previewViewport === 'mobile' ? 'bg-slate-900 text-white' : 'text-slate-600'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Mobile</span>
                </button>
              </div>
            </div>

            {/* Preview Viewport Frame */}
            <div className="p-4 bg-slate-100 flex justify-center">
              <div
                data-testid="appearance-live-preview-canvas"
                className={`w-full transition-all border overflow-hidden shadow-md ${
                  previewViewport === 'mobile' ? 'max-w-[340px]' : 'max-w-full'
                }`}
                style={{
                  backgroundColor: colors.bodyBg,
                  color: colors.bodyText,
                  borderColor: colors.borderColor,
                  borderRadius: radiusTokens.card
                }}
              >
                {/* Simulated Header & Navigation */}
                <div
                  data-testid="appearance-live-preview-header"
                  className="relative px-4 py-3 border-b"
                  style={{
                    backgroundColor: colors.headerBg,
                    color: colors.headerText,
                    borderColor: colors.borderColor
                  }}
                >
                  {showHeaderBgImageInPreview && (
                    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
                      <div
                        className="absolute inset-0"
                        style={{
                          backgroundImage: `url("${activeHeaderBgPreviewUrl}")`,
                          backgroundSize: headerBgSettings.size,
                          backgroundPosition: headerBgSettings.position,
                          backgroundRepeat: 'no-repeat'
                        }}
                      />
                      {headerBgSettings.overlayEnabled && (
                        <div className="absolute inset-0" style={{ backgroundColor: previewOverlayRgba }} />
                      )}
                    </div>
                  )}
                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-6 h-6 flex items-center justify-center text-[10px] font-extrabold shrink-0"
                        style={{
                          backgroundColor: colors.primaryColor,
                          color: colors.primaryButtonText,
                          borderRadius: radiusTokens.button
                        }}
                      >
                        IO
                      </span>
                      <span className="text-xs font-extrabold truncate">
                        {branding.platformTitle || 'ISEZERANO ONLINE'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] font-semibold">
                      <span style={{ color: colors.primaryColor }}>Home</span>
                      {previewViewport === 'desktop' && (
                        <>
                          <span style={{ color: colors.headerText }}>All News</span>
                          <span style={{ color: colors.linkColor }}>Contact</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Simulated Content Canvas */}
                <div
                  className="space-y-3"
                  style={{ padding: spacingTokens.cardPadding }}
                >
                  {/* Simulated Article Card */}
                  <div
                    className="border space-y-2.5"
                    style={{
                      backgroundColor: colors.cardBg,
                      borderColor: colors.borderColor,
                      borderRadius: radiusTokens.card,
                      padding: spacingTokens.cardPadding
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                        style={{
                          backgroundColor: colors.accentColor,
                          color: getReadableContrastText(colors.accentColor),
                          borderRadius: radiusTokens.pill
                        }}
                      >
                        Top Story
                      </span>
                      <span className="text-[10px]" style={{ color: colors.mutedText }}>
                        2 mins ago
                      </span>
                    </div>

                    <h4 className="text-sm font-bold leading-snug" style={{ color: colors.bodyText }}>
                      Editorial Masthead &amp; Live Color Synchronization
                    </h4>

                    <p className="text-xs leading-relaxed" style={{ color: colors.mutedText }}>
                      Typography, cards, links, buttons, and notifications stay readable in every theme.{' '}
                      <span className="underline font-semibold" style={{ color: colors.linkColor }}>
                        Read full story
                      </span>
                    </p>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span
                        className="px-3 py-1.5 text-xs font-bold inline-block"
                        style={{
                          backgroundColor: colors.primaryButtonBg,
                          color: colors.primaryButtonText,
                          borderRadius: radiusTokens.button
                        }}
                      >
                        Primary Button
                      </span>
                      <span
                        className="px-3 py-1.5 text-xs font-bold inline-block border"
                        style={{
                          backgroundColor: colors.secondaryColor,
                          color: getReadableContrastText(colors.secondaryColor),
                          borderColor: colors.borderColor,
                          borderRadius: radiusTokens.button
                        }}
                      >
                        Secondary
                      </span>
                    </div>
                  </div>

                  {/* Simulated Notifications (Success Saved & Published + Error + Warning) */}
                  <div className="space-y-2">
                    <div
                      data-testid="preview-success-notification"
                      className="px-3 py-2 flex items-center justify-between text-xs font-bold shadow-2xs"
                      style={{
                        backgroundColor: colors.successBg,
                        color: colors.successText,
                        borderRadius: radiusTokens.button
                      }}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Success Notification</span>
                      </span>
                      <span className="text-[10px] uppercase tracking-wider opacity-95">
                        Saved &amp; Published
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div
                        className="px-2.5 py-2 text-[11px] font-bold flex items-center gap-1.5"
                        style={{
                          backgroundColor: colors.errorBg,
                          color: errorFg,
                          borderRadius: radiusTokens.button
                        }}
                      >
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>Error Alert</span>
                      </div>

                      <div
                        className="px-2.5 py-2 text-[11px] font-bold flex items-center gap-1.5"
                        style={{
                          backgroundColor: colors.warningBg,
                          color: warningFg,
                          borderRadius: radiusTokens.button
                        }}
                      >
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>Warning Alert</span>
                      </div>
                    </div>
                  </div>

                  {/* Simulated Modal / Overlay Preview */}
                  <div
                    className="p-3 border"
                    style={{
                      backgroundColor: hexToRgba(colors.modalOverlayBg, 0.72),
                      borderColor: colors.borderColor,
                      borderRadius: radiusTokens.modal
                    }}
                  >
                    <div
                      className="p-2.5 border shadow-sm flex items-center justify-between gap-2"
                      style={{
                        backgroundColor: colors.cardBg,
                        color: colors.bodyText,
                        borderColor: colors.borderColor,
                        borderRadius: radiusTokens.input
                      }}
                    >
                      <span className="text-[11px] font-bold">Modal Dialog Over Overlay</span>
                      <span
                        className="text-[10px] px-2 py-0.5 font-bold"
                        style={{
                          backgroundColor: colors.primaryButtonBg,
                          color: colors.primaryButtonText,
                          borderRadius: radiusTokens.button
                        }}
                      >
                        Close
                      </span>
                    </div>
                  </div>
                </div>

                {/* Simulated Footer */}
                <div
                  className="px-4 py-3 text-[11px] flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: colors.footerBg,
                    color: getReadableContrastText(colors.footerBg)
                  }}
                >
                  <span className="font-bold truncate">{branding.platformTitle || 'ISEZERANO ONLINE'}</span>
                  <span style={{ color: colors.accentColor }}>© 2026</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
