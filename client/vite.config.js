import { defineConfig } from "vite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

function getApiTarget() {
  if (process.env.API_PROXY_TARGET) {
    return process.env.API_PROXY_TARGET;
  }

  const serverEnvPath = fileURLToPath(new URL("../server/.env", import.meta.url));
  let serverEnv = "";
  try {
    serverEnv = readFileSync(serverEnvPath, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  const portSetting = serverEnv.match(/^\s*PORT\s*=\s*["']?(\d+)["']?\s*$/m);
  const port = process.env.API_PORT || portSetting?.[1] || "8000";
  const numericPort = Number(port);
  if (!Number.isInteger(numericPort) || numericPort < 1 || numericPort > 65535) {
    throw new Error("API_PORT or server/.env PORT must be a valid port number");
  }

  return `http://localhost:${numericPort}`;
}

const apiTarget = getApiTarget();

export default defineConfig({
  server: {
    proxy: {
      "/api": apiTarget,
    },
  },
});
