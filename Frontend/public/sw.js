// TOSIF OS service worker — Web Share Target handler for importing files from WhatsApp/other apps.
// Intentionally does NOT cache API responses or private document bytes.
const DB_NAME = 'tosif-os-share';
const STORE_NAME = 'pending';
const PENDING_KEY = 'latest';

function openShareDb() {
  return new Promise((resolve, reject) => {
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

async function saveSharedPayload(payload) {
  const db = await openShareDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(payload, PENDING_KEY);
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

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method === 'POST' && url.pathname === '/os/documents/share') {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const files = formData.getAll('file').filter((entry) => entry instanceof File);
          const file = files[0] || null;
          if (file) {
            await saveSharedPayload({
              file,
              title: String(formData.get('title') || '').trim(),
              text: String(formData.get('text') || '').trim(),
              createdAt: Date.now(),
            });
            return Response.redirect('/os/documents?shared=1', 303);
          }
        } catch {
          // Fall through to clean Documents page redirect.
        }
        return Response.redirect('/os/documents', 303);
      })()
    );
  }
});
