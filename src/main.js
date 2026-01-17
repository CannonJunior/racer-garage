/**
 * Racer Garage - Main Entry Point
 * AI-Powered 3D vehicle viewer and customization toolkit
 */

// Import components
import { RacerGarageViewer } from './components/model-viewer.js';
import { ChatInterface } from './components/chat-interface.js';
import { HistoryPanel } from './components/history-panel.js';
import { SettingsPanel } from './components/settings-panel.js';
import { QueuePanel } from './components/queue-panel.js';
import { loadSTL } from './lib/stl-loader.js';
import { convertToRacerFormat } from './lib/mesh-converter.js';
import { c3dClient } from './lib/c3d-client.js';

// Register custom elements
customElements.define('racer-garage-viewer', RacerGarageViewer);
// ChatInterface, HistoryPanel, SettingsPanel, and QueuePanel register themselves

// Export for module usage
export { RacerGarageViewer, ChatInterface, HistoryPanel, SettingsPanel, QueuePanel, loadSTL, convertToRacerFormat, c3dClient };

// Application state
const appState = {
  currentModel: null,
  generatedModels: [],
  parts: [],
  c3dServiceOnline: false
};

// Application initialization
document.addEventListener('DOMContentLoaded', () => {
  initializeApp();
});

async function initializeApp() {
  const viewer = document.getElementById('main-viewer');
  const chat = document.getElementById('chat');
  const historyPanel = document.getElementById('history-panel');
  const queuePanel = document.getElementById('queue-panel');
  const modelSelect = document.getElementById('model-select');
  const animationSelect = document.getElementById('animation-select');
  const rotationSpeed = document.getElementById('rotation-speed');
  const speedValue = document.getElementById('speed-value');
  const carousel = document.getElementById('carousel');
  const modelInfo = document.getElementById('model-info');

  // Control buttons
  const btnRotate = document.getElementById('btn-rotate');
  const btnReset = document.getElementById('btn-reset');
  const btnExport = document.getElementById('btn-export');
  const btnSettings = document.getElementById('settings-btn');
  const settingsPanel = document.getElementById('settings-panel');

  // Connect chat to viewer and history panel
  if (chat && viewer) {
    chat.setViewer(viewer);

    // Connect history panel to chat
    if (historyPanel) {
      chat.setHistoryPanel(historyPanel);

      // Listen for load model events from history
      historyPanel.addEventListener('load-model', (e) => {
        const { path } = e.detail;
        if (path) {
          viewer.setAttribute('model-src', path);
          updateModelInfo(path);
        }
      });
    }

    // Connect queue panel to chat
    if (queuePanel) {
      chat.setQueuePanel(queuePanel);
    }

    // Listen for model generation events
    chat.addEventListener('model-generated', async (e) => {
      const { path } = e.detail;
      console.log('Model generated:', path);

      // Add to generated models dropdown
      await refreshGeneratedModels();

      // Load the new model
      viewer.setAttribute('model-src', path);
      updateModelInfo(path);
    });
  }

  // Initialize viewer with default model
  if (viewer) {
    viewer.setAttribute('model-src', modelSelect.value);
    updateModelInfo(modelSelect.value);
  }

  // Check C3D service status
  checkC3DServiceStatus();
  setInterval(checkC3DServiceStatus, 30000); // Check every 30 seconds

  // Model selection
  modelSelect?.addEventListener('change', (e) => {
    viewer?.setAttribute('model-src', e.target.value);
    updateModelInfo(e.target.value);
    updateCarouselSelection(e.target.value);
  });

  // Animation selection
  animationSelect?.addEventListener('change', (e) => {
    viewer?.setAttribute('animation', e.target.value);
  });

  // Rotation speed
  rotationSpeed?.addEventListener('input', (e) => {
    const speed = e.target.value;
    speedValue.textContent = speed;
    viewer?.setAttribute('rotation-speed', speed);
  });

  // Color swatches
  document.querySelectorAll('.color-swatches').forEach(container => {
    const target = container.dataset.target;
    container.querySelectorAll('.swatch').forEach(swatch => {
      swatch.addEventListener('click', () => {
        // Update active state
        container.querySelectorAll('.swatch').forEach(s => s.classList.remove('active'));
        swatch.classList.add('active');

        // Update viewer
        const color = swatch.dataset.color;
        viewer?.setAttribute(`${target}-color`, color);
      });
    });
  });

  // Control buttons
  btnRotate?.addEventListener('click', () => {
    const isActive = btnRotate.classList.toggle('active');
    if (isActive) {
      viewer?.setAttribute('auto-rotate', '');
    } else {
      viewer?.removeAttribute('auto-rotate');
    }
  });

  btnReset?.addEventListener('click', () => {
    viewer?.resetCamera();
  });

  btnExport?.addEventListener('click', async () => {
    if (!viewer) return;
    const meshData = await viewer.exportMesh();
    if (meshData) {
      downloadJSON(meshData, 'vehicle-export.json');
    }
  });

  // Settings button
  btnSettings?.addEventListener('click', () => {
    settingsPanel?.toggle();
  });

  // Settings change handler
  settingsPanel?.addEventListener('setting-changed', (e) => {
    const { setting, value } = e.detail;
    console.log('Setting changed:', setting, value);

    // Handle specific settings
    if (setting === 'autoRotate' && viewer) {
      if (value) {
        viewer.setAttribute('auto-rotate', '');
        btnRotate?.classList.add('active');
      } else {
        viewer.removeAttribute('auto-rotate');
        btnRotate?.classList.remove('active');
      }
    }
  });

  // Panel tabs
  setupPanelTabs();

  // Initialize carousel
  initializeCarousel(carousel, modelSelect);

  // Load initial library data
  await refreshGeneratedModels();
  await refreshPartsLibrary();

  console.log('Racer Garage initialized');
}

async function checkC3DServiceStatus() {
  const statusElement = document.getElementById('service-status');
  if (!statusElement) return;

  const dot = statusElement.querySelector('.status-dot');
  const label = statusElement.querySelector('.status-label');

  try {
    const isOnline = await c3dClient.healthCheck();
    appState.c3dServiceOnline = isOnline;

    if (isOnline) {
      dot.classList.remove('offline');
      label.textContent = 'C3D Online';
    } else {
      dot.classList.add('offline');
      label.textContent = 'C3D Offline';
    }
  } catch {
    dot.classList.add('offline');
    label.textContent = 'C3D Offline';
    appState.c3dServiceOnline = false;
  }
}

async function refreshGeneratedModels() {
  try {
    const models = await c3dClient.listModels();
    appState.generatedModels = models;

    // Update dropdown
    const group = document.getElementById('generated-models-group');
    if (group) {
      group.innerHTML = models.map(m =>
        `<option value="${m.path}">${m.name}</option>`
      ).join('');
    }

    // Update library list
    const modelsList = document.getElementById('models-list');
    if (modelsList) {
      if (models.length === 0) {
        modelsList.innerHTML = '<p class="empty-state">No models generated yet.</p>';
      } else {
        modelsList.innerHTML = models.map(m => `
          <div class="library-item" data-path="${m.path}">
            <div>
              <div class="item-name">${m.name}</div>
              <div class="item-type">${(m.size / 1024).toFixed(1)} KB</div>
            </div>
          </div>
        `).join('');

        // Add click handlers
        modelsList.querySelectorAll('.library-item').forEach(item => {
          item.addEventListener('click', () => {
            const path = item.dataset.path;
            document.getElementById('model-select').value = path;
            document.getElementById('main-viewer')?.setAttribute('model-src', path);
            updateModelInfo(path);
          });
        });
      }
    }
  } catch (error) {
    console.warn('Could not fetch generated models:', error.message);
  }
}

async function refreshPartsLibrary() {
  try {
    const parts = await c3dClient.listParts();
    appState.parts = parts;

    const partsList = document.getElementById('parts-list');
    if (partsList) {
      if (parts.length === 0) {
        partsList.innerHTML = '<p class="empty-state">No parts generated yet. Use the chat to create parts!</p>';
      } else {
        partsList.innerHTML = parts.map(p => `
          <div class="library-item" data-path="${p.path}">
            <div>
              <div class="item-name">${p.name}</div>
              <div class="item-type">${p.type}</div>
            </div>
          </div>
        `).join('');

        // Add click handlers
        partsList.querySelectorAll('.library-item').forEach(item => {
          item.addEventListener('click', () => {
            const path = item.dataset.path;
            document.getElementById('main-viewer')?.setAttribute('model-src', path);
            updateModelInfo(path);
          });
        });
      }
    }
  } catch (error) {
    console.warn('Could not fetch parts library:', error.message);
  }
}

function setupPanelTabs() {
  const tabs = document.querySelectorAll('.panel-tabs .tab');
  const contents = document.querySelectorAll('.tab-content');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const targetId = `tab-${tab.dataset.tab}`;

      // Update tab states
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      // Update content visibility
      contents.forEach(c => {
        c.classList.toggle('active', c.id === targetId);
      });

      // Refresh library when switching to library tab
      if (tab.dataset.tab === 'library') {
        refreshGeneratedModels();
        refreshPartsLibrary();
      }

      // Refresh history when switching to history tab
      if (tab.dataset.tab === 'history') {
        const historyPanel = document.getElementById('history-panel');
        if (historyPanel && typeof historyPanel.loadHistory === 'function') {
          historyPanel.loadHistory();
        }
      }
    });
  });
}

function updateModelInfo(path) {
  const modelInfo = document.getElementById('model-info');
  if (!modelInfo) return;

  // Extract name from path
  const name = path.split('/').pop().replace('.stl', '').replace(/_/g, ' ');
  const nameSpan = modelInfo.querySelector('.model-name');
  if (nameSpan) {
    nameSpan.textContent = name.charAt(0).toUpperCase() + name.slice(1);
  }

  appState.currentModel = path;
}

function initializeCarousel(carousel, modelSelect) {
  if (!carousel) return;

  const models = [
    { id: 'models/samples/aircraft.stl', name: 'Aircraft', icon: '✈' },
    { id: 'models/samples/race_car.stl', name: 'Race Car', icon: '🏎' },
    { id: 'models/samples/spaceship.stl', name: 'Spaceship', icon: '🚀' },
    { id: 'models/samples/formula.stl', name: 'Formula', icon: '🏁' },
  ];

  carousel.innerHTML = models.map((model, index) => `
    <div class="carousel-item ${index === 0 ? 'active' : ''}" data-model="${model.id}">
      <span class="icon">${model.icon}</span>
      <span class="name">${model.name}</span>
    </div>
  `).join('');

  // Click handlers
  carousel.querySelectorAll('.carousel-item').forEach(item => {
    item.addEventListener('click', () => {
      const modelPath = item.dataset.model;
      modelSelect.value = modelPath;
      modelSelect.dispatchEvent(new Event('change'));
    });
  });
}

function updateCarouselSelection(modelPath) {
  document.querySelectorAll('.carousel-item').forEach(item => {
    item.classList.toggle('active', item.dataset.model === modelPath);
  });
}

function downloadJSON(data, filename) {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
