import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { policyPage } from './legal-pages.ts';
import { legalConfig } from '../../shared/legal-config.mjs';

const html = readFileSync(new URL('../../client/index.html', import.meta.url), 'utf8');
const entry = readFileSync(new URL('../../client/src/entry.ts', import.meta.url), 'utf8');
const main = readFileSync(new URL('../../client/src/main.ts', import.meta.url), 'utf8');
const bootstrap = readFileSync(new URL('../../client/src/bootstrap.ts', import.meta.url), 'utf8');
const brand = readFileSync(new URL('../../client/src/brand.ts', import.meta.url), 'utf8');
const pilotMenu = readFileSync(new URL('../../client/src/pilot-menu.ts', import.meta.url), 'utf8');
const css = readFileSync(new URL('../../client/src/style.css', import.meta.url), 'utf8');
const viteConfig = readFileSync(new URL('../../client/vite.config.ts', import.meta.url), 'utf8');

test('free-flight crashes use the shared result card while guided training keeps automatic reset', () => {
  assert.match(html, /data-crash-restart>RESTART FLIGHT/);
  assert.match(main, /\[data-crash-restart\][^\n]+restartGame\(\)/);
  assert.match(main, /if \(!journeyMode && !guidedTrainingCrash\)\s*\{\s*flightEndedAt = Date\.now\(\);\s*if \(!crashSequence\) showFlightEndResult\(title\);\s*\}/);
  assert.match(main, /crashOverlay\.classList\.toggle\('hidden', !guidedTrainingCrash \|\| crashSequence !== null\)/);
  assert.match(main, /if \(flightEndResultActive\)[^\n]+restartGame\(\)/);
  assert.match(main, /journeyResultElement\.classList\.add\('is-terminal', 'is-failure', 'is-flight-result'\)/);
  assert.match(main, /guidedTrainingCrash=cityRules\.tutorialEnabled&&guidedTutorialActive/);
  assert.match(main, /requestTutorialRunReset\('crash'\)/);
  assert.doesNotMatch(html, /data-tutorial-retry|data-tutorial-free|tutorial-crash-actions/);
  assert.doesNotMatch(html, /crash-brand-signature|Press R to Restart/);
  assert.doesNotMatch(bootstrap, /crash-brand-signature|mountGameBrandSignature/);
});

test('all public legal and support routes render standalone pages', () => {
  assert.deepEqual(legalConfig.policyRoutes, { terms: '/terms', privacy: '/privacy', refund: '/refund', support: '/support' });
  for (const [route, title] of [
    ['/terms', 'Terms of Use'],
    ['/privacy', 'Privacy Notice'],
    ['/refund', 'Digital Purchase & Refund Policy'],
    ['/support', 'Support'],
  ]) {
    const page = policyPage(route);
    assert.ok(page, `${route} did not render`);
    assert.match(page, new RegExp(`<h1>${title.replace('&', '&amp;')}</h1>`));
    assert.doesNotMatch(page, /CHOOSE A CITY/);
    assert.ok(page.includes(legalConfig.legalEntityName));
    assert.ok(page.includes(`mailto:${legalConfig.supportEmail}`));
    for (const route of Object.values(legalConfig.policyRoutes)) assert.ok(page.includes(`href="${route}"`));
  }
  assert.match(viteConfig, /const page = policyPage\(pathname\)/);
  assert.match(viteConfig, /configureServer[^\n]+publicPageMiddleware/);
  assert.match(viteConfig, /configurePreviewServer[^\n]+publicPageMiddleware/);
  assert.match(html, /src="\/src\/entry\.ts"/);
  assert.doesNotMatch(html, /src="\/src\/bootstrap\.ts"/);
  assert.match(entry, /policyPage\(window\.location\.pathname\)/);
  assert.match(entry, /if \(standalonePage\)[\s\S]+document\.write\(standalonePage\)[\s\S]+else \{\s*const start = \(\) => import\('\.\/bootstrap'\)/);
  assert.match(entry, /MODE === 'appstore' \|\| import\.meta\.env\.MODE === 'ios-sandbox'[\s\S]+import\('\.\/ios-launch'\)[\s\S]+launchIos\(start\)[\s\S]+else void start\(\)/);
  assert.equal(entry.match(/import\('\.\/bootstrap'\)/g)?.length,1);
  assert.match(pilotMenu, /externalLink\('Support', legalPolicyHref\(legalConfig\.policyRoutes\.support\)\)/);
  assert.match(brand, /export function legalPolicyHref\(path: string\)/);
  assert.match(policyPage('/terms'), /h2\{[^}]+color:#F9B00A/);
  assert.match(policyPage('/terms'), /a\{color:#F9B00A\}/);
});

test('privacy and support explain pilot-linked analytics, retention and deletion request boundaries', () => {
  const privacy = policyPage('/privacy');
  assert.match(privacy, /first-party analytics linked to pilot and session identifiers/);
  assert.match(privacy, /analytics sessions older than 180 days/);
  assert.match(privacy, /Google Mobile Ads/);
  assert.doesNotMatch(privacy, /anonymous pilot identifier|no advertising tracking SDK/);
  for (const page of [privacy, policyPage('/support')]) {
    assert.match(page, /id="account-deletion"/);
    assert.match(page, /Settings → Account → Request Account Deletion/);
    assert.match(page, /account stays active while the request is reviewed/);
    assert.ok(page.includes(`mailto:${legalConfig.supportEmail}?subject=Airport%20Chaos%20account%20deletion`));
  }
  assert.match(brand, /Capacitor\.isNativePlatform\(\) \? apiUrl\(path\)\.href : path/);
  assert.match(pilotMenu, /label: 'REQUEST ACCOUNT DELETION'/);
  assert.match(bootstrap, /apiUrl\('\/api\/account\/deletion-request'\)[\s\S]*?pilotHeaders\(expectedPilotId\)[\s\S]*?JSON\.stringify\(\{ expectedPilotId \}\)/);
});

test('web privacy choices and family help are available before play without third-party content', () => {
  for (const route of ['/privacy', '/terms', '/support']) {
    assert.ok(html.match(/<main id="brand-loading"[\s\S]*?<\/main>/)?.[0].includes(`href="${route}"`));
    const page = policyPage(route);
    assert.match(page, /Vaden Consultancy/);
    assert.match(page, /teens aged 13 and older/);
    assert.doesNotMatch(page, /<(script|iframe|form|img)\b/i);
  }
  for (const route of ['/privacy', '/support']) {
    assert.match(policyPage(route), /id="families"[\s\S]*verify authority/);
  }
  const privacy = policyPage('/privacy');
  assert.match(privacy, /Do Not Track/);
  assert.match(privacy, /material changes on this page/);
  assert.match(privacy, /no automatic expiry/);
  assert.doesNotMatch(privacy, /if you join the advertising waitlist|may see your pilot name, identifier/i);
});

test('iOS disclosures distinguish eligibility, family permissions, rewarded videos and email opt-in', () => {
  const terms = policyPage('/terms');
  const privacy = policyPage('/privacy');
  assert.doesNotMatch(terms + privacy, /eligible adults/i);
  assert.match(terms, /parent or guardian to approve the purchase[\s\S]*verifying the completed purchase/);
  assert.match(privacy, /optional in some places and required in others/);
  assert.match(privacy, /non-personalized ads[\s\S]*report an ad/);
  assert.match(privacy, /separately opt in to receive email[\s\S]*support to withdraw/);
});

test('desktop controls bar is centered, single-line, gold, and still hidden for touch layouts', () => {
  const bar = css.match(/\.desktop-controls-help\s*\{[^}]+\}/s)?.[0] ?? '';
  assert.match(bar, /left:\s*50%/);
  assert.match(bar, /transform:\s*translateX\(-50%\)/);
  assert.match(bar, /color:\s*var\(--ui-gold\)/);
  assert.match(css, /\.desktop-controls-help-items\s*\{[^}]+flex-wrap:\s*nowrap/s);
  assert.match(css, /\.desktop-controls-help-items span\s*\{[^}]+white-space:\s*nowrap/s);
  assert.match(css, /\.desktop-controls-help button\s*\{[^}]+color:\s*var\(--ui-gold\)/s);
  assert.match(css, /\.desktop-controls-help kbd\s*\{[^}]+color:\s*var\(--ui-gold\)/s);
  assert.match(css, /\.touch-controls-active \.desktop-controls-help\{display:none!important\}/);
  assert.doesNotMatch(css, /desktop-controls-help:not\(\.is-collapsed\)\{right:/);
});

test('deletion results are separate from public information and never imply immediate erasure', () => {
  assert.doesNotMatch(policyPage('/support'), /request received/i);
  assert.match(policyPage('/support', 'pending'), /could not confirm disconnection/);
  assert.match(policyPage('/support', 'revoked'), /stays active during review/);
  assert.doesNotMatch(policyPage('/support', 'mismatch'), /request received/i);
  for (const route of Object.values(legalConfig.policyRoutes)) {
    assert.match(policyPage(route), /Airport Chaos is operated by Ecleva LLC, which also operates the Vaden Software brand/);
  }
  assert.match(policyPage('/privacy'), /Optional game analytics are paused/);
  assert.match(policyPage('/privacy'), /Public sponsor measurement is off/);
  assert.match(policyPage('/terms'), /does not reserve space, start a campaign or take payment/);
});
