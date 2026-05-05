#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "❌ Dependencies not installed. Run ./setup.sh first."
  exit 1
fi

echo "🌊 Panta Rhei — Starting dev server..."
echo

# Report .env status
if [ -f .env ]; then
  echo "✅ .env file found"
  # Source it to check values (subshell to avoid polluting environment)
  eval "$(grep -v '^#' .env | grep '=' | sed 's/^/export /')" 2>/dev/null || true

  if [ -n "${LLM_API_KEY:-}" ]; then
    echo "   LLM_API_KEY      ✅ set — Claude/OpenAI/Gemini providers available"
  else
    echo "   LLM_API_KEY      ⚠️  not set — only Bedrock (ambient AWS creds) and local LLM will work"
  fi

  if [ -n "${GITHUB_TOKEN:-}" ]; then
    echo "   GITHUB_TOKEN     ✅ set — 5,000 req/hour, private repos enabled"
  else
    echo "   GITHUB_TOKEN     ⚠️  not set — GitHub rate limit capped at 60 req/hour, no private repos"
  fi

  if [ -n "${GITLAB_TOKEN:-}" ]; then
    echo "   GITLAB_TOKEN     ✅ set — private repos enabled"
  else
    echo "   GITLAB_TOKEN     ⚠️  not set — only public GitLab repos accessible"
  fi

  if [ -n "${CODEBERG_TOKEN:-}" ]; then
    echo "   CODEBERG_TOKEN   ✅ set — private repos enabled"
  else
    echo "   CODEBERG_TOKEN   ⚠️  not set — only public Codeberg repos accessible"
  fi
else
  echo "⚠️  No .env file found — using defaults only (Bedrock/local LLM, public repos, low rate limits)"
  echo "   Run: cp .env.example .env"
fi
echo
exec npm run dev -- --open
