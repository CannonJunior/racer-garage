/**
 * Racer Garage Skills Registry
 *
 * Skills are modular, specialized capabilities that the agent can invoke.
 * Each skill has:
 * - name: Unique identifier
 * - description: What the skill does
 * - parameters: Expected inputs
 * - execute: The implementation function
 *
 * This follows Anthropic's Skills pattern for composable agent capabilities.
 */

import { c3dClient } from '../../lib/c3d-client.js';

/**
 * Skill: Generate Model
 * Creates a complete 3D vehicle model from a text description
 */
export const generateModelSkill = {
  name: 'generate-model',
  description: 'Generate a complete 3D vehicle model from a text description. Use this when the user wants to create a new vehicle like a car, aircraft, spaceship, or racer.',
  parameters: {
    prompt: {
      type: 'string',
      description: 'Detailed description of the vehicle to generate',
      required: true
    },
    name: {
      type: 'string',
      description: 'Optional name for the model file',
      required: false
    }
  },
  examples: [
    'Create a sleek futuristic racing car with large rear spoiler',
    'Generate a fighter jet with swept wings and twin engines',
    'Make a compact spaceship with rounded cockpit'
  ],
  async execute({ prompt, name }) {
    const result = await c3dClient.generateModel(prompt, name);
    return {
      success: result.success,
      message: result.success
        ? `Created model "${result.name}" at ${result.path}`
        : `Failed to generate model: ${result.error}`,
      data: result
    };
  }
};

/**
 * Skill: Generate Part
 * Creates a specific vehicle part or feature
 */
export const generatePartSkill = {
  name: 'generate-part',
  description: 'Generate a specific vehicle part or feature (wing, wheel, spoiler, engine, cockpit, etc.) that can be combined with other parts or swapped into existing models.',
  parameters: {
    prompt: {
      type: 'string',
      description: 'Description of the part to generate',
      required: true
    },
    type: {
      type: 'string',
      description: 'Part category: wing, wheel, spoiler, engine, cockpit, body, bumper, fin, exhaust, intake',
      required: true
    },
    name: {
      type: 'string',
      description: 'Optional name for the part',
      required: false
    }
  },
  examples: [
    'Create a delta wing for a fighter jet',
    'Generate a large rear spoiler for a race car',
    'Make a bubble cockpit canopy'
  ],
  async execute({ prompt, type, name }) {
    const result = await c3dClient.generatePart(prompt, type, name);
    return {
      success: result.success,
      message: result.success
        ? `Created ${type} part "${result.part.name}"`
        : `Failed to generate part: ${result.error}`,
      data: result
    };
  }
};

/**
 * Skill: List Parts
 * Shows all available parts in the library
 */
export const listPartsSkill = {
  name: 'list-parts',
  description: 'List all available parts in the parts library. Use this to see what parts are available for combining or swapping.',
  parameters: {
    type: {
      type: 'string',
      description: 'Optional filter by part type',
      required: false
    }
  },
  examples: [
    'Show me all available parts',
    'List all wing parts',
    'What spoilers do we have?'
  ],
  async execute({ type }) {
    const parts = await c3dClient.listParts();

    let filtered = parts;
    if (type) {
      filtered = parts.filter(p => p.type === type);
    }

    if (filtered.length === 0) {
      return {
        success: true,
        message: type
          ? `No ${type} parts found in the library.`
          : 'The parts library is empty. Generate some parts first!',
        data: { parts: [] }
      };
    }

    const summary = filtered.map(p => `- ${p.name} (${p.type}): ${p.description}`).join('\n');

    return {
      success: true,
      message: `Found ${filtered.length} parts:\n${summary}`,
      data: { parts: filtered }
    };
  }
};

/**
 * Skill: List Models
 * Shows all generated models
 */
export const listModelsSkill = {
  name: 'list-models',
  description: 'List all generated 3D models. Use this to see what complete vehicles have been created.',
  parameters: {},
  examples: [
    'Show me all generated models',
    'What vehicles have been created?'
  ],
  async execute() {
    const models = await c3dClient.listModels();

    if (models.length === 0) {
      return {
        success: true,
        message: 'No models have been generated yet.',
        data: { models: [] }
      };
    }

    const summary = models.map(m => `- ${m.name} (${(m.size / 1024).toFixed(1)}KB)`).join('\n');

    return {
      success: true,
      message: `Found ${models.length} models:\n${summary}`,
      data: { models }
    };
  }
};

/**
 * Skill: Combine Parts
 * Assembles multiple parts into a new model
 */
export const combinePartsSkill = {
  name: 'combine-parts',
  description: 'Combine multiple parts into a single assembled model. Specify parts and their positions to create a new vehicle from components.',
  parameters: {
    parts: {
      type: 'array',
      description: 'Array of parts to combine, each with path, position [x,y,z], and rotation [rx,ry,rz]',
      required: true
    },
    name: {
      type: 'string',
      description: 'Name for the combined model',
      required: false
    }
  },
  examples: [
    'Combine the delta_wing and jet_body parts',
    'Assemble a vehicle from the cockpit, fuselage, and wing parts'
  ],
  async execute({ parts, name }) {
    if (!parts || parts.length < 2) {
      return {
        success: false,
        message: 'Need at least 2 parts to combine.',
        data: null
      };
    }

    const result = await c3dClient.combineParts(parts, name);

    return {
      success: result.success,
      message: result.success
        ? `Combined ${result.parts_used} parts into "${result.name}"`
        : `Failed to combine parts: ${result.error}`,
      data: result
    };
  }
};

/**
 * Skill: Execute CADQuery
 * Runs custom CADQuery code for advanced users
 */
export const executeCodeSkill = {
  name: 'execute-code',
  description: 'Execute custom CADQuery Python code to create a 3D model. For advanced users who want direct control over the geometry.',
  parameters: {
    code: {
      type: 'string',
      description: 'CADQuery Python code to execute',
      required: true
    },
    name: {
      type: 'string',
      description: 'Name for the output model',
      required: false
    }
  },
  examples: [
    'Run this CADQuery code to create a custom shape'
  ],
  async execute({ code, name }) {
    const result = await c3dClient.executeCode(code, name);

    return {
      success: result.success,
      message: result.success
        ? `Executed code and created "${result.name}"`
        : `Execution failed: ${result.error}`,
      data: result
    };
  }
};

/**
 * Skill: Load Model
 * Loads a model into the 3D viewer
 */
export const loadModelSkill = {
  name: 'load-model',
  description: 'Load a generated model or part into the 3D viewer for preview.',
  parameters: {
    path: {
      type: 'string',
      description: 'Path to the model file',
      required: true
    }
  },
  examples: [
    'Load the fighter_jet model',
    'Show me the delta_wing part'
  ],
  async execute({ path }, context) {
    // This skill interacts with the UI
    if (context?.viewer) {
      context.viewer.setAttribute('model-src', path);
      return {
        success: true,
        message: `Loaded ${path} into the viewer.`,
        data: { path }
      };
    }

    return {
      success: false,
      message: 'Viewer not available.',
      data: null
    };
  }
};

/**
 * Skills Registry
 * All available skills indexed by name
 */
export const skillsRegistry = {
  'generate-model': generateModelSkill,
  'generate-part': generatePartSkill,
  'list-parts': listPartsSkill,
  'list-models': listModelsSkill,
  'combine-parts': combinePartsSkill,
  'execute-code': executeCodeSkill,
  'load-model': loadModelSkill
};

/**
 * Get skill by name
 */
export function getSkill(name) {
  return skillsRegistry[name] || null;
}

/**
 * Get all skills as array
 */
export function getAllSkills() {
  return Object.values(skillsRegistry);
}

/**
 * Format skills for LLM context
 */
export function getSkillsPrompt() {
  const skills = getAllSkills();

  return skills.map(skill => `
### ${skill.name}
${skill.description}

Parameters:
${Object.entries(skill.parameters).map(([name, spec]) =>
  `- ${name} (${spec.type}${spec.required ? ', required' : ''}): ${spec.description}`
).join('\n')}

Examples:
${skill.examples.map(e => `- "${e}"`).join('\n')}
`).join('\n---\n');
}
