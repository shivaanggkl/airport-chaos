import { createPrivateKey } from 'node:crypto';
import { GoogleAuth } from 'google-auth-library';
import type { PushType } from '../../shared/push.mjs';
import { releaseEnvironment } from './release-config.js';

export type Delivery = {
  event: string; token: string; binding: string; type: PushType;
  title: string; body: string; expires: number; collapse: string;
};
export type ProviderResult = 'accepted' | 'invalid' | 'retry' | 'failed';
export type Provider = { prepare(): Promise<(message: Delivery) => Promise<ProviderResult>> };

// Keep delivery dormant for the web launch, even if legacy credentials are present.
const publicPushDeliveryEnabled = false;
export function fcmProvider(env: NodeJS.ProcessEnv = process.env): Provider | undefined {
  return publicPushDeliveryEnabled ? configuredFcmProvider(env) : undefined;
}

export function configuredFcmProvider(env: NodeJS.ProcessEnv): Provider | undefined {
  const project = env.AIRPORT_CHAOS_FCM_PROJECT;
  const secret = env.AIRPORT_CHAOS_FCM_CREDENTIALS;
  if (env.AIRPORT_CHAOS_PUSH_ENABLED !== 'true' || releaseEnvironment(env) !== 'production' ||
      !project || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project) || !secret) return;
  let credentials: { client_email: string; private_key: string };
  try {
    const parsed = JSON.parse(secret);
    if (parsed?.type !== 'service_account' || parsed.project_id !== project ||
        typeof parsed.client_email !== 'string' || !/^[a-z0-9-]+@[a-z0-9.-]+$/.test(parsed.client_email) ||
        !parsed.client_email.endsWith(`@${project}.iam.gserviceaccount.com`) ||
        typeof parsed.private_key !== 'string' || createPrivateKey(parsed.private_key).asymmetricKeyType !== 'rsa') return;
    credentials = { client_email: parsed.client_email, private_key: parsed.private_key };
  } catch {
    // Malformed optional credentials must not stop gameplay or appear in logs.
    return;
  }
  const auth = new GoogleAuth({ credentials,
    scopes: ['https://www.googleapis.com/auth/firebase.messaging'] });
  return {
    // Finish OAuth before the final database eligibility check.
    async prepare() {
      const access = await auth.getAccessToken();
      if (!access) throw new Error('FCM authentication unavailable');
      return async ({token, event, binding, type, title, body, expires, collapse}) => {
        const ttl = Math.floor((expires - Date.now()) / 1000);
        if (ttl < 1) return 'failed';
        const response = await fetch(`https://fcm.googleapis.com/v1/projects/${project}/messages:send`, {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000),
          headers: { Authorization: 'Bearer ' + access, 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: {
            token, data: { event, binding, type, title, body, expires: String(expires), collapse },
            android: { ttl: ttl + 's', collapse_key: collapse, priority: 'HIGH' },
            apns: { headers: { 'apns-push-type': 'alert', 'apns-priority': '10', 'apns-collapse-id': collapse,
              'apns-expiration': '0' }, payload: { aps: { alert: { title, body }, sound: 'default', 'thread-id': collapse } } },
          } }),
        });
        if (response.ok) return 'accepted';
        const result = await response.json().catch(() => ({})) as { error?: { details?: { errorCode?: string }[] } };
        if (result.error?.details?.some(detail => detail.errorCode === 'UNREGISTERED')) return 'invalid';
        return response.status === 429 || response.status >= 500 ? 'retry' : 'failed';
      };
    },
  };
}
