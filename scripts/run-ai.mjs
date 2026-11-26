import dotenv from "dotenv";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
dotenv.config();
const executable =
  process.env.PYTHON_EXECUTABLE ||
  fileURLToPath(
    new URL(
      process.platform === "win32"
        ? "../.venv/Scripts/python.exe"
        : "../.venv/bin/python",
      import.meta.url,
    ),
  );
const child = spawn(
  executable,
  [
    "-m",
    "uvicorn",
    "main:app",
    "--host",
    "127.0.0.1",
    "--port",
    "8000",
    "--no-access-log",
  ],
  {
    cwd: fileURLToPath(new URL("../ai_medical_service/", import.meta.url)),
    env: process.env,
    stdio: "inherit",
  },
);
child.on("exit", (code) => (process.exitCode = code || 0));
process.on("SIGTERM", () => child.kill("SIGTERM"));
