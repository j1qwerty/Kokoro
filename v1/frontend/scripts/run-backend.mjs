import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(scriptDir, "..");
const v1Dir = path.resolve(frontendDir, "..");
const projectDir = path.resolve(v1Dir, "..");
const python = process.platform === "win32"
  ? path.join(projectDir, ".venv", "Scripts", "python.exe")
  : path.join(projectDir, ".venv", "bin", "python");

if (!existsSync(python)) {
  console.error(`Shared Python environment not found: ${python}`);
  process.exit(1);
}

const child = spawn(python, ["-m", "backend"], {
  cwd: v1Dir,
  env: {
    ...process.env,
    KOKORO_MODEL_DIR: projectDir,
    KOKORO_OUTPUT_DIR: path.join(projectDir, "outputs", "v1"),
  },
  stdio: "inherit",
  windowsHide: true,
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}

child.on("error", (error) => {
  console.error(`Could not start the v1 API: ${error.message}`);
  process.exit(1);
});

child.on("exit", (code, signal) => {
  if (signal) process.exit(1);
  process.exit(code ?? 1);
});
