#!/bin/bash
# Racer Garage - Start Script
# Stops any existing services and launches fresh instances

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "========================================"
echo "  Racer Garage - Starting Services"
echo "========================================"
echo ""

# Kill any existing processes on our ports
echo "Stopping existing services..."

# Kill process on port 8119 (Vite)
if lsof -ti:8119 > /dev/null 2>&1; then
    echo "  Killing process on port 8119..."
    kill -9 $(lsof -ti:8119) 2>/dev/null || true
fi

# Kill process on port 8120 (C3D)
if lsof -ti:8120 > /dev/null 2>&1; then
    echo "  Killing process on port 8120..."
    kill -9 $(lsof -ti:8120) 2>/dev/null || true
fi

sleep 1
echo "  Done."
echo ""

# Check Python venv
if [ ! -d ".venv" ]; then
    echo "Creating Python virtual environment..."
    python3 -m venv .venv
    source .venv/bin/activate
    pip install -q cadquery-ocp cadquery requests flask flask-cors
    echo "  Done."
else
    source .venv/bin/activate
fi

# Check node_modules
if [ ! -d "node_modules" ]; then
    echo "Installing npm dependencies..."
    npm install
    echo "  Done."
fi

echo ""

# Generate source tree
echo "Generating source tree..."
python3 scripts/generate-source-tree.py
echo ""

# Check Ollama
if ! curl -s http://localhost:11434/api/tags > /dev/null 2>&1; then
    echo "WARNING: Ollama is not running!"
    echo "  Start it with: ollama serve"
    echo ""
fi

# Check C3Dv0 model
if ! ollama list 2>/dev/null | grep -q "C3Dv0"; then
    echo "WARNING: C3Dv0 model not found!"
    echo "  Pull it with: ollama pull joshuaokolo/C3Dv0:latest"
    echo ""
fi

# Start C3D service
echo "Starting C3D Service on port 8120..."
python3 services/c3d_service.py > /tmp/c3d-service.log 2>&1 &
C3D_PID=$!
echo "  PID: $C3D_PID"

# Wait for C3D to be ready
sleep 2
if curl -s http://localhost:8120/health > /dev/null 2>&1; then
    echo "  Status: Online"
else
    echo "  Status: Starting..."
fi

echo ""

# Start Vite dev server
echo "Starting Vite dev server on port 8119..."
npm run dev > /tmp/vite-dev.log 2>&1 &
VITE_PID=$!
echo "  PID: $VITE_PID"

sleep 2
echo "  Status: Running"

echo ""
echo "========================================"
echo "  Services Started"
echo "========================================"
echo ""
echo "  Web UI:      http://localhost:8119"
echo "  C3D API:     http://localhost:8120"
echo ""
echo "  Logs:"
echo "    Vite:  /tmp/vite-dev.log"
echo "    C3D:   /tmp/c3d-service.log"
echo ""
echo "  To stop: ./stop.sh or kill PIDs $VITE_PID $C3D_PID"
echo ""

# Save PIDs for stop script
echo "$VITE_PID" > /tmp/racer-garage-vite.pid
echo "$C3D_PID" > /tmp/racer-garage-c3d.pid

# Option to run in foreground (wait for Ctrl+C)
if [ "$1" = "--foreground" ] || [ "$1" = "-f" ]; then
    echo "Running in foreground. Press Ctrl+C to stop."
    echo ""

    cleanup() {
        echo ""
        echo "Shutting down..."
        kill $C3D_PID 2>/dev/null
        kill $VITE_PID 2>/dev/null
        rm -f /tmp/racer-garage-*.pid
        echo "Done."
        exit 0
    }

    trap cleanup SIGINT SIGTERM
    wait
fi
