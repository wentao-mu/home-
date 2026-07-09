import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const standaloneDir = path.join(root, ".next", "standalone");
const standaloneNextDir = path.join(standaloneDir, ".next");
const sourceStaticDir = path.join(root, ".next", "static");
const targetStaticDir = path.join(standaloneNextDir, "static");
const sourcePublicDir = path.join(root, "public");
const targetPublicDir = path.join(standaloneDir, "public");

fs.mkdirSync(standaloneNextDir, { recursive: true });
fs.rmSync(targetStaticDir, { recursive: true, force: true });
fs.rmSync(targetPublicDir, { recursive: true, force: true });
fs.cpSync(sourceStaticDir, targetStaticDir, { recursive: true });

if (fs.existsSync(sourcePublicDir)) {
  fs.cpSync(sourcePublicDir, targetPublicDir, { recursive: true });
}
