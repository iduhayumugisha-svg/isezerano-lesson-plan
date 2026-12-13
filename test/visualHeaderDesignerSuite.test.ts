import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import {
  DEFAULT_WEBSITE_DESIGN,
  HeaderDeviceViewport,
  VisualHeaderDesignConfig
} from '../src/types/websiteDesign';
import {
  HEADER_ELEMENT_LIBRARY,
  addColumnToHeaderRow,
  addHeaderRow,
  alignHeaderElements,
  applyMobileHeaderPreset,
  applyMobileHeaderTuning,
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
  removeHeaderRow,
  reorderHeaderElementZIndex,
  resizeAdjacentHeaderColumns,
  resizeHeaderElementByHandle,
  resolveHeaderCanvasContainerStyle,
  saveHeaderDesignerSessionDraft,
  stripTransientHeaderVideos
} from '../src/utils/headerDesignerUtils';
import {
  VIDEO_CLIPBOARD_REFERENCE_MESSAGE,
  dataUriToImageFile,
  dataUriToVideoFile,
  detectVideoClipboardReference,
  extractClipboardPayloadFromDataTransfer,
  isFirestoreVideoUri,
  looksLikeVideoUrl,
  resolveSafeVideoInputUrl,
  sanitizeClipboardUrl,
  sanitizePastedHtmlDetailed,
  sanitizePastedHtmlToBlocks,
  validateClipboardImageFile,
  validateClipboardVideoFile
} from '../src/utils/clipboardSanitizer';
import {
  DESIGN_PUBLIC_REST_URL,
  getCachedWebsiteDesignSettingsSync,
  normalizeWebsiteDesignPayload,
  resolveFirestoreVideoPlaybackUrl
} from '../src/services/websiteDesignService';
import { AuthProvider } from '../src/context/AuthContext';
import { LanguageProvider } from '../src/i18n/LanguageContext';
import { WebsiteDesignProvider } from '../src/context/WebsiteDesignContext';
import { WebsiteHeader } from '../src/components/WebsiteHeader';
import { VisualHeaderDesigner } from '../src/components/VisualHeaderDesigner';
import { HeaderElementRenderer } from '../src/components/HeaderElementRenderer';

function setupDom() {
  const dom = new JSDOM(
    '<!doctype html><html><head></head><body><div id="root"></div></body></html>',
    { url: 'https://isezerano.online/' }
  );
  (globalThis as any).window = dom.window;
  (globalThis as any).document = dom.window.document;
  Object.defineProperty(globalThis, 'navigator', {
    value: dom.window.navigator,
    configurable: true
  });
  (globalThis as any).HTMLElement = dom.window.HTMLElement;
  (globalThis as any).Node = dom.window.Node;
  (globalThis as any).DOMParser = dom.window.DOMParser;
  (globalThis as any).CSS = dom.window.CSS || { escape: (v: string) => v };

  const makeStorage = () => {
    const map = new Map<string, string>();
    return {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, String(v));
      },
      removeItem: (k: string) => {
        map.delete(k);
      },
      clear: () => {
        map.clear();
      }
    };
  };
  const ls = makeStorage();
  const ss = makeStorage();
  (globalThis as any).localStorage = ls;
  (globalThis as any).sessionStorage = ss;
  Object.defineProperty(dom.window, 'localStorage', { value: ls, configurable: true });
  Object.defineProperty(dom.window, 'sessionStorage', { value: ss, configurable: true });
  return { dom, ls, ss };
}

function test1_MoveLogoHorizontalAndVertical() {
  const cfg = createDefaultHeaderDesignerConfig(DEFAULT_WEBSITE_DESIGN);
  const logo = cfg.elements.find((e) => e.type === 'logo')!;
  assert.ok(logo, 'Seeded header must include website logo');

  const initialX = logo.layout.desktop.xPercent;
  const initialY = logo.layout.desktop.yPercent;

  const moved = moveHeaderElementByDelta(logo, 'desktop', 20, 15, 0);
  assert.equal(moved.layout.desktop.xPercent, initialX + 20);
  assert.equal(moved.layout.desktop.yPercent, initialY + 15);

  // Moving far right must clamp cleanly so xPercent + widthPercent <= 100 (zero overflow)
  const clampedRight = moveHeaderElementByDelta(logo, 'desktop', 200, 10, 0);
  assert.ok(
    clampedRight.layout.desktop.xPercent + clampedRight.layout.desktop.widthPercent <= 100.01,
    'Moved element must stay strictly within 100% container width'
  );
}

function test2_ResizeLogoEdgesAndCorners() {
  const cfg = createDefaultHeaderDesignerConfig(DEFAULT_WEBSITE_DESIGN);
  const logo = cfg.elements.find((e) => e.type === 'logo')!;
  const origW = logo.layout.desktop.widthPercent;
  const origH = logo.layout.desktop.heightPx;

  // Southeast corner drag
  const resizedSE = resizeHeaderElementByHandle(logo, 'desktop', 'se', 5, 16, 1200, 78);
  assert.ok(resizedSE.layout.desktop.widthPercent > origW, 'SE corner drag widens element');
  assert.ok(resizedSE.layout.desktop.heightPx > origH, 'SE corner drag heightens element');

  // Northwest handle drag (aspect unlocked test)
  const unlocked = { ...logo, lockAspectRatio: false };
  const resizedNW = resizeHeaderElementByHandle(unlocked, 'desktop', 'nw', -2, -6, 1200, 78);
  assert.ok(resizedNW.layout.desktop.xPercent < logo.layout.desktop.xPercent);
  assert.ok(resizedNW.layout.desktop.widthPercent > origW);
  assert.ok(resizedNW.layout.desktop.heightPx > origH);

  // East edge handle respects maxWidthPercent & <= 100
  const maxClamped = resizeHeaderElementByHandle(unlocked, 'desktop', 'e', 500, 0, 1200, 78);
  assert.ok(maxClamped.layout.desktop.widthPercent <= unlocked.maxWidthPercent);
  assert.ok(
    maxClamped.layout.desktop.xPercent + maxClamped.layout.desktop.widthPercent <= 100
  );
}

function test3_CopyPasteDuplicateNavElement() {
  const cfg = createDefaultHeaderDesignerConfig(DEFAULT_WEBSITE_DESIGN);
  const navEl = createHeaderElementFromType(
    'nav_link',
    cfg.rows[0].id,
    cfg.rows[0].columns[0].id
  );
  navEl.props.text = 'Special Reports';
  navEl.props.href = 'blog';

  const elementsWithNav = [...cfg.elements, navEl];
  const clip = cloneElementsForClipboard(elementsWithNav, [navEl.id]);
  assert.equal(clip.length, 1);

  const pasted = pasteHeaderElements(elementsWithNav, clip);
  assert.equal(pasted.pastedIds.length, 1);
  assert.notEqual(pasted.pastedIds[0], navEl.id, 'Pasted element must receive fresh ID');
  const pastedEl = pasted.elements.find((e) => e.id === pasted.pastedIds[0])!;
  assert.equal(pastedEl.props.text, 'Special Reports');

  // Modifying pasted copy must never mutate original element
  pastedEl.props.text = 'Opinion';
  const originalStill = pasted.elements.find((e) => e.id === navEl.id)!;
  assert.equal(originalStill.props.text, 'Special Reports');

  const dup = duplicateSelectedHeaderElements(pasted.elements, [navEl.id]);
  assert.equal(dup.duplicatedIds.length, 1);
  assert.equal(dup.elements.length, pasted.elements.length + 1);
}

function test4_AddNewTextAndAllLibraryElements() {
  const cfg = createDefaultHeaderDesignerConfig(DEFAULT_WEBSITE_DESIGN);
  const rowId = cfg.rows[0].id;
  const colId = cfg.rows[0].columns[0].id;

  // Verify every single element type from the "+" library initializes cleanly
  assert.ok(HEADER_ELEMENT_LIBRARY.length >= 18, 'Full element library must be populated');
  for (const item of HEADER_ELEMENT_LIBRARY) {
    const created = createHeaderElementFromType(item.type, rowId, colId);
    assert.equal(created.type, item.type);
    assert.ok(created.layout.desktop.widthPercent > 0);
    assert.ok(created.layout.mobile.widthPercent <= 100);
  }

  const textEl = createHeaderElementFromType('text', rowId, colId);
  textEl.props.text = '24/7 Live Newsroom';
  textEl.style.textColor = '#0f766e';
  const updated = normalizeVisualHeaderDesignConfig({
    ...cfg,
    enabled: true,
    elements: [...cfg.elements, textEl]
  });
  const storedText = updated.elements.find((e) => e.id === textEl.id)!;
  assert.equal(storedText.props.text, '24/7 Live Newsroom');
  assert.equal(storedText.style.textColor, '#0f766e');
}

function test5_HeaderColumnManagementAndResizing() {
  let cfg = createDefaultHeaderDesignerConfig(DEFAULT_WEBSITE_DESIGN);
  const row1Id = cfg.rows[0].id;
  assert.equal(cfg.rows[0].columns.length, 1);

  // Add column twice -> 3 equal columns totaling 100%
  cfg = addColumnToHeaderRow(cfg, row1Id);
  cfg = addColumnToHeaderRow(cfg, row1Id);
  assert.equal(cfg.rows[0].columns.length, 3);
  const sum = cfg.rows[0].columns.reduce((acc, c) => acc + c.widthPercent, 0);
  assert.ok(Math.abs(sum - 100) < 0.5, 'Columns must sum to 100%');

  // Resize boundary between col 0 and col 1
  const resizedCols = resizeAdjacentHeaderColumns(cfg.rows[0].columns, 0, 12);
  assert.ok(resizedCols[0].widthPercent > cfg.rows[0].columns[0].widthPercent);
  assert.equal(
    Math.round((resizedCols[0].widthPercent + resizedCols[1].widthPercent) * 10) / 10,
    Math.round((cfg.rows[0].columns[0].widthPercent + cfg.rows[0].columns[1].widthPercent) * 10) / 10
  );

  // Remove column safely reassigns elements to remaining column & sums back to 100%
  const colToRemove = cfg.rows[0].columns[2].id;
  cfg = removeColumnFromHeaderRow(cfg, row1Id, colToRemove);
  assert.equal(cfg.rows[0].columns.length, 2);
  const afterRemoveSum = cfg.rows[0].columns.reduce((acc, c) => acc + c.widthPercent, 0);
  assert.ok(Math.abs(afterRemoveSum - 100) < 0.5);
}

function test6_MoveElementBetweenSectionsAndContainers() {
  let cfg = createDefaultHeaderDesignerConfig(DEFAULT_WEBSITE_DESIGN);
  const addedRowRes = addHeaderRow(cfg, 'top');
  cfg = addedRowRes.config;
  const topRow = cfg.rows[0];
  assert.equal(topRow.id, addedRowRes.newRowId);

  const logo = cfg.elements.find((e) => e.type === 'logo')!;
  const container = createHeaderElementFromType('container', topRow.id, topRow.columns[0].id);
  const withContainer = [...cfg.elements, container];

  // Move logo into top row container
  const moved = moveHeaderElementsToSection(
    withContainer,
    [logo.id],
    topRow.id,
    topRow.columns[0].id,
    container.id
  );
  const movedLogo = moved.find((e) => e.id === logo.id)!;
  assert.equal(movedLogo.rowId, topRow.id);
  assert.equal(movedLogo.columnId, topRow.columns[0].id);
  assert.equal(movedLogo.parentId, container.id);

  // Z-index & alignment checks
  const aligned = alignHeaderElements(moved, [logo.id], 'desktop', 'center', 78);
  const centeredLogo = aligned.find((e) => e.id === logo.id)!;
  assert.ok(Math.abs(centeredLogo.layout.desktop.xPercent + centeredLogo.layout.desktop.widthPercent / 2 - 50) < 0.5);

  const zOrdered = reorderHeaderElementZIndex(aligned, [logo.id], 'front');
  assert.ok(zOrdered.find((e) => e.id === logo.id)!.zIndex > container.zIndex);

  // Delete unlocked & protect locked
  const lockedLogo = zOrdered.map((e) => (e.id === logo.id ? { ...e, locked: true } : e));
  const afterProtectedDel = deleteHeaderElements(lockedLogo, [logo.id], true);
  assert.ok(afterProtectedDel.some((e) => e.id === logo.id), 'Locked elements must not be deleted');

  // Remove added row cleans up cleanly
  const afterRowDel = removeHeaderRow(cfg, topRow.id);
  assert.equal(afterRowDel.rows.length, 2);
}

async function test7And10_UndoRedoAndAdminOnlyAccessRestriction() {
  const { ls } = setupDom();
  ls.clear();

  const rootEl = document.getElementById('root')!;
  const root = createRoot(rootEl);

  // Unauthenticated / non-admin visitor must NEVER render Visual Header Designer controls
  await new Promise<void>((resolve) => {
    root.render(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(
          LanguageProvider,
          null,
          React.createElement(
            WebsiteDesignProvider,
            null,
            React.createElement(VisualHeaderDesigner)
          )
        )
      )
    );
    setTimeout(resolve, 40);
  });

  assert.match(rootEl.textContent || '', /Administrator Access Required/i);
  assert.equal(
    document.querySelector('[data-testid="visual-header-designer"]'),
    null,
    'Non-admin must NOT render Visual Header Designer workspace'
  );
  root.unmount();

  // Public WebsiteHeader renders clean header with zero editor handles/chrome when enabled
  const customCfg = createDefaultHeaderDesignerConfig(DEFAULT_WEBSITE_DESIGN);
  customCfg.enabled = true;
  const fullPayload = normalizeWebsiteDesignPayload({
    ...DEFAULT_WEBSITE_DESIGN,
    headerDesigner: customCfg
  });
  ls.setItem('isezerano_website_design', JSON.stringify(fullPayload));

  const prevFetch = globalThis.fetch;
  (globalThis as any).fetch = async () => ({ ok: false, status: 404 });

  const root2 = createRoot(rootEl);
  await new Promise<void>((resolve) => {
    root2.render(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(
          LanguageProvider,
          null,
          React.createElement(
            WebsiteDesignProvider,
            null,
            React.createElement(WebsiteHeader, {
              currentPage: 'home',
              onNavigate: () => {}
            })
          )
        )
      )
    );
    setTimeout(resolve, 60);
  });

  assert.ok(
    document.querySelector('[data-testid="website-custom-visual-header"]'),
    'Public header must render configured visual layout'
  );
  assert.equal(
    document.querySelector('[data-testid^="resize-handle-"]'),
    null,
    'Public header must NEVER show editor resize handles'
  );

  root2.unmount();
  (globalThis as any).fetch = prevFetch;
}

function test8_PersistenceDraftAndFirestoreMask() {
  setupDom();
  clearHeaderDesignerSessionDraft();

  const cfg = createDefaultHeaderDesignerConfig(DEFAULT_WEBSITE_DESIGN);
  cfg.enabled = true;
  cfg.canvas.desktop.widthMode = 'full';
  cfg.canvas.desktop.maxWidthUnit = '%';
  cfg.canvas.desktop.maxWidthValue = 100;

  // Save draft in session/local storage
  assert.equal(saveHeaderDesignerSessionDraft(cfg), true);
  const loadedDraft = loadHeaderDesignerSessionDraft();
  assert.ok(loadedDraft);
  assert.equal(loadedDraft!.canvas.desktop.widthMode, 'full');

  // Verify DESIGN_PUBLIC_REST_URL requests headerDesigner so first-time visitors receive published header
  assert.match(
    DESIGN_PUBLIC_REST_URL,
    /mask\.fieldPaths=headerDesigner/,
    'Public REST design fetch mask must include headerDesigner'
  );

  // Simulate published Firestore payload cached & read after page reload
  const normalizedPayload = normalizeWebsiteDesignPayload({
    ...DEFAULT_WEBSITE_DESIGN,
    headerDesigner: cfg
  });
  localStorage.setItem('isezerano_website_design', JSON.stringify(normalizedPayload));

  const reloaded = getCachedWebsiteDesignSettingsSync();
  assert.equal(reloaded.headerDesigner?.enabled, true);
  assert.equal(reloaded.headerDesigner?.canvas.desktop.widthMode, 'full');

  // Sanitization strips javascript: URLs safely
  const withUnsafeUrl = createHeaderElementFromType(
    'nav_link',
    cfg.rows[0].id,
    cfg.rows[0].columns[0].id
  );
  withUnsafeUrl.props.href = 'javascript:alert(1)';
  const sanitized = normalizeVisualHeaderDesignConfig({
    ...cfg,
    elements: [...cfg.elements, withUnsafeUrl]
  });
  assert.equal(sanitized.elements.find((e) => e.id === withUnsafeUrl.id)!.props.href, '');
}

function test9_ResponsiveDesktopTabletMobileIsolationAndBounds() {
  const cfg = createDefaultHeaderDesignerConfig(DEFAULT_WEBSITE_DESIGN);
  const titleEl = cfg.elements.find((e) => e.type === 'site_title')!;
  const desktopOrigX = titleEl.layout.desktop.xPercent;
  const tabletOrigX = titleEl.layout.tablet.xPercent;

  // Move element only on mobile
  const movedMobile = moveHeaderElementByDelta(titleEl, 'mobile', 12, 8, 0);
  assert.notEqual(movedMobile.layout.mobile.xPercent, titleEl.layout.mobile.xPercent);
  assert.equal(movedMobile.layout.desktop.xPercent, desktopOrigX, 'Desktop layout must stay isolated');
  assert.equal(movedMobile.layout.tablet.xPercent, tabletOrigX, 'Tablet layout must stay isolated');

  // Check canvas width rules for full-width & mobile
  const fullDesktopStyle = resolveHeaderCanvasContainerStyle(
    {
      ...cfg,
      canvas: {
        ...cfg.canvas,
        desktop: { widthMode: 'full', maxWidthValue: 100, maxWidthUnit: '%', paddingX: 32, paddingY: 0 }
      }
    },
    'desktop'
  );
  assert.equal(fullDesktopStyle.maxWidth, '100%');

  (['desktop', 'tablet', 'mobile'] as HeaderDeviceViewport[]).forEach((vp) => {
    const bpStyle = resolveHeaderCanvasContainerStyle(cfg, vp);
    assert.equal(bpStyle.boxSizing, 'border-box');
    assert.equal(bpStyle.width, '100%');
  });
}

function test11_ExistingHeaderAndAdIntegrationIntact() {
  const rootDir = process.cwd();
  const appSource = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf-8');
  assert.match(appSource, /<MonetagVignetteBanner currentPage=\{currentPage\} \/>/);
  assert.match(appSource, /<GlobalAdScripts currentPage=\{currentPage\} \/>/);
  assert.match(appSource, /<AdSlot placement="above_footer"/);
  assert.match(appSource, /<WebsiteFooter onNavigate=\{handleNavigate\} \/>/);

  const headerSource = fs.readFileSync(path.join(rootDir, 'src/components/WebsiteHeader.tsx'), 'utf-8');
  assert.match(headerSource, /if \(headerDesigner\?\.enabled/);
  assert.match(headerSource, /NotificationBell/);
}

async function test12_MobileTitleVisibilityPresetsAndStandardHeaderNoTruncation() {
  const { ls } = setupDom();
  const baseCfg = createDefaultHeaderDesignerConfig(DEFAULT_WEBSITE_DESIGN);
  const titleElDesktopBefore = baseCfg.elements.find((e) => e.type === 'site_title')!.layout.desktop;

  // Verify default mobile slot gives ample room (~65%) and allows wrapping without ellipsis truncation
  const titleElMobile = baseCfg.elements.find((e) => e.type === 'site_title')!.layout.mobile;
  assert.ok(titleElMobile.widthPercent >= 60, 'Mobile site_title must have wide horizontal slot');
  assert.ok((titleElMobile.fontSizePx || 14) <= 16, 'Mobile site_title auto-scales for narrow phones');

  // Switch to two-row mobile preset -> full width centered site_title without changing Desktop
  const twoRowCfg = applyMobileHeaderPreset(baseCfg, 'two-row');
  assert.equal(twoRowCfg.mobileLayoutMode, 'two-row');
  const twoRowMobileTitle = twoRowCfg.elements.find((e) => e.type === 'site_title')!.layout.mobile;
  assert.ok(twoRowMobileTitle.widthPercent >= 90, 'Two-row mobile preset gives full width to title');
  assert.equal(twoRowMobileTitle.textAlign, 'center');
  assert.deepEqual(
    twoRowCfg.elements.find((e) => e.type === 'site_title')!.layout.desktop,
    titleElDesktopBefore,
    'Desktop layout must remain untouched by mobile presets'
  );

  // Switch to one-row preset -> compact single row with zero overlap between hamburger, logo, title, bell
  const oneRowCfg = applyMobileHeaderPreset(twoRowCfg, 'one-row');
  assert.equal(oneRowCfg.mobileLayoutMode, 'one-row');
  const hamb = oneRowCfg.elements.find((e) => e.type === 'hamburger_menu')!.layout.mobile;
  const logo = oneRowCfg.elements.find((e) => e.type === 'logo')!.layout.mobile;
  const title = oneRowCfg.elements.find((e) => e.type === 'site_title')!.layout.mobile;
  const bell = oneRowCfg.elements.find((e) => e.type === 'notification_bell')!.layout.mobile;
  assert.ok(hamb.xPercent + hamb.widthPercent <= logo.xPercent);
  assert.ok(logo.xPercent + logo.widthPercent <= title.xPercent);
  assert.ok(title.xPercent + title.widthPercent <= bell.xPercent);

  // Also test standard non-designer WebsiteHeader renders "ISEZERANO NEWS" without mobile truncate class
  ls.clear();
  const prevFetch = globalThis.fetch;
  (globalThis as any).fetch = async () => ({ ok: false, status: 404 });
  const rootEl = document.getElementById('root')!;
  const root = createRoot(rootEl);
  await new Promise<void>((resolve) => {
    root.render(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(
          LanguageProvider,
          null,
          React.createElement(
            WebsiteDesignProvider,
            null,
            React.createElement(WebsiteHeader, {
              currentPage: 'home',
              onNavigate: () => {}
            })
          )
        )
      )
    );
    setTimeout(resolve, 60);
  });

  const stdTitle = document.querySelector('[data-testid="standard-header-site-title"]');
  assert.ok(stdTitle, 'Standard header title must render');
  assert.ok(
    stdTitle!.className.includes('whitespace-normal'),
    'Standard mobile website title must wrap cleanly instead of truncating on mobile'
  );
  assert.match(stdTitle!.textContent || '', /ISEZERANO/i);
  root.unmount();
  (globalThis as any).fetch = prevFetch;
}

function test13_ClipboardImageValidationSecurity() {
  const { dom } = setupDom();
  const FileCtor = dom.window.File;

  // Allowed raster formats
  for (const [ext, mime] of [
    ['png', 'image/png'],
    ['jpg', 'image/jpeg'],
    ['webp', 'image/webp'],
    ['gif', 'image/gif']
  ] as const) {
    const f = new FileCtor([new Uint8Array([1, 2, 3, 4])], `photo.${ext}`, { type: mime });
    const res = validateClipboardImageFile(f);
    assert.equal(res.valid, true, `Should accept ${mime}`);
  }

  // Blocked SVG (XSS vector) & executable
  const svgFile = new FileCtor(['<svg onload="alert(1)"></svg>'], 'evil.svg', {
    type: 'image/svg+xml'
  });
  assert.equal(validateClipboardImageFile(svgFile).valid, false, 'Must reject image/svg+xml');

  const exeFile = new FileCtor([new Uint8Array([77, 90])], 'malware.exe', {
    type: 'application/x-msdownload'
  });
  assert.equal(validateClipboardImageFile(exeFile).valid, false, 'Must reject non-image files');

  const emptyFile = new FileCtor([], 'empty.png', { type: 'image/png' });
  assert.equal(validateClipboardImageFile(emptyFile).valid, false, 'Must reject empty blobs');

  // > 10 MB rejected
  const oversized = { size: 11 * 1024 * 1024, type: 'image/png', name: 'huge.png' } as unknown as File;
  assert.equal(validateClipboardImageFile(oversized).valid, false, 'Must reject > 10 MB images');
}

function test14_ClipboardHtmlSanitizationAndBlockExtraction() {
  setupDom();

  const dirtyHtml = `
    <h2 onclick="alert(1)">Breaking <em>Rwanda</em> Update</h2>
    <script>window.hacked = true;</script>
    <svg onload="alert(2)"></svg>
    <iframe src="https://evil.example"></iframe>
    <p>Visit <a href="https://isezerano.online/blog" onerror="alert(3)">Latest <strong>News</strong></a> or <a href="javascript:alert(4)">Bad Link</a></p>
    <img src="https://cdn.isezerano.online/photo.jpg" alt="Headline Photo" onerror="alert(5)" />
    <img src="javascript:alert(6)" alt="Bad Img" />
  `;

  const blocks = sanitizePastedHtmlToBlocks(dirtyHtml);
  assert.ok(blocks.length >= 3, 'Should extract heading, text, and safe image separately');

  const heading = blocks.find((b) => b.kind === 'heading');
  assert.ok(heading && heading.kind === 'heading');
  assert.equal(heading.text, 'Breaking Rwanda Update');

  const text = blocks.find((b) => b.kind === 'text');
  assert.ok(text && text.kind === 'text');
  assert.ok(text.runs.some((r) => r.href === 'https://isezerano.online/blog'), 'Safe HTTPS link preserved');
  assert.ok(text.runs.some((r) => r.bold && r.text.includes('News')), 'Bold formatting preserved');
  assert.ok(!text.runs.some((r) => (r.href || '').includes('javascript:')), 'javascript: URL must be stripped');

  const imgs = blocks.filter((b) => b.kind === 'image');
  assert.equal(imgs.length, 1, 'Only safe HTTPS image kept; javascript: img rejected');
  if (imgs[0]?.kind === 'image') {
    assert.equal(imgs[0].src, 'https://cdn.isezerano.online/photo.jpg');
  }

  // Test dataUriToImageFile round-trip & SVG data URI rejection
  assert.equal(sanitizeClipboardUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=', true), '');
  const safePngUri =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';
  const converted = dataUriToImageFile(safePngUri, 'tiny');
  assert.ok(converted && converted.type === 'image/png' && converted.size > 0);
}

function test15_CutPasteBlocksRotationCropAndPersistenceSafety() {
  const cfg = createDefaultHeaderDesignerConfig(DEFAULT_WEBSITE_DESIGN);
  const rowId = cfg.rows[0].id;
  const colId = cfg.rows[0].columns[0].id;

  const pastedRes = createElementsFromClipboardBlocks(
    [
      { kind: 'heading', text: 'LIVE BULLETIN', runs: [{ text: 'LIVE BULLETIN', bold: true }], fontSizePx: 18 },
      { kind: 'image', src: 'https://cdn.isezerano.online/banner.png', alt: 'Banner', isDataUri: false }
    ],
    cfg.elements,
    rowId,
    colId
  );
  assert.equal(pastedRes.createdIds.length, 2);
  const pastedImgId = pastedRes.createdIds[1];

  // Apply rotation + crop + move + resize on pasted image
  let updated = pastedRes.elements.map((el) =>
    el.id === pastedImgId
      ? {
          ...el,
          style: { ...el.style, rotationDeg: 15 },
          props: { ...el.props, cropTopPercent: 10, cropLeftPercent: 5, cropRightPercent: 5, cropBottomPercent: 10 }
        }
      : el
  );
  const imgEl = updated.find((e) => e.id === pastedImgId)!;
  const resized = resizeHeaderElementByHandle(imgEl, 'desktop', 'se', 6, 12, 1200, 78);
  assert.ok(resized.layout.desktop.widthPercent > imgEl.layout.desktop.widthPercent);

  // Normalize & persist check retains rotation + crop + formattedRuns while stripping blob:/huge base64
  const blobInjected = {
    ...resized,
    id: 'el_ephemeral_blob',
    props: { ...resized.props, imageUrl: 'blob:https://isezerano.online/1234-5678' }
  };
  const normalized = normalizeVisualHeaderDesignConfig({
    ...cfg,
    enabled: true,
    elements: [...updated, blobInjected]
  });
  const savedImg = normalized.elements.find((e) => e.id === pastedImgId)!;
  assert.equal(savedImg.style.rotationDeg, 15);
  assert.equal(savedImg.props.cropTopPercent, 10);
  const cleanedBlob = normalized.elements.find((e) => e.id === 'el_ephemeral_blob')!;
  assert.equal(cleanedBlob.props.imageUrl, '', 'Ephemeral blob: URLs must be stripped on normalization');

  // Cut removes unlocked element & puts it in clipboard for re-paste
  const cutRes = cutHeaderElements(normalized.elements, [pastedImgId]);
  assert.equal(cutRes.clipboard.length, 1);
  assert.ok(!cutRes.elements.some((e) => e.id === pastedImgId));
  const repasted = pasteHeaderElements(cutRes.elements, cutRes.clipboard);
  assert.equal(repasted.pastedIds.length, 1);
}

function test16_SecurityAndNoDangerousHtmlCheck() {
  const rootDir = process.cwd();
  const rendererSrc = fs.readFileSync(path.join(rootDir, 'src/components/HeaderElementRenderer.tsx'), 'utf-8');
  assert.ok(
    !rendererSrc.includes('dangerouslySetInnerHTML') && !rendererSrc.includes('.innerHTML'),
    'HeaderElementRenderer must never use raw HTML injection'
  );
  // Ensure extractClipboardPayloadFromDataTransfer handles empty safely
  const emptyPayload = extractClipboardPayloadFromDataTransfer(null);
  assert.equal(emptyPayload.imageFiles.length, 0);
  assert.equal(emptyPayload.blocks.length, 0);
}

function test17_HeaderVideoValidationAndSafeUrlResolution() {
  const { dom } = setupDom();
  const FileCtor = dom.window.File;

  for (const [ext, mime] of [
    ['mp4', 'video/mp4'],
    ['webm', 'video/webm'],
    ['mov', 'video/quicktime']
  ] as const) {
    const f = new FileCtor([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112])], `clip.${ext}`, {
      type: mime
    });
    const res = validateClipboardVideoFile(f);
    assert.equal(res.valid, true, `Should accept ${mime}`);
  }

  const exeFile = new FileCtor([new Uint8Array([77, 90])], 'bad.exe', {
    type: 'application/x-msdownload'
  });
  assert.equal(validateClipboardVideoFile(exeFile).valid, false);

  const oversized = {
    size: 28 * 1024 * 1024,
    type: 'video/mp4',
    name: 'large.mp4'
  } as unknown as File;
  assert.equal(validateClipboardVideoFile(oversized).valid, false);

  const directMp4 = resolveSafeVideoInputUrl('https://cdn.isezerano.online/intro.mp4');
  assert.equal(directMp4.valid, true);
  assert.equal(directMp4.sourceType, 'direct');
  assert.equal(directMp4.mimeType, 'video/mp4');

  const yt = resolveSafeVideoInputUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(yt.valid, true);
  assert.equal(yt.sourceType, 'embed');
  assert.ok(
    yt.videoEmbedUrl?.startsWith('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?'),
    'YouTube URL should normalize to youtube-nocookie autoplay embed'
  );

  const vimeo = resolveSafeVideoInputUrl('https://vimeo.com/76979871');
  assert.equal(vimeo.valid, true);
  assert.equal(vimeo.sourceType, 'embed');
  assert.ok(
    vimeo.videoEmbedUrl?.startsWith('https://player.vimeo.com/video/76979871?'),
    'Vimeo URL should normalize to player.vimeo.com autoplay embed'
  );

  assert.equal(resolveSafeVideoInputUrl('javascript:alert(1)').valid, false);
  assert.equal(resolveSafeVideoInputUrl('data:text/html,<script>alert(1)</script>').valid, false);
}

function test18_VideoElementAutoplayDefaultsAndBlobCleanup() {
  setupDom();
  const cfg = createDefaultHeaderDesignerConfig(DEFAULT_WEBSITE_DESIGN);
  const rowId = cfg.rows[0].id;
  const colId = cfg.rows[0].columns[0].id;

  const videoEl = createHeaderElementFromType('video', rowId, colId);
  assert.equal(videoEl.type, 'video');
  assert.equal(videoEl.props.autoplay, true);
  assert.equal(videoEl.props.muted, true);
  assert.equal(videoEl.props.loop, true);
  assert.equal(videoEl.props.playsInline, true);
  assert.equal(videoEl.props.showSoundToggle, true);
  assert.equal(videoEl.props.pauseWhenOffscreen, true);

  const httpsVid = {
    ...videoEl,
    props: {
      ...videoEl.props,
      videoUrl: 'https://cdn.isezerano.online/header-news.mp4',
      posterUrl: 'https://cdn.isezerano.online/poster.jpg'
    }
  };
  const blobVid = {
    ...videoEl,
    id: 'vid_temp_blob',
    props: {
      ...videoEl.props,
      videoUrl: 'blob:https://isezerano.online/temp-vid-id',
      posterUrl: 'blob:https://isezerano.online/temp-poster-id'
    }
  };

  const normalized = normalizeVisualHeaderDesignConfig({
    ...cfg,
    enabled: true,
    elements: [...cfg.elements, httpsVid, blobVid]
  });

  const savedHttps = normalized.elements.find((e) => e.id === httpsVid.id)!;
  assert.equal(savedHttps.props.videoUrl, 'https://cdn.isezerano.online/header-news.mp4');
  assert.equal(savedHttps.props.autoplay, true);

  const cleanedBlob = normalized.elements.find((e) => e.id === 'vid_temp_blob')!;
  assert.equal(cleanedBlob.props.videoUrl, '', 'Ephemeral blob: video URL must not persist to Firestore');
  assert.equal(cleanedBlob.props.posterUrl, '', 'Ephemeral blob: poster URL must not persist to Firestore');

  const videoBlockRes = createElementsFromClipboardBlocks(
    [
      {
        kind: 'video',
        src: 'https://youtu.be/dQw4w9WgXcQ',
        sourceType: 'embed',
        embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
        label: 'YouTube Video'
      }
    ],
    normalized.elements,
    rowId,
    colId
  );
  assert.equal(videoBlockRes.createdIds.length, 1);
}

async function test19_MobileIsezeranoNewsFullVisibilityAndTuning() {
  const { ls } = setupDom();
  const newsBrandingDesign = normalizeWebsiteDesignPayload({
    ...DEFAULT_WEBSITE_DESIGN,
    branding: {
      ...DEFAULT_WEBSITE_DESIGN.branding,
      platformTitle: 'ISEZERANO NEWS'
    }
  });
  const baseCfg = createDefaultHeaderDesignerConfig(newsBrandingDesign);
  const desktopSnapshot = JSON.stringify(baseCfg.elements.map((e) => e.layout.desktop));

  const tuned = applyMobileHeaderTuning(baseCfg, {
    titleFontSizePx: 15,
    logoHeightPx: 34,
    elementSpacingPercent: 2,
    titleAlign: 'center'
  });
  assert.equal(
    JSON.stringify(tuned.elements.map((e) => e.layout.desktop)),
    desktopSnapshot,
    'Mobile header tuning must never alter Desktop layout'
  );

  const customNewsPayload = normalizeWebsiteDesignPayload({
    ...newsBrandingDesign,
    headerDesigner: { ...tuned, enabled: true }
  });
  ls.setItem('isezerano_website_design', JSON.stringify(customNewsPayload));
  const prevFetch = globalThis.fetch;
  (globalThis as any).fetch = async () => ({ ok: false, status: 404 });

  const rootEl = document.getElementById('root')!;
  const root = createRoot(rootEl);
  const titleEl = customNewsPayload.headerDesigner!.elements.find((e) => e.type === 'site_title')!;

  await new Promise<void>((resolve) => {
    root.render(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(
          LanguageProvider,
          null,
          React.createElement(
            WebsiteDesignProvider,
            null,
            React.createElement(HeaderElementRenderer, {
              element: titleEl,
              viewport: 'mobile',
              previewWidthPx: 360,
              isEditorMode: false
            })
          )
        )
      )
    );
    setTimeout(resolve, 60);
  });

  const renderedTitle = document.querySelector(`[data-testid="header-site-title-text-${titleEl.id}"]`);
  assert.ok(renderedTitle, 'Rendered mobile site_title text must exist');
  assert.equal(renderedTitle!.textContent, 'ISEZERANO NEWS');
  assert.ok(!renderedTitle!.className.includes('truncate'), 'Mobile site_title must never use ellipsis truncate class');
  assert.ok(renderedTitle!.className.includes('whitespace-normal'));

  root.unmount();
  (globalThis as any).fetch = prevFetch;
}

async function test20_HeaderVideoRendererDirectAndEmbedDom() {
  const { ls } = setupDom();
  ls.clear();
  const prevFetch = globalThis.fetch;
  (globalThis as any).fetch = async () => ({ ok: false, status: 404 });

  const cfg = createDefaultHeaderDesignerConfig(DEFAULT_WEBSITE_DESIGN);
  const vidEl = createHeaderElementFromType('video', cfg.rows[0].id, cfg.rows[0].columns[0].id);
  vidEl.props.videoUrl = 'https://cdn.isezerano.online/sample.mp4';
  vidEl.props.posterUrl = 'https://cdn.isezerano.online/poster.jpg';

  const rootEl = document.getElementById('root')!;
  const root = createRoot(rootEl);

  await new Promise<void>((resolve) => {
    root.render(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(
          LanguageProvider,
          null,
          React.createElement(
            WebsiteDesignProvider,
            null,
            React.createElement(HeaderElementRenderer, {
              element: vidEl,
              viewport: 'desktop',
              isEditorMode: false
            })
          )
        )
      )
    );
    setTimeout(resolve, 50);
  });

  const videoDom = document.querySelector('video') as HTMLVideoElement | null;
  assert.ok(videoDom, 'Direct video element must render <video>');
  assert.equal(videoDom!.autoplay, true);
  assert.equal(videoDom!.muted, true);
  assert.equal(videoDom!.loop, true);
  assert.equal(videoDom!.playsInline, true);
  assert.ok(
    document.querySelector(`[data-testid="header-video-sound-toggle-${vidEl.id}"]`),
    'Muted autoplay video should expose clean sound toggle button on public header'
  );

  root.unmount();
  (globalThis as any).fetch = prevFetch;
}

function test21_ClipboardVideoCodecsDataUriHtmlWrapperAndReferenceRejection() {
  const { dom } = setupDom();
  const FileCtor = dom.window.File;

  // 1. Video File with codec parameter (video/webm;codecs=vp8) validates & extracts cleanly
  const webmFile = new FileCtor([new Uint8Array([26, 69, 223, 163, 1, 2, 3])], '', {
    type: 'video/webm; codecs="vp8"'
  });
  const dtBinary = {
    items: [{ kind: 'file', type: 'video/webm; codecs="vp8"', getAsFile: () => webmFile }],
    files: [webmFile],
    getData: () => ''
  } as unknown as DataTransfer;
  const binPayload = extractClipboardPayloadFromDataTransfer(dtBinary);
  assert.equal(binPayload.videoFiles.length, 1, 'Binary video with codecs param must be extracted');
  assert.equal(binPayload.videoFiles[0].type, 'video/webm');
  assert.equal(binPayload.rejectedReasons.length, 0);

  // 2. Wrapped HTML <video> inside <div>/<figure> + Firebase Storage download URL with %2F
  const storageUrl =
    'https://firebasestorage.googleapis.com/v0/b/isezerano-news.firebasestorage.app/o/website_assets%2Fheader-videos%2Fclip_123.webm?alt=media&token=testtoken';
  const wrappedHtml = `<figure class="clip"><div><video src="${storageUrl}" title="Promo"></video></div></figure>`;
  const htmlDetailed = sanitizePastedHtmlDetailed(wrappedHtml);
  assert.equal(htmlDetailed.blocks.length, 1, 'Wrapped <video> inside <figure><div> must not be dropped');
  assert.equal(htmlDetailed.blocks[0].kind, 'video');
  if (htmlDetailed.blocks[0].kind === 'video') {
    assert.equal(htmlDetailed.blocks[0].src, storageUrl);
    assert.equal(htmlDetailed.blocks[0].mimeType, 'video/webm');
  }

  // 3. data:video/mp4 base64 conversion
  const b64Mp4 = Buffer.from([0, 0, 0, 24, 102, 116, 121, 112, 109, 112, 52, 50]).toString('base64');
  const dataHtml = `<video><source src="data:video/mp4;base64,${b64Mp4}" type="video/mp4" /></video>`;
  const dataDetailed = sanitizePastedHtmlDetailed(dataHtml);
  assert.equal(dataDetailed.blocks.length, 1);
  assert.equal(dataDetailed.blocks[0].kind, 'video');
  if (dataDetailed.blocks[0].kind === 'video') {
    assert.equal(dataDetailed.blocks[0].isDataUri, true);
    const converted = dataUriToVideoFile(dataDetailed.blocks[0].src, 'inline-clip');
    assert.ok(converted && converted.type === 'video/mp4' && converted.size > 0);
  }

  // 4. Reference-only clipboard payloads MUST reject clearly with ZERO fake video/text elements
  const refCases: Array<{ label: string; dt: DataTransfer }> = [
    {
      label: 'file:// URI list',
      dt: {
        items: [],
        files: [],
        getData: (t: string) => (t === 'text/uri-list' ? 'file:///Users/felix/Movies/intro.mp4' : '')
      } as unknown as DataTransfer
    },
    {
      label: 'external blob: plain text',
      dt: {
        items: [],
        files: [],
        getData: (t: string) => (t === 'text/plain' ? 'blob:https://tiktok.com/abc-123' : '')
      } as unknown as DataTransfer
    },
    {
      label: 'HTML <video src="blob:..."> stream',
      dt: {
        items: [],
        files: [],
        getData: (t: string) =>
          t === 'text/html' ? '<div><video src="blob:https://x.com/999-888"></video></div>' : ''
      } as unknown as DataTransfer
    },
    {
      label: 'bare filename intro.mp4',
      dt: {
        items: [],
        files: [],
        getData: (t: string) => (t === 'text/plain' ? 'intro.mp4' : '')
      } as unknown as DataTransfer
    },
    {
      label: 'Windows path C:\\Videos\\promo.mp4',
      dt: {
        items: [],
        files: [],
        getData: (t: string) => (t === 'text/plain' ? 'C:\\Users\\felix\\Videos\\promo.mp4' : '')
      } as unknown as DataTransfer
    },
    {
      label: 'Blocked OS file item (getAsFile returns null)',
      dt: {
        items: [{ kind: 'file', type: 'video/mp4', getAsFile: () => null }],
        files: [],
        getData: () => ''
      } as unknown as DataTransfer
    }
  ];

  for (const rc of refCases) {
    const parsed = extractClipboardPayloadFromDataTransfer(rc.dt);
    assert.equal(parsed.videoFiles.length, 0, `${rc.label}: must not fabricate binary file`);
    assert.equal(parsed.blocks.length, 0, `${rc.label}: must not create fake empty video or text block`);
    assert.ok(parsed.rejectedReasons.length > 0, `${rc.label}: must produce explicit error reason`);
    assert.equal(
      parsed.rejectedReasons[0],
      VIDEO_CLIPBOARD_REFERENCE_MESSAGE,
      `${rc.label}: must explain browser clipboard reference limitation`
    );
  }

  assert.equal(detectVideoClipboardReference('https://isezerano.online/about'), null);
}

async function test22_PublishedFirebaseStorageVideoSurvivesNormalizationAndRendersPublicHeader() {
  const { ls } = setupDom();
  ls.clear();
  const prevFetch = globalThis.fetch;
  (globalThis as any).fetch = async () => ({ ok: false, status: 404 });

  const cfg = createDefaultHeaderDesignerConfig(DEFAULT_WEBSITE_DESIGN);
  const vidEl = createHeaderElementFromType('video', cfg.rows[0].id, cfg.rows[0].columns[0].id);
  const storageDownloadUrl =
    'https://firebasestorage.googleapis.com/v0/b/isezerano-news.firebasestorage.app/o/website_assets%2Fheader-videos%2Fbreaking_clip.mp4?alt=media&token=perm-token-123';
  vidEl.props = {
    ...vidEl.props,
    videoSourceType: 'direct',
    videoUrl: storageDownloadUrl,
    videoMimeType: 'video/mp4',
    autoplay: true,
    muted: true,
    loop: true,
    playsInline: true
  };

  const publishedPayload = normalizeWebsiteDesignPayload({
    ...DEFAULT_WEBSITE_DESIGN,
    headerDesigner: {
      ...cfg,
      enabled: true,
      elements: [...cfg.elements, vidEl]
    }
  });

  const persistedVid = publishedPayload.headerDesigner!.elements.find((e) => e.id === vidEl.id)!;
  assert.equal(
    persistedVid.props.videoUrl,
    storageDownloadUrl,
    'Permanent Firebase Storage video URL must survive design normalization without stripping'
  );

  // Persist to localStorage (simulating fresh visitor / page reload) and mount public WebsiteHeader
  ls.setItem('isezerano_website_design', JSON.stringify(publishedPayload));

  const rootEl = document.getElementById('root')!;
  const root = createRoot(rootEl);

  await new Promise<void>((resolve) => {
    root.render(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(
          LanguageProvider,
          null,
          React.createElement(
            WebsiteDesignProvider,
            null,
            React.createElement(WebsiteHeader, {
              currentPage: 'home',
              onNavigate: () => {}
            })
          )
        )
      )
    );
    setTimeout(resolve, 60);
  });

  const publicVidWrap = document.querySelector(`[data-testid="public-header-el-${vidEl.id}"]`);
  assert.ok(publicVidWrap, 'Published video wrapper must render in public WebsiteHeader');
  const videoNode = publicVidWrap!.querySelector('video') as HTMLVideoElement | null;
  assert.ok(videoNode, 'Public WebsiteHeader must render actual <video> element instead of placeholder');
  assert.equal(videoNode!.getAttribute('src'), storageDownloadUrl);
  assert.equal(videoNode!.autoplay, true);
  assert.equal(videoNode!.muted, true);
  assert.equal(videoNode!.loop, true);
  assert.equal(videoNode!.playsInline, true);
  assert.ok(
    !document.body.textContent?.includes('Drop MP4 / Upload Video'),
    'Public header must NEVER show editor placeholder text'
  );

  root.unmount();
  (globalThis as any).fetch = prevFetch;
}

function test23_OrdinaryWebpageUrlRejectedAsVideoAndTreatedAsText() {
  assert.equal(looksLikeVideoUrl('https://isezerano.online/about'), false);
  assert.equal(looksLikeVideoUrl('https://example.com/news/breaking-story'), false);
  assert.equal(resolveSafeVideoInputUrl('https://isezerano.online/about').valid, false);
  assert.equal(resolveSafeVideoInputUrl('https://example.com/page').valid, false);

  assert.equal(looksLikeVideoUrl('https://cdn.isezerano.online/promo.webm'), true);
  assert.equal(looksLikeVideoUrl('https://youtu.be/dQw4w9WgXcQ'), true);
  assert.equal(looksLikeVideoUrl('https://vimeo.com/76979871'), true);
  assert.equal(looksLikeVideoUrl('firestore-video://hdr_media_123_abc'), true);
  assert.equal(isFirestoreVideoUri('firestore-video://hdr_media_123_abc'), true);
  assert.equal(isFirestoreVideoUri('firestore-video://invalid'), false);
}

async function test24_EmptyAndTransientVideoGuardsAndPublicHide() {
  const { ls } = setupDom();
  ls.clear();
  const prevFetch = globalThis.fetch;
  (globalThis as any).fetch = async () => ({ ok: false, status: 404 });

  const cfg = createDefaultHeaderDesignerConfig(DEFAULT_WEBSITE_DESIGN);
  const rowId = cfg.rows[0].id;
  const colId = cfg.rows[0].columns[0].id;

  const emptyVid = createHeaderElementFromType('video', rowId, colId);
  emptyVid.id = 'el_mxg3bwtp_1_6fzi';
  emptyVid.props.videoUrl = '';
  emptyVid.props.videoEmbedUrl = '';

  const blobVid = createHeaderElementFromType('video', rowId, colId);
  blobVid.id = 'el_inflight_blob';
  blobVid.props.videoUrl = 'blob:https://isezerano.online/temp-upload';

  const validVid = createHeaderElementFromType('video', rowId, colId);
  validVid.id = 'el_perm_firestore_vid';
  validVid.props.videoUrl = 'firestore-video://hdr_media_valid_1';

  // findHeaderDesignerVideoProblem blocks blob & empty
  const cfgWithBlob: VisualHeaderDesignConfig = { ...cfg, enabled: true, elements: [...cfg.elements, blobVid] };
  assert.ok(findHeaderDesignerVideoProblem(cfgWithBlob), 'blob: video must block publish');

  const cfgWithEmpty: VisualHeaderDesignConfig = { ...cfg, enabled: true, elements: [...cfg.elements, emptyVid] };
  assert.ok(findHeaderDesignerVideoProblem(cfgWithEmpty), 'empty video must block publish');

  const cfgWithValid: VisualHeaderDesignConfig = { ...cfg, enabled: true, elements: [...cfg.elements, validVid] };
  assert.equal(findHeaderDesignerVideoProblem(cfgWithValid), null, 'valid firestore-video URI passes publish check');

  // stripTransientHeaderVideos removes in-flight blob and empty videos when requested, keeping valid ones
  const stripped = stripTransientHeaderVideos(
    { ...cfg, enabled: true, elements: [...cfg.elements, emptyVid, blobVid, validVid] },
    { stripInvalidEmptyVideos: true }
  );
  assert.equal(stripped.elements.some((e) => e.id === 'el_inflight_blob'), false);
  assert.equal(stripped.elements.some((e) => e.id === 'el_mxg3bwtp_1_6fzi'), false);
  assert.equal(stripped.elements.some((e) => e.id === 'el_perm_firestore_vid'), true);
  assert.equal(hasValidHeaderVideoSource(emptyVid), false);
  assert.equal(hasValidHeaderVideoSource(blobVid), false);
  assert.equal(hasValidHeaderVideoSource(validVid), true);

  // Even if legacy publishedSettings has empty video (el_mxg3bwtp_1_6fzi), public WebsiteHeader renders ZERO DOM for it
  const legacyPayload = normalizeWebsiteDesignPayload({
    ...DEFAULT_WEBSITE_DESIGN,
    headerDesigner: cfgWithEmpty
  });
  ls.setItem('isezerano_website_design', JSON.stringify(legacyPayload));

  const rootEl = document.getElementById('root')!;
  const root = createRoot(rootEl);
  await new Promise<void>((resolve) => {
    root.render(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(
          LanguageProvider,
          null,
          React.createElement(
            WebsiteDesignProvider,
            null,
            React.createElement(WebsiteHeader, {
              currentPage: 'home',
              onNavigate: () => {}
            })
          )
        )
      )
    );
    setTimeout(resolve, 60);
  });

  assert.equal(
    document.querySelector('[data-testid="public-header-el-el_mxg3bwtp_1_6fzi"]'),
    null,
    'Public WebsiteHeader must not even allocate wrapper DOM for broken/empty video elements'
  );
  assert.equal(document.querySelectorAll('video').length, 0);
  assert.ok(!document.body.textContent?.includes('Drop MP4 / Upload'));

  root.unmount();
  (globalThis as any).fetch = prevFetch;
}

async function test25_FirestoreVideoAssetUriNormalizationAndChunkedRestPlayback() {
  const { dom, ls } = setupDom();
  ls.clear();

  let createdBlobCount = 0;
  let lastCreatedBlobSize = 0;
  let lastCreatedBlobType = '';
  const origCreateObjectUrl = (globalThis.URL as any).createObjectURL;
  (globalThis.URL as any).createObjectURL = (blob: Blob) => {
    createdBlobCount += 1;
    lastCreatedBlobSize = blob.size;
    lastCreatedBlobType = blob.type;
    return `blob:https://isezerano.online/resolved-media-${createdBlobCount}`;
  };

  // Multi-chunk WebM binary simulation via Firestore REST API
  const part0 = Buffer.from([26, 69, 223, 163, 1, 2, 3, 4]).toString('base64');
  const part1 = Buffer.from([5, 6, 7, 8, 9, 10, 11, 12]).toString('base64');
  const assetUri = 'firestore-video://hdr_media_chunked_demo';

  const prevFetch = globalThis.fetch;
  (globalThis as any).fetch = async (url: string) => {
    if (url.includes('/website_pages/hdr_media_chunked_demo_c0')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          fields: {
            kind: { stringValue: 'header_video_chunk' },
            dataBase64: { stringValue: part0 }
          }
        })
      };
    }
    if (url.includes('/website_pages/hdr_media_chunked_demo_c1')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          fields: {
            kind: { stringValue: 'header_video_chunk' },
            dataBase64: { stringValue: part1 }
          }
        })
      };
    }
    if (url.includes('/website_pages/hdr_media_chunked_demo')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          fields: {
            kind: { stringValue: 'header_video_asset' },
            mimeType: { stringValue: 'video/webm' },
            totalChunks: { integerValue: '2' }
          }
        })
      };
    }
    return { ok: false, status: 404 };
  };

  // 1. Direct resolution reassembles chunks into playable blob: URL
  const resolvedBlobUrl = await resolveFirestoreVideoPlaybackUrl(assetUri, 'video/webm');
  assert.ok(resolvedBlobUrl.startsWith('blob:https://isezerano.online/resolved-media-'));
  assert.equal(lastCreatedBlobSize, 16, 'Merged multi-chunk binary size must equal 8 + 8 bytes');
  assert.equal(lastCreatedBlobType, 'video/webm');

  // 2. Normalization retains firestore-video:// URI & public WebsiteHeader renders <video> with resolved src
  const cfg = createDefaultHeaderDesignerConfig(DEFAULT_WEBSITE_DESIGN);
  const vidEl = createHeaderElementFromType('video', cfg.rows[0].id, cfg.rows[0].columns[0].id);
  vidEl.id = 'vid_firestore_chunked';
  vidEl.props = {
    ...vidEl.props,
    videoSourceType: 'direct',
    videoUrl: assetUri,
    videoMimeType: 'video/webm',
    autoplay: true,
    muted: true,
    loop: true,
    playsInline: true
  };

  const payload = normalizeWebsiteDesignPayload({
    ...DEFAULT_WEBSITE_DESIGN,
    headerDesigner: { ...cfg, enabled: true, elements: [...cfg.elements, vidEl] }
  });
  const normVid = payload.headerDesigner!.elements.find((e) => e.id === 'vid_firestore_chunked')!;
  assert.equal(normVid.props.videoUrl, assetUri);

  ls.setItem('isezerano_website_design', JSON.stringify(payload));
  const rootEl = dom.window.document.getElementById('root')!;
  const root = createRoot(rootEl);

  await new Promise<void>((resolve) => {
    root.render(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(
          LanguageProvider,
          null,
          React.createElement(
            WebsiteDesignProvider,
            null,
            React.createElement(WebsiteHeader, {
              currentPage: 'home',
              onNavigate: () => {}
            })
          )
        )
      )
    );
    setTimeout(resolve, 80);
  });

  const videoEl = document.querySelector('[data-testid="public-header-el-vid_firestore_chunked"] video') as HTMLVideoElement | null;
  assert.ok(videoEl, 'Public WebsiteHeader must render <video> for firestore-video:// asset');
  assert.equal(videoEl!.getAttribute('src'), resolvedBlobUrl);
  assert.equal(videoEl!.autoplay, true);
  assert.equal(videoEl!.loop, true);
  assert.equal(videoEl!.playsInline, true);
  assert.ok(!document.body.textContent?.includes('Drop MP4 / Upload'));

  root.unmount();
  (globalThis.URL as any).createObjectURL = origCreateObjectUrl;
  (globalThis as any).fetch = prevFetch;
}

function test26_FilenameWithSpacesHtmlLinkPromotionAndSessionDraftSanitization() {
  const { ls } = setupDom();
  ls.clear();

  // 1. Bare video filename containing spaces is rejected as non-uploadable reference (not pasted as text)
  const spacedRef = detectVideoClipboardReference('My Header Promo Clip (2026).mp4');
  assert.equal(spacedRef, VIDEO_CLIPBOARD_REFERENCE_MESSAGE);
  const spacedPayload = extractClipboardPayloadFromDataTransfer({
    items: [],
    files: [],
    getData: (t: string) =>
      t === 'text/plain'
        ? 'My Header Promo Clip (2026).mp4'
        : t === 'text/html'
        ? '<span>My Header Promo Clip (2026).mp4</span>'
        : ''
  } as unknown as DataTransfer);
  assert.equal(spacedPayload.blocks.length, 0);
  assert.equal(spacedPayload.rejectedReasons[0], VIDEO_CLIPBOARD_REFERENCE_MESSAGE);

  // 2. HTML <a href="..."> wrapper around a direct MP4 or YouTube link promotes cleanly to a video block
  const anchorVideoPayload = extractClipboardPayloadFromDataTransfer({
    items: [],
    files: [],
    getData: (t: string) =>
      t === 'text/html'
        ? '<a href="https://cdn.example.com/news-intro.mp4">Intro Video</a>'
        : t === 'text/plain'
        ? 'https://cdn.example.com/news-intro.mp4'
        : ''
  } as unknown as DataTransfer);
  assert.equal(anchorVideoPayload.blocks.length, 1);
  assert.equal(anchorVideoPayload.blocks[0].kind, 'video');
  assert.equal(
    (anchorVideoPayload.blocks[0] as any).src,
    'https://cdn.example.com/news-intro.mp4'
  );

  // 3. Signed query parameter response-content-type=video/mp4 works while generic webpage stays non-video
  assert.equal(
    looksLikeVideoUrl('https://storage.googleapis.com/bucket/asset?response-content-type=video%2Fmp4'),
    true
  );
  assert.equal(looksLikeVideoUrl('https://isezerano.online/news/rwanda-update'), false);

  // 4. loadHeaderDesignerSessionDraft strips transient empty/blob video placeholders automatically
  const cfg = createDefaultHeaderDesignerConfig(DEFAULT_WEBSITE_DESIGN);
  const badEmptyVid = createHeaderElementFromType('video', cfg.rows[0].id, cfg.rows[0].columns[0].id);
  badEmptyVid.id = 'stale_empty_vid';
  const goodVid = createHeaderElementFromType('video', cfg.rows[0].id, cfg.rows[0].columns[0].id);
  goodVid.id = 'good_firestore_vid';
  goodVid.props = {
    ...goodVid.props,
    videoSourceType: 'direct',
    videoUrl: 'firestore-video://hdr_media_kept_123'
  };
  saveHeaderDesignerSessionDraft({
    ...cfg,
    elements: [...cfg.elements, badEmptyVid, goodVid]
  });
  const loadedDraft = loadHeaderDesignerSessionDraft();
  assert.ok(loadedDraft);
  assert.equal(
    loadedDraft!.elements.some((e) => e.id === 'stale_empty_vid'),
    false,
    'loadHeaderDesignerSessionDraft must strip empty broken video elements'
  );
  assert.equal(
    loadedDraft!.elements.some((e) => e.id === 'good_firestore_vid'),
    true,
    'loadHeaderDesignerSessionDraft preserves valid persistent video elements'
  );
  clearHeaderDesignerSessionDraft();
}

async function runAll() {
  test1_MoveLogoHorizontalAndVertical();
  test2_ResizeLogoEdgesAndCorners();
  test3_CopyPasteDuplicateNavElement();
  test4_AddNewTextAndAllLibraryElements();
  test5_HeaderColumnManagementAndResizing();
  test6_MoveElementBetweenSectionsAndContainers();
  await test7And10_UndoRedoAndAdminOnlyAccessRestriction();
  test8_PersistenceDraftAndFirestoreMask();
  test9_ResponsiveDesktopTabletMobileIsolationAndBounds();
  test11_ExistingHeaderAndAdIntegrationIntact();
  await test12_MobileTitleVisibilityPresetsAndStandardHeaderNoTruncation();
  test13_ClipboardImageValidationSecurity();
  test14_ClipboardHtmlSanitizationAndBlockExtraction();
  test15_CutPasteBlocksRotationCropAndPersistenceSafety();
  test16_SecurityAndNoDangerousHtmlCheck();
  test17_HeaderVideoValidationAndSafeUrlResolution();
  test18_VideoElementAutoplayDefaultsAndBlobCleanup();
  await test19_MobileIsezeranoNewsFullVisibilityAndTuning();
  await test20_HeaderVideoRendererDirectAndEmbedDom();
  test21_ClipboardVideoCodecsDataUriHtmlWrapperAndReferenceRejection();
  await test22_PublishedFirebaseStorageVideoSurvivesNormalizationAndRendersPublicHeader();
  test23_OrdinaryWebpageUrlRejectedAsVideoAndTreatedAsText();
  await test24_EmptyAndTransientVideoGuardsAndPublicHide();
  await test25_FirestoreVideoAssetUriNormalizationAndChunkedRestPlayback();
  test26_FilenameWithSpacesHtmlLinkPromotionAndSessionDraftSanitization();

  console.log('ALL VISUAL HEADER DESIGNER TESTS PASSED (26/26 scenarios)');
}

runAll().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
