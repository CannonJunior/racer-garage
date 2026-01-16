# Racer-Garage Implementation Plan

## Executive Summary

This document outlines the implementation plan for a modular 3D vehicle viewer and customization web application designed to integrate with the Racer project. The application will display vehicle models (aircraft, race cars, spaceships) with interactive customization capabilities, drawing inspiration from best-in-class game UI/UX patterns.

## Research Findings

### Game UI/UX Analysis

| Game | Key Features | Applicable Patterns |
|------|--------------|---------------------|
| **Gran Turismo** | Modular UI adapts to customization stages | Context-aware interface, progressive disclosure |
| **Forza Horizon** | Color grid (20 colors x 9 saturation), livery editor | Comprehensive color picker, layered customization |
| **World of Tanks** | Interactive 3D preview, real-time model updates, comparison feature | Live preview, before/after, multi-vehicle comparison |
| **Star Citizen** | Multiple access points (mobiGlas, terminals, website), recent UI overhaul (3.24.1) | Multi-platform consistency, accessible customization |
| **M.A.S.S. Builder** | Visual customization separated from stats, copy paint styles across parts | Cosmetic/functional separation, style presets |
| **Fortnite** | Custom vehicle UI via API, show/hide options | Developer-extensible UI, toggle-based interface |
| **Mechabellum** | 3D unit viewer in customization menu, tech tree selection | Preview with stats, unlock progression |
| **Mario Kart** | Simple character select, animated previews | Quick selection, personality through animation |

### Animation Best Practices

From research on idle animations and 3D model presentation:

1. **Turntable Display**
   - Auto-rotate at 20-45 degrees/second
   - Allow user override with orbit controls
   - Reset rotation option

2. **Idle Animations**
   - Subtle breathing/bobbing motion (±0.5-2% of model height)
   - Variation in timing to avoid robotic feel
   - Macro variations every 3-6 animation loops
   - Blend fidgets so model is never completely still

3. **Transition Animations**
   - Smooth entrance/reveal when model loads
   - Crossfade between model swaps (300ms default)
   - Scale/fade transitions for customization changes

4. **Environmental Effects**
   - Pulsing lighting on engines/cockpit
   - Particle effects for engine exhaust (optional)
   - Dynamic shadows/reflections

### Technology Selection

| Requirement | Solution | Alternatives Considered |
|-------------|----------|------------------------|
| 3D Rendering | Three.js | Babylon.js (heavier), PlayCanvas (commercial) |
| Web Component | @google/model-viewer | Custom Three.js viewer (more work), react-stl-viewer (React dependency) |
| STL Loading | Three.js STLLoader | ViewSTL plugin (external dependency) |
| Build System | Vite | Webpack (slower), Rollup (less features) |
| Styling | CSS Custom Properties + Shadow DOM | Tailwind (adds build complexity), Styled Components (React) |

---

## Architecture Design

### Component Hierarchy

```
┌─────────────────────────────────────────────────────────────────┐
│                        racer-garage-app                         │
│  ┌──────────────────────────────┬────────────────────────────┐  │
│  │      model-showcase          │     customization-panel    │  │
│  │  ┌────────────────────────┐  │  ┌──────────────────────┐  │  │
│  │  │   racer-garage-viewer  │  │  │    color-picker      │  │  │
│  │  │   (3D canvas)          │  │  │    part-selector     │  │  │
│  │  └────────────────────────┘  │  │    preset-gallery    │  │  │
│  │  ┌────────────────────────┐  │  │    stats-display     │  │  │
│  │  │   animation-controls   │  │  └──────────────────────┘  │  │
│  │  │   (play/pause/rotate)  │  │                            │  │
│  │  └────────────────────────┘  │                            │  │
│  └──────────────────────────────┴────────────────────────────┘  │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │                    model-carousel                          │ │
│  │  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐   │ │
│  │  │thumb │ │thumb │ │thumb │ │thumb │ │thumb │ │thumb │   │ │
│  │  └──────┘ └──────┘ └──────┘ └──────┘ └──────┘ └──────┘   │ │
│  └────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

### Data Flow

```
User Interaction
       │
       ▼
┌─────────────────┐    Events    ┌─────────────────┐
│  Customization  │──────────────▶│  Model Viewer   │
│     Panel       │              │    Component    │
└─────────────────┘              └────────┬────────┘
       │                                  │
       ▼                                  ▼
┌─────────────────┐              ┌─────────────────┐
│  Config Store   │              │  Three.js Scene │
│  (vehicles.json)│              │  (renders model)│
└─────────────────┘              └─────────────────┘
       │
       ▼
┌─────────────────┐
│  Export Module  │───────▶ Racer Project
│  (mesh format)  │         (compatible JSON)
└─────────────────┘
```

### Module Structure

```javascript
// Entry point - main.js
export { RacerGarageViewer } from './components/model-viewer.js';
export { CustomizationPanel } from './components/customization-panel.js';
export { ModelCarousel } from './components/model-carousel.js';
export { convertToRacerFormat } from './lib/mesh-converter.js';
export { loadSTL } from './lib/stl-loader.js';

// Bundle as ES module for embedding
// Also provide IIFE for script tag usage
```

---

## Implementation Phases

### Phase 1: Core Viewer (Week 1)

**Goal:** Functional 3D model viewer with basic controls

**Tasks:**
1. Project setup (Vite, npm, directory structure)
2. Implement `<racer-garage-viewer>` web component
   - Three.js scene setup
   - STL file loading
   - Orbit controls
   - Auto-rotate functionality
3. Basic styling and responsive layout
4. Load and display sample STL files

**Deliverables:**
- Working viewer component
- Development server on port 8119
- Sample models visible and rotatable

### Phase 2: Customization System (Week 2)

**Goal:** Color and part customization with live preview

**Tasks:**
1. Implement `<customization-panel>` component
   - Color picker (primary, secondary, accent)
   - Part selector dropdown/grid
2. Real-time color application to model
3. Configuration file system (vehicles.json, customizations.json)
4. Save/load customization presets (localStorage)

**Deliverables:**
- Customization panel with working controls
- Live preview of color changes
- Preset save/load functionality

### Phase 3: Animation System (Week 3)

**Goal:** Engaging display animations inspired by game UIs

**Tasks:**
1. Implement animation controller
   - Turntable rotation
   - Idle bob/hover animation
   - Breathing light effect on engines
2. Entrance/exit animations
3. Smooth transitions between models
4. Animation controls (play/pause/speed)

**Deliverables:**
- Animated model display
- User-controllable animation settings
- Smooth model transitions

### Phase 4: Model Selection UI (Week 4)

**Goal:** Full vehicle selection experience

**Tasks:**
1. Implement `<model-carousel>` component
   - Horizontal scrolling thumbnail strip
   - Keyboard navigation (arrow keys)
   - Touch/swipe support
2. Thumbnail generation system
3. Vehicle class filtering (aircraft, cars, ships)
4. Stats comparison view

**Deliverables:**
- Complete selection UI
- Working carousel with thumbnails
- Filter and comparison features

### Phase 5: Racer Integration (Week 5)

**Goal:** Seamless integration with main Racer project

**Tasks:**
1. Implement mesh export format compatible with Racer
   ```javascript
   // Output format
   {
     vertices: Float32Array,
     indices: Uint16Array,
     normals: Float32Array,
     colors: Float32Array
   }
   ```
2. Configuration export (matches Racer's vehicles.json schema)
3. Create embeddable bundle (ES module + IIFE)
4. Documentation and integration guide

**Deliverables:**
- Export functionality to Racer format
- Embeddable bundle
- Integration documentation

### Phase 6: Polish & Extended Features (Week 6)

**Goal:** Production-ready application

**Tasks:**
1. Performance optimization
   - Model LOD (level of detail) system
   - Lazy loading
   - Memory management
2. Accessibility improvements
   - Keyboard navigation
   - Screen reader support
   - Reduced motion option
3. Additional features
   - GLTF support (for animated models)
   - Screenshot/share functionality
   - Multiple lighting presets

**Deliverables:**
- Optimized, accessible application
- Extended format support
- Share functionality

---

## Component Specifications

### `<racer-garage-viewer>`

```javascript
class RacerGarageViewer extends HTMLElement {
  // Observed attributes
  static get observedAttributes() {
    return [
      'model-src',        // Path to STL/GLTF file
      'auto-rotate',      // Enable auto-rotation
      'rotation-speed',   // Degrees per second (default: 30)
      'camera-controls',  // Enable orbit controls
      'background-color', // Canvas background (default: #1a1a2e)
      'primary-color',    // Model primary color
      'secondary-color',  // Model secondary color
      'accent-color',     // Model accent color
      'animation',        // Animation type: 'turntable' | 'hover' | 'both' | 'none'
      'lighting-preset'   // 'studio' | 'outdoor' | 'dramatic'
    ];
  }

  // Public methods
  loadModel(url) {}
  setColors(primary, secondary, accent) {}
  playAnimation(name) {}
  pauseAnimation() {}
  resetCamera() {}
  exportMesh() {} // Returns Racer-compatible format

  // Events
  // 'model-loaded' - { detail: { vertices, triangles, bounds } }
  // 'customization-changed' - { detail: { colors, parts } }
  // 'animation-complete' - { detail: { animation } }
}
```

### `<customization-panel>`

```javascript
class CustomizationPanel extends HTMLElement {
  static get observedAttributes() {
    return [
      'target',       // ID of viewer to control
      'config-src',   // Path to customizations.json
      'compact',      // Compact layout mode
      'show-presets'  // Show preset gallery
    ];
  }

  // Public methods
  loadConfig(url) {}
  getCustomization() {} // Returns current settings
  setCustomization(config) {}
  savePreset(name) {}
  loadPreset(name) {}

  // Events
  // 'selection-changed' - { detail: { type, value } }
  // 'preset-saved' - { detail: { name, config } }
  // 'preset-loaded' - { detail: { name, config } }
}
```

### `<model-carousel>`

```javascript
class ModelCarousel extends HTMLElement {
  static get observedAttributes() {
    return [
      'config-src',    // Path to vehicles.json
      'filter',        // Vehicle class filter
      'selected',      // Currently selected model ID
      'show-stats',    // Show stats on hover
      'orientation'    // 'horizontal' | 'vertical'
    ];
  }

  // Public methods
  selectModel(id) {}
  nextModel() {}
  previousModel() {}
  filterByClass(className) {}

  // Events
  // 'model-selected' - { detail: { id, name, class, model } }
  // 'filter-changed' - { detail: { filter } }
}
```

---

## UI/UX Design Specifications

### Color Scheme

```css
:root {
  /* Background layers */
  --bg-deep: #0d0d14;
  --bg-surface: #1a1a2e;
  --bg-elevated: #252542;

  /* Accent colors */
  --accent-primary: #4cc9f0;
  --accent-secondary: #7b2cbf;
  --accent-success: #06d6a0;
  --accent-warning: #ffd166;

  /* Text */
  --text-primary: #ffffff;
  --text-secondary: #a0a0b0;
  --text-muted: #606070;

  /* Interactive */
  --interactive-hover: rgba(76, 201, 240, 0.2);
  --interactive-active: rgba(76, 201, 240, 0.4);
}
```

### Layout Breakpoints

| Breakpoint | Width | Layout |
|------------|-------|--------|
| Mobile | < 640px | Stacked: viewer on top, controls below |
| Tablet | 640-1024px | Side-by-side: 60/40 split |
| Desktop | > 1024px | Side-by-side: 70/30 split with expanded controls |

### Animation Timing

```css
:root {
  /* Transitions */
  --transition-fast: 150ms ease-out;
  --transition-normal: 300ms ease-out;
  --transition-slow: 500ms ease-out;

  /* Animations */
  --animation-turntable: 12s linear infinite;
  --animation-hover: 3s ease-in-out infinite;
  --animation-pulse: 2s ease-in-out infinite;
}
```

### Interaction Patterns

1. **Model Selection**
   - Click thumbnail to select
   - Arrow keys for navigation
   - Scroll wheel on carousel to browse
   - Touch swipe on mobile

2. **Camera Controls**
   - Left drag: rotate camera
   - Right drag: pan camera
   - Scroll: zoom in/out
   - Double-click: reset view
   - R key: reset rotation

3. **Customization**
   - Click color swatch to select
   - Click part to cycle through options
   - Shift+click for color picker dialog
   - Ctrl+S to save preset

---

## File Formats

### STL (Primary)

Used for model geometry. Both ASCII and binary formats supported.

```
solid model_name
  facet normal ni nj nk
    outer loop
      vertex v1x v1y v1z
      vertex v2x v2y v2z
      vertex v3x v3y v3z
    endloop
  endfacet
  ...
endsolid model_name
```

### Racer Export Format

JSON format compatible with Racer's mesh system:

```json
{
  "name": "alpha_fighter",
  "format": "racer_mesh_v1",
  "vertices": [1.0, 2.0, 3.0, ...],
  "indices": [0, 1, 2, ...],
  "normals": [0.0, 1.0, 0.0, ...],
  "colors": [1.0, 0.0, 0.0, 1.0, ...],
  "bounds": {
    "min": [-5, -2, -10],
    "max": [5, 3, 10]
  },
  "triangleCount": 500,
  "metadata": {
    "source": "racer-garage",
    "exportedAt": "2026-01-16T12:00:00Z",
    "customization": {
      "primaryColor": "#FF0000",
      "secondaryColor": "#FFFFFF"
    }
  }
}
```

---

## Testing Strategy

### Unit Tests
- STL parsing (ASCII and binary)
- Mesh conversion to Racer format
- Color utility functions
- Configuration loading

### Component Tests
- Viewer renders correctly
- Controls respond to input
- Events fire appropriately
- Attributes update view

### Visual Regression Tests
- Model renders consistently
- Colors apply correctly
- Animations smooth at 60fps
- Responsive layouts work

### Integration Tests
- Racer project can import exported meshes
- Embedded viewer works in Racer
- Configuration files are compatible

---

## Performance Targets

| Metric | Target | Measurement |
|--------|--------|-------------|
| Initial load | < 2s | Lighthouse |
| Model load | < 500ms | Custom timing |
| Frame rate | 60 fps | Chrome DevTools |
| Memory (idle) | < 100MB | Chrome Task Manager |
| Bundle size | < 200KB gzipped | Vite build output |

---

## Security Considerations

1. **File Validation**
   - Validate STL file headers before parsing
   - Limit file size (max 50MB)
   - Sanitize file names

2. **Content Security**
   - No eval() or innerHTML with user content
   - CSP-compatible implementation
   - Sanitize configuration JSON

3. **Local Storage**
   - Encrypt sensitive presets (if any)
   - Clear old data to prevent storage overflow
   - No PII stored

---

## Documentation Requirements

1. **README.md** - Quick start guide
2. **CLAUDE.md** - Project guidelines (created)
3. **docs/api.md** - Component API reference
4. **docs/integration.md** - Racer integration guide
5. **docs/customization.md** - How to add new models/options

---

## Success Criteria

### MVP (Phases 1-2)
- [ ] Viewer loads and displays STL files
- [ ] Auto-rotate and camera controls work
- [ ] Basic color customization functional
- [ ] Runs on port 8119

### Full Release (Phases 1-5)
- [ ] All components functional
- [ ] Animations smooth and engaging
- [ ] Model carousel with filtering
- [ ] Export to Racer format works
- [ ] Embeddable as module

### Production (Phase 6)
- [ ] Performance targets met
- [ ] Accessibility compliant (WCAG 2.1 AA)
- [ ] Documentation complete
- [ ] Cross-browser tested (Chrome, Firefox, Safari, Edge)

---

## Appendix: Game UI Reference Gallery

### World of Tanks Garage
- 3D vehicle in center with dramatic lighting
- Vehicle stats panel on right
- Tech tree access at top
- Crew/equipment below vehicle

### Star Citizen Ship Customizer
- Full 3D ship in hangar environment
- Paint/customization tabs
- Equipment loadout separate screen
- Save/share functionality

### Gran Turismo Livery Editor
- Split view: 3D preview + 2D editor
- Layer-based decal system
- Color picker with manufacturer options
- Camera angles for different views

### M.A.S.S. Builder
- Full mech in center
- Part categories as tabs
- Color/camo with copy functionality
- Stats completely separate from visuals

---

*Document Version: 1.0*
*Last Updated: 2026-01-16*
