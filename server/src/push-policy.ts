import type { PushType, PushDestination, PushSetting } from '../../shared/push.mjs';

export const hour = 3_600_000;
export const day = 24 * hour;
export const priority: PushType[] = ['N04','N05','N07','N08','N03','N06','N02','N01'];
export const transactional = (type: PushType) => type === 'N04' || type === 'N05';
export const setting = (type: PushType): PushSetting => type === 'N07' || type === 'N08' ? 'updates' : type;
export const screens: Record<PushType, PushDestination> = {
  N01: 'rewards', N02: 'daily', N03: 'weekly', N04: 'leaderboard',
  N05: 'referral', N06: 'home', N07: 'cities', N08: 'home',
};

export function copy(type: PushType, credits = 0, city = '', approved = ''): [string,string] {
  switch (type) {
    case 'N01': return ['🎁 Free Credits Ready!', `Your ${credits} FREE Credits are ready to collect!`];
    case 'N02': return ['🎯 New Daily Challenges!', 'Complete today’s Flight Plan and earn Credits!'];
    case 'N03': return ['🏆 New Weekly Event!', 'Take flight, climb the leaderboard and earn rewards!'];
    case 'N04': return ['🥇 You Earned a Reward!', `You earned ${credits} Credits from the weekly leaderboard!`];
    case 'N05': return ['🤝 Referral Reward Earned!', `Your friend joined! You earned ${credits} Credits!`];
    case 'N06': return ['✈️ Ready for Takeoff?', 'Your aircraft is waiting. Let’s get back in the sky!'];
    case 'N07': return [`🌎 ${city} Is Here!`, 'Explore a brand-new city and discover new adventures!'];
    case 'N08': return ['🚀 New Adventures Await!', approved];
  }
}

// Recompute the offset at the target wall time so a DST change overnight is respected.
const formats = new Map<string, Intl.DateTimeFormat>();
export function clock(zone: string, now: number) {
  let format = formats.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short', timeStyle: 'medium', hourCycle: 'h23' });
    if (formats.size >= 128) formats.clear();
    formats.set(zone, format);
  }
  const wall = (t: number) => Date.parse(format.format(t).replace(' ', 'T') + 'Z');
  const local = wall(now);
  const midnight = Math.floor(local / day) * day;
  const at = (h: number) => {
    const target = midnight + h * hour;
    let t = target;
    for (let i = 0; i < 3; i++) t += target - wall(t);
    return t;
  };
  return { date: new Date(local).toISOString().slice(0,10), at,
    quietUntil: local < midnight + 9 * hour ? at(9) : local >= midnight + 21 * hour ? at(33) : now };
}
