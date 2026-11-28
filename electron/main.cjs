const { app, BrowserWindow, dialog } = require('electron');
const path = require('path');
const { fork } = require('child_process');
const { autoUpdater } = require('electron-updater');

let mainWindow;
let backendProcess;

// Inicia o servidor Express em segundo plano usando o banco salvo na pasta do usuário
function startBackend() {
  const isDev = !app.isPackaged;
  const backendEntry = isDev
    ? path.join(__dirname, '../backend/src/server.js')
    : path.join(process.resourcesPath, 'backend/src/server.js');

  // Salva o SQLite na pasta segura do sistema (AppData no Windows / .config no Linux)
  // Assim, novas atualizações do programa NUNCA apagam o histórico de estudos da pessoa
  const userDbPath = path.join(app.getPath('userData'), 'aprovado.db');

  backendProcess = fork(backendEntry, [], {
    env: {
      ...process.env,
      PORT: '3333',
      DATABASE_URL: `file:${userDbPath}`,
    },
    silent: true,
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 650,
    title: 'Aprovado',
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  if (!app.isPackaged) {
    mainWindow.loadURL('http://localhost:5174');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../frontend/dist/index.html'));
  }
}

// Configura o sistema de atualização automática
function setupAutoUpdater() {
  autoUpdater.autoDownload = true;

  autoUpdater.on('error', (err) => {
    console.error('[autoUpdater] Erro ao verificar atualização:', err?.message || err);
  });

  autoUpdater.on('update-available', () => {
    console.log('Nova atualização encontrada. Baixando em segundo plano...');
  });

  autoUpdater.on('update-downloaded', (info) => {
    dialog
      .showMessageBox(mainWindow, {
        type: 'info',
        title: 'Atualização pronta',
        message: `A versão ${info.version} do Aprovado foi baixada.`,
        detail: 'Deseja reiniciar o programa agora para aplicar a atualização?',
        buttons: ['Reiniciar agora', 'Depois'],
        defaultId: 0,
      })
      .then(({ response }) => {
        if (response === 0) {
          autoUpdater.quitAndInstall();
        }
      });
  });

  if (app.isPackaged) {
    autoUpdater.checkForUpdatesAndNotify().catch((err) => {
      console.error('[autoUpdater] Falha ao checar atualizações:', err?.message || err);
    });
  }
}

app.whenReady().then(() => {
  startBackend();
  createWindow();
  setupAutoUpdater();
});

app.on('window-all-closed', () => {
  if (backendProcess) backendProcess.kill();
  if (process.platform !== 'darwin') app.quit();
});