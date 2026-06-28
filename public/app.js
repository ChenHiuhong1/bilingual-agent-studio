"use strict";

/* ========================================================================== */
/*  Element references                                                        */
/* ========================================================================== */
const els = {
  html: document.documentElement,
  apiStatus: document.querySelector("#apiStatus"),
  apiStatusText: document.querySelector("#apiStatusText"),
  themeBtn: document.querySelector("#themeBtn"),
  settingsBtn: document.querySelector("#settingsBtn"),

  modeTabs: Array.from(document.querySelectorAll(".mode-tab")),
  modeIndicator: document.querySelector(".mode-indicator"),
  modeSubtitle: document.querySelector("#modeSubtitle"),

  directionField: document.querySelector("#directionField"),
  styleField: document.querySelector("#styleField"),
  agentModeField: document.querySelector("#agentModeField"),
  refineStyleField: document.querySelector("#refineStyleField"),
  registerField: document.querySelector("#registerField"),
  structureToggle: document.querySelector("#structureToggle"),

  styleSelect: document.querySelector("#styleSelect"),
  agentModeSelect: document.querySelector("#agentModeSelect"),
  refineStyleSelect: document.querySelector("#refineStyleSelect"),
  registerSelect: document.querySelector("#registerSelect"),
  keepStructure: document.querySelector("#keepStructure"),
  structureLabel: document.querySelector("#structureLabel"),

  sourceTitle: document.querySelector("#sourceTitle"),
  targetTitle: document.querySelector("#targetTitle"),
  sourceStats: document.querySelector("#sourceStats"),
  targetStats: document.querySelector("#targetStats"),
  sourceText: document.querySelector("#sourceText"),
  targetText: document.querySelector("#targetText"),

  sampleBtn: document.querySelector("#sampleBtn"),
  pasteBtn: document.querySelector("#pasteBtn"),
  clearBtn: document.querySelector("#clearBtn"),
  copyBtn: document.querySelector("#copyBtn"),
  runBtn: document.querySelector("#runBtn"),
  runLabel: document.querySelector("#runBtn .run-label"),
  swapBtn: document.querySelector("#swapBtn"),
  messageLine: document.querySelector("#messageLine"),

  insightTabs: Array.from(document.querySelectorAll(".insight-tab")),
  insightViews: Array.from(document.querySelectorAll(".insight-view")),
  clauseTabLabel: document.querySelector("#clauseTabLabel"),
  clauseCount: document.querySelector("#clauseCount"),
  clauseList: document.querySelector("#clauseList"),
  glossaryTabLabel: document.querySelector("#glossaryTabLabel"),
  glossaryHint: document.querySelector("#glossaryHint"),
  glossaryText: document.querySelector("#glossaryText"),
  historyCount: document.querySelector("#historyCount"),
  historyList: document.querySelector("#historyList"),
  clearHistoryBtn: document.querySelector("#clearHistoryBtn"),
  modelLabel: document.querySelector("#modelLabel"),

  settingsOverlay: document.querySelector("#settingsOverlay"),
  settingsDrawer: document.querySelector("#settingsDrawer"),
  closeSettingsBtn: document.querySelector("#closeSettingsBtn"),
  providerConfigStatus: document.querySelector("#providerConfigStatus"),
  providerBaseUrl: document.querySelector("#providerBaseUrl"),
  providerModel: document.querySelector("#providerModel"),
  providerKey: document.querySelector("#providerKey"),
  saveProviderBtn: document.querySelector("#saveProviderBtn"),
  clearProviderBtn: document.querySelector("#clearProviderBtn"),
};

/* ========================================================================== */
/*  Static copy                                                               */
/* ========================================================================== */
const samples = {
  translate:
    "尽管越来越多的研究表明肿瘤微环境中的成纤维细胞、免疫细胞和上皮细胞之间存在复杂而动态的相互作用，但如何在空间尺度上区分这些相互作用是疾病进展的结果还是驱动因素，仍然是解释单细胞和空间转录组数据时最具挑战性的问题之一。",
  "agent-prompt":
    "帮我检查这个仓库里 Part4_Fibroblast 的所有上游数据来源，不要复用旧表格，必须从原始文件重新追踪，并把结论写成一份英文 methods-style report。",
  "refine-zh":
    "帮我写个东西，分析一下这份销售数据，看看哪些产品卖得好哪些不行，最好能给点建议，数据在 sales_2025.csv 里，别瞎编数字。",
};

const modeCopy = {
  translate: {
    subtitle: "在两种语言之间翻译长难句，保留逻辑层次、术语与语气。",
    sourceTitle: "源文本",
    targetTitle: "译文",
    run: "翻译长句",
    loading: "翻译中",
    empty: "译文会显示在这里",
    placeholder: "粘贴需要翻译的中文或英文长句…",
    working: "正在翻译…",
    failed: "翻译失败",
    clauseTab: "句法分解",
    clauseLabel: "Clause",
    glossaryTab: "术语表",
    glossaryHint: "一行一组，例如：tumor microenvironment = 肿瘤微环境",
    glossaryPlaceholder: "例如：tumor microenvironment = 肿瘤微环境",
  },
  "agent-prompt": {
    subtitle: "把口语化的中文需求改写成清晰、可执行的英文 Agent 指令。",
    sourceTitle: "中文需求",
    targetTitle: "英文 Agent 指令",
    run: "生成指令",
    loading: "生成中",
    empty: "英文 Agent 指令会显示在这里",
    placeholder: "粘贴你想对大模型 agent 说的中文需求…",
    working: "正在改写指令…",
    failed: "生成失败",
    clauseTab: "指令拆解",
    clauseLabel: "Step",
    glossaryTab: "约束与偏好",
    glossaryHint: "路径、术语、禁忌、输出格式，一行一条。",
    glossaryPlaceholder: "例如：不要复用旧表格\n输出英文 methods-style report\n保留所有文件路径",
  },
  "refine-zh": {
    subtitle: "把随手写的中文需求润色为更清晰、专业的中文 prompt，适配 GLM、Qwen、DeepSeek 等中文大模型。",
    sourceTitle: "粗略中文 prompt",
    targetTitle: "优化后的中文 prompt",
    run: "润色 prompt",
    loading: "润色中",
    empty: "优化后的中文 prompt 会显示在这里",
    placeholder: "粘贴你随手写的中文需求或 prompt…",
    working: "正在润色 prompt…",
    failed: "润色失败",
    clauseTab: "改写要点",
    clauseLabel: "要点",
    glossaryTab: "约束与偏好",
    glossaryHint: "路径、术语、硬性要求、输出格式，一行一条。",
    glossaryPlaceholder: "例如：数据在 sales_2025.csv\n不要编造数字\n输出中文分析报告",
  },
};

const fieldVisibility = {
  translate: { directionField: true, styleField: true, registerField: true, structureToggle: true, agentModeField: false, refineStyleField: false },
  "agent-prompt": { directionField: false, styleField: false, registerField: true, structureToggle: false, agentModeField: true, refineStyleField: false },
  "refine-zh": { directionField: false, styleField: false, registerField: true, structureToggle: false, agentModeField: false, refineStyleField: true },
};

const STORAGE = {
  provider: "bilingualStudio.providerConfig",
  history: "bilingualStudio.history",
  theme: "bilingualStudio.theme",
  mode: "bilingualStudio.mode",
};

let currentMode = "translate";
let latestOutput = "";
let latestClauseMap = [];
let latestBrief = {};
let apiConfigured = false;
let serviceReachable = false;
let statusChecked = false;
let serverProviderDefaults = {};

init();

/* ========================================================================== */
/*  Init                                                                      */
/* ========================================================================== */
function init() {
  applyTheme(loadTheme());
  currentMode = loadMode();
  bindEvents();
  loadProviderConfig();
  setMode(currentMode, { silent: true });
  setOutput("", "empty");
  renderClauses();
  renderHistory();
  refreshStatus();
  registerServiceWorker();
  requestAnimationFrame(positionModeIndicator);
}

function bindEvents() {
  els.sourceText.addEventListener("input", () => {
    updateStats();
    renderClauses();
  });

  els.modeTabs.forEach((tab) => {
    tab.addEventListener("click", () => setMode(tab.dataset.mode));
  });

  document.querySelectorAll("input[name='direction']").forEach((input) => {
    input.addEventListener("change", () => renderClauses());
  });

  els.insightTabs.forEach((tab) => {
    tab.addEventListener("click", () => setInsightView(tab.dataset.view));
  });

  els.runBtn.addEventListener("click", runTask);
  els.copyBtn.addEventListener("click", copyOutput);
  els.clearBtn.addEventListener("click", clearAll);
  els.pasteBtn.addEventListener("click", pasteText);
  els.swapBtn.addEventListener("click", swapOutput);
  els.sampleBtn.addEventListener("click", loadSample);
  els.clearHistoryBtn.addEventListener("click", clearHistory);

  els.themeBtn.addEventListener("click", toggleTheme);
  els.settingsBtn.addEventListener("click", openSettings);
  els.closeSettingsBtn.addEventListener("click", closeSettings);
  els.settingsOverlay.addEventListener("click", closeSettings);
  els.saveProviderBtn.addEventListener("click", saveProviderConfig);
  els.clearProviderBtn.addEventListener("click", clearProviderConfig);
  [els.providerBaseUrl, els.providerModel, els.providerKey].forEach((input) => {
    input.addEventListener("input", updateProviderStatus);
  });

  window.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      runTask();
    }
    if (event.key === "Escape" && !els.settingsDrawer.hidden) {
      closeSettings();
    }
  });

  window.addEventListener("resize", positionModeIndicator);
}

/* ========================================================================== */
/*  Theme                                                                     */
/* ========================================================================== */
function loadTheme() {
  const saved = safeGet(STORAGE.theme);
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}
function applyTheme(theme) {
  els.html.dataset.theme = theme;
}
function toggleTheme() {
  const next = els.html.dataset.theme === "light" ? "dark" : "light";
  applyTheme(next);
  safeSet(STORAGE.theme, next);
}

/* ========================================================================== */
/*  Mode + insight tabs                                                       */
/* ========================================================================== */
function setMode(mode, { silent = false } = {}) {
  if (!modeCopy[mode]) mode = "translate";
  currentMode = mode;
  els.html.dataset.task = mode;
  safeSet(STORAGE.mode, mode);

  els.modeTabs.forEach((tab) => {
    const active = tab.dataset.mode === mode;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", active ? "true" : "false");
  });
  positionModeIndicator();

  const copy = modeCopy[mode];
  els.modeSubtitle.textContent = copy.subtitle;
  els.sourceTitle.textContent = copy.sourceTitle;
  els.targetTitle.textContent = copy.targetTitle;
  els.runLabel.textContent = copy.run;
  els.sourceText.placeholder = copy.placeholder;
  els.clauseTabLabel.textContent = copy.clauseTab;
  els.glossaryTabLabel.textContent = copy.glossaryTab;
  els.glossaryHint.textContent = copy.glossaryHint;
  els.glossaryText.placeholder = copy.glossaryPlaceholder;

  const vis = fieldVisibility[mode];
  Object.entries(vis).forEach(([field, show]) => {
    els[field].classList.toggle("is-hidden", !show);
  });

  if (!silent) {
    latestOutput = "";
    latestClauseMap = [];
    latestBrief = {};
    setOutput("", "empty");
    setMessage("", "");
  }
  updateStats();
  renderClauses();
}

function positionModeIndicator() {
  const active = els.modeTabs.find((tab) => tab.classList.contains("is-active"));
  if (!active || !els.modeIndicator) return;
  els.modeIndicator.style.width = `${active.offsetWidth}px`;
  els.modeIndicator.style.transform = `translateX(${active.offsetLeft - 6}px)`;
}

function setInsightView(view) {
  els.insightTabs.forEach((tab) => {
    const active = tab.dataset.view === view;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", active ? "true" : "false");
  });
  els.insightViews.forEach((panel) => {
    panel.classList.toggle("is-active", panel.dataset.view === view);
  });
}

/* ========================================================================== */
/*  Status                                                                    */
/* ========================================================================== */
async function refreshStatus() {
  try {
    const response = await fetch("/api/status");
    const data = await response.json();
    statusChecked = true;
    serviceReachable = true;
    apiConfigured = Boolean(data.configured);
    serverProviderDefaults = {
      baseUrl: data.baseUrl || "",
      model: data.model || "",
      clientProviderConfigAllowed: Boolean(data.clientProviderConfigAllowed),
    };
    els.modelLabel.textContent = data.model ? `${data.model} · ${data.baseUrl || ""}` : "";
    syncProviderPlaceholders();
    updateProviderStatus();
  } catch {
    statusChecked = true;
    serviceReachable = false;
    apiConfigured = false;
    els.modelLabel.textContent = "";
    updateProviderStatus();
  }
}
function setStatus(state, text) {
  els.apiStatus.dataset.state = state;
  els.apiStatusText.textContent = text;
}
// Top-bar badge reflects both server config and any saved local key, so a
// user who pastes their own key immediately sees that it is in effect.
function refreshApiBadge() {
  if (!statusChecked) return; // keep the initial "检查配置" pill until first check
  const hasClientKey = Boolean(getProviderForm().apiKey);
  if (!serviceReachable) {
    setStatus("missing", "服务未连接");
  } else if (hasClientKey) {
    setStatus("ready", "本机密钥已启用");
  } else if (apiConfigured) {
    setStatus("ready", "API 已就绪");
  } else {
    setStatus("missing", "未配置 API");
  }
}

/* ========================================================================== */
/*  Run task                                                                  */
/* ========================================================================== */
async function runTask() {
  const copy = modeCopy[currentMode];
  const text = els.sourceText.value.trim();
  if (!text) {
    setMessage("请先输入文本。", "warn");
    els.sourceText.focus();
    return;
  }

  const haveKey = apiConfigured || Boolean(getProviderForm().apiKey);
  setLoading(true, copy.loading);
  setMessage(haveKey ? copy.working : "正在检查服务配置…", "");
  setOutput("", "empty");

  try {
    const response = await fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        task: currentMode,
        text,
        direction: getDirection(),
        style: els.styleSelect.value,
        agentMode: els.agentModeSelect.value,
        refineStyle: els.refineStyleSelect.value,
        register: els.registerSelect.value,
        keepStructure: els.keepStructure.checked,
        glossary: els.glossaryText.value,
        provider: getProviderPayload(),
      }),
    });

    let data = {};
    try {
      data = await response.json();
    } catch {
      throw new Error("服务返回了无法解析的响应。");
    }

    if (!response.ok) {
      throw new Error([data.error, data.detail, data.setup].filter(Boolean).join("\n"));
    }

    latestOutput = data.refinedPrompt || data.agentPrompt || data.translation || "";
    latestClauseMap = Array.isArray(data.clauseMap) ? data.clauseMap : [];
    latestBrief = data.brief && typeof data.brief === "object" ? data.brief : {};

    renderOutput(latestOutput, latestBrief);
    els.targetStats.textContent = `${countChars(latestOutput)} 字符`;
    renderClauses(latestClauseMap);
    saveHistory({
      task: currentMode,
      source: text,
      target: latestOutput,
      direction: data.direction || resolveDirection(text, getDirection()),
      date: new Date().toISOString(),
    });
    renderHistory();
    setMessage(`完成 · ${data.model || "model"} · 来源 ${data.provider === "client" ? "本机配置" : "服务端"}`, "ok");
  } catch (error) {
    latestOutput = "";
    latestClauseMap = [];
    latestBrief = {};
    setOutput(error.message || copy.failed, "error");
    els.targetStats.textContent = "请求失败";
    setMessage(copy.failed, "error");
    renderClauses();
  } finally {
    setLoading(false);
  }
}

/* ========================================================================== */
/*  Provider config                                                           */
/* ========================================================================== */
function loadProviderConfig() {
  try {
    const config = JSON.parse(safeGet(STORAGE.provider) || "{}");
    els.providerBaseUrl.value = config.baseUrl || "";
    els.providerModel.value = config.model || "";
    els.providerKey.value = config.apiKey || "";
  } catch {
    safeRemove(STORAGE.provider);
  }
  updateProviderStatus();
}
function saveProviderConfig() {
  const config = getProviderForm();
  if (!config.apiKey) {
    setMessage("请先填写 API key，或使用默认配置。", "warn");
    els.providerKey.focus();
    return;
  }
  safeSet(STORAGE.provider, JSON.stringify(config));
  updateProviderStatus();
  setMessage("API 配置已保存到本机浏览器。", "ok");
}
function clearProviderConfig() {
  safeRemove(STORAGE.provider);
  els.providerBaseUrl.value = "";
  els.providerModel.value = "";
  els.providerKey.value = "";
  updateProviderStatus();
  setMessage("已切回服务端默认配置。", "ok");
}
function getProviderPayload() {
  const config = getProviderForm();
  return config.apiKey ? config : {};
}
function getProviderForm() {
  return {
    baseUrl: els.providerBaseUrl.value.trim(),
    model: els.providerModel.value.trim(),
    apiKey: els.providerKey.value.trim(),
  };
}
function syncProviderPlaceholders() {
  if (serverProviderDefaults.baseUrl) els.providerBaseUrl.placeholder = serverProviderDefaults.baseUrl;
  if (serverProviderDefaults.model) els.providerModel.placeholder = serverProviderDefaults.model;
}
function updateProviderStatus() {
  const config = getProviderForm();
  if (config.apiKey) {
    const base = config.baseUrl || serverProviderDefaults.baseUrl || "server default";
    const model = config.model || serverProviderDefaults.model || "server default";
    els.providerConfigStatus.textContent = `使用本机配置 · ${model} · ${base}`;
  } else {
    els.providerConfigStatus.textContent = "默认使用服务端配置";
  }
  refreshApiBadge();
}

/* ========================================================================== */
/*  Settings drawer                                                           */
/* ========================================================================== */
function openSettings() {
  els.settingsOverlay.hidden = false;
  els.settingsDrawer.hidden = false;
  els.providerBaseUrl.focus();
}
function closeSettings() {
  els.settingsOverlay.hidden = true;
  els.settingsDrawer.hidden = true;
  els.settingsBtn.focus();
}

/* ========================================================================== */
/*  Output rendering                                                          */
/* ========================================================================== */
function renderOutput(value, brief) {
  els.targetText.className = "output-surface";
  els.targetText.textContent = "";
  if (!value) {
    setOutput("", "empty");
    return;
  }
  const body = document.createElement("div");
  body.textContent = value;
  els.targetText.append(body);

  if (currentMode !== "translate" && brief && Object.keys(brief).length) {
    const block = document.createElement("div");
    block.className = "brief-block";
    const heading = document.createElement("h3");
    heading.textContent = "Brief";
    block.append(heading);
    const lines = [];
    if (brief.goal) lines.push(`目标 / Goal：${brief.goal}`);
    if (Array.isArray(brief.constraints) && brief.constraints.length) {
      lines.push(`约束 / Constraints：${brief.constraints.join("；")}`);
    }
    if (brief.output) lines.push(`产出 / Output：${brief.output}`);
    const p = document.createElement("div");
    p.style.whiteSpace = "pre-wrap";
    p.textContent = lines.join("\n");
    block.append(p);
    els.targetText.append(block);
  }
}

function setOutput(value, state) {
  const copy = modeCopy[currentMode] || modeCopy.translate;
  els.targetText.textContent = value || copy.empty;
  els.targetText.className = `output-surface ${state || ""}`.trim();
  if (!value) els.targetStats.textContent = "等待输入";
}

function setMessage(value, state) {
  els.messageLine.textContent = value;
  els.messageLine.className = `message-line ${state || ""}`.trim();
}

function setLoading(isLoading, loadingText = "处理中") {
  const copy = modeCopy[currentMode] || modeCopy.translate;
  els.runBtn.disabled = isLoading;
  els.runLabel.innerHTML = isLoading ? `<span class="spinner"></span>${loadingText}` : copy.run;
}

/* ========================================================================== */
/*  Clause / step analysis                                                    */
/* ========================================================================== */
function renderClauses(modelMap = null) {
  const text = els.sourceText.value.trim();
  const copy = modeCopy[currentMode];
  const direction = currentMode === "translate" ? resolveDirection(text, getDirection()) : "zh-to-en";
  let localClauses;
  if (currentMode === "translate") {
    localClauses = splitLongSentence(text, direction);
  } else {
    localClauses = splitInstruction(text);
  }
  const clauses = modelMap && modelMap.length ? modelMap : localClauses.map((source) => ({ source }));

  els.clauseList.innerHTML = "";
  els.clauseCount.textContent = String(clauses.length);

  if (!clauses.length) {
    els.clauseList.innerHTML = `<p class="empty-hint">在左侧输入文本后，这里会显示结构分解。</p>`;
    return;
  }

  const fragment = document.createDocumentFragment();
  clauses.forEach((item, index) => {
    const element = document.createElement("div");
    element.className = "clause-item";

    const meta = document.createElement("span");
    meta.className = "clause-meta";
    meta.textContent = `${copy.clauseLabel} ${index + 1}`;
    element.append(meta);

    const source = document.createElement("p");
    source.className = "clause-source";
    source.textContent = item.source || "";
    element.append(source);

    if (item.target) {
      const target = document.createElement("p");
      target.className = "clause-target";
      target.textContent = item.target;
      element.append(target);
    }
    if (item.note) {
      const note = document.createElement("span");
      note.className = "clause-note";
      note.textContent = item.note;
      element.append(note);
    }
    fragment.append(element);
  });
  els.clauseList.append(fragment);
}

function splitLongSentence(text, direction) {
  if (!text) return [];
  const normalized = text.replace(/\s+/g, " ").trim();
  const isChinese = direction === "zh-to-en" || (direction === "auto" && hasMoreChinese(normalized));
  const primary = isChinese
    ? normalized.match(/[^。！？；;.!?\n]+[。！？；;.!?]?/g) || []
    : normalized.match(/[^.!?;\n]+[.!?;]?/g) || [];

  const clauses = [];
  primary.forEach((part) => {
    const trimmed = part.trim();
    if (!trimmed) return;
    const splitLimit = isChinese ? 60 : 95;
    if (trimmed.length < splitLimit) {
      clauses.push(trimmed);
      return;
    }
    const secondary = isChinese
      ? trimmed.split(/(?<=[，：])/)
      : trimmed.split(/,\s+(?=(?:although|because|which|that|whereas|while|and|but|or|including|therefore|thereby)\b)/i);
    mergeTinyClauses(secondary, isChinese ? "" : " ").forEach((clause) => clauses.push(clause));
  });
  return clauses.map((item) => item.trim()).filter(Boolean).slice(0, 40);
}

function splitInstruction(text) {
  if (!text) return [];
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[。！？；;])|\n+|(?<=，)(?=(?:并|并且|然后|同时|不要|必须|输出|最后|再|把|用|检查|帮我|分析|生成))/)
    .map((item) => String(item || "").trim())
    .filter(Boolean)
    .slice(0, 24);
}

function mergeTinyClauses(parts, separator) {
  const merged = [];
  let buffer = "";
  parts.forEach((part) => {
    const item = String(part || "").trim();
    if (!item) return;
    if (!buffer) {
      buffer = item;
    } else if (buffer.length < 38 || item.length < 18) {
      buffer = `${buffer}${separator}${item}`.trim();
    } else {
      merged.push(buffer);
      buffer = item;
    }
  });
  if (buffer) merged.push(buffer);
  return merged;
}

/* ========================================================================== */
/*  Stats                                                                     */
/* ========================================================================== */
function updateStats() {
  const text = els.sourceText.value;
  const chars = countChars(text);
  const words = countWords(text);
  els.sourceStats.textContent = hasMoreChinese(text) ? `${chars} 字符` : `${words} words · ${chars} chars`;
}
function countChars(value) {
  return String(value || "").replace(/\s/g, "").length;
}
function countWords(value) {
  const matches = String(value || "").trim().match(/[A-Za-z0-9]+(?:[-'][A-Za-z0-9]+)?/g);
  return matches ? matches.length : 0;
}
function hasMoreChinese(value) {
  const text = String(value || "");
  const zh = (text.match(/[㐀-鿿]/g) || []).length;
  const latin = (text.match(/[A-Za-z]/g) || []).length;
  return zh * 2 >= latin;
}

/* ========================================================================== */
/*  Direction helpers                                                         */
/* ========================================================================== */
function getDirection() {
  return document.querySelector("input[name='direction']:checked")?.value || "auto";
}
function resolveDirection(text, direction) {
  if (direction !== "auto") return direction;
  return hasMoreChinese(text) ? "zh-to-en" : "en-to-zh";
}

/* ========================================================================== */
/*  Clipboard + editor actions                                                */
/* ========================================================================== */
async function copyOutput() {
  if (!latestOutput) {
    setMessage("暂无输出可复制。", "warn");
    return;
  }
  try {
    await navigator.clipboard.writeText(latestOutput);
    setMessage("输出已复制到剪贴板。", "ok");
  } catch {
    setMessage("浏览器未开放剪贴板写入。", "warn");
  }
}
async function pasteText() {
  try {
    const text = await navigator.clipboard.readText();
    if (text) {
      els.sourceText.value = text;
      updateStats();
      renderClauses();
      setMessage("已粘贴。", "ok");
    }
  } catch {
    setMessage("浏览器未开放剪贴板读取。", "warn");
  }
}
function clearAll() {
  els.sourceText.value = "";
  latestOutput = "";
  latestClauseMap = [];
  latestBrief = {};
  setOutput("", "empty");
  setMessage("", "");
  updateStats();
  renderClauses();
  els.sourceText.focus();
}
function swapOutput() {
  if (!latestOutput) {
    setMessage("暂无输出可回填。", "warn");
    return;
  }
  els.sourceText.value = latestOutput;
  latestOutput = "";
  latestClauseMap = [];
  latestBrief = {};
  setOutput("", "empty");
  updateStats();
  renderClauses();
  setMessage("已回填到输入区。", "ok");
}
function loadSample() {
  els.sourceText.value = samples[currentMode] || "";
  latestOutput = "";
  latestClauseMap = [];
  latestBrief = {};
  setOutput("", "empty");
  updateStats();
  renderClauses();
  setMessage("已载入示例文本。", "ok");
}

/* ========================================================================== */
/*  History                                                                   */
/* ========================================================================== */
function saveHistory(item) {
  const history = getHistory();
  const next = [item, ...history.filter((entry) => entry.source !== item.source || entry.task !== item.task)].slice(0, 8);
  safeSet(STORAGE.history, JSON.stringify(next));
}
function getHistory() {
  try {
    return JSON.parse(safeGet(STORAGE.history) || "[]");
  } catch {
    return [];
  }
}
function renderHistory() {
  const history = getHistory();
  els.historyCount.textContent = String(history.length);
  els.historyList.innerHTML = "";
  if (!history.length) {
    els.historyList.innerHTML = `<p class="empty-hint">完成的翻译与润色会保存在这里。</p>`;
    return;
  }
  const tagText = { translate: "翻译", "agent-prompt": "Agent", "refine-zh": "润色" };
  const fragment = document.createDocumentFragment();
  history.forEach((entry) => {
    const item = document.createElement("button");
    item.className = "history-item";
    item.type = "button";

    const meta = document.createElement("span");
    meta.className = "history-meta";
    const tag = document.createElement("span");
    tag.className = "history-tag";
    tag.textContent = tagText[entry.task] || "翻译";
    meta.append(tag);
    const time = document.createElement("span");
    time.textContent = `${formatDate(entry.date)} · ${entry.direction || "auto"}`;
    meta.append(time);
    item.append(meta);

    const text = document.createElement("p");
    text.className = "history-text";
    text.textContent = entry.source.slice(0, 150);
    item.append(text);

    item.addEventListener("click", () => {
      setMode(entry.task || "translate", { silent: true });
      els.sourceText.value = entry.source;
      latestOutput = entry.target || "";
      latestBrief = {};
      latestClauseMap = [];
      if (latestOutput) {
        renderOutput(latestOutput, {});
        els.targetStats.textContent = `${countChars(latestOutput)} 字符`;
      } else {
        setOutput("", "empty");
      }
      updateStats();
      renderClauses();
      setMessage("已载入历史记录。", "ok");
    });
    fragment.append(item);
  });
  els.historyList.append(fragment);
}
function clearHistory() {
  safeRemove(STORAGE.history);
  renderHistory();
  setMessage("记录已清除。", "ok");
}
function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `${p(date.getMonth() + 1)}/${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}`;
}

/* ========================================================================== */
/*  Storage + misc helpers                                                    */
/* ========================================================================== */
function loadMode() {
  const saved = safeGet(STORAGE.mode);
  return modeCopy[saved] ? saved : "translate";
}
function safeGet(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function safeSet(key, value) {
  try { localStorage.setItem(key, value); } catch { /* storage disabled */ }
}
function safeRemove(key) {
  try { localStorage.removeItem(key); } catch { /* storage disabled */ }
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
