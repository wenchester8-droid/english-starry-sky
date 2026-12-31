import { duringActivity } from "../lib/updateGuard";
import { duck } from "../lib/sound";
import type { PrimaryClip } from "./types";

/**
 * 小学版精准时间轴音频引擎：
 * - 复用按 URL 缓存的 Audio 元素，精准 seeked 后再开始监听结束点，避免回跳静音早退；
 * - stop() 或新播放打断时立即 resolve(false)，杜绝调用方 Promise 永挂；
 * - 本地录音回放（playUrl）纳入同一引擎管理，切页/退出时统一停播。
 */
class PrimaryAudioEngine {
  private pool = new Map<string, HTMLAudioElement>();
  private active: HTMLAudioElement | null = null;
  get isPlaying() { return this.active !== null; }
  private raf = 0;
  private token = 0;
  private settleActive: ((completed: boolean) => void) | null = null;

  private getEl(url: string): HTMLAudioElement {
    let el = this.pool.get(url);
    if (!el) {
      el = new Audio(url);
      el.preload = "auto";
      this.pool.set(url, el);
    }
    return el;
  }

  private sequenceSpeed = 1;
  private activeRate = 1;
  setSpeed(rate: number) {
    this.sequenceSpeed = rate;
    this.activeRate = rate;
    if (this.active) this.active.playbackRate = rate;
  }

  stop() {
    this.token++;
    cancelAnimationFrame(this.raf);
    if (this.active) {
      this.active.onended = null;
      this.active.onerror = null;
      this.active.pause();
      this.active = null;
      duck(false);
    }
    const settle = this.settleActive;
    this.settleActive = null;
    settle?.(false);
  }

  /** 返回 true 表示自然播完，false 表示被中途打断或失败 */
  playClip(clip: PrimaryClip, rate = 1): Promise<boolean> {
    return duringActivity(() => this.runClip(clip, rate));
  }
  private runClip(clip: PrimaryClip, rate: number): Promise<boolean> {
    this.stop();
    const myToken = this.token;
    const el = this.getEl(clip.audio);
    this.active = el;
    this.activeRate = rate;
    duck(true);

    const start = Math.max(0, clip.start ?? 0);
    const end = clip.end;

    return new Promise<boolean>((resolve) => {
      let done = false;
      let begun = false;
      let lastTime = start;
      let lastProgress = performance.now();
      const stallMs = 12000;
      let watchdog: ReturnType<typeof setInterval>;
      let onMeta: () => void;
      let beginAfterSeek: () => void;

      const completeRange = () => end === undefined || el.currentTime >= end - 0.10;
      const finish = (completed: boolean) => {
        if (done) return;
        done = true;
        clearInterval(watchdog);
        cancelAnimationFrame(this.raf);
        el.onended = null;
        el.onerror = null;
        el.removeEventListener("loadedmetadata", onMeta);
        el.removeEventListener("seeked", beginAfterSeek);
        if (this.active === el) {
          el.pause();
          this.active = null;
          duck(false);
        }
        if (this.settleActive === finish) this.settleActive = null;
        // 真正失败的资源不能留在缓存中；下一次明确重试重新建立 Audio。
        // 用户主动停止/切句时 token 已更改，保留正常缓存。
        if (!completed && myToken === this.token && this.pool.get(clip.audio) === el) {
          this.pool.delete(clip.audio);
          el.removeAttribute("src");
          el.load();
        }
        resolve(completed);
      };
      this.settleActive = finish;
      const watch = () => {
        if (done || myToken !== this.token) return finish(false);
        if (!el.seeking && Math.abs(el.currentTime - lastTime) > 0.015) {
          lastTime = el.currentTime;
          lastProgress = performance.now();
        }
        if (!el.seeking && end !== undefined && el.currentTime >= end - 0.025) return finish(true);
        if (el.ended) return finish(completeRange());
        this.raf = requestAnimationFrame(watch);
      };

      beginAfterSeek = () => {
        if (done || myToken !== this.token) return finish(false);
        if (begun) return;
        begun = true;
        lastProgress = performance.now();
        el.onended = () => finish(completeRange());
        el.play()
          .then(() => {
            if (done || myToken !== this.token) return finish(false);
            this.raf = requestAnimationFrame(watch);
          })
          .catch(() => finish(false));
      };
      const seekAndPlay = () => {
        if (done || myToken !== this.token) return finish(false);
        try {
          if (!Number.isFinite(el.duration) || start >= el.duration || (end !== undefined && end > el.duration + 0.10)) return finish(false);
          el.playbackRate = this.activeRate;
          if (Math.abs(el.currentTime - start) > 0.04 || el.ended) {
            el.addEventListener("seeked", beginAfterSeek, { once: true });
            el.currentTime = start;
            if (!el.seeking) {
              el.removeEventListener("seeked", beginAfterSeek);
              beginAfterSeek();
            }
            return;
          }
        } catch { return finish(false); }
        beginAfterSeek();
      };
      onMeta = () => {
        el.removeEventListener("loadedmetadata", onMeta);
        seekAndPlay();
      };
      el.onerror = () => finish(false);
      watchdog = setInterval(() => {
        if (!done && performance.now() - lastProgress >= stallMs) finish(false);
      }, 1000);
      if (el.error) return finish(false);
      if (el.readyState >= 1) seekAndPlay();
      else {
        el.addEventListener("loadedmetadata", onMeta);
        el.load();
      }
    });
  }

  /** 播放本机录音 Blob URL，纳入统一停播管控 */
  playUrl(url: string): Promise<boolean> {
    return duringActivity(() => this.runUrl(url));
  }
  private runUrl(url: string): Promise<boolean> {
    this.stop();
    const myToken = this.token;
    const el = new Audio(url);
    this.active = el;
    duck(true);

    return new Promise<boolean>((resolve) => {
      let done = false;
      const finish = (completed: boolean) => {
        if (done) return;
        done = true;
        el.onended = null;
        el.onerror = null;
        if (this.active === el) {
          el.pause();
          this.active = null;
          duck(false);
        }
        if (this.settleActive === finish) this.settleActive = null;
        resolve(completed);
      };
      this.settleActive = finish;
      el.onended = () => finish(true);
      el.onerror = () => finish(false);
      el.play().catch(() => finish(false));
      if (myToken !== this.token) finish(false);
    });
  }

  playSequence(clips: PrimaryClip[], rate: number, onStep: (index: number) => void, onHeard?: (index: number) => void) {
    return duringActivity(() => this.runSequence(clips, rate, onStep, onHeard));
  }
  private async runSequence(
    clips: PrimaryClip[],
    rate: number,
    onStep: (index: number) => void,
    onHeard?: (index: number) => void,
  ): Promise<boolean> {
    this.stop();
    this.sequenceSpeed = rate;
    for (let i = 0; i < clips.length; i++) {
      onStep(i);
      const playing = this.playClip(clips[i], this.sequenceSpeed);
      const nextToken = this.token;
      const ok = await playing;
      // playClip 内部会 stop() 并递增 token，所以靠返回值判断是否被打断
      if (!ok) {
        return false;
      }
      onHeard?.(i);
      if (i + 1 < clips.length) await new Promise((r) => setTimeout(r, 200));
      if (nextToken !== this.token) {
        return false;
      }
    }
    return true;
  }
}

export const primaryAudio = new PrimaryAudioEngine();

/** 浏览器本机录音（仅留在孩子设备内存，不上传服务器，零额外成本） */
export interface LocalRecording {
  url: string;
  durationMs: number;
}

export class LocalVoiceRecorder {
  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;

  static supported(): boolean {
    return (
      typeof navigator !== "undefined" &&
      !!navigator.mediaDevices?.getUserMedia &&
      typeof MediaRecorder !== "undefined"
    );
  }

  async start(): Promise<void> {
    if (!LocalVoiceRecorder.supported()) {
      throw new Error("当前浏览器暂不支持录音，也可以直接大声跟读后点下方按钮完成打卡。");
    }
    this.cleanup();
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      throw new Error("没有拿到麦克风权限，可以在浏览器地址栏允许麦克风，或直接大声跟读后完成打卡。");
    }
    const mimeTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", ""];
    const mimeType = mimeTypes.find((m) => !m || MediaRecorder.isTypeSupported(m)) ?? "";
    this.chunks = [];
    this.recorder = mimeType
      ? new MediaRecorder(this.stream, { mimeType })
      : new MediaRecorder(this.stream);
    this.recorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };
    this.startedAt = Date.now();
    duck(true);
    this.recorder.start();
  }

  stop(): Promise<LocalRecording | null> {
    return new Promise((resolve) => {
      const rec = this.recorder;
      if (!rec || rec.state === "inactive") {
        this.cleanup();
        return resolve(null);
      }
      rec.onstop = () => {
        const blob = new Blob(this.chunks, { type: rec.mimeType || "audio/webm" });
        const url = URL.createObjectURL(blob);
        const durationMs = Math.max(300, Date.now() - this.startedAt);
        this.cleanup();
        resolve({ url, durationMs });
      };
      rec.stop();
    });
  }

  cleanup() {
    const active = !!(this.recorder || this.stream);
    if (this.recorder && this.recorder.state !== "inactive") {
      try {
        this.recorder.onstop = null;
        this.recorder.stop();
      } catch {}
    }
    this.recorder = null;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.chunks = [];
    if (active) duck(false);
  }
}

let sharedDingCtx: AudioContext | null = null;

/** 复用单实例 AudioContext 播放柔和短音效 */
export function playDing(kind: "ok" | "try" | "star") {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!sharedDingCtx || sharedDingCtx.state === "closed") {
      sharedDingCtx = new Ctx();
    }
    if (sharedDingCtx.state === "suspended") {
      void sharedDingCtx.resume().catch(() => {});
    }
    const ctx = sharedDingCtx;
    const now = ctx.currentTime;
    const notes =
      kind === "star"
        ? [523.25, 659.25, 783.99, 1046.5]
        : kind === "ok"
          ? [523.25, 659.25, 783.99]
          : [340, 290];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === "try" ? "sine" : "triangle";
      osc.frequency.setValueAtTime(freq, now + i * 0.085);
      gain.gain.setValueAtTime(0.001, now + i * 0.085);
      gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.085 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.085 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.085);
      osc.stop(now + i * 0.085 + 0.24);
    });
  } catch {
    /* ignore */
  }
}
