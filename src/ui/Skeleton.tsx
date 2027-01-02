import { Logo } from "./Logo";

export function PageSkeleton({ cards = 2 }: { cards?: number }) {
  return (
    <div className="page skel-page" role="status" aria-busy="true" aria-label="正在加载页面">
      <div className="skel-head">
        <span className="skel skel-eyebrow" />
        <span className="skel skel-title" />
        <span className="skel skel-sub" />
      </div>
      <div className="skel-hero skel" />
      <div className="skel-grid">
        {Array.from({ length: cards }, (_, i) => (
          <div key={i} className="skel-card">
            <span className="skel skel-line-sm" />
            <span className="skel skel-line-lg" />
            <span className="skel skel-line-md" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function AppSkeleton({ label = "正在进入英语星空" }: { label?: string }) {
  return (
    <div className="app skel-shell" role="status" aria-busy="true" aria-label={label}>
      <header className="topbar skel-topbar" aria-hidden="true">
        <div className="topbar-brand">
          <Logo compact />
          <span className="skel skel-pill" />
        </div>
        <div className="skel-nav">
          <span className="skel skel-nav-item" />
          <span className="skel skel-nav-item" />
          <span className="skel skel-nav-item" />
          <span className="skel skel-nav-item" />
        </div>
        <div className="skel-tools">
          <span className="skel skel-search" />
          <span className="skel skel-dot" />
        </div>
      </header>
      <main className="main">
        <PageSkeleton />
      </main>
    </div>
  );
}

export function BookSkeleton({ title }: { title: string }) {
  return (
    <div className="pb-stage" role="status" aria-busy="true" aria-label={`正在翻开${title}`}>
      <div className="skel-book-wrap">
        <div className="skel skel-book-page" />
        <p className="skel-book-tip">正在翻开{title}…</p>
      </div>
    </div>
  );
}
