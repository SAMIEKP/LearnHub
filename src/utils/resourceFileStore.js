const DATABASE_NAME = 'learnhub-local-files';
const STORE_NAME = 'resources';
const MAX_RESOURCE_SIZE_BYTES = 100 * 1024 * 1024;

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error('Local file storage is unavailable in this browser.'));
      return;
    }

    const request = window.indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Unable to open local file storage.'));
  });
}

function createId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `file-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export async function saveResourceFile(file) {
  if (!file || typeof file.name !== 'string' || typeof file.size !== 'number') {
    throw new Error('Choose a resource file to upload.');
  }
  if (file.size > MAX_RESOURCE_SIZE_BYTES) {
    throw new Error('Choose a file smaller than 100 MB.');
  }

  const database = await openDatabase();
  const id = createId();
  await new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).put({ id, file });
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(new Error('Unable to save this file in local storage.'));
    transaction.onabort = () => reject(new Error('Saving this file was interrupted.'));
  });
  database.close();
  return id;
}

export async function getResourceFile(id) {
  const database = await openDatabase();
  const file = await new Promise((resolve, reject) => {
    const request = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(id);
    request.onsuccess = () => resolve(request.result?.file || null);
    request.onerror = () => reject(new Error('Unable to open the saved resource file.'));
  });
  database.close();
  return file;
}
