import { cityDisplayNames } from './city-display-names.mjs';

// Keep delivery, public inquiries and waitlist enrollment closed for the initial release.
export const publicSponsorshipEnabled = false;

// Planned offers only. No purchasing, reservation, or delivery entitlement.
export const advertisingPackages = Object.freeze([
  Object.freeze({id:'HUB_SPOTLIGHT', interest:'HUB', name:'Hub Spotlight', plannedUsd:199, durationDays:30}),
  Object.freeze({id:'DALLAS_NETWORK', interest:'DALLAS', name:`${cityDisplayNames.dallas} Network`, plannedUsd:499, durationDays:30}),
]);
export function advertisingPackage(id) { return advertisingPackages.find(item => item.id === id); }
export const advertisingWaitlistConsent = 'I agree to receive emails about the availability of my selected advertising package.';

export const advertisingEmailWaitlistConsent = 'By joining, you agree to receive email about the availability of Airport Chaos advertising packages.';
