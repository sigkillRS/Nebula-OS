const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const isDev = !app.isPackaged;
const stateFile = path.join(app.getPath('userData'), 'state.json');
const coversDir = path.join(app.getPath('userData'), 'covers');

const DEFAULT_STATE = {
  version: 1,
  language: 'ru',
  sound: { enabled: true, volume: 0.65 },
  fullscreenShell: false,
  loadingDuration: 6.5,
  games: [],
  demoSeeded: false,
  demoVersion: 2,
};

let mainWindow = null;
const running = new Map();

function ensureDirs() {
  fs.mkdirSync(path.dirname(stateFile), { recursive: true });
  fs.mkdirSync(coversDir, { recursive: true });
}

function loadState() {
  ensureDirs();
  try {
    if (!fs.existsSync(stateFile)) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    return {
      ...structuredClone(DEFAULT_STATE),
      ...parsed,
      sound: { ...DEFAULT_STATE.sound, ...(parsed.sound || {}) },
      games: Array.isArray(parsed.games) ? parsed.games : [],
    };
  } catch (error) {
    console.error('[NEBULA] Не удалось прочитать состояние:', error);
    return structuredClone(DEFAULT_STATE);
  }
}

function saveState(state) {
  ensureDirs();
  const temp = `${stateFile}.tmp`;
  try {
    fs.writeFileSync(temp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(temp, stateFile);
    return true;
  } catch (error) {
    console.error('[NEBULA] Не удалось сохранить состояние:', error);
    return false;
  }
}

function createWindow() {
  const state = loadState();

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    frame: false,
    backgroundColor: '#05060d',
    title: 'NEBULA OS',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      autoplayPolicy: 'no-user-gesture-required',
      spellcheck: false,
      webSecurity: true,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    if (state.fullscreenShell) mainWindow.setFullScreen(true);
    if (isDev) mainWindow.webContents.openDevTools({ mode: 'detach' });
  });

  mainWindow.on('maximize', () =>
    mainWindow?.webContents.send('window:state', { maximized: true })
  );
  mainWindow.on('unmaximize', () =>
    mainWindow?.webContents.send('window:state', { maximized: false })
  );
  mainWindow.on('enter-full-screen', () =>
    mainWindow?.webContents.send('window:state', { fullscreen: true })
  );
  mainWindow.on('leave-full-screen', () =>
    mainWindow?.webContents.send('window:state', { fullscreen: false })
  );

  // Внешние ссылки — только системный браузер.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}

// --- IPC ---

ipcMain.handle('state:get', () => loadState());
ipcMain.handle('state:set', (_event, state) => saveState(state));

ipcMain.handle('dialog:exe', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: 'NEBULA OS — выбрать игру',
    properties: ['openFile'],
    filters: [
      { name: 'Исполняемые файлы', extensions: ['exe'] },
      { name: 'Все файлы', extensions: ['*'] },
    ],
  });
  if (canceled || !filePaths.length) return null;
  return filePaths[0];
});

ipcMain.handle('dialog:image', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: 'NEBULA OS — выбрать обложку',
    properties: ['openFile'],
    filters: [
      { name: 'Изображения', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] },
      { name: 'Все файлы', extensions: ['*'] },
    ],
  });
  if (canceled || !filePaths.length) return null;
  const source = filePaths[0];
  const ext = path.extname(source).toLowerCase() || '.png';
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
  const target = path.join(coversDir, name);
  try {
    fs.copyFileSync(source, target);
    return target;
  } catch (error) {
    console.error('[NEBULA] Копирование обложки не удалось:', error);
    return null;
  }
});

ipcMain.handle('icon:get', async (_event, exePath) => {
  try {
    if (!exePath || !fs.existsSync(exePath)) return null;
    const image = await app.getFileIcon(exePath, { size: 'large' });
    if (image.isEmpty()) return null;
    return `data:image/png;base64,${image.toPNG().toString('base64')}`;
  } catch (error) {
    console.error('[NEBULA] Иконка не извлечена:', error);
    return null;
  }
});

ipcMain.handle('game:launch', (_event, game) => {
  try {
    if (!game || !game.exePath || !fs.existsSync(game.exePath)) {
      return { ok: false, error: 'EXECUTABLE_NOT_FOUND' };
    }
    const child = spawn(game.exePath, [], {
      cwd: path.dirname(game.exePath),
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });

    child.on('error', (error) => {
      console.error('[NEBULA] Ошибка запуска:', error);
      running.delete(game.id);
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('game:exited', { id: game.id, error: error.message });
      }
    });

    child.on('exit', (code) => {
      running.delete(game.id);
      console.log(`[NEBULA] Игра «${game.title}» завершилась, код ${code}`);
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
        mainWindow.focus();
        mainWindow.webContents.send('game:exited', { id: game.id, code });
      }
    });

    running.set(game.id, child);
    child.unref();
    return { ok: true, pid: child.pid };
  } catch (error) {
    return { ok: false, error: error.message || 'UNKNOWN' };
  }
});

ipcMain.handle('game:cancel', (_event, id) => {
  const child = running.get(id);
  if (!child) return false;
  try {
    child.kill();
  } catch (error) {
    console.error('[NEBULA] Не удалось отменить запуск:', error);
  }
  running.delete(id);
  return true;
});

ipcMain.handle('app:version', () => app.getVersion());
ipcMain.handle('paths:userData', () => app.getPath('userData'));

ipcMain.handle('app:openExternal', async (_event, url) => {
  try {
    if (/^https?:\/\//.test(url)) await shell.openExternal(url);
  } catch (error) {
    console.error('[NEBULA] Ссылка не открылась:', error);
  }
});

ipcMain.handle('window:action', (_event, action) => {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  switch (action) {
    case 'minimize':
      mainWindow.minimize();
      break;
    case 'maximize':
      mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
      break;
    case 'close':
      mainWindow.close();
      break;
    case 'fullscreen':
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      break;
    case 'hide':
      mainWindow.hide();
      break;
    case 'show':
      mainWindow.show();
      mainWindow.focus();
      break;
    default:
      return false;
  }
  return true;
});

ipcMain.handle('window:isMaximized', () => Boolean(mainWindow?.isMaximized()));

// --- Жизненный цикл ---

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
