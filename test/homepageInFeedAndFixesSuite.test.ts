import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import sharp from 'sharp';
import {
  DEFAULT_ADS_SETTINGS,
  DEFAULT_HOMEPAGE_IN_FEED_ADS_SETTINGS,
  DEFAULT_HOMEPAGE_IN_FEED_SLOT_POSITIONS,
  IN_PAGE_PUSH_POLICY_VERSION,
  VERIFIED_MONETAG_PRESETS,
  AdsSettings
} from '../src/types/platform';
import {
  __resetPopunderGuardAndOverlayCacheForTests,
  analyzeAdCodeSnippet,
  clampHomepageInFeedPosition,
  detectInPagePushScriptCode,
  detectIntrusivePopunderAdCode,
  hasRenderableAdCode,
  isSafeAdScriptUrl,
  normalizeGlobalAdScriptConfig,
  normalizeHomepageInFeedAdSlotConfig,
  normalizeHomepageInFeedAdsSettings,
  normalizeInArticleAdSlotConfig,
  normalizeInPagePushAdConfig,
  normalizeStandardAdSlotConfig,
  sanitizeAdCodePayload,
  stripIntrusivePopunderAdCode
} from '../src/utils/inArticleAdUtils';
import { buildHomepageAdPlan } from '../src/utils/articleAdInjector';
import {
  GlobalAdScripts,
  __resetGlobalAdScriptsCacheForTests
} from '../src/components/GlobalAdScripts';
import {
  MonetagVignetteBanner,
  __resetMonetagVignetteCacheForTests
} from '../src/components/MonetagVignetteBanner';
import { AdSlot } from '../src/components/AdSlot';
import { InArticleAdSlot } from '../src/components/InArticleAdSlot';
import { HomepageInFeedAdSlot } from '../src/components/HomepageInFeedAdSlot';
import { HomepageInFeedAdManagerSection } from '../src/components/HomepageInFeedAdManagerSection';
import {
  handleHeaderMediaRequest,
  __resetJwksCacheForTests
} from '../cloudflare/isezerano-header-media/worker.js';
import { parseWorkerBlogPath } from '../cloudflare/isezerano-og-preview-rw-2026/worker.js';
import {
  extractManagedHeaderBackgroundKey,
  formatHeaderUploadHttpError,
  isManagedCloudflareHeaderBgUrl,
  validateHeaderBackgroundFile
} from '../src/services/websiteDesignService';
import {
  isSafeHeaderBackgroundUrl,
  normalizeHeaderBackgroundSettings,
  resolveHeaderBackgroundOverlayRgba
} from '../src/utils/appearanceUtils';
import { HomeView } from '../src/views/HomeView';
import { AuthProvider } from '../src/context/AuthContext';
import { WebsiteDesignProvider } from '../src/context/WebsiteDesignContext';
import { BlogPost } from '../src/types/blog';
import { __resetAdsSettingsCacheForTests } from '../src/services/siteSettingsService';

const EXACT_ONCLICK_POPUNDER =
  '<script src="https://quge5.com/88/tag.min.js" data-zone="313598" async data-cfasync="false"></script>';

function makeSamplePosts(count: number, category = 'General News'): BlogPost[] {
  return Array.from({ length: count }, (_, idx) => {
    const n = idx + 1;
    const iso = new Date(Date.UTC(2026, 10, 22, 12, 0 - idx, 0)).toISOString();
    return {
      id: `post-${n}`,
      title: `Sample Headline ${n}: National Development Update`,
      slug: `sample-headline-${n}`,
      excerpt: `Summary for article card ${n} in ${category}.`,
      content: `<p>Article ${n} body paragraph one.</p><p>Article ${n} body paragraph two.</p>`,
      category,
      thumbnailUrl: '',
      author: { name: 'Editorial Desk', role: 'Editor' },
      publishedAt: iso,
      updatedAt: iso,
      status: 'published',
      views: n * 10
    };
  });
}

function testPopunderIsolationAndMonetagPreservation(): void {
  // Container slots continue blocking unapproved quge5 popunders
  assert.equal(detectIntrusivePopunderAdCode(EXACT_ONCLICK_POPUNDER), true);
  assert.equal(
    detectIntrusivePopunderAdCode('<meta name="monetag" content="verify-123" />'),
    false
  );
  assert.equal(
    detectIntrusivePopunderAdCode(
      `<meta name="monetag" content="verify-123" />\n${EXACT_ONCLICK_POPUNDER}`
    ),
    true
  );
  assert.equal(
    detectIntrusivePopunderAdCode(
      '<div class="native"><script src="https://cdn.example.com/native-widget.js" data-zone="888"></script></div>'
    ),
    false
  );

  // URL validator preserves all approved Monetag script URLs while isolating In-Page Push and quge5 popunders
  assert.equal(isSafeAdScriptUrl(VERIFIED_MONETAG_PRESETS.inPagePush.scriptUrl), false);
  assert.equal(
    isSafeAdScriptUrl(VERIFIED_MONETAG_PRESETS.inPagePush.scriptUrl, { allowAuthorizedInPagePush: true }),
    true
  );
  assert.equal(isSafeAdScriptUrl(VERIFIED_MONETAG_PRESETS.vignette.scriptUrl), true);
  assert.equal(isSafeAdScriptUrl(VERIFIED_MONETAG_PRESETS.classicPush.importUrl), true);
  assert.equal(isSafeAdScriptUrl('https://alwingulla.com/88/tag.min.js'), true);
  assert.equal(isSafeAdScriptUrl('https://uplcm.com/4/12329910'), true);
  assert.equal(isSafeAdScriptUrl('https://cdn.example.com/native-widget.js'), true);
  assert.equal(isSafeAdScriptUrl('https://quge5.com/88/tag.min.js'), false);
  assert.equal(
    isSafeAdScriptUrl('https://quge5.com/88/tag.min.js', { allowAuthorizedOnclick: true }),
    true
  );

  // Strips quge5 popunder from mixed snippet while preserving Monetag verification meta tags
  const mixed = `<meta name="monetag" content="verify-monetag-123" />\n${EXACT_ONCLICK_POPUNDER}`;
  const strippedMixed = stripIntrusivePopunderAdCode(mixed);
  assert.equal(strippedMixed.hadIntrusivePopunder, true);
  assert.equal(strippedMixed.removedCount, 1);
  assert.equal(strippedMixed.cleanedCode, '<meta name="monetag" content="verify-monetag-123" />');
  assert.doesNotMatch(strippedMixed.cleanedCode, /quge5\.com|313598/);
  assert.match(strippedMixed.cleanedCode, /name="monetag"/);

  // Stripping pure popunder yields empty string and non-renderable code
  assert.equal(sanitizeAdCodePayload(EXACT_ONCLICK_POPUNDER), '');
  assert.equal(hasRenderableAdCode(EXACT_ONCLICK_POPUNDER), false);

  const popunderAnalysis = analyzeAdCodeSnippet(EXACT_ONCLICK_POPUNDER);
  assert.equal(popunderAnalysis.hasIntrusivePopunder, true);
  assert.ok(popunderAnalysis.warnings.some((w) => /Popunder|OnClick/i.test(w)));

  // Container slot normalizers strip pasted quge5 popunder while preserving Monetag <meta>
  assert.equal(
    normalizeStandardAdSlotConfig({
      enabled: true,
      type: 'code',
      code: EXACT_ONCLICK_POPUNDER
    }).code,
    ''
  );
  assert.equal(
    normalizeInArticleAdSlotConfig('slot1', {
      enabled: true,
      code: EXACT_ONCLICK_POPUNDER
    }).code,
    ''
  );
  assert.equal(
    normalizeHomepageInFeedAdSlotConfig('slot1', {
      enabled: true,
      code: EXACT_ONCLICK_POPUNDER
    }).code,
    ''
  );
  assert.equal(
    normalizeGlobalAdScriptConfig({
      enabled: true,
      code: mixed
    }).code,
    '<meta name="monetag" content="verify-monetag-123" />'
  );

  // Root /sw.js must be present for Classic Push
  assert.equal(fs.existsSync(path.resolve('public/sw.js')), true);

  console.log('✓ 1. OnClick container isolation, Monetag URL/meta preservation & /sw.js verified');
}

async function testRuntimeMonetagExecutionAndContainerPopunderBlocking(): Promise<void> {
  __resetGlobalAdScriptsCacheForTests();
  __resetMonetagVignetteCacheForTests();
  __resetPopunderGuardAndOverlayCacheForTests();
  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', {
    url: 'https://isezerano.online/'
  });

  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevLocalStorage = (globalThis as any).localStorage;
  const prevFetch = (globalThis as any).fetch;
  const prevCss = (globalThis as any).CSS;
  const prevMutationObserver = (globalThis as any).MutationObserver;
  const prevResizeObserver = (globalThis as any).ResizeObserver;
  const prevRAF = (globalThis as any).requestAnimationFrame;
  const prevCAF = (globalThis as any).cancelAnimationFrame;

  const settingsWithMonetag: AdsSettings = {
    ...DEFAULT_ADS_SETTINGS,
    masterEnabled: true,
    vignetteAd: {
      enabled: true,
      zoneId: VERIFIED_MONETAG_PRESETS.vignette.zoneId,
      scriptUrl: VERIFIED_MONETAG_PRESETS.vignette.scriptUrl,
      mobileEnabled: true,
      desktopEnabled: true
    },
    inPagePushAd: {
      enabled: true,
      zoneId: VERIFIED_MONETAG_PRESETS.inPagePush.zoneId,
      scriptUrl: VERIFIED_MONETAG_PRESETS.inPagePush.scriptUrl,
      mobileEnabled: true,
      desktopEnabled: true
    },
    onclickAd: {
      enabled: false,
      zoneId: VERIFIED_MONETAG_PRESETS.onclick.zoneId,
      scriptUrl: VERIFIED_MONETAG_PRESETS.onclick.scriptUrl,
      mobileEnabled: true,
      desktopEnabled: true
    },
    aboveFooterAd: {
      enabled: true,
      type: 'code',
      label: 'Advertisement',
      code: `${EXACT_ONCLICK_POPUNDER}<div class="safe-footer"><script src="https://cdn.example.com/footer-native.js"></script></div>`
    },
    globalScripts: {
      enabled: true,
      provider: 'monetag',
      code: `<meta name="monetag" content="verify-keep-me" />${EXACT_ONCLICK_POPUNDER}`,
      mobileEnabled: true,
      desktopEnabled: true
    }
  };

  const toFirestoreRestFields = (val: any): any => {
    if (val === null || val === undefined) return { nullValue: null };
    if (typeof val === 'boolean') return { booleanValue: val };
    if (typeof val === 'number') return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
    if (typeof val === 'string') return { stringValue: val };
    if (Array.isArray(val)) return { arrayValue: { values: val.map(toFirestoreRestFields) } };
    if (typeof val === 'object') {
      const fields: Record<string, any> = {};
      for (const [k, v] of Object.entries(val)) {
        if (v !== undefined) fields[k] = toFirestoreRestFields(v);
      }
      return { mapValue: { fields } };
    }
    return { stringValue: String(val) };
  };

  __resetAdsSettingsCacheForTests();
  (dom.window as any).requestAnimationFrame = (cb: FrameRequestCallback) =>
    dom.window.setTimeout(() => cb(Date.now()), 0);
  (dom.window as any).cancelAnimationFrame = (id: number) => dom.window.clearTimeout(id);
  (globalThis as any).window = dom.window;
  (globalThis as any).document = dom.window.document;
  (globalThis as any).CSS = { escape: (v: string) => v };
  (globalThis as any).MutationObserver = dom.window.MutationObserver;
  (globalThis as any).ResizeObserver = undefined;
  (globalThis as any).requestAnimationFrame = (dom.window as any).requestAnimationFrame;
  (globalThis as any).cancelAnimationFrame = (dom.window as any).cancelAnimationFrame;
  (globalThis as any).localStorage = {
    getItem: (key: string) =>
      key === 'isezerano_ads_settings' ? JSON.stringify(settingsWithMonetag) : null,
    setItem: () => undefined,
    removeItem: () => undefined
  };
  (globalThis as any).fetch = async () => ({
    ok: true,
    json: async () => ({ fields: toFirestoreRestFields(settingsWithMonetag).mapValue.fields })
  });

  const container = dom.window.document.getElementById('root')!;
  const root = createRoot(container);

  try {
    root.render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(MonetagVignetteBanner, { currentPage: 'home' }),
        React.createElement(GlobalAdScripts, { currentPage: 'home' }),
        React.createElement(AdSlot, { placement: 'above_footer' }),
        React.createElement(InArticleAdSlot, {
          slotId: 'slot1',
          articleId: 'post-pop-test',
          slotConfig: {
            enabled: true,
            provider: 'monetag',
            afterParagraph: 3,
            mobileEnabled: true,
            desktopEnabled: true,
            label: 'Advertisement',
            code: EXACT_ONCLICK_POPUNDER
          }
        }),
        React.createElement(HomepageInFeedAdSlot, {
          slotId: 'slot1',
          feedContext: 'frontpage',
          slotConfig: {
            enabled: true,
            provider: 'monetag',
            afterPost: 4,
            mobileEnabled: true,
            desktopEnabled: true,
            label: 'Kwamamaza',
            code: `${EXACT_ONCLICK_POPUNDER}<div class="safe-feed"><script src="https://cdn.example.com/feed-native.js" data-zone="777"></script></div>`
          }
        })
      )
    );

    await new Promise((r) => setTimeout(r, 160));

    // Vignette & <meta name="monetag"> mount cleanly; un-versioned legacy In-Page Push & unauthorized quge5 stay blocked
    assert.ok(
      dom.window.document.querySelector(`script[src="${VERIFIED_MONETAG_PRESETS.vignette.scriptUrl}"]`),
      'Monetag Vignette script must execute when enabled'
    );
    assert.equal(
      dom.window.document.querySelectorAll('script[src*="nap5k.com"], script[data-zone="12322744"], script[data-zone="12321969"]').length,
      0,
      'Legacy un-versioned Monetag In-Page Push must stay disabled by default'
    );
    assert.equal(
      dom.window.document.head.querySelector('meta[name="monetag"]')?.getAttribute('content'),
      'verify-keep-me'
    );
    assert.equal(
      dom.window.document.querySelectorAll('script[src*="quge5.com"], script[data-zone="313598"]').length,
      0,
      'Unauthorized quge5.com popunder must stay blocked when onclickAd is disabled'
    );

    // Pure popunder In-Article slot collapses; Above Footer & Homepage In-Feed render safe native banners
    assert.equal(container.querySelector('[data-testid="in-article-ad-slot1"]'), null);
    assert.ok(container.querySelector('[data-ad-placement="above_footer"] .safe-footer script[src="https://cdn.example.com/footer-native.js"]'));
    const feedSlot = container.querySelector('[data-testid="homepage-in-feed-ad-slot1"]');
    assert.ok(feedSlot);
    assert.ok(feedSlot.querySelector('.safe-feed script[src="https://cdn.example.com/feed-native.js"]'));
    assert.match(feedSlot.textContent || '', /Kwamamaza/);
  } finally {
    root.unmount();
    await new Promise((r) => setTimeout(r, 20));
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).localStorage = prevLocalStorage;
    (globalThis as any).fetch = prevFetch;
    (globalThis as any).CSS = prevCss;
    (globalThis as any).MutationObserver = prevMutationObserver;
    (globalThis as any).ResizeObserver = prevResizeObserver;
    (globalThis as any).requestAnimationFrame = prevRAF;
    (globalThis as any).cancelAnimationFrame = prevCAF;
  }

  console.log('✓ 2. Runtime Monetag Vignette/In-Page Push/meta + popunder isolation across ad slots verified');
}

function testHomepageInFeedDefaultsPlannerAndRendering(): void {
  const defaults = normalizeHomepageInFeedAdsSettings(undefined);
  assert.equal(defaults.slot1.afterPost, DEFAULT_HOMEPAGE_IN_FEED_SLOT_POSITIONS.slot1);
  assert.equal(defaults.slot2.afterPost, DEFAULT_HOMEPAGE_IN_FEED_SLOT_POSITIONS.slot2);
  assert.equal(defaults.slot3.afterPost, DEFAULT_HOMEPAGE_IN_FEED_SLOT_POSITIONS.slot3);
  assert.equal(defaults.slot1.afterPost, 4);
  assert.equal(defaults.slot2.afterPost, 8);
  assert.equal(defaults.slot3.afterPost, 12);
  assert.equal(defaults.slot1.enabled, false);
  assert.equal(defaults.slot1.provider, 'monetag');
  assert.equal(defaults.slot1.label, 'Advertisement');
  assert.equal(defaults.slot1.mobileEnabled, true);
  assert.equal(defaults.slot1.desktopEnabled, true);

  assert.equal(clampHomepageInFeedPosition(-2, 4), 1);
  assert.equal(clampHomepageInFeedPosition(999, 8), 50);
  assert.equal(clampHomepageInFeedPosition('invalid', 12), 12);

  const settingsWithAllThree: AdsSettings = {
    ...DEFAULT_ADS_SETTINGS,
    masterEnabled: true,
    homepageInFeedAds: {
      slot1: {
        ...DEFAULT_HOMEPAGE_IN_FEED_ADS_SETTINGS.slot1,
        enabled: true,
        provider: 'monetag',
        afterPost: 4,
        label: 'Advertisement',
        code: '<div class="feed-ad-1">Feed Slot 1</div>'
      },
      slot2: {
        ...DEFAULT_HOMEPAGE_IN_FEED_ADS_SETTINGS.slot2,
        enabled: true,
        provider: 'other',
        providerLabel: 'Partner Direct',
        afterPost: 8,
        label: 'Kwamamaza',
        code: '<div class="feed-ad-2">Feed Slot 2</div>'
      },
      slot3: {
        ...DEFAULT_HOMEPAGE_IN_FEED_ADS_SETTINGS.slot3,
        enabled: true,
        provider: 'monetag',
        afterPost: 12,
        label: 'Advertisement',
        mobileEnabled: true,
        desktopEnabled: false,
        code: '<div class="feed-ad-3">Feed Slot 3</div>'
      }
    }
  };

  const shortPlan = buildHomepageAdPlan({
    totalPosts: 3,
    adsSettings: settingsWithAllThree,
    deviceType: 'desktop'
  });
  assert.deepEqual(shortPlan.placedSlots, []);

  const desktopPlan = buildHomepageAdPlan({
    totalPosts: 14,
    adsSettings: settingsWithAllThree,
    deviceType: 'desktop'
  });
  assert.deepEqual(desktopPlan.placedSlots, ['slot1', 'slot2']);
  assert.ok(desktopPlan.skippedSlots.some((s) => s.slotId === 'slot3' && s.reason === 'device_hidden'));

  const mobilePlan = buildHomepageAdPlan({
    totalPosts: 14,
    adsSettings: settingsWithAllThree,
    deviceType: 'mobile'
  });
  assert.deepEqual(mobilePlan.placedSlots, ['slot1', 'slot2', 'slot3']);

  const duplicatePlan = buildHomepageAdPlan({
    totalPosts: 10,
    adsSettings: {
      ...settingsWithAllThree,
      homepageInFeedAds: {
        ...settingsWithAllThree.homepageInFeedAds!,
        slot2: { ...settingsWithAllThree.homepageInFeedAds!.slot2, afterPost: 4 }
      }
    },
    deviceType: 'desktop'
  });
  assert.deepEqual(duplicatePlan.placedSlots, ['slot1']);
  assert.ok(
    duplicatePlan.skippedSlots.some(
      (s) => s.slotId === 'slot2' && s.reason === 'adjacent_ad_prevented'
    )
  );

  const prevLs = (globalThis as any).localStorage;
  (globalThis as any).localStorage = {
    getItem: (k: string) => (k === 'isezerano_ads_settings' ? JSON.stringify(settingsWithAllThree) : null),
    setItem: () => undefined,
    removeItem: () => undefined
  };

  try {
    const samplePosts = makeSamplePosts(14, 'National News');
    const categories = [
      { id: 'cat-1', name: 'National News', slug: 'national-news', description: 'Top national reporting.' }
    ];

    const frontPageHtml = renderToString(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(
          WebsiteDesignProvider,
          null,
          React.createElement(HomeView, {
            onNavigate: () => undefined,
            posts: samplePosts,
            categories,
            commentCounts: {},
            isNewsLoading: false,
            selectedCategory: 'All Categories'
          })
        )
      )
    );
    assert.match(frontPageHtml, /data-testid="homepage-in-feed-ad-slot1"/);
    assert.match(frontPageHtml, /data-testid="homepage-in-feed-ad-slot2"/);
    const domCheck = new JSDOM(`<body>${frontPageHtml}</body>`);
    const asideNodes = Array.from(
      domCheck.window.document.querySelectorAll('[data-ad-placement^="homepage_in_feed_"]')
    );
    assert.equal(asideNodes.length, 2);
    for (const node of asideNodes) {
      assert.equal(node.closest('article'), null, 'Feed ad must never be nested inside an <article>');
    }

    const filteredHtml = renderToString(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(
          WebsiteDesignProvider,
          null,
          React.createElement(HomeView, {
            onNavigate: () => undefined,
            posts: samplePosts,
            categories,
            commentCounts: {},
            isNewsLoading: false,
            selectedCategory: 'National News'
          })
        )
      )
    );
    assert.match(filteredHtml, /data-testid="homepage-in-feed-ad-slot1"/);
    assert.match(filteredHtml, /data-testid="homepage-in-feed-ad-slot2"/);

    const disabledSettings: AdsSettings = { ...settingsWithAllThree, masterEnabled: false };
    (globalThis as any).localStorage = {
      getItem: (k: string) => (k === 'isezerano_ads_settings' ? JSON.stringify(disabledSettings) : null),
      setItem: () => undefined,
      removeItem: () => undefined
    };
    const hiddenHtml = renderToString(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(
          WebsiteDesignProvider,
          null,
          React.createElement(HomeView, {
            onNavigate: () => undefined,
            posts: samplePosts,
            categories,
            commentCounts: {},
            isNewsLoading: false,
            selectedCategory: 'All Categories'
          })
        )
      )
    );
    assert.doesNotMatch(hiddenHtml, /homepage_in_feed_/);
  } finally {
    (globalThis as any).localStorage = prevLs;
  }

  console.log('✓ 3. Homepage In-Feed Ads planner, defaults (4/8/12), device visibility & HomeView SSR outside-<article> placement verified');
}

function testAdminUiMonetagAndCommentRulesAudit(): void {
  const adminFeedHtml = renderToString(
    React.createElement(HomepageInFeedAdManagerSection, {
      homepageInFeedAds: DEFAULT_HOMEPAGE_IN_FEED_ADS_SETTINGS,
      isSaving: false,
      onUpdateSlot: () => undefined,
      onSaveSlot: () => undefined
    })
  );
  assert.match(adminFeedHtml, /HOMEPAGE IN-FEED ADS/);
  assert.match(adminFeedHtml, /5\. Homepage In-Feed Ad Slot 1/);
  assert.match(adminFeedHtml, /6\. Homepage In-Feed Ad Slot 2/);
  assert.match(adminFeedHtml, /7\. Homepage In-Feed Ad Slot 3/);
  assert.match(adminFeedHtml, /Kwamamaza/);
  assert.match(adminFeedHtml, /Advertisement/);

  const adsMgrSrc = fs.readFileSync(path.resolve('src/components/AdsManager.tsx'), 'utf8');
  assert.doesNotMatch(adsMgrSrc, /ads-below-header-manager|ads-below-article-manager|1\. Header Advertising Area/);
  assert.match(adsMgrSrc, /2\. Above Website Footer/);
  assert.match(adsMgrSrc, /Monetag Vignette Banner/);
  assert.match(adsMgrSrc, /<InArticleAdManagerSection/);
  assert.match(adsMgrSrc, /<HomepageInFeedAdManagerSection/);
  assert.match(adsMgrSrc, /normalizeHomepageInFeedAdsSettings/);
  assert.doesNotMatch(adsMgrSrc, /HilltopAds|floatingVideoAd|aboveHeaderVideoAd|TopVideoAd|ShopVimeo|vimeo/i);

  const inArticleMgrSrc = fs.readFileSync(path.resolve('src/components/InArticleAdManagerSection.tsx'), 'utf8');
  assert.match(inArticleMgrSrc, /ads-in-page-push-manager/);
  assert.match(inArticleMgrSrc, /ads-onclick-manager/);
  assert.match(inArticleMgrSrc, /\/sw\.js/);
  assert.match(inArticleMgrSrc, /Direct Link Sponsored Ad Card/);
  assert.doesNotMatch(inArticleMgrSrc, /HilltopAds|VAST/i);

  const commentSectionSrc = fs.readFileSync(
    path.resolve('src/components/ArticleCommentsSection.tsx'),
    'utf8'
  );
  assert.match(
    commentSectionSrc,
    /orphanThreads\.map[\s\S]*renderCommentCard\(reply,\s*\{\s*isReply:\s*true,\s*rootParentId:\s*reply\.id\s*\}/
  );

  const rulesSrc = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
  assert.match(rulesSrc, /function hasValidParentComment\(/);
  assert.match(rulesSrc, /function hasValidOwnershipAfterForComment\(/);
  assert.doesNotMatch(rulesSrc, /function hasValidOwnershipAfterForToken\(/);
  assert.match(rulesSrc, /function hasValidPeerDocsAfterForOwnership\(/);
  assert.match(rulesSrc, /function hasValidTokenAfterForOwnership\(/);
  assert.doesNotMatch(rulesSrc, /\$\(getAfter\(/);
  const ownershipPeerFn = (rulesSrc.match(/function hasValidPeerDocsAfterForOwnership[\s\S]*?\n\s*\}/) || [''])[0];
  assert.doesNotMatch(ownershipPeerFn, /getAfter\(/);
  assert.doesNotMatch(ownershipPeerFn, /comments\/\$\(commentId\)\)/);
  const ownershipTokenAfterFn = (rulesSrc.match(/function hasValidTokenAfterForOwnership[\s\S]*?\n\s*\}/) || [''])[0];
  assert.doesNotMatch(ownershipTokenAfterFn, /comments\/\$\(commentId\)\)/);
  const ownershipUpdateFn = (rulesSrc.match(/function isValidPublicOwnershipUpdate[\s\S]*?\n\s*\}/) || [''])[0];
  assert.doesNotMatch(ownershipUpdateFn, /(?:existsAfter|getAfter)\(/);
  const tokensMatchBlock = (rulesSrc.match(/match \/tokens\/\{tokenId\}[\s\S]*?\n\s*\}/) || [''])[0];
  assert.doesNotMatch(tokensMatchBlock, /(?:existsAfter|getAfter)\(/);
  assert.match(
    rulesSrc,
    /isValidCommentId\(data\.parentId\)[\s\S]*?exists\([^)]*comments\/\$\(data\.parentId\)\)[\s\S]*?hasValidParentComment\(data\)/
  );

  console.log('✓ 4. Admin UI Monetag layout, orphan-reply fix & acyclic Firestore rules verified');
}

async function testOptInGlobalOnclickVsDomGuardAndLinkSafety(): Promise<void> {
  __resetGlobalAdScriptsCacheForTests();
  __resetMonetagVignetteCacheForTests();
  __resetAdsSettingsCacheForTests();
  __resetPopunderGuardAndOverlayCacheForTests();

  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div><a id="article-link" href="/blog/test-story">Read Story</a></body></html>', {
    url: 'https://isezerano.online/blog/test-story'
  });

  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevLocalStorage = (globalThis as any).localStorage;
  const prevFetch = (globalThis as any).fetch;
  const prevCss = (globalThis as any).CSS;
  const prevMutationObserver = (globalThis as any).MutationObserver;
  const prevResizeObserver = (globalThis as any).ResizeObserver;
  const prevRAF = (globalThis as any).requestAnimationFrame;
  const prevCAF = (globalThis as any).cancelAnimationFrame;

  (dom.window as any).requestAnimationFrame = (cb: FrameRequestCallback) =>
    dom.window.setTimeout(() => cb(Date.now()), 0);
  (dom.window as any).cancelAnimationFrame = (id: number) => dom.window.clearTimeout(id);
  (globalThis as any).window = dom.window;
  (globalThis as any).document = dom.window.document;
  (globalThis as any).CSS = { escape: (v: string) => v };
  (globalThis as any).MutationObserver = dom.window.MutationObserver;
  (globalThis as any).ResizeObserver = undefined;
  (globalThis as any).requestAnimationFrame = (dom.window as any).requestAnimationFrame;
  (globalThis as any).cancelAnimationFrame = (dom.window as any).cancelAnimationFrame;

  // Explicitly enable Monetag Onclick in global controller; container slots remain safe & never open tabs on normal clicks
  const onclickEnabledSettings: AdsSettings = {
    ...DEFAULT_ADS_SETTINGS,
    masterEnabled: true,
    onclickAd: {
      enabled: true,
      zoneId: VERIFIED_MONETAG_PRESETS.onclick.zoneId,
      scriptUrl: VERIFIED_MONETAG_PRESETS.onclick.scriptUrl,
      mobileEnabled: true,
      desktopEnabled: true
    }
  };

  const toFirestoreRestFields = (val: any): any => {
    if (val === null || val === undefined) return { nullValue: null };
    if (typeof val === 'boolean') return { booleanValue: val };
    if (typeof val === 'number') return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
    if (typeof val === 'string') return { stringValue: val };
    if (Array.isArray(val)) return { arrayValue: { values: val.map(toFirestoreRestFields) } };
    if (typeof val === 'object') {
      const fields: Record<string, any> = {};
      for (const [k, v] of Object.entries(val)) {
        if (v !== undefined) fields[k] = toFirestoreRestFields(v);
      }
      return { mapValue: { fields } };
    }
    return { stringValue: String(val) };
  };

  let unexpectedOpenCount = 0;
  (dom.window as any).open = () => {
    unexpectedOpenCount += 1;
    return null;
  };
  (globalThis as any).localStorage = {
    getItem: (key: string) =>
      key === 'isezerano_ads_settings' ? JSON.stringify(onclickEnabledSettings) : null,
    setItem: () => undefined,
    removeItem: () => undefined
  };
  (globalThis as any).fetch = async () => ({
    ok: true,
    json: async () => ({ fields: toFirestoreRestFields(onclickEnabledSettings).mapValue.fields })
  });

  const container = dom.window.document.getElementById('root')!;
  const root = createRoot(container);

  try {
    root.render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(GlobalAdScripts, { currentPage: 'blog' }),
        React.createElement(InArticleAdSlot, {
          slotId: 'slot1',
          articleId: 'audit-article-1',
          slotConfig: {
            enabled: true,
            provider: 'monetag',
            afterParagraph: 3,
            mobileEnabled: true,
            desktopEnabled: true,
            label: 'Advertisement',
            code: '<div class="monetag-native"><script src="https://cdn.example.com/native-banner.js" data-zone="888222"></script></div>'
          }
        })
      )
    );

    await new Promise((r) => setTimeout(r, 140));

    // A. Explicitly enabled Monetag Onclick executes once globally via GlobalAdScripts
    assert.equal(
      dom.window.document.head.querySelectorAll('script[data-isezerano-global-ad="monetag-onclick"]').length,
      1
    );

    // B. Native Banner in article mounts cleanly
    assert.ok(
      container.querySelector('[data-testid="in-article-ad-slot1"] .monetag-native script[src="https://cdn.example.com/native-banner.js"]')
    );

    // C. MutationObserver DOM guard still strips rogue non-Monetag popunder scripts/iframes
    const rogueIframe = dom.window.document.createElement('iframe');
    rogueIframe.src = 'https://glizauvo.net/pop';
    dom.window.document.body.appendChild(rogueIframe);
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(dom.window.document.querySelectorAll('iframe[src*="glizauvo.net"]').length, 0);

    // D. Clicking an ordinary article link works normally
    const linkEl = dom.window.document.getElementById('article-link') as HTMLAnchorElement;
    let defaultPrevented = false;
    linkEl.addEventListener('click', (e) => {
      defaultPrevented = e.defaultPrevented;
    });
    linkEl.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
    assert.equal(unexpectedOpenCount, 0);
    assert.equal(defaultPrevented, false);
  } finally {
    root.unmount();
    await new Promise((r) => setTimeout(r, 20));
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).localStorage = prevLocalStorage;
    (globalThis as any).fetch = prevFetch;
    (globalThis as any).CSS = prevCss;
    (globalThis as any).MutationObserver = prevMutationObserver;
    (globalThis as any).ResizeObserver = prevResizeObserver;
    (globalThis as any).requestAnimationFrame = prevRAF;
    (globalThis as any).cancelAnimationFrame = prevCAF;
  }

  console.log('✓ 5. Opt-in global Monetag Onclick, rogue popunder DOM guard & article click safety verified');
}

function testAdsManagerSaveReloadNormalizationWithMonetag(): void {
  const monetagInPagePushTag =
    "<script>(function(s){s.dataset.zone='12322744',s.src='https://nap5k.com/tag.min.js'})([document.documentElement, document.body].filter(Boolean).pop().appendChild(document.createElement('script')))</script>";
  const commentedNativeBanner =
    '<!-- Monetag Native Banner (no popunder) -->\n<div class="native-slot"><script src="https://cdn.example.com/native-unit.js" async></script></div>';

  assert.equal(detectIntrusivePopunderAdCode(monetagInPagePushTag), false);
  assert.equal(detectInPagePushScriptCode(monetagInPagePushTag), true);
  assert.equal(isSafeAdScriptUrl('https://nap5k.com/tag.min.js'), false);
  assert.equal(
    isSafeAdScriptUrl('https://nap5k.com/tag.min.js', { allowAuthorizedInPagePush: true }),
    true
  );
  assert.equal(sanitizeAdCodePayload(monetagInPagePushTag), '');

  assert.equal(detectIntrusivePopunderAdCode(commentedNativeBanner), false);
  const commentBannerAnalysis = analyzeAdCodeSnippet(commentedNativeBanner);
  assert.equal(commentBannerAnalysis.hasIntrusivePopunder, false);
  assert.deepEqual(commentBannerAnalysis.warnings, []);
  assert.equal(
    normalizeInArticleAdSlotConfig('slot1', { enabled: true, code: commentedNativeBanner }).code,
    commentedNativeBanner
  );
  assert.equal(
    normalizeStandardAdSlotConfig({ enabled: true, type: 'code', code: monetagInPagePushTag }).code,
    ''
  );
  assert.equal(
    normalizeGlobalAdScriptConfig({
      enabled: true,
      code: `<meta name="monetag" content="verify-keep" />\n${monetagInPagePushTag}`
    }).code,
    '<meta name="monetag" content="verify-keep" />'
  );

  // Explicit admin opt-in with policyVersion preserves toggleable config cleanly
  const optedIn = normalizeInPagePushAdConfig({
    enabled: true,
    zoneId: '12322744',
    scriptUrl: 'https://nap5k.com/tag.min.js',
    mobileEnabled: true,
    desktopEnabled: true,
    policyVersion: IN_PAGE_PUSH_POLICY_VERSION
  });
  assert.equal(optedIn.enabled, true);
  assert.equal(optedIn.policyVersion, IN_PAGE_PUSH_POLICY_VERSION);

  // AdsManager normalizes Vignette, In-Page Push, Onclick & Footer configs cleanly
  const adsMgrSrc = fs.readFileSync(path.resolve('src/components/AdsManager.tsx'), 'utf8');
  assert.match(adsMgrSrc, /normalizeStandardAdSlotConfig\(/);
  assert.match(adsMgrSrc, /normalizeVignetteAdConfig\(/);
  assert.match(adsMgrSrc, /normalizeInPagePushAdConfig\(/);
  assert.match(adsMgrSrc, /normalizeOnclickAdConfig\(/);

  console.log('✓ 6. In-Page Push stripped from generic slots, native banners preserved & AdsManager normalization verified');
}

async function testCloudflareHeaderMediaWorkerAndKvLifecycle(): Promise<void> {
  __resetJwksCacheForTests();

  // Generate an ephemeral RSA-2048 keypair + matching JWK to test real RS256 Firebase ID Token verification
  const subtle = crypto.webcrypto.subtle;
  const keyPair = await subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256'
    },
    true,
    ['sign', 'verify']
  );
  const publicJwk = {
    ...(await subtle.exportKey('jwk', keyPair.publicKey)),
    kid: 'test-firebase-key-1',
    alg: 'RS256',
    use: 'sig'
  };

  const toB64Url = (bufOrStr: Uint8Array | string) =>
    Buffer.from(bufOrStr)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');

  const nowSec = Math.floor(Date.now() / 1000);
  const signIdToken = async (claimsOverride: Record<string, any> = {}, kid = 'test-firebase-key-1') => {
    const header = toB64Url(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' }));
    const payload = toB64Url(
      JSON.stringify({
        iss: 'https://securetoken.google.com/isezerano-news',
        aud: 'isezerano-news',
        sub: 'admin-uid-123',
        auth_time: nowSec - 60,
        iat: nowSec - 10,
        exp: nowSec + 3600,
        email: 'twizerefelix90@gmail.com',
        email_verified: true,
        firebase: {
          sign_in_provider: 'google.com'
        },
        ...claimsOverride
      })
    );
    const sigBuf = await subtle.sign(
      'RSASSA-PKCS1-v1_5',
      keyPair.privateKey,
      new TextEncoder().encode(`${header}.${payload}`)
    );
    return `${header}.${payload}.${toB64Url(new Uint8Array(sigBuf))}`;
  };

  // Simulated Cloudflare KV namespace store
  const kvStore = new Map<string, { value: ArrayBuffer; metadata: any }>();
  const mockKv = {
    async put(key: string, value: ArrayBuffer | Uint8Array, options?: { metadata?: any }) {
      const copy = value instanceof ArrayBuffer ? new Uint8Array(value.slice(0)) : new Uint8Array(value);
      kvStore.set(key, { value: copy.buffer as ArrayBuffer, metadata: options?.metadata || {} });
    },
    async getWithMetadata(key: string) {
      return kvStore.get(key) || { value: null, metadata: null };
    },
    async delete(key: string) {
      kvStore.delete(key);
    }
  };

  const env = {
    HEADER_MEDIA_KV: mockKv,
    FIREBASE_PROJECT_ID: 'isezerano-news',
    ADMIN_EMAIL: 'twizerefelix90@gmail.com',
    PUBLIC_BASE_URL: 'https://isezerano.online'
  };
  const deps = {
    nowSec,
    getJwks: async () => [publicJwk]
  };

  // Create real WebP test images via sharp
  const webpBytesA = await sharp({
    create: { width: 1600, height: 400, channels: 4, background: { r: 15, g: 118, b: 110, alpha: 1 } }
  })
    .webp({ quality: 82 })
    .toBuffer();
  const webpBytesB = await sharp({
    create: { width: 1400, height: 360, channels: 4, background: { r: 30, g: 58, b: 138, alpha: 1 } }
  })
    .webp({ quality: 82 })
    .toBuffer();

  // 1. Health & CORS check
  const healthRes = await handleHeaderMediaRequest(
    new Request('https://isezerano.online/header-bg/health', {
      method: 'GET',
      headers: { Origin: 'https://isezerano.online' }
    }),
    env,
    null,
    deps
  );
  assert.equal(healthRes.status, 200);
  const healthJson: any = await healthRes.json();
  assert.equal(healthJson.ok, true);
  assert.equal(healthJson.kvConfigured, true);

  // 2. Reject missing/invalid/non-admin/expired/tampered auth tokens
  const buildUploadReq = (bytes: Uint8Array | Buffer, mime: string, token?: string, previousUrl?: string) => {
    const fd = new FormData();
    const copied = new Uint8Array(bytes.byteLength);
    copied.set(bytes);
    fd.append('file', new File([copied], 'banner.webp', { type: mime }));
    if (previousUrl) fd.append('previousUrl', previousUrl);
    return new Request('https://isezerano.online/header-bg/upload', {
      method: 'POST',
      headers: {
        Origin: 'https://isezerano.online',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: fd
    });
  };

  assert.equal((await handleHeaderMediaRequest(buildUploadReq(webpBytesA, 'image/webp'), env, null, deps)).status, 401);

  const expiredTok = await signIdToken({ exp: nowSec - 10 });
  assert.equal((await handleHeaderMediaRequest(buildUploadReq(webpBytesA, 'image/webp', expiredTok), env, null, deps)).status, 401);

  const wrongAudTok = await signIdToken({ aud: 'other-project', iss: 'https://securetoken.google.com/other-project' });
  assert.equal((await handleHeaderMediaRequest(buildUploadReq(webpBytesA, 'image/webp', wrongAudTok), env, null, deps)).status, 401);

  const nonAdminTok = await signIdToken({ email: 'attacker@gmail.com' });
  assert.equal((await handleHeaderMediaRequest(buildUploadReq(webpBytesA, 'image/webp', nonAdminTok), env, null, deps)).status, 403);

  const unverifiedTok = await signIdToken({ email_verified: false });
  assert.equal((await handleHeaderMediaRequest(buildUploadReq(webpBytesA, 'image/webp', unverifiedTok), env, null, deps)).status, 403);

  const validAdminTok = await signIdToken();
  const [tH, tP, tS] = validAdminTok.split('.');
  const tamperedPayload = toB64Url(
    JSON.stringify({
      iss: 'https://securetoken.google.com/isezerano-news',
      aud: 'isezerano-news',
      sub: 'tampered',
      auth_time: nowSec - 60,
      iat: nowSec - 10,
      exp: nowSec + 3600,
      email: 'twizerefelix90@gmail.com',
      email_verified: true,
      firebase: { sign_in_provider: 'google.com' }
    })
  );
  assert.equal(
    (await handleHeaderMediaRequest(buildUploadReq(webpBytesA, 'image/webp', `${tH}.${tamperedPayload}.${tS}`), env, null, deps)).status,
    401
  );

  // 3. Reject spoofed MIME / SVG disguised as image/webp
  const fakeWebpPayload = new TextEncoder().encode('<svg onload="alert(1)"></svg>');
  const spoofRes = await handleHeaderMediaRequest(
    buildUploadReq(fakeWebpPayload, 'image/webp', validAdminTok),
    env,
    null,
    deps
  );
  assert.equal(spoofRes.status, 415);

  // 4. Verified Admin upload succeeds -> stores in KV -> public GET/HEAD returns immutable WebP
  const uploadResA = await handleHeaderMediaRequest(
    buildUploadReq(webpBytesA, 'image/webp', validAdminTok),
    env,
    null,
    deps
  );
  assert.equal(uploadResA.status, 201);
  const uploadJsonA: any = await uploadResA.json();
  assert.equal(uploadJsonA.success, true);
  assert.match(uploadJsonA.url, /^https:\/\/isezerano\.online\/header-bg\/hdr_bg_[a-z0-9_]+\.webp$/);
  assert.equal(kvStore.size, 1);
  assert.equal(isManagedCloudflareHeaderBgUrl(uploadJsonA.url), true);
  assert.equal(extractManagedHeaderBackgroundKey(uploadJsonA.url), uploadJsonA.key);

  const getResA = await handleHeaderMediaRequest(
    new Request(uploadJsonA.url, {
      method: 'GET',
      headers: { Origin: 'https://isezerano.online' }
    }),
    env,
    null,
    deps
  );
  assert.equal(getResA.status, 200);
  assert.equal(getResA.headers.get('Content-Type'), 'image/webp');
  assert.equal(getResA.headers.get('Cache-Control'), 'public, max-age=31536000, immutable');
  assert.equal(getResA.headers.get('Access-Control-Allow-Origin'), 'https://isezerano.online');
  assert.equal(getResA.headers.get('Vary'), 'Origin');
  const fetchedBytesA = new Uint8Array(await getResA.arrayBuffer());
  assert.equal(Buffer.compare(Buffer.from(fetchedBytesA), webpBytesA), 0);

  const directGetNoOrigin = await handleHeaderMediaRequest(new Request(uploadJsonA.url, { method: 'GET' }), env, null, deps);
  assert.equal(directGetNoOrigin.status, 200);
  assert.equal(directGetNoOrigin.headers.get('Access-Control-Allow-Origin'), null);

  const headResA = await handleHeaderMediaRequest(new Request(uploadJsonA.url, { method: 'HEAD' }), env, null, deps);
  assert.equal(headResA.status, 200);
  assert.equal((await headResA.arrayBuffer()).byteLength, 0);

  // 5. Image replacement -> stores image B in KV & deletes image A
  const uploadResB = await handleHeaderMediaRequest(
    buildUploadReq(webpBytesB, 'image/webp', validAdminTok, uploadJsonA.url),
    env,
    null,
    deps
  );
  assert.equal(uploadResB.status, 201);
  const uploadJsonB: any = await uploadResB.json();
  assert.equal(uploadJsonB.replacedKey, uploadJsonA.key);
  assert.equal(kvStore.size, 1);
  assert.equal(
    (await handleHeaderMediaRequest(new Request(uploadJsonA.url, { method: 'GET' }), env, null, deps)).status,
    404
  );
  assert.equal(
    (await handleHeaderMediaRequest(new Request(uploadJsonB.url, { method: 'GET' }), env, null, deps)).status,
    200
  );

  // 6. Unauthorized delete blocked; authorized Admin delete succeeds
  assert.equal(
    (await handleHeaderMediaRequest(new Request(uploadJsonB.url, { method: 'DELETE' }), env, null, deps)).status,
    401
  );
  assert.equal(
    (
      await handleHeaderMediaRequest(
        new Request(uploadJsonB.url, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${nonAdminTok}` }
        }),
        env,
        null,
        deps
      )
    ).status,
    403
  );
  const delResB = await handleHeaderMediaRequest(
    new Request(uploadJsonB.url, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${validAdminTok}` }
    }),
    env,
    null,
    deps
  );
  assert.equal(delResB.status, 200);
  assert.equal(kvStore.size, 0);
  assert.equal(
    (await handleHeaderMediaRequest(new Request(uploadJsonB.url, { method: 'GET' }), env, null, deps)).status,
    404
  );

  // 7. Existing OG Worker isolation & client validation sanity checks
  assert.equal(parseWorkerBlogPath('/blog/breaking-news', new URLSearchParams()).kind, 'article_page');
  assert.equal(
    (await handleHeaderMediaRequest(new Request('https://isezerano.online/blog/test'), env, null, deps)).status,
    404
  );
  assert.equal(
    validateHeaderBackgroundFile({ name: 'bad.svg', type: 'image/svg+xml', size: 512 } as File).valid,
    false
  );
  assert.equal(
    validateHeaderBackgroundFile({ name: 'banner.webp', type: 'image/webp', size: 80_000 } as File).valid,
    true
  );

  const designSvcSrc = fs.readFileSync(path.resolve('src/services/websiteDesignService.ts'), 'utf8');
  assert.doesNotMatch(designSvcSrc, /image exceeds compact fallback limit/);

  // 8. Real TCP HTTP server roundtrip (POST upload -> GET -> Replace -> DELETE -> 404) & Header styling checks
  const server = http.createServer(async (req, res) => {
    try {
      const host = req.headers.host || '127.0.0.1';
      const chunks: Buffer[] = [];
      for await (const ch of req) {
        chunks.push(Buffer.isBuffer(ch) ? ch : Buffer.from(ch));
      }
      const rawBody = Buffer.concat(chunks);
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (typeof v === 'string') headers.set(k, v);
        else if (Array.isArray(v)) headers.set(k, v.join(', '));
      }
      const method = req.method || 'GET';
      const webReq = new Request(`http://${host}${req.url || '/'}`, {
        method,
        headers,
        body: method === 'GET' || method === 'HEAD' || method === 'DELETE' ? undefined : rawBody
      });
      const webRes = await handleHeaderMediaRequest(webReq, env, null, deps);
      res.statusCode = webRes.status;
      webRes.headers.forEach((val, key) => res.setHeader(key, val));
      const ab = await webRes.arrayBuffer();
      res.end(Buffer.from(ab));
    } catch (err: any) {
      res.statusCode = 500;
      res.end(err?.message || 'Internal error');
    }
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  try {
    const addr = server.address() as { port: number };
    const httpBase = `http://127.0.0.1:${addr.port}/header-bg`;

    const formA = new FormData();
    formA.append('file', new File([new Uint8Array(webpBytesA)], 'hero.webp', { type: 'image/webp' }));
    const upHttpA = await fetch(`${httpBase}/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${validAdminTok}` },
      body: formA
    });
    assert.equal(upHttpA.status, 201);
    const upJsonA: any = await upHttpA.json();
    assert.equal(isManagedCloudflareHeaderBgUrl(upJsonA.url), true);
    assert.equal(isSafeHeaderBackgroundUrl(upJsonA.url), true);

    const normalizedHeaderBg = normalizeHeaderBackgroundSettings({
      mode: 'image',
      imageUrl: upJsonA.url,
      size: 'cover',
      position: 'center',
      overlayEnabled: true,
      overlayOpacity: 0.4
    });
    assert.equal(normalizedHeaderBg.mode, 'image');
    assert.equal(normalizedHeaderBg.imageUrl, upJsonA.url);
    assert.equal(
      resolveHeaderBackgroundOverlayRgba(normalizedHeaderBg, '#0f172a', '#ffffff'),
      'rgba(255, 255, 255, 0.4)'
    );

    const fetchedHttpA = await fetch(`${httpBase}/${upJsonA.key}`);
    assert.equal(fetchedHttpA.status, 200);
    assert.equal(fetchedHttpA.headers.get('content-type'), 'image/webp');
    assert.equal(Buffer.compare(Buffer.from(await fetchedHttpA.arrayBuffer()), webpBytesA), 0);

    // Replace via HTTP
    const formB = new FormData();
    formB.append('file', new File([new Uint8Array(webpBytesB)], 'hero2.webp', { type: 'image/webp' }));
    formB.append('previousUrl', upJsonA.url);
    const upHttpB = await fetch(`${httpBase}/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${validAdminTok}` },
      body: formB
    });
    assert.equal(upHttpB.status, 201);
    const upJsonB: any = await upHttpB.json();
    assert.equal(upJsonB.replacedKey, upJsonA.key);
    assert.equal((await fetch(`${httpBase}/${upJsonA.key}`)).status, 404);
    assert.equal((await fetch(`${httpBase}/${upJsonB.key}`)).status, 200);

    // Delete via HTTP
    const delHttpB = await fetch(`${httpBase}/${upJsonB.key}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${validAdminTok}` }
    });
    assert.equal(delHttpB.status, 200);
    assert.equal((await fetch(`${httpBase}/${upJsonB.key}`)).status, 404);
    // 9. Verify OPTIONS preflight CORS (204 without auth or KV) for all trusted origins, untrusted origin 403 rejection, missing KV 503, internal 500 CORS, and error diagnostics
    const trustedOrigins = [
      'https://isezerano.online',
      'https://www.isezerano.online',
      'https://ais-dev-a7az4u6j4emzxaw3vwjczy-591146875574.europe-west2.run.app'
    ];
    for (const trustedOrigin of trustedOrigins) {
      const preflightRes = await fetch(`${httpBase}/upload`, {
        method: 'OPTIONS',
        headers: {
          Origin: trustedOrigin,
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'Authorization, Content-Type'
        }
      });
      assert.equal(preflightRes.status, 204);
      assert.equal(preflightRes.headers.get('access-control-allow-origin'), trustedOrigin);
      assert.match(preflightRes.headers.get('access-control-allow-methods') || '', /POST.*OPTIONS.*DELETE/);
      assert.equal(preflightRes.headers.get('access-control-allow-headers'), 'Authorization, Content-Type');
      assert.equal(preflightRes.headers.get('access-control-max-age'), '86400');
      assert.equal(preflightRes.headers.get('vary'), 'Origin');
    }

    // Confirm OPTIONS succeeds 204 even without KV binding or auth header
    const noKvOptions = await handleHeaderMediaRequest(
      new Request('https://isezerano.online/header-bg/upload', {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://ais-dev-a7az4u6j4emzxaw3vwjczy-591146875574.europe-west2.run.app',
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'Authorization, Content-Type'
        }
      }),
      { FIREBASE_PROJECT_ID: 'isezerano-news' },
      null,
      deps
    );
    assert.equal(noKvOptions.status, 204);
    assert.equal(
      noKvOptions.headers.get('access-control-allow-origin'),
      'https://ais-dev-a7az4u6j4emzxaw3vwjczy-591146875574.europe-west2.run.app'
    );

    // Reject untrusted origins safely on both OPTIONS and POST (never wildcard, never echoed)
    const untrustedOptions = await fetch(`${httpBase}/upload`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://untrusted-site.example',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'Authorization, Content-Type'
      }
    });
    assert.equal(untrustedOptions.status, 403);
    assert.equal(untrustedOptions.headers.get('access-control-allow-origin'), null);
    assert.equal(untrustedOptions.headers.get('vary'), 'Origin');

    const untrustedPost = await handleHeaderMediaRequest(
      new Request('https://isezerano.online/header-bg/upload', {
        method: 'POST',
        headers: {
          Origin: 'https://untrusted-site.example',
          Authorization: `Bearer ${validAdminTok}`
        }
      }),
      env,
      null,
      deps
    );
    assert.equal(untrustedPost.status, 403);
    assert.equal(untrustedPost.headers.get('access-control-allow-origin'), null);

    const noKvRes = await handleHeaderMediaRequest(
      buildUploadReq(webpBytesA, 'image/webp', validAdminTok),
      { FIREBASE_PROJECT_ID: 'isezerano-news', ADMIN_EMAIL: 'twizerefelix90@gmail.com' },
      null,
      deps
    );
    assert.equal(noKvRes.status, 503);
    assert.equal(((await noKvRes.json()) as any).code, 'kv/not-bound');

    const brokenKvRes = await handleHeaderMediaRequest(
      buildUploadReq(webpBytesA, 'image/webp', validAdminTok),
      {
        ...env,
        HEADER_MEDIA_KV: {
          async put() {
            throw new Error('Simulated KV write outage');
          }
        }
      },
      null,
      deps
    );
    assert.equal(brokenKvRes.status, 500);
    assert.equal(brokenKvRes.headers.get('access-control-allow-origin'), 'https://isezerano.online');
    assert.equal(((await brokenKvRes.json()) as any).code, 'worker/internal-error');

    assert.match(
      formatHeaderUploadHttpError(404, 'application/json', null, `${httpBase}/upload`).error,
      /HTTP 404/
    );
    assert.match(
      formatHeaderUploadHttpError(401, 'application/json', { error: 'Expired' }, `${httpBase}/upload`).error,
      /HTTP 401/
    );
    assert.match(
      formatHeaderUploadHttpError(413, 'application/json', null, `${httpBase}/upload`).error,
      /HTTP 413/
    );
    assert.match(
      formatHeaderUploadHttpError(429, 'application/json', null, `${httpBase}/upload`).error,
      /HTTP 429/
    );
    assert.match(
      formatHeaderUploadHttpError(500, 'application/json', null, `${httpBase}/upload`).error,
      /HTTP 500/
    );
    assert.match(
      formatHeaderUploadHttpError(200, 'text/html; charset=utf-8', null, `${httpBase}/upload`).code,
      /worker\/route-not-configured/
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  console.log('✓ 7. Cloudflare Header Media Worker, RS256 Firebase ID Token & HTTP KV replace/delete lifecycle verified');
}

async function run(): Promise<void> {
  testPopunderIsolationAndMonetagPreservation();
  await testRuntimeMonetagExecutionAndContainerPopunderBlocking();
  testHomepageInFeedDefaultsPlannerAndRendering();
  testAdminUiMonetagAndCommentRulesAudit();
  await testOptInGlobalOnclickVsDomGuardAndLinkSafety();
  testAdsManagerSaveReloadNormalizationWithMonetag();
  await testCloudflareHeaderMediaWorkerAndKvLifecycle();
  console.log('\nALL HOMEPAGE IN-FEED ADS, MONETAG, CLOUDFLARE KV & SECURITY TESTS PASSED!');
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('HOMEPAGE IN-FEED & FIXES SUITE FAILED:', err);
    process.exit(1);
  });
