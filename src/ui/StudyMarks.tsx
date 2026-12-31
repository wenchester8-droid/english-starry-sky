import { HugeAward } from "./HugeStudyIcons";

/** Original, lightweight line-art feedback, using the site's existing icon
 *  proportions. Decorative: the adjacent real verdict supplies its meaning. */
export function StudyAnswerMark({ correct }: { correct: boolean }) {
  return <svg className={"study-answer-mark " + (correct ? "is-correct" : "is-retry")} width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.65" opacity=".58" />
    {correct
      ? <path className="study-answer-path" d="m7 12 3.4 3.4L17 8.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" pathLength="1" />
      : <path className="study-answer-path" d="M15.8 9.5a4.2 4.2 0 1 0-.2 5.7M15.8 9.5V6.2m0 3.3h-3.3" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" pathLength="1" />}
  </svg>;
}
export function StudyAchievement({ animate = true, trophy = false }: { animate?: boolean; trophy?: boolean }) {
  return <svg className={"study-achievement-mark" + (animate ? " is-celebrating" : "")} width="25" height="25" viewBox="0 0 32 32" fill="none" aria-hidden="true">
    {trophy ? <g className="study-achievement-star"><g transform="translate(5 5)"><HugeAward size={22} /></g></g> : <path className="study-achievement-star" d="M16 5.8l3.15 6.4 7.05 1.05-5.1 4.95 1.2 7-6.3-3.3-6.3 3.3 1.2-7-5.1-4.95 7.05-1.05L16 5.8Z" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" fill="currentColor" fillOpacity=".12" />}
    <g className="study-achievement-rays" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <path d="M16 1.7v2.2M29.2 9.5l-2.2 1.1M2.8 9.5 5 10.6M26.8 27l-1.7-2M5.2 27l1.7-2" />
    </g>
  </svg>;
}
