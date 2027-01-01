import { createContext, useContext } from "react";
import type { Atlas } from "../atlas/types";
import type { Route } from "../lib/router";
import type { ActiveSession, Progress, Settings, Step, QuizKind } from "../store/store";
import { useStore as globalUseStore } from "../store/store";
import type { Grade } from "../store/srs";

/** Optional elementary adapter. Junior remains exactly the same when this context is absent.
 * View-only projected memory data NEVER writes the real junior store. Every mutation is supplied by the scoped owner. */
export interface LearningScope {
  kind: "primary";
  progress: Progress;
  settings: Settings;
  plan: { due: string[]; fresh: string[]; remaining: number; minutes: number };
  go: (route: Route, word?: string | null, replace?: boolean) => void;
  openWord: (id: string) => void;
  start: (opts?: { ids?: string[]; extra?: number; reviewOnly?: boolean }) => void;
  updateSession: (session: ActiveSession | null) => void;
  advance: (seconds: number) => void;
  answer: (atlas: Atlas, step: Step & {kind:QuizKind}, correct:boolean, grade:Grade, value:string) => void;
  cutWord: (id:string) => () => void;
  uncutWord: (id:string) => void;
  toggleBookmark: (id:string) => void;
  voiceLabel: (id:string) => string;
  sourceLabel: (id:string) => string;
  sourcePage: (id:string) => void;
  memoryLabel: (id:string) => string;
}
export const LearningScopeContext = createContext<LearningScope | null>(null);
export const useLearningScope = () => useContext(LearningScopeContext);
export function useScopedStore<T>(select: (s: { progress: Progress; settings: Settings; saveError: boolean }) => T): T {
  const scoped = useLearningScope();
  const ordinary = globalUseStore(select);
  return scoped ? select({ progress: scoped.progress, settings: scoped.settings, saveError:false }) : ordinary;
}
