import { useEffect, useState } from "react";

/* 把文件从桌面直接拖进「点这里选择」的框（借鉴 react-dropzone 的做法，没装它：只要这几行）。
   exts 是允许的后缀，如 [".pdf"]；拖进来的不是这几种就提示，不交给 onFile。 */
export function useDrop(onFile: (f: File) => void, exts: string[]) {
  const [over, setOver] = useState(false);
  const [bad, setBad] = useState("");
  useEffect(() => {
    if (!bad) return;
    const t = window.setTimeout(() => setBad(""), 4000);
    return () => window.clearTimeout(t);
  }, [bad]);
  const props = {
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes("Files")) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      setOver(true);
    },
    onDragLeave: (e: React.DragEvent) => {
      // 拖到框里的子元素上也会触发 leave：只有真的离开整个框才算
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setOver(false);
      const f = e.dataTransfer.files?.[0];
      if (!f) return;
      if (!exts.some((x) => f.name.toLowerCase().endsWith(x))) {
        setBad(`「${f.name}」不是 ${exts.join(" 或 ")} 文件`);
        return;
      }
      setBad("");
      onFile(f);
    },
  };
  return { props, over, bad };
}

/* 文件拖偏了、没落在框里时，浏览器默认会直接打开这个文件、离开网页（选好的答卷、填的东西都没了）。
   老师端挂一次，拦住页面其余地方的拖放。 */
export function useBlockStrayDrop() {
  useEffect(() => {
    const stop = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
    };
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, []);
}
