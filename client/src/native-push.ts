import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { pushSettings, type PushDestination, type PushPreferences, type PushSetting } from '../../shared/push.mjs';
import type { apiFetch } from './transport';
import type { PilotMenuData } from './pilot-menu';

type Status = { permission:'granted'|'denied'|'prompt'; configured:boolean; bound?:boolean; token?:string; event?:string; foreground?:boolean };
type Reply = {
  ready:boolean; prefs:PushPreferences; consent:boolean; prompted:boolean; binding:string;
  destination?:PushDestination; unavailable?:boolean;
  boards?:Array<{category:string;weekId:string;localRank?:number;top:Array<{pilotId:string;pilotName:string;value:number}>}>;
};
type Bridge = {
  status(options:{register:boolean}):Promise<Status>;
  authorize():Promise<void>;
  bind(options:{binding:string}):Promise<void>;
  ack(options:{event:string}):Promise<void>;
  settings():Promise<void>;
  addListener(name:'changed',listener:()=>void):Promise<PluginListenerHandle>;
};
type Hub = {
  safe:()=>boolean;
  refresh:()=>void;
  prompt:(enable:()=>void,dismiss:()=>void)=>void;
  navigate:(destination:PushDestination,boards:PilotMenuData['leaderboards'])=>Promise<void>;
  reconnect:()=>Promise<void>;
  cities: string[];
  signIn:()=>void;
};
const native = registerPlugin<Bridge>('AirportPush');

export class NativePush {
  private pilot = '';
  private foreground = !document.hidden;
  private reply?: Reply;
  private status?: Status;
  private queue = Promise.resolve();
  private retry?: number;
  private failures = 0;
  private error = false;
  private pendingPrompt = false;
  private blockedUntil = 0;

  constructor(private hub:Hub, private post:typeof apiFetch, private bridge:Bridge = native) {
    void this.bridge.addListener('changed',()=>this.sync()).catch(()=>{});
    document.addEventListener('visibilitychange',()=>{ this.foreground = !document.hidden; this.sync(); });
    window.addEventListener('airport-chaos-native-app-state',event=>{
      const state = (event as CustomEvent).detail?.state ?? (event as Event & {state?:string}).state;
      if (state === 'background' || state === 'active') { this.foreground = state === 'active'; this.sync(); }
    });
    window.addEventListener('online',()=>this.sync());
    window.addEventListener('pageshow',()=>this.sync());
    document.addEventListener('close',()=>this.menu(),true);
  }

  account(pilot?:string) {
    if (!pilot || pilot === this.pilot) return;
    if (this.pilot) void this.bridge.bind({binding:''}).catch(()=>{});
    this.pilot = pilot;
    this.reply = undefined;
    this.status = undefined;
    try { this.pendingPrompt = localStorage.getItem('push.reward.'+pilot) === '1'; } catch { this.pendingPrompt = false; }
    this.sync();
  }

  collected(animationMs:number) {
    if (!this.pilot || this.reply?.prompted || this.reply?.ready === false ||
        this.status?.configured === false || this.status?.permission === 'denied') return;
    this.pendingPrompt = true;
    this.blockedUntil = Date.now()+animationMs;
    try { localStorage.setItem('push.reward.'+this.pilot,'1'); } catch { /* current session only */ }
    window.setTimeout(()=>this.menu(),animationMs+10);
  }

  menu() {
    if (this.hub.safe() && (this.pendingPrompt || this.status?.event || !this.pilot)) this.sync();
  }

  private run(task:()=>Promise<void>) {
    this.queue = this.queue.then(task).catch(()=>{
      this.error = true;
      this.hub.refresh();
      if (!this.retry && this.failures < 6) this.retry = window.setTimeout(()=>{
        this.retry = undefined;
        this.sync();
      },2000*2**this.failures++);
    });
  }

  private async request(pilot:string,action:string,extra:Record<string,unknown> = {}) {
    if (pilot !== this.pilot || !pilot) throw new Error('Session changed');
    const body: Record<string,unknown> = {pilot,action,...extra};
    if (action === 'sync' || action === 'enroll') {
      const installation = localStorage.getItem('push.installation') || crypto.randomUUID();
      localStorage.setItem('push.installation',installation);
      // Persist before sending so an interrupted registration can be revoked.
      if (extra.token) localStorage.setItem('push.registered','1');
      Object.assign(body,{installation,zone:Intl.DateTimeFormat().resolvedOptions().timeZone,
        foreground:this.foreground && !document.hidden,cities:this.hub.cities});
    }
    const response = await this.post('/api/native-push',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(body)});
    if (response.status === 401 && pilot === this.pilot) {
      this.pilot = '';
      this.reply = undefined;
      await this.bridge.bind({binding:''});
      await this.hub.reconnect();
    }
    if (!response.ok || pilot !== this.pilot) throw new Error('Push unavailable');
    const result = await response.json() as Reply;
    if (pilot !== this.pilot) throw new Error('Session changed');
    if (!result.unavailable) {
      this.reply = result;
      this.error = false;
      this.hub.refresh();
    }
    return result;
  }

  private async suspend(pilot:string,status:Status) {
    if (pilot !== this.pilot) return;
    this.status = status;
    this.reply = undefined;
    if (this.pendingPrompt) this.clearOffer(pilot);
    // A legacy installation UUID alone does not indicate an enrolled device.
    // Only an actual or interrupted binding requires one session-scoped removal.
    if (status.bound || localStorage.getItem('push.registered')) {
      localStorage.setItem('push.registered','1');
      await this.bridge.bind({binding:''});
      await this.request(pilot,'revoke');
      localStorage.removeItem('push.registered');
      this.reply = undefined;
    }
    localStorage.removeItem('push.installation');
    this.hub.refresh();
  }

  private async disable(pilot:string) {
    if (!pilot || pilot !== this.pilot) return;
    // Keep an offline opt-out ahead of any future token refresh or retry.
    localStorage.setItem('push.disable.'+pilot,'1');
    await this.bridge.bind({binding:''});
    await this.request(pilot,'change',{key:'enabled',value:false});
    localStorage.removeItem('push.registered');
    localStorage.removeItem('push.installation');
    localStorage.removeItem('push.disable.'+pilot);
  }

  sync(refresh = false) {
    this.run(async()=>{
      if (!this.pilot && this.hub.safe()) await this.hub.reconnect();
      const pilot = this.pilot;
      if (!pilot) throw new Error('Profile unavailable');
      if (localStorage.getItem('push.disable.'+pilot)) await this.disable(pilot);
      const status = await this.bridge.status({register:false});
      if (pilot !== this.pilot) return;
      if (!status.configured || status.permission === 'denied' ||
          (status.permission !== 'granted' && (status.bound || localStorage.getItem('push.registered')))) {
        return this.suspend(pilot,status);
      }
      this.status = status;
      if (status.foreground !== undefined) this.foreground = status.foreground;
      const granted = status.permission === 'granted';
      if (!granted && !refresh && !status.event && !this.pendingPrompt) return;
      // Read preferences without submitting device metadata. Cache off states
      // across lifecycle events until settings are explicitly refreshed.
      let reply = !refresh && this.reply ? this.reply : await this.request(pilot,'status');
      if (pilot !== this.pilot) return;
      if (reply.ready && reply.consent && reply.prefs.enabled && granted) {
        const registration = this.foreground && !document.hidden ? await this.bridge.status({register:true}) : status;
        if (!registration.configured || registration.permission !== 'granted') return this.suspend(pilot,registration);
        reply = await this.request(pilot,'sync',{token:registration.token});
      }
      if (pilot !== this.pilot) return;
      await this.bridge.bind({binding:reply.binding});
      if (reply.binding) localStorage.setItem('push.registered','1');
      else localStorage.removeItem('push.registered');
      if (this.retry) window.clearTimeout(this.retry);
      this.retry = undefined;
      this.failures = 0;
      if (!reply.ready || !reply.prefs.enabled) {
        if (this.pendingPrompt) this.clearOffer(pilot);
        return;
      }
      if (!this.foreground || !this.hub.safe() || Date.now()<this.blockedUntil) return;
      if (status.event) {
        const result = await this.request(pilot,'open',{event:status.event});
        if (!this.hub.safe() || pilot !== this.pilot) return;
        if (result.unavailable) { this.hub.signIn(); return; }
        if (!result.destination) return;
        const boards = (result.boards ?? []).map(b=>({category:b.category,weekId:b.weekId,localRank:b.localRank,
          entries:b.top.map(row=>({name:row.pilotName,value:row.value,you:row.pilotId===pilot}))}));
        await this.hub.navigate(result.destination,boards);
        await this.bridge.ack({event:status.event});
        this.status.event = undefined;
        if (result.destination === 'daily' || result.destination === 'leaderboard')
          await this.request(pilot,'view',{section:result.destination});
        return;
      }
      if (!this.pendingPrompt) return;
      if (reply.prompted || localStorage.getItem('push.offered')) {
        this.clearOffer(pilot);
        return;
      }
      const event = crypto.randomUUID();
      if (!this.hub.safe()) return;
      const offered = await this.request(pilot,'shown',{event});
      if (offered.unavailable || !this.hub.safe() || pilot !== this.pilot) return;
      this.clearOffer(pilot);
      localStorage.setItem('push.offered','1');
      this.hub.prompt(()=>this.enable(pilot,event),()=>this.run(async()=>{ await this.request(pilot,'dismissed',{event}); }));
    });
  }

  private clearOffer(pilot:string) {
    this.pendingPrompt = false;
    localStorage.removeItem('push.reward.'+pilot);
  }

  private enable(pilot:string,event:string) {
    this.run(async()=>{
      if (pilot !== this.pilot || !this.reply?.ready) return;
      const before = await this.bridge.status({register:false});
      if (!before.configured || pilot !== this.pilot) return;
      if (before.permission === 'denied') { await this.bridge.settings(); return; }
      if (before.permission === 'prompt') await this.bridge.authorize();
      const after = await this.bridge.status({register:false});
      if (!after.configured || after.permission !== 'granted') return this.suspend(pilot,after);
      await this.request(pilot,'enroll',{event});
      this.sync();
    });
  }

  settings(): PilotMenuData['notifications'] {
    const reply = this.reply, status = this.status;
    if (status?.configured === false || reply?.ready === false) return {notice:'Notifications are unavailable.',rows:[]};
    if (status?.permission === 'denied') return {notice:'Notifications are disabled in device settings.',rows:[],
      openSettings:()=>{ void this.bridge.settings().catch(()=>{}); }};
    if (!reply || !status) return this.error ? {notice:'Notification settings could not be loaded.',rows:[]} : undefined;
    const granted = status.permission === 'granted';
    const pilot = this.pilot;
    return {
      notice:this.error ? 'Could not sync notifications. Try again.' :
        !granted || !reply.consent ? 'Enable reminders, rewards, events and new content alerts on this device.' : '',
      rows:(Object.keys(pushSettings) as PushSetting[]).map(key=>({
        label:pushSettings[key], on:key === 'enabled' ? granted && reply.consent && reply.prefs.enabled : reply.prefs[key],
        disabled:key !== 'enabled' && (!reply.prefs.enabled || !reply.consent || !granted),
        change:(value:boolean)=>{
          if (key === 'enabled' && value && (!granted || !reply.consent)) { this.enable(pilot,crypto.randomUUID()); return; }
          this.run(async()=>{
            if (key === 'enabled' && !value) return this.disable(pilot);
            await this.request(pilot,'change',{key,value});
            if (key === 'enabled') this.sync();
          });
        },
      })),
    };
  }
}
