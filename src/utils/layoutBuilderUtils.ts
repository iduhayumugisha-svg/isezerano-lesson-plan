import type { CSSProperties } from 'react';
import {
  AreaLayoutWidthConfig,
  BreakpointWidthConfig,
  ColumnAlignment,
  ColumnButtonStyle,
  ColumnWidgetType,
  DEFAULT_PAGE_COLUMN_LAYOUTS,
  DEFAULT_WEBSITE_LAYOUT_WIDTHS,
  DynamicPageColumn,
  LayoutBuilderPageId,
  LayoutWidthMode,
  LayoutWidthUnit,
  PageColumnLayoutConfig,
  PageColumnRow,
  WebsiteLayoutWidthSettings,
  WebsitePageColumnLayouts,
  createDefaultAreaLayoutWidthConfig
} from '../types/platform';
import { sanitizeHexColor } from './authorAndViewUtils';

export interface LayoutBuilderPageMeta {
  id: LayoutBuilderPageId;
  label: string;
  description: string;
  defaultMaxWidthPx: number;
}

export const LAYOUT_BUILDER_PAGES: LayoutBuilderPageMeta[] = [
  {
    id: 'home',
    label: 'Homepage',
    description: 'Main landing page & headline showcase',
    defaultMaxWidthPx: 1280
  },
  {
    id: 'blog',
    label: 'All News / Blog',
    description: 'News archive, category filter & article feed',
    defaultMaxWidthPx: 1152
  },
  {
    id: 'article',
    label: 'Article Page',
    description: 'Single news story reading container',
    defaultMaxWidthPx: 768
  },
  {
    id: 'about',
    label: 'About Us',
    description: 'About the newsroom & editorial profile',
    defaultMaxWidthPx: 1024
  },
  {
    id: 'contact',
    label: 'Contact Us',
    description: 'Newsroom contact details & message page',
    defaultMaxWidthPx: 1024
  },
  {
    id: 'privacy',
    label: 'Privacy Policy',
    description: 'Privacy & data protection statement',
    defaultMaxWidthPx: 896
  },
  {
    id: 'terms',
    label: 'Terms & Conditions',
    description: 'Terms of service & editorial guidelines',
    defaultMaxWidthPx: 1024
  }
];

export const LAYOUT_BUILDER_PAGE_IDS: LayoutBuilderPageId[] = LAYOUT_BUILDER_PAGES.map(
  (p) => p.id
);

export const MIN_COLUMN_WIDTH_PERCENT = 10;
export const MAX_COLUMNS_PER_ROW = 8;

let idSequenceCounter = 0;

export const createUniqueColumnId = (): string => {
  idSequenceCounter += 1;
  const rand = Math.random().toString(36).slice(2, 7);
  return `col_${Date.now()}_${idSequenceCounter}_${rand}`;
};

export const createUniqueRowId = (): string => {
  idSequenceCounter += 1;
  const rand = Math.random().toString(36).slice(2, 7);
  return `row_${Date.now()}_${idSequenceCounter}_${rand}`;
};

// ==================== WIDTH CLAMPING & NORMALIZATION ====================

export const clampWidthPx = (value: unknown, fallback = 1280): number => {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(2400, Math.max(320, Math.round(num)));
};

export const clampWidthPercent = (value: unknown, fallback = 100): number => {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(100, Math.max(30, Math.round(num)));
};

export const clampPaddingX = (value: unknown, fallback = 24): number => {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(160, Math.max(0, Math.round(num)));
};

const VALID_MODES: LayoutWidthMode[] = ['full', 'boxed', 'custom'];
const VALID_UNITS: LayoutWidthUnit[] = ['px', '%'];

export const normalizeBreakpointWidthConfig = (
  raw: Partial<BreakpointWidthConfig> | undefined,
  fallback: BreakpointWidthConfig,
  isMobile = false
): BreakpointWidthConfig => {
  const mode: LayoutWidthMode =
    raw?.mode && VALID_MODES.includes(raw.mode) ? raw.mode : fallback.mode;
  const maxWidthUnit: LayoutWidthUnit =
    raw?.maxWidthUnit && VALID_UNITS.includes(raw.maxWidthUnit)
      ? raw.maxWidthUnit
      : fallback.maxWidthUnit;

  let maxWidthValue: number;
  if (mode === 'full') {
    maxWidthValue = maxWidthUnit === '%' ? 100 : clampWidthPx(raw?.maxWidthValue, 1920);
  } else if (maxWidthUnit === '%') {
    maxWidthValue = clampWidthPercent(raw?.maxWidthValue, fallback.maxWidthUnit === '%' ? fallback.maxWidthValue : 90);
  } else {
    maxWidthValue = clampWidthPx(raw?.maxWidthValue, fallback.maxWidthUnit === 'px' ? fallback.maxWidthValue : 1280);
  }

  // Mobile safeguard: cap px widths so custom settings cannot induce horizontal overflow on narrow viewports
  if (isMobile && maxWidthUnit === 'px' && maxWidthValue > 640) {
    maxWidthValue = 640;
  }

  return {
    mode,
    maxWidthUnit: mode === 'full' ? '%' : maxWidthUnit,
    maxWidthValue: mode === 'full' ? 100 : maxWidthValue,
    paddingX: clampPaddingX(raw?.paddingX, fallback.paddingX)
  };
};

export const normalizeAreaLayoutWidthConfig = (
  raw: Partial<AreaLayoutWidthConfig> | undefined,
  fallback: AreaLayoutWidthConfig
): AreaLayoutWidthConfig => ({
  enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : fallback.enabled,
  desktop: normalizeBreakpointWidthConfig(raw?.desktop, fallback.desktop, false),
  tablet: normalizeBreakpointWidthConfig(raw?.tablet, fallback.tablet, false),
  mobile: normalizeBreakpointWidthConfig(raw?.mobile, fallback.mobile, true)
});

export const normalizeWebsiteLayoutWidthSettings = (
  raw?: Partial<WebsiteLayoutWidthSettings> | null
): WebsiteLayoutWidthSettings => {
  const source = raw || {};
  const pages = {} as Record<LayoutBuilderPageId, AreaLayoutWidthConfig>;
  for (const pageMeta of LAYOUT_BUILDER_PAGES) {
    const fallback =
      DEFAULT_WEBSITE_LAYOUT_WIDTHS.pages[pageMeta.id] ||
      createDefaultAreaLayoutWidthConfig(pageMeta.defaultMaxWidthPx, 'boxed');
    pages[pageMeta.id] = normalizeAreaLayoutWidthConfig(source.pages?.[pageMeta.id], fallback);
  }

  return {
    header: normalizeAreaLayoutWidthConfig(source.header, DEFAULT_WEBSITE_LAYOUT_WIDTHS.header),
    mainContent: normalizeAreaLayoutWidthConfig(
      source.mainContent,
      DEFAULT_WEBSITE_LAYOUT_WIDTHS.mainContent
    ),
    footer: normalizeAreaLayoutWidthConfig(source.footer, DEFAULT_WEBSITE_LAYOUT_WIDTHS.footer),
    pages
  };
};

export const resolveBreakpointCssDeclaration = (
  bp: BreakpointWidthConfig,
  isMobileViewport = false
): string => {
  const padding = clampPaddingX(bp.paddingX, isMobileViewport ? 16 : 24);
  if (bp.mode === 'full') {
    return `
      max-width: 100% !important;
      width: 100% !important;
      padding-left: ${padding}px !important;
      padding-right: ${padding}px !important;
      margin-left: auto !important;
      margin-right: auto !important;
      box-sizing: border-box !important;
    `;
  }

  const unit = bp.maxWidthUnit === '%' ? '%' : 'px';
  const safeValue =
    unit === '%'
      ? `${clampWidthPercent(bp.maxWidthValue, 100)}%`
      : `${clampWidthPx(bp.maxWidthValue, 1280)}px`;

  // Prevent overflow on small devices using min(100%, value)
  const effectiveMaxWidth = isMobileViewport
    ? unit === '%'
      ? `${Math.min(100, clampWidthPercent(bp.maxWidthValue, 100))}%`
      : `min(100%, ${safeValue})`
    : `min(100%, ${safeValue})`;

  return `
    max-width: ${effectiveMaxWidth} !important;
    width: 100% !important;
    padding-left: ${padding}px !important;
    padding-right: ${padding}px !important;
    margin-left: auto !important;
    margin-right: auto !important;
    box-sizing: border-box !important;
  `;
};

const buildAreaMediaRules = (
  selector: string,
  config: AreaLayoutWidthConfig
): string => {
  if (!config.enabled) return '';
  return `
    @media (min-width: 1024px) {
      ${selector} {
        ${resolveBreakpointCssDeclaration(config.desktop, false)}
      }
    }
    @media (min-width: 640px) and (max-width: 1023px) {
      ${selector} {
        ${resolveBreakpointCssDeclaration(config.tablet, false)}
      }
    }
    @media (max-width: 639px) {
      ${selector} {
        ${resolveBreakpointCssDeclaration(config.mobile, true)}
      }
    }
  `;
};

/**
 * Generates responsive CSS rules for Header, Main Content, Footer, and Individual Pages.
 * Only areas/pages with `enabled === true` emit overrides so default Tailwind layouts stay intact.
 * Order ensures page-specific width settings cleanly override global Main Content width.
 */
export const buildResponsiveLayoutWidthCss = (
  rawSettings?: Partial<WebsiteLayoutWidthSettings> | null
): string => {
  const settings = normalizeWebsiteLayoutWidthSettings(rawSettings);
  const chunks: string[] = [];

  if (settings.header.enabled) {
    chunks.push(buildAreaMediaRules('.isezerano-container-header', settings.header));
  }

  if (settings.mainContent.enabled) {
    const mainSelectors = [
      '.isezerano-container-main',
      ...LAYOUT_BUILDER_PAGE_IDS.map((id) => `.isezerano-container-page-${id}`)
    ].join(', ');
    chunks.push(buildAreaMediaRules(mainSelectors, settings.mainContent));
  }

  if (settings.footer.enabled) {
    chunks.push(buildAreaMediaRules('.isezerano-container-footer', settings.footer));
  }

  for (const pageId of LAYOUT_BUILDER_PAGE_IDS) {
    const pageConfig = settings.pages[pageId];
    if (pageConfig?.enabled) {
      chunks.push(buildAreaMediaRules(`.isezerano-container-page-${pageId}`, pageConfig));
    }
  }

  return chunks.join('\n');
};

export const resolveContainerInlineStyleForViewport = (
  areaConfig: AreaLayoutWidthConfig,
  viewport: 'desktop' | 'tablet' | 'mobile'
): CSSProperties => {
  const bp = areaConfig[viewport];
  const padding = clampPaddingX(bp.paddingX, viewport === 'mobile' ? 16 : 24);
  if (!areaConfig.enabled || bp.mode === 'full') {
    return {
      width: '100%',
      maxWidth: '100%',
      paddingLeft: `${padding}px`,
      paddingRight: `${padding}px`,
      marginLeft: 'auto',
      marginRight: 'auto',
      boxSizing: 'border-box'
    };
  }
  const unit = bp.maxWidthUnit === '%' ? '%' : 'px';
  const rawMax =
    unit === '%'
      ? `${clampWidthPercent(bp.maxWidthValue, 100)}%`
      : `${clampWidthPx(bp.maxWidthValue, 1280)}px`;

  return {
    width: '100%',
    maxWidth: viewport === 'mobile' && unit === 'px' ? `min(100%, ${rawMax})` : `min(100%, ${rawMax})`,
    paddingLeft: `${padding}px`,
    paddingRight: `${padding}px`,
    marginLeft: 'auto',
    marginRight: 'auto',
    boxSizing: 'border-box'
  };
};

// ==================== URL & COLUMN SANITIZATION ====================

const ALLOWED_INTERNAL_VIEWS = new Set([
  'home',
  'blog',
  'create',
  'saved',
  'about',
  'contact',
  'privacy',
  'terms',
  'admin'
]);

export const sanitizeSafeColumnUrl = (
  raw: unknown,
  allowDataImage = false
): string => {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // Block dangerous schemes explicitly
  const lowered = trimmed.toLowerCase().replace(/[\u0000-\u0020]+/g, '');
  if (
    lowered.startsWith('javascript:') ||
    lowered.startsWith('vbscript:') ||
    lowered.startsWith('data:text/html')
  ) {
    return '';
  }

  if (allowDataImage && /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }

  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:')
  ) {
    return trimmed;
  }

  if (ALLOWED_INTERNAL_VIEWS.has(trimmed.toLowerCase())) {
    return trimmed.toLowerCase();
  }

  return '';
};

const VALID_ALIGNMENTS: ColumnAlignment[] = ['left', 'center', 'right'];
const VALID_BUTTON_STYLES: ColumnButtonStyle[] = ['primary', 'secondary', 'outline'];
const VALID_WIDGETS: ColumnWidgetType[] = [
  'none',
  'latest_news',
  'category_links',
  'editorial_notice',
  'contact_summary',
  'whatsapp_cta'
];

export const createDefaultColumn = (
  overrides: Partial<DynamicPageColumn> = {}
): DynamicPageColumn => ({
  id: overrides.id || createUniqueColumnId(),
  widthPercent:
    typeof overrides.widthPercent === 'number' && Number.isFinite(overrides.widthPercent)
      ? Math.max(MIN_COLUMN_WIDTH_PERCENT, Math.min(100, overrides.widthPercent))
      : 100,
  tabletWidthPercent:
    typeof overrides.tabletWidthPercent === 'number' && Number.isFinite(overrides.tabletWidthPercent)
      ? Math.max(25, Math.min(100, overrides.tabletWidthPercent))
      : 50,
  mobileWidthPercent: 100,
  visibleDesktop: overrides.visibleDesktop ?? true,
  visibleTablet: overrides.visibleTablet ?? true,
  visibleMobile: overrides.visibleMobile ?? true,
  heading: overrides.heading ?? 'Column Heading',
  text: overrides.text ?? 'Add description, announcement, or editorial summary here.',
  imageUrl: overrides.imageUrl ?? '',
  imageAlt: overrides.imageAlt ?? '',
  linkText: overrides.linkText ?? '',
  linkUrl: overrides.linkUrl ?? '',
  buttonText: overrides.buttonText ?? '',
  buttonLink: overrides.buttonLink ?? '',
  buttonStyle:
    overrides.buttonStyle && VALID_BUTTON_STYLES.includes(overrides.buttonStyle)
      ? overrides.buttonStyle
      : 'primary',
  widgetType:
    overrides.widgetType && VALID_WIDGETS.includes(overrides.widgetType)
      ? overrides.widgetType
      : 'none',
  backgroundColor: overrides.backgroundColor ?? '#ffffff',
  textColor: overrides.textColor ?? '#1e293b',
  paddingPx:
    typeof overrides.paddingPx === 'number' && Number.isFinite(overrides.paddingPx)
      ? Math.min(64, Math.max(0, Math.round(overrides.paddingPx)))
      : 20,
  alignment:
    overrides.alignment && VALID_ALIGNMENTS.includes(overrides.alignment)
      ? overrides.alignment
      : 'left',
  borderWidth:
    typeof overrides.borderWidth === 'number' && Number.isFinite(overrides.borderWidth)
      ? Math.min(8, Math.max(0, Math.round(overrides.borderWidth)))
      : 1,
  borderColor: overrides.borderColor ?? '#e2e8f0',
  borderRadius:
    typeof overrides.borderRadius === 'number' && Number.isFinite(overrides.borderRadius)
      ? Math.min(32, Math.max(0, Math.round(overrides.borderRadius)))
      : 12
});

export const createDefaultRow = (
  overrides: Partial<PageColumnRow> = {}
): PageColumnRow => ({
  id: overrides.id || createUniqueRowId(),
  title: overrides.title || 'Custom Column Section',
  enabled: overrides.enabled ?? true,
  placement: overrides.placement === 'top' ? 'top' : 'bottom',
  gapPx:
    typeof overrides.gapPx === 'number' && Number.isFinite(overrides.gapPx)
      ? Math.min(48, Math.max(0, Math.round(overrides.gapPx)))
      : 20,
  stackOnMobile: overrides.stackOnMobile ?? true,
  columns:
    Array.isArray(overrides.columns) && overrides.columns.length > 0
      ? rebalanceColumnWidthsEqually(overrides.columns)
      : [
          createDefaultColumn({
            widthPercent: 50,
            heading: 'Column 1',
            text: 'Use the (+) button on the left or right edge to insert more columns.'
          }),
          createDefaultColumn({
            widthPercent: 50,
            heading: 'Column 2',
            text: 'Drag the boundary handle between columns or enter an exact width percentage.'
          })
        ]
});

// ==================== COLUMN ROW MANIPULATION HELPERS ====================

const roundToOneDecimal = (num: number): number => Math.round(num * 10) / 10;

/**
 * Normalizes widths across columns so they sum cleanly to 100.0%.
 */
export const normalizeRowColumnWidths = (
  columns: DynamicPageColumn[]
): DynamicPageColumn[] => {
  if (columns.length === 0) return [];
  if (columns.length === 1) {
    return [{ ...columns[0], widthPercent: 100 }];
  }
  const safeWidths = columns.map((c) =>
    Math.max(MIN_COLUMN_WIDTH_PERCENT, Number(c.widthPercent) || 0)
  );
  const total = safeWidths.reduce((acc, w) => acc + w, 0) || 100;
  let runningSum = 0;
  return columns.map((col, idx) => {
    if (idx === columns.length - 1) {
      const remaining = Math.max(MIN_COLUMN_WIDTH_PERCENT, roundToOneDecimal(100 - runningSum));
      return { ...col, widthPercent: remaining };
    }
    const scaled = Math.max(
      MIN_COLUMN_WIDTH_PERCENT,
      roundToOneDecimal((safeWidths[idx] / total) * 100)
    );
    runningSum += scaled;
    return { ...col, widthPercent: scaled };
  });
};

export const rebalanceColumnWidthsEqually = (
  columns: DynamicPageColumn[]
): DynamicPageColumn[] => {
  if (columns.length === 0) return [];
  const equal = roundToOneDecimal(100 / columns.length);
  let sum = 0;
  return columns.map((col, idx) => {
    if (idx === columns.length - 1) {
      return {
        ...col,
        widthPercent: roundToOneDecimal(100 - sum),
        tabletWidthPercent: columns.length === 1 ? 100 : 50
      };
    }
    sum += equal;
    return {
      ...col,
      widthPercent: equal,
      tabletWidthPercent: columns.length === 1 ? 100 : 50
    };
  });
};

/**
 * Inserts a new column immediately to the left or right of `targetIndex`
 * (Microsoft Word table (+) button behavior).
 */
export const insertColumnAt = (
  columns: DynamicPageColumn[],
  targetIndex: number,
  side: 'left' | 'right',
  newColumnOverrides: Partial<DynamicPageColumn> = {}
): DynamicPageColumn[] => {
  if (columns.length >= MAX_COLUMNS_PER_ROW) return columns;

  const clampedIndex = Math.max(0, Math.min(columns.length - 1, targetIndex));
  const insertAt = columns.length === 0 ? 0 : side === 'left' ? clampedIndex : clampedIndex + 1;

  const newCol = createDefaultColumn({
    heading: `Column ${columns.length + 1}`,
    text: 'Configure text, image, link, button, or site widget in the inspector.',
    ...newColumnOverrides,
    id: createUniqueColumnId()
  });

  const next = [...columns];
  next.splice(insertAt, 0, newCol);
  return rebalanceColumnWidthsEqually(next);
};

export const duplicateColumnById = (
  columns: DynamicPageColumn[],
  columnId: string
): DynamicPageColumn[] => {
  if (columns.length >= MAX_COLUMNS_PER_ROW) return columns;
  const idx = columns.findIndex((c) => c.id === columnId);
  if (idx === -1) return columns;

  const source = columns[idx];
  const clone: DynamicPageColumn = {
    ...source,
    id: createUniqueColumnId(),
    heading: source.heading ? `${source.heading} (Copy)` : 'Column Copy'
  };

  const next = [...columns];
  next.splice(idx + 1, 0, clone);
  return rebalanceColumnWidthsEqually(next);
};

export const removeColumnById = (
  columns: DynamicPageColumn[],
  columnId: string
): DynamicPageColumn[] => {
  const next = columns.filter((c) => c.id !== columnId);
  if (next.length === 0) return [];
  return normalizeRowColumnWidths(next);
};

export const moveColumnById = (
  columns: DynamicPageColumn[],
  columnId: string,
  direction: 'left' | 'right'
): DynamicPageColumn[] => {
  const idx = columns.findIndex((c) => c.id === columnId);
  if (idx === -1) return columns;
  const swapWith = direction === 'left' ? idx - 1 : idx + 1;
  if (swapWith < 0 || swapWith >= columns.length) return columns;

  const next = [...columns];
  const temp = next[idx];
  next[idx] = next[swapWith];
  next[swapWith] = temp;
  return next;
};

/**
 * Drag-to-resize boundary between column `leftIndex` and `leftIndex + 1`.
 * Keeps total width invariant (100%) and clamps each side >= MIN_COLUMN_WIDTH_PERCENT.
 */
export const resizeAdjacentColumns = (
  columns: DynamicPageColumn[],
  leftIndex: number,
  deltaPercent: number
): DynamicPageColumn[] => {
  if (leftIndex < 0 || leftIndex >= columns.length - 1) return columns;
  if (!Number.isFinite(deltaPercent) || deltaPercent === 0) return columns;

  const left = columns[leftIndex];
  const right = columns[leftIndex + 1];
  const combined = left.widthPercent + right.widthPercent;
  const minAllowed = MIN_COLUMN_WIDTH_PERCENT;
  const maxLeft = Math.max(minAllowed, combined - minAllowed);

  const nextLeft = Math.min(maxLeft, Math.max(minAllowed, roundToOneDecimal(left.widthPercent + deltaPercent)));
  const nextRight = roundToOneDecimal(combined - nextLeft);

  return columns.map((col, idx) => {
    if (idx === leftIndex) return { ...col, widthPercent: nextLeft };
    if (idx === leftIndex + 1) return { ...col, widthPercent: nextRight };
    return col;
  });
};

/**
 * Sets a specific column's percentage width and redistributes remaining percentage
 * across sibling columns proportionally.
 */
export const updateColumnWidthRatio = (
  columns: DynamicPageColumn[],
  columnId: string,
  requestedWidthPercent: number
): DynamicPageColumn[] => {
  if (columns.length <= 1) {
    return columns.map((c) => (c.id === columnId ? { ...c, widthPercent: 100 } : c));
  }
  const idx = columns.findIndex((c) => c.id === columnId);
  if (idx === -1) return columns;

  const maxForTarget = 100 - (columns.length - 1) * MIN_COLUMN_WIDTH_PERCENT;
  const clampedTarget = Math.min(
    maxForTarget,
    Math.max(MIN_COLUMN_WIDTH_PERCENT, roundToOneDecimal(Number(requestedWidthPercent) || MIN_COLUMN_WIDTH_PERCENT))
  );
  const remainingTarget = roundToOneDecimal(100 - clampedTarget);
  const siblingsTotal = columns.reduce(
    (sum, c, i) => (i === idx ? sum : sum + Math.max(1, c.widthPercent)),
    0
  );

  let assignedSiblings = 0;
  const lastSiblingIdx = idx === columns.length - 1 ? columns.length - 2 : columns.length - 1;

  return columns.map((col, i) => {
    if (i === idx) return { ...col, widthPercent: clampedTarget };
    if (i === lastSiblingIdx) {
      return {
        ...col,
        widthPercent: Math.max(
          MIN_COLUMN_WIDTH_PERCENT,
          roundToOneDecimal(remainingTarget - assignedSiblings)
        )
      };
    }
    const share = roundToOneDecimal(
      (Math.max(1, col.widthPercent) / siblingsTotal) * remainingTarget
    );
    const clampedShare = Math.max(MIN_COLUMN_WIDTH_PERCENT, share);
    assignedSiblings += clampedShare;
    return { ...col, widthPercent: clampedShare };
  });
};

// ==================== COLUMN LAYOUT NORMALIZATION ====================

export const normalizePageColumn = (
  raw: Partial<DynamicPageColumn> | undefined,
  seenIds?: Set<string>
): DynamicPageColumn => {
  let id = typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim() : createUniqueColumnId();
  if (seenIds) {
    while (seenIds.has(id)) {
      id = createUniqueColumnId();
    }
    seenIds.add(id);
  }

  const base = createDefaultColumn({
    ...raw,
    id,
    imageUrl: sanitizeSafeColumnUrl(raw?.imageUrl, true),
    linkUrl: sanitizeSafeColumnUrl(raw?.linkUrl, false),
    buttonLink: sanitizeSafeColumnUrl(raw?.buttonLink, false),
    backgroundColor:
      typeof raw?.backgroundColor === 'string' && raw.backgroundColor.trim().toLowerCase() === 'transparent'
        ? 'transparent'
        : sanitizeHexColor(raw?.backgroundColor, '#ffffff'),
    textColor: sanitizeHexColor(raw?.textColor, '#1e293b'),
    borderColor: sanitizeHexColor(raw?.borderColor, '#e2e8f0')
  });

  return base;
};

export const normalizePageColumnRow = (
  raw: Partial<PageColumnRow> | undefined,
  seenRowIds?: Set<string>,
  seenColumnIds?: Set<string>
): PageColumnRow => {
  let id = typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim() : createUniqueRowId();
  if (seenRowIds) {
    while (seenRowIds.has(id)) {
      id = createUniqueRowId();
    }
    seenRowIds.add(id);
  }

  const colIds = seenColumnIds || new Set<string>();
  const rawCols = Array.isArray(raw?.columns) ? raw.columns.slice(0, MAX_COLUMNS_PER_ROW) : [];
  const normalizedCols = normalizeRowColumnWidths(
    rawCols.map((c) => normalizePageColumn(c, colIds))
  );

  return {
    id,
    title: typeof raw?.title === 'string' && raw.title.trim() ? raw.title.trim().slice(0, 80) : 'Column Section',
    enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : true,
    placement: raw?.placement === 'top' ? 'top' : 'bottom',
    gapPx:
      typeof raw?.gapPx === 'number' && Number.isFinite(raw.gapPx)
        ? Math.min(48, Math.max(0, Math.round(raw.gapPx)))
        : 20,
    stackOnMobile: typeof raw?.stackOnMobile === 'boolean' ? raw.stackOnMobile : true,
    columns: normalizedCols
  };
};

export const normalizePageColumnLayoutConfig = (
  pageId: LayoutBuilderPageId,
  raw?: Partial<PageColumnLayoutConfig> | null
): PageColumnLayoutConfig => {
  const seenRowIds = new Set<string>();
  const seenColIds = new Set<string>();
  const rows = Array.isArray(raw?.rows)
    ? raw.rows.slice(0, 12).map((row) => normalizePageColumnRow(row, seenRowIds, seenColIds))
    : [];
  return {
    pageId,
    rows
  };
};

export const normalizePageColumnLayouts = (
  raw?: Partial<WebsitePageColumnLayouts> | null
): WebsitePageColumnLayouts => {
  const source = raw || {};
  const result = {} as WebsitePageColumnLayouts;
  for (const pageId of LAYOUT_BUILDER_PAGE_IDS) {
    result[pageId] = normalizePageColumnLayoutConfig(
      pageId,
      source[pageId] || DEFAULT_PAGE_COLUMN_LAYOUTS[pageId]
    );
  }
  return result;
};

export const hasPublishedDynamicColumnsForPage = (
  layouts: Partial<WebsitePageColumnLayouts> | undefined | null,
  pageId: LayoutBuilderPageId
): boolean => {
  const pageLayout = layouts?.[pageId];
  if (!pageLayout || !Array.isArray(pageLayout.rows)) return false;
  return pageLayout.rows.some(
    (row) => row.enabled && Array.isArray(row.columns) && row.columns.length > 0
  );
};
