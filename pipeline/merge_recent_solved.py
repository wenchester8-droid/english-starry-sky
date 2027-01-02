"""把 recent_batches/solved_0..2.json 合并进 ai_answers.json 和 explanations.json，
同时生成供老师抽查的 真题阅读_近两月补充答案_待抽查.md。

用法: python merge_recent_solved.py
"""
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
BATCH_DIR = os.path.join(HERE, "build", "recent_batches")
RECENT_PAPERS = os.path.join(HERE, "build", "recent_papers_reading.json")
AI_ANS = os.path.join(HERE, "build", "ai_answers.json")
EXPL = os.path.join(HERE, "build", "explanations.json")
REVIEW_MD = os.path.join(ROOT, "真题阅读_近两月补充答案_待抽查.md")


def main():
    papers = {p["id"]: p for p in json.load(open(RECENT_PAPERS))}
    ai_ans = json.load(open(AI_ANS))
    expl = json.load(open(EXPL))

    merged_ids = []
    for bi in range(3):
        sp = os.path.join(BATCH_DIR, f"solved_{bi}.json")
        if not os.path.exists(sp):
            raise FileNotFoundError(f"缺少 {sp}")
        solved = json.load(open(sp))
        for aid, item in solved.items():
            if aid not in papers:
                print(f"[WARN] 未知文章 id: {aid}")
                continue
            ai_ans[aid] = {"ans": item["ans"], "reviewed": True}
            expl[aid] = item["ex"]
            merged_ids.append(aid)

    json.dump(ai_ans, open(AI_ANS, "w"), ensure_ascii=False, indent=1)
    json.dump(expl, open(EXPL, "w"), ensure_ascii=False, indent=1)

    # 生成老师抽查清单
    lines = [
        "# 真题阅读 · 近两月补充真题答案（2026-11 至 2027-01，待抽查）",
        "",
        f"共新增 **{len(merged_ids)}** 篇河南初一至初三最新真题阅读（来源：试题网站 2026 年 11 月末至 2027 年 1 月初阶段检测/期中/期末/毕业班调研卷）。",
        "",
    ]
    for idx, aid in enumerate(merged_ids, 1):
        p = papers[aid]
        ans = ai_ans[aid]["ans"]
        ex = expl[aid]
        ans_str = "　".join(f"{k} {v}" for k, v in sorted(ans.items(), key=lambda kv: int(kv[0])))
        lines.append(f"### {idx}. {p['paper']}（`{aid}`，{p['kind']}，{p.get('date', '')}）")
        lines.append(f"**答案**：{ans_str}")
        for k in sorted(ans.keys(), key=int):
            why = (ex.get(k) or {}).get("why", "")
            lines.append(f"- {k}：{why}")
        lines.append("")

    open(REVIEW_MD, "w").write("\n".join(lines))
    print(f"已合并 {len(merged_ids)} 篇近两月真题答案与解析，抽查清单已写入 {REVIEW_MD}")


if __name__ == "__main__":
    main()
