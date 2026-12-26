# Google and Apple web sign-in setup

The server owns the full authorization-code exchange. Provider secrets and tokens must never be added to the client or to a `VITE_` variable. Copy the required values from `.env.example` into the server's deployment environment.

## Google

Use one Web application client per environment with only `openid email profile`. Never edit the original shared project. Use a separate development project for localhost.

| Project | JavaScript origin | Exact redirect URI |
| --- | --- | --- |
| airport-chaos-staging | https://airport-chaos-staging.onrender.com | https://airport-chaos-staging.onrender.com/api/auth/oauth/google/callback |
| airport-chaos-production | https://fly.vadensoftware.com | https://fly.vadensoftware.com/api/auth/oauth/google/callback |

1. Leave both projects in Testing until separately approved. Basic identity scopes alone [do not restrict access to listed testers](https://support.google.com/cloud/answer/15549945). Before public sign-in confirm the support address, domain ownership and public homepage with privacy and terms links. Use the dedicated production project only after staging passes and production is authorized.
2. Capture a controlled returning pilot baseline. Preserve a protected rollback copy of this service’s original web ID and secret. During the [protected handoff](deployment-runbook.md), stop new traffic and require no unexpired, unconsumed OAuth flows (allow up to ten minutes). Verify the encrypted backup, isolated migration and account and wallet comparisons before switching.
3. On protected standby, use **Save only**. Set `AIRPORT_CHAOS_GOOGLE_IOS_CLIENT_ID` to the target project's iOS client for com.vadensoftware.airportchaos. Set `AIRPORT_CHAOS_GOOGLE_CLIENT_ID` and `AIRPORT_CHAOS_GOOGLE_CLIENT_SECRET` to that same project's web pair with the exact redirect above. Keep `AIRPORT_CHAOS_GOOGLE_NATIVE_SERVER_CLIENT_ID` pinned to the original environment-specific audience for Android only. Never reuse the original iOS client. Check startup pins and reject swapped projects. Leave Apple and Firebase untouched.

   Provide `AIRPORT_CHAOS_GOOGLE_IOS_STAGING_CLIENT_ID` and `AIRPORT_CHAOS_GOOGLE_IOS_PRODUCTION_CLIENT_ID` privately at commercial build time. The internal and sandbox channels require only staging. Plain Xcode builds require the corresponding reversed ID in `AIRPORT_CHAOS_GOOGLE_IOS_REVERSED_CLIENT_ID`. Verify the signed schemes before uploading. The verified StoreKit sandbox route selects staging. Older clients without the new scheme cannot start Google login or Google deletion reauthentication after migration. Update them before testing. Do not reset pilot sessions or merge accounts.
4. Deploy once under the guard. Check health, receipt, storage and existing links before reopening. Test login, sign-out and return using the same Google account. Compare the pilot, balances, purchases and progress. Only the verified provider and subject identify an account. A new subject can register a guest. Never link by email or transfer another guest’s data. Check the [separate grant review](database-recovery.md) for deletion.
5. On failure keep maintenance on. Restore matching configuration only with the corresponding authorized revision and verified receipt. Never substitute an older iOS client for a new one or roll back player data for an OAuth error.

## Apple

1. In Apple Developer, enable **Sign in with Apple** for the primary App ID and configure a **Services ID** for the web game.
2. Associate and verify the deployed domain, then register the exact return URL `https://fly.vadensoftware.com/api/auth/oauth/apple/callback`.
3. Create a Sign in with Apple private key and record its Key ID and the developer Team ID.
4. Set `AIRPORT_CHAOS_APPLE_CLIENT_ID` to the Services ID, plus `AIRPORT_CHAOS_APPLE_TEAM_ID`, `AIRPORT_CHAOS_APPLE_KEY_ID`, `AIRPORT_CHAOS_APPLE_PRIVATE_KEY`, and `AIRPORT_CHAOS_APPLE_REDIRECT_URI` on the server.

Apple requires an HTTPS return URL on a registered domain and does not accept localhost as a web return URL. Use a registered HTTPS development domain/tunnel for an end-to-end Apple test. The private key can be supplied as multiline PEM or with literal `\n` line breaks.

After configuration, test a new guest login and verify that explicit linking from a signed-in account is blocked for both providers. Also repeat Apple login after the first authorization because Apple may omit name/email on later responses.

Official references: [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect), [Apple web configuration](https://developer.apple.com/documentation/signinwithapple/configuring-your-environment-for-sign-in-with-apple), and [Apple token validation](https://developer.apple.com/documentation/signinwithapplerestapi/generate-and-validate-tokens).
