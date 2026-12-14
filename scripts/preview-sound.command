#!/bin/zsh
set -eu
cd "${0:A:h}/.."
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
[[ -f out/zh/index.html ]] || pnpm build
exec node scripts/preview-server.mjs --sound
