/**
 * History Store - IndexedDB-based persistent storage for query history
 * Stores user queries, responses, and thumbnail images of generated models
 */

const DB_NAME = 'racer-garage-history';
const DB_VERSION = 1;
const STORE_NAME = 'generations';

let db = null;

/**
 * Initialize the IndexedDB database
 */
export async function initHistoryStore() {
  if (db) return db;

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      console.error('Failed to open history database:', request.error);
      reject(request.error);
    };

    request.onsuccess = () => {
      db = request.result;
      resolve(db);
    };

    request.onupgradeneeded = (event) => {
      const database = event.target.result;

      // Create the generations store
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, {
          keyPath: 'id',
          autoIncrement: true
        });

        // Create indexes for querying
        store.createIndex('timestamp', 'timestamp', { unique: false });
        store.createIndex('type', 'type', { unique: false });
        store.createIndex('skill', 'skill', { unique: false });
      }
    };
  });
}

/**
 * Add a history entry
 * @param {Object} entry - History entry data
 * @param {string} entry.query - User's original query
 * @param {string} entry.response - Assistant's response message
 * @param {string} entry.type - Type of generation (model, part, etc.)
 * @param {string} entry.skill - Skill used for generation
 * @param {Object} entry.result - Result data from skill execution
 * @param {string} entry.thumbnail - Base64 encoded thumbnail image
 * @param {number} entry.elapsedMs - Time taken in milliseconds
 * @returns {Promise<number>} - The ID of the new entry
 */
export async function addHistoryEntry(entry) {
  await initHistoryStore();

  const record = {
    query: entry.query,
    response: entry.response,
    type: entry.type || 'unknown',
    skill: entry.skill || 'unknown',
    result: entry.result || null,
    thumbnail: entry.thumbnail || null,
    elapsedMs: entry.elapsedMs || 0,
    timestamp: Date.now(),
    modelPath: entry.result?.path || null,
    modelName: entry.result?.name || null,
    bounds: entry.result?.bounds || null
  };

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.add(record);

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Get all history entries, sorted by timestamp (newest first)
 * @param {number} limit - Maximum number of entries to return
 * @returns {Promise<Array>} - Array of history entries
 */
export async function getHistory(limit = 50) {
  await initHistoryStore();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const index = store.index('timestamp');
    const request = index.openCursor(null, 'prev'); // Descending order

    const entries = [];
    request.onsuccess = (event) => {
      const cursor = event.target.result;
      if (cursor && entries.length < limit) {
        entries.push(cursor.value);
        cursor.continue();
      } else {
        resolve(entries);
      }
    };

    request.onerror = () => reject(request.error);
  });
}

/**
 * Get a single history entry by ID
 * @param {number} id - Entry ID
 * @returns {Promise<Object>} - History entry
 */
export async function getHistoryEntry(id) {
  await initHistoryStore();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.get(id);

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Delete a history entry
 * @param {number} id - Entry ID
 * @returns {Promise<void>}
 */
export async function deleteHistoryEntry(id) {
  await initHistoryStore();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.delete(id);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

/**
 * Clear all history
 * @returns {Promise<void>}
 */
export async function clearHistory() {
  await initHistoryStore();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.clear();

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

/**
 * Get history entries by type
 * @param {string} type - Entry type (model, part, etc.)
 * @param {number} limit - Maximum number of entries
 * @returns {Promise<Array>}
 */
export async function getHistoryByType(type, limit = 50) {
  await initHistoryStore();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const index = store.index('type');
    const request = index.getAll(type, limit);

    request.onsuccess = () => {
      // Sort by timestamp descending
      const entries = request.result.sort((a, b) => b.timestamp - a.timestamp);
      resolve(entries);
    };
    request.onerror = () => reject(request.error);
  });
}

/**
 * Get count of history entries
 * @returns {Promise<number>}
 */
export async function getHistoryCount() {
  await initHistoryStore();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.count();

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Export history as JSON
 * @returns {Promise<string>} - JSON string of all history
 */
export async function exportHistory() {
  const entries = await getHistory(1000);
  return JSON.stringify(entries, null, 2);
}

/**
 * Import history from JSON
 * @param {string} json - JSON string of history entries
 * @returns {Promise<number>} - Number of entries imported
 */
export async function importHistory(json) {
  await initHistoryStore();

  const entries = JSON.parse(json);
  let imported = 0;

  for (const entry of entries) {
    delete entry.id; // Remove ID so new ones are assigned
    await addHistoryEntry(entry);
    imported++;
  }

  return imported;
}
