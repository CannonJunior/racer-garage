/**
 * Queue Panel Component
 * Displays and manages the prompt queue with estimated completion times
 */

import {
  getQueue,
  getProcessingItem,
  pauseItem,
  resumeItem,
  cancelItem,
  moveUp,
  moveDown,
  estimateWaitTime,
  QueueStatus
} from '../lib/queue-store.js';

export class QueuePanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.queue = [];
    this.updateInterval = null;
  }

  connectedCallback() {
    this.render();
    this.loadQueue();
    // Update every second for countdown timers
    this.updateInterval = setInterval(() => this.updateTimers(), 1000);
  }

  disconnectedCallback() {
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
    }
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block;
          background: var(--bg-surface, #1a1a2e);
          border-radius: 0.5rem;
          overflow: hidden;
        }

        .panel-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0.5rem 0.75rem;
          background: var(--bg-elevated, #252542);
          border-bottom: 1px solid var(--border-subtle, rgba(255,255,255,0.1));
        }

        .panel-title {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          font-size: 0.75rem;
          font-weight: 500;
          color: var(--text-primary, #fff);
        }

        .queue-count {
          background: var(--accent-primary, #4cc9f0);
          color: var(--bg-deep, #0d0d14);
          padding: 0.125rem 0.5rem;
          border-radius: 0.75rem;
          font-size: 0.65rem;
          font-weight: 600;
        }

        .queue-count.empty {
          background: var(--text-muted, #606070);
        }

        .panel-actions {
          display: flex;
          gap: 0.25rem;
        }

        .panel-btn {
          padding: 0.25rem 0.5rem;
          background: transparent;
          border: 1px solid var(--border-subtle, rgba(255,255,255,0.1));
          border-radius: 0.25rem;
          color: var(--text-muted, #606070);
          font-size: 0.65rem;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .panel-btn:hover {
          background: var(--bg-surface, #1a1a2e);
          color: var(--text-primary, #fff);
        }

        .queue-list {
          max-height: 200px;
          overflow-y: auto;
        }

        .queue-item {
          display: flex;
          align-items: flex-start;
          gap: 0.5rem;
          padding: 0.5rem 0.75rem;
          border-bottom: 1px solid var(--border-subtle, rgba(255,255,255,0.05));
          transition: background 0.15s ease;
        }

        .queue-item:hover {
          background: rgba(255, 255, 255, 0.02);
        }

        .queue-item.processing {
          background: rgba(76, 201, 240, 0.1);
          border-left: 3px solid var(--accent-primary, #4cc9f0);
        }

        .queue-item.paused {
          opacity: 0.6;
          border-left: 3px solid var(--accent-warning, #ffd166);
        }

        .queue-item.failed {
          background: rgba(239, 71, 111, 0.1);
          border-left: 3px solid var(--accent-danger, #ef476f);
        }

        .item-position {
          min-width: 20px;
          height: 20px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: var(--bg-elevated, #252542);
          border-radius: 0.25rem;
          font-size: 0.65rem;
          color: var(--text-muted, #606070);
        }

        .item-position.processing {
          background: var(--accent-primary, #4cc9f0);
          color: var(--bg-deep, #0d0d14);
        }

        .item-content {
          flex: 1;
          min-width: 0;
        }

        .item-prompt {
          font-size: 0.75rem;
          color: var(--text-primary, #fff);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          margin-bottom: 0.25rem;
        }

        .item-meta {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          font-size: 0.65rem;
        }

        .item-status {
          padding: 0.125rem 0.375rem;
          border-radius: 0.25rem;
          text-transform: uppercase;
          font-weight: 500;
        }

        .item-status.pending {
          background: rgba(160, 160, 176, 0.2);
          color: var(--text-secondary, #a0a0b0);
        }

        .item-status.processing {
          background: rgba(76, 201, 240, 0.2);
          color: var(--accent-primary, #4cc9f0);
        }

        .item-status.paused {
          background: rgba(255, 209, 102, 0.2);
          color: var(--accent-warning, #ffd166);
        }

        .item-status.failed {
          background: rgba(239, 71, 111, 0.2);
          color: var(--accent-danger, #ef476f);
        }

        .item-estimate {
          color: var(--text-muted, #606070);
        }

        .item-estimate.soon {
          color: var(--accent-success, #06d6a0);
        }

        .item-actions {
          display: flex;
          flex-direction: column;
          gap: 0.125rem;
          opacity: 0;
          transition: opacity 0.15s ease;
        }

        .queue-item:hover .item-actions {
          opacity: 1;
        }

        .queue-item.processing .item-actions,
        .queue-item.paused .item-actions {
          opacity: 1;
        }

        .action-btn {
          width: 22px;
          height: 22px;
          padding: 0;
          background: var(--bg-elevated, #252542);
          border: none;
          border-radius: 0.25rem;
          color: var(--text-muted, #606070);
          font-size: 0.75rem;
          cursor: pointer;
          transition: all 0.15s ease;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .action-btn:hover {
          background: var(--bg-surface, #1a1a2e);
          color: var(--text-primary, #fff);
        }

        .action-btn.cancel:hover {
          color: var(--accent-danger, #ef476f);
        }

        .action-btn.pause:hover {
          color: var(--accent-warning, #ffd166);
        }

        .action-btn.play:hover {
          color: var(--accent-success, #06d6a0);
        }

        .action-btn:disabled {
          opacity: 0.3;
          cursor: not-allowed;
        }

        .reorder-btns {
          display: flex;
          flex-direction: column;
          gap: 0;
        }

        .reorder-btn {
          width: 22px;
          height: 14px;
          padding: 0;
          background: transparent;
          border: none;
          color: var(--text-muted, #606070);
          font-size: 0.5rem;
          cursor: pointer;
          transition: color 0.15s ease;
        }

        .reorder-btn:hover:not(:disabled) {
          color: var(--accent-primary, #4cc9f0);
        }

        .reorder-btn:disabled {
          opacity: 0.3;
          cursor: not-allowed;
        }

        .empty-state {
          padding: 1rem;
          text-align: center;
          font-size: 0.75rem;
          color: var(--text-muted, #606070);
        }

        .progress-bar {
          height: 2px;
          background: var(--bg-elevated, #252542);
          margin-top: 0.25rem;
          border-radius: 1px;
          overflow: hidden;
        }

        .progress-fill {
          height: 100%;
          background: var(--accent-primary, #4cc9f0);
          transition: width 1s linear;
        }

        /* Scrollbar */
        .queue-list::-webkit-scrollbar {
          width: 4px;
        }

        .queue-list::-webkit-scrollbar-track {
          background: transparent;
        }

        .queue-list::-webkit-scrollbar-thumb {
          background: var(--border-subtle, rgba(255,255,255,0.1));
          border-radius: 2px;
        }
      </style>

      <div class="panel-header">
        <div class="panel-title">
          <span>Queue</span>
          <span class="queue-count empty" id="queue-count">0</span>
        </div>
        <div class="panel-actions">
          <button class="panel-btn" id="refresh-btn" title="Refresh">&#8635;</button>
        </div>
      </div>

      <div class="queue-list" id="queue-list">
        <div class="empty-state" id="empty-state">No items in queue</div>
      </div>
    `;

    this.setupEventListeners();
  }

  setupEventListeners() {
    this.shadowRoot.getElementById('refresh-btn').addEventListener('click', () => {
      this.loadQueue();
    });
  }

  async loadQueue() {
    try {
      this.queue = await getQueue();
      this.renderQueue();
    } catch (error) {
      console.error('Failed to load queue:', error);
    }
  }

  renderQueue() {
    const list = this.shadowRoot.getElementById('queue-list');
    const countBadge = this.shadowRoot.getElementById('queue-count');
    const emptyState = this.shadowRoot.getElementById('empty-state');

    const activeItems = this.queue.filter(item =>
      ![QueueStatus.COMPLETED, QueueStatus.CANCELLED].includes(item.status)
    );

    countBadge.textContent = activeItems.length;
    countBadge.classList.toggle('empty', activeItems.length === 0);

    if (activeItems.length === 0) {
      list.innerHTML = '';
      list.appendChild(emptyState);
      emptyState.style.display = 'block';
      return;
    }

    list.innerHTML = activeItems.map((item, index) => this.renderQueueItem(item, index)).join('');
    this.attachItemListeners();
  }

  renderQueueItem(item, index) {
    const isProcessing = item.status === QueueStatus.PROCESSING;
    const isPaused = item.status === QueueStatus.PAUSED;
    const isFailed = item.status === QueueStatus.FAILED;
    const isPending = item.status === QueueStatus.PENDING;

    const statusClass = item.status.toLowerCase();

    // Calculate wait/remaining time
    let timeDisplay = '';
    let timeClass = '';

    if (isProcessing && item.startedAt) {
      const elapsed = Date.now() - item.startedAt;
      const remaining = Math.max(0, (item.estimatedMs || 180000) - elapsed);
      timeDisplay = `~${this.formatTime(remaining)} remaining`;
      timeClass = remaining < 30000 ? 'soon' : '';
    } else if (isPending) {
      timeDisplay = `Est. ${this.formatTime(item.estimatedMs || 180000)}`;
    }

    // Progress bar for processing items
    let progressBar = '';
    if (isProcessing && item.startedAt && item.estimatedMs) {
      const elapsed = Date.now() - item.startedAt;
      const progress = Math.min(100, (elapsed / item.estimatedMs) * 100);
      progressBar = `
        <div class="progress-bar">
          <div class="progress-fill" style="width: ${progress}%" data-item-id="${item.id}"></div>
        </div>
      `;
    }

    const canMoveUp = index > 0 && !isProcessing;
    const canMoveDown = index < this.queue.length - 1 && !isProcessing;

    return `
      <div class="queue-item ${statusClass}" data-id="${item.id}">
        <div class="item-position ${isProcessing ? 'processing' : ''}">${index + 1}</div>

        <div class="item-content">
          <div class="item-prompt" title="${this.escapeHtml(item.prompt)}">${this.escapeHtml(item.prompt)}</div>
          <div class="item-meta">
            <span class="item-status ${statusClass}">${item.status}</span>
            ${timeDisplay ? `<span class="item-estimate ${timeClass}" data-item-id="${item.id}">${timeDisplay}</span>` : ''}
          </div>
          ${progressBar}
        </div>

        <div class="reorder-btns">
          <button class="reorder-btn move-up" ${!canMoveUp ? 'disabled' : ''} title="Move up">&#9650;</button>
          <button class="reorder-btn move-down" ${!canMoveDown ? 'disabled' : ''} title="Move down">&#9660;</button>
        </div>

        <div class="item-actions">
          ${isProcessing ? '' : isPaused ? `
            <button class="action-btn play" title="Resume">&#9654;</button>
          ` : isPending ? `
            <button class="action-btn pause" title="Pause">&#10074;&#10074;</button>
          ` : ''}
          ${!isProcessing ? `
            <button class="action-btn cancel" title="Cancel">&#10005;</button>
          ` : ''}
        </div>
      </div>
    `;
  }

  attachItemListeners() {
    this.shadowRoot.querySelectorAll('.queue-item').forEach(itemEl => {
      const id = parseInt(itemEl.dataset.id);

      itemEl.querySelector('.move-up')?.addEventListener('click', async () => {
        await moveUp(id);
        this.loadQueue();
        this.dispatchEvent(new CustomEvent('queue-changed'));
      });

      itemEl.querySelector('.move-down')?.addEventListener('click', async () => {
        await moveDown(id);
        this.loadQueue();
        this.dispatchEvent(new CustomEvent('queue-changed'));
      });

      itemEl.querySelector('.pause')?.addEventListener('click', async () => {
        await pauseItem(id);
        this.loadQueue();
        this.dispatchEvent(new CustomEvent('queue-changed'));
      });

      itemEl.querySelector('.play')?.addEventListener('click', async () => {
        await resumeItem(id);
        this.loadQueue();
        this.dispatchEvent(new CustomEvent('queue-changed'));
      });

      itemEl.querySelector('.cancel')?.addEventListener('click', async () => {
        await cancelItem(id);
        this.loadQueue();
        this.dispatchEvent(new CustomEvent('queue-changed'));
      });
    });
  }

  updateTimers() {
    // Update remaining time displays for processing items
    for (const item of this.queue) {
      if (item.status === QueueStatus.PROCESSING && item.startedAt) {
        const elapsed = Date.now() - item.startedAt;
        const remaining = Math.max(0, (item.estimatedMs || 180000) - elapsed);

        const timeEl = this.shadowRoot.querySelector(`.item-estimate[data-item-id="${item.id}"]`);
        if (timeEl) {
          timeEl.textContent = `~${this.formatTime(remaining)} remaining`;
          timeEl.classList.toggle('soon', remaining < 30000);
        }

        const progressEl = this.shadowRoot.querySelector(`.progress-fill[data-item-id="${item.id}"]`);
        if (progressEl && item.estimatedMs) {
          const progress = Math.min(100, (elapsed / item.estimatedMs) * 100);
          progressEl.style.width = `${progress}%`;
        }
      }
    }
  }

  formatTime(ms) {
    if (ms < 1000) return '<1s';
    if (ms < 60000) return `${Math.round(ms / 1000)}s`;
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.round((ms % 60000) / 1000);
    return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  /**
   * External method to refresh the queue
   */
  refresh() {
    this.loadQueue();
  }
}

// Register the custom element
customElements.define('queue-panel', QueuePanel);
