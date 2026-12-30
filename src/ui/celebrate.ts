/* 一个班入档时撒一下花（开源库 canvas-confetti）：用网站的赤陶、赭黄、鼠尾草绿、天蓝。
   系统开了「减少动态效果」就不撒；库按需加载，不进首屏。 */
export async function celebrate() {
  try {
    const { default: confetti } = await import("canvas-confetti");
    const colors = ["#c4573a", "#cb922c", "#6a8c63", "#5f88a8", "#f6f1e7"];
    const base = { colors, disableForReducedMotion: true, zIndex: 95, ticks: 220 };
    confetti({ ...base, particleCount: 90, spread: 75, origin: { x: 0.5, y: 0.65 } });
    window.setTimeout(() => {
      confetti({ ...base, particleCount: 45, angle: 60, spread: 60, origin: { x: 0, y: 0.75 } });
      confetti({ ...base, particleCount: 45, angle: 120, spread: 60, origin: { x: 1, y: 0.75 } });
    }, 220);
  } catch {
    /* 撒不出来就算了 */
  }
}
