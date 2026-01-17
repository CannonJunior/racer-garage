/**
 * RacerGarageViewer - Web Component for 3D model display
 * Uses Three.js for rendering with STL file support
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';

export class RacerGarageViewer extends HTMLElement {
  static get observedAttributes() {
    return [
      'model-src',
      'auto-rotate',
      'rotation-speed',
      'camera-controls',
      'background-color',
      'primary-color',
      'secondary-color',
      'accent-color',
      'animation',
      'lighting-preset'
    ];
  }

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });

    // Three.js objects
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;
    this.model = null;
    this.loader = new STLLoader();

    // Animation state
    this.animationId = null;
    this.clock = new THREE.Clock();
    this.hoverOffset = 0;

    // Current settings
    this.settings = {
      autoRotate: true,
      rotationSpeed: 30,
      animation: 'both',
      primaryColor: '#4cc9f0',
      secondaryColor: '#7b2cbf',
      accentColor: '#06d6a0',
      backgroundColor: '#1a1a2e'
    };

    // Cached geometry data for export
    this.geometryData = null;
  }

  connectedCallback() {
    this.setupShadowDOM();
    this.initThreeJS();
    this.setupResizeObserver();
    this.animate();

    // Load initial model if specified
    const modelSrc = this.getAttribute('model-src');
    if (modelSrc) {
      this.loadModel(modelSrc);
    }
  }

  disconnectedCallback() {
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    }
    this.disposeThreeJS();
  }

  attributeChangedCallback(name, oldValue, newValue) {
    if (oldValue === newValue) return;

    switch (name) {
      case 'model-src':
        if (newValue) this.loadModel(newValue);
        break;
      case 'auto-rotate':
        this.settings.autoRotate = newValue !== null;
        break;
      case 'rotation-speed':
        this.settings.rotationSpeed = parseFloat(newValue) || 30;
        break;
      case 'background-color':
        this.settings.backgroundColor = newValue || '#1a1a2e';
        this.updateBackgroundColor();
        break;
      case 'primary-color':
        this.settings.primaryColor = newValue || '#4cc9f0';
        this.updateModelColors();
        break;
      case 'secondary-color':
        this.settings.secondaryColor = newValue || '#7b2cbf';
        this.updateModelColors();
        break;
      case 'accent-color':
        this.settings.accentColor = newValue || '#06d6a0';
        this.updateModelColors();
        break;
      case 'animation':
        this.settings.animation = newValue || 'both';
        break;
    }
  }

  setupShadowDOM() {
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block;
          width: 100%;
          height: 100%;
          min-height: 300px;
        }
        canvas {
          display: block;
          width: 100% !important;
          height: 100% !important;
        }
        .loading-overlay {
          position: absolute;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(13, 13, 20, 0.8);
          color: #a0a0b0;
          font-family: system-ui, sans-serif;
          font-size: 0.875rem;
          opacity: 0;
          pointer-events: none;
          transition: opacity 0.3s ease;
        }
        .loading-overlay.visible {
          opacity: 1;
          pointer-events: auto;
        }
        .container {
          position: relative;
          width: 100%;
          height: 100%;
        }
      </style>
      <div class="container">
        <div class="loading-overlay" id="loading">Loading model...</div>
      </div>
    `;

    this.container = this.shadowRoot.querySelector('.container');
    this.loadingOverlay = this.shadowRoot.getElementById('loading');
  }

  initThreeJS() {
    const width = this.clientWidth || 800;
    const height = this.clientHeight || 600;

    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.settings.backgroundColor);

    // Camera
    this.camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 1000);
    this.camera.position.set(15, 10, 15);
    this.camera.lookAt(0, 0, 0);

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.minDistance = 5;
    this.controls.maxDistance = 50;

    // Lighting
    this.setupLighting();

    // Ground plane (subtle grid)
    this.setupGround();
  }

  setupLighting() {
    // Ambient light
    const ambient = new THREE.AmbientLight(0x404050, 0.5);
    this.scene.add(ambient);

    // Main directional light (sun)
    const mainLight = new THREE.DirectionalLight(0xffffff, 1.0);
    mainLight.position.set(50, 100, 50);
    mainLight.castShadow = true;
    mainLight.shadow.mapSize.width = 2048;
    mainLight.shadow.mapSize.height = 2048;
    mainLight.shadow.camera.near = 0.5;
    mainLight.shadow.camera.far = 500;
    mainLight.shadow.camera.left = -50;
    mainLight.shadow.camera.right = 50;
    mainLight.shadow.camera.top = 50;
    mainLight.shadow.camera.bottom = -50;
    this.scene.add(mainLight);

    // Fill light (softer, from opposite side)
    const fillLight = new THREE.DirectionalLight(0x8080ff, 0.3);
    fillLight.position.set(-30, 30, -30);
    this.scene.add(fillLight);

    // Rim light (for outline effect)
    const rimLight = new THREE.DirectionalLight(0xffffff, 0.4);
    rimLight.position.set(0, 50, -50);
    this.scene.add(rimLight);
  }

  setupGround() {
    // Grid helper
    const grid = new THREE.GridHelper(40, 40, 0x303040, 0x202030);
    grid.position.y = -5;
    this.scene.add(grid);
  }

  setupResizeObserver() {
    this.resizeObserver = new ResizeObserver(entries => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          this.handleResize(width, height);
        }
      }
    });
    this.resizeObserver.observe(this);
  }

  handleResize(width, height) {
    if (!this.camera || !this.renderer) return;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  async loadModel(url) {
    this.showLoading(true);

    try {
      const geometry = await this.loadSTLGeometry(url);

      // Remove existing model
      if (this.model) {
        this.scene.remove(this.model);
        this.model.geometry?.dispose();
        this.model.material?.dispose();
      }

      // Center and scale geometry
      geometry.computeBoundingBox();
      geometry.center();

      const box = geometry.boundingBox;
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z);
      const scale = 8 / maxDim; // Normalize to fit in view
      geometry.scale(scale, scale, scale);

      // Store geometry data for export
      this.geometryData = this.extractGeometryData(geometry);

      // Create material with gradient colors
      const material = new THREE.MeshPhongMaterial({
        color: new THREE.Color(this.settings.primaryColor),
        specular: 0x111111,
        shininess: 50,
        flatShading: false
      });

      // Create mesh
      this.model = new THREE.Mesh(geometry, material);
      this.model.castShadow = true;
      this.model.receiveShadow = true;
      this.scene.add(this.model);

      // Reset camera to frame model
      this.resetCamera();

      // Dispatch event
      this.dispatchEvent(new CustomEvent('model-loaded', {
        detail: {
          vertices: geometry.attributes.position.count,
          triangles: geometry.attributes.position.count / 3,
          bounds: {
            min: box.min.toArray(),
            max: box.max.toArray()
          }
        }
      }));

    } catch (error) {
      console.error('Failed to load model:', error);
    } finally {
      this.showLoading(false);
    }
  }

  loadSTLGeometry(url) {
    return new Promise((resolve, reject) => {
      this.loader.load(
        url,
        (geometry) => {
          geometry.computeVertexNormals();
          resolve(geometry);
        },
        undefined,
        reject
      );
    });
  }

  extractGeometryData(geometry) {
    const positions = geometry.attributes.position;
    const normals = geometry.attributes.normal;

    return {
      vertices: Array.from(positions.array),
      normals: normals ? Array.from(normals.array) : null,
      vertexCount: positions.count,
      triangleCount: positions.count / 3
    };
  }

  updateBackgroundColor() {
    if (this.scene) {
      this.scene.background = new THREE.Color(this.settings.backgroundColor);
    }
  }

  updateModelColors() {
    if (this.model && this.model.material) {
      this.model.material.color.set(this.settings.primaryColor);
      this.model.material.needsUpdate = true;

      this.dispatchEvent(new CustomEvent('customization-changed', {
        detail: {
          colors: {
            primary: this.settings.primaryColor,
            secondary: this.settings.secondaryColor,
            accent: this.settings.accentColor
          }
        }
      }));
    }
  }

  animate() {
    this.animationId = requestAnimationFrame(() => this.animate());

    const delta = this.clock.getDelta();
    const elapsed = this.clock.getElapsedTime();

    // Update controls
    if (this.controls) {
      this.controls.update();
    }

    // Model animations
    if (this.model) {
      const anim = this.settings.animation;

      // Turntable rotation
      if (this.settings.autoRotate && (anim === 'turntable' || anim === 'both')) {
        const rotationRadians = (this.settings.rotationSpeed * Math.PI / 180) * delta;
        this.model.rotation.y += rotationRadians;
      }

      // Hover/bob animation
      if (anim === 'hover' || anim === 'both') {
        this.hoverOffset = Math.sin(elapsed * 2) * 0.15;
        this.model.position.y = this.hoverOffset;
      } else {
        this.model.position.y = 0;
      }
    }

    // Render
    if (this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  showLoading(visible) {
    if (this.loadingOverlay) {
      this.loadingOverlay.classList.toggle('visible', visible);
    }
  }

  // Public API methods

  resetCamera() {
    if (!this.camera || !this.controls) return;

    this.camera.position.set(15, 10, 15);
    this.camera.lookAt(0, 0, 0);
    this.controls.reset();
  }

  setColors(primary, secondary, accent) {
    if (primary) this.settings.primaryColor = primary;
    if (secondary) this.settings.secondaryColor = secondary;
    if (accent) this.settings.accentColor = accent;
    this.updateModelColors();
  }

  playAnimation(type) {
    this.settings.animation = type || 'both';
  }

  pauseAnimation() {
    this.settings.animation = 'none';
  }

  /**
   * Capture a thumbnail image of the current model view
   * @param {number} width - Thumbnail width (default 256)
   * @param {number} height - Thumbnail height (default 256)
   * @returns {Promise<string>} - Base64 encoded PNG image data URL
   */
  async captureThumbnail(width = 256, height = 256) {
    if (!this.model || !this.renderer || !this.scene || !this.camera) {
      return null;
    }

    // Store original state
    const originalSize = new THREE.Vector2();
    this.renderer.getSize(originalSize);
    const originalAspect = this.camera.aspect;
    const originalAutoRotate = this.settings.autoRotate;
    const originalAnimation = this.settings.animation;
    const originalModelY = this.model.position.y;

    try {
      // Temporarily disable animations for clean capture
      this.settings.autoRotate = false;
      this.settings.animation = 'none';
      this.model.position.y = 0;

      // Set up for thumbnail render
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(width, height);

      // Render the scene
      this.renderer.render(this.scene, this.camera);

      // Capture as data URL
      const dataUrl = this.renderer.domElement.toDataURL('image/png');

      return dataUrl;

    } finally {
      // Restore original state
      this.camera.aspect = originalAspect;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(originalSize.x, originalSize.y);
      this.settings.autoRotate = originalAutoRotate;
      this.settings.animation = originalAnimation;
      this.model.position.y = originalModelY;

      // Re-render at original size
      this.renderer.render(this.scene, this.camera);
    }
  }

  /**
   * Capture thumbnail and return just the base64 data (without data URL prefix)
   * @param {number} width - Thumbnail width
   * @param {number} height - Thumbnail height
   * @returns {Promise<string>} - Base64 encoded PNG data
   */
  async captureThumbnailData(width = 256, height = 256) {
    const dataUrl = await this.captureThumbnail(width, height);
    if (!dataUrl) return null;

    // Remove the data:image/png;base64, prefix
    return dataUrl.replace(/^data:image\/png;base64,/, '');
  }

  async exportMesh() {
    if (!this.geometryData) {
      console.warn('No model loaded to export');
      return null;
    }

    // Convert to Racer-compatible format
    const vertices = new Float32Array(this.geometryData.vertices);
    const normals = this.geometryData.normals
      ? new Float32Array(this.geometryData.normals)
      : null;

    // Generate indices (assuming non-indexed geometry from STL)
    const indices = new Uint16Array(this.geometryData.vertexCount);
    for (let i = 0; i < indices.length; i++) {
      indices[i] = i;
    }

    // Generate per-vertex colors based on current color
    const color = new THREE.Color(this.settings.primaryColor);
    const colors = new Float32Array(this.geometryData.vertexCount * 4);
    for (let i = 0; i < this.geometryData.vertexCount; i++) {
      colors[i * 4 + 0] = color.r;
      colors[i * 4 + 1] = color.g;
      colors[i * 4 + 2] = color.b;
      colors[i * 4 + 3] = 1.0;
    }

    return {
      name: 'exported_model',
      format: 'racer_mesh_v1',
      vertices: Array.from(vertices),
      indices: Array.from(indices),
      normals: normals ? Array.from(normals) : null,
      colors: Array.from(colors),
      triangleCount: this.geometryData.triangleCount,
      metadata: {
        source: 'racer-garage',
        exportedAt: new Date().toISOString(),
        customization: {
          primaryColor: this.settings.primaryColor,
          secondaryColor: this.settings.secondaryColor,
          accentColor: this.settings.accentColor
        }
      }
    };
  }

  disposeThreeJS() {
    // Dispose of Three.js resources
    if (this.model) {
      this.model.geometry?.dispose();
      this.model.material?.dispose();
    }

    if (this.renderer) {
      this.renderer.dispose();
    }

    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;
    this.model = null;
  }
}
