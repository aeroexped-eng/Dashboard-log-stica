import type { CompactDataset, ImportHistoryEntry } from './types.ts';

const DB_NAME = 'logistics_dashboard_db';
const DB_VERSION = 1;
const STORE_DATASET = 'dataset';
const STORE_HISTORY = 'history';
const ACTIVE_KEY = 'active_uploaded_dataset';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível neste navegador.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DATASET)) {
        db.createObjectStore(STORE_DATASET);
      }
      if (!db.objectStoreNames.contains(STORE_HISTORY)) {
        db.createObjectStore(STORE_HISTORY, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveUploadedDataset(dataset: CompactDataset): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_DATASET, STORE_HISTORY], 'readwrite');
    tx.objectStore(STORE_DATASET).put(dataset, ACTIVE_KEY);

    const entry: ImportHistoryEntry = {
      id: dataset.meta.id,
      filename: dataset.meta.filename,
      importedAt: dataset.meta.importedAt,
      totalRows: dataset.meta.totalRows,
      formatDetected: dataset.meta.formatDetected,
      cidadesSemTipo: dataset.pendencies.cidadesSemTipo.length,
      representantesSemDePara: dataset.pendencies.representantesSemDePara.length,
      notasSemPrazo: dataset.pendencies.notasSemPrazo,
    };
    tx.objectStore(STORE_HISTORY).put(entry);

    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function loadUploadedDataset(): Promise<CompactDataset | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_DATASET, 'readonly');
      const req = tx.objectStore(STORE_DATASET).get(ACTIVE_KEY);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as CompactDataset | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return null;
  }
}

export async function clearUploadedDataset(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_DATASET, 'readwrite');
      tx.objectStore(STORE_DATASET).delete(ACTIVE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // ignore storage errors on private browsing
  }
}

export async function loadImportHistory(): Promise<ImportHistoryEntry[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_HISTORY, 'readonly');
      const req = tx.objectStore(STORE_HISTORY).getAll();
      req.onsuccess = () => {
        db.close();
        const items = (req.result as ImportHistoryEntry[]) ?? [];
        items.sort((a, b) => b.importedAt.localeCompare(a.importedAt));
        resolve(items);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return [];
  }
}
