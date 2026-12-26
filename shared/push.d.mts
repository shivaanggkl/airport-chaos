export const publicPushDeliveryEnabled: boolean;
export type PushType = 'N01' | 'N02' | 'N03' | 'N04' | 'N05' | 'N06' | 'N07' | 'N08';
export type PushSetting = Exclude<PushType, 'N07' | 'N08'> | 'updates' | 'enabled';
export type PushPreferences = Record<PushSetting, boolean>;
export type ContentScreen = 'aircraft' | 'missions' | 'cosmetics' | 'home';
export type PushDestination = ContentScreen | 'rewards' | 'daily' | 'weekly' | 'leaderboard' | 'referral' | 'cities';
export const pushSettings: Readonly<Record<PushSetting, string>>;
export const contentScreens: readonly ContentScreen[];
