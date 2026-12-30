import { Upload } from "lucide-react";
import { useState } from "react";
import { addTeacherClass, clsLabel, type TeacherAccount } from "../lib/teacher";
import { toast } from "../ui/Toast";
import { tcall } from "./api";
import { groupsText, mergeGroups, parseRoster, type Groups } from "./names";

/* 建班 / 给自己班加学生：班级名第一次用就建成这位老师的班（别的老师看不到）。从 Excel 复制、
   或一行一个、或用空格逗号隔开都行；前面带的序号、各种符号会去掉。已经在名单里的人不动，这次没传的也不删。
   粘贴时带上「第几组」的，名单里只存名字，组别另外存成小组名单（学情、成绩 Excel 按它分小组），见 names.ts。
   给了 cls 就是往这个班里加学生（不用再填班级名）；没给就是新建班级。 */

export function RosterUpload({
  teacher,
  cls: fixed,
  onDone,
  onCancel,
}: {
  teacher: TeacherAccount;
  /** 往哪个班加学生；不给就是新建班级 */
  cls?: string;
  onDone?: (cls: string) => void;
  onCancel?: () => void;
}) {
  const [cls, setCls] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const { names, groups } = parseRoster(text);
  const c = fixed ?? cls.trim().replace(/^([0-9.]+)班$/, "$1");
  // 新建时填了自己已有的班名：提示去那个班点「加学生」
  const already = !fixed && teacher.mine.includes(c);

  const send = async () => {
    if (!c || !names.length || busy || already) return;
    setBusy(true);
    setMsg("");
    try {
      const r = await tcall<{
        created: boolean;
        added: number;
        kept: number;
        missing: string[];
      }>(teacher, "rosterUpload", { cls: c, names });
      // 带了组别：并进这个班原来的小组名单（换组的人挪过去，没贴的人留在原组）
      let grouped = "";
      if (groups.length) {
        const old = await tcall<{ groups: Groups }>(teacher, "groupsGet", { cls: c });
        const merged = mergeGroups(old.groups ?? [], groups);
        await tcall(teacher, "groupsSave", { cls: c, groups: merged });
        grouped = `小组记下了（${groupsText(merged)}），学情和成绩表会按小组分析。`;
      }
      // 先清空输入框再把班加进「我的班级」，不然刚建好的班会被当成「已经建过了」
      setText("");
      setCls("");
      addTeacherClass(c);
      const missing = r.missing ?? [];
      toast(
        r.created
          ? `${clsLabel(c)}建好了：${r.added} 人`
          : `${clsLabel(c)}：新加 ${r.added} 人${r.kept ? `，${r.kept} 人原来就在名单里` : ""}`,
        "ok",
      );
      setMsg(
        [
          `新加 ${r.added} 人${r.kept ? `，${r.kept} 人原来就在名单里` : ""}。`,
          missing.length
            ? `原来名单里有、这次没传的 ${missing.length} 人没有删：${missing.slice(0, 8).join("、")}${missing.length > 8 ? "…" : ""}`
            : "",
          grouped,
        ].join(""),
      );
      onDone?.(c);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="roster-upload">
      {!fixed && (
        <label className="gate-field">
          <span>班级名</span>
          <input
            value={cls}
            onChange={(e) => setCls(e.target.value)}
            placeholder="比如 7.1"
            maxLength={13}
          />
        </label>
      )}
      {already && (
        <p className="key-note">
          {clsLabel(c)}
          你已经建过了。要加学生，请在班级列表里点它旁边的「加学生」。
        </p>
      )}
      <label className="gate-field">
        <span>
          {fixed
            ? `要加进${clsLabel(fixed)}的学生名单（从 Excel 复制过来就行，带不带小组都可以）`
            : "学生名单（从 Excel 复制过来就行，带不带小组都可以）"}
        </span>
        <textarea
          rows={7}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"在这里粘贴名单，一行一个人。\n要按小组分析的，把组别一起粘上，比如：\n第一组  张三\n第一组  李四\n第二组  王五"}
        />
      </label>
      {names.length > 0 && (
        <p className="muted">
          读到 {names.length} 个名字：{names.slice(0, 10).join("、")}
          {names.length > 10 ? "…" : ""}
          {groups.length > 0 &&
            `；${groupsText(groups)}（名单里只存名字，组别用来按小组分析）`}
        </p>
      )}
      <div className="row-btns">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={!c || !names.length || busy || already}
          onClick={() => void send()}
        >
          <Upload size={16} />{" "}
          {busy ? "正在上传…" : fixed ? `加进${clsLabel(fixed)}` : "创建班级"}
        </button>
        {onCancel && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onCancel}
          >
            {msg && !busy ? "完成" : "取消"}
          </button>
        )}
      </div>
      {msg && <p className="muted">{msg}</p>}
    </div>
  );
}
