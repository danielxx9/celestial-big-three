#!/usr/bin/env bash
set -euo pipefail
npx wrangler pages deploy . --project-name=celestial-big-three --branch=main
echo "Deployed. Check: https://celestial-big-three.pages.dev"
