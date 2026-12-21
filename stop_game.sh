#!/bin/bash
# Stop Globo Rush game server

pkill -f "server.js" 2>/dev/null
echo "Game server stopped"