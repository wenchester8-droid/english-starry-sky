import type { Atlas, Entry, WordRef } from "../../atlas/types";
import type { SearchBook } from "../../atlas/search";
import { MEDIA } from "../../atlas/types";
import { primaryAudio } from "../audio";
import { registerSegment } from "../../lib/segmentMedia";
import ipaMap from "./word-ipa.json";
import { primaryVocabulary, wordId, wordGroups, type PrimaryWord } from "./vocabulary";
import { primaryBookMeta, type PrimaryBook, type PrimaryClip } from "../types";
import wordExamples from "./word-examples.json";
import reviews from "./review-images.json";
const reviewImages: Record<string,string> = reviews;
function wordImage(id: string) {
  const sample = reviewImages[id];
  return sample ? `/art-review/${sample}${sample.endsWith(".svg") ? "" : ".webp?v=2"}` : null;
}

export function searchIndexBook(book: string, rows: [string, string, string][]): SearchBook {
  const words = rows.map(([id, word, zh], order) => ({ id, word, zh, order, ipa: "", cefr: 0, topic: 0, media: MEDIA.img }));
  return { book, words, count: words.length, img: ref => wordImage(ref.id) };
}
const textbookIpa: Record<string,string> = ipaMap;
const normal=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/’/g,"'");
const cleanZh=(s:string)=>{const seen=new Set<string>();return s.split('；').map(p=>p.trim()).filter(p=>p&&!seen.has(p)&&(seen.add(p),true)).join('；')||s.trim();};
// 课本例句指向同册音频片段，拓展例句单独保存中英文与朗读文件编号。
const examplesByBook: Record<string, Record<string, string | string[] | { clip: string; zh: string }>> = wordExamples;
export interface PrimaryAtlasData { atlas:Atlas; byWord:Map<string,PrimaryWord>; sourcePage:Map<string,string>; examples:Map<string,PrimaryClip>; groups:string[] }
export function makePrimaryAtlas(book:PrimaryBook,words:PrimaryWord[]):PrimaryAtlasData {
 const groups=words[0]?.unit==="ref"?["ref"]:wordGroups(book,words); const byWord=new Map(words.map(w=>[w.id,w]));const entries=new Map<string,Entry>();const sourcePage=new Map<string,string>();const examples=new Map<string,PrimaryClip>();const refs:WordRef[]=[];const media=new Map<string,{uk:string;ex?:string;img:string|null}>();
 const seg=(clip:PrimaryClip)=>registerSegment(book.id+':'+clip.id,{play:r=>primaryAudio.playClip(clip,r),stop:()=>primaryAudio.stop()});
 const clips = new Map(book.pages.flatMap(page => page.clips.map(clip => [clip.id, clip] as const)));
 const selections = examplesByBook[book.id];
 for(const [order,w] of words.entries()){
  const index=groups.indexOf(w.unit);if(index<0)continue;
  const level=w.unit==='ref'?book.short+'词表':w.unit==='numbers'?'数词':`Unit ${book.units.find(u=>u.id===w.unit)?.number??index+1}`;
  const selection = selections?.[w.clip.id];
  const extra = Array.isArray(selection);
  const source = !extra && selection ? clips.get(typeof selection === "string" ? selection : selection.clip) : undefined;
  const ex: PrimaryClip | undefined = extra
    ? { id: "example-" + w.clip.id, kind: "line", text: selection[0], zh: selection[1], audio: "/audio/primary-examples/" + selection[2] + ".mp3" }
    : source && typeof selection === "object" ? { ...source, zh: selection.zh } : source;
  if (ex) examples.set(w.id, ex);
  const img = wordImage(w.id);
  const m=MEDIA.uk|(img?MEDIA.img:0)|(ex?MEDIA.ex:0);
  const bodyPage=book.pages.find(p=>p.unitId===w.unit&&p.clips.some(c=>c.kind==='item'&&normal(c.text)===normal(w.clip.text)));
  sourcePage.set(w.id,w.source.id);media.set(w.id,{uk:seg(w.clip),ex:ex?seg(ex):undefined,img});
  const ipa = w.clip.phonetic || textbookIpa[w.id] || "";
  const zh = cleanZh(w.clip.zh);
  refs.push({id:w.id,word:w.clip.text,zh,ipa,cefr:index,topic:index,media:m,order});
  entries.set(w.id,{id:w.id,w:w.clip.text,uk:ipa,us:'',senses:[{pos:'',zh,en:''}],ex:ex?[{en:ex.text,zh:ex.zh,src:extra?'拓展':'课本'}]:[],col:[],fam:[],syn:[],ant:[],tip:'',cefr:level,topic:w.unit,m,page:bodyPage?.pageNo??w.source.pageNo,unit:w.unit});
 }
 const atlas:Atlas={id:`primary-${book.id}`,name:book.title,kind:'open',book:book.id,count:refs.length,examples:examples.size,illustrated:refs.filter(r=>r.media&MEDIA.img).length,topics:groups.map(g=>[g,g==='numbers'?'数词':book.units.find(u=>u.id===g)?.zh??g]),cefr:groups.map(g=>g==='numbers'?'数词':`Unit ${book.units.find(u=>u.id===g)?.number??1}`),words:refs,byId:new Map(refs.map(r=>[r.id,r])),entry:async id=>{const e=entries.get(id);if(!e)throw new Error('本册词条暂未加载');return e;},peek:id=>entries.get(id),img:r=>media.get(r.id)?.img??null,audio:(r,k)=>k==='uk'?media.get(r.id)?.uk??null:k==='ex'?media.get(r.id)?.ex??null:null};
 return {atlas,byWord,sourcePage,examples,groups};
}

export function searchBook(book: PrimaryBook) {
  const words = primaryBookMeta(book.id).ready ? primaryVocabulary(book) :
    book.pages.filter(p => p.title === "Words in each unit").flatMap(source =>
      source.clips.filter(c => c.kind === "item" && c.audio && c.zh).map(clip => ({
        id: wordId(book.id, "ref", clip.text), bookId: book.id, unit: "ref", source, clip,
      })));
  return makePrimaryAtlas(book, words);
}

