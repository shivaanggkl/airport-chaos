import { legalConfig } from '../../shared/legal-config.mjs';

type PolicyKey = keyof typeof legalConfig.policyRoutes;

const support = `<a href="mailto:${legalConfig.supportEmail}">${legalConfig.supportEmail}</a>`;
const updated = 'December 19, 2026';
const operator = `${legalConfig.productName} is operated by ${legalConfig.legalEntityName}, which also operates the ${legalConfig.publicBrand} brand.`;
const removal = `<h2 id="account-deletion">Delete your account and data</h2>
      <p>For a guest or registered pilot, open <strong>Settings → Account → Request Account Deletion</strong>. Check the pilot name, then choose <strong>Send Request</strong>. Your account stays active while the request is reviewed. Signing out, clearing cookies or uninstalling the app does not delete your server records.</p>
      <p>If you cannot access the game, <a href="mailto:${legalConfig.supportEmail}?subject=Airport%20Chaos%20account%20deletion">email ${legalConfig.supportEmail}</a> to request account deletion or removal of specific data. We may need to verify ownership. A public pilot ID alone is insufficient. Never email a password, recovery code or payment details.</p>
      <p>You can request removal of your profile and related data, including saved progress. Some records, such as transactions, refunds and security records, may need to be kept for legal, accounting or fraud prevention reasons. Backup copies may remain until they expire.</p>`;
const sections: Record<PolicyKey, { title: string; updated: string; content: string }> = {
  terms: {
    title: 'Terms of Use', updated,
    content: `<h2>Using Airport Chaos</h2><p>${operator} Gameplay is free on the web and in the app, with optional paid digital content. You must be legally able to make online purchases where you live, or have permission from a parent or guardian.</p>
      <h2>Your pilot</h2><p>You can play as a guest or sign in where available. Losing the guest session on your device can prevent recovery of your progress and unlocks. Signing into an existing account can switch you to a different pilot. Keep your sign-in and recovery details private.</p>
      <h2>Digital content</h2><p>Sky Tokens are optional digital game currency for eligible Airport Chaos content. They are not cryptocurrency, have no cash redemption value, cannot be transferred between players, and do not expire while the account remains valid, subject to applicable law. A permanent Firehawk unlock belongs to the associated player profile. Eligible historical direct purchases remain restorable after verification. Credits and Score are game values only and cannot be redeemed or transferred for money.</p>
      <h2>Fair play</h2><p>Do not cheat, exploit bugs, disrupt the service, or abuse other players. Access or features may be restricted when reasonably necessary to protect players, purchases, or the game.</p>
      <h2>Service changes</h2><p>Aircraft, missions, balance, cities, and other features may change as the game develops. Continuous, error-free, or uninterrupted availability is not guaranteed. The game and digital content are provided to the extent permitted by applicable law, without promises beyond those expressly stated here.</p>
      <h2>Third-party services</h2><p>Where purchases are enabled, web checkout uses Stripe and native app purchases use Apple App Store or Google Play billing. The provider’s terms and privacy practices also apply. Nothing here limits rights that cannot legally be limited.</p>
      <h2>Questions</h2><p>For support, contact ${support}.</p>`,
  },
  privacy: {
    title: 'Privacy Notice', updated,
    content: `<h2>Your profile and sign-in</h2><p>${operator} We store guest and registered profiles on our servers. A pilot ID and session identify your profile. With Apple or Google sign-in we may receive a provider ID, email, name or profile image URL. Where password accounts are supported we store a salted password hash.</p>
      <h2>Cookies and device storage</h2><p>A session cookie or app session connects you to your profile. Your device may also save pilot identifiers, preferences, Best Score and purchase recovery information. Clearing local storage or cookies can break guest access.</p>
      <h2>Gameplay and multiplayer</h2><p>We save balances, aircraft, cosmetics, city discoveries, mastery, tutorial and mission progress, rewards, achievements and game statistics. Live Session Score resets when the session ends. We also keep match and leaderboard records. Other players may see your pilot name, identifier, aircraft, flight position, scores and rank. Referrals link an invite code, the participating pilots and their reward status.</p>
      <h2>Purchases and security</h2><p>Where available, Stripe, Apple or Google handle payments. We store provider and purchase references, products, amounts and currencies, wallet transactions, refunds, recovery information and unlocks. Airport Chaos does not store your card number.</p>
      <p>For trial limits, we derive a security identifier from your network address using a secret keyed hash. We do not save the raw address for this check. The 24-hour network limit is separate from retained pilot trial history and older security records.</p>
      <h2>Game analytics and retention</h2><p>We collect first-party analytics linked to pilot and session identifiers to understand game use and reliability. These include times, platform, city, mode, play duration, missions, aircraft and cosmetic use, referrals, purchases and reward activity. We periodically remove raw analytics events and inactive analytics sessions older than 180 days. Aggregate counts and records used to prevent duplicate counting may remain longer.</p>
      <p>Saved profiles, ownership, financial and security records, support requests, sponsorship records and backups may be kept beyond 180 days. ${legalConfig.legalEntityName} does not sell personal information.</p>
      <h2>Notifications</h2><p>Where available, optional push notifications use an installation ID, device push token, platform, time zone, preferences and game activity to schedule reminders. Delivery may involve Firebase Cloud Messaging and Apple. We may record delivery attempts and opens. You can manage these alerts in Settings or your device’s notification controls.</p>
      <h2>Rewarded video ads</h2><p>Where offered, optional video ads use Google Mobile Ads and Google’s consent tools. The provider may process network and device information, identifiers and ad interactions. We use a pilot-linked attempt, platform, provider reference and result to verify the reward. An ad for mission continuation does not also grant Credits. Where required, review Video Ad Privacy Options in Settings → Help → More Support.</p>
      <h2>Sponsorships and advertising</h2><p>Direct sponsor placements can record display and interaction counts by date, campaign, placement, city and platform. We use event IDs to avoid duplicate counts. Sponsor links lead to other sites with their own privacy practices. If you report a concern or send an advertising inquiry, we use the details you submit to review and respond.</p>
      <h2>Advertising waitlist</h2><p>If you join the advertising waitlist, we store your email address, the package you selected (if any), and a record of your signup agreement and its time. We use this information only to contact you about advertising package availability. Access is limited to authorized operators. To request removal, contact ${support}.</p>
      <h2>Children and families</h2><p>Keep personal information out of public pilot names and reports. Parents or guardians can contact ${support} about a child’s information or to request removal.</p>
      ${removal}`,
  },
  refund: {
    title: 'Digital Purchase & Refund Policy', updated,
    content: `<h2>Sky Tokens and unlocks</h2><p>Where available, signed-in players can buy Sky Token packs through Stripe Checkout on the web or Apple App Store or Google Play billing in the app. Check the price and currency before payment. Sky Tokens can unlock eligible aircraft and cosmetics. When available, the five-minute Firehawk trial is limited to once per pilot, with a separate 24-hour network restriction.</p>
      <h2>Purchase recovery</h2><p>Sign in with the original account and keep your purchase support reference. Firehawk is no longer sold directly. Eligible historical direct purchases can be restored after verification. Use recovery codes only in the game’s restore flow.</p>
      <h2>Refunds and reversals</h2><p>A provider-confirmed refund or reversal may remove the corresponding Sky Tokens. If those Tokens have already been used, future purchased Tokens first settle the resulting account deficit before becoming spendable. Aircraft bought with Tokens are not automatically removed. A refund of a historical direct Firehawk purchase may revoke the unlock from that purchase.</p>
      <h2>Operator and support</h2><p>${operator}</p>
      <h2>Problems and refund requests</h2><p>For duplicate charges, an incorrect purchase, a missing entitlement, or a technical purchase problem, contact ${support} with the support reference. Refund requests are evaluated according to applicable law and the payment circumstances. This policy does not remove rights provided by law.</p>`,
  },
  support: {
    title: 'Support', updated,
    content: `<h2>Contact Airport Chaos support</h2><p>${operator} Email ${support} for help with your account, gameplay, privacy, purchases or advertising.</p>
      ${removal}
      <h2>Purchase help</h2><p>Include the purchase support reference when available. For historical Firehawk purchases, enter any recovery code only in the game’s restore flow.</p>
      <h2>Technical help</h2><p>Describe the city, device, browser or app, and the action that caused the problem. Leave private information out of any screenshots.</p>`,
  },
};

function escape(value: string): string {
  return value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
}

export function policyPage(pathname: string): string | undefined {
  const key = (Object.entries(legalConfig.policyRoutes).find(([, route]) => route === pathname)?.[0]) as PolicyKey | undefined;
  if (!key) return undefined;
  const page = sections[key];
  const nav = Object.entries(legalConfig.policyRoutes).map(([name, route]) => `<a${name === key ? ' aria-current="page"' : ''} href="${route}">${name === 'refund' ? 'Refund Policy' : name[0].toUpperCase() + name.slice(1)}</a>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(page.title)} · ${legalConfig.productName}</title><style>
    *{box-sizing:border-box}body{margin:0;background:radial-gradient(circle at 50% 0,#173e57,#07131f 55%);color:#dcecf4;font:16px/1.65 system-ui,sans-serif}main{width:min(760px,calc(100% - 28px));margin:32px auto;padding:clamp(22px,5vw,48px);background:#081a29ed;border:1px solid #57c7df66;border-radius:12px;box-shadow:0 20px 60px #0006}header{border-bottom:1px solid #ffffff20;padding-bottom:20px}h1{margin:.15em 0;color:#fff;font-size:clamp(30px,6vw,48px)}h2{margin:1.6em 0 .25em;color:#F9B00A;font-size:19px}p{margin:.35em 0;color:#c5d8e2}small{color:#8faebb}.brand{color:#ffd45d;font-weight:800;letter-spacing:.12em;text-transform:uppercase}nav,footer{display:flex;flex-wrap:wrap;gap:10px 18px}nav{margin-top:15px}a{color:#F9B00A}a:hover,a:focus-visible{color:#ffd05a}a[aria-current]{color:#F9B00A}footer{margin-top:36px;padding-top:20px;border-top:1px solid #ffffff20;justify-content:space-between}@media(max-width:480px){main{margin:14px auto;padding:20px}footer{display:grid}}
  </style></head><body><main><header><div class="brand">${legalConfig.productName}</div><h1>${escape(page.title)}</h1><small>Last updated ${escape(page.updated)}</small><nav>${nav}</nav></header>${page.content}<footer><span>© 2026 ${legalConfig.legalEntityName}. ${legalConfig.publicBrand} is a product/brand operated by ${legalConfig.legalEntityName}. All rights reserved.</span><a href="/">Return to Airport Chaos</a><a href="${legalConfig.policyRoutes.support}">Support</a></footer></main></body></html>`;
}
