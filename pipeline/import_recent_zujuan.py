"""把从试题网站抓取的近两月河南真题（raw_reading.json）转换成 build/recent_papers_reading.json 并下载配图。

用法: python import_recent_zujuan.py
"""
import hashlib
import json
import os
import re
import subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
RAW = os.path.join(ROOT, "真题", "试题网站_河南近两月真题_20270102", "raw_reading.json")
EXISTING = os.path.join(HERE, "build", "papers_reading.json")
IMG_OUT = os.path.join(HERE, "build", "reading_img")
OUT = os.path.join(HERE, "build", "recent_papers_reading.json")

IMG_TAG = re.compile(r"\[IMG:(https?://[^\]]+)\]")
OPT_MARKER = re.compile(r"^@@OPT_TABLE_(\d+)@@$")
Q_HEAD = re.compile(r"^(\d{1,2})\s*[.．、]\s*(.*)$")
INSTR_LINE = re.compile(
    r"^(?:根据(?:材料|短文|以上|下面)[^。]*[。:：]?|阅读下[面列][^。]*[。:：]?|请阅读[^。]*[。:：]?|从下面[^。]*[。:：]?)$"
)


def five_grams(body):
    words = re.findall(r"[A-Za-z]+", " ".join(body))
    if len(words) < 5:
        return set(), len(words)
    return {" ".join(words[k : k + 5]).lower() for k in range(len(words) - 4)}, len(words)


def download_img(url, pid, idx_box):
    ext = os.path.splitext(url.split("?")[0])[1].lower()
    if ext not in (".png", ".jpg", ".jpeg", ".webp", ".gif"):
        ext = ".png"
    idx_box[0] += 1
    fname = f"img{idx_box[0]}{ext}"
    out_dir = os.path.join(IMG_OUT, pid)
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, fname)
    if not os.path.exists(out_path) or os.path.getsize(out_path) < 100:
        subprocess.run(
            [
                "curl", "-fsSL", "--max-time", "15",
                "-H", "Referer: https://zujuan.xkw.com/",
                "-A", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
                "-o", out_path, url,
            ],
            check=True,
        )
    return f"[图:{pid}/{fname}]"


def parse_item(item, pid, img_idx):
    raw_lines = item["rawLines"]
    opt_tables = item["optTables"]
    is_restore = item["isRestore"]

    def replace_imgs(s):
        return IMG_TAG.sub(lambda m: download_img(m.group(1), pid, img_idx), s)

    if is_restore:
        if len(opt_tables) != 1:
            return None, f"五/六选五选项表数量={len(opt_tables)}"
        opts = {k: replace_imgs(v) for k, v in opt_tables[0].items() if v.strip()}
        if len(opts) < 5:
            return None, f"五/六选五选项不足({len(opts)})"
        body = []
        for l in raw_lines:
            if OPT_MARKER.match(l) or INSTR_LINE.match(l):
                continue
            if re.match(r"^根据材料内容", l):
                continue
            body.append(replace_imgs(l))
        # 从正文里找 ____N____ 空格编号
        btxt = "\n".join(body)
        blanks = sorted({int(x) for x in re.findall(r"_{2,}\s*(\d{1,2})\s*_{2,}", btxt)})
        if len(blanks) != 5:
            return None, f"五/六选五空数={len(blanks)}"
        qs = [{"no": None, "stem": "", "options": opts, "blanks": blanks}]
        return {"body": body, "questions": qs}, None

    # 阅读单选：每个 @@OPT_TABLE_i@@ 前面紧邻的行是题干
    marker_idxs = [i for i, l in enumerate(raw_lines) if OPT_MARKER.match(l)]
    if len(marker_idxs) != 5 or len(opt_tables) != 5:
        return None, f"单选题选项表数量={len(marker_idxs)}/{len(opt_tables)}"

    # 找第一题题干开始的行
    first_q_line = None
    for i in range(marker_idxs[0] - 1, -1, -1):
        if Q_HEAD.match(raw_lines[i]):
            first_q_line = i
            break
    if first_q_line is None:
        return None, "找不到第1题题干"

    body = []
    for l in raw_lines[:first_q_line]:
        if INSTR_LINE.match(l) or re.match(r"^根据(?:材料|短文)内容", l):
            continue
        body.append(replace_imgs(l))

    qs = []
    prev_end = first_q_line
    for ti, mi in enumerate(marker_idxs):
        seg = [l for l in raw_lines[prev_end:mi] if not INSTR_LINE.match(l)]
        prev_end = mi + 1
        if not seg:
            return None, f"第{ti+1}题缺题干"
        m = Q_HEAD.match(seg[0])
        if not m:
            return None, f"第{ti+1}题无题号:{seg[0][:30]}"
        no = int(m.group(1))
        stem = " ".join([m.group(2)] + seg[1:]).strip()
        stem = replace_imgs(stem)
        opts = {k: replace_imgs(v) for k, v in opt_tables[ti].items() if v.strip()}
        if len(opts) != 4:
            return None, f"Q{no}选项数={len(opts)}"
        qs.append({"no": no, "stem": stem, "options": opts})

    return {"body": body, "questions": qs}, None


def main():
    existing = json.load(open(EXISTING))
    seen_grams = []
    for p in existing:
        g, _ = five_grams(p["body"])
        if g:
            seen_grams.append(g)

    raw_papers = json.load(open(RAW))
    out = []
    dup_cnt = 0
    skip_cnt = 0
    for rp in raw_papers:
        pid = "zj" + hashlib.md5(rp["url"].encode()).hexdigest()[:6]
        img_idx = [0]
        kept_idx = 0
        for item in rp["items"]:
            parsed, err = parse_item(item, pid, img_idx)
            if err:
                skip_cnt += 1
                print(f"[SKIP] {rp['title']} -> {err}")
                continue
            g, nwords = five_grams(parsed["body"])
            if nwords < 50:
                skip_cnt += 1
                print(f"[SKIP] {rp['title']} -> 词数过少({nwords})")
                continue
            if any(len(g & og) > 0.5 * min(len(g), len(og)) for og in seen_grams):
                dup_cnt += 1
                continue
            seen_grams.append(g)
            aid = f"{pid}-{kept_idx}"
            kept_idx += 1
            parsed.update(
                id=aid,
                paper=rp["title"],
                kind=rp["kind"],
                year=rp["year"],
                date=rp["date"],
                source_url=rp["url"],
                words=nwords,
                hasImage=any("[图:" in x for x in parsed["body"] + [str(q) for q in parsed["questions"]]),
                answered=False,
            )
            out.append(parsed)

    json.dump(out, open(OUT, "w"), ensure_ascii=False, indent=1)
    print(f"\n导入完成：新增独立文章 {len(out)} 篇，去重跳过 {dup_cnt} 篇，格式不符跳过 {skip_cnt} 篇")
    from collections import Counter
    print("按类型:", Counter(p["kind"] for p in out))
    print("含图文章:", sum(p["hasImage"] for p in out))


if __name__ == "__main__":
    main()
