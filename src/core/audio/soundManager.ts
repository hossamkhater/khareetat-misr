export type SoundStateListener = (state: { muted: boolean; activeVoiceUrl: string | null }) => void;

/**
 * Two-channel offline MP3 audio manager:
 * - Fetches local MP3 files via standard 200 OK `fetch()` and caches them as in-memory
 *   Blob object URLs (`blob:...`) to avoid HTTP Range request failures in Workbox PWA
 *   caches and Tauri webviews.
 * - Voice channel: single active track or sequential queue (e.g. praise -> governorate name).
 *   Any new user click or voice request cancels the active clip and pending queue immediately.
 * - SFX channel: non-blocking feedback channel that never interrupts voiceover playback.
 */
class SoundManager {
  private muted = false;
  private voiceEl: HTMLAudioElement | null = null;
  private activeVoiceUrl: string | null = null;
  private voiceQueueToken = 0;
  private blobUrlCache = new Map<string, string>();
  private inflightBlobFetches = new Map<string, Promise<string>>();
  private listeners = new Set<SoundStateListener>();

  isMuted(): boolean {
    return this.muted;
  }

  getActiveVoiceUrl(): string | null {
    return this.activeVoiceUrl;
  }

  getCachedAudioCount(): number {
    return this.blobUrlCache.size;
  }

  subscribe(listener: SoundStateListener): () => void {
    this.listeners.add(listener);
    listener({ muted: this.muted, activeVoiceUrl: this.activeVoiceUrl });
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snapshot = { muted: this.muted, activeVoiceUrl: this.activeVoiceUrl };
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  private resolveBlobUrl(url: string): Promise<string> {
    if (!url) return Promise.resolve(url);

    const cached = this.blobUrlCache.get(url);
    if (cached) return Promise.resolve(cached);

    const inflight = this.inflightBlobFetches.get(url);
    if (inflight) return inflight;

    const promise = (async (): Promise<string> => {
      try {
        const res = await fetch(url);
        if (!res.ok) return url;
        const rawBlob = await res.blob();
        const audioBlob = rawBlob.type ? rawBlob : new Blob([rawBlob], { type: 'audio/mpeg' });
        const objectUrl = URL.createObjectURL(audioBlob);
        this.blobUrlCache.set(url, objectUrl);
        return objectUrl;
      } catch {
        return url;
      } finally {
        this.inflightBlobFetches.delete(url);
      }
    })();

    this.inflightBlobFetches.set(url, promise);
    return promise;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopVoice();
    } else {
      this.emit();
    }
  }

  toggleMuted(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  preloadSfx(urls: string[]): void {
    for (const url of urls) {
      if (!url) continue;
      void this.resolveBlobUrl(url);
    }
  }

  stopVoice(): void {
    this.voiceQueueToken += 1;
    if (this.voiceEl) {
      this.voiceEl.onended = null;
      this.voiceEl.onerror = null;
      try {
        this.voiceEl.pause();
        this.voiceEl.currentTime = 0;
      } catch {
        // Ignore media reset errors on rapid switches
      }
      this.voiceEl = null;
    }
    this.activeVoiceUrl = null;
    this.emit();
  }

  playVoice(url: string): void {
    if (!url || this.muted) return;
    this.playVoiceSequence([url]);
  }

  /**
   * Plays an ordered list of voice clips sequentially without overlap.
   * Any subsequent playVoice / playVoiceSequence / stopVoice cancels the remaining queue.
   */
  playVoiceSequence(urls: string[]): void {
    const queue = urls.filter(Boolean);
    this.stopVoice();
    if (queue.length === 0 || this.muted) return;

    const token = this.voiceQueueToken;

    const playNext = async (index: number) => {
      if (this.muted || token !== this.voiceQueueToken || index >= queue.length) {
        if (token === this.voiceQueueToken) {
          this.voiceEl = null;
          this.activeVoiceUrl = null;
          this.emit();
        }
        return;
      }

      const url = queue[index];
      this.activeVoiceUrl = url;
      this.emit();

      const resolvedSrc = await this.resolveBlobUrl(url);
      if (this.muted || token !== this.voiceQueueToken) return;

      const audio = new Audio(resolvedSrc);
      audio.preload = 'auto';
      this.voiceEl = audio;

      const advance = () => {
        audio.onended = null;
        audio.onerror = null;
        if (token === this.voiceQueueToken) {
          void playNext(index + 1);
        }
      };

      audio.onended = advance;
      audio.onerror = advance;

      try {
        await audio.play();
      } catch {
        if (token === this.voiceQueueToken) {
          this.voiceEl = null;
          this.activeVoiceUrl = null;
          this.emit();
        }
      }
    };

    void playNext(0);
  }

  playSfx(url: string): void {
    if (!url || this.muted) return;

    const cached = this.blobUrlCache.get(url);
    if (cached) {
      const clip = new Audio(cached);
      clip.volume = 0.65;
      void clip.play().catch(() => {
        // Never propagate uncaught play() promise rejections
      });
      return;
    }

    void this.resolveBlobUrl(url).then((resolvedSrc) => {
      if (this.muted) return;
      const clip = new Audio(resolvedSrc);
      clip.volume = 0.65;
      void clip.play().catch(() => {
        // Never propagate uncaught play() promise rejections
      });
    });
  }
}

export const soundManager = new SoundManager();
