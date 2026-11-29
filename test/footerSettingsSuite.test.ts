import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import {
  DEFAULT_WEBSITE_BRANDING,
  DEFAULT_WEBSITE_DESIGN,
  DEFAULT_WEBSITE_FOOTER_SETTINGS
} from '../src/types/websiteDesign';
import {
  normalizeFooterSettings,
  resolveFooterDisplayCopy
} from '../src/utils/websiteDesignUtils';
import {
  DESIGN_PUBLIC_REST_URL,
  getCachedWebsiteDesignSettingsSync,
  normalizeWebsiteDesignPayload,
  saveWebsiteDesignSettings
} from '../src/services/websiteDesignService';

function setupDom() {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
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

function testDefaultsAndNormalization() {
  const fromMissing = normalizeFooterSettings(undefined);
  assert.deepEqual(fromMissing, DEFAULT_WEBSITE_FOOTER_SETTINGS);

  const defaultCopy = resolveFooterDisplayCopy({
    footerSettings: undefined,
    branding: DEFAULT_WEBSITE_BRANDING,
    translations: {
      navContact: 'Contact Us',
      navPrivacy: 'Privacy Policy',
      navTerms: 'Terms & Conditions'
    }
  });

  assert.equal(defaultCopy.introDescription, DEFAULT_WEBSITE_BRANDING.websiteDescription);
  assert.equal(defaultCopy.portalNotice, 'Independent Digital News & Information Portal');
  assert.equal(defaultCopy.additionalNotice, '');
  assert.equal(defaultCopy.adminLinkLabel, 'Admin Portal');
  assert.equal(defaultCopy.sectionsHeading, 'News & Sections');
  assert.equal(defaultCopy.legalHeading, 'Contact & Legal');
  assert.equal(defaultCopy.contactLinkLabel, 'Contact Us');
  assert.equal(defaultCopy.privacyLinkLabel, 'Privacy Policy');
  assert.equal(defaultCopy.termsLinkLabel, 'Terms & Conditions');
  assert.equal(defaultCopy.copyrightText, DEFAULT_WEBSITE_BRANDING.footerCopyright);

  const customCopy = resolveFooterDisplayCopy({
    footerSettings: {
      introDescription: 'Custom editorial mission statement for readers.',
      portalNotice: 'Verified Community Newsroom',
      additionalNotice: 'Published daily from Kigali.',
      adminLinkLabel: 'Staff Login',
      sectionsHeading: 'Categories',
      legalHeading: 'Policies & Help',
      contactLinkLabel: 'Reach Us',
      privacyLinkLabel: 'Privacy',
      termsLinkLabel: 'Terms',
      copyrightText: '© 2027 ISEZERANO MEDIA. All rights reserved.'
    },
    branding: DEFAULT_WEBSITE_BRANDING,
    translations: null
  });

  assert.equal(customCopy.introDescription, 'Custom editorial mission statement for readers.');
  assert.equal(customCopy.portalNotice, 'Verified Community Newsroom');
  assert.equal(customCopy.additionalNotice, 'Published daily from Kigali.');
  assert.equal(customCopy.adminLinkLabel, 'Staff Login');
  assert.equal(customCopy.sectionsHeading, 'Categories');
  assert.equal(customCopy.legalHeading, 'Policies & Help');
  assert.equal(customCopy.contactLinkLabel, 'Reach Us');
  assert.equal(customCopy.privacyLinkLabel, 'Privacy');
  assert.equal(customCopy.termsLinkLabel, 'Terms');
  assert.equal(customCopy.copyrightText, '© 2027 ISEZERANO MEDIA. All rights reserved.');

  // Sanitization strips ASCII control characters cleanly
  const sanitized = normalizeFooterSettings({
    portalNotice: 'Clean\u0007 Notice\u0000'
  });
  assert.equal(sanitized.portalNotice, 'Clean Notice');

  console.log('✓ 1. Default footer fallback and normalization verified');
}

function testFirestorePayloadAndRefreshPersistence() {
  setupDom();

  assert.match(DESIGN_PUBLIC_REST_URL, /mask\.fieldPaths=footerSettings/);

  // Legacy Firestore payload without footerSettings preserves defaults
  const legacyHydrated = normalizeWebsiteDesignPayload({
    branding: DEFAULT_WEBSITE_BRANDING
  });
  assert.deepEqual(legacyHydrated.footerSettings, DEFAULT_WEBSITE_FOOTER_SETTINGS);

  // Saved Firestore payload with custom footerSettings hydrates and survives page refresh
  const savedPayload = normalizeWebsiteDesignPayload({
    ...DEFAULT_WEBSITE_DESIGN,
    branding: {
      ...DEFAULT_WEBSITE_BRANDING,
      footerCopyright: '© 2027 ISEZERANO ONLINE'
    },
    footerSettings: {
      introDescription: 'Custom footer intro stored in appSettings/website_design.',
      portalNotice: 'Trusted Independent Journalism',
      additionalNotice: 'Editorial desk open Monday to Saturday.',
      adminLinkLabel: 'Newsroom Admin',
      sectionsHeading: 'Browse News',
      legalHeading: 'Legal & Contact',
      contactLinkLabel: 'Contact Desk',
      privacyLinkLabel: 'Your Privacy',
      termsLinkLabel: 'Site Terms',
      copyrightText: '© 2027 ISEZERANO ONLINE'
    }
  });

  localStorage.setItem('isezerano_website_design', JSON.stringify(savedPayload));

  // Simulate fresh reload reading cached design payload before network resolves
  const rehydrated = getCachedWebsiteDesignSettingsSync();
  assert.equal(
    rehydrated.footerSettings?.introDescription,
    'Custom footer intro stored in appSettings/website_design.'
  );
  assert.equal(rehydrated.footerSettings?.portalNotice, 'Trusted Independent Journalism');
  assert.equal(rehydrated.footerSettings?.additionalNotice, 'Editorial desk open Monday to Saturday.');
  assert.equal(rehydrated.footerSettings?.copyrightText, '© 2027 ISEZERANO ONLINE');
  // Site-wide SEO description remains untouched
  assert.equal(
    rehydrated.branding.websiteDescription,
    DEFAULT_WEBSITE_BRANDING.websiteDescription
  );

  console.log('✓ 2. Public REST mask, legacy hydration, and post-refresh persistence verified');
}

async function testFooterRenderingAndResponsiveClasses() {
  const { dom } = setupDom();

  const { AuthProvider } = await import('../src/context/AuthContext');
  const { LanguageProvider } = await import('../src/i18n/LanguageContext');
  const { WebsiteDesignProvider } = await import('../src/context/WebsiteDesignContext');
  const { WebsiteFooter } = await import('../src/components/WebsiteFooter');

  // 1) Render with zero custom footer settings => exact default footer text & layout
  localStorage.removeItem('isezerano_website_design');
  const container = dom.window.document.getElementById('root')!;
  let root = createRoot(container);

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
          React.createElement(WebsiteFooter, { onNavigate: () => undefined })
        )
      )
    )
  );
  await new Promise((r) => setTimeout(r, 60));

  const footerEl = container.querySelector('footer');
  assert.ok(footerEl, 'WebsiteFooter must render');
  const defaultHtml = footerEl.innerHTML;
  assert.ok(defaultHtml.includes(DEFAULT_WEBSITE_BRANDING.websiteDescription));
  assert.ok(defaultHtml.includes('Independent Digital News &amp; Information Portal'));
  assert.ok(defaultHtml.includes(DEFAULT_WEBSITE_BRANDING.footerCopyright));
  assert.equal(
    container.querySelector('[data-testid="footer-additional-notice"]'),
    null,
    'Additional notice element must not render when empty'
  );
  assert.match(defaultHtml, /grid-cols-1 sm:grid-cols-2 md:grid-cols-4/);

  root.unmount();

  // 2) Render with custom footer settings hydrated from storage/Firestore
  const customDesign = normalizeWebsiteDesignPayload({
    ...DEFAULT_WEBSITE_DESIGN,
    footerSettings: {
      introDescription: 'Updated public footer summary from Admin.',
      portalNotice: 'Official Community News Desk',
      additionalNotice: 'Breaking alerts updated around the clock.',
      adminLinkLabel: 'Editor Login',
      sectionsHeading: 'Explore Topics',
      legalHeading: 'Information & Terms',
      contactLinkLabel: 'Write to Us',
      privacyLinkLabel: 'Privacy Notice',
      termsLinkLabel: 'Usage Terms',
      copyrightText: '© 2028 ISEZERANO ONLINE Newsroom.'
    }
  });
  localStorage.setItem('isezerano_website_design', JSON.stringify(customDesign));

  root = createRoot(container);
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
          React.createElement(WebsiteFooter, { onNavigate: () => undefined })
        )
      )
    )
  );
  await new Promise((r) => setTimeout(r, 60));

  const customText = container.textContent || '';
  assert.ok(customText.includes('Updated public footer summary from Admin.'));
  assert.ok(customText.includes('Official Community News Desk'));
  assert.ok(customText.includes('Breaking alerts updated around the clock.'));
  assert.ok(customText.includes('Editor Login'));
  assert.ok(customText.includes('Explore Topics'));
  assert.ok(customText.includes('Information & Terms'));
  assert.ok(customText.includes('Write to Us'));
  assert.ok(customText.includes('Privacy Notice'));
  assert.ok(customText.includes('Usage Terms'));
  assert.ok(customText.includes('© 2028 ISEZERANO ONLINE Newsroom.'));
  assert.ok(
    container.querySelector('[data-testid="footer-additional-notice"]'),
    'Additional notice renders when populated'
  );

  root.unmount();
  console.log('✓ 3. WebsiteFooter default & custom rendering and responsive layout verified');
}

async function testSecurityAndNonAdminBlocking() {
  const { dom } = setupDom();

  const { AuthProvider } = await import('../src/context/AuthContext');
  const { WebsiteDesignProvider } = await import('../src/context/WebsiteDesignContext');
  const { AdminFooterSettings } = await import('../src/components/AdminFooterSettings');
  const { AdminDashboardView } = await import('../src/views/AdminDashboardView');

  // Unauthenticated visitor cannot render AdminFooterSettings inputs or AdminDashboardView Footer tab
  const container = dom.window.document.getElementById('root')!;
  const root = createRoot(container);
  root.render(
    React.createElement(
      AuthProvider,
      null,
      React.createElement(
        WebsiteDesignProvider,
        null,
        React.createElement(AdminFooterSettings, null),
        React.createElement(AdminDashboardView, { onNavigate: () => undefined })
      )
    )
  );
  await new Promise((r) => setTimeout(r, 60));

  assert.ok(
    container.querySelector('[data-testid="footer-settings-access-denied"]'),
    'Non-admin visitor must see Administrator Access Required screen'
  );
  assert.equal(
    container.querySelector('[data-testid="footer-save-changes-btn"]'),
    null,
    'Non-admin visitor must not receive footer save controls'
  );
  assert.equal(
    container.querySelector('[data-testid="admin-tab-footer"]'),
    null,
    'Non-admin visitor must not access AdminDashboardView Footer Settings tab'
  );

  root.unmount();

  // Save service rejects unauthenticated/non-admin callers before Firestore write
  const saveResult = await saveWebsiteDesignSettings(
    DEFAULT_WEBSITE_DESIGN,
    'ordinary_visitor',
    'Unauthorized attempt'
  );
  assert.equal(saveResult.success, false);

  // Firestore rules strictly enforce public get + admin-only write on appSettings/website_design
  const rulesSrc = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
  assert.match(
    rulesSrc,
    /match \/appSettings\/website_design\s*\{\s*allow get:\s*if true;\s*allow list, write:\s*if isAdmin\(\);\s*\}/
  );

  // AdminDashboardView wires Footer Settings tab cleanly
  const adminDashSrc = fs.readFileSync(path.resolve('src/views/AdminDashboardView.tsx'), 'utf8');
  assert.match(adminDashSrc, /Footer Settings/);
  assert.match(adminDashSrc, /<AdminFooterSettings\s*\/>/);

  // AdminFooterSettings includes Restore Default Footer Text, Save Changes, and loading/feedback states
  const adminFooterSrc = fs.readFileSync(path.resolve('src/components/AdminFooterSettings.tsx'), 'utf8');
  assert.match(adminFooterSrc, /Restore Default Footer Text/);
  assert.match(adminFooterSrc, /Save Changes/);
  assert.match(adminFooterSrc, /Saving Changes\.\.\./);
  assert.match(adminFooterSrc, /footer-settings-feedback/);

  console.log('✓ 4. Non-admin access blocking, Firestore rules, and Admin UI controls verified');
}

async function run() {
  testDefaultsAndNormalization();
  testFirestorePayloadAndRefreshPersistence();
  await testFooterRenderingAndResponsiveClasses();
  await testSecurityAndNonAdminBlocking();
  console.log('\nALL FOOTER SETTINGS TESTS PASSED');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
