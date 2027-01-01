const BASE = `${import.meta.env?.BASE_URL ?? "./"}brand`;

export const skinPreview = (id: string) => `${BASE}/previews/${id}.webp`;

export function skinArt(id = "base") {
  const file = id === "base" ? "hero" : id === "delta" ? "delta-lobby" : id;
  return `${BASE}/${file}.webp`;
}

/** 已经有主题专属首页分类图与功能页配图的皮肤 */
export const THEMED_BRAND_SKINS = new Set(["fantasy", "agent", "delta", "genshin", "pixel", "cafe", "shanhai", "sakura", "ocean"]);

/** 返回当前皮肤对应的品牌配图路径（如 topic-key、listen、empty）；默认主题直接返回原图。 */
export function brandImg(skin: string, name: string, themed = true) {
  if (themed && THEMED_BRAND_SKINS.has(skin)) return `${BASE}/skins/${skin}/${name}.webp`;
  return `${BASE}/${name}.webp`;
}

/** 主题图缺失或加载失败时平滑回退到默认配图，避免裂图。 */
export function fallbackBrandImg(e: React.SyntheticEvent<HTMLImageElement>, name: string) {
  const img = e.currentTarget;
  const fallback = `${BASE}/${name}.webp`;
  if (img.dataset.fallback) {
    img.style.visibility = "hidden";
    return;
  }
  img.dataset.fallback = "1";
  if (img.getAttribute("src") !== fallback) img.src = fallback;
  else img.style.visibility = "hidden";
}
