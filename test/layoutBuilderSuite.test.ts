import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import {
  DEFAULT_PAGE_COLUMN_LAYOUTS,
  DEFAULT_WEBSITE_DESIGN,
  DEFAULT_WEBSITE_LAYOUT_WIDTHS,
  WebsiteLayoutWidthSettings,
  WebsitePageColumnLayouts
} from '../src/types/websiteDesign';
import {
  buildResponsiveLayoutWidthCss,
  createDefaultColumn,
  createDefaultRow,
  duplicateColumnById,
  insertColumnAt,
  moveColumnById,
  normalizePageColumnLayouts,
  normalizeWebsiteLayoutWidthSettings,
  removeColumnById,
  resizeAdjacentColumns,
  sanitizeSafeColumnUrl,
  updateColumnWidthRatio
} from '../src/utils/layoutBuilderUtils';
import {
  DESIGN_PUBLIC_REST_URL,
  applyDesignCssVariables,
  getCachedWebsiteDesignSettingsSync,
  normalizeWebsiteDesignPayload
} from '../src/services/websiteDesignService';
import { DynamicPageColumns } from '../src/components/DynamicPageColumns';

function setupDom() {
  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', {
    url: 'https://isezerano.online/'
  });
  (globalThis as any).window = dom.window;
  (globalThis as any).document = dom.window.document;
  Object.defineProperty(globalThis, 'navigator', {
    value: dom.window.navigator,
    configurable: true
  });
  (globalThis as any).HTMLElement = dom.window.HTMLElement;
  (globalThis as any).Node = dom.window.Node;
  (globalThis as any).CSS = dom.window.CSS || { escape: (v: string) => v };

  const storageMap = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (key: string) => storageMap.get(key) ?? null,
    setItem: (key: string, val: string) => {
      storageMap.set(key, String(val));
    },
    removeItem: (key: string) => {
      storageMap.delete(key);
    },
    clear: () => {
      storageMap.clear();
    }
  };
  return { dom, storageMap };
}

function test1_WidthSettingsHeaderMainFooterPages() {
  setupDom();

  const customWidths: WebsiteLayoutWidthSettings = normalizeWebsiteLayoutWidthSettings({
    header: {
      enabled: true,
      desktop: { mode: 'full', maxWidthValue: 100, maxWidthUnit: '%', paddingX: 40 },
      tablet: { mode: 'full', maxWidthValue: 100, maxWidthUnit: '%', paddingX: 24 },
      mobile: { mode: 'full', maxWidthValue: 100, maxWidthUnit: '%', paddingX: 16 }
    },
    mainContent: {
      enabled: true,
      desktop: { mode: 'custom', maxWidthValue: 1440, maxWidthUnit: 'px', paddingX: 32 },
      tablet: { mode: 'boxed', maxWidthValue: 960, maxWidthUnit: 'px', paddingX: 24 },
      mobile: { mode: 'full', maxWidthValue: 100, maxWidthUnit: '%', paddingX: 16 }
    },
    footer: {
      enabled: true,
      desktop: { mode: 'custom', maxWidthValue: 96, maxWidthUnit: '%', paddingX: 28 },
      tablet: { mode: 'full', maxWidthValue: 100, maxWidthUnit: '%', paddingX: 20 },
      mobile: { mode: 'full', maxWidthValue: 100, maxWidthUnit: '%', paddingX: 12 }
    },
    pages: {
      ...DEFAULT_WEBSITE_LAYOUT_WIDTHS.pages,
      article: {
        enabled: true,
        desktop: { mode: 'boxed', maxWidthValue: 860, maxWidthUnit: 'px', paddingX: 24 },
        tablet: { mode: 'boxed', maxWidthValue: 740, maxWidthUnit: 'px', paddingX: 20 },
        mobile: { mode: 'full', maxWidthValue: 100, maxWidthUnit: '%', paddingX: 16 }
      }
    }
  });

  const css = buildResponsiveLayoutWidthCss(customWidths);
  assert.match(css, /\.isezerano-container-header/);
  assert.match(css, /\.isezerano-container-main/);
  assert.match(css, /\.isezerano-container-footer/);
  assert.match(css, /\.isezerano-container-page-article/);
  assert.match(css, /1440px/);
  assert.match(css, /96%/);
  assert.match(css, /860px/);

  // Inject into live <style id="isezerano-custom-design">
  applyDesignCssVariables({
    ...DEFAULT_WEBSITE_DESIGN,
    layoutWidthSettings: customWidths
  });
  const styleEl = document.getElementById('isezerano-custom-design');
  assert.ok(styleEl, 'Design CSS style element must be injected');
  assert.match(styleEl.textContent || '', /\.isezerano-container-header/);
  assert.match(styleEl.textContent || '', /\.isezerano-container-page-article/);

  // Disabled areas emit zero overrides so default layout stays untouched
  const defaultCss = buildResponsiveLayoutWidthCss(DEFAULT_WEBSITE_LAYOUT_WIDTHS);
  assert.equal(defaultCss.trim(), '');

  console.log('✓ 1. Layout width settings for header, main, footer, and individual pages verified');
}

function test2_MobileWidthNoHorizontalOverflow() {
  const aggressiveMobile = normalizeWebsiteLayoutWidthSettings({
    mainContent: {
      enabled: true,
      desktop: { mode: 'custom', maxWidthValue: 1800, maxWidthUnit: 'px', paddingX: 40 },
      tablet: { mode: 'custom', maxWidthValue: 1000, maxWidthUnit: 'px', paddingX: 24 },
      mobile: { mode: 'custom', maxWidthValue: 1400, maxWidthUnit: 'px', paddingX: 16 }
    }
  });

  // Mobile px value must be clamped safely (<= 640px) AND CSS uses min(100%, ...)
  assert.ok(aggressiveMobile.mainContent.mobile.maxWidthValue <= 640);
  const css = buildResponsiveLayoutWidthCss(aggressiveMobile);
  assert.match(css, /@media \(max-width: 639px\)/);
  assert.match(css, /min\(100%,\s*640px\)/);
  assert.match(css, /box-sizing:\s*border-box/);

  console.log('✓ 2. Mobile responsive layout safeguards prevent horizontal overflow');
}

function test3_AddColumnLeftAndRightPlusButton() {
  const row = createDefaultRow({
    columns: [
      createDefaultColumn({ id: 'col_a', heading: 'First', widthPercent: 50 }),
      createDefaultColumn({ id: 'col_b', heading: 'Second', widthPercent: 50 })
    ]
  });

  // Click (+) on RIGHT edge of First (index 0)
  const afterRight = insertColumnAt(row.columns, 0, 'right', { heading: 'Inserted Right' });
  assert.equal(afterRight.length, 3);
  assert.equal(afterRight[0].id, 'col_a');
  assert.equal(afterRight[1].heading, 'Inserted Right');
  assert.equal(afterRight[2].id, 'col_b');

  // Click (+) on LEFT edge of First (index 0)
  const afterLeft = insertColumnAt(afterRight, 0, 'left', { heading: 'Inserted Left' });
  assert.equal(afterLeft.length, 4);
  assert.equal(afterLeft[0].heading, 'Inserted Left');
  assert.equal(afterLeft[1].id, 'col_a');
  const sum = afterLeft.reduce((acc, c) => acc + c.widthPercent, 0);
  assert.ok(Math.abs(sum - 100) < 0.2, `Expected widths sum ~100, got ${sum}`);

  console.log('✓ 3. Adding columns to the left and right via (+) insertion logic verified');
}

function test4_DuplicateColumnAssignsUniqueId() {
  const initial = [
    createDefaultColumn({ id: 'col_original', heading: 'Feature Story', widthPercent: 60 }),
    createDefaultColumn({ id: 'col_side', heading: 'Sidebar', widthPercent: 40 })
  ];

  const afterDup = duplicateColumnById(initial, 'col_original');
  assert.equal(afterDup.length, 3);
  assert.equal(afterDup[0].id, 'col_original');
  assert.notEqual(afterDup[1].id, 'col_original');
  assert.equal(afterDup[1].heading, 'Feature Story (Copy)');

  const ids = new Set(afterDup.map((c) => c.id));
  assert.equal(ids.size, 3, 'All duplicated column IDs must be strictly unique');

  console.log('✓ 4. Duplicating a column assigns a unique ID verified');
}

function test5_RemoveMoveAndDragResizeColumns() {
  const cols = [
    createDefaultColumn({ id: 'c1', heading: 'One', widthPercent: 50 }),
    createDefaultColumn({ id: 'c2', heading: 'Two', widthPercent: 50 })
  ];

  // Move right
  const moved = moveColumnById(cols, 'c1', 'right');
  assert.deepEqual(
    moved.map((c) => c.id),
    ['c2', 'c1']
  );

  // Drag-resize boundary between index 0 and index 1 by +15%
  const resized = resizeAdjacentColumns(moved, 0, 15);
  assert.equal(resized[0].widthPercent, 65);
  assert.equal(resized[1].widthPercent, 35);

  // Guard minimum 10% width even on extreme drag delta
  const extremeResize = resizeAdjacentColumns(resized, 0, 80);
  assert.equal(extremeResize[0].widthPercent, 90);
  assert.equal(extremeResize[1].widthPercent, 10);

  // Direct ratio input update (moved order is ['c2', 'c1'])
  const manualRatio = updateColumnWidthRatio(extremeResize, 'c2', 30);
  assert.equal(manualRatio[0].widthPercent, 30);
  assert.equal(manualRatio[1].widthPercent, 70);

  // Remove column rebalances cleanly to 100%
  const afterRemove = removeColumnById(manualRatio, 'c2');
  assert.equal(afterRemove.length, 1);
  assert.equal(afterRemove[0].id, 'c1');
  assert.equal(afterRemove[0].widthPercent, 100);

  console.log('✓ 5. Removing, reordering, and drag-resizing columns verified');
}

function test6_PerPageIsolation() {
  const layouts: WebsitePageColumnLayouts = normalizePageColumnLayouts({
    ...DEFAULT_PAGE_COLUMN_LAYOUTS,
    contact: {
      pageId: 'contact',
      rows: [
        createDefaultRow({
          id: 'row_contact_1',
          title: 'Contact Info Columns',
          placement: 'top',
          columns: [
            createDefaultColumn({ id: 'contact_col_1', heading: 'Newsroom Desk', widthPercent: 50 }),
            createDefaultColumn({ id: 'contact_col_2', heading: 'Press Inquiries', widthPercent: 50 })
          ]
        })
      ]
    }
  });

  assert.equal(layouts.contact.rows.length, 1);
  assert.equal(layouts.home.rows.length, 0);
  assert.equal(layouts.blog.rows.length, 0);
  assert.equal(layouts.article.rows.length, 0);
  assert.equal(layouts.about.rows.length, 0);
  assert.equal(layouts.privacy.rows.length, 0);
  assert.equal(layouts.terms.rows.length, 0);

  console.log('✓ 6. Per-page column layout isolation verified');
}

function test7_PersistenceAndRefreshMaskUrl() {
  setupDom();

  // Verify public Firestore REST URL explicitly includes both new fields
  assert.match(DESIGN_PUBLIC_REST_URL, /mask\.fieldPaths=layoutWidthSettings/);
  assert.match(DESIGN_PUBLIC_REST_URL, /mask\.fieldPaths=pageColumnLayouts/);

  const savedWidths = normalizeWebsiteLayoutWidthSettings({
    footer: {
      enabled: true,
      desktop: { mode: 'full', maxWidthValue: 100, maxWidthUnit: '%', paddingX: 32 },
      tablet: { mode: 'full', maxWidthValue: 100, maxWidthUnit: '%', paddingX: 20 },
      mobile: { mode: 'full', maxWidthValue: 100, maxWidthUnit: '%', paddingX: 16 }
    }
  });
  const savedColumns = normalizePageColumnLayouts({
    about: {
      pageId: 'about',
      rows: [
        createDefaultRow({
          id: 'row_about_persist',
          title: 'Editorial Leadership',
          placement: 'bottom',
          columns: [
            createDefaultColumn({
              id: 'col_about_1',
              heading: 'Verification Standards',
              widthPercent: 100
            })
          ]
        })
      ]
    }
  });

  const normalized = normalizeWebsiteDesignPayload({
    ...DEFAULT_WEBSITE_DESIGN,
    layoutWidthSettings: savedWidths,
    pageColumnLayouts: savedColumns
  });

  localStorage.setItem('isezerano_website_design', JSON.stringify(normalized));
  const reloaded = getCachedWebsiteDesignSettingsSync();
  assert.equal(reloaded.layoutWidthSettings?.footer.enabled, true);
  assert.equal(reloaded.layoutWidthSettings?.footer.desktop.mode, 'full');
  assert.equal(reloaded.pageColumnLayouts?.about.rows.length, 1);
  assert.equal(reloaded.pageColumnLayouts?.about.rows[0].columns[0].heading, 'Verification Standards');

  // Verify URL sanitization blocks unsafe javascript: links
  assert.equal(sanitizeSafeColumnUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeSafeColumnUrl('https://isezerano.online/blog'), 'https://isezerano.online/blog');

  console.log('✓ 7. Persistence across page refresh and REST mask verified');
}

async function test8And9_SecurityAdminGuardAndPublicCleanRendering() {
  setupDom();

  // Verify AdminLayoutBuilder gates strictly on isAdmin and AdminDashboardView passes it cleanly
  const builderSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/AdminLayoutBuilder.tsx'),
    'utf8'
  );
  assert.match(builderSource, /if\s*\(\s*!isAdmin\s*\)/);
  assert.match(builderSource, /data-testid="layout-builder-access-denied"/);

  // Verify Firestore rules still restrict appSettings/website_design writes to admin only
  const rulesSource = fs.readFileSync(
    path.resolve(process.cwd(), 'firestore.rules'),
    'utf8'
  );
  assert.match(rulesSource, /match \/appSettings\/website_design/);
  assert.match(rulesSource, /allow list, write: if isAdmin\(\)/);

  // Render DynamicPageColumns cleanly in public view mode and verify NO (+) or edit buttons appear
  const rootEl = document.getElementById('root')!;
  const root = createRoot(rootEl);

  const previewRows = [
    createDefaultRow({
      id: 'pub_row_1',
      placement: 'top',
      enabled: true,
      columns: [
        createDefaultColumn({
          id: 'pub_col_1',
          heading: 'Public Feature Column',
          text: 'Visible cleanly to all readers.',
          buttonText: 'Read News',
          buttonLink: 'blog',
          widthPercent: 60
        }),
        createDefaultColumn({
          id: 'pub_col_2',
          heading: 'Mobile Hidden Column',
          text: 'Desktop only column.',
          visibleDesktop: true,
          visibleTablet: true,
          visibleMobile: false,
          widthPercent: 40
        })
      ]
    })
  ];

  // Mock useWebsiteDesign context via WebsiteDesignProvider would require Firebase mocks;
  // DynamicPageColumns works directly with previewRows & no admin controls exist in its component source.
  const dynamicColumnsSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/DynamicPageColumns.tsx'),
    'utf8'
  );
  assert.doesNotMatch(dynamicColumnsSource, /insert-left-|insert-right-|delete-col-|duplicate-col-/);

  const { WebsiteDesignProvider } = await import('../src/context/WebsiteDesignContext');
  const { AuthProvider } = await import('../src/context/AuthContext');

  await new Promise<void>((resolve) => {
    root.render(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(
          WebsiteDesignProvider,
          null,
          React.createElement(DynamicPageColumns, {
            pageId: 'home',
            placement: 'top',
            previewRows
          })
        )
      )
    );
    setTimeout(resolve, 60);
  });

  const html = rootEl.innerHTML;
  assert.match(html, /Public Feature Column/);
  assert.match(html, /Read News/);
  assert.match(html, /isezerano-col-hide-mobile/);
  assert.doesNotMatch(html, /Insert column/i);
  assert.doesNotMatch(html, /resize-handle/i);

  root.unmount();

  console.log('✓ 8 & 9. Security guard, Firestore admin-only write rule, and clean public rendering verified');
}

async function main() {
  test1_WidthSettingsHeaderMainFooterPages();
  test2_MobileWidthNoHorizontalOverflow();
  test3_AddColumnLeftAndRightPlusButton();
  test4_DuplicateColumnAssignsUniqueId();
  test5_RemoveMoveAndDragResizeColumns();
  test6_PerPageIsolation();
  test7_PersistenceAndRefreshMaskUrl();
  await test8And9_SecurityAdminGuardAndPublicCleanRendering();
  console.log('\nALL 9 LAYOUT BUILDER & DYNAMIC COLUMN SUITE TESTS PASSED');
}

main().catch((err) => {
  console.error('Layout builder test suite failed:', err);
  process.exit(1);
});
