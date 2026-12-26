import type { legacyProfile } from './profile-sync';
import { Capacitor } from '@capacitor/core';
import { apiOrigin, testingBackend, reviewSandbox } from './transport';

// Capacitor keeps the same WebView origin when a production app is replaced by
// a staging build. Keep the authoritative profile cache separate by backend.
export let PLAYER_STORAGE_KEY = Capacitor.isNativePlatform() && testingBackend
  ? `airport-chaos-player-v1:${new URL(apiOrigin).host}`
  : 'airport-chaos-player-v1';

// Select before loading the game. Never migrate review data from a previous
// production or development installation, even if the same bundle ID is used.
export function prepareStoreCache(): void {
  if (reviewSandbox) PLAYER_STORAGE_KEY = 'airport-chaos-player-v1:app-review';
}

// Only a pending server response can arm the in-flight fallback. Never
// reconstruct a migration from defaults or a different pilot's session.
export let pendingImport: { pilotId: string; legacy: NonNullable<ReturnType<typeof legacyProfile>> } | undefined;
export function setPendingImport(value: typeof pendingImport): void {
  pendingImport = value;
}
