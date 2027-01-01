import { useCallback, useEffect, useState } from "react";
import { AtlasContext } from "../../atlas/context";
import type { SearchBook } from "../../atlas/search";
import { stopAudio } from "../../lib/audio";
import { EntryView } from "../../ui/EntryView";
import { LearningScopeContext, useLearningScope } from "../../ui/LearningScope";
import { Palette } from "../../ui/Palette";
import { Sheet } from "../../ui/Sheet";
import { primaryAudio } from "../audio";
import { loadPrimaryBook, loadSearchIndex } from "../loader";
import { PRIMARY_BOOKS, primaryBookMeta } from "../types";
import { searchBook, searchIndexBook, type PrimaryAtlasData } from "./primaryAtlas";

function preloadBook(book: string) {
  void loadPrimaryBook(book).catch(() => {});
}

export function PrimarySearch({ current, open, onClose, onSwitch }: {
  current: PrimaryAtlasData; open: boolean; onClose: () => void;
  onSwitch: (book: string, word: string) => void;
}) {
  const scope = useLearningScope()!;
  const [books, setBooks] = useState<SearchBook[]>([]);
  const [notice, setNotice] = useState("");
  const [id, setId] = useState<string | null>(null);
  const [foreign, setForeign] = useState<PrimaryAtlasData | null>(null);
  const [error, setError] = useState("");
  const close = useCallback(() => { stopAudio(); setId(null); setForeign(null); setError(""); }, []);
  useEffect(() => {
    if (!open) return;
    let live = true;
    const preview = import.meta.env.VITE_PRIMARY_REVIEW === "true" && location.hostname === "127.0.0.1";
    const targets = PRIMARY_BOOKS.filter(b => b.ready || preview);
    const missing = targets.filter(b => b.id !== current.atlas.book && !books.some(d => d.book === b.id));
    if (!missing.length) return;
    setNotice("正在加载其他册词表…");
    void loadSearchIndex().catch(() => undefined).then(index => {
      if (!live) return;
      if (index === null) {
        setNotice("登录状态已失效，请刷新页面重新登录");
        return;
      }
      // 旧服务或本机候审册没有索引时，仍可单独读取对应册词表。
      return Promise.allSettled(missing.map(async b => {
        const rows = index?.[b.id];
        if (rows?.length) return searchIndexBook(b.id, rows);
        const { atlas } = searchBook(await loadPrimaryBook(b.id));
        if (!atlas.count) throw Error(b.id);
        return atlas;
      }));
    }).then(results => {
      if (!live || !results) return;
      setBooks(prev => [...prev, ...results.flatMap(r => r.status === "fulfilled" ? [r.value] : [])]);
      const failed = missing.filter((_, i) => results[i].status === "rejected").map(b => b.short);
      setNotice(failed.length ? failed.join("、") + "未加载，重新打开搜索可重试" : "");
    });
    return () => { live = false; };
  }, [open, current]);
  useEffect(() => {
    if (!id) return;
    let live = true;
    void loadPrimaryBook(id.split(":")[0]).then(book => {
      if (!live) return;
      const data = searchBook(book);
      if (!data.byWord.has(id)) throw Error("词表已更新，请重新打开搜索");
      setForeign(data);
    }).catch(e => { if (live) setError(e.message); });
    return () => { live = false; stopAudio(); };
  }, [id]);
  if (!open && !id) return null;
  const shelf = PRIMARY_BOOKS.flatMap(b => {
    const data = b.id === current.atlas.book ? current.atlas : books.find(d => d.book === b.id);
    return data ? [data] : [];
  });
  const word = foreign && id ? foreign.byWord.get(id) : null;
  if (word && foreign) {
    const meta = primaryBookMeta(word.bookId);
    return <Sheet open onClose={close} label={word.clip.text + " 词条"} wide>
      <AtlasContext.Provider value={foreign.atlas}>
        <LearningScopeContext.Provider value={{ ...scope, voiceLabel: () => word.clip.supplement ? "补读" : "课本" }}>
          <EntryView mode="reveal" entry={foreign.atlas.peek(word.id)!}/>
        </LearningScopeContext.Provider>
      </AtlasContext.Provider>
      <div className="primary-entry-cta">{meta.ready ?
        <button className="btn btn-primary" onClick={() => { close(); onSwitch(meta.id, word.id); }}>到{meta.short}查看词条</button> :
        <span className="muted">{meta.name} · 候审词表第 {word.source.pageNo} 页</span>}</div>
    </Sheet>;
  }
  if (id) return <Sheet open onClose={close} label="加载词条" wide>
    {error ? <p role="alert">{error}</p> : <span className="spinner" />}
  </Sheet>;
  return <Palette open={open} books={shelf} preloadBook={preloadBook} onClose={onClose} notice={notice} onPick={key => {
      if (current.byWord.has(key)) scope.openWord(key);
      else { primaryAudio.stop(); setId(key); }
    }}/>;
}
