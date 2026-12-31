// Reads and immediately clears any file shared via the PWA Web Share Target (e.g. from WhatsApp).
const DB_NAME = 'tosif-os-share';
const STORE_NAME = 'pending';
const PENDING_KEY = 'latest';

function openShareDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function consumeSharedFile() {
  let db = null;
  try {
    db = await openShareDb();
    if (!db) return null;

    const payload = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(PENDING_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });

    if (payload) {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(PENDING_KEY);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    }

    return payload?.file instanceof File ? payload : null;
  } catch {
    return null;
  } finally {
    db?.close();
  }
}
