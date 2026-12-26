import { audioAssets, preferredAudioFormats } from './audio-registry';

const DECODED_BUDGET = 64 * 1024 * 1024;
const MAX_JOBS = 128;
const TIMEOUT_MS = 7_000;
const QUEUE_TIMEOUT_MS = 14_000;
const RETRY_DELAYS_MS = [2_000, 10_000] as const;

interface Job {
  key: string;
  scopes: Set<string>;
  controller: AbortController;
  promise: Promise<void>;
  settle: () => void;
  queueTimer?: ReturnType<typeof setTimeout>;
}

/** Only explicit preparation enters this queue. Playback does synchronous cache lookups. */
export class AudioBufferCache {
  private entries = new Map<string, AudioBuffer>();
  private jobs = new Map<string, Job>();
  private queued: Job[] = [];
  private failures = new Map<string, { attempts: number; next: number }>();
  private active = 0;
  private bytes = 0;
  private reserved = 0;
  private synthesized = 0;
  private externalBytes = 0;
  private formats?: ReturnType<typeof preferredAudioFormats>;

  /** PCM owned by the app, including active buffers and outstanding decode reservations. */
  get committedBytes() { return this.bytes + this.reserved + this.synthesized + this.externalBytes; }
  get pendingBytes() { return this.reserved; }

  reserveSynthesized(bytes: number): boolean {
    if (this.synthesized === bytes) return true;
    if (bytes && !this.makeRoom(bytes)) return false;
    this.synthesized = bytes;
    return true;
  }

  reserveExternal(bytes: number): (() => void) | undefined {
    if (!this.makeRoom(bytes)) return;
    this.externalBytes += bytes;
    let reserved = true;
    return () => {
      if (!reserved) return;
      reserved = false;
      this.externalBytes -= bytes;
    };
  }

  constructor(
    private context: () => AudioContext | null,
    private isPinned: (buffer: AudioBuffer, key: string) => boolean,
    private budget = DECODED_BUDGET,
  ) {}

  get bytesUsed() { return this.bytes; }

  get(key: string): AudioBuffer | undefined {
    const buffer = this.entries.get(key);
    if (buffer) {
      this.entries.delete(key);
      this.entries.set(key, buffer);
    }
    return buffer;
  }

  drop(key: string): void {
    const buffer = this.entries.get(key);
    if (!buffer || this.isPinned(buffer, key)) return;
    this.entries.delete(key);
    this.bytes -= buffer.length * buffer.numberOfChannels * 4;
  }

  load(key: string, scope: string): Promise<void> {
    if (!Object.hasOwn(audioAssets, key) || this.get(key) || !this.context()) return Promise.resolve();
    const existing = this.jobs.get(key);
    if (existing) {
      existing.scopes.add(scope);
      return existing.promise;
    }
    const failure = this.failures.get(key);
    if ((failure && (failure.attempts > RETRY_DELAYS_MS.length || Date.now() < failure.next))
        || this.jobs.size >= MAX_JOBS) return Promise.resolve();
    let settle!: () => void;
    const promise = new Promise<void>((done) => { settle = done; });
    const job: Job = { key, scopes: new Set([scope]), controller: new AbortController(), promise, settle };
    job.queueTimer = setTimeout(() => this.abort(job), QUEUE_TIMEOUT_MS);
    this.jobs.set(key, job);
    this.queued.push(job);
    this.pump();
    return promise;
  }

  cancel(scope?: string): void {
    for (const job of this.jobs.values()) {
      if (scope !== undefined) job.scopes.delete(scope);
      if (scope === undefined || !job.scopes.size) this.abort(job);
    }
  }

  private abort(job: Job): void {
    clearTimeout(job.queueTimer);
    // Remove timed-out queued entries even if both decode workers are stalled.
    const queuedIndex = this.queued.indexOf(job);
    if (queuedIndex >= 0) this.queued.splice(queuedIndex, 1);
    job.controller.abort();
    if (this.jobs.get(job.key) === job) this.jobs.delete(job.key);
    job.settle();
  }

  private pump(): void {
    while (this.active < 2 && this.queued.length) {
      const job = this.queued.shift()!;
      clearTimeout(job.queueTimer);
      if (job.controller.signal.aborted) continue;
      this.active++;
      void this.run(job).catch(() => {}).finally(() => {
        if (this.jobs.get(job.key) === job) this.jobs.delete(job.key);
        job.settle();
        this.active--;
        this.pump();
      });
    }
  }

  private makeRoom(bytes: number): boolean {
    if (bytes + this.reserved + this.synthesized > this.budget) return false;
    for (const key of this.entries.keys()) {
      if (this.committedBytes + bytes <= this.budget) break;
      this.drop(key);
    }
    return this.committedBytes + bytes <= this.budget;
  }

  private async run(job: Job): Promise<void> {
    const asset = audioAssets[job.key];
    const context = this.context();
    if (!context) return;
    const estimate = Math.ceil((asset.seconds + .05) * context.sampleRate) * asset.channels * 4;
    if (!this.makeRoom(estimate)) return;
    this.reserved += estimate;
    const { signal } = job.controller;
    const markFailed = () => {
      const attempts = (this.failures.get(job.key)?.attempts ?? 0) + 1;
      this.failures.set(job.key, { attempts, next: Date.now() + (RETRY_DELAYS_MS[attempts - 1] ?? Infinity) });
    };
    const timer = setTimeout(() => {
      if (signal.aborted) return;
      markFailed();
      this.abort(job);
      // A browser decode cannot be interrupted. Keep the worker and reservation until it settles.
    }, TIMEOUT_MS);
    let reserved = estimate;
    try {
      this.formats ??= preferredAudioFormats(typeof document === 'undefined' ? undefined : document.createElement('audio'));
      for (const codec of this.formats) {
        const file = asset.files[codec];
        if (!file || signal.aborted) continue;
        let buffer: AudioBuffer;
        try {
          const response = await fetch(file.url, { signal, cache: 'no-cache' });
          // WKWebView's bundled asset handler may return a non-HTTP response.
          const local = typeof location !== 'undefined' && location.protocol === 'capacitor:'
            && location.hostname === 'localhost' && response.status === 0;
          if (!response.ok && !local) continue;
          const length = response.headers?.get('Content-Length');
          if (length && Number(length) !== file.bytes) continue;
          const encoded = await response.arrayBuffer();
          if (encoded.byteLength !== file.bytes || signal.aborted || this.context() !== context) continue;
          buffer = await context.decodeAudioData(encoded);
        } catch {
          continue;
        }
        if (signal.aborted || this.context() !== context) return;
        const size = buffer.length * buffer.numberOfChannels * 4;
        // A decoder result outside the verified PCM envelope cannot be cached.
        if (buffer.numberOfChannels !== asset.channels || size > reserved) continue;
        this.reserved -= reserved;
        reserved = 0;
        if (this.makeRoom(size)) {
          this.entries.set(job.key, buffer);
          this.bytes += size;
          this.failures.delete(job.key);
        }
        return;
      }
      if (!signal.aborted) markFailed();
    } finally {
      clearTimeout(timer);
      this.reserved -= reserved;
    }
  }
}
