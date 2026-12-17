import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { pushSettings, type PushDestination, type PushPreferences, type PushSetting } from '../../shared/push.mjs';
import type { apiFetch } from './transport';
import type { PilotMenuData } from './pilot-menu';

type Status = { permission:'granted'|'denied'|'prompt'; configured:boolean; token?:string; event?:string; foreground?:boolean };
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
  private readonly installation = localStorage.getItem('push.installation') || crypto.randomUUID();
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
    localStorage.setItem('push.installation',this.installation);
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
    try { this.pendingPrompt = localStorage.getItem('push.reward.'+pilot) === '1'; } catch { this.pendingPrompt = false; }
    this.sync();
  }

  collected(animationMs:number) {
    if (!this.pilot || this.reply?.prompted || this.reply?.ready === false) return;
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
    const response = await this.post('/api/native-push',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({pilot,installation:this.installation,zone:Intl.DateTimeFormat().resolvedOptions().timeZone,
        foreground:this.foreground && !document.hidden,action,...extra})});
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

  sync() {
    this.run(async()=>{
      if (!this.pilot && this.hub.safe()) await this.hub.reconnect();
      const pilot = this.pilot;
      if (!pilot) throw new Error('Profile unavailable');
      const register = Boolean(this.reply?.consent && this.reply.prefs.enabled && this.foreground && !document.hidden);
      const status = await this.bridge.status({register});
      this.status = status;
      if (status.foreground !== undefined) this.foreground = status.foreground;
      const granted = status.permission === 'granted';
      let reply = await this.request(pilot,'sync',{revoked:!granted,token:status.token,cities:this.hub.cities});
      if (!reply.ready || !status.configured) {
        if (this.pendingPrompt) this.clearOffer(pilot);
        return;
      }
      if (!register && reply.consent && reply.prefs.enabled && granted && this.foreground) {
        const registration = await this.bridge.status({register:true});
        if (registration.token) reply = await this.request(pilot,'sync',{token:registration.token,cities:this.hub.cities});
      }
      if (pilot !== this.pilot) return;
      await this.bridge.bind({binding:reply.binding});
      if (this.retry) window.clearTimeout(this.retry);
      this.retry = undefined;
      this.failures = 0;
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
      if (reply.prompted || status.permission === 'denied' || localStorage.getItem('push.offered')) {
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
      if (pilot !== this.pilot) return;
      const before = await this.bridge.status({register:false});
      if (before.permission === 'denied') { await this.bridge.settings(); return; }
      if (before.permission === 'prompt') await this.bridge.authorize();
      const after = await this.bridge.status({register:false});
      await this.request(pilot,after.permission === 'granted' ? 'enroll' : 'denied',{event});
      this.sync();
    });
  }

  settings(): PilotMenuData['notifications'] {
    const reply = this.reply, status = this.status;
    if (!reply || !status) return this.error ? {notice:'Notification settings could not be loaded.',rows:[]} : undefined;
    const granted = status.permission === 'granted';
    const available = reply.ready && status.configured;
    const pilot = this.pilot;
    return {
      notice:this.error ? 'Could not sync notifications. Try again.' :
        status.permission === 'denied' ? 'Notifications are disabled in device settings.' : !available ? 'Notifications are unavailable.' :
        !granted || !reply.consent ? 'Enable reminders, rewards, events and new content alerts on this device.' : '',
      openSettings:status.permission === 'denied' ? ()=>{ void this.bridge.settings().catch(()=>{}); } : undefined,
      rows:(Object.keys(pushSettings) as PushSetting[]).map(key=>({
        label:pushSettings[key], on:key === 'enabled' ? granted && reply.consent && reply.prefs.enabled : reply.prefs[key],
        disabled:(!available && !reply.consent) || (key !== 'enabled' && (!reply.prefs.enabled || !reply.consent || !granted)),
        change:(value:boolean)=>{
          if (key === 'enabled' && value && (!granted || !reply.consent)) { this.enable(pilot,crypto.randomUUID()); return; }
          this.run(async()=>{
            if (key === 'enabled' && !value) await this.bridge.bind({binding:''});
            await this.request(pilot,'change',{key,value});
            if (key === 'enabled') this.sync();
          });
        },
      })),
    };
  }
}
