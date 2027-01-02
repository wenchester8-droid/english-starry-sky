import type { CSSProperties } from "react";
import "../styles/journey-weather.css";

// 冰宫沿用原有的双层飘雪。其他主题只在插画上叠加环境动效。
export function JourneyWeather({ skin }: { skin: string }) {
  if (skin === "frozen") return null;
  return (
    <div className="journey-weather" aria-hidden="true">
      {Array.from({ length: 18 }, (_, i) => (
        <i
          key={i}
          style={{
            left: `${(i * 37 + 4) % 99}%`,
            animationDelay: `-${(i * 2.73) % 11}s`,
            animationDuration: skin === "pixel" ? "6s" : `calc(var(--period) * ${0.7 + (i % 5) * 0.15})`,
            "--sway": `${(i % 2 ? 1 : -1) * (10 + (i % 4) * 6)}px`,
            "--size": `${5 + (i * 7) % 11}px`,
          } as CSSProperties}
        />
      ))}
    </div>
  );
}
