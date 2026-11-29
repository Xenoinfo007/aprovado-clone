const { app, BrowserWindow, dialog, shell, ipcMain, Notification } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { fork } = require('child_process');
const { autoUpdater } = require('electron-updater');

let mainWindow;
let backendProcess;
let backendLogs = '';
let updateCheckInterval = null;

function sendUpdateStatus(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater:status', payload);
  }
}

function waitForBackend(retries = 30) {
  return new Promise((resolve, reject) => {
    const check = (attempt) => {
      const req = http.get('http://127.0.0.1:3333/api/health', (res) => {
        if (res.statusCode === 200) {
          resolve();
        } else if (attempt < retries) {
          setTimeout(() => check(attempt + 1), 300);
        } else {
          reject(new Error(`Servidor respondeu com status ${res.statusCode}`));
        }
      });

      req.on('error', () => {
        if (attempt < retries) {
          setTimeout(() => check(attempt + 1), 300);
        } else {
          reject(new Error(backendLogs || 'O servidor interno na porta 3333 não iniciou.'));
        }
      });
    };

    check(1);
  });
}

function startBackend() {
  const isDev = !app.isPackaged;
  const backendDir = isDev
    ? path.join(__dirname, '../backend')
    : path.join(process.resourcesPath, 'backend');

  const backendEntry = path.join(backendDir, 'src/server.js');
  const userDataDir = app.getPath('userData');
  const userDbPath = path.join(userDataDir, 'aprovado.db');

  if (!fs.existsSync(userDbPath)) {
    const templateDb = path.join(backendDir, 'prisma/dev.db');
    if (fs.existsSync(templateDb)) {
      fs.copyFileSync(templateDb, userDbPath);
    }
  }

  backendProcess = fork(backendEntry, [], {
    cwd: backendDir,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      PORT: '3333',
      DATABASE_URL: `file:${userDbPath}`,
    },
    silent: true,
  });

  backendProcess.stdout?.on('data', (chunk) => {
    backendLogs += chunk.toString();
  });

  backendProcess.stderr?.on('data', (chunk) => {
    backendLogs += chunk.toString();
    console.error('[Backend]', chunk.toString());
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 850,
    minWidth: 980,
    minHeight: 660,
    title: 'Aprovado',
    backgroundColor: '#f1f5f9',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('http://localhost:5174') && !url.startsWith('file://')) {
      event.preventDefault();
    }
  });

  if (!app.isPackaged) {
    mainWindow.loadURL('http://localhost:5174');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../frontend/dist/index.html'));
  }
}

function setupAutoUpdater() {
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    sendUpdateStatus({ state: 'checking', message: 'Verificando atualizações...' });
  });

  autoUpdater.on('update-available', (info) => {
    sendUpdateStatus({
      state: 'available',
      version: info.version,
      message: `Nova versão ${info.version} encontrada! Baixando em segundo plano...`,
    });
  });

  autoUpdater.on('update-not-available', () => {
    sendUpdateStatus({ state: 'idle', message: 'Você já está na versão mais recente.' });
  });

  autoUpdater.on('download-progress', (progress) => {
    sendUpdateStatus({
      state: 'downloading',
      percent: Math.round(progress.percent || 0),
      message: `Baixando atualização (${Math.round(progress.percent || 0)}%)...`,
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    sendUpdateStatus({
      state: 'downloaded',
      version: info.version,
      message: `Versão ${info.version} pronta para instalar!`,
    });
  });

  autoUpdater.on('error', (err) => {
    console.error('[autoUpdater]', err?.message || err);
    sendUpdateStatus({
      state: 'error',
      message: 'Não foi possível verificar atualizações agora.',
    });
  });

  if (app.isPackaged) {
    setTimeout(() => {
      autoUpdater.checkForUpdates().catch(() => {});
    }, 3000);

    updateCheckInterval = setInterval(() => {
      autoUpdater.checkForUpdates().catch(() => {});
    }, 2 * 60 * 60 * 1000);
  }
}

// Handlers IPC para a interface
ipcMain.handle('app:get-version', () => app.getVersion());

ipcMain.handle('app:notify', (_event, { title, body }) => {
  try {
    if (Notification.isSupported()) {
      const iconPath = path.join(__dirname, 'icon.svg');
      const notification = new Notification({
        title: title || 'Aprovado',
        body: body || 'Sessão Pomodoro concluída!',
        icon: fs.existsSync(iconPath) ? iconPath : undefined,
        silent: false,
      });

      notification.on('click', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.focus();
        }
      });

      notification.show();
    }

    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isFocused()) {
      mainWindow.flashFrame(true);
    }
    return { ok: true };
  } catch (err) {
    console.error('[Notification]', err?.message || err);
    return { ok: false };
  }
});

ipcMain.handle('updater:check', async () => {
  if (!app.isPackaged) {
    sendUpdateStatus({ state: 'idle', message: 'Modo desenvolvimento (sem auto-update).' });
    return { ok: false, reason: 'dev' };
  }
  try {
    await autoUpdater.checkForUpdates();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message };
  }
});

ipcMain.handle('updater:install', () => {
  if (backendProcess) backendProcess.kill();
  autoUpdater.quitAndInstall(false, true);
});

app.whenReady().then(async () => {
  startBackend();
  try {
    await waitForBackend();
  } catch (err) {
    dialog.showErrorBox(
      'Erro ao iniciar banco de dados local',
      `Não foi possível conectar ao servidor interno:\n\n${err.message}`
    );
  }
  createWindow();
  setupAutoUpdater();
});

app.on('window-all-closed', () => {
  if (updateCheckInterval) clearInterval(updateCheckInterval);
  if (backendProcess) backendProcess.kill();
  if (process.platform !== 'darwin') app.quit();
});
