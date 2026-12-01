import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import {
  AdsSettings,
  DEFAULT_ADS_SETTINGS,
  DEFAULT_BELOW_ARTICLE_AD,
  DEFAULT_BELOW_HEADER_AD,
  DEFAULT_IN_ARTICLE_ADS_SETTINGS,
  DEFAULT_MONETAG_IN_PAGE_PUSH_CONFIG,
  DEFAULT_MONETAG_ONCLICK_CONFIG,
  DEFAULT_MONETAG_VIGNETTE_CONFIG,
  VERIFIED_MONETAG_PRESETS
} from '../src/types/platform';
import {
  GlobalAdScripts,
  __resetGlobalAdScriptsCacheForTests
} from '../src/components/GlobalAdScripts';
import {
  MonetagVignetteBanner,
  __resetMonetagVignetteCacheForTests
} from '../src/components/MonetagVignetteBanner';
import {
  __resetAdRuntimeStatusForTests,
  __resetPopunderGuardAndOverlayCacheForTests,
  analyzeAdCodeSnippet,
  clampInArticleParagraph,
  detectMisplacedMonetagAds,
  extractBareSafeDirectLinkUrl,
  extractLegacyInPagePushFromSnippet,
  extractLegacyVignetteFromSnippet,
  getAdRuntimeSnapshot,
  hasRenderableAdCode,
  isBelowArticleAdRenderable,
  isBelowHeaderAdRenderable,
  isInArticleSlotRenderable,
  isPlaceholderAdImageUrl,
  isSafeAdAssetOrClickUrl,
  isSafeAdScriptUrl,
  isSafeDirectLinkUrl,
  normalizeAdProvider,
  normalizeBelowArticleAdConfig,
  normalizeBelowHeaderAdConfig,
  normalizeGlobalAdScriptConfig,
  normalizeInArticleAdSlotConfig,
  normalizeInArticleAdsSettings,
  normalizeInArticleDirectLinkCardConfig,
  normalizeInPagePushAdConfig,
  normalizeOnclickAdConfig,
  normalizeVignetteAdConfig,
  parseMonetagScriptSnippet,
  sanitizeAdCodeInput,
  sanitizeAdCodePayload,
  sanitizeAdConfigText,
  sanitizeStaticAdElement,
  shouldExecuteThirdPartyAdScripts,
  validateBelowArticleAdConfig,
  validateBelowHeaderAdConfig,
  validateInArticleSlotConfig,
  validateInPagePushConfig,
  validateVignetteConfig
} from '../src/utils/inArticleAdUtils';
import {
  buildArticleRenderSegments,
  countArticleContentParagraphs,
  splitTopLevelHtmlBlocks
} from '../src/utils/articleAdInjector';
import { InArticleAdSlot } from '../src/components/InArticleAdSlot';
import {
  __resetAdsSettingsCacheForTests,
  getAdsSettings,
  getAdsSyncSource,
  normalizeAdsSettingsPayload,
  wasBelowArticleOverlayStripped,
  wasBelowHeaderOverlayStripped
} from '../src/services/siteSettingsService';
import { AdSlot } from '../src/components/AdSlot';
import { updateBlogPostSeo } from '../src/services/seoService';
import { BlogPost } from '../src/types/blog';

function makeParagraphs(count: number, extraMarkupBetween?: Record<number, string>): string {
  const parts: string[] = [];
  for (let i = 1; i <= count; i++) {
    parts.push(
      `<p>Paragraph ${i} covers important digital journalism details and verified community reporting across Rwanda.</p>`
    );
    if (extraMarkupBetween && extraMarkupBetween[i]) {
      parts.push(extraMarkupBetween[i]);
    }
  }
  return parts.join('\n');
}

function testHilltopAdsCompletelyRemovedAndMonetagAssetsRestored(): void {
  const removedPaths = [
    'src/components/HilltopAdsBanners.tsx',
    'src/components/VastInArticleVideoAd.tsx',
    'src/utils/vastParser.ts',
    'test/hilltopAdsBannerSuite.test.ts',
    'test/vastInArticleSuite.test.ts',
    'src/types/adscod.ts',
    'src/services/adscodService.ts',
    'src/components/AdscodBannerAd.tsx',
    'src/components/AdscodInlineAd.tsx',
    'test/adscodIntegrationSuite.test.ts'
  ];
  for (const rel of removedPaths) {
    assert.equal(fs.existsSync(path.resolve(rel)), false, `${rel} must be permanently removed`);
  }

  const filesToScan = [
    'src/App.tsx',
    'src/components/AdSlot.tsx',
    'src/components/AdsManager.tsx',
    'src/components/InArticleAdManagerSection.tsx',
    'src/components/GlobalAdScripts.tsx',
    'src/components/MonetagVignetteBanner.tsx',
    'src/views/HomeView.tsx',
    'src/views/BlogView.tsx',
    'src/types/platform.ts',
    'src/utils/inArticleAdUtils.ts',
    'src/utils/articleAdInjector.ts'
  ];
  for (const rel of filesToScan) {
    const src = fs.readFileSync(path.resolve(rel), 'utf8');
    assert.doesNotMatch(
      src,
      /HilltopAds|hilltopads|conventionalresponse\.com|sadpicture\.com|VastInArticleVideoAd|vastParser|floatingVideoAd|AdscodBannerAd|AdscodInlineAd|adscodService/i,
      `Obsolete HilltopAds, VAST, or Adscod reference still exists in ${rel}`
    );
  }

  // Verified Monetag Classic Push service worker and Hosting headers are restored
  assert.equal(fs.existsSync(path.resolve('public/sw.js')), true, 'public/sw.js must be restored');
  const swSrc = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
  assert.match(swSrc, /"domain":\s*"5gvci\.com"/);
  assert.match(swSrc, /"zoneId":\s*12145119/);
  assert.match(swSrc, /https:\/\/5gvci\.com\/act\/files\/service-worker\.min\.js\?r=sw/);

  const firebaseJson = JSON.parse(fs.readFileSync(path.resolve('firebase.json'), 'utf8'));
  const swHeaderRule = (firebaseJson.hosting?.headers || []).find(
    (h: any) => h.source === '/sw.js'
  );
  assert.ok(swHeaderRule, 'firebase.json must configure Cache-Control headers for /sw.js');
  assert.ok(
    (swHeaderRule.headers || []).some(
      (hdr: any) => hdr.key === 'Cache-Control' && /no-store/i.test(hdr.value)
    )
  );

  // Referrer meta preserved & App.tsx wires Monetag Vignette, GlobalAdScripts, below_header & above_footer
  assert.match(
    fs.readFileSync(path.resolve('index.html'), 'utf8'),
    /name="referrer"\s+content="no-referrer-when-downgrade"/
  );
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.match(appSrc, /<MonetagVignetteBanner currentPage=\{currentPage\} \/>/);
  assert.match(appSrc, /<GlobalAdScripts currentPage=\{currentPage\} \/>/);
  assert.match(appSrc, /<AdSlot placement="below_header"/);
  assert.match(appSrc, /<AdSlot placement="above_footer"/);

  console.log('✓ 1. HilltopAds & VAST completely removed; Monetag /sw.js, Vignette, GlobalScripts & below_header restored');
}

function testConfigNormalizationValidationAndSecurity(): void {
  const defaults = normalizeInArticleAdsSettings(undefined);
  assert.equal(defaults.slot1.afterParagraph, 3);
  assert.equal(defaults.slot2.afterParagraph, 7);
  assert.equal(defaults.slot3.afterParagraph, 11);
  assert.equal(defaults.slot1.enabled, false);
  assert.equal(defaults.slot2.enabled, false);
  assert.equal(defaults.slot3.enabled, false);
  assert.equal(defaults.slot1.provider, 'monetag');
  assert.equal(normalizeAdProvider('monetag'), 'monetag');
  assert.equal(normalizeAdProvider('hilltopads'), 'monetag');
  assert.equal(normalizeAdProvider('other'), 'other');

  assert.equal(clampInArticleParagraph(-3, 3), 1);
  assert.equal(clampInArticleParagraph(999, 7), 50);
  assert.equal(clampInArticleParagraph('not-a-num', 11), 11);

  assert.equal(
    sanitizeAdConfigText('<script>Kwamamaza</script>', 'Advertisement'),
    'scriptKwamamaza/script'
  );
  assert.equal(isSafeAdScriptUrl('https://cdn.example.com/tag.js'), true);
  assert.equal(isSafeAdScriptUrl('//cdn.example.com/tag.js'), true);
  assert.equal(isSafeAdScriptUrl('javascript:alert(1)'), false);
  assert.equal(isSafeAdScriptUrl('http://insecure.example.com/tag.js'), false);
  assert.equal(isSafeAdAssetOrClickUrl('data:text/html,<script>1</script>'), false);

  // Verified Monetag URLs & verification meta pass cleanly
  assert.equal(isSafeAdScriptUrl(VERIFIED_MONETAG_PRESETS.vignette.scriptUrl), true);
  assert.equal(isSafeAdScriptUrl(VERIFIED_MONETAG_PRESETS.inPagePush.scriptUrl), true);
  assert.equal(isSafeAdScriptUrl(VERIFIED_MONETAG_PRESETS.classicPush.importUrl), true);
  assert.equal(isSafeDirectLinkUrl(VERIFIED_MONETAG_PRESETS.directLink.url), true);

  // Generic container slot blocks unapproved quge5 popunder; explicit onclick controller authorizes it
  assert.equal(isSafeAdScriptUrl(VERIFIED_MONETAG_PRESETS.onclick.scriptUrl), false);
  assert.equal(
    isSafeAdScriptUrl(VERIFIED_MONETAG_PRESETS.onclick.scriptUrl, { allowAuthorizedOnclick: true }),
    true
  );

  const monetagVerifyAndBannerTag = `<meta name="monetag" content="abc123def"><script src="https://nap5k.com/tag.min.js" data-zone="12321969" async data-cfasync="false"></script>`;
  const analysis = analyzeAdCodeSnippet(monetagVerifyAndBannerTag);
  assert.equal(analysis.hasCode, true);
  assert.equal(analysis.hasMetaTags, true);
  assert.equal(analysis.isLikelyGlobalScript, true);
  assert.equal(analysis.hasUnsafeUrls, false);
  assert.equal(analysis.hasIntrusivePopunder, false);
  assert.deepEqual(analysis.metaTags, [{ name: 'monetag', content: 'abc123def' }]);
  assert.equal(sanitizeAdCodePayload(monetagVerifyAndBannerTag), monetagVerifyAndBannerTag);

  const unsafeAnalysis = analyzeAdCodeSnippet(`<script src="javascript:alert(1)"></script><a href="javascript:void(0)">click</a>`);
  assert.equal(unsafeAnalysis.hasUnsafeUrls, true);

  // Vignette, In-Page Push & Opt-In Onclick normalizers (all disabled by default; Vignette defaults pre-filled)
  const defaultVignette = normalizeVignetteAdConfig(undefined);
  assert.deepEqual(defaultVignette, DEFAULT_MONETAG_VIGNETTE_CONFIG);
  assert.equal(defaultVignette.enabled, false);
  assert.equal(defaultVignette.zoneId, '12322670');
  assert.equal(defaultVignette.scriptUrl, 'https://n6wxm.com/vignette.min.js');
  assert.equal(defaultVignette.desktopEnabled, true);
  assert.equal(defaultVignette.mobileEnabled, true);

  const defaultInPagePush = normalizeInPagePushAdConfig(undefined);
  assert.deepEqual(defaultInPagePush, DEFAULT_MONETAG_IN_PAGE_PUSH_CONFIG);
  assert.equal(defaultInPagePush.enabled, false);

  const defaultOnclick = normalizeOnclickAdConfig(undefined);
  assert.deepEqual(defaultOnclick, DEFAULT_MONETAG_ONCLICK_CONFIG);
  assert.equal(defaultOnclick.enabled, false);

  const legacyVignette = extractLegacyVignetteFromSnippet(
    `<script>(function(s){s.dataset.zone='12322670',s.src='https://n6wxm.com/vignette.min.js'})()</script>`
  );
  assert.equal(legacyVignette?.zoneId, '12322670');
  assert.equal(legacyVignette?.scriptUrl, 'https://n6wxm.com/vignette.min.js');

  const legacyPush = extractLegacyInPagePushFromSnippet(
    `<script>(function(s){s.dataset.zone='12321969',s.src='https://nap5k.com/tag.min.js'})()</script>`
  );
  assert.equal(legacyPush?.zoneId, '12321969');
  assert.equal(legacyPush?.scriptUrl, 'https://nap5k.com/tag.min.js');

  const customSlot2 = normalizeInArticleAdSlotConfig('slot2', {
    enabled: true,
    provider: 'other',
    providerLabel: '<b>Partner Network</b>',
    code: '<div class="custom-banner">Banner</div>',
    afterParagraph: 8,
    mobileEnabled: false,
    desktopEnabled: true,
    label: 'Kwamamaza'
  });
  assert.equal(customSlot2.provider, 'other');
  assert.equal(customSlot2.providerLabel, 'bPartner Network/b');
  assert.equal(customSlot2.afterParagraph, 8);
  assert.equal(customSlot2.mobileEnabled, false);
  assert.equal(customSlot2.desktopEnabled, true);
  assert.equal(customSlot2.label, 'Kwamamaza');

  const globalCfg = normalizeGlobalAdScriptConfig({
    enabled: true,
    provider: 'monetag',
    code: monetagVerifyAndBannerTag,
    mobileEnabled: true,
    desktopEnabled: false
  });
  assert.equal(globalCfg.enabled, true);
  assert.equal(globalCfg.provider, 'monetag');
  assert.equal(globalCfg.mobileEnabled, true);
  assert.equal(globalCfg.desktopEnabled, false);

  console.log('✓ 2. Monetag normalization, clamping, URL/meta validation & security verified');
}

function testDynamicInArticlePlacementAcrossArticleLengthsAndRichMarkup(): void {
  const fullAdsSettings: AdsSettings = {
    ...DEFAULT_ADS_SETTINGS,
    masterEnabled: true,
    inArticleAds: {
      slot1: {
        ...DEFAULT_IN_ARTICLE_ADS_SETTINGS.slot1,
        enabled: true,
        provider: 'monetag',
        afterParagraph: 3,
        label: 'Kwamamaza',
        code: '<script data-zone="12321969" src="https://nap5k.com/tag.min.js"></script>'
      },
      slot2: {
        ...DEFAULT_IN_ARTICLE_ADS_SETTINGS.slot2,
        enabled: true,
        provider: 'monetag',
        afterParagraph: 7,
        label: 'Advertisement',
        code: '<div class="monetag-unit">Monetag Banner Unit</div>'
      },
      slot3: {
        ...DEFAULT_IN_ARTICLE_ADS_SETTINGS.slot3,
        enabled: true,
        provider: 'other',
        providerLabel: 'Partner Direct',
        afterParagraph: 11,
        label: 'Advertisement',
        code: '<div class="partner-unit">Other Network Unit</div>'
      }
    }
  };

  // Case A: Short article (3 paragraphs) -> all defaults (3, 7, 11) skipped cleanly
  const shortHtml = makeParagraphs(3);
  const shortPlan = buildArticleRenderSegments({ html: shortHtml, adsSettings: fullAdsSettings, deviceType: 'desktop' });
  assert.equal(shortPlan.totalParagraphs, 3);
  assert.deepEqual(shortPlan.placedSlots, []);

  // Case B: Medium article (6 paragraphs) -> ONLY Slot 1 after P3 is placed
  const mediumHtml = makeParagraphs(6);
  const mediumPlan = buildArticleRenderSegments({ html: mediumHtml, adsSettings: fullAdsSettings, deviceType: 'desktop' });
  assert.equal(mediumPlan.totalParagraphs, 6);
  assert.deepEqual(mediumPlan.placedSlots, ['slot1']);

  // Case C: Long article (13 paragraphs) with images, headings, blockquotes, lists & embeds
  const richHtml = makeParagraphs(13, {
    1: '<h2>Section Heading Not Counted As Paragraph</h2>',
    2: '<figure><img src="https://example.com/photo.jpg" alt="Photo"><figcaption>Image Caption Protected</figcaption></figure><p><br></p>',
    4: '<blockquote>Important quotation that must stay intact.</blockquote><ul><li>Bullet 1</li><li>Bullet 2</li></ul>',
    6: '<p><img src="https://example.com/inline-only.png" /></p>',
    8: '<iframe src="https://player.vimeo.com/video/1248666228"></iframe>'
  });

  const blocks = splitTopLevelHtmlBlocks(richHtml);
  assert.ok(blocks.some((b) => b.includes('<figcaption>Image Caption Protected</figcaption>')));
  assert.equal(countArticleContentParagraphs(richHtml), 13);

  const longPlan = buildArticleRenderSegments({ html: richHtml, adsSettings: fullAdsSettings, deviceType: 'desktop' });
  assert.deepEqual(longPlan.placedSlots, ['slot1', 'slot2', 'slot3']);
  assert.equal(longPlan.segments.filter((s) => s.type === 'ad').length, 3);

  const reconstructedHtml = longPlan.segments
    .filter((s): s is Extract<typeof s, { type: 'html' }> => s.type === 'html')
    .map((s) => s.html)
    .join('');
  assert.equal(reconstructedHtml, richHtml.replace(/\n/g, ''));

  // Case D: Prevent adjacent ads when Slot 2 targets same paragraph as Slot 1
  const duplicateBoundarySettings: AdsSettings = {
    ...fullAdsSettings,
    inArticleAds: {
      ...fullAdsSettings.inArticleAds!,
      slot2: {
        ...fullAdsSettings.inArticleAds!.slot2,
        afterParagraph: 3
      }
    }
  };
  const dedupedPlan = buildArticleRenderSegments({
    html: makeParagraphs(13),
    adsSettings: duplicateBoundarySettings,
    deviceType: 'desktop'
  });
  assert.deepEqual(dedupedPlan.placedSlots, ['slot1', 'slot3']);
  assert.ok(
    dedupedPlan.skippedSlots.some((s) => s.slotId === 'slot2' && s.reason === 'adjacent_ad_prevented')
  );

  // Case E: Mobile vs Desktop visibility filtering per slot
  const deviceSplitSettings: AdsSettings = {
    ...fullAdsSettings,
    inArticleAds: {
      slot1: { ...fullAdsSettings.inArticleAds!.slot1, mobileEnabled: true, desktopEnabled: false },
      slot2: { ...fullAdsSettings.inArticleAds!.slot2, mobileEnabled: false, desktopEnabled: true },
      slot3: { ...fullAdsSettings.inArticleAds!.slot3, enabled: false }
    }
  };
  assert.deepEqual(
    buildArticleRenderSegments({ html: makeParagraphs(10), adsSettings: deviceSplitSettings, deviceType: 'mobile' }).placedSlots,
    ['slot1']
  );
  assert.deepEqual(
    buildArticleRenderSegments({ html: makeParagraphs(10), adsSettings: deviceSplitSettings, deviceType: 'desktop' }).placedSlots,
    ['slot2']
  );

  // Case F: Rich-editor wrapped article HTML
  const wrappedLeadPostHtml =
    '<h1><span>' +
    '<p>Intro paragraph 1 explaining the announcement clearly.</p>' +
    '<figure><img src="https://example.com/lead.jpg" alt="Lead"><figcaption>Event photo</figcaption></figure>' +
    '<span>' +
    makeParagraphs(9).replace(/Paragraph (\d+)/g, (_, n) => `Paragraph ${Number(n) + 1}`) +
    '</span>' +
    '</span></h1>';
  assert.equal(countArticleContentParagraphs(wrappedLeadPostHtml), 10);
  const wrappedDesktop = buildArticleRenderSegments({
    html: wrappedLeadPostHtml,
    adsSettings: fullAdsSettings,
    deviceType: 'desktop'
  });
  assert.equal(wrappedDesktop.totalParagraphs, 10);
  assert.deepEqual(wrappedDesktop.placedSlots, ['slot1', 'slot2']);
  assert.ok(
    wrappedDesktop.segments.some((s) => s.type === 'html' && s.html.includes('<figcaption>Event photo</figcaption>'))
  );

  // Case G: Comment-only ad code is rejected
  assert.equal(hasRenderableAdCode('<!-- empty comment only -->'), false);
  assert.equal(hasRenderableAdCode('<!-- zone --><script src="https://example.com/ad.js"></script>'), true);
  assert.equal(analyzeAdCodeSnippet('atOptions = { key: "123" };').hasBareJavaScript, true);
  assert.equal(sanitizeAdCodeInput('  <div>\n  </div>  '), '  <div>\n  </div>  ');

  console.log('✓ 3. Short/medium/long/wrapped-editor articles, rich HTML preservation, adjacent-ad prevention & device filtering verified');
}

function testSsrRenderingAndSeoNonMutation(): void {
  const activeSlotHtml = renderToString(
    React.createElement(InArticleAdSlot, {
      slotId: 'slot1',
      articleId: 'post-abc',
      slotConfig: {
        enabled: true,
        provider: 'monetag',
        code: '<div class="promo">Sponsor Card</div>',
        afterParagraph: 3,
        mobileEnabled: true,
        desktopEnabled: false,
        label: 'Kwamamaza'
      }
    })
  );
  assert.match(activeSlotHtml, /data-testid="in-article-ad-slot1"/);
  assert.match(activeSlotHtml, /data-ad-provider="monetag"/);
  assert.match(activeSlotHtml, /data-after-paragraph="3"/);
  assert.match(activeSlotHtml, /Kwamamaza/);
  assert.match(activeSlotHtml, /block md:hidden/);
  assert.match(activeSlotHtml, /ad-slot-wrapper/);
  assert.match(activeSlotHtml, /ad-slot-content/);

  const disabledSlotHtml = renderToString(
    React.createElement(InArticleAdSlot, {
      slotId: 'slot2',
      articleId: 'post-abc',
      slotConfig: {
        enabled: false,
        provider: 'other',
        code: '<div>Should collapse</div>',
        afterParagraph: 7,
        mobileEnabled: true,
        desktopEnabled: true
      }
    })
  );
  assert.equal(disabledSlotHtml, '');

  const samplePost: BlogPost = {
    id: 'post-seo-1',
    title: 'Kigali Innovation Report',
    slug: 'kigali-innovation-report',
    excerpt: '',
    content: makeParagraphs(5),
    category: 'Technology',
    thumbnailUrl: '',
    author: { name: 'Editorial Desk', role: 'Editor' },
    publishedAt: '2026-11-20T08:00:00.000Z',
    updatedAt: '2026-11-20T08:00:00.000Z',
    status: 'published',
    views: 10
  };
  const originalContentSnapshot = samplePost.content;

  const dom = new JSDOM('<!doctype html><html><head><title></title></head><body><div id="test"></div></body></html>', {
    url: 'https://isezerano.online/blog/kigali-innovation-report'
  });
  const prevDoc = (globalThis as any).document;
  const prevWin = (globalThis as any).window;
  (globalThis as any).document = dom.window.document;
  (globalThis as any).window = dom.window;

  try {
    updateBlogPostSeo(samplePost);
    const metaDesc = dom.window.document.querySelector('meta[name="description"]')?.getAttribute('content') || '';
    const jsonLd = dom.window.document.getElementById('blog-post-schema-jsonld')?.textContent || '';
    assert.match(metaDesc, /Paragraph 1 covers important digital journalism/);
    assert.doesNotMatch(jsonLd, /Kwamamaza|monetag|hilltopads/i);
    assert.equal(samplePost.content, originalContentSnapshot);

    const unsafeEl = dom.window.document.createElement('div');
    unsafeEl.innerHTML = `<a href="javascript:alert(1)" onclick="steal()">Bad</a>`;
    sanitizeStaticAdElement(unsafeEl);
    const anchor = unsafeEl.querySelector('a')!;
    assert.equal(anchor.hasAttribute('onclick'), false);
    assert.equal(anchor.hasAttribute('href'), false);
  } finally {
    (globalThis as any).document = prevDoc;
    (globalThis as any).window = prevWin;
  }

  console.log('✓ 4. InArticleAdSlot SSR markup, clean collapse, static sanitization & untouched SEO verified');
}

function testAdminControlsAndSecurityWiring(): void {
  const adsMgrSrc = fs.readFileSync(path.resolve('src/components/AdsManager.tsx'), 'utf8');
  const inArticleMgrSrc = fs.readFileSync(path.resolve('src/components/InArticleAdManagerSection.tsx'), 'utf8');
  const siteSettingsSrc = fs.readFileSync(path.resolve('src/services/siteSettingsService.ts'), 'utf8');
  const blogViewSrc = fs.readFileSync(path.resolve('src/views/BlogView.tsx'), 'utf8');
  const rulesSrc = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');

  assert.doesNotMatch(adsMgrSrc, /window\.(alert|confirm|open)/);
  assert.doesNotMatch(inArticleMgrSrc, /window\.(alert|confirm|open)/);

  // Restored Monetag controls & numbered positions without HilltopAds
  assert.match(adsMgrSrc, /Monetag Vignette Banner/);
  assert.match(adsMgrSrc, /1\. Header Advertising Area/);
  assert.match(adsMgrSrc, /2\. Above Website Footer/);
  assert.match(inArticleMgrSrc, /3\. In-Article Ad Slot 1/);
  assert.match(inArticleMgrSrc, /4\. In-Article Ad Slot 2/);
  assert.match(inArticleMgrSrc, /5\. In-Article Ad Slot 3/);
  assert.match(inArticleMgrSrc, /ads-in-page-push-manager/);
  assert.match(inArticleMgrSrc, /ads-onclick-manager/);
  assert.match(inArticleMgrSrc, /\/sw\.js/);
  assert.match(inArticleMgrSrc, /Global Site-Wide Ad &amp; Verification Scripts/);
  assert.doesNotMatch(adsMgrSrc, /HilltopAds|floatingVideoAd/i);
  assert.doesNotMatch(inArticleMgrSrc, /HilltopAds|VAST/i);

  assert.match(blogViewSrc, /buildArticleRenderSegments/);
  assert.match(blogViewSrc, /<InArticleAdSlot/);
  assert.match(blogViewSrc, /updateBlogPostSeo\(activePost, branding\)/);
  assert.doesNotMatch(blogViewSrc, /VastInArticleVideoAd|HilltopAdsArticleBanner/);

  // Admin write protection & obsolete HilltopAds video field deletion on Firestore save
  assert.match(siteSettingsSrc, /isAuthorizedAdminEmail/);
  assert.match(siteSettingsSrc, /normalizeInArticleAdsSettings/);
  assert.match(siteSettingsSrc, /normalizeGlobalAdScriptConfig/);
  assert.match(siteSettingsSrc, /normalizeVignetteAdConfig/);
  assert.match(siteSettingsSrc, /normalizeInPagePushAdConfig/);
  assert.match(siteSettingsSrc, /normalizeOnclickAdConfig/);
  assert.match(siteSettingsSrc, /floatingVideoAd:\s*deleteField\(\)/);
  assert.match(rulesSrc, /match \/appSettings\/ads[\s\S]*allow get:\s*if true;[\s\S]*allow list, write:\s*if isAdmin\(\);/);

  console.log('✓ 5. Admin Dashboard Monetag panels, legacy video cleanup & Admin security verified');
}

async function testGlobalAdScriptsVignetteAndPreviewSuppressionRuntime(): Promise<void> {
  __resetGlobalAdScriptsCacheForTests();
  __resetMonetagVignetteCacheForTests();
  __resetAdsSettingsCacheForTests();
  __resetPopunderGuardAndOverlayCacheForTests();

  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', {
    url: 'https://isezerano.online/blog/sample-article'
  });

  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevLocalStorage = (globalThis as any).localStorage;
  const prevFetch = (globalThis as any).fetch;
  const prevCss = (globalThis as any).CSS;

  const seededSettings: AdsSettings = {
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
    globalScripts: {
      enabled: true,
      provider: 'monetag',
      code: `<meta name="monetag" content="verify-monetag-999" /><script src="https://cdn.example.com/global-helper.min.js" data-zone="999001" async data-cfasync="false"></script>`,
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

  (globalThis as any).window = dom.window;
  (globalThis as any).document = dom.window.document;
  (globalThis as any).CSS = { escape: (v: string) => v };
  (globalThis as any).localStorage = {
    getItem: (key: string) =>
      key === 'isezerano_ads_settings' ? JSON.stringify(seededSettings) : null,
    setItem: () => undefined,
    removeItem: () => undefined
  };
  (globalThis as any).fetch = async () => ({
    ok: true,
    json: async () => ({ fields: toFirestoreRestFields(seededSettings).mapValue.fields })
  });

  // Production domain allows execution; localhost/preview domains suppress third-party script execution
  assert.equal(shouldExecuteThirdPartyAdScripts(), true);

  const previewDom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
    url: 'https://isezerano-preview.run.app/'
  });
  (globalThis as any).window = previewDom.window;
  assert.equal(shouldExecuteThirdPartyAdScripts(), false);

  const localDom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
    url: 'http://localhost:3000/'
  });
  (globalThis as any).window = localDom.window;
  assert.equal(shouldExecuteThirdPartyAdScripts(), false);

  (globalThis as any).window = dom.window;

  const container = dom.window.document.getElementById('root')!;
  let root = createRoot(container);

  try {
    // 1. Admin route must NEVER execute any Monetag or global ad scripts
    root.render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(MonetagVignetteBanner, { currentPage: 'admin' }),
        React.createElement(GlobalAdScripts, { currentPage: 'admin' })
      )
    );
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(dom.window.document.querySelectorAll('script[data-isezerano-vignette]').length, 0);
    assert.equal(dom.window.document.head.querySelectorAll('script[data-isezerano-global-ad]').length, 0);
    assert.equal(dom.window.document.head.querySelectorAll('meta[name="monetag"]').length, 0);

    // 2. Public route injects <meta name="monetag">, Vignette (desktop & mobile), In-Page Push & global helper once cleanly; Onclick remains OFF
    (dom.window as any).innerWidth = 1280;
    root.render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(MonetagVignetteBanner, { currentPage: 'blog' }),
        React.createElement(GlobalAdScripts, { currentPage: 'blog' })
      )
    );
    await new Promise((r) => setTimeout(r, 120));
    assert.equal(
      dom.window.document.head.querySelector('meta[name="monetag"]')?.getAttribute('content'),
      'verify-monetag-999'
    );
    const vignetteScripts = dom.window.document.querySelectorAll('script[data-isezerano-vignette="true"]');
    assert.equal(vignetteScripts.length, 1);
    assert.equal(vignetteScripts[0].getAttribute('data-zone'), '12322670');
    assert.equal(vignetteScripts[0].getAttribute('src'), 'https://n6wxm.com/vignette.min.js');
    assert.equal(
      dom.window.document.head.querySelectorAll('script[data-isezerano-global-ad="monetag-in-page-push"]').length,
      1
    );
    assert.equal(
      dom.window.document.head.querySelectorAll('script[data-isezerano-global-ad="monetag-onclick"]').length,
      0
    );

    // 3. Re-navigating across public pages (including mobile viewport) does NOT duplicate scripts or <meta name="monetag">
    (dom.window as any).innerWidth = 375;
    root.render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(MonetagVignetteBanner, { currentPage: 'home' }),
        React.createElement(GlobalAdScripts, { currentPage: 'home' })
      )
    );
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(dom.window.document.head.querySelectorAll('meta[name="monetag"]').length, 1);
    assert.equal(dom.window.document.querySelectorAll('script[data-isezerano-vignette="true"]').length, 1);
    assert.equal(
      dom.window.document.head.querySelectorAll('script[data-isezerano-global-ad="monetag-in-page-push"]').length,
      1
    );

    // 4. Navigating to /admin cleans up injected Vignette script and prevents execution
    root.render(
      React.createElement(MonetagVignetteBanner, { currentPage: 'admin' })
    );
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(dom.window.document.querySelectorAll('script[data-isezerano-vignette="true"]').length, 0);

    // 5. Fresh mobile mount when Vignette is disabled in Admin never injects script
    root.unmount();
    await new Promise((r) => setTimeout(r, 20));
    __resetMonetagVignetteCacheForTests();
    __resetAdsSettingsCacheForTests();
    __resetPopunderGuardAndOverlayCacheForTests();
    const disabledVignetteSettings: AdsSettings = {
      ...seededSettings,
      vignetteAd: { ...seededSettings.vignetteAd!, enabled: false }
    };
    (globalThis as any).localStorage = {
      getItem: (key: string) =>
        key === 'isezerano_ads_settings' ? JSON.stringify(disabledVignetteSettings) : null,
      setItem: () => undefined,
      removeItem: () => undefined
    };
    (globalThis as any).fetch = async () => ({
      ok: true,
      json: async () => ({ fields: toFirestoreRestFields(disabledVignetteSettings).mapValue.fields })
    });
    root = createRoot(container);
    root.render(React.createElement(MonetagVignetteBanner, { currentPage: 'home' }));
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(dom.window.document.querySelectorAll('script[data-isezerano-vignette="true"]').length, 0);

    // 6. Fresh mobile mount (375px) when Vignette is enabled injects script cleanly
    root.unmount();
    await new Promise((r) => setTimeout(r, 20));
    __resetMonetagVignetteCacheForTests();
    __resetAdsSettingsCacheForTests();
    __resetPopunderGuardAndOverlayCacheForTests();
    (globalThis as any).localStorage = {
      getItem: (key: string) =>
        key === 'isezerano_ads_settings' ? JSON.stringify(seededSettings) : null,
      setItem: () => undefined,
      removeItem: () => undefined
    };
    (globalThis as any).fetch = async () => ({
      ok: true,
      json: async () => ({ fields: toFirestoreRestFields(seededSettings).mapValue.fields })
    });
    (dom.window as any).innerWidth = 375;
    root = createRoot(container);
    root.render(React.createElement(MonetagVignetteBanner, { currentPage: 'about' }));
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(dom.window.document.querySelectorAll('script[data-isezerano-vignette="true"]').length, 1);
  } finally {
    root.unmount();
    await new Promise((r) => setTimeout(r, 20));
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).localStorage = prevLocalStorage;
    (globalThis as any).fetch = prevFetch;
    (globalThis as any).CSS = prevCss;
  }

  console.log('✓ 6. Monetag Vignette, In-Page Push, <meta name="monetag">, /admin suppression & preview protection verified');
}

async function testHeaderFooterAndInArticleRuntimeExecution(): Promise<void> {
  __resetAdsSettingsCacheForTests();
  __resetPopunderGuardAndOverlayCacheForTests();
  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', {
    url: 'https://isezerano.online/blog/sample-article'
  });

  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevLocalStorage = (globalThis as any).localStorage;
  const prevFetch = (globalThis as any).fetch;
  const prevMutationObserver = (globalThis as any).MutationObserver;
  const prevResizeObserver = (globalThis as any).ResizeObserver;
  const prevRAF = (globalThis as any).requestAnimationFrame;
  const prevCAF = (globalThis as any).cancelAnimationFrame;

  const seededSettings: AdsSettings = {
    ...DEFAULT_ADS_SETTINGS,
    masterEnabled: true,
    belowHeaderAd: {
      enabled: true,
      type: 'code',
      label: 'Header Partner',
      code: '<div class="monetag-hdr"><script async src="https://cdn.example.com/header-zone.js" data-zone="111"></script></div>'
    },
    aboveFooterAd: {
      enabled: true,
      type: 'code',
      label: 'Below Post Sponsor',
      code: '<div class="monetag-ftr"><script src="https://cdn.example.com/footer-zone.js" data-zone="222"></script></div>'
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

  (dom.window as any).requestAnimationFrame = (cb: FrameRequestCallback) =>
    dom.window.setTimeout(() => cb(Date.now()), 0);
  (dom.window as any).cancelAnimationFrame = (id: number) => dom.window.clearTimeout(id);
  (globalThis as any).window = dom.window;
  (globalThis as any).document = dom.window.document;
  (globalThis as any).MutationObserver = dom.window.MutationObserver;
  (globalThis as any).ResizeObserver = undefined;
  (globalThis as any).requestAnimationFrame = (dom.window as any).requestAnimationFrame;
  (globalThis as any).cancelAnimationFrame = (dom.window as any).cancelAnimationFrame;
  (globalThis as any).localStorage = {
    getItem: (key: string) =>
      key === 'isezerano_ads_settings' ? JSON.stringify(seededSettings) : null,
    setItem: () => undefined,
    removeItem: () => undefined
  };
  (globalThis as any).fetch = async () => ({
    ok: true,
    json: async () => ({ fields: toFirestoreRestFields(seededSettings).mapValue.fields })
  });

  const container = dom.window.document.getElementById('root')!;
  const root = createRoot(container);

  try {
    root.render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(GlobalAdScripts, { currentPage: 'blog' }),
        React.createElement(AdSlot, { placement: 'below_header' }),
        React.createElement(InArticleAdSlot, {
          slotId: 'slot1',
          articleId: 'post-nested',
          slotConfig: {
            enabled: true,
            provider: 'monetag',
            afterParagraph: 3,
            mobileEnabled: true,
            desktopEnabled: true,
            label: 'Advertisement',
            code: '<div class="monetag-inline"><script src="https://cdn.example.com/inarticle-slot1.js" data-zone="333"></script></div>'
          }
        }),
        React.createElement(InArticleAdSlot, {
          slotId: 'slot2',
          articleId: 'post-comment-only',
          slotConfig: {
            enabled: true,
            provider: 'monetag',
            afterParagraph: 7,
            mobileEnabled: true,
            desktopEnabled: true,
            label: 'Advertisement',
            code: '<!-- comment-only code collapses -->'
          }
        }),
        React.createElement(AdSlot, { placement: 'above_footer' })
      )
    );

    await new Promise((r) => setTimeout(r, 120));

    // Restored below_header renders cleanly when enabled & executes nested script
    const headerWrap = container.querySelector('[data-ad-placement="below_header"]');
    assert.ok(headerWrap, 'Enabled below_header AdSlot must render cleanly');
    const headerScript = headerWrap.querySelector('.monetag-hdr script') as HTMLScriptElement | null;
    assert.ok(headerScript);
    assert.equal(headerScript.getAttribute('data-zone'), '111');

    // In-Article Slot 1 rendered immediately & stays visible
    const inArticleSlot1 = container.querySelector('[data-testid="in-article-ad-slot1"]') as HTMLElement | null;
    assert.ok(inArticleSlot1, 'In-Article Slot 1 must mount when enabled and configured');
    assert.doesNotMatch(inArticleSlot1.className, /max-h-0|opacity-0|pointer-events-none/);
    const inlineScript = inArticleSlot1.querySelector('.monetag-inline script') as HTMLScriptElement | null;
    assert.ok(inlineScript, 'Nested <script> inside .monetag-inline must execute inside DOM wrapper');
    assert.equal(inlineScript.getAttribute('data-zone'), '333');

    // Comment-only slot 2 collapses cleanly
    assert.equal(container.querySelector('[data-testid="in-article-ad-slot2"]'), null);

    // Above-Footer Ad rendered & nested script executed
    const footerWrap = container.querySelector('[data-ad-placement="above_footer"]');
    assert.ok(footerWrap, 'Above-Footer AdSlot must mount when enabled and configured');
    const footerScript = footerWrap.querySelector('.monetag-ftr script') as HTMLScriptElement | null;
    assert.ok(footerScript, 'Nested <script> inside .monetag-ftr must execute inside DOM wrapper');
    assert.equal(footerScript.getAttribute('data-zone'), '222');
  } finally {
    root.unmount();
    await new Promise((r) => setTimeout(r, 20));
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).localStorage = prevLocalStorage;
    (globalThis as any).fetch = prevFetch;
    (globalThis as any).MutationObserver = prevMutationObserver;
    (globalThis as any).ResizeObserver = prevResizeObserver;
    (globalThis as any).requestAnimationFrame = prevRAF;
    (globalThis as any).cancelAnimationFrame = prevCAF;
  }

  console.log('✓ 7. Restored below_header, above_footer & In-Article nested script DOM execution verified');
}

async function testMonetagDirectLinkCardsAndLegacyMigration(): Promise<void> {
  // 1. Direct Link URL validation allows Monetag Direct Link while rejecting unsafe schemes & quge5
  assert.equal(isSafeDirectLinkUrl(VERIFIED_MONETAG_PRESETS.directLink.url), true);
  assert.equal(isSafeDirectLinkUrl('https://partner.example.com/offer/123'), true);
  assert.equal(isSafeDirectLinkUrl('http://partner.example.com/offer/123'), false);
  assert.equal(isSafeDirectLinkUrl('javascript:alert(1)'), false);
  assert.equal(isSafeDirectLinkUrl('https://quge5.com/4/313598'), false);
  assert.equal(
    extractBareSafeDirectLinkUrl(`  ${VERIFIED_MONETAG_PRESETS.directLink.url}  `),
    VERIFIED_MONETAG_PRESETS.directLink.url
  );
  assert.equal(extractBareSafeDirectLinkUrl('<div>Banner</div>'), null);

  // 2. Legacy Firestore payload migrates 'hilltopads' -> 'monetag' and auto-upgrades bare Direct Link URLs
  const migrated = normalizeAdsSettingsPayload({
    masterEnabled: true,
    belowHeaderAd: {
      enabled: true,
      type: 'code',
      label: 'Advertisement',
      code: "<script>(function(s){s.dataset.zone='12321969',s.src='https://nap5k.com/tag.min.js'})([document.documentElement, document.body].filter(Boolean).pop().appendChild(document.createElement('script')))</script>"
    },
    globalScripts: {
      enabled: true,
      provider: 'hilltopads' as any,
      mobileEnabled: true,
      desktopEnabled: true,
      code: `<meta name="monetag" content="verify-live" /><script>(function(s){s.dataset.zone='12322670',s.src='https://n6wxm.com/vignette.min.js'})([document.documentElement, document.body].filter(Boolean).pop().appendChild(document.createElement('script')))</script>`
    },
    aboveFooterAd: {
      enabled: true,
      type: 'code',
      label: 'Sponsored Content',
      code: VERIFIED_MONETAG_PRESETS.directLink.url
    },
    inArticleAds: {
      slot1: {
        enabled: true,
        provider: 'hilltopads' as any,
        afterParagraph: 3,
        mobileEnabled: true,
        desktopEnabled: true,
        label: 'Advertisement',
        code: VERIFIED_MONETAG_PRESETS.directLink.url
      }
    } as AdsSettings['inArticleAds']
  } as any);

  assert.equal(migrated.belowHeaderAd?.enabled, true);
  assert.match(migrated.belowHeaderAd?.code || '', /nap5k\.com\/tag\.min\.js/);
  assert.equal(migrated.vignetteAd?.zoneId, '12322670');
  assert.equal(migrated.vignetteAd?.scriptUrl, 'https://n6wxm.com/vignette.min.js');
  assert.equal(migrated.globalScripts?.provider, 'monetag');
  assert.equal(migrated.inArticleAds?.slot1.provider, 'monetag');
  assert.equal(migrated.inArticleAds?.slot1.adFormat, 'direct_link');
  assert.equal(
    migrated.inArticleAds?.slot1.directLinkCard?.directLinkUrl,
    VERIFIED_MONETAG_PRESETS.directLink.url
  );
  assert.equal(isInArticleSlotRenderable(migrated.inArticleAds?.slot1), false);

  // Bare URL placed inside aboveFooterAd ('code' mode) never leaks raw URL text onto public pages
  const prevLs = (globalThis as any).localStorage;
  (globalThis as any).localStorage = {
    getItem: (k: string) => (k === 'isezerano_ads_settings' ? JSON.stringify(migrated) : null),
    setItem: () => undefined,
    removeItem: () => undefined
  };
  try {
    assert.equal(renderToString(React.createElement(AdSlot, { placement: 'above_footer' })), '');
  } finally {
    (globalThis as any).localStorage = prevLs;
  }

  // 3. Complete Monetag In-Article Direct Link Sponsored Ad Card renders responsive rectangular card
  const configuredDirectSettings: AdsSettings = {
    ...DEFAULT_ADS_SETTINGS,
    masterEnabled: true,
    inArticleAds: {
      slot1: {
        enabled: true,
        provider: 'monetag',
        adFormat: 'direct_link',
        code: '',
        afterParagraph: 3,
        mobileEnabled: true,
        desktopEnabled: true,
        label: 'Sponsored',
        directLinkCard: {
          directLinkUrl: VERIFIED_MONETAG_PRESETS.directLink.url,
          headline: 'Discover Verified Partner Offers Across Kigali',
          description: 'Explore curated mobile & business services.',
          thumbnailUrl: 'https://cdn.example.com/offer-thumb.jpg',
          ctaText: 'Visit Partner',
          disclosureLabel: 'Sponsored'
        }
      },
      slot2: {
        enabled: true,
        provider: 'monetag',
        adFormat: 'direct_link',
        code: '',
        afterParagraph: 7,
        mobileEnabled: true,
        desktopEnabled: true,
        label: 'Advertisement',
        directLinkCard: {
          directLinkUrl: 'https://partner.example.com/offer/456',
          headline: 'Trusted Local Digital Solutions',
          description: '',
          thumbnailUrl: '',
          ctaText: 'Learn More',
          disclosureLabel: 'Advertisement'
        }
      },
      slot3: {
        enabled: true,
        provider: 'monetag',
        adFormat: 'direct_link',
        code: '',
        afterParagraph: 11,
        mobileEnabled: true,
        desktopEnabled: true,
        label: 'Kwamamaza',
        directLinkCard: {
          directLinkUrl: 'https://partner.example.com/offer/789',
          headline: '',
          description: 'Incomplete slot collapses',
          thumbnailUrl: '',
          ctaText: '',
          disclosureLabel: 'Kwamamaza'
        }
      }
    }
  };

  const articlePlan = buildArticleRenderSegments({
    html: makeParagraphs(13),
    adsSettings: configuredDirectSettings,
    deviceType: 'desktop'
  });
  assert.deepEqual(articlePlan.placedSlots, ['slot1', 'slot2']);
  assert.equal(
    renderToString(
      React.createElement(InArticleAdSlot, {
        slotId: 'slot3',
        articleId: 'post-direct-1',
        slotConfig: configuredDirectSettings.inArticleAds!.slot3
      })
    ),
    ''
  );

  const directCardHtml = renderToString(
    React.createElement(InArticleAdSlot, {
      slotId: 'slot1',
      articleId: 'post-direct-1',
      slotConfig: configuredDirectSettings.inArticleAds!.slot1
    })
  );
  assert.match(directCardHtml, /data-ad-format="direct_link"/);
  assert.match(directCardHtml, /data-ad-provider="monetag"/);
  assert.match(directCardHtml, /href="https:\/\/uplcm\.com\/4\/12329910"/);
  assert.match(directCardHtml, /target="_blank"/);
  assert.match(directCardHtml, /rel="noopener noreferrer sponsored"/);
  assert.match(directCardHtml, /Discover Verified Partner Offers Across Kigali/);
  assert.match(directCardHtml, /Visit Partner/);
  assert.match(directCardHtml, /flex-col sm:flex-row/);
  assert.match(directCardHtml, /SPONSORED/);

  console.log('✓ 8. Monetag Direct Link Sponsored Cards, HilltopAds->Monetag migration & bare-URL protection verified');
}

async function testAuditRepairsValidationMisplacementAndRuntimeReloads(): Promise<void> {
  // 1. parseMonetagScriptSnippet extracts official Vignette (12322670) and In-Page Push (12322744) & rejects unsafe/empty input
  const parsedVignette = parseMonetagScriptSnippet(
    `<script>(function(s){s.dataset.zone='12322670',s.src='https://n6wxm.com/vignette.min.js'})([document.documentElement, document.body].filter(Boolean).pop().appendChild(document.createElement('script')))</script>`
  );
  assert.equal(parsedVignette.isValid, true);
  assert.equal(parsedVignette.zoneId, '12322670');
  assert.equal(parsedVignette.scriptUrl, 'https://n6wxm.com/vignette.min.js');

  const parsedPush = parseMonetagScriptSnippet(
    `<script>(function(s){s.dataset.zone='12322744',s.src='https://nap5k.com/tag.min.js'})([document.documentElement, document.body].filter(Boolean).pop().appendChild(document.createElement('script')))</script>`
  );
  assert.equal(parsedPush.isValid, true);
  assert.equal(parsedPush.zoneId, '12322744');
  assert.equal(parsedPush.scriptUrl, 'https://nap5k.com/tag.min.js');

  assert.equal(parseMonetagScriptSnippet('').isValid, false);
  assert.equal(parseMonetagScriptSnippet('<script src="javascript:alert(1)"></script>').isValid, false);
  assert.equal(parseMonetagScriptSnippet('https://quge5.com/4/313598').isValid, false);

  // 2. Config validators & live Firestore misconfiguration detector
  const vignetteTypoWarn = validateVignetteConfig(
    {
      enabled: true,
      zoneId: '123226706',
      scriptUrl: 'https://n6wxm.com/vignette.min.js',
      mobileEnabled: true,
      desktopEnabled: true
    },
    true
  );
  assert.equal(vignetteTypoWarn.isValid, true);
  assert.ok(vignetteTypoWarn.warnings.some((w) => w.includes('12322670')));

  const invalidPush = validateInPagePushConfig(
    {
      enabled: true,
      zoneId: '',
      scriptUrl: '',
      mobileEnabled: false,
      desktopEnabled: false
    },
    false
  );
  assert.equal(invalidPush.isValid, false);
  assert.ok(invalidPush.warnings.some((w) => /Master Ads Switch/i.test(w)));
  assert.equal(invalidPush.errors.length >= 3, true);

  const blankSlot3Validation = validateInArticleSlotConfig(
    'slot3',
    {
      enabled: true,
      provider: 'monetag',
      adFormat: 'direct_link',
      code: '',
      afterParagraph: 11,
      mobileEnabled: true,
      desktopEnabled: true,
      label: 'Sponsored',
      directLinkCard: {
        directLinkUrl: '',
        headline: '',
        description: '',
        thumbnailUrl: '',
        ctaText: '',
        disclosureLabel: 'Sponsored'
      }
    },
    true
  );
  assert.equal(blankSlot3Validation.isValid, false);
  assert.equal(blankSlot3Validation.errors.length >= 3, true);

  const misconfiguredDetection = detectMisplacedMonetagAds({
    vignetteAd: {
      enabled: true,
      zoneId: '123226706',
      scriptUrl: 'https://n6wxm.com/vignette.min.js',
      mobileEnabled: true,
      desktopEnabled: true
    },
    inPagePushAd: {
      enabled: false,
      zoneId: '',
      scriptUrl: '',
      mobileEnabled: true,
      desktopEnabled: true
    },
    belowHeaderAd: {
      enabled: true,
      type: 'code',
      label: 'Advertisement',
      code: '<script src="https://5gvci.com/act/files/tag.min.js?z=12392779"></script>'
    },
    aboveFooterAd: {
      enabled: true,
      type: 'code',
      label: 'Advertisement',
      code: `<script>(function(s){s.dataset.zone='12322744',s.src='https://nap5k.com/tag.min.js'})()</script>`
    },
    inArticleAds: {
      slot1: { ...DEFAULT_IN_ARTICLE_ADS_SETTINGS.slot1, enabled: false },
      slot2: { ...DEFAULT_IN_ARTICLE_ADS_SETTINGS.slot2, enabled: false },
      slot3: {
        ...DEFAULT_IN_ARTICLE_ADS_SETTINGS.slot3,
        enabled: true,
        adFormat: 'direct_link',
        directLinkCard: {
          directLinkUrl: '',
          headline: '',
          description: '',
          thumbnailUrl: '',
          ctaText: '',
          disclosureLabel: 'Sponsored'
        }
      }
    }
  });
  assert.equal(misconfiguredDetection.hasVignetteTypo123226706, true);
  assert.equal(misconfiguredDetection.inPagePushInFooter?.zoneId, '12322744');
  assert.equal(misconfiguredDetection.inPagePushInFooter?.scriptUrl, 'https://nap5k.com/tag.min.js');
  assert.equal(misconfiguredDetection.globalTagInHeader, true);
  assert.deepEqual(misconfiguredDetection.incompleteInArticleSlots, ['slot3']);

  // 3. Blockquote / list / figure nested <p> exclusion + short-article & duplicate target safety
  const nestedProseHtml = [
    '<p>Lead paragraph 1 introduces the main news investigation carefully.</p>',
    '<blockquote><p>Quoted paragraph inside blockquote must NOT be counted as an insertion boundary.</p></blockquote>',
    '<ul><li><p>List item paragraph must stay intact inside its list.</p></li></ul>',
    '<figure><img src="https://example.com/pic.jpg" alt="Pic"><figcaption><p>Figure caption paragraph stays grouped.</p></figcaption></figure>',
    '<p>Second real paragraph continues the main editorial narrative clearly.</p>',
    '<p>Third real paragraph provides verifiable statistical evidence for readers.</p>',
    '<p>Fourth real paragraph concludes the opening brief cleanly.</p>'
  ].join('');
  assert.equal(countArticleContentParagraphs(nestedProseHtml), 4);
  const nestedPlan = buildArticleRenderSegments({
    html: nestedProseHtml,
    adsSettings: {
      ...DEFAULT_ADS_SETTINGS,
      masterEnabled: true,
      inArticleAds: {
        slot1: {
          ...DEFAULT_IN_ARTICLE_ADS_SETTINGS.slot1,
          enabled: true,
          afterParagraph: 2,
          code: '<div class="ad-one">Monetag 1</div>'
        },
        slot2: {
          ...DEFAULT_IN_ARTICLE_ADS_SETTINGS.slot2,
          enabled: true,
          afterParagraph: 2,
          code: '<div class="ad-two">Monetag 2</div>'
        },
        slot3: {
          ...DEFAULT_IN_ARTICLE_ADS_SETTINGS.slot3,
          enabled: true,
          afterParagraph: 4,
          code: '<div class="ad-three">Monetag 3</div>'
        }
      }
    },
    deviceType: 'desktop'
  });
  assert.deepEqual(nestedPlan.placedSlots, ['slot1']);
  assert.ok(nestedPlan.skippedSlots.some((s) => s.slotId === 'slot2' && s.reason === 'adjacent_ad_prevented'));
  assert.ok(nestedPlan.skippedSlots.some((s) => s.slotId === 'slot3' && s.reason === 'article_too_short_for_position'));
  assert.ok(
    nestedPlan.segments.some(
      (s) => s.type === 'html' && s.html.includes('<blockquote><p>Quoted paragraph inside blockquote')
    )
  );

  // 4. Runtime OFF -> ON toggle reload, Master OFF -> ON, .onerror lock release, dynamic resize switching & telemetry
  __resetGlobalAdScriptsCacheForTests();
  __resetMonetagVignetteCacheForTests();
  __resetAdsSettingsCacheForTests();
  __resetPopunderGuardAndOverlayCacheForTests();
  __resetAdRuntimeStatusForTests();

  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', {
    url: 'https://isezerano.online/blog/runtime-repair-check'
  });
  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevLocalStorage = (globalThis as any).localStorage;
  const prevSessionStorage = (globalThis as any).sessionStorage;
  const prevFetch = (globalThis as any).fetch;
  const prevCSS = (globalThis as any).CSS;

  let activeTestSettings: AdsSettings = {
    ...DEFAULT_ADS_SETTINGS,
    masterEnabled: true,
    vignetteAd: {
      enabled: true,
      zoneId: '12322670',
      scriptUrl: 'https://n6wxm.com/vignette.min.js',
      mobileEnabled: true,
      desktopEnabled: false
    },
    inPagePushAd: {
      enabled: true,
      zoneId: '12322744',
      scriptUrl: 'https://nap5k.com/tag.min.js',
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

  const memSession = new Map<string, string>();
  (globalThis as any).window = dom.window;
  (globalThis as any).document = dom.window.document;
  (globalThis as any).CSS = { escape: (v: string) => v };
  (globalThis as any).localStorage = {
    getItem: (key: string) =>
      key === 'isezerano_ads_settings' ? JSON.stringify(activeTestSettings) : null,
    setItem: () => undefined,
    removeItem: () => undefined
  };
  (globalThis as any).sessionStorage = {
    getItem: (k: string) => memSession.get(k) ?? null,
    setItem: (k: string, v: string) => {
      memSession.set(k, v);
    },
    removeItem: (k: string) => {
      memSession.delete(k);
    }
  };
  (globalThis as any).fetch = async () => ({
    ok: true,
    json: async () => ({ fields: toFirestoreRestFields(activeTestSettings).mapValue.fields })
  });

  const container = dom.window.document.getElementById('root')!;
  const root = createRoot(container);

  const pushUpdateAndRender = async (next: AdsSettings) => {
    activeTestSettings = next;
    await getAdsSettings(true);
    await new Promise((r) => setTimeout(r, 70));
  };

  try {
    // Desktop viewport (1280px): Vignette desktopEnabled=false suppresses script; In-Page Push runs (zone 12322744)
    (dom.window as any).innerWidth = 1280;
    root.render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(MonetagVignetteBanner, { currentPage: 'blog' }),
        React.createElement(GlobalAdScripts, { currentPage: 'blog' })
      )
    );
    await new Promise((r) => setTimeout(r, 90));
    assert.equal(dom.window.document.querySelectorAll('script[data-isezerano-vignette="true"]').length, 0);
    assert.equal(getAdRuntimeSnapshot().vignette?.scriptStatus, 'suppressed_device');

    const ippScriptInitial = dom.window.document.head.querySelector(
      'script[data-isezerano-global-ad="monetag-in-page-push"]'
    ) as HTMLScriptElement | null;
    assert.ok(ippScriptInitial);
    assert.equal(ippScriptInitial.getAttribute('data-zone'), '12322744');
    assert.equal(getAdRuntimeSnapshot().inPagePush?.scriptStatus, 'loading');

    // Fire onload on In-Page Push -> telemetry transitions to 'loaded'
    ippScriptInitial.onload?.(new dom.window.Event('load') as any);
    assert.equal(getAdRuntimeSnapshot().inPagePush?.scriptStatus, 'loaded');
    assert.equal(getAdRuntimeSnapshot().inPagePush?.adRequestMade, true);

    // Resize dynamically to Mobile (375px) -> Vignette (mobileEnabled=true) now injects automatically
    (dom.window as any).innerWidth = 375;
    dom.window.dispatchEvent(new dom.window.Event('resize'));
    await new Promise((r) => setTimeout(r, 70));
    const vigScriptMobile = dom.window.document.querySelector(
      'script[data-isezerano-vignette="true"]'
    ) as HTMLScriptElement | null;
    assert.ok(vigScriptMobile, 'Dynamic viewport resize to mobile must inject mobile-enabled Vignette');

    // Simulate script .onerror -> removes script, releases lock, records error telemetry
    vigScriptMobile.onerror?.(new dom.window.Event('error') as any);
    assert.equal(dom.window.document.querySelectorAll('script[data-isezerano-vignette="true"]').length, 0);
    assert.equal(getAdRuntimeSnapshot().vignette?.scriptStatus, 'error');

    // Toggle Master Switch OFF -> cleans up In-Page Push too and reports master_off
    await pushUpdateAndRender({ ...activeTestSettings, masterEnabled: false });
    assert.equal(
      dom.window.document.head.querySelectorAll('script[data-isezerano-global-ad="monetag-in-page-push"]').length,
      0
    );
    assert.equal(getAdRuntimeSnapshot().vignette?.scriptStatus, 'master_off');
    assert.equal(getAdRuntimeSnapshot().inPagePush?.scriptStatus, 'master_off');

    // Toggle Master Switch back ON -> BOTH Vignette (released after .onerror!) and In-Page Push reload cleanly
    await pushUpdateAndRender({ ...activeTestSettings, masterEnabled: true });
    assert.equal(dom.window.document.querySelectorAll('script[data-isezerano-vignette="true"]').length, 1);
    assert.equal(
      dom.window.document.head.querySelectorAll('script[data-isezerano-global-ad="monetag-in-page-push"]').length,
      1
    );

    // 5. Verify AdsManager UI exposes dedicated sections for the 3 formats and collapses legacy placements
    const adsMgrSrc = fs.readFileSync(path.resolve('src/components/AdsManager.tsx'), 'utf8');
    assert.match(adsMgrSrc, /Master Ads Enablement/);
    assert.match(adsMgrSrc, /Monetag Configuration &amp; Live Script Diagnostics/);
    assert.match(adsMgrSrc, /detectMisplacedMonetagAds/);
    assert.match(adsMgrSrc, /Format 1 · Monetag Vignette Integration/);
    assert.match(adsMgrSrc, /sectionFilter="in_page_push"/);
    assert.match(adsMgrSrc, /sectionFilter="in_article"/);
    assert.match(adsMgrSrc, /const \[showAdditionalPlacements, setShowAdditionalPlacements\] = useState\(false\);/);
  } finally {
    root.unmount();
    await new Promise((r) => setTimeout(r, 20));
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).localStorage = prevLocalStorage;
    (globalThis as any).sessionStorage = prevSessionStorage;
    (globalThis as any).fetch = prevFetch;
    (globalThis as any).CSS = prevCSS;
  }

  console.log('✓ 9. Snippet parsing, misconfiguration auto-detection, blockquote safety & runtime OFF->ON/error lock release verified');
}

async function testBelowArticleBannerAndTruthfulTelemetryRuntime(): Promise<void> {
  // 1. Normalization, validation & popunder blocking
  assert.equal(DEFAULT_BELOW_ARTICLE_AD.enabled, false);
  const normalizedZoneBanner = normalizeBelowArticleAdConfig({
    enabled: true,
    provider: 'monetag',
    adFormat: 'code',
    zoneId: '12392779abc',
    scriptUrl: 'https://cdn.example-partner.com/banner.js',
    desktopEnabled: true,
    mobileEnabled: false
  });
  assert.equal(normalizedZoneBanner.zoneId, '12392779');
  assert.equal(normalizedZoneBanner.mobileEnabled, false);
  assert.equal(isBelowArticleAdRenderable(normalizedZoneBanner), true);
  assert.equal(validateBelowArticleAdConfig(normalizedZoneBanner, true).isValid, true);

  const popunderBlockedValidation = validateBelowArticleAdConfig(
    {
      enabled: true,
      type: 'code',
      adFormat: 'code',
      code: '<script src="https://quge5.com/88/tag.min.js" data-zone="313598"></script>'
    },
    true
  );
  assert.equal(popunderBlockedValidation.isValid, false);
  assert.ok(popunderBlockedValidation.errors.some((e) => /Popunder/i.test(e)));

  const misplacedBelowCheck = detectMisplacedMonetagAds({
    belowArticleAd: { enabled: true, type: 'code', adFormat: 'code', code: '' }
  });
  assert.equal(misplacedBelowCheck.incompleteBelowArticleBanner, true);

  // 2. Verify BlogView placement order (Action Bar -> AdSlot below_article -> ArticleCommentsSection)
  const blogViewSrc = fs.readFileSync(path.resolve('src/views/BlogView.tsx'), 'utf8');
  const actionBarIdx = blogViewSrc.indexOf('Write a Comment');
  const belowArticleSlotIdx = blogViewSrc.indexOf('<AdSlot');
  const commentsIdx = blogViewSrc.indexOf('<ArticleCommentsSection');
  assert.ok(actionBarIdx > 0 && belowArticleSlotIdx > actionBarIdx && commentsIdx > belowArticleSlotIdx);
  assert.match(blogViewSrc, /<AdSlot[\s\S]*placement="below_article"/);

  // 3. Verify AdsManager has Format 4 + 4-stage diagnostics + honest Monetag video notice
  const adsMgrSrc = fs.readFileSync(path.resolve('src/components/AdsManager.tsx'), 'utf8');
  assert.match(adsMgrSrc, /data-testid="ads-below-article-manager"/);
  assert.match(adsMgrSrc, /data-testid="ads-below-article-diagnostics"/);
  assert.match(adsMgrSrc, /About Video Ads on Monetag/);
  assert.match(adsMgrSrc, /1\. Configuration Saved/);
  assert.match(adsMgrSrc, /4\. Actual Advertisement Displayed/);

  // 4. JSDOM Runtime: device targeting, deduplication & 4-stage truthful telemetry
  __resetGlobalAdScriptsCacheForTests();
  __resetMonetagVignetteCacheForTests();
  __resetAdsSettingsCacheForTests();
  __resetPopunderGuardAndOverlayCacheForTests();
  __resetAdRuntimeStatusForTests();

  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', {
    url: 'https://isezerano.online/blog/test-below-article-banner'
  });
  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevMutationObserver = (globalThis as any).MutationObserver;
  const prevResizeObserver = (globalThis as any).ResizeObserver;
  const prevLocalStorage = (globalThis as any).localStorage;
  const prevSessionStorage = (globalThis as any).sessionStorage;
  const prevFetch = (globalThis as any).fetch;
  const prevCSS = (globalThis as any).CSS;

  let activeTestSettings: AdsSettings = {
    ...DEFAULT_ADS_SETTINGS,
    masterEnabled: true,
    belowArticleAd: {
      enabled: true,
      type: 'code',
      provider: 'monetag',
      adFormat: 'code',
      zoneId: '9876543',
      scriptUrl: 'https://cdn.example-ads.test/banner.min.js',
      code: '<script async src="https://cdn.example-ads.test/banner.min.js" data-zone="9876543"></script><script async src="https://cdn.example-ads.test/banner.min.js" data-zone="9876543"></script>',
      desktopEnabled: true,
      mobileEnabled: false,
      label: 'Sponsored'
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

  const memSession = new Map<string, string>();
  (globalThis as any).window = dom.window;
  (globalThis as any).document = dom.window.document;
  (globalThis as any).MutationObserver = dom.window.MutationObserver;
  (globalThis as any).ResizeObserver = undefined;
  (globalThis as any).CSS = { escape: (v: string) => v };
  (globalThis as any).localStorage = {
    getItem: (key: string) =>
      key === 'isezerano_ads_settings' ? JSON.stringify(activeTestSettings) : null,
    setItem: () => undefined,
    removeItem: () => undefined
  };
  (globalThis as any).sessionStorage = {
    getItem: (k: string) => memSession.get(k) ?? null,
    setItem: (k: string, v: string) => {
      memSession.set(k, v);
    },
    removeItem: (k: string) => {
      memSession.delete(k);
    }
  };
  (globalThis as any).fetch = async () => ({
    ok: true,
    json: async () => ({ fields: toFirestoreRestFields(activeTestSettings).mapValue.fields })
  });

  const container = dom.window.document.getElementById('root')!;
  const root = createRoot(container);

  const pushUpdateAndRender = async (next: AdsSettings) => {
    activeTestSettings = next;
    await getAdsSettings(true);
    await new Promise((r) => setTimeout(r, 70));
  };

  try {
    // Desktop viewport (1280px): script mounts ONCE despite duplicate tags in snippet
    (dom.window as any).innerWidth = 1280;
    root.render(
      React.createElement(AdSlot, { placement: 'below_article', articleKey: 'post-below-1' })
    );
    await new Promise((r) => setTimeout(r, 90));

    const slotCard = container.querySelector('[data-testid="ad-slot-card-below_article"]');
    assert.ok(slotCard, 'Below-Article AdSlot must mount on Desktop');

    const injectedScripts = slotCard.querySelectorAll('script[src="https://cdn.example-ads.test/banner.min.js"]');
    assert.equal(injectedScripts.length, 1, 'Duplicate external script tags in snippet must be deduplicated');

    // Stage 2 & 3 vs Stage 4 Truthful Telemetry:
    // Firing onload without creative markup marks scriptStatus='loaded' & adRequestMade=true, but keeps domFilled=false!
    injectedScripts[0].dispatchEvent(new dom.window.Event('load'));
    await new Promise((r) => setTimeout(r, 30));
    const afterLoadOnly = getAdRuntimeSnapshot().below_article;
    assert.equal(afterLoadOnly?.scriptStatus, 'loaded');
    assert.equal(afterLoadOnly?.adRequestMade, true);
    assert.equal(afterLoadOnly?.domFilled, false, 'Script load alone must NOT report visible creative displayed');

    // Once creative DOM (e.g. iframe) actually renders inside the container, domFilled flips to true
    const contentDiv = slotCard.querySelector('.ad-slot-content')!;
    const creativeFrame = dom.window.document.createElement('iframe');
    creativeFrame.setAttribute('width', '728');
    creativeFrame.setAttribute('height', '90');
    contentDiv.appendChild(creativeFrame);
    await new Promise((r) => setTimeout(r, 40));
    const afterCreative = getAdRuntimeSnapshot().below_article;
    assert.equal(afterCreative?.domFilled, true, 'Rendered iframe must mark domFilled=true');

    // Resize to Mobile (375px): mobileEnabled=false suppresses container cleanly
    (dom.window as any).innerWidth = 375;
    dom.window.dispatchEvent(new dom.window.Event('resize'));
    await new Promise((r) => setTimeout(r, 70));
    assert.equal(container.querySelector('[data-testid="ad-slot-card-below_article"]'), null);
    assert.equal(getAdRuntimeSnapshot().below_article?.scriptStatus, 'suppressed_device');

    // Switch to Direct Link Card with mobileEnabled=true -> renders Sponsored Card immediately
    await pushUpdateAndRender({
      ...activeTestSettings,
      belowArticleAd: {
        enabled: true,
        type: 'code',
        provider: 'monetag',
        adFormat: 'direct_link',
        code: '',
        desktopEnabled: true,
        mobileEnabled: true,
        directLinkCard: {
          directLinkUrl: VERIFIED_MONETAG_PRESETS.directLink.url,
          headline: 'Sponsored Opportunity Below Article',
          description: 'Clean responsive banner between article action bar and comments.',
          ctaText: 'Visit Now',
          disclosureLabel: 'Sponsored'
        }
      }
    });
    const directCardEl = container.querySelector('[data-testid="ad-slot-card-below_article"]');
    assert.ok(directCardEl, 'Direct Link Card should render on Mobile when mobileEnabled=true');
    assert.equal(directCardEl.getAttribute('data-ad-format'), 'direct_link');
    assert.equal(getAdRuntimeSnapshot().below_article?.domFilled, true);
  } finally {
    root.unmount();
    await new Promise((r) => setTimeout(r, 20));
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).MutationObserver = prevMutationObserver;
    (globalThis as any).ResizeObserver = prevResizeObserver;
    (globalThis as any).localStorage = prevLocalStorage;
    (globalThis as any).sessionStorage = prevSessionStorage;
    (globalThis as any).fetch = prevFetch;
    (globalThis as any).CSS = prevCSS;
  }

  console.log('✓ 10. Below-Article Banner placement, validation, dedup, device targeting & 4-stage truthful telemetry verified');
}

async function testFinalAdsConfigurationAuditAndTelemetryRepairs(): Promise<void> {
  // A & B. Vignette (12322670) & In-Page Push (12322744) preserved; Vignette stripped from Below-Article while keeping enabled
  const vignetteInBelowCode =
    '<script>(function(s){s.dataset.zone=\'12322670\',s.src=\'https://n6wxm.com/vignette.min.js\'})([document.documentElement, document.body].filter(Boolean).pop().appendChild(document.createElement(\'script\')))</script>';

  const normalizedBelowCleaned = normalizeBelowArticleAdConfig({
    enabled: true,
    type: 'code',
    provider: 'monetag',
    adFormat: 'code',
    zoneId: '12322670',
    scriptUrl: 'https://n6wxm.com/vignette.min.js',
    code: vignetteInBelowCode
  });
  assert.equal(normalizedBelowCleaned.enabled, true, 'Below-Article enabled flag stays preserved');
  assert.equal(normalizedBelowCleaned.code, '', 'Vignette script must be stripped from Below-Article code');
  assert.equal(normalizedBelowCleaned.zoneId, '', 'Vignette zone 12322670 must be cleared from Below-Article');
  assert.equal(normalizedBelowCleaned.scriptUrl, '', 'Vignette scriptUrl must be cleared from Below-Article');
  assert.equal(isBelowArticleAdRenderable(normalizedBelowCleaned), false);

  const belowVignetteValidation = validateBelowArticleAdConfig(
    {
      enabled: true,
      type: 'code',
      provider: 'monetag',
      adFormat: 'code',
      code: vignetteInBelowCode
    },
    true
  );
  assert.equal(belowVignetteValidation.isValid, false);
  assert.ok(belowVignetteValidation.errors.some((e) => /Vignette and In-Page Push scripts cannot run/i.test(e)));

  const belowPushValidation = validateBelowArticleAdConfig(
    {
      enabled: true,
      type: 'code',
      provider: 'monetag',
      adFormat: 'code',
      code: '<script src="https://nap5k.com/tag.min.js" data-zone="12322744"></script>'
    },
    true
  );
  assert.equal(belowPushValidation.isValid, false);
  assert.ok(belowPushValidation.errors.some((e) => /Vignette and In-Page Push scripts cannot run/i.test(e)));

  // Normalize full Firestore payload with Section 1 & Section 2 intact + Vignette in Below-Article + Header overlay vs ordinary header banner
  __resetAdsSettingsCacheForTests(true);
  const fullNormalized = normalizeAdsSettingsPayload({
    masterEnabled: true,
    vignetteAd: {
      enabled: true,
      zoneId: '12322670',
      scriptUrl: 'https://n6wxm.com/vignette.min.js',
      mobileEnabled: true,
      desktopEnabled: true
    },
    inPagePushAd: {
      enabled: true,
      zoneId: '12322744',
      scriptUrl: 'https://nap5k.com/tag.min.js',
      mobileEnabled: true,
      desktopEnabled: true
    },
    belowArticleAd: {
      enabled: true,
      type: 'code',
      adFormat: 'code',
      code: vignetteInBelowCode
    },
    belowHeaderAd: {
      enabled: true,
      type: 'code',
      code: '<script async src="https://5gvci.com/act/files/tag.min.js?z=12392779" data-zone="12392779"></script>\n<script src="https://n6wxm.com/vignette.min.js" data-zone="12322670"></script>\n<script src="https://nap5k.com/tag.min.js" data-zone="12322744"></script>'
    }
  });
  assert.equal(fullNormalized.vignetteAd?.zoneId, '12322670');
  assert.equal(fullNormalized.vignetteAd?.scriptUrl, 'https://n6wxm.com/vignette.min.js');
  assert.equal(fullNormalized.vignetteAd?.enabled, true);
  assert.equal(fullNormalized.inPagePushAd?.zoneId, '12322744');
  assert.equal(fullNormalized.inPagePushAd?.scriptUrl, 'https://nap5k.com/tag.min.js');
  assert.equal(fullNormalized.inPagePushAd?.enabled, true);
  assert.equal(fullNormalized.belowArticleAd?.enabled, true);
  assert.equal(fullNormalized.belowArticleAd?.code, '');
  assert.ok(
    fullNormalized.belowHeaderAd?.code?.includes('https://5gvci.com/act/files/tag.min.js?z=12392779'),
    'Ordinary header banner tag must be preserved'
  );
  assert.equal(
    fullNormalized.belowHeaderAd?.code?.includes('vignette.min.js'),
    false,
    'Vignette in header must be removed when Section 1 Vignette is already configured'
  );
  assert.equal(
    fullNormalized.belowHeaderAd?.code?.includes('nap5k.com/tag.min.js'),
    false,
    'In-Page Push in header must be removed when Section 2 In-Page Push is already configured'
  );

  // D. Placeholder thumbnail rejection & clean Direct Link Cards + duplicate detection
  assert.equal(isPlaceholderAdImageUrl('https://cdn.example.com/thumb.jpg'), true);
  assert.equal(isPlaceholderAdImageUrl('https://example.com/banner.png'), true);
  assert.equal(isPlaceholderAdImageUrl('https://placehold.co/600x400'), true);
  assert.equal(isPlaceholderAdImageUrl('https://cdn.isezerano.online/ads/real-banner.webp'), false);

  const cleanedDirectCard = normalizeInArticleDirectLinkCardConfig({
    directLinkUrl: 'https://uplcm.com/4/12329910',
    headline: 'Partner Resource',
    thumbnailUrl: 'https://example.com/sponsor-thumb.jpg',
    ctaText: 'Open'
  });
  assert.equal(cleanedDirectCard.directLinkUrl, 'https://uplcm.com/4/12329910');
  assert.equal(cleanedDirectCard.thumbnailUrl, '', 'Placeholder thumbnail must be stripped');

  const cardSsrNoThumb = renderToString(
    React.createElement(InArticleAdSlot, {
      slotId: 'slot1',
      slotConfig: {
        ...DEFAULT_IN_ARTICLE_ADS_SETTINGS.slot1,
        enabled: true,
        provider: 'monetag',
        adFormat: 'direct_link',
        code: '',
        directLinkCard: {
          directLinkUrl: 'https://uplcm.com/4/12329910',
          headline: 'Featured Partner Deal',
          description: 'Clean card without fake thumbnail.',
          thumbnailUrl: 'https://cdn.example.com/fake-thumb.png',
          ctaText: 'Visit Partner',
          disclosureLabel: 'Sponsored'
        }
      },
      articleId: 'ssr-clean-card'
    })
  );
  assert.ok(cardSsrNoThumb.includes('Featured Partner Deal'));
  assert.equal(cardSsrNoThumb.includes('<img'), false, 'Placeholder thumbnail must not render <img>');

  const dupDetection = detectMisplacedMonetagAds({
    belowArticleAd: { enabled: true, adFormat: 'code', code: vignetteInBelowCode },
    inArticleAds: {
      ...DEFAULT_IN_ARTICLE_ADS_SETTINGS,
      slot1: {
        ...DEFAULT_IN_ARTICLE_ADS_SETTINGS.slot1,
        enabled: true,
        adFormat: 'direct_link',
        directLinkCard: {
          directLinkUrl: 'https://uplcm.com/4/12329910',
          headline: 'Discover Partner Resources',
          ctaText: 'Learn More',
          disclosureLabel: 'Sponsored'
        }
      },
      slot2: {
        ...DEFAULT_IN_ARTICLE_ADS_SETTINGS.slot2,
        enabled: true,
        adFormat: 'direct_link',
        directLinkCard: {
          directLinkUrl: 'https://uplcm.com/4/12329910',
          headline: 'Discover Partner Resources',
          ctaText: 'Learn More',
          disclosureLabel: 'Sponsored'
        }
      },
      slot3: {
        ...DEFAULT_IN_ARTICLE_ADS_SETTINGS.slot3,
        enabled: true,
        adFormat: 'direct_link',
        directLinkCard: {
          directLinkUrl: '',
          headline: 'Discover Partner Resources',
          ctaText: 'Learn More',
          disclosureLabel: 'Sponsored'
        }
      }
    }
  });
  assert.equal(dupDetection.vignetteOrPushInBelowArticle, true);
  assert.deepEqual(dupDetection.incompleteInArticleSlots, ['slot3']);
  assert.equal(dupDetection.duplicateInArticleCards.length, 1);
  assert.deepEqual(dupDetection.duplicateInArticleCards[0].slots, ['slot1', 'slot2']);

  // Verify AdsManager & InArticleAdManagerSection contain Slot 3 auto-disable guard & zero https://example.com placeholders
  const adsMgrSrc = fs.readFileSync(path.resolve('src/components/AdsManager.tsx'), 'utf8');
  const inArticleMgrSrc = fs.readFileSync(path.resolve('src/components/InArticleAdManagerSection.tsx'), 'utf8');
  assert.match(adsMgrSrc, /sanitizeIncompleteInArticleSlots/);
  assert.equal(/https:\/\/[^\s"']*example\.com/i.test(adsMgrSrc), false, 'AdsManager must not contain https://example.com placeholders');
  assert.equal(/https:\/\/[^\s"']*example\.com/i.test(inArticleMgrSrc), false, 'InArticleAdManagerSection must not contain https://example.com placeholders');

  // F. Truthful Stage 4 DOM visibility checks in JSDOM (ignore <script>, 1x1 pixels, display:none, broken <img>)
  __resetGlobalAdScriptsCacheForTests();
  __resetMonetagVignetteCacheForTests();
  __resetAdsSettingsCacheForTests(true);
  __resetPopunderGuardAndOverlayCacheForTests();
  __resetAdRuntimeStatusForTests();

  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', {
    url: 'https://isezerano.online/blog/truthful-dom-check'
  });
  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevMutationObserver = (globalThis as any).MutationObserver;
  const prevResizeObserver = (globalThis as any).ResizeObserver;
  const prevLocalStorage = (globalThis as any).localStorage;
  const prevSessionStorage = (globalThis as any).sessionStorage;
  const prevFetch = (globalThis as any).fetch;
  const prevCSS = (globalThis as any).CSS;

  let activeTestSettings: AdsSettings = {
    ...DEFAULT_ADS_SETTINGS,
    masterEnabled: true,
    belowArticleAd: {
      enabled: true,
      type: 'code',
      provider: 'monetag',
      adFormat: 'code',
      zoneId: '5555111',
      scriptUrl: 'https://cdn.example-ads.test/container-banner.js',
      code: '<script async src="https://cdn.example-ads.test/container-banner.js" data-zone="5555111"></script>',
      desktopEnabled: true,
      mobileEnabled: true,
      label: 'Sponsored'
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

  const memSession = new Map<string, string>();
  (globalThis as any).window = dom.window;
  (globalThis as any).document = dom.window.document;
  (globalThis as any).MutationObserver = dom.window.MutationObserver;
  (globalThis as any).ResizeObserver = undefined;
  (globalThis as any).CSS = { escape: (v: string) => v };
  (globalThis as any).localStorage = {
    getItem: (key: string) =>
      key === 'isezerano_ads_settings' ? JSON.stringify(activeTestSettings) : null,
    setItem: () => undefined,
    removeItem: () => undefined
  };
  (globalThis as any).sessionStorage = {
    getItem: (k: string) => memSession.get(k) ?? null,
    setItem: (k: string, v: string) => {
      memSession.set(k, v);
    },
    removeItem: (k: string) => {
      memSession.delete(k);
    }
  };
  (globalThis as any).fetch = async () => ({
    ok: true,
    json: async () => ({ fields: toFirestoreRestFields(activeTestSettings).mapValue.fields })
  });

  const container = dom.window.document.getElementById('root')!;
  const root = createRoot(container);

  try {
    (dom.window as any).innerWidth = 1280;
    // First simulate remote Firestore payload containing Vignette inside belowArticleAd.code
    activeTestSettings = {
      ...activeTestSettings,
      belowArticleAd: {
        ...activeTestSettings.belowArticleAd!,
        code: vignetteInBelowCode
      }
    };
    const syncedFromFirestore = await getAdsSettings(true);
    assert.equal(getAdsSyncSource(), 'firestore');
    assert.equal(wasBelowArticleOverlayStripped(), true);
    assert.equal(syncedFromFirestore.belowArticleAd?.code, '');

    // Restore valid container script in Below-Article and verify truthful DOM visibility rules
    activeTestSettings = {
      ...DEFAULT_ADS_SETTINGS,
      masterEnabled: true,
      belowArticleAd: {
        enabled: true,
        type: 'code',
        provider: 'monetag',
        adFormat: 'code',
        zoneId: '5555111',
        scriptUrl: 'https://cdn.example-ads.test/container-banner.js',
        code: '<script async src="https://cdn.example-ads.test/container-banner.js" data-zone="5555111"></script>',
        desktopEnabled: true,
        mobileEnabled: true,
        label: 'Sponsored'
      }
    };
    await getAdsSettings(true);
    assert.equal(wasBelowArticleOverlayStripped(), false);

    root.render(React.createElement(AdSlot, { placement: 'below_article', articleKey: 'post-truth-check' }));
    await new Promise((r) => setTimeout(r, 90));

    const slotCard = container.querySelector('[data-testid="ad-slot-card-below_article"]')!;
    const contentDiv = slotCard.querySelector('.ad-slot-content')!;

    // 1. Inject inline <script> with long code text -> domFilled must remain false
    const inlineScript = dom.window.document.createElement('script');
    inlineScript.textContent = 'console.log("some long ad bootstrap code that is NOT visible text");';
    contentDiv.appendChild(inlineScript);
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(getAdRuntimeSnapshot().below_article?.domFilled, false, 'Script text alone must not set domFilled');

    // 2. Inject 1x1 tracking pixel -> domFilled must remain false
    const pixel = dom.window.document.createElement('img');
    pixel.setAttribute('src', 'https://cdn.isezerano.online/pixel.gif');
    pixel.setAttribute('width', '1');
    pixel.setAttribute('height', '1');
    contentDiv.appendChild(pixel);
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(getAdRuntimeSnapshot().below_article?.domFilled, false, '1x1 tracking pixel must not set domFilled');

    // 3. Inject display:none text wrapper -> domFilled must remain false
    const hiddenBox = dom.window.document.createElement('div');
    hiddenBox.setAttribute('style', 'display: none');
    hiddenBox.textContent = 'Hidden invisible creative text';
    contentDiv.appendChild(hiddenBox);
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(getAdRuntimeSnapshot().below_article?.domFilled, false, 'display:none node must not set domFilled');

    // 4. Inject visible creative card -> domFilled flips to true
    const visibleAd = dom.window.document.createElement('div');
    visibleAd.textContent = 'Sponsored Creative Headline Visible';
    contentDiv.appendChild(visibleAd);
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(getAdRuntimeSnapshot().below_article?.domFilled, true, 'Visible creative node must flip domFilled=true');

    // 5. Switch to local Direct Link Card with NO thumbnail -> zero external request (adRequestMade=false), domFilled=true, no <img>
    activeTestSettings = {
      ...DEFAULT_ADS_SETTINGS,
      masterEnabled: true,
      belowArticleAd: {
        enabled: true,
        type: 'code',
        provider: 'monetag',
        adFormat: 'direct_link',
        code: '',
        desktopEnabled: true,
        mobileEnabled: true,
        directLinkCard: {
          directLinkUrl: 'https://uplcm.com/4/12329910',
          headline: 'Clean Partner Banner',
          description: 'No fake thumbnail or external ad request.',
          thumbnailUrl: 'https://example.com/fake.jpg',
          ctaText: 'Visit Partner',
          disclosureLabel: 'Sponsored'
        }
      }
    };
    await getAdsSettings(true);
    await new Promise((r) => setTimeout(r, 80));
    const cardAfterSwitch = container.querySelector('[data-testid="ad-slot-card-below_article"]')!;
    assert.equal(cardAfterSwitch.querySelectorAll('img').length, 0);
    assert.equal(getAdRuntimeSnapshot().below_article?.adRequestMade, false);
    assert.equal(getAdRuntimeSnapshot().below_article?.domFilled, true);
  } finally {
    root.unmount();
    await new Promise((r) => setTimeout(r, 20));
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).MutationObserver = prevMutationObserver;
    (globalThis as any).ResizeObserver = prevResizeObserver;
    (globalThis as any).localStorage = prevLocalStorage;
    (globalThis as any).sessionStorage = prevSessionStorage;
    (globalThis as any).fetch = prevFetch;
    (globalThis as any).CSS = prevCSS;
  }

  console.log('✓ 11. Final Ads audit (Vignette stripping from Below-Article, placeholder thumbnail rejection, duplicate detection, Slot 3 guard & truthful DOM telemetry) verified');
}

async function testHeaderBannerRestorationIsolationAndRuntime(): Promise<void> {
  __resetAdsSettingsCacheForTests();
  __resetAdRuntimeStatusForTests();
  __resetPopunderGuardAndOverlayCacheForTests();
  __resetGlobalAdScriptsCacheForTests();
  __resetMonetagVignetteCacheForTests();

  // 1. Verify Admin UI restored dedicated Header Banner section OUTSIDE collapsed drawer
  const adsManagerSource = fs.readFileSync(path.resolve('src/components/AdsManager.tsx'), 'utf8');
  const appSource = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.match(appSource, /<AdSlot\s+placement="below_header"/);

  const headerManagerIdx = adsManagerSource.indexOf('data-testid="ads-below-header-manager"');
  const additionalDrawerIdx = adsManagerSource.indexOf('{showAdditionalPlacements && (');
  assert.ok(headerManagerIdx > 0, 'AdsManager must render dedicated Header Banner section');
  assert.ok(additionalDrawerIdx > headerManagerIdx, 'Header Banner section must sit OUTSIDE showAdditionalPlacements drawer');
  assert.match(adsManagerSource, /1\. Header Advertising Area/);
  assert.match(adsManagerSource, /ads-below-header-enable-toggle/);
  assert.match(adsManagerSource, /ads-below-header-provider/);
  assert.match(adsManagerSource, /ads-below-header-format/);
  assert.match(adsManagerSource, /ads-below-header-zone-input/);
  assert.match(adsManagerSource, /ads-below-header-script-url-input/);
  assert.match(adsManagerSource, /ads-below-header-code-input/);
  assert.match(adsManagerSource, /ads-below-header-desktop-toggle/);
  assert.match(adsManagerSource, /ads-below-header-mobile-toggle/);
  assert.match(adsManagerSource, /ads-below-header-save/);
  assert.match(adsManagerSource, /ads-below-header-diagnostics/);

  // 2. Validate overlay / popunder isolation in Header Banner config
  const vignetteInHeader = `<script>(function(s){s.dataset.zone='12322670',s.src='https://n6wxm.com/vignette.min.js'})([document.documentElement, document.body].filter(Boolean).pop().appendChild(document.createElement('script')))</script>`;
  const pushInHeader = `<script>(function(s){s.dataset.zone='12322744',s.src='https://nap5k.com/tag.min.js'})([document.documentElement, document.body].filter(Boolean).pop().appendChild(document.createElement('script')))</script>`;
  const popunderInHeader = `<script src="https://quge5.com/88/tag.min.js" data-zone="313598"></script>`;

  const vignetteVal = validateBelowHeaderAdConfig(
    { ...DEFAULT_BELOW_HEADER_AD, enabled: true, adFormat: 'code', code: vignetteInHeader },
    true
  );
  assert.equal(vignetteVal.isValid, false);
  assert.match(vignetteVal.errors.join(' '), /Vignette/i);

  const pushVal = validateBelowHeaderAdConfig(
    { ...DEFAULT_BELOW_HEADER_AD, enabled: true, adFormat: 'code', code: pushInHeader },
    true
  );
  assert.equal(pushVal.isValid, false);
  assert.match(pushVal.errors.join(' '), /In-Page Push/i);

  const popunderVal = validateBelowHeaderAdConfig(
    { ...DEFAULT_BELOW_HEADER_AD, enabled: true, adFormat: 'code', code: popunderInHeader },
    true
  );
  assert.equal(popunderVal.isValid, false);
  assert.match(popunderVal.errors.join(' '), /Popunder|OnClick/i);

  const validVal = validateBelowHeaderAdConfig(
    {
      ...DEFAULT_BELOW_HEADER_AD,
      enabled: true,
      adFormat: 'code',
      zoneId: '7771234',
      scriptUrl: 'https://cdn.example-ads.test/header-banner.js',
      code: '<script async src="https://cdn.example-ads.test/header-banner.js" data-zone="7771234"></script>',
      desktopEnabled: true,
      mobileEnabled: true
    },
    true
  );
  assert.equal(validVal.isValid, true);
  assert.equal(validVal.errors.length, 0);

  // Normalization strips site-wide scripts while preserving Vignette (12322670) & In-Page Push (12322744) in dedicated sections
  const normalizedHeader = normalizeBelowHeaderAdConfig(
    {
      ...DEFAULT_BELOW_HEADER_AD,
      enabled: true,
      adFormat: 'code',
      zoneId: '12322670',
      scriptUrl: 'https://n6wxm.com/vignette.min.js',
      code: vignetteInHeader
    },
    true
  );
  assert.equal(normalizedHeader.code, '');
  assert.equal(normalizedHeader.zoneId, '');
  assert.equal(normalizedHeader.scriptUrl, '');
  assert.equal(isBelowHeaderAdRenderable(normalizedHeader), false);

  const normalizedPayload = normalizeAdsSettingsPayload({
    ...DEFAULT_ADS_SETTINGS,
    masterEnabled: true,
    vignetteAd: {
      ...DEFAULT_MONETAG_VIGNETTE_CONFIG,
      enabled: true,
      zoneId: VERIFIED_MONETAG_PRESETS.vignette.zoneId,
      scriptUrl: VERIFIED_MONETAG_PRESETS.vignette.scriptUrl
    },
    inPagePushAd: {
      ...DEFAULT_MONETAG_IN_PAGE_PUSH_CONFIG,
      enabled: true,
      zoneId: VERIFIED_MONETAG_PRESETS.inPagePush.zoneId,
      scriptUrl: VERIFIED_MONETAG_PRESETS.inPagePush.scriptUrl
    },
    belowHeaderAd: {
      ...DEFAULT_BELOW_HEADER_AD,
      enabled: true,
      adFormat: 'code',
      zoneId: '12322670',
      scriptUrl: 'https://n6wxm.com/vignette.min.js',
      code: vignetteInHeader
    }
  });
  assert.equal(normalizedPayload.vignetteAd?.zoneId, '12322670');
  assert.equal(normalizedPayload.inPagePushAd?.zoneId, '12322744');
  assert.equal(normalizedPayload.belowHeaderAd?.code, '');

  const misplacementDiag = detectMisplacedMonetagAds({
    belowHeaderAd: {
      ...DEFAULT_BELOW_HEADER_AD,
      enabled: true,
      adFormat: 'code',
      code: pushInHeader
    }
  });
  assert.equal(misplacementDiag.vignetteOrPushInBelowHeader, true);

  // 3. JSDOM runtime verification: isolation, empty collapse, deduplication, desktop/mobile visibility, and coexistence
  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', {
    url: 'https://isezerano.online/blog/sample-article',
    runScripts: 'outside-only'
  });

  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevMutationObserver = (globalThis as any).MutationObserver;
  const prevResizeObserver = (globalThis as any).ResizeObserver;
  const prevLocalStorage = (globalThis as any).localStorage;
  const prevSessionStorage = (globalThis as any).sessionStorage;
  const prevFetch = (globalThis as any).fetch;
  const prevCSS = (globalThis as any).CSS;

  let activeTestSettings: AdsSettings = {
    ...DEFAULT_ADS_SETTINGS,
    masterEnabled: true,
    belowHeaderAd: {
      ...DEFAULT_BELOW_HEADER_AD,
      enabled: true,
      adFormat: 'code',
      zoneId: '12322670',
      scriptUrl: 'https://n6wxm.com/vignette.min.js',
      code: vignetteInHeader,
      desktopEnabled: true,
      mobileEnabled: true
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

  const memSession = new Map<string, string>();
  (globalThis as any).window = dom.window;
  (globalThis as any).document = dom.window.document;
  (globalThis as any).MutationObserver = dom.window.MutationObserver;
  (globalThis as any).ResizeObserver = undefined;
  (globalThis as any).CSS = { escape: (v: string) => v };
  (globalThis as any).localStorage = {
    getItem: (key: string) =>
      key === 'isezerano_ads_settings' ? JSON.stringify(activeTestSettings) : null,
    setItem: () => undefined,
    removeItem: () => undefined
  };
  (globalThis as any).sessionStorage = {
    getItem: (k: string) => memSession.get(k) ?? null,
    setItem: (k: string, v: string) => {
      memSession.set(k, v);
    },
    removeItem: (k: string) => {
      memSession.delete(k);
    }
  };
  (globalThis as any).fetch = async () => ({
    ok: true,
    json: async () => ({ fields: toFirestoreRestFields(activeTestSettings).mapValue.fields })
  });

  const container = dom.window.document.getElementById('root')!;
  const root = createRoot(container);

  try {
    (dom.window as any).innerWidth = 1280;
    const syncedLegacy = await getAdsSettings(true);
    assert.equal(wasBelowHeaderOverlayStripped(), true);
    assert.equal(syncedLegacy.belowHeaderAd?.code, '');

    // Render valid header banner script + below_article Direct Link Card side by side
    activeTestSettings = {
      ...DEFAULT_ADS_SETTINGS,
      masterEnabled: true,
      belowHeaderAd: {
        ...DEFAULT_BELOW_HEADER_AD,
        enabled: true,
        adFormat: 'code',
        zoneId: '7778889',
        scriptUrl: 'https://cdn.example-ads.test/header-zone.js',
        code: '<script async src="https://cdn.example-ads.test/header-zone.js" data-zone="7778889"></script>',
        desktopEnabled: true,
        mobileEnabled: true,
        label: 'Sponsored'
      },
      belowArticleAd: {
        ...DEFAULT_BELOW_ARTICLE_AD,
        enabled: true,
        adFormat: 'direct_link',
        desktopEnabled: true,
        mobileEnabled: true,
        directLinkCard: {
          directLinkUrl: 'https://uplcm.com/4/12329910',
          headline: 'Below Article Partner',
          description: 'Independent from Header Banner.',
          thumbnailUrl: '',
          ctaText: 'Learn More',
          disclosureLabel: 'Sponsored'
        }
      }
    };
    await getAdsSettings(true);
    assert.equal(wasBelowHeaderOverlayStripped(), false);

    root.render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(AdSlot, { placement: 'below_header' }),
        React.createElement(AdSlot, { placement: 'below_article', articleKey: 'header-coexist-post' })
      )
    );
    await new Promise((r) => setTimeout(r, 120));

    // Must never inject vignette.min.js into header slot, and header script executes once (deduplicated)
    const headerWrapper = container.querySelector('[data-ad-placement="below_header"]')!;
    assert.ok(headerWrapper);
    const headerScripts = dom.window.document.querySelectorAll('script[src="https://cdn.example-ads.test/header-zone.js"]');
    assert.equal(headerScripts.length, 1, 'Header script must execute at most once');
    assert.equal(dom.window.document.querySelectorAll('script[src*="vignette.min.js"]').length, 0);

    // Dispatch error event on external banner script -> collapses cleanly with zero blank space & reports error telemetry
    const headerScriptEl = headerScripts[0] as HTMLScriptElement;
    headerScriptEl.dispatchEvent(new dom.window.Event('error'));
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(headerWrapper.getAttribute('data-ad-fill'), 'empty');
    assert.equal(
      headerWrapper.classList.contains('hidden'),
      true,
      'Empty/errored Header Banner must collapse cleanly with zero blank space'
    );
    assert.equal(getAdRuntimeSnapshot().below_header?.scriptStatus, 'error');
    assert.equal(getAdRuntimeSnapshot().below_header?.domFilled, false);
    assert.equal(getAdRuntimeSnapshot().below_article?.domFilled, true, 'Below-Article Direct Link must stay intact');

    // Switch Header Banner to Direct Link Card with desktopEnabled=true, mobileEnabled=false and verify viewport switch
    activeTestSettings = {
      ...activeTestSettings,
      belowHeaderAd: {
        ...DEFAULT_BELOW_HEADER_AD,
        enabled: true,
        adFormat: 'direct_link',
        desktopEnabled: true,
        mobileEnabled: false,
        directLinkCard: {
          directLinkUrl: 'https://uplcm.com/4/9876543',
          headline: 'Header Sponsor Feature',
          description: 'Responsive bounded header sponsored card.',
          thumbnailUrl: '',
          ctaText: 'Visit Sponsor',
          disclosureLabel: 'Sponsored'
        }
      }
    };
    await getAdsSettings(true);
    await new Promise((r) => setTimeout(r, 80));
    assert.ok(container.querySelector('[data-testid="ad-slot-card-below_header"]'));
    assert.equal(getAdRuntimeSnapshot().below_header?.domFilled, true);

    // Resize to mobile (375px): mobileEnabled=false must hide Header Banner while keeping Below-Article visible
    (dom.window as any).innerWidth = 375;
    dom.window.dispatchEvent(new dom.window.Event('resize'));
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(container.querySelector('[data-testid="ad-slot-card-below_header"]'), null);
    assert.ok(container.querySelector('[data-testid="ad-slot-card-below_article"]'));
  } finally {
    root.unmount();
    await new Promise((r) => setTimeout(r, 20));
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).MutationObserver = prevMutationObserver;
    (globalThis as any).ResizeObserver = prevResizeObserver;
    (globalThis as any).localStorage = prevLocalStorage;
    (globalThis as any).sessionStorage = prevSessionStorage;
    (globalThis as any).fetch = prevFetch;
    (globalThis as any).CSS = prevCSS;
  }

  console.log('✓ 12. Header Banner Admin restoration, overlay/popunder isolation, empty collapse, device targeting & telemetry verified');
}

async function runSuite(): Promise<void> {
  testHilltopAdsCompletelyRemovedAndMonetagAssetsRestored();
  testConfigNormalizationValidationAndSecurity();
  testDynamicInArticlePlacementAcrossArticleLengthsAndRichMarkup();
  testSsrRenderingAndSeoNonMutation();
  testAdminControlsAndSecurityWiring();
  await testGlobalAdScriptsVignetteAndPreviewSuppressionRuntime();
  await testHeaderFooterAndInArticleRuntimeExecution();
  await testMonetagDirectLinkCardsAndLegacyMigration();
  await testAuditRepairsValidationMisplacementAndRuntimeReloads();
  await testBelowArticleBannerAndTruthfulTelemetryRuntime();
  await testFinalAdsConfigurationAuditAndTelemetryRepairs();
  await testHeaderBannerRestorationIsolationAndRuntime();
  console.log('\nALL MONETAG & IN-ARTICLE ADVERTISING TESTS PASSED!');
}

runSuite()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('IN-ARTICLE ADS SUITE FAILURE:', err);
    process.exit(1);
  });
