import React, { useEffect, useMemo, useState } from 'react';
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
  Wrench
} from 'lucide-react';
import {
  ADS_DISPLAY_LIMITS,
  AdBannerFormat,
  AdSlotConfig,
  AdsDisplaySettings,
  AdsSettings,
  DEFAULT_ADS_DISPLAY_SETTINGS,
  DEFAULT_ADS_SETTINGS,
  DEFAULT_BELOW_ARTICLE_AD,
  GlobalAdScriptConfig,
  HomepageInFeedAdSlotConfig,
  HomepageInFeedAdSlotKey,
  InArticleAdSlotConfig,
  InArticleAdSlotKey,
  MonetagInPagePushConfig,
  MonetagOnclickConfig,
  MonetagVignetteConfig,
  VERIFIED_MONETAG_PRESETS,
  createDefaultInArticleDirectLinkCardConfig,
  normalizeAdsDisplaySettings
} from '../types/platform';
import {
  getAdsSettings,
  getAdsSyncSource,
  saveAdsSettings,
  wasBelowArticleOverlayStripped,
  wasBelowHeaderOverlayStripped
} from '../services/siteSettingsService';
import { useAuth } from '../context/AuthContext';
import { InArticleAdManagerSection } from './InArticleAdManagerSection';
import { HomepageInFeedAdManagerSection } from './HomepageInFeedAdManagerSection';
import {
  AD_DISCLOSURE_LABEL_OPTIONS,
  AD_PROVIDER_OPTIONS,
  AdRuntimeEntry,
  AdRuntimePlacementKey,
  INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN,
  analyzeAdCodeSnippet,
  detectMisplacedMonetagAds,
  extractBareSafeDirectLinkUrl,
  formatDeviceVisibilitySummary,
  hasRenderableAdCode,
  isBelowArticleAdRenderable,
  isBelowHeaderAdRenderable,
  isInArticleSlotRenderable,
  isPlaceholderAdImageUrl,
  isSafeAdAssetOrClickUrl,
  isSafeAdScriptUrl,
  normalizeBelowArticleAdConfig,
  normalizeBelowHeaderAdConfig,
  normalizeGlobalAdScriptConfig,
  normalizeHomepageInFeedAdSlotConfig,
  normalizeHomepageInFeedAdsSettings,
  normalizeInArticleAdSlotConfig,
  normalizeInArticleAdsSettings,
  normalizeInPagePushAdConfig,
  normalizeOnclickAdConfig,
  normalizeStandardAdSlotConfig,
  normalizeVignetteAdConfig,
  parseMonetagScriptSnippet,
  shouldExecuteThirdPartyAdScripts,
  subscribeToAdRuntimeStatus,
  validateBelowArticleAdConfig,
  validateBelowHeaderAdConfig,
  validateVignetteConfig
} from '../utils/inArticleAdUtils';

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
  const [belowArticleStatus, setBelowArticleStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [belowHeaderStatus, setBelowHeaderStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [slotSaveStatuses, setSlotSaveStatuses] = useState<
    Partial<Record<InArticleAdSlotKey, { type: 'success' | 'error'; text: string } | null>>
  >({});
  const [runtimeTelemetry, setRuntimeTelemetry] = useState<
    Partial<Record<AdRuntimePlacementKey, AdRuntimeEntry>>
  >({});
  const [showVignetteSnippetParser, setShowVignetteSnippetParser] = useState(false);
  const [vignetteSnippetDraft, setVignetteSnippetDraft] = useState('');
  const [vignetteValidationError, setVignetteValidationError] = useState<string | null>(null);
  const [showBelowArticleSnippetParser, setShowBelowArticleSnippetParser] = useState(false);
  const [belowArticleSnippetDraft, setBelowArticleSnippetDraft] = useState('');
  const [belowArticleValidationError, setBelowArticleValidationError] = useState<string | null>(null);
  const [showBelowHeaderSnippetParser, setShowBelowHeaderSnippetParser] = useState(false);
  const [belowHeaderSnippetDraft, setBelowHeaderSnippetDraft] = useState('');
  const [belowHeaderValidationError, setBelowHeaderValidationError] = useState<string | null>(null);
  const [showAdditionalPlacements, setShowAdditionalPlacements] = useState(false);
  const [autoDisabledSlotsOnLoad, setAutoDisabledSlotsOnLoad] = useState<InArticleAdSlotKey[]>([]);
  const [cleanedBelowArticleOverlayOnLoad, setCleanedBelowArticleOverlayOnLoad] = useState(false);
  const [cleanedBelowHeaderOverlayOnLoad, setCleanedBelowHeaderOverlayOnLoad] = useState(false);
  const [syncOrigin, setSyncOrigin] = useState<'firestore' | 'local_fallback' | 'default'>('default');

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
      const strippedBelowOverlay = wasBelowArticleOverlayStripped();
      const strippedHeaderOverlay = wasBelowHeaderOverlayStripped();
      setAutoDisabledSlotsOnLoad(disabledKeys);
      setCleanedBelowArticleOverlayOnLoad(strippedBelowOverlay);
      setCleanedBelowHeaderOverlayOnLoad(strippedHeaderOverlay);
      setSyncOrigin(getAdsSyncSource());
      setSettings({
        ...data,
        belowHeaderAd: normalizeBelowHeaderAdConfig(data.belowHeaderAd, true),
        belowArticleAd: normalizeBelowArticleAdConfig(data.belowArticleAd, true),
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
        globalScripts: normalizeGlobalAdScriptConfig(data.globalScripts),
        displaySettings: normalizeAdsDisplaySettings(data.displaySettings)
      });
      setHasUnsavedChanges(
        disabledKeys.length > 0 || strippedBelowOverlay || strippedHeaderOverlay
      );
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
      belowHeaderAd: normalizeBelowHeaderAdConfig(sourceSettings.belowHeaderAd, true),
      belowArticleAd: normalizeBelowArticleAdConfig(sourceSettings.belowArticleAd, true),
      aboveFooterAd: normalizeStandardAdConfigForSave(sourceSettings.aboveFooterAd),
      vignetteAd: normalizeVignetteAdConfig(sourceSettings.vignetteAd),
      inPagePushAd: normalizeInPagePushAdConfig(sourceSettings.inPagePushAd),
      onclickAd: normalizeOnclickAdConfig(sourceSettings.onclickAd),
      inArticleAds: safeInArticle,
      homepageInFeedAds: normalizeHomepageInFeedAdsSettings(sourceSettings.homepageInFeedAds),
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
        setCleanedBelowArticleOverlayOnLoad(false);
        setCleanedBelowHeaderOverlayOnLoad(false);
        setSyncOrigin(result.isLocalFallback ? 'local_fallback' : 'firestore');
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

  const currentBelowHeader = normalizeBelowHeaderAdConfig(settings.belowHeaderAd, false);
  const currentBelowArticleAd = normalizeBelowArticleAdConfig(settings.belowArticleAd, false);
  const currentVignetteAd = normalizeVignetteAdConfig(settings.vignetteAd);
  const currentInPagePushAd = normalizeInPagePushAdConfig(settings.inPagePushAd);
  const currentOnclickAd = normalizeOnclickAdConfig(settings.onclickAd);
  const currentInArticleAds = normalizeInArticleAdsSettings(settings.inArticleAds, false);
  const currentHomepageInFeedAds = normalizeHomepageInFeedAdsSettings(
    settings.homepageInFeedAds,
    false
  );
  const currentGlobalScripts = normalizeGlobalAdScriptConfig(settings.globalScripts, false);

  const updateBelowHeader = (patch: Partial<AdSlotConfig>) => {
    setHasUnsavedChanges(true);
    const hasBlockedOverlayInput =
      (typeof patch.code === 'string' && INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(patch.code)) ||
      (typeof patch.scriptUrl === 'string' &&
        INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(patch.scriptUrl)) ||
      (typeof patch.zoneId === 'string' &&
        /^(?:12322670|123226706|12322744|12321969|313598)$/.test(
          patch.zoneId.replace(/\D/g, '')
        ));
    if (hasBlockedOverlayInput) {
      setBelowHeaderValidationError(
        'Vignette (zone 12322670), In-Page Push (zone 12322744), and Popunder scripts are site-wide formats and cannot be placed in the Header Banner. Keep them in their dedicated Monetag sections.'
      );
    } else {
      setBelowHeaderValidationError(null);
    }
    setSettings((prev) => {
      const current = normalizeBelowHeaderAdConfig(prev.belowHeaderAd, false);
      const nextRaw: AdSlotConfig = {
        ...current,
        ...patch
      };
      if (patch.adFormat) {
        nextRaw.type = patch.adFormat === 'banner' ? 'banner' : 'code';
      }
      return {
        ...prev,
        belowHeaderAd: normalizeBelowHeaderAdConfig(nextRaw, hasBlockedOverlayInput)
      };
    });
  };

  const updateBelowArticle = (patch: Partial<AdSlotConfig>) => {
    setHasUnsavedChanges(true);
    const hasBlockedOverlayInput =
      (typeof patch.code === 'string' && INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(patch.code)) ||
      (typeof patch.scriptUrl === 'string' &&
        INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(patch.scriptUrl));
    if (hasBlockedOverlayInput) {
      setBelowArticleValidationError(
        'Vignette, In-Page Push, and Popunder scripts are blocked from the Below-Article Banner. Keep them in Section 1 / Section 2 and use a Direct Link Sponsored Card or container banner code here.'
      );
    } else {
      setBelowArticleValidationError(null);
    }
    setSettings((prev) => {
      const current = normalizeBelowArticleAdConfig(prev.belowArticleAd, false);
      const nextRaw: AdSlotConfig = {
        ...current,
        ...patch
      };
      if (patch.adFormat) {
        nextRaw.type = patch.adFormat === 'banner' ? 'banner' : 'code';
      }
      return {
        ...prev,
        belowArticleAd: normalizeBelowArticleAdConfig(nextRaw, hasBlockedOverlayInput)
      };
    });
  };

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
        ...patch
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
      } else if (successLabel === 'Below-Article Banner') {
        setBelowArticleStatus(feedback);
        setTimeout(() => setBelowArticleStatus(null), 5000);
      } else if (successLabel === 'Header Banner') {
        setBelowHeaderStatus(feedback);
        setTimeout(() => setBelowHeaderStatus(null), 5000);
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
        setCleanedBelowArticleOverlayOnLoad(false);
        setCleanedBelowHeaderOverlayOnLoad(false);
        setSyncOrigin(result.isLocalFallback ? 'local_fallback' : 'firestore');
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

  const belowHeaderValidation = useMemo(
    () => validateBelowHeaderAdConfig(currentBelowHeader, settings.masterEnabled),
    [currentBelowHeader, settings.masterEnabled]
  );

  const belowHeaderCodeAnalysis = useMemo(
    () => analyzeAdCodeSnippet(currentBelowHeader.code || ''),
    [currentBelowHeader.code]
  );

  const belowArticleValidation = useMemo(
    () => validateBelowArticleAdConfig(currentBelowArticleAd, settings.masterEnabled),
    [currentBelowArticleAd, settings.masterEnabled]
  );

  const belowArticleCodeAnalysis = useMemo(
    () => analyzeAdCodeSnippet(currentBelowArticleAd.code || ''),
    [currentBelowArticleAd.code]
  );

  const misplacedAds = useMemo(
    () =>
      detectMisplacedMonetagAds({
        vignetteAd: currentVignetteAd,
        inPagePushAd: currentInPagePushAd,
        belowHeaderAd: currentBelowHeader,
        belowArticleAd: currentBelowArticleAd,
        aboveFooterAd: settings.aboveFooterAd,
        inArticleAds: currentInArticleAds
      }),
    [
      currentVignetteAd,
      currentInPagePushAd,
      currentBelowHeader,
      currentBelowArticleAd,
      settings.aboveFooterAd,
      currentInArticleAds
    ]
  );

  const hasAnyMisconfiguration =
    misplacedAds.hasVignetteTypo123226706 ||
    Boolean(misplacedAds.inPagePushInFooter) ||
    Boolean(misplacedAds.inPagePushInHeader) ||
    Boolean(misplacedAds.vignetteInHeader) ||
    misplacedAds.globalTagInHeader ||
    misplacedAds.vignetteOrPushInBelowHeader ||
    misplacedAds.vignetteOrPushInBelowArticle ||
    cleanedBelowHeaderOverlayOnLoad ||
    cleanedBelowArticleOverlayOnLoad ||
    autoDisabledSlotsOnLoad.length > 0 ||
    misplacedAds.incompleteInArticleSlots.length > 0 ||
    misplacedAds.incompleteBelowHeaderBanner ||
    misplacedAds.incompleteBelowArticleBanner ||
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
    const extracted = misplacedAds.inPagePushInFooter || misplacedAds.inPagePushInHeader;
    if (!extracted) return;

    const updated: AdsSettings = {
      ...settings,
      inPagePushAd: {
        ...currentInPagePushAd,
        enabled: true,
        zoneId: extracted.zoneId || VERIFIED_MONETAG_PRESETS.inPagePush.zoneId,
        scriptUrl: extracted.scriptUrl || VERIFIED_MONETAG_PRESETS.inPagePush.scriptUrl,
        mobileEnabled: true,
        desktopEnabled: true
      },
      aboveFooterAd: misplacedAds.inPagePushInFooter
        ? {
            ...settings.aboveFooterAd,
            enabled: false,
            code: ''
          }
        : settings.aboveFooterAd,
      belowHeaderAd: misplacedAds.inPagePushInHeader
        ? {
            ...currentBelowHeader,
            enabled: false,
            zoneId: '',
            scriptUrl: '',
            code: ''
          }
        : settings.belowHeaderAd
    };

    setSettings(updated);
    persistCurrentSettingsSection('Monetag In-Page Push', updated);
  };

  const handleCleanHeaderOverlayAndSave = () => {
    const updated: AdsSettings = {
      ...settings,
      belowHeaderAd: normalizeBelowHeaderAdConfig(
        {
          ...currentBelowHeader,
          enabled:
            Boolean(currentBelowHeader.imageUrl) ||
            Boolean(currentBelowHeader.directLinkCard?.directLinkUrl)
              ? currentBelowHeader.enabled
              : false
        },
        true
      )
    };
    setSettings(updated);
    persistCurrentSettingsSection('Header Banner', updated);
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

  const handleApplyBelowArticleSnippet = () => {
    const parsed = parseMonetagScriptSnippet(belowArticleSnippetDraft);
    if (!parsed.isValid) {
      setBelowArticleValidationError(
        parsed.error || 'Could not extract a valid HTTPS Zone ID and Script URL from the snippet.'
      );
      return;
    }
    if (
      INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(parsed.scriptUrl) ||
      INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(belowArticleSnippetDraft)
    ) {
      setBelowArticleValidationError(
        'Vignette, In-Page Push, and Popunder scripts cannot run inside the Below-Article Banner. Keep them in Section 1 / Section 2 and use a Direct Link Sponsored Card or HTML/JS banner embed here.'
      );
      return;
    }
    setBelowArticleValidationError(null);
    updateBelowArticle({
      provider: 'monetag',
      adFormat: 'code',
      zoneId: parsed.zoneId,
      scriptUrl: parsed.scriptUrl
    });
    setBelowArticleSnippetDraft('');
    setShowBelowArticleSnippetParser(false);
  };

  const handleApplyBelowHeaderSnippet = () => {
    const parsed = parseMonetagScriptSnippet(belowHeaderSnippetDraft);
    if (!parsed.isValid) {
      setBelowHeaderValidationError(
        parsed.error || 'Could not extract a valid HTTPS Zone ID and Script URL from the snippet.'
      );
      return;
    }
    if (
      INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(parsed.scriptUrl) ||
      INCOMPATIBLE_CONTAINER_SCRIPT_PATTERN.test(belowHeaderSnippetDraft) ||
      /^(?:12322670|123226706|12322744|12321969|313598)$/.test(parsed.zoneId)
    ) {
      setBelowHeaderValidationError(
        'Vignette (zone 12322670), In-Page Push (zone 12322744), and Popunder scripts cannot be placed in the Header Banner. Keep them in their dedicated Monetag sections.'
      );
      return;
    }
    setBelowHeaderValidationError(null);
    updateBelowHeader({
      provider: 'monetag',
      adFormat: 'code',
      zoneId: parsed.zoneId,
      scriptUrl: parsed.scriptUrl
    });
    setBelowHeaderSnippetDraft('');
    setShowBelowHeaderSnippetParser(false);
  };

  const handleValidatedBelowHeaderSave = () => {
    if (currentBelowHeader.enabled && !belowHeaderValidation.isValid) {
      setBelowHeaderValidationError(
        belowHeaderValidation.errors[0] ||
          'Complete the Header Banner script, Zone ID, Direct Link Card, or image URL before saving.'
      );
      return;
    }
    setBelowHeaderValidationError(null);
    persistCurrentSettingsSection('Header Banner');
  };

  const handleValidatedBelowArticleSave = () => {
    if (currentBelowArticleAd.enabled && !belowArticleValidation.isValid) {
      setBelowArticleValidationError(
        belowArticleValidation.errors[0] ||
          'Complete the Below-Article Banner script, Zone ID, Direct Link Card, or image URL before saving.'
      );
      return;
    }
    setBelowArticleValidationError(null);
    persistCurrentSettingsSection('Below-Article Banner');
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
    (settings.aboveFooterAd.type === 'banner' && settings.aboveFooterAd.imageUrl) ||
    (currentBelowHeader.type === 'banner' && currentBelowHeader.imageUrl) ||
    '';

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
      isSafeAdScriptUrl(currentInPagePushAd.scriptUrl)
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
  const belowHeaderConfigReady = isBelowHeaderAdRenderable(currentBelowHeader);
  const belowArticleConfigReady = isBelowArticleAdRenderable(currentBelowArticleAd);

  const vignetteRuntime = runtimeTelemetry.vignette;
  const inPageRuntime = runtimeTelemetry.inPagePush;
  const belowHeaderRuntime = runtimeTelemetry.below_header;
  const belowArticleRuntime = runtimeTelemetry.below_article;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 p-6 sm:p-8 rounded-2xl text-white shadow-md relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div className="space-y-1.5">
            <div className="inline-flex items-center space-x-2 px-2.5 py-1 rounded-md bg-indigo-500/20 text-indigo-300 text-xs font-semibold border border-indigo-500/30">
              <Megaphone className="w-3.5 h-3.5 text-indigo-400" />
              <span>Monetag Ad Management (5 Active Placements)</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Ads &amp; Sponsorship Management (Monetag)
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
              Manage Vignette Banner, In-Page Push, In-Article Ads (Slots 1–3), Below-Article Banner, and Header Banner (below sticky header). Every section validates configuration separately and reports saved config vs. live DOM creative display.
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

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3 text-xs">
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
                {inPagePushConfigReady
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

          {/* Below-Article Banner Summary */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="font-bold text-slate-900 flex items-center justify-between gap-2">
              <span>4. Below-Article Banner</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                  belowArticleConfigReady && settings.masterEnabled
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {belowArticleConfigReady
                  ? settings.masterEnabled
                    ? syncOrigin === 'local_fallback'
                      ? 'Saved Locally'
                      : 'Saved in Firestore'
                    : 'Paused (Master OFF)'
                  : 'Needs Creative / OFF'}
              </span>
            </div>
            <div className="text-[11px] text-slate-600 font-mono">
              Format: {currentBelowArticleAd.adFormat || 'code'} ·{' '}
              {formatDeviceVisibilitySummary(
                currentBelowArticleAd.mobileEnabled !== false,
                currentBelowArticleAd.desktopEnabled !== false
              )}
            </div>
            <div className="text-[11px] text-slate-600">
              DOM Creative:{' '}
              <strong>
                {belowArticleRuntime?.domFilled
                  ? 'Visible on article'
                  : belowArticleRuntime?.detail || 'Visit any public article to inspect live banner fill.'}
              </strong>
            </div>
          </div>

          {/* Header Banner Summary */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="font-bold text-slate-900 flex items-center justify-between gap-2">
              <span>5. Header Banner</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                  belowHeaderConfigReady && settings.masterEnabled
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {belowHeaderConfigReady
                  ? settings.masterEnabled
                    ? syncOrigin === 'local_fallback'
                      ? 'Saved Locally'
                      : 'Saved in Firestore'
                    : 'Paused (Master OFF)'
                  : 'Needs Creative / OFF'}
              </span>
            </div>
            <div className="text-[11px] text-slate-600 font-mono">
              Format: {currentBelowHeader.adFormat || 'code'} ·{' '}
              {formatDeviceVisibilitySummary(
                currentBelowHeader.mobileEnabled !== false,
                currentBelowHeader.desktopEnabled !== false
              )}
            </div>
            <div className="text-[11px] text-slate-600">
              DOM Creative:{' '}
              <strong>
                {belowHeaderRuntime?.domFilled
                  ? 'Visible below header'
                  : belowHeaderRuntime?.detail || 'Visit any public page to inspect live header fill.'}
              </strong>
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

            {(cleanedBelowArticleOverlayOnLoad || misplacedAds.vignetteOrPushInBelowArticle) && (
              <li className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white/80 border border-amber-200">
                <span>
                  <strong>Removed Site-Wide Vignette / Overlay Script from Below-Article Banner:</strong> Section 1 Vignette (<code className="font-mono font-bold">{currentVignetteAd.zoneId || '12322670'}</code>) stays active site-wide, while the incompatible Vignette snippet inside Below-Article Banner was stripped. Switch Section 4 to a Direct Link Sponsored Card or paste container-friendly HTML/JS banner code and click Save.
                </span>
                <button
                  type="button"
                  onClick={() => updateBelowArticle({ adFormat: 'direct_link', enabled: true })}
                  className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white font-bold text-xs cursor-pointer shrink-0"
                >
                  Switch Below-Article to Direct Link Card
                </button>
              </li>
            )}

            {(misplacedAds.inPagePushInFooter || misplacedAds.inPagePushInHeader) && (
              <li className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white/80 border border-amber-200">
                <span>
                  <strong>In-Page Push Pasted in Banner Slot:</strong> Monetag In-Page Push (<code className="font-mono font-bold">{(misplacedAds.inPagePushInFooter || misplacedAds.inPagePushInHeader)?.zoneId || '12322744'}</code>) was pasted into the{' '}
                  {misplacedAds.inPagePushInFooter ? 'Footer' : 'Header'} box, creating a blank box while In-Page Push remained disabled.
                </span>
                <button
                  type="button"
                  onClick={handleMoveInPagePushToProperSection}
                  disabled={isSaving}
                  data-testid="ads-move-inpage-push-btn"
                  className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white font-bold text-xs cursor-pointer shrink-0 disabled:opacity-50"
                >
                  Move to Section 2 (In-Page Push) &amp; Save
                </button>
              </li>
            )}

            {misplacedAds.globalTagInHeader && !misplacedAds.inPagePushInHeader && (
              <li className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white/80 border border-amber-200">
                <span>
                  <strong>Global Script Inside Header Box:</strong> Header box contains a page-wide script tag (<code className="font-mono">tag.min.js</code>). Use Section 1 (Vignette) or Section 2 (In-Page Push) for site-wide formats so no blank banner box appears under the header.
                </span>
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

            {(cleanedBelowHeaderOverlayOnLoad ||
              misplacedAds.vignetteInHeader ||
              misplacedAds.vignetteOrPushInBelowHeader) && (
              <li className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white/80 border border-amber-200">
                <span>
                  <strong>Site-Wide Monetag Script Detected/Stripped in Header Banner:</strong> Vignette (<code className="font-mono font-bold">12322670</code>) and In-Page Push (<code className="font-mono font-bold">12322744</code>) remain active in their dedicated Sections 1 &amp; 2 and must not sit inside the Header Banner container.
                </span>
                <button
                  type="button"
                  onClick={handleCleanHeaderOverlayAndSave}
                  disabled={isSaving}
                  className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white font-bold text-xs cursor-pointer shrink-0 disabled:opacity-50"
                >
                  Clean Header Banner &amp; Save
                </button>
              </li>
            )}

            {misplacedAds.incompleteBelowHeaderBanner && (
              <li className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white/80 border border-amber-200">
                <span>
                  <strong>Incomplete Header Banner:</strong> Section 5 (Header Advertising Area) is switched ON, but needs container-friendly HTML/JS banner code, an HTTPS Script URL, a Direct Link Sponsored Card, or a Banner Image URL.
                </span>
              </li>
            )}

            {misplacedAds.incompleteBelowArticleBanner && (
              <li className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white/80 border border-amber-200">
                <span>
                  <strong>Incomplete Below-Article Banner:</strong> Section 4 (Below Action Bar / Above Comments) is switched ON, but needs a Direct Link Sponsored Card, container-friendly HTML/JS banner code, or clickable Banner Image URL.
                </span>
              </li>
            )}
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

      {/* ==================== SECTION 4: BELOW-ARTICLE BANNER (ABOVE COMMENTS) ==================== */}
      <div
        data-testid="ads-below-article-manager"
        className="bg-white p-6 rounded-2xl border-2 border-teal-200/80 shadow-sm space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-teal-700 uppercase tracking-wider">
              <Megaphone className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Format 4 · Below-Article Banner (Above Comments)</span>
            </div>
            <h3 className="text-base font-extrabold text-slate-900 mt-0.5 flex items-center gap-2 flex-wrap">
              <span>Below-Article Advertising Banner</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                  belowArticleConfigReady && settings.masterEnabled
                    ? 'bg-emerald-100 text-emerald-800'
                    : currentBelowArticleAd.enabled
                    ? 'bg-amber-100 text-amber-900'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {belowArticleConfigReady && settings.masterEnabled
                  ? 'CONFIG SAVED · READY'
                  : currentBelowArticleAd.enabled && !settings.masterEnabled
                  ? 'PAUSED · MASTER SWITCH OFF'
                  : currentBelowArticleAd.enabled
                  ? 'ENABLED · NEEDS AD CREATIVE'
                  : 'DISABLED'}
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 max-w-3xl">
              Displays right below the article action bar (<em>Write a Comment</em> / <em>Share</em>) and directly above the comments section on public articles. Popunder/OnClick scripts are blocked here so readers stay on your site.
            </p>
          </div>

          <button
            type="button"
            onClick={() => updateBelowArticle({ enabled: !currentBelowArticleAd.enabled })}
            data-testid="ads-below-article-enable-toggle"
            className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 transition-all cursor-pointer self-start sm:self-center shrink-0 ${
              currentBelowArticleAd.enabled
                ? 'bg-emerald-600 text-white shadow-xs hover:bg-emerald-500'
                : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
            }`}
          >
            {currentBelowArticleAd.enabled ? (
              <>
                <ToggleRight className="w-4 h-4" aria-hidden="true" />
                <span>Below-Article ON</span>
              </>
            ) : (
              <>
                <ToggleLeft className="w-4 h-4" aria-hidden="true" />
                <span>Below-Article OFF</span>
              </>
            )}
          </button>
        </div>

        {/* Official Monetag Format Reality Notice (No fake video player) */}
        <div className="p-3.5 rounded-xl bg-sky-50/80 border border-sky-200 text-xs text-sky-950 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <div className="font-bold">
              About Video Ads on Monetag
            </div>
            <p className="text-[11px] text-sky-900 leading-relaxed">
              Monetag&apos;s official web publisher suite supports <strong>Vignette Banner</strong>, <strong>In-Page Push</strong>, <strong>Direct Link / SmartLink</strong>, <strong>Classic Push</strong>, and <strong>HTML/JS Zone Tags</strong> — Monetag does <strong>not</strong> offer an outstream or embedded website video player ad tag for ordinary news pages. Use this banner for a genuine Monetag HTML/JS Zone Tag, a Direct Link Sponsored Card, or a clickable Sponsor Image Banner.
            </p>
          </div>
        </div>

        {belowArticleValidation.warnings.map((warn, idx) => (
          <div
            key={idx}
            className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{warn}</span>
          </div>
        ))}

        {(belowArticleValidationError || belowArticleValidation.errors.length > 0) && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{belowArticleValidationError || belowArticleValidation.errors[0]}</span>
          </div>
        )}

        {/* Provider, Format & Disclosure Controls */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="ads-below-article-provider" className="block text-xs font-bold text-slate-700">
              Ad Provider
            </label>
            <select
              id="ads-below-article-provider"
              data-testid="ads-below-article-provider"
              value={currentBelowArticleAd.provider || 'monetag'}
              onChange={(e) =>
                updateBelowArticle({ provider: e.target.value as 'monetag' | 'other' })
              }
              className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
            >
              {AD_PROVIDER_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ads-below-article-format" className="block text-xs font-bold text-slate-700">
              Banner Mode / Ad Format
            </label>
            <select
              id="ads-below-article-format"
              data-testid="ads-below-article-format"
              value={currentBelowArticleAd.adFormat || 'code'}
              onChange={(e) =>
                updateBelowArticle({ adFormat: e.target.value as AdBannerFormat })
              }
              className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
            >
              <option value="code">HTML / JS Zone Script (Monetag / Custom)</option>
              <option value="direct_link">Monetag Direct Link Sponsored Card</option>
              <option value="banner">Clickable Sponsor Image Banner</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ads-below-article-label" className="block text-xs font-bold text-slate-700">
              Disclosure Label
            </label>
            <select
              id="ads-below-article-label"
              value={currentBelowArticleAd.label || 'Advertisement'}
              onChange={(e) => updateBelowArticle({ label: e.target.value })}
              className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
            >
              {AD_DISCLOSURE_LABEL_OPTIONS.map((lbl) => (
                <option key={lbl} value={lbl}>
                  {lbl}
                </option>
              ))}
            </select>
          </div>
        </div>

        {currentBelowArticleAd.provider === 'other' && (
          <div className="space-y-1.5 max-w-sm">
            <label htmlFor="ads-below-article-provider-label" className="block text-xs font-bold text-slate-700">
              Custom Network Name (Optional)
            </label>
            <input
              id="ads-below-article-provider-label"
              type="text"
              value={currentBelowArticleAd.providerLabel || ''}
              onChange={(e) => updateBelowArticle({ providerLabel: e.target.value })}
              placeholder="e.g. Direct Sponsor"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
            />
          </div>
        )}

        {/* Format A: HTML / JS Zone Script */}
        {(currentBelowArticleAd.adFormat || 'code') === 'code' && (
          <div className="space-y-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-700">
                  Have a Monetag &lt;script&gt; tag? Extract Zone ID &amp; Script URL automatically:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setBelowArticleValidationError(null);
                    setShowBelowArticleSnippetParser((prev) => !prev);
                  }}
                  className="text-[11px] font-bold text-teal-700 hover:text-teal-600 underline cursor-pointer"
                >
                  {showBelowArticleSnippetParser ? 'Hide Snippet Extractor' : 'Paste <script> to Auto-Fill'}
                </button>
              </div>
              {showBelowArticleSnippetParser && (
                <div className="space-y-2 pt-1">
                  <textarea
                    rows={3}
                    value={belowArticleSnippetDraft}
                    onChange={(e) => setBelowArticleSnippetDraft(e.target.value)}
                    data-testid="ads-below-article-snippet-paste"
                    placeholder={`<script src="https://..." data-zone="1234567" async data-cfasync="false"></script>`}
                    className="w-full p-2.5 font-mono text-xs border border-slate-300 rounded-lg bg-slate-900 text-teal-300 focus:ring-2 focus:ring-teal-500"
                  />
                  <button
                    type="button"
                    onClick={handleApplyBelowArticleSnippet}
                    data-testid="ads-below-article-snippet-apply"
                    className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Extract Zone ID &amp; Script URL
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="ads-below-article-zone" className="block text-xs font-bold text-slate-700">
                  Zone ID (Optional if using HTML)
                </label>
                <input
                  id="ads-below-article-zone"
                  data-testid="ads-below-article-zone-input"
                  type="text"
                  inputMode="numeric"
                  value={currentBelowArticleAd.zoneId || ''}
                  onChange={(e) =>
                    updateBelowArticle({ zoneId: e.target.value.replace(/\D/g, '').slice(0, 20) })
                  }
                  placeholder="e.g. 12392779"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <label htmlFor="ads-below-article-script-url" className="block text-xs font-bold text-slate-700">
                  Container Banner Script URL (HTTPS)
                </label>
                <input
                  id="ads-below-article-script-url"
                  data-testid="ads-below-article-script-url-input"
                  type="url"
                  value={currentBelowArticleAd.scriptUrl || ''}
                  onChange={(e) => updateBelowArticle({ scriptUrl: e.target.value })}
                  placeholder="Optional HTTPS container banner script URL"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="ads-below-article-code" className="block text-xs font-bold text-slate-700">
                  HTML / JavaScript Banner Code (Overrides Script URL when populated)
                </label>
                {belowArticleCodeAnalysis.hasBareJavaScript && (
                  <button
                    type="button"
                    onClick={() =>
                      updateBelowArticle({
                        code: `<script>\n${(currentBelowArticleAd.code || '').trim()}\n</script>`
                      })
                    }
                    className="text-[11px] font-bold text-indigo-700 underline cursor-pointer"
                  >
                    Wrap Raw JS in &lt;script&gt;...&lt;/script&gt;
                  </button>
                )}
              </div>
              <textarea
                id="ads-below-article-code"
                data-testid="ads-below-article-code-input"
                rows={4}
                value={currentBelowArticleAd.code || ''}
                onChange={(e) => updateBelowArticle({ code: e.target.value })}
                placeholder={`<script async src="https://..." data-cfasync="false"></script>`}
                className="w-full p-3 font-mono text-xs border border-slate-300 rounded-lg bg-slate-900 text-teal-300 focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>
        )}

        {/* Format B: Direct Link Sponsored Card */}
        {currentBelowArticleAd.adFormat === 'direct_link' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
            <div className="space-y-1.5 md:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="ads-below-article-direct-url" className="block text-xs font-bold text-slate-700">
                  Monetag Direct Link Destination URL (HTTPS)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    updateBelowArticle({
                      provider: 'monetag',
                      directLinkCard: {
                        ...(currentBelowArticleAd.directLinkCard ||
                          createDefaultInArticleDirectLinkCardConfig()),
                        directLinkUrl: VERIFIED_MONETAG_PRESETS.directLink.url,
                        headline:
                          currentBelowArticleAd.directLinkCard?.headline ||
                          'Featured Partner Resource',
                        ctaText:
                          currentBelowArticleAd.directLinkCard?.ctaText || 'Learn More'
                      }
                    })
                  }
                  className="text-[11px] font-semibold text-teal-700 hover:text-teal-600 underline cursor-pointer"
                >
                  Fill Verified Direct Link ({VERIFIED_MONETAG_PRESETS.directLink.zoneId})
                </button>
              </div>
              <input
                id="ads-below-article-direct-url"
                data-testid="ads-below-article-direct-url-input"
                type="url"
                value={currentBelowArticleAd.directLinkCard?.directLinkUrl || ''}
                onChange={(e) =>
                  updateBelowArticle({
                    directLinkCard: {
                      ...(currentBelowArticleAd.directLinkCard ||
                        createDefaultInArticleDirectLinkCardConfig()),
                      directLinkUrl: e.target.value
                    }
                  })
                }
                placeholder={VERIFIED_MONETAG_PRESETS.directLink.url}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ads-below-article-headline" className="block text-xs font-bold text-slate-700">
                Sponsored Card Headline
              </label>
              <input
                id="ads-below-article-headline"
                data-testid="ads-below-article-headline-input"
                type="text"
                value={currentBelowArticleAd.directLinkCard?.headline || ''}
                onChange={(e) =>
                  updateBelowArticle({
                    directLinkCard: {
                      ...(currentBelowArticleAd.directLinkCard ||
                        createDefaultInArticleDirectLinkCardConfig()),
                      headline: e.target.value
                    }
                  })
                }
                placeholder="Explore Partner Opportunities"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ads-below-article-cta" className="block text-xs font-bold text-slate-700">
                CTA Button Text
              </label>
              <input
                id="ads-below-article-cta"
                data-testid="ads-below-article-cta-input"
                type="text"
                value={currentBelowArticleAd.directLinkCard?.ctaText || ''}
                onChange={(e) =>
                  updateBelowArticle({
                    directLinkCard: {
                      ...(currentBelowArticleAd.directLinkCard ||
                        createDefaultInArticleDirectLinkCardConfig()),
                      ctaText: e.target.value
                    }
                  })
                }
                placeholder="Learn More"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ads-below-article-desc" className="block text-xs font-bold text-slate-700">
                Short Description (Optional)
              </label>
              <input
                id="ads-below-article-desc"
                type="text"
                value={currentBelowArticleAd.directLinkCard?.description || ''}
                onChange={(e) =>
                  updateBelowArticle({
                    directLinkCard: {
                      ...(currentBelowArticleAd.directLinkCard ||
                        createDefaultInArticleDirectLinkCardConfig()),
                      description: e.target.value
                    }
                  })
                }
                placeholder="Discover curated tools and sponsor offers."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ads-below-article-thumb" className="block text-xs font-bold text-slate-700">
                Thumbnail Image URL (Optional HTTPS)
              </label>
              <input
                id="ads-below-article-thumb"
                type="url"
                value={currentBelowArticleAd.directLinkCard?.thumbnailUrl || ''}
                onChange={(e) =>
                  updateBelowArticle({
                    directLinkCard: {
                      ...(currentBelowArticleAd.directLinkCard ||
                        createDefaultInArticleDirectLinkCardConfig()),
                      thumbnailUrl: e.target.value
                    }
                  })
                }
                placeholder="Optional real HTTPS image URL (leave blank if unused)"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
              />
              {isPlaceholderAdImageUrl(currentBelowArticleAd.directLinkCard?.thumbnailUrl) && (
                <p className="text-[11px] text-amber-800 m-0">
                  Placeholder thumbnail URLs (e.g. example.com) are ignored automatically; leave blank or enter a real HTTPS image.
                </p>
              )}
            </div>
          </div>
        )}

        {/* Format C: Clickable Sponsor Image Banner */}
        {currentBelowArticleAd.adFormat === 'banner' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="ads-below-article-img-url" className="block text-xs font-bold text-slate-700">
                Banner Image URL (HTTPS)
              </label>
              <input
                id="ads-below-article-img-url"
                data-testid="ads-below-article-img-input"
                type="url"
                value={currentBelowArticleAd.imageUrl || ''}
                onChange={(e) => updateBelowArticle({ imageUrl: e.target.value })}
                placeholder="Enter real HTTPS sponsor banner image URL (e.g. 728x90)"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ads-below-article-link-url" className="block text-xs font-bold text-slate-700">
                Destination Click URL
              </label>
              <input
                id="ads-below-article-link-url"
                type="url"
                value={currentBelowArticleAd.linkUrl || ''}
                onChange={(e) => updateBelowArticle({ linkUrl: e.target.value })}
                placeholder="https://partner-site.com"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ads-below-article-alt" className="block text-xs font-bold text-slate-700">
                Banner Alt Text
              </label>
              <input
                id="ads-below-article-alt"
                type="text"
                value={currentBelowArticleAd.altText || ''}
                onChange={(e) => updateBelowArticle({ altText: e.target.value })}
                placeholder="Sponsored Banner"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>
        )}

        {/* Device Toggles & Save Action */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                data-testid="ads-below-article-desktop-toggle"
                checked={currentBelowArticleAd.desktopEnabled !== false}
                onChange={(e) => updateBelowArticle({ desktopEnabled: e.target.checked })}
                className="w-3.5 h-3.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <Monitor className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <span>Desktop</span>
            </label>

            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                data-testid="ads-below-article-mobile-toggle"
                checked={currentBelowArticleAd.mobileEnabled !== false}
                onChange={(e) => updateBelowArticle({ mobileEnabled: e.target.checked })}
                className="w-3.5 h-3.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <Smartphone className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <span>Mobile</span>
            </label>

            <span className="text-[11px] text-slate-500">
              {formatDeviceVisibilitySummary(
                currentBelowArticleAd.mobileEnabled !== false,
                currentBelowArticleAd.desktopEnabled !== false
              )}
            </span>
          </div>

          <button
            type="button"
            onClick={handleValidatedBelowArticleSave}
            disabled={isSaving}
            data-testid="ads-below-article-save"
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
                <span>Save Below-Article Banner</span>
              </>
            )}
          </button>
        </div>

        {/* 4-Stage Truthful Telemetry Status Panel */}
        <div
          data-testid="ads-below-article-diagnostics"
          className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
              <span>Truthful 4-Stage Below-Article Banner Status</span>
            </span>
            <span className="text-[11px] text-slate-500">
              Script load does not count as an impression unless visible ad markup appears in the DOM.
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[11px]">
            <div className="p-2.5 rounded-lg bg-white border border-slate-200">
              <div className="font-bold text-slate-600">1. Configuration Saved</div>
              <div className="font-extrabold mt-0.5 text-slate-900">
                {!currentBelowArticleAd.enabled
                  ? 'Disabled'
                  : !belowArticleConfigReady
                  ? 'Incomplete (Needs Banner Code or Direct Link Card)'
                  : hasUnsavedChanges
                  ? 'Unsaved Edits Pending'
                  : syncOrigin === 'local_fallback'
                  ? 'Saved Locally Only (Firestore sync pending)'
                  : settings.masterEnabled
                  ? 'Saved in Firestore & Ready'
                  : 'Saved in Firestore (Master Switch OFF)'}
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-white border border-slate-200">
              <div className="font-bold text-slate-600">2. Ad Script Loaded</div>
              <div className="font-extrabold mt-0.5 text-slate-900">
                {!belowArticleRuntime
                  ? 'Awaiting public article visit'
                  : belowArticleRuntime.scriptStatus === 'loaded'
                  ? `Loaded (${belowArticleRuntime.scriptCount || 1} script)`
                  : belowArticleRuntime.scriptStatus === 'loading'
                  ? 'Loading script...'
                  : belowArticleRuntime.scriptStatus === 'error'
                  ? 'Failed / Blocked'
                  : belowArticleRuntime.scriptStatus === 'card_rendered'
                  ? 'Native Card / Image (No external script)'
                  : belowArticleRuntime.scriptStatus === 'suppressed_preview'
                  ? 'Paused on preview host'
                  : belowArticleRuntime.scriptStatus === 'suppressed_device'
                  ? `Hidden on ${belowArticleRuntime.deviceScope || 'current'} viewport`
                  : belowArticleRuntime.scriptStatus === 'master_off'
                  ? 'Paused (Master OFF)'
                  : belowArticleRuntime.scriptStatus === 'disabled'
                  ? 'Disabled'
                  : 'Idle'}
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-white border border-slate-200">
              <div className="font-bold text-slate-600">3. Ad Request Attempted</div>
              <div className="font-extrabold mt-0.5 text-slate-900">
                {!belowArticleRuntime
                  ? 'Not recorded yet'
                  : belowArticleRuntime.adRequestMade
                  ? 'Yes — Network Request Dispatched'
                  : belowArticleRuntime.scriptStatus === 'card_rendered'
                  ? 'No (Local Direct Link Card — zero external request)'
                  : 'No'}
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-white border border-slate-200">
              <div className="font-bold text-slate-600">4. Actual Advertisement Displayed</div>
              <div
                className={`font-extrabold mt-0.5 ${
                  belowArticleRuntime?.domFilled
                    ? 'text-emerald-700'
                    : belowArticleRuntime?.scriptStatus === 'loaded' ||
                      belowArticleRuntime?.scriptStatus === 'error'
                    ? 'text-amber-700'
                    : 'text-slate-900'
                }`}
              >
                {!belowArticleRuntime
                  ? 'Awaiting live article check'
                  : belowArticleRuntime.domFilled
                  ? 'Visible Creative Confirmed in DOM'
                  : belowArticleRuntime.scriptStatus === 'loaded'
                  ? 'Script Loaded Only — No Creative Markup Returned'
                  : belowArticleRuntime.scriptStatus === 'error'
                  ? 'No Creative Displayed (Blocked/Error)'
                  : 'Not Displayed'}
              </div>
            </div>
          </div>

          {belowArticleRuntime?.detail && (
            <p className="text-[11px] text-slate-600 m-0">
              Latest runtime note ({belowArticleRuntime.hostname || activeHostname}):{' '}
              <strong>{belowArticleRuntime.detail}</strong>
            </p>
          )}
        </div>

        {belowArticleStatus && (
          <div
            data-testid="ads-below-article-status"
            role="status"
            className={`p-3 rounded-xl border text-xs flex items-center gap-2 font-semibold ${
              belowArticleStatus.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {belowArticleStatus.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
            )}
            <span>{belowArticleStatus.text}</span>
          </div>
        )}
      </div>

      {/* ==================== SECTION 5: HEADER BANNER (BELOW STICKY HEADER) ==================== */}
      <div
        data-testid="ads-below-header-manager"
        className="bg-white p-6 rounded-2xl border-2 border-sky-200/90 shadow-sm space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-700 uppercase tracking-wider">
              <Megaphone className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Format 5 · 1. Header Advertising Area (Below Sticky Header)</span>
            </div>
            <h3 className="text-base font-extrabold text-slate-900 mt-0.5 flex items-center gap-2 flex-wrap">
              <span>Header Banner (Below Website Header)</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                  belowHeaderConfigReady && settings.masterEnabled
                    ? 'bg-emerald-100 text-emerald-800'
                    : currentBelowHeader.enabled
                    ? 'bg-amber-100 text-amber-900'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {belowHeaderConfigReady && settings.masterEnabled
                  ? 'CONFIG SAVED · READY'
                  : currentBelowHeader.enabled && !settings.masterEnabled
                  ? 'PAUSED · MASTER SWITCH OFF'
                  : currentBelowHeader.enabled
                  ? 'ENABLED · NEEDS AD CREATIVE'
                  : 'DISABLED'}
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 max-w-3xl">
              Renders inside a fixed-width, responsive banner container directly below the sticky website header on public pages and collapses cleanly with zero blank space when empty. Site-wide Vignette (12322670), In-Page Push (12322744), and Popunder scripts are kept isolated from this box.
            </p>
          </div>

          <button
            type="button"
            onClick={() => updateBelowHeader({ enabled: !currentBelowHeader.enabled })}
            data-testid="ads-below-header-enable-toggle"
            className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 transition-all cursor-pointer self-start sm:self-center shrink-0 ${
              currentBelowHeader.enabled
                ? 'bg-emerald-600 text-white shadow-xs hover:bg-emerald-500'
                : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
            }`}
          >
            {currentBelowHeader.enabled ? (
              <>
                <ToggleRight className="w-4 h-4" aria-hidden="true" />
                <span>Header Banner ON</span>
              </>
            ) : (
              <>
                <ToggleLeft className="w-4 h-4" aria-hidden="true" />
                <span>Header Banner OFF</span>
              </>
            )}
          </button>
        </div>

        {belowHeaderValidation.warnings.map((warn, idx) => (
          <div
            key={idx}
            className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{warn}</span>
          </div>
        ))}

        {(belowHeaderValidationError || belowHeaderValidation.errors.length > 0) && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{belowHeaderValidationError || belowHeaderValidation.errors[0]}</span>
          </div>
        )}

        {/* Provider, Format & Disclosure Controls */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="ads-below-header-provider" className="block text-xs font-bold text-slate-700">
              Ad Provider
            </label>
            <select
              id="ads-below-header-provider"
              data-testid="ads-below-header-provider"
              value={currentBelowHeader.provider || 'monetag'}
              onChange={(e) =>
                updateBelowHeader({ provider: e.target.value as 'monetag' | 'other' })
              }
              className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
            >
              {AD_PROVIDER_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ads-below-header-format" className="block text-xs font-bold text-slate-700">
              Banner Format
            </label>
            <select
              id="ads-below-header-format"
              data-testid="ads-below-header-format"
              value={currentBelowHeader.adFormat || 'code'}
              onChange={(e) =>
                updateBelowHeader({ adFormat: e.target.value as AdBannerFormat })
              }
              className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
            >
              <option value="code">HTML / JS Zone Script (Monetag / Custom)</option>
              <option value="direct_link">Monetag Direct Link Sponsored Card</option>
              <option value="banner">Clickable Sponsor Image Banner</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ads-below-header-label" className="block text-xs font-bold text-slate-700">
              Disclosure Label
            </label>
            <select
              id="ads-below-header-label"
              value={currentBelowHeader.label || 'Advertisement'}
              onChange={(e) => updateBelowHeader({ label: e.target.value })}
              className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
            >
              {AD_DISCLOSURE_LABEL_OPTIONS.map((lbl) => (
                <option key={lbl} value={lbl}>
                  {lbl}
                </option>
              ))}
            </select>
          </div>
        </div>

        {currentBelowHeader.provider === 'other' && (
          <div className="space-y-1.5 max-w-sm">
            <label htmlFor="ads-below-header-provider-label" className="block text-xs font-bold text-slate-700">
              Custom Network Name (Optional)
            </label>
            <input
              id="ads-below-header-provider-label"
              type="text"
              value={currentBelowHeader.providerLabel || ''}
              onChange={(e) => updateBelowHeader({ providerLabel: e.target.value })}
              placeholder="e.g. Direct Sponsor"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
            />
          </div>
        )}

        {/* Format A: HTML / JS Zone Script */}
        {(currentBelowHeader.adFormat || 'code') === 'code' && (
          <div className="space-y-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-700">
                  Have a banner &lt;script&gt; tag? Extract Zone ID &amp; Script URL automatically:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setBelowHeaderValidationError(null);
                    setShowBelowHeaderSnippetParser((prev) => !prev);
                  }}
                  className="text-[11px] font-bold text-teal-700 hover:text-teal-600 underline cursor-pointer"
                >
                  {showBelowHeaderSnippetParser ? 'Hide Snippet Extractor' : 'Paste <script> to Auto-Fill'}
                </button>
              </div>
              {showBelowHeaderSnippetParser && (
                <div className="space-y-2 pt-1">
                  <textarea
                    rows={3}
                    value={belowHeaderSnippetDraft}
                    onChange={(e) => setBelowHeaderSnippetDraft(e.target.value)}
                    data-testid="ads-below-header-snippet-paste"
                    placeholder={`<script src="https://..." data-zone="1234567" async data-cfasync="false"></script>`}
                    className="w-full p-2.5 font-mono text-xs border border-slate-300 rounded-lg bg-slate-900 text-teal-300 focus:ring-2 focus:ring-teal-500"
                  />
                  <button
                    type="button"
                    onClick={handleApplyBelowHeaderSnippet}
                    data-testid="ads-below-header-snippet-apply"
                    className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Extract Zone ID &amp; Script URL
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="ads-below-header-zone" className="block text-xs font-bold text-slate-700">
                  Zone ID (Optional)
                </label>
                <input
                  id="ads-below-header-zone"
                  data-testid="ads-below-header-zone-input"
                  type="text"
                  inputMode="numeric"
                  value={currentBelowHeader.zoneId || ''}
                  onChange={(e) =>
                    updateBelowHeader({ zoneId: e.target.value.replace(/\D/g, '').slice(0, 20) })
                  }
                  placeholder="Optional Zone ID"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <label htmlFor="ads-below-header-script-url" className="block text-xs font-bold text-slate-700">
                  Optional HTTPS Banner Script URL
                </label>
                <input
                  id="ads-below-header-script-url"
                  data-testid="ads-below-header-script-url-input"
                  type="url"
                  value={currentBelowHeader.scriptUrl || ''}
                  onChange={(e) => updateBelowHeader({ scriptUrl: e.target.value })}
                  placeholder="Optional HTTPS banner script URL"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="ads-below-header-code" className="block text-xs font-bold text-slate-700">
                  Banner HTML / JavaScript Code (Overrides Script URL when populated)
                </label>
                {belowHeaderCodeAnalysis.hasBareJavaScript && (
                  <button
                    type="button"
                    onClick={() =>
                      updateBelowHeader({
                        code: `<script>\n${(currentBelowHeader.code || '').trim()}\n</script>`
                      })
                    }
                    className="text-[11px] font-bold text-indigo-700 underline cursor-pointer"
                  >
                    Wrap Raw JS in &lt;script&gt;...&lt;/script&gt;
                  </button>
                )}
              </div>
              <textarea
                id="ads-below-header-code"
                data-testid="ads-below-header-code-input"
                rows={4}
                value={currentBelowHeader.code || ''}
                onChange={(e) => updateBelowHeader({ code: e.target.value })}
                placeholder={`<!-- Paste container-friendly Header Banner HTML / JS tag here -->\n<script async src="https://..." data-cfasync="false"></script>`}
                className="w-full p-3 font-mono text-xs border border-slate-300 rounded-lg bg-slate-900 text-teal-300 focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>
        )}

        {/* Format B: Direct Link Sponsored Card */}
        {currentBelowHeader.adFormat === 'direct_link' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
            <div className="space-y-1.5 md:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="ads-below-header-direct-url" className="block text-xs font-bold text-slate-700">
                  Monetag Direct Link Destination URL (HTTPS)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    updateBelowHeader({
                      provider: 'monetag',
                      directLinkCard: {
                        ...(currentBelowHeader.directLinkCard ||
                          createDefaultInArticleDirectLinkCardConfig()),
                        directLinkUrl: VERIFIED_MONETAG_PRESETS.directLink.url,
                        headline:
                          currentBelowHeader.directLinkCard?.headline ||
                          'Featured Partner Promotion',
                        ctaText:
                          currentBelowHeader.directLinkCard?.ctaText || 'Learn More'
                      }
                    })
                  }
                  className="text-[11px] font-semibold text-teal-700 hover:text-teal-600 underline cursor-pointer"
                >
                  Fill Verified Direct Link ({VERIFIED_MONETAG_PRESETS.directLink.zoneId})
                </button>
              </div>
              <input
                id="ads-below-header-direct-url"
                data-testid="ads-below-header-direct-url-input"
                type="url"
                value={currentBelowHeader.directLinkCard?.directLinkUrl || ''}
                onChange={(e) =>
                  updateBelowHeader({
                    directLinkCard: {
                      ...(currentBelowHeader.directLinkCard ||
                        createDefaultInArticleDirectLinkCardConfig()),
                      directLinkUrl: e.target.value
                    }
                  })
                }
                placeholder={VERIFIED_MONETAG_PRESETS.directLink.url}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ads-below-header-headline" className="block text-xs font-bold text-slate-700">
                Sponsored Card Headline
              </label>
              <input
                id="ads-below-header-headline"
                data-testid="ads-below-header-headline-input"
                type="text"
                value={currentBelowHeader.directLinkCard?.headline || ''}
                onChange={(e) =>
                  updateBelowHeader({
                    directLinkCard: {
                      ...(currentBelowHeader.directLinkCard ||
                        createDefaultInArticleDirectLinkCardConfig()),
                      headline: e.target.value
                    }
                  })
                }
                placeholder="Featured Partner Spotlight"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ads-below-header-cta" className="block text-xs font-bold text-slate-700">
                CTA Button Text
              </label>
              <input
                id="ads-below-header-cta"
                data-testid="ads-below-header-cta-input"
                type="text"
                value={currentBelowHeader.directLinkCard?.ctaText || ''}
                onChange={(e) =>
                  updateBelowHeader({
                    directLinkCard: {
                      ...(currentBelowHeader.directLinkCard ||
                        createDefaultInArticleDirectLinkCardConfig()),
                      ctaText: e.target.value
                    }
                  })
                }
                placeholder="Open Partner"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ads-below-header-desc" className="block text-xs font-bold text-slate-700">
                Short Description (Optional)
              </label>
              <input
                id="ads-below-header-desc"
                type="text"
                value={currentBelowHeader.directLinkCard?.description || ''}
                onChange={(e) =>
                  updateBelowHeader({
                    directLinkCard: {
                      ...(currentBelowHeader.directLinkCard ||
                        createDefaultInArticleDirectLinkCardConfig()),
                      description: e.target.value
                    }
                  })
                }
                placeholder="Clean top banner sponsorship message."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ads-below-header-thumb" className="block text-xs font-bold text-slate-700">
                Thumbnail Image URL (Optional HTTPS)
              </label>
              <input
                id="ads-below-header-thumb"
                type="url"
                value={currentBelowHeader.directLinkCard?.thumbnailUrl || ''}
                onChange={(e) =>
                  updateBelowHeader({
                    directLinkCard: {
                      ...(currentBelowHeader.directLinkCard ||
                        createDefaultInArticleDirectLinkCardConfig()),
                      thumbnailUrl: e.target.value
                    }
                  })
                }
                placeholder="Optional real HTTPS image URL (leave blank if unused)"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>
        )}

        {/* Format C: Clickable Sponsor Image Banner */}
        {currentBelowHeader.adFormat === 'banner' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="ads-below-header-img-url" className="block text-xs font-bold text-slate-700">
                Banner Image URL (HTTPS)
              </label>
              <input
                id="ads-below-header-img-url"
                data-testid="ads-below-header-img-input"
                type="url"
                value={currentBelowHeader.imageUrl || ''}
                onChange={(e) => updateBelowHeader({ imageUrl: e.target.value })}
                placeholder="Enter real HTTPS header banner image URL (e.g. 728x90)"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ads-below-header-link-url" className="block text-xs font-bold text-slate-700">
                Destination Click URL
              </label>
              <input
                id="ads-below-header-link-url"
                type="url"
                value={currentBelowHeader.linkUrl || ''}
                onChange={(e) => updateBelowHeader({ linkUrl: e.target.value })}
                placeholder="https://partner-site.com"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ads-below-header-alt" className="block text-xs font-bold text-slate-700">
                Banner Alt Text
              </label>
              <input
                id="ads-below-header-alt"
                type="text"
                value={currentBelowHeader.altText || ''}
                onChange={(e) => updateBelowHeader({ altText: e.target.value })}
                placeholder="Header Sponsor Banner"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>
        )}

        {/* Device Toggles & Save Action */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                data-testid="ads-below-header-desktop-toggle"
                checked={currentBelowHeader.desktopEnabled !== false}
                onChange={(e) => updateBelowHeader({ desktopEnabled: e.target.checked })}
                className="w-3.5 h-3.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <Monitor className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <span>Desktop</span>
            </label>

            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                data-testid="ads-below-header-mobile-toggle"
                checked={currentBelowHeader.mobileEnabled !== false}
                onChange={(e) => updateBelowHeader({ mobileEnabled: e.target.checked })}
                className="w-3.5 h-3.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <Smartphone className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <span>Mobile</span>
            </label>

            <span className="text-[11px] text-slate-500">
              {formatDeviceVisibilitySummary(
                currentBelowHeader.mobileEnabled !== false,
                currentBelowHeader.desktopEnabled !== false
              )}
            </span>
          </div>

          <button
            type="button"
            onClick={handleValidatedBelowHeaderSave}
            disabled={isSaving}
            data-testid="ads-below-header-save"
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
                <span>Save Header Banner</span>
              </>
            )}
          </button>
        </div>

        {/* 4-Stage Configuration & Runtime Status */}
        <div
          data-testid="ads-below-header-diagnostics"
          className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-sky-700" aria-hidden="true" />
              <span>Header Banner Configuration &amp; Live Runtime Status</span>
            </span>
            <span className="text-[11px] text-slate-500">
              Hides automatically if no creative is returned so no blank header box remains.
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[11px]">
            <div className="p-2.5 rounded-lg bg-white border border-slate-200">
              <div className="font-bold text-slate-600">1. Configuration Saved</div>
              <div className="font-extrabold mt-0.5 text-slate-900">
                {!currentBelowHeader.enabled
                  ? 'Disabled'
                  : !belowHeaderConfigReady
                  ? 'Incomplete (Needs Script URL, Code, Card, or Image)'
                  : hasUnsavedChanges
                  ? 'Unsaved Edits Pending'
                  : syncOrigin === 'local_fallback'
                  ? 'Saved Locally Only (Firestore sync pending)'
                  : settings.masterEnabled
                  ? 'Saved in Firestore & Ready'
                  : 'Saved in Firestore (Master Switch OFF)'}
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-white border border-slate-200">
              <div className="font-bold text-slate-600">2. Ad Script Loaded</div>
              <div className="font-extrabold mt-0.5 text-slate-900">
                {!belowHeaderRuntime
                  ? 'Awaiting public page visit'
                  : belowHeaderRuntime.scriptStatus === 'loaded'
                  ? `Loaded (${belowHeaderRuntime.scriptCount || 1} script)`
                  : belowHeaderRuntime.scriptStatus === 'loading'
                  ? 'Loading script...'
                  : belowHeaderRuntime.scriptStatus === 'error'
                  ? 'Failed / Blocked'
                  : belowHeaderRuntime.scriptStatus === 'card_rendered'
                  ? 'Native Card / Image (No external script)'
                  : belowHeaderRuntime.scriptStatus === 'suppressed_preview'
                  ? 'Paused on preview host'
                  : belowHeaderRuntime.scriptStatus === 'suppressed_device'
                  ? `Hidden on ${belowHeaderRuntime.deviceScope || 'current'} viewport`
                  : belowHeaderRuntime.scriptStatus === 'master_off'
                  ? 'Paused (Master OFF)'
                  : belowHeaderRuntime.scriptStatus === 'disabled'
                  ? 'Disabled'
                  : 'Idle'}
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-white border border-slate-200">
              <div className="font-bold text-slate-600">3. Ad Request Attempted</div>
              <div className="font-extrabold mt-0.5 text-slate-900">
                {!belowHeaderRuntime
                  ? 'Not recorded yet'
                  : belowHeaderRuntime.adRequestMade
                  ? 'Yes — Network Request Dispatched'
                  : belowHeaderRuntime.scriptStatus === 'card_rendered'
                  ? 'No (Local Direct Link Card — zero external request)'
                  : 'No'}
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-white border border-slate-200">
              <div className="font-bold text-slate-600">4. Actual Advertisement Displayed</div>
              <div
                className={`font-extrabold mt-0.5 ${
                  belowHeaderRuntime?.domFilled
                    ? 'text-emerald-700'
                    : belowHeaderRuntime?.scriptStatus === 'loaded' ||
                      belowHeaderRuntime?.scriptStatus === 'error'
                    ? 'text-amber-700'
                    : 'text-slate-900'
                }`}
              >
                {!belowHeaderRuntime
                  ? 'Awaiting live page check'
                  : belowHeaderRuntime.domFilled
                  ? 'Visible Creative Confirmed in DOM'
                  : belowHeaderRuntime.scriptStatus === 'loaded'
                  ? 'Script Loaded Only — No Creative Markup Returned'
                  : belowHeaderRuntime.scriptStatus === 'error'
                  ? 'No Creative Displayed (Blocked/Error)'
                  : 'Not Displayed'}
              </div>
            </div>
          </div>

          {belowHeaderRuntime?.detail && (
            <p className="text-[11px] text-slate-600 m-0">
              Latest runtime note ({belowHeaderRuntime.hostname || activeHostname}):{' '}
              <strong>{belowHeaderRuntime.detail}</strong>
            </p>
          )}
        </div>

        {belowHeaderStatus && (
          <div
            data-testid="ads-below-header-status"
            role="status"
            className={`p-3 rounded-xl border text-xs flex items-center gap-2 font-semibold ${
              belowHeaderStatus.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {belowHeaderStatus.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
            )}
            <span>{belowHeaderStatus.text}</span>
          </div>
        )}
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
              Expand to adjust Footer Banner, Homepage In-Feed slots, Onclick opt-in, site ownership &lt;meta name=&quot;monetag&quot;&gt; verification tags, or container sizing.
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
