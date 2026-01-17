/**
 * C3D Client
 * JavaScript client for the C3D integration service
 */

const C3D_SERVICE_URL = 'http://localhost:8120';

/**
 * C3D API Client
 */
export class C3DClient {
  constructor(baseUrl = C3D_SERVICE_URL) {
    this.baseUrl = baseUrl;
  }

  /**
   * Check if C3D service is available
   */
  async healthCheck() {
    try {
      const response = await fetch(`${this.baseUrl}/health`);
      return response.ok;
    } catch {
      return false;
    }
  }

  /**
   * Generate a complete 3D model from text description
   * @param {string} prompt - Description of the model to generate
   * @param {string} name - Optional name for the model
   * @returns {Promise<Object>} Generation result
   */
  async generateModel(prompt, name = null) {
    const response = await fetch(`${this.baseUrl}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, name })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Generation failed');
    }

    return response.json();
  }

  /**
   * Generate a vehicle part/feature
   * @param {string} prompt - Description of the part
   * @param {string} type - Part type (wing, wheel, spoiler, engine, etc.)
   * @param {string} name - Optional name for the part
   * @returns {Promise<Object>} Generation result
   */
  async generatePart(prompt, type = 'generic', name = null) {
    const response = await fetch(`${this.baseUrl}/generate-part`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, type, name })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Part generation failed');
    }

    return response.json();
  }

  /**
   * Execute raw CADQuery code
   * @param {string} code - CADQuery Python code
   * @param {string} name - Optional name for the output
   * @returns {Promise<Object>} Execution result
   */
  async executeCode(code, name = null) {
    const response = await fetch(`${this.baseUrl}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, name })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Execution failed');
    }

    return response.json();
  }

  /**
   * Combine multiple parts into a single model
   * @param {Array} parts - Array of {path, position, rotation}
   * @param {string} name - Optional name for the combined model
   * @returns {Promise<Object>} Combination result
   */
  async combineParts(parts, name = null) {
    const response = await fetch(`${this.baseUrl}/combine`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ parts, name })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Combination failed');
    }

    return response.json();
  }

  /**
   * List all generated models
   * @returns {Promise<Array>} List of models
   */
  async listModels() {
    const response = await fetch(`${this.baseUrl}/models`);
    const data = await response.json();
    return data.models || [];
  }

  /**
   * List all available parts
   * @returns {Promise<Array>} List of parts
   */
  async listParts() {
    const response = await fetch(`${this.baseUrl}/parts`);
    const data = await response.json();
    return data.parts || [];
  }

  /**
   * Delete a part
   * @param {string} partId - Part ID to delete
   * @returns {Promise<Object>} Deletion result
   */
  async deletePart(partId) {
    const response = await fetch(`${this.baseUrl}/parts/${partId}`, {
      method: 'DELETE'
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Deletion failed');
    }

    return response.json();
  }

  /**
   * Get download URL for a model/part
   * @param {string} path - Relative path to the file
   * @returns {string} Download URL
   */
  getDownloadUrl(path) {
    return `${this.baseUrl}/download/${path}`;
  }
}

// Default singleton instance
export const c3dClient = new C3DClient();
