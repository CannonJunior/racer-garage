/**
 * Chat Interface Component
 * Provides a conversational UI for interacting with the Racer Garage Agent
 */

import { RacerGarageAgent, parseDirectCommand } from '../agent/agent.js';
import { skillsRegistry } from '../agent/skills/index.js';
import { addHistoryEntry, initHistoryStore } from '../lib/history-store.js';
import {
  initQueueStore,
  addToQueue,
  getQueue,
  getNextPending,
  getProcessingItem,
  markProcessing,
  markCompleted,
  markFailed,
  QueueStatus
} from '../lib/queue-store.js';

export class ChatInterface extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.agent = new RacerGarageAgent();
    this.isProcessing = false;
    this.viewer = null;
    this.historyPanel = null;
    this.queuePanel = null;
    this.pendingQuery = null;
    this.processingQueueItem = null;
  }

  connectedCallback() {
    this.render();
    this.setupEventListeners();
    this.addWelcomeMessage();
    this.initializeStores();
  }

  async initializeStores() {
    await initHistoryStore();
    await initQueueStore();
    // Resume queue processing if there are pending items
    this.processQueue();
  }

  /**
   * Set the viewer context for skills that need it
   */
  setViewer(viewer) {
    this.viewer = viewer;
    this.agent.setContext({ viewer });
  }

  /**
   * Set the history panel reference for updating after generations
   */
  setHistoryPanel(historyPanel) {
    this.historyPanel = historyPanel;
  }

  /**
   * Set the queue panel reference for updating queue display
   */
  setQueuePanel(queuePanel) {
    this.queuePanel = queuePanel;

    // Listen for queue changes (pause, cancel, reorder)
    if (queuePanel) {
      queuePanel.addEventListener('queue-changed', () => {
        // Try to process next item if not currently processing
        if (!this.isProcessing) {
          this.processQueue();
        }
      });
    }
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

        .chat-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0.75rem 1rem;
          background: var(--bg-elevated, #252542);
          border-bottom: 1px solid var(--border-subtle, rgba(255,255,255,0.1));
        }

        .chat-header h3 {
          margin: 0;
          font-size: 0.875rem;
          font-weight: 500;
          color: var(--text-primary, #fff);
        }

        .status-indicator {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          font-size: 0.75rem;
          color: var(--text-secondary, #a0a0b0);
        }

        .status-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: var(--accent-success, #06d6a0);
        }

        .status-dot.offline {
          background: var(--accent-danger, #ef476f);
        }

        .status-dot.processing {
          background: var(--accent-warning, #ffd166);
          animation: pulse 1s ease-in-out infinite;
        }

        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }

        .messages-container {
          flex: 1;
          overflow-y: auto;
          padding: 1rem;
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
        }

        .message {
          max-width: 85%;
          padding: 0.75rem 1rem;
          border-radius: 1rem;
          font-size: 0.875rem;
          line-height: 1.4;
          animation: fadeIn 0.2s ease-out;
        }

        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }

        .message.user {
          align-self: flex-end;
          background: var(--accent-primary, #4cc9f0);
          color: var(--bg-deep, #0d0d14);
          border-bottom-right-radius: 0.25rem;
        }

        .message.assistant {
          align-self: flex-start;
          background: var(--bg-elevated, #252542);
          color: var(--text-primary, #fff);
          border-bottom-left-radius: 0.25rem;
        }

        .message.system {
          align-self: center;
          background: transparent;
          color: var(--text-muted, #606070);
          font-size: 0.75rem;
          padding: 0.5rem;
        }

        .message.error {
          background: rgba(239, 71, 111, 0.2);
          border: 1px solid var(--accent-danger, #ef476f);
        }

        .message-content {
          white-space: pre-wrap;
          word-break: break-word;
        }

        .message-meta {
          margin-top: 0.5rem;
          font-size: 0.7rem;
          opacity: 0.7;
        }

        .skill-result {
          margin-top: 0.5rem;
          padding: 0.5rem;
          background: rgba(0,0,0,0.2);
          border-radius: 0.5rem;
          font-family: monospace;
          font-size: 0.75rem;
        }

        .skill-result.success {
          border-left: 3px solid var(--accent-success, #06d6a0);
        }

        .skill-result.failed {
          border-left: 3px solid var(--accent-danger, #ef476f);
        }

        .message-time {
          margin-top: 0.25rem;
          font-size: 0.65rem;
          color: var(--text-muted, #606070);
        }

        .message-timing {
          display: flex;
          flex-wrap: wrap;
          gap: 0.75rem;
          margin-top: 0.5rem;
          padding-top: 0.5rem;
          border-top: 1px solid rgba(255,255,255,0.1);
          font-size: 0.65rem;
          color: var(--text-muted, #606070);
        }

        .message-timing .elapsed {
          color: var(--accent-primary, #4cc9f0);
          font-weight: 500;
        }

        .quick-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 0.5rem;
          padding: 0.5rem 1rem;
          border-top: 1px solid var(--border-subtle, rgba(255,255,255,0.1));
        }

        .quick-action {
          padding: 0.375rem 0.75rem;
          background: var(--bg-elevated, #252542);
          border: 1px solid var(--border-subtle, rgba(255,255,255,0.1));
          border-radius: 1rem;
          color: var(--text-secondary, #a0a0b0);
          font-size: 0.75rem;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .quick-action:hover {
          background: var(--interactive-hover, rgba(76,201,240,0.2));
          color: var(--text-primary, #fff);
          border-color: var(--accent-primary, #4cc9f0);
        }

        .input-container {
          display: flex;
          gap: 0.5rem;
          padding: 1rem;
          background: var(--bg-elevated, #252542);
          border-top: 1px solid var(--border-subtle, rgba(255,255,255,0.1));
        }

        .chat-input {
          flex: 1;
          padding: 0.75rem 1rem;
          background: var(--bg-surface, #1a1a2e);
          border: 1px solid var(--border-subtle, rgba(255,255,255,0.1));
          border-radius: 1.5rem;
          color: var(--text-primary, #fff);
          font-size: 0.875rem;
          outline: none;
          transition: border-color 0.15s ease;
        }

        .chat-input:focus {
          border-color: var(--accent-primary, #4cc9f0);
        }

        .chat-input::placeholder {
          color: var(--text-muted, #606070);
        }

        .send-button {
          width: 40px;
          height: 40px;
          border: none;
          border-radius: 50%;
          background: var(--accent-primary, #4cc9f0);
          color: var(--bg-deep, #0d0d14);
          font-size: 1.25rem;
          cursor: pointer;
          transition: all 0.15s ease;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .send-button:hover {
          transform: scale(1.05);
          box-shadow: 0 4px 12px rgba(76, 201, 240, 0.3);
        }

        .send-button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
          transform: none;
        }

        .typing-indicator {
          display: flex;
          gap: 4px;
          padding: 0.75rem 1rem;
          background: var(--bg-elevated, #252542);
          border-radius: 1rem;
          width: fit-content;
        }

        .typing-dot {
          width: 8px;
          height: 8px;
          background: var(--text-muted, #606070);
          border-radius: 50%;
          animation: typing 1.4s ease-in-out infinite;
        }

        .typing-dot:nth-child(2) { animation-delay: 0.2s; }
        .typing-dot:nth-child(3) { animation-delay: 0.4s; }

        @keyframes typing {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-4px); }
        }

        /* Scrollbar styling */
        .messages-container::-webkit-scrollbar {
          width: 6px;
        }

        .messages-container::-webkit-scrollbar-track {
          background: transparent;
        }

        .messages-container::-webkit-scrollbar-thumb {
          background: var(--border-subtle, rgba(255,255,255,0.1));
          border-radius: 3px;
        }
      </style>

      <div class="chat-header">
        <h3>Model Assistant</h3>
        <div class="status-indicator">
          <span class="status-dot" id="status-dot"></span>
          <span id="status-text">Ready</span>
        </div>
      </div>

      <div class="messages-container" id="messages"></div>

      <div class="quick-actions">
        <button class="quick-action" data-action="create a futuristic race car">Race Car</button>
        <button class="quick-action" data-action="create a fighter jet with swept wings">Fighter Jet</button>
        <button class="quick-action" data-action="create a delta wing part">Wing Part</button>
        <button class="quick-action" data-action="/parts">List Parts</button>
        <button class="quick-action" data-action="/models">List Models</button>
      </div>

      <div class="input-container">
        <input
          type="text"
          class="chat-input"
          id="chat-input"
          placeholder="Describe a vehicle or part to create..."
          autocomplete="off"
        />
        <button class="send-button" id="send-button" title="Send">
          &#10148;
        </button>
      </div>
    `;
  }

  setupEventListeners() {
    const input = this.shadowRoot.getElementById('chat-input');
    const sendButton = this.shadowRoot.getElementById('send-button');
    const quickActions = this.shadowRoot.querySelectorAll('.quick-action');

    // Send on button click
    sendButton.addEventListener('click', () => this.sendMessage());

    // Send on Enter key
    input.addEventListener('keypress', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.sendMessage();
      }
    });

    // Quick actions
    quickActions.forEach(btn => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.action;
        input.value = action;
        this.sendMessage();
      });
    });
  }

  async sendMessage() {
    const input = this.shadowRoot.getElementById('chat-input');
    const message = input.value.trim();

    if (!message) return;

    // Clear input immediately
    input.value = '';

    // Check for help command (process immediately, no queue)
    const directCommand = parseDirectCommand(message);
    if (directCommand && directCommand.skill === 'help') {
      this.addMessage(message, 'user', { timestamp: new Date() });
      this.showHelp();
      return;
    }

    // Add to queue
    const queueId = await addToQueue({
      prompt: message,
      type: directCommand ? 'direct-command' : 'chat'
    });

    // Show user message
    this.addMessage(message, 'user', { timestamp: new Date() });

    // Show queued notification if currently processing
    if (this.isProcessing) {
      const queue = await getQueue();
      const position = queue.findIndex(q => q.id === queueId) + 1;
      this.addMessage(`Added to queue (position ${position})`, 'system');
    }

    // Update queue panel
    this.queuePanel?.refresh();

    // Start processing if not already
    if (!this.isProcessing) {
      this.processQueue();
    }
  }

  /**
   * Process the next item in the queue
   */
  async processQueue() {
    // Don't start if already processing
    if (this.isProcessing) return;

    // Check if there's already a processing item (from app restart)
    let item = await getProcessingItem();

    // If no processing item, get next pending
    if (!item) {
      item = await getNextPending();
    }

    if (!item) {
      // Queue is empty
      return;
    }

    this.isProcessing = true;
    this.processingQueueItem = item;

    // Mark as processing if not already
    if (item.status !== QueueStatus.PROCESSING) {
      await markProcessing(item.id);
      this.queuePanel?.refresh();
    }

    const startTime = new Date(item.startedAt || Date.now());
    this.pendingQuery = item.prompt;

    // Check for direct commands
    const directCommand = parseDirectCommand(item.prompt);

    try {
      if (directCommand) {
        await this.executeDirectCommand(directCommand, startTime, item.id);
      } else {
        await this.processWithAgent(item.prompt, startTime, item.id);
      }

      // Mark as completed
      await markCompleted(item.id);

    } catch (error) {
      // Mark as failed
      await markFailed(item.id, error);
      this.addAssistantMessage(
        { message: `Error: ${error.message}`, skillResults: [] },
        { startTime, endTime: new Date(), isError: true }
      );
    }

    this.isProcessing = false;
    this.processingQueueItem = null;

    // Update queue panel
    this.queuePanel?.refresh();

    // Process next item
    this.processQueue();
  }

  async processWithAgent(message, startTime, queueId = null) {
    this.setProcessing(true);
    this.showTypingIndicator();

    const response = await this.agent.chat(message);
    const endTime = new Date();
    const elapsedMs = endTime - startTime;

    this.removeTypingIndicator();
    this.addAssistantMessage(response, { startTime, endTime });

    // Auto-load generated models and save history
    if (response.success && response.skillResults) {
      for (const result of response.skillResults) {
        if (result.success && result.data?.path) {
          // Dispatch event to load model
          this.dispatchEvent(new CustomEvent('model-generated', {
            detail: { path: result.data.path }
          }));

          // Save to history with thumbnail capture (delayed to allow model to load)
          this.saveToHistory({
            query: this.pendingQuery,
            response: response.message,
            type: result.skill?.includes('part') ? 'part' : 'model',
            skill: result.skill,
            result: result.data,
            elapsedMs
          });
        }
      }
    }

    this.setProcessing(false);
  }

  async executeDirectCommand(command, startTime, queueId = null) {
    this.setProcessing(true);
    this.showTypingIndicator();

    const skill = skillsRegistry[command.skill];
    if (!skill) {
      throw new Error(`Unknown command: ${command.skill}`);
    }

    const result = await skill.execute(command.parameters, this.agent.context);
    const endTime = new Date();
    const elapsedMs = endTime - startTime;

    this.removeTypingIndicator();
    this.addAssistantMessage({
      message: result.message,
      skillResults: [{ skill: command.skill, ...result }]
    }, { startTime, endTime });

    // Auto-load generated models and save history
    if (result.success && result.data?.path) {
      this.dispatchEvent(new CustomEvent('model-generated', {
        detail: { path: result.data.path }
      }));

      // Save to history
      this.saveToHistory({
        query: this.pendingQuery,
        response: result.message,
        type: command.skill.includes('part') ? 'part' : 'model',
        skill: command.skill,
        result: result.data,
        elapsedMs
      });
    }

    this.setProcessing(false);
  }

  addMessage(content, type = 'user', options = {}) {
    const container = this.shadowRoot.getElementById('messages');
    const message = document.createElement('div');
    message.className = `message ${type}`;

    let html = `<div class="message-content">${this.escapeHtml(content)}</div>`;

    // Add timestamp for user messages
    if (options.timestamp) {
      html += `<div class="message-time">Sent: ${this.formatTime(options.timestamp)}</div>`;
    }

    message.innerHTML = html;
    container.appendChild(message);
    this.scrollToBottom();
  }

  addAssistantMessage(response, timing = {}) {
    const container = this.shadowRoot.getElementById('messages');
    const message = document.createElement('div');
    message.className = `message assistant${timing.isError ? ' error' : ''}`;

    let html = `<div class="message-content">${this.escapeHtml(response.message)}</div>`;

    // Add skill results
    if (response.skillResults && response.skillResults.length > 0) {
      for (const result of response.skillResults) {
        const statusClass = result.success ? 'success' : 'failed';
        html += `
          <div class="skill-result ${statusClass}">
            <strong>${result.skill}</strong>: ${this.escapeHtml(result.message || 'Done')}
          </div>
        `;
      }
    }

    // Add timing information
    if (timing.startTime && timing.endTime) {
      const elapsed = this.formatElapsed(timing.endTime - timing.startTime);
      html += `
        <div class="message-timing">
          <span>Received: ${this.formatTime(timing.startTime)}</span>
          <span>Completed: ${this.formatTime(timing.endTime)}</span>
          <span class="elapsed">Elapsed: ${elapsed}</span>
        </div>
      `;
    }

    message.innerHTML = html;
    container.appendChild(message);
    this.scrollToBottom();
  }

  addWelcomeMessage() {
    const welcomeMsg = `Welcome to Racer Garage! I can help you create 3D vehicle models.

Try these commands:
• Describe a vehicle: "Create a sleek futuristic race car"
• Create parts: "Make a large rear spoiler"
• Quick commands: /parts, /models, /help

What would you like to create?`;

    this.addMessage(welcomeMsg, 'assistant');
  }

  showHelp() {
    const helpMsg = `Available commands:

/create [description] - Generate a vehicle model
/part [type] [description] - Create a part (wing, wheel, spoiler, etc.)
/parts - List available parts
/models - List generated models
/load [path] - Load a model into viewer

Or just describe what you want to create in natural language!`;

    this.addMessage(helpMsg, 'assistant');
  }

  showTypingIndicator() {
    const container = this.shadowRoot.getElementById('messages');
    const indicator = document.createElement('div');
    indicator.className = 'typing-indicator';
    indicator.id = 'typing-indicator';
    indicator.innerHTML = `
      <div class="typing-dot"></div>
      <div class="typing-dot"></div>
      <div class="typing-dot"></div>
    `;
    container.appendChild(indicator);
    this.scrollToBottom();
  }

  removeTypingIndicator() {
    const indicator = this.shadowRoot.getElementById('typing-indicator');
    if (indicator) {
      indicator.remove();
    }
  }

  setProcessing(processing) {
    const dot = this.shadowRoot.getElementById('status-dot');
    const text = this.shadowRoot.getElementById('status-text');
    // Note: send button is always enabled - items go to queue

    if (processing) {
      dot.className = 'status-dot processing';
      text.textContent = 'Generating...';
    } else {
      dot.className = 'status-dot';
      text.textContent = 'Ready';
    }
  }

  scrollToBottom() {
    const container = this.shadowRoot.getElementById('messages');
    container.scrollTop = container.scrollHeight;
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  formatTime(date) {
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
  }

  formatElapsed(ms) {
    if (ms < 1000) {
      return `${ms}ms`;
    } else if (ms < 60000) {
      return `${(ms / 1000).toFixed(1)}s`;
    } else {
      const minutes = Math.floor(ms / 60000);
      const seconds = ((ms % 60000) / 1000).toFixed(0);
      return `${minutes}m ${seconds}s`;
    }
  }

  /**
   * Save a generation to history with thumbnail capture
   * @param {Object} entry - History entry data
   */
  async saveToHistory(entry) {
    // Wait a bit for the model to load and render
    await new Promise(resolve => setTimeout(resolve, 500));

    let thumbnail = null;

    // Try to capture thumbnail from viewer
    if (this.viewer && typeof this.viewer.captureThumbnail === 'function') {
      try {
        thumbnail = await this.viewer.captureThumbnail(256, 256);
      } catch (err) {
        console.warn('Failed to capture thumbnail:', err);
      }
    }

    try {
      await addHistoryEntry({
        ...entry,
        thumbnail
      });

      // Notify history panel to refresh
      if (this.historyPanel && typeof this.historyPanel.loadHistory === 'function') {
        this.historyPanel.loadHistory();
      }

      // Also dispatch event for any other listeners
      this.dispatchEvent(new CustomEvent('history-updated'));

    } catch (err) {
      console.error('Failed to save history entry:', err);
    }
  }
}

// Register the custom element
customElements.define('chat-interface', ChatInterface);
