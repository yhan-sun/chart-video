import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = process.cwd();
const port = Number(process.env.ASSET_MANAGER_PORT ?? process.env.PORT ?? 5174);
const mediaDir = path.join(root, "public", "media");
const stateFile = path.join(mediaDir, "player-assets.json");
const generatedConfigFile = path.join(root, "src", "playerAssets.ts");
const maxUploadBytes = 800 * 1024 * 1024;

const assetKeys = [
  "title",
  "artist",
  "album",
  "coverSrc",
  "backgroundSrc",
  "backgroundVideoSrc",
  "audioSrc",
  "lyricsSrc",
  "lyrics",
  "durationInSeconds",
  "loopAudio",
  "accentColor",
  "secondaryColor",
];

const defaultState = {
  title: "灵动播放器",
  artist: "数据故事引擎",
  album: "中文歌词 / 音乐可视化模板",
  coverSrc: undefined,
  backgroundSrc: undefined,
  backgroundVideoSrc: undefined,
  audioSrc: undefined,
  lyricsSrc: undefined,
  lyrics: undefined,
  durationInSeconds: undefined,
  loopAudio: false,
  accentColor: "#d8ff7a",
  secondaryColor: "#86d7ff",
};

const slotConfig = {
  cover: {
    key: "coverSrc",
    label: "封面图",
    extensions: [".jpg", ".jpeg", ".png", ".webp", ".avif"],
  },
  background: {
    key: "backgroundSrc",
    label: "背景图",
    extensions: [".jpg", ".jpeg", ".png", ".webp", ".avif"],
    clears: ["backgroundVideoSrc"],
  },
  backgroundVideo: {
    key: "backgroundVideoSrc",
    label: "背景视频",
    extensions: [".mp4", ".webm", ".mov", ".m4v"],
    clears: ["backgroundSrc"],
  },
  audio: {
    key: "audioSrc",
    label: "音乐",
    extensions: [".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg"],
  },
  lyrics: {
    key: "lyricsSrc",
    label: "歌词",
    extensions: [".lrc", ".txt"],
  },
};

const ensureMediaDir = async () => {
  await mkdir(mediaDir, { recursive: true });
};

const normalizeOptionalString = (value) => {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
};

const normalizeState = (input = {}) => {
  const state = { ...defaultState };

  for (const key of assetKeys) {
    if (!(key in input)) {
      continue;
    }

    if (key === "durationInSeconds") {
      const numeric = Number(input[key]);
      state[key] = Number.isFinite(numeric) && numeric > 0 ? numeric : undefined;
    } else if (key === "loopAudio") {
      state[key] = Boolean(input[key]);
    } else {
      state[key] = normalizeOptionalString(input[key]);
    }
  }

  return state;
};

const readState = async () => {
  try {
    const content = await readFile(stateFile, "utf8");
    return normalizeState(JSON.parse(content));
  } catch {
    return normalizeState(defaultState);
  }
};

const toTsValue = (value) => {
  if (value === undefined) {
    return "undefined";
  }

  return JSON.stringify(value);
};

const writeState = async (state) => {
  await ensureMediaDir();
  const normalized = normalizeState(state);
  await writeFile(stateFile, `${JSON.stringify(normalized, null, 2)}\n`);

  const entries = assetKeys
    .map((key) => `  ${key}: ${toTsValue(normalized[key])},`)
    .join("\n");
  const source = [
    "// 此文件由中文素材导入面板自动生成，也可以手动微调。",
    "export const importedPlayerAssets = {",
    entries,
    "} as const;",
    "",
  ].join("\n");

  await writeFile(generatedConfigFile, source);
  return normalized;
};

const sendJson = (response, statusCode, body) => {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(JSON.stringify(body));
};

const sendHtml = (response, body) => {
  response.writeHead(200, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(body);
};

const readRawBody = async (request) => {
  const chunks = [];
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxUploadBytes) {
      throw new Error("文件太大，当前单个文件上限为 800MB。");
    }

    chunks.push(chunk);
  }

  return Buffer.concat(chunks);
};

const readJsonBody = async (request) => {
  const body = await readRawBody(request);
  if (body.length === 0) {
    return {};
  }

  return JSON.parse(body.toString("utf8"));
};

const decodeHeader = (value) => {
  if (!value) {
    return "";
  }

  const raw = Array.isArray(value) ? value[0] : value;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
};

const sanitizeFileName = (slot, originalName) => {
  const extension = path.extname(originalName).toLowerCase();
  const rawBase = path.basename(originalName, extension) || slot;
  const safeBase =
    rawBase
      .normalize("NFKC")
      .replace(/[^\w.-\u4E00-\u9FFF]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 84) || slot;

  return `${slot}-${Date.now()}-${safeBase}${extension}`;
};

const validateSlotFile = (slot, originalName) => {
  const config = slotConfig[slot];
  if (!config) {
    throw new Error("未知素材类型。");
  }

  const extension = path.extname(originalName).toLowerCase();
  if (!config.extensions.includes(extension)) {
    throw new Error(
      `${config.label} 不支持 ${extension || "无扩展名"} 文件。请使用：${config.extensions.join(" / ")}`,
    );
  }

  return config;
};

const handleUpload = async (request, response, url) => {
  const slot = url.searchParams.get("slot") ?? "";
  const originalName =
    decodeHeader(request.headers["x-file-name"]) ||
    `${slot}${slot === "lyrics" ? ".lrc" : ""}`;
  const config = validateSlotFile(slot, originalName);
  const body = await readRawBody(request);

  if (body.length === 0) {
    throw new Error("没有收到文件内容。");
  }

  await ensureMediaDir();
  const fileName = sanitizeFileName(slot, originalName);
  const destination = path.join(mediaDir, fileName);
  await writeFile(destination, body);

  const state = await readState();
  for (const key of config.clears ?? []) {
    state[key] = undefined;
  }

  state[config.key] = `media/${fileName}`;
  const nextState = await writeState(state);
  sendJson(response, 200, {
    ok: true,
    label: config.label,
    path: state[config.key],
    state: nextState,
  });
};

const openPath = (targetPath) => {
  const platform = process.platform;
  if (platform === "darwin") {
    return spawn("open", [targetPath], { detached: true, stdio: "ignore" });
  }

  if (platform === "win32") {
    return spawn("cmd", ["/c", "start", "", targetPath], {
      detached: true,
      stdio: "ignore",
    });
  }

  return spawn("xdg-open", [targetPath], { detached: true, stdio: "ignore" });
};

const handleOpenMediaFolder = async (response) => {
  await ensureMediaDir();
  const child = openPath(mediaDir);
  child.unref();
  sendJson(response, 200, { ok: true, mediaDir });
};

const handleConfigSave = async (request, response) => {
  const incoming = await readJsonBody(request);
  const state = await readState();
  const nextState = await writeState({ ...state, ...incoming });
  sendJson(response, 200, { ok: true, state: nextState });
};

const handleReset = async (response) => {
  const state = await writeState(defaultState);
  sendJson(response, 200, { ok: true, state });
};

const html = String.raw`<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>音乐播放器素材导入</title>
    <style>
      :root {
        color-scheme: dark;
        font-family: "SF Pro Display", "PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Microsoft YaHei", ui-sans-serif, system-ui, sans-serif;
        background: #0e1013;
        color: #f4efe4;
      }

      * {
        box-sizing: border-box;
      }

      body {
        margin: 0;
        min-height: 100vh;
        overflow-x: hidden;
        background:
          radial-gradient(circle at 12% 22%, rgba(134, 215, 255, 0.18), transparent 32%),
          radial-gradient(circle at 82% 26%, rgba(216, 255, 122, 0.15), transparent 34%),
          linear-gradient(135deg, #101215 0%, #171a18 48%, #0b1215 100%);
      }

      button,
      input,
      textarea {
        font: inherit;
      }

      .page {
        margin: 0 auto;
        max-width: 1180px;
        padding: 42px 28px 64px;
      }

      .top {
        align-items: flex-end;
        display: flex;
        gap: 24px;
        justify-content: space-between;
        margin-bottom: 28px;
      }

      h1 {
        font-size: 46px;
        letter-spacing: 0;
        line-height: 1.05;
        margin: 0 0 12px;
      }

      .lead {
        color: rgba(244, 239, 228, 0.66);
        font-size: 18px;
        line-height: 1.65;
        margin: 0;
        max-width: 780px;
      }

      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        justify-content: flex-end;
      }

      .button {
        align-items: center;
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 10px;
        color: #f4efe4;
        cursor: pointer;
        display: inline-flex;
        font-weight: 700;
        min-height: 44px;
        padding: 0 16px;
        text-decoration: none;
      }

      .button.primary {
        background: #d8ff7a;
        border-color: transparent;
        color: #11130f;
      }

      .button:hover {
        border-color: rgba(244, 239, 228, 0.38);
      }

      .drop-master {
        align-items: center;
        border: 1px dashed rgba(244, 239, 228, 0.34);
        border-radius: 18px;
        display: flex;
        gap: 18px;
        justify-content: space-between;
        margin: 28px 0;
        padding: 22px 24px;
        transition: 160ms ease;
      }

      .drop-master.active,
      .drop-zone.active {
        background: rgba(216, 255, 122, 0.08);
        border-color: rgba(216, 255, 122, 0.8);
      }

      .drop-master strong {
        display: block;
        font-size: 21px;
        margin-bottom: 6px;
      }

      .drop-master span,
      .muted {
        color: rgba(244, 239, 228, 0.58);
      }

      .grid {
        display: grid;
        gap: 16px;
        grid-template-columns: repeat(5, minmax(0, 1fr));
      }

      .drop-zone {
        background: linear-gradient(145deg, rgba(255,255,255,0.075), rgba(255,255,255,0.028));
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 18px;
        min-height: 190px;
        padding: 18px;
        transition: 160ms ease;
      }

      .drop-zone h2 {
        font-size: 19px;
        margin: 0 0 10px;
      }

      .drop-zone p {
        color: rgba(244, 239, 228, 0.58);
        font-size: 14px;
        line-height: 1.55;
        margin: 0 0 14px;
        min-height: 44px;
      }

      .path {
        border-top: 1px solid rgba(255,255,255,0.09);
        color: rgba(244, 239, 228, 0.7);
        font-size: 13px;
        margin-top: 14px;
        overflow-wrap: anywhere;
        padding-top: 12px;
      }

      .form {
        background: linear-gradient(145deg, rgba(255,255,255,0.075), rgba(255,255,255,0.028));
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 18px;
        margin-top: 18px;
        padding: 24px;
      }

      .form-grid {
        display: grid;
        gap: 16px;
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }

      label {
        color: rgba(244, 239, 228, 0.64);
        display: grid;
        font-size: 14px;
        font-weight: 700;
        gap: 8px;
      }

      input,
      textarea {
        background: rgba(0, 0, 0, 0.24);
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 10px;
        color: #f4efe4;
        min-height: 42px;
        padding: 10px 12px;
      }

      textarea {
        min-height: 120px;
        resize: vertical;
      }

      .wide {
        grid-column: 1 / -1;
      }

      .status {
        border-radius: 12px;
        color: rgba(244, 239, 228, 0.86);
        margin-top: 18px;
        min-height: 28px;
      }

      .steps {
        color: rgba(244, 239, 228, 0.7);
        line-height: 1.75;
        margin-top: 24px;
      }

      code {
        background: rgba(0,0,0,0.26);
        border-radius: 6px;
        color: #d8ff7a;
        padding: 2px 6px;
      }

      @media (max-width: 980px) {
        .top {
          align-items: flex-start;
          flex-direction: column;
        }

        .grid,
        .form-grid {
          grid-template-columns: 1fr;
        }

        .actions {
          justify-content: flex-start;
        }
      }
    </style>
  </head>
  <body>
    <main class="page">
      <header class="top">
        <div>
          <h1>音乐播放器素材导入</h1>
          <p class="lead">
            不用点 Remotion Studio 的英文菜单。直接在这里选择文件、拖入文件，或选择整个素材文件夹；系统会复制到 <code>public/media</code> 并自动更新播放器配置。
          </p>
        </div>
        <div class="actions">
          <button class="button" id="open-folder">打开素材文件夹</button>
          <button class="button" id="choose-folder">选择整个文件夹</button>
          <a class="button primary" href="http://localhost:3000" target="_blank" rel="noreferrer">打开预览</a>
        </div>
      </header>

      <section class="drop-master" id="drop-master">
        <div>
          <strong>把封面、背景、背景视频、mp3、歌词拖到这里</strong>
          <span>也可以拖到下面对应的卡片。文件夹导入会自动识别常见文件名，例如 cover、background、song、lyrics。</span>
        </div>
        <span class="muted">支持图片 / mp4 / mp3 / lrc / txt</span>
      </section>

      <section class="grid">
        <article class="drop-zone" data-slot="cover">
          <h2>封面图</h2>
          <p>jpg / png / webp / avif。会显示在播放器左侧。</p>
          <button class="button" data-pick="cover">选择封面</button>
          <div class="path" data-path="coverSrc">未导入</div>
        </article>
        <article class="drop-zone" data-slot="background">
          <h2>背景图</h2>
          <p>jpg / png / webp / avif。和背景视频二选一。</p>
          <button class="button" data-pick="background">选择背景图</button>
          <div class="path" data-path="backgroundSrc">未导入</div>
        </article>
        <article class="drop-zone" data-slot="backgroundVideo">
          <h2>背景视频</h2>
          <p>mp4 / webm / mov。会静音循环作为动态背景。</p>
          <button class="button" data-pick="backgroundVideo">选择背景视频</button>
          <div class="path" data-path="backgroundVideoSrc">未导入</div>
        </article>
        <article class="drop-zone" data-slot="audio">
          <h2>音乐</h2>
          <p>mp3 / wav / m4a。波形和渲染时长会跟随音乐。</p>
          <button class="button" data-pick="audio">选择音乐</button>
          <div class="path" data-path="audioSrc">未导入</div>
        </article>
        <article class="drop-zone" data-slot="lyrics">
          <h2>歌词</h2>
          <p>lrc / txt。推荐使用 LRC 时间戳。</p>
          <button class="button" data-pick="lyrics">选择歌词</button>
          <div class="path" data-path="lyricsSrc">未导入</div>
        </article>
      </section>

      <section class="form">
        <div class="form-grid">
          <label>标题
            <input id="title" />
          </label>
          <label>歌手 / 创作者
            <input id="artist" />
          </label>
          <label>专辑 / 系列
            <input id="album" />
          </label>
          <label>主色
            <input id="accentColor" type="color" />
          </label>
          <label>副色
            <input id="secondaryColor" type="color" />
          </label>
          <label>视频时长（秒，可留空）
            <input id="durationInSeconds" type="number" min="1" step="1" />
          </label>
          <label class="wide">直接填写歌词（没有歌词文件时使用）
            <textarea id="lyrics"></textarea>
          </label>
        </div>
        <div class="actions" style="justify-content: flex-start; margin-top: 18px;">
          <button class="button primary" id="save-config">保存文字和颜色</button>
          <button class="button" id="reset-config">重置导入配置</button>
        </div>
        <div class="status" id="status">准备导入。</div>
      </section>

      <section class="steps">
        <strong>渲染：</strong>导入后回到终端运行 <code>npm run render:player</code>。<br />
        <strong>英文菜单说明：</strong>顶部 <code>File / View / Composition</code> 是 Remotion Studio 官方菜单，项目代码不能改它；请用这个中文导入页面完成素材操作。
      </section>
    </main>

    <input hidden id="file-cover" type="file" accept=".jpg,.jpeg,.png,.webp,.avif" />
    <input hidden id="file-background" type="file" accept=".jpg,.jpeg,.png,.webp,.avif" />
    <input hidden id="file-backgroundVideo" type="file" accept=".mp4,.webm,.mov,.m4v" />
    <input hidden id="file-audio" type="file" accept=".mp3,.wav,.m4a,.aac,.flac,.ogg" />
    <input hidden id="file-lyrics" type="file" accept=".lrc,.txt" />
    <input hidden id="folder-input" type="file" webkitdirectory multiple />

    <script>
      const statusEl = document.getElementById("status");
      const slotToKey = {
        cover: "coverSrc",
        background: "backgroundSrc",
        backgroundVideo: "backgroundVideoSrc",
        audio: "audioSrc",
        lyrics: "lyricsSrc",
      };
      const accepts = {
        cover: /\.(jpe?g|png|webp|avif)$/i,
        background: /\.(jpe?g|png|webp|avif)$/i,
        backgroundVideo: /\.(mp4|webm|mov|m4v)$/i,
        audio: /\.(mp3|wav|m4a|aac|flac|ogg)$/i,
        lyrics: /\.(lrc|txt)$/i,
      };

      const setStatus = (message) => {
        statusEl.textContent = message;
      };

      const requestJson = async (url, options = {}) => {
        const response = await fetch(url, options);
        const data = await response.json();
        if (!response.ok || data.ok === false) {
          throw new Error(data.error || "请求失败");
        }

        return data;
      };

      const renderState = (state) => {
        for (const [slot, key] of Object.entries(slotToKey)) {
          const el = document.querySelector("[data-path='" + key + "']");
          el.textContent = state[key] || "未导入";
        }

        for (const key of ["title", "artist", "album", "accentColor", "secondaryColor", "durationInSeconds", "lyrics"]) {
          const el = document.getElementById(key);
          if (!el) continue;
          el.value = state[key] ?? "";
        }
      };

      const loadState = async () => {
        const data = await requestJson("/api/state");
        renderState(data.state);
      };

      const uploadFile = async (slot, file) => {
        if (!accepts[slot].test(file.name)) {
          throw new Error("文件类型不匹配：" + file.name);
        }

        setStatus("正在导入：" + file.name);
        const data = await requestJson("/api/upload?slot=" + encodeURIComponent(slot), {
          method: "POST",
          headers: {
            "content-type": "application/octet-stream",
            "x-file-name": encodeURIComponent(file.name),
          },
          body: file,
        });
        renderState(data.state);
        setStatus("已导入：" + data.path);
      };

      const fileScore = (file) => {
        const name = file.name.toLowerCase();
        if (/cover|poster|album|封面/.test(name)) return 4;
        if (/background|bg|背景/.test(name)) return 3;
        if (/lyrics|lyric|lrc|歌词/.test(name)) return 2;
        if (/song|music|audio|音乐|歌曲/.test(name)) return 1;
        return 0;
      };

      const findFile = (files, slot, used) => {
        return files
          .filter((file) => accepts[slot].test(file.name) && !used.has(file))
          .sort((a, b) => fileScore(b) - fileScore(a))[0];
      };

      const autoImportFiles = async (fileList) => {
        const files = Array.from(fileList);
        const used = new Set();
        const plan = [];

        for (const slot of ["cover", "background", "backgroundVideo", "audio", "lyrics"]) {
          const file = findFile(files, slot, used);
          if (file) {
            used.add(file);
            plan.push([slot, file]);
          }
        }

        if (plan.length === 0) {
          setStatus("没有找到可导入的素材。");
          return;
        }

        for (const [slot, file] of plan) {
          await uploadFile(slot, file);
        }

        setStatus("已完成自动导入 " + plan.length + " 个素材。");
      };

      for (const button of document.querySelectorAll("[data-pick]")) {
        button.addEventListener("click", () => {
          document.getElementById("file-" + button.dataset.pick).click();
        });
      }

      for (const [slot] of Object.entries(slotToKey)) {
        const input = document.getElementById("file-" + slot);
        input.addEventListener("change", async () => {
          const file = input.files?.[0];
          if (!file) return;
          try {
            await uploadFile(slot, file);
          } catch (error) {
            setStatus(error.message);
          } finally {
            input.value = "";
          }
        });
      }

      for (const zone of document.querySelectorAll(".drop-zone")) {
        const slot = zone.dataset.slot;
        zone.addEventListener("dragover", (event) => {
          event.preventDefault();
          zone.classList.add("active");
        });
        zone.addEventListener("dragleave", () => zone.classList.remove("active"));
        zone.addEventListener("drop", async (event) => {
          event.preventDefault();
          zone.classList.remove("active");
          const file = event.dataTransfer.files?.[0];
          if (!file) return;
          try {
            await uploadFile(slot, file);
          } catch (error) {
            setStatus(error.message);
          }
        });
      }

      const master = document.getElementById("drop-master");
      master.addEventListener("dragover", (event) => {
        event.preventDefault();
        master.classList.add("active");
      });
      master.addEventListener("dragleave", () => master.classList.remove("active"));
      master.addEventListener("drop", async (event) => {
        event.preventDefault();
        master.classList.remove("active");
        try {
          await autoImportFiles(event.dataTransfer.files);
        } catch (error) {
          setStatus(error.message);
        }
      });

      document.getElementById("choose-folder").addEventListener("click", () => {
        document.getElementById("folder-input").click();
      });

      document.getElementById("folder-input").addEventListener("change", async (event) => {
        try {
          await autoImportFiles(event.target.files);
        } catch (error) {
          setStatus(error.message);
        } finally {
          event.target.value = "";
        }
      });

      document.getElementById("open-folder").addEventListener("click", async () => {
        try {
          await requestJson("/api/open-media-folder", { method: "POST" });
          setStatus("已打开素材文件夹。");
        } catch (error) {
          setStatus(error.message);
        }
      });

      document.getElementById("save-config").addEventListener("click", async () => {
        const payload = {
          title: document.getElementById("title").value,
          artist: document.getElementById("artist").value,
          album: document.getElementById("album").value,
          accentColor: document.getElementById("accentColor").value,
          secondaryColor: document.getElementById("secondaryColor").value,
          durationInSeconds: document.getElementById("durationInSeconds").value,
          lyrics: document.getElementById("lyrics").value,
        };

        try {
          const data = await requestJson("/api/config", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(payload),
          });
          renderState(data.state);
          setStatus("文字和颜色已保存。");
        } catch (error) {
          setStatus(error.message);
        }
      });

      document.getElementById("reset-config").addEventListener("click", async () => {
        if (!confirm("确定重置导入配置吗？已复制到 public/media 的文件不会删除。")) {
          return;
        }

        try {
          const data = await requestJson("/api/reset", { method: "POST" });
          renderState(data.state);
          setStatus("配置已重置。");
        } catch (error) {
          setStatus(error.message);
        }
      });

      loadState().catch((error) => setStatus(error.message));
    </script>
  </body>
</html>`;

const route = async (request, response) => {
  const url = new URL(request.url ?? "/", `http://${request.headers.host}`);

  try {
    if (request.method === "GET" && url.pathname === "/") {
      sendHtml(response, html);
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/state") {
      sendJson(response, 200, { ok: true, state: await readState() });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/upload") {
      await handleUpload(request, response, url);
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/config") {
      await handleConfigSave(request, response);
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/reset") {
      await handleReset(response);
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/open-media-folder") {
      await handleOpenMediaFolder(response);
      return;
    }

    sendJson(response, 404, { ok: false, error: "没有这个页面。" });
  } catch (error) {
    sendJson(response, 500, {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};

await ensureMediaDir();
await writeState(await readState());

const server = createServer((request, response) => {
  route(request, response);
});

server.listen(port, "127.0.0.1", () => {
  const scriptName = path.basename(fileURLToPath(import.meta.url));
  console.log(`中文素材导入面板已启动：http://localhost:${port}`);
  console.log(`素材文件夹：${mediaDir}`);
  console.log(`停止服务：在运行 ${scriptName} 的终端按 Ctrl+C`);
});
