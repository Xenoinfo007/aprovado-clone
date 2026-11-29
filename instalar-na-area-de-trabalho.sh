#!/usr/bin/env bash
set -e

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$PROJECT_DIR"

echo "1/4 - Limpando referências circulares e instalando dependências..."
node -e "const fs=require('fs'); for (const p of ['backend/package.json','frontend/package.json']) { if (!fs.existsSync(p)) continue; const pkg=JSON.parse(fs.readFileSync(p,'utf8')); let changed=false; for (const k of ['dependencies','devDependencies','optionalDependencies']) { if (pkg[k] && pkg[k]['aprovado-desktop']) { delete pkg[k]['aprovado-desktop']; changed=true; } } if (changed) fs.writeFileSync(p, JSON.stringify(pkg,null,2)+'\n'); }"
rm -rf "$PROJECT_DIR/backend/node_modules/aprovado-desktop" "$PROJECT_DIR/frontend/node_modules/aprovado-desktop"

npm install
(cd "$PROJECT_DIR/backend" && npm install)
(cd "$PROJECT_DIR/frontend" && npm install)

echo "2/4 - Preparando banco de dados local..."
(cd "$PROJECT_DIR/backend" && npx prisma generate && npx prisma db push)

echo "3/4 - Compilando frontend e gerando executável AppImage..."
rm -rf "$PROJECT_DIR/dist"
(cd "$PROJECT_DIR/frontend" && npm run build)
npx electron-builder --linux --publish never

APPIMAGE_FILE=$(ls "$PROJECT_DIR"/dist/Aprovado-*.AppImage | head -n 1)
APP_DIR="$HOME/.local/bin"
mkdir -p "$APP_DIR"

cp "$APPIMAGE_FILE" "$APP_DIR/Aprovado.AppImage"
chmod +x "$APP_DIR/Aprovado.AppImage"

DESKTOP_DIR="$(xdg-user-dir DESKTOP 2>/dev/null || echo "$HOME/Área de trabalho")"
mkdir -p "$DESKTOP_DIR"
rm -f "$DESKTOP_DIR/Aprovado.AppImage"

cat > "$DESKTOP_DIR/Aprovado.desktop" <<EOF
[Desktop Entry]
Name=Aprovado
Comment=Gerenciador de Estudos
Exec="$APP_DIR/Aprovado.AppImage" --no-sandbox
Icon=$PROJECT_DIR/electron/icon.svg
Terminal=false
Type=Application
Categories=Education;Utility;
EOF

chmod +x "$DESKTOP_DIR/Aprovado.desktop"
gio set "$DESKTOP_DIR/Aprovado.desktop" metadata::trusted true 2>/dev/null || true

echo ""
echo "✅ Pronto! O executável ficou em $APP_DIR e apenas o atalho 'Aprovado' em: $DESKTOP_DIR"
