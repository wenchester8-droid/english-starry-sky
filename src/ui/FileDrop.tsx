import { FileUp } from "lucide-react";
import { useDrop } from "./useDrop";

/* 「点这里选择 / 拖到这里」的选文件框：答卷 PDF 等都用它 */
export function FileDrop({
  title,
  hint,
  exts,
  onFile,
}: {
  title: React.ReactNode;
  hint: React.ReactNode;
  /** 允许的后缀，如 [".pdf"] */
  exts: string[];
  onFile: (f: File) => void;
}) {
  const drop = useDrop(onFile, exts);
  return (
    <label className={`file-pick ${drop.over ? "is-over" : ""}`} {...drop.props}>
      <FileUp size={20} />
      <span>
        <b>{title}</b>
        <small>{drop.over ? "松开鼠标就放进来" : hint}</small>
        {drop.bad && <small className="drop-bad">{drop.bad}</small>}
      </span>
      <input
        type="file"
        accept={exts.join(",")}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
        }}
      />
    </label>
  );
}
