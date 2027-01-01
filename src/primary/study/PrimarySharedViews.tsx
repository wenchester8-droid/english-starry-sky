import { ArrowRight, BookOpen, SlidersHorizontal, ChevronLeft, ChevronRight, Check, Drama, Eraser, Headphones, Mic, Pointer } from "lucide-react";
import { useEffect, useCallback, useMemo, useState } from "react";
import { useAtlas, useEntry } from "../../atlas/context";
import { Sheet } from "../../ui/Sheet";
import { EntryView } from "../../ui/EntryView";
import { useLearningScope } from "../../ui/LearningScope";
import { stopAudio } from "../../lib/audio";
import type { PrimaryBook, PrimaryProgress, PlayMode } from "../types";
import { type WordStudy, GOAL_OPTIONS } from "./wordStudy";
import { primaryWordPlan, readingTasks, resumePage, wordGroupName, type PrimaryWord } from "./vocabulary";
export function PrimaryWordSheet({id,onClose,onNeighbor}:{id:string|null;onClose:()=>void;onNeighbor:(next:string)=>void}){
 const atlas=useAtlas();const scope=useLearningScope()!;const {entry,error}=useEntry(id);const ref=id?atlas.byId.get(id):undefined;
 const neighbor=useCallback((d:number)=>{if(!ref)return;const n=atlas.words[ref.order+d];if(n){stopAudio();onNeighbor(n.id);}},[atlas,ref,onNeighbor]);
 useEffect(()=>{if(!id)return;const on=(e:KeyboardEvent)=>{if((e.target as HTMLElement).tagName==='INPUT')return;if(e.key==='ArrowLeft')neighbor(-1);if(e.key==='ArrowRight')neighbor(1);};window.addEventListener('keydown',on);return()=>{window.removeEventListener('keydown',on);stopAudio();};},[id,neighbor]);
 return <Sheet open={!!id} onClose={onClose} label={ref?`${ref.word} 词条`:'词条'} wide>{entry?<><EntryView key={entry.id} entry={entry}/><div className="primary-entry-cta"><button className="btn btn-primary" onClick={()=>{onClose();scope.start({ids:[entry.id]})}}>{scope.progress.cards[entry.id]?'复习这个词':'学这个词'} <ArrowRight size={17}/></button></div></>:error?<p className="sheet-error">{error}</p>:<span className="spinner"/>}{ref&&<nav className="sheet-nav" aria-label="切换词条"><button className="icon-btn" onClick={()=>neighbor(-1)} disabled={ref.order===0} aria-label="上一个"><ChevronLeft size={20}/></button><span>{ref.order+1} / {atlas.count}</span><button className="icon-btn" onClick={()=>neighbor(1)} disabled={ref.order>=atlas.count-1} aria-label="下一个"><ChevronRight size={20}/></button></nav>}</Sheet>
}
const icons={read:Pointer,find:Headphones,role:Drama,shadow:Mic,eraser:Eraser};
export function PrimaryLearningExtras({book,words,study,progress,today,pageId,onGoal,onPage}: {book:PrimaryBook;words:PrimaryWord[];study:WordStudy;progress:PrimaryProgress;today:string;pageId:string;onGoal:(unit:string,n:number)=>void;onPage:(id:string,mode?:PlayMode)=>void}){
 const plan=useMemo(()=>primaryWordPlan(book,words,study,today,resumePage(book,progress,pageId)?.unitId),[book,words,study,progress,today,pageId]);
 const tasks=readingTasks(book,progress,today,pageId).filter(t=>!!t.page);const resume=resumePage(book,progress,pageId);
 const [draft,setDraft]=useState<{unit:string;dailyNew:number}|null>(null);
 const close=useCallback(()=>setDraft(null),[]);
 return <>
  {plan.unit && <section className="panel primary-plan-panel">
   <div><h3 className="eyebrow">我的单词计划</h3>
    <strong>{wordGroupName(book,plan.unit)}</strong>
    <p className="muted">每天 {plan.dailyNew} 个新词 · 今天已学 {plan.learnedToday.length} 个</p>
   </div>
   <button className="btn btn-ghost" onClick={()=>setDraft({unit:plan.unit!,dailyNew:plan.dailyNew})}><SlidersHorizontal size={16}/>调整计划</button>
   <Sheet open={!!draft} onClose={close} label="调整单词计划" className="primary-plan-sheet">
    {draft && <>
     <h2>调整单词计划</h2>
     <h3 className="eyebrow">学习单元</h3>
     <div className="plan-units">{plan.groups.map(g=>
      <button key={g} aria-pressed={draft.unit===g} className={draft.unit===g?"chip-btn is-on":"chip-btn"} onClick={()=>setDraft({...draft,unit:g})}>
       {wordGroupName(book,g)}{draft.unit===g&&<Check size={16}/>}
      </button>)}</div>
     <h3 className="eyebrow">每天新词</h3>
     <div className="plan-counts">{GOAL_OPTIONS.map(n=>
      <button key={n} className={draft.dailyNew===n?"chip-btn is-on":"chip-btn"} aria-pressed={draft.dailyNew===n} onClick={()=>setDraft({...draft,dailyNew:n})}>{n} 个</button>)}</div>
     <button className="btn btn-primary" onClick={()=>{onGoal(draft.unit,draft.dailyNew);close();}}>保存计划</button>
    </>}
   </Sheet>
  </section>}
  <section className="panel primary-reading-panel primary-learning-extras"><div className="panel-head"><h3 className="eyebrow">课本小任务</h3><span className="muted">{tasks.filter(t=>t.done).length}/{tasks.length} 项</span></div>{resume&&<button className="btn btn-primary" onClick={()=>onPage(resume.id)}><BookOpen size={18}/> 继续读课本 · 第 {resume.pageNo} 页<ArrowRight size={17} className="primary-task-tail"/></button>}{tasks.map(t=>{const Icon=t.done?Check:icons[t.id];return <button key={t.id} className="btn btn-ghost" onClick={()=>onPage(t.page!.id,t.id)}><Icon size={17}/>{t.title}<small>{t.done?'已完成':`第 ${t.page!.pageNo} 页`}</small><ChevronRight size={16}/></button>})}</section></>
}
