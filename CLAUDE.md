# RACER-GARAGE

A lightweight 3D model viewer and customization toolkit for the Racer project. This project provides tools for displaying, customizing, and exporting vehicle models that can be used in the main `/home/junior/src/racer` game.

## Project Overview

**Purpose:** Create and manage 3D vehicle models (aircraft, race cars, spaceships) for use in the Racer game. Provides a web application for previewing, customizing, and selecting vehicles.

**Relationship to Racer Project:** This is a companion project to `/home/junior/src/racer` (a Flutter WebGL racing game). Assets and configurations from this project are designed to be compatible with the Racer's mesh format and configuration system.

## Tech Stack

| Component | Technology | Rationale |
|-----------|------------|-----------|
| **3D Viewer** | Three.js + @google/model-viewer | Industry standard, supports STL/GLTF, web component for easy embedding |
| **Framework** | Vanilla JS / Web Components | Maximum modularity, no framework lock-in, easy embedding |
| **Build Tool** | Vite | Fast, modern, supports module federation |
| **Styling** | CSS Custom Properties | Themeable, lightweight |
| **File Formats** | STL (primary), GLTF (extended) | STL for 3D printing compatibility, GLTF for animations |

## Project Structure

```
racer-garage/
├── CLAUDE.md                     # This file
├── package.json                  # Node dependencies
├── vite.config.js               # Build configuration
├── index.html                   # Main entry point
├── src/
│   ├── main.js                  # Application entry
│   ├── components/              # Web components
│   │   ├── model-viewer.js      # 3D model display component
│   │   ├── customization-panel.js # Color/part selection UI
│   │   ├── model-carousel.js    # Cycle through models
│   │   └── thumbnail-strip.js   # Model selection strip
│   ├── lib/                     # Core libraries
│   │   ├── stl-loader.js        # STL file parsing
│   │   ├── mesh-converter.js    # Convert to Racer format
│   │   ├── color-utils.js       # Color manipulation
│   │   └── animation.js         # Idle/display animations
│   ├── styles/                  # CSS
│   │   ├── main.css            # Global styles
│   │   └── themes/             # Theme variations
│   └── config/                  # Configuration
│       ├── vehicles.json        # Vehicle definitions
│       └── customizations.json  # Available customization options
├── assets/
│   ├── models/                  # 3D model files
│   │   ├── samples/            # Sample STL files
│   │   ├── aircraft/           # Aircraft models
│   │   ├── cars/               # Race car models
│   │   └── ships/              # Spaceship models
│   └── textures/               # Texture files (if needed)
├── scripts/
│   ├── generate-sample-stl.py  # Generate procedural STL files
│   └── convert-to-racer.js     # Export for Racer project
├── dist/                        # Build output
└── docs/                        # Documentation
    └── api.md                   # Component API documentation
```

## Design Principles

### 1. Modularity First
- Every component must work standalone
- No global state dependencies
- Event-driven communication between components
- Can be imported as ES module into any project

### 2. Racer Compatibility
- Output mesh format must match Racer's `Mesh` class:
  ```javascript
  {
    vertices: Float32Array,  // [x1, y1, z1, x2, y2, z2, ...]
    indices: Uint16Array,    // Triangle indices
    normals: Float32Array,   // Per-vertex normals
    colors: Float32Array     // RGBA per vertex
  }
  ```
- Configuration JSON must be compatible with `assets/config/vehicles.json`

### 3. Game UI Best Practices (from research)
Based on analysis of Fortnite, World of Warcraft, Gran Turismo, Star Citizen, M.A.S.S. Builder, and others:

- **Turntable Display:** Auto-rotate model with user override (camera controls)
- **Idle Animations:** Subtle movement to keep models "alive" (bobbing, lighting changes)
- **Modular UI:** Interface adapts based on customization context
- **Real-time Preview:** Changes apply instantly to 3D model
- **Separation of Concerns:** Visual customization separate from stats/performance
- **Multiple Access Points:** Different ways to access same customization features

### 4. Performance
- Lazy load models only when needed
- Use instancing for repeated geometry
- Keep triangle counts low (target: <5000 per vehicle for web)
- Cache loaded models in memory

## Development Commands

```bash
# Install dependencies
npm install

# Run development server (port 8119)
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview

# Generate sample STL files
python3 scripts/generate-sample-stl.py

# Export models for Racer project
npm run export-racer
```

## Port Configuration

**This project runs on port 8119** (Racer runs on 8118)

## Integration with Racer

### Embedding the Viewer
```html
<!-- In Racer project -->
<script type="module" src="./racer-garage/dist/racer-garage.es.js"></script>
<racer-garage-viewer
  model-src="./assets/models/aircraft.stl"
  auto-rotate
  camera-controls>
</racer-garage-viewer>
```

### Importing Mesh Data
```javascript
// In Racer's Dart code, load exported JSON
final meshData = await loadMeshData('assets/models/exported/aircraft.json');
final mesh = Mesh.fromJson(meshData);
```

## Component API

### `<racer-garage-viewer>`
Main 3D model viewer component.

**Attributes:**
- `model-src` - Path to model file (STL or GLTF)
- `auto-rotate` - Enable automatic rotation
- `rotation-speed` - Rotation speed in degrees/second (default: 30)
- `camera-controls` - Enable user camera interaction
- `background-color` - Canvas background color
- `primary-color` - Model primary color (hex)
- `secondary-color` - Model secondary color (hex)

**Events:**
- `model-loaded` - Fired when model finishes loading
- `customization-changed` - Fired when colors/parts change

### `<racer-garage-customizer>`
Customization panel for selecting colors and parts.

**Attributes:**
- `target` - ID of viewer component to control
- `config-src` - Path to customization config JSON

**Events:**
- `selection-changed` - Fired when user makes selection

## Animation System

### Display Animations
1. **Turntable** - Continuous Y-axis rotation
2. **Hover/Bob** - Subtle up/down oscillation (for aircraft/ships)
3. **Breathing Light** - Pulsing emission on engine/cockpit areas
4. **Reveal** - Dramatic entrance animation when model loads

### Idle Animation Best Practices
From research on Fortnite, Sonic, WoW character screens:
- Use variation in timing (don't repeat exact same motion)
- Add macro variations every 3-6 loops
- Blend/overlap fidgets so model is never completely still
- Smooth transitions into/out of idle state

## Configuration Files

### vehicles.json
```json
{
  "vehicles": [
    {
      "id": "fighter_alpha",
      "name": "Alpha Fighter",
      "class": "aircraft",
      "model": "assets/models/aircraft/alpha.stl",
      "thumbnail": "assets/thumbnails/alpha.png",
      "stats": {
        "speed": 85,
        "acceleration": 70,
        "handling": 75
      },
      "customization": {
        "colorSlots": ["primary", "secondary", "accent"],
        "parts": ["wings", "cockpit", "engines"]
      }
    }
  ]
}
```

### customizations.json
```json
{
  "colors": {
    "primary": ["#FF0000", "#00FF00", "#0000FF", "#FFFF00"],
    "secondary": ["#FFFFFF", "#000000", "#808080", "#C0C0C0"]
  },
  "parts": {
    "wings": ["standard", "swept", "delta"],
    "cockpit": ["standard", "bubble", "angular"]
  }
}
```

## External Resources

### STL File Sources
- [Thingiverse](https://www.thingiverse.com/tag:racecar) - Free STL files
- [Printables](https://www.printables.com/) - Community models
- [Sketchfab](https://sketchfab.com/tags/race-car) - High quality models
- [Free3D](https://free3d.com/3d-models/stl-aircraft) - Aircraft STL files

### Documentation
- [Three.js Documentation](https://threejs.org/docs/)
- [model-viewer Documentation](https://modelviewer.dev/docs/)
- [STL File Format](https://en.wikipedia.org/wiki/STL_(file_format))
- [GLTF Specification](https://www.khronos.org/gltf/)

## Testing

```bash
# Run unit tests
npm test

# Run visual regression tests
npm run test:visual

# Test in browser
npm run dev
# Then open http://localhost:8119
```

## AI Agent & Skills System

This project includes an AI-powered agent for generating 3D models using the C3Dv0 model via Ollama.

### Architecture

The agent uses a skills-based architecture following Anthropic's patterns:

```
User Input → Agent → Skill Selection → Skill Execution → Result
                ↓
            Ollama (qwen2.5:7b for reasoning)
                ↓
            C3Dv0 (for CADQuery code generation)
                ↓
            CADQuery (Python execution)
                ↓
            STL Export
```

### Available Skills

| Skill | Description |
|-------|-------------|
| `generate-model` | Create complete 3D vehicle from text description |
| `generate-part` | Create individual parts (wings, wheels, spoilers, etc.) |
| `list-parts` | Show available parts in library |
| `list-models` | Show generated models |
| `combine-parts` | Assemble parts into new models |
| `execute-code` | Run custom CADQuery code |
| `load-model` | Load model into 3D viewer |

### C3D Service

The C3D service (`services/c3d_service.py`) provides:
- REST API on port 8120
- Ollama integration for C3Dv0 model
- CADQuery code execution sandbox
- STL file generation and management

### Starting Services

```bash
# Start all services (recommended)
npm run dev:all

# Or start individually:
# Terminal 1: C3D service
source .venv/bin/activate
python3 services/c3d_service.py

# Terminal 2: Web UI
npm run dev
```

### Chat Commands

Users can interact via natural language or direct commands:

- `/create [description]` - Generate a vehicle
- `/part [type] [description]` - Create a part
- `/parts` - List available parts
- `/models` - List generated models
- `/help` - Show available commands

### Skills Development

To add new skills, create them in `src/agent/skills/index.js`:

```javascript
export const myNewSkill = {
  name: 'my-skill',
  description: 'What this skill does',
  parameters: {
    param1: { type: 'string', required: true, description: '...' }
  },
  examples: ['Example usage'],
  async execute({ param1 }, context) {
    // Implementation
    return { success: true, message: 'Done', data: {} };
  }
};

// Add to registry
skillsRegistry['my-skill'] = myNewSkill;
```

## Service Ports

| Service | Port | Description |
|---------|------|-------------|
| Racer (main game) | 8118 | Flutter WebGL game |
| Racer Garage (UI) | 8119 | This project's web UI |
| C3D Service | 8120 | AI model generation API |
| Ollama | 11434 | LLM inference server |

## Dependencies

### Python (in .venv)
- cadquery - CAD geometry library
- flask - HTTP server
- requests - HTTP client for Ollama

### Node.js
- three - 3D rendering
- vite - Build tool

### External
- Ollama with models:
  - `joshuaokolo/C3Dv0:latest` - CADQuery code generation
  - `qwen2.5:7b` - Agent reasoning

## Notes

- This project intentionally avoids heavy frameworks to maximize portability
- All components use Shadow DOM for style encapsulation
- Models should be optimized before adding (use tools like MeshLab or Blender)
- Prefer ASCII STL for debugging, binary STL for production (smaller file size)
- The C3D service requires the Python venv to be activated
- Generated models are saved to `assets/models/generated/`
- Parts are saved to `assets/models/parts/`
