#!/bin/zsh
set -eu
cd "$(dirname "$0")"
umask 077
if ! command -v node >/dev/null; then
  export PATH="/Applications/ChatGPT.app/Contents/Resources:/opt/homebrew/bin:/usr/local/bin:$PATH"
fi
if ! command -v node >/dev/null; then
  echo "Instale o Node.js 24 ou superior para iniciar o EasyRack."
  exit 1
fi
if [[ ! -d node_modules || ! -f public/app.js ]]; then
  echo "Instale e compile as dependências conforme o README.md."
  exit 1
fi
if curl -fsS --max-time 2 http://127.0.0.1:4173/health 2>/dev/null | grep -q '"ok":true'; then
  open http://127.0.0.1:4173
  exit 0
fi
mkdir -p data
if [[ ! -f data/rackline.sqlite && ! -s data/acesso.txt ]]; then
  openssl rand -hex 14 > data/acesso.txt
fi
if [[ -s data/acesso.txt ]]; then
 export ADMIN_PASSWORD="$(cat data/acesso.txt)"
fi
echo "EasyRack em http://127.0.0.1:4173 · Usuário admin · Senha inicial em data/acesso.txt"
echo "Mantenha este terminal aberto enquanto estiver usando o editor."
( for i in {1..25}; do if curl -fsS http://127.0.0.1:4173/health >/dev/null 2>&1; then open http://127.0.0.1:4173; break; fi; sleep 0.3; done ) &
exec node server/app.mjs
