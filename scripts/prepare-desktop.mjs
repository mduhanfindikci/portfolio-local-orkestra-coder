import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const standaloneDir = path.join(root, ".next", "standalone");
const staticDir = path.join(root, ".next", "static");
const publicDir = path.join(root, "public");
const outDir = path.join(root, "desktop-build", "app-server");

if (!existsSync(standaloneDir)) {
  console.error("Missing .next/standalone — run `npm run build` first.");
  process.exit(1);
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

cpSync(standaloneDir, outDir, { recursive: true });

if (existsSync(staticDir)) {
  const destStatic = path.join(outDir, ".next", "static");
  mkdirSync(path.dirname(destStatic), { recursive: true });
  cpSync(staticDir, destStatic, { recursive: true });
}

if (existsSync(publicDir)) {
  cpSync(publicDir, path.join(outDir, "public"), { recursive: true });
}

console.log("Prepared standalone server bundle at desktop-build/app-server");
