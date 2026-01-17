#!/usr/bin/env python3
"""
C3D Integration Service
Bridges Ollama C3Dv0 model with CADQuery for STL generation.

Endpoints:
- POST /generate - Generate 3D model from text prompt
- POST /generate-part - Generate a specific part/feature
- POST /execute - Execute raw CADQuery code
- GET /models - List generated models
- GET /parts - List available parts
"""

import os
import sys
import json
import uuid
import traceback
import re
from datetime import datetime
from pathlib import Path

import requests
from flask import Flask, request, jsonify, send_file
from flask_cors import CORS

# CADQuery imports
import cadquery as cq
from cadquery import exporters

app = Flask(__name__)
CORS(app)

# Configuration
OLLAMA_URL = os.environ.get("OLLAMA_URL", "http://localhost:11434")
MODEL_NAME = os.environ.get("C3D_MODEL", "joshuaokolo/C3Dv0:latest")
BASE_DIR = Path(__file__).parent.parent
MODELS_DIR = BASE_DIR / "assets" / "models" / "generated"
PARTS_DIR = BASE_DIR / "assets" / "models" / "parts"

# Ensure directories exist
MODELS_DIR.mkdir(parents=True, exist_ok=True)
PARTS_DIR.mkdir(parents=True, exist_ok=True)

# Parts library metadata
PARTS_REGISTRY = PARTS_DIR / "registry.json"


def load_parts_registry():
    """Load or create parts registry."""
    if PARTS_REGISTRY.exists():
        with open(PARTS_REGISTRY) as f:
            return json.load(f)
    return {"parts": []}


def save_parts_registry(registry):
    """Save parts registry."""
    with open(PARTS_REGISTRY, "w") as f:
        json.dump(registry, f, indent=2)


def call_ollama(prompt: str, system_prompt: str = None) -> str:
    """Call Ollama API with C3Dv0 model."""
    messages = []

    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})

    messages.append({"role": "user", "content": prompt})

    response = requests.post(
        f"{OLLAMA_URL}/api/chat",
        json={
            "model": MODEL_NAME,
            "messages": messages,
            "stream": False,
            "options": {
                "temperature": 0.7,
                "num_predict": 2048,
            }
        },
        timeout=600  # 10 minutes for CPU inference
    )

    if response.status_code != 200:
        raise Exception(f"Ollama API error: {response.status_code} - {response.text}")

    result = response.json()
    return result.get("message", {}).get("content", "")


def extract_cadquery_code(response: str) -> str:
    """Extract CADQuery Python code from model response."""
    # Look for code blocks (handle various markdown formats)
    code_pattern = r"```(?:python)?\s*(.*?)```"
    matches = re.findall(code_pattern, response, re.DOTALL)

    if matches:
        # Take the longest code block (likely the main one)
        code = max(matches, key=len).strip()
    else:
        # Try to find code without markdown blocks
        lines = response.split('\n')
        code_lines = []
        in_code = False

        for line in lines:
            if 'import cadquery' in line or 'cq.' in line or in_code:
                in_code = True
                code_lines.append(line)
            elif in_code and line.strip() == '':
                code_lines.append(line)
            elif in_code and not line.startswith('#') and '=' not in line and 'cq.' not in line:
                break

        code = '\n'.join(code_lines)

    # Clean up common issues
    code = code.replace('```', '').strip()

    # Remove any non-code text before import
    if 'import cadquery' in code:
        idx = code.find('import cadquery')
        code = code[idx:]

    # Ensure we have the import
    if 'import cadquery' not in code:
        code = "import cadquery as cq\n" + code

    # Ensure result assignment exists - check if any workplane is assigned
    if 'result =' not in code and 'result=' not in code:
        # Try to find a workplane assignment and add result alias
        for var in ['model', 'part', 'shape', 'obj', 'body', 'solid']:
            if f'{var} =' in code or f'{var}=' in code:
                code += f"\nresult = {var}"
                break

    return code


def create_fallback_model(prompt: str) -> str:
    """Create a simple fallback model when LLM generation fails."""
    prompt_lower = prompt.lower()

    if any(word in prompt_lower for word in ['car', 'vehicle', 'race']):
        return """import cadquery as cq
# Simple race car
body = cq.Workplane("XY").box(120, 50, 25).edges("|Z").fillet(8)
cabin = cq.Workplane("XY").box(40, 40, 20).translate((10, 0, 22))
result = body.union(cabin)
"""
    elif any(word in prompt_lower for word in ['plane', 'aircraft', 'jet', 'fighter']):
        return """import cadquery as cq
# Simple aircraft
fuselage = cq.Workplane("XY").box(100, 20, 20).edges("|X").fillet(8)
wing = cq.Workplane("XY").box(20, 80, 5).translate((10, 0, 0))
tail = cq.Workplane("XY").box(10, 30, 5).translate((-40, 0, 10))
result = fuselage.union(wing).union(tail)
"""
    elif any(word in prompt_lower for word in ['ship', 'space', 'rocket']):
        return """import cadquery as cq
# Simple spaceship
body = cq.Workplane("XY").box(80, 30, 25).edges("|X").fillet(10)
cockpit = cq.Workplane("XY").box(25, 20, 15).translate((30, 0, 15))
result = body.union(cockpit)
"""
    elif any(word in prompt_lower for word in ['wing', 'spoiler']):
        return """import cadquery as cq
# Simple wing
result = cq.Workplane("XY").box(80, 10, 5).edges("|Y").chamfer(2)
"""
    elif any(word in prompt_lower for word in ['wheel', 'tire']):
        return """import cadquery as cq
# Simple wheel
result = cq.Workplane("XY").cylinder(8, 15).edges().chamfer(1)
"""
    else:
        return """import cadquery as cq
# Generic shape
result = cq.Workplane("XY").box(60, 40, 30).edges("|Z").fillet(5)
"""


def execute_cadquery(code: str, output_path: Path) -> dict:
    """Execute CADQuery code and export to STL."""
    # Create a safe execution environment
    local_vars = {"cq": cq}

    try:
        # Execute the code
        exec(code, {"__builtins__": __builtins__, "cq": cq}, local_vars)

        # Find the result variable (usually 'result' or last Workplane object)
        result = None
        for var_name in ['result', 'model', 'part', 'obj', 'shape']:
            if var_name in local_vars and isinstance(local_vars[var_name], cq.Workplane):
                result = local_vars[var_name]
                break

        # If not found, look for any Workplane
        if result is None:
            for value in local_vars.values():
                if isinstance(value, cq.Workplane):
                    result = value
                    break

        if result is None:
            raise ValueError("No CADQuery Workplane object found in code output")

        # Export to STL
        exporters.export(result, str(output_path), exporters.ExportTypes.STL)

        # Get bounding box info
        bb = result.val().BoundingBox()
        bounds = {
            "min": [bb.xmin, bb.ymin, bb.zmin],
            "max": [bb.xmax, bb.ymax, bb.zmax],
            "size": [bb.xmax - bb.xmin, bb.ymax - bb.ymin, bb.zmax - bb.zmin]
        }

        return {
            "success": True,
            "bounds": bounds,
            "file_size": output_path.stat().st_size
        }

    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "traceback": traceback.format_exc()
        }


# System prompts for different generation tasks
SYSTEM_PROMPTS = {
    "model": """You are a CADQuery expert. Generate ONLY executable Python code, no explanations.

CRITICAL RULES:
1. Always start with: import cadquery as cq
2. Always assign final shape to: result = ...
3. Use ONLY simple, proven CADQuery operations
4. Avoid complex boolean operations that might fail
5. Keep geometry simple - basic shapes with fillets/chamfers

SAFE PATTERN - Always use this structure:
```python
import cadquery as cq

# Build shape step by step
result = (
    cq.Workplane("XY")
    .box(100, 50, 30)
    .edges("|Z").fillet(5)
)
```

DO NOT use: complex lofts, sweeps along 3D paths, or multiple nested booleans.
DO use: box, cylinder, sphere, extrude, cut, fillet, chamfer, translate.

Generate a simple racing vehicle or aircraft. Keep it basic but recognizable.""",

    "part": """You are a CADQuery expert. Generate ONLY executable Python code, no explanations.

CRITICAL RULES:
1. Always start with: import cadquery as cq
2. Always assign final shape to: result = ...
3. Use ONLY simple operations: box, cylinder, extrude, cut, fillet
4. Keep geometry simple and robust

SAFE PATTERN:
```python
import cadquery as cq

result = (
    cq.Workplane("XY")
    .box(50, 20, 10)
    .edges("|Z").fillet(2)
)
```

Generate a simple vehicle part. Keep it basic.""",

    "combine": """You are a CADQuery expert. Generate ONLY executable Python code.
Always assign the final result to a variable named 'result'.
Use simple union operations to combine parts.
```python
import cadquery as cq
result = part1.union(part2.translate((x, y, z)))
```"""
}


@app.route("/health", methods=["GET"])
def health():
    """Health check endpoint."""
    return jsonify({"status": "ok", "model": MODEL_NAME})


@app.route("/generate", methods=["POST"])
def generate_model():
    """Generate a complete 3D model from text description."""
    data = request.json
    prompt = data.get("prompt", "")
    name = data.get("name") or f"model_{uuid.uuid4().hex[:8]}"

    if not prompt:
        return jsonify({"error": "No prompt provided"}), 400

    output_path = MODELS_DIR / f"{name}.stl"
    used_fallback = False
    original_error = None

    try:
        # Call Ollama
        response = call_ollama(prompt, SYSTEM_PROMPTS["model"])

        # Extract code
        code = extract_cadquery_code(response)

        if not code or len(code) < 20:
            # Use fallback
            code = create_fallback_model(prompt)
            used_fallback = True
        else:
            # Try to execute the generated code
            result = execute_cadquery(code, output_path)

            if not result["success"]:
                # Save original error and try fallback
                original_error = result.get("error", "Unknown error")
                code = create_fallback_model(prompt)
                used_fallback = True
                result = execute_cadquery(code, output_path)

        # If we used fallback or haven't executed yet, run execution
        if used_fallback:
            result = execute_cadquery(code, output_path)

        if result["success"]:
            response_data = {
                "success": True,
                "name": name,
                "path": f"models/generated/{name}.stl",
                "code": code,
                "bounds": result["bounds"],
                "file_size": result["file_size"]
            }
            if used_fallback:
                response_data["fallback_used"] = True
                response_data["original_error"] = original_error
            return jsonify(response_data)
        else:
            return jsonify({
                "success": False,
                "error": result["error"],
                "code": code
            }), 500

    except Exception as e:
        # Last resort: try fallback
        try:
            code = create_fallback_model(prompt)
            result = execute_cadquery(code, output_path)
            if result["success"]:
                return jsonify({
                    "success": True,
                    "name": name,
                    "path": f"models/generated/{name}.stl",
                    "code": code,
                    "bounds": result["bounds"],
                    "file_size": result["file_size"],
                    "fallback_used": True,
                    "original_error": str(e)
                })
        except Exception:
            pass

        return jsonify({
            "error": str(e),
            "traceback": traceback.format_exc()
        }), 500


@app.route("/generate-part", methods=["POST"])
def generate_part():
    """Generate a vehicle part/feature."""
    data = request.json
    prompt = data.get("prompt", "")
    part_type = data.get("type") or "generic"  # wing, wheel, spoiler, engine, etc.
    name = data.get("name") or f"{part_type}_{uuid.uuid4().hex[:8]}"

    if not prompt:
        return jsonify({"error": "No prompt provided"}), 400

    # Enhance prompt with part type context
    enhanced_prompt = f"Create a {part_type} part for a racing vehicle: {prompt}"
    output_path = PARTS_DIR / f"{name}.stl"
    used_fallback = False
    original_error = None

    try:
        # Call Ollama
        response = call_ollama(enhanced_prompt, SYSTEM_PROMPTS["part"])

        # Extract code
        code = extract_cadquery_code(response)

        if not code or len(code) < 20:
            # Use fallback based on part type
            code = create_fallback_model(part_type)
            used_fallback = True
        else:
            # Try to execute the generated code
            result = execute_cadquery(code, output_path)

            if not result["success"]:
                original_error = result.get("error", "Unknown error")
                code = create_fallback_model(part_type)
                used_fallback = True

        # Execute fallback if needed
        if used_fallback:
            result = execute_cadquery(code, output_path)

        if result["success"]:
            # Register part
            registry = load_parts_registry()
            part_entry = {
                "id": name,
                "name": name,
                "type": part_type,
                "description": prompt,
                "path": f"models/parts/{name}.stl",
                "bounds": result["bounds"],
                "created_at": datetime.now().isoformat()
            }
            if used_fallback:
                part_entry["fallback_used"] = True
            registry["parts"].append(part_entry)
            save_parts_registry(registry)

            response_data = {
                "success": True,
                "part": part_entry,
                "code": code
            }
            if used_fallback:
                response_data["fallback_used"] = True
                response_data["original_error"] = original_error
            return jsonify(response_data)
        else:
            return jsonify({
                "success": False,
                "error": result["error"],
                "code": code
            }), 500

    except Exception as e:
        return jsonify({
            "error": str(e),
            "traceback": traceback.format_exc()
        }), 500


@app.route("/execute", methods=["POST"])
def execute_code():
    """Execute raw CADQuery code."""
    data = request.json
    code = data.get("code", "")
    name = data.get("name") or f"custom_{uuid.uuid4().hex[:8]}"

    if not code:
        return jsonify({"error": "No code provided"}), 400

    try:
        output_path = MODELS_DIR / f"{name}.stl"
        result = execute_cadquery(code, output_path)

        if result["success"]:
            return jsonify({
                "success": True,
                "name": name,
                "path": f"models/generated/{name}.stl",
                "bounds": result["bounds"],
                "file_size": result["file_size"]
            })
        else:
            return jsonify(result), 500

    except Exception as e:
        return jsonify({
            "error": str(e),
            "traceback": traceback.format_exc()
        }), 500


@app.route("/combine", methods=["POST"])
def combine_parts():
    """Combine multiple parts into a single model."""
    data = request.json
    parts = data.get("parts", [])  # List of {path, position, rotation}
    name = data.get("name") or f"combined_{uuid.uuid4().hex[:8]}"

    if not parts:
        return jsonify({"error": "No parts provided"}), 400

    try:
        # Build CADQuery code to combine parts
        code_lines = [
            "import cadquery as cq",
            "from cadquery import importers",
            "",
            "parts = []"
        ]

        for i, part in enumerate(parts):
            path = BASE_DIR / "assets" / part["path"]
            pos = part.get("position", [0, 0, 0])
            rot = part.get("rotation", [0, 0, 0])

            code_lines.append(f'part_{i} = importers.importStep("{path}")')
            if any(r != 0 for r in rot):
                code_lines.append(f'part_{i} = part_{i}.rotate((0,0,0), (1,0,0), {rot[0]})')
                code_lines.append(f'part_{i} = part_{i}.rotate((0,0,0), (0,1,0), {rot[1]})')
                code_lines.append(f'part_{i} = part_{i}.rotate((0,0,0), (0,0,1), {rot[2]})')
            code_lines.append(f'part_{i} = part_{i}.translate(({pos[0]}, {pos[1]}, {pos[2]}))')
            code_lines.append(f'parts.append(part_{i})')

        code_lines.append("")
        code_lines.append("# Combine all parts")
        code_lines.append("result = parts[0]")
        code_lines.append("for p in parts[1:]:")
        code_lines.append("    result = result.union(p)")

        code = "\n".join(code_lines)

        output_path = MODELS_DIR / f"{name}.stl"
        result = execute_cadquery(code, output_path)

        if result["success"]:
            return jsonify({
                "success": True,
                "name": name,
                "path": f"models/generated/{name}.stl",
                "bounds": result["bounds"],
                "parts_used": len(parts)
            })
        else:
            return jsonify(result), 500

    except Exception as e:
        return jsonify({
            "error": str(e),
            "traceback": traceback.format_exc()
        }), 500


@app.route("/models", methods=["GET"])
def list_models():
    """List all generated models."""
    models = []
    for f in MODELS_DIR.glob("*.stl"):
        models.append({
            "name": f.stem,
            "path": f"models/generated/{f.name}",
            "size": f.stat().st_size,
            "modified": datetime.fromtimestamp(f.stat().st_mtime).isoformat()
        })
    return jsonify({"models": models})


@app.route("/parts", methods=["GET"])
def list_parts():
    """List all available parts."""
    registry = load_parts_registry()
    return jsonify(registry)


@app.route("/parts/<part_id>", methods=["DELETE"])
def delete_part(part_id):
    """Delete a part."""
    registry = load_parts_registry()

    # Find and remove part
    part = None
    for i, p in enumerate(registry["parts"]):
        if p["id"] == part_id:
            part = registry["parts"].pop(i)
            break

    if not part:
        return jsonify({"error": "Part not found"}), 404

    # Delete file
    part_path = PARTS_DIR / f"{part_id}.stl"
    if part_path.exists():
        part_path.unlink()

    save_parts_registry(registry)
    return jsonify({"success": True, "deleted": part_id})


@app.route("/download/<path:filepath>", methods=["GET"])
def download_file(filepath):
    """Download a generated file."""
    full_path = BASE_DIR / "assets" / filepath
    if not full_path.exists():
        return jsonify({"error": "File not found"}), 404
    return send_file(full_path, as_attachment=True)


if __name__ == "__main__":
    print(f"Starting C3D Service...")
    print(f"Ollama URL: {OLLAMA_URL}")
    print(f"Model: {MODEL_NAME}")
    print(f"Models directory: {MODELS_DIR}")
    print(f"Parts directory: {PARTS_DIR}")

    app.run(host="0.0.0.0", port=8120, debug=True)
