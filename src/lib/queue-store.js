/**
 * Queue Store - IndexedDB-based persistent storage for prompt queue
 * Stores pending prompts with estimated completion times
 */

const DB_NAME = 'racer-garage-queue';
const DB_VERSION = 1;
const QUEUE_STORE = 'queue';
const STATS_STORE = 'stats';

let db = null;

/**
 * Initialize the IndexedDB database
 */
export async function initQueueStore() {
  if (db) return db;

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      console.error('Failed to open queue database:', request.error);
      reject(request.error);
    };

    request.onsuccess = () => {
      db = request.result;
      resolve(db);
    };

    request.onupgradeneeded = (event) => {
      const database = event.target.result;

      // Create the queue store
      if (!database.objectStoreNames.contains(QUEUE_STORE)) {
        const store = database.createObjectStore(QUEUE_STORE, {
          keyPath: 'id',
          autoIncrement: true
        });
        store.createIndex('status', 'status', { unique: false });
        store.createIndex('position', 'position', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }

      // Create stats store for response time tracking
      if (!database.objectStoreNames.contains(STATS_STORE)) {
        database.createObjectStore(STATS_STORE, { keyPath: 'key' });
      }
    };
  });
}

/**
 * Queue item statuses
 */
export const QueueStatus = {
  PENDING: 'pending',
  PROCESSING: 'processing',
  PAUSED: 'paused',
  COMPLETED: 'completed',
  FAILED: 'failed',
  CANCELLED: 'cancelled'
};

/**
 * Add a prompt to the queue
 * @param {Object} item - Queue item data
 * @param {string} item.prompt - The user's prompt
 * @param {string} item.type - Type of request (chat, direct-command)
 * @returns {Promise<number>} - The ID of the new queue item
 */
export async function addToQueue(item) {
  await initQueueStore();

  // Get current max position
  const queue = await getQueue();
  const maxPosition = queue.reduce((max, q) => Math.max(max, q.position || 0), 0);

  const record = {
    prompt: item.prompt,
    type: item.type || 'chat',
    status: QueueStatus.PENDING,
    position: maxPosition + 1,
    createdAt: Date.now(),
    startedAt: null,
    completedAt: null,
    estimatedMs: await estimateCompletionTime(item.prompt),
    error: null
  };

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([QUEUE_STORE], 'readwrite');
    const store = transaction.objectStore(QUEUE_STORE);
    const request = store.add(record);

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Get all queue items (excluding completed/cancelled)
 * @returns {Promise<Array>} - Array of queue items sorted by position
 */
export async function getQueue() {
  await initQueueStore();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([QUEUE_STORE], 'readonly');
    const store = transaction.objectStore(QUEUE_STORE);
    const request = store.getAll();

    request.onsuccess = () => {
      const items = request.result
        .filter(item => ![QueueStatus.COMPLETED, QueueStatus.CANCELLED].includes(item.status))
        .sort((a, b) => a.position - b.position);
      resolve(items);
    };
    request.onerror = () => reject(request.error);
  });
}

/**
 * Get the next pending item in the queue
 * @returns {Promise<Object|null>} - Next pending queue item or null
 */
export async function getNextPending() {
  const queue = await getQueue();
  return queue.find(item => item.status === QueueStatus.PENDING) || null;
}

/**
 * Get currently processing item
 * @returns {Promise<Object|null>} - Currently processing item or null
 */
export async function getProcessingItem() {
  const queue = await getQueue();
  return queue.find(item => item.status === QueueStatus.PROCESSING) || null;
}

/**
 * Update a queue item
 * @param {number} id - Queue item ID
 * @param {Object} updates - Fields to update
 */
export async function updateQueueItem(id, updates) {
  await initQueueStore();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([QUEUE_STORE], 'readwrite');
    const store = transaction.objectStore(QUEUE_STORE);
    const getRequest = store.get(id);

    getRequest.onsuccess = () => {
      const item = getRequest.result;
      if (!item) {
        reject(new Error('Queue item not found'));
        return;
      }

      const updated = { ...item, ...updates };
      const putRequest = store.put(updated);

      putRequest.onsuccess = () => resolve(updated);
      putRequest.onerror = () => reject(putRequest.error);
    };

    getRequest.onerror = () => reject(getRequest.error);
  });
}

/**
 * Mark item as processing
 */
export async function markProcessing(id) {
  return updateQueueItem(id, {
    status: QueueStatus.PROCESSING,
    startedAt: Date.now()
  });
}

/**
 * Mark item as completed
 */
export async function markCompleted(id) {
  const item = await updateQueueItem(id, {
    status: QueueStatus.COMPLETED,
    completedAt: Date.now()
  });

  // Record the actual time for future estimates
  if (item.startedAt) {
    const actualMs = item.completedAt - item.startedAt;
    await recordResponseTime(item.prompt, actualMs);
  }

  return item;
}

/**
 * Mark item as failed
 */
export async function markFailed(id, error) {
  return updateQueueItem(id, {
    status: QueueStatus.FAILED,
    completedAt: Date.now(),
    error: error?.message || String(error)
  });
}

/**
 * Pause a queue item
 */
export async function pauseItem(id) {
  return updateQueueItem(id, { status: QueueStatus.PAUSED });
}

/**
 * Resume a paused item
 */
export async function resumeItem(id) {
  return updateQueueItem(id, { status: QueueStatus.PENDING });
}

/**
 * Cancel a queue item
 */
export async function cancelItem(id) {
  return updateQueueItem(id, {
    status: QueueStatus.CANCELLED,
    completedAt: Date.now()
  });
}

/**
 * Remove a queue item completely
 */
export async function removeItem(id) {
  await initQueueStore();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([QUEUE_STORE], 'readwrite');
    const store = transaction.objectStore(QUEUE_STORE);
    const request = store.delete(id);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

/**
 * Reorder queue items
 * @param {number} id - ID of item to move
 * @param {number} newPosition - New position (1-based)
 */
export async function reorderItem(id, newPosition) {
  await initQueueStore();

  const queue = await getQueue();
  const item = queue.find(q => q.id === id);
  if (!item) return;

  const oldPosition = item.position;
  if (oldPosition === newPosition) return;

  // Adjust positions of other items
  const updates = [];

  if (newPosition < oldPosition) {
    // Moving up: increment positions of items between new and old
    for (const q of queue) {
      if (q.position >= newPosition && q.position < oldPosition && q.id !== id) {
        updates.push({ id: q.id, position: q.position + 1 });
      }
    }
  } else {
    // Moving down: decrement positions of items between old and new
    for (const q of queue) {
      if (q.position > oldPosition && q.position <= newPosition && q.id !== id) {
        updates.push({ id: q.id, position: q.position - 1 });
      }
    }
  }

  updates.push({ id, position: newPosition });

  // Apply all updates
  for (const update of updates) {
    await updateQueueItem(update.id, { position: update.position });
  }
}

/**
 * Move item up in queue
 */
export async function moveUp(id) {
  const queue = await getQueue();
  const item = queue.find(q => q.id === id);
  if (!item || item.position <= 1) return;

  // Can't move past a processing item
  const processingItem = queue.find(q => q.status === QueueStatus.PROCESSING);
  if (processingItem && item.position <= processingItem.position + 1) return;

  await reorderItem(id, item.position - 1);
}

/**
 * Move item down in queue
 */
export async function moveDown(id) {
  const queue = await getQueue();
  const item = queue.find(q => q.id === id);
  const maxPosition = Math.max(...queue.map(q => q.position));
  if (!item || item.position >= maxPosition) return;

  await reorderItem(id, item.position + 1);
}

// ===== Response Time Estimation =====

/**
 * Record a response time for estimation
 */
async function recordResponseTime(prompt, actualMs) {
  await initQueueStore();

  // Get existing stats
  const stats = await getResponseTimeStats();

  // Categorize by prompt complexity (word count ranges)
  const wordCount = prompt.split(/\s+/).length;
  const category = wordCount < 10 ? 'short' : wordCount < 30 ? 'medium' : 'long';

  // Update rolling average (keep last 20 samples per category)
  if (!stats.samples[category]) {
    stats.samples[category] = [];
  }
  stats.samples[category].push(actualMs);
  if (stats.samples[category].length > 20) {
    stats.samples[category].shift();
  }

  // Also track overall average
  stats.samples.all = stats.samples.all || [];
  stats.samples.all.push(actualMs);
  if (stats.samples.all.length > 50) {
    stats.samples.all.shift();
  }

  await saveResponseTimeStats(stats);
}

/**
 * Get response time statistics
 */
async function getResponseTimeStats() {
  await initQueueStore();

  return new Promise((resolve) => {
    const transaction = db.transaction([STATS_STORE], 'readonly');
    const store = transaction.objectStore(STATS_STORE);
    const request = store.get('response_times');

    request.onsuccess = () => {
      resolve(request.result || { key: 'response_times', samples: {} });
    };
    request.onerror = () => {
      resolve({ key: 'response_times', samples: {} });
    };
  });
}

/**
 * Save response time statistics
 */
async function saveResponseTimeStats(stats) {
  await initQueueStore();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STATS_STORE], 'readwrite');
    const store = transaction.objectStore(STATS_STORE);
    const request = store.put(stats);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

/**
 * Estimate completion time for a prompt
 * @param {string} prompt - The prompt text
 * @returns {Promise<number>} - Estimated milliseconds
 */
export async function estimateCompletionTime(prompt) {
  const stats = await getResponseTimeStats();

  const wordCount = prompt.split(/\s+/).length;
  const category = wordCount < 10 ? 'short' : wordCount < 30 ? 'medium' : 'long';

  // Try category-specific estimate first
  if (stats.samples[category] && stats.samples[category].length >= 3) {
    const avg = stats.samples[category].reduce((a, b) => a + b, 0) / stats.samples[category].length;
    return Math.round(avg);
  }

  // Fall back to overall average
  if (stats.samples.all && stats.samples.all.length >= 3) {
    const avg = stats.samples.all.reduce((a, b) => a + b, 0) / stats.samples.all.length;
    return Math.round(avg);
  }

  // Default estimate based on typical C3D generation times (2-5 minutes)
  // Shorter prompts tend to be faster
  const defaults = {
    short: 120000,  // 2 minutes
    medium: 180000, // 3 minutes
    long: 240000    // 4 minutes
  };
  return defaults[category];
}

/**
 * Get estimated wait time for a position in queue
 * @param {number} position - Position in queue (1-based)
 * @returns {Promise<number>} - Estimated wait in milliseconds
 */
export async function estimateWaitTime(position) {
  const queue = await getQueue();
  let totalWait = 0;

  for (const item of queue) {
    if (item.position < position) {
      if (item.status === QueueStatus.PROCESSING && item.startedAt) {
        // For processing item, estimate remaining time
        const elapsed = Date.now() - item.startedAt;
        const remaining = Math.max(0, (item.estimatedMs || 180000) - elapsed);
        totalWait += remaining;
      } else if (item.status === QueueStatus.PENDING) {
        totalWait += item.estimatedMs || 180000;
      }
      // Paused items don't add to wait time
    }
  }

  return totalWait;
}

/**
 * Clear completed and cancelled items from the queue
 */
export async function clearCompleted() {
  await initQueueStore();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([QUEUE_STORE], 'readwrite');
    const store = transaction.objectStore(QUEUE_STORE);
    const request = store.getAll();

    request.onsuccess = () => {
      const toDelete = request.result.filter(item =>
        [QueueStatus.COMPLETED, QueueStatus.CANCELLED].includes(item.status)
      );

      let deleted = 0;
      if (toDelete.length === 0) {
        resolve(0);
        return;
      }

      for (const item of toDelete) {
        const deleteRequest = store.delete(item.id);
        deleteRequest.onsuccess = () => {
          deleted++;
          if (deleted === toDelete.length) {
            resolve(deleted);
          }
        };
      }
    };

    request.onerror = () => reject(request.error);
  });
}
