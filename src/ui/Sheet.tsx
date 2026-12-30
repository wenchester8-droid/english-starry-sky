import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

/** Accessible dialog: centered panel on desktop, bottom sheet on phones.
 *  挂到 body 上：页面有进场动画（transform），放在页面里面的话 fixed 定位会跟着页面走，手机上弹窗跑到长页面底部、看起来一片空白。 */
export function Sheet({
  open,
  onClose,
  label,
  children,
  wide = false,
  className = "",
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: React.ReactNode;
  wide?: boolean;
  className?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  /* 手机上从底部弹出时，往下拉就能关（借鉴 vaul 的手感，没装它）：
     内容已经滚到最上面才跟着手指往下走，拉过 110px 或甩得快就关，不然弹回去 */
  const drag = useRef<{ y0: number; t0: number; dy: number; on: boolean } | null>(null);
  const isPhone = () => window.matchMedia("(max-width: 759px)").matches;
  const onTouchStart = (e: React.TouchEvent) => {
    const p = panel.current;
    if (!p || !isPhone() || p.scrollTop > 0) return;
    drag.current = { y0: e.touches[0].clientY, t0: Date.now(), dy: 0, on: false };
  };
  const onTouchMove = (e: React.TouchEvent) => {
    const d = drag.current;
    const p = panel.current;
    if (!d || !p) return;
    d.dy = e.touches[0].clientY - d.y0;
    if (!d.on && (d.dy < 6 || p.scrollTop > 0)) {
      if (d.dy < 0) drag.current = null; // 往上推是在滚内容
      return;
    }
    d.on = true;
    p.style.transition = "none";
    p.style.transform = `translateY(${Math.max(0, d.dy)}px)`;
  };
  const onTouchEnd = () => {
    const d = drag.current;
    const p = panel.current;
    drag.current = null;
    if (!d?.on || !p) return;
    const fast = d.dy / Math.max(1, Date.now() - d.t0) > 0.6;
    p.style.transition = "transform 0.22s ease";
    if (d.dy > 110 || (fast && d.dy > 40)) {
      p.style.transform = "translateY(100%)";
      window.setTimeout(onClose, 200);
    } else {
      p.style.transform = "";
    }
  };
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
      if (e.key === "Tab" && panel.current) {
        const f = panel.current.querySelectorAll<HTMLElement>('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    document.documentElement.classList.add("is-locked");
    requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }));
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.classList.remove("is-locked");
      prev?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="sheet-root" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panel}
        className={`sheet ${wide ? "sheet-wide" : ""} ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
      >
        <span className="sheet-grip" aria-hidden="true" />
        <button className="icon-btn sheet-close" onClick={onClose} aria-label="关闭">
          <X size={20} />
        </button>
        {children}
      </div>
    </div>,
    document.body,
  );
}
