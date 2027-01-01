import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ClipboardPaste,
  Columns,
  Copy,
  Eye,
  EyeOff,
  Film,
  Grid,
  History,
  Image as ImageIcon,
  Layers,
  Link2,
  Monitor,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Scissors,
  ShieldAlert,
  Smartphone,
  Tablet,
  Trash2,
  Undo2,
  Upload
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWebsiteDesign } from '../context/WebsiteDesignContext';
import {
  HeaderDesignerElement,
  HeaderDeviceViewport,
  HeaderElementType,
  MobileHeaderLayoutMode,
  VisualHeaderDesignConfig
} from '../types/platform';
import {
  HEADER_DEVICE_VIEWPORTS,
  HEADER_ELEMENT_LIBRARY,
  HeaderAlignDirection,
  HeaderResizeHandle,
  HeaderZAction,
  addColumnToHeaderRow,
  addHeaderRow,
  alignHeaderElements,
  applyMobileHeaderPreset,
  applyMobileHeaderTuning,
  clampElementResponsiveLayout,
  clearHeaderDesignerSessionDraft,
  cloneElementsForClipboard,
  createDefaultHeaderDesignerConfig,
  createElementsFromClipboardBlocks,
  createHeaderElementFromType,
  cutHeaderElements,
  deleteHeaderElements,
  duplicateSelectedHeaderElements,
  findHeaderDesignerVideoProblem,
  hasValidHeaderVideoSource,
  loadHeaderDesignerSessionDraft,
  moveHeaderElementByDelta,
  moveHeaderElementsToSection,
  normalizeVisualHeaderDesignConfig,
  pasteHeaderElements,
  removeColumnFromHeaderRow,
  saveHeaderDesignerSessionDraft,
  removeHeaderRow,
  reorderHeaderElementZIndex,
  resizeAdjacentHeaderColumns,
  resizeHeaderElementByHandle,
  resolveHeaderCanvasContainerStyle,
  stripTransientHeaderVideos
} from '../utils/headerDesignerUtils';
import {
  HEADER_CLIPBOARD_MARKER_PREFIX,
  PastedClipboardBlock,
  VIDEO_CLIPBOARD_REFERENCE_MESSAGE,
  dataUriToImageFile,
  dataUriToVideoFile,
  detectVideoClipboardReference,
  extractClipboardPayloadFromDataTransfer,
  looksLikeVideoUrl,
  resolveSafeVideoInputUrl,
  sanitizePastedHtmlDetailed,
  validateClipboardImageFile,
  validateClipboardVideoFile
} from '../utils/headerDesignerUtils';
import {
  captureVideoPosterThumbnail,
  uploadHeaderDesignerAsset,
  uploadHeaderVideoAsset
} from '../services/websiteDesignService';
import { HeaderElementRenderer } from './HeaderElementRenderer';
import { HeaderDesignerLayersPane } from './HeaderDesignerInspector';
import { HeaderDesignerInspector } from './HeaderDesignerInspector';
import { BlogCategory, DEFAULT_AI_BLOG_CATEGORIES } from '../types/platform';
import { subscribeToBlogCategories } from '../services/blogService';
import {
  isSafeHeaderBackgroundUrl,
  normalizeHeaderBackgroundSettings,
  resolveHeaderBackgroundOverlayRgba
} from '../utils/appearanceUtils';

const MOBILE_TEST_WIDTHS = [320, 360, 375, 390, 412] as const;

const RESIZE_HANDLES: Array<{ handle: HeaderResizeHandle; className: string; cursor: string }> = [
  { handle: 'nw', className: '-top-1.5 -left-1.5', cursor: 'nwse-resize' },
  { handle: 'n', className: '-top-1.5 left-1/2 -translate-x-1/2', cursor: 'ns-resize' },
  { handle: 'ne', className: '-top-1.5 -right-1.5', cursor: 'nesw-resize' },
  { handle: 'e', className: 'top-1/2 -translate-y-1/2 -right-1.5', cursor: 'ew-resize' },
  { handle: 'se', className: '-bottom-1.5 -right-1.5', cursor: 'nwse-resize' },
  { handle: 's', className: '-bottom-1.5 left-1/2 -translate-x-1/2', cursor: 'ns-resize' },
  { handle: 'sw', className: '-bottom-1.5 -left-1.5', cursor: 'nesw-resize' },
  { handle: 'w', className: 'top-1/2 -translate-y-1/2 -left-1.5', cursor: 'ew-resize' }
];

export const VisualHeaderDesigner: React.FC = () => {
  const { isAdmin } = useAuth();
  const {
    headerDesigner,
    publishedSettings,
    appearance,
    colors,
    logoUrl,
    versionHistory,
    isPublishing,
    isPreviewingDraft,
    setPreviewingDraft,
    updateDraftHeaderDesigner,
    saveHeaderDesignerDraft,
    saveHeaderDesignerSettings,
    restoreVersion
  } = useWebsiteDesign();

  const outerHeaderBackground = normalizeHeaderBackgroundSettings(appearance?.headerBackground);
  const showOuterHeaderBgImage =
    outerHeaderBackground.mode === 'image' && isSafeHeaderBackgroundUrl(outerHeaderBackground.imageUrl);
  const outerHeaderBgOverlayRgba = showOuterHeaderBgImage
    ? resolveHeaderBackgroundOverlayRgba(outerHeaderBackground, colors.headerText, colors.headerBg)
    : 'transparent';

  const [config, setConfig] = useState<VisualHeaderDesignConfig>(() => {
    const published = normalizeVisualHeaderDesignConfig(headerDesigner, publishedSettings);
    const sessionDraft = loadHeaderDesignerSessionDraft();
    if (sessionDraft) {
      const pubMs = headerDesigner?.updatedAt ? Date.parse(headerDesigner.updatedAt) : 0;
      const draftMs = sessionDraft.updatedAt ? Date.parse(sessionDraft.updatedAt) : 0;
      if (!pubMs || !draftMs || draftMs >= pubMs) {
        return sessionDraft;
      }
      clearHeaderDesignerSessionDraft();
    }
    return published;
  });
  const [past, setPast] = useState<VisualHeaderDesignConfig[]>([]);
  const [future, setFuture] = useState<VisualHeaderDesignConfig[]>([]);
  const [clipboard, setClipboard] = useState<HeaderDesignerElement[]>([]);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const [viewport, setViewport] = useState<HeaderDeviceViewport>('desktop');
  const [selectedElementIds, setSelectedElementIds] = useState<string[]>(() => {
    const preferred =
      config.elements.find((e) => e.type === 'site_title') ||
      config.elements[1] ||
      config.elements[0];
    return preferred ? [preferred.id] : [];
  });
  const [selectedRowId, setSelectedRowId] = useState<string | null>(
    () => config.rows[0]?.id || null
  );
  const [selectedColumnId, setSelectedColumnId] = useState<string | null>(
    () => config.rows[0]?.columns[0]?.id || null
  );

  const [showAddLibrary, setShowAddLibrary] = useState(false);
  const [showVideoUrlModal, setShowVideoUrlModal] = useState(false);
  const [videoUrlInputDraft, setVideoUrlInputDraft] = useState('');
  const [videoUrlInputError, setVideoUrlInputError] = useState<string | null>(null);
  const [showVersionMenu, setShowVersionMenu] = useState(false);
  const [isCleanPreview, setIsCleanPreview] = useState(false);
  const [showCenterGuide, setShowCenterGuide] = useState(false);
  const [isDraggingFileOverCanvas, setIsDraggingFileOverCanvas] = useState(false);
  const [editingTextElementId, setEditingTextElementId] = useState<string | null>(null);
  const [editingTextDraft, setEditingTextDraft] = useState('');
  const [dropTargetColumn, setDropTargetColumn] = useState<{
    rowId: string;
    columnId: string;
  } | null>(null);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);
  const [uploadingVideoIds, setUploadingVideoIds] = useState<string[]>([]);

  const canvasUploadInputRef = useRef<HTMLInputElement>(null);
  const canvasVideoUploadInputRef = useRef<HTMLInputElement>(null);
  const tempBlobUrlsRef = useRef<Set<string>>(new Set());
  const uploadingVideoIdsRef = useRef<Set<string>>(new Set());
  const failedVideoIdsRef = useRef<Set<string>>(new Set());
  const justFinishedInteractionRef = useRef(false);

  const [previewCategories, setPreviewCategories] = useState<BlogCategory[]>(
    DEFAULT_AI_BLOG_CATEGORIES
  );

  useEffect(() => {
    const unsub = subscribeToBlogCategories((cats) => {
      if (cats && cats.length > 0) setPreviewCategories(cats);
    });
    return () => unsub();
  }, []);

  // Refs for DOM bounding box measurements during drag / resize / column split
  const columnRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const containerRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const latestConfigRef = useRef<VisualHeaderDesignConfig>(config);
  latestConfigRef.current = config;

  // Sync from saved headerDesigner if admin hasn't dirtied local editor yet (or if published version is newer)
  useEffect(() => {
    if (!hasUnsavedChanges && headerDesigner) {
      const sessionDraft = loadHeaderDesignerSessionDraft();
      const pubMs = headerDesigner.updatedAt ? Date.parse(headerDesigner.updatedAt) : 0;
      const draftMs = sessionDraft?.updatedAt ? Date.parse(sessionDraft.updatedAt) : 0;
      const draftIsNewerOrEqual = Boolean(sessionDraft) && (!pubMs || !draftMs || draftMs >= pubMs);
      if (!draftIsNewerOrEqual) {
        if (sessionDraft) clearHeaderDesignerSessionDraft();
        const synced = normalizeVisualHeaderDesignConfig(headerDesigner, publishedSettings);
        latestConfigRef.current = synced;
        setConfig(synced);
      }
    }
  }, [headerDesigner, hasUnsavedChanges, publishedSettings]);

  const syncCleanDraftToContext = useCallback(
    (cfg: VisualHeaderDesignConfig) => {
      updateDraftHeaderDesigner(
        stripTransientHeaderVideos(cfg, {
          excludeIds: uploadingVideoIdsRef.current
        })
      );
    },
    [updateDraftHeaderDesigner]
  );

  const commitConfig = useCallback(
    (next: VisualHeaderDesignConfig, pushUndo = true) => {
      const prevSnapshot = latestConfigRef.current;
      latestConfigRef.current = next;
      if (pushUndo) {
        const cleanUndoSnapshot = stripTransientHeaderVideos(prevSnapshot, {
          excludeIds: uploadingVideoIdsRef.current
        });
        setPast((p) => [...p.slice(-29), cleanUndoSnapshot]);
        setFuture([]);
      }
      setConfig(next);
      setHasUnsavedChanges(true);
      syncCleanDraftToContext(next);
    },
    [syncCleanDraftToContext]
  );

  const trackVideoUploadState = useCallback((elementId: string, uploading: boolean) => {
    if (uploading) {
      uploadingVideoIdsRef.current.add(elementId);
    } else {
      uploadingVideoIdsRef.current.delete(elementId);
    }
    setUploadingVideoIds((prev) =>
      uploading ? (prev.includes(elementId) ? prev : [...prev, elementId]) : prev.filter((id) => id !== elementId)
    );
  }, []);

  const handleUndo = useCallback(() => {
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    const cleanCurrent = stripTransientHeaderVideos(latestConfigRef.current, {
      excludeIds: uploadingVideoIdsRef.current
    });
    latestConfigRef.current = previous;
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [cleanCurrent, ...f.slice(0, 29)]);
    setConfig(previous);
    setHasUnsavedChanges(true);
    syncCleanDraftToContext(previous);
  }, [past, syncCleanDraftToContext]);

  const handleRedo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[0];
    const cleanCurrent = stripTransientHeaderVideos(latestConfigRef.current, {
      excludeIds: uploadingVideoIdsRef.current
    });
    latestConfigRef.current = next;
    setFuture((f) => f.slice(1));
    setPast((p) => [...p.slice(-29), cleanCurrent]);
    setConfig(next);
    setHasUnsavedChanges(true);
    syncCleanDraftToContext(next);
  }, [future, syncCleanDraftToContext]);

  useEffect(() => {
    const blobSet = tempBlobUrlsRef.current;
    return () => {
      blobSet.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      });
      blobSet.clear();
    };
  }, []);

  const resolveActiveSectionTarget = useCallback(
    (overrideRowId?: string, overrideColumnId?: string) => {
      const cfg = latestConfigRef.current;
      const targetRowId = overrideRowId || selectedRowId || cfg.rows[0]?.id || '';
      const targetRow = cfg.rows.find((r) => r.id === targetRowId) || cfg.rows[0];
      const targetColId =
        overrideColumnId && targetRow?.columns.some((c) => c.id === overrideColumnId)
          ? overrideColumnId
          : selectedColumnId && targetRow?.columns.some((c) => c.id === selectedColumnId)
          ? selectedColumnId
          : targetRow?.columns[0]?.id || '';
      return {
        rowId: targetRow?.id || targetRowId,
        columnId: targetColId
      };
    },
    [selectedRowId, selectedColumnId]
  );

  const insertImageFileToCanvas = useCallback(
    async (
      fileOrBlob: File | Blob,
      options?: {
        rowId?: string;
        columnId?: string;
        xPercent?: number;
        yPercent?: number;
        label?: string;
      }
    ) => {
      const validation = validateClipboardImageFile(fileOrBlob);
      if (!validation.valid) {
        setStatusBanner({
          type: 'error',
          text: validation.error || 'Only PNG, JPEG, WebP, and GIF images up to 10 MB are allowed.'
        });
        return;
      }

      const cfg = latestConfigRef.current;
      const { rowId, columnId } = resolveActiveSectionTarget(options?.rowId, options?.columnId);
      if (!rowId || !columnId) return;

      const selectedEl = cfg.elements.find((e) => e.id === selectedElementIds[0]);
      const baseX =
        options?.xPercent ??
        (selectedEl && selectedEl.layout[viewport].xPercent > 36
          ? Math.min(74, selectedEl.layout[viewport].xPercent + 3)
          : 50);
      const baseY =
        options?.yPercent ??
        (selectedEl && selectedEl.layout[viewport].xPercent > 36
          ? Math.min(70, selectedEl.layout[viewport].yPercent + 6)
          : 18);

      const maxZ = cfg.elements.reduce((m, el) => Math.max(m, el.zIndex), 15);
      const rawName =
        options?.label ||
        (fileOrBlob instanceof File && fileOrBlob.name ? fileOrBlob.name.replace(/\.[^.]+$/, '') : 'Pasted Image');

      const previewUrl =
        typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(fileOrBlob)
          : '';
      if (previewUrl) tempBlobUrlsRef.current.add(previewUrl);

      const imgEl = createHeaderElementFromType('image', rowId, columnId, undefined, maxZ + 1);
      imgEl.name = rawName.slice(0, 48) || 'Pasted Image';
      imgEl.props = {
        ...imgEl.props,
        imageUrl: previewUrl,
        imageAlt: rawName.slice(0, 90) || 'Pasted Header Image',
        imageFit: 'contain'
      };
      imgEl.layout = {
        desktop: clampElementResponsiveLayout(
          { xPercent: baseX, yPercent: baseY, widthPercent: 14, heightPx: 48, visible: true },
          imgEl.minWidthPercent,
          imgEl.maxWidthPercent,
          imgEl.minHeightPx,
          imgEl.maxHeightPx
        ),
        tablet: clampElementResponsiveLayout(
          { xPercent: baseX, yPercent: baseY, widthPercent: 20, heightPx: 44, visible: true },
          imgEl.minWidthPercent,
          imgEl.maxWidthPercent,
          imgEl.minHeightPx,
          imgEl.maxHeightPx
        ),
        mobile: clampElementResponsiveLayout(
          { xPercent: Math.min(62, baseX), yPercent: baseY, widthPercent: 30, heightPx: 40, visible: true },
          imgEl.minWidthPercent,
          imgEl.maxWidthPercent,
          imgEl.minHeightPx,
          imgEl.maxHeightPx
        )
      };

      const nextConfig: VisualHeaderDesignConfig = {
        ...cfg,
        elements: [...cfg.elements, imgEl]
      };
      commitConfig(nextConfig);
      setSelectedElementIds([imgEl.id]);
      setSelectedRowId(rowId);
      setSelectedColumnId(columnId);
      setStatusBanner({
        type: 'success',
        text: `Pasted "${imgEl.name}" onto canvas. Securing image asset...`
      });

      try {
        const uploadRes = await uploadHeaderDesignerAsset(fileOrBlob, imgEl.name);
        if (uploadRes.success && uploadRes.url) {
          const latest = latestConfigRef.current;
          const updated: VisualHeaderDesignConfig = {
            ...latest,
            elements: latest.elements.map((el) =>
              el.id === imgEl.id
                ? { ...el, props: { ...el.props, imageUrl: uploadRes.url } }
                : el
            )
          };
          commitConfig(updated, false);
          if (previewUrl) {
            try {
              URL.revokeObjectURL(previewUrl);
            } catch {
              // ignore
            }
            tempBlobUrlsRef.current.delete(previewUrl);
          }
          setStatusBanner({
            type: 'success',
            text: uploadRes.isStorage
              ? `Pasted image "${imgEl.name}" uploaded to Firebase Storage and ready to save.`
              : `Pasted image "${imgEl.name}" optimized and placed on canvas.`
          });
        } else {
          const isAuthNotice = /authentication/i.test(uploadRes.error || '');
          setStatusBanner({
            type: isAuthNotice ? 'info' : 'error',
            text: isAuthNotice
              ? `Pasted "${imgEl.name}" onto canvas preview. Move, resize, crop, or rotate freely; live Google Admin sign-in persists binary uploads to Firebase Storage.`
              : uploadRes.error || 'Image placed in current preview session, but cloud upload failed.'
          });
        }
      } catch (err: unknown) {
        setStatusBanner({
          type: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'Image placed on canvas preview, but cloud upload failed.'
        });
      }
    },
    [resolveActiveSectionTarget, selectedElementIds, viewport, commitConfig]
  );

  const insertVideoFileToCanvas = useCallback(
    async (
      fileOrBlob: File | Blob,
      options?: {
        rowId?: string;
        columnId?: string;
        xPercent?: number;
        yPercent?: number;
        label?: string;
      }
    ) => {
      const validation = validateClipboardVideoFile(fileOrBlob);
      if (!validation.valid) {
        setStatusBanner({
          type: 'error',
          text:
            validation.error ||
            'Only lightweight MP4, WebM, and MOV videos up to 25 MB are allowed.'
        });
        return;
      }

      const cfg = latestConfigRef.current;
      const { rowId, columnId } = resolveActiveSectionTarget(options?.rowId, options?.columnId);
      if (!rowId || !columnId) return;

      const selectedEl = cfg.elements.find((e) => e.id === selectedElementIds[0]);
      const baseX =
        options?.xPercent ??
        (selectedEl && selectedEl.layout[viewport].xPercent > 36
          ? Math.min(70, selectedEl.layout[viewport].xPercent + 3)
          : 54);
      const baseY =
        options?.yPercent ??
        (selectedEl && selectedEl.layout[viewport].xPercent > 36
          ? Math.min(68, selectedEl.layout[viewport].yPercent + 6)
          : 12);

      const maxZ = cfg.elements.reduce((m, el) => Math.max(m, el.zIndex), 15);
      const rawName =
        options?.label ||
        (fileOrBlob instanceof File && fileOrBlob.name
          ? fileOrBlob.name.replace(/\.[^.]+$/, '')
          : 'Header Video');

      const previewUrl =
        typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(fileOrBlob)
          : '';
      if (previewUrl) tempBlobUrlsRef.current.add(previewUrl);

      const posterThumb = await captureVideoPosterThumbnail(fileOrBlob).catch(() => '');

      const vidEl = createHeaderElementFromType('video', rowId, columnId, undefined, maxZ + 1);
      vidEl.name = rawName.slice(0, 48) || 'Header Video';
      vidEl.props = {
        ...vidEl.props,
        videoSourceType: 'direct',
        videoUrl: previewUrl,
        videoEmbedUrl: '',
        videoMimeType: validation.mimeType,
        ...(posterThumb ? { posterUrl: posterThumb } : {}),
        autoplay: true,
        muted: true,
        loop: true,
        playsInline: true,
        showControls: false,
        showSoundToggle: false,
        videoFit: 'cover',
        objectPosition: 'center',
        pauseWhenOffscreen: true,
        preloadMode: 'metadata'
      };
      vidEl.layout = {
        desktop: clampElementResponsiveLayout(
          { xPercent: baseX, yPercent: baseY, widthPercent: 18, heightPx: 56, visible: true },
          vidEl.minWidthPercent,
          vidEl.maxWidthPercent,
          vidEl.minHeightPx,
          vidEl.maxHeightPx
        ),
        tablet: clampElementResponsiveLayout(
          { xPercent: baseX, yPercent: baseY, widthPercent: 24, heightPx: 52, visible: true },
          vidEl.minWidthPercent,
          vidEl.maxWidthPercent,
          vidEl.minHeightPx,
          vidEl.maxHeightPx
        ),
        mobile: clampElementResponsiveLayout(
          viewport === 'mobile'
            ? { xPercent: Math.min(66, baseX), yPercent: Math.max(44, baseY), widthPercent: 28, heightPx: 36, visible: true }
            : { xPercent: 68, yPercent: 48, widthPercent: 20, heightPx: 34, visible: true },
          vidEl.minWidthPercent,
          vidEl.maxWidthPercent,
          vidEl.minHeightPx,
          vidEl.maxHeightPx
        )
      };

      const preInsertCfg = latestConfigRef.current;
      const nextConfig: VisualHeaderDesignConfig = {
        ...preInsertCfg,
        elements: [...preInsertCfg.elements, vidEl]
      };
      // Show live blob preview immediately in the canvas WITHOUT pushing temporary blob: state into Undo history or context draftSettings
      trackVideoUploadState(vidEl.id, true);
      latestConfigRef.current = nextConfig;
      setConfig(nextConfig);
      setHasUnsavedChanges(true);
      setSelectedElementIds([vidEl.id]);
      setSelectedRowId(rowId);
      setSelectedColumnId(columnId);
      setStatusBanner({
        type: 'info',
        text: `Processing & uploading video "${vidEl.name}"... Wait for completion before publishing.`
      });

      const cleanupTemporaryPreview = () => {
        if (previewUrl) {
          try {
            URL.revokeObjectURL(previewUrl);
          } catch {
            // ignore
          }
          tempBlobUrlsRef.current.delete(previewUrl);
        }
      };

      const removeFailedTemporaryElement = () => {
        failedVideoIdsRef.current.add(vidEl.id);
        const latest = latestConfigRef.current;
        const filtered: VisualHeaderDesignConfig = {
          ...latest,
          elements: latest.elements.filter((el) => el.id !== vidEl.id)
        };
        latestConfigRef.current = filtered;
        setConfig(filtered);
        setPast((prevPast) =>
          prevPast.map((snap) => ({
            ...snap,
            elements: snap.elements.filter((el) => el.id !== vidEl.id)
          }))
        );
        setFuture((prevFuture) =>
          prevFuture.map((snap) => ({
            ...snap,
            elements: snap.elements.filter((el) => el.id !== vidEl.id)
          }))
        );
        setSelectedElementIds((prev) => prev.filter((id) => id !== vidEl.id));
        syncCleanDraftToContext(filtered);
      };

      try {
        const uploadRes = await uploadHeaderVideoAsset(fileOrBlob, vidEl.name);
        if (uploadRes.success && uploadRes.url) {
          const latest = latestConfigRef.current;
          if (!latest.elements.some((el) => el.id === vidEl.id)) {
            // User deleted the video before upload finished
            cleanupTemporaryPreview();
            return;
          }
          const updatedConfig: VisualHeaderDesignConfig = {
            ...latest,
            elements: latest.elements.map((el) =>
              el.id === vidEl.id
                ? {
                    ...el,
                    props: {
                      ...el.props,
                      videoSourceType: 'direct',
                      videoUrl: uploadRes.url,
                      videoEmbedUrl: '',
                      videoMimeType: uploadRes.mimeType || validation.mimeType,
                      autoplay: el.props.autoplay !== false,
                      muted: true,
                      loop: el.props.loop !== false,
                      playsInline: true,
                      ...(uploadRes.posterUrl || posterThumb
                        ? { posterUrl: uploadRes.posterUrl || posterThumb }
                        : {})
                    }
                  }
                : el
            )
          };
          latestConfigRef.current = updatedConfig;
          const cleanUndoSnap = stripTransientHeaderVideos(preInsertCfg, {
            excludeIds: uploadingVideoIdsRef.current
          });
          setPast((p) => [...p.slice(-29), cleanUndoSnap]);
          setFuture([]);
          setConfig(updatedConfig);
          setHasUnsavedChanges(true);
          // Clear uploading flag before syncing draft so persistent URL is included
          trackVideoUploadState(vidEl.id, false);
          syncCleanDraftToContext(updatedConfig);
          if (loadHeaderDesignerSessionDraft()) {
            saveHeaderDesignerSessionDraft(
              stripTransientHeaderVideos(updatedConfig, {
                excludeIds: uploadingVideoIdsRef.current
              })
            );
          }
          cleanupTemporaryPreview();
          setStatusBanner({
            type: 'success',
            text: uploadRes.isFirestoreAsset
              ? `Video "${vidEl.name}" saved persistently in Cloud Firestore with muted autoplay and ready to publish.`
              : `Video "${vidEl.name}" uploaded to Firebase Storage with muted autoplay and ready to publish.`
          });
        } else {
          cleanupTemporaryPreview();
          removeFailedTemporaryElement();
          setStatusBanner({
            type: 'error',
            text:
              uploadRes.error ||
              `Video "${vidEl.name}" could not be uploaded to permanent storage. Use "Upload Video" or click "Video URL" to paste a hosted HTTPS MP4/WebM or YouTube/Vimeo link.`
          });
        }
      } catch (err: unknown) {
        cleanupTemporaryPreview();
        removeFailedTemporaryElement();
        setStatusBanner({
          type: 'error',
          text:
            err instanceof Error
              ? err.message
              : `Video "${vidEl.name}" could not be uploaded to permanent storage. Use "Video URL" to paste a hosted HTTPS video link.`
        });
      } finally {
        trackVideoUploadState(vidEl.id, false);
      }
    },
    [resolveActiveSectionTarget, selectedElementIds, viewport, syncCleanDraftToContext, trackVideoUploadState]
  );

  const insertVideoFromUrlToCanvas = useCallback(
    (rawUrl: string): boolean => {
      const resolved = resolveSafeVideoInputUrl(rawUrl);
      if (!resolved.valid) {
        setVideoUrlInputError(
          resolved.error || 'Enter a safe HTTPS MP4/WebM/MOV link or YouTube/Vimeo URL.'
        );
        return false;
      }
      const cfg = latestConfigRef.current;
      const { rowId, columnId } = resolveActiveSectionTarget();
      if (!rowId || !columnId) return false;
      const maxZ = cfg.elements.reduce((m, el) => Math.max(m, el.zIndex), 15);
      const vidEl = createHeaderElementFromType('video', rowId, columnId, undefined, maxZ + 1);
      vidEl.name = resolved.sourceType === 'embed' ? 'Embedded Video' : 'Header Video';
      vidEl.props = {
        ...vidEl.props,
        videoSourceType: resolved.sourceType || 'direct',
        videoUrl: resolved.videoUrl || '',
        videoEmbedUrl: resolved.videoEmbedUrl || '',
        ...(resolved.mimeType ? { videoMimeType: resolved.mimeType } : {}),
        autoplay: true,
        muted: true,
        loop: true,
        playsInline: true,
        showControls: false,
        showSoundToggle: false
      };
      vidEl.layout = {
        ...vidEl.layout,
        mobile: clampElementResponsiveLayout(
          viewport === 'mobile'
            ? { xPercent: 66, yPercent: 46, widthPercent: 28, heightPx: 36, visible: true }
            : { xPercent: 68, yPercent: 48, widthPercent: 20, heightPx: 34, visible: true },
          vidEl.minWidthPercent,
          vidEl.maxWidthPercent,
          vidEl.minHeightPx,
          vidEl.maxHeightPx
        )
      };
      commitConfig({ ...cfg, elements: [...cfg.elements, vidEl] });
      setSelectedElementIds([vidEl.id]);
      setSelectedRowId(rowId);
      setSelectedColumnId(columnId);
      setShowVideoUrlModal(false);
      setVideoUrlInputDraft('');
      setVideoUrlInputError(null);
      setStatusBanner({
        type: 'success',
        text:
          resolved.sourceType === 'embed'
            ? 'Embedded video added with muted autoplay. Drag or resize edges to fit your header.'
            : 'Video added with muted autoplay. Drag or resize edges to fit your header.'
      });
      return true;
    },
    [resolveActiveSectionTarget, commitConfig, viewport]
  );

  const insertClipboardBlocksToCanvas = useCallback(
    (blocks: PastedClipboardBlock[]) => {
      if (blocks.length === 0) return;
      const cfg = latestConfigRef.current;
      const { rowId, columnId } = resolveActiveSectionTarget();
      if (!rowId || !columnId) return;

      const selectedEl = cfg.elements.find((e) => e.id === selectedElementIds[0]);
      const baseX =
        selectedEl && selectedEl.layout[viewport].xPercent > 36
          ? Math.min(68, selectedEl.layout[viewport].xPercent + 3)
          : 34;
      const baseY =
        selectedEl && selectedEl.layout[viewport].xPercent > 36
          ? Math.min(72, selectedEl.layout[viewport].yPercent + 8)
          : 18;

      const res = createElementsFromClipboardBlocks(blocks, cfg.elements, rowId, columnId, {
        xPercent: baseX,
        yPercent: baseY
      });
      if (res.createdIds.length === 0) return;

      commitConfig({ ...cfg, elements: res.elements });
      setSelectedElementIds(res.createdIds);
      setSelectedRowId(rowId);
      setSelectedColumnId(columnId);
      setStatusBanner({
        type: 'success',
        text: `Pasted ${res.createdIds.length} formatted element${res.createdIds.length > 1 ? 's' : ''} onto header canvas.`
      });

      // Automatically upload any safe data:image URIs parsed from pasted HTML into Firebase Storage
      res.elements
        .filter((el) => res.createdIds.includes(el.id) && el.type === 'image' && el.props.imageUrl?.startsWith('data:'))
        .forEach(async (imgEl) => {
          const file = dataUriToImageFile(imgEl.props.imageUrl || '', imgEl.name);
          if (!file) return;
          const uploadRes = await uploadHeaderDesignerAsset(file, imgEl.name);
          if (uploadRes.success && uploadRes.url) {
            const latest = latestConfigRef.current;
            commitConfig(
              {
                ...latest,
                elements: latest.elements.map((item) =>
                  item.id === imgEl.id
                    ? { ...item, props: { ...item.props, imageUrl: uploadRes.url } }
                    : item
                )
              },
              false
            );
          }
        });
    },
    [resolveActiveSectionTarget, selectedElementIds, viewport, commitConfig]
  );

  const handleCopy = useCallback(() => {
    if (selectedElementIds.length === 0) return;
    const copied = cloneElementsForClipboard(latestConfigRef.current.elements, selectedElementIds);
    setClipboard(copied);
    try {
      navigator.clipboard?.writeText?.(
        `${HEADER_CLIPBOARD_MARKER_PREFIX}${copied.map((c) => c.id).join(',')}-->`
      )?.catch(() => {});
    } catch {
      // ignore clipboard write restrictions
    }
    setStatusBanner({
      type: 'success',
      text: `Copied ${copied.length} element${copied.length > 1 ? 's' : ''} to clipboard.`
    });
  }, [selectedElementIds]);

  const handlePasteInternal = useCallback(() => {
    if (clipboard.length === 0) return false;
    const { rowId, columnId } = resolveActiveSectionTarget();
    const res = pasteHeaderElements(latestConfigRef.current.elements, clipboard, {
      targetRowId: rowId,
      targetColumnId: columnId
    });
    if (res.pastedIds.length > 0) {
      commitConfig({ ...latestConfigRef.current, elements: res.elements });
      setSelectedElementIds(res.pastedIds);
      setStatusBanner({
        type: 'success',
        text: `Pasted ${res.pastedIds.length} copied element${res.pastedIds.length > 1 ? 's' : ''}.`
      });
      return true;
    }
    return false;
  }, [clipboard, resolveActiveSectionTarget, commitConfig]);

  const handleCut = useCallback(() => {
    if (selectedElementIds.length === 0) return;
    const res = cutHeaderElements(latestConfigRef.current.elements, selectedElementIds);
    if (res.clipboard.length === 0) {
      setStatusBanner({
        type: 'error',
        text: 'Locked elements cannot be cut. Unlock the element first.'
      });
      return;
    }
    setClipboard(res.clipboard);
    try {
      navigator.clipboard?.writeText?.(
        `${HEADER_CLIPBOARD_MARKER_PREFIX}${res.clipboard.map((c) => c.id).join(',')}-->`
      )?.catch(() => {});
    } catch {
      // ignore
    }
    commitConfig({ ...latestConfigRef.current, elements: res.elements });
    setSelectedElementIds([]);
    setStatusBanner({
      type: 'success',
      text: `Cut ${res.clipboard.length} element${res.clipboard.length > 1 ? 's' : ''} to clipboard.`
    });
  }, [selectedElementIds, commitConfig]);

  const handlePasteFromClipboardButton = useCallback(async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.read === 'function') {
        const items = await navigator.clipboard.read();
        let plainText = '';
        let uriListText = '';
        let htmlText = '';
        const foundImages: File[] = [];
        const foundVideos: File[] = [];
        let sawUnsupportedVideoMime = '';

        for (const item of items) {
          for (const type of item.types) {
            const baseType = type.toLowerCase().split(';')[0].trim();
            if (
              baseType === 'image/png' ||
              baseType === 'image/jpeg' ||
              baseType === 'image/jpg' ||
              baseType === 'image/webp' ||
              baseType === 'image/gif'
            ) {
              const blob = await item.getType(type);
              const normalizedMime = baseType === 'image/jpg' ? 'image/jpeg' : baseType;
              const ext = normalizedMime.split('/')[1] || 'png';
              foundImages.push(new File([blob], `clipboard_${Date.now()}.${ext}`, { type: normalizedMime }));
            } else if (baseType === 'video/mp4' || baseType === 'video/webm' || baseType === 'video/quicktime') {
              const blob = await item.getType(type);
              const ext = baseType === 'video/quicktime' ? 'mov' : baseType.split('/')[1] || 'mp4';
              foundVideos.push(new File([blob], `clipboard_video_${Date.now()}.${ext}`, { type: baseType }));
            } else if (baseType.startsWith('video/')) {
              sawUnsupportedVideoMime = baseType;
            } else if (baseType === 'text/html' && !htmlText) {
              const blob = await item.getType(type);
              htmlText = await blob.text();
            } else if (baseType === 'text/uri-list' && !uriListText) {
              const blob = await item.getType(type);
              uriListText = await blob.text();
            } else if (baseType === 'text/plain' && !plainText) {
              const blob = await item.getType(type);
              plainText = await blob.text();
            }
          }
        }

        if (plainText.startsWith(HEADER_CLIPBOARD_MARKER_PREFIX) && clipboard.length > 0) {
          handlePasteInternal();
          return;
        }

        if (foundVideos.length > 0) {
          for (const vidFile of foundVideos.slice(0, 2)) {
            await insertVideoFileToCanvas(vidFile);
          }
          return;
        }

        if (foundImages.length > 0) {
          for (const imgFile of foundImages.slice(0, 3)) {
            await insertImageFileToCanvas(imgFile);
          }
          return;
        }

        const htmlRes = htmlText ? sanitizePastedHtmlDetailed(htmlText) : { blocks: [], rejectedReasons: [] };
        const dataVideoBlocks = htmlRes.blocks.filter(
          (b): b is Extract<PastedClipboardBlock, { kind: 'video' }> => b.kind === 'video' && Boolean(b.isDataUri)
        );
        const regularBlocks = htmlRes.blocks.filter(
          (b) => !(b.kind === 'video' && b.isDataUri)
        );

        if (dataVideoBlocks.length > 0) {
          for (const vBlk of dataVideoBlocks.slice(0, 2)) {
            const file = dataUriToVideoFile(vBlk.src, vBlk.label || 'pasted-video');
            if (file) {
              await insertVideoFileToCanvas(file, { label: vBlk.label });
            } else {
              setStatusBanner({ type: 'error', text: VIDEO_CLIPBOARD_REFERENCE_MESSAGE });
            }
          }
          if (regularBlocks.length > 0) {
            insertClipboardBlocksToCanvas(regularBlocks);
          }
          return;
        }

        const cleanPlain = plainText.replace(/\r\n/g, '\n').trim().slice(0, 500);
        const uriCandidate =
          uriListText
            .split(/\r?\n/)
            .map((l) => l.trim())
            .find((l) => l.length > 0 && !l.startsWith('#')) || '';

        if (
          regularBlocks.length === 1 &&
          (regularBlocks[0].kind === 'text' || regularBlocks[0].kind === 'heading')
        ) {
          const onlyBlk = regularBlocks[0];
          const linkHref = onlyBlk.runs.find((r) => Boolean(r.href))?.href || '';
          const refCandidate =
            detectVideoClipboardReference(uriCandidate) ||
            detectVideoClipboardReference(cleanPlain) ||
            detectVideoClipboardReference(onlyBlk.text) ||
            detectVideoClipboardReference(linkHref);
          if (refCandidate) {
            setStatusBanner({ type: 'error', text: refCandidate });
            return;
          }
          const vidUrlCandidate = [uriCandidate, cleanPlain, linkHref, onlyBlk.text.trim()].find(
            (c) => c && looksLikeVideoUrl(c)
          );
          if (vidUrlCandidate) {
            const vidResolved = resolveSafeVideoInputUrl(vidUrlCandidate);
            if (vidResolved.valid) {
              insertClipboardBlocksToCanvas([
                {
                  kind: 'video',
                  src: vidResolved.videoUrl || vidUrlCandidate,
                  sourceType: vidResolved.sourceType || 'direct',
                  embedUrl: vidResolved.videoEmbedUrl,
                  mimeType: vidResolved.mimeType,
                  label: vidResolved.sourceType === 'embed' ? 'Embedded Video' : 'Header Video'
                }
              ]);
              return;
            }
          }
        }

        if (regularBlocks.length > 0) {
          insertClipboardBlocksToCanvas(regularBlocks);
          return;
        }

        if (htmlRes.rejectedReasons.length > 0) {
          setStatusBanner({ type: 'error', text: htmlRes.rejectedReasons[0] });
          return;
        }

        const refError = detectVideoClipboardReference(uriCandidate || cleanPlain);
        if (refError) {
          setStatusBanner({ type: 'error', text: refError });
          return;
        }

        if (sawUnsupportedVideoMime) {
          setStatusBanner({
            type: 'error',
            text: `Unsupported clipboard video format (${sawUnsupportedVideoMime}). Use MP4, WebM, or MOV via "Upload Video" or paste a hosted "Video URL".`
          });
          return;
        }

        const candidateVideoUrl = uriCandidate || cleanPlain;
        const videoFromUrl =
          candidateVideoUrl && looksLikeVideoUrl(candidateVideoUrl)
            ? resolveSafeVideoInputUrl(candidateVideoUrl)
            : null;
        if (videoFromUrl?.valid) {
          insertClipboardBlocksToCanvas([
            {
              kind: 'video',
              src: videoFromUrl.videoUrl || candidateVideoUrl,
              sourceType: videoFromUrl.sourceType || 'direct',
              embedUrl: videoFromUrl.videoEmbedUrl,
              mimeType: videoFromUrl.mimeType,
              label: videoFromUrl.sourceType === 'embed' ? 'Embedded Video' : 'Header Video'
            }
          ]);
          return;
        }

        if (cleanPlain) {
          insertClipboardBlocksToCanvas([{ kind: 'text', text: cleanPlain, runs: [{ text: cleanPlain }] }]);
          return;
        }
      } else if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
        const txt = await navigator.clipboard.readText();
        if (txt.startsWith(HEADER_CLIPBOARD_MARKER_PREFIX) && clipboard.length > 0) {
          handlePasteInternal();
          return;
        }
        const cleanPlain = txt.replace(/\r\n/g, '\n').trim().slice(0, 500);
        const refError = detectVideoClipboardReference(cleanPlain);
        if (refError) {
          setStatusBanner({ type: 'error', text: refError });
          return;
        }
        if (cleanPlain) {
          const videoCheck = looksLikeVideoUrl(cleanPlain)
            ? resolveSafeVideoInputUrl(cleanPlain)
            : { valid: false };
          if (videoCheck.valid) {
            insertVideoFromUrlToCanvas(cleanPlain);
          } else {
            insertClipboardBlocksToCanvas([
              { kind: 'text', text: cleanPlain, runs: [{ text: cleanPlain }] }
            ]);
          }
          return;
        }
      }
    } catch {
      if (handlePasteInternal()) return;
      setStatusBanner({
        type: 'info',
        text: 'Clipboard button access blocked by browser permissions. Press Ctrl+V (or Cmd+V) directly on the canvas to paste images, video URLs/files, or text — or use Upload Video / Drag & Drop.'
      });
      return;
    }

    if (!handlePasteInternal()) {
      setStatusBanner({
        type: 'info',
        text: 'Clipboard has no pasteable content or blocked OS file access. For video files from your device, use "Upload Video" (or drag & drop) or paste a hosted "Video URL".'
      });
    }
  }, [
    clipboard.length,
    handlePasteInternal,
    insertImageFileToCanvas,
    insertVideoFileToCanvas,
    insertVideoFromUrlToCanvas,
    insertClipboardBlocksToCanvas
  ]);

  // Global OS Paste Event Listener (supports Ctrl+V / Cmd+V for images, video URLs/exposed files, HTML & plain text)
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }

      const dt = e.clipboardData;
      if (!dt) return;

      const plain = dt.getData('text/plain') || '';
      if (plain.startsWith(HEADER_CLIPBOARD_MARKER_PREFIX) && clipboard.length > 0) {
        e.preventDefault();
        handlePasteInternal();
        return;
      }

      const payload = extractClipboardPayloadFromDataTransfer(dt);
      const dataVideoBlocks = payload.blocks.filter(
        (b): b is Extract<PastedClipboardBlock, { kind: 'video' }> => b.kind === 'video' && Boolean(b.isDataUri)
      );
      const regularBlocks = payload.blocks.filter(
        (b) => !(b.kind === 'video' && b.isDataUri)
      );

      if (
        payload.rejectedReasons.length > 0 &&
        payload.imageFiles.length === 0 &&
        payload.videoFiles.length === 0 &&
        payload.blocks.length === 0
      ) {
        e.preventDefault();
        setStatusBanner({ type: 'error', text: payload.rejectedReasons[0] });
        return;
      }

      if (
        payload.imageFiles.length > 0 ||
        payload.videoFiles.length > 0 ||
        dataVideoBlocks.length > 0 ||
        regularBlocks.length > 0
      ) {
        e.preventDefault();
        for (const vfile of payload.videoFiles.slice(0, 2)) {
          await insertVideoFileToCanvas(vfile);
        }
        for (const vBlk of dataVideoBlocks.slice(0, 2)) {
          const file = dataUriToVideoFile(vBlk.src, vBlk.label || 'pasted-video');
          if (file) {
            await insertVideoFileToCanvas(file, { label: vBlk.label });
          } else {
            setStatusBanner({ type: 'error', text: VIDEO_CLIPBOARD_REFERENCE_MESSAGE });
          }
        }
        for (const file of payload.imageFiles.slice(0, 3)) {
          await insertImageFileToCanvas(file);
        }
        if (regularBlocks.length > 0) {
          insertClipboardBlocksToCanvas(regularBlocks);
        }
        return;
      }

      if (clipboard.length > 0) {
        e.preventDefault();
        handlePasteInternal();
      }
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [
    clipboard.length,
    handlePasteInternal,
    insertImageFileToCanvas,
    insertVideoFileToCanvas,
    insertClipboardBlocksToCanvas
  ]);

  const handleDuplicate = useCallback(() => {
    if (selectedElementIds.length === 0) return;
    const res = duplicateSelectedHeaderElements(
      latestConfigRef.current.elements,
      selectedElementIds
    );
    if (res.duplicatedIds.length > 0) {
      commitConfig({ ...latestConfigRef.current, elements: res.elements });
      setSelectedElementIds(res.duplicatedIds);
    }
  }, [selectedElementIds, commitConfig]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedElementIds.length === 0) return;
    const nextElements = deleteHeaderElements(
      latestConfigRef.current.elements,
      selectedElementIds,
      true
    );
    if (nextElements.length !== latestConfigRef.current.elements.length) {
      commitConfig({ ...latestConfigRef.current, elements: nextElements });
      setSelectedElementIds([]);
    }
  }, [selectedElementIds, commitConfig]);

  // Keyboard shortcuts (Ctrl+C, Ctrl+X, Ctrl+D, Ctrl+Z, Ctrl+Y, Delete, Arrow keys; Ctrl+V handled by OS paste event)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleCopy();
        return;
      }
      if (mod && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        handleCut();
        return;
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicate();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedElementIds.length > 0) {
          e.preventDefault();
          handleDeleteSelected();
        }
        return;
      }
      if (
        selectedElementIds.length > 0 &&
        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 4 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step * 2 : e.key === 'ArrowDown' ? step * 2 : 0;
        const nextElements = latestConfigRef.current.elements.map((el) =>
          selectedElementIds.includes(el.id)
            ? moveHeaderElementByDelta(el, viewport, dx, dy, 0)
            : el
        );
        commitConfig({ ...latestConfigRef.current, elements: nextElements });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    selectedElementIds,
    viewport,
    handleUndo,
    handleRedo,
    handleCopy,
    handleCut,
    handleDuplicate,
    handleDeleteSelected,
    commitConfig
  ]);

  // Active pointer interaction (element drag / resize / column split)
  const interactionRef = useRef<
    | {
        mode: 'drag';
        elementId: string;
        activeIds: string[];
        startX: number;
        startY: number;
        parentWidth: number;
        parentHeight: number;
        snapshot: VisualHeaderDesignConfig;
        sourceRowId: string;
        sourceColId: string;
        moved: boolean;
      }
    | {
        mode: 'resize';
        elementId: string;
        handle: HeaderResizeHandle;
        startX: number;
        startY: number;
        parentWidth: number;
        parentHeight: number;
        snapshot: VisualHeaderDesignConfig;
        moved: boolean;
      }
    | {
        mode: 'col_split';
        rowId: string;
        leftIndex: number;
        startX: number;
        rowWidth: number;
        snapshot: VisualHeaderDesignConfig;
        moved: boolean;
      }
    | null
  >(null);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const act = interactionRef.current;
      if (!act) return;

      if (act.mode === 'drag') {
        const dxPx = e.clientX - act.startX;
        const dyPx = e.clientY - act.startY;
        if (Math.abs(dxPx) > 2 || Math.abs(dyPx) > 2) act.moved = true;

        const dxPercent = (dxPx / Math.max(120, act.parentWidth)) * 100;
        const dyPercent = (dyPx / Math.max(40, act.parentHeight)) * 100;
        const snapStep = act.snapshot.snapToGrid ? act.snapshot.gridStepPercent : 0;

        let centered = false;
        const movedById = new Map<string, HeaderDesignerElement>();
        for (const el of act.snapshot.elements) {
          if (!act.activeIds.includes(el.id)) continue;
          const moved = moveHeaderElementByDelta(el, viewport, dxPercent, dyPercent, snapStep);
          const center = moved.layout[viewport].xPercent + moved.layout[viewport].widthPercent / 2;
          if (Math.abs(center - 50) <= 1.2) {
            centered = true;
          }
          movedById.set(el.id, moved);
        }
        setShowCenterGuide(centered);

        // Detect cross-column / cross-row drop target under pointer
        let detectedCol: { rowId: string; columnId: string } | null = null;
        for (const [colKey, domEl] of Object.entries(columnRefs.current)) {
          if (!domEl) continue;
          const rect = domEl.getBoundingClientRect();
          if (
            e.clientX >= rect.left &&
            e.clientX <= rect.right &&
            e.clientY >= rect.top &&
            e.clientY <= rect.bottom
          ) {
            const [rId, cId] = colKey.split('::');
            if (rId && cId && (rId !== act.sourceRowId || cId !== act.sourceColId)) {
              detectedCol = { rowId: rId, columnId: cId };
            }
            break;
          }
        }
        setDropTargetColumn(detectedCol);

        // Merge ONLY geometry changes onto the live config so background video/image uploads aren't clobbered
        const live = latestConfigRef.current;
        const nextElements = live.elements
          .filter((el) => !failedVideoIdsRef.current.has(el.id))
          .map((liveEl) => {
            const movedEl = movedById.get(liveEl.id);
            return movedEl ? { ...liveEl, layout: movedEl.layout } : liveEl;
          });
        const nextLiveConfig = { ...live, elements: nextElements };
        latestConfigRef.current = nextLiveConfig;
        setConfig(nextLiveConfig);
        syncCleanDraftToContext(nextLiveConfig);
        return;
      }

      if (act.mode === 'resize') {
        const dxPx = e.clientX - act.startX;
        const dyPx = e.clientY - act.startY;
        if (Math.abs(dxPx) > 1 || Math.abs(dyPx) > 1) act.moved = true;
        const dxPercent = (dxPx / Math.max(120, act.parentWidth)) * 100;

        const baseTarget = act.snapshot.elements.find((el) => el.id === act.elementId);
        const resizedTarget = baseTarget
          ? resizeHeaderElementByHandle(
              baseTarget,
              viewport,
              act.handle,
              dxPercent,
              dyPx,
              act.parentWidth,
              act.parentHeight
            )
          : null;

        const live = latestConfigRef.current;
        const nextElements = live.elements
          .filter((el) => !failedVideoIdsRef.current.has(el.id))
          .map((liveEl) =>
            liveEl.id === act.elementId && resizedTarget
              ? { ...liveEl, layout: resizedTarget.layout }
              : liveEl
          );
        const nextLiveConfig = { ...live, elements: nextElements };
        latestConfigRef.current = nextLiveConfig;
        setConfig(nextLiveConfig);
        syncCleanDraftToContext(nextLiveConfig);
        return;
      }

      if (act.mode === 'col_split') {
        const dxPx = e.clientX - act.startX;
        if (Math.abs(dxPx) > 1) act.moved = true;
        const deltaPercent = (dxPx / Math.max(200, act.rowWidth)) * 100;
        const snapshotRow = act.snapshot.rows.find((r) => r.id === act.rowId);
        const updatedCols = snapshotRow
          ? resizeAdjacentHeaderColumns(snapshotRow.columns, act.leftIndex, deltaPercent)
          : null;

        const live = latestConfigRef.current;
        const nextRows = live.rows.map((r) =>
          r.id === act.rowId && updatedCols ? { ...r, columns: updatedCols } : r
        );
        const nextLiveConfig = { ...live, rows: nextRows };
        latestConfigRef.current = nextLiveConfig;
        setConfig(nextLiveConfig);
        syncCleanDraftToContext(nextLiveConfig);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const act = interactionRef.current;
      if (!act) return;
      interactionRef.current = null;
      setShowCenterGuide(false);

      if (act.moved) {
        const live = latestConfigRef.current;
        let finalConfig: VisualHeaderDesignConfig = {
          ...live,
          elements: live.elements.filter((el) => !failedVideoIdsRef.current.has(el.id))
        };

        if (act.mode === 'drag') {
          // Check if released over another row or column
          for (const [colKey, domEl] of Object.entries(columnRefs.current)) {
            if (!domEl) continue;
            const rect = domEl.getBoundingClientRect();
            if (
              e.clientX >= rect.left &&
              e.clientX <= rect.right &&
              e.clientY >= rect.top &&
              e.clientY <= rect.bottom
            ) {
              const [rId, cId] = colKey.split('::');
              if (rId && cId && (rId !== act.sourceRowId || cId !== act.sourceColId)) {
                finalConfig = {
                  ...finalConfig,
                  elements: moveHeaderElementsToSection(
                    finalConfig.elements,
                    act.activeIds,
                    rId,
                    cId
                  )
                };
                setSelectedRowId(rId);
                setSelectedColumnId(cId);
              }
              break;
            }
          }
        }

        justFinishedInteractionRef.current = true;
        window.setTimeout(() => {
          justFinishedInteractionRef.current = false;
        }, 80);

        const excludeIds = new Set([
          ...uploadingVideoIdsRef.current,
          ...failedVideoIdsRef.current
        ]);
        const cleanSnapshot = stripTransientHeaderVideos(act.snapshot, { excludeIds });
        latestConfigRef.current = finalConfig;
        setPast((p) => [...p.slice(-29), cleanSnapshot]);
        setFuture([]);
        setConfig(finalConfig);
        setHasUnsavedChanges(true);
        syncCleanDraftToContext(finalConfig);
      }
      setDropTargetColumn(null);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [viewport, syncCleanDraftToContext]);

  if (!isAdmin) {
    return (
      <div className="bg-white border border-red-200 rounded-xl p-8 text-center space-y-3">
        <ShieldAlert className="w-8 h-8 text-red-600 mx-auto" />
        <h3 className="text-base font-bold text-slate-900">Administrator Access Required</h3>
        <p className="text-xs text-slate-600">
          Only verified portal administrators can access the Visual Header Designer.
        </p>
      </div>
    );
  }

  const handleSelectElement = (id: string, multi = false) => {
    const el = config.elements.find((x) => x.id === id);
    if (el) {
      setSelectedRowId(el.rowId);
      setSelectedColumnId(el.columnId);
    }
    setSelectedElementIds((prev) => {
      if (!multi) return [id];
      return prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
    });
  };

  const handleElementPointerDown = (
    e: React.PointerEvent,
    el: HeaderDesignerElement
  ) => {
    if (isCleanPreview) return;
    e.stopPropagation();

    const isMulti = e.shiftKey;
    let activeIds = selectedElementIds;
    if (isMulti) {
      activeIds = selectedElementIds.includes(el.id)
        ? selectedElementIds
        : [...selectedElementIds, el.id];
      setSelectedElementIds(activeIds);
    } else if (!selectedElementIds.includes(el.id)) {
      activeIds = [el.id];
      setSelectedElementIds([el.id]);
    }
    setSelectedRowId(el.rowId);
    setSelectedColumnId(el.columnId);

    if (el.locked) return;

    const parentDom = el.parentId
      ? containerRefs.current[el.parentId]
      : columnRefs.current[`${el.rowId}::${el.columnId}`];
    const rect = parentDom?.getBoundingClientRect();

    interactionRef.current = {
      mode: 'drag',
      elementId: el.id,
      activeIds,
      startX: e.clientX,
      startY: e.clientY,
      parentWidth: rect?.width || 1100,
      parentHeight: rect?.height || 78,
      snapshot: JSON.parse(JSON.stringify(config)),
      sourceRowId: el.rowId,
      sourceColId: el.columnId,
      moved: false
    };
  };

  const handleResizePointerDown = (
    e: React.PointerEvent,
    el: HeaderDesignerElement,
    handle: HeaderResizeHandle
  ) => {
    if (isCleanPreview || el.locked) return;
    e.stopPropagation();
    const parentDom = el.parentId
      ? containerRefs.current[el.parentId]
      : columnRefs.current[`${el.rowId}::${el.columnId}`];
    const rect = parentDom?.getBoundingClientRect();

    interactionRef.current = {
      mode: 'resize',
      elementId: el.id,
      handle,
      startX: e.clientX,
      startY: e.clientY,
      parentWidth: rect?.width || 1100,
      parentHeight: rect?.height || 78,
      snapshot: JSON.parse(JSON.stringify(config)),
      moved: false
    };
  };

  const handleAddElement = (type: HeaderElementType) => {
    const targetRowId = selectedRowId || config.rows[0]?.id;
    const row = config.rows.find((r) => r.id === targetRowId) || config.rows[0];
    if (!row) return;
    const targetColId =
      selectedColumnId && row.columns.some((c) => c.id === selectedColumnId)
        ? selectedColumnId
        : row.columns[0]?.id;
    if (!targetColId) return;

    // If a container element is currently selected, add inside that container
    const activeEl = config.elements.find((el) => el.id === selectedElementIds[0]);
    const targetParentId =
      activeEl?.type === 'container' && type !== 'container' ? activeEl.id : undefined;

    const maxZ = config.elements.reduce((m, el) => Math.max(m, el.zIndex), 10);
    const created = createHeaderElementFromType(
      type,
      targetParentId ? activeEl!.rowId : row.id,
      targetParentId ? activeEl!.columnId : targetColId,
      targetParentId,
      maxZ + 1
    );

    const nextConfig: VisualHeaderDesignConfig = {
      ...config,
      elements: [...config.elements, created]
    };
    commitConfig(nextConfig);
    setSelectedElementIds([created.id]);
    setShowAddLibrary(false);
    setStatusBanner({ type: 'success', text: `Added "${created.name}" to header canvas.` });
  };

  const handleSaveDraft = () => {
    if (uploadingVideoIds.length > 0) {
      setStatusBanner({
        type: 'info',
        text: 'Video upload is still in progress. Please wait a moment before saving draft.'
      });
      return;
    }
    const cleanDraft = stripTransientHeaderVideos(latestConfigRef.current, {
      excludeIds: uploadingVideoIdsRef.current
    });
    const ok = saveHeaderDesignerDraft(cleanDraft);
    setPreviewingDraft(true);
    setHasUnsavedChanges(true);
    setStatusBanner(
      ok
        ? {
            type: 'success',
            text: 'Draft saved locally. Use "Preview on Top Bar" or click "Publish Changes" when ready.'
          }
        : { type: 'error', text: 'Unable to save draft to browser storage.' }
    );
  };

  const handlePublish = async () => {
    if (uploadingVideoIds.length > 0) {
      setStatusBanner({
        type: 'info',
        text: 'Please wait for the video upload to finish before publishing.'
      });
      return;
    }

    const currentCfg = latestConfigRef.current;
    const videoProblem = findHeaderDesignerVideoProblem(currentCfg);
    if (videoProblem) {
      setStatusBanner({
        type: 'error',
        text: videoProblem
      });
      return;
    }

    const nextToPublish: VisualHeaderDesignConfig = normalizeVisualHeaderDesignConfig(
      {
        ...currentCfg,
        enabled: true
      },
      publishedSettings
    );
    const res = await saveHeaderDesignerSettings(
      nextToPublish,
      'Published Visual Header Designer layout'
    );
    if (res.success) {
      latestConfigRef.current = nextToPublish;
      setConfig(nextToPublish);
      setHasUnsavedChanges(false);
      setStatusBanner({
        type: 'success',
        text: 'Header layout published to Cloud Firestore and active for all visitors.'
      });
    } else {
      setStatusBanner({
        type: 'error',
        text: res.error || 'Failed to publish header layout.'
      });
    }
  };

  const handleResetDefault = () => {
    const def = createDefaultHeaderDesignerConfig(publishedSettings);
    def.enabled = config.enabled;
    commitConfig(def);
    setSelectedRowId(def.rows[0]?.id || null);
    setSelectedColumnId(def.rows[0]?.columns[0]?.id || null);
    setSelectedElementIds(def.elements[1] ? [def.elements[1].id] : []);
    setStatusBanner({
      type: 'success',
      text: 'Reset canvas to default ISEZERANO ONLINE header layout (publish to apply).'
    });
  };

  const selectedElements = useMemo(
    () => config.elements.filter((el) => selectedElementIds.includes(el.id)),
    [config.elements, selectedElementIds]
  );
  const selectedRow = useMemo(
    () => config.rows.find((r) => r.id === selectedRowId) || config.rows[0] || null,
    [config.rows, selectedRowId]
  );
  const selectedColumn = useMemo(
    () => selectedRow?.columns.find((c) => c.id === selectedColumnId) || null,
    [selectedRow, selectedColumnId]
  );

  const activeViewportMeta =
    HEADER_DEVICE_VIEWPORTS.find((v) => v.id === viewport) || HEADER_DEVICE_VIEWPORTS[0];

  const activeMobilePreviewWidth = config.mobilePreviewWidthPx || 390;
  const activeViewportPreviewWidth =
    viewport === 'mobile' ? activeMobilePreviewWidth : activeViewportMeta.previewWidthPx;

  const commitInlineTextEdit = (elementId: string) => {
    const trimmed = editingTextDraft;
    setEditingTextElementId(null);
    commitConfig({
      ...config,
      elements: config.elements.map((item) =>
        item.id === elementId
          ? { ...item, props: { ...item.props, text: trimmed, formattedRuns: undefined } }
          : item
      )
    });
  };

  const renderElementOnCanvas = (el: HeaderDesignerElement) => {
    const bp = el.layout[viewport];
    if (isCleanPreview && (!bp.visible || (el.type === 'video' && !hasValidHeaderVideoSource(el)))) {
      return null;
    }

    const isSelected = selectedElementIds.includes(el.id) && !isCleanPreview;
    const isInlineEditable =
      el.type === 'text' ||
      el.type === 'heading' ||
      el.type === 'button' ||
      el.type === 'nav_link' ||
      el.type === 'lesson_prep' ||
      el.type === 'nursery_report_card' ||
      el.type === 'import_students';
    const isEditingInline = editingTextElementId === el.id && !isCleanPreview;
    const childElements =
      el.type === 'container'
        ? config.elements.filter((c) => c.parentId === el.id)
        : [];

    return (
      <div
        key={el.id}
        data-testid={`canvas-element-${el.id}`}
        onPointerDown={(e) => {
          if (isEditingInline) return;
          handleElementPointerDown(e, el);
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (!isCleanPreview) handleSelectElement(el.id, e.shiftKey);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (!isCleanPreview && isInlineEditable && !el.locked) {
            setEditingTextElementId(el.id);
            setEditingTextDraft(el.props.text || '');
          }
        }}
        style={{
          position: 'absolute',
          left: `${bp.xPercent}%`,
          top: `${bp.yPercent}%`,
          width: `${bp.widthPercent}%`,
          height: `${bp.heightPx}px`,
          zIndex: el.zIndex,
          opacity: bp.visible ? 1 : 0.32
        }}
        className={`group select-none ${
          isCleanPreview
            ? ''
            : isSelected
            ? 'ring-2 ring-teal-600 shadow-sm cursor-move'
            : 'hover:ring-1 hover:ring-teal-400/70 cursor-move'
        }`}
      >
        {/* Interactive Element Live Preview or Inline Double-Click Text Editor */}
        {isEditingInline ? (
          <input
            type="text"
            autoFocus
            value={editingTextDraft}
            data-testid="canvas-inline-text-editor"
            onChange={(e) => setEditingTextDraft(e.target.value)}
            onBlur={() => commitInlineTextEdit(el.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitInlineTextEdit(el.id);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setEditingTextElementId(null);
              }
            }}
            className="w-full h-full px-2 py-1 text-xs font-semibold border-2 border-teal-600 rounded bg-white text-slate-900 shadow-md outline-none"
          />
        ) : (
          <div className="w-full h-full overflow-visible" ref={(node) => { if (el.type === 'container') containerRefs.current[el.id] = node; }}>
            <HeaderElementRenderer
              element={el}
              viewport={viewport}
              previewWidthPx={activeViewportPreviewWidth}
              isEditorMode={!isCleanPreview}
              isInHeaderDesigner={true}
              hasSeparateLogoElement={config.elements.some(
                (item) => item.type === 'logo' && item.layout[viewport]?.visible !== false
              )}
              childElements={childElements}
              renderChildWrapper={(child) => renderElementOnCanvas(child)}
              newsCategories={previewCategories}
            />
          </div>
        )}

        {/* Selection Chrome & 8 Resize Handles */}
        {isSelected && (
          <>
            <div className="absolute -top-5 left-0 px-1.5 py-0.5 rounded bg-teal-700 text-white text-[10px] font-semibold whitespace-nowrap pointer-events-none flex items-center gap-1.5 tabular-nums shadow-xs">
              <span>{el.name}</span>
              <span className="opacity-75">
                {bp.widthPercent}% × {bp.heightPx}px
              </span>
            </div>

            {!el.locked &&
              RESIZE_HANDLES.map(({ handle, className, cursor }) => (
                <button
                  key={handle}
                  type="button"
                  aria-label={`Resize ${handle}`}
                  data-testid={`resize-handle-${el.id}-${handle}`}
                  onPointerDown={(e) => handleResizePointerDown(e, el, handle)}
                  style={{ cursor }}
                  className={`absolute w-2.5 h-2.5 bg-white border-2 border-teal-700 rounded-xs z-50 ${className}`}
                />
              ))}
          </>
        )}
      </div>
    );
  };

  return (
    <div data-testid="visual-header-designer" className="space-y-4">
      {/* ==================== TOP STUDIO HEADER & PUBLISH BAR ==================== */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
                Visual Header Designer
              </h2>
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="header-designer-enabled-toggle"
                  checked={config.enabled}
                  onChange={(e) => commitConfig({ ...config, enabled: e.target.checked })}
                  className="accent-teal-700"
                />
                <span>{config.enabled ? 'Custom Layout Active' : 'Enable Custom Header'}</span>
              </label>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Select, drag, resize edges &amp; corners, copy/paste, add elements or columns, and design Desktop, Tablet &amp; Mobile headers visually.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="header-designer-clean-preview-btn"
              onClick={() => setIsCleanPreview((p) => !p)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                isCleanPreview
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {isCleanPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{isCleanPreview ? 'Show Guides' : 'Clean Preview'}</span>
            </button>

            <button
              type="button"
              data-testid="header-designer-live-site-preview-btn"
              onClick={() => setPreviewingDraft(!isPreviewingDraft)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                isPreviewingDraft
                  ? 'bg-amber-50 text-amber-900 border-amber-300'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>{isPreviewingDraft ? 'Live Top Bar: Draft' : 'Preview on Top Bar'}</span>
            </button>

            <div className="relative">
              <button
                type="button"
                data-testid="header-designer-restore-menu-btn"
                onClick={() => setShowVersionMenu((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <History className="w-3.5 h-3.5" />
                <span>Restore</span>
              </button>
              {showVersionMenu && (
                <div className="absolute right-0 mt-1.5 w-72 bg-white border border-slate-200 rounded-xl shadow-xl z-50 p-2 space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowVersionMenu(false);
                      handleResetDefault();
                    }}
                    className="w-full px-3 py-2 rounded-lg text-left text-xs font-semibold hover:bg-slate-100 text-slate-800 flex items-center gap-2 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-teal-700" />
                    <span>Reset to Default ISEZERANO Header</span>
                  </button>
                  {versionHistory.length > 0 && (
                    <div className="pt-1 border-t border-slate-100 space-y-1 max-h-56 overflow-y-auto">
                      <p className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Previous Saved Versions
                      </p>
                      {versionHistory.slice(0, 6).map((ver) => (
                        <button
                          key={ver.id}
                          type="button"
                          onClick={async () => {
                            setShowVersionMenu(false);
                            const res = await restoreVersion(ver);
                            if (res.success && ver.snapshot?.headerDesigner) {
                              setConfig(
                                normalizeVisualHeaderDesignConfig(
                                  ver.snapshot.headerDesigner,
                                  ver.snapshot
                                )
                              );
                              setHasUnsavedChanges(false);
                              setStatusBanner({
                                type: 'success',
                                text: 'Restored previous saved header version.'
                              });
                            } else if (!res.success) {
                              setStatusBanner({
                                type: 'error',
                                text: res.error || 'Could not restore version.'
                              });
                            }
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-slate-100 text-[11px] cursor-pointer"
                        >
                          <div className="font-semibold text-slate-800 truncate">
                            {ver.note || 'Saved Snapshot'}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {new Date(ver.timestamp).toLocaleString()}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              data-testid="header-designer-save-draft-btn"
              onClick={handleSaveDraft}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Draft</span>
            </button>

            <button
              type="button"
              data-testid="header-designer-publish-btn"
              disabled={isPublishing || uploadingVideoIds.length > 0}
              onClick={handlePublish}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-teal-700 hover:bg-teal-600 disabled:opacity-60 text-white shadow-xs cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {uploadingVideoIds.length > 0
                  ? 'Uploading Video...'
                  : isPublishing
                  ? 'Publishing...'
                  : 'Publish Changes'}
              </span>
            </button>
          </div>
        </div>

        {/* ==================== WORD/POWERPOINT RIBBON TOOLBAR ==================== */}
        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          {/* Left: Device Viewport + Add Element + Add Row/Column */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex border border-slate-200 rounded-lg p-0.5 bg-slate-50">
              {HEADER_DEVICE_VIEWPORTS.map((vp) => {
                const Icon =
                  vp.id === 'desktop' ? Monitor : vp.id === 'tablet' ? Tablet : Smartphone;
                return (
                  <button
                    key={vp.id}
                    type="button"
                    data-testid={`viewport-switch-${vp.id}`}
                    onClick={() => setViewport(vp.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                      viewport === vp.id
                        ? 'bg-white text-teal-800 shadow-2xs border border-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{vp.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <button
                type="button"
                data-testid="header-designer-add-element-btn"
                onClick={() => setShowAddLibrary((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Element</span>
              </button>

              {showAddLibrary && (
                <div
                  data-testid="header-element-library-popover"
                  className="absolute left-0 mt-1.5 w-[440px] max-w-[92vw] bg-white border border-slate-200 rounded-xl shadow-2xl z-50 p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-900">
                      Insert Element into Header ({selectedRow?.name || 'Row 1'})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAddLibrary(false)}
                      className="text-xs text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-80 overflow-y-auto pr-0.5">
                    {HEADER_ELEMENT_LIBRARY.map((item) => (
                      <button
                        key={item.type}
                        type="button"
                        data-testid={`add-element-${item.type}`}
                        onClick={() => handleAddElement(item.type)}
                        className="p-2 rounded-lg border border-slate-200 hover:border-teal-500 hover:bg-teal-50/40 text-left transition-colors cursor-pointer"
                      >
                        <div className="text-xs font-bold text-slate-900">{item.label}</div>
                        <div className="text-[10px] text-slate-500 leading-tight mt-0.5 line-clamp-2">
                          {item.description}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              data-testid="toolbar-add-row-btn"
              onClick={() => {
                const res = addHeaderRow(config, 'bottom');
                commitConfig(res.config);
                setSelectedRowId(res.newRowId);
                setSelectedColumnId(
                  res.config.rows.find((r) => r.id === res.newRowId)?.columns[0]?.id || null
                );
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" /> + Row
            </button>

            <button
              type="button"
              data-testid="toolbar-add-column-btn"
              onClick={() => {
                if (!selectedRow) return;
                commitConfig(addColumnToHeaderRow(config, selectedRow.id));
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
            >
              <Columns className="w-3.5 h-3.5" /> + Column
            </button>

            <button
              type="button"
              data-testid="toolbar-upload-image-btn"
              onClick={() => canvasUploadInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-teal-200 bg-teal-50/60 hover:bg-teal-100 text-teal-900 cursor-pointer"
              title="Upload an image directly to header canvas (or press Ctrl+V / drag image onto canvas)"
            >
              <Upload className="w-3.5 h-3.5" /> Upload Image
            </button>
            <input
              ref={canvasUploadInputRef}
              type="file"
              data-testid="toolbar-upload-image-input"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) await insertImageFileToCanvas(file);
              }}
            />

            <button
              type="button"
              data-testid="toolbar-upload-video-btn"
              onClick={() => canvasVideoUploadInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-900 cursor-pointer"
              title="Upload MP4, WebM, or MOV header video clip (muted autoplay enabled automatically)"
            >
              <Film className="w-3.5 h-3.5" /> Upload Video
            </button>
            <input
              ref={canvasVideoUploadInputRef}
              type="file"
              data-testid="toolbar-upload-video-input"
              accept="video/mp4,video/webm,video/quicktime"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) await insertVideoFileToCanvas(file);
              }}
            />

            <div className="relative">
              <button
                type="button"
                data-testid="toolbar-video-url-btn"
                onClick={() => {
                  setShowVideoUrlModal((p) => !p);
                  setVideoUrlInputError(null);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
                title="Insert video from HTTPS MP4/WebM URL or YouTube/Vimeo link"
              >
                <Link2 className="w-3.5 h-3.5" /> Video URL
              </button>

              {showVideoUrlModal && (
                <div
                  data-testid="toolbar-video-url-popover"
                  className="absolute left-0 mt-1.5 w-80 max-w-[90vw] bg-white border border-slate-200 rounded-xl shadow-2xl z-50 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">Insert Autoplay Video URL</span>
                    <button
                      type="button"
                      onClick={() => setShowVideoUrlModal(false)}
                      className="text-xs text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Supports direct HTTPS .mp4/.webm/.mov URLs or YouTube/Vimeo links.
                  </p>
                  <input
                    type="text"
                    value={videoUrlInputDraft}
                    onChange={(e) => {
                      setVideoUrlInputDraft(e.target.value);
                      setVideoUrlInputError(null);
                    }}
                    placeholder="https://.../clip.mp4 or https://youtu.be/..."
                    data-testid="toolbar-video-url-input"
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                  {videoUrlInputError && (
                    <p className="text-[10px] text-rose-600">{videoUrlInputError}</p>
                  )}
                  <button
                    type="button"
                    data-testid="toolbar-video-url-insert-btn"
                    onClick={() => insertVideoFromUrlToCanvas(videoUrlInputDraft)}
                    className="w-full py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Insert Autoplay Video
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => commitConfig({ ...config, snapToGrid: !config.snapToGrid })}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                config.snapToGrid
                  ? 'bg-teal-50 text-teal-800 border-teal-200'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
              title="Toggle grid snapping while dragging"
            >
              <Grid className="w-3.5 h-3.5" /> Snap
            </button>
          </div>

          {/* Right: Undo, Redo, Clipboard (Copy, Cut, Paste), Align, Z-Index */}
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              data-testid="toolbar-undo-btn"
              disabled={past.length === 0}
              onClick={handleUndo}
              title="Undo (Ctrl+Z)"
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-40 text-slate-700 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="toolbar-redo-btn"
              disabled={future.length === 0}
              onClick={handleRedo}
              title="Redo (Ctrl+Y)"
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-40 text-slate-700 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>

            <span className="h-5 w-px bg-slate-200 mx-0.5" />

            <button
              type="button"
              data-testid="toolbar-copy-btn"
              disabled={selectedElementIds.length === 0}
              onClick={handleCopy}
              title="Copy (Ctrl+C)"
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-40 text-slate-700 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="toolbar-cut-btn"
              disabled={selectedElementIds.length === 0}
              onClick={handleCut}
              title="Cut (Ctrl+X)"
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-40 text-slate-700 cursor-pointer"
            >
              <Scissors className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="toolbar-paste-btn"
              onClick={handlePasteFromClipboardButton}
              title="Paste image, text, or copied elements (Ctrl+V)"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Paste</span>
            </button>

            <span className="h-5 w-px bg-slate-200 mx-0.5" />

            {(['left', 'center', 'right'] as HeaderAlignDirection[]).map((dir) => {
              const Icon =
                dir === 'left' ? AlignLeft : dir === 'center' ? AlignCenter : AlignRight;
              return (
                <button
                  key={dir}
                  type="button"
                  disabled={selectedElementIds.length === 0}
                  onClick={() =>
                    commitConfig({
                      ...config,
                      elements: alignHeaderElements(
                        config.elements,
                        selectedElementIds,
                        viewport,
                        dir,
                        selectedRow?.heightPx[viewport] || 78
                      )
                    })
                  }
                  title={`Align ${dir}`}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-40 text-slate-700 cursor-pointer"
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}

            <button
              type="button"
              disabled={selectedElementIds.length === 0}
              onClick={() =>
                commitConfig({
                  ...config,
                  elements: reorderHeaderElementZIndex(config.elements, selectedElementIds, 'forward')
                })
              }
              title="Bring Forward"
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-40 text-slate-700 cursor-pointer"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={selectedElementIds.length === 0}
              onClick={() =>
                commitConfig({
                  ...config,
                  elements: reorderHeaderElementZIndex(config.elements, selectedElementIds, 'backward')
                })
              }
              title="Send Backward"
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-40 text-slate-700 cursor-pointer"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="toolbar-delete-btn"
              disabled={selectedElementIds.length === 0}
              onClick={handleDeleteSelected}
              title="Delete Selected (Del)"
              className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 disabled:opacity-40 text-rose-600 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* ==================== MOBILE ARRANGEMENT & WIDTH TESTER SUB-BAR ==================== */}
        {viewport === 'mobile' && (
          <div
            data-testid="mobile-designer-controls-bar"
            className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-800 mr-1">
                <Smartphone className="w-3.5 h-3.5" /> Mobile Arrangement:
              </span>
              {(
                [
                  ['one-row', '1-Row Compact'],
                  ['two-row', '2-Row Full Name'],
                  ['custom', 'Custom Freeform']
                ] as Array<[MobileHeaderLayoutMode, string]>
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  data-testid={`mobile-preset-btn-${mode}`}
                  onClick={() => commitConfig(applyMobileHeaderPreset(config, mode))}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold border cursor-pointer ${
                    (config.mobileLayoutMode || 'one-row') === mode
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(() => {
                const mTitle = config.elements.find((el) => el.type === 'site_title');
                const mLogo = config.elements.find((el) => el.type === 'logo');
                return mTitle ? (
                  <div className="flex items-center gap-2 pr-2 border-r border-slate-200">
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                      <span>Title:</span>
                      <input
                        type="range"
                        min={11}
                        max={22}
                        step={1}
                        data-testid="mobile-bar-title-size-slider"
                        value={mTitle.layout.mobile.fontSizePx ?? 14}
                        onChange={(e) =>
                          commitConfig(
                            applyMobileHeaderTuning(config, {
                              titleFontSizePx: Number(e.target.value)
                            }),
                            false
                          )
                        }
                        className="w-16 accent-teal-700"
                      />
                    </label>
                    {mLogo && (
                      <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                        <span>Logo:</span>
                        <input
                          type="range"
                          min={24}
                          max={54}
                          step={1}
                          data-testid="mobile-bar-logo-size-slider"
                          value={mLogo.layout.mobile.heightPx}
                          onChange={(e) =>
                            commitConfig(
                              applyMobileHeaderTuning(config, {
                                logoHeightPx: Number(e.target.value)
                              }),
                              false
                            )
                          }
                          className="w-14 accent-teal-700"
                        />
                      </label>
                    )}
                  </div>
                ) : null;
              })()}

              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[11px] font-semibold text-slate-500 mr-1">Phone Width:</span>
                {MOBILE_TEST_WIDTHS.map((widthPx) => (
                  <button
                    key={widthPx}
                    type="button"
                    data-testid={`mobile-width-btn-${widthPx}`}
                    onClick={() => commitConfig({ ...config, mobilePreviewWidthPx: widthPx }, false)}
                    className={`px-2 py-1 rounded text-[11px] font-bold tabular-nums border cursor-pointer ${
                      activeMobilePreviewWidth === widthPx
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {widthPx}px
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {statusBanner && (
          <div
            data-testid="header-designer-status-banner"
            className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-between ${
              statusBanner.type === 'success'
                ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                : statusBanner.type === 'info'
                ? 'bg-amber-50 text-amber-900 border border-amber-200'
                : 'bg-rose-50 text-rose-900 border border-rose-200'
            }`}
          >
            <span>{statusBanner.text}</span>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="text-[11px] opacity-70 hover:opacity-100 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {/* ==================== 3-PANE STUDIO WORKSPACE ==================== */}
      <div className="grid grid-cols-1 xl:grid-cols-[240px_minmax(0,1fr)_300px] gap-4 items-start">
        {/* LEFT PANE: LAYERS & SECTIONS */}
        <HeaderDesignerLayersPane
          config={config}
          viewport={viewport}
          selectedElementIds={selectedElementIds}
          selectedRowId={selectedRowId}
          selectedColumnId={selectedColumnId}
          onSelectElement={handleSelectElement}
          onSelectRow={(rowId, colId) => {
            setSelectedElementIds([]);
            setSelectedRowId(rowId);
            if (colId) setSelectedColumnId(colId);
          }}
          onRenameElement={(id, name) =>
            commitConfig({
              ...config,
              elements: config.elements.map((el) => (el.id === id ? { ...el, name } : el))
            })
          }
          onToggleElementVisible={(id) =>
            commitConfig({
              ...config,
              elements: config.elements.map((el) =>
                el.id === id
                  ? {
                      ...el,
                      layout: {
                        ...el.layout,
                        [viewport]: {
                          ...el.layout[viewport],
                          visible: !el.layout[viewport].visible
                        }
                      }
                    }
                  : el
              )
            })
          }
          onToggleElementLock={(id) =>
            commitConfig({
              ...config,
              elements: config.elements.map((el) =>
                el.id === id ? { ...el, locked: !el.locked } : el
              )
            })
          }
          onMoveElementZ={(id, dir) =>
            commitConfig({
              ...config,
              elements: reorderHeaderElementZIndex(config.elements, [id], dir)
            })
          }
          onDeleteElement={(id) => {
            commitConfig({
              ...config,
              elements: deleteHeaderElements(config.elements, [id], true)
            });
            setSelectedElementIds((prev) => prev.filter((x) => x !== id));
          }}
          onAddRow={() => {
            const res = addHeaderRow(config, 'bottom');
            commitConfig(res.config);
            setSelectedRowId(res.newRowId);
            setSelectedColumnId(
              res.config.rows.find((r) => r.id === res.newRowId)?.columns[0]?.id || null
            );
          }}
          onAddColumn={(rowId) => commitConfig(addColumnToHeaderRow(config, rowId))}
          onToggleRowVisible={(rowId) =>
            commitConfig({
              ...config,
              rows: config.rows.map((r) =>
                r.id === rowId
                  ? { ...r, visible: { ...r.visible, [viewport]: !r.visible[viewport] } }
                  : r
              )
            })
          }
          onDeleteRow={(rowId) => commitConfig(removeHeaderRow(config, rowId))}
        />

        {/* CENTER PANE: LIVE VISUAL HEADER CANVAS */}
        <section
          data-testid="header-designer-canvas-stage"
          onClick={() => {
            if (justFinishedInteractionRef.current) return;
            setSelectedElementIds([]);
          }}
          onDragOver={(e) => {
            if (e.dataTransfer?.types?.includes('Files')) {
              e.preventDefault();
              setIsDraggingFileOverCanvas(true);
            }
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target) setIsDraggingFileOverCanvas(false);
          }}
          onDrop={async (e) => {
            setIsDraggingFileOverCanvas(false);
            const files = Array.from(e.dataTransfer?.files || []);
            if (files.length === 0) return;
            e.preventDefault();
            const imageFiles = files.filter((f) => f.type.startsWith('image/'));
            const videoFiles = files.filter(
              (f) => f.type.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(f.name)
            );
            if (imageFiles.length === 0 && videoFiles.length === 0) {
              setStatusBanner({
                type: 'error',
                text: 'Only PNG/JPEG/WebP/GIF images or MP4/WebM/MOV videos can be dropped onto the header canvas.'
              });
              return;
            }
            for (const v of videoFiles.slice(0, 2)) {
              await insertVideoFileToCanvas(v);
            }
            for (const f of imageFiles.slice(0, 3)) {
              await insertImageFileToCanvas(f);
            }
          }}
          className={`bg-slate-100 border rounded-xl p-3 sm:p-5 overflow-x-auto min-h-[420px] flex flex-col items-center transition-colors ${
            isDraggingFileOverCanvas ? 'border-teal-600 bg-teal-50/40 ring-2 ring-teal-500/40' : 'border-slate-200'
          }`}
        >
          <div className="w-full flex items-center justify-between text-[11px] text-slate-500 mb-3 px-1">
            <span>
              Viewport: <strong className="text-slate-800">{activeViewportMeta.label}</strong> ({activeViewportPreviewWidth}px) ·{' '}
              Width Mode: <strong className="text-slate-800 uppercase">{config.canvas[viewport].widthMode}</strong>
            </span>
            <span className="hidden sm:inline">
              Tip: Ctrl+V pastes images, video URLs, or text · Drop images or MP4/WebM clips onto any column · Double-click text to edit
            </span>
          </div>

          {isDraggingFileOverCanvas && (
            <div className="w-full mb-2 px-3 py-2 rounded-lg bg-teal-700 text-white text-xs font-bold flex items-center justify-center gap-2">
              <ImageIcon className="w-4 h-4" /> Drop image or video (MP4/WebM/MOV) here to place inside header canvas
            </div>
          )}

          {/* Scaled Device Outer Shell */}
          <div
            data-testid="header-designer-device-frame"
            style={{
              width: viewport === 'desktop' ? '100%' : `${activeViewportPreviewWidth}px`,
              maxWidth: '100%'
            }}
            className="bg-white border border-slate-300 rounded-xl shadow-lg overflow-visible transition-all"
          >
            {/* Actual Header Wrapper */}
            <div
              style={{
                backgroundColor: config.backgroundColor,
                borderBottom: `${config.borderBottomWidthPx}px solid ${config.borderBottomColor}`
              }}
              className="w-full relative rounded-t-xl"
            >
              {showOuterHeaderBgImage && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-t-xl"
                >
                  <div
                    className="absolute inset-0"
                    style={{
                      backgroundImage: `url("${outerHeaderBackground.imageUrl}")`,
                      backgroundSize: outerHeaderBackground.size,
                      backgroundPosition: outerHeaderBackground.position,
                      backgroundRepeat: 'no-repeat'
                    }}
                  />
                  {outerHeaderBackground.overlayEnabled && outerHeaderBgOverlayRgba !== 'transparent' && (
                    <div className="absolute inset-0" style={{ backgroundColor: outerHeaderBgOverlayRgba }} />
                  )}
                </div>
              )}
              <div className="relative z-10" style={resolveHeaderCanvasContainerStyle(config, viewport)}>
                {config.rows.map((row) => {
                  const rowVisible = row.visible[viewport] !== false;
                  if (!row.enabled || (!rowVisible && isCleanPreview)) return null;
                  const rowHeight = row.heightPx[viewport];

                  return (
                    <div
                      key={row.id}
                      ref={(node) => { rowRefs.current[row.id] = node; }}
                      data-testid={`canvas-row-${row.id}`}
                      style={{
                        backgroundColor: row.backgroundColor,
                        borderBottom: `${row.borderBottomWidthPx}px solid ${row.borderBottomColor}`,
                        paddingLeft: `${row.paddingX[viewport]}px`,
                        paddingRight: `${row.paddingX[viewport]}px`,
                        paddingTop: `${row.paddingY[viewport]}px`,
                        paddingBottom: `${row.paddingY[viewport]}px`,
                        minHeight: `${rowHeight}px`,
                        opacity: rowVisible ? 1 : 0.35
                      }}
                      className="w-full relative"
                    >
                      {!isCleanPreview && showCenterGuide && (
                        <div className="absolute inset-y-0 left-1/2 w-px bg-teal-500/80 pointer-events-none z-40" />
                      )}

                      <div
                        className={`w-full flex ${
                          viewport === 'mobile' && row.stackOnMobile ? 'flex-col' : 'flex-row'
                        } items-stretch`}
                        style={{ gap: `${row.columnGapPx}px`, minHeight: `${rowHeight}px` }}
                      >
                        {row.columns.map((col, colIdx) => {
                          const colKey = `${row.id}::${col.id}`;
                          const isColDropTarget =
                            dropTargetColumn?.rowId === row.id &&
                            dropTargetColumn?.columnId === col.id;
                          const isColSelected =
                            selectedRowId === row.id &&
                            selectedColumnId === col.id &&
                            selectedElementIds.length === 0;

                          const topLevelElements = config.elements
                            .filter(
                              (el) =>
                                el.rowId === row.id &&
                                el.columnId === col.id &&
                                !el.parentId
                            )
                            .sort((a, b) => a.zIndex - b.zIndex);

                          return (
                            <React.Fragment key={col.id}>
                              <div
                                ref={(node) => { columnRefs.current[colKey] = node; }}
                                data-testid={`canvas-column-${col.id}`}
                                onDragOver={(e) => {
                                  if (e.dataTransfer?.types?.includes('Files')) {
                                    e.preventDefault();
                                    setDropTargetColumn({ rowId: row.id, columnId: col.id });
                                  }
                                }}
                                onDrop={async (e) => {
                                  const allFiles = Array.from(e.dataTransfer?.files || []);
                                  const imageFiles = allFiles.filter((f) => f.type.startsWith('image/'));
                                  const videoFiles = allFiles.filter(
                                    (f) =>
                                      f.type.startsWith('video/') ||
                                      /\.(mp4|webm|mov|m4v)$/i.test(f.name)
                                  );
                                  if (imageFiles.length === 0 && videoFiles.length === 0) return;
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setIsDraggingFileOverCanvas(false);
                                  setDropTargetColumn(null);
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  const dropX =
                                    rect.width > 0
                                      ? Math.max(0, Math.min(82, Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10))
                                      : 20;
                                  const dropY =
                                    rect.height > 0
                                      ? Math.max(0, Math.min(72, Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10))
                                      : 16;
                                  for (const v of videoFiles.slice(0, 2)) {
                                    await insertVideoFileToCanvas(v, {
                                      rowId: row.id,
                                      columnId: col.id,
                                      xPercent: dropX,
                                      yPercent: dropY
                                    });
                                  }
                                  for (const f of imageFiles.slice(0, 3)) {
                                    await insertImageFileToCanvas(f, {
                                      rowId: row.id,
                                      columnId: col.id,
                                      xPercent: dropX,
                                      yPercent: dropY
                                    });
                                  }
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (justFinishedInteractionRef.current) return;
                                  setSelectedElementIds([]);
                                  setSelectedRowId(row.id);
                                  setSelectedColumnId(col.id);
                                }}
                                style={{
                                  width:
                                    viewport === 'mobile' && row.stackOnMobile
                                      ? '100%'
                                      : `${col.widthPercent}%`,
                                  minHeight: `${rowHeight}px`,
                                  backgroundColor: col.backgroundColor,
                                  padding: `${col.paddingPx}px`,
                                  borderRadius: `${col.borderRadiusPx}px`
                                }}
                                className={`relative transition-colors ${
                                  !isCleanPreview && isColDropTarget
                                    ? 'bg-teal-50/60 ring-2 ring-teal-500 ring-dashed'
                                    : !isCleanPreview && row.columns.length > 1
                                    ? isColSelected
                                      ? 'ring-1 ring-teal-500'
                                      : 'border border-dashed border-slate-200'
                                    : ''
                                }`}
                              >
                                {topLevelElements.map((el) => renderElementOnCanvas(el))}
                              </div>

                              {/* Resizable Divider Between Columns */}
                              {!isCleanPreview &&
                                colIdx < row.columns.length - 1 &&
                                !(viewport === 'mobile' && row.stackOnMobile) && (
                                  <div
                                    role="separator"
                                    aria-orientation="vertical"
                                    title="Drag to resize adjacent columns"
                                    onPointerDown={(e) => {
                                      e.stopPropagation();
                                      const rowRect = rowRefs.current[row.id]?.getBoundingClientRect();
                                      interactionRef.current = {
                                        mode: 'col_split',
                                        rowId: row.id,
                                        leftIndex: colIdx,
                                        startX: e.clientX,
                                        rowWidth: rowRect?.width || 1000,
                                        snapshot: JSON.parse(JSON.stringify(config)),
                                        moved: false
                                      };
                                    }}
                                    className="w-2 -mx-1 cursor-col-resize flex items-center justify-center group z-30"
                                  >
                                    <span className="w-0.5 h-8 bg-slate-300 group-hover:bg-teal-600 rounded-full" />
                                  </div>
                                )}
                            </React.Fragment>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Subtle Non-Intrusive Below-Header Page Context Mock */}
            <div className="bg-slate-50 px-6 py-8 border-t border-slate-200/70">
              <div className="max-w-3xl space-y-2 opacity-60 pointer-events-none select-none">
                <div className="text-[11px] font-bold uppercase tracking-widest text-teal-800">
                  Website Main Content Preview
                </div>
                <div className="h-4 w-2/3 bg-slate-200 rounded" />
                <div className="h-3 w-full bg-slate-200/70 rounded" />
                <div className="h-3 w-5/6 bg-slate-200/70 rounded" />
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT PANE: WORD/POWERPOINT PROPERTY INSPECTOR */}
        <HeaderDesignerInspector
          config={config}
          viewport={viewport}
          selectedElements={selectedElements}
          selectedRow={selectedRow}
          selectedColumn={selectedColumn}
          siteLogoUrl={logoUrl}
          onUpdateElement={(id, updater) => {
            const latest = latestConfigRef.current;
            commitConfig({
              ...latest,
              elements: latest.elements.map((el) => (el.id === id ? updater(el) : el))
            });
          }}
          onAlignSelected={(direction) =>
            commitConfig({
              ...config,
              elements: alignHeaderElements(
                config.elements,
                selectedElementIds,
                viewport,
                direction,
                selectedRow?.heightPx[viewport] || 78
              )
            })
          }
          onMoveZ={(action: HeaderZAction) =>
            commitConfig({
              ...config,
              elements: reorderHeaderElementZIndex(config.elements, selectedElementIds, action)
            })
          }
          onDuplicateSelected={handleDuplicate}
          onDeleteSelected={handleDeleteSelected}
          onMoveSelectedToSection={(rowId, colId, parentId) => {
            commitConfig({
              ...config,
              elements: moveHeaderElementsToSection(
                config.elements,
                selectedElementIds,
                rowId,
                colId,
                parentId
              )
            });
            setSelectedRowId(rowId);
            setSelectedColumnId(colId);
          }}
          onUpdateCanvas={(updater) => commitConfig(updater(config))}
          onUpdateRow={(rowId, updater) =>
            commitConfig({
              ...config,
              rows: config.rows.map((r) => (r.id === rowId ? updater(r) : r))
            })
          }
          onAddColumnToRow={(rowId) => commitConfig(addColumnToHeaderRow(config, rowId))}
          onRemoveColumnFromRow={(rowId, colId) =>
            commitConfig(removeColumnFromHeaderRow(config, rowId, colId))
          }
          onVideoUploadStateChange={trackVideoUploadState}
          onStatusNotice={setStatusBanner}
        />
      </div>
    </div>
  );
};
