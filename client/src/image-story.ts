import { ShotEffects, shotTransform, type ShotDirection } from './image-story-cinematic';
export type ImageStoryScene = Readonly<{src:string;durationSeconds:number;narration:string;direction?: ShotDirection}>;
export const IMAGE_STORY_FADE_MS=250;
const BLACK_HOLD_FADE_MS=450;
function sceneDurationMs(scene: ImageStoryScene): number {
  const hold=scene.direction?.blackHoldSeconds??0;
  return scene.durationSeconds*1000+(hold>0?BLACK_HOLD_FADE_MS+hold*1000:0);
}
export function imageStorySceneAt(scenes:readonly ImageStoryScene[],elapsedMs:number):number {
  let end=0;
  for(let index=0;index<scenes.length;index++){end+=sceneDurationMs(scenes[index]!);if(elapsedMs<end)return index;}
  return -1;
}
type Slot={image:HTMLImageElement;index:number;ready:boolean};

/** Two decoded images with fades and zoom driven by the supplied story clock. */
export class ImageStorySequence {
  readonly durationMs:number;
  private readonly element=document.createElement('div');
  private readonly frame=document.createElement('div');
  private readonly caption=document.createElement('p');
  private readonly effects?: ShotEffects;
  private readonly slots:Slot[]=[];
  private readonly pending=new Set<()=>void>();
  private readonly starts:number[]=[];
  private current=-1;
  private currentSlot=-1;
  private disposed=false;
  private leaving=false;
  failed=false;
  constructor(parent:HTMLElement,private readonly scenes:readonly ImageStoryScene[]){
    let duration=0;for(const scene of scenes){this.starts.push(duration);duration+=sceneDurationMs(scene);}this.durationMs=duration;
    this.element.className='image-story-sequence';this.element.hidden=true;
    this.frame.className='image-story-frame';this.caption.className='image-story-caption';
    this.caption.setAttribute('aria-live','polite');this.caption.setAttribute('aria-atomic','true');
    for(let i=0;i<2;i++){
      const image=new Image();image.className='image-story-image';image.alt='';image.decoding='async';
      this.slots.push({image,index:-1,ready:false});this.frame.append(image);
    }
    if (scenes.some(scene => scene.direction)) {
      this.element.classList.add('is-directed');
      this.effects = new ShotEffects();
      this.frame.append(this.effects.canvas);
    }
    this.frame.append(this.caption);this.element.append(this.frame);parent.append(this.element);
  }
  private load(slot:Slot,index:number):Promise<boolean>{
    if(this.disposed||!this.scenes[index])return Promise.resolve(false);
    slot.image.classList.remove('is-current','is-active');slot.index=index;slot.ready=false;
    slot.image.classList.toggle('is-contained', this.scenes[index]!.direction?.fit === 'contain');
    return new Promise(resolve=>{
      let finished=false;
      const finish=(ready:boolean)=>{
        if(finished)return;finished=true;clearTimeout(timeout);this.pending.delete(cancel);
        if(!this.disposed&&slot.index===index){slot.ready=ready;if(!ready)this.failed=true;}
        resolve(ready&&!this.disposed);
      };
      const cancel=()=>finish(false),timeout=setTimeout(cancel,6000);this.pending.add(cancel);
      slot.image.src=this.scenes[index]!.src;
      slot.image.decode().then(()=>finish(slot.image.naturalWidth>0),()=>finish(false));
    });
  }
  async prepare():Promise<boolean>{
    if(!this.scenes.length)return false;
    const results=await Promise.all(this.slots.slice(0,Math.min(2,this.scenes.length)).map((slot,index)=>this.load(slot,index)));
    return !this.disposed&&!this.failed&&results.every(Boolean);
  }
  update(elapsedMs:number):boolean {
    if(this.disposed||this.failed||this.leaving)return false;
    const index=imageStorySceneAt(this.scenes,elapsedMs);if(index<0)return false;
    this.element.hidden=false;
    if(index!==this.current){
      const slotIndex=this.slots.findIndex(slot=>slot.index===index&&slot.ready);
      if(slotIndex<0){this.failed=true;return false;}
      const previous=this.currentSlot;
      this.current=index;this.currentSlot=slotIndex;
      const scene = this.scenes[index]!;
      if (!scene.direction) {
        this.caption.textContent = scene.narration;
        this.caption.hidden = !scene.narration;
      }
      this.effects?.reset();
      this.effects?.canvas.classList.toggle('is-contained', scene.direction?.fit === 'contain');
      this.element.classList.toggle('is-hard-cut', scene.direction?.cut === 'hard');
      this.element.classList.toggle('is-dissolve', scene.direction?.cut === 'dissolve');
      const image=this.slots[slotIndex]!.image;
      image.style.zIndex='1';image.classList.add('is-active','is-current');
      if (previous >= 0) {
        const outgoing = this.slots[previous]!.image;
        outgoing.style.zIndex = '0';
        if (scene.direction?.fit === 'contain' && scene.direction.cut === 'hard')
          outgoing.classList.remove('is-current', 'is-active');
      }
    }
    const start=this.starts[index]!;
    const scene = this.scenes[index]!;
    const direction = scene.direction;
    if (direction && this.effects) {
      const shotElapsed = elapsedMs - start;
      const seconds = Math.min(scene.durationSeconds, shotElapsed / 1000);
      const frame = shotTransform(direction, seconds / scene.durationSeconds);
      this.slots[this.currentSlot]!.image.style.transform = frame;
      this.effects.canvas.style.transform = frame;
      const holdFade = direction.blackHoldSeconds ? Math.min(1, Math.max(0, (shotElapsed - scene.durationSeconds * 1000) / BLACK_HOLD_FADE_MS)) : 0;
      if (direction.cut === 'dissolve') {
        const opacity = index === 0 ? '1' : String(Math.min(1, shotElapsed / IMAGE_STORY_FADE_MS));
        this.slots[this.currentSlot]!.image.style.setProperty('--story-opacity', opacity);
        this.effects.canvas.style.opacity = opacity;
      } else {
        this.effects.canvas.style.opacity = '';
      }
      const exitFade = direction.fadeToBlack !== false && index === this.scenes.length - 1
        ? Math.max(0, (elapsedMs - this.durationMs + 350) / 350) : 0;
      this.frame.style.setProperty('--story-blackout', String(Math.max(holdFade, exitFade)));
      this.element.classList.toggle('is-black-hold', holdFade === 1);
      if (holdFade < 1) this.effects.draw(direction.details ?? [], seconds, direction.trails);
      const range = direction.subtitle;
      const subtitle = !range || seconds >= range[0] && seconds < range[1] ? scene.narration : '';
      if (this.caption.textContent !== subtitle) this.caption.textContent = subtitle;
      this.caption.hidden = !subtitle || holdFade > 0;
    } else {
      const inset = Math.max(0, elapsedMs - start);
      const image = this.slots[this.currentSlot]!.image;
      image.style.setProperty('--story-zoom', String(.975 + .025 * Math.min(1, inset / (this.scenes[index]!.durationSeconds * 1000))));
      image.style.setProperty('--story-opacity', String(index === 0 ? 1 : Math.min(1, inset / IMAGE_STORY_FADE_MS)));
    }
    // Reuse the outgoing layer only after its crossfade has completely finished.
    if(elapsedMs-start>=IMAGE_STORY_FADE_MS&&index+1<this.scenes.length&&!this.slots.some(slot=>slot.index===index+1))
      void this.load(this.slots[1-this.currentSlot]!,index+1);
    return true;
  }
  fadeOut(elapsedMs = 0, durationMs = IMAGE_STORY_FADE_MS):void {
    if(this.disposed)return;
    if (!this.leaving) {
      this.leaving=true;this.caption.hidden=true;this.element.classList.add('is-leaving');
    }
    const progress = Math.min(1, Math.max(0, elapsedMs / durationMs));
    this.element.style.setProperty('--story-exit-opacity', String(1 - progress * progress * (3 - 2 * progress)));
  }
  dispose():void {
    if(this.disposed)return;this.disposed=true;
    for(const cancel of [...this.pending])cancel();
    for(const slot of this.slots){slot.image.removeAttribute('src');slot.image.remove();}
    this.element.remove();
  }
}
