import React, {
  useEffect,
  useMemo,
  useState
} from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code,
  Eye,
  Image as ImageIcon,
  Layers,
  Megaphone,
  Minus,
  Monitor,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Tablet,
  ToggleLeft,
  ToggleRight,
  Wrench,
  LayoutGrid,
  BookOpenCheck,
  ExternalLink
} from 'lucide-react';
import {
  ADS_DISPLAY_LIMITS,
  AdSlotConfig,
  AdsDisplaySettings,
  AdsSettings,
  DEFAULT_ADS_DISPLAY_SETTINGS,
  DEFAULT_ADS_SETTINGS,
  DEFAULT_LESSON_PLAN_IN_PAGE_PUSH_CONFIG,
  GlobalAdScriptConfig,
  HomepageInFeedAdSlotConfig,
  HomepageInFeedAdSlotKey,
  IN_PAGE_PUSH_POLICY_VERSION,
  InArticleAdSlotConfig,
  InArticleAdSlotKey,
  LessonPlanAdSlotConfig,
  LessonPlanAdSlotKey,
  LessonPlanInPagePushConfig,
  MonetagInPagePushConfig,
  MonetagOnclickConfig,
  MonetagVignetteConfig,
  VERIFIED_MONETAG_PRESETS,
  normalizeAdsDisplaySettings,
  AdProviderId,
  DEFAULT_HOMEPAGE_IN_FEED_SLOT_POSITIONS,
  HOMEPAGE_IN_FEED_POSITION_LIMITS,
  HomepageInFeedAdsSettings,
  LESSON_PLAN_AD_HEIGHT_LIMITS,
  LessonPlanAdFormat,
  LessonPlanAdsSettings
} from '../types/platform';
import {
  getAdsSettings,
  saveAdsSettings
} from '../services/siteSettingsService';
import {
  useAuth
} from '../context/AuthContext';
import {
  InArticleAdManagerSection
} from './InArticleAdManagerSection';
import {
  AdRuntimeEntry,
  AdRuntimePlacementKey,
  analyzeAdCodeSnippet,
  detectMisplacedMonetagAds,
  extractBareSafeDirectLinkUrl,
  formatDeviceVisibilitySummary,
  hasRenderableAdCode,
  isInArticleSlotRenderable,
  isSafeAdAssetOrClickUrl,
  isSafeAdScriptUrl,
  normalizeGlobalAdScriptConfig,
  normalizeHomepageInFeedAdSlotConfig,
  normalizeHomepageInFeedAdsSettings,
  normalizeInArticleAdSlotConfig,
  normalizeInArticleAdsSettings,
  normalizeInPagePushAdConfig,
  normalizeLessonPlanAdSlotConfig,
  normalizeLessonPlanAdsSettings,
  normalizeOnclickAdConfig,
  normalizeStandardAdSlotConfig,
  normalizeVignetteAdConfig,
  parseMonetagScriptSnippet,
  shouldExecuteThirdPartyAdScripts,
  subscribeToAdRuntimeStatus,
  validateVignetteConfig,
  AD_DISCLOSURE_LABEL_OPTIONS,
  AD_PROVIDER_OPTIONS,
  clampHomepageInFeedPosition,
  getProviderDisplayName,
  INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN,
  clampLessonPlanAdHeight,
  isLessonPlanAdSlotRenderable,
  isSafeDirectLinkUrl
} from '../utils/articleAdInjector';

export const AdsManager: React.FC = () => {
  const { user } = useAuth();
  const [settings, setSettings] = useState<AdsSettings>(DEFAULT_ADS_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [vignetteStatus, setVignetteStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [inPagePushStatus, setInPagePushStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [slotSaveStatuses, setSlotSaveStatuses] = useState<
    Partial<Record<InArticleAdSlotKey, { type: 'success' | 'error'; text: string } | null>>
  >({});
  const [runtimeTelemetry, setRuntimeTelemetry] = useState<
    Partial<Record<AdRuntimePlacementKey, AdRuntimeEntry>>
  >({});
  const [showVignetteSnippetParser, setShowVignetteSnippetParser] = useState(false);
  const [vignetteSnippetDraft, setVignetteSnippetDraft] = useState('');
  const [vignetteValidationError, setVignetteValidationError] = useState<string | null>(null);
  const [showAdditionalPlacements, setShowAdditionalPlacements] = useState(false);
  const [autoDisabledSlotsOnLoad, setAutoDisabledSlotsOnLoad] = useState<InArticleAdSlotKey[]>([]);

  useEffect(() => {
    loadSettings();
    const unsubTelemetry = subscribeToAdRuntimeStatus((snapshot) => {
      setRuntimeTelemetry(snapshot);
    });
    return () => unsubTelemetry();
  }, []);

  const sanitizeIncompleteInArticleSlots = (
    rawInArticle: AdsSettings['inArticleAds']
  ): { sanitized: AdsSettings['inArticleAds']; disabledKeys: InArticleAdSlotKey[] } => {
    const normalized = normalizeInArticleAdsSettings(rawInArticle, true);
    const disabledKeys: InArticleAdSlotKey[] = [];
    const nextSlots = { ...normalized };
    (['slot1', 'slot2', 'slot3'] as const).forEach((key) => {
      const slot = nextSlots[key];
      if (slot.enabled && !isInArticleSlotRenderable(slot)) {
        disabledKeys.push(key);
        nextSlots[key] = { ...slot, enabled: false };
      }
    });
    return { sanitized: nextSlots, disabledKeys };
  };

  const loadSettings = async () => {
    setIsLoading(true);
    try {
      const data = await getAdsSettings(true);
      const { sanitized: safeInArticle, disabledKeys } = sanitizeIncompleteInArticleSlots(
        data.inArticleAds
      );
      setAutoDisabledSlotsOnLoad(disabledKeys);
      setSettings({
        ...data,
        aboveFooterAd: normalizeStandardAdSlotConfig(
          data.aboveFooterAd,
          DEFAULT_ADS_SETTINGS.aboveFooterAd,
          true
        ),
        vignetteAd: normalizeVignetteAdConfig(data.vignetteAd),
        inPagePushAd: normalizeInPagePushAdConfig(data.inPagePushAd),
        onclickAd: normalizeOnclickAdConfig(data.onclickAd),
        inArticleAds: safeInArticle,
        homepageInFeedAds: normalizeHomepageInFeedAdsSettings(data.homepageInFeedAds),
        lessonPlanAds: normalizeLessonPlanAdsSettings(data.lessonPlanAds),
        globalScripts: normalizeGlobalAdScriptConfig(data.globalScripts),
        displaySettings: normalizeAdsDisplaySettings(data.displaySettings)
      });
      setHasUnsavedChanges(disabledKeys.length > 0);
    } catch (err) {
      console.error('Error loading ads settings:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const buildPayloadToSave = (sourceSettings: AdsSettings): AdsSettings => {
    const { sanitized: safeInArticle } = sanitizeIncompleteInArticleSlots(
      sourceSettings.inArticleAds
    );
    return {
      ...sourceSettings,
      aboveFooterAd: normalizeStandardAdConfigForSave(sourceSettings.aboveFooterAd),
      vignetteAd: normalizeVignetteAdConfig(sourceSettings.vignetteAd),
      inPagePushAd: normalizeInPagePushAdConfig(sourceSettings.inPagePushAd),
      onclickAd: normalizeOnclickAdConfig(sourceSettings.onclickAd),
      inArticleAds: safeInArticle,
      homepageInFeedAds: normalizeHomepageInFeedAdsSettings(sourceSettings.homepageInFeedAds),
      lessonPlanAds: normalizeLessonPlanAdsSettings(sourceSettings.lessonPlanAds),
      globalScripts: normalizeGlobalAdScriptConfig(sourceSettings.globalScripts),
      displaySettings: normalizeAdsDisplaySettings(sourceSettings.displaySettings)
    };
  };

  const handleSave = async () => {
    if (!user) return;
    setIsSaving(true);
    setStatusMessage(null);
    try {
      const payloadToSave = buildPayloadToSave(settings);
      const result = await saveAdsSettings(payloadToSave, user.uid);
      if (result.success) {
        setSettings(payloadToSave);
        setHasUnsavedChanges(false);
        setStatusMessage({
          type: 'success',
          text: result.isLocalFallback
            ? 'Ad settings saved and applied locally! (Will sync once Firestore permissions are active).'
            : 'All Monetag ad settings saved across all devices!'
        });
      } else {
        setStatusMessage({
          type: 'error',
          text: result.error || 'Failed to save ad settings.'
        });
      }
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Unexpected error saving ad settings.'
      });
    } finally {
      setIsSaving(false);
      setTimeout(() => setStatusMessage(null), 5000);
    }
  };

  const currentVignetteAd = normalizeVignetteAdConfig(settings.vignetteAd);
  const currentInPagePushAd = normalizeInPagePushAdConfig(settings.inPagePushAd);
  const currentOnclickAd = normalizeOnclickAdConfig(settings.onclickAd);
  const currentInArticleAds = normalizeInArticleAdsSettings(settings.inArticleAds, false);
  const currentHomepageInFeedAds = normalizeHomepageInFeedAdsSettings(
    settings.homepageInFeedAds,
    false
  );
  const currentLessonPlanAdsBase = normalizeLessonPlanAdsSettings(settings.lessonPlanAds, false);
  const currentLessonPlanAds = {
    ...currentLessonPlanAdsBase,
    inPagePush: {
      ...DEFAULT_LESSON_PLAN_IN_PAGE_PUSH_CONFIG,
      ...(settings.lessonPlanAds?.inPagePush || {})
    }
  };
  const currentGlobalScripts = normalizeGlobalAdScriptConfig(settings.globalScripts, false);

  const updateAboveFooter = (patch: Partial<AdSlotConfig>) => {
    setHasUnsavedChanges(true);
    setSettings((prev) => ({
      ...prev,
      aboveFooterAd: { ...prev.aboveFooterAd, ...patch }
    }));
  };

  const updateVignetteAd = (patch: Partial<MonetagVignetteConfig>) => {
    setHasUnsavedChanges(true);
    setVignetteValidationError(null);
    setSettings((prev) => ({
      ...prev,
      vignetteAd: {
        ...normalizeVignetteAdConfig(prev.vignetteAd),
        ...patch
      }
    }));
  };

  const updateInPagePushAd = (patch: Partial<MonetagInPagePushConfig>) => {
    setHasUnsavedChanges(true);
    setSettings((prev) => ({
      ...prev,
      inPagePushAd: {
        ...normalizeInPagePushAdConfig(prev.inPagePushAd),
        ...patch,
        policyVersion: IN_PAGE_PUSH_POLICY_VERSION
      }
    }));
  };

  const updateOnclickAd = (patch: Partial<MonetagOnclickConfig>) => {
    setHasUnsavedChanges(true);
    setSettings((prev) => ({
      ...prev,
      onclickAd: {
        ...normalizeOnclickAdConfig(prev.onclickAd),
        ...patch
      }
    }));
  };

  const updateInArticleSlot = (
    slotKey: InArticleAdSlotKey,
    patch: Partial<InArticleAdSlotConfig>
  ) => {
    setHasUnsavedChanges(true);
    setSettings((prev) => {
      const normalized = normalizeInArticleAdsSettings(prev.inArticleAds, false);
      const updatedSlot = normalizeInArticleAdSlotConfig(
        slotKey,
        {
          ...normalized[slotKey],
          ...patch
        },
        false
      );
      return {
        ...prev,
        inArticleAds: {
          ...normalized,
          [slotKey]: updatedSlot
        }
      };
    });
  };

  const updateHomepageInFeedSlot = (
    slotKey: HomepageInFeedAdSlotKey,
    patch: Partial<HomepageInFeedAdSlotConfig>
  ) => {
    setHasUnsavedChanges(true);
    setSettings((prev) => {
      const normalized = normalizeHomepageInFeedAdsSettings(prev.homepageInFeedAds, false);
      const updatedSlot = normalizeHomepageInFeedAdSlotConfig(
        slotKey,
        {
          ...normalized[slotKey],
          ...patch
        },
        false
      );
      return {
        ...prev,
        homepageInFeedAds: {
          ...normalized,
          [slotKey]: updatedSlot
        }
      };
    });
  };

  const updateLessonPlanSlot = (
    slotKey: LessonPlanAdSlotKey,
    patch: Partial<LessonPlanAdSlotConfig>
  ) => {
    setHasUnsavedChanges(true);
    setSettings((prev) => {
      const normalized = normalizeLessonPlanAdsSettings(prev.lessonPlanAds, false);
      const updatedSlot = normalizeLessonPlanAdSlotConfig(
        slotKey,
        {
          ...normalized[slotKey],
          ...patch
        },
        false
      );
      return {
        ...prev,
        lessonPlanAds: {
          ...normalized,
          [slotKey]: updatedSlot
        }
      };
    });
  };

  const updateLessonPlanInPagePush = (patch: Partial<LessonPlanInPagePushConfig>) => {
    setHasUnsavedChanges(true);
    setSettings((prev) => {
      const normalized = normalizeLessonPlanAdsSettings(prev.lessonPlanAds, false);
      const currentDraft: LessonPlanInPagePushConfig = {
        ...DEFAULT_LESSON_PLAN_IN_PAGE_PUSH_CONFIG,
        ...(prev.lessonPlanAds?.inPagePush || {})
      };
      return {
        ...prev,
        lessonPlanAds: {
          ...normalized,
          inPagePush: {
            ...currentDraft,
            ...patch
          }
        }
      };
    });
  };

  const updateGlobalScripts = (patch: Partial<GlobalAdScriptConfig>) => {
    setHasUnsavedChanges(true);
    setSettings((prev) => {
      const normalized = normalizeGlobalAdScriptConfig(prev.globalScripts, false);
      return {
        ...prev,
        globalScripts: normalizeGlobalAdScriptConfig(
          {
            ...normalized,
            ...patch
          },
          false
        )
      };
    });
  };

  const persistCurrentSettingsSection = async (
    successLabel: string,
    overrideSettings?: AdsSettings
  ) => {
    if (!user) return;
    setIsSaving(true);
    setStatusMessage(null);

    const setSectionFeedback = (feedback: { type: 'success' | 'error'; text: string }) => {
      if (successLabel === 'Monetag Vignette Banner') {
        setVignetteStatus(feedback);
        setTimeout(() => setVignetteStatus(null), 5000);
      } else if (successLabel === 'Monetag In-Page Push') {
        setInPagePushStatus(feedback);
        setTimeout(() => setInPagePushStatus(null), 5000);
      } else if (successLabel.startsWith('In-Article Ad Slot ')) {
        const slotKey: InArticleAdSlotKey = successLabel.endsWith('1')
          ? 'slot1'
          : successLabel.endsWith('2')
          ? 'slot2'
          : 'slot3';
        setSlotSaveStatuses((prev) => ({ ...prev, [slotKey]: feedback }));
        setTimeout(() => {
          setSlotSaveStatuses((prev) => ({ ...prev, [slotKey]: null }));
        }, 5000);
      }
    };

    try {
      const payloadToSave = buildPayloadToSave(overrideSettings ?? settings);
      const result = await saveAdsSettings(payloadToSave, user.uid);
      if (result.success) {
        setSettings(payloadToSave);
        setHasUnsavedChanges(false);
        const msg = {
          type: 'success' as const,
          text: result.isLocalFallback
            ? `${successLabel} saved locally (syncs once Firestore rules are active).`
            : `${successLabel} saved successfully across all devices!`
        };
        setStatusMessage(msg);
        setSectionFeedback(msg);
      } else {
        const errMsg = {
          type: 'error' as const,
          text: result.error || `Failed to save ${successLabel}.`
        };
        setStatusMessage(errMsg);
        setSectionFeedback(errMsg);
      }
    } catch (err: any) {
      const errMsg = {
        type: 'error' as const,
        text: err?.message || `Unexpected error saving ${successLabel}.`
      };
      setStatusMessage(errMsg);
      setSectionFeedback(errMsg);
    } finally {
      setIsSaving(false);
      setTimeout(() => setStatusMessage(null), 5000);
    }
  };

  const displaySettings: AdsDisplaySettings = normalizeAdsDisplaySettings(settings.displaySettings);

  const updateDisplaySetting = <K extends keyof AdsDisplaySettings>(
    key: K,
    value: AdsDisplaySettings[K]
  ) => {
    setHasUnsavedChanges(true);
    setSettings((prev) => ({
      ...prev,
      displaySettings: normalizeAdsDisplaySettings({
        ...normalizeAdsDisplaySettings(prev.displaySettings),
        [key]: value
      })
    }));
  };

  const handleResetDisplayDefaults = () => {
    setHasUnsavedChanges(true);
    setSettings((prev) => ({
      ...prev,
      displaySettings: { ...DEFAULT_ADS_DISPLAY_SETTINGS }
    }));
  };

  const vignetteValidation = useMemo(
    () => validateVignetteConfig(currentVignetteAd, settings.masterEnabled),
    [currentVignetteAd, settings.masterEnabled]
  );

  const misplacedAds = useMemo(
    () =>
      detectMisplacedMonetagAds({
        vignetteAd: currentVignetteAd,
        inPagePushAd: currentInPagePushAd,
        aboveFooterAd: settings.aboveFooterAd,
        inArticleAds: currentInArticleAds
      }),
    [
      currentVignetteAd,
      currentInPagePushAd,
      settings.aboveFooterAd,
      currentInArticleAds
    ]
  );

  const hasAnyMisconfiguration =
    misplacedAds.hasVignetteTypo123226706 ||
    Boolean(misplacedAds.inPagePushInFooter) ||
    autoDisabledSlotsOnLoad.length > 0 ||
    misplacedAds.incompleteInArticleSlots.length > 0 ||
    misplacedAds.duplicateInArticleCards.length > 0;

  const canRunExternalScriptsHere = shouldExecuteThirdPartyAdScripts();
  const activeHostname =
    typeof window !== 'undefined' ? window.location?.hostname || 'isezerano.online' : 'isezerano.online';

  const handleFixVignetteTypoAndSave = () => {
    const updated: AdsSettings = {
      ...settings,
      vignetteAd: {
        ...currentVignetteAd,
        zoneId: VERIFIED_MONETAG_PRESETS.vignette.zoneId,
        scriptUrl: currentVignetteAd.scriptUrl || VERIFIED_MONETAG_PRESETS.vignette.scriptUrl
      }
    };
    setSettings(updated);
    persistCurrentSettingsSection('Monetag Vignette Banner', updated);
  };

  const handleMoveInPagePushToProperSection = () => {
    const extracted = misplacedAds.inPagePushInFooter;
    if (!extracted) return;

    const updated: AdsSettings = {
      ...settings,
      inPagePushAd: {
        ...currentInPagePushAd,
        enabled: false,
        policyVersion: IN_PAGE_PUSH_POLICY_VERSION,
        zoneId: extracted.zoneId || VERIFIED_MONETAG_PRESETS.inPagePush.zoneId,
        scriptUrl: extracted.scriptUrl || VERIFIED_MONETAG_PRESETS.inPagePush.scriptUrl
      },
      aboveFooterAd: {
        ...settings.aboveFooterAd,
        enabled: false,
        code: ''
      }
    };

    setSettings(updated);
    persistCurrentSettingsSection('Monetag In-Page Push', updated);
  };

  const handleApplyVignetteSnippet = () => {
    const parsed = parseMonetagScriptSnippet(vignetteSnippetDraft);
    if (!parsed.isValid) {
      setVignetteValidationError(parsed.error || 'Could not extract Vignette Zone ID and Script URL.');
      return;
    }
    setVignetteValidationError(null);
    updateVignetteAd({
      zoneId: parsed.zoneId,
      scriptUrl: parsed.scriptUrl
    });
    setVignetteSnippetDraft('');
    setShowVignetteSnippetParser(false);
  };

  const handleValidatedVignetteSave = () => {
    if (currentVignetteAd.enabled && !vignetteValidation.isValid) {
      setVignetteValidationError(
        vignetteValidation.errors[0] || 'Check Vignette Zone ID and Script URL before saving.'
      );
      return;
    }
    setVignetteValidationError(null);
    persistCurrentSettingsSection('Monetag Vignette Banner');
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-12 bg-white rounded-2xl border border-slate-200">
        <RefreshCw className="w-6 h-6 animate-spin text-teal-600 mr-2" />
        <span className="text-sm font-semibold text-slate-700">Loading Ads Settings...</span>
      </div>
    );
  }

  const previewSampleBanner =
    (settings.aboveFooterAd.type === 'banner' && settings.aboveFooterAd.imageUrl) || '';

  const previewFrameWidth =
    previewViewport === 'mobile' ? 340 : previewViewport === 'tablet' ? 680 : 960;

  const vignetteConfigReady = Boolean(
    currentVignetteAd.enabled &&
      currentVignetteAd.zoneId &&
      currentVignetteAd.scriptUrl &&
      isSafeAdScriptUrl(currentVignetteAd.scriptUrl)
  );
  const inPagePushConfigReady = Boolean(
    currentInPagePushAd.enabled &&
      currentInPagePushAd.zoneId &&
      currentInPagePushAd.scriptUrl &&
      isSafeAdScriptUrl(currentInPagePushAd.scriptUrl, { allowAuthorizedInPagePush: true })
  );
  const readyInArticleSlots = (['slot1', 'slot2', 'slot3'] as const).filter((k) =>
    isInArticleSlotRenderable(currentInArticleAds[k])
  );
  const renderableInArticleCount = readyInArticleSlots.length;
  const enabledInArticleCount = (['slot1', 'slot2', 'slot3'] as const).filter(
    (k) => currentInArticleAds[k].enabled
  ).length;
  const readyParagraphSummary =
    readyInArticleSlots.length > 0
      ? readyInArticleSlots.map((k) => `P${currentInArticleAds[k].afterParagraph}`).join(', ')
      : 'None';
  const duplicateWarningBySlot: Partial<Record<InArticleAdSlotKey, string>> = {};
  for (const group of misplacedAds.duplicateInArticleCards) {
    const slotNames = group.slots.map((s) => s.toUpperCase()).join(' & ');
    for (const s of group.slots) {
      duplicateWarningBySlot[s] = `Duplicate Direct Link card copy: ${slotNames} currently share the headline "${group.headline}" and destination URL. Consider varying headlines/CTAs if desired.`;
    }
  }
  const vignetteRuntime = runtimeTelemetry.vignette;
  const inPageRuntime = runtimeTelemetry.inPagePush;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 p-6 sm:p-8 rounded-2xl text-white shadow-md relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div className="space-y-1.5">
            <div className="inline-flex items-center space-x-2 px-2.5 py-1 rounded-md bg-indigo-500/20 text-indigo-300 text-xs font-semibold border border-indigo-500/30">
              <Megaphone className="w-3.5 h-3.5 text-indigo-400" />
              <span>Monetag Ad Management (3 Active Placements)</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Ads &amp; Sponsorship Management (Monetag)
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
              Manage Vignette Banner, In-Page Push, and In-Article Ads (Slots 1–3). Every section validates configuration separately and reports saved config vs. live DOM creative display.
            </p>
          </div>

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            data-testid="ads-save-all"
            className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs sm:text-sm shadow-md transition-all cursor-pointer disabled:opacity-50 shrink-0"
          >
            {isSaving ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Saving All...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>{hasUnsavedChanges ? 'Save Unsaved Changes' : 'Save Ads Settings'}</span>
              </>
            )}
          </button>
        </div>

        {/* Global Save Status Toast */}
        {statusMessage && (
          <div
            className={`mt-4 p-3 rounded-xl border text-xs flex items-center space-x-2 ${
              statusMessage.type === 'success'
                ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                : 'bg-rose-500/20 border-rose-400/40 text-rose-200'
            }`}
          >
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span className="font-medium">{statusMessage.text}</span>
          </div>
        )}
      </div>

      {/* Master Ads Switch Card */}
      <div
        data-testid="ads-master-switch-card"
        className={`p-6 rounded-2xl border-2 shadow-sm space-y-3 ${
          settings.masterEnabled
            ? 'bg-white border-emerald-200/80'
            : 'bg-amber-50/70 border-amber-300'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2 flex-wrap gap-y-1">
              <span>Master Ads Enablement</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                  settings.masterEnabled
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-200 text-amber-950'
                }`}
              >
                {settings.masterEnabled ? 'MASTER ON' : 'MASTER OFF (ALL ADS PAUSED)'}
              </span>
            </h3>
            <p className="text-xs text-slate-600 mt-1 max-w-2xl">
              Master kill-switch for the entire website. When OFF, Vignette Banner, In-Page Push, and all In-Article Ads stay paused on public pages regardless of individual switches.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              data-testid="ads-master-toggle"
              onClick={() => {
                setHasUnsavedChanges(true);
                setSettings((prev) => ({ ...prev, masterEnabled: !prev.masterEnabled }));
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center space-x-2 transition-all cursor-pointer ${
                settings.masterEnabled
                  ? 'bg-emerald-600 text-white shadow-xs hover:bg-emerald-500'
                  : 'bg-slate-800 text-white hover:bg-slate-700'
              }`}
            >
              {settings.masterEnabled ? (
                <>
                  <ToggleRight className="w-4 h-4" />
                  <span>Ads are Enabled</span>
                </>
              ) : (
                <>
                  <ToggleLeft className="w-4 h-4" />
                  <span>Ads are Disabled</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => persistCurrentSettingsSection('Master Ads Switch')}
              disabled={isSaving}
              data-testid="ads-master-save"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold bg-teal-700 hover:bg-teal-600 text-white shadow-xs cursor-pointer transition-colors disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Save Master Switch</span>
            </button>
          </div>
        </div>

        {!settings.masterEnabled && (
          <div className="p-3 rounded-xl bg-amber-100/80 border border-amber-300 text-xs text-amber-950 flex items-start gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong>All Ads Paused:</strong> Turning individual sections ON below will not display ads on public articles until you turn <strong>Master Ads Enablement ON</strong> and save.
            </span>
          </div>
        )}
      </div>

      {/* Live Diagnostics & Truthful Telemetry Overview */}
      <div
        data-testid="ads-diagnostics-panel"
        className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-teal-700" aria-hidden="true" />
            <h3 className="text-sm font-extrabold text-slate-900">
              Monetag Configuration &amp; Live Script Diagnostics
            </h3>
          </div>
          <span
            className={`text-[11px] px-2.5 py-1 rounded-full font-semibold border ${
              canRunExternalScriptsHere
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-amber-50 text-amber-900 border-amber-200'
            }`}
          >
            {canRunExternalScriptsHere
              ? `Live Domain (${activeHostname}) — External scripts active on public pages`
              : `Preview / Local Host (${activeHostname}) — External Monetag scripts paused here; active on isezerano.online`}
          </span>
        </div>

        <p className="text-[11px] text-slate-600 leading-relaxed">
          Status separates <strong>Configuration Saved</strong> (stored in Firestore) from <strong>Script Loaded / Ad Requested</strong> (verified in browser DOM). Actual ad delivery for Vignette &amp; In-Page Push depends on Monetag inventory, frequency caps, and visitor adblockers.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          {/* Vignette Summary */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="font-bold text-slate-900 flex items-center justify-between gap-2">
              <span>1. Vignette Banner</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                  vignetteConfigReady && settings.masterEnabled
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {vignetteConfigReady
                  ? settings.masterEnabled
                    ? 'Config Saved'
                    : 'Paused (Master OFF)'
                  : 'Needs Setup / OFF'}
              </span>
            </div>
            <div className="text-[11px] text-slate-600 font-mono">
              Zone: {currentVignetteAd.zoneId || '—'} ·{' '}
              {formatDeviceVisibilitySummary(
                currentVignetteAd.mobileEnabled,
                currentVignetteAd.desktopEnabled
              )}
            </div>
            <div className="text-[11px] text-slate-600">
              Browser state: <strong>{vignetteRuntime?.detail || 'Visit any public article/page in this browser to record live load check.'}</strong>
            </div>
          </div>

          {/* In-Page Push Summary */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="font-bold text-slate-900 flex items-center justify-between gap-2">
              <span>2. In-Page Push</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                  inPagePushConfigReady && settings.masterEnabled
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {!currentInPagePushAd.enabled
                  ? 'DISABLED (OFF)'
                  : inPagePushConfigReady
                  ? settings.masterEnabled
                    ? 'Config Saved'
                    : 'Paused (Master OFF)'
                  : 'Needs Setup / OFF'}
              </span>
            </div>
            <div className="text-[11px] text-slate-600 font-mono">
              Zone: {currentInPagePushAd.zoneId || '—'} ·{' '}
              {formatDeviceVisibilitySummary(
                currentInPagePushAd.mobileEnabled,
                currentInPagePushAd.desktopEnabled
              )}
            </div>
            <div className="text-[11px] text-slate-600">
              Browser state: <strong>{inPageRuntime?.detail || 'Visit any public article/page in this browser to record live load check.'}</strong>
            </div>
          </div>

          {/* In-Article Summary */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="font-bold text-slate-900 flex items-center justify-between gap-2">
              <span>3. In-Article Ads</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                  renderableInArticleCount > 0 && settings.masterEnabled
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {enabledInArticleCount === 0
                  ? '0 Active'
                  : renderableInArticleCount === enabledInArticleCount
                  ? `${renderableInArticleCount}/${enabledInArticleCount} Active Ready`
                  : `${renderableInArticleCount}/${enabledInArticleCount} Ready`}
              </span>
            </div>
            <div className="text-[11px] text-slate-600 font-mono">
              Active placements: {renderableInArticleCount} ({renderableInArticleCount > 0 ? `After ${readyParagraphSummary}` : 'None'})
            </div>
            <div className="text-[11px] text-slate-600">
              {autoDisabledSlotsOnLoad.length > 0
                ? `${autoDisabledSlotsOnLoad.map((k) => k.toUpperCase()).join(', ')} safely disabled until required URL/code is filled.`
                : 'Inserted strictly between genuine reading paragraphs; short stories skip overflow slots cleanly.'}
            </div>
          </div>
        </div>
      </div>

      {/* Auto-Detected Configuration Repair Banner */}
      {hasAnyMisconfiguration && (
        <div
          data-testid="ads-misconfiguration-repair-banner"
          className="p-5 rounded-2xl bg-amber-50 border-2 border-amber-300 space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <Wrench className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-amber-950">
                Detected Configuration Issues Preventing Reliable Ad Display
              </h3>
              <p className="text-xs text-amber-900">
                Review the items below — fixes update your configuration into the proper Monetag section and save cleanly:
              </p>
            </div>
          </div>

          <ul className="space-y-2 text-xs text-amber-950 pl-1">
            {misplacedAds.hasVignetteTypo123226706 && (
              <li className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white/80 border border-amber-200">
                <span>
                  <strong>Vignette Zone Typo:</strong> Zone ID is saved as <code className="font-mono font-bold">123226706</code> (extra trailing &quot;6&quot;) instead of official Zone <code className="font-mono font-bold">12322670</code>.
                </span>
                <button
                  type="button"
                  onClick={handleFixVignetteTypoAndSave}
                  disabled={isSaving}
                  data-testid="ads-fix-vignette-typo-btn"
                  className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-600 text-white font-bold text-xs cursor-pointer shrink-0 disabled:opacity-50"
                >
                  Fix Zone to 12322670 &amp; Save
                </button>
              </li>
            )}

            {misplacedAds.inPagePushInFooter && (
              <li className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white/80 border border-amber-200">
                <span>
                  <strong>In-Page Push Pasted in Banner Slot:</strong> Monetag In-Page Push (<code className="font-mono font-bold">{misplacedAds.inPagePushInFooter.zoneId || '12322744'}</code>) was pasted into the Footer box. Clear it from the Footer slot while keeping In-Page Push disabled.
                </span>
                <button
                  type="button"
                  onClick={handleMoveInPagePushToProperSection}
                  disabled={isSaving}
                  data-testid="ads-move-inpage-push-btn"
                  className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white font-bold text-xs cursor-pointer shrink-0 disabled:opacity-50"
                >
                  Remove from Footer Banner &amp; Save
                </button>
              </li>
            )}

            {autoDisabledSlotsOnLoad.length > 0 && (
              <li className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white/80 border border-amber-200">
                <span>
                  <strong>Incomplete Slot Safely Disabled:</strong>{' '}
                  {autoDisabledSlotsOnLoad.map((k) => k.toUpperCase()).join(', ')} had empty required fields (Direct Link URL or ad code) and was automatically switched OFF while complete slots stay active. Click <strong>Save Unsaved Changes</strong> to sync this repair to Firestore.
                </span>
              </li>
            )}

            {misplacedAds.incompleteInArticleSlots.length > 0 && (
              <li className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white/80 border border-amber-200">
                <span>
                  <strong>Incomplete Enabled In-Article Slots:</strong>{' '}
                  {misplacedAds.incompleteInArticleSlots.map((k) => k.toUpperCase()).join(', ')} switched ON with blank Direct Link Card or Ad Code fields (scroll to Section 3 below to complete or disable).
                </span>
              </li>
            )}

            {misplacedAds.duplicateInArticleCards.map((dup, idx) => (
              <li key={`dup-${idx}`} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white/80 border border-amber-200">
                <span>
                  <strong>Duplicate In-Article Card Copy ({dup.slots.map((s) => s.toUpperCase()).join(' &amp; ')}):</strong>{' '}
                  Both slots display identical headline (<code className="font-mono">{dup.headline}</code>) and destination URL. Update one slot&apos;s headline/CTA in Section 3 if you want readers to see varied promos.
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ==================== SECTION 1: MONETAG VIGNETTE BANNER ==================== */}
      <div
        data-testid="ads-vignette-manager"
        className="bg-white p-6 rounded-2xl border-2 border-indigo-200/80 shadow-sm space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-700 uppercase tracking-wider">
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Format 1 · Monetag Vignette Integration</span>
            </div>
            <h3 className="text-base font-extrabold text-slate-900 mt-0.5 flex items-center gap-2 flex-wrap">
              <span>Monetag Vignette Banner</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                  vignetteConfigReady && settings.masterEnabled
                    ? 'bg-emerald-100 text-emerald-800'
                    : currentVignetteAd.enabled
                    ? 'bg-amber-100 text-amber-900'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {vignetteConfigReady && settings.masterEnabled
                  ? 'CONFIG SAVED · READY'
                  : currentVignetteAd.enabled && !settings.masterEnabled
                  ? 'PAUSED · MASTER SWITCH OFF'
                  : currentVignetteAd.enabled
                  ? 'ENABLED · CHECK ZONE / SCRIPT URL'
                  : 'DISABLED'}
              </span>
              {vignetteRuntime && (
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border ${
                    vignetteRuntime.scriptStatus === 'loaded'
                      ? 'bg-sky-50 text-sky-800 border-sky-200'
                      : vignetteRuntime.scriptStatus === 'error'
                      ? 'bg-rose-50 text-rose-800 border-rose-200'
                      : 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  {vignetteRuntime.scriptStatus === 'loaded'
                    ? 'Runtime: Script loaded (delivery by Monetag)'
                    : vignetteRuntime.scriptStatus === 'error'
                    ? 'Runtime: Script blocked/errored'
                    : vignetteRuntime.scriptStatus === 'suppressed_preview'
                    ? 'Runtime: Paused on preview host'
                    : `Runtime: ${vignetteRuntime.scriptStatus}`}
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 max-w-3xl">
              Loads the Monetag Vignette overlay once per active session across public pages without blocking links or running inside <code className="font-mono">/admin</code>. Monetag controls when and how often the vignette appears.
            </p>
          </div>

          <button
            type="button"
            onClick={() => updateVignetteAd({ enabled: !currentVignetteAd.enabled })}
            data-testid="ads-vignette-enable-toggle"
            className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 transition-all cursor-pointer self-start sm:self-center shrink-0 ${
              currentVignetteAd.enabled
                ? 'bg-emerald-600 text-white shadow-xs hover:bg-emerald-500'
                : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
            }`}
          >
            {currentVignetteAd.enabled ? (
              <>
                <ToggleRight className="w-4 h-4" aria-hidden="true" />
                <span>Vignette Enabled</span>
              </>
            ) : (
              <>
                <ToggleLeft className="w-4 h-4" aria-hidden="true" />
                <span>Vignette Disabled</span>
              </>
            )}
          </button>
        </div>

        {vignetteValidation.warnings.map((warn, idx) => (
          <div
            key={idx}
            className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{warn}</span>
          </div>
        ))}

        {(vignetteValidationError || vignetteValidation.errors.length > 0) && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{vignetteValidationError || vignetteValidation.errors[0]}</span>
          </div>
        )}

        {/* Collapsible Script Snippet Extractor for Vignette */}
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-700">
              Want to paste the full Monetag Vignette &lt;script&gt; block directly?
            </span>
            <button
              type="button"
              onClick={() => {
                setVignetteValidationError(null);
                setShowVignetteSnippetParser((prev) => !prev);
              }}
              className="text-[11px] font-bold text-indigo-700 hover:text-indigo-600 underline cursor-pointer"
            >
              {showVignetteSnippetParser ? 'Hide Snippet Paste Box' : 'Paste <script> Snippet to Auto-Fill'}
            </button>
          </div>
          {showVignetteSnippetParser && (
            <div className="space-y-2 pt-1">
              <textarea
                rows={3}
                value={vignetteSnippetDraft}
                onChange={(e) => setVignetteSnippetDraft(e.target.value)}
                data-testid="ads-vignette-snippet-paste"
                placeholder={`<script>(function(s){s.dataset.zone='12322670',s.src='https://n6wxm.com/vignette.min.js'})(...)</script>`}
                className="w-full p-2.5 font-mono text-xs border border-slate-300 rounded-lg bg-slate-900 text-teal-300 focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                onClick={handleApplyVignetteSnippet}
                data-testid="ads-vignette-snippet-apply"
                className="px-3 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-600 text-white text-xs font-bold cursor-pointer"
              >
                Extract Zone ID &amp; Script URL
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
          <div className="space-y-1.5">
            <label htmlFor="ads-vignette-zone" className="block text-xs font-bold text-slate-700">
              Monetag Zone ID
            </label>
            <input
              id="ads-vignette-zone"
              data-testid="ads-vignette-zone-input"
              type="text"
              inputMode="numeric"
              value={currentVignetteAd.zoneId}
              onChange={(e) =>
                updateVignetteAd({ zoneId: e.target.value.replace(/\D/g, '').slice(0, 20) })
              }
              placeholder={`e.g. ${VERIFIED_MONETAG_PRESETS.vignette.zoneId}`}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="ads-vignette-url" className="block text-xs font-bold text-slate-700">
                Monetag Vignette Script URL (HTTPS)
              </label>
              <button
                type="button"
                onClick={() =>
                  updateVignetteAd({
                    zoneId: VERIFIED_MONETAG_PRESETS.vignette.zoneId,
                    scriptUrl: VERIFIED_MONETAG_PRESETS.vignette.scriptUrl
                  })
                }
                className="text-[11px] font-semibold text-teal-700 hover:text-teal-600 underline cursor-pointer"
              >
                Fill Verified Preset ({VERIFIED_MONETAG_PRESETS.vignette.zoneId})
              </button>
            </div>
            <input
              id="ads-vignette-url"
              data-testid="ads-vignette-script-input"
              type="url"
              value={currentVignetteAd.scriptUrl}
              onChange={(e) => updateVignetteAd({ scriptUrl: e.target.value })}
              placeholder={VERIFIED_MONETAG_PRESETS.vignette.scriptUrl}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={currentVignetteAd.desktopEnabled}
                  onChange={(e) => updateVignetteAd({ desktopEnabled: e.target.checked })}
                  className="w-3.5 h-3.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <Monitor className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                <span>Desktop</span>
              </label>

              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={currentVignetteAd.mobileEnabled}
                  onChange={(e) => updateVignetteAd({ mobileEnabled: e.target.checked })}
                  className="w-3.5 h-3.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <Smartphone className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                <span>Mobile</span>
              </label>

              <span className="text-[11px] text-slate-500">
                {formatDeviceVisibilitySummary(
                  currentVignetteAd.mobileEnabled,
                  currentVignetteAd.desktopEnabled
                )}
              </span>
            </div>

            <button
              type="button"
              onClick={handleValidatedVignetteSave}
              disabled={isSaving}
              data-testid="ads-vignette-save"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-teal-700 hover:bg-teal-600 text-white shadow-xs cursor-pointer transition-colors disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Save Vignette Settings</span>
                </>
              )}
            </button>
          </div>
        </div>

        {vignetteStatus && (
          <div
            data-testid="ads-vignette-status"
            role="status"
            className={`p-3 rounded-xl border text-xs flex items-center gap-2 font-semibold ${
              vignetteStatus.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {vignetteStatus.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
            )}
            <span>{vignetteStatus.text}</span>
          </div>
        )}
      </div>

      {/* ==================== SECTION 2: MONETAG IN-PAGE PUSH ==================== */}
      <InArticleAdManagerSection
        sectionFilter="in_page_push"
        masterEnabled={settings.masterEnabled}
        runtimeTelemetry={runtimeTelemetry}
        inPagePushStatus={inPagePushStatus}
        inArticleAds={currentInArticleAds}
        globalScripts={currentGlobalScripts}
        inPagePushAd={currentInPagePushAd}
        onclickAd={currentOnclickAd}
        isSaving={isSaving}
        onUpdateSlot={updateInArticleSlot}
        onSaveSlot={(slotKey) =>
          persistCurrentSettingsSection(
            slotKey === 'slot1'
              ? 'In-Article Ad Slot 1'
              : slotKey === 'slot2'
              ? 'In-Article Ad Slot 2'
              : 'In-Article Ad Slot 3'
          )
        }
        onUpdateInPagePush={updateInPagePushAd}
        onSaveInPagePush={() => persistCurrentSettingsSection('Monetag In-Page Push')}
        onUpdateGlobalScripts={updateGlobalScripts}
        onSaveGlobalScripts={() => persistCurrentSettingsSection('Global Site-Wide Scripts')}
      />

      {/* ==================== SECTION 3: IN-ARTICLE ADS (SLOTS 1–3) ==================== */}
      <div className="space-y-3" data-testid="ads-in-article-section-group">
        <div className="px-1">
          <span className="text-[11px] font-bold text-teal-700 uppercase tracking-wider">
            Format 3 · In-Article Advertising (Between Article Paragraphs)
          </span>
          <h3 className="text-base font-extrabold text-slate-900">
            In-Article Ad Slots 1, 2 &amp; 3
          </h3>
          <p className="text-xs text-slate-500">
            Configure each slot independently with Monetag Direct Link cards or Native HTML/JS banner code. Placed cleanly between real paragraphs without mutating article text or SEO metadata.
          </p>
        </div>

        <InArticleAdManagerSection
          sectionFilter="in_article"
          masterEnabled={settings.masterEnabled}
          runtimeTelemetry={runtimeTelemetry}
          slotSaveStatuses={slotSaveStatuses}
          autoDisabledSlots={autoDisabledSlotsOnLoad}
          duplicateWarningBySlot={duplicateWarningBySlot}
          inArticleAds={currentInArticleAds}
          globalScripts={currentGlobalScripts}
          inPagePushAd={currentInPagePushAd}
          onclickAd={currentOnclickAd}
          isSaving={isSaving}
          onUpdateSlot={updateInArticleSlot}
          onSaveSlot={(slotKey) =>
            persistCurrentSettingsSection(
              slotKey === 'slot1'
                ? 'In-Article Ad Slot 1'
                : slotKey === 'slot2'
                ? 'In-Article Ad Slot 2'
                : 'In-Article Ad Slot 3'
            )
          }
          onUpdateGlobalScripts={updateGlobalScripts}
          onSaveGlobalScripts={() => persistCurrentSettingsSection('Global Site-Wide Scripts')}
        />
      </div>

      {/* ==================== COLLAPSIBLE ADDITIONAL PLACEMENTS & LAYOUT SETTINGS ==================== */}
      <div className="bg-slate-50/90 rounded-2xl border border-slate-200 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAdditionalPlacements((prev) => !prev)}
          data-testid="ads-additional-placements-toggle"
          className="w-full px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-100/80 transition-colors cursor-pointer"
        >
          <div>
            <div className="text-sm font-extrabold text-slate-800">
              Additional Placements, Site Verification &amp; Layout Sizing (Optional)
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Expand to adjust Lesson Preparation Ads (In-Page Push 12322744), Footer Banner, Homepage In-Feed slots, Onclick opt-in, site ownership &lt;meta name=&quot;monetag&quot;&gt; verification tags, or container sizing.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 shrink-0">
            {showAdditionalPlacements ? (
              <>
                <ChevronUp className="w-4 h-4" />
                <span>Hide</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-4 h-4" />
                <span>Expand</span>
              </>
            )}
          </span>
        </button>

        {showAdditionalPlacements && (
          <div className="p-6 pt-2 space-y-6 border-t border-slate-200">
            {/* Advertisement Display Settings Panel */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-teal-700 uppercase tracking-wider">
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Layout &amp; Sizing Controls</span>
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 mt-0.5">
                    Advertisement Display Settings
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Adjust advertisement container width, height, maximum width, and spacing without altering ad scripts or distorting banner image aspect ratios.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleResetDisplayDefaults}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset to Default</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={isSaving}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-teal-700 hover:bg-teal-600 text-white shadow-xs cursor-pointer transition-colors disabled:opacity-50"
                  >
                    {isSaving ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-3.5 h-3.5" />
                        <span>Save Changes</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Sliders & +/- Numeric Controls */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                <DisplayNumericControl
                  id="ads-container-width-percent"
                  label="Container Width"
                  description="Percentage width of the ad slot container."
                  value={displaySettings.containerWidthPercent}
                  min={ADS_DISPLAY_LIMITS.containerWidthPercent.min}
                  max={ADS_DISPLAY_LIMITS.containerWidthPercent.max}
                  step={ADS_DISPLAY_LIMITS.containerWidthPercent.step}
                  unit="%"
                  onChange={(val) => updateDisplaySetting('containerWidthPercent', val)}
                />

                <DisplayNumericControl
                  id="ads-max-width-px"
                  label="Maximum Area Width"
                  description="Caps the ad container width on wide screens."
                  value={displaySettings.maxWidthPx}
                  min={ADS_DISPLAY_LIMITS.maxWidthPx.min}
                  max={ADS_DISPLAY_LIMITS.maxWidthPx.max}
                  step={ADS_DISPLAY_LIMITS.maxWidthPx.step}
                  unit="px"
                  onChange={(val) => updateDisplaySetting('maxWidthPx', val)}
                />

                <DisplayNumericControl
                  id="ads-container-height-px"
                  label="Container Height"
                  description="Max banner height & ad area vertical size."
                  value={displaySettings.containerHeightPx}
                  min={ADS_DISPLAY_LIMITS.containerHeightPx.min}
                  max={ADS_DISPLAY_LIMITS.containerHeightPx.max}
                  step={ADS_DISPLAY_LIMITS.containerHeightPx.step}
                  unit="px"
                  onChange={(val) => updateDisplaySetting('containerHeightPx', val)}
                />

                <DisplayNumericControl
                  id="ads-margin-y-px"
                  label="Vertical Margin"
                  description="Top & bottom outer space around ad containers."
                  value={displaySettings.marginY}
                  min={ADS_DISPLAY_LIMITS.marginY.min}
                  max={ADS_DISPLAY_LIMITS.marginY.max}
                  step={ADS_DISPLAY_LIMITS.marginY.step}
                  unit="px"
                  onChange={(val) => updateDisplaySetting('marginY', val)}
                />

                <DisplayNumericControl
                  id="ads-margin-x-px"
                  label="Horizontal Margin"
                  description="Left & right outer inset around ads."
                  value={displaySettings.marginX}
                  min={ADS_DISPLAY_LIMITS.marginX.min}
                  max={ADS_DISPLAY_LIMITS.marginX.max}
                  step={ADS_DISPLAY_LIMITS.marginX.step}
                  unit="px"
                  onChange={(val) => updateDisplaySetting('marginX', val)}
                />

                <DisplayNumericControl
                  id="ads-padding-px"
                  label="Inner Padding"
                  description="Breathing room inside the advertisement card."
                  value={displaySettings.paddingPx}
                  min={ADS_DISPLAY_LIMITS.paddingPx.min}
                  max={ADS_DISPLAY_LIMITS.paddingPx.max}
                  step={ADS_DISPLAY_LIMITS.paddingPx.step}
                  unit="px"
                  onChange={(val) => updateDisplaySetting('paddingPx', val)}
                />
              </div>

              {(displaySettings.containerWidthPercent < 70 || displaySettings.maxWidthPx < 480) && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong>Narrow Width Notice:</strong> Container Width ({displaySettings.containerWidthPercent}%) / Max Width ({displaySettings.maxWidthPx}px) is very compact. Recommended defaults: 90–100% width and 728–970px max width.
                  </span>
                </div>
              )}

              {/* Live Responsive Preview Before Saving */}
              <div className="rounded-xl border border-slate-200 bg-slate-100/80 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                    <Eye className="w-4 h-4 text-teal-700" />
                    <span>Live Preview Before Saving</span>
                    <span className="text-[11px] font-mono text-slate-500 font-normal">
                      ({displaySettings.containerWidthPercent}% · max {displaySettings.maxWidthPx}px · h {displaySettings.containerHeightPx}px)
                    </span>
                  </div>

                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
                    {(
                      [
                        { id: 'desktop', label: 'Desktop', icon: Monitor },
                        { id: 'tablet', label: 'Tablet', icon: Tablet },
                        { id: 'mobile', label: 'Mobile', icon: Smartphone }
                      ] as const
                    ).map((vp) => {
                      const Icon = vp.icon;
                      const active = previewViewport === vp.id;
                      return (
                        <button
                          key={vp.id}
                          type="button"
                          onClick={() => setPreviewViewport(vp.id)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                            active
                              ? 'bg-slate-900 text-white'
                              : 'text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{vp.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="w-full overflow-x-auto bg-white rounded-xl border border-slate-200 p-3">
                  <div
                    className="mx-auto border border-dashed border-slate-300 rounded-lg bg-slate-50/70 transition-all overflow-hidden"
                    style={{ width: `${previewFrameWidth}px`, maxWidth: '100%' }}
                  >
                    <div
                      className="mx-auto max-w-full transition-all"
                      style={{
                        width: `${displaySettings.containerWidthPercent}%`,
                        maxWidth: `${displaySettings.maxWidthPx}px`,
                        marginTop: `${displaySettings.marginY}px`,
                        marginBottom: `${displaySettings.marginY}px`,
                        paddingLeft: `clamp(0px, ${displaySettings.marginX}px, 12%)`,
                        paddingRight: `clamp(0px, ${displaySettings.marginX}px, 12%)`
                      }}
                    >
                      <div
                        className="bg-slate-50 border border-slate-200 rounded-xl shadow-2xs overflow-hidden flex flex-col"
                        style={{
                          padding: `${displaySettings.paddingPx}px`,
                          minHeight: `${displaySettings.containerHeightPx}px`
                        }}
                      >
                        <div className="shrink-0 flex items-center justify-between pb-1.5 mb-2 border-b border-slate-200/70 text-[10px] text-slate-500 font-semibold uppercase tracking-wider">
                          <span className="flex items-center gap-1">
                            <Sparkles className="w-3 h-3 text-amber-500" />
                            <span>{settings.aboveFooterAd.label || 'Sponsored Content'}</span>
                          </span>
                          <span className="text-[9px] bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded font-mono">
                            AD
                          </span>
                        </div>

                        {previewSampleBanner ? (
                          <div className="flex-1 flex justify-center items-center w-full">
                            <img
                              src={previewSampleBanner}
                              alt="Live Ad Size Preview"
                              className="w-auto max-w-full h-auto object-contain mx-auto rounded-lg"
                              style={{
                                maxHeight: `${Math.max(40, displaySettings.containerHeightPx - displaySettings.paddingPx * 2 - 28)}px`
                              }}
                            />
                          </div>
                        ) : (
                          <div
                            className="flex-1 w-full rounded-lg border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-center px-4 py-3 text-slate-500"
                            style={{
                              minHeight: `${Math.max(44, displaySettings.containerHeightPx - displaySettings.paddingPx * 2 - 34)}px`
                            }}
                          >
                            <span className="text-xs font-bold text-slate-700">
                              Container Preview ({previewViewport})
                            </span>
                            <span className="text-[11px] text-slate-500 mt-0.5">
                              Width {displaySettings.containerWidthPercent}% · Max {displaySettings.maxWidthPx}px · Height {displaySettings.containerHeightPx}px
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Placement 2: Above Website Footer (Below Post Ads) */}
            <AdPlacementCard
              placementTitle="2. Above Website Footer"
              placementDescription="Footer advertising position displayed above the bottom website footer when a custom banner image or footer-sized HTML banner is configured (collapses cleanly when empty)."
              config={settings.aboveFooterAd}
              onChange={updateAboveFooter}
            />

            {/* Homepage In-Feed Ads */}
            <HomepageInFeedAdManagerSection
              homepageInFeedAds={currentHomepageInFeedAds}
              isSaving={isSaving}
              onUpdateSlot={updateHomepageInFeedSlot}
              onSaveSlot={(slotKey) =>
                persistCurrentSettingsSection(
                  slotKey === 'slot1'
                    ? 'Homepage In-Feed Ad Slot 1'
                    : slotKey === 'slot2'
                    ? 'Homepage In-Feed Ad Slot 2'
                    : 'Homepage In-Feed Ad Slot 3'
                )
              }
            />

            {/* Lesson Preparation Ads (In-Page Push 12322744 + Non-Intrusive Display Slots) */}
            <LessonPlanAdManagerSection
              lessonPlanAds={currentLessonPlanAds}
              masterEnabled={settings.masterEnabled}
              runtimeEntry={runtimeTelemetry.lessonPlanInPagePush}
              isSaving={isSaving}
              onUpdateSlot={updateLessonPlanSlot}
              onSaveSlot={(slotKey) =>
                persistCurrentSettingsSection(
                  slotKey === 'top'
                    ? 'Lesson Preparation Top Ad Slot'
                    : 'Lesson Preparation Bottom Ad Slot'
                )
              }
              onUpdateInPagePush={updateLessonPlanInPagePush}
              onSaveInPagePush={() =>
                persistCurrentSettingsSection('Lesson Preparation In-Page Push')
              }
            />

            {/* Onclick Opt-In & Global Head Verification Scripts */}
            <InArticleAdManagerSection
              sectionFilter="advanced_global"
              masterEnabled={settings.masterEnabled}
              inArticleAds={currentInArticleAds}
              globalScripts={currentGlobalScripts}
              inPagePushAd={currentInPagePushAd}
              onclickAd={currentOnclickAd}
              isSaving={isSaving}
              onUpdateSlot={updateInArticleSlot}
              onSaveSlot={(slotKey) =>
                persistCurrentSettingsSection(
                  slotKey === 'slot1'
                    ? 'In-Article Ad Slot 1'
                    : slotKey === 'slot2'
                    ? 'In-Article Ad Slot 2'
                    : 'In-Article Ad Slot 3'
                )
              }
              onUpdateOnclick={updateOnclickAd}
              onSaveOnclick={() => persistCurrentSettingsSection('Monetag Onclick')}
              onUpdateGlobalScripts={updateGlobalScripts}
              onSaveGlobalScripts={() => persistCurrentSettingsSection('Global Site-Wide Scripts')}
            />
          </div>
        )}
      </div>

      {/* Security & Sandbox Info */}
      <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex items-start space-x-3 text-xs text-slate-600">
        <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold text-slate-800">Security &amp; Sandboxing: </span>
          <span>
            Ad configurations can only be modified by the authorized administrator ({user?.email || 'twizerefelix90@gmail.com'}). Scripts never run inside /admin and execute safely on public pages only.
          </span>
        </div>
      </div>
    </div>
  );
};

// Sub-component for individual placement card
interface AdPlacementCardProps {
  placementTitle: string;
  placementDescription: string;
  config: AdSlotConfig;
  onChange: (patch: Partial<AdSlotConfig>) => void;
}

const AdPlacementCard: React.FC<AdPlacementCardProps> = ({
  placementTitle,
  placementDescription,
  config,
  onChange
}) => {
  const hasBannerReady =
    config.type === 'banner' && isSafeAdAssetOrClickUrl(config.imageUrl);
  const bareDirectLink = useMemo(
    () => extractBareSafeDirectLinkUrl(config.code || ''),
    [config.code]
  );
  const hasCodeReady =
    config.type === 'code' && !bareDirectLink && hasRenderableAdCode(config.code);
  const isReadyToRender = config.enabled && (hasBannerReady || hasCodeReady);
  const needsConfiguration = config.enabled && !isReadyToRender;
  const codeAnalysis = useMemo(
    () => analyzeAdCodeSnippet(config.code || ''),
    [config.code]
  );

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
      {/* Placement Header & Enable Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h4 className="text-base font-bold text-slate-900 flex items-center gap-2 flex-wrap">
            <span>{placementTitle}</span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                isReadyToRender
                  ? 'bg-emerald-100 text-emerald-800'
                  : needsConfiguration
                  ? 'bg-amber-100 text-amber-900'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {isReadyToRender
                ? hasBannerReady
                  ? 'ACTIVE · BANNER READY'
                  : 'ACTIVE · CODE READY'
                : needsConfiguration
                ? config.type === 'banner'
                  ? 'ENABLED · NEEDS BANNER URL'
                  : 'ENABLED · NEEDS AD CODE'
                : 'DISABLED'}
            </span>
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">{placementDescription}</p>
        </div>

        <button
          type="button"
          onClick={() => onChange({ enabled: !config.enabled })}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center space-x-1.5 transition-all cursor-pointer self-start sm:self-center ${
            config.enabled
              ? 'bg-emerald-600 text-white shadow-2xs'
              : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
          }`}
        >
          {config.enabled ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Placement Enabled</span>
            </>
          ) : (
            <>
              <ToggleLeft className="w-3.5 h-3.5" />
              <span>Placement Disabled</span>
            </>
          )}
        </button>
      </div>

      {needsConfiguration && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            This placement is switched <strong>ON</strong>, but no{' '}
            {config.type === 'banner' ? 'valid HTTPS banner image URL' : 'advertising script/HTML code'}{' '}
            is currently entered. Public pages hide empty containers until you add your code or banner URL and click <strong>Save Ads Settings</strong>.
          </span>
        </div>
      )}

      {/* Ad Format Selector */}
      <div className="space-y-3">
        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
          Ad Format Type:
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md">
          <button
            type="button"
            onClick={() => onChange({ type: 'banner' })}
            className={`p-3 rounded-xl border text-xs font-bold inline-flex items-center space-x-2 transition-all cursor-pointer ${
              config.type === 'banner'
                ? 'border-teal-600 bg-teal-50 text-teal-900 shadow-2xs ring-1 ring-teal-600'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <ImageIcon className="w-4 h-4 text-teal-600" />
            <span>Image Banner (Clickable Link)</span>
          </button>

          <button
            type="button"
            onClick={() => onChange({ type: 'code' })}
            className={`p-3 rounded-xl border text-xs font-bold inline-flex items-center space-x-2 transition-all cursor-pointer ${
              config.type === 'code'
                ? 'border-teal-600 bg-teal-50 text-teal-900 shadow-2xs ring-1 ring-teal-600'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Code className="w-4 h-4 text-teal-600" />
            <span>Custom Script / AdSense / HTML</span>
          </button>
        </div>
      </div>

      {/* Format 1 Fields: Banner */}
      {config.type === 'banner' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
          <div className="space-y-1.5 sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">
              Banner Image URL (HTTPS):
            </label>
            <input
              type="url"
              value={config.imageUrl || ''}
              onChange={(e) => onChange({ imageUrl: e.target.value })}
              placeholder="Enter real HTTPS banner image URL (e.g. 728x90)"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Destination Click URL:
            </label>
            <input
              type="url"
              value={config.linkUrl || ''}
              onChange={(e) => onChange({ linkUrl: e.target.value })}
              placeholder="https://partner-website.com"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Ad Label / Alt Text:
            </label>
            <input
              type="text"
              value={config.altText || ''}
              onChange={(e) => onChange({ altText: e.target.value })}
              placeholder="Sponsor Name / Banner Alt Text"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
            />
          </div>

          {/* Banner Preview */}
          {config.imageUrl && (
            <div className="sm:col-span-2 pt-2 border-t border-slate-200">
              <span className="block text-[11px] font-semibold text-slate-500 mb-1">Banner Preview:</span>
              <div className="p-2 bg-white rounded-lg border border-slate-200 flex justify-center">
                <img 
                  src={config.imageUrl} 
                  alt={config.altText || 'Preview'} 
                  className="max-h-28 object-contain rounded"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Format 2 Fields: Custom Script / Code */}
      {config.type === 'code' && (
        <div className="space-y-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold text-slate-700">
              Paste Ad Embed Code or HTML:
            </label>
            <span className="text-[11px] text-slate-400 font-mono">HTML / JS / Monetag</span>
          </div>
          <textarea
            rows={5}
            value={config.code || ''}
            onChange={(e) => onChange({ code: e.target.value })}
            placeholder={`<!-- Paste Monetag / Partner HTML & Script here -->\n<script async src="https://..."></script>`}
            className="w-full p-3 font-mono text-xs border border-slate-300 rounded-lg bg-slate-900 text-teal-300 focus:ring-2 focus:ring-teal-500"
          />
          {bareDirectLink && (
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Bare Direct Link URLs (<code className="font-mono">{bareDirectLink}</code>) are hidden here so raw URLs do not appear as text. Use HTML/JS banner code here, or use <strong>In-Article Direct Link Ad Cards</strong> in Slots 1–3.
              </span>
            </div>
          )}
          {codeAnalysis.warnings.length > 0 && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{codeAnalysis.warnings[0]}</span>
            </div>
          )}
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Note: Scripts will be executed safely in the dedicated ad slot container for website visitors when ads are enabled.
          </p>
        </div>
      )}
    </div>
  );
};

function normalizeStandardAdConfigForSave(config: AdSlotConfig): AdSlotConfig {
  return normalizeStandardAdSlotConfig(config, DEFAULT_ADS_SETTINGS.aboveFooterAd, true);
}

interface DisplayNumericControlProps {
  id: string;
  label: string;
  description?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  onChange: (nextValue: number) => void;
}

const DisplayNumericControl: React.FC<DisplayNumericControlProps> = ({
  id,
  label,
  description,
  value,
  min,
  max,
  step = 1,
  unit,
  onChange
}) => {
  const [draftInput, setDraftInput] = React.useState<string>(String(value));
  const [isEditingNumber, setIsEditingNumber] = React.useState(false);

  React.useEffect(() => {
    if (!isEditingNumber) {
      setDraftInput(String(value));
    }
  }, [value, isEditingNumber]);

  const clamp = (raw: number) => Math.min(max, Math.max(min, Math.round(raw)));

  const handleDecrement = () => {
    const next = clamp(value - step);
    setDraftInput(String(next));
    onChange(next);
  };

  const handleIncrement = () => {
    const next = clamp(value + step);
    setDraftInput(String(next));
    onChange(next);
  };

  const handleNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setDraftInput(raw);
    if (raw.trim() === '' || raw.trim() === '-') {
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    if (parsed >= min && parsed <= max) {
      onChange(clamp(parsed));
    }
  };

  const commitDraftInput = () => {
    setIsEditingNumber(false);
    if (draftInput.trim() === '' || draftInput.trim() === '-') {
      setDraftInput(String(value));
      return;
    }
    const parsed = Number(draftInput);
    if (!Number.isFinite(parsed)) {
      setDraftInput(String(value));
      return;
    }
    const next = clamp(parsed);
    setDraftInput(String(next));
    onChange(next);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <label htmlFor={id} className="block text-xs font-bold text-slate-900">
            {label}
          </label>
          {description && (
            <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{description}</p>
          )}
        </div>
        <span className="text-xs font-mono font-bold text-slate-700 tabular-nums shrink-0">
          {value}
          {unit}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleDecrement}
          disabled={value <= min}
          aria-label={`Decrease ${label}`}
          className="w-9 h-9 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-teal-600"
        >
          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => {
            const next = clamp(Number(e.target.value));
            setDraftInput(String(next));
            onChange(next);
          }}
          className="flex-1 min-w-0 accent-teal-700 cursor-pointer h-2"
        />

        <button
          type="button"
          onClick={handleIncrement}
          disabled={value >= max}
          aria-label={`Increase ${label}`}
          className="w-9 h-9 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-teal-600"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <div className="flex items-center border border-slate-300 rounded-lg bg-white overflow-hidden shrink-0">
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            value={isEditingNumber ? draftInput : String(value)}
            onFocus={() => {
              setIsEditingNumber(true);
              setDraftInput(String(value));
            }}
            onChange={handleNumberChange}
            onBlur={commitDraftInput}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commitDraftInput();
              }
            }}
            aria-label={`${label} numeric value (${unit})`}
            className="w-16 px-2 py-1.5 text-xs font-mono font-bold text-slate-900 tabular-nums text-right focus:outline-none"
          />
          <span className="px-1.5 py-1.5 text-[11px] font-mono text-slate-500 bg-slate-100 border-l border-slate-200 select-none">
            {unit}
          </span>
        </div>
      </div>
    </div>
  );
};

// --- Merged from src/components/HomepageInFeedAdManagerSection.tsx ---

interface HomepageInFeedAdManagerSectionProps {
  homepageInFeedAds: HomepageInFeedAdsSettings;
  isSaving: boolean;
  onUpdateSlot: (
    slotKey: HomepageInFeedAdSlotKey,
    patch: Partial<HomepageInFeedAdSlotConfig>
  ) => void;
  onSaveSlot: (slotKey: HomepageInFeedAdSlotKey) => Promise<void> | void;
}

const SLOT_METADATA: ReadonlyArray<{
  key: HomepageInFeedAdSlotKey;
  title: string;
  description: string;
}> = [
  {
    key: 'slot1',
    title: '5. Homepage In-Feed Ad Slot 1',
    description:
      'Placed cleanly between published article cards near the top of your Homepage feed (default: after article 4).'
  },
  {
    key: 'slot2',
    title: '6. Homepage In-Feed Ad Slot 2',
    description:
      'Independent middle feed placement positioned between article cards on desktop and mobile (default: after article 8).'
  },
  {
    key: 'slot3',
    title: '7. Homepage In-Feed Ad Slot 3',
    description:
      'Deep homepage feed slot appearing further down between article cards (default: after article 12).'
  }
];

export const HomepageInFeedAdManagerSection: React.FC<HomepageInFeedAdManagerSectionProps> = ({
  homepageInFeedAds,
  isSaving,
  onUpdateSlot,
  onSaveSlot
}) => {
  return (
    <div data-testid="ads-homepage-in-feed-section" className="space-y-6">
      {/* Dedicated Section Header */}
      <div className="bg-gradient-to-r from-teal-950 via-slate-900 to-slate-800 p-6 rounded-2xl text-white shadow-sm border border-slate-700/60">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center space-x-2 px-2.5 py-1 rounded-md bg-teal-500/20 text-teal-200 text-xs font-semibold border border-teal-400/30">
              <LayoutGrid className="w-3.5 h-3.5 text-teal-300" aria-hidden="true" />
              <span>HOMEPAGE IN-FEED ADS</span>
            </div>
            <h3 className="text-lg sm:text-xl font-bold tracking-tight text-white">
              HOMEPAGE IN-FEED ADS
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 max-w-3xl leading-relaxed">
              Manage three independent advertising containers displayed cleanly between article cards on the public Homepage and Category feeds across Desktop and Mobile. Completely independent from Header Ads, Below-Post Ads, and In-Article Slots 1–3, and collapses cleanly when disabled or empty.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-200 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 shrink-0">
            <Monitor className="w-4 h-4 text-teal-300" aria-hidden="true" />
            <Smartphone className="w-4 h-4 text-teal-300" aria-hidden="true" />
            <span className="font-semibold">3 Independent Feed Positions</span>
          </div>
        </div>
      </div>

      {/* Independent Cards for Slot 1, Slot 2, Slot 3 */}
      {SLOT_METADATA.map((meta) => (
        <HomepageInFeedSlotCard
          key={meta.key}
          slotKey={meta.key}
          slot={homepageInFeedAds[meta.key]}
          title={meta.title}
          description={meta.description}
          defaultPosition={DEFAULT_HOMEPAGE_IN_FEED_SLOT_POSITIONS[meta.key]}
          isSaving={isSaving}
          onChange={(patch) => onUpdateSlot(meta.key, patch)}
          onSave={() => onSaveSlot(meta.key)}
        />
      ))}
    </div>
  );
};

interface HomepageInFeedSlotCardProps {
  slotKey: HomepageInFeedAdSlotKey;
  slot: HomepageInFeedAdSlotConfig;
  title: string;
  description: string;
  defaultPosition: number;
  isSaving: boolean;
  onChange: (patch: Partial<HomepageInFeedAdSlotConfig>) => void;
  onSave: () => Promise<void> | void;
}

const HomepageInFeedSlotCard: React.FC<HomepageInFeedSlotCardProps> = ({
  slotKey,
  slot,
  title,
  description,
  defaultPosition,
  isSaving,
  onChange,
  onSave
}) => {
  const [showPreview, setShowPreview] = useState(true);
  const analysis = useMemo(() => analyzeAdCodeSnippet(slot.code), [slot.code]);
  const providerDisplay = getProviderDisplayName(slot.provider, slot.providerLabel);
  const hasSlotCodeReady = hasRenderableAdCode(slot.code);
  const isSlotReadyOnFeed = slot.enabled && hasSlotCodeReady;
  const needsSlotCode = slot.enabled && !hasSlotCodeReady;

  return (
    <div
      data-testid={`ads-homepage-in-feed-${slotKey}-card`}
      className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5"
    >
      {/* Card Header + Enable Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-teal-700 uppercase tracking-wider">
            <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Homepage Feed Placement · After Article {slot.afterPost}</span>
          </div>
          <h4 className="text-base font-bold text-slate-900 mt-0.5 flex items-center gap-2 flex-wrap">
            <span>{title}</span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                isSlotReadyOnFeed
                  ? 'bg-emerald-100 text-emerald-800'
                  : needsSlotCode
                  ? 'bg-amber-100 text-amber-900'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {isSlotReadyOnFeed
                ? 'ACTIVE ON HOMEPAGE'
                : needsSlotCode
                ? 'ENABLED · NEEDS AD CODE'
                : 'DISABLED'}
            </span>
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">{description}</p>
        </div>

        <button
          type="button"
          onClick={() => onChange({ enabled: !slot.enabled })}
          data-testid={`ads-homepage-in-feed-${slotKey}-enable-toggle`}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center space-x-1.5 transition-all cursor-pointer self-start sm:self-center shrink-0 ${
            slot.enabled
              ? 'bg-emerald-600 text-white shadow-2xs'
              : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
          }`}
        >
          {slot.enabled ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Slot Enabled</span>
            </>
          ) : (
            <>
              <ToggleLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Slot Disabled</span>
            </>
          )}
        </button>
      </div>

      {needsSlotCode && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            This slot is switched <strong>ON</strong>, but its advertising code box is currently empty. The homepage hides empty slots cleanly until you paste your {providerDisplay} HTML/script code below and click <strong>Save</strong>.
          </span>
        </div>
      )}

      {/* Controls Grid: Provider, After Article #, Device Targeting, Disclosure Label */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Provider Selector */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <label
            htmlFor={`ads-home-${slotKey}-provider`}
            className="block text-xs font-bold text-slate-800"
          >
            Ad Provider / Network
          </label>
          <select
            id={`ads-home-${slotKey}-provider`}
            data-testid={`ads-homepage-in-feed-${slotKey}-provider`}
            value={slot.provider}
            onChange={(e) => onChange({ provider: e.target.value as AdProviderId })}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white font-semibold text-slate-800 focus:ring-2 focus:ring-teal-500"
          >
            {AD_PROVIDER_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          {slot.provider === 'other' && (
            <input
              type="text"
              maxLength={40}
              value={slot.providerLabel || ''}
              onChange={(e) => onChange({ providerLabel: e.target.value })}
              placeholder="Network name (e.g. AdSense)"
              aria-label={`Custom provider label for homepage ${slotKey}`}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
            />
          )}
        </div>

        {/* Feed Article Position */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={`ads-home-${slotKey}-position`}
              className="block text-xs font-bold text-slate-800"
            >
              Insert After Article #
            </label>
            <span className="text-[10px] font-mono text-slate-500">
              Default: {defaultPosition}
            </span>
          </div>
          <input
            id={`ads-home-${slotKey}-position`}
            data-testid={`ads-homepage-in-feed-${slotKey}-position`}
            type="number"
            min={HOMEPAGE_IN_FEED_POSITION_LIMITS.min}
            max={HOMEPAGE_IN_FEED_POSITION_LIMITS.max}
            value={slot.afterPost}
            onChange={(e) =>
              onChange({
                afterPost: clampHomepageInFeedPosition(e.target.value, defaultPosition)
              })
            }
            className="w-full px-3 py-2 text-xs sm:text-sm font-bold border border-slate-300 rounded-lg bg-white text-slate-900 focus:ring-2 focus:ring-teal-500"
          />
          <p className="text-[11px] text-slate-500 leading-snug">
            Renders cleanly after article card {slot.afterPost} when at least {slot.afterPost} published stories appear in the feed.
          </p>
        </div>

        {/* Device Targeting */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <span className="block text-xs font-bold text-slate-800">Device Visibility</span>
          <div className="space-y-1.5 pt-0.5">
            <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">
              <span className="inline-flex items-center gap-1.5">
                <Monitor className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                <span>Desktop</span>
              </span>
              <input
                type="checkbox"
                checked={slot.desktopEnabled}
                data-testid={`ads-homepage-in-feed-${slotKey}-desktop`}
                onChange={(e) => onChange({ desktopEnabled: e.target.checked })}
                className="w-3.5 h-3.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
            </label>

            <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">
              <span className="inline-flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                <span>Mobile</span>
              </span>
              <input
                type="checkbox"
                checked={slot.mobileEnabled}
                data-testid={`ads-homepage-in-feed-${slotKey}-mobile`}
                onChange={(e) => onChange({ mobileEnabled: e.target.checked })}
                className="w-3.5 h-3.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
            </label>
          </div>
        </div>

        {/* Disclosure Label */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <label
            htmlFor={`ads-home-${slotKey}-label`}
            className="block text-xs font-bold text-slate-800"
          >
            Disclosure Label
          </label>
          <input
            id={`ads-home-${slotKey}-label`}
            data-testid={`ads-homepage-in-feed-${slotKey}-label`}
            type="text"
            maxLength={40}
            value={slot.label || ''}
            onChange={(e) => onChange({ label: e.target.value })}
            placeholder="Advertisement"
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
          />
          <div className="flex flex-wrap gap-1.5">
            {AD_DISCLOSURE_LABEL_OPTIONS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onChange({ label: preset })}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold border cursor-pointer transition-colors ${
                  slot.label === preset
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Ad Code Input */}
      <div className="space-y-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor={`ads-home-${slotKey}-code`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800"
          >
            <Code className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
            <span>Advertising Code ({providerDisplay})</span>
          </label>
          <span className="text-[11px] font-mono text-slate-500">
            HTML / JS Embed / Native Banner
          </span>
        </div>

        <textarea
          id={`ads-home-${slotKey}-code`}
          data-testid={`ads-homepage-in-feed-${slotKey}-code`}
          rows={4}
          value={slot.code}
          onChange={(e) => onChange({ code: e.target.value })}
          placeholder={`<!-- Paste ${providerDisplay} native banner or homepage in-feed script snippet here (OnClick/Popunder tags are blocked automatically) -->`}
          className="w-full p-3 font-mono text-xs border border-slate-300 rounded-lg bg-slate-900 text-teal-300 focus:ring-2 focus:ring-teal-500"
        />

        {analysis.isLikelyGlobalScript && (
          <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              This snippet looks like a global site-wide/head tag. Consider placing site-wide tags in the <strong>Global Site-Wide Ad &amp; Verification Scripts</strong> panel above instead of repeating them in the feed.
            </span>
          </div>
        )}

        {(analysis.hasIntrusivePopunder ||
          analysis.hasUnsafeUrls ||
          analysis.hasBareJavaScript) && (
          <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-800 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{analysis.warnings[0]}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={() => setShowPreview((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-teal-800 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showPreview ? 'Hide Placement Preview' : 'Show Placement Preview'}</span>
          </button>

          <button
            type="button"
            onClick={onSave}
            disabled={isSaving}
            data-testid={`ads-homepage-in-feed-${slotKey}-save`}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-teal-700 hover:bg-teal-600 text-white shadow-xs cursor-pointer transition-colors disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              Save {slotKey === 'slot1' ? 'Feed Slot 1' : slotKey === 'slot2' ? 'Feed Slot 2' : 'Feed Slot 3'}
            </span>
          </button>
        </div>
      </div>

      {/* Placement Live Wireframe Preview */}
      {showPreview && (
        <div
          data-testid={`ads-homepage-in-feed-${slotKey}-preview`}
          className="rounded-xl border border-slate-200 bg-slate-100/80 p-4 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-800">
            <span className="inline-flex items-center gap-1.5">
              <LayoutGrid className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
              <span>Homepage Article Feed Placement Preview</span>
            </span>
            <span className="text-[11px] font-mono font-normal text-slate-500">
              After Article {slot.afterPost} · {providerDisplay} ·{' '}
              {formatDeviceVisibilitySummary(slot.mobileEnabled, slot.desktopEnabled)}
            </span>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 text-xs text-slate-600">
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-600">
              <strong className="text-slate-800">Article Card #{slot.afterPost}:</strong> Headline, summary &amp; thumbnail card renders cleanly above this slot.
            </div>

            {isSlotReadyOnFeed ? (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between pb-1 border-b border-slate-200 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-amber-500" aria-hidden="true" />
                    <span>{slot.label?.trim() || 'Advertisement'}</span>
                  </span>
                  <span className="bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded font-mono text-[9px]">
                    AD · {providerDisplay}
                  </span>
                </div>
                <div className="py-3 px-2 rounded-lg bg-white border border-dashed border-slate-300 text-center text-[11px] text-slate-600">
                  Configured {providerDisplay} feed snippet ready ({slot.code.trim().length} chars ·{' '}
                  {formatDeviceVisibilitySummary(slot.mobileEnabled, slot.desktopEnabled)})
                </div>
              </div>
            ) : (
              <div className="py-2 px-3 rounded-lg bg-slate-50 border border-dashed border-slate-300 text-center text-[11px] text-slate-500">
                Slot currently collapsed cleanly (enable slot and add code above to activate).
              </div>
            )}

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-600">
              <strong className="text-slate-800">Article Card #{slot.afterPost + 1}:</strong> Next story card continues seamlessly below with zero overlap.
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// --- Merged from src/components/LessonPlanAdManagerSection.tsx ---

interface LessonPlanAdManagerSectionProps {
  lessonPlanAds: LessonPlanAdsSettings;
  masterEnabled: boolean;
  runtimeEntry?: AdRuntimeEntry;
  isSaving: boolean;
  onUpdateSlot: (
    slotKey: LessonPlanAdSlotKey,
    patch: Partial<LessonPlanAdSlotConfig>
  ) => void;
  onSaveSlot: (slotKey: LessonPlanAdSlotKey) => Promise<void> | void;
  onUpdateInPagePush: (patch: Partial<LessonPlanInPagePushConfig>) => void;
  onSaveInPagePush: () => Promise<void> | void;
}

const SLOT_META: ReadonlyArray<{
  key: LessonPlanAdSlotKey;
  title: string;
  locationLabel: string;
  description: string;
}> = [
  {
    key: 'top',
    title: 'Lesson Preparation Ad Slot 1 — Top Banner',
    locationLabel: 'Near Top of Workspace (Below Navigation Bar)',
    description:
      'Displayed neatly beneath the Lesson Preparation navigation bar and above the language selector & form. Never covers navigation, inputs, or tables.'
  },
  {
    key: 'bottom',
    title: 'Lesson Preparation Ad Slot 2 — Bottom Banner (Optional)',
    locationLabel: 'After Form / Before Final Export & Save Controls',
    description:
      'Optional second non-intrusive display banner shown below the Teaching Stages & Self-Evaluation sections, just above the final Print/Preview/Save action bar.'
  }
];

function getInPagePushRuntimeBadge(params: {
  masterEnabled: boolean;
  enabled: boolean;
  runtimeEntry?: AdRuntimeEntry;
}): { label: string; toneClass: string; detail: string } {
  const { masterEnabled, enabled, runtimeEntry } = params;

  if (!masterEnabled) {
    return {
      label: 'Paused (Master Ads Switch OFF)',
      toneClass: 'bg-slate-100 text-slate-700 border-slate-200',
      detail: 'Turn on the Master Ads Switch in Ads Management to allow Lesson Preparation In-Page Push to run.'
    };
  }
  if (!enabled) {
    return {
      label: 'Disabled',
      toneClass: 'bg-slate-100 text-slate-600 border-slate-200',
      detail: 'Lesson Preparation In-Page Push is turned off by admin.'
    };
  }

  switch (runtimeEntry?.scriptStatus) {
    case 'loaded':
      return {
        label: 'Script Loaded — Impressions Tracked in Monetag',
        toneClass: 'bg-emerald-100 text-emerald-900 border-emerald-200',
        detail:
          runtimeEntry.detail ||
          'Monetag script loaded successfully. Script load alone does not confirm an ad impression or revenue.'
      };
    case 'loading':
      return {
        label: 'Loading Script...',
        toneClass: 'bg-sky-100 text-sky-900 border-sky-200',
        detail: runtimeEntry.detail || 'Fetching Monetag In-Page Push script...'
      };
    case 'error':
      return {
        label: 'Script Failed / Blocked',
        toneClass: 'bg-rose-100 text-rose-900 border-rose-200',
        detail:
          runtimeEntry.detail ||
          'Script failed to load (may be blocked by an ad blocker, browser privacy setting, or network error).'
      };
    case 'suppressed_preview':
      return {
        label: 'Paused on Preview/Localhost (Active on Live Domain)',
        toneClass: 'bg-amber-100 text-amber-900 border-amber-200',
        detail:
          runtimeEntry.detail ||
          'Third-party ad scripts pause on localhost/preview iframe hosts and execute automatically on the live production domain.'
      };
    case 'suppressed_admin':
      return {
        label: 'Paused in /admin',
        toneClass: 'bg-slate-100 text-slate-700 border-slate-200',
        detail: 'Ad scripts never run inside the Admin Dashboard.'
      };
    case 'suppressed_device':
      return {
        label: 'Hidden on Current Device',
        toneClass: 'bg-amber-50 text-amber-800 border-amber-200',
        detail: runtimeEntry.detail || 'Disabled for the active viewport width.'
      };
    case 'master_off':
      return {
        label: 'Paused (Master Ads Switch OFF)',
        toneClass: 'bg-slate-100 text-slate-700 border-slate-200',
        detail: 'Master Ads Switch is turned off.'
      };
    case 'disabled':
      return {
        label: 'Disabled',
        toneClass: 'bg-slate-100 text-slate-600 border-slate-200',
        detail: 'Disabled in Lesson Preparation Ads settings.'
      };
    default:
      return {
        label: 'Ready (Visit /create to Load)',
        toneClass: 'bg-teal-50 text-teal-900 border-teal-200',
        detail:
          'Configured for Lesson Preparation (/create & /saved). Script executes when a visitor opens Lesson Preparation on the live domain.'
      };
  }
}

export const LessonPlanAdManagerSection: React.FC<LessonPlanAdManagerSectionProps> = ({
  lessonPlanAds,
  masterEnabled,
  runtimeEntry,
  isSaving,
  onUpdateSlot,
  onSaveSlot,
  onUpdateInPagePush,
  onSaveInPagePush
}) => {
  const inPagePushConfig = {
    ...DEFAULT_LESSON_PLAN_IN_PAGE_PUSH_CONFIG,
    ...(lessonPlanAds.inPagePush || {})
  };
  const runtimeBadge = getInPagePushRuntimeBadge({
    masterEnabled,
    enabled: inPagePushConfig.enabled,
    runtimeEntry
  });
  const isBlockedZoneTyped =
    inPagePushConfig.zoneId === VERIFIED_MONETAG_PRESETS.onclick.zoneId ||
    inPagePushConfig.zoneId === VERIFIED_MONETAG_PRESETS.vignette.zoneId;
  const isScriptUrlSafe = Boolean(
    inPagePushConfig.scriptUrl &&
      isSafeAdScriptUrl(inPagePushConfig.scriptUrl, { allowAuthorizedInPagePush: true })
  );

  return (
    <div data-testid="ads-lesson-plan-section" className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-950 via-slate-900 to-slate-800 p-6 rounded-2xl text-white shadow-sm border border-slate-700/60">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center space-x-2 px-2.5 py-1 rounded-md bg-emerald-500/20 text-emerald-200 text-xs font-semibold border border-emerald-400/30">
              <BookOpenCheck className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
              <span>LESSON PREPARATION ADS</span>
            </div>
            <h3 className="text-lg sm:text-xl font-bold tracking-tight text-white">
              Lesson Preparation Monetization (Restricted to /create &amp; /saved)
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 max-w-3xl leading-relaxed">
              Independent monetization controls for the Lesson Preparation workspace (<code className="font-mono text-emerald-200">/create</code> &amp; <code className="font-mono text-emerald-200">/saved</code>). Monetag In-Page Push (Zone <code className="font-mono text-emerald-200">{VERIFIED_MONETAG_PRESETS.inPagePush.zoneId}</code>) is isolated strictly to Lesson Preparation and cleaned up automatically when leaving. All placements are excluded from Print, PDF, and Word exports.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-200 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 shrink-0">
            <ShieldCheck className="w-4 h-4 text-emerald-300" aria-hidden="true" />
            <span className="font-semibold">Popunder &amp; OnClick Blocked</span>
          </div>
        </div>
      </div>

      {/* Dedicated Monetag In-Page Push — Lesson Preparation Only Card */}
      <div
        data-testid="ads-lesson-plan-in-page-push-card"
        className="bg-white p-5 sm:p-6 rounded-2xl border-2 border-emerald-200 shadow-sm space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Dedicated Lesson Preparation Placement · Global Disabled</span>
            </span>
            <h4 className="text-base font-bold text-slate-900 flex items-center gap-2 flex-wrap">
              <span>Monetag In-Page Push — Lesson Preparation Only</span>
              <span
                data-testid="ads-lesson-plan-in-page-push-zone-badge"
                className="text-[10px] px-2 py-0.5 rounded-full font-mono font-bold bg-emerald-50 text-emerald-800 border border-emerald-200"
              >
                Zone {inPagePushConfig.zoneId || VERIFIED_MONETAG_PRESETS.inPagePush.zoneId}
              </span>
            </h4>
            <p className="text-xs text-slate-500 max-w-2xl">
              Placed directly beneath the Lesson Preparation workspace heading/navigation bar and before the lesson form. Never runs on Homepage, news articles, or Admin Dashboard, and is removed cleanly when navigating away.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onUpdateInPagePush({ enabled: !inPagePushConfig.enabled })}
            data-testid="ads-lesson-plan-in-page-push-toggle"
            className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center space-x-1.5 transition-all cursor-pointer self-start shrink-0 ${
              inPagePushConfig.enabled
                ? 'bg-emerald-600 text-white shadow-2xs hover:bg-emerald-700'
                : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
            }`}
          >
            {inPagePushConfig.enabled ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Enabled (Lesson Prep Only)</span>
              </>
            ) : (
              <>
                <ToggleLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Disabled</span>
              </>
            )}
          </button>
        </div>

        {/* Truthful Live Script Status Panel */}
        <div
          data-testid="ads-lesson-plan-in-page-push-status"
          className={`p-3.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${runtimeBadge.toneClass}`}
        >
          <div className="space-y-0.5">
            <div className="inline-flex items-center gap-1.5 font-bold">
              <Activity className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Script Status: {runtimeBadge.label}</span>
            </div>
            <p className="text-[11px] opacity-90 leading-snug">{runtimeBadge.detail}</p>
          </div>
          <span className="text-[10px] font-mono px-2 py-1 rounded bg-white/70 border border-current/20 shrink-0 self-start sm:self-center">
            {runtimeEntry?.updatedAt
              ? `Updated ${new Date(runtimeEntry.updatedAt).toLocaleTimeString()}`
              : 'Live telemetry'}
          </span>
        </div>

        {/* Zone, Script URL, Device Visibility */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <label
              htmlFor="ads-lp-ipp-zone-id"
              className="block text-xs font-bold text-slate-800"
            >
              Monetag In-Page Push Zone ID
            </label>
            <input
              id="ads-lp-ipp-zone-id"
              type="text"
              inputMode="numeric"
              value={inPagePushConfig.zoneId}
              onChange={(e) =>
                onUpdateInPagePush({
                  zoneId: e.target.value.replace(/\D/g, '').slice(0, 20)
                })
              }
              placeholder={VERIFIED_MONETAG_PRESETS.inPagePush.zoneId}
              className="w-full px-3 py-2 text-xs font-mono font-bold border border-slate-300 rounded-lg bg-white text-slate-900"
            />
            {isBlockedZoneTyped ? (
              <p className="text-[11px] text-rose-700 font-semibold">
                OnClick/Popunder (313598) and Vignette (12322670) zones are blocked here. Use In-Page Push Zone 12322744.
              </p>
            ) : (
              <p className="text-[11px] text-slate-500">
                Verified existing zone: <code className="font-mono font-semibold">{VERIFIED_MONETAG_PRESETS.inPagePush.zoneId}</code>
              </p>
            )}
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <label
              htmlFor="ads-lp-ipp-script-url"
              className="block text-xs font-bold text-slate-800"
            >
              Monetag Script URL (HTTPS)
            </label>
            <input
              id="ads-lp-ipp-script-url"
              type="url"
              value={inPagePushConfig.scriptUrl}
              onChange={(e) => onUpdateInPagePush({ scriptUrl: e.target.value.trim() })}
              placeholder={VERIFIED_MONETAG_PRESETS.inPagePush.scriptUrl}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white text-slate-900"
            />
            {!isScriptUrlSafe ? (
              <p className="text-[11px] text-rose-700 font-semibold">
                Enter an authorized HTTPS Monetag In-Page Push script URL.
              </p>
            ) : (
              <p className="text-[11px] text-slate-500">
                Verified URL: <code className="font-mono">{VERIFIED_MONETAG_PRESETS.inPagePush.scriptUrl}</code>
              </p>
            )}
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <span className="block text-xs font-bold text-slate-800">Device Visibility</span>
            <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">
              <span className="inline-flex items-center gap-1.5">
                <Monitor className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>Desktop / Tablet</span>
              </span>
              <input
                type="checkbox"
                checked={inPagePushConfig.desktopEnabled}
                onChange={(e) => onUpdateInPagePush({ desktopEnabled: e.target.checked })}
                className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
            </label>
            <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">
              <span className="inline-flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>Mobile Phones</span>
              </span>
              <input
                type="checkbox"
                checked={inPagePushConfig.mobileEnabled}
                onChange={(e) => onUpdateInPagePush({ mobileEnabled: e.target.checked })}
                className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
            </label>
          </div>
        </div>

        {/* Truthful Reporting Distinction */}
        <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 leading-relaxed">
          <strong>Reporting Note:</strong> Loading <code className="font-mono">{VERIFIED_MONETAG_PRESETS.inPagePush.scriptUrl}</code> confirms script delivery only — it does <strong>not</strong> guarantee a served ad impression or earnings. Check verified impressions, fill rate, and revenue directly in your Monetag publisher dashboard.
        </p>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={() =>
              onUpdateInPagePush({
                zoneId: DEFAULT_LESSON_PLAN_IN_PAGE_PUSH_CONFIG.zoneId,
                scriptUrl: DEFAULT_LESSON_PLAN_IN_PAGE_PUSH_CONFIG.scriptUrl,
                desktopEnabled: true,
                mobileEnabled: true,
                label: DEFAULT_LESSON_PLAN_IN_PAGE_PUSH_CONFIG.label
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset to Verified Preset ({VERIFIED_MONETAG_PRESETS.inPagePush.zoneId})</span>
          </button>

          <button
            type="button"
            onClick={onSaveInPagePush}
            disabled={isSaving}
            data-testid="ads-lesson-plan-in-page-push-save"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-emerald-700 hover:bg-emerald-600 text-white shadow-xs cursor-pointer transition-colors disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Save In-Page Push Settings</span>
          </button>
        </div>
      </div>

      {/* Transparent Monetag Zone Notice */}
      <div className="p-4 sm:p-5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2.5">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-bold text-amber-950">
              Zone Scope &amp; Optional Display Banner Slots
            </p>
            <p className="leading-relaxed text-amber-900">
              <strong>In-Page Push (Zone {VERIFIED_MONETAG_PRESETS.inPagePush.zoneId})</strong> is configured strictly for Lesson Preparation (<code className="font-mono">/create</code> &amp; <code className="font-mono">/saved</code>) while global site-wide In-Page Push remains <strong>disabled</strong>. If you also want static or native display banners in Slot 1 / Slot 2 below, create a separate Monetag <strong>Display / Native Banner Zone</strong> and paste its Zone ID &amp; HTTPS snippet.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1 text-[11px]">
          <div className="bg-white/80 rounded-lg border border-amber-200/80 px-3 py-2">
            <span className="font-bold text-slate-800 block">OnClick / Popunder ({VERIFIED_MONETAG_PRESETS.onclick.zoneId})</span>
            <span className="text-rose-700 font-semibold">Blocked on Lesson Prep</span>
          </div>
          <div className="bg-white/80 rounded-lg border border-amber-200/80 px-3 py-2">
            <span className="font-bold text-slate-800 block">In-Page Push ({VERIFIED_MONETAG_PRESETS.inPagePush.zoneId})</span>
            <span className="text-emerald-700 font-semibold">Lesson Prep Only · Global Off</span>
          </div>
          <div className="bg-white/80 rounded-lg border border-amber-200/80 px-3 py-2">
            <span className="font-bold text-slate-800 block">Vignette ({VERIFIED_MONETAG_PRESETS.vignette.zoneId})</span>
            <span className="text-teal-700 font-semibold">Site-wide setting preserved</span>
          </div>
          <div className="bg-white/80 rounded-lg border border-amber-200/80 px-3 py-2">
            <span className="font-bold text-slate-800 block">Direct Link ({VERIFIED_MONETAG_PRESETS.directLink.zoneId})</span>
            <span className="text-amber-800 font-semibold">Optional manual card only</span>
          </div>
        </div>
      </div>

      {/* Independent Display Banner Slot Cards */}
      {SLOT_META.map((meta) => (
        <LessonPlanSlotCard
          key={meta.key}
          slotKey={meta.key}
          slot={lessonPlanAds[meta.key]}
          title={meta.title}
          locationLabel={meta.locationLabel}
          description={meta.description}
          isSaving={isSaving}
          onChange={(patch) => onUpdateSlot(meta.key, patch)}
          onSave={() => onSaveSlot(meta.key)}
        />
      ))}
    </div>
  );
};

interface LessonPlanSlotCardProps {
  slotKey: LessonPlanAdSlotKey;
  slot: LessonPlanAdSlotConfig;
  title: string;
  locationLabel: string;
  description: string;
  isSaving: boolean;
  onChange: (patch: Partial<LessonPlanAdSlotConfig>) => void;
  onSave: () => Promise<void> | void;
}

const LessonPlanSlotCard: React.FC<LessonPlanSlotCardProps> = ({
  slotKey,
  slot,
  title,
  locationLabel,
  description,
  isSaving,
  onChange,
  onSave
}) => {
  const isReady = isLessonPlanAdSlotRenderable(slot);
  const needsConfig = slot.enabled && !isReady;
  const hasBlockedCodeInInput = useMemo(
    () => Boolean(slot.code && INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(slot.code)),
    [slot.code]
  );

  const directCard = slot.directLinkCard || {
    directLinkUrl: '',
    headline: '',
    description: '',
    thumbnailUrl: '',
    ctaText: '',
    disclosureLabel: 'Sponsored' as const
  };

  return (
    <div
      data-testid={`ads-lesson-plan-${slotKey}-card`}
      className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5"
    >
      {/* Header + Enable Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
            <BookOpenCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{locationLabel}</span>
          </span>
          <h4 className="text-base font-bold text-slate-900 mt-0.5 flex items-center gap-2 flex-wrap">
            <span>{title}</span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                isReady
                  ? 'bg-emerald-100 text-emerald-800'
                  : needsConfig
                  ? 'bg-amber-100 text-amber-900'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {isReady
                ? 'READY / ACTIVE'
                : needsConfig
                ? 'ENABLED · NEEDS APPROVED ZONE / CREATIVE'
                : 'DISABLED'}
            </span>
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">{description}</p>
        </div>

        <button
          type="button"
          onClick={() => onChange({ enabled: !slot.enabled })}
          data-testid={`ads-lesson-plan-${slotKey}-enable-toggle`}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center space-x-1.5 transition-all cursor-pointer self-start sm:self-center shrink-0 ${
            slot.enabled
              ? 'bg-emerald-600 text-white shadow-2xs'
              : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
          }`}
        >
          {slot.enabled ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Slot Enabled</span>
            </>
          ) : (
            <>
              <ToggleLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Slot Disabled</span>
            </>
          )}
        </button>
      </div>

      {/* Format, Provider, Devices, Disclosure, Height */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Format */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <label
            htmlFor={`ads-lp-${slotKey}-format`}
            className="block text-xs font-bold text-slate-800"
          >
            Display Format
          </label>
          <select
            id={`ads-lp-${slotKey}-format`}
            value={slot.adFormat}
            onChange={(e) => onChange({ adFormat: e.target.value as LessonPlanAdFormat })}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white font-semibold text-slate-800 focus:ring-2 focus:ring-emerald-500"
          >
            <option value="code">Monetag / HTML Display Banner Zone</option>
            <option value="banner">Static Image Banner (No Scripts)</option>
            <option value="direct_link">Sponsored Direct Link Card</option>
          </select>

          <label
            htmlFor={`ads-lp-${slotKey}-provider`}
            className="block text-[11px] font-bold text-slate-700 pt-1"
          >
            Provider
          </label>
          <select
            id={`ads-lp-${slotKey}-provider`}
            value={slot.provider}
            onChange={(e) => onChange({ provider: e.target.value as AdProviderId })}
            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-800"
          >
            {AD_PROVIDER_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Device Visibility */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <span className="block text-xs font-bold text-slate-800">Device Visibility</span>
          <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">
            <span className="inline-flex items-center gap-1.5">
              <Monitor className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              <span>Desktop / Tablet</span>
            </span>
            <input
              type="checkbox"
              checked={slot.desktopEnabled}
              onChange={(e) => onChange({ desktopEnabled: e.target.checked })}
              className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
          </label>
          <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">
            <span className="inline-flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              <span>Mobile Phones</span>
            </span>
            <input
              type="checkbox"
              checked={slot.mobileEnabled}
              onChange={(e) => onChange({ mobileEnabled: e.target.checked })}
              className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
          </label>
        </div>

        {/* Disclosure Label */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <label
            htmlFor={`ads-lp-${slotKey}-label`}
            className="block text-xs font-bold text-slate-800"
          >
            Disclosure Label
          </label>
          <input
            id={`ads-lp-${slotKey}-label`}
            type="text"
            maxLength={40}
            value={slot.label || ''}
            onChange={(e) => onChange({ label: e.target.value })}
            placeholder="Advertisement"
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          />
          <div className="flex flex-wrap gap-1">
            {AD_DISCLOSURE_LABEL_OPTIONS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onChange({ label: preset })}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold border cursor-pointer ${
                  slot.label === preset
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        {/* Reserved Height (CLS Prevention) */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <label
            htmlFor={`ads-lp-${slotKey}-height`}
            className="block text-xs font-bold text-slate-800"
          >
            Reserved Min Height (px)
          </label>
          <input
            id={`ads-lp-${slotKey}-height`}
            type="number"
            min={LESSON_PLAN_AD_HEIGHT_LIMITS.min}
            max={LESSON_PLAN_AD_HEIGHT_LIMITS.max}
            value={slot.minHeightPx ?? 90}
            onChange={(e) =>
              onChange({ minHeightPx: clampLessonPlanAdHeight(e.target.value, 90) })
            }
            className="w-full px-3 py-2 text-xs font-bold border border-slate-300 rounded-lg bg-white"
          />
          <p className="text-[11px] text-slate-500 leading-snug">
            Prevents layout shifts while ad creatives load (50–250px).
          </p>
        </div>
      </div>

      {/* Format-specific inputs */}
      {slot.adFormat === 'code' && (
        <div className="space-y-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor={`ads-lp-${slotKey}-zone`}
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Approved Monetag Display Zone ID
              </label>
              <input
                id={`ads-lp-${slotKey}-zone`}
                type="text"
                inputMode="numeric"
                value={slot.zoneId || ''}
                onChange={(e) => onChange({ zoneId: e.target.value.replace(/\D/g, '').slice(0, 20) })}
                placeholder="Paste your real display/native banner Zone ID"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label
                htmlFor={`ads-lp-${slotKey}-scripturl`}
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Approved HTTPS Script URL (optional if HTML snippet pasted below)
              </label>
              <input
                id={`ads-lp-${slotKey}-scripturl`}
                type="url"
                value={slot.scriptUrl || ''}
                onChange={(e) => onChange({ scriptUrl: e.target.value.trim() })}
                placeholder="https://..."
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor={`ads-lp-${slotKey}-code`}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 mb-1"
            >
              <Code className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              <span>Display / Native Banner HTML &amp; Script Snippet</span>
            </label>
            <textarea
              id={`ads-lp-${slotKey}-code`}
              rows={4}
              value={slot.code}
              onChange={(e) => onChange({ code: e.target.value })}
              placeholder="<!-- Paste a real non-intrusive display/native banner snippet here. Popunder, OnClick, In-Page Push, and Vignette scripts are blocked automatically. -->"
              className="w-full p-3 font-mono text-xs border border-slate-300 rounded-lg bg-slate-900 text-emerald-300"
            />
          </div>

          {hasBlockedCodeInInput && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Popunder, OnClick, In-Page Push, or Vignette overlay script detected. It will be stripped automatically when saved and rendered inside Lesson Preparation.
              </span>
            </div>
          )}
        </div>
      )}

      {slot.adFormat === 'banner' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
          <div>
            <label className="inline-flex items-center gap-1 text-xs font-bold text-slate-800 mb-1">
              <ImageIcon className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              <span>Banner Image URL (HTTPS)</span>
            </label>
            <input
              type="url"
              value={slot.imageUrl || ''}
              onChange={(e) => onChange({ imageUrl: e.target.value.trim() })}
              placeholder="https://..."
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Destination Link URL (HTTPS)
            </label>
            <input
              type="url"
              value={slot.linkUrl || ''}
              onChange={(e) => onChange({ linkUrl: e.target.value.trim() })}
              placeholder="https://..."
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">Alt Text</label>
            <input
              type="text"
              maxLength={120}
              value={slot.altText || ''}
              onChange={(e) => onChange({ altText: e.target.value })}
              placeholder="Sponsor banner"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            />
          </div>
        </div>
      )}

      {slot.adFormat === 'direct_link' && (
        <div className="space-y-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1 font-semibold">
              <ExternalLink className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              <span>Opens only when a visitor explicitly clicks the button (no popunder).</span>
            </span>
            <button
              type="button"
              onClick={() =>
                onChange({
                  directLinkCard: {
                    ...directCard,
                    directLinkUrl: VERIFIED_MONETAG_PRESETS.directLink.url
                  }
                })
              }
              className="text-emerald-700 hover:underline font-bold cursor-pointer"
            >
              Use existing Monetag Direct Link ({VERIFIED_MONETAG_PRESETS.directLink.zoneId})
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Direct Link URL (HTTPS)
              </label>
              <input
                type="url"
                value={directCard.directLinkUrl}
                onChange={(e) =>
                  onChange({
                    directLinkCard: { ...directCard, directLinkUrl: e.target.value.trim() }
                  })
                }
                placeholder="https://..."
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
              />
              {directCard.directLinkUrl && !isSafeDirectLinkUrl(directCard.directLinkUrl) && (
                <p className="text-[11px] text-rose-600 mt-1">
                  Enter a valid HTTPS Direct Link URL (Popunder zone 313598 is blocked).
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">Headline</label>
              <input
                type="text"
                maxLength={120}
                value={directCard.headline}
                onChange={(e) =>
                  onChange({
                    directLinkCard: { ...directCard, headline: e.target.value }
                  })
                }
                placeholder="Sponsor headline"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Short Description (optional)
              </label>
              <input
                type="text"
                maxLength={240}
                value={directCard.description || ''}
                onChange={(e) =>
                  onChange({
                    directLinkCard: { ...directCard, description: e.target.value }
                  })
                }
                placeholder="Brief sponsored message"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">Button Label</label>
              <input
                type="text"
                maxLength={40}
                value={directCard.ctaText}
                onChange={(e) =>
                  onChange({
                    directLinkCard: { ...directCard, ctaText: e.target.value }
                  })
                }
                placeholder="Learn More"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              />
            </div>
          </div>
        </div>
      )}

      {/* Save Row */}
      <div className="flex justify-end pt-1">
        <button
          type="button"
          onClick={onSave}
          disabled={isSaving}
          data-testid={`ads-lesson-plan-${slotKey}-save`}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-emerald-700 hover:bg-emerald-600 text-white shadow-xs cursor-pointer transition-colors disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Save {slotKey === 'top' ? 'Top Slot' : 'Bottom Slot'}</span>
        </button>
      </div>
    </div>
  );
};
