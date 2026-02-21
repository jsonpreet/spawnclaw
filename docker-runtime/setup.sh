#!/bin/bash

set -e

echo "Installing OpenClaw CLI..."

if command -v openclaw &> /dev/null; then
  echo "OpenClaw CLI already installed"
  exit 0
fi

echo "Configuring npm for global installs..."
mkdir -p ~/.npm-global
npm config set prefix '~/.npm-global'

echo "Configuring git to use HTTPS instead of SSH..."
git config --global url."https://github.com/".insteadOf git@github.com:
git config --global url."https://".insteadOf git://
git config --global url."https://".insteadOf ssh://git@

echo "Installing openclaw via npm (skipping optional dependencies)..."
npm install -g openclaw@latest --omit=optional

export PATH="$HOME/.npm-global/bin:$PATH"
echo "OpenClaw CLI installed successfully"
echo "PATH: $PATH"

# Verify installation
if command -v openclaw &> /dev/null; then
  echo "Verification: openclaw command available"
  openclaw --version || true
else
  echo "ERROR: openclaw command not found after installation"
  exit 1
fi
