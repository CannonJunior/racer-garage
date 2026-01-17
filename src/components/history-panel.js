/**
 * History Panel Component
 * Displays persistent history of user queries and generated model thumbnails
 */

import {
  getHistory,
  deleteHistoryEntry,
  clearHistory,
  getHistoryCount
} from '../lib/history-store.js';

export class HistoryPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.entries = [];
    this.selectedId = null;
  }

  connectedCallback() {
    this.render();
    this.loadHistory();
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: flex;
          flex-direction: column;
          height: 100%;
          background: var(--bg-surface, #1a1a2e);
          border-radius: 0.5rem;
          overflow: hidden;
        }

        .panel-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0.75rem 1rem;
          background: var(--bg-elevated, #252542);
          border-bottom: 1px solid var(--border-subtle, rgba(255,255,255,0.1));
        }

        .panel-header h3 {
          margin: 0;
          font-size: 0.875rem;
          font-weight: 500;
          color: var(--text-primary, #fff);
        }

        .header-actions {
          display: flex;
          gap: 0.5rem;
        }

        .header-btn {
          padding: 0.25rem 0.5rem;
          background: transparent;
          border: 1px solid var(--border-subtle, rgba(255,255,255,0.1));
          border-radius: 0.25rem;
          color: var(--text-secondary, #a0a0b0);
          font-size: 0.7rem;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .header-btn:hover {
          background: var(--bg-elevated, #252542);
          color: var(--text-primary, #fff);
        }

        .header-btn.danger:hover {
          background: rgba(239, 71, 111, 0.2);
          border-color: var(--accent-danger, #ef476f);
          color: var(--accent-danger, #ef476f);
        }

        .count-badge {
          font-size: 0.65rem;
          background: var(--accent-primary, #4cc9f0);
          color: var(--bg-deep, #0d0d14);
          padding: 0.125rem 0.375rem;
          border-radius: 0.75rem;
          margin-left: 0.5rem;
        }

        .history-list {
          flex: 1;
          overflow-y: auto;
          padding: 0.5rem;
        }

        .history-item {
          display: flex;
          gap: 0.75rem;
          padding: 0.75rem;
          background: var(--bg-elevated, #252542);
          border: 1px solid transparent;
          border-radius: 0.5rem;
          margin-bottom: 0.5rem;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .history-item:hover {
          border-color: var(--border-subtle, rgba(255,255,255,0.2));
        }

        .history-item.selected {
          border-color: var(--accent-primary, #4cc9f0);
          background: rgba(76, 201, 240, 0.1);
        }

        .thumbnail {
          width: 64px;
          height: 64px;
          border-radius: 0.375rem;
          background: var(--bg-deep, #0d0d14);
          overflow: hidden;
          flex-shrink: 0;
        }

        .thumbnail img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .thumbnail.placeholder {
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--text-muted, #606070);
          font-size: 1.5rem;
        }

        .item-content {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 0.25rem;
        }

        .item-query {
          font-size: 0.8rem;
          color: var(--text-primary, #fff);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .item-meta {
          display: flex;
          flex-wrap: wrap;
          gap: 0.5rem;
          font-size: 0.65rem;
          color: var(--text-muted, #606070);
        }

        .item-type {
          background: var(--bg-surface, #1a1a2e);
          padding: 0.125rem 0.375rem;
          border-radius: 0.25rem;
          text-transform: capitalize;
        }

        .item-time {
          color: var(--text-secondary, #a0a0b0);
        }

        .item-elapsed {
          color: var(--accent-primary, #4cc9f0);
        }

        .item-actions {
          display: flex;
          flex-direction: column;
          gap: 0.25rem;
          opacity: 0;
          transition: opacity 0.15s ease;
        }

        .history-item:hover .item-actions {
          opacity: 1;
        }

        .action-btn {
          width: 24px;
          height: 24px;
          padding: 0;
          background: transparent;
          border: none;
          border-radius: 0.25rem;
          color: var(--text-muted, #606070);
          cursor: pointer;
          font-size: 0.875rem;
          transition: all 0.15s ease;
        }

        .action-btn:hover {
          background: var(--bg-surface, #1a1a2e);
          color: var(--text-primary, #fff);
        }

        .action-btn.delete:hover {
          color: var(--accent-danger, #ef476f);
        }

        .empty-state {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          height: 100%;
          padding: 2rem;
          color: var(--text-muted, #606070);
          text-align: center;
        }

        .empty-icon {
          font-size: 3rem;
          margin-bottom: 1rem;
          opacity: 0.5;
        }

        .empty-text {
          font-size: 0.875rem;
          margin-bottom: 0.5rem;
        }

        .empty-hint {
          font-size: 0.75rem;
          opacity: 0.7;
        }

        /* Scrollbar styling */
        .history-list::-webkit-scrollbar {
          width: 6px;
        }

        .history-list::-webkit-scrollbar-track {
          background: transparent;
        }

        .history-list::-webkit-scrollbar-thumb {
          background: var(--border-subtle, rgba(255,255,255,0.1));
          border-radius: 3px;
        }
      </style>

      <div class="panel-header">
        <h3>
          History
          <span class="count-badge" id="count-badge">0</span>
        </h3>
        <div class="header-actions">
          <button class="header-btn" id="refresh-btn" title="Refresh">Refresh</button>
          <button class="header-btn danger" id="clear-btn" title="Clear all">Clear</button>
        </div>
      </div>

      <div class="history-list" id="history-list">
        <div class="empty-state" id="empty-state">
          <div class="empty-icon">&#128196;</div>
          <div class="empty-text">No history yet</div>
          <div class="empty-hint">Generated models will appear here</div>
        </div>
      </div>
    `;

    this.setupEventListeners();
  }

  setupEventListeners() {
    const refreshBtn = this.shadowRoot.getElementById('refresh-btn');
    const clearBtn = this.shadowRoot.getElementById('clear-btn');

    refreshBtn.addEventListener('click', () => this.loadHistory());

    clearBtn.addEventListener('click', async () => {
      if (confirm('Clear all history? This cannot be undone.')) {
        await clearHistory();
        this.loadHistory();
      }
    });
  }

  async loadHistory() {
    try {
      this.entries = await getHistory(100);
      const count = await getHistoryCount();
      this.renderEntries(count);
    } catch (error) {
      console.error('Failed to load history:', error);
    }
  }

  renderEntries(totalCount) {
    const list = this.shadowRoot.getElementById('history-list');
    const countBadge = this.shadowRoot.getElementById('count-badge');
    const emptyState = this.shadowRoot.getElementById('empty-state');

    countBadge.textContent = totalCount;

    if (this.entries.length === 0) {
      list.innerHTML = '';
      list.appendChild(emptyState);
      emptyState.style.display = 'flex';
      return;
    }

    list.innerHTML = this.entries.map(entry => this.renderEntry(entry)).join('');

    // Attach event listeners to items
    list.querySelectorAll('.history-item').forEach(item => {
      const id = parseInt(item.dataset.id);

      item.addEventListener('click', (e) => {
        if (!e.target.closest('.action-btn')) {
          this.selectEntry(id);
        }
      });

      item.querySelector('.load-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.loadEntry(id);
      });

      item.querySelector('.delete-btn')?.addEventListener('click', async (e) => {
        e.stopPropagation();
        await this.deleteEntry(id);
      });
    });
  }

  renderEntry(entry) {
    const date = new Date(entry.timestamp);
    const timeStr = date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    const elapsedStr = this.formatElapsed(entry.elapsedMs);
    const isSelected = entry.id === this.selectedId;

    const thumbnail = entry.thumbnail
      ? `<img src="${entry.thumbnail}" alt="Model thumbnail" />`
      : `<span>&#128230;</span>`;

    return `
      <div class="history-item ${isSelected ? 'selected' : ''}" data-id="${entry.id}">
        <div class="thumbnail ${entry.thumbnail ? '' : 'placeholder'}">
          ${thumbnail}
        </div>
        <div class="item-content">
          <div class="item-query" title="${this.escapeHtml(entry.query)}">${this.escapeHtml(entry.query)}</div>
          <div class="item-meta">
            <span class="item-type">${entry.type}</span>
            <span class="item-time">${timeStr}</span>
            ${entry.elapsedMs ? `<span class="item-elapsed">${elapsedStr}</span>` : ''}
          </div>
          ${entry.modelName ? `<div class="item-meta"><span>${entry.modelName}</span></div>` : ''}
        </div>
        <div class="item-actions">
          ${entry.modelPath ? `<button class="action-btn load-btn" title="Load model">&#9654;</button>` : ''}
          <button class="action-btn delete-btn delete" title="Delete">&#10005;</button>
        </div>
      </div>
    `;
  }

  formatElapsed(ms) {
    if (!ms) return '';
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    const minutes = Math.floor(ms / 60000);
    const seconds = ((ms % 60000) / 1000).toFixed(0);
    return `${minutes}m ${seconds}s`;
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  selectEntry(id) {
    this.selectedId = id;
    const entry = this.entries.find(e => e.id === id);

    // Update selection UI
    this.shadowRoot.querySelectorAll('.history-item').forEach(item => {
      item.classList.toggle('selected', parseInt(item.dataset.id) === id);
    });

    // Dispatch selection event
    if (entry) {
      this.dispatchEvent(new CustomEvent('entry-selected', {
        detail: entry
      }));
    }
  }

  loadEntry(id) {
    const entry = this.entries.find(e => e.id === id);
    if (entry && entry.modelPath) {
      this.dispatchEvent(new CustomEvent('load-model', {
        detail: { path: entry.modelPath }
      }));
    }
  }

  async deleteEntry(id) {
    try {
      await deleteHistoryEntry(id);
      this.entries = this.entries.filter(e => e.id !== id);
      if (this.selectedId === id) {
        this.selectedId = null;
      }
      const count = await getHistoryCount();
      this.renderEntries(count);
    } catch (error) {
      console.error('Failed to delete entry:', error);
    }
  }

  /**
   * Add a new entry to the history (called from chat-interface)
   */
  async addEntry(entry) {
    await this.loadHistory();
  }
}

// Register the custom element
customElements.define('history-panel', HistoryPanel);
