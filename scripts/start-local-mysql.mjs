import { spawn } from "node:child_process";
import { existsSync, mkdirSync, openSync, readFileSync } from "node:fs";
import { connect } from "node:net";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const base = path.join(root, ".mysql", "mysql-8.4.9-winx64");
const mysqld = path.join(base, "bin", process.platform === "win32" ? "mysqld.exe" : "mysqld");
const dataDir = path.join(root, ".mysql", "data");
const logFile = path.join(root, ".mysql", "mysqld.log");
const PORT = 3306;

function portIsOpen(port) {
  return new Promise((resolve) => {
    const socket = connect({ host: "127.0.0.1", port });
    socket.setTimeout(1000);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
    socket.once("timeout", () => {
      socket.destroy();
      resolve(false);
    });
  });
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

if (await portIsOpen(PORT)) {
  console.log(`MySQL ya está en marcha en el puerto ${PORT}.`);
  process.exit(0);
}

if (!existsSync(mysqld) || !existsSync(dataDir)) {
  console.error("No se encontró MySQL local en .mysql. Revisa la guía de base de datos del proyecto.");
  process.exit(1);
}

mkdirSync(path.dirname(logFile), { recursive: true });
const out = openSync(logFile, "a");

const child = spawn(
  mysqld,
  [
    `--basedir=${base}`,
    `--datadir=${dataDir}`,
    `--port=${PORT}`,
    "--bind-address=127.0.0.1",
    "--console",
  ],
  { detached: true, stdio: ["ignore", out, out], windowsHide: true },
);
child.unref();

for (let i = 0; i < 20; i += 1) {
  await new Promise((resolve) => setTimeout(resolve, 500));
  if (await portIsOpen(PORT)) {
    console.log(`MySQL local iniciado (PID ${child.pid}). Log: .mysql/mysqld.log`);
    process.exit(0);
  }
  if (!isAlive(child.pid)) break;
}

console.error("MySQL local no pudo iniciar. Últimas líneas del log:");
try {
  console.error(readFileSync(logFile, "utf8").split(/\r?\n/).slice(-20).join("\n"));
} catch {
  // Sin log disponible.
}
process.exit(1);
