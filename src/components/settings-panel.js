/**
 * Settings Panel Component
 * Modal panel with settings options including source code browser
 */

export class SettingsPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.isOpen = false;
    this.currentSection = 'general';
    this.sourceTree = null;
    this.expandedPaths = new Set(['racer-garage']);
  }

  connectedCallback() {
    this.render();
    this.setupEventListeners();
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: none;
          position: fixed;
          inset: 0;
          z-index: 1000;
        }

        :host(.open) {
          display: block;
        }

        .overlay {
          position: absolute;
          inset: 0;
          background: rgba(0, 0, 0, 0.7);
          backdrop-filter: blur(4px);
        }

        .panel {
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          width: 90%;
          max-width: 900px;
          height: 80vh;
          max-height: 700px;
          background: var(--bg-surface, #1a1a2e);
          border-radius: 1rem;
          border: 1px solid var(--border-subtle, rgba(255,255,255,0.1));
          box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
          display: flex;
          flex-direction: column;
          overflow: hidden;
        }

        .panel-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 1rem 1.5rem;
          background: var(--bg-elevated, #252542);
          border-bottom: 1px solid var(--border-subtle, rgba(255,255,255,0.1));
        }

        .panel-header h2 {
          margin: 0;
          font-size: 1.125rem;
          font-weight: 500;
          color: var(--text-primary, #fff);
        }

        .close-btn {
          width: 32px;
          height: 32px;
          border: none;
          border-radius: 0.5rem;
          background: transparent;
          color: var(--text-secondary, #a0a0b0);
          font-size: 1.25rem;
          cursor: pointer;
          transition: all 0.15s ease;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .close-btn:hover {
          background: var(--bg-surface, #1a1a2e);
          color: var(--text-primary, #fff);
        }

        .panel-body {
          display: flex;
          flex: 1;
          min-height: 0;
        }

        .sidebar {
          width: 200px;
          background: var(--bg-elevated, #252542);
          border-right: 1px solid var(--border-subtle, rgba(255,255,255,0.1));
          padding: 1rem 0;
        }

        .nav-item {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          padding: 0.75rem 1.5rem;
          color: var(--text-secondary, #a0a0b0);
          font-size: 0.875rem;
          cursor: pointer;
          transition: all 0.15s ease;
          border: none;
          background: none;
          width: 100%;
          text-align: left;
        }

        .nav-item:hover {
          background: var(--bg-surface, #1a1a2e);
          color: var(--text-primary, #fff);
        }

        .nav-item.active {
          background: rgba(76, 201, 240, 0.1);
          color: var(--accent-primary, #4cc9f0);
          border-right: 2px solid var(--accent-primary, #4cc9f0);
        }

        .nav-icon {
          font-size: 1.125rem;
        }

        .content {
          flex: 1;
          padding: 1.5rem;
          overflow-y: auto;
        }

        .section {
          display: none;
        }

        .section.active {
          display: block;
        }

        .section-title {
          font-size: 1rem;
          font-weight: 500;
          color: var(--text-primary, #fff);
          margin-bottom: 1rem;
        }

        .section-desc {
          font-size: 0.875rem;
          color: var(--text-secondary, #a0a0b0);
          margin-bottom: 1.5rem;
        }

        /* Source Tree Styles */
        .source-stats {
          display: flex;
          gap: 1.5rem;
          margin-bottom: 1.5rem;
          padding: 1rem;
          background: var(--bg-elevated, #252542);
          border-radius: 0.5rem;
        }

        .stat {
          text-align: center;
        }

        .stat-value {
          font-size: 1.5rem;
          font-weight: 600;
          color: var(--accent-primary, #4cc9f0);
        }

        .stat-label {
          font-size: 0.75rem;
          color: var(--text-muted, #606070);
          text-transform: uppercase;
        }

        .tree-container {
          background: var(--bg-elevated, #252542);
          border-radius: 0.5rem;
          padding: 1rem;
          max-height: calc(100% - 150px);
          overflow-y: auto;
        }

        .tree-node {
          user-select: none;
        }

        .tree-item {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          padding: 0.375rem 0.5rem;
          border-radius: 0.25rem;
          cursor: pointer;
          transition: background 0.1s ease;
        }

        .tree-item:hover {
          background: rgba(255, 255, 255, 0.05);
        }

        .tree-toggle {
          width: 16px;
          height: 16px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 0.625rem;
          color: var(--text-muted, #606070);
          transition: transform 0.15s ease;
        }

        .tree-toggle.expanded {
          transform: rotate(90deg);
        }

        .tree-toggle.hidden {
          visibility: hidden;
        }

        .tree-icon {
          font-size: 1rem;
        }

        .tree-name {
          flex: 1;
          font-size: 0.8125rem;
          color: var(--text-primary, #fff);
        }

        .tree-name.directory {
          font-weight: 500;
        }

        .tree-lines {
          font-size: 0.75rem;
          color: var(--text-muted, #606070);
          min-width: 50px;
          text-align: right;
        }

        .tree-children {
          padding-left: 1.25rem;
          display: none;
        }

        .tree-children.expanded {
          display: block;
        }

        .ext-js { color: #f7df1e; }
        .ext-py { color: #3776ab; }
        .ext-html { color: #e34f26; }
        .ext-css { color: #1572b6; }
        .ext-json { color: #a0a0b0; }
        .ext-md { color: #083fa1; }
        .ext-sh { color: #4eaa25; }
        .ext-stl { color: #ff6b6b; }

        /* Scrollbar styling */
        .content::-webkit-scrollbar,
        .tree-container::-webkit-scrollbar {
          width: 6px;
        }

        .content::-webkit-scrollbar-track,
        .tree-container::-webkit-scrollbar-track {
          background: transparent;
        }

        .content::-webkit-scrollbar-thumb,
        .tree-container::-webkit-scrollbar-thumb {
          background: var(--border-subtle, rgba(255,255,255,0.1));
          border-radius: 3px;
        }

        /* General settings */
        .setting-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 1rem;
          background: var(--bg-elevated, #252542);
          border-radius: 0.5rem;
          margin-bottom: 0.75rem;
        }

        .setting-info {
          flex: 1;
        }

        .setting-label {
          font-size: 0.875rem;
          color: var(--text-primary, #fff);
          margin-bottom: 0.25rem;
        }

        .setting-hint {
          font-size: 0.75rem;
          color: var(--text-muted, #606070);
        }

        .toggle {
          width: 48px;
          height: 26px;
          background: var(--bg-surface, #1a1a2e);
          border-radius: 13px;
          position: relative;
          cursor: pointer;
          transition: background 0.2s ease;
        }

        .toggle.active {
          background: var(--accent-primary, #4cc9f0);
        }

        .toggle::after {
          content: '';
          position: absolute;
          top: 3px;
          left: 3px;
          width: 20px;
          height: 20px;
          background: #fff;
          border-radius: 50%;
          transition: transform 0.2s ease;
        }

        .toggle.active::after {
          transform: translateX(22px);
        }

        .loading {
          text-align: center;
          padding: 2rem;
          color: var(--text-muted, #606070);
        }
      </style>

      <div class="overlay" id="overlay"></div>
      <div class="panel">
        <div class="panel-header">
          <h2>Settings</h2>
          <button class="close-btn" id="close-btn" title="Close">&times;</button>
        </div>
        <div class="panel-body">
          <nav class="sidebar">
            <button class="nav-item active" data-section="general">
              <span class="nav-icon">&#9881;</span>
              General
            </button>
            <button class="nav-item" data-section="source">
              <span class="nav-icon">&#128193;</span>
              Source Code
            </button>
            <button class="nav-item" data-section="about">
              <span class="nav-icon">&#9432;</span>
              About
            </button>
          </nav>
          <div class="content">
            <div class="section active" id="section-general">
              <h3 class="section-title">General Settings</h3>
              <p class="section-desc">Configure application preferences</p>

              <div class="setting-row">
                <div class="setting-info">
                  <div class="setting-label">Auto-rotate models</div>
                  <div class="setting-hint">Automatically rotate models in the viewer</div>
                </div>
                <div class="toggle active" data-setting="autoRotate"></div>
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <div class="setting-label">Save history</div>
                  <div class="setting-hint">Store query history and thumbnails locally</div>
                </div>
                <div class="toggle active" data-setting="saveHistory"></div>
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <div class="setting-label">Sound effects</div>
                  <div class="setting-hint">Play sounds on generation complete</div>
                </div>
                <div class="toggle" data-setting="soundEffects"></div>
              </div>
            </div>

            <div class="section" id="section-source">
              <h3 class="section-title">Source Code</h3>
              <p class="section-desc">Browse the project structure</p>

              <div id="source-content">
                <div class="loading">Loading source tree...</div>
              </div>
            </div>

            <div class="section" id="section-about">
              <h3 class="section-title">About Racer Garage</h3>
              <p class="section-desc">AI-Powered 3D Vehicle Studio</p>

              <div class="setting-row">
                <div class="setting-info">
                  <div class="setting-label">Version</div>
                  <div class="setting-hint">0.1.0</div>
                </div>
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <div class="setting-label">Built with</div>
                  <div class="setting-hint">Three.js, Vite, CADQuery, Ollama C3Dv0</div>
                </div>
              </div>

            </div>
          </div>
        </div>
      </div>
    `;
  }

  setupEventListeners() {
    // Close button
    this.shadowRoot.getElementById('close-btn').addEventListener('click', () => {
      this.close();
    });

    // Overlay click to close
    this.shadowRoot.getElementById('overlay').addEventListener('click', () => {
      this.close();
    });

    // Escape key to close
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) {
        this.close();
      }
    });

    // Navigation items
    this.shadowRoot.querySelectorAll('.nav-item').forEach(item => {
      item.addEventListener('click', () => {
        const section = item.dataset.section;
        this.switchSection(section);
      });
    });

    // Toggle switches
    this.shadowRoot.querySelectorAll('.toggle').forEach(toggle => {
      toggle.addEventListener('click', () => {
        toggle.classList.toggle('active');
        const setting = toggle.dataset.setting;
        this.dispatchEvent(new CustomEvent('setting-changed', {
          detail: { setting, value: toggle.classList.contains('active') }
        }));
      });
    });
  }

  switchSection(section) {
    // Update nav
    this.shadowRoot.querySelectorAll('.nav-item').forEach(item => {
      item.classList.toggle('active', item.dataset.section === section);
    });

    // Update content
    this.shadowRoot.querySelectorAll('.section').forEach(s => {
      s.classList.toggle('active', s.id === `section-${section}`);
    });

    this.currentSection = section;

    // Load source tree when switching to source section
    if (section === 'source' && !this.sourceTree) {
      this.loadSourceTree();
    }
  }

  async loadSourceTree() {
    const container = this.shadowRoot.getElementById('source-content');

    try {
      const response = await fetch('/src/data/source-tree.json');
      if (!response.ok) throw new Error('Source tree not found');

      this.sourceTree = await response.json();
      this.renderSourceTree();

    } catch (error) {
      container.innerHTML = `
        <div class="loading">
          Unable to load source tree.<br>
          Run <code>./start.sh</code> to generate it.
        </div>
      `;
    }
  }

  renderSourceTree() {
    const container = this.shadowRoot.getElementById('source-content');
    const { totals, tree, generated_at } = this.sourceTree;

    container.innerHTML = `
      <div class="source-stats">
        <div class="stat">
          <div class="stat-value">${totals.files}</div>
          <div class="stat-label">Files</div>
        </div>
        <div class="stat">
          <div class="stat-value">${totals.directories}</div>
          <div class="stat-label">Directories</div>
        </div>
        <div class="stat">
          <div class="stat-value">${totals.lines.toLocaleString()}</div>
          <div class="stat-label">Lines</div>
        </div>
        <div class="stat">
          <div class="stat-value">${(totals.size / 1024).toFixed(1)}</div>
          <div class="stat-label">KB</div>
        </div>
      </div>
      <div class="tree-container" id="tree-container">
        ${this.renderTreeNode(tree)}
      </div>
    `;

    // Setup tree toggle handlers
    this.setupTreeHandlers();
  }

  renderTreeNode(node, depth = 0) {
    if (node.type === 'directory') {
      const isExpanded = this.expandedPaths.has(node.name) || depth === 0;
      const hasChildren = node.children && node.children.length > 0;

      return `
        <div class="tree-node" data-path="${node.path || node.name}">
          <div class="tree-item">
            <span class="tree-toggle ${isExpanded ? 'expanded' : ''} ${!hasChildren ? 'hidden' : ''}">&#9654;</span>
            <span class="tree-icon">&#128193;</span>
            <span class="tree-name directory">${node.name}</span>
          </div>
          ${hasChildren ? `
            <div class="tree-children ${isExpanded ? 'expanded' : ''}">
              ${node.children.map(child => this.renderTreeNode(child, depth + 1)).join('')}
            </div>
          ` : ''}
        </div>
      `;
    } else {
      const icon = this.getFileIcon(node.extension);
      const extClass = node.extension ? `ext-${node.extension.slice(1)}` : '';

      return `
        <div class="tree-node" data-path="${node.path}">
          <div class="tree-item">
            <span class="tree-toggle hidden">&#9654;</span>
            <span class="tree-icon ${extClass}">${icon}</span>
            <span class="tree-name">${node.name}</span>
            ${node.lines !== undefined ? `<span class="tree-lines">${node.lines} lines</span>` : ''}
          </div>
        </div>
      `;
    }
  }

  getFileIcon(ext) {
    const icons = {
      '.js': '&#128220;',
      '.ts': '&#128220;',
      '.jsx': '&#128220;',
      '.tsx': '&#128220;',
      '.py': '&#128013;',
      '.html': '&#127760;',
      '.css': '&#127912;',
      '.scss': '&#127912;',
      '.json': '&#128196;',
      '.md': '&#128196;',
      '.txt': '&#128196;',
      '.sh': '&#9000;',
      '.stl': '&#128376;',
      '.png': '&#128444;',
      '.jpg': '&#128444;',
      '.svg': '&#128444;',
    };
    return icons[ext] || '&#128196;';
  }

  setupTreeHandlers() {
    const container = this.shadowRoot.getElementById('tree-container');
    if (!container) return;

    container.querySelectorAll('.tree-item').forEach(item => {
      item.addEventListener('click', () => {
        const node = item.closest('.tree-node');
        const children = node.querySelector('.tree-children');
        const toggle = item.querySelector('.tree-toggle');

        if (children) {
          const isExpanded = children.classList.toggle('expanded');
          toggle.classList.toggle('expanded', isExpanded);

          const path = node.dataset.path;
          if (isExpanded) {
            this.expandedPaths.add(path);
          } else {
            this.expandedPaths.delete(path);
          }
        }
      });
    });
  }

  open() {
    this.isOpen = true;
    this.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  close() {
    this.isOpen = false;
    this.classList.remove('open');
    document.body.style.overflow = '';
  }

  toggle() {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }
}

// Register the custom element
customElements.define('settings-panel', SettingsPanel);
