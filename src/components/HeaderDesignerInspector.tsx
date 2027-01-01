import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  ArrowDown,
  ArrowUp,
  Columns,
  Copy,
  Crop,
  Eye,
  EyeOff,
  Film,
  Link2,
  Lock,
  Plus,
  RotateCcw,
  RotateCw,
  Smartphone,
  Trash2,
  Unlock,
  Upload,
  Edit2,
  Layers
} from 'lucide-react';
import {
  HeaderDesignerColumn,
  HeaderDesignerElement,
  HeaderDesignerRow,
  HeaderDeviceViewport,
  HeaderElementResponsiveLayout,
  HeaderElementStyle,
  HeaderMenuLinkEntry,
  MobileHeaderLayoutMode,
  VisualHeaderDesignConfig
} from '../types/platform';
import {
  HEADER_ICON_OPTIONS,
  HeaderAlignDirection,
  HeaderZAction,
  applyMobileHeaderPreset,
  applyMobileHeaderTuning,
  clampElementResponsiveLayout,
  clampNumber,
  createUniqueHeaderId
} from '../utils/headerDesignerUtils';
import {
  captureVideoPosterThumbnail,
  uploadHeaderDesignerAsset,
  uploadHeaderVideoAsset
} from '../services/websiteDesignService';
import {
  resolveSafeVideoInputUrl,
  validateClipboardImageFile,
  validateClipboardVideoFile
} from '../utils/headerDesignerUtils';
import { sanitizeSafeColumnUrl } from '../utils/appearanceUtils';

const INTERNAL_ROUTE_OPTIONS = [
  { label: 'Home (Front Page)', value: 'home' },
  { label: 'News Feed (/blog)', value: 'blog' },
  { label: 'Lesson Plan (Create)', value: 'create' },
  { label: 'Saved Lesson Plans', value: 'saved' },
  { label: 'Nursery Report Card (/nursery)', value: 'nursery' },
  { label: 'About Us', value: 'about' },
  { label: 'Contact Us', value: 'contact' },
  { label: 'Privacy Policy', value: 'privacy' },
  { label: 'Terms & Conditions', value: 'terms' },
  { label: 'Admin Portal', value: 'admin' }
];

interface HeaderDesignerInspectorProps {
  config: VisualHeaderDesignConfig;
  viewport: HeaderDeviceViewport;
  selectedElements: HeaderDesignerElement[];
  selectedRow: HeaderDesignerRow | null;
  selectedColumn: HeaderDesignerColumn | null;
  siteLogoUrl?: string;
  onUpdateElement: (id: string, updater: (el: HeaderDesignerElement) => HeaderDesignerElement) => void;
  onAlignSelected: (direction: HeaderAlignDirection) => void;
  onMoveZ: (action: HeaderZAction) => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onMoveSelectedToSection: (rowId: string, colId: string, parentId?: string) => void;
  onUpdateCanvas: (updater: (prev: VisualHeaderDesignConfig) => VisualHeaderDesignConfig) => void;
  onUpdateRow: (rowId: string, updater: (row: HeaderDesignerRow) => HeaderDesignerRow) => void;
  onAddColumnToRow: (rowId: string) => void;
  onRemoveColumnFromRow: (rowId: string, columnId: string) => void;
  onVideoUploadStateChange?: (elementId: string, uploading: boolean) => void;
  onStatusNotice?: (notice: { type: 'success' | 'info' | 'error'; text: string }) => void;
}

export const HeaderDesignerInspector: React.FC<HeaderDesignerInspectorProps> = ({
  config,
  viewport,
  selectedElements,
  selectedRow,
  selectedColumn,
  siteLogoUrl,
  onUpdateElement,
  onAlignSelected,
  onMoveZ,
  onDuplicateSelected,
  onDeleteSelected,
  onMoveSelectedToSection,
  onUpdateCanvas,
  onUpdateRow,
  onAddColumnToRow,
  onRemoveColumnFromRow,
  onVideoUploadStateChange,
  onStatusNotice
}) => {
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [videoUploadNotice, setVideoUploadNotice] = useState<{ type: 'info' | 'error' | 'success'; text: string } | null>(null);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const posterInputRef = useRef<HTMLInputElement>(null);
  const tempVideoPreviewUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const urls = tempVideoPreviewUrlsRef.current;
    return () => {
      urls.forEach((u) => {
        try {
          URL.revokeObjectURL(u);
        } catch {
          // ignore
        }
      });
      urls.clear();
    };
  }, []);

  const primary = selectedElements.length > 0 ? selectedElements[0] : null;
  const activeCanvasBp = config.canvas[viewport];
  const containerOptions = config.elements.filter(
    (el) => el.type === 'container' && el.id !== primary?.id
  );
  const mobileTitleEl = config.elements.find((e) => e.type === 'site_title');
  const mobileLogoEl = config.elements.find((e) => e.type === 'logo');

  const updatePrimaryLayout = (updates: Partial<HeaderElementResponsiveLayout>) => {
    if (!primary) return;
    onUpdateElement(primary.id, (el) => ({
      ...el,
      layout: {
        ...el.layout,
        [viewport]: clampElementResponsiveLayout(
          { ...el.layout[viewport], ...updates },
          el.minWidthPercent,
          el.maxWidthPercent,
          el.minHeightPx,
          el.maxHeightPx,
          el.layout[viewport]
        )
      }
    }));
  };

  const updatePrimaryStyle = (updates: Partial<HeaderElementStyle>) => {
    if (!primary) return;
    onUpdateElement(primary.id, (el) => ({
      ...el,
      style: { ...el.style, ...updates }
    }));
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !primary) return;
    setUploadError(null);
    const validation = validateClipboardImageFile(file);
    if (!validation.valid) {
      setUploadError(validation.error || 'Unsupported image format.');
      e.target.value = '';
      return;
    }

    setIsUploadingImage(true);
    try {
      const uploadRes = await uploadHeaderDesignerAsset(file, primary.name || 'header-image');
      if (uploadRes.success && uploadRes.url) {
        onUpdateElement(primary.id, (el) => ({
          ...el,
          props: { ...el.props, imageUrl: uploadRes.url }
        }));
      } else {
        setUploadError(uploadRes.error || 'Unable to upload selected image.');
      }
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Unable to process uploaded image.');
    } finally {
      setIsUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleVideoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !primary) return;
    const targetId = primary.id;
    const targetName = primary.name || 'header-video';
    const previousProps = { ...primary.props };
    setVideoUploadNotice(null);
    const validation = validateClipboardVideoFile(file);
    if (!validation.valid) {
      const errText = validation.error || 'Unsupported video file.';
      setVideoUploadNotice({ type: 'error', text: errText });
      onStatusNotice?.({ type: 'error', text: errText });
      e.target.value = '';
      return;
    }

    const previewBlobUrl =
      typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(file)
        : '';
    if (previewBlobUrl) {
      tempVideoPreviewUrlsRef.current.add(previewBlobUrl);
    }

    const posterThumb = await captureVideoPosterThumbnail(file).catch(() => '');

    onUpdateElement(targetId, (el) => ({
      ...el,
      props: {
        ...el.props,
        videoSourceType: 'direct',
        videoUrl: previewBlobUrl || el.props.videoUrl,
        videoEmbedUrl: '',
        videoMimeType: validation.mimeType,
        ...(posterThumb ? { posterUrl: posterThumb } : {}),
        autoplay: el.props.autoplay !== false,
        muted: true,
        loop: el.props.loop !== false,
        playsInline: true
      }
    }));

    setIsUploadingVideo(true);
    onVideoUploadStateChange?.(targetId, true);
    try {
      const uploadRes = await uploadHeaderVideoAsset(file, targetName);
      if (previewBlobUrl) {
        try {
          URL.revokeObjectURL(previewBlobUrl);
        } catch {
          // ignore
        }
        tempVideoPreviewUrlsRef.current.delete(previewBlobUrl);
      }

      if (uploadRes.success && uploadRes.url) {
        onUpdateElement(targetId, (el) => ({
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
            ...(uploadRes.posterUrl || posterThumb ? { posterUrl: uploadRes.posterUrl || posterThumb } : {})
          }
        }));
        const okText = uploadRes.isFirestoreAsset
          ? 'Video saved persistently in Cloud Firestore and ready to publish.'
          : 'Video uploaded to Firebase Storage and ready to publish.';
        setVideoUploadNotice({ type: 'success', text: okText });
        onStatusNotice?.({ type: 'success', text: okText });
      } else {
        onUpdateElement(targetId, (el) => ({
          ...el,
          props: {
            ...previousProps,
            videoUrl: previousProps.videoUrl && !previousProps.videoUrl.startsWith('blob:') ? previousProps.videoUrl : ''
          }
        }));
        const failText =
          uploadRes.error ||
          'Video upload failed. Use a hosted HTTPS MP4/WebM URL or ensure Cloud Firestore/Storage is available before publishing.';
        setVideoUploadNotice({ type: 'error', text: failText });
        onStatusNotice?.({ type: 'error', text: failText });
      }
    } catch (err: unknown) {
      if (previewBlobUrl) {
        try {
          URL.revokeObjectURL(previewBlobUrl);
        } catch {
          // ignore
        }
        tempVideoPreviewUrlsRef.current.delete(previewBlobUrl);
      }
      onUpdateElement(targetId, (el) => ({
        ...el,
        props: {
          ...previousProps,
          videoUrl: previousProps.videoUrl && !previousProps.videoUrl.startsWith('blob:') ? previousProps.videoUrl : ''
        }
      }));
      const failText = err instanceof Error ? err.message : 'Video upload failed.';
      setVideoUploadNotice({ type: 'error', text: failText });
      onStatusNotice?.({ type: 'error', text: failText });
    } finally {
      setIsUploadingVideo(false);
      onVideoUploadStateChange?.(targetId, false);
      e.target.value = '';
    }
  };

  const handlePosterFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !primary) return;
    setVideoUploadNotice(null);
    const validation = validateClipboardImageFile(file);
    if (!validation.valid) {
      setVideoUploadNotice({ type: 'error', text: validation.error || 'Unsupported poster image.' });
      e.target.value = '';
      return;
    }
    setIsUploadingImage(true);
    try {
      const res = await uploadHeaderDesignerAsset(file, `${primary.name || 'video'}-poster`);
      if (res.success && res.url) {
        onUpdateElement(primary.id, (el) => ({
          ...el,
          props: { ...el.props, posterUrl: res.url }
        }));
        setVideoUploadNotice({ type: 'success', text: 'Poster thumbnail updated.' });
      } else {
        setVideoUploadNotice({ type: 'error', text: res.error || 'Unable to upload poster.' });
      }
    } finally {
      setIsUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleApplyVideoUrl = () => {
    if (!primary) return;
    const candidate = (videoUrlInput || primary.props.videoUrl || '').trim();
    const resolved = resolveSafeVideoInputUrl(candidate);
    if (!resolved.valid) {
      setVideoUploadNotice({
        type: 'error',
        text: resolved.error || 'Enter a safe HTTPS MP4/WebM/MOV URL or YouTube/Vimeo link.'
      });
      return;
    }
    onUpdateElement(primary.id, (el) => ({
      ...el,
      props: {
        ...el.props,
        videoSourceType: resolved.sourceType || 'direct',
        videoUrl: resolved.videoUrl || '',
        videoEmbedUrl: resolved.videoEmbedUrl || '',
        ...(resolved.mimeType ? { videoMimeType: resolved.mimeType } : {}),
        autoplay: true,
        muted: true,
        loop: el.props.loop !== false,
        playsInline: true
      }
    }));
    setVideoUrlInput('');
    setVideoUploadNotice({
      type: 'success',
      text:
        resolved.sourceType === 'embed'
          ? 'YouTube/Vimeo embed applied with muted autoplay.'
          : 'Direct video URL applied with muted autoplay.'
    });
  };

  const rowForPrimary = primary
    ? config.rows.find((r) => r.id === primary.rowId) || selectedRow
    : selectedRow;

  return (
    <aside
      data-testid="header-designer-inspector"
      className="bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden"
    >
      <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
        <div>
          <h3 className="text-xs font-bold text-slate-900">
            {selectedElements.length > 1
              ? `${selectedElements.length} Elements Selected`
              : primary
              ? primary.name
              : rowForPrimary
              ? `Row: ${rowForPrimary.name}`
              : 'Header Canvas Settings'}
          </h3>
          <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">
            Editing {viewport} layout
          </p>
        </div>

        {primary && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                onUpdateElement(primary.id, (el) => ({ ...el, locked: !el.locked }))
              }
              title={primary.locked ? 'Unlock element' : 'Lock element'}
              className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
            >
              {primary.locked ? <Lock className="w-3.5 h-3.5 text-amber-600" /> : <Unlock className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={onDuplicateSelected}
              title="Duplicate element (Ctrl+D)"
              className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            {!primary.locked && (
              <button
                type="button"
                onClick={onDeleteSelected}
                title="Delete element (Del)"
                className="p-1.5 rounded border border-rose-200 hover:bg-rose-50 text-rose-600 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="p-3.5 space-y-4 overflow-y-auto max-h-[600px] text-xs">
        {/* ==================== ELEMENT INSPECTOR ==================== */}
        {primary && (
          <>
            {/* Visibility + Rename */}
            <div className="space-y-2 pb-3 border-b border-slate-100">
              <div className="flex items-center justify-between gap-1.5 min-w-0">
                <input
                  type="text"
                  value={primary.name}
                  onChange={(e) =>
                    onUpdateElement(primary.id, (el) => ({ ...el, name: e.target.value }))
                  }
                  aria-label="Element layer name"
                  className="w-full flex-1 min-w-0 px-2 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                />
                <button
                  type="button"
                  onClick={() =>
                    updatePrimaryLayout({ visible: !primary.layout[viewport].visible })
                  }
                  className={`shrink-0 inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                    primary.layout[viewport].visible
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {primary.layout[viewport].visible ? (
                    <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5" />
                  )}
                  <span>{primary.layout[viewport].visible ? 'Visible' : 'Hidden'}</span>
                </button>
              </div>
            </div>

            {/* Position & Alignment */}
            <div className="space-y-2.5 pb-3 border-b border-slate-100">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Position &amp; Align
                </span>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => onAlignSelected('left')}
                    title="Align Left"
                    className="p-1 rounded hover:bg-slate-100 text-slate-600 cursor-pointer"
                  >
                    <AlignLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onAlignSelected('center')}
                    title="Align Center Horizontally"
                    className="p-1 rounded hover:bg-slate-100 text-slate-600 cursor-pointer"
                  >
                    <AlignCenter className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onAlignSelected('right')}
                    title="Align Right"
                    className="p-1 rounded hover:bg-slate-100 text-slate-600 cursor-pointer"
                  >
                    <AlignRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onAlignSelected('top')}
                    title="Align Top"
                    className="p-1 rounded hover:bg-slate-100 text-slate-600 cursor-pointer"
                  >
                    <AlignVerticalJustifyStart className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onAlignSelected('middle')}
                    title="Align Middle Vertically"
                    className="p-1 rounded hover:bg-slate-100 text-slate-600 cursor-pointer"
                  >
                    <AlignVerticalJustifyCenter className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onAlignSelected('bottom')}
                    title="Align Bottom"
                    className="p-1 rounded hover:bg-slate-100 text-slate-600 cursor-pointer"
                  >
                    <AlignVerticalJustifyEnd className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] font-semibold text-slate-500">X (%)</span>
                  <input
                    type="number"
                    step={0.5}
                    min={0}
                    max={98}
                    data-testid="inspector-x-input"
                    value={primary.layout[viewport].xPercent}
                    onChange={(e) => updatePrimaryLayout({ xPercent: Number(e.target.value) })}
                    className="w-full px-2 py-1 border border-slate-300 rounded tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-semibold text-slate-500">Y (%)</span>
                  <input
                    type="number"
                    step={0.5}
                    min={0}
                    max={94}
                    data-testid="inspector-y-input"
                    value={primary.layout[viewport].yPercent}
                    onChange={(e) => updatePrimaryLayout({ yPercent: Number(e.target.value) })}
                    className="w-full px-2 py-1 border border-slate-300 rounded tabular-nums"
                  />
                </label>
              </div>

              {/* Move Between Rows / Columns / Containers */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="space-y-1">
                  <span className="text-[10px] font-semibold text-slate-500">Header Section</span>
                  <select
                    data-testid="inspector-row-select"
                    value={primary.rowId}
                    onChange={(e) => {
                      const targetRow = config.rows.find((r) => r.id === e.target.value);
                      if (targetRow && targetRow.columns[0]) {
                        onMoveSelectedToSection(targetRow.id, targetRow.columns[0].id);
                      }
                    }}
                    className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
                  >
                    {config.rows.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-semibold text-slate-500">Column / Group</span>
                  <select
                    data-testid="inspector-column-select"
                    value={primary.parentId ? `container:${primary.parentId}` : `col:${primary.columnId}`}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val.startsWith('container:')) {
                        const cId = val.slice('container:'.length);
                        const containerEl = config.elements.find((el) => el.id === cId);
                        if (containerEl) {
                          onMoveSelectedToSection(containerEl.rowId, containerEl.columnId, containerEl.id);
                        }
                      } else if (val.startsWith('col:')) {
                        const colId = val.slice('col:'.length);
                        onMoveSelectedToSection(primary.rowId, colId, undefined);
                      }
                    }}
                    className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
                  >
                    {(rowForPrimary?.columns || []).map((c, idx) => (
                      <option key={c.id} value={`col:${c.id}`}>
                        Col {idx + 1}: {c.name} ({c.widthPercent}%)
                      </option>
                    ))}
                    {containerOptions.map((c) => (
                      <option key={c.id} value={`container:${c.id}`}>
                        Inside: {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {/* Size & Constraints */}
            <div className="space-y-2.5 pb-3 border-b border-slate-100">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Size &amp; Bounds
                </span>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={primary.lockAspectRatio}
                    onChange={(e) =>
                      onUpdateElement(primary.id, (el) => ({
                        ...el,
                        lockAspectRatio: e.target.checked
                      }))
                    }
                    className="rounded border-slate-300 text-teal-700"
                  />
                  <span>Lock Aspect</span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] font-semibold text-slate-500">Width (%)</span>
                  <input
                    type="number"
                    step={0.5}
                    min={primary.minWidthPercent}
                    max={primary.maxWidthPercent}
                    data-testid="inspector-width-input"
                    value={primary.layout[viewport].widthPercent}
                    onChange={(e) => updatePrimaryLayout({ widthPercent: Number(e.target.value) })}
                    className="w-full px-2 py-1 border border-slate-300 rounded tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-semibold text-slate-500">Height (px)</span>
                  <input
                    type="number"
                    step={1}
                    min={primary.minHeightPx}
                    max={primary.maxHeightPx}
                    data-testid="inspector-height-input"
                    value={primary.layout[viewport].heightPx}
                    onChange={(e) => updatePrimaryLayout({ heightPx: Number(e.target.value) })}
                    className="w-full px-2 py-1 border border-slate-300 rounded tabular-nums"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500">Min/Max W (%)</span>
                  <div className="flex gap-1">
                    <input
                      type="number"
                      min={1}
                      max={90}
                      value={primary.minWidthPercent}
                      onChange={(e) =>
                        onUpdateElement(primary.id, (el) => ({
                          ...el,
                          minWidthPercent: clampNumber(e.target.value, 1, 90, 2)
                        }))
                      }
                      className="w-1/2 px-1.5 py-1 border border-slate-200 rounded tabular-nums text-[11px]"
                    />
                    <input
                      type="number"
                      min={5}
                      max={100}
                      value={primary.maxWidthPercent}
                      onChange={(e) =>
                        onUpdateElement(primary.id, (el) => ({
                          ...el,
                          maxWidthPercent: clampNumber(e.target.value, el.minWidthPercent, 100, 100)
                        }))
                      }
                      className="w-1/2 px-1.5 py-1 border border-slate-200 rounded tabular-nums text-[11px]"
                    />
                  </div>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500">Min/Max H (px)</span>
                  <div className="flex gap-1">
                    <input
                      type="number"
                      min={4}
                      max={200}
                      value={primary.minHeightPx}
                      onChange={(e) =>
                        onUpdateElement(primary.id, (el) => ({
                          ...el,
                          minHeightPx: clampNumber(e.target.value, 4, 200, 16)
                        }))
                      }
                      className="w-1/2 px-1.5 py-1 border border-slate-200 rounded tabular-nums text-[11px]"
                    />
                    <input
                      type="number"
                      min={16}
                      max={480}
                      value={primary.maxHeightPx}
                      onChange={(e) =>
                        onUpdateElement(primary.id, (el) => ({
                          ...el,
                          maxHeightPx: clampNumber(e.target.value, el.minHeightPx, 480, 320)
                        }))
                      }
                      className="w-1/2 px-1.5 py-1 border border-slate-200 rounded tabular-nums text-[11px]"
                    />
                  </div>
                </label>
              </div>
            </div>

            {/* Layer Order */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                Layer (Z: {primary.zIndex})
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onMoveZ('forward')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold cursor-pointer"
                >
                  <ArrowUp className="w-3 h-3" /> Forward
                </button>
                <button
                  type="button"
                  onClick={() => onMoveZ('backward')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold cursor-pointer"
                >
                  <ArrowDown className="w-3 h-3" /> Back
                </button>
              </div>
            </div>

            {/* Content / Props */}
            <div className="space-y-2.5 pb-3 border-b border-slate-100">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                Content &amp; Behavior
              </span>

              {(primary.type === 'text' ||
                primary.type === 'heading' ||
                primary.type === 'button' ||
                primary.type === 'nav_link' ||
                primary.type === 'lesson_prep' ||
                primary.type === 'nursery_report_card' ||
                primary.type === 'import_students' ||
                primary.type === 'site_title' ||
                primary.type === 'ad_placeholder') && (
                <div className="space-y-1.5">
                  <label className="space-y-1 block">
                    <span className="text-[10px] font-semibold text-slate-500">
                      {primary.type === 'site_title' ? 'Website Title Override (optional)' : 'Text Label'}
                    </span>
                    <input
                      type="text"
                      data-testid="inspector-text-input"
                      value={primary.props.text || ''}
                      placeholder={primary.type === 'site_title' ? 'Uses Branding Title' : 'Enter text...'}
                      onChange={(e) =>
                        onUpdateElement(primary.id, (el) => ({
                          ...el,
                          props: {
                            ...el.props,
                            text: e.target.value,
                            formattedRuns: undefined
                          }
                        }))
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                    />
                  </label>
                  {(primary.type === 'site_title' || primary.type === 'text' || primary.type === 'heading' || primary.type === 'lesson_prep' || primary.type === 'nursery_report_card' || primary.type === 'import_students') && (
                    <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        data-testid="inspector-allow-wrap-checkbox"
                        checked={primary.props.allowWrap !== false}
                        onChange={(e) =>
                          onUpdateElement(primary.id, (el) => ({
                            ...el,
                            props: { ...el.props, allowWrap: e.target.checked }
                          }))
                        }
                      />
                      <span>Allow Clean Text Wrapping (No Ellipsis Cutoff)</span>
                    </label>
                  )}
                </div>
              )}

              {primary.type === 'site_title' && (
                <div className="flex flex-col gap-1.5 pt-1">
                  <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="inspector-show-logo-checkbox"
                      checked={primary.props.showLogo !== false}
                      onChange={(e) =>
                        onUpdateElement(primary.id, (el) => ({
                          ...el,
                          props: { ...el.props, showLogo: e.target.checked }
                        }))
                      }
                    />
                    <span>Show Synced Site Logo Inline</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={primary.props.showSubtitle !== false}
                      onChange={(e) =>
                        onUpdateElement(primary.id, (el) => ({
                          ...el,
                          props: { ...el.props, showSubtitle: e.target.checked }
                        }))
                      }
                    />
                    <span>Show Subtitle</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={primary.props.showDescription !== false}
                      onChange={(e) =>
                        onUpdateElement(primary.id, (el) => ({
                          ...el,
                          props: { ...el.props, showDescription: e.target.checked }
                        }))
                      }
                    />
                    <span>Show Website Description</span>
                  </label>
                </div>
              )}

              {primary.type === 'hamburger_menu' && (
                <p className="text-[10px] text-slate-500 bg-slate-50 border border-slate-200 rounded px-2 py-1.5 leading-snug">
                  Interactive Navigation Menu button: opens Sections &amp; Pages, Language Switcher (EN/RW/FR), and Admin Portal on the live site.
                </p>
              )}

              {primary.type === 'notification_bell' && (
                <p className="text-[10px] text-slate-500 bg-slate-50 border border-slate-200 rounded px-2 py-1.5 leading-snug">
                  Interactive Breaking News Alert Bell: retains unread badge count and opens push notification alerts dialog on click.
                </p>
              )}

              {primary.type === 'lesson_prep' && (
                <p className="text-[10px] text-slate-500 bg-slate-50 border border-slate-200 rounded px-2 py-1.5 leading-snug">
                  Plain text navigation link opening the Lesson Preparation workspace (defaults to /create). Drag to reposition, resize, rename, or toggle visibility per device.
                </p>
              )}
              {primary.type === 'nursery_report_card' && (
                <p className="text-[10px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2 py-1.5 leading-snug">
                  Interactive entry element opening the full Nursery Report Card workspace (defaults to /nursery). Move across rows/columns, resize freely, adjust style/alignment, and configure visibility independently on desktop, tablet, and mobile without affecting report card print or PDF layout.
                </p>
              )}
              {primary.type === 'import_students' && (
                <p className="text-[10px] text-teal-900 bg-teal-50 border border-teal-200 rounded px-2 py-1.5 leading-snug">
                  Bulk Student Upload (Excel .xlsx / CSV .csv) button shown on the Report Card page (/nursery) for both Teachers and Admin. Drag to position, resize, restyle, rename, or hide/show independently per device. Does not appear on unrelated public pages.
                </p>
              )}

              {primary.type === 'search' && (
                <label className="space-y-1 block">
                  <span className="text-[10px] font-semibold text-slate-500">Search Placeholder</span>
                  <input
                    type="text"
                    value={primary.props.placeholderText || ''}
                    onChange={(e) =>
                      onUpdateElement(primary.id, (el) => ({
                        ...el,
                        props: { ...el.props, placeholderText: e.target.value }
                      }))
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                  />
                </label>
              )}

              {(primary.type === 'button' ||
                primary.type === 'nav_link' ||
                primary.type === 'lesson_prep' ||
                primary.type === 'nursery_report_card' ||
                primary.type === 'text' ||
                primary.type === 'heading' ||
                primary.type === 'image' ||
                primary.type === 'icon' ||
                primary.type === 'ad_placeholder') && (
                <div className="space-y-1.5">
                  <label className="space-y-1 block">
                    <span className="text-[10px] font-semibold text-slate-500">Link Destination (Page or URL)</span>
                    <div className="flex gap-1.5">
                      <select
                        value={
                          INTERNAL_ROUTE_OPTIONS.some((r) => r.value === primary.props.href)
                            ? primary.props.href
                            : '_custom'
                        }
                        onChange={(e) => {
                          if (e.target.value !== '_custom') {
                            onUpdateElement(primary.id, (el) => ({
                              ...el,
                              props: { ...el.props, href: e.target.value }
                            }));
                          }
                        }}
                        className="w-1/2 px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
                      >
                        <option value="_custom">Custom / None</option>
                        {INTERNAL_ROUTE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={primary.props.href || ''}
                        placeholder="https://... or home"
                        onChange={(e) =>
                          onUpdateElement(primary.id, (el) => ({
                            ...el,
                            props: { ...el.props, href: e.target.value }
                          }))
                        }
                        className="w-1/2 px-2 py-1 border border-slate-300 rounded text-[11px]"
                      />
                    </div>
                  </label>
                </div>
              )}

              {(primary.type === 'image' || primary.type === 'logo' || primary.type === 'ad_placeholder') && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold text-slate-500">Image Source</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={isUploadingImage}
                        onClick={() => fileInputRef.current?.click()}
                        data-testid="inspector-upload-image-btn"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 text-[10px] font-semibold cursor-pointer"
                      >
                        <Upload className="w-3 h-3" /> {isUploadingImage ? 'Uploading...' : 'Upload'}
                      </button>
                      {siteLogoUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateElement(primary.id, (el) => ({
                              ...el,
                              props: { ...el.props, imageUrl: siteLogoUrl }
                            }))
                          }
                          className="px-2 py-1 rounded bg-teal-50 hover:bg-teal-100 text-teal-800 text-[10px] font-semibold cursor-pointer"
                        >
                          Use Site Logo
                        </button>
                      )}
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={handleImageFileChange}
                      className="hidden"
                    />
                  </div>
                  <input
                    type="text"
                    value={primary.props.imageUrl || ''}
                    placeholder="https://... (safe URL)"
                    onChange={(e) =>
                      onUpdateElement(primary.id, (el) => ({
                        ...el,
                        props: { ...el.props, imageUrl: sanitizeSafeColumnUrl(e.target.value, true) }
                      }))
                    }
                    className="w-full px-2 py-1 border border-slate-300 rounded text-[11px]"
                  />
                  {uploadError && <p className="text-[10px] text-rose-600">{uploadError}</p>}
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-slate-500">Fit:</span>
                    {(['cover', 'contain'] as const).map((fitMode) => (
                      <button
                        key={fitMode}
                        type="button"
                        onClick={() =>
                          onUpdateElement(primary.id, (el) => ({
                            ...el,
                            props: { ...el.props, imageFit: fitMode }
                          }))
                        }
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold capitalize cursor-pointer border ${
                          (primary.props.imageFit || 'cover') === fitMode
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white text-slate-600 border-slate-200'
                        }`}
                      >
                        {fitMode}
                      </button>
                    ))}
                  </div>

                  {/* Image Crop Controls (%) */}
                  <div className="pt-1.5 border-t border-slate-100 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600">
                        <Crop className="w-3 h-3 text-teal-700" /> Crop Image (%)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateElement(primary.id, (el) => ({
                            ...el,
                            props: {
                              ...el.props,
                              cropTopPercent: 0,
                              cropRightPercent: 0,
                              cropBottomPercent: 0,
                              cropLeftPercent: 0
                            }
                          }))
                        }
                        className="text-[10px] text-teal-700 hover:underline cursor-pointer"
                      >
                        Reset Crop
                      </button>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(
                        [
                          ['Top', 'cropTopPercent'],
                          ['Right', 'cropRightPercent'],
                          ['Bottom', 'cropBottomPercent'],
                          ['Left', 'cropLeftPercent']
                        ] as const
                      ).map(([label, key]) => (
                        <label key={key} className="space-y-0.5">
                          <span className="text-[9px] text-slate-500 block">{label}</span>
                          <input
                            type="number"
                            min={0}
                            max={45}
                            data-testid={`inspector-${key}-input`}
                            value={primary.props[key] ?? 0}
                            onChange={(e) =>
                              onUpdateElement(primary.id, (el) => ({
                                ...el,
                                props: {
                                  ...el.props,
                                  [key]: clampNumber(e.target.value, 0, 45, 0)
                                }
                              }))
                            }
                            className="w-full px-1.5 py-0.5 border border-slate-300 rounded text-[11px] tabular-nums"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {primary.type === 'video' && (
                <div className="space-y-2.5" data-testid="inspector-video-properties">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-teal-800">
                      <Film className="w-3.5 h-3.5" /> Video Source &amp; Autoplay
                    </span>
                    <button
                      type="button"
                      disabled={isUploadingVideo}
                      onClick={() => videoInputRef.current?.click()}
                      data-testid="inspector-upload-video-btn"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-teal-700 hover:bg-teal-600 disabled:opacity-50 text-white text-[10px] font-bold cursor-pointer"
                    >
                      <Upload className="w-3 h-3" /> {isUploadingVideo ? 'Uploading...' : 'Upload Video'}
                    </button>
                    <input
                      ref={videoInputRef}
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      onChange={handleVideoFileChange}
                      data-testid="inspector-upload-video-input"
                      className="hidden"
                    />
                  </div>

                  <p className="text-[10px] text-slate-500 leading-snug">
                    Recommended: lightweight 5–15s MP4/WebM clip under 10 MB (max 25 MB). Upload a file or paste a safe HTTPS MP4, WebM, YouTube, or Vimeo URL.
                  </p>

                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={videoUrlInput}
                      onChange={(e) => setVideoUrlInput(e.target.value)}
                      placeholder={primary.props.videoUrl || 'https://.../clip.mp4 or YouTube/Vimeo URL'}
                      data-testid="inspector-video-url-input"
                      className="w-full px-2 py-1 border border-slate-300 rounded text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={handleApplyVideoUrl}
                      data-testid="inspector-apply-video-url-btn"
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-white text-[10px] font-bold shrink-0 cursor-pointer inline-flex items-center gap-1"
                    >
                      <Link2 className="w-3 h-3" /> Apply
                    </button>
                  </div>

                  {/* Poster Thumbnail */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold text-slate-500">Poster Image URL</span>
                      <button
                        type="button"
                        onClick={() => posterInputRef.current?.click()}
                        className="text-[10px] font-semibold text-teal-700 hover:underline cursor-pointer"
                      >
                        Upload Poster
                      </button>
                      <input
                        ref={posterInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={handlePosterFileChange}
                        className="hidden"
                      />
                    </div>
                    <input
                      type="text"
                      value={primary.props.posterUrl || ''}
                      placeholder="https://.../poster.jpg"
                      onChange={(e) =>
                        onUpdateElement(primary.id, (el) => ({
                          ...el,
                          props: { ...el.props, posterUrl: sanitizeSafeColumnUrl(e.target.value, true) }
                        }))
                      }
                      className="w-full px-2 py-1 border border-slate-300 rounded text-[11px]"
                    />
                  </div>

                  {videoUploadNotice && (
                    <p
                      className={`text-[10px] leading-snug px-2 py-1 rounded border ${
                        videoUploadNotice.type === 'error'
                          ? 'text-rose-700 bg-rose-50 border-rose-200'
                          : videoUploadNotice.type === 'success'
                          ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                          : 'text-amber-800 bg-amber-50 border-amber-200'
                      }`}
                    >
                      {videoUploadNotice.text}
                    </p>
                  )}

                  {/* Playback & Autoplay Toggles */}
                  <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-100">
                    {(
                      [
                        ['autoplay', 'Autoplay', true],
                        ['muted', 'Muted (Autoplay)', true],
                        ['loop', 'Loop Video', true],
                        ['playsInline', 'Plays Inline', true],
                        ['pauseWhenOffscreen', 'Pause Offscreen', true]
                      ] as const
                    ).map(([propKey, label, defVal]) => {
                      const checked =
                        primary.props[propKey] === undefined ? defVal : Boolean(primary.props[propKey]);
                      return (
                        <label
                          key={propKey}
                          className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            data-testid={`inspector-video-toggle-${propKey}`}
                            checked={checked}
                            onChange={(e) => {
                              const nextVal = e.target.checked;
                              onUpdateElement(primary.id, (el) => ({
                                ...el,
                                props: {
                                  ...el.props,
                                  [propKey]: nextVal,
                                  ...(propKey === 'autoplay' && nextVal ? { muted: true } : {})
                                }
                              }));
                            }}
                          />
                          <span>{label}</span>
                        </label>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-slate-500 block">Video Fit</span>
                      <select
                        value={primary.props.videoFit || 'cover'}
                        onChange={(e) =>
                          onUpdateElement(primary.id, (el) => ({
                            ...el,
                            props: {
                              ...el.props,
                              videoFit: e.target.value === 'contain' ? 'contain' : 'cover'
                            }
                          }))
                        }
                        className="w-full px-1.5 py-1 border border-slate-300 rounded bg-white text-[11px]"
                      >
                        <option value="cover">Cover</option>
                        <option value="contain">Contain</option>
                      </select>
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-slate-500 block">Position</span>
                      <select
                        value={primary.props.objectPosition || 'center'}
                        onChange={(e) =>
                          onUpdateElement(primary.id, (el) => ({
                            ...el,
                            props: {
                              ...el.props,
                              objectPosition: e.target.value as any
                            }
                          }))
                        }
                        className="w-full px-1.5 py-1 border border-slate-300 rounded bg-white text-[11px]"
                      >
                        <option value="center">Center</option>
                        <option value="top">Top</option>
                        <option value="bottom">Bottom</option>
                        <option value="left">Left</option>
                        <option value="right">Right</option>
                      </select>
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-slate-500 block">Preload</span>
                      <select
                        value={primary.props.preloadMode || 'metadata'}
                        onChange={(e) =>
                          onUpdateElement(primary.id, (el) => ({
                            ...el,
                            props: {
                              ...el.props,
                              preloadMode: e.target.value as 'metadata' | 'none' | 'auto'
                            }
                          }))
                        }
                        className="w-full px-1.5 py-1 border border-slate-300 rounded bg-white text-[11px]"
                      >
                        <option value="metadata">Metadata</option>
                        <option value="none">None</option>
                        <option value="auto">Auto</option>
                      </select>
                    </label>
                  </div>

                  {primary.props.autoplay !== false && (
                    <p className="text-[10px] text-slate-500 flex items-center gap-1">
                      <Film className="w-3 h-3 text-teal-700 shrink-0" />
                      <span>Plays automatically while muted and looping; sound controls stay hidden.</span>
                    </p>
                  )}
                </div>
              )}

              {primary.type === 'icon' && (
                <div className="space-y-1">
                  <span className="text-[10px] font-semibold text-slate-500 block">Icon Symbol</span>
                  <select
                    value={primary.props.iconName || 'Newspaper'}
                    onChange={(e) =>
                      onUpdateElement(primary.id, (el) => ({
                        ...el,
                        props: { ...el.props, iconName: e.target.value }
                      }))
                    }
                    className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white text-xs"
                  >
                    {HEADER_ICON_OPTIONS.map((ic) => (
                      <option key={ic} value={ic}>
                        {ic}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {primary.type === 'divider' && (
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-semibold text-slate-500">Orientation:</span>
                  {(['vertical', 'horizontal'] as const).map((ori) => (
                    <button
                      key={ori}
                      type="button"
                      onClick={() =>
                        onUpdateElement(primary.id, (el) => ({
                          ...el,
                          props: { ...el.props, dividerOrientation: ori }
                        }))
                      }
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold capitalize border cursor-pointer ${
                        (primary.props.dividerOrientation || 'vertical') === ori
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      {ori}
                    </button>
                  ))}
                </div>
              )}

              {primary.type === 'menu' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold text-slate-500">Menu Links</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateElement(primary.id, (el) => ({
                          ...el,
                          props: {
                            ...el.props,
                            menuLinks: [
                              ...(el.props.menuLinks || []),
                              { id: createUniqueHeaderId('lnk'), label: 'New Link', href: 'home' }
                            ]
                          }
                        }))
                      }
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-teal-700 text-white text-[10px] font-semibold cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Add Link
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {(primary.props.menuLinks || []).map((lnk: HeaderMenuLinkEntry, i: number) => (
                      <div key={lnk.id} className="flex items-center gap-1">
                        <input
                          type="text"
                          value={lnk.label}
                          onChange={(e) =>
                            onUpdateElement(primary.id, (el) => ({
                              ...el,
                              props: {
                                ...el.props,
                                menuLinks: (el.props.menuLinks || []).map((m, idx) =>
                                  idx === i ? { ...m, label: e.target.value } : m
                                )
                              }
                            }))
                          }
                          className="w-1/2 px-1.5 py-1 border border-slate-300 rounded text-[11px]"
                        />
                        <input
                          type="text"
                          value={lnk.href}
                          onChange={(e) =>
                            onUpdateElement(primary.id, (el) => ({
                              ...el,
                              props: {
                                ...el.props,
                                menuLinks: (el.props.menuLinks || []).map((m, idx) =>
                                  idx === i ? { ...m, href: e.target.value } : m
                                )
                              }
                            }))
                          }
                          className="w-1/2 px-1.5 py-1 border border-slate-300 rounded text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateElement(primary.id, (el) => ({
                              ...el,
                              props: {
                                ...el.props,
                                menuLinks: (el.props.menuLinks || []).filter((_, idx) => idx !== i)
                              }
                            }))
                          }
                          className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Appearance Styling */}
            <div className="space-y-2.5 pb-3 border-b border-slate-100">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                Appearance &amp; Typography
              </span>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500 flex items-center justify-between">
                    <span>Background</span>
                    <button
                      type="button"
                      onClick={() => updatePrimaryStyle({ backgroundColor: 'transparent' })}
                      className="text-teal-700 hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={
                        primary.style.backgroundColor === 'transparent'
                          ? '#ffffff'
                          : primary.style.backgroundColor
                      }
                      onChange={(e) => updatePrimaryStyle({ backgroundColor: e.target.value })}
                      className="w-7 h-7 p-0 border border-slate-300 rounded cursor-pointer"
                    />
                    <input
                      type="text"
                      value={primary.style.backgroundColor}
                      onChange={(e) => updatePrimaryStyle({ backgroundColor: e.target.value })}
                      className="w-full px-1.5 py-1 border border-slate-300 rounded text-[11px] font-mono"
                    />
                  </div>
                </label>

                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500 block">Text Color</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={primary.style.textColor}
                      onChange={(e) => updatePrimaryStyle({ textColor: e.target.value })}
                      className="w-7 h-7 p-0 border border-slate-300 rounded cursor-pointer"
                    />
                    <input
                      type="text"
                      value={primary.style.textColor}
                      onChange={(e) => updatePrimaryStyle({ textColor: e.target.value })}
                      className="w-full px-1.5 py-1 border border-slate-300 rounded text-[11px] font-mono"
                    />
                  </div>
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500 flex items-center justify-between">
                    <span>Font (px)</span>
                    {viewport !== 'desktop' && primary.layout[viewport].fontSizePx !== undefined && (
                      <span className="text-[9px] text-teal-700 font-bold">{viewport}</span>
                    )}
                  </span>
                  <input
                    type="number"
                    min={10}
                    max={48}
                    data-testid="inspector-font-size-input"
                    value={primary.layout[viewport].fontSizePx ?? primary.style.fontSizePx}
                    onChange={(e) => {
                      const val = clampNumber(e.target.value, 10, 48, primary.style.fontSizePx);
                      if (viewport === 'desktop') {
                        updatePrimaryStyle({ fontSizePx: val });
                      } else {
                        updatePrimaryLayout({ fontSizePx: val });
                      }
                    }}
                    className="w-full px-2 py-1 border border-slate-300 rounded tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500">Weight</span>
                  <select
                    value={primary.style.fontWeight}
                    onChange={(e) =>
                      updatePrimaryStyle({
                        fontWeight: e.target.value as HeaderElementStyle['fontWeight']
                      })
                    }
                    className="w-full px-1.5 py-1 border border-slate-300 rounded bg-white text-[11px]"
                  >
                    <option value="400">Regular</option>
                    <option value="500">Medium</option>
                    <option value="600">Semibold</option>
                    <option value="700">Bold</option>
                    <option value="800">ExtraBold</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500 flex items-center justify-between">
                    <span>Align</span>
                    {viewport !== 'desktop' && primary.layout[viewport].textAlign !== undefined && (
                      <span className="text-[9px] text-teal-700 font-bold">{viewport}</span>
                    )}
                  </span>
                  <select
                    data-testid="inspector-text-align-select"
                    value={primary.layout[viewport].textAlign ?? primary.style.textAlign}
                    onChange={(e) => {
                      const val = e.target.value as HeaderElementStyle['textAlign'];
                      if (viewport === 'desktop') {
                        updatePrimaryStyle({ textAlign: val });
                      } else {
                        updatePrimaryLayout({ textAlign: val });
                      }
                    }}
                    className="w-full px-1.5 py-1 border border-slate-300 rounded bg-white text-[11px]"
                  >
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500">Font Family</span>
                  <select
                    value={primary.style.fontFamily || ''}
                    onChange={(e) => updatePrimaryStyle({ fontFamily: e.target.value || undefined })}
                    className="w-full px-1.5 py-1 border border-slate-300 rounded bg-white text-[11px]"
                  >
                    <option value="">Default Theme Font</option>
                    <option value="'Inter', system-ui, sans-serif">Inter (Clean Sans)</option>
                    <option value="'Playfair Display', Georgia, serif">Playfair Display (Editorial)</option>
                    <option value="'Merriweather', Georgia, serif">Merriweather (News Serif)</option>
                    <option value="'Montserrat', system-ui, sans-serif">Montserrat (Geometric)</option>
                    <option value="'Poppins', system-ui, sans-serif">Poppins (Modern Sans)</option>
                    <option value="Georgia, serif">Georgia Serif</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500">Line Height</span>
                  <input
                    type="number"
                    step={0.05}
                    min={1}
                    max={2.2}
                    value={primary.style.lineHeight ?? 1.2}
                    onChange={(e) =>
                      updatePrimaryStyle({
                        lineHeight: clampNumber(e.target.value, 1, 2.2, 1.2)
                      })
                    }
                    className="w-full px-2 py-1 border border-slate-300 rounded tabular-nums"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500">Border (px)</span>
                  <input
                    type="number"
                    min={0}
                    max={12}
                    value={primary.style.borderWidthPx}
                    onChange={(e) => updatePrimaryStyle({ borderWidthPx: Number(e.target.value) })}
                    className="w-full px-2 py-1 border border-slate-300 rounded tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500">Radius (px)</span>
                  <input
                    type="number"
                    min={0}
                    max={64}
                    value={primary.style.borderRadiusPx}
                    onChange={(e) => updatePrimaryStyle({ borderRadiusPx: Number(e.target.value) })}
                    className="w-full px-2 py-1 border border-slate-300 rounded tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500 flex items-center justify-between">
                    <span>Padding</span>
                    {viewport !== 'desktop' && primary.layout[viewport].paddingPx !== undefined && (
                      <span className="text-[9px] text-teal-700 font-bold">{viewport}</span>
                    )}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    value={primary.layout[viewport].paddingPx ?? primary.style.paddingPx}
                    onChange={(e) => {
                      const val = clampNumber(e.target.value, 0, 40, primary.style.paddingPx);
                      if (viewport === 'desktop') {
                        updatePrimaryStyle({ paddingPx: val });
                      } else {
                        updatePrimaryLayout({ paddingPx: val });
                      }
                    }}
                    className="w-full px-2 py-1 border border-slate-300 rounded tabular-nums"
                  />
                </label>
              </div>

              {/* Rotation Control */}
              <div className="space-y-1.5 pt-1 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold text-slate-600">
                    Rotation ({primary.style.rotationDeg ?? 0}°)
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        updatePrimaryStyle({
                          rotationDeg: Math.max(-180, (primary.style.rotationDeg ?? 0) - 90)
                        })
                      }
                      title="Rotate -90°"
                      className="p-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updatePrimaryStyle({ rotationDeg: 0 })}
                      className="px-1.5 py-0.5 rounded border border-slate-200 hover:bg-slate-100 text-[10px] text-slate-600 cursor-pointer"
                    >
                      0°
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updatePrimaryStyle({
                          rotationDeg: Math.min(180, (primary.style.rotationDeg ?? 0) + 90)
                        })
                      }
                      title="Rotate +90°"
                      className="p-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                    >
                      <RotateCw className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  data-testid="inspector-rotation-slider"
                  value={primary.style.rotationDeg ?? 0}
                  onChange={(e) => updatePrimaryStyle({ rotationDeg: Number(e.target.value) })}
                  className="w-full accent-teal-700"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500">Border Color</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={
                        primary.style.borderColor === 'transparent'
                          ? '#e2e8f0'
                          : primary.style.borderColor
                      }
                      onChange={(e) => updatePrimaryStyle({ borderColor: e.target.value })}
                      className="w-7 h-7 p-0 border border-slate-300 rounded cursor-pointer"
                    />
                    <input
                      type="text"
                      value={primary.style.borderColor}
                      onChange={(e) => updatePrimaryStyle({ borderColor: e.target.value })}
                      className="w-full px-1.5 py-1 border border-slate-300 rounded text-[11px] font-mono"
                    />
                  </div>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500">
                    Opacity ({Math.round(primary.style.opacity * 100)}%)
                  </span>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={primary.style.opacity}
                    onChange={(e) => updatePrimaryStyle({ opacity: Number(e.target.value) })}
                    className="w-full accent-teal-700 mt-1.5"
                  />
                </label>
              </div>
            </div>
          </>
        )}

        {/* ==================== HEADER ROW & COLUMN STRUCTURE ==================== */}
        {rowForPrimary && (
          <div className="space-y-2.5 pb-3 border-b border-slate-100">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                Section: {rowForPrimary.name}
              </span>
              <button
                type="button"
                onClick={() => onAddColumnToRow(rowForPrimary.id)}
                data-testid="inspector-add-column-btn"
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 text-[10px] font-bold cursor-pointer"
              >
                <Columns className="w-3 h-3" /> + Column
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[10px] text-slate-500">Row Height ({viewport} px)</span>
                <input
                  type="number"
                  min={36}
                  max={360}
                  value={rowForPrimary.heightPx[viewport]}
                  onChange={(e) =>
                    onUpdateRow(rowForPrimary.id, (row) => ({
                      ...row,
                      heightPx: {
                        ...row.heightPx,
                        [viewport]: clampNumber(e.target.value, 36, 360, 78)
                      }
                    }))
                  }
                  className="w-full px-2 py-1 border border-slate-300 rounded tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-slate-500">Column Gap (px)</span>
                <input
                  type="number"
                  min={0}
                  max={48}
                  value={rowForPrimary.columnGapPx}
                  onChange={(e) =>
                    onUpdateRow(rowForPrimary.id, (row) => ({
                      ...row,
                      columnGapPx: clampNumber(e.target.value, 0, 48, 12)
                    }))
                  }
                  className="w-full px-2 py-1 border border-slate-300 rounded tabular-nums"
                />
              </label>
            </div>

            {rowForPrimary.columns.length > 1 && (
              <div className="space-y-1.5 pt-1">
                <span className="text-[10px] font-semibold text-slate-500 block">
                  Row Columns ({rowForPrimary.columns.length}) — drag dividers on canvas or remove
                </span>
                {rowForPrimary.columns.map((col, idx) => (
                  <div
                    key={col.id}
                    className={`flex items-center justify-between gap-2 px-2 py-1 rounded border text-[11px] ${
                      selectedColumn?.id === col.id
                        ? 'border-teal-400 bg-teal-50/40'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <span className="truncate font-medium">
                      Col {idx + 1} ({col.widthPercent}%)
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemoveColumnFromRow(rowForPrimary.id, col.id)}
                      className="text-rose-600 hover:bg-rose-100 p-0.5 rounded cursor-pointer"
                      title="Remove column"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ==================== MOBILE RESPONSIVE PRESETS & TUNER ==================== */}
        {viewport === 'mobile' && (
          <div className="space-y-2.5 pb-3 border-b border-slate-100">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-teal-800">
              <Smartphone className="w-3.5 h-3.5" /> Mobile Arrangement &amp; Title Controls
            </span>
            <p className="text-[10px] text-slate-500">
              Adjusts mobile title font size, logo size, spacing, and row arrangement without affecting Desktop.
            </p>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ['one-row', '1-Row Compact'],
                  ['two-row', '2-Row Full'],
                  ['custom', 'Custom']
                ] as Array<[MobileHeaderLayoutMode, string]>
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  data-testid={`inspector-mobile-preset-${mode}`}
                  onClick={() => onUpdateCanvas((prev) => applyMobileHeaderPreset(prev, mode))}
                  className={`py-1.5 px-1 rounded text-[10px] font-bold border cursor-pointer ${
                    (config.mobileLayoutMode || 'one-row') === mode
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {mobileTitleEl && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="space-y-1">
                  <span className="text-[10px] font-semibold text-slate-500">
                    Mobile Title Size ({mobileTitleEl.layout.mobile.fontSizePx ?? 14}px)
                  </span>
                  <input
                    type="range"
                    min={11}
                    max={24}
                    step={1}
                    data-testid="inspector-mobile-title-size-slider"
                    value={mobileTitleEl.layout.mobile.fontSizePx ?? 14}
                    onChange={(e) =>
                      onUpdateCanvas((prev) =>
                        applyMobileHeaderTuning(prev, { titleFontSizePx: Number(e.target.value) })
                      )
                    }
                    className="w-full accent-teal-700"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[10px] font-semibold text-slate-500">
                    Mobile Logo Size ({mobileLogoEl?.layout.mobile.heightPx ?? 38}px)
                  </span>
                  <input
                    type="range"
                    min={24}
                    max={58}
                    step={1}
                    data-testid="inspector-mobile-logo-size-slider"
                    value={mobileLogoEl?.layout.mobile.heightPx ?? 38}
                    onChange={(e) =>
                      onUpdateCanvas((prev) =>
                        applyMobileHeaderTuning(prev, { logoHeightPx: Number(e.target.value) })
                      )
                    }
                    className="w-full accent-teal-700"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[10px] font-semibold text-slate-500">Element Spacing</span>
                  <input
                    type="range"
                    min={0}
                    max={6}
                    step={0.5}
                    data-testid="inspector-mobile-spacing-slider"
                    value={Math.max(0, Math.round(((mobileTitleEl.layout.mobile.xPercent - 20.5) * 2)) / 2)}
                    onChange={(e) =>
                      onUpdateCanvas((prev) =>
                        applyMobileHeaderTuning(prev, { elementSpacingPercent: Number(e.target.value) })
                      )
                    }
                    className="w-full accent-teal-700"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[10px] font-semibold text-slate-500">Title Alignment</span>
                  <select
                    data-testid="inspector-mobile-title-align-select"
                    value={mobileTitleEl.layout.mobile.textAlign || 'left'}
                    onChange={(e) =>
                      onUpdateCanvas((prev) =>
                        applyMobileHeaderTuning(prev, {
                          titleAlign: e.target.value as 'left' | 'center' | 'right'
                        })
                      )
                    }
                    className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
                  >
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                  </select>
                </label>
              </div>
            )}
          </div>
        )}

        {/* ==================== OVERALL HEADER CONTAINER SETTINGS ==================== */}
        <div className="space-y-2.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
            Overall Header Layout ({viewport})
          </span>

          <div className="grid grid-cols-3 gap-1">
            {(['boxed', 'full', 'custom'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                data-testid={`canvas-width-mode-${mode}`}
                onClick={() =>
                  onUpdateCanvas((prev) => ({
                    ...prev,
                    canvas: {
                      ...prev.canvas,
                      [viewport]: {
                        ...prev.canvas[viewport],
                        widthMode: mode,
                        maxWidthValue: mode === 'full' ? 100 : prev.canvas[viewport].maxWidthValue || 1280,
                        maxWidthUnit: mode === 'full' ? '%' : prev.canvas[viewport].maxWidthUnit
                      }
                    }
                  }))
                }
                className={`py-1.5 rounded text-[11px] font-bold capitalize border cursor-pointer ${
                  activeCanvasBp.widthMode === mode
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {mode === 'full' ? 'Full Width' : mode}
              </button>
            ))}
          </div>

          {activeCanvasBp.widthMode !== 'full' && (
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[10px] text-slate-500">Max Width</span>
                <input
                  type="number"
                  min={activeCanvasBp.maxWidthUnit === '%' ? 30 : 320}
                  max={activeCanvasBp.maxWidthUnit === '%' ? 100 : 2400}
                  value={activeCanvasBp.maxWidthValue}
                  onChange={(e) =>
                    onUpdateCanvas((prev) => ({
                      ...prev,
                      canvas: {
                        ...prev.canvas,
                        [viewport]: {
                          ...prev.canvas[viewport],
                          maxWidthValue: Number(e.target.value)
                        }
                      }
                    }))
                  }
                  className="w-full px-2 py-1 border border-slate-300 rounded tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-slate-500">Unit</span>
                <select
                  value={activeCanvasBp.maxWidthUnit}
                  onChange={(e) =>
                    onUpdateCanvas((prev) => ({
                      ...prev,
                      canvas: {
                        ...prev.canvas,
                        [viewport]: {
                          ...prev.canvas[viewport],
                          maxWidthUnit: e.target.value === '%' ? '%' : 'px',
                          maxWidthValue: e.target.value === '%' ? 92 : 1280
                        }
                      }
                    }))
                  }
                  className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                >
                  <option value="px">px</option>
                  <option value="%">%</option>
                </select>
              </label>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-slate-500">Padding X (px)</span>
              <input
                type="number"
                min={0}
                max={160}
                value={activeCanvasBp.paddingX}
                onChange={(e) =>
                  onUpdateCanvas((prev) => ({
                    ...prev,
                    canvas: {
                      ...prev.canvas,
                      [viewport]: {
                        ...prev.canvas[viewport],
                        paddingX: clampNumber(e.target.value, 0, 160, 24)
                      }
                    }
                  }))
                }
                className="w-full px-2 py-1 border border-slate-300 rounded tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-slate-500">Header BG</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={
                    config.backgroundColor === 'transparent' ? '#ffffff' : config.backgroundColor
                  }
                  onChange={(e) =>
                    onUpdateCanvas((prev) => ({ ...prev, backgroundColor: e.target.value }))
                  }
                  className="w-7 h-7 p-0 border border-slate-300 rounded cursor-pointer"
                />
                <input
                  type="text"
                  value={config.backgroundColor}
                  onChange={(e) =>
                    onUpdateCanvas((prev) => ({ ...prev, backgroundColor: e.target.value }))
                  }
                  className="w-full px-1.5 py-1 border border-slate-300 rounded text-[11px] font-mono"
                />
              </div>
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={config.sticky}
              onChange={(e) =>
                onUpdateCanvas((prev) => ({ ...prev, sticky: e.target.checked }))
              }
            />
            <span>Sticky Header on Scroll</span>
          </label>
        </div>
      </div>
    </aside>
  );
};

// ==================== HEADER DESIGNER LAYERS PANE ====================
interface HeaderDesignerLayersPaneProps {
  config: VisualHeaderDesignConfig;
  viewport: HeaderDeviceViewport;
  selectedElementIds: string[];
  selectedRowId: string | null;
  selectedColumnId: string | null;
  onSelectElement: (id: string, multi?: boolean) => void;
  onSelectRow: (rowId: string, colId?: string) => void;
  onRenameElement: (id: string, name: string) => void;
  onToggleElementVisible: (id: string) => void;
  onToggleElementLock: (id: string) => void;
  onMoveElementZ: (id: string, dir: 'forward' | 'backward') => void;
  onDeleteElement: (id: string) => void;
  onAddRow: () => void;
  onAddColumn: (rowId: string) => void;
  onToggleRowVisible: (rowId: string) => void;
  onDeleteRow: (rowId: string) => void;
}

export const HeaderDesignerLayersPane: React.FC<HeaderDesignerLayersPaneProps> = ({
  config,
  viewport,
  selectedElementIds,
  selectedRowId,
  selectedColumnId,
  onSelectElement,
  onSelectRow,
  onRenameElement,
  onToggleElementVisible,
  onToggleElementLock,
  onMoveElementZ,
  onDeleteElement,
  onAddRow,
  onAddColumn,
  onToggleRowVisible,
  onDeleteRow
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const startRename = (el: HeaderDesignerElement) => {
    setEditingId(el.id);
    setEditingName(el.name);
  };

  const commitRename = () => {
    if (editingId && editingName.trim()) {
      onRenameElement(editingId, editingName.trim());
    }
    setEditingId(null);
  };

  const renderElementRow = (el: HeaderDesignerElement, depth = 0) => {
    const isSelected = selectedElementIds.includes(el.id);
    const isVisible = el.layout[viewport]?.visible !== false;
    const children = config.elements
      .filter((c) => c.parentId === el.id)
      .sort((a, b) => b.zIndex - a.zIndex);

    return (
      <div key={el.id} className="space-y-0.5">
        <div
          onClick={(e) => onSelectElement(el.id, e.shiftKey)}
          style={{ paddingLeft: `${8 + depth * 12}px` }}
          className={`group flex items-center justify-between gap-1 pr-1.5 py-1.5 rounded-lg text-[11px] cursor-pointer transition-colors ${
            isSelected
              ? 'bg-teal-50 text-teal-900 border border-teal-300 font-semibold'
              : 'hover:bg-slate-100 text-slate-700 border border-transparent'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" />
            {editingId === el.id ? (
              <input
                type="text"
                autoFocus
                value={editingName}
                onChange={(e) => setEditingName(e.target.value)}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename();
                  if (e.key === 'Escape') setEditingId(null);
                }}
                onClick={(e) => e.stopPropagation()}
                className="w-full px-1 py-0.5 text-[11px] bg-white border border-teal-400 rounded outline-none"
              />
            ) : (
              <span
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  startRename(el);
                }}
                className={`truncate ${!isVisible ? 'opacity-45 line-through' : ''}`}
                title={`${el.name} (z-index: ${el.zIndex})`}
              >
                {el.name}
              </span>
            )}
          </div>

          <div className="flex items-center gap-0.5 shrink-0 opacity-80 group-hover:opacity-100">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                startRename(el);
              }}
              title="Rename layer"
              className="p-0.5 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
            >
              <Edit2 className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMoveElementZ(el.id, 'forward');
              }}
              title="Bring forward"
              className="p-0.5 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
            >
              <ArrowUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMoveElementZ(el.id, 'backward');
              }}
              title="Send backward"
              className="p-0.5 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
            >
              <ArrowDown className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleElementVisible(el.id);
              }}
              title={isVisible ? `Hide on ${viewport}` : `Show on ${viewport}`}
              className="p-0.5 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
            >
              {isVisible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-amber-600" />}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleElementLock(el.id);
              }}
              title={el.locked ? 'Unlock element' : 'Lock element'}
              className="p-0.5 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
            >
              {el.locked ? <Lock className="w-3 h-3 text-amber-600" /> : <Unlock className="w-3 h-3" />}
            </button>
            {!el.locked && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteElement(el.id);
                }}
                title="Delete element"
                className="p-0.5 rounded hover:bg-rose-100 text-slate-400 hover:text-rose-600 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
        {children.map((child) => renderElementRow(child, depth + 1))}
      </div>
    );
  };

  return (
    <aside
      data-testid="header-designer-layers-pane"
      className="bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden"
    >
      <div className="px-3 py-2.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
          <Layers className="w-3.5 h-3.5 text-teal-700" />
          <span>Layers &amp; Sections</span>
        </div>
        <button
          type="button"
          onClick={onAddRow}
          data-testid="layers-add-row-btn"
          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold bg-teal-700 text-white hover:bg-teal-600 cursor-pointer"
          title="Add new Header Section / Row"
        >
          <Plus className="w-3 h-3" />
          <span>Row</span>
        </button>
      </div>

      <div className="p-2 space-y-2.5 overflow-y-auto max-h-[600px]">
        {config.rows.map((row) => {
          const isRowSelected = selectedRowId === row.id && selectedElementIds.length === 0;
          const isRowVisible = row.visible[viewport] !== false;
          return (
            <div
              key={row.id}
              className={`border rounded-lg overflow-hidden ${
                isRowSelected ? 'border-teal-400 bg-teal-50/20' : 'border-slate-200 bg-slate-50/40'
              }`}
            >
              <div
                onClick={() => onSelectRow(row.id, row.columns[0]?.id)}
                className="px-2 py-1.5 bg-slate-100/80 border-b border-slate-200 flex items-center justify-between gap-1 cursor-pointer"
              >
                <span className={`text-[11px] font-bold text-slate-800 truncate ${!isRowVisible ? 'opacity-50' : ''}`}>
                  {row.name}
                </span>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddColumn(row.id);
                    }}
                    title="Add column to this row"
                    className="p-1 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                  >
                    <Columns className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleRowVisible(row.id);
                    }}
                    title={isRowVisible ? `Hide row on ${viewport}` : `Show row on ${viewport}`}
                    className="p-1 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                  >
                    {isRowVisible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-amber-600" />}
                  </button>
                  {config.rows.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteRow(row.id);
                      }}
                      title="Delete header row"
                      className="p-1 rounded hover:bg-rose-100 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="p-1.5 space-y-1.5">
                {row.columns.map((col, colIdx) => {
                  const colElements = config.elements
                    .filter((el) => el.rowId === row.id && el.columnId === col.id && !el.parentId)
                    .sort((a, b) => b.zIndex - a.zIndex);
                  const isColSelected =
                    selectedRowId === row.id && selectedColumnId === col.id && selectedElementIds.length === 0;
                  return (
                    <div key={col.id} className="space-y-0.5">
                      {row.columns.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onSelectRow(row.id, col.id)}
                          className={`w-full px-2 py-1 rounded text-left text-[10px] font-bold uppercase tracking-wider flex items-center justify-between cursor-pointer ${
                            isColSelected
                              ? 'bg-teal-100 text-teal-900'
                              : 'text-slate-500 hover:bg-slate-100'
                          }`}
                        >
                          <span className="truncate">{col.name || `Column ${colIdx + 1}`}</span>
                          <span className="tabular-nums">{col.widthPercent}%</span>
                        </button>
                      )}
                      {colElements.length === 0 ? (
                        <div className="px-2 py-1 text-[10px] text-slate-400 italic">
                          Empty slot
                        </div>
                      ) : (
                        colElements.map((el) => renderElementRow(el, 0))
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
};
