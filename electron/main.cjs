const { app, BrowserWindow, dialog, shell, ipcMain, Notification } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { pathToFileURL } = require('url');
const { autoUpdater } = require('electron-updater');

const GITHUB_OWNER = 'Xenoinfo007';
const GITHUB_REPO = 'aprovado-clone';
const RELEASES_PAGE_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;

let mainWindow;
let backendModule = null;
let activeApiUrl = 'http://127.0.0.1:3333/api';
let updateCheckInterval = null;
let isManualUpdateCheck = false;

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
    mainWindow.webContents.send('updater:status', {
      releaseUrl: RELEASES_PAGE_URL,
      ...payload,
    });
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

function formatUpdaterError(err) {
  const raw = String(err?.message || err || '');
  if (/404|Cannot find latest/i.test(raw)) {
    return 'Metadados de atualização (latest.yml) não encontrados na última Release do GitHub.';
  }
  if (/ERR_INTERNET_DISCONNECTED|ENOTFOUND|ETIMEDOUT|ECONNREFUSED|network/i.test(raw)) {
    return 'Sem conexão com o GitHub para verificar atualizações.';
  }
  if (/app-update\.yml/i.test(raw)) {
    return 'Configuração de atualização ausente nesta instalação.';
  }
  if (/sha512|checksum/i.test(raw)) {
    return 'Falha na verificação de integridade do arquivo baixado.';
  }
  const firstLine = raw.split('\n')[0].trim().slice(0, 140);
  return firstLine || 'Não foi possível verificar atualizações agora.';
}

function setupAutoUpdater() {
  // Define o feed explicitamente via código para nunca falhar caso app-update.yml não tenha sido empacotado
  autoUpdater.setFeedURL({
    provider: 'github',
    owner: GITHUB_OWNER,
    repo: GITHUB_REPO,
    releaseType: 'release',
  });

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;
  autoUpdater.allowDowngrade = false;

  autoUpdater.on('checking-for-update', () => {
    sendUpdateStatus({
      state: 'checking',
      manual: isManualUpdateCheck,
      message: 'Verificando atualizações...',
    });
  });

  autoUpdater.on('update-available', (info) => {
    sendUpdateStatus({
      state: 'available',
      manual: isManualUpdateCheck,
      version: info.version,
      message: `Nova versão ${info.version} encontrada! Baixando em segundo plano...`,
    });
  });

  autoUpdater.on('update-not-available', () => {
    sendUpdateStatus({
      state: 'not-available',
      manual: isManualUpdateCheck,
      message: `Você já está na versão mais recente (v${app.getVersion()}).`,
    });
    isManualUpdateCheck = false;
  });

  autoUpdater.on('download-progress', (progress) => {
    sendUpdateStatus({
      state: 'downloading',
      manual: isManualUpdateCheck,
      percent: Math.round(progress.percent || 0),
      message: `Baixando atualização (${Math.round(progress.percent || 0)}%)...`,
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    sendUpdateStatus({
      state: 'downloaded',
      manual: isManualUpdateCheck,
      version: info.version,
      message: `Versão ${info.version} pronta para instalar!`,
    });
    isManualUpdateCheck = false;
  });

  autoUpdater.on('error', (err) => {
    console.error('[autoUpdater]', err?.stack || err?.message || err);
    sendUpdateStatus({
      state: 'error',
      manual: isManualUpdateCheck,
      message: formatUpdaterError(err),
    });
    isManualUpdateCheck = false;
  });

  if (app.isPackaged) {
    setTimeout(() => {
      isManualUpdateCheck = false;
      autoUpdater.checkForUpdates().catch(() => {});
    }, 3000);

    updateCheckInterval = setInterval(() => {
      isManualUpdateCheck = false;
      autoUpdater.checkForUpdates().catch(() => {});
    }, 2 * 60 * 60 * 1000);
  }
}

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
    sendUpdateStatus({
      state: 'not-available',
      manual: true,
      message: 'Modo desenvolvimento (sem auto-update).',
    });
    return { ok: false, reason: 'dev' };
  }
  try {
    isManualUpdateCheck = true;
    await autoUpdater.checkForUpdates();
    return { ok: true };
  } catch (err) {
    console.error('[updater:check]', err?.message || err);
    sendUpdateStatus({
      state: 'error',
      manual: true,
      message: formatUpdaterError(err),
    });
    isManualUpdateCheck = false;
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
