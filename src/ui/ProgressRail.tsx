export function ProgressRail({ className, label, value, total, mastered }: {
  className: string;
  label: string;
  value: number;
  total: number;
  mastered?: number;
}) {
  const classes = `progress-rail ${className}`;
  if (total <= 0) return <span className={classes} aria-hidden="true" />;
  const current = Math.max(0, Math.min(total, value));
  const close = mastered !== undefined && mastered > 0 && mastered < current && (current - mastered) / total < 0.11;
  const description = mastered === undefined
    ? current === total ? "已完成" : `${current} / ${total}`
    : `共 ${total} 词，已学 ${current}，已掌握 ${mastered}`;
  return (
    <span className={classes} data-close={close || undefined} data-complete={(mastered ?? current) === total || undefined} role="progressbar" aria-label={label}
      aria-valuemin={0} aria-valuemax={total} aria-valuenow={current} aria-valuetext={description}>
      <span style={{ width: `${current / total * 100}%` }}>
        <b key={current} className="progress-detail" aria-hidden="true"><i /></b>
      </span>
      {mastered !== undefined && (
        <b className="mastery" aria-hidden="true" style={{ width: `${mastered / total * 100}%` }}>
          {mastered > 0 && mastered < current && <i key={mastered} />}
        </b>
      )}
    </span>
  );
}
