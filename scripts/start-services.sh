#!/bin/bash
# Start all Racer Garage services

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

cd "$PROJECT_DIR"

echo "Starting Racer Garage Services..."
echo "================================="

# Check if virtual environment exists
if [ ! -d ".venv" ]; then
    echo "Creating Python virtual environment..."
    python3 -m venv .venv
    source .venv/bin/activate
    pip install cadquery-ocp cadquery requests flask flask-cors
else
    source .venv/bin/activate
fi

# Check if Ollama is running
if ! curl -s http://localhost:11434/api/tags > /dev/null 2>&1; then
    echo "Warning: Ollama doesn't appear to be running."
    echo "Start Ollama with: ollama serve"
    echo ""
fi

# Check if C3Dv0 model is available
if ! ollama list 2>/dev/null | grep -q "C3Dv0"; then
    echo "Warning: C3Dv0 model not found."
    echo "Pull it with: ollama pull joshuaokolo/C3Dv0:latest"
    echo ""
fi

# Start C3D service in background
echo "Starting C3D Service on port 8120..."
python3 services/c3d_service.py &
C3D_PID=$!
echo "C3D Service PID: $C3D_PID"

# Wait for C3D service to start
sleep 2

# Start Vite dev server
echo "Starting Vite dev server on port 8119..."
npm run dev &
VITE_PID=$!
echo "Vite PID: $VITE_PID"

echo ""
echo "Services started:"
echo "  - Web UI: http://localhost:8119"
echo "  - C3D API: http://localhost:8120"
echo ""
echo "Press Ctrl+C to stop all services"

# Handle shutdown
cleanup() {
    echo ""
    echo "Shutting down services..."
    kill $C3D_PID 2>/dev/null
    kill $VITE_PID 2>/dev/null
    exit 0
}

trap cleanup SIGINT SIGTERM

# Wait for processes
wait
