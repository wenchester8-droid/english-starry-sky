import { Play, X } from "lucide-react";
import { useRef, useState } from "react";
import type { PrimaryVideo } from "../types";

export function PageVideos({ videos, onPlay }: { videos: PrimaryVideo[]; onPlay: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [current, select] = useState<PrimaryVideo | null>(null);
  const [failed, setFailed] = useState(false);

  const groups = new Map<string, PrimaryVideo[]>();
  for (const video of videos) {
    const key = video.area.join(",");
    groups.set(key, [...(groups.get(key) ?? []), video]);
  }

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
    <dialog onPointerDown={e => e.stopPropagation()} className="pb-videos" ref={dialog} aria-label="课本视频"
      onClose={() => select(null)} onClick={e => {
        if (e.target === e.currentTarget) dialog.current?.close();
      }}>
      <div>
        <header>
          <b>{current?.label} · {current?.title}</b>
          <button aria-label="关闭视频" onClick={() => dialog.current?.close()}><X size={22} /></button>
        </header>
        {current && (failed ? <p role="alert">视频加载失败，请稍后再试。</p> :
          <video src={current.src} controls autoPlay playsInline onError={() => setFailed(true)} />)}
      </div>
    </dialog>
  </>;
}
