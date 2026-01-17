#!/usr/bin/env python3
"""
Generate Source Tree
Creates a JSON file with the project directory structure and line counts.
"""

import os
import json
from pathlib import Path

# Directories and files to exclude
EXCLUDE_DIRS = {
    'node_modules', '.git', '.venv', 'venv', '__pycache__',
    '.cache', 'dist', 'build', '.idea', '.vscode'
}

EXCLUDE_FILES = {
    '.DS_Store', 'Thumbs.db', '.gitignore', 'package-lock.json',
    'yarn.lock', 'pnpm-lock.yaml'
}

# File extensions to count lines for
TEXT_EXTENSIONS = {
    '.js', '.ts', '.jsx', '.tsx', '.py', '.html', '.css', '.scss',
    '.json', '.md', '.txt', '.sh', '.yaml', '.yml', '.toml', '.xml',
    '.vue', '.svelte', '.astro', '.sql', '.graphql', '.env'
}


def count_lines(filepath):
    """Count lines in a text file."""
    try:
        with open(filepath, 'r', encoding='utf-8', errors='ignore') as f:
            return sum(1 for _ in f)
    except Exception:
        return 0


def get_file_info(filepath):
    """Get file information including line count."""
    path = Path(filepath)
    ext = path.suffix.lower()

    info = {
        'name': path.name,
        'type': 'file',
        'extension': ext if ext else None,
        'size': path.stat().st_size
    }

    # Count lines for text files
    if ext in TEXT_EXTENSIONS or path.name in {'Makefile', 'Dockerfile', 'CLAUDE.md'}:
        info['lines'] = count_lines(filepath)

    return info


def build_tree(root_path, relative_to=None):
    """Build a tree structure of the directory."""
    root = Path(root_path)
    if relative_to is None:
        relative_to = root

    tree = {
        'name': root.name,
        'type': 'directory',
        'path': str(root.relative_to(relative_to)) if root != relative_to else '.',
        'children': []
    }

    try:
        entries = sorted(root.iterdir(), key=lambda x: (x.is_file(), x.name.lower()))
    except PermissionError:
        return tree

    for entry in entries:
        # Skip excluded items
        if entry.name in EXCLUDE_DIRS or entry.name in EXCLUDE_FILES:
            continue
        if entry.name.startswith('.') and entry.name not in {'.env.example'}:
            continue

        if entry.is_dir():
            if entry.name not in EXCLUDE_DIRS:
                subtree = build_tree(entry, relative_to)
                # Only include non-empty directories
                if subtree['children'] or entry.name in {'assets', 'models'}:
                    tree['children'].append(subtree)
        else:
            file_info = get_file_info(entry)
            file_info['path'] = str(entry.relative_to(relative_to))
            tree['children'].append(file_info)

    return tree


def calculate_totals(tree):
    """Calculate total files, directories, and lines."""
    totals = {
        'files': 0,
        'directories': 0,
        'lines': 0,
        'size': 0
    }

    def traverse(node):
        if node['type'] == 'directory':
            totals['directories'] += 1
            for child in node.get('children', []):
                traverse(child)
        else:
            totals['files'] += 1
            totals['lines'] += node.get('lines', 0)
            totals['size'] += node.get('size', 0)

    traverse(tree)
    # Don't count root directory
    totals['directories'] -= 1

    return totals


def main():
    # Get project root (parent of scripts directory)
    script_dir = Path(__file__).parent
    project_root = script_dir.parent

    # Build the tree
    tree = build_tree(project_root, project_root)

    # Calculate totals
    totals = calculate_totals(tree)

    # Create output
    output = {
        'generated_at': __import__('datetime').datetime.now().isoformat(),
        'project_name': 'racer-garage',
        'root': str(project_root),
        'totals': totals,
        'tree': tree
    }

    # Write to JSON file
    output_path = project_root / 'src' / 'data' / 'source-tree.json'
    output_path.parent.mkdir(parents=True, exist_ok=True)

    with open(output_path, 'w') as f:
        json.dump(output, f, indent=2)

    print(f"Source tree generated: {output_path}")
    print(f"  Files: {totals['files']}")
    print(f"  Directories: {totals['directories']}")
    print(f"  Total lines: {totals['lines']}")
    print(f"  Total size: {totals['size'] / 1024:.1f} KB")


if __name__ == '__main__':
    main()
