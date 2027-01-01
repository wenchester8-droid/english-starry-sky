import type { ActiveSession, Progress, Settings, QuizKind, Step } from "../../store/store";
import { emptyProgress } from "../../store/store";
import type { Atlas, WordRef } from "../../atlas/types";
import { MEDIA } from "../../atlas/types";
import { Rating, type CardState, type Grade } from "../../store/srs";
import { buildSession } from "../../store/session";
import { type WordStudy, mastered } from "./wordStudy";
import { hashSeed, normalize, shuffle } from "../../lib/text";

const glossParts = (s: string) =>
  s.replace(/（[^）]*）|\([^)]*\)/g, "；")
    .split(/[；;、，,]/)
    .map(x => x.trim())
    .filter(x => x.length > 0);

export function meaningsOverlap(a: string, b: string): boolean {
  const pa = glossParts(a), pb = glossParts(b);
  return pa.some(x => pb.some(y => x === y || (x.length > 1 && y.length > 1 && (x.includes(y) || y.includes(x)))));
}

/** Primary-specific distractors: exclude same spelling, overlapping Chinese glosses, and shared illustrations. */
export function primaryDistractors(atlas: Atlas, ref: WordRef, kind: QuizKind, seed: number): string[] {
  const target = normalize(ref.word);
  const targetImg = atlas.img(ref);
  const scored: [number, WordRef][] = [];
  for (const w of atlas.words) {
    if (w.id === ref.id || normalize(w.word) === target) continue;
    if (meaningsOverlap(ref.zh, w.zh)) continue;
    if (kind === "picture" && targetImg && atlas.img(w) === targetImg) continue;
    let score = hashSeed(w.id + seed) % 100;
    if (kind === "listen" || kind === "picture") {
      if (w.word[0]?.toLowerCase() === target[0]) score += 120;
      score += Math.max(0, 60 - Math.abs(w.word.length - target.length) * 20);
    } else {
      if (w.cefr === ref.cefr) score += 40;
    }
    scored.push([score, w]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  const seen = new Set<string>();
  const picks: string[] = [];
  for (const [, w] of scored) {
    const key = kind === "meaning" ? w.zh : normalize(w.word);
    if (seen.has(key)) continue;
    seen.add(key);
    picks.push(w.id);
    if (picks.length === 3) break;
  }
  return shuffle([ref.id, ...picks], seed);
}

export function projectProgress(atlas:Atlas, study:WordStudy, session:ActiveSession|null):Progress {
 const p=emptyProgress(`primary-${atlas.book}`);p.session=session;const all=new Set(atlas.words.map(w=>w.id));
 // Projection exists ONLY for shared view components; the true memory model stays in primary.wordStudy.
 for(const w of atlas.words){const c=study.cards[w.id];if(c){const stable=mastered(c);const m:CardState={due:new Date(c.due+'T00:00:00').getTime(),s:stable?21:c.level,d:1,el:0,sd:0,ls:0,reps:0,lapses:0,st:stable||c.selfKnown?2:1,last:c.at,seen:c.seenAt,...(c.selfKnown?{cut:1 as const}:{})};p.cards[w.id]=m;}}
 p.bookmarks=Object.entries(study.favorites??{}).filter(([id,v])=>all.has(id)&&v.saved).map(([id])=>id);
 for(const [day,r] of Object.entries(study.days))p.days[day]={r:r.answered.filter(id=>all.has(id)).length,n:r.fresh.filter(id=>all.has(id)).length,c:0,t:0};
 p.game.constellations=atlas.cefr.flatMap((name,i)=>{const words=atlas.words.filter(w=>w.cefr===i);return words.length&&words.every(w=>!!p.cards[w.id])?[`${atlas.book} ${name}`]:[]});
 return p;
}
export function createPrimarySession(atlas:Atlas, p:Progress, settings:Settings, ids:string[]):ActiveSession {
 // Reuse the junior session ordering/quiz kinds, and keep the elementary book/word scope exact.
 const s=buildSession(atlas,p,settings,{ids:[...new Set(ids)].filter(id=>atlas.byId.has(id)).slice(0,30)});
 // For picture quizzes, a missing image cannot be pretended to be a real illustration; always use overlap-free primary distractors.
 s.steps=s.steps.map((step,i)=>{
  if(step.kind==='intro')return step;
  const ref=atlas.byId.get(step.id)!;
  const kind=step.kind==='picture'&&!(ref.media&MEDIA.img)?'meaning':step.kind;
  return kind==='spell'?{...step,kind,options:undefined}:{...step,kind,options:primaryDistractors(atlas,ref,kind,s.started+i)};
 });
 return s;
}
export function primarySessionAnswer(atlas:Atlas,s:ActiveSession,step:Step&{kind:QuizKind},correct:boolean,grade:Grade,value:string):{session:ActiveSession;first:boolean} {
 if(s.pending||s.steps[s.index]?.id!==step.id)return{session:s,first:false};
 const first=!(step.id in s.graded)&&!step.retry;const next={...s,pending:{correct,value},graded:first?{...s.graded,[step.id]:grade}:s.graded,steps:[...s.steps]};
 if(!correct&&next.steps.filter(x=>x.id===step.id&&'retry'in x&&x.retry).length<2){const w=atlas.byId.get(step.id)!;const kind:QuizKind=step.kind==='meaning'?(w.media&MEDIA.uk?'listen':'meaning'):'meaning';next.steps.splice(Math.min(next.steps.length,s.index+4),0,{id:step.id,kind,retry:true,options:primaryDistractors(atlas,w,kind,Date.now())});}
 return{session:next,first};
}
export function primaryAdvance(s:ActiveSession){const index=s.index+1;return{...s,index,pending:undefined,finished:index>=s.steps.length?Date.now():undefined};}
export function sessionKey(account:string,book:string){return `student:${account}:primary-word-session:${book}`;}
export function validSession(v:unknown,atlas:Atlas):ActiveSession|null{
 if(!v||typeof v!=='object')return null;const s=v as ActiveSession;const id=(x:unknown)=>typeof x==='string'&&atlas.byId.has(x);const steps=s.steps;
 if(typeof s.id!=='string'||!Number.isSafeInteger(s.started)||!Number.isSafeInteger(s.index)||!Array.isArray(steps)||steps.length>150||s.index<0||s.index>steps.length||!s.graded||typeof s.graded!=='object'||!Array.isArray(s.newIds)||!Array.isArray(s.reviewIds)||![...s.newIds,...s.reviewIds].every(id)||!Object.entries(s.graded).every(([k,g])=>id(k)&&[1,2,3,4].includes(g)))return null;
 if(!steps.every(t=>id(t.id)&&['intro','meaning','picture','listen','spell'].includes(t.kind)&&(t.kind==='intro'||t.kind==='spell'||Array.isArray(t.options)&&t.options.length>=2&&t.options.every(id)&&t.options.includes(t.id))))return null;
 if(s.pending&&(typeof s.pending.correct!=='boolean'||typeof s.pending.value!=='string'||s.pending.value.length>120))return null;
 return s;
}
export function loadSession(account:string,atlas:Atlas){try{return validSession(JSON.parse(localStorage.getItem(sessionKey(account,atlas.book!))??'null'),atlas)}catch{return null;}}
export function saveSession(account:string,book:string,s:ActiveSession|null){try{s?localStorage.setItem(sessionKey(account,book),JSON.stringify(s)):localStorage.removeItem(sessionKey(account,book));}catch{/* current session remains responsive */}}
export const wrongFirst=(s:ActiveSession,id:string)=>s.graded[id]===Rating.Again;
