/**
 * STL File Loader
 * Parses both ASCII and binary STL files
 */

/**
 * Load an STL file from a URL
 * @param {string} url - Path to STL file
 * @returns {Promise<Object>} Parsed mesh data
 */
export async function loadSTL(url) {
  const response = await fetch(url);
  const buffer = await response.arrayBuffer();

  // Check if binary or ASCII
  const isBinary = isSTLBinary(buffer);

  if (isBinary) {
    return parseSTLBinary(buffer);
  } else {
    const text = new TextDecoder().decode(buffer);
    return parseSTLAscii(text);
  }
}

/**
 * Check if STL data is binary format
 * @param {ArrayBuffer} buffer - Raw file data
 * @returns {boolean}
 */
function isSTLBinary(buffer) {
  // Binary STL has 80-byte header + 4-byte triangle count
  // ASCII STL starts with "solid"

  if (buffer.byteLength < 84) {
    return false;
  }

  const header = new Uint8Array(buffer, 0, 5);
  const headerStr = String.fromCharCode(...header);

  if (headerStr === 'solid') {
    // Could still be binary with "solid" in header
    // Check if file size matches expected binary size
    const dataView = new DataView(buffer);
    const triangleCount = dataView.getUint32(80, true);
    const expectedSize = 84 + triangleCount * 50;

    return buffer.byteLength === expectedSize;
  }

  return true;
}

/**
 * Parse binary STL file
 * @param {ArrayBuffer} buffer - Raw file data
 * @returns {Object} Mesh data with vertices, normals, triangles
 */
function parseSTLBinary(buffer) {
  const dataView = new DataView(buffer);

  // Skip 80-byte header
  const triangleCount = dataView.getUint32(80, true);

  const vertices = new Float32Array(triangleCount * 9);
  const normals = new Float32Array(triangleCount * 9);

  let offset = 84;
  let vertexIndex = 0;
  let normalIndex = 0;

  for (let i = 0; i < triangleCount; i++) {
    // Normal (3 floats)
    const nx = dataView.getFloat32(offset, true);
    const ny = dataView.getFloat32(offset + 4, true);
    const nz = dataView.getFloat32(offset + 8, true);
    offset += 12;

    // Three vertices (9 floats total)
    for (let v = 0; v < 3; v++) {
      vertices[vertexIndex++] = dataView.getFloat32(offset, true);
      vertices[vertexIndex++] = dataView.getFloat32(offset + 4, true);
      vertices[vertexIndex++] = dataView.getFloat32(offset + 8, true);
      offset += 12;

      // Store same normal for all three vertices
      normals[normalIndex++] = nx;
      normals[normalIndex++] = ny;
      normals[normalIndex++] = nz;
    }

    // Skip attribute byte count (2 bytes)
    offset += 2;
  }

  return {
    vertices,
    normals,
    triangleCount,
    vertexCount: triangleCount * 3
  };
}

/**
 * Parse ASCII STL file
 * @param {string} text - File contents as string
 * @returns {Object} Mesh data with vertices, normals, triangles
 */
function parseSTLAscii(text) {
  const vertices = [];
  const normals = [];

  // Regular expressions for parsing
  const normalRegex = /facet\s+normal\s+([\d.e+-]+)\s+([\d.e+-]+)\s+([\d.e+-]+)/gi;
  const vertexRegex = /vertex\s+([\d.e+-]+)\s+([\d.e+-]+)\s+([\d.e+-]+)/gi;

  let normalMatch;
  let vertexMatch;
  let currentNormal = [0, 0, 1];

  // Parse normals
  const allNormals = [];
  while ((normalMatch = normalRegex.exec(text)) !== null) {
    allNormals.push([
      parseFloat(normalMatch[1]),
      parseFloat(normalMatch[2]),
      parseFloat(normalMatch[3])
    ]);
  }

  // Parse vertices
  let normalIdx = 0;
  let vertexInFacet = 0;

  while ((vertexMatch = vertexRegex.exec(text)) !== null) {
    const x = parseFloat(vertexMatch[1]);
    const y = parseFloat(vertexMatch[2]);
    const z = parseFloat(vertexMatch[3]);

    vertices.push(x, y, z);

    // Each facet has 3 vertices sharing the same normal
    if (normalIdx < allNormals.length) {
      currentNormal = allNormals[normalIdx];
    }
    normals.push(currentNormal[0], currentNormal[1], currentNormal[2]);

    vertexInFacet++;
    if (vertexInFacet === 3) {
      vertexInFacet = 0;
      normalIdx++;
    }
  }

  const triangleCount = vertices.length / 9;

  return {
    vertices: new Float32Array(vertices),
    normals: new Float32Array(normals),
    triangleCount,
    vertexCount: vertices.length / 3
  };
}

/**
 * Compute vertex normals from geometry
 * @param {Float32Array} vertices - Vertex positions
 * @returns {Float32Array} Computed normals
 */
export function computeNormals(vertices) {
  const normals = new Float32Array(vertices.length);
  const triangleCount = vertices.length / 9;

  for (let i = 0; i < triangleCount; i++) {
    const offset = i * 9;

    // Get triangle vertices
    const v0 = [vertices[offset], vertices[offset + 1], vertices[offset + 2]];
    const v1 = [vertices[offset + 3], vertices[offset + 4], vertices[offset + 5]];
    const v2 = [vertices[offset + 6], vertices[offset + 7], vertices[offset + 8]];

    // Compute edges
    const e1 = [v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]];
    const e2 = [v2[0] - v0[0], v2[1] - v0[1], v2[2] - v0[2]];

    // Cross product
    const normal = [
      e1[1] * e2[2] - e1[2] * e2[1],
      e1[2] * e2[0] - e1[0] * e2[2],
      e1[0] * e2[1] - e1[1] * e2[0]
    ];

    // Normalize
    const length = Math.sqrt(normal[0] ** 2 + normal[1] ** 2 + normal[2] ** 2);
    if (length > 0) {
      normal[0] /= length;
      normal[1] /= length;
      normal[2] /= length;
    }

    // Assign to all three vertices
    for (let v = 0; v < 3; v++) {
      normals[offset + v * 3] = normal[0];
      normals[offset + v * 3 + 1] = normal[1];
      normals[offset + v * 3 + 2] = normal[2];
    }
  }

  return normals;
}
