#!/usr/bin/env bash
set -euo pipefail

echo "[docker-fix] Docker version:"
docker --version || true
docker compose version || true

echo "[docker-fix] Stopping failed Docker units..."
sudo systemctl daemon-reload
sudo systemctl reset-failed docker.service docker.socket || true
sudo systemctl stop docker.service docker.socket || true

if [ -L /run/docker.sock ]; then
  echo "[docker-fix] Current /run/docker.sock is a symlink:"
  ls -l /run/docker.sock
fi

echo "[docker-fix] Removing stale /run/docker.sock..."
sudo rm -f /run/docker.sock

echo "[docker-fix] Starting docker.socket and docker.service..."
sudo systemctl start docker.socket
sudo systemctl start docker.service

echo "[docker-fix] Adding current user to docker group..."
sudo usermod -aG docker "$USER"

echo "[docker-fix] Docker service status:"
systemctl status docker.service docker.socket --no-pager -l

echo "[docker-fix] Docker socket:"
ls -l /run/docker.sock

echo "[docker-fix] Docker info:"
docker info

echo "[docker-fix] Running hello-world..."
docker run hello-world

echo "[docker-fix] Done. If docker commands still require permission, run: newgrp docker"
