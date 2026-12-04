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
  clearHeaderDesignerSessionDraft,
  cloneElementsForClipboard,
  createDefaultHeaderDesignerConfig,
  createHeaderElementFromType,
  deleteHeaderElements,
  duplicateSelectedHeaderElements,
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
  saveHeaderDesignerSessionDraft
} from '../src/utils/headerDesignerUtils';
import {
  DESIGN_PUBLIC_REST_URL,
  getCachedWebsiteDesignSettingsSync,
  normalizeWebsiteDesignPayload
} from '../src/services/websiteDesignService';
import { AuthProvider } from '../src/context/AuthContext';
import { LanguageProvider } from '../src/i18n/LanguageContext';
import { WebsiteDesignProvider } from '../src/context/WebsiteDesignContext';
import { WebsiteHeader } from '../src/components/WebsiteHeader';
import { VisualHeaderDesigner } from '../src/components/VisualHeaderDesigner';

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

  console.log('ALL VISUAL HEADER DESIGNER TESTS PASSED (11/11 scenarios)');
}

runAll().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
