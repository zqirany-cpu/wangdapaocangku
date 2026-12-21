import { migrateDocument, type NotebookDocument } from "./model";
import { original } from "./settings";

export const legacyStorageKey = "day-miyoshi.field-notebook.v1";
const databaseName = "day-miyoshi.field-notebook";
function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("documents");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function loadNotebook(): Promise<NotebookDocument> {
  const response = await fetch('/api/notebook', { cache: 'no-store' });
  if (!response.headers.get('Content-Type')?.includes('application/json')) throw new Error('无法连接本地日记服务，请启动本地管理服务');
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  if (!Object.hasOwn(body, 'document')) throw new Error('本地日记服务返回了无效内容');
  if (body.document !== null) return migrateDocument(body.document);
  const db = await database();
  try {
    const saved = await new Promise<NotebookDocument | undefined>((resolve, reject) => {
      const request = db.transaction("documents").objectStore("documents").get("current");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    if (saved !== undefined) return migrateDocument(saved);
    const legacy = localStorage.getItem(legacyStorageKey);
    return migrateDocument(legacy === null ? original : JSON.parse(legacy));
  } finally { db.close(); }
}
export async function saveNotebook(document: NotebookDocument): Promise<NotebookDocument> {
  const response = await fetch('/api/notebook', {
    method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Folio-Admin': '1' },
    body: JSON.stringify({ document }),
  });
  if (!response.headers.get('Content-Type')?.includes('application/json')) throw new Error('无法连接本地日记服务，日记尚未保存');
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  if (!body.document) throw new Error('本地日记服务没有返回已保存的内容');
  return migrateDocument(body.document);
}
