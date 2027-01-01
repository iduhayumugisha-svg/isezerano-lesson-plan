import type { CSSProperties } from 'react';
import { sanitizeHexColor } from './authorAndViewUtils';
import { sanitizeSafeColumnUrl } from './appearanceUtils';
import type {
  HeaderCanvasBreakpointConfig,
  HeaderDesignerColumn,
  HeaderDesignerElement,
  HeaderDesignerRow,
  HeaderDeviceViewport,
  HeaderElementProps,
  HeaderElementResponsiveLayout,
  HeaderElementStyle,
  HeaderElementType,
  HeaderFormattedRun,
  MobileHeaderLayoutMode,
  VisualHeaderDesignConfig,
  WebsiteDesignSettings
} from '../types/platform';

export type HeaderResizeHandle = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';
export type HeaderAlignDirection = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';
export type HeaderZAction = 'forward' | 'backward' | 'front' | 'back';

export const HEADER_DEVICE_VIEWPORTS: Array<{
  id: HeaderDeviceViewport;
  label: string;
  previewWidthPx: number;
  breakpointHint: string;
}> = [
  { id: 'desktop', label: 'Desktop', previewWidthPx: 1180, breakpointHint: '>= 1024px' },
  { id: 'tablet', label: 'Tablet', previewWidthPx: 768, breakpointHint: '640px – 1023px' },
  { id: 'mobile', label: 'Mobile', previewWidthPx: 390, breakpointHint: '< 640px' }
];

export const MAX_HEADER_ROWS = 6;
export const MAX_COLUMNS_PER_HEADER_ROW = 6;
export const MIN_HEADER_COL_WIDTH_PERCENT = 10;
export const MAX_HEADER_ELEMENTS = 60;

export const HEADER_ICON_OPTIONS = [
  'Newspaper',
  'Globe',
  'Bell',
  'Search',
  'Menu',
  'Mail',
  'Phone',
  'Calendar',
  'MapPin',
  'Shield',
  'Star',
  'Sparkles',
  'Radio',
  'Bookmark',
  'ExternalLink',
  'User'
] as const;

export interface HeaderLibraryItemMeta {
  type: HeaderElementType;
  label: string;
  category: 'Core' | 'Content' | 'Navigation' | 'Layout' | 'Monetization';
  description: string;
}

export const HEADER_ELEMENT_LIBRARY: HeaderLibraryItemMeta[] = [
  { type: 'text', label: 'Text', category: 'Content', description: 'Editable label, ticker, or announcement text' },
  { type: 'heading', label: 'Heading', category: 'Content', description: 'Bold masthead or section title' },
  { type: 'button', label: 'Button', category: 'Content', description: 'Call-to-action button linking to page or URL' },
  { type: 'image', label: 'Image', category: 'Content', description: 'Upload or pick custom photo, badge, or banner graphic' },
  { type: 'video', label: 'Video', category: 'Content', description: 'Autoplay muted looping MP4/WebM clip or embed video' },
  { type: 'logo', label: 'Logo', category: 'Core', description: 'Synced website logo with custom size & fit' },
  { type: 'site_title', label: 'Website Name / Logo', category: 'Core', description: 'Editable site title, optional inline logo, subtitle & description' },
  { type: 'icon', label: 'Icon', category: 'Content', description: 'Crisp vector icon badge with custom color' },
  { type: 'nav_link', label: 'Navigation Link', category: 'Navigation', description: 'Single clickable internal or external link' },
  { type: 'lesson_prep', label: 'Lesson Preparation', category: 'Navigation', description: 'Plain text link opening the Lesson Preparation workspace' },
  { type: 'nursery_report_card', label: 'Nursery Report Card', category: 'Navigation', description: 'Movable, resizable entry element opening the Nursery Report Card workspace (/nursery)' },
  { type: 'import_students', label: 'Import Students', category: 'Navigation', description: 'Movable, resizable Bulk Student Upload (Excel/CSV) button shown on the Report Card page for Teachers & Admin' },
  { type: 'menu', label: 'Menu', category: 'Navigation', description: 'Multi-link horizontal navigation bar' },
  { type: 'category_nav', label: 'Categories Bar', category: 'Navigation', description: 'Live Firestore news categories strip' },
  { type: 'search', label: 'Search Box', category: 'Navigation', description: 'Live news & article search input' },
  { type: 'hamburger_menu', label: 'Hamburger Menu', category: 'Core', description: 'Mobile & drawer menu with language + Admin' },
  { type: 'language_selector', label: 'Language Selector', category: 'Core', description: 'Interactive EN / RW / FR switcher' },
  { type: 'notification_bell', label: 'Notification Bell', category: 'Core', description: 'Live breaking news push alert bell' },
  { type: 'container', label: 'Container', category: 'Layout', description: 'Nested group box that holds child elements' },
  { type: 'spacer', label: 'Spacer', category: 'Layout', description: 'Flexible spacing block for visual breathing room' },
  { type: 'divider', label: 'Divider', category: 'Layout', description: 'Horizontal or vertical separator line' },
  { type: 'background', label: 'Background Layer', category: 'Layout', description: 'Decorative banner strip or tint behind items' },
  { type: 'ad_placeholder', label: 'Ad Placeholder', category: 'Monetization', description: 'Website-owned sponsor banner slot (script-safe)' }
];

const VALID_ELEMENT_TYPES = new Set<HeaderElementType>(
  HEADER_ELEMENT_LIBRARY.map((item) => item.type)
);

const VALID_WEIGHTS: Array<HeaderElementStyle['fontWeight']> = ['400', '500', '600', '700', '800'];
const VALID_ALIGNS: Array<HeaderElementStyle['textAlign']> = ['left', 'center', 'right'];

let headerIdCounter = 0;

export const createUniqueHeaderId = (prefix = 'hdr'): string => {
  headerIdCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${headerIdCounter}_${Math.random().toString(36).slice(2, 6)}`;
};

const roundTwo = (num: number): number => Math.round(num * 100) / 100;
const roundOne = (num: number): number => Math.round(num * 10) / 10;

export const clampNumber = (val: unknown, min: number, max: number, fallback: number): number => {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
};

export const sanitizeColorOrTransparent = (
  val: unknown,
  fallback: string
): string => {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (trimmed.toLowerCase() === 'transparent') return 'transparent';
  return sanitizeHexColor(trimmed, fallback);
};

export const createDefaultElementStyle = (
  overrides: Partial<HeaderElementStyle> = {}
): HeaderElementStyle => ({
  backgroundColor: overrides.backgroundColor ?? 'transparent',
  textColor: overrides.textColor ?? '#0f172a',
  fontSizePx: clampNumber(overrides.fontSizePx, 10, 48, 14),
  fontWeight: overrides.fontWeight && VALID_WEIGHTS.includes(overrides.fontWeight) ? overrides.fontWeight : '600',
  ...(typeof overrides.fontFamily === 'string' && overrides.fontFamily.trim()
    ? { fontFamily: overrides.fontFamily.trim().slice(0, 120) }
    : {}),
  ...(overrides.lineHeight !== undefined ? { lineHeight: clampNumber(overrides.lineHeight, 1.0, 2.2, 1.25) } : {}),
  textAlign: overrides.textAlign && VALID_ALIGNS.includes(overrides.textAlign) ? overrides.textAlign : 'left',
  borderWidthPx: clampNumber(overrides.borderWidthPx, 0, 12, 0),
  borderColor: overrides.borderColor ?? '#e2e8f0',
  borderRadiusPx: clampNumber(overrides.borderRadiusPx, 0, 64, 8),
  paddingPx: clampNumber(overrides.paddingPx, 0, 40, 4),
  marginPx: clampNumber(overrides.marginPx, 0, 32, 0),
  opacity: clampNumber(overrides.opacity, 0.05, 1, 1),
  ...(overrides.rotationDeg !== undefined ? { rotationDeg: Math.round(clampNumber(overrides.rotationDeg, -180, 180, 0)) } : {}),
  shadow: overrides.shadow === 'sm' || overrides.shadow === 'md' ? overrides.shadow : 'none'
});

export const clampElementResponsiveLayout = (
  raw: Partial<HeaderElementResponsiveLayout> | undefined,
  minWidthPercent = 4,
  maxWidthPercent = 100,
  minHeightPx = 16,
  maxHeightPx = 320,
  fallback?: HeaderElementResponsiveLayout
): HeaderElementResponsiveLayout => {
  const base = fallback || {
    xPercent: 0,
    yPercent: 10,
    widthPercent: 20,
    heightPx: 40,
    visible: true
  };
  const safeMinW = clampNumber(minWidthPercent, 2, 100, 4);
  const safeMaxW = Math.max(safeMinW, clampNumber(maxWidthPercent, safeMinW, 100, 100));
  const safeMinH = clampNumber(minHeightPx, 4, 400, 16);
  const safeMaxH = Math.max(safeMinH, clampNumber(maxHeightPx, safeMinH, 480, 320));

  const widthPercent = roundOne(clampNumber(raw?.widthPercent, safeMinW, safeMaxW, base.widthPercent));
  const maxX = Math.max(0, roundOne(100 - widthPercent));
  const xPercent = roundOne(clampNumber(raw?.xPercent, 0, maxX, Math.min(maxX, base.xPercent)));
  const yPercent = roundOne(clampNumber(raw?.yPercent, 0, 94, base.yPercent));
  const heightPx = Math.round(clampNumber(raw?.heightPx, safeMinH, safeMaxH, base.heightPx));

  const fontSizeVal =
    raw?.fontSizePx !== undefined
      ? Math.round(clampNumber(raw.fontSizePx, 10, 48, 14))
      : base.fontSizePx;
  const textAlignVal =
    raw?.textAlign && VALID_ALIGNS.includes(raw.textAlign)
      ? raw.textAlign
      : base.textAlign;
  const paddingVal =
    raw?.paddingPx !== undefined
      ? Math.round(clampNumber(raw.paddingPx, 0, 40, 4))
      : base.paddingPx;

  return {
    xPercent,
    yPercent,
    widthPercent,
    heightPx,
    visible: typeof raw?.visible === 'boolean' ? raw.visible : base.visible,
    ...(fontSizeVal !== undefined ? { fontSizePx: fontSizeVal } : {}),
    ...(textAlignVal !== undefined ? { textAlign: textAlignVal } : {}),
    ...(paddingVal !== undefined ? { paddingPx: paddingVal } : {})
  };
};

export const createDefaultHeaderDesignerConfig = (
  designSettings?: Partial<WebsiteDesignSettings> | null
): VisualHeaderDesignConfig => {
  const headerBg = sanitizeColorOrTransparent(designSettings?.colors?.headerBg, '#ffffff');
  const headerBorder = sanitizeColorOrTransparent(
    designSettings?.colors?.headerBorder || designSettings?.colors?.borderColor,
    '#e2e8f0'
  );
  const headerText = sanitizeHexColor(designSettings?.colors?.headerText, '#0f172a');
  const primaryColor = sanitizeHexColor(designSettings?.colors?.primaryColor, '#0f766e');
  const cardBg = sanitizeHexColor(designSettings?.colors?.cardBg, '#ffffff');

  const row1Id = 'hdr_row_masthead';
  const row1Col1Id = 'hdr_col_masthead_main';
  const row2Id = 'hdr_row_categories';
  const row2Col1Id = 'hdr_col_categories_main';

  const elements: HeaderDesignerElement[] = [
    {
      id: 'hdr_el_hamburger',
      name: 'Menu Button (☰)',
      type: 'hamburger_menu',
      rowId: row1Id,
      columnId: row1Col1Id,
      locked: false,
      zIndex: 20,
      lockAspectRatio: false,
      minWidthPercent: 2,
      maxWidthPercent: 50,
      minHeightPx: 24,
      maxHeightPx: 120,
      layout: {
        desktop: { xPercent: 0, yPercent: 22, widthPercent: 4.5, heightPx: 42, visible: true },
        tablet: { xPercent: 0, yPercent: 22, widthPercent: 6.5, heightPx: 42, visible: true },
        mobile: { xPercent: 0, yPercent: 18, widthPercent: 10.5, heightPx: 44, visible: true }
      },
      style: createDefaultElementStyle({
        backgroundColor: cardBg,
        textColor: headerText,
        borderWidthPx: 1,
        borderColor: '#e2e8f0',
        borderRadiusPx: 10,
        paddingPx: 4
      }),
      props: {
        text: 'Menu'
      }
    },
    {
      id: 'hdr_el_logo',
      name: 'Website Logo',
      type: 'logo',
      rowId: row1Id,
      columnId: row1Col1Id,
      locked: false,
      zIndex: 12,
      lockAspectRatio: true,
      minWidthPercent: 3,
      maxWidthPercent: 35,
      minHeightPx: 28,
      maxHeightPx: 96,
      layout: {
        desktop: { xPercent: 5.5, yPercent: 18, widthPercent: 4.8, heightPx: 48, visible: true },
        tablet: { xPercent: 8, yPercent: 18, widthPercent: 7, heightPx: 44, visible: true },
        mobile: { xPercent: 11.5, yPercent: 18, widthPercent: 10, heightPx: 38, visible: true }
      },
      style: createDefaultElementStyle({
        backgroundColor: '#ffffff',
        borderWidthPx: 1,
        borderColor: '#e2e8f0',
        borderRadiusPx: 12,
        paddingPx: 2
      }),
      props: {
        imageFit: designSettings?.logo?.displayFit === 'contain' ? 'contain' : 'cover',
        imageAlt: designSettings?.logo?.altText || 'ISEZERANO ONLINE Logo'
      }
    },
    {
      id: 'hdr_el_site_title',
      name: 'Website Name / Logo',
      type: 'site_title',
      rowId: row1Id,
      columnId: row1Col1Id,
      locked: false,
      zIndex: 15,
      lockAspectRatio: false,
      minWidthPercent: 8,
      maxWidthPercent: 100,
      minHeightPx: 24,
      maxHeightPx: 160,
      layout: {
        desktop: { xPercent: 11.8, yPercent: 10, widthPercent: 34, heightPx: 60, visible: true },
        tablet: { xPercent: 16.5, yPercent: 10, widthPercent: 42, heightPx: 58, visible: true },
        mobile: { xPercent: 22.5, yPercent: 10, widthPercent: 39, heightPx: 52, visible: true, fontSizePx: 14, textAlign: 'left', paddingPx: 1 }
      },
      style: createDefaultElementStyle({
        backgroundColor: 'transparent',
        textColor: designSettings?.typography?.websiteNameColor || headerText,
        fontSizePx: clampNumber(designSettings?.typography?.websiteNameSize, 14, 48, 26),
        fontWeight: '800',
        paddingPx: 2
      }),
      props: {
        showSubtitle: true,
        showDescription: true,
        showLogo: true,
        allowWrap: true
      }
    },
    {
      id: 'hdr_el_lesson_prep',
      name: 'Lesson Preparation',
      type: 'lesson_prep',
      rowId: row1Id,
      columnId: row1Col1Id,
      locked: false,
      zIndex: 18,
      lockAspectRatio: false,
      minWidthPercent: 6,
      maxWidthPercent: 60,
      minHeightPx: 20,
      maxHeightPx: 80,
      layout: {
        desktop: { xPercent: 47.5, yPercent: 24, widthPercent: 18, heightPx: 36, visible: true, fontSizePx: 14, textAlign: 'left', paddingPx: 2 },
        tablet: { xPercent: 59.5, yPercent: 24, widthPercent: 28, heightPx: 36, visible: true, fontSizePx: 13, textAlign: 'left', paddingPx: 2 },
        mobile: { xPercent: 62.5, yPercent: 18, widthPercent: 25, heightPx: 40, visible: true, fontSizePx: 11, textAlign: 'left', paddingPx: 1 }
      },
      style: createDefaultElementStyle({
        backgroundColor: 'transparent',
        textColor: headerText,
        fontSizePx: 14,
        fontWeight: '600',
        textAlign: 'left',
        borderWidthPx: 0,
        borderRadiusPx: 0,
        paddingPx: 2
      }),
      props: {
        text: 'Lesson Preparation',
        href: 'create',
        allowWrap: true
      }
    },
    {
      id: 'hdr_el_notification_bell',
      name: 'Notification Bell',
      type: 'notification_bell',
      rowId: row1Id,
      columnId: row1Col1Id,
      locked: false,
      zIndex: 22,
      lockAspectRatio: false,
      minWidthPercent: 2,
      maxWidthPercent: 50,
      minHeightPx: 24,
      maxHeightPx: 120,
      layout: {
        desktop: { xPercent: 92, yPercent: 22, widthPercent: 8, heightPx: 42, visible: true, textAlign: 'right' },
        tablet: { xPercent: 89, yPercent: 22, widthPercent: 11, heightPx: 42, visible: true, textAlign: 'right' },
        mobile: { xPercent: 88.5, yPercent: 18, widthPercent: 11, heightPx: 44, visible: true, textAlign: 'right' }
      },
      style: createDefaultElementStyle({
        backgroundColor: 'transparent',
        textColor: headerText,
        borderWidthPx: 1,
        borderColor: '#e2e8f0',
        borderRadiusPx: 10,
        textAlign: 'right',
        paddingPx: 0
      }),
      props: {}
    },
    {
      id: 'hdr_el_category_nav',
      name: 'News Categories Bar',
      type: 'category_nav',
      rowId: row2Id,
      columnId: row2Col1Id,
      locked: false,
      zIndex: 10,
      lockAspectRatio: false,
      minWidthPercent: 25,
      maxWidthPercent: 100,
      minHeightPx: 36,
      maxHeightPx: 88,
      layout: {
        desktop: { xPercent: 0, yPercent: 8, widthPercent: 100, heightPx: 40, visible: true },
        tablet: { xPercent: 0, yPercent: 8, widthPercent: 100, heightPx: 40, visible: true },
        mobile: { xPercent: 0, yPercent: 8, widthPercent: 100, heightPx: 40, visible: true }
      },
      style: createDefaultElementStyle({
        backgroundColor: 'transparent',
        textColor: '#334155',
        fontSizePx: clampNumber(designSettings?.categoryNav?.fontSize, 11, 22, 14),
        fontWeight: '600',
        paddingPx: 2
      }),
      props: {
        href: 'home'
      }
    }
  ];

  const rows: HeaderDesignerRow[] = [
    {
      id: row1Id,
      name: 'Main Masthead Row',
      enabled: true,
      backgroundColor: 'transparent',
      borderBottomColor: headerBorder === 'transparent' ? '#e2e8f0' : headerBorder,
      borderBottomWidthPx: 1,
      columnGapPx: 12,
      stackOnMobile: false,
      paddingX: { desktop: 0, tablet: 0, mobile: 0 },
      paddingY: { desktop: 0, tablet: 0, mobile: 0 },
      heightPx: { desktop: 78, tablet: 76, mobile: 68 },
      visible: { desktop: true, tablet: true, mobile: true },
      columns: [
        {
          id: row1Col1Id,
          name: 'Masthead Canvas',
          widthPercent: 100,
          minHeightPx: 68,
          backgroundColor: 'transparent',
          paddingPx: 0,
          borderRadiusPx: 0
        }
      ]
    },
    {
      id: row2Id,
      name: 'Category Navigation Row',
      enabled: true,
      backgroundColor: 'transparent',
      borderBottomColor: 'transparent',
      borderBottomWidthPx: 0,
      columnGapPx: 12,
      stackOnMobile: false,
      paddingX: { desktop: 0, tablet: 0, mobile: 0 },
      paddingY: { desktop: 4, tablet: 4, mobile: 4 },
      heightPx: { desktop: 48, tablet: 48, mobile: 48 },
      visible: { desktop: true, tablet: true, mobile: true },
      columns: [
        {
          id: row2Col1Id,
          name: 'Category Strip',
          widthPercent: 100,
          minHeightPx: 44,
          backgroundColor: 'transparent',
          paddingPx: 0,
          borderRadiusPx: 0
        }
      ]
    }
  ];

  return {
    enabled: false,
    sticky: true,
    snapToGrid: true,
    gridStepPercent: 1,
    backgroundColor: headerBg,
    borderBottomColor: headerBorder,
    borderBottomWidthPx: 1,
    mobileLayoutMode: 'one-row',
    mobilePreviewWidthPx: 390,
    canvas: {
      desktop: { widthMode: 'boxed', maxWidthValue: 1280, maxWidthUnit: 'px', paddingX: 32, paddingY: 0 },
      tablet: { widthMode: 'boxed', maxWidthValue: 1024, maxWidthUnit: 'px', paddingX: 24, paddingY: 0 },
      mobile: { widthMode: 'full', maxWidthValue: 100, maxWidthUnit: '%', paddingX: 10, paddingY: 0 }
    },
    rows,
    elements,
    mastheadElementsInitialized: true,
    lessonPrepElementInitialized: true,
    updatedAt: new Date().toISOString(),
    updatedBy: primaryColor ? 'system' : 'system'
  };
};

export const createHeaderElementFromType = (
  type: HeaderElementType,
  rowId: string,
  columnId: string,
  parentId?: string,
  zIndex = 20
): HeaderDesignerElement => {
  const id = createUniqueHeaderId('el');
  const meta = HEADER_ELEMENT_LIBRARY.find((m) => m.type === type);

  let widthD = 18;
  let widthT = 24;
  let widthM = 46;
  let heightPx = 38;
  let minWidthPercent = 4;
  let maxWidthPercent = 100;
  let minHeightPx = 16;
  let maxHeightPx = 300;
  let lockAspectRatio = false;
  let style = createDefaultElementStyle();
  let props: HeaderElementProps = {};
  let finalZ = zIndex;

  switch (type) {
    case 'text':
      props = { text: 'Breaking News Desk' };
      style = createDefaultElementStyle({ fontSizePx: 13, fontWeight: '500', textColor: '#334155', paddingPx: 6 });
      widthD = 20;
      widthT = 26;
      widthM = 52;
      heightPx = 32;
      break;
    case 'heading':
      props = { text: 'ISEZERANO HEADLINE' };
      style = createDefaultElementStyle({ fontSizePx: 20, fontWeight: '800', textColor: '#0f172a', paddingPx: 6 });
      widthD = 26;
      widthT = 34;
      widthM = 64;
      heightPx = 40;
      break;
    case 'button':
      props = { text: 'Subscribe', href: 'contact', buttonVariant: 'primary' };
      style = createDefaultElementStyle({
        backgroundColor: '#0f766e',
        textColor: '#ffffff',
        fontSizePx: 13,
        fontWeight: '700',
        textAlign: 'center',
        borderRadiusPx: 8,
        paddingPx: 8
      });
      widthD = 12;
      widthT = 18;
      widthM = 34;
      heightPx = 36;
      break;
    case 'image':
      props = {
        imageUrl: '',
        imageAlt: 'Header graphic',
        imageFit: 'cover'
      };
      style = createDefaultElementStyle({
        backgroundColor: '#f1f5f9',
        borderWidthPx: 1,
        borderColor: '#cbd5e1',
        borderRadiusPx: 10,
        paddingPx: 0
      });
      lockAspectRatio = true;
      widthD = 10;
      widthT = 14;
      widthM = 28;
      heightPx = 48;
      break;
    case 'video':
      props = {
        videoUrl: '',
        videoEmbedUrl: '',
        videoSourceType: 'direct',
        videoMimeType: 'video/mp4',
        posterUrl: '',
        autoplay: true,
        muted: true,
        loop: true,
        playsInline: true,
        showControls: false,
        showSoundToggle: false,
        videoFit: 'cover',
        objectPosition: 'center',
        pauseWhenOffscreen: true,
        preloadMode: 'metadata',
        imageAlt: 'Header Video Clip'
      };
      style = createDefaultElementStyle({
        backgroundColor: '#0f172a',
        textColor: '#ffffff',
        borderWidthPx: 1,
        borderColor: '#334155',
        borderRadiusPx: 10,
        paddingPx: 0
      });
      minWidthPercent = 6;
      minHeightPx = 28;
      maxHeightPx = 320;
      widthD = 18;
      widthT = 26;
      widthM = 48;
      heightPx = 56;
      break;
    case 'logo':
      props = { imageAlt: 'Website Logo', imageFit: 'cover' };
      style = createDefaultElementStyle({
        backgroundColor: '#ffffff',
        borderWidthPx: 1,
        borderColor: '#e2e8f0',
        borderRadiusPx: 12,
        paddingPx: 2
      });
      lockAspectRatio = true;
      widthD = 5;
      widthT = 8;
      widthM = 14;
      heightPx = 48;
      break;
    case 'site_title':
      props = { showSubtitle: true, showDescription: false, showLogo: true, allowWrap: true };
      style = createDefaultElementStyle({
        textColor: '#0f172a',
        fontSizePx: 24,
        fontWeight: '800',
        textAlign: 'center',
        paddingPx: 2
      });
      minWidthPercent = 8;
      maxWidthPercent = 100;
      minHeightPx = 24;
      maxHeightPx = 160;
      widthD = 42;
      widthT = 54;
      widthM = 68;
      heightPx = 54;
      break;
    case 'icon':
      props = { iconName: 'Newspaper', href: 'home' };
      style = createDefaultElementStyle({
        backgroundColor: '#f0fdfa',
        textColor: '#0f766e',
        borderWidthPx: 1,
        borderColor: '#99f6e4',
        borderRadiusPx: 10,
        paddingPx: 6,
        textAlign: 'center'
      });
      lockAspectRatio = true;
      widthD = 4;
      widthT = 6;
      widthM = 12;
      heightPx = 38;
      break;
    case 'nav_link':
      props = { text: 'Latest News', href: 'blog' };
      style = createDefaultElementStyle({
        textColor: '#0f172a',
        fontSizePx: 14,
        fontWeight: '600',
        textAlign: 'center',
        paddingPx: 6
      });
      widthD = 12;
      widthT = 18;
      widthM = 34;
      heightPx = 34;
      break;
    case 'lesson_prep':
      props = { text: 'Lesson Preparation', href: 'create', allowWrap: true };
      style = createDefaultElementStyle({
        backgroundColor: 'transparent',
        textColor: '#0f172a',
        fontSizePx: 14,
        fontWeight: '600',
        textAlign: 'left',
        borderWidthPx: 0,
        borderRadiusPx: 0,
        paddingPx: 2
      });
      minWidthPercent = 6;
      maxWidthPercent = 60;
      minHeightPx = 20;
      maxHeightPx = 80;
      widthD = 18;
      widthT = 28;
      widthM = 25;
      heightPx = 36;
      break;
    case 'nursery_report_card':
      props = { text: 'Nursery Report Card', href: 'nursery', allowWrap: true };
      style = createDefaultElementStyle({
        backgroundColor: '#0f766e',
        textColor: '#ffffff',
        fontSizePx: 13,
        fontWeight: '700',
        textAlign: 'center',
        borderWidthPx: 0,
        borderRadiusPx: 8,
        paddingPx: 8
      });
      minWidthPercent = 8;
      maxWidthPercent = 100;
      minHeightPx = 24;
      maxHeightPx = 160;
      widthD = 18;
      widthT = 28;
      widthM = 48;
      heightPx = 38;
      break;
    case 'import_students':
      props = { text: 'Import Students / Upload Student List', href: 'nursery', allowWrap: true };
      style = createDefaultElementStyle({
        backgroundColor: '#0f172a',
        textColor: '#ffffff',
        fontSizePx: 12,
        fontWeight: '700',
        textAlign: 'center',
        borderWidthPx: 0,
        borderRadiusPx: 8,
        paddingPx: 8
      });
      minWidthPercent = 8;
      maxWidthPercent = 100;
      minHeightPx = 24;
      maxHeightPx = 160;
      widthD = 22;
      widthT = 32;
      widthM = 58;
      heightPx = 38;
      break;
    case 'menu':
      props = {
        menuLinks: [
          { id: createUniqueHeaderId('lnk'), label: 'Home', href: 'home' },
          { id: createUniqueHeaderId('lnk'), label: 'News', href: 'blog' },
          { id: createUniqueHeaderId('lnk'), label: 'About', href: 'about' },
          { id: createUniqueHeaderId('lnk'), label: 'Contact', href: 'contact' }
        ]
      };
      style = createDefaultElementStyle({
        textColor: '#0f172a',
        fontSizePx: 13,
        fontWeight: '600',
        paddingPx: 4
      });
      widthD = 34;
      widthT = 45;
      widthM = 90;
      heightPx = 36;
      break;
    case 'category_nav':
      props = { href: 'home' };
      style = createDefaultElementStyle({ fontSizePx: 14, fontWeight: '600', textColor: '#334155', paddingPx: 2 });
      widthD = 96;
      widthT = 98;
      widthM = 100;
      heightPx = 40;
      break;
    case 'search':
      props = { placeholderText: 'Search news...' };
      style = createDefaultElementStyle({
        backgroundColor: '#f8fafc',
        textColor: '#0f172a',
        borderWidthPx: 1,
        borderColor: '#cbd5e1',
        borderRadiusPx: 10,
        fontSizePx: 13,
        paddingPx: 6
      });
      widthD = 22;
      widthT = 28;
      widthM = 60;
      heightPx = 38;
      break;
    case 'hamburger_menu':
      props = { text: 'Menu' };
      style = createDefaultElementStyle({
        backgroundColor: '#ffffff',
        textColor: '#0f172a',
        borderWidthPx: 1,
        borderColor: '#e2e8f0',
        borderRadiusPx: 10,
        paddingPx: 4
      });
      minWidthPercent = 2;
      maxWidthPercent = 50;
      minHeightPx = 24;
      maxHeightPx = 120;
      widthD = 4.5;
      widthT = 7;
      widthM = 12.5;
      heightPx = 42;
      break;
    case 'language_selector':
      props = { showLanguageFlags: true };
      style = createDefaultElementStyle({
        backgroundColor: '#ffffff',
        textColor: '#0f172a',
        borderWidthPx: 1,
        borderColor: '#cbd5e1',
        borderRadiusPx: 8,
        fontSizePx: 12,
        fontWeight: '700',
        paddingPx: 4
      });
      widthD = 12;
      widthT = 18;
      widthM = 32;
      heightPx = 36;
      break;
    case 'notification_bell':
      style = createDefaultElementStyle({
        backgroundColor: 'transparent',
        textColor: '#0f172a',
        borderWidthPx: 1,
        borderColor: '#e2e8f0',
        borderRadiusPx: 10,
        textAlign: 'right',
        paddingPx: 0
      });
      minWidthPercent = 2;
      maxWidthPercent = 50;
      minHeightPx = 24;
      maxHeightPx = 120;
      widthD = 4.5;
      widthT = 7;
      widthM = 12.5;
      heightPx = 42;
      break;
    case 'container':
      props = { text: 'Container Group' };
      style = createDefaultElementStyle({
        backgroundColor: '#f8fafc',
        borderWidthPx: 1,
        borderColor: '#cbd5e1',
        borderRadiusPx: 12,
        paddingPx: 8
      });
      widthD = 32;
      widthT = 44;
      widthM = 92;
      heightPx = 64;
      minHeightPx = 36;
      maxHeightPx = 320;
      finalZ = Math.max(2, Math.min(zIndex, 8));
      break;
    case 'spacer':
      style = createDefaultElementStyle({ backgroundColor: 'transparent', paddingPx: 0 });
      widthD = 8;
      widthT = 10;
      widthM = 16;
      heightPx = 28;
      minHeightPx = 8;
      break;
    case 'divider':
      props = { dividerOrientation: 'vertical' };
      style = createDefaultElementStyle({
        backgroundColor: '#cbd5e1',
        borderRadiusPx: 2,
        paddingPx: 0
      });
      widthD = 2;
      widthT = 2;
      widthM = 2;
      minWidthPercent = 1;
      heightPx = 36;
      minHeightPx = 2;
      break;
    case 'background':
      props = { text: 'Background Accent' };
      style = createDefaultElementStyle({
        backgroundColor: '#f0fdfa',
        borderWidthPx: 1,
        borderColor: '#ccfbf1',
        borderRadiusPx: 12,
        opacity: 0.9,
        paddingPx: 0
      });
      widthD = 100;
      widthT = 100;
      widthM = 100;
      heightPx = 68;
      finalZ = 1;
      break;
    case 'ad_placeholder':
      props = {
        adLabel: 'Sponsor Banner',
        text: '728 x 90 Partner Banner',
        href: 'contact',
        imageUrl: '',
        imageAlt: 'Partner Sponsor Banner'
      };
      style = createDefaultElementStyle({
        backgroundColor: '#f8fafc',
        textColor: '#475569',
        borderWidthPx: 1,
        borderColor: '#cbd5e1',
        borderRadiusPx: 10,
        fontSizePx: 12,
        fontWeight: '600',
        textAlign: 'center',
        paddingPx: 6
      });
      widthD = 36;
      widthT = 48;
      widthM = 92;
      heightPx = 56;
      break;
  }

  return {
    id,
    name: meta?.label || 'Header Element',
    type,
    rowId,
    columnId,
    ...(parentId ? { parentId } : {}),
    locked: false,
    zIndex: finalZ,
    lockAspectRatio,
    minWidthPercent,
    maxWidthPercent,
    minHeightPx,
    maxHeightPx,
    layout: {
      desktop: clampElementResponsiveLayout(
        { xPercent: type === 'background' || type === 'category_nav' ? 0 : 12, yPercent: type === 'background' ? 0 : 16, widthPercent: widthD, heightPx, visible: true },
        minWidthPercent,
        maxWidthPercent,
        minHeightPx,
        maxHeightPx
      ),
      tablet: clampElementResponsiveLayout(
        { xPercent: type === 'background' || type === 'category_nav' ? 0 : 10, yPercent: type === 'background' ? 0 : 16, widthPercent: widthT, heightPx, visible: true },
        minWidthPercent,
        maxWidthPercent,
        minHeightPx,
        maxHeightPx
      ),
      mobile: clampElementResponsiveLayout(
        { xPercent: type === 'background' || type === 'category_nav' ? 0 : 4, yPercent: type === 'background' ? 0 : 16, widthPercent: widthM, heightPx, visible: true },
        minWidthPercent,
        maxWidthPercent,
        minHeightPx,
        maxHeightPx
      )
    },
    style,
    props
  };
};

// ==================== ELEMENT POSITIONING, RESIZING & ALIGNMENT ====================

export const moveHeaderElementByDelta = (
  element: HeaderDesignerElement,
  viewport: HeaderDeviceViewport,
  deltaXPercent: number,
  deltaYPercent: number,
  snapStepPercent = 0
): HeaderDesignerElement => {
  if (element.locked) return element;
  const current = element.layout[viewport];
  let nextX = current.xPercent + deltaXPercent;
  let nextY = current.yPercent + deltaYPercent;

  if (snapStepPercent > 0) {
    nextX = Math.round(nextX / snapStepPercent) * snapStepPercent;
    nextY = Math.round(nextY / snapStepPercent) * snapStepPercent;
  }

  const nextLayout = clampElementResponsiveLayout(
    {
      ...current,
      xPercent: nextX,
      yPercent: nextY
    },
    element.minWidthPercent,
    element.maxWidthPercent,
    element.minHeightPx,
    element.maxHeightPx,
    current
  );

  return {
    ...element,
    layout: {
      ...element.layout,
      [viewport]: nextLayout
    }
  };
};

export const resizeHeaderElementByHandle = (
  element: HeaderDesignerElement,
  viewport: HeaderDeviceViewport,
  handle: HeaderResizeHandle,
  deltaXPercent: number,
  deltaYPx: number,
  containerWidthPx: number,
  containerHeightPx: number
): HeaderDesignerElement => {
  if (element.locked) return element;
  const current = element.layout[viewport];
  const safeContainerW = Math.max(200, containerWidthPx);
  const safeContainerH = Math.max(40, containerHeightPx);

  let x = current.xPercent;
  let yPx = (current.yPercent / 100) * safeContainerH;
  let w = current.widthPercent;
  let h = current.heightPx;

  const minW = Math.max(1, element.minWidthPercent);
  const maxW = Math.min(100, element.maxWidthPercent);
  const minH = Math.max(4, element.minHeightPx);
  const maxH = Math.max(minH, element.maxHeightPx);

  const rightEdge = x + w;
  const bottomEdgePx = yPx + h;

  // Horizontal delta
  if (handle.includes('e')) {
    const allowedMax = Math.min(maxW, 100 - x);
    w = clampNumber(w + deltaXPercent, minW, allowedMax, w);
  }
  if (handle.includes('w')) {
    const newX = clampNumber(x + deltaXPercent, 0, rightEdge - minW, x);
    const candidateW = rightEdge - newX;
    if (candidateW <= maxW && candidateW >= minW) {
      x = newX;
      w = candidateW;
    } else if (candidateW > maxW) {
      w = maxW;
      x = rightEdge - maxW;
    }
  }

  // Vertical delta
  if (handle.includes('s')) {
    h = clampNumber(h + deltaYPx, minH, maxH, h);
  }
  if (handle.includes('n')) {
    const newYPx = clampNumber(yPx + deltaYPx, 0, bottomEdgePx - minH, yPx);
    const candidateH = bottomEdgePx - newYPx;
    if (candidateH <= maxH && candidateH >= minH) {
      yPx = newYPx;
      h = candidateH;
    } else if (candidateH > maxH) {
      h = maxH;
      yPx = Math.max(0, bottomEdgePx - maxH);
    }
  }

  // Optional Aspect Ratio Lock
  if (element.lockAspectRatio) {
    const initialWidthPx = Math.max(8, (current.widthPercent / 100) * safeContainerW);
    const aspectRatio = Math.max(0.15, current.heightPx / initialWidthPx);

    if (handle === 'n' || handle === 's') {
      const targetWPx = h / aspectRatio;
      const targetWPercent = clampNumber((targetWPx / safeContainerW) * 100, minW, Math.min(maxW, 100 - x), w);
      w = targetWPercent;
      h = clampNumber(((w / 100) * safeContainerW) * aspectRatio, minH, maxH, h);
    } else {
      const targetWPx = (w / 100) * safeContainerW;
      const targetH = clampNumber(targetWPx * aspectRatio, minH, maxH, h);
      h = targetH;
      if (handle.includes('n')) {
        yPx = Math.max(0, bottomEdgePx - h);
      }
    }
  }

  const nextYPercent = roundOne(clampNumber((yPx / safeContainerH) * 100, 0, 94, current.yPercent));

  const clamped = clampElementResponsiveLayout(
    {
      ...current,
      xPercent: roundOne(x),
      yPercent: nextYPercent,
      widthPercent: roundOne(w),
      heightPx: Math.round(h)
    },
    minW,
    maxW,
    minH,
    maxH,
    current
  );

  return {
    ...element,
    layout: {
      ...element.layout,
      [viewport]: clamped
    }
  };
};

export const alignHeaderElements = (
  elements: HeaderDesignerElement[],
  selectedIds: string[],
  viewport: HeaderDeviceViewport,
  direction: HeaderAlignDirection,
  containerHeightPx = 78
): HeaderDesignerElement[] => {
  const targets = elements.filter((el) => selectedIds.includes(el.id) && !el.locked);
  if (targets.length === 0) return elements;

  // Single selection: align against parent column/container bounds
  if (targets.length === 1) {
    const target = targets[0];
    const bp = target.layout[viewport];
    const elHeightPercent = Math.min(95, (bp.heightPx / Math.max(40, containerHeightPx)) * 100);
    let nextX = bp.xPercent;
    let nextY = bp.yPercent;

    if (direction === 'left') nextX = 0;
    else if (direction === 'center') nextX = roundOne(Math.max(0, (100 - bp.widthPercent) / 2));
    else if (direction === 'right') nextX = roundOne(Math.max(0, 100 - bp.widthPercent));
    else if (direction === 'top') nextY = 0;
    else if (direction === 'middle') nextY = roundOne(Math.max(0, (100 - elHeightPercent) / 2));
    else if (direction === 'bottom') nextY = roundOne(Math.max(0, 100 - elHeightPercent));

    return elements.map((el) =>
      el.id === target.id
        ? {
            ...el,
            layout: {
              ...el.layout,
              [viewport]: clampElementResponsiveLayout(
                { ...bp, xPercent: nextX, yPercent: nextY },
                el.minWidthPercent,
                el.maxWidthPercent,
                el.minHeightPx,
                el.maxHeightPx,
                bp
              )
            }
          }
        : el
    );
  }

  // Multi-selection: align against selection bounding box
  const minX = Math.min(...targets.map((t) => t.layout[viewport].xPercent));
  const maxRight = Math.max(...targets.map((t) => t.layout[viewport].xPercent + t.layout[viewport].widthPercent));
  const centerX = (minX + maxRight) / 2;
  const minY = Math.min(...targets.map((t) => t.layout[viewport].yPercent));
  const maxBottom = Math.max(
    ...targets.map((t) => t.layout[viewport].yPercent + (t.layout[viewport].heightPx / Math.max(40, containerHeightPx)) * 100)
  );
  const middleY = (minY + maxBottom) / 2;

  const targetIdSet = new Set(targets.map((t) => t.id));
  return elements.map((el) => {
    if (!targetIdSet.has(el.id)) return el;
    const bp = el.layout[viewport];
    const elHeightPercent = Math.min(95, (bp.heightPx / Math.max(40, containerHeightPx)) * 100);
    let nextX = bp.xPercent;
    let nextY = bp.yPercent;

    if (direction === 'left') nextX = minX;
    else if (direction === 'center') nextX = roundOne(centerX - bp.widthPercent / 2);
    else if (direction === 'right') nextX = roundOne(maxRight - bp.widthPercent);
    else if (direction === 'top') nextY = minY;
    else if (direction === 'middle') nextY = roundOne(middleY - elHeightPercent / 2);
    else if (direction === 'bottom') nextY = roundOne(maxBottom - elHeightPercent);

    return {
      ...el,
      layout: {
        ...el.layout,
        [viewport]: clampElementResponsiveLayout(
          { ...bp, xPercent: nextX, yPercent: nextY },
          el.minWidthPercent,
          el.maxWidthPercent,
          el.minHeightPx,
          el.maxHeightPx,
          bp
        )
      }
    };
  });
};

export const reorderHeaderElementZIndex = (
  elements: HeaderDesignerElement[],
  selectedIds: string[],
  action: HeaderZAction
): HeaderDesignerElement[] => {
  if (selectedIds.length === 0) return elements;
  const selectedSet = new Set(selectedIds);
  const maxZ = elements.reduce((m, e) => Math.max(m, e.zIndex), 1);
  const minZ = elements.reduce((m, e) => Math.min(m, e.zIndex), 100);

  return elements.map((el) => {
    if (!selectedSet.has(el.id)) return el;
    let nextZ = el.zIndex;
    if (action === 'forward') nextZ = el.zIndex + 1;
    else if (action === 'backward') nextZ = Math.max(1, el.zIndex - 1);
    else if (action === 'front') nextZ = maxZ + 1;
    else if (action === 'back') nextZ = Math.max(1, minZ - 1);
    return { ...el, zIndex: nextZ };
  });
};

// ==================== COPY, PASTE, DUPLICATE, DELETE, TRANSFER ====================

export const cloneElementsForClipboard = (
  elements: HeaderDesignerElement[],
  selectedIds: string[]
): HeaderDesignerElement[] => {
  const selectedSet = new Set(selectedIds);
  // Include children if a container is selected
  const collectedIds = new Set<string>(selectedIds);
  let added = true;
  while (added) {
    added = false;
    for (const el of elements) {
      if (el.parentId && collectedIds.has(el.parentId) && !collectedIds.has(el.id)) {
        collectedIds.add(el.id);
        added = true;
      }
    }
  }
  return JSON.parse(
    JSON.stringify(elements.filter((el) => selectedSet.has(el.id) || collectedIds.has(el.id)))
  );
};

export const pasteHeaderElements = (
  existingElements: HeaderDesignerElement[],
  clipboard: HeaderDesignerElement[],
  options?: {
    targetRowId?: string;
    targetColumnId?: string;
    targetParentId?: string;
    offsetPercent?: number;
  }
): { elements: HeaderDesignerElement[]; pastedIds: string[] } => {
  if (!Array.isArray(clipboard) || clipboard.length === 0) {
    return { elements: existingElements, pastedIds: [] };
  }
  if (existingElements.length >= MAX_HEADER_ELEMENTS) {
    return { elements: existingElements, pastedIds: [] };
  }

  const offset = options?.offsetPercent ?? 2.5;
  const maxZ = existingElements.reduce((m, e) => Math.max(m, e.zIndex), 10);
  const idMap = new Map<string, string>();
  clipboard.forEach((src) => {
    idMap.set(src.id, createUniqueHeaderId('el'));
  });

  const pasted: HeaderDesignerElement[] = clipboard.map((src, idx) => {
    const newId = idMap.get(src.id)!;
    const mappedParentId = src.parentId && idMap.has(src.parentId)
      ? idMap.get(src.parentId)
      : options?.targetParentId ?? src.parentId;

    const nextRowId = options?.targetRowId || src.rowId;
    const nextColId = options?.targetColumnId || src.columnId;

    const shiftBp = (bp: HeaderElementResponsiveLayout): HeaderElementResponsiveLayout =>
      clampElementResponsiveLayout(
        {
          ...bp,
          xPercent: bp.xPercent + offset,
          yPercent: bp.yPercent + offset * 2
        },
        src.minWidthPercent,
        src.maxWidthPercent,
        src.minHeightPx,
        src.maxHeightPx,
        bp
      );

    return {
      ...JSON.parse(JSON.stringify(src)),
      id: newId,
      name: src.name.endsWith('(Copy)') ? src.name : `${src.name} (Copy)`,
      rowId: nextRowId,
      columnId: nextColId,
      ...(mappedParentId ? { parentId: mappedParentId } : { parentId: undefined }),
      locked: false,
      zIndex: maxZ + idx + 1,
      layout: {
        desktop: shiftBp(src.layout.desktop),
        tablet: shiftBp(src.layout.tablet),
        mobile: shiftBp(src.layout.mobile)
      }
    };
  });

  const pastedIds = pasted.filter((p) => !p.parentId || !idMap.has(p.parentId)).map((p) => p.id);
  return {
    elements: [...existingElements, ...pasted].slice(0, MAX_HEADER_ELEMENTS),
    pastedIds
  };
};

export const duplicateSelectedHeaderElements = (
  elements: HeaderDesignerElement[],
  selectedIds: string[]
): { elements: HeaderDesignerElement[]; duplicatedIds: string[] } => {
  const clip = cloneElementsForClipboard(elements, selectedIds);
  const res = pasteHeaderElements(elements, clip, { offsetPercent: 3 });
  return { elements: res.elements, duplicatedIds: res.pastedIds };
};

export const cutHeaderElements = (
  elements: HeaderDesignerElement[],
  selectedIds: string[]
): { clipboard: HeaderDesignerElement[]; elements: HeaderDesignerElement[] } => {
  const unlockedIds = elements
    .filter((el) => selectedIds.includes(el.id) && !el.locked)
    .map((el) => el.id);
  const clipboard = cloneElementsForClipboard(elements, unlockedIds);
  const remaining = deleteHeaderElements(elements, unlockedIds, true);
  return { clipboard, elements: remaining };
};

export const createElementsFromClipboardBlocks = (
  blocks: PastedClipboardBlock[],
  existingElements: HeaderDesignerElement[],
  targetRowId: string,
  targetColumnId: string,
  options?: {
    xPercent?: number;
    yPercent?: number;
    parentId?: string;
  }
): { elements: HeaderDesignerElement[]; createdIds: string[] } => {
  if (!Array.isArray(blocks) || blocks.length === 0) {
    return { elements: existingElements, createdIds: [] };
  }
  const baseX = clampNumber(options?.xPercent, 0, 75, 22);
  const baseY = clampNumber(options?.yPercent, 0, 78, 16);
  let maxZ = existingElements.reduce((m, e) => Math.max(m, e.zIndex), 15);
  const created: HeaderDesignerElement[] = [];

  blocks.forEach((blk, idx) => {
    if (existingElements.length + created.length >= MAX_HEADER_ELEMENTS) return;
    maxZ += 1;
    const rawX = baseX + (idx % 2) * 29;
    const rowStep = Math.floor(idx / 2);
    const offsetX = roundOne(Math.min(72, rawX));
    const offsetY = roundOne(Math.min(72, baseY + rowStep * 36));

    if (blk.kind === 'image') {
      const imgEl = createHeaderElementFromType('image', targetRowId, targetColumnId, options?.parentId, maxZ);
      imgEl.name = blk.alt && blk.alt !== 'Pasted Image' ? blk.alt.slice(0, 48) : `Pasted Image ${existingElements.length + idx + 1}`;
      imgEl.props = {
        ...imgEl.props,
        imageUrl: blk.src,
        imageAlt: blk.alt || 'Pasted Header Image',
        imageFit: 'contain'
      };
      imgEl.layout = {
        desktop: clampElementResponsiveLayout({ xPercent: offsetX, yPercent: offsetY, widthPercent: 14, heightPx: 48, visible: true }, imgEl.minWidthPercent, imgEl.maxWidthPercent, imgEl.minHeightPx, imgEl.maxHeightPx),
        tablet: clampElementResponsiveLayout({ xPercent: offsetX, yPercent: offsetY, widthPercent: 20, heightPx: 44, visible: true }, imgEl.minWidthPercent, imgEl.maxWidthPercent, imgEl.minHeightPx, imgEl.maxHeightPx),
        mobile: clampElementResponsiveLayout({ xPercent: Math.min(62, offsetX), yPercent: offsetY, widthPercent: 32, heightPx: 40, visible: true }, imgEl.minWidthPercent, imgEl.maxWidthPercent, imgEl.minHeightPx, imgEl.maxHeightPx)
      };
      created.push(imgEl);
      return;
    }

    if (blk.kind === 'video') {
      const vidEl = createHeaderElementFromType('video', targetRowId, targetColumnId, options?.parentId, maxZ);
      vidEl.name = (blk.label || 'Header Video').slice(0, 48);
      vidEl.props = {
        ...vidEl.props,
        videoSourceType: blk.sourceType,
        videoUrl: blk.src,
        ...(blk.embedUrl ? { videoEmbedUrl: blk.embedUrl } : {}),
        ...(blk.mimeType ? { videoMimeType: blk.mimeType } : {}),
        autoplay: true,
        muted: true,
        loop: true,
        playsInline: true,
        showControls: false,
        showSoundToggle: false
      };
      vidEl.layout = {
        desktop: clampElementResponsiveLayout({ xPercent: offsetX, yPercent: offsetY, widthPercent: 18, heightPx: 56, visible: true }, vidEl.minWidthPercent, vidEl.maxWidthPercent, vidEl.minHeightPx, vidEl.maxHeightPx),
        tablet: clampElementResponsiveLayout({ xPercent: offsetX, yPercent: offsetY, widthPercent: 26, heightPx: 52, visible: true }, vidEl.minWidthPercent, vidEl.maxWidthPercent, vidEl.minHeightPx, vidEl.maxHeightPx),
        mobile: clampElementResponsiveLayout({ xPercent: Math.min(48, offsetX), yPercent: offsetY, widthPercent: 48, heightPx: 48, visible: true }, vidEl.minWidthPercent, vidEl.maxWidthPercent, vidEl.minHeightPx, vidEl.maxHeightPx)
      };
      created.push(vidEl);
      return;
    }

    if (blk.kind === 'heading') {
      const headEl = createHeaderElementFromType('heading', targetRowId, targetColumnId, options?.parentId, maxZ);
      headEl.name = blk.text.slice(0, 42) || 'Pasted Heading';
      headEl.style.fontSizePx = clampNumber(blk.fontSizePx, 12, 36, 18);
      headEl.props = {
        ...headEl.props,
        text: blk.text.slice(0, 240),
        formattedRuns: blk.runs,
        allowWrap: true
      };
      headEl.layout = {
        desktop: clampElementResponsiveLayout({ xPercent: offsetX, yPercent: offsetY, widthPercent: 28, heightPx: 38, visible: true }, headEl.minWidthPercent, headEl.maxWidthPercent, headEl.minHeightPx, headEl.maxHeightPx),
        tablet: clampElementResponsiveLayout({ xPercent: offsetX, yPercent: offsetY, widthPercent: 38, heightPx: 38, visible: true }, headEl.minWidthPercent, headEl.maxWidthPercent, headEl.minHeightPx, headEl.maxHeightPx),
        mobile: clampElementResponsiveLayout({ xPercent: Math.min(40, offsetX), yPercent: offsetY, widthPercent: 56, heightPx: 36, visible: true, fontSizePx: 14 }, headEl.minWidthPercent, headEl.maxWidthPercent, headEl.minHeightPx, headEl.maxHeightPx)
      };
      created.push(headEl);
      return;
    }

    // Text block
    const textEl = createHeaderElementFromType('text', targetRowId, targetColumnId, options?.parentId, maxZ);
    textEl.name = blk.text.slice(0, 40) || 'Pasted Text';
    const hasLink = blk.runs.find((r) => Boolean(r.href))?.href;
    textEl.props = {
      ...textEl.props,
      text: blk.text.slice(0, 400),
      formattedRuns: blk.runs,
      allowWrap: true,
      ...(hasLink ? { href: hasLink, openInNewTab: true } : {})
    };
    textEl.layout = {
      desktop: clampElementResponsiveLayout({ xPercent: offsetX, yPercent: offsetY, widthPercent: 26, heightPx: 36, visible: true }, textEl.minWidthPercent, textEl.maxWidthPercent, textEl.minHeightPx, textEl.maxHeightPx),
      tablet: clampElementResponsiveLayout({ xPercent: offsetX, yPercent: offsetY, widthPercent: 34, heightPx: 36, visible: true }, textEl.minWidthPercent, textEl.maxWidthPercent, textEl.minHeightPx, textEl.maxHeightPx),
      mobile: clampElementResponsiveLayout({ xPercent: Math.min(40, offsetX), yPercent: offsetY, widthPercent: 54, heightPx: 34, visible: true, fontSizePx: 13 }, textEl.minWidthPercent, textEl.maxWidthPercent, textEl.minHeightPx, textEl.maxHeightPx)
    };
    created.push(textEl);
  });

  return {
    elements: [...existingElements, ...created].slice(0, MAX_HEADER_ELEMENTS),
    createdIds: created.map((c) => c.id)
  };
};

/**
 * Applies a responsive Mobile Header preset ('one-row', 'two-row', or 'custom')
 * affecting ONLY mobile layouts & mobile row height so Desktop & Tablet remain 100% intact.
 */
export const applyMobileHeaderPreset = (
  config: VisualHeaderDesignConfig,
  mode: MobileHeaderLayoutMode
): VisualHeaderDesignConfig => {
  if (mode === 'custom') {
    return {
      ...config,
      mobileLayoutMode: 'custom'
    };
  }

  const mastheadRowId =
    config.elements.find(
      (el) => el.type === 'site_title' || el.type === 'hamburger_menu' || el.type === 'notification_bell'
    )?.rowId ||
    config.rows[0]?.id ||
    'hdr_row_masthead';
  const nextRows = config.rows.map((r) => {
    if (r.id !== mastheadRowId) return r;
    return {
      ...r,
      heightPx: {
        ...r.heightPx,
        mobile: mode === 'two-row' ? 98 : 68
      }
    };
  });

  const nextElements = config.elements.map((el) => {
    if (el.rowId !== mastheadRowId) return el;
    const prevM = el.layout.mobile;

    if (mode === 'one-row') {
      if (el.type === 'hamburger_menu') {
        return {
          ...el,
          layout: {
            ...el.layout,
            mobile: clampElementResponsiveLayout(
              { ...prevM, xPercent: 0, yPercent: 18, widthPercent: 10.5, heightPx: 38, visible: true },
              el.minWidthPercent, el.maxWidthPercent, el.minHeightPx, el.maxHeightPx, prevM
            )
          }
        };
      }
      if (el.type === 'logo') {
        return {
          ...el,
          layout: {
            ...el.layout,
            mobile: clampElementResponsiveLayout(
              { ...prevM, xPercent: 11.5, yPercent: 18, widthPercent: 10, heightPx: 38, visible: true },
              el.minWidthPercent, el.maxWidthPercent, el.minHeightPx, el.maxHeightPx, prevM
            )
          }
        };
      }
      if (el.type === 'site_title') {
        const hasLessonPrepInRow = config.elements.some(
          (other) => other.rowId === mastheadRowId && other.type === 'lesson_prep'
        );
        return {
          ...el,
          props: { ...el.props, allowWrap: true },
          layout: {
            ...el.layout,
            mobile: clampElementResponsiveLayout(
              {
                ...prevM,
                xPercent: 22.5,
                yPercent: 10,
                widthPercent: hasLessonPrepInRow ? 39 : 65,
                heightPx: 52,
                visible: true,
                fontSizePx: 14,
                textAlign: 'left',
                paddingPx: 1
              },
              el.minWidthPercent, 98, el.minHeightPx, 120, prevM
            )
          }
        };
      }
      if (el.type === 'lesson_prep') {
        return {
          ...el,
          props: { ...el.props, allowWrap: true },
          layout: {
            ...el.layout,
            mobile: clampElementResponsiveLayout(
              {
                ...prevM,
                xPercent: 62.5,
                yPercent: 18,
                widthPercent: 25,
                heightPx: 40,
                visible: true,
                fontSizePx: 11,
                textAlign: 'left',
                paddingPx: 1
              },
              el.minWidthPercent, el.maxWidthPercent, el.minHeightPx, el.maxHeightPx, prevM
            )
          }
        };
      }
      if (el.type === 'notification_bell') {
        return {
          ...el,
          layout: {
            ...el.layout,
            mobile: clampElementResponsiveLayout(
              { ...prevM, xPercent: 88.5, yPercent: 18, widthPercent: 11, heightPx: 38, visible: true },
              el.minWidthPercent, el.maxWidthPercent, el.minHeightPx, el.maxHeightPx, prevM
            )
          }
        };
      }
      return el;
    }

    // Two-row mobile header: Row 1 utilities + centered logo, Row 2 full-width centered Website Name!
    if (el.type === 'hamburger_menu') {
      return {
        ...el,
        layout: {
          ...el.layout,
          mobile: clampElementResponsiveLayout(
            { ...prevM, xPercent: 1, yPercent: 6, widthPercent: 11, heightPx: 36, visible: true },
            el.minWidthPercent, el.maxWidthPercent, el.minHeightPx, el.maxHeightPx, prevM
          )
        }
      };
    }
    if (el.type === 'logo') {
      return {
        ...el,
        layout: {
          ...el.layout,
          mobile: clampElementResponsiveLayout(
            { ...prevM, xPercent: 44.5, yPercent: 6, widthPercent: 11, heightPx: 36, visible: true },
            el.minWidthPercent, el.maxWidthPercent, el.minHeightPx, el.maxHeightPx, prevM
          )
        }
      };
    }
    if (el.type === 'notification_bell') {
      return {
        ...el,
        layout: {
          ...el.layout,
          mobile: clampElementResponsiveLayout(
            { ...prevM, xPercent: 88, yPercent: 6, widthPercent: 11, heightPx: 36, visible: true },
            el.minWidthPercent, el.maxWidthPercent, el.minHeightPx, el.maxHeightPx, prevM
          )
        }
      };
    }
    if (el.type === 'lesson_prep') {
      return {
        ...el,
        props: { ...el.props, allowWrap: true },
        layout: {
          ...el.layout,
          mobile: clampElementResponsiveLayout(
            {
              ...prevM,
              xPercent: 57.5,
              yPercent: 6,
              widthPercent: 29,
              heightPx: 36,
              visible: true,
              fontSizePx: 11,
              textAlign: 'right',
              paddingPx: 1
            },
            el.minWidthPercent, el.maxWidthPercent, el.minHeightPx, el.maxHeightPx, prevM
          )
        }
      };
    }
    if (el.type === 'site_title') {
      return {
        ...el,
        props: { ...el.props, allowWrap: true },
        layout: {
          ...el.layout,
          mobile: clampElementResponsiveLayout(
            {
              ...prevM,
              xPercent: 1,
              yPercent: 48,
              widthPercent: 98,
              heightPx: 46,
              visible: true,
              fontSizePx: 17,
              textAlign: 'center',
              paddingPx: 2
            },
            el.minWidthPercent, 98, el.minHeightPx, 120, prevM
          )
        }
      };
    }
    return el;
  });

  return {
    ...config,
    mobileLayoutMode: mode,
    canvas: {
      ...config.canvas,
      mobile: {
        ...config.canvas.mobile,
        paddingX: mode === 'one-row' ? 10 : 12
      }
    },
    rows: nextRows,
    elements: nextElements
  };
};

export interface MobileHeaderTuningInput {
  titleFontSizePx?: number;
  logoHeightPx?: number;
  elementSpacingPercent?: number;
  titleAlign?: 'left' | 'center' | 'right';
}

/**
 * Adjusts mobile website title font size, logo size, spacing between header items, and title alignment
 * strictly on mobile layout without affecting Desktop or Tablet layouts.
 */
export const applyMobileHeaderTuning = (
  config: VisualHeaderDesignConfig,
  tuning: MobileHeaderTuningInput
): VisualHeaderDesignConfig => {
  const mastheadRowId =
    config.elements.find(
      (el) => el.type === 'site_title' || el.type === 'hamburger_menu' || el.type === 'notification_bell'
    )?.rowId ||
    config.rows[0]?.id ||
    'hdr_row_masthead';
  const nextElements = config.elements.map((el) => {
    if (el.rowId !== mastheadRowId) return el;
    const prevM = el.layout.mobile;

    if (el.type === 'site_title') {
      const nextFont =
        tuning.titleFontSizePx !== undefined
          ? Math.round(clampNumber(tuning.titleFontSizePx, 11, 28, prevM.fontSizePx ?? 14))
          : prevM.fontSizePx;
      const nextAlign = tuning.titleAlign ?? prevM.textAlign ?? 'left';
      const nextX =
        tuning.elementSpacingPercent !== undefined && config.mobileLayoutMode !== 'two-row'
          ? clampNumber(20.5 + tuning.elementSpacingPercent, 19, 32, prevM.xPercent)
          : prevM.xPercent;
      const nextW =
        tuning.elementSpacingPercent !== undefined && config.mobileLayoutMode !== 'two-row'
          ? clampNumber(88 - nextX - Math.max(0.5, tuning.elementSpacingPercent * 0.4), 52, 72, prevM.widthPercent)
          : prevM.widthPercent;
      return {
        ...el,
        props: { ...el.props, allowWrap: true },
        layout: {
          ...el.layout,
          mobile: clampElementResponsiveLayout(
            {
              ...prevM,
              xPercent: roundOne(nextX),
              widthPercent: roundOne(nextW),
              ...(nextFont !== undefined ? { fontSizePx: nextFont } : {}),
              textAlign: nextAlign
            },
            el.minWidthPercent,
            98,
            el.minHeightPx,
            140,
            prevM
          )
        }
      };
    }

    if (el.type === 'logo' && tuning.logoHeightPx !== undefined) {
      const nextH = Math.round(clampNumber(tuning.logoHeightPx, 24, 68, prevM.heightPx));
      const nextW = roundOne(clampNumber((nextH / 38) * 10, 6, 22, prevM.widthPercent));
      const nextLogoX =
        tuning.elementSpacingPercent !== undefined && config.mobileLayoutMode !== 'two-row'
          ? roundOne(clampNumber(10.5 + tuning.elementSpacingPercent * 0.5, 10, 16, prevM.xPercent))
          : prevM.xPercent;
      return {
        ...el,
        layout: {
          ...el.layout,
          mobile: clampElementResponsiveLayout(
            { ...prevM, xPercent: nextLogoX, widthPercent: nextW, heightPx: nextH },
            el.minWidthPercent,
            el.maxWidthPercent,
            24,
            el.maxHeightPx,
            prevM
          )
        }
      };
    }

    return el;
  });

  return {
    ...config,
    elements: nextElements
  };
};

export const deleteHeaderElements = (
  elements: HeaderDesignerElement[],
  selectedIds: string[],
  respectLock = true
): HeaderDesignerElement[] => {
  const removeSet = new Set<string>();
  for (const el of elements) {
    if (selectedIds.includes(el.id)) {
      if (respectLock && el.locked) continue;
      removeSet.add(el.id);
    }
  }
  // Remove any children belonging to deleted containers
  let added = true;
  while (added) {
    added = false;
    for (const el of elements) {
      if (el.parentId && removeSet.has(el.parentId) && !removeSet.has(el.id)) {
        removeSet.add(el.id);
        added = true;
      }
    }
  }
  return elements.filter((el) => !removeSet.has(el.id));
};

export const moveHeaderElementsToSection = (
  elements: HeaderDesignerElement[],
  selectedIds: string[],
  targetRowId: string,
  targetColumnId: string,
  targetParentId?: string
): HeaderDesignerElement[] => {
  const targetSet = new Set(selectedIds);
  return elements.map((el) => {
    if (!targetSet.has(el.id) || el.locked) return el;
    // Prevent placing container inside itself or child
    const nextParentId =
      targetParentId && targetParentId !== el.id ? targetParentId : undefined;
    return {
      ...el,
      rowId: targetRowId,
      columnId: targetColumnId,
      parentId: nextParentId,
      layout: {
        desktop: clampElementResponsiveLayout(
          el.layout.desktop,
          el.minWidthPercent,
          el.maxWidthPercent,
          el.minHeightPx,
          el.maxHeightPx,
          el.layout.desktop
        ),
        tablet: clampElementResponsiveLayout(
          el.layout.tablet,
          el.minWidthPercent,
          el.maxWidthPercent,
          el.minHeightPx,
          el.maxHeightPx,
          el.layout.tablet
        ),
        mobile: clampElementResponsiveLayout(
          el.layout.mobile,
          el.minWidthPercent,
          el.maxWidthPercent,
          el.minHeightPx,
          el.maxHeightPx,
          el.layout.mobile
        )
      }
    };
  });
};

// ==================== HEADER ROW & COLUMN OPERATIONS ====================

export const createDefaultHeaderColumn = (
  overrides: Partial<HeaderDesignerColumn> = {}
): HeaderDesignerColumn => ({
  id: overrides.id || createUniqueHeaderId('hcol'),
  name: overrides.name || 'Header Column',
  widthPercent: clampNumber(overrides.widthPercent, MIN_HEADER_COL_WIDTH_PERCENT, 100, 100),
  minHeightPx: clampNumber(overrides.minHeightPx, 28, 320, 64),
  backgroundColor: sanitizeColorOrTransparent(overrides.backgroundColor, 'transparent'),
  paddingPx: clampNumber(overrides.paddingPx, 0, 32, 0),
  borderRadiusPx: clampNumber(overrides.borderRadiusPx, 0, 32, 0)
});

export const rebalanceHeaderRowColumns = (
  columns: HeaderDesignerColumn[]
): HeaderDesignerColumn[] => {
  if (columns.length === 0) return [];
  const equal = roundOne(100 / columns.length);
  let sum = 0;
  return columns.map((col, idx) => {
    if (idx === columns.length - 1) {
      return { ...col, widthPercent: roundOne(100 - sum) };
    }
    sum += equal;
    return { ...col, widthPercent: equal };
  });
};

export const addHeaderRow = (
  config: VisualHeaderDesignConfig,
  position: 'top' | 'bottom' = 'bottom'
): { config: VisualHeaderDesignConfig; newRowId: string } => {
  if (config.rows.length >= MAX_HEADER_ROWS) {
    return { config, newRowId: config.rows[config.rows.length - 1]?.id || '' };
  }
  const newRowId = createUniqueHeaderId('hrow');
  const newColId = createUniqueHeaderId('hcol');
  const newRow: HeaderDesignerRow = {
    id: newRowId,
    name: `Header Section ${config.rows.length + 1}`,
    enabled: true,
    backgroundColor: 'transparent',
    borderBottomColor: '#e2e8f0',
    borderBottomWidthPx: 1,
    columnGapPx: 12,
    stackOnMobile: false,
    paddingX: { desktop: 0, tablet: 0, mobile: 0 },
    paddingY: { desktop: 4, tablet: 4, mobile: 4 },
    heightPx: { desktop: 52, tablet: 52, mobile: 52 },
    visible: { desktop: true, tablet: true, mobile: true },
    columns: [
      createDefaultHeaderColumn({
        id: newColId,
        name: 'Column 1',
        widthPercent: 100,
        minHeightPx: 44
      })
    ]
  };
  const nextRows = position === 'top' ? [newRow, ...config.rows] : [...config.rows, newRow];
  return {
    config: { ...config, rows: nextRows },
    newRowId
  };
};

export const removeHeaderRow = (
  config: VisualHeaderDesignConfig,
  rowId: string
): VisualHeaderDesignConfig => {
  if (config.rows.length <= 1) return config;
  const remainingRows = config.rows.filter((r) => r.id !== rowId);
  const remainingElements = config.elements.filter((el) => el.rowId !== rowId);
  return {
    ...config,
    rows: remainingRows,
    elements: remainingElements
  };
};

export const addColumnToHeaderRow = (
  config: VisualHeaderDesignConfig,
  rowId: string,
  targetColIndex?: number,
  side: 'left' | 'right' = 'right'
): VisualHeaderDesignConfig => {
  const nextRows = config.rows.map((row) => {
    if (row.id !== rowId) return row;
    if (row.columns.length >= MAX_COLUMNS_PER_HEADER_ROW) return row;
    const newCol = createDefaultHeaderColumn({
      name: `Column ${row.columns.length + 1}`,
      minHeightPx: row.heightPx.desktop
    });
    const nextCols = [...row.columns];
    if (typeof targetColIndex === 'number' && targetColIndex >= 0 && targetColIndex < nextCols.length) {
      nextCols.splice(side === 'left' ? targetColIndex : targetColIndex + 1, 0, newCol);
    } else {
      nextCols.push(newCol);
    }
    return {
      ...row,
      columns: rebalanceHeaderRowColumns(nextCols)
    };
  });
  return { ...config, rows: nextRows };
};

export const removeColumnFromHeaderRow = (
  config: VisualHeaderDesignConfig,
  rowId: string,
  columnId: string
): VisualHeaderDesignConfig => {
  const row = config.rows.find((r) => r.id === rowId);
  if (!row || row.columns.length <= 1) return config;
  const nextCols = rebalanceHeaderRowColumns(row.columns.filter((c) => c.id !== columnId));
  const fallbackColId = nextCols[0].id;
  return {
    ...config,
    rows: config.rows.map((r) => (r.id === rowId ? { ...r, columns: nextCols } : r)),
    elements: config.elements.map((el) =>
      el.rowId === rowId && el.columnId === columnId ? { ...el, columnId: fallbackColId } : el
    )
  };
};

export const resizeAdjacentHeaderColumns = (
  columns: HeaderDesignerColumn[],
  leftIndex: number,
  deltaPercent: number
): HeaderDesignerColumn[] => {
  if (leftIndex < 0 || leftIndex >= columns.length - 1 || !Number.isFinite(deltaPercent)) {
    return columns;
  }
  const left = columns[leftIndex];
  const right = columns[leftIndex + 1];
  const combined = left.widthPercent + right.widthPercent;
  const maxLeft = Math.max(MIN_HEADER_COL_WIDTH_PERCENT, combined - MIN_HEADER_COL_WIDTH_PERCENT);
  const nextLeft = Math.min(
    maxLeft,
    Math.max(MIN_HEADER_COL_WIDTH_PERCENT, roundOne(left.widthPercent + deltaPercent))
  );
  const nextRight = roundOne(combined - nextLeft);
  return columns.map((col, idx) => {
    if (idx === leftIndex) return { ...col, widthPercent: nextLeft };
    if (idx === leftIndex + 1) return { ...col, widthPercent: nextRight };
    return col;
  });
};

// ==================== CANVAS WIDTH & NORMALIZATION ====================

export const resolveHeaderCanvasContainerStyle = (
  config: VisualHeaderDesignConfig,
  viewport: HeaderDeviceViewport
): CSSProperties => {
  const bp = config.canvas[viewport];
  const paddingX = clampNumber(bp.paddingX, 0, 160, viewport === 'mobile' ? 16 : 24);
  const paddingY = clampNumber(bp.paddingY, 0, 64, 0);

  if (bp.widthMode === 'full') {
    return {
      width: '100%',
      maxWidth: '100%',
      paddingLeft: `${paddingX}px`,
      paddingRight: `${paddingX}px`,
      paddingTop: `${paddingY}px`,
      paddingBottom: `${paddingY}px`,
      marginLeft: 'auto',
      marginRight: 'auto',
      boxSizing: 'border-box'
    };
  }

  const maxVal =
    bp.maxWidthUnit === '%'
      ? `${clampNumber(bp.maxWidthValue, 30, 100, 100)}%`
      : `${clampNumber(bp.maxWidthValue, 320, 2400, 1280)}px`;

  return {
    width: '100%',
    maxWidth: `min(100%, ${maxVal})`,
    paddingLeft: `${paddingX}px`,
    paddingRight: `${paddingX}px`,
    paddingTop: `${paddingY}px`,
    paddingBottom: `${paddingY}px`,
    marginLeft: 'auto',
    marginRight: 'auto',
    boxSizing: 'border-box'
  };
};

const normalizeCanvasBp = (
  raw: Partial<HeaderCanvasBreakpointConfig> | undefined,
  fallback: HeaderCanvasBreakpointConfig,
  isMobile = false
): HeaderCanvasBreakpointConfig => {
  const widthMode =
    raw?.widthMode === 'full' || raw?.widthMode === 'boxed' || raw?.widthMode === 'custom'
      ? raw.widthMode
      : fallback.widthMode;
  const maxWidthUnit = raw?.maxWidthUnit === '%' ? '%' : raw?.maxWidthUnit === 'px' ? 'px' : fallback.maxWidthUnit;
  let maxWidthValue =
    widthMode === 'full'
      ? 100
      : maxWidthUnit === '%'
      ? clampNumber(raw?.maxWidthValue, 30, 100, fallback.maxWidthValue)
      : clampNumber(raw?.maxWidthValue, 320, 2400, fallback.maxWidthValue);
  if (isMobile && maxWidthUnit === 'px' && maxWidthValue > 640) {
    maxWidthValue = 640;
  }
  return {
    widthMode,
    maxWidthUnit: widthMode === 'full' ? '%' : maxWidthUnit,
    maxWidthValue,
    paddingX: Math.round(clampNumber(raw?.paddingX, 0, 160, fallback.paddingX)),
    paddingY: Math.round(clampNumber(raw?.paddingY, 0, 64, fallback.paddingY))
  };
};

export const normalizeHeaderElement = (
  raw: Partial<HeaderDesignerElement> | undefined,
  validRowIds: Set<string>,
  columnsByRow: Map<string, string[]>,
  fallbackRowId: string,
  fallbackColId: string
): HeaderDesignerElement | null => {
  if (!raw || typeof raw !== 'object') return null;
  if ((raw.type as string) === 'pdf_documents') return null;
  const type: HeaderElementType =
    raw.type && VALID_ELEMENT_TYPES.has(raw.type) ? raw.type : 'text';

  const rowId = raw.rowId && validRowIds.has(raw.rowId) ? raw.rowId : fallbackRowId;
  const rowCols = columnsByRow.get(rowId) || [];
  const columnId =
    raw.columnId && rowCols.includes(raw.columnId) ? raw.columnId : rowCols[0] || fallbackColId;

  const minW = clampNumber(raw.minWidthPercent, 1, 90, 2);
  const maxW = Math.max(minW, clampNumber(raw.maxWidthPercent, minW, 100, 100));
  const minH = clampNumber(raw.minHeightPx, 2, 300, 12);
  const maxH = Math.max(minH, clampNumber(raw.maxHeightPx, minH, 480, 320));

  const styleRaw: Partial<HeaderElementStyle> = raw.style || {};
  const style: HeaderElementStyle = {
    backgroundColor: sanitizeColorOrTransparent(styleRaw.backgroundColor, 'transparent'),
    textColor: sanitizeHexColor(styleRaw.textColor, '#0f172a'),
    fontSizePx: Math.round(clampNumber(styleRaw.fontSizePx, 10, 48, 14)),
    fontWeight:
      styleRaw.fontWeight && VALID_WEIGHTS.includes(styleRaw.fontWeight)
        ? styleRaw.fontWeight
        : '600',
    ...(typeof styleRaw.fontFamily === 'string' && styleRaw.fontFamily.trim()
      ? { fontFamily: styleRaw.fontFamily.trim().slice(0, 120) }
      : {}),
    ...(styleRaw.lineHeight !== undefined
      ? { lineHeight: roundTwo(clampNumber(styleRaw.lineHeight, 1.0, 2.2, 1.25)) }
      : {}),
    textAlign:
      styleRaw.textAlign && VALID_ALIGNS.includes(styleRaw.textAlign)
        ? styleRaw.textAlign
        : 'left',
    borderWidthPx: Math.round(clampNumber(styleRaw.borderWidthPx, 0, 12, 0)),
    borderColor: sanitizeColorOrTransparent(styleRaw.borderColor, '#e2e8f0'),
    borderRadiusPx: Math.round(clampNumber(styleRaw.borderRadiusPx, 0, 64, 8)),
    paddingPx: Math.round(clampNumber(styleRaw.paddingPx, 0, 40, 4)),
    marginPx: Math.round(clampNumber(styleRaw.marginPx, 0, 32, 0)),
    opacity: roundTwo(clampNumber(styleRaw.opacity, 0.05, 1, 1)),
    ...(styleRaw.rotationDeg !== undefined
      ? { rotationDeg: Math.round(clampNumber(styleRaw.rotationDeg, -180, 180, 0)) }
      : {}),
    shadow: styleRaw.shadow === 'sm' || styleRaw.shadow === 'md' ? styleRaw.shadow : 'none'
  };

  const propsRaw: Partial<HeaderElementProps> = raw.props || {};
  const sanitizedMenuLinks = Array.isArray(propsRaw.menuLinks)
    ? propsRaw.menuLinks
        .slice(0, 16)
        .map((lnk) => ({
          id: typeof lnk?.id === 'string' && lnk.id.trim() ? lnk.id.trim() : createUniqueHeaderId('lnk'),
          label: typeof lnk?.label === 'string' ? lnk.label.slice(0, 60) : 'Link',
          href: sanitizeSafeColumnUrl(lnk?.href, false) || 'home',
          openInNewTab: Boolean(lnk?.openInNewTab)
        }))
    : undefined;

  const sanitizedRuns: HeaderFormattedRun[] | undefined = Array.isArray(propsRaw.formattedRuns)
    ? propsRaw.formattedRuns
        .slice(0, 40)
        .filter((r) => r && typeof r.text === 'string' && r.text.length > 0)
        .map((r) => {
          const safeHref = r.href ? sanitizeClipboardUrl(r.href, false) : '';
          return {
            text: r.text.slice(0, 200),
            ...(r.bold ? { bold: true } : {}),
            ...(r.italic ? { italic: true } : {}),
            ...(r.underline ? { underline: true } : {}),
            ...(safeHref ? { href: safeHref } : {})
          };
        })
    : undefined;

  let safeImageUrl: string | undefined;
  if (propsRaw.imageUrl !== undefined) {
    const cleaned = sanitizeClipboardUrl(propsRaw.imageUrl, true);
    // Reject ephemeral blob: URLs or oversized (> 140 KB) inline base64 strings from persisted state
    if (cleaned && !cleaned.startsWith('blob:')) {
      if (cleaned.startsWith('data:') && cleaned.length > 140_000) {
        safeImageUrl = '';
      } else {
        safeImageUrl = cleaned;
      }
    } else {
      safeImageUrl = '';
    }
  }

  let safeVideoUrl: string | undefined;
  let safeVideoEmbedUrl: string | undefined;
  if (propsRaw.videoUrl !== undefined) {
    const cleanedVid = resolveSafeVideoInputUrl(propsRaw.videoUrl);
    safeVideoUrl = cleanedVid.valid ? cleanedVid.videoUrl || '' : '';
    if (cleanedVid.valid && cleanedVid.videoEmbedUrl) {
      safeVideoEmbedUrl = cleanedVid.videoEmbedUrl;
    }
  }
  if (propsRaw.videoEmbedUrl !== undefined && !safeVideoEmbedUrl) {
    const cleanedEmbed = resolveSafeVideoInputUrl(propsRaw.videoEmbedUrl);
    safeVideoEmbedUrl =
      cleanedEmbed.valid && cleanedEmbed.sourceType === 'embed'
        ? cleanedEmbed.videoEmbedUrl || ''
        : '';
  }

  let safePosterUrl: string | undefined;
  if (propsRaw.posterUrl !== undefined) {
    const cleanedPoster = sanitizeClipboardUrl(propsRaw.posterUrl, true);
    if (cleanedPoster && !cleanedPoster.startsWith('blob:')) {
      safePosterUrl = cleanedPoster.startsWith('data:') && cleanedPoster.length > 140_000 ? '' : cleanedPoster;
    } else {
      safePosterUrl = '';
    }
  }

  const props: HeaderElementProps = {
    ...(typeof propsRaw.text === 'string' ? { text: propsRaw.text.slice(0, 500) } : {}),
    ...(typeof propsRaw.subtitle === 'string' ? { subtitle: propsRaw.subtitle.slice(0, 180) } : {}),
    ...(propsRaw.href !== undefined ? { href: sanitizeSafeColumnUrl(propsRaw.href, false) } : {}),
    ...(typeof propsRaw.openInNewTab === 'boolean' ? { openInNewTab: propsRaw.openInNewTab } : {}),
    ...(typeof propsRaw.iconName === 'string' ? { iconName: propsRaw.iconName.slice(0, 40) } : {}),
    ...(safeImageUrl !== undefined ? { imageUrl: safeImageUrl } : {}),
    ...(typeof propsRaw.imageAlt === 'string' ? { imageAlt: propsRaw.imageAlt.slice(0, 120) } : {}),
    ...(propsRaw.imageFit === 'contain' || propsRaw.imageFit === 'cover'
      ? { imageFit: propsRaw.imageFit }
      : {}),
    ...(safeVideoUrl !== undefined ? { videoUrl: safeVideoUrl } : {}),
    ...(safeVideoEmbedUrl !== undefined ? { videoEmbedUrl: safeVideoEmbedUrl } : {}),
    ...(propsRaw.videoSourceType === 'direct' || propsRaw.videoSourceType === 'embed'
      ? { videoSourceType: propsRaw.videoSourceType }
      : safeVideoEmbedUrl
      ? { videoSourceType: 'embed' }
      : type === 'video'
      ? { videoSourceType: 'direct' }
      : {}),
    ...(propsRaw.videoMimeType === 'video/mp4' ||
    propsRaw.videoMimeType === 'video/webm' ||
    propsRaw.videoMimeType === 'video/quicktime'
      ? { videoMimeType: propsRaw.videoMimeType }
      : {}),
    ...(safePosterUrl !== undefined ? { posterUrl: safePosterUrl } : {}),
    ...(typeof propsRaw.autoplay === 'boolean'
      ? { autoplay: propsRaw.autoplay }
      : type === 'video'
      ? { autoplay: true }
      : {}),
    ...(typeof propsRaw.muted === 'boolean'
      ? { muted: propsRaw.muted }
      : type === 'video'
      ? { muted: true }
      : {}),
    ...(typeof propsRaw.loop === 'boolean'
      ? { loop: propsRaw.loop }
      : type === 'video'
      ? { loop: true }
      : {}),
    ...(typeof propsRaw.playsInline === 'boolean'
      ? { playsInline: propsRaw.playsInline }
      : type === 'video'
      ? { playsInline: true }
      : {}),
    ...(type === 'video' ? { showControls: false, showSoundToggle: false } : {}),
    ...(propsRaw.videoFit === 'contain' || propsRaw.videoFit === 'cover'
      ? { videoFit: propsRaw.videoFit }
      : {}),
    ...(propsRaw.objectPosition === 'center' ||
    propsRaw.objectPosition === 'top' ||
    propsRaw.objectPosition === 'bottom' ||
    propsRaw.objectPosition === 'left' ||
    propsRaw.objectPosition === 'right'
      ? { objectPosition: propsRaw.objectPosition }
      : {}),
    ...(typeof propsRaw.pauseWhenOffscreen === 'boolean'
      ? { pauseWhenOffscreen: propsRaw.pauseWhenOffscreen }
      : type === 'video'
      ? { pauseWhenOffscreen: true }
      : {}),
    ...(propsRaw.preloadMode === 'metadata' ||
    propsRaw.preloadMode === 'none' ||
    propsRaw.preloadMode === 'auto'
      ? { preloadMode: propsRaw.preloadMode }
      : {}),
    ...(propsRaw.cropTopPercent !== undefined
      ? { cropTopPercent: Math.round(clampNumber(propsRaw.cropTopPercent, 0, 45, 0)) }
      : {}),
    ...(propsRaw.cropRightPercent !== undefined
      ? { cropRightPercent: Math.round(clampNumber(propsRaw.cropRightPercent, 0, 45, 0)) }
      : {}),
    ...(propsRaw.cropBottomPercent !== undefined
      ? { cropBottomPercent: Math.round(clampNumber(propsRaw.cropBottomPercent, 0, 45, 0)) }
      : {}),
    ...(propsRaw.cropLeftPercent !== undefined
      ? { cropLeftPercent: Math.round(clampNumber(propsRaw.cropLeftPercent, 0, 45, 0)) }
      : {}),
    ...(sanitizedRuns && sanitizedRuns.length > 0 ? { formattedRuns: sanitizedRuns } : {}),
    ...(typeof propsRaw.allowWrap === 'boolean' ? { allowWrap: propsRaw.allowWrap } : {}),
    ...(typeof propsRaw.placeholderText === 'string'
      ? { placeholderText: propsRaw.placeholderText.slice(0, 80) }
      : {}),
    ...(propsRaw.dividerOrientation === 'horizontal' || propsRaw.dividerOrientation === 'vertical'
      ? { dividerOrientation: propsRaw.dividerOrientation }
      : {}),
    ...(sanitizedMenuLinks ? { menuLinks: sanitizedMenuLinks } : {}),
    ...(typeof propsRaw.showSubtitle === 'boolean' ? { showSubtitle: propsRaw.showSubtitle } : {}),
    ...(typeof propsRaw.showDescription === 'boolean'
      ? { showDescription: propsRaw.showDescription }
      : {}),
    ...(typeof propsRaw.showLogo === 'boolean' ? { showLogo: propsRaw.showLogo } : {}),
    ...(typeof propsRaw.showLanguageFlags === 'boolean'
      ? { showLanguageFlags: propsRaw.showLanguageFlags }
      : {}),
    ...(typeof propsRaw.adLabel === 'string' ? { adLabel: propsRaw.adLabel.slice(0, 60) } : {}),
    ...(propsRaw.buttonVariant === 'primary' ||
    propsRaw.buttonVariant === 'secondary' ||
    propsRaw.buttonVariant === 'outline'
      ? { buttonVariant: propsRaw.buttonVariant }
      : {})
  };

  const resolvedMinW =
    type === 'hamburger_menu' || type === 'notification_bell' ? Math.min(minW, 2) : minW;
  const resolvedMaxW = Math.max(maxW, type === 'site_title' ? 100 : maxW);

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : createUniqueHeaderId('el'),
    name:
      typeof raw.name === 'string' && raw.name.trim()
        ? raw.name.trim().slice(0, 80)
        : HEADER_ELEMENT_LIBRARY.find((m) => m.type === type)?.label || 'Header Element',
    type,
    rowId,
    columnId,
    ...(typeof raw.parentId === 'string' && raw.parentId.trim() ? { parentId: raw.parentId.trim() } : {}),
    locked: Boolean(raw.locked),
    zIndex: Math.round(clampNumber(raw.zIndex, 1, 200, 10)),
    lockAspectRatio: Boolean(raw.lockAspectRatio),
    minWidthPercent: resolvedMinW,
    maxWidthPercent: resolvedMaxW,
    minHeightPx: minH,
    maxHeightPx: maxH,
    layout: {
      desktop: clampElementResponsiveLayout(raw.layout?.desktop, resolvedMinW, resolvedMaxW, minH, maxH),
      tablet: clampElementResponsiveLayout(raw.layout?.tablet, resolvedMinW, resolvedMaxW, minH, maxH),
      mobile: clampElementResponsiveLayout(raw.layout?.mobile, resolvedMinW, resolvedMaxW, minH, maxH)
    },
    style,
    props
  };
};

export const normalizeVisualHeaderDesignConfig = (
  raw?: Partial<VisualHeaderDesignConfig> | null,
  designSettings?: Partial<WebsiteDesignSettings> | null
): VisualHeaderDesignConfig => {
  const fallback = createDefaultHeaderDesignerConfig(designSettings);
  if (!raw || typeof raw !== 'object') {
    return fallback;
  }

  const rawRows = Array.isArray(raw.rows) && raw.rows.length > 0 ? raw.rows.slice(0, MAX_HEADER_ROWS) : fallback.rows;
  const rows: HeaderDesignerRow[] = rawRows.map((r, rIdx) => {
    const rowColsRaw =
      Array.isArray(r?.columns) && r.columns.length > 0
        ? r.columns.slice(0, MAX_COLUMNS_PER_HEADER_ROW)
        : [createDefaultHeaderColumn({ name: 'Column 1', widthPercent: 100 })];

    const normalizedCols = rebalanceIfInvalidWidths(
      rowColsRaw.map((c, cIdx) =>
        createDefaultHeaderColumn({
          id: typeof c?.id === 'string' && c.id.trim() ? c.id.trim() : createUniqueHeaderId('hcol'),
          name:
            typeof c?.name === 'string' && c.name.trim()
              ? c.name.trim().slice(0, 60)
              : `Column ${cIdx + 1}`,
          widthPercent: clampNumber(c?.widthPercent, MIN_HEADER_COL_WIDTH_PERCENT, 100, 100),
          minHeightPx: clampNumber(c?.minHeightPx, 28, 320, 64),
          backgroundColor: sanitizeColorOrTransparent(c?.backgroundColor, 'transparent'),
          paddingPx: clampNumber(c?.paddingPx, 0, 32, 0),
          borderRadiusPx: clampNumber(c?.borderRadiusPx, 0, 32, 0)
        })
      )
    );

    return {
      id: typeof r?.id === 'string' && r.id.trim() ? r.id.trim() : createUniqueHeaderId('hrow'),
      name:
        typeof r?.name === 'string' && r.name.trim()
          ? r.name.trim().slice(0, 80)
          : `Header Section ${rIdx + 1}`,
      enabled: typeof r?.enabled === 'boolean' ? r.enabled : true,
      backgroundColor: sanitizeColorOrTransparent(r?.backgroundColor, 'transparent'),
      borderBottomColor: sanitizeColorOrTransparent(r?.borderBottomColor, '#e2e8f0'),
      borderBottomWidthPx: Math.round(clampNumber(r?.borderBottomWidthPx, 0, 8, 1)),
      columnGapPx: Math.round(clampNumber(r?.columnGapPx, 0, 48, 12)),
      stackOnMobile: typeof r?.stackOnMobile === 'boolean' ? r.stackOnMobile : false,
      paddingX: {
        desktop: Math.round(clampNumber(r?.paddingX?.desktop, 0, 120, 0)),
        tablet: Math.round(clampNumber(r?.paddingX?.tablet, 0, 80, 0)),
        mobile: Math.round(clampNumber(r?.paddingX?.mobile, 0, 48, 0))
      },
      paddingY: {
        desktop: Math.round(clampNumber(r?.paddingY?.desktop, 0, 48, 0)),
        tablet: Math.round(clampNumber(r?.paddingY?.tablet, 0, 48, 0)),
        mobile: Math.round(clampNumber(r?.paddingY?.mobile, 0, 48, 0))
      },
      heightPx: {
        desktop: Math.round(clampNumber(r?.heightPx?.desktop, 36, 360, 78)),
        tablet: Math.round(clampNumber(r?.heightPx?.tablet, 36, 360, 76)),
        mobile: Math.round(clampNumber(r?.heightPx?.mobile, 36, 360, 72))
      },
      visible: {
        desktop: typeof r?.visible?.desktop === 'boolean' ? r.visible.desktop : true,
        tablet: typeof r?.visible?.tablet === 'boolean' ? r.visible.tablet : true,
        mobile: typeof r?.visible?.mobile === 'boolean' ? r.visible.mobile : true
      },
      columns: normalizedCols
    };
  });

  const validRowIds = new Set(rows.map((r) => r.id));
  const columnsByRow = new Map<string, string[]>(
    rows.map((r) => [r.id, r.columns.map((c) => c.id)])
  );
  const fallbackRowId = rows[0].id;
  const fallbackColId = rows[0].columns[0].id;

  const rawElements = Array.isArray(raw.elements) ? raw.elements.slice(0, MAX_HEADER_ELEMENTS) : fallback.elements;
  const elements = rawElements
    .map((el) => normalizeHeaderElement(el, validRowIds, columnsByRow, fallbackRowId, fallbackColId))
    .filter((el): el is HeaderDesignerElement => el !== null);

  const validElementIds = new Set(elements.map((e) => e.id));
  const sanitizedElements = elements.map((el) => {
    if (el.parentId && (!validElementIds.has(el.parentId) || el.parentId === el.id)) {
      const { parentId: _removed, ...rest } = el;
      return rest as HeaderDesignerElement;
    }
    return el;
  });

  // One-time hydration for legacy/partial Header Designer configs (e.g. only category_nav stored in Firestore)
  // so Hamburger Menu, Website Name / Logo, and Notification Bell appear as independent editable elements.
  // Once mastheadElementsInitialized === true, intentional deletions or per-viewport hides are strictly respected.
  let finalRows = rows;
  let finalElements = sanitizedElements;
  if (raw.mastheadElementsInitialized !== true) {
    const missingHamburger = !finalElements.some((el) => el.type === 'hamburger_menu');
    const missingSiteTitle = !finalElements.some((el) => el.type === 'site_title');
    const missingNotificationBell = !finalElements.some((el) => el.type === 'notification_bell');

    if (missingHamburger || missingSiteTitle || missingNotificationBell) {
      const firstRow = finalRows[0];
      const firstRowHasMasthead = finalElements.some(
        (el) =>
          el.rowId === firstRow.id &&
          (el.type === 'hamburger_menu' ||
            el.type === 'site_title' ||
            el.type === 'notification_bell' ||
            el.type === 'logo')
      );
      const firstRowIsEmpty = !finalElements.some((el) => el.rowId === firstRow.id);

      let targetRowId = firstRow.id;
      let targetColId = firstRow.columns[0].id;

      if (firstRowIsEmpty || firstRowHasMasthead) {
        finalRows = finalRows.map((row, idx) => {
          if (idx !== 0) return row;
          const shouldRename =
            firstRowIsEmpty &&
            (row.name === 'Category Navigation Row' || row.name === 'Empty Row' || row.name === 'Header Section 1');
          return {
            ...row,
            name: shouldRename ? 'Main Masthead Row' : row.name,
            enabled: true,
            visible: { desktop: true, tablet: true, mobile: true },
            heightPx: {
              desktop: Math.max(row.heightPx.desktop, 74),
              tablet: Math.max(row.heightPx.tablet, 66),
              mobile: Math.max(row.heightPx.mobile, 58)
            },
            columns: row.columns.map((c, cIdx) =>
              cIdx === 0 ? { ...c, minHeightPx: Math.max(c.minHeightPx, 58) } : c
            )
          };
        });
      } else if (finalRows.length < MAX_HEADER_ROWS) {
        const mastheadRowId = validRowIds.has('hdr_row_masthead')
          ? createUniqueHeaderId('hdr_row_masthead')
          : 'hdr_row_masthead';
        const mastheadColId = 'hdr_col_masthead_main';
        const headerBorder = sanitizeColorOrTransparent(
          designSettings?.colors?.headerBorder || designSettings?.colors?.borderColor,
          '#e2e8f0'
        );
        const newMastheadRow: HeaderDesignerRow = {
          id: mastheadRowId,
          name: 'Main Masthead Row',
          enabled: true,
          backgroundColor: 'transparent',
          borderBottomColor: headerBorder === 'transparent' ? '#e2e8f0' : headerBorder,
          borderBottomWidthPx: 1,
          columnGapPx: 12,
          stackOnMobile: false,
          paddingX: { desktop: 0, tablet: 0, mobile: 0 },
          paddingY: { desktop: 0, tablet: 0, mobile: 0 },
          heightPx: { desktop: 78, tablet: 68, mobile: 60 },
          visible: { desktop: true, tablet: true, mobile: true },
          columns: [
            createDefaultHeaderColumn({
              id: mastheadColId,
              name: 'Masthead Canvas',
              widthPercent: 100,
              minHeightPx: 58
            })
          ]
        };
        finalRows = [newMastheadRow, ...finalRows];
        targetRowId = mastheadRowId;
        targetColId = mastheadColId;
      }

      const usedIds = new Set(finalElements.map((e) => e.id));
      const pickMastheadId = (preferred: string): string => {
        if (!usedIds.has(preferred)) {
          usedIds.add(preferred);
          return preferred;
        }
        const generated = createUniqueHeaderId('el');
        usedIds.add(generated);
        return generated;
      };

      const headerText = sanitizeHexColor(designSettings?.colors?.headerText, '#0f172a');
      const cardBg = sanitizeHexColor(designSettings?.colors?.cardBg, '#ffffff');
      const borderColor = sanitizeColorOrTransparent(
        designSettings?.colors?.headerBorder || designSettings?.colors?.borderColor,
        '#e2e8f0'
      );
      const seededMasthead: HeaderDesignerElement[] = [];

      if (missingHamburger) {
        seededMasthead.push({
          id: pickMastheadId('hdr_el_hamburger'),
          name: 'Menu Button (☰)',
          type: 'hamburger_menu',
          rowId: targetRowId,
          columnId: targetColId,
          locked: false,
          zIndex: 20,
          lockAspectRatio: false,
          minWidthPercent: 2,
          maxWidthPercent: 50,
          minHeightPx: 24,
          maxHeightPx: 120,
          layout: {
            desktop: { xPercent: 0, yPercent: 22, widthPercent: 4, heightPx: 42, visible: true },
            tablet: { xPercent: 0, yPercent: 18, widthPercent: 6.5, heightPx: 42, visible: true },
            mobile: { xPercent: 0, yPercent: 12, widthPercent: 12.5, heightPx: 44, visible: true }
          },
          style: createDefaultElementStyle({
            backgroundColor: cardBg,
            textColor: headerText,
            borderWidthPx: 1,
            borderColor,
            borderRadiusPx: 10,
            paddingPx: 4
          }),
          props: { text: 'Menu' }
        });
      }

      if (missingSiteTitle) {
        const hasLogoEl = finalElements.some((el) => el.type === 'logo');
        seededMasthead.push({
          id: pickMastheadId('hdr_el_site_title'),
          name: 'Website Name / Logo',
          type: 'site_title',
          rowId: targetRowId,
          columnId: targetColId,
          locked: false,
          zIndex: 15,
          lockAspectRatio: false,
          minWidthPercent: 8,
          maxWidthPercent: 100,
          minHeightPx: 24,
          maxHeightPx: 160,
          layout: {
            desktop: {
              xPercent: hasLogoEl ? 14 : 20,
              yPercent: 14,
              widthPercent: hasLogoEl ? 58 : 60,
              heightPx: 54,
              visible: true,
              textAlign: 'center'
            },
            tablet: {
              xPercent: hasLogoEl ? 18 : 16,
              yPercent: 12,
              widthPercent: hasLogoEl ? 64 : 68,
              heightPx: 48,
              visible: true,
              textAlign: 'center'
            },
            mobile: {
              xPercent: 15,
              yPercent: 10,
              widthPercent: 70,
              heightPx: 46,
              visible: true,
              fontSizePx: 16,
              textAlign: 'center',
              paddingPx: 2
            }
          },
          style: createDefaultElementStyle({
            backgroundColor: 'transparent',
            textColor: designSettings?.typography?.websiteNameColor || headerText,
            fontSizePx: clampNumber(designSettings?.typography?.websiteNameSize, 14, 48, 26),
            fontWeight: '800',
            textAlign: 'center',
            paddingPx: 2
          }),
          props: {
            showSubtitle: true,
            showDescription: false,
            showLogo: true,
            allowWrap: true
          }
        });
      }

      if (missingNotificationBell) {
        seededMasthead.push({
          id: pickMastheadId('hdr_el_notification_bell'),
          name: 'Notification Bell',
          type: 'notification_bell',
          rowId: targetRowId,
          columnId: targetColId,
          locked: false,
          zIndex: 22,
          lockAspectRatio: false,
          minWidthPercent: 2,
          maxWidthPercent: 50,
          minHeightPx: 24,
          maxHeightPx: 120,
          layout: {
            desktop: { xPercent: 96, yPercent: 22, widthPercent: 4, heightPx: 42, visible: true, textAlign: 'right' },
            tablet: { xPercent: 93.5, yPercent: 18, widthPercent: 6.5, heightPx: 42, visible: true, textAlign: 'right' },
            mobile: { xPercent: 87.5, yPercent: 12, widthPercent: 12.5, heightPx: 44, visible: true, textAlign: 'right' }
          },
          style: createDefaultElementStyle({
            backgroundColor: 'transparent',
            textColor: headerText,
            borderWidthPx: 1,
            borderColor,
            borderRadiusPx: 10,
            textAlign: 'right',
            paddingPx: 0
          }),
          props: {}
        });
      }

      finalElements = [...seededMasthead, ...finalElements].slice(0, MAX_HEADER_ELEMENTS);
    }
  }

  // One-time hydration to place the relocated Lesson Preparation plain-text link to the right
  // of Website Name in existing saved Header Designer configs. Once initialized, admin edits,
  // repositioning, renaming, hiding, or deletions are strictly preserved.
  if (raw.lessonPrepElementInitialized !== true && !finalElements.some((el) => el.type === 'lesson_prep')) {
    const headerText = sanitizeHexColor(designSettings?.colors?.headerText, '#0f172a');
    const siteTitleEl = finalElements.find((el) => el.type === 'site_title');
    const targetRowId =
      siteTitleEl?.rowId ||
      finalElements.find((el) => el.type === 'hamburger_menu' || el.type === 'notification_bell')?.rowId ||
      finalRows[0].id;
    const targetRow = finalRows.find((r) => r.id === targetRowId) || finalRows[0];
    const targetColId = siteTitleEl?.columnId || targetRow.columns[0].id;

    const existingIds = new Set(finalElements.map((e) => e.id));
    const lessonPrepId = existingIds.has('hdr_el_lesson_prep')
      ? createUniqueHeaderId('hdr_el_lesson_prep')
      : 'hdr_el_lesson_prep';

    const lpDesktopX = 47.5;
    const lpTabletX = 59.5;
    const lpMobileX = 62.5;

    if (siteTitleEl) {
      finalElements = finalElements.map((el) => {
        if (el.id !== siteTitleEl.id) return el;
        const dMaxW = Math.max(el.minWidthPercent, lpDesktopX - el.layout.desktop.xPercent - 1);
        const tMaxW = Math.max(el.minWidthPercent, lpTabletX - el.layout.tablet.xPercent - 1);
        const mMaxW = Math.max(el.minWidthPercent, lpMobileX - el.layout.mobile.xPercent - 1);
        return {
          ...el,
          layout: {
            desktop:
              el.layout.desktop.xPercent + el.layout.desktop.widthPercent > lpDesktopX - 0.5
                ? { ...el.layout.desktop, widthPercent: roundOne(Math.min(el.layout.desktop.widthPercent, dMaxW)) }
                : el.layout.desktop,
            tablet:
              el.layout.tablet.xPercent + el.layout.tablet.widthPercent > lpTabletX - 0.5
                ? { ...el.layout.tablet, widthPercent: roundOne(Math.min(el.layout.tablet.widthPercent, tMaxW)) }
                : el.layout.tablet,
            mobile:
              el.layout.mobile.xPercent + el.layout.mobile.widthPercent > lpMobileX - 0.5
                ? { ...el.layout.mobile, widthPercent: roundOne(Math.min(el.layout.mobile.widthPercent, mMaxW)) }
                : el.layout.mobile
          }
        };
      });
    }

    const lessonPrepEl: HeaderDesignerElement = {
      id: lessonPrepId,
      name: 'Lesson Preparation',
      type: 'lesson_prep',
      rowId: targetRow.id,
      columnId: targetColId,
      locked: false,
      zIndex: 18,
      lockAspectRatio: false,
      minWidthPercent: 6,
      maxWidthPercent: 60,
      minHeightPx: 20,
      maxHeightPx: 80,
      layout: {
        desktop: { xPercent: lpDesktopX, yPercent: 24, widthPercent: 18, heightPx: 36, visible: true, fontSizePx: 14, textAlign: 'left', paddingPx: 2 },
        tablet: { xPercent: lpTabletX, yPercent: 24, widthPercent: 28, heightPx: 36, visible: true, fontSizePx: 13, textAlign: 'left', paddingPx: 2 },
        mobile: { xPercent: lpMobileX, yPercent: 18, widthPercent: 25, heightPx: 40, visible: true, fontSizePx: 11, textAlign: 'left', paddingPx: 1 }
      },
      style: createDefaultElementStyle({
        backgroundColor: 'transparent',
        textColor: headerText,
        fontSizePx: 14,
        fontWeight: '600',
        textAlign: 'left',
        borderWidthPx: 0,
        borderRadiusPx: 0,
        paddingPx: 2
      }),
      props: {
        text: 'Lesson Preparation',
        href: 'create',
        allowWrap: true
      }
    };

    finalElements = [...finalElements, lessonPrepEl].slice(0, MAX_HEADER_ELEMENTS);
  }

  const mobileLayoutMode: MobileHeaderLayoutMode =
    raw.mobileLayoutMode === 'two-row' || raw.mobileLayoutMode === 'custom'
      ? raw.mobileLayoutMode
      : 'one-row';

  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : fallback.enabled,
    sticky: typeof raw.sticky === 'boolean' ? raw.sticky : fallback.sticky,
    snapToGrid: typeof raw.snapToGrid === 'boolean' ? raw.snapToGrid : fallback.snapToGrid,
    gridStepPercent: clampNumber(raw.gridStepPercent, 0.5, 10, fallback.gridStepPercent),
    backgroundColor: sanitizeColorOrTransparent(raw.backgroundColor, fallback.backgroundColor),
    borderBottomColor: sanitizeColorOrTransparent(raw.borderBottomColor, fallback.borderBottomColor),
    borderBottomWidthPx: Math.round(clampNumber(raw.borderBottomWidthPx, 0, 8, fallback.borderBottomWidthPx)),
    mobileLayoutMode,
    mobilePreviewWidthPx: Math.round(clampNumber(raw.mobilePreviewWidthPx, 320, 480, 390)),
    canvas: {
      desktop: normalizeCanvasBp(raw.canvas?.desktop, fallback.canvas.desktop, false),
      tablet: normalizeCanvasBp(raw.canvas?.tablet, fallback.canvas.tablet, false),
      mobile: normalizeCanvasBp(raw.canvas?.mobile, fallback.canvas.mobile, true)
    },
    rows: finalRows,
    elements: finalElements,
    mastheadElementsInitialized: true,
    lessonPrepElementInitialized: true,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : fallback.updatedAt,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : fallback.updatedBy
  };
};

function rebalanceIfInvalidWidths(columns: HeaderDesignerColumn[]): HeaderDesignerColumn[] {
  if (columns.length === 0) return [];
  if (columns.length === 1) return [{ ...columns[0], widthPercent: 100 }];
  const sum = columns.reduce((acc, c) => acc + c.widthPercent, 0);
  if (Math.abs(sum - 100) <= 0.5) return columns;
  let running = 0;
  return columns.map((col, idx) => {
    if (idx === columns.length - 1) {
      return {
        ...col,
        widthPercent: Math.max(MIN_HEADER_COL_WIDTH_PERCENT, roundOne(100 - running))
      };
    }
    const scaled = Math.max(MIN_HEADER_COL_WIDTH_PERCENT, roundOne((col.widthPercent / sum) * 100));
    running += scaled;
    return { ...col, widthPercent: scaled };
  });
}

// ==================== SESSION DRAFT STORAGE HELPERS ====================

const HEADER_DESIGNER_SESSION_DRAFT_KEY = 'isezerano_header_designer_session_draft_v1';

export const saveHeaderDesignerSessionDraft = (config: VisualHeaderDesignConfig): boolean => {
  if (typeof window === 'undefined') return false;
  const serialized = JSON.stringify(config);
  try {
    window.sessionStorage?.setItem(HEADER_DESIGNER_SESSION_DRAFT_KEY, serialized);
  } catch {
    // ignore sessionStorage quota errors
  }
  try {
    window.localStorage?.setItem(HEADER_DESIGNER_SESSION_DRAFT_KEY, serialized);
    return true;
  } catch {
    return false;
  }
};

export const loadHeaderDesignerSessionDraft = (): VisualHeaderDesignConfig | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      window.sessionStorage?.getItem(HEADER_DESIGNER_SESSION_DRAFT_KEY) ||
      window.localStorage?.getItem(HEADER_DESIGNER_SESSION_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const normalized = normalizeVisualHeaderDesignConfig(parsed);
    return stripTransientHeaderVideos(normalized, { stripInvalidEmptyVideos: true });
  } catch {
    return null;
  }
};

export const clearHeaderDesignerSessionDraft = (): void => {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage?.removeItem(HEADER_DESIGNER_SESSION_DRAFT_KEY);
    window.localStorage?.removeItem(HEADER_DESIGNER_SESSION_DRAFT_KEY);
  } catch {
    // ignore
  }
};

export const hasValidHeaderVideoSource = (el: HeaderDesignerElement): boolean => {
  if (el.type !== 'video') return true;
  const rawUrl = (el.props.videoUrl || '').trim();
  const rawEmbed = (el.props.videoEmbedUrl || '').trim();
  if (!rawUrl && !rawEmbed) return false;
  if (rawUrl.startsWith('blob:')) return false;
  const urlOk = rawUrl ? resolveSafeVideoInputUrl(rawUrl).valid : false;
  const embedOk = rawEmbed ? resolveSafeVideoInputUrl(rawEmbed).valid : false;
  return urlOk || embedOk;
};

export const findHeaderDesignerVideoProblem = (config: VisualHeaderDesignConfig): string | null => {
  if (!config || !Array.isArray(config.elements)) return null;
  for (const el of config.elements) {
    if (el.type !== 'video') continue;
    const rawUrl = (el.props.videoUrl || '').trim();
    const rawEmbed = (el.props.videoEmbedUrl || '').trim();
    if (rawUrl.startsWith('blob:')) {
      return `Cannot publish while video "${el.name}" still uses a temporary preview URL. Wait for the video upload to finish, paste a hosted Video URL, or delete it.`;
    }
    const urlOk = rawUrl ? resolveSafeVideoInputUrl(rawUrl).valid : false;
    const embedOk = rawEmbed ? resolveSafeVideoInputUrl(rawEmbed).valid : false;
    if (!urlOk && !embedOk) {
      return `Cannot publish: Video element "${el.name}" has no uploaded video or hosted Video URL. Upload a video file, enter a hosted HTTPS/YouTube/Vimeo URL in Video URL, or delete the empty video element before publishing.`;
    }
  }
  return null;
};

/**
 * Strips temporary in-flight `blob:` videos (and optionally broken empty videos)
 * before saving to session drafts, Undo stacks, or non-header Firestore settings publishes.
 */
export const stripTransientHeaderVideos = (
  config: VisualHeaderDesignConfig,
  options?: {
    excludeIds?: Set<string>;
    stripInvalidEmptyVideos?: boolean;
  }
): VisualHeaderDesignConfig => {
  const excludeIds = options?.excludeIds;
  const stripEmpty = Boolean(options?.stripInvalidEmptyVideos);
  return {
    ...config,
    elements: config.elements.filter((el) => {
      if (excludeIds && excludeIds.has(el.id)) return false;
      if (el.type !== 'video') return true;
      const rawUrl = (el.props.videoUrl || '').trim();
      if (rawUrl.startsWith('blob:')) return false;
      if (stripEmpty && !hasValidHeaderVideoSource(el)) return false;
      return true;
    })
  };
};

// ==================== CLIPBOARD & MEDIA SANITIZER ====================
export const ALLOWED_CLIPBOARD_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif'
]);

export const MAX_CLIPBOARD_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB matches storage.rules

export const ALLOWED_CLIPBOARD_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime'
]);

export const MAX_CLIPBOARD_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB ceiling for header clips

export const VIDEO_CLIPBOARD_REFERENCE_MESSAGE =
  'The clipboard provided only a file reference or temporary browser stream rather than the actual video file data, so the video could not be uploaded. Please click "Upload Video" (or drag & drop the video file onto the canvas) or click "Video URL" to paste a hosted HTTPS MP4/WebM or YouTube/Vimeo link.';

export interface ClipboardImageValidationResult {
  valid: boolean;
  mimeType?: string;
  extension?: 'png' | 'jpg' | 'webp' | 'gif';
  error?: string;
}

export interface ClipboardVideoValidationResult {
  valid: boolean;
  mimeType?: 'video/mp4' | 'video/webm' | 'video/quicktime';
  extension?: 'mp4' | 'webm' | 'mov';
  error?: string;
}

export interface ResolvedSafeVideoUrl {
  valid: boolean;
  sourceType?: 'direct' | 'embed';
  videoUrl?: string;
  videoEmbedUrl?: string;
  mimeType?: 'video/mp4' | 'video/webm' | 'video/quicktime';
  error?: string;
}

export type PastedClipboardBlock =
  | {
      kind: 'heading';
      text: string;
      runs: HeaderFormattedRun[];
      fontSizePx: number;
    }
  | {
      kind: 'text';
      text: string;
      runs: HeaderFormattedRun[];
    }
  | {
      kind: 'image';
      src: string;
      alt: string;
      isDataUri: boolean;
    }
  | {
      kind: 'video';
      src: string;
      sourceType: 'direct' | 'embed';
      embedUrl?: string;
      mimeType?: 'video/mp4' | 'video/webm' | 'video/quicktime';
      label: string;
      isDataUri?: boolean;
    };

const SAFE_RASTER_DATA_URI_REGEX = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i;
const SAFE_VIDEO_DATA_URI_REGEX = /^data:video\/(mp4|webm|quicktime);base64,[A-Za-z0-9+/=\s]+$/i;
export const FIRESTORE_VIDEO_URI_REGEX = /^firestore-video:\/\/(hdr_media_[a-zA-Z0-9_-]{4,80})$/;

export const isFirestoreVideoUri = (rawUrl: string | null | undefined): boolean =>
  typeof rawUrl === 'string' && FIRESTORE_VIDEO_URI_REGEX.test(rawUrl.trim());

export const extractFirestoreVideoDocId = (rawUrl: string | null | undefined): string | null => {
  if (typeof rawUrl !== 'string') return null;
  const match = rawUrl.trim().match(FIRESTORE_VIDEO_URI_REGEX);
  return match ? match[1] : null;
};

/**
 * Validates raster image File/Blob objects from clipboard, file input, or drag-and-drop.
 * Explicitly blocks SVG (can embed JS), non-image files, empty payloads, and oversized payloads.
 */
export const validateClipboardImageFile = (file: File | Blob): ClipboardImageValidationResult => {
  if (!file || typeof file.size !== 'number') {
    return { valid: false, error: 'Invalid image payload.' };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'The pasted image is empty.' };
  }
  if (file.size > MAX_CLIPBOARD_IMAGE_BYTES) {
    return { valid: false, error: 'Image exceeds the 10 MB maximum upload limit.' };
  }

  let mime = (file.type || '').toLowerCase().split(';')[0].trim();
  if (!mime && 'name' in file && typeof (file as File).name === 'string') {
    const lowerName = (file as File).name.toLowerCase();
    if (lowerName.endsWith('.png')) mime = 'image/png';
    else if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) mime = 'image/jpeg';
    else if (lowerName.endsWith('.webp')) mime = 'image/webp';
    else if (lowerName.endsWith('.gif')) mime = 'image/gif';
  }

  if (!ALLOWED_CLIPBOARD_IMAGE_MIMES.has(mime)) {
    return {
      valid: false,
      error: `Unsupported image format (${mime || 'unknown'}). Only PNG, JPEG, WebP, and GIF images are allowed.`
    };
  }

  const extension: 'png' | 'jpg' | 'webp' | 'gif' =
    mime === 'image/png'
      ? 'png'
      : mime === 'image/webp'
      ? 'webp'
      : mime === 'image/gif'
      ? 'gif'
      : 'jpg';

  return { valid: true, mimeType: mime, extension };
};

/**
 * Validates video File/Blob payloads from file upload, drag-and-drop, or OS file clipboard.
 * Restricts formats to lightweight web-playable MP4, WebM, and MOV up to 25 MB.
 */
export const validateClipboardVideoFile = (file: File | Blob): ClipboardVideoValidationResult => {
  if (!file || typeof file.size !== 'number') {
    return { valid: false, error: 'Invalid video file payload.' };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'The selected video file is empty.' };
  }
  if (file.size > MAX_CLIPBOARD_VIDEO_BYTES) {
    return {
      valid: false,
      error:
        'Video exceeds the 25 MB limit. For fast header autoplay, upload a lightweight 5–15 second MP4 or WebM clip under 10 MB.'
    };
  }

  let mime = (file.type || '').toLowerCase().split(';')[0].trim();
  const fileName = 'name' in file && typeof (file as File).name === 'string' ? (file as File).name.toLowerCase() : '';
  if (!mime && fileName) {
    if (fileName.endsWith('.mp4') || fileName.endsWith('.m4v')) mime = 'video/mp4';
    else if (fileName.endsWith('.webm')) mime = 'video/webm';
    else if (fileName.endsWith('.mov')) mime = 'video/quicktime';
  }

  if (!ALLOWED_CLIPBOARD_VIDEO_MIMES.has(mime)) {
    return {
      valid: false,
      error: `Unsupported video format (${mime || 'unknown'}). Allowed header video formats: MP4, WebM, and MOV.`
    };
  }

  const typedMime = mime as 'video/mp4' | 'video/webm' | 'video/quicktime';
  const extension: 'mp4' | 'webm' | 'mov' =
    typedMime === 'video/webm' ? 'webm' : typedMime === 'video/quicktime' ? 'mov' : 'mp4';

  return { valid: true, mimeType: typedMime, extension };
};

const isDirectVideoPathnameOrMediaUrl = (parsed: URL, decodedPath: string): boolean => {
  if (/\.(mp4|webm|mov|m4v|ogv)$/i.test(decodedPath)) {
    return true;
  }
  const fullLower = parsed.toString().toLowerCase();
  if (
    parsed.hostname.toLowerCase().includes('firebasestorage.googleapis.com') &&
    /\.(mp4|webm|mov|m4v)([?&]|$)/i.test(fullLower)
  ) {
    return true;
  }
  const respType = (
    parsed.searchParams.get('response-content-type') ||
    parsed.searchParams.get('mime') ||
    ''
  ).toLowerCase();
  if (
    respType === 'video/mp4' ||
    respType === 'video/webm' ||
    respType === 'video/quicktime'
  ) {
    return true;
  }
  if (/\/video\/upload\//i.test(decodedPath) || parsed.searchParams.get('format') === 'mp4') {
    return true;
  }
  return false;
};

/**
 * Validates and normalizes direct MP4/WebM/MOV video URLs, Firestore persisted video URIs,
 * and allowlisted YouTube/Vimeo embed URLs.
 * Rejects javascript:, vbscript:, data:, svg, file:, blob:, and ordinary HTML webpage URLs.
 */
export const resolveSafeVideoInputUrl = (rawUrl: string | null | undefined): ResolvedSafeVideoUrl => {
  if (typeof rawUrl !== 'string') {
    return { valid: false, error: 'Please enter a valid video URL.' };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Video URL is required.' };
  }

  if (FIRESTORE_VIDEO_URI_REGEX.test(trimmed)) {
    return {
      valid: true,
      sourceType: 'direct',
      videoUrl: trimmed
    };
  }

  const compact = trimmed.replace(/[\u0000-\u0020\u007F]+/g, '');
  if (/^(javascript|vbscript|data|file|blob):/i.test(compact)) {
    return { valid: false, error: 'Unsafe or temporary URL scheme is not allowed.' };
  }

  // Allow root-relative hosted media paths strictly ending with a video extension (e.g. /media/promo.mp4)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    const cleanRel = sanitizeSafeColumnUrl(trimmed, false);
    if (!cleanRel) return { valid: false, error: 'Invalid video path.' };
    const lowerRel = cleanRel.toLowerCase().split(/[?#]/)[0];
    if (!/\.(mp4|webm|mov|m4v|ogv)$/i.test(lowerRel)) {
      return {
        valid: false,
        error: 'Video path must point directly to an MP4, WebM, or MOV video file.'
      };
    }
    const mime: 'video/mp4' | 'video/webm' | 'video/quicktime' = lowerRel.endsWith('.webm')
      ? 'video/webm'
      : lowerRel.endsWith('.mov')
      ? 'video/quicktime'
      : 'video/mp4';
    return { valid: true, sourceType: 'direct', videoUrl: cleanRel, mimeType: mime };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Please enter a full https:// video URL.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Only HTTPS or HTTP video URLs are supported.' };
  }

  const host = parsed.hostname.toLowerCase();

  // 1. Safe YouTube links -> privacy-enhanced muted-autoplay embed
  let youtubeId = '';
  if (host === 'youtu.be') {
    youtubeId = parsed.pathname.split('/').filter(Boolean)[0] || '';
  } else if (
    host === 'www.youtube.com' ||
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'www.youtube-nocookie.com' ||
    host === 'youtube-nocookie.com'
  ) {
    if (parsed.pathname === '/watch') {
      youtubeId = parsed.searchParams.get('v') || '';
    } else if (
      parsed.pathname.startsWith('/embed/') ||
      parsed.pathname.startsWith('/shorts/') ||
      parsed.pathname.startsWith('/live/')
    ) {
      youtubeId = parsed.pathname.split('/')[2] || '';
    }
  }
  if (youtubeId && /^[a-zA-Z0-9_-]{6,20}$/.test(youtubeId)) {
    const embedUrl = `https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&mute=1&loop=1&playlist=${youtubeId}&playsinline=1&rel=0&modestbranding=1`;
    return {
      valid: true,
      sourceType: 'embed',
      videoUrl: trimmed,
      videoEmbedUrl: embedUrl
    };
  }

  // 2. Safe Vimeo links -> muted background/autoplay player embed
  let vimeoId = '';
  if (host === 'vimeo.com' || host === 'www.vimeo.com' || host === 'player.vimeo.com') {
    const match = parsed.pathname.match(/\/(?:video\/|channels\/[^/]+\/)?(\d{5,15})/);
    if (match) vimeoId = match[1];
  }
  if (vimeoId) {
    const embedUrl = `https://player.vimeo.com/video/${vimeoId}?autoplay=1&muted=1&loop=1&playsinline=1&background=1`;
    return {
      valid: true,
      sourceType: 'embed',
      videoUrl: trimmed,
      videoEmbedUrl: embedUrl
    };
  }

  // 3. Direct hosted video file or Firebase Storage video URL (rejects ordinary HTML webpages)
  const safeCleanUrl = sanitizeSafeColumnUrl(trimmed, false);
  if (!safeCleanUrl) {
    return { valid: false, error: 'URL did not pass safety validation.' };
  }
  let decodedPath = parsed.pathname.toLowerCase();
  try {
    decodedPath = decodeURIComponent(parsed.pathname).toLowerCase();
  } catch {
    // keep undecoded path
  }
  if (!isDirectVideoPathnameOrMediaUrl(parsed, decodedPath)) {
    return {
      valid: false,
      error:
        'URL must point directly to an MP4, WebM, or MOV video file, or be a YouTube/Vimeo link.'
    };
  }
  const mimeType: 'video/mp4' | 'video/webm' | 'video/quicktime' = decodedPath.endsWith('.webm')
    ? 'video/webm'
    : decodedPath.endsWith('.mov')
    ? 'video/quicktime'
    : 'video/mp4';

  return {
    valid: true,
    sourceType: 'direct',
    videoUrl: safeCleanUrl,
    mimeType
  };
};

export const looksLikeVideoUrl = (rawText: string): boolean => {
  const trimmed = rawText.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  if (FIRESTORE_VIDEO_URI_REGEX.test(trimmed)) return true;
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (/\.(mp4|webm|mov|m4v|ogv)([?#].*)?$/i.test(trimmed)) return true;
  if (/firebasestorage\.googleapis\.com\/.*\.(mp4|webm|mov|m4v)/i.test(trimmed)) return true;
  if (/[?&](?:response-content-type|mime)=video(?:%2f|\/)(?:mp4|webm|quicktime)/i.test(trimmed)) {
    return true;
  }
  if (/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch|shorts|embed|live)|youtu\.be\/|youtube-nocookie\.com\/embed\/|vimeo\.com\/(?:channels\/[^/]+\/)?\d+|player\.vimeo\.com\/video\/\d+)/i.test(trimmed)) {
    return true;
  }
  return false;
};

/**
 * Detects whether clipboard text/URI-list is ONLY a local file path, bare filename,
 * or temporary blob:/file: reference rather than actual uploadable video data or a hosted HTTPS URL.
 */
export const detectVideoClipboardReference = (rawValue: string | null | undefined): string | null => {
  if (typeof rawValue !== 'string') return null;
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  const firstLine =
    trimmed
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0 && !line.startsWith('#')) || trimmed;

  const compact = firstLine.replace(/[\u0000-\u0020\u007F]+/g, '');
  if (/^blob:/i.test(compact)) {
    return VIDEO_CLIPBOARD_REFERENCE_MESSAGE;
  }
  if (/^file:/i.test(compact)) {
    return VIDEO_CLIPBOARD_REFERENCE_MESSAGE;
  }

  const videoFileExtRegex = /\.(mp4|webm|mov|m4v|mkv|avi|wmv|flv|3gp|ogv)(?:["']?)$/i;
  const unquoted = firstLine.replace(/^["']|["']$/g, '').trim();

  // Windows path (C:\...\clip.mp4 or \\server\share\clip.mp4)
  if ((/^[a-zA-Z]:[\\/]/.test(unquoted) || /^\\\\/.test(unquoted)) && videoFileExtRegex.test(unquoted)) {
    return VIDEO_CLIPBOARD_REFERENCE_MESSAGE;
  }
  // POSIX local path (/Users/.../clip.mp4, /home/.../clip.mp4, /storage/.../clip.mp4, ~/Videos/clip.mp4)
  if ((/^\/(Users|home|var|tmp|mnt|media|storage|Volumes|sdcard)\//i.test(unquoted) || /^~\//.test(unquoted)) && videoFileExtRegex.test(unquoted)) {
    return VIDEO_CLIPBOARD_REFERENCE_MESSAGE;
  }
  // Bare video filename copied without path (e.g. "clip.mp4" or "My Promo Clip.mp4")
  if (
    !/[\r\n]/.test(unquoted) &&
    unquoted.length <= 180 &&
    !/^(?:https?:|\/\/|\/)/i.test(unquoted) &&
    !/[.!?]\s/.test(unquoted) &&
    videoFileExtRegex.test(unquoted)
  ) {
    return VIDEO_CLIPBOARD_REFERENCE_MESSAGE;
  }

  return null;
};

/**
 * Sanitizes URLs extracted from clipboard HTML or image attributes.
 * Blocks javascript:, vbscript:, data:text/html, and SVG data URIs.
 */
export const sanitizeClipboardUrl = (
  rawUrl: string | null | undefined,
  allowSafeRasterDataImage = false
): string => {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  const compact = trimmed.replace(/[\u0000-\u0020\u007F]+/g, '');
  if (/^(javascript|vbscript|file|blob):/i.test(compact)) {
    return '';
  }

  if (compact.toLowerCase().startsWith('data:')) {
    if (allowSafeRasterDataImage && SAFE_RASTER_DATA_URI_REGEX.test(compact)) {
      return compact.length <= 4_500_000 ? compact : '';
    }
    return '';
  }

  return sanitizeSafeColumnUrl(trimmed, false);
};

/**
 * Converts a safe raster data URI (`data:image/png;base64,...`) into a File object
 * so pasted HTML embedded images can also be securely uploaded to Firebase Storage.
 */
export const dataUriToImageFile = (dataUri: string, baseName = 'pasted-image'): File | null => {
  if (!SAFE_RASTER_DATA_URI_REGEX.test(dataUri.trim())) return null;
  const commaIdx = dataUri.indexOf(',');
  if (commaIdx < 0) return null;
  const header = dataUri.slice(0, commaIdx);
  const b64 = dataUri.slice(commaIdx + 1).replace(/\s+/g, '');
  const mimeMatch = header.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64$/i);
  if (!mimeMatch) return null;
  const mime = mimeMatch[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : mimeMatch[1].toLowerCase();
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : mime === 'image/gif' ? 'gif' : 'jpg';

  try {
    const binStr = atob(b64);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i += 1) {
      bytes[i] = binStr.charCodeAt(i);
    }
    return new File([bytes], `${baseName}-${Date.now()}.${ext}`, { type: mime });
  } catch {
    return null;
  }
};

/**
 * Converts a safe video data URI (`data:video/mp4;base64,...`, WebM, QuickTime <= 25 MB)
 * into a File object for real upload to Firebase Storage.
 */
export const dataUriToVideoFile = (dataUri: string, baseName = 'pasted-video'): File | null => {
  const trimmed = dataUri.trim();
  if (!SAFE_VIDEO_DATA_URI_REGEX.test(trimmed)) return null;
  const commaIdx = trimmed.indexOf(',');
  if (commaIdx < 0) return null;
  const header = trimmed.slice(0, commaIdx);
  const b64 = trimmed.slice(commaIdx + 1).replace(/\s+/g, '');
  if (b64.length > 35_000_000) return null;
  const mimeMatch = header.match(/^data:(video\/(?:mp4|webm|quicktime));base64$/i);
  if (!mimeMatch) return null;
  const mime = mimeMatch[1].toLowerCase() as 'video/mp4' | 'video/webm' | 'video/quicktime';
  const ext = mime === 'video/webm' ? 'webm' : mime === 'video/quicktime' ? 'mov' : 'mp4';

  try {
    const binStr = atob(b64);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i += 1) {
      bytes[i] = binStr.charCodeAt(i);
    }
    if (bytes.length === 0 || bytes.length > MAX_CLIPBOARD_VIDEO_BYTES) {
      return null;
    }
    return new File([bytes], `${baseName}-${Date.now()}.${ext}`, { type: mime });
  } catch {
    return null;
  }
};

const DANGEROUS_TAG_NAMES = new Set([
  'SCRIPT',
  'STYLE',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'APPLET',
  'FORM',
  'INPUT',
  'TEXTAREA',
  'SELECT',
  'BUTTON',
  'SVG',
  'MATH',
  'LINK',
  'META',
  'BASE',
  'NOSCRIPT',
  'TEMPLATE',
  'FRAME',
  'FRAMESET'
]);

const HEADING_FONT_SIZE: Record<string, number> = {
  H1: 24,
  H2: 20,
  H3: 18,
  H4: 16,
  H5: 15,
  H6: 14
};

const BLOCK_TAG_NAMES = new Set([
  'P',
  'DIV',
  'SECTION',
  'ARTICLE',
  'HEADER',
  'FOOTER',
  'ASIDE',
  'FIGURE',
  'FIGCAPTION',
  'BLOCKQUOTE',
  'LI',
  'TR',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6'
]);

interface InlineFormatFlags {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  href?: string;
}

const mergeFormattedRuns = (runs: HeaderFormattedRun[]): HeaderFormattedRun[] => {
  const cleaned: HeaderFormattedRun[] = [];
  for (const run of runs) {
    if (!run.text) continue;
    const prev = cleaned[cleaned.length - 1];
    if (
      prev &&
      Boolean(prev.bold) === Boolean(run.bold) &&
      Boolean(prev.italic) === Boolean(run.italic) &&
      Boolean(prev.underline) === Boolean(run.underline) &&
      (prev.href || '') === (run.href || '')
    ) {
      prev.text += run.text;
    } else {
      cleaned.push({ ...run });
    }
  }
  return cleaned;
};

export interface SanitizedHtmlResult {
  blocks: PastedClipboardBlock[];
  rejectedReasons: string[];
}

const extractVideoBlockOrReason = (
  el: Element
): { block?: PastedClipboardBlock; rejectedReason?: string } => {
  const rawVidSrc = (
    el.getAttribute('src') ||
    el.getAttribute('data-src') ||
    el.querySelector('source[src]')?.getAttribute('src') ||
    el.querySelector('source[data-src]')?.getAttribute('data-src') ||
    ''
  ).trim();

  if (!rawVidSrc) {
    return { rejectedReason: VIDEO_CLIPBOARD_REFERENCE_MESSAGE };
  }

  const compact = rawVidSrc.replace(/[\u0000-\u0020\u007F]+/g, '');
  const dataMimeMatch = compact.match(/^data:(video\/(?:mp4|webm|quicktime));base64,/i);
  if (dataMimeMatch && SAFE_VIDEO_DATA_URI_REGEX.test(compact)) {
    const mimeType = dataMimeMatch[1].toLowerCase() as 'video/mp4' | 'video/webm' | 'video/quicktime';
    return {
      block: {
        kind: 'video',
        src: compact,
        sourceType: 'direct',
        mimeType,
        label: (el.getAttribute('title') || el.getAttribute('aria-label') || 'Pasted Video').slice(0, 60),
        isDataUri: true
      }
    };
  }

  const refMsg = detectVideoClipboardReference(rawVidSrc);
  if (refMsg) {
    return { rejectedReason: refMsg };
  }

  const resolvedVid = resolveSafeVideoInputUrl(rawVidSrc);
  if (resolvedVid.valid) {
    return {
      block: {
        kind: 'video',
        src: resolvedVid.videoUrl || '',
        sourceType: resolvedVid.sourceType || 'direct',
        embedUrl: resolvedVid.videoEmbedUrl,
        mimeType: resolvedVid.mimeType,
        label: (el.getAttribute('title') || el.getAttribute('aria-label') || 'Pasted Video').slice(0, 60)
      }
    };
  }

  return { rejectedReason: resolvedVid.error || VIDEO_CLIPBOARD_REFERENCE_MESSAGE };
};

/**
 * Parses untrusted clipboard HTML into React-safe structured blocks AND collects
 * explicit rejection explanations (e.g. `<video src="blob:...">` stream references).
 */
export const sanitizePastedHtmlDetailed = (rawHtml: string): SanitizedHtmlResult => {
  if (typeof rawHtml !== 'string' || !rawHtml.trim()) {
    return { blocks: [], rejectedReasons: [] };
  }
  const ParserCtor =
    typeof DOMParser !== 'undefined'
      ? DOMParser
      : typeof window !== 'undefined' && typeof window.DOMParser !== 'undefined'
      ? window.DOMParser
      : undefined;
  if (!ParserCtor) {
    const plain = rawHtml.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    return {
      blocks: plain ? [{ kind: 'text', text: plain, runs: [{ text: plain }] }] : [],
      rejectedReasons: []
    };
  }

  const parser = new ParserCtor();
  const doc = parser.parseFromString(rawHtml, 'text/html');
  const blocks: PastedClipboardBlock[] = [];
  const rejectedReasons: string[] = [];
  let pendingRuns: HeaderFormattedRun[] = [];

  const pushRejectedReason = (reason?: string) => {
    if (reason && !rejectedReasons.includes(reason)) {
      rejectedReasons.push(reason);
    }
  };

  const flushPendingText = () => {
    const merged = mergeFormattedRuns(pendingRuns);
    pendingRuns = [];
    const text = merged.map((r) => r.text).join('').replace(/\s+/g, ' ').trim();
    if (!text) return;
    blocks.push({ kind: 'text', text: text.slice(0, 500), runs: merged });
  };

  const collectInlineRuns = (node: Node, inherited: InlineFormatFlags, out: HeaderFormattedRun[]): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      const val = (node.textContent || '').replace(/[\r\n\t]+/g, ' ');
      if (val) {
        out.push({
          text: val,
          ...(inherited.bold ? { bold: true } : {}),
          ...(inherited.italic ? { italic: true } : {}),
          ...(inherited.underline ? { underline: true } : {}),
          ...(inherited.href ? { href: inherited.href } : {})
        });
      }
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    const tag = el.tagName.toUpperCase();
    if (DANGEROUS_TAG_NAMES.has(tag)) return;

    if (tag === 'BR') {
      out.push({ text: ' ', ...inherited });
      return;
    }

    if (tag === 'VIDEO') {
      const vidRes = extractVideoBlockOrReason(el);
      if (vidRes.block) {
        flushPendingText();
        blocks.push(vidRes.block);
      } else {
        pushRejectedReason(vidRes.rejectedReason);
      }
      return;
    }

    if (tag === 'IMG') {
      const safeSrc = sanitizeClipboardUrl(el.getAttribute('src'), true);
      if (safeSrc) {
        flushPendingText();
        blocks.push({
          kind: 'image',
          src: safeSrc,
          alt: (el.getAttribute('alt') || '').trim().slice(0, 120) || 'Pasted Image',
          isDataUri: safeSrc.toLowerCase().startsWith('data:')
        });
      }
      return;
    }

    const nextFlags: InlineFormatFlags = { ...inherited };
    if (tag === 'B' || tag === 'STRONG') nextFlags.bold = true;
    if (tag === 'I' || tag === 'EM') nextFlags.italic = true;
    if (tag === 'U') nextFlags.underline = true;
    if (tag === 'A') {
      const safeHref = sanitizeClipboardUrl(el.getAttribute('href'), false);
      if (safeHref) {
        nextFlags.href = safeHref;
      }
    }

    const children = Array.from(el.childNodes);
    for (const child of children) {
      collectInlineRuns(child, nextFlags, out);
    }
  };

  const walkNode = (node: Node): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = (node.textContent || '').replace(/[\r\n\t]+/g, ' ');
      if (txt.trim()) {
        pendingRuns.push({ text: txt });
      }
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const el = node as Element;
    const tag = el.tagName.toUpperCase();
    if (DANGEROUS_TAG_NAMES.has(tag)) return;

    if (tag === 'VIDEO') {
      flushPendingText();
      const vidRes = extractVideoBlockOrReason(el);
      if (vidRes.block) {
        blocks.push(vidRes.block);
      } else {
        pushRejectedReason(vidRes.rejectedReason);
      }
      return;
    }

    if (tag === 'IMG') {
      flushPendingText();
      const safeSrc = sanitizeClipboardUrl(el.getAttribute('src'), true);
      if (safeSrc) {
        blocks.push({
          kind: 'image',
          src: safeSrc,
          alt: (el.getAttribute('alt') || '').trim().slice(0, 120) || 'Pasted Image',
          isDataUri: safeSrc.toLowerCase().startsWith('data:')
        });
      }
      return;
    }

    if (HEADING_FONT_SIZE[tag]) {
      flushPendingText();
      const runs: HeaderFormattedRun[] = [];
      collectInlineRuns(el, { bold: true }, runs);
      const merged = mergeFormattedRuns(runs);
      const headingText = merged.map((r) => r.text).join('').replace(/\s+/g, ' ').trim();
      if (headingText) {
        blocks.push({
          kind: 'heading',
          text: headingText.slice(0, 200),
          runs: merged,
          fontSizePx: HEADING_FONT_SIZE[tag]
        });
      }
      return;
    }

    if (BLOCK_TAG_NAMES.has(tag)) {
      const hasSubBlocks =
        Array.from(el.children).some((c) => {
          const ct = c.tagName.toUpperCase();
          return (
            BLOCK_TAG_NAMES.has(ct) ||
            Boolean(HEADING_FONT_SIZE[ct]) ||
            ct === 'IMG' ||
            ct === 'VIDEO'
          );
        }) || Boolean(el.querySelector('video, img'));
      if (hasSubBlocks) {
        flushPendingText();
        Array.from(el.childNodes).forEach(walkNode);
        flushPendingText();
        return;
      }

      flushPendingText();
      const runs: HeaderFormattedRun[] = [];
      collectInlineRuns(el, {}, runs);
      const merged = mergeFormattedRuns(runs);
      const blockText = merged.map((r) => r.text).join('').replace(/\s+/g, ' ').trim();
      if (blockText) {
        blocks.push({
          kind: 'text',
          text: blockText.slice(0, 500),
          runs: merged
        });
      }
      return;
    }

    const inlineRuns: HeaderFormattedRun[] = [];
    collectInlineRuns(el, {}, inlineRuns);
    if (inlineRuns.length > 0) {
      pendingRuns.push(...inlineRuns);
    }
  };

  Array.from(doc.body.childNodes).forEach(walkNode);
  flushPendingText();

  return { blocks: blocks.slice(0, 8), rejectedReasons };
};

/**
 * Parses and sanitizes untrusted clipboard HTML into pure React-safe structured blocks
 * (headings, rich formatted text runs with safe links, and separate validated image/video elements).
 * Strips all scripts, event handlers, SVGs, iframes, and unsafe URLs.
 */
export const sanitizePastedHtmlToBlocks = (rawHtml: string): PastedClipboardBlock[] =>
  sanitizePastedHtmlDetailed(rawHtml).blocks;

export interface ParsedClipboardPayload {
  imageFiles: File[];
  videoFiles: File[];
  blocks: PastedClipboardBlock[];
  rejectedReasons: string[];
}

export const HEADER_CLIPBOARD_MARKER_PREFIX = 'ISEZERANO_HEADER_EL_CLIPBOARD:';

/**
 * Extracts validated images, videos, sanitized HTML rich blocks, or plain text from a ClipboardEvent's DataTransfer.
 */
export const extractClipboardPayloadFromDataTransfer = (
  dt: DataTransfer | null | undefined
): ParsedClipboardPayload => {
  const result: ParsedClipboardPayload = {
    imageFiles: [],
    videoFiles: [],
    blocks: [],
    rejectedReasons: []
  };
  if (!dt) return result;

  const pushRejected = (reason?: string) => {
    if (reason && !result.rejectedReasons.includes(reason)) {
      result.rejectedReasons.push(reason);
    }
  };

  // 1. Inspect binary clipboard items/files first
  const seenFileSignatures = new Set<string>();
  let sawBlockedFileItem = false;
  let blockedFileWasVideo = false;

  const addCandidateFile = (file: File | null) => {
    if (!file) return;
    const sig = `${file.name}:${file.size}:${file.type}`;
    if (seenFileSignatures.has(sig)) return;
    seenFileSignatures.add(sig);

    const lowerType = (file.type || '').toLowerCase().split(';')[0].trim();
    const lowerName = (file.name || '').toLowerCase();
    const looksLikeVideo =
      lowerType.startsWith('video/') ||
      /\.(mp4|webm|mov|m4v|mkv|avi|wmv|flv|3gp|ogv)$/i.test(lowerName);

    if (looksLikeVideo) {
      const vidVal = validateClipboardVideoFile(file);
      if (vidVal.valid) {
        const normalizedVid = file.name
          ? file
          : new File([file], `pasted-video-${Date.now()}.${vidVal.extension || 'mp4'}`, {
              type: vidVal.mimeType || 'video/mp4'
            });
        result.videoFiles.push(normalizedVid);
      } else if (vidVal.error) {
        pushRejected(vidVal.error);
      }
      return;
    }

    const validation = validateClipboardImageFile(file);
    if (validation.valid) {
      const normalizedFile = file.name
        ? file
        : new File([file], `pasted-image-${Date.now()}.${validation.extension || 'png'}`, {
            type: validation.mimeType || 'image/png'
          });
      result.imageFiles.push(normalizedFile);
    } else if (validation.error) {
      pushRejected(validation.error);
    }
  };

  if (dt.items && dt.items.length > 0) {
    for (let i = 0; i < dt.items.length; i += 1) {
      const item = dt.items[i];
      if (item.kind === 'file') {
        const extracted = item.getAsFile();
        if (extracted) {
          addCandidateFile(extracted);
        } else {
          sawBlockedFileItem = true;
          if ((item.type || '').toLowerCase().startsWith('video/')) {
            blockedFileWasVideo = true;
          }
        }
      }
    }
  }
  if (dt.files && dt.files.length > 0) {
    for (let i = 0; i < dt.files.length; i += 1) {
      addCandidateFile(dt.files[i]);
    }
  }

  // 2. Inspect text/html, text/uri-list, and text/plain
  const html = dt.getData ? dt.getData('text/html') : '';
  const uriList = dt.getData ? dt.getData('text/uri-list') : '';
  const plain = dt.getData ? dt.getData('text/plain') : '';

  if (plain && plain.startsWith(HEADER_CLIPBOARD_MARKER_PREFIX)) {
    return result;
  }

  if (html && html.trim()) {
    const htmlRes = sanitizePastedHtmlDetailed(html);
    for (const reason of htmlRes.rejectedReasons) {
      pushRejected(reason);
    }
    for (const blk of htmlRes.blocks) {
      if (blk.kind === 'image' && result.imageFiles.length > 0 && htmlRes.blocks.length === 1) {
        continue;
      }
      if (blk.kind === 'video' && result.videoFiles.length > 0 && htmlRes.blocks.length === 1) {
        continue;
      }
      result.blocks.push(blk);
    }
  }

  const uriFirstLine =
    (uriList || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.length > 0 && !l.startsWith('#')) || '';

  // Check if HTML resolved solely to a single text/link block representing a video URL or file reference
  if (
    result.imageFiles.length === 0 &&
    result.videoFiles.length === 0 &&
    result.blocks.length === 1 &&
    (result.blocks[0].kind === 'text' || result.blocks[0].kind === 'heading')
  ) {
    const onlyBlock = result.blocks[0];
    const linkHref = onlyBlock.runs.find((r) => Boolean(r.href))?.href || '';
    const refCandidate =
      detectVideoClipboardReference(uriFirstLine) ||
      detectVideoClipboardReference(plain?.trim()) ||
      detectVideoClipboardReference(onlyBlock.text) ||
      detectVideoClipboardReference(linkHref);
    if (refCandidate) {
      result.blocks = [];
      pushRejected(refCandidate);
      return result;
    }

    const vidCandidate = [uriFirstLine, plain?.trim() || '', linkHref, onlyBlock.text.trim()].find(
      (c) => c && looksLikeVideoUrl(c)
    );
    if (vidCandidate) {
      const resolvedVid = resolveSafeVideoInputUrl(vidCandidate);
      if (resolvedVid.valid) {
        result.blocks = [
          {
            kind: 'video',
            src: resolvedVid.videoUrl || vidCandidate,
            sourceType: resolvedVid.sourceType || 'direct',
            embedUrl: resolvedVid.videoEmbedUrl,
            mimeType: resolvedVid.mimeType,
            label:
              resolvedVid.sourceType === 'embed'
                ? 'Pasted Embedded Video'
                : 'Pasted Header Video'
          }
        ];
        return result;
      }
    }
  }

  // 3. Inspect URI list / plain text when no binary files or HTML blocks resolved
  if (result.blocks.length === 0 && result.imageFiles.length === 0 && result.videoFiles.length === 0) {
    const candidateRef = uriFirstLine || (plain ? plain.trim() : '');

    // Detect non-uploadable local file reference, bare filename, or external blob: URL
    const refError = detectVideoClipboardReference(candidateRef);
    if (refError) {
      pushRejected(refError);
      return result;
    }

    const candidateUrl = looksLikeVideoUrl(uriFirstLine)
      ? uriFirstLine
      : plain && looksLikeVideoUrl(plain.trim())
      ? plain.trim()
      : '';

    if (candidateUrl) {
      const resolvedVid = resolveSafeVideoInputUrl(candidateUrl);
      if (resolvedVid.valid) {
        result.blocks.push({
          kind: 'video',
          src: resolvedVid.videoUrl || candidateUrl,
          sourceType: resolvedVid.sourceType || 'direct',
          embedUrl: resolvedVid.videoEmbedUrl,
          mimeType: resolvedVid.mimeType,
          label: resolvedVid.sourceType === 'embed' ? 'Pasted Embedded Video' : 'Pasted Header Video'
        });
        return result;
      }
    }

    if (sawBlockedFileItem && (!plain || !plain.trim() || blockedFileWasVideo)) {
      pushRejected(VIDEO_CLIPBOARD_REFERENCE_MESSAGE);
      return result;
    }

    if (plain && plain.trim() && result.rejectedReasons.length === 0) {
      const cleanText = plain.replace(/\r\n/g, '\n').trim().slice(0, 500);
      if (cleanText) {
        result.blocks.push({
          kind: 'text',
          text: cleanText,
          runs: [{ text: cleanText }]
        });
      }
    }
  }

  return result;
};

/**
 * Checks whether a Visual Header Designer element is actually renderable on a given viewport:
 * - headerDesigner.enabled must be true
 * - element's own layout[viewport].visible must not be false
 * - element's row must exist, be enabled, and be visible on viewport
 * - element's column must exist inside that row
 * - every ancestor container (with cycle protection) must be visible on viewport in an enabled visible row
 */
export const isHeaderElementEffectivelyVisible = (
  headerDesigner: Partial<VisualHeaderDesignConfig> | null | undefined,
  element: HeaderDesignerElement,
  viewport: HeaderDeviceViewport
): boolean => {
  if (
    !headerDesigner ||
    headerDesigner.enabled !== true ||
    !Array.isArray(headerDesigner.rows) ||
    headerDesigner.rows.length === 0 ||
    !Array.isArray(headerDesigner.elements)
  ) {
    return false;
  }

  if (element.layout?.[viewport]?.visible === false) {
    return false;
  }

  const row = headerDesigner.rows.find((r) => r.id === element.rowId);
  if (!row || row.enabled === false || row.visible?.[viewport] === false) {
    return false;
  }

  if (!Array.isArray(row.columns) || !row.columns.some((c) => c.id === element.columnId)) {
    return false;
  }

  const byId = new Map<string, HeaderDesignerElement>();
  for (const item of headerDesigner.elements) {
    byId.set(item.id, item);
  }

  const visited = new Set<string>([element.id]);
  let currentParentId = element.parentId;
  while (currentParentId && byId.has(currentParentId)) {
    if (visited.has(currentParentId)) return false;
    visited.add(currentParentId);
    const parent = byId.get(currentParentId)!;
    if (parent.type !== 'container') {
      return false;
    }
    if (parent.layout?.[viewport]?.visible === false) {
      return false;
    }
    const parentRow = headerDesigner.rows.find((r) => r.id === parent.rowId);
    if (!parentRow || parentRow.enabled === false || parentRow.visible?.[viewport] === false) {
      return false;
    }
    if (
      !Array.isArray(parentRow.columns) ||
      !parentRow.columns.some((c) => c.id === parent.columnId)
    ) {
      return false;
    }
    currentParentId = parent.parentId;
  }

  return true;
};

export interface ImportStudentsHeaderState {
  hasElement: boolean;
  isRenderedInHeader: boolean;
  shouldShowFallbackButton: boolean;
  reason: 'no_element' | 'designer_disabled' | 'hidden_or_unreachable' | 'rendered_in_header';
}

/**
 * Single source of truth ensuring exact mutual exclusivity on /nursery:
 * - If an import_students element is effectively visible in the header on this viewport -> header renders it, fallback is hidden.
 * - Otherwise (no element, designer disabled, hidden element, disabled/hidden row, or hidden parent container) -> fallback renders on /nursery.
 */
export const resolveHeaderImportStudentsState = (
  headerDesigner: Partial<VisualHeaderDesignConfig> | null | undefined,
  viewport: HeaderDeviceViewport
): ImportStudentsHeaderState => {
  const elements = Array.isArray(headerDesigner?.elements)
    ? headerDesigner!.elements.filter((el) => el.type === 'import_students')
    : [];

  if (elements.length === 0) {
    return {
      hasElement: false,
      isRenderedInHeader: false,
      shouldShowFallbackButton: true,
      reason: 'no_element'
    };
  }

  if (!headerDesigner || headerDesigner.enabled !== true) {
    return {
      hasElement: true,
      isRenderedInHeader: false,
      shouldShowFallbackButton: true,
      reason: 'designer_disabled'
    };
  }

  const isRenderedInHeader = elements.some((el) =>
    isHeaderElementEffectivelyVisible(headerDesigner, el, viewport)
  );

  return {
    hasElement: true,
    isRenderedInHeader,
    shouldShowFallbackButton: !isRenderedInHeader,
    reason: isRenderedInHeader ? 'rendered_in_header' : 'hidden_or_unreachable'
  };
};

