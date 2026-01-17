#!/bin/bash
# Racer Garage - Stop Script
# Stops all Racer Garage services

echo "Stopping Racer Garage services..."

# Kill by saved PIDs
if [ -f /tmp/racer-garage-vite.pid ]; then
    kill -9 $(cat /tmp/racer-garage-vite.pid) 2>/dev/null && echo "  Stopped Vite server"
    rm -f /tmp/racer-garage-vite.pid
fi

if [ -f /tmp/racer-garage-c3d.pid ]; then
    kill -9 $(cat /tmp/racer-garage-c3d.pid) 2>/dev/null && echo "  Stopped C3D service"
    rm -f /tmp/racer-garage-c3d.pid
fi

# Also kill by port (in case PIDs are stale)
if lsof -ti:8119 > /dev/null 2>&1; then
    kill -9 $(lsof -ti:8119) 2>/dev/null && echo "  Killed process on port 8119"
fi

if lsof -ti:8120 > /dev/null 2>&1; then
    kill -9 $(lsof -ti:8120) 2>/dev/null && echo "  Killed process on port 8120"
fi

echo "Done."
