/* 在浏览器里读老师上传的试卷 / 答案：Word 取文字；PDF 有文字层就取文字，扫描件（没文字）就把页面转成图片给模型看。
   文件不上传到服务器，只把读出来的文字（或页面图片）交给云函数整理题目表。 */
import type { PDFDocumentProxy } from "pdfjs-dist";

export interface DocContent {
  name: string;
  text: string;
  /** 扫描版 PDF 的页面图片（JPEG base64） */
  images: string[];
}

/** 扫描件最多送这么多页给模型 */
const MAX_PAGES = 10;

let pdfjs: Promise<typeof import("pdfjs-dist")> | null = null;
export function loadPdfjs() {
  pdfjs ??= (async () => {
    const lib = await import("pdfjs-dist");
    const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    lib.GlobalWorkerOptions.workerSrc = worker.default;
    return lib;
  })();
  return pdfjs;
}

/** 读文件，边读边报进度（0–1）：大文件读得慢时给老师看进度条 */
export function readWithProgress(
  file: File,
  onProgress: (p: number) => void,
): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    r.onload = () => resolve(r.result as ArrayBuffer);
    r.onerror = () => reject(r.error);
    r.readAsArrayBuffer(file);
  });
}

export async function openPdf(file: File): Promise<PDFDocumentProxy> {
  const lib = await loadPdfjs();
  return lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
    .promise;
}

/** 把 PDF 某一页（从 1 开始）画成 JPEG；clip 是上下范围（0–1），不给就是整页 */
export async function pageToJpeg(
  doc: PDFDocumentProxy,
  n: number,
  width = 1400,
  clip?: [number, number],
): Promise<string> {
  const out = await pageToCanvas(doc, n, width, clip);
  return out.toDataURL("image/jpeg", 0.85).split(",")[1];
}

/** 把 PDF 某一页画到画布上（涂卡识别直接读像素） */
export async function pageToCanvas(
  doc: PDFDocumentProxy,
  n: number,
  width: number,
  clip?: [number, number],
): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: width / base.width });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  let out = canvas;
  if (clip) {
    const top = Math.round(clip[0] * canvas.height);
    const h = Math.max(1, Math.round((clip[1] - clip[0]) * canvas.height));
    out = document.createElement("canvas");
    out.width = canvas.width;
    out.height = h;
    out
      .getContext("2d")!
      .drawImage(canvas, 0, top, canvas.width, h, 0, 0, canvas.width, h);
  }
  return out;
}

async function readPdf(file: File): Promise<DocContent> {
  const doc = await openPdf(file);
  const pages: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const tc = await (await doc.getPage(n)).getTextContent();
    pages.push(
      tc.items
        .map((i) => ("str" in i ? i.str + (i.hasEOL ? "\n" : " ") : ""))
        .join(""),
    );
  }
  const text = pages.join("\n\n").trim();
  // 平均每页不到 80 个字，多半是扫描件：转图片
  if (text.replace(/\s/g, "").length < 80 * doc.numPages) {
    const images: string[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES); n++)
      images.push(await pageToJpeg(doc, n, 1200));
    return { name: file.name, text: "", images };
  }
  return { name: file.name, text, images: [] };
}

async function readDocx(file: File): Promise<DocContent> {
  const mammoth = await import("mammoth/mammoth.browser.js");
  const r = await mammoth.extractRawText({
    arrayBuffer: await file.arrayBuffer(),
  });
  return { name: file.name, text: r.value.trim(), images: [] };
}

export async function readDoc(file: File): Promise<DocContent> {
  const n = file.name.toLowerCase();
  if (n.endsWith(".pdf")) return readPdf(file);
  if (n.endsWith(".docx")) return readDocx(file);
  if (n.endsWith(".doc"))
    throw new Error("老版本的 .doc 读不了，请在 Word 里「另存为」.docx 再上传");
  throw new Error("只支持 Word（.docx）和 PDF");
}
