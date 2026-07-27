import { spawn } from "node:child_process";

const assetPort = process.env.ASSET_MANAGER_PORT ?? "5174";
const remotionUrl = process.env.REMOTION_STUDIO_URL ?? "http://localhost:3000";
const npxCommand = process.platform === "win32" ? "npx.cmd" : "npx";
const children = new Set();
let shuttingDown = false;

const stopAll = (signal = "SIGTERM") => {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill(signal);
    }
  }
};

const start = ({ args, command, env, name }) => {
  const child = spawn(command, args, {
    env: { ...process.env, ...env },
    stdio: "inherit",
  });

  children.add(child);

  child.on("error", (error) => {
    console.error(`[${name}] 启动失败：${error.message}`);
    stopAll();
    process.exitCode = 1;
  });

  child.on("exit", (code, signal) => {
    children.delete(child);
    if (shuttingDown) {
      return;
    }

    console.error(
      `[${name}] 已退出${signal ? ` (${signal})` : code === null ? "" : ` (code ${code})`}`,
    );
    process.exitCode = code ?? 1;
    stopAll();
  });

  return child;
};

console.log("一体开发服务启动中...");
console.log(`中文导入面板：http://localhost:${assetPort}`);
console.log(`Remotion 预览：${remotionUrl}`);

start({
  name: "导入面板",
  command: process.execPath,
  args: ["scripts/asset-manager.mjs"],
  env: {
    ASSET_MANAGER_PORT: assetPort,
    REMOTION_STUDIO_URL: remotionUrl,
  },
});

start({
  name: "Remotion Studio",
  command: npxCommand,
  args: ["remotion", "studio"],
  env: {},
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    stopAll(signal);
  });
}
