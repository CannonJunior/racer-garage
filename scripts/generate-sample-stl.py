#!/usr/bin/env python3
"""
Generate sample STL files for the racer-garage project.
Creates simple low-poly geometric vehicles for testing and demonstration.
"""

import struct
import math
import os

def write_stl_ascii(filename, triangles, name="model"):
    """Write triangles to ASCII STL file."""
    with open(filename, 'w') as f:
        f.write(f"solid {name}\n")
        for normal, v1, v2, v3 in triangles:
            f.write(f"  facet normal {normal[0]:.6f} {normal[1]:.6f} {normal[2]:.6f}\n")
            f.write("    outer loop\n")
            f.write(f"      vertex {v1[0]:.6f} {v1[1]:.6f} {v1[2]:.6f}\n")
            f.write(f"      vertex {v2[0]:.6f} {v2[1]:.6f} {v2[2]:.6f}\n")
            f.write(f"      vertex {v3[0]:.6f} {v3[1]:.6f} {v3[2]:.6f}\n")
            f.write("    endloop\n")
            f.write("  endfacet\n")
        f.write(f"endsolid {name}\n")

def write_stl_binary(filename, triangles):
    """Write triangles to binary STL file."""
    with open(filename, 'wb') as f:
        # 80-byte header
        f.write(b'\x00' * 80)
        # Number of triangles
        f.write(struct.pack('<I', len(triangles)))
        for normal, v1, v2, v3 in triangles:
            # Normal vector
            f.write(struct.pack('<fff', *normal))
            # Vertices
            f.write(struct.pack('<fff', *v1))
            f.write(struct.pack('<fff', *v2))
            f.write(struct.pack('<fff', *v3))
            # Attribute byte count
            f.write(struct.pack('<H', 0))

def compute_normal(v1, v2, v3):
    """Compute normal vector for a triangle."""
    # Edge vectors
    e1 = (v2[0] - v1[0], v2[1] - v1[1], v2[2] - v1[2])
    e2 = (v3[0] - v1[0], v3[1] - v1[1], v3[2] - v1[2])
    # Cross product
    n = (
        e1[1] * e2[2] - e1[2] * e2[1],
        e1[2] * e2[0] - e1[0] * e2[2],
        e1[0] * e2[1] - e1[1] * e2[0]
    )
    # Normalize
    length = math.sqrt(n[0]**2 + n[1]**2 + n[2]**2)
    if length > 0:
        n = (n[0]/length, n[1]/length, n[2]/length)
    return n

def make_box(cx, cy, cz, sx, sy, sz):
    """Create a box centered at (cx, cy, cz) with size (sx, sy, sz)."""
    triangles = []
    hx, hy, hz = sx/2, sy/2, sz/2

    # Define 8 corners
    corners = [
        (cx - hx, cy - hy, cz - hz),  # 0: left bottom back
        (cx + hx, cy - hy, cz - hz),  # 1: right bottom back
        (cx + hx, cy + hy, cz - hz),  # 2: right top back
        (cx - hx, cy + hy, cz - hz),  # 3: left top back
        (cx - hx, cy - hy, cz + hz),  # 4: left bottom front
        (cx + hx, cy - hy, cz + hz),  # 5: right bottom front
        (cx + hx, cy + hy, cz + hz),  # 6: right top front
        (cx - hx, cy + hy, cz + hz),  # 7: left top front
    ]

    # Define faces (2 triangles each)
    faces = [
        # Back face
        (0, 1, 2), (0, 2, 3),
        # Front face
        (4, 6, 5), (4, 7, 6),
        # Bottom face
        (0, 5, 1), (0, 4, 5),
        # Top face
        (3, 2, 6), (3, 6, 7),
        # Left face
        (0, 3, 7), (0, 7, 4),
        # Right face
        (1, 5, 6), (1, 6, 2),
    ]

    for i1, i2, i3 in faces:
        v1, v2, v3 = corners[i1], corners[i2], corners[i3]
        normal = compute_normal(v1, v2, v3)
        triangles.append((normal, v1, v2, v3))

    return triangles

def make_wedge(cx, cy, cz, sx, sy, sz, direction='forward'):
    """Create a wedge/prism shape for nose cones."""
    triangles = []
    hx, hy, hz = sx/2, sy/2, sz/2

    if direction == 'forward':
        # Point is at +z
        corners = [
            (cx - hx, cy - hy, cz - hz),  # 0: left bottom back
            (cx + hx, cy - hy, cz - hz),  # 1: right bottom back
            (cx + hx, cy + hy, cz - hz),  # 2: right top back
            (cx - hx, cy + hy, cz - hz),  # 3: left top back
            (cx, cy, cz + hz),            # 4: front point
        ]
        faces = [
            # Back face (quad as 2 triangles)
            (0, 1, 2), (0, 2, 3),
            # Bottom face
            (0, 4, 1),
            # Top face
            (3, 2, 4),
            # Left face
            (0, 3, 4),
            # Right face
            (1, 4, 2),
        ]

    for face in faces:
        if len(face) == 3:
            v1, v2, v3 = corners[face[0]], corners[face[1]], corners[face[2]]
            normal = compute_normal(v1, v2, v3)
            triangles.append((normal, v1, v2, v3))

    return triangles

def generate_low_poly_aircraft():
    """Generate a simple low-poly aircraft."""
    triangles = []

    # Fuselage - main body
    triangles.extend(make_box(0, 0, 0, 2, 1.5, 8))

    # Nose cone
    triangles.extend(make_wedge(0, 0, 5.5, 2, 1.5, 3, 'forward'))

    # Cockpit bulge
    triangles.extend(make_box(0, 0.9, 1, 1.2, 0.6, 2))

    # Main wings
    triangles.extend(make_box(-4, 0, -0.5, 6, 0.3, 3))  # Left wing
    triangles.extend(make_box(4, 0, -0.5, 6, 0.3, 3))   # Right wing

    # Tail vertical stabilizer
    triangles.extend(make_box(0, 1.5, -3.5, 0.3, 2.5, 2))

    # Tail horizontal stabilizers
    triangles.extend(make_box(-2, 0, -3.5, 3, 0.2, 1.5))
    triangles.extend(make_box(2, 0, -3.5, 3, 0.2, 1.5))

    # Engine pods (under wings)
    triangles.extend(make_box(-3, -0.5, 0, 1, 0.8, 2))
    triangles.extend(make_box(3, -0.5, 0, 1, 0.8, 2))

    return triangles

def generate_low_poly_race_car():
    """Generate a simple low-poly race car."""
    triangles = []

    # Main body
    triangles.extend(make_box(0, 0.5, 0, 2, 0.8, 5))

    # Cockpit/cabin
    triangles.extend(make_box(0, 1.1, -0.3, 1.5, 0.8, 2))

    # Hood (sloped front)
    triangles.extend(make_box(0, 0.6, 2, 1.8, 0.5, 1.5))

    # Trunk (rear)
    triangles.extend(make_box(0, 0.5, -2, 1.8, 0.4, 1))

    # Front wing/spoiler
    triangles.extend(make_box(0, 0.15, 2.8, 2.4, 0.1, 0.6))

    # Rear spoiler
    triangles.extend(make_box(0, 1.2, -2.3, 2.2, 0.1, 0.3))
    triangles.extend(make_box(-0.9, 0.9, -2.3, 0.1, 0.6, 0.3))  # Left support
    triangles.extend(make_box(0.9, 0.9, -2.3, 0.1, 0.6, 0.3))   # Right support

    # Wheels (simplified as boxes)
    wheel_size = (0.6, 0.6, 0.6)
    triangles.extend(make_box(-1.2, 0.3, 1.5, *wheel_size))   # Front left
    triangles.extend(make_box(1.2, 0.3, 1.5, *wheel_size))    # Front right
    triangles.extend(make_box(-1.2, 0.3, -1.5, *wheel_size))  # Rear left
    triangles.extend(make_box(1.2, 0.3, -1.5, *wheel_size))   # Rear right

    return triangles

def generate_low_poly_spaceship():
    """Generate a simple low-poly spaceship/racer hybrid."""
    triangles = []

    # Main hull
    triangles.extend(make_box(0, 0, 0, 3, 1.2, 7))

    # Nose cone
    triangles.extend(make_wedge(0, 0, 5, 3, 1.2, 3, 'forward'))

    # Cockpit
    triangles.extend(make_box(0, 0.8, 1.5, 1.5, 0.6, 2))

    # Side pods/engines
    triangles.extend(make_box(-2.5, -0.1, -1, 1.5, 0.8, 4))
    triangles.extend(make_box(2.5, -0.1, -1, 1.5, 0.8, 4))

    # Engine exhausts
    triangles.extend(make_box(-2.5, -0.1, -3.5, 1.2, 0.6, 0.5))
    triangles.extend(make_box(2.5, -0.1, -3.5, 1.2, 0.6, 0.5))
    triangles.extend(make_box(0, 0, -4, 2, 0.8, 0.5))

    # Fins
    triangles.extend(make_box(-2.5, 0.8, -2, 0.1, 1.2, 2))
    triangles.extend(make_box(2.5, 0.8, -2, 0.1, 1.2, 2))
    triangles.extend(make_box(0, 1.2, -2.5, 0.1, 1.5, 2))

    return triangles

def generate_low_poly_formula():
    """Generate a low-poly formula-style open-wheel racer."""
    triangles = []

    # Narrow main body/monocoque
    triangles.extend(make_box(0, 0.4, 0, 1.2, 0.6, 4))

    # Nose cone
    triangles.extend(make_wedge(0, 0.4, 3, 1.2, 0.6, 2, 'forward'))

    # Driver compartment
    triangles.extend(make_box(0, 0.9, -0.5, 0.8, 0.5, 1.2))

    # Engine cover (rear)
    triangles.extend(make_box(0, 0.5, -2, 1, 0.7, 1.5))

    # Front wing
    triangles.extend(make_box(0, 0.15, 3.5, 2.8, 0.1, 0.8))

    # Rear wing
    triangles.extend(make_box(0, 1.1, -3, 2.4, 0.1, 0.5))
    triangles.extend(make_box(-1, 0.7, -3, 0.1, 0.8, 0.5))
    triangles.extend(make_box(1, 0.7, -3, 0.1, 0.8, 0.5))

    # Side pods
    triangles.extend(make_box(-0.9, 0.3, -0.5, 0.6, 0.4, 2))
    triangles.extend(make_box(0.9, 0.3, -0.5, 0.6, 0.4, 2))

    # Wheels (larger rear)
    triangles.extend(make_box(-1.4, 0.35, 2, 0.5, 0.7, 0.5))   # Front left
    triangles.extend(make_box(1.4, 0.35, 2, 0.5, 0.7, 0.5))    # Front right
    triangles.extend(make_box(-1.5, 0.4, -2, 0.6, 0.8, 0.6))   # Rear left
    triangles.extend(make_box(1.5, 0.4, -2, 0.6, 0.8, 0.6))    # Rear right

    return triangles

def main():
    # Ensure output directory exists
    output_dir = os.path.join(os.path.dirname(__file__), '..', 'assets', 'models', 'samples')
    os.makedirs(output_dir, exist_ok=True)

    models = [
        ('aircraft', generate_low_poly_aircraft),
        ('race_car', generate_low_poly_race_car),
        ('spaceship', generate_low_poly_spaceship),
        ('formula', generate_low_poly_formula),
    ]

    for name, generator in models:
        triangles = generator()

        # Write ASCII STL
        ascii_path = os.path.join(output_dir, f'{name}.stl')
        write_stl_ascii(ascii_path, triangles, name)
        print(f"Generated: {ascii_path} ({len(triangles)} triangles)")

        # Write binary STL
        binary_path = os.path.join(output_dir, f'{name}_binary.stl')
        write_stl_binary(binary_path, triangles)
        print(f"Generated: {binary_path} ({len(triangles)} triangles)")

    print(f"\nAll models generated in: {output_dir}")

if __name__ == '__main__':
    main()
