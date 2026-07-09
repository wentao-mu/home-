const { app, BrowserWindow, dialog } = require("electron");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");
const { spawn } = require("node:child_process");

let mainWindow = null;
let serverProcess = null;

function appRoot() {
  return app.isPackaged
    ? path.join(process.resourcesPath, "app")
    : path.join(__dirname, "..");
}

function waitForPort(port, timeoutMs = 60000) {
  const startedAt = Date.now();

  return new Promise((resolve, reject) => {
    function check() {
      const request = http.get(
        {
          host: "127.0.0.1",
          port,
          path: "/login",
          timeout: 1000
        },
        (response) => {
          response.resume();
          resolve();
        }
      );

      request.on("error", () => {
        if (Date.now() - startedAt > timeoutMs) {
          reject(new Error("启动超时"));
          return;
        }

        setTimeout(check, 500);
      });

      request.on("timeout", () => {
        request.destroy();
      });
    }

    check();
  });
}

function findFreePort(startPort = 35980) {
  return new Promise((resolve) => {
    function tryPort(port) {
      const server = net.createServer();

      server.once("error", () => tryPort(port + 1));
      server.once("listening", () => {
        server.close(() => resolve(port));
      });
      server.listen(port, "127.0.0.1");
    }

    tryPort(startPort);
  });
}

async function startNextServer() {
  const root = appRoot();
  const port = await findFreePort();
  const env = {
    ...process.env,
    APP_STORAGE: "sqlite",
    ELECTRON_RUN_AS_NODE: app.isPackaged ? "1" : undefined,
    HOSTNAME: "127.0.0.1",
    NEXT_TELEMETRY_DISABLED: "1",
    NODE_ENV: app.isPackaged ? "production" : "development",
    PORT: String(port),
    VEHICLE_LEDGER_DATA_DIR: app.getPath("userData")
  };

  if (app.isPackaged) {
    const standaloneDir = path.join(root, ".next", "standalone");
    const serverPath = path.join(standaloneDir, "server.js");

    serverProcess = spawn(process.execPath, [serverPath], {
      cwd: standaloneDir,
      env,
      stdio: "pipe"
    });
  } else {
    serverProcess = spawn(
      process.platform === "win32" ? "npm.cmd" : "npm",
      ["run", "dev", "--", "--hostname", "127.0.0.1", "--port", String(port)],
      {
        cwd: root,
        env,
        stdio: "pipe"
      }
    );
  }

  serverProcess.stdout?.on("data", (chunk) => {
    console.log(chunk.toString());
  });
  serverProcess.stderr?.on("data", (chunk) => {
    console.error(chunk.toString());
  });

  await waitForPort(port);
  return `http://127.0.0.1:${port}`;
}

async function createWindow() {
  const url = await startNextServer();

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 980,
    minHeight: 680,
    title: "车辆检测线流水",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  await mainWindow.loadURL(url);
}

app.whenReady().then(async () => {
  try {
    await createWindow();
  } catch (error) {
    await dialog.showMessageBox({
      type: "error",
      title: "启动失败",
      message: "车辆检测线流水启动失败",
      detail: error instanceof Error ? error.message : String(error)
    });
    app.quit();
  }
});

app.on("window-all-closed", () => {
  app.quit();
});

app.on("before-quit", () => {
  if (serverProcess && !serverProcess.killed) {
    serverProcess.kill();
  }
});
