const { app, BrowserWindow, dialog, shell, ipcMain, Notification } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { pathToFileURL } = require('url');
const { autoUpdater } = require('electron-updater');

let mainWindow;
let backendModule = null;
let activeApiUrl = 'http://127.0.0.1:3333/api';
let updateCheckInterval = null;

// Evita abrir duas instâncias simultâneas disputando a mesma porta/banco
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function sendUpdateStatus(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater:status', payload);
  }
}

function isHealthEndpointReady(port = 3333) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/api/health`, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.setTimeout(500, () => {
      req.destroy();
      resolve(false);
    });
    req.on('error', () => resolve(false));
  });
}

async function startEmbeddedBackend() {
  const isDev = !app.isPackaged;

  // Em desenvolvimento, reaproveita o backend caso já esteja rodando manualmente
  if (isDev && (await isHealthEndpointReady(3333))) {
    activeApiUrl = 'http://127.0.0.1:3333/api';
    return;
  }

  const backendDir = isDev
    ? path.join(__dirname, '../backend')
    : path.join(process.resourcesPath, 'backend');

  const backendEntry = path.join(backendDir, 'src', 'server.js');
  if (!fs.existsSync(backendEntry)) {
    throw new Error(`Arquivo do servidor não encontrado em: ${backendEntry}`);
  }

  const userDataDir = app.getPath('userData');
  fs.mkdirSync(userDataDir, { recursive: true });

  const userDbPath = path.join(userDataDir, 'aprovado.db');
  if (!fs.existsSync(userDbPath)) {
    const templateDb = path.join(backendDir, 'prisma', 'dev.db');
    if (fs.existsSync(templateDb)) {
      fs.copyFileSync(templateDb, userDbPath);
    }
  }

  // Normaliza barras para compatibilidade total do Prisma SQLite no Windows e Linux
  const normalizedDbPath = userDbPath.replace(/\\/g, '/');
  process.env.DATABASE_URL = `file:${normalizedDbPath}`;
  process.env.PORT = '3333';

  backendModule = await import(pathToFileURL(backendEntry).href);
  const { port } = await backendModule.startServer({ port: 3333 });
  activeApiUrl = `http://127.0.0.1:${port}/api`;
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
      additionalArguments: [`--aprovado-api-url=${activeApiUrl}`],
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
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
ipcMain.on('app:get-api-url', (event) => {
  event.returnValue = activeApiUrl;
});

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

ipcMain.handle('updater:install', async () => {
  if (backendModule?.stopServer) {
    await backendModule.stopServer().catch(() => {});
  }
  autoUpdater.quitAndInstall(false, true);
});

app.whenReady().then(async () => {
  if (!gotTheLock) return;

  try {
    await startEmbeddedBackend();
  } catch (err) {
    console.error('[Backend Init Error]', err);
    dialog.showErrorBox(
      'Erro ao iniciar banco de dados local',
      `Não foi possível iniciar o servidor interno:\n\n${err?.stack || err?.message || String(err)}`
    );
  }

  createWindow();
  setupAutoUpdater();
});

app.on('window-all-closed', async () => {
  if (updateCheckInterval) clearInterval(updateCheckInterval);
  if (backendModule?.stopServer) {
    await backendModule.stopServer().catch(() => {});
  }
  if (process.platform !== 'darwin') app.quit();
});
