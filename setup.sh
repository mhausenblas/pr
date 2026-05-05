#!/usr/bin/env bash
set -euo pipefail

echo "🌊 Panta Rhei — Setup"
echo

# Check Node.js
if ! command -v node &>/dev/null; then
  echo "❌ Node.js is not installed. Please install Node.js 18+ from https://nodejs.org"
  exit 1
fi

NODE_VERSION=$(node -v | sed 's/v//' | cut -d. -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
  echo "❌ Node.js 18+ required (found v$(node -v))"
  exit 1
fi
echo "✅ Node.js $(node -v)"

# Check npm
if ! command -v npm &>/dev/null; then
  echo "❌ npm not found"
  exit 1
fi
echo "✅ npm $(npm -v)"

# Install dependencies
cd "$(dirname "$0")"
echo
echo "📦 Installing dependencies..."
npm install

echo
echo "✅ Setup complete. Run ./launch.sh to start Panta Rhei."

# Check .env
echo
if [ -f .env ]; then
  echo "✅ .env file found"
else
  echo "⚠️  No .env file found. Copy the example to get started:"
  echo "   cp .env.example .env"
  echo "   Then edit .env with your API keys and tokens."
fi
