import { Maximize, Minimize, Pause, Play, Volume2, VolumeX, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { PrimaryVideo } from "../types";

type WebkitVideo = HTMLVideoElement & {
  webkitEnterFullscreen?: () => void;
  webkitExitFullscreen?: () => void;
  webkitDisplayingFullscreen?: boolean;
};

function formatTime(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function PageVideos({ videos, onPlay }: { videos: PrimaryVideo[]; onPlay: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<WebkitVideo>(null);
  const [current, select] = useState<PrimaryVideo | null>(null);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  const groups = new Map<string, PrimaryVideo[]>();
  for (const video of videos) {
    const key = video.area.join(",");
    groups.set(key, [...(groups.get(key) ?? []), video]);
  }

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v || failed) return;
    if (v.paused || v.ended) {
      void v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, [failed]);

  const seekTo = useCallback((next: number) => {
    const v = videoRef.current;
    if (!v || !Number.isFinite(next)) return;
    const clamped = Math.max(0, Math.min(v.duration || next, next));
    v.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const shell = shellRef.current;
    const v = videoRef.current;
    if (!v) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
      return;
    }
    if (v.webkitDisplayingFullscreen) {
      v.webkitExitFullscreen?.();
      return;
    }
    if (shell?.requestFullscreen) {
      void shell.requestFullscreen().catch(() => {
        if (v.requestFullscreen) void v.requestFullscreen().catch(() => {});
        else v.webkitEnterFullscreen?.();
      });
    } else if (v.requestFullscreen) {
      void v.requestFullscreen().catch(() => v.webkitEnterFullscreen?.());
    } else if (v.webkitEnterFullscreen) {
      v.webkitEnterFullscreen();
    }
  }, []);

  useEffect(() => {
    const onFs = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !current) return;
    const onBegin = () => setFullscreen(true);
    const onEnd = () => setFullscreen(false);
    v.addEventListener("webkitbeginfullscreen", onBegin);
    v.addEventListener("webkitendfullscreen", onEnd);
    return () => {
      v.removeEventListener("webkitbeginfullscreen", onBegin);
      v.removeEventListener("webkitendfullscreen", onEnd);
    };
  }, [current]);

  const closeDialog = useCallback(() => {
    const v = videoRef.current;
    if (v) v.pause();
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    dialog.current?.close();
  }, []);

  const onDialogKeyDown = (e: React.KeyboardEvent) => {
    if (!current || failed) return;
    if (e.key === " " || e.key.toLowerCase() === "k") {
      if ((e.target as HTMLElement).tagName === "BUTTON") return;
      e.preventDefault();
      togglePlay();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      seekTo(currentTime - 5);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      seekTo(currentTime + 5);
    } else if (e.key.toLowerCase() === "f") {
      e.preventDefault();
      toggleFullscreen();
    } else if (e.key.toLowerCase() === "m") {
      e.preventDefault();
      toggleMute();
    }
  };

  const pct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return <>
    {Array.from(groups, ([key, group]) => {
      const [x, y, w, h] = group[0].area;
      return <div key={key} className="pb-movie-area"
        style={{ left: x + "%", top: y + "%", width: w + "%", height: h + "%" }}>
        {group.map(video => <button key={video.src} title={video.label}
          aria-label={`播放动画：${video.label} · ${video.title}`} aria-haspopup="dialog"
          onPointerDown={e => e.stopPropagation()} onClick={() => {
            onPlay();
            setFailed(false);
            setPlaying(false);
            setCurrentTime(0);
            setDuration(0);
            setMuted(false);
            select(video);
            dialog.current?.showModal();
          }}>
          <span className={video.iconOnly ? "is-icon" : undefined} style={video.badge && {
            left: ((video.badge[0] - x) / w) * 100 + "%",
            top: ((video.badge[1] - y) / h) * 100 + "%",
          }}>
            <Play fill="currentColor" />{!video.iconOnly && video.label}
          </span>
        </button>)}
      </div>;
    })}
    {createPortal(
      <dialog
        onPointerDown={e => e.stopPropagation()}
        onKeyDown={onDialogKeyDown}
        className="pb-videos"
        ref={dialog}
        aria-label="课本视频"
        onClose={() => {
          if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
          setPlaying(false);
          select(null);
        }}
        onClick={e => {
          if (e.target === e.currentTarget) closeDialog();
        }}
      >
        <div ref={shellRef} className={`pb-video-shell ${fullscreen ? "is-fullscreen" : ""}`}>
          <header>
            <b>{current?.label} · {current?.title}</b>
            <button type="button" aria-label="关闭视频" onClick={closeDialog}><X size={22} /></button>
          </header>
          {current && (failed ? (
            <p role="alert">视频加载失败，请稍后再试。</p>
          ) : (
            <>
              <div className="pb-video-stage" onClick={togglePlay}>
                <video
                  ref={videoRef}
                  src={current.src}
                  autoPlay
                  playsInline
                  preload="metadata"
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onEnded={() => setPlaying(false)}
                  onLoadedMetadata={e => {
                    const v = e.currentTarget;
                    if (Number.isFinite(v.duration)) setDuration(v.duration);
                    setMuted(v.muted);
                  }}
                  onDurationChange={e => {
                    const v = e.currentTarget;
                    if (Number.isFinite(v.duration)) setDuration(v.duration);
                  }}
                  onTimeUpdate={e => setCurrentTime(e.currentTarget.currentTime)}
                  onVolumeChange={e => setMuted(e.currentTarget.muted)}
                  onError={() => setFailed(true)}
                />
                {!playing && (
                  <span className="pb-video-center-play" aria-hidden="true">
                    <Play size={34} fill="currentColor" />
                  </span>
                )}
              </div>
              <div className="pb-video-bar" role="group" aria-label="视频播放控制">
                <button
                  type="button"
                  className="pb-video-ctrl"
                  onClick={togglePlay}
                  aria-label={playing ? "暂停" : "播放"}
                  title={playing ? "暂停（空格）" : "播放（空格）"}
                >
                  {playing ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}
                </button>
                <span className="pb-video-time" aria-label="播放进度">
                  {formatTime(currentTime)} / {formatTime(duration)}
                </span>
                <input
                  type="range"
                  className="pb-video-seek"
                  aria-label="播放进度条"
                  min={0}
                  max={duration || 100}
                  step={0.1}
                  value={duration > 0 ? currentTime : 0}
                  disabled={duration <= 0}
                  style={{ "--pct": `${pct}%` } as React.CSSProperties}
                  onChange={e => seekTo(Number(e.target.value))}
                />
                <button
                  type="button"
                  className="pb-video-ctrl"
                  onClick={toggleMute}
                  aria-label={muted ? "取消静音" : "静音"}
                  title={muted ? "取消静音" : "静音"}
                >
                  {muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
                </button>
                <button
                  type="button"
                  className="pb-video-ctrl"
                  onClick={toggleFullscreen}
                  aria-label={fullscreen ? "退出全屏" : "全屏播放"}
                  title={fullscreen ? "退出全屏" : "全屏播放"}
                >
                  {fullscreen ? <Minimize size={19} /> : <Maximize size={19} />}
                </button>
              </div>
            </>
          ))}
        </div>
      </dialog>,
      document.body,
    )}
  </>;
}
