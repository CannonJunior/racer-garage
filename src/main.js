/**
 * Racer Garage - Main Entry Point
 * 3D vehicle viewer and customization toolkit
 */

// Import components
import { RacerGarageViewer } from './components/model-viewer.js';
import { loadSTL } from './lib/stl-loader.js';
import { convertToRacerFormat } from './lib/mesh-converter.js';

// Register custom elements
customElements.define('racer-garage-viewer', RacerGarageViewer);

// Export for module usage
export { RacerGarageViewer, loadSTL, convertToRacerFormat };

// Application initialization
document.addEventListener('DOMContentLoaded', () => {
  initializeApp();
});

async function initializeApp() {
  const viewer = document.getElementById('main-viewer');
  const modelSelect = document.getElementById('model-select');
  const animationSelect = document.getElementById('animation-select');
  const rotationSpeed = document.getElementById('rotation-speed');
  const speedValue = document.getElementById('speed-value');
  const carousel = document.getElementById('carousel');

  // Control buttons
  const btnRotate = document.getElementById('btn-rotate');
  const btnReset = document.getElementById('btn-reset');
  const btnExport = document.getElementById('btn-export');

  // Initialize viewer with default model
  if (viewer) {
    viewer.setAttribute('model-src', modelSelect.value);
  }

  // Model selection
  modelSelect?.addEventListener('change', (e) => {
    viewer?.setAttribute('model-src', e.target.value);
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

  // Initialize carousel
  initializeCarousel(carousel, modelSelect);

  console.log('Racer Garage initialized');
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
