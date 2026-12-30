import { emptyGame } from "../store/gameState";
import { sanitizeProgress, sanitizeSettings } from "../store/store";

export const recoveredKey = "qishang:recovered";
export const datasetId = "pep-7a";

function read(key: string) {
  try {
    return JSON.parse(localStorage.getItem(key) || "null");
  } catch {
    return null;
  }
}

// 旧版一直使用七上作为全部课本共用的存档名。只读取学习数据，不带旧令牌和身份。
export function legacyRecord() {
  if (read(recoveredKey)) return null;
  const progress = sanitizeProgress(
    read("word-atlas:v2:" + datasetId),
    datasetId,
  );
  progress.session = null;
  const settings = sanitizeSettings(read("word-atlas:settings"));
  settings.dataset = "open";
  const qa = Object.fromEntries(
    Object.entries(read("qishang:qa") || {}).filter(([, value]) => {
      const r = value as { n: number; ok: number; kp: string };
      return (
        r &&
        Number.isFinite(r.n) &&
        Number.isFinite(r.ok) &&
        typeof r.kp === "string"
      );
    }),
  );
  const cards = Object.keys(progress.cards).length;
  const days = Object.keys(progress.days).length;
  const questions = Object.keys(qa).length;
  const game = { ...progress.game, badgeInit: false };
  if (
    !cards &&
    !days &&
    !questions &&
    !progress.typing.length &&
    !progress.bookmarks.length &&
    !progress.mistakes.length &&
    !Object.keys(progress.reading).length &&
    JSON.stringify(game) === JSON.stringify(emptyGame())
  )
    return null;
  const summary =
    [
      cards && `${cards} 个单词`,
      days && `${days} 天学习记录`,
      questions && `${questions} 道考点题`,
    ]
      .filter(Boolean)
      .join(" · ") || "收藏或练习记录";
  return { data: { progress, settings, qa }, summary };
}
