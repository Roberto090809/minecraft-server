#!/bin/bash
cd ~/minecraft
docker compose up -d

echo "Esperando MySQL..."
sleep 40

echo "Arrancando backend..."
cd ~/minecraft/backend
node server.js
