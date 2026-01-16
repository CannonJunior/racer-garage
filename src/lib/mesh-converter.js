/**
 * Mesh Converter
 * Converts mesh data to Racer-compatible format
 */

/**
 * Convert mesh data to Racer's mesh format
 * Compatible with /home/junior/src/racer's Mesh class
 *
 * Racer Mesh format:
 * - vertices: Float32Array [x1, y1, z1, x2, y2, z2, ...]
 * - indices: Uint16Array [i0, i1, i2, ...] (triangle indices)
 * - normals: Float32Array (per-vertex normals)
 * - colors: Float32Array (RGBA per vertex)
 *
 * @param {Object} meshData - Source mesh data
 * @param {Object} options - Conversion options
 * @returns {Object} Racer-compatible mesh
 */
export function convertToRacerFormat(meshData, options = {}) {
  const {
    primaryColor = '#ffffff',
    secondaryColor = '#808080',
    scale = 1.0,
    centerOrigin = true,
    name = 'converted_mesh'
  } = options;

  let vertices = meshData.vertices instanceof Float32Array
    ? meshData.vertices
    : new Float32Array(meshData.vertices);

  let normals = meshData.normals instanceof Float32Array
    ? meshData.normals
    : meshData.normals
      ? new Float32Array(meshData.normals)
      : computeNormalsFromVertices(vertices);

  const vertexCount = vertices.length / 3;

  // Apply scale
  if (scale !== 1.0) {
    vertices = scaleVertices(vertices, scale);
  }

  // Center at origin
  if (centerOrigin) {
    vertices = centerVertices(vertices);
  }

  // Generate indices (non-indexed to indexed)
  // For STL files, each triangle is independent, so indices are sequential
  const indices = new Uint16Array(vertexCount);
  for (let i = 0; i < vertexCount; i++) {
    indices[i] = i;
  }

  // Generate per-vertex colors
  const colors = generateVertexColors(vertexCount, primaryColor, secondaryColor);

  // Calculate bounds
  const bounds = calculateBounds(vertices);

  return {
    name,
    format: 'racer_mesh_v1',
    vertices: Array.from(vertices),
    indices: Array.from(indices),
    normals: Array.from(normals),
    colors: Array.from(colors),
    bounds: {
      min: bounds.min,
      max: bounds.max,
      center: bounds.center,
      size: bounds.size
    },
    triangleCount: vertexCount / 3,
    vertexCount,
    metadata: {
      source: 'racer-garage',
      exportedAt: new Date().toISOString(),
      customization: {
        primaryColor,
        secondaryColor,
        scale
      }
    }
  };
}

/**
 * Compute normals from vertex positions
 */
function computeNormalsFromVertices(vertices) {
  const normals = new Float32Array(vertices.length);
  const triangleCount = vertices.length / 9;

  for (let t = 0; t < triangleCount; t++) {
    const i = t * 9;

    // Get vertices
    const v0 = [vertices[i], vertices[i + 1], vertices[i + 2]];
    const v1 = [vertices[i + 3], vertices[i + 4], vertices[i + 5]];
    const v2 = [vertices[i + 6], vertices[i + 7], vertices[i + 8]];

    // Edge vectors
    const e1 = [v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]];
    const e2 = [v2[0] - v0[0], v2[1] - v0[1], v2[2] - v0[2]];

    // Cross product
    const n = [
      e1[1] * e2[2] - e1[2] * e2[1],
      e1[2] * e2[0] - e1[0] * e2[2],
      e1[0] * e2[1] - e1[1] * e2[0]
    ];

    // Normalize
    const len = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]);
    if (len > 0) {
      n[0] /= len;
      n[1] /= len;
      n[2] /= len;
    }

    // Apply to all three vertices
    for (let v = 0; v < 3; v++) {
      normals[i + v * 3] = n[0];
      normals[i + v * 3 + 1] = n[1];
      normals[i + v * 3 + 2] = n[2];
    }
  }

  return normals;
}

/**
 * Scale vertices uniformly
 */
function scaleVertices(vertices, scale) {
  const scaled = new Float32Array(vertices.length);
  for (let i = 0; i < vertices.length; i++) {
    scaled[i] = vertices[i] * scale;
  }
  return scaled;
}

/**
 * Center vertices at origin
 */
function centerVertices(vertices) {
  const bounds = calculateBounds(vertices);
  const centered = new Float32Array(vertices.length);

  for (let i = 0; i < vertices.length; i += 3) {
    centered[i] = vertices[i] - bounds.center[0];
    centered[i + 1] = vertices[i + 1] - bounds.center[1];
    centered[i + 2] = vertices[i + 2] - bounds.center[2];
  }

  return centered;
}

/**
 * Calculate bounding box
 */
function calculateBounds(vertices) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];

  for (let i = 0; i < vertices.length; i += 3) {
    min[0] = Math.min(min[0], vertices[i]);
    min[1] = Math.min(min[1], vertices[i + 1]);
    min[2] = Math.min(min[2], vertices[i + 2]);
    max[0] = Math.max(max[0], vertices[i]);
    max[1] = Math.max(max[1], vertices[i + 1]);
    max[2] = Math.max(max[2], vertices[i + 2]);
  }

  const center = [
    (min[0] + max[0]) / 2,
    (min[1] + max[1]) / 2,
    (min[2] + max[2]) / 2
  ];

  const size = [
    max[0] - min[0],
    max[1] - min[1],
    max[2] - min[2]
  ];

  return { min, max, center, size };
}

/**
 * Generate per-vertex colors
 * Uses primary color for majority, secondary for accents
 */
function generateVertexColors(vertexCount, primaryHex, secondaryHex) {
  const primary = hexToRgb(primaryHex);
  const secondary = hexToRgb(secondaryHex);

  const colors = new Float32Array(vertexCount * 4);

  for (let i = 0; i < vertexCount; i++) {
    // Use primary color for all vertices
    // (Advanced: could use Y position to blend between colors)
    colors[i * 4] = primary.r;
    colors[i * 4 + 1] = primary.g;
    colors[i * 4 + 2] = primary.b;
    colors[i * 4 + 3] = 1.0; // Alpha
  }

  return colors;
}

/**
 * Convert hex color to RGB (0-1 range)
 */
function hexToRgb(hex) {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? {
    r: parseInt(result[1], 16) / 255,
    g: parseInt(result[2], 16) / 255,
    b: parseInt(result[3], 16) / 255
  } : { r: 1, g: 1, b: 1 };
}

/**
 * Generate Dart code for Racer Mesh class
 * Useful for direct copy-paste into Racer project
 */
export function toDartMesh(meshData, meshName = 'exportedMesh') {
  const { vertices, indices, normals, colors, triangleCount } = meshData;

  return `
// Generated by Racer Garage
// Triangle count: ${triangleCount}
static Mesh ${meshName}() {
  return Mesh(
    vertices: Float32List.fromList([
      ${formatArrayForDart(vertices, 12)}
    ]),
    indices: Uint16List.fromList([
      ${formatArrayForDart(indices, 24)}
    ]),
    normals: Float32List.fromList([
      ${formatArrayForDart(normals, 12)}
    ]),
    colors: Float32List.fromList([
      ${formatArrayForDart(colors, 16)}
    ]),
  );
}
`.trim();
}

function formatArrayForDart(arr, perLine) {
  const values = Array.from(arr);
  const lines = [];

  for (let i = 0; i < values.length; i += perLine) {
    const slice = values.slice(i, i + perLine);
    lines.push('      ' + slice.map(v =>
      typeof v === 'number' && !Number.isInteger(v)
        ? v.toFixed(6)
        : v
    ).join(', ') + ',');
  }

  return lines.join('\n');
}
