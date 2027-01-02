"""真题阅读数据校验器：检查每篇文章是否完整、无乱序/OCR乱码、图片有效、解析与原文标黄齐全。

可作为模块被 build_reading_web.py 调用（自动拦截不合格文章），也可独立运行校验 web/public/data/reading.json。
用法: python validate_reading.py [reading.json路径]
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
WEB_PUBLIC = os.path.join(ROOT, "web", "public")

IMG_RE = re.compile(r"\[图:([^\]]+)\]")
BLANK_RE = re.compile(r"(?:^|\s{2,}|_{2,}|[（(]\s*)(\d{1,2})(?=\s{2,}|_{2,}|\s*[)）]|\s*$)[)）]?")
LEGIT_PARENS = {
    "AI", "UK", "US", "UN", "TV", "PC", "CD", "ID", "VR", "AR", "SAD", "COFM",
    "DIY", "GPS", "DNA", "RNA", "WHO", "BBC", "NBA", "CBA", "UFO", "VIP", "ATM",
    "FAQ", "PDF", "LED", "LCD", "APP", "SOS", "CEO", "PET", "PE", "IT", "HSK",
    "PM", "AM", "USA", "RMB", "USD", "MRI", "ICU", "EQ", "IQ", "BC", "AD", "II",
    "III", "IV", "UAE", "WWF", "ICRC", "CCTV", "KFC", "UNESCO", "NASA", "EU",
    "GDP", "CPI", "ISO", "WIFI", "WI-FI", "CPU", "GPU", "USB", "DVD", "VCD",
    "WTO", "NGO", "MBTI", "STEM", "MP3", "3D", "5G", "A", "B", "C", "D", "E",
    "F", "G", "I", "V", "X", "N", "S", "W", "O2", "H2", "CO2", "CO", "PH",
    "S", "ES", "ED", "ING", "OR", "AND", "AN", "THE", "CM", "MM", "KM", "KG",
    "ML", "M", "G", "MIN", "HR", "HRS", "YR", "YRS", "OZ", "LB", "LBS", "FT",
    "MONEY",
}


def find_ocr_gloss_errors(text):
    """检测扫描件 OCR 把中文注释识别成的无意义英文/符号括号，如 (FE)、(DE)、(02-P)、(K)、(!)、(lil)、(W T)、(FIT)。"""
    bad = []
    for m in re.finditer(r"[a-z]+\s+\(([^()]{1,10})\)", text):
        g = m.group(1).strip()
        if re.search(r"[\u4e00-\u9fff]", g):
            continue
        if g.upper() in LEGIT_PARENS:
            continue
        if re.fullmatch(r"\d+(?:st|nd|rd|th)?|\d+\s*(?:oz|cm|mm|km|kg|ml|m|g|min|hrs?|yrs?|%)|[¥$£€]\s*\d+[^()]*", g, re.I):
            continue
        if re.fullmatch(r"e\.g\.|etc\.|p\.m\.|a\.m\.|No\.\s*\d+|s'", g, re.I):
            continue
        # 典型 OCR 乱码：含 !/?、数字-字母、单个字母、全大写短串、或像 lil / W T 这种无意义串
        if re.search(r"[!?@#$%^&*_=+]|^\d+-[A-Z]$|^[A-Z]\s+[A-Z]$", g) or g in {"FE", "DE", "K", "lil", "FIT", "W T"}:
            bad.append(f"({g})")
    return bad


def count_mid_sentence_breaks(body):
    """检测 PDF/扫描件按行硬切或双栏交错：行尾为小写字母/逗号且行长较短的非图片行数量。"""
    n = 0
    for i in range(len(body) - 1):
        l1 = body[i].strip()
        l2 = body[i + 1].strip()
        if l1 and l2 and not l1.startswith("[图:") and len(l1) < 85 and re.search(r"[a-z,]$", l1):
            n += 1
    return n


def ev_in_body(ev, body):
    """检查 ev 是否逐字出现在正文某一行内（且不跨越 [图:...] 标记），与前端 renderLine/renderMarked 一致。"""
    if not ev:
        return False
    for line in body:
        parts = IMG_RE.split(line)
        for idx, part in enumerate(parts):
            if idx % 2 == 0 and ev in part:
                return True
    return False


def validate_article(a, public_dir=WEB_PUBLIC, strict_ev=True):
    """校验单篇文章，返回 (errors, warnings)。errors 非空表示不合格应下架或修复。"""
    errors = []
    warnings = []
    body = a.get("body") or []
    qs = a.get("qs") or []
    btxt = "\n".join(body)

    if not body:
        errors.append("正文为空")
        return errors, warnings

    # 1. 题数与题号连续性
    pts = sum(len(q["blanks"]) if q.get("six") else 1 for q in qs)
    if pts != 5:
        errors.append(f"题数不是5道({pts})")

    nums = []
    for q in qs:
        if q.get("six"):
            blanks = q.get("blanks") or []
            opts = q.get("opts") or []
            nums.extend(blanks)
            if len(blanks) != 5:
                errors.append(f"六选五空数不对({len(blanks)})")
            if len(opts) < 5:
                errors.append(f"六选五选项不足({len(opts)})")
            opt_keys = {k for k, _ in opts}
            found_blanks = set()
            for line in body:
                for m in BLANK_RE.finditer(line):
                    found_blanks.add(int(m.group(1)))
            for b in blanks:
                if b not in found_blanks:
                    errors.append(f"六选五正文缺空{b}")
                ans = (q.get("ans") or {}).get(str(b))
                if not ans or ans not in opt_keys:
                    errors.append(f"六选五空{b}答案无效({ans})")
                ex = (q.get("ex") or {}).get(str(b)) or {}
                if not (ex.get("why") or "").strip():
                    errors.append(f"六选五空{b}缺解析why")
                ev = (ex.get("ev") or "").strip()
                if strict_ev and not ev:
                    errors.append(f"六选五空{b}缺原文依据ev")
                elif ev and not ev_in_body(ev, body):
                    errors.append(f"六选五空{b}的ev在正文找不到")
            for k, v in opts:
                if not v.strip():
                    errors.append(f"六选五选项{k}为空")
        else:
            n = q.get("n")
            nums.append(n)
            stem = (q.get("stem") or "").strip()
            opts = q.get("opts") or []
            if len(stem) < 8:
                errors.append(f"Q{n}题干过短")
            if len(opts) != 4:
                errors.append(f"Q{n}选项不是4个({len(opts)})")
            vals = [v.strip() for _, v in opts]
            if any(not v for v in vals):
                errors.append(f"Q{n}有空选项")
            if len(set(vals)) < len(vals):
                errors.append(f"Q{n}有重复选项")
            opt_keys = {k for k, _ in opts}
            if q.get("ans") not in opt_keys:
                errors.append(f"Q{n}答案无效({q.get('ans')})")
            if "▲" in stem and "▲" not in btxt:
                errors.append(f"Q{n}问▲但正文无▲")
            ex = q.get("ex") or {}
            if not (ex.get("why") or "").strip():
                errors.append(f"Q{n}缺解析why")
            ev = (ex.get("ev") or "").strip()
            if ev and not ev_in_body(ev, body):
                errors.append(f"Q{n}的ev在正文找不到")
            elif strict_ev and not ev:
                # 若正文包含海报/图表图片且解析明确指出信息在图里，记作 warning；纯文本题缺 ev 则报错
                if "[图:" in btxt and any(kw in (ex.get("why") or "") for kw in ("图里", "图片", "海报")):
                    warnings.append(f"Q{n}依据在图片中(ev为空)")
                else:
                    errors.append(f"Q{n}缺原文依据ev")

    if nums and nums != list(range(min(nums), min(nums) + len(nums))):
        errors.append(f"题号不连续({nums})")

    # 2. 图表缺失检查
    if re.search(r"\bDiagram\s*[IⅠ12]\b|\bChart\s*[12]\b", btxt) and "[图:" not in btxt:
        errors.append("正文提到Diagram/Chart但缺图")

    # 3. 图片存在且有效
    for rel in IMG_RE.findall(json.dumps({"body": body, "qs": qs}, ensure_ascii=False)):
        fp = os.path.join(public_dir, rel)
        if not os.path.exists(fp):
            errors.append(f"缺图:{rel}")
        elif os.path.getsize(fp) < 100:
            errors.append(f"图片过小:{rel}")

    # 4. OCR 乱码注释与扫描件双栏交错/硬断行
    ocr_bad = find_ocr_gloss_errors(btxt)
    if ocr_bad:
        errors.append(f"OCR乱码注释:{','.join(ocr_bad[:4])}")
    mid_breaks = count_mid_sentence_breaks(body)
    if mid_breaks >= 8 and len(body) >= 18:
        errors.append(f"疑似扫描件双栏乱序/硬断行({mid_breaks}/{len(body)})")

    # 5. 私有区乱码符号 & 题面中文残留 & 明显词间粘连（新增/新抓取文章易出现）
    if re.search(r"[\ue000-\uf8ff]", btxt):
        errors.append("正文含私有区乱码符号")
    if re.search(r"(?:根据材料内容选择最佳答案|阅读下面[^。]*。|请你$|^素材改编自)", btxt, re.M):
        errors.append("正文残留题面中文说明")
    known_camel = {
        "WeChat", "YouTube", "TikTok", "Alipay", "PowerPoint", "StarQuest",
        "MacBook", "McDonald", "McDonalds", "iPhone", "iPad", "eBook", "OpenAI",
        "ChatGPT", "DeepSeek", "WhatsApp", "LinkedIn", "GitHub", "PlayStation",
        "WordPress", "JavaScript", "TypeScript", "eBay", "PayPal", "Duolingo",
        "RedBull", "FaceTime", "AirPods", "SmartWatch", "YouKu", "BiliBili",
    }
    glued = [m.group(0) for m in re.finditer(r"\b[a-z]{3,}[A-Z][a-z]{2,}\b", btxt) if m.group(0) not in known_camel]
    if glued and str(a.get("id", "")).startswith("zj"):
        errors.append(f"正文疑似词间粘连:{','.join(glued[:4])}")
    elif glued:
        warnings.append(f"存量正文疑似粘连:{','.join(glued[:3])}")

    return errors, warnings


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(WEB_PUBLIC, "data", "reading.json")
    data = json.load(open(path))
    arts = data["articles"]
    bad = 0
    warn_cnt = 0
    for a in arts:
        errs, warns = validate_article(a, strict_ev=True)
        if errs:
            bad += 1
            print(f"[FAIL] {a['id']} | {a['src']} -> {'; '.join(errs)}")
        if warns:
            warn_cnt += len(warns)
    print(f"\n校验完成：共 {len(arts)} 篇，不合格 {bad} 篇，图片依据提醒 {warn_cnt} 题")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
