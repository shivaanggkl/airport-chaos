import { legalConfig } from '../../shared/legal-config.mjs';

type PolicyKey = keyof typeof legalConfig.policyRoutes;

const support = `<a href="mailto:${legalConfig.supportEmail}">${legalConfig.supportEmail}</a>`;
const updated = 'December 20, 2026';
const operator = `${legalConfig.productName} is operated by ${legalConfig.legalEntityName}, which also operates the ${legalConfig.publicBrand} brand. Its registered business name (DBA) is Vaden Consultancy.`;
const audience = 'Airport Chaos is a flight and action game intended for teens aged 13 and older and adults in the United States. If you are under 13, please stop here and ask a parent or guardian for help. If you are a minor, review the Terms of Use with a parent or guardian. Play only where allowed and with any required permission.';
const family = `<h2 id="families">Children and families</h2><p>${audience}</p>
      <p>Parents and guardians can contact ${support} to report a child’s account, ask what we hold, stop further use or request removal. Start with the concern and a way to reach you. Please do not send a child’s full name, birth date, school, photos, documents or sign-in details. We verify authority before sharing information or deleting a profile.</p>`;
const removal = `<h2 id="account-deletion">Delete your account and data</h2>
      <p>On the web or in the app, open <strong>Settings → Account → Request Account Deletion</strong>. Check the pilot name and choose <strong>Send Request</strong>. Use the same Apple or Google account when prompted. For a password account, sign in within five minutes of submitting. Guests need the original active session. Normally your account stays active while the request is reviewed. We may restrict access for safety.</p>
      <p>If you cannot access the game, <a href="mailto:${legalConfig.supportEmail}?subject=Airport%20Chaos%20account%20deletion">email ${legalConfig.supportEmail}</a> to request account deletion, removal of specific data or an update. We need to verify ownership. A public pilot ID alone is insufficient. Never send a password, recovery code or payment details.</p>
      <p>Deletion ends your sessions and removes your sign-in links, public profile, saved progress, notification settings and linked analytics. You lose access to this pilot and its unlocks. Deletion does not request a refund. We keep limited records under internal IDs for purchases, entitlement disputes, balances, refunds and fraud prevention. Backups may contain earlier data until they expire. Separately submitted messages and waitlist addresses can be removed on request after verification.</p>
      <p>Signing out or uninstalling does not delete server data. After deletion, clear this site’s data or remove the app to clear local preferences. Review your connections in <a href="https://support.apple.com/102571">Sign in with Apple</a> or <a href="https://myaccount.google.com/connections">Google Account connections</a>. Only remove a connection you recognize as Airport Chaos alone. If an older Google connection looks shared or unfamiliar, contact support first. Removing a connection does not delete your Apple or Google account.</p>`;
const deletionResult = {
  revoked: 'Deletion request received. Your provider disconnected this web sign-in. Older connections may remain. Your pilot stays active during review.',
  pending: 'Deletion request received. We could not confirm disconnection. See the Apple and Google instructions below.',
  mismatch: 'We could not verify this request. Return to Settings and use the same account you signed in with.',
};
const sections: Record<PolicyKey, { title: string; updated: string; content: string }> = {
  terms: {
    title: 'Terms of Use', updated,
    content: `<h2>Using Airport Chaos</h2><p>${operator} ${audience} The initial web release is free to play. New real-money purchases are disabled for this release. You must be legally able to make online purchases where you live, or have permission from a parent or guardian.</p>
      <h2>Your pilot</h2><p>You can play as a guest or sign in where available. Losing the guest session on your device can prevent recovery of your progress and unlocks. Signing into an existing account can switch you to a different pilot. Use a nickname, never a real name or contact details. Other players may see it. Keep your sign-in and recovery details private.</p>
      <h2>Digital content</h2><p>Sky Tokens are optional digital game currency for eligible Airport Chaos content. They are not cryptocurrency, have no cash redemption value, cannot be transferred between players, and do not expire while the account remains valid, subject to applicable law. A permanent Firehawk unlock belongs to the associated player profile. Eligible historical direct purchases remain restorable after verification. Credits and Score are game values only and cannot be redeemed or transferred for money. Competitive Sky Duel can put in-game Credits at stake. Check the entry cost before joining.</p>
      <h2>Fair play</h2><p>Do not cheat, exploit bugs, disrupt the service, or abuse other players. Access or features may be restricted when reasonably necessary to protect players, purchases, or the game.</p>
      <h2>Advertising</h2><p>Ads and sponsorships are off. The advertising waitlist is closed. An earlier signup does not reserve space or take payment.</p>
      <h2>Service changes</h2><p>Aircraft, missions, balance, cities, and other features may change as the game develops. Continuous, error-free, or uninterrupted availability is not guaranteed. The game and digital content are provided to the extent permitted by applicable law, without promises beyond those expressly stated here.</p>
      <h2>Third-party services</h2><p>Where purchases are enabled, web checkout uses Stripe and native app purchases use Apple App Store or Google Play billing. The provider’s terms and privacy practices also apply. Nothing here limits rights that cannot legally be limited.</p>
      <h2>Questions</h2><p>For support, contact ${support}.</p>`,
  },
  privacy: {
    title: 'Privacy Notice', updated,
    content: `<h2>Who runs this game?</h2><p>${operator} Contact ${support} about privacy. <a href="#families">Family help</a> · <a href="#account-deletion">Delete your data</a></p>
      <h2>Guest play and sign-in</h2><p>Opening the game can create a guest pilot ID, a server profile and a session cookie before you start a flight. Registration is optional. These information pages work without a game account. If you sign in, we link the account to a pilot. Apple or Google may share an account ID, email, name or profile image URL. Where password accounts are supported we keep a salted password hash.</p>
      <p>Guest sessions last up to 365 days and signed-in sessions up to 30 days per issue. Your browser or app may save pilot details, settings, training progress, scores, invitation codes and purchase recovery information. Clearing site data can prevent guest recovery. Session expiry does not delete a profile.</p>
      <h2>What other players see</h2><p>Use a nickname. Keep your real name, contact details and location private. Others can see your nickname, aircraft, appearance, position in the game, scores and rank. Players can send preset challenges and rematch requests. Sharing a referral link shares an invite code. We link the pilots and record qualification and rewards. We do not need your address book.</p>
      <h2>Saved play and purchases</h2><p>We keep profiles to restore progress, including aircraft, cosmetics, city discoveries, missions, checkpoints, challenges, achievements, matches and leaderboards. We record balances, rewards, wallet entries, purchase and refund references, amounts, currencies, unlocks and recovery details to settle transactions, prevent duplicates and handle disputes. Earlier purchases may include the buyer’s email. We do not store your card number.</p>
      <h2>Service providers and safety</h2><p>Render hosts the game. We use Amazon Web Services for protected backups and monitoring where configured. Health checks monitor service availability. Servers process connection details including network addresses, request times and errors to connect players, limit abuse and fix failures. Referral and trial checks may use a protected identifier derived from your network address. The 24-hour trial restriction is not a deletion deadline.</p>
      <p>Google and Apple handle optional sign-in. Where purchases are available, Stripe handles web payments and Apple or Google handles app purchases, including verification and refunds. Our email provider processes messages you send to support. These services may process identifiers and connection information under their own policies.</p>
      <h2>Tracking and communication</h2><p>Optional game analytics are paused. We still use game and payment records for totals, and count errors, connections and delays. We do not sell player data, track you across other sites for advertising or let advertising trackers follow you here. The game works the same with or without a browser Do Not Track signal.</p>
      <p>Paid ads, sponsor placements, marketing signups and public push delivery are disabled. In-game placeholder signs can still appear. Public sponsor measurement is off. Past records may include campaign counts, waitlist email and package choice, consent and signup time. Optional app tests can involve Google Mobile Ads and consent tools, or Firebase and Apple for notifications. These can use device and network identifiers, ad results, notification tokens, preferences and delivery records. They are separate from web play.</p>
      <h2>How long we keep records</h2><p>Guest and registered profiles have no automatic expiry. Older records may contain first-party analytics linked to pilot and session identifiers. We periodically remove raw analytics events and inactive analytics sessions older than 180 days. Totals and duplicate checks can remain longer.</p>
      <p>Support messages, previous marketing records, security logs, fraud checks, payment evidence and deletion records have separate lifetimes and can last longer than 180 days. There is no single expiry date. We use these records to answer requests, protect accounts, resolve payments and keep deleted profiles from coming back. Scheduled archives keep seven daily, four weekly and three monthly backups where enabled. Protected release copies and older backup versions can remain longer.</p>
      <h2>Your choices and changes</h2><p>Contact ${support} to ask for access, a correction, deletion or review of a decision. We verify the request before acting. Signed-in players can replace a public nickname in <strong>Pilot Profile → Edit Name → Save</strong>. You can also ask us to remove it, including if you are under 18. Earlier copies may remain in backups or with people who saved them.</p>
      <p>We post material changes on this page with a new date and provide any additional notice or choice required by law.</p>
      ${family}
      ${removal}`,
  },
  refund: {
    title: 'Digital Purchase & Refund Policy', updated,
    content: `<h2>Sky Tokens and unlocks</h2><p>New real-money checkout is off for the initial web release. Where available, signed-in players can buy Sky Token packs through Stripe Checkout on the web or Apple App Store or Google Play billing in the app. Check the price and currency before payment. Sky Tokens can unlock eligible aircraft and cosmetics. When available, the five-minute Firehawk trial is limited to once per pilot, with a separate 24-hour network restriction.</p>
      <h2>Purchase recovery</h2><p>Sign in with the original account and keep your purchase support reference. Firehawk is no longer sold directly. Eligible historical direct purchases can be restored after verification. Use recovery codes only in the game’s restore flow.</p>
      <h2>Refunds and reversals</h2><p>A provider-confirmed refund or reversal may remove the corresponding Sky Tokens. If those Tokens have already been used, future purchased Tokens first settle the resulting account deficit before becoming spendable. Aircraft bought with Tokens are not automatically removed. A refund of a historical direct Firehawk purchase may revoke the unlock from that purchase.</p>
      <h2>Operator and support</h2><p>${operator}</p>
      <h2>Problems and refund requests</h2><p>For duplicate charges, an incorrect purchase, a missing entitlement, or a technical purchase problem, contact ${support} with the support reference. Refund requests are evaluated according to applicable law and the payment circumstances. This policy does not remove rights provided by law.</p>`,
  },
  support: {
    title: 'Support', updated,
    content: `<h2>Contact Airport Chaos support</h2><p>${operator} Email ${support} for help with your account, gameplay, privacy or earlier purchases. <a href="#account-deletion">Delete your account</a> · <a href="#families">Family help</a></p>
      ${family}
      ${removal}
      <h2>Purchase help</h2><p>Include the purchase support reference when available. For historical Firehawk purchases, enter any recovery code only in the game’s restore flow.</p>
      <h2>Technical help</h2><p>Describe the city, device, browser or app, and the action that caused the problem. Leave private information out of any screenshots.</p>`,
  },
};

function escape(value: string): string {
  return value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
}

export function policyPage(pathname: string, result?: keyof typeof deletionResult): string | undefined {
  const key = (Object.entries(legalConfig.policyRoutes).find(([, route]) => route === pathname)?.[0]) as PolicyKey | undefined;
  if (!key) return undefined;
  const page = sections[key];
  const nav = Object.entries(legalConfig.policyRoutes).map(([name, route]) => `<a${name === key ? ' aria-current="page"' : ''} href="${route}">${name === 'refund' ? 'Refund Policy' : name[0].toUpperCase() + name.slice(1)}</a>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(page.title)} · ${legalConfig.productName}</title><style>
    *{box-sizing:border-box}body{margin:0;background:radial-gradient(circle at 50% 0,#173e57,#07131f 55%);color:#dcecf4;font:16px/1.65 system-ui,sans-serif}main{width:min(760px,calc(100% - 28px));margin:32px auto;padding:clamp(22px,5vw,48px);background:#081a29ed;border:1px solid #57c7df66;border-radius:12px;box-shadow:0 20px 60px #0006}header{border-bottom:1px solid #ffffff20;padding-bottom:20px}h1{margin:.15em 0;color:#fff;font-size:clamp(30px,6vw,48px)}h2{margin:1.6em 0 .25em;color:#F9B00A;font-size:19px}p{margin:.35em 0;color:#c5d8e2}small{color:#8faebb}.brand{color:#ffd45d;font-weight:800;letter-spacing:.12em;text-transform:uppercase}nav,footer{display:flex;flex-wrap:wrap;gap:10px 18px}nav{margin-top:15px}a{color:#F9B00A}a:hover,a:focus-visible{color:#ffd05a}a[aria-current]{color:#F9B00A}footer{margin-top:36px;padding-top:20px;border-top:1px solid #ffffff20;justify-content:space-between}@media(max-width:480px){main{margin:14px auto;padding:20px}footer{display:grid}}
  </style></head><body><main><header><div class="brand">${legalConfig.productName}</div><h1>${escape(page.title)}</h1><small>Last updated ${escape(page.updated)}</small><nav>${nav}</nav></header>${key === 'support' && result ? `<p role="status"><strong>${deletionResult[result]}</strong></p>` : ''}${page.content}<footer><span>© 2026 ${legalConfig.legalEntityName}. ${legalConfig.publicBrand} is a brand operated by ${legalConfig.legalEntityName}. All rights reserved.</span><a href="/">Return to Airport Chaos</a><a href="${legalConfig.policyRoutes.support}">Support</a></footer></main></body></html>`;
}
