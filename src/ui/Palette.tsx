import { useLearningScope } from "./LearningScope";
import { CornerDownLeft, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { WordRef } from "../atlas/types";
import { useAtlas } from "../atlas/context";
import { primaryBookMeta } from "../primary/types";
import { bookById } from "../lib/books";
import { openWord } from "../lib/router";
import { Illustration } from "./Illustration";

import { searchShelf, type SearchBook } from "../atlas/search";
export { searchAtlas } from "../atlas/search";

export function Palette({ open, onClose, onPick, notice, books, preloadBook }: { open: boolean; onClose: () => void; onPick?: (id:string) => void; notice?:string; books?: SearchBook[]; preloadBook?: (book: string) => void }) {
  const scope=useLearningScope();
  const atlas = useAtlas();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const hits = useMemo(() => searchShelf(atlas, q, 30, books), [atlas, q, books]);
  // 仅当跨册结果稳定为一条时预读，输入变化或关闭搜索会取消计时。
  const onlyBook = open && !notice && hits.length === 1 ? hits[0].book : undefined;
  useEffect(() => {
    if (!preloadBook || !onlyBook || onlyBook === atlas.book) return;
    const timer = window.setTimeout(() => preloadBook(onlyBook), 150);
    return () => window.clearTimeout(timer);
  }, [preloadBook, onlyBook, atlas.book, q]);
  const results = hits.map((h) => h.w);
  const shelf = books ?? atlas.shelf ?? [atlas];
  const total = shelf.reduce((n, b) => n + b.count, 0);
  useEffect(() => {
    if (open) {
      setQ("");
      setSel(0);
      requestAnimationFrame(() => input.current?.focus());
    }
  }, [open]);
  useEffect(() => setSel(0), [q]);
  if (!open) return null;
  const pick = (w: WordRef) => {
    onClose();
    (onPick ?? scope?.openWord ?? openWord)(w.id);
  };
  return (
    <div className={scope ? "palette-root primary-search" : "palette-root"} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="搜索单词">
        <label className="palette-input">
          <Search size={20} />
          <input
            ref={input}
            value={q}
            placeholder={scope ? "搜索全小学单词或中文释义" : "搜索所有年级的单词，英文或中文都行"}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSel((s) => Math.min(results.length - 1, s + 1));
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setSel((s) => Math.max(0, s - 1));
              }
              if (e.key === "Enter" && results[sel]) pick(results[sel]);
            }}
            aria-controls="palette-list"
            aria-activedescendant={results[sel] ? `pal-${results[sel].id}` : undefined}
            autoComplete="off"
            spellCheck={false}
          />
          <kbd>Esc</kbd>
        </label>
        {notice && <p className="palette-hint" role="status">{notice}</p>}
        <ul id="palette-list" className="palette-list" role="listbox">
          {results.map((w, i) => (
            <li
              key={w.id}
              id={`pal-${w.id}`}
              role="option"
              aria-selected={i === sel}
              className={i === sel ? "is-sel" : ""}
              onMouseEnter={() => setSel(i)}
              onClick={() => pick(w)}
            >
              <Illustration src={(scope ? shelf.find(a=>a.book===hits[i].book) ?? atlas : atlas).img(w, "thumb")} word={w.word} topic={w.topic} className="palette-thumb" />
              <span className="palette-word" lang="en">
                {w.word}
              </span>
              <span className="palette-zh">{w.zh}</span>
              {shelf.length > 1 && hits[i].book ? (
                <span className={`palette-book ${hits[i].book === atlas.book ? "is-here" : ""}`}>{scope ? primaryBookMeta(hits[i].book!).short : bookById(hits[i].book!).short}</span>
              ) : (
                <span />
              )}
              {i === sel && <CornerDownLeft size={15} className="palette-enter" />}
            </li>
          ))}
          {q && !notice && !results.length && <li className="palette-empty">没有找到「{q}」</li>}
          {!q && (
            <li className="palette-hint">
              全部 {total.toLocaleString()} 个词条 · {scope ? `小学 ${shelf.length} 册一起搜` : "各册一起搜"}，支持英文前缀与中文释义 · <kbd>↑</kbd>
              <kbd>↓</kbd> 选择 <kbd>↵</kbd> 打开
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}
