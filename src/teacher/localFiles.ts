/* 学生答卷 PDF 存在老师这台电脑的浏览器里（IndexedDB），不上传服务器：
   批改时从这里切图发给云端；复核时从这里取原图给老师看。换电脑就要重新选一次 PDF。 */

import { CLOUD_ENV } from "../lib/cloud";

import { LOCAL_GRADING } from "./mode";

const localSheetUrl = (exam: string, cls: string) => "/local-grading/sheet?" + new URLSearchParams({ exam, cls });

const sessionFiles = new Map<string, File>();
const DB = "qishang-teacher";
const STORE = "sheets";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const r = fn(db.transaction(STORE, mode).objectStore(STORE));
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export const sheetKey = (examId: string, cls: string) => `${examId}:${cls}`;

export async function saveSheet(examId: string, cls: string, file: File) {
  if (LOCAL_GRADING) {
    const response = await fetch(localSheetUrl(examId, cls), {
      method: "PUT",
      headers: { "content-type": "application/pdf" },
      body: file,
    });
    if (!response.ok) throw new Error("本机答卷保存失败");
    return;
  }
  if (!CLOUD_ENV) {
    sessionFiles.set(sheetKey(examId, cls), file);
    return;
  }
  try {
    await tx("readwrite", (s) => s.put(file, sheetKey(examId, cls)));
  } catch {
    /* 隐私模式存不了：这次批改照常，复核时要重新选 PDF */
  }
}

export async function loadSheet(
  examId: string,
  cls: string,
): Promise<File | null> {
  if (LOCAL_GRADING) {
    const response = await fetch(localSheetUrl(examId, cls));
    if (response.status === 404) return null;
    if (!response.ok) throw new Error("本机答卷读取失败");
    return new File([await response.blob()], "答卷.pdf", { type: "application/pdf" });
  }
  if (!CLOUD_ENV) return sessionFiles.get(sheetKey(examId, cls)) ?? null;
  try {
    return (
      ((await tx("readonly", (s) => s.get(sheetKey(examId, cls)))) as
        File | undefined) ?? null
    );
  } catch {
    return null;
  }
}
