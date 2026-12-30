/* 示意图：答卷上画一条横线，把客观题（涂卡、填空）和主观题（补全对话、作文）分开。
   老师第一次看到「拖一条线」容易不明白，配一张图。老师端一律白底，颜色直接用浅色主题的变量。 */

const BUBBLES = [0, 1, 2, 3, 4];
const ROWS = [0, 1, 2];

export function SplitHint() {
  return (
    <figure className="split-hint">
      <svg
        viewBox="0 0 320 236"
        role="img"
        aria-label="示意图：答卷上半部分是涂卡和填空（客观题），下半部分是补全对话和作文（主观题），中间画一条横线分开"
      >
        {/* 答卷 */}
        <rect
          x="70"
          y="6"
          width="180"
          height="224"
          rx="6"
          fill="var(--card)"
          stroke="var(--line-strong)"
        />
        <rect
          x="70"
          y="6"
          width="180"
          height="104"
          rx="6"
          fill="rgba(95,136,168,0.12)"
        />
        <rect
          x="70"
          y="112"
          width="180"
          height="118"
          rx="6"
          fill="rgba(196,87,58,0.08)"
        />
        {/* 姓名栏 */}
        <text x="82" y="24" fontSize="9" fill="var(--ink-3)">
          姓名
        </text>
        <line x1="104" y1="25" x2="150" y2="25" stroke="var(--ink-4)" />
        {/* 涂卡 */}
        {ROWS.map((r) =>
          BUBBLES.map((c) => (
            <g key={`${r}-${c}`}>
              {[0, 1, 2, 3].map((k) => (
                <ellipse
                  key={k}
                  cx={86 + c * 31 + k * 6}
                  cy={40 + r * 12}
                  rx="2.2"
                  ry="3.2"
                  fill={k === (r + c) % 4 ? "var(--ink-2)" : "none"}
                  stroke="var(--ink-4)"
                  strokeWidth="0.8"
                />
              ))}
            </g>
          )),
        )}
        {/* 填空 */}
        {[0, 1, 2].map((r) => (
          <g key={r}>
            <text
              x="82"
              y={86 + r * 9}
              fontSize="7"
              fill="var(--ink-3)"
            >{`${r + 1}.`}</text>
            <line
              x1="92"
              y1={87 + r * 9}
              x2={150 + (r % 2) * 40}
              y2={87 + r * 9}
              stroke="var(--ink-4)"
            />
          </g>
        ))}
        {/* 补全对话 */}
        {[0, 1, 2].map((r) => (
          <g key={r}>
            <text x="82" y={128 + r * 10} fontSize="7" fill="var(--ink-3)">
              {r % 2 ? "B:" : "A:"}
            </text>
            <line
              x1="94"
              y1={129 + r * 10}
              x2="236"
              y2={129 + r * 10}
              stroke="var(--ink-4)"
            />
          </g>
        ))}
        {/* 作文 */}
        {[0, 1, 2, 3, 4, 5].map((r) => (
          <line
            key={r}
            x1="82"
            y1={166 + r * 10}
            x2="238"
            y2={166 + r * 10}
            stroke="var(--line-strong)"
          />
        ))}
        {/* 分界线 */}
        <line
          x1="62"
          y1="111"
          x2="258"
          y2="111"
          stroke="var(--terra)"
          strokeWidth="3"
        />
        <rect
          x="262"
          y="103"
          width="56"
          height="17"
          rx="8.5"
          fill="var(--terra)"
        />
        <text
          x="290"
          y="115"
          fontSize="9"
          fontWeight="700"
          fill="#fff"
          textAnchor="middle"
        >
          ⇕ 拖到这
        </text>
        {/* 左边的标注 */}
        <text
          x="62"
          y="48"
          fontSize="13"
          fontWeight="700"
          fill="var(--sky)"
          textAnchor="end"
        >
          客观题
        </text>
        <text x="62" y="62" fontSize="10" fill="var(--ink-3)" textAnchor="end">
          涂卡
        </text>
        <text x="62" y="74" fontSize="10" fill="var(--ink-3)" textAnchor="end">
          填空
        </text>
        <text
          x="62"
          y="160"
          fontSize="13"
          fontWeight="700"
          fill="var(--terra-ink)"
          textAnchor="end"
        >
          主观题
        </text>
        <text x="62" y="174" fontSize="10" fill="var(--ink-3)" textAnchor="end">
          补全对话
        </text>
        <text x="62" y="186" fontSize="10" fill="var(--ink-3)" textAnchor="end">
          作文
        </text>
      </svg>
      <figcaption>
        在答卷上画一条横线，把<b className="is-sky">客观题</b>和
        <b className="is-terra">主观题</b>
        分开。线放在两部分之间的空白处，全班答卷都按这条线切开分别批改。
        <strong className="split-warn">
          注意：填空题也算客观题，要和涂卡一起划在线的上面。
        </strong>
      </figcaption>
    </figure>
  );
}
