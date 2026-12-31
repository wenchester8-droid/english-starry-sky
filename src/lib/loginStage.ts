import { BOOKS } from "./books";
import { isPrimaryBookId, PRIMARY_BOOKS } from "../primary/types";
import type { Settings } from "../store/store";

export type LoginStage = "primary" | "junior";

/** Called only with a successfully authenticated account's loaded settings.
 *  Returning null means keep that account's exact current book/settings. */
export function loginStagePatch(
  stage: LoginStage | null | undefined,
  settings: Settings,
  lastPrimaryBook?: string,
): Partial<Settings> | null {
  if (!stage) return null;
  const { book, lastJuniorBook, starts } = settings;
  const primaryReady = (id?: string) => PRIMARY_BOOKS.some(b => b.id === id && b.ready);
  const juniorReady = (id?: string) => BOOKS.some(b => b.id === id && b.ready);
  if (stage === "primary") {
    if (primaryReady(book)) return null;
    const target = primaryReady(lastPrimaryBook) ? lastPrimaryBook! : "3a";
    return {
      book: target,
      ...(juniorReady(book) && !isPrimaryBookId(book) ? { lastJuniorBook: book } : {}),
      challenge: false,
    };
  }
  if (juniorReady(book)) return null;
  const target = juniorReady(lastJuniorBook) ? lastJuniorBook! : "7a";
  return { book: target, startLevel: starts[target] ?? 0, challenge: false };
}
