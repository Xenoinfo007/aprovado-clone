#!/usr/bin/env bash
set -e

NEW_VERSION="$1"
if [ -z "$NEW_VERSION" ]; then
  echo "Uso: ./publicar-atualizacao.sh 2.2.2"
  exit 1
fi

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$PROJECT_DIR"

echo "1/3 - Atualizando versão para $NEW_VERSION..."
npm version "$NEW_VERSION" --no-git-tag-version

echo "2/3 - Enviando alterações e tag v$NEW_VERSION para o GitHub..."
git add .
git commit -m "release: v$NEW_VERSION" || true
git push origin main
git tag "v$NEW_VERSION"
git push origin "v$NEW_VERSION"

echo ""
echo "✅ Tag v$NEW_VERSION publicada!"
echo "O GitHub Actions vai compilar automaticamente o .AppImage e o .exe."
echo "Assim que terminar, todos os usuários com o app instalado receberão a atualização automaticamente dentro do próprio Aprovado."
