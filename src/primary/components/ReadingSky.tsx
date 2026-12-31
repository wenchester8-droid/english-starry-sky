/** 装饰只在书外两侧显示，宽度随页边留白变化。 */
export function ReadingSky() {
  return (
    <div className="pb-sky" aria-hidden="true">
      <svg viewBox="0 0 180 200" className="pb-orbit">
        <g transform="rotate(-26 83 97)">
          <circle cx="83" cy="97" r="38" fill="#f8c680"/>
          <path fill="#ffdf9a" d="M45 95a38 38 0 0 1 76 0Q83 104 45 95"/>
          <path d="M48 83q26 10 70 3M55 119q26 9 56 2" fill="none" stroke="#e29a54" strokeWidth="4" opacity=".45"/>
          <path d="M46 89C-17 96 17 114 87 111S182 92 121 89" fill="none" stroke="#d88a4d" strokeWidth="4" strokeLinecap="round"/>
        </g>
        <g fill="#e8a54c">
          <path d="M40 24q0 14 11 15-10 2-11 15-2-14-12-15 11-1 12-15m94 108q1 9 8 10-7 1-8 10-1-8-8-10 7-1 8-10"/>
          <circle cx="61" cy="165" r="3"/><circle cx="148" cy="46" r="3"/>
        </g>
      </svg>
      <svg viewBox="0 0 180 240" className="pb-plane">
        <path d="M181 222C70 209 66 113 112 143S46 215 63 100" stroke="#779881" strokeDasharray="5 8" strokeWidth="2.5" strokeLinecap="round" fill="none"/>
        <path d="M28 33l126 24-57 15-20 33-2-26Z" fill="#80bfae"/>
        <path d="M28 33l126 24-57 15Z" fill="#acd9c7"/>
        <path d="M28 33l69 39-20 33 5-31Z" fill="#548d83"/>
        <path d="M28 33l54 41-5 31Z" fill="#c2e6d2"/>
        <path d="M130 5q2 12 12 13-10 1-12 13-1-12-11-13 10-1 11-13M23 122q1 9 8 10-7 2-8 11-1-9-8-11 7-1 8-10" fill="#eaab4d"/>
      </svg>
      <svg className="pb-horizon" viewBox="0 0 1440 240" preserveAspectRatio="none">
        <path d="M0 73Q42 30 63 86Q108 68 128 111Q220 103 233 172H1175Q1216 78 1283 102Q1322 47 1360 85Q1396 27 1440 46V240H0Z" fill="#fffdf3"/>
        <path d="M0 117Q89 118 225 198T613 240H0ZM1440 112Q1339 116 1235 189T890 240H1440Z" fill="#bdd6e5"/>
        <path d="M0 203Q127 109 328 240H0ZM1440 188Q1292 124 1120 240H1440Z" fill="#8eb3cd"/>
      </svg>
    </div>
  );
}
