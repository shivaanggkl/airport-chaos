import { preferredAudioFormats, type AudioAsset } from './audio-registry';

const POSITION_KEY = 'airport-chaos-hub-playlist-position-v1';

/** The encoded playlist contains its silent intervals. The browser streams one source. */
export class HubMusicStream {
  private readonly media = document.createElement('audio');
  private readonly source: MediaElementAudioSourceNode;
  private readonly gain: GainNode;
  private readonly urls: readonly string[];
  private file = 0;
  private position = 0;
  private active = false;
  private muted = false;
  private seekPending = true;
  private playRequest?: Promise<void>;

  constructor(private readonly context: AudioContext, output: AudioNode, private readonly asset: AudioAsset, private readonly volume: number) {
    this.source = context.createMediaElementSource(this.media);
    this.gain = context.createGain();
    this.gain.gain.value = volume;
    this.source.connect(this.gain);
    this.gain.connect(output);
    this.urls = preferredAudioFormats(this.media).flatMap(codec => asset.files[codec]?.url ?? []);
    this.media.preload = 'none';
    this.media.loop = true;
    try {
      const saved = Number(window.sessionStorage.getItem(POSITION_KEY));
      if (Number.isFinite(saved) && saved >= 0 && saved < asset.seconds) this.position = saved;
    } catch { /* playback also works without storage */ }
    this.media.addEventListener('loadedmetadata', this.restorePosition);
    this.media.addEventListener('error', this.tryNextFormat);
    this.media.src = this.urls[0]!;
  }

  setMuted(muted: boolean): void {
    if (this.muted === muted) return;
    this.muted = muted;
    const now = this.context.currentTime;
    this.gain.gain.cancelScheduledValues(now);
    this.gain.gain.setTargetAtTime(muted ? 0 : this.volume, now, muted ? .02 : .12);
  }

  play(): void {
    this.active = true;
    if (this.file >= this.urls.length || this.playRequest || !this.media.paused) return;
    const request = this.media.play();
    this.playRequest = request;
    void request.catch(() => {
      // Autoplay can be rejected before a gesture. A media error tries the other codec.
    }).finally(() => {
      if (this.playRequest === request) this.playRequest = undefined;
    });
  }

  pause(): void {
    this.active = false;
    this.playRequest = undefined;
    this.rememberPosition();
    this.media.pause();
    try { window.sessionStorage.setItem(POSITION_KEY, String(this.position)); }
    catch { /* the in-page position is still available */ }
  }

  dispose(): void {
    this.pause();
    this.media.removeEventListener('loadedmetadata', this.restorePosition);
    this.media.removeEventListener('error', this.tryNextFormat);
    this.source.disconnect();
    this.gain.disconnect();
    this.media.removeAttribute('src');
    this.media.load();
  }

  private rememberPosition(): void {
    if (!this.seekPending && Number.isFinite(this.media.currentTime))
      this.position = this.media.currentTime % this.asset.seconds;
  }

  private restorePosition = (): void => {
    this.media.currentTime = this.position;
    this.seekPending = false;
  };

  private tryNextFormat = (): void => {
    this.rememberPosition();
    if (++this.file >= this.urls.length) return;
    this.seekPending = true;
    this.playRequest = undefined;
    this.media.src = this.urls[this.file]!;
    if (this.active) this.play();
  };
}
