#!/usr/bin/env bash
set -e

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$PROJECT_DIR"

echo "1/4 - Instalando dependências..."
npm install
npm install --prefix backend
npm install --prefix frontend

echo "2/4 - Preparando banco de dados local..."
cd "$PROJECT_DIR/backend"
npx prisma generate
npx prisma db push

echo "3/4 - Compilando frontend e gerando executável AppImage..."
cd "$PROJECT_DIR"
rm -rf dist
npm run build:frontend
npx electron-builder --linux --publish never

APPIMAGE_FILE=$(ls "$PROJECT_DIR"/dist/Aprovado-*.AppImage | head -n 1)
chmod +x "$APPIMAGE_FILE"

DESKTOP_DIR="$(xdg-user-dir DESKTOP 2>/dev/null || echo "$HOME/Área de Trabalho")"
mkdir -p "$DESKTOP_DIR"

cp "$APPIMAGE_FILE" "$DESKTOP_DIR/Aprovado.AppImage"
chmod +x "$DESKTOP_DIR/Aprovado.AppImage"

cat > "$DESKTOP_DIR/Aprovado.desktop" <<EOF
[Desktop Entry]
Name=Aprovado
Comment=Gerenciador de Estudos
Exec="$DESKTOP_DIR/Aprovado.AppImage" --no-sandbox
Icon=$PROJECT_DIR/electron/icon.svg
Terminal=false
Type=Application
Categories=Education;Utility;
EOF

chmod +x "$DESKTOP_DIR/Aprovado.desktop"
gio set "$DESKTOP_DIR/Aprovado.desktop" metadata::trusted true 2>/dev/null || true

echo ""
echo "✅ Pronto! O executável 'Aprovado.AppImage' e o atalho 'Aprovado' foram criados em: $DESKTOP_DIR"
