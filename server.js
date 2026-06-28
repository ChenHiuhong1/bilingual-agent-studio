"use strict";
// Bilingual Agent Studio server — security-hardened, dependency-free.

const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const dns = require("node:dns/promises");
const net = require("node:net");
const crypto = require("node:crypto");
const { URL } = require("node:url");

/* -------------------------------------------------------------------------- */
/*  Configuration                                                             */
/* -------------------------------------------------------------------------- */

const rootDir = __dirname;
const publicDir = path.join(rootDir, "public");
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || "0.0.0.0";

const apiKey = process.env.TRANSLATOR_API_KEY || process.env.OPENAI_API_KEY || "";
const baseUrl = trimTrailingSlash(
  process.env.TRANSLATOR_BASE_URL || process.env.OPENAI_BASE_URL || "https://api.openai.com/v1"
);
const model = process.env.TRANSLATOR_MODEL || process.env.OPENAI_MODEL || "gpt-4.1-mini";
const allowClientProviderConfig = process.env.ALLOW_CLIENT_PROVIDER_CONFIG !== "false";
const translateRateLimitPerMinute = Number(process.env.TRANSLATE_RATE_LIMIT_PER_MINUTE || 20);

// Security-related configuration.
const isProduction = process.env.NODE_ENV === "production";
// Trust the X-Forwarded-For header only when explicitly behind a known proxy
// (e.g. Render, Fly, a load balancer). Defaults on in production where a TLS
// terminating proxy is expected, off locally to prevent IP spoofing.
const trustProxy = process.env.TRUST_PROXY
  ? process.env.TRUST_PROXY !== "false"
  : isProduction;
// Force HTTPS-only upstream provider URLs. Allows http only when explicitly
// disabled (handy for a self-hosted gateway on localhost during development).
const requireHttpsUpstream = process.env.ALLOW_INSECURE_UPSTREAM !== "true";
// Allow loopback/private upstreams (off by default — this is the SSRF guard).
const allowPrivateUpstream = process.env.ALLOW_PRIVATE_UPSTREAM === "true";
// Optional comma-separated allowlist of provider hostnames. When set, only
// these hosts (and the server default) may be used as upstream providers.
const providerHostAllowlist = parseHostAllowlist(process.env.ALLOWED_PROVIDER_HOSTS);
// Optional comma-separated allowlist of browser Origins permitted to POST.
// Empty means "same-origin only" is enforced by Host comparison.
const allowedOrigins = parseList(process.env.ALLOWED_ORIGINS);
const upstreamTimeoutMs = Number(process.env.UPSTREAM_TIMEOUT_MS || 60_000);
const maxRequestBytes = Number(process.env.MAX_REQUEST_BYTES || 200_000);
const maxTextChars = Number(process.env.MAX_TEXT_CHARS || 25_000);

const rateLimitBuckets = new Map();

const mimeTypes = new Map([
  [".html", "text/html; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".webmanifest", "application/manifest+json; charset=utf-8"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".svg", "image/svg+xml; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".woff2", "font/woff2"],
]);

/* -------------------------------------------------------------------------- */
/*  Server                                                                    */
/* -------------------------------------------------------------------------- */

const server = http.createServer(async (req, res) => {
  try {
    // Reject absurdly long URLs outright.
    if (typeof req.url === "string" && req.url.length > 2048) {
      return sendText(req, res, 414, "URI too long");
    }

    const requestUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);

    if (req.method === "GET" && requestUrl.pathname === "/healthz") {
      return sendJson(req, res, 200, {
        ok: true,
        configured: Boolean(apiKey),
        model,
        clientProviderConfigAllowed: allowClientProviderConfig,
      });
    }

    if (req.method === "GET" && requestUrl.pathname === "/api/status") {
      return sendJson(req, res, 200, {
        configured: Boolean(apiKey),
        baseUrl: maskBaseUrl(baseUrl),
        model,
        clientProviderConfigAllowed: allowClientProviderConfig,
      });
    }

    if (requestUrl.pathname === "/api/translate") {
      if (req.method !== "POST") {
        res.setHeader("Allow", "POST");
        return sendJson(req, res, 405, { error: "Method not allowed" });
      }
      if (!checkSameOrigin(req, res)) {
        return;
      }
      if (!checkRateLimit(req, res)) {
        return;
      }
      return await handleTranslate(req, res);
    }

    if (req.method === "GET" || req.method === "HEAD") {
      return await serveStatic(req, res, requestUrl.pathname);
    }

    res.setHeader("Allow", "GET, HEAD, POST");
    sendJson(req, res, 405, { error: "Method not allowed" });
  } catch (error) {
    logError("request", error);
    if (!res.headersSent) {
      sendJson(req, res, 500, { error: "Internal server error" });
    } else {
      res.end();
    }
  }
});

// Reasonable timeouts to resist slowloris-style resource exhaustion.
server.requestTimeout = 30_000;
server.headersTimeout = 20_000;
server.keepAliveTimeout = 65_000;
server.maxHeadersCount = 100;

server.listen(port, host, () => {
  console.log(`Bilingual Agent Studio is running at http://localhost:${port}`);
  console.log(
    apiKey
      ? `Translation API ready: ${maskBaseUrl(baseUrl)} / ${model}`
      : "Translation API key is not configured (users can bring their own key)."
  );
  console.log(
    `Security: trustProxy=${trustProxy} requireHttpsUpstream=${requireHttpsUpstream} ` +
      `allowPrivateUpstream=${allowPrivateUpstream} providerAllowlist=${providerHostAllowlist.length || "off"}`
  );
});

// Periodically prune stale rate-limit buckets so the map cannot grow forever.
const rateLimitSweep = setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of rateLimitBuckets) {
    if (now > bucket.resetAt) {
      rateLimitBuckets.delete(key);
    }
  }
}, 5 * 60_000);
rateLimitSweep.unref?.();

/* -------------------------------------------------------------------------- */
/*  Request guards                                                            */
/* -------------------------------------------------------------------------- */

// Lightweight CSRF/cross-origin defence for the JSON API. The API never relies
// on cookies, but rejecting cross-site POSTs keeps it from being abused as an
// open relay from arbitrary web pages.
function checkSameOrigin(req, res) {
  const origin = req.headers.origin;
  const host = req.headers.host;

  if (!origin) {
    // Same-origin fetches and non-browser clients may omit Origin entirely.
    return true;
  }

  let originHost;
  try {
    originHost = new URL(origin).host;
  } catch {
    sendJson(req, res, 403, { error: "Invalid Origin header." });
    return false;
  }

  if (originHost === host) {
    return true;
  }
  if (allowedOrigins.length && allowedOrigins.includes(origin)) {
    return true;
  }

  sendJson(req, res, 403, { error: "Cross-origin requests are not allowed." });
  return false;
}

function checkRateLimit(req, res) {
  if (!Number.isFinite(translateRateLimitPerMinute) || translateRateLimitPerMinute <= 0) {
    return true;
  }

  const now = Date.now();
  const minute = 60_000;
  const ip = getClientIp(req);
  const bucket = rateLimitBuckets.get(ip) || { count: 0, resetAt: now + minute };

  if (now > bucket.resetAt) {
    bucket.count = 0;
    bucket.resetAt = now + minute;
  }

  bucket.count += 1;
  rateLimitBuckets.set(ip, bucket);

  const remaining = Math.max(0, translateRateLimitPerMinute - bucket.count);
  res.setHeader("X-RateLimit-Limit", String(translateRateLimitPerMinute));
  res.setHeader("X-RateLimit-Remaining", String(remaining));

  if (bucket.count > translateRateLimitPerMinute) {
    const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
    res.setHeader("Retry-After", String(retryAfter));
    sendJson(req, res, 429, {
      error: "Too many requests.",
      detail: `Please wait ${retryAfter} seconds before trying again.`,
    });
    return false;
  }

  return true;
}

function getClientIp(req) {
  if (trustProxy) {
    const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    if (forwarded) {
      return forwarded;
    }
  }
  return req.socket.remoteAddress || "unknown";
}

/* -------------------------------------------------------------------------- */
/*  Translate / refine handler                                               */
/* -------------------------------------------------------------------------- */

async function handleTranslate(req, res) {
  // Require a JSON content type to block trivial cross-site form submissions.
  const contentType = String(req.headers["content-type"] || "");
  if (!contentType.includes("application/json")) {
    return sendJson(req, res, 415, { error: "Content-Type must be application/json." });
  }

  let payload;
  try {
    payload = await readJsonBody(req, maxRequestBytes);
  } catch (error) {
    const tooLarge = error && error.code === "PAYLOAD_TOO_LARGE";
    return sendJson(req, res, tooLarge ? 413 : 400, {
      error: tooLarge ? "Request body too large." : "Invalid JSON request body.",
    });
  }

  let clientProvider;
  try {
    clientProvider = normalizeClientProvider(payload.provider || {});
  } catch (error) {
    return sendJson(req, res, 400, { error: error.message || "Invalid provider configuration." });
  }

  const effectiveApiKey = clientProvider.apiKey || apiKey;
  const effectiveBaseUrl = clientProvider.baseUrl || baseUrl;
  const effectiveModel = clientProvider.model || model;
  const usingClientProvider = Boolean(clientProvider.apiKey);

  if (!effectiveApiKey) {
    return sendJson(req, res, 400, {
      error: "Translation API key is not configured.",
      setup:
        "Set TRANSLATOR_API_KEY on the server, or enter your own Base URL, model, and API key in the app settings.",
    });
  }

  const text = String(payload.text || "").trim();
  if (!text) {
    return sendJson(req, res, 400, { error: "No text provided." });
  }
  if (text.length > maxTextChars) {
    return sendJson(req, res, 413, {
      error: `Text is too long. Please keep one request under ${maxTextChars.toLocaleString("en-US")} characters.`,
    });
  }

  const task = normalizeTask(payload.task);
  const direction = sanitizeEnum(payload.direction, ["auto", "zh-to-en", "en-to-zh"], "auto");
  const style = sanitizeEnum(
    payload.style,
    ["faithful", "polished", "literal", "concise"],
    "faithful"
  );
  const register = sanitizeEnum(
    payload.register,
    ["academic", "business", "plain", "journal"],
    "academic"
  );
  const agentMode = sanitizeEnum(payload.agentMode, ["simplify", "polish", "structured"], "simplify");
  const refineStyle = sanitizeEnum(
    payload.refineStyle,
    ["structured", "concise", "expert"],
    "structured"
  );
  const glossary = String(payload.glossary || "").slice(0, 8_000).trim();
  const keepStructure = Boolean(payload.keepStructure);

  // SSRF guard: validate the upstream destination before we ever connect.
  // Only client-supplied URLs need re-checking; the server default is trusted.
  if (usingClientProvider) {
    try {
      await assertSafeUpstreamUrl(effectiveBaseUrl);
    } catch (error) {
      return sendJson(req, res, 400, {
        error: "Provider base URL is not allowed.",
        detail: error.message,
      });
    }
  }

  const promptRequest = buildPromptRequest({
    task,
    direction,
    style,
    register,
    agentMode,
    refineStyle,
    keepStructure,
    glossary,
    text,
  });

  const upstreamBody = {
    model: effectiveModel,
    temperature: 0.2,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: promptRequest.system },
      { role: "user", content: JSON.stringify(promptRequest.user, null, 2) },
    ],
  };

  let upstream;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), upstreamTimeoutMs);
  try {
    upstream = await fetch(`${effectiveBaseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${effectiveApiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(upstreamBody),
      signal: controller.signal,
      redirect: "error", // never follow a redirect to a different (possibly internal) host
    });
  } catch (error) {
    clearTimeout(timeout);
    const aborted = error && (error.name === "AbortError" || error.code === "ABORT_ERR");
    logError("upstream", error);
    return sendJson(req, res, aborted ? 504 : 502, {
      error: aborted
        ? "The translation provider timed out."
        : "Could not reach the translation provider.",
    });
  }
  clearTimeout(timeout);

  const upstreamText = await upstream.text();
  if (!upstream.ok) {
    return sendJson(req, res, upstream.status === 401 || upstream.status === 403 ? 502 : upstream.status, {
      error: "Translation provider returned an error.",
      detail: extractProviderError(upstreamText),
    });
  }

  let upstreamJson;
  try {
    upstreamJson = JSON.parse(upstreamText);
  } catch {
    return sendJson(req, res, 502, { error: "Translation provider returned an unreadable response." });
  }

  const content = upstreamJson?.choices?.[0]?.message?.content || "";
  const parsed = parseModelJson(content);
  const primary = parsed.translation || parsed.agentPrompt || parsed.refinedPrompt || content;

  sendJson(req, res, 200, {
    task,
    translation: primary,
    agentPrompt: parsed.agentPrompt || (task === "agent-prompt" ? primary : ""),
    refinedPrompt: parsed.refinedPrompt || (task === "refine-zh" ? primary : ""),
    brief: parsed.brief && typeof parsed.brief === "object" ? parsed.brief : {},
    direction: parsed.direction || direction,
    clauseMap: Array.isArray(parsed.clauseMap) ? parsed.clauseMap.slice(0, 60) : [],
    notes: Array.isArray(parsed.notes) ? parsed.notes.slice(0, 20) : [],
    model: typeof upstreamJson.model === "string" ? upstreamJson.model : effectiveModel,
    provider: usingClientProvider ? "client" : "server",
  });
}

function normalizeTask(value) {
  const task = String(value || "translate");
  if (task === "agent-prompt" || task === "refine-zh") {
    return task;
  }
  return "translate";
}

function sanitizeEnum(value, allowed, fallback) {
  const str = String(value || "");
  return allowed.includes(str) ? str : fallback;
}

/* -------------------------------------------------------------------------- */
/*  Provider validation + SSRF protection                                    */
/* -------------------------------------------------------------------------- */

function normalizeClientProvider(provider) {
  if (!allowClientProviderConfig || !provider || typeof provider !== "object") {
    return {};
  }

  const next = {
    apiKey: String(provider.apiKey || "").trim(),
    baseUrl: trimTrailingSlash(String(provider.baseUrl || "").trim()),
    model: String(provider.model || "").trim(),
  };

  if (!next.apiKey) {
    return {};
  }

  if (!next.baseUrl) {
    next.baseUrl = baseUrl;
  }
  if (!next.model) {
    next.model = model;
  }

  let parsed;
  try {
    parsed = new URL(next.baseUrl);
  } catch {
    throw new Error("Invalid provider base URL.");
  }
  if (!/^https?:$/.test(parsed.protocol)) {
    throw new Error("Unsupported provider protocol. Use http(s).");
  }

  if (next.apiKey.length > 500 || next.model.length > 120 || next.baseUrl.length > 300) {
    throw new Error("Provider configuration is too long.");
  }
  // API keys and model names are passed to an upstream header / JSON body;
  // strip anything that could break out of those contexts.
  if (/[\r\n]/.test(next.apiKey) || /[\r\n]/.test(next.model)) {
    throw new Error("Provider configuration contains invalid characters.");
  }

  return next;
}

// Throws if the URL must not be contacted (wrong scheme, blocked host, or a
// hostname that resolves to a private / loopback / link-local address).
async function assertSafeUpstreamUrl(rawUrl) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("Invalid provider base URL.");
  }

  if (requireHttpsUpstream && url.protocol !== "https:") {
    throw new Error("Provider base URL must use https.");
  }
  if (!/^https?:$/.test(url.protocol)) {
    throw new Error("Unsupported provider protocol.");
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();

  // Explicit blocklist of metadata / internal names.
  const blockedNames = [
    "localhost",
    "metadata.google.internal",
    "metadata",
  ];
  if (blockedNames.includes(hostname) || hostname.endsWith(".local") || hostname.endsWith(".internal")) {
    if (!allowPrivateUpstream) {
      throw new Error("Provider host is not allowed.");
    }
  }

  if (providerHostAllowlist.length) {
    const allowed = providerHostAllowlist.some(
      (entry) => hostname === entry || hostname.endsWith(`.${entry}`)
    );
    const isServerDefault = (() => {
      try {
        return new URL(baseUrl).hostname.toLowerCase() === hostname;
      } catch {
        return false;
      }
    })();
    if (!allowed && !isServerDefault) {
      throw new Error("Provider host is not on the allowlist.");
    }
  }

  if (allowPrivateUpstream) {
    return; // operator explicitly opted out of the IP checks
  }

  // Resolve the hostname and make sure no resolved address is internal.
  let addresses;
  if (net.isIP(hostname)) {
    addresses = [hostname];
  } else {
    try {
      const records = await dns.lookup(hostname, { all: true });
      addresses = records.map((r) => r.address);
    } catch {
      throw new Error("Provider host could not be resolved.");
    }
  }

  for (const address of addresses) {
    if (isPrivateAddress(address)) {
      throw new Error("Provider host resolves to a private or reserved address.");
    }
  }
}

function isPrivateAddress(address) {
  const type = net.isIP(address);
  if (type === 4) {
    return isPrivateIPv4(address);
  }
  if (type === 6) {
    return isPrivateIPv6(address);
  }
  return true; // unknown format -> treat as unsafe
}

function isPrivateIPv4(address) {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // loopback
  if (a === 0) return true; // "this" network
  if (a === 169 && b === 254) return true; // link-local incl. 169.254.169.254 metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 192 && b === 0) return true; // 192.0.0.0/24 + test nets
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a >= 224) return true; // multicast + reserved
  return false;
}

function isPrivateIPv6(address) {
  const addr = address.toLowerCase().split("%")[0]; // drop any zone id
  if (addr === "::1" || addr === "::") return true; // loopback / unspecified

  // IPv4-mapped IPv6 can appear dotted (::ffff:169.254.169.254) or, after Node
  // normalises it, in hex (::ffff:a9fe:a9fe). Decode both and check the v4.
  const dotted = addr.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) return isPrivateIPv4(dotted[1]);
  const hex = addr.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hex) {
    const hi = parseInt(hex[1], 16);
    const lo = parseInt(hex[2], 16);
    return isPrivateIPv4(`${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`);
  }

  // Otherwise only global unicast (2000::/3) is considered public. This blocks
  // loopback, link-local (fe80::/10), ULA (fc00::/7), multicast (ff00::/8) and
  // any other reserved range in one shot — fail closed for anything unexpected.
  const firstGroup = addr.startsWith("::") ? 0 : parseInt(addr.split(":")[0] || "0", 16);
  if (Number.isNaN(firstGroup)) return true;
  return !(firstGroup >= 0x2000 && firstGroup <= 0x3fff);
}

/* -------------------------------------------------------------------------- */
/*  Prompt construction                                                       */
/* -------------------------------------------------------------------------- */

function buildPromptRequest({ task, direction, style, register, agentMode, refineStyle, keepStructure, glossary, text }) {
  if (task === "agent-prompt") {
    return {
      system: [
        "You transform Chinese user instructions into clear English instructions for an AI coding or research agent.",
        "Do not translate mechanically. Identify the user's real goal, constraints, expected output, and workflow.",
        "If the Chinese instruction is verbose or informal, produce an English instruction that is direct, natural, and actionable.",
        "Preserve all file paths, model names, variables, quoted text, data names, and non-negotiable constraints exactly.",
        "Never add tasks the user did not ask for. Never invent facts.",
        "Return only a valid JSON object with these fields:",
        "{",
        '  "agentPrompt": "final English instruction for the agent",',
        '  "brief": {"goal": "short goal", "constraints": ["important constraints"], "output": "expected deliverable"},',
        '  "clauseMap": [{"source": "Chinese source unit", "target": "English instruction unit", "note": "short rewrite rationale"}],',
        '  "notes": ["short note about ambiguity or wording choice"]',
        "}",
      ].join("\n"),
      user: { task, agentMode, register, glossary, text },
    };
  }

  if (task === "refine-zh") {
    return {
      system: [
        "你是一名中文 prompt 优化专家，服务于使用中文友好大模型（如 GLM、Qwen、DeepSeek、文心、Kimi 等）的用户。",
        "你的任务是把用户随手写下的、口语化或结构松散的中文需求，改写成更清晰、更专业、更易于大模型准确执行的中文 prompt。",
        "保持输出为中文。不要翻译成英文。不要改变用户的真实意图，也不要新增用户没有要求的任务。",
        "完整保留所有文件路径、变量名、模型名、专有名词、引用内容和硬性约束，且保持原样。",
        "让指令目标明确、步骤清晰、约束完整、期望输出具体；在恰当时使用分点或分段，但避免冗长和空话。",
        refineStyleGuide(refineStyle),
        "只返回一个合法的 JSON 对象，字段如下：",
        "{",
        '  "refinedPrompt": "改写后的高质量中文 prompt",',
        '  "brief": {"goal": "一句话目标", "constraints": ["关键约束"], "output": "期望的产出物"},',
        '  "clauseMap": [{"source": "原始中文片段", "target": "改写后的中文片段", "note": "简短的改写说明"}],',
        '  "notes": ["关于歧义或措辞取舍的简短说明"]',
        "}",
      ].join("\n"),
      user: { task, refineStyle, register, glossary, text },
    };
  }

  return {
    system: [
      "You are a careful Chinese-English long-sentence translation engine.",
      "Translate between Chinese and English with high fidelity.",
      "Preserve meaning, logical relations, numerical values, citations, gene/protein symbols, abbreviations, and domain terms.",
      "For long or nested sentences, resolve the syntax before translating. Prefer fluent target-language wording over word-for-word order unless the user requested literal style.",
      "Return only a valid JSON object with these fields:",
      "{",
      '  "translation": "final translated text",',
      '  "direction": "zh-to-en or en-to-zh",',
      '  "clauseMap": [{"source": "source clause", "target": "translated clause", "note": "short syntax or terminology note"}],',
      '  "notes": ["short note about important choices"]',
      "}",
    ].join("\n"),
    user: { task, direction, style, register, keepStructure, glossary, text },
  };
}

function refineStyleGuide(refineStyle) {
  if (refineStyle === "concise") {
    return "风格要求：精简清晰。用最少的字数把需求说清楚，去掉冗余和客套，但不能丢失约束。";
  }
  if (refineStyle === "expert") {
    return "风格要求：专家角色化。在 prompt 开头为模型设定一个合适的专家角色，并明确背景、目标与评判标准。";
  }
  return "风格要求：结构化任务。用清晰的结构组织指令，例如目标、输入、步骤、约束、输出格式，让模型逐项执行。";
}

/* -------------------------------------------------------------------------- */
/*  Static files                                                              */
/* -------------------------------------------------------------------------- */

async function serveStatic(req, res, pathname) {
  const cleanPath = decodeURIComponent(pathname === "/" ? "/index.html" : pathname);

  // Reject traversal attempts up front.
  if (cleanPath.includes("\0") || cleanPath.includes("..")) {
    return sendText(req, res, 400, "Bad request");
  }

  const targetPath = path.normalize(path.join(publicDir, cleanPath));
  if (targetPath !== publicDir && !targetPath.startsWith(publicDir + path.sep)) {
    return sendText(req, res, 403, "Forbidden");
  }

  try {
    const data = await fs.readFile(targetPath);
    const extension = path.extname(targetPath).toLowerCase();
    const contentType = mimeTypes.get(extension) || "application/octet-stream";
    const isHtml = contentType.startsWith("text/html");
    const headers = {
      ...baseHeaders(req),
      "Content-Type": contentType,
      "Cache-Control": isHtml ? "no-store" : "public, max-age=3600",
    };
    if (isHtml) {
      Object.assign(headers, contentSecurityHeaders());
    }
    res.writeHead(200, headers);
    if (req.method !== "HEAD") {
      res.end(data);
    } else {
      res.end();
    }
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "EISDIR") {
      return sendText(req, res, 404, "Not found");
    }
    throw error;
  }
}

/* -------------------------------------------------------------------------- */
/*  Body parsing + helpers                                                    */
/* -------------------------------------------------------------------------- */

function readJsonBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        const error = new Error("Request body too large");
        error.code = "PAYLOAD_TOO_LARGE";
        reject(error);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function parseModelJson(content) {
  try {
    return JSON.parse(content);
  } catch {
    const match = content.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch {
        return {};
      }
    }
    return {};
  }
}

function extractProviderError(raw) {
  try {
    const data = JSON.parse(raw);
    return String(data.error?.message || data.message || raw).slice(0, 600);
  } catch {
    return String(raw).slice(0, 600);
  }
}

function trimTrailingSlash(value) {
  return String(value || "").replace(/\/+$/, "");
}

function maskBaseUrl(value) {
  try {
    const url = new URL(value);
    return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return value;
  }
}

function parseList(value) {
  return String(value || "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function parseHostAllowlist(value) {
  return parseList(value).map((entry) => entry.toLowerCase().replace(/^\*\./, ""));
}

function logError(scope, error) {
  // Keep logs terse and free of request bodies / secrets.
  const message = error && error.message ? error.message : String(error);
  console.error(`[${scope}] ${message}`);
}

/* -------------------------------------------------------------------------- */
/*  Responses + security headers                                             */
/* -------------------------------------------------------------------------- */

function sendJson(req, res, status, body) {
  res.writeHead(status, {
    ...baseHeaders(req),
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(body));
}

function sendText(req, res, status, body) {
  res.writeHead(status, {
    ...baseHeaders(req),
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function baseHeaders(req) {
  const headers = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), browsing-topics=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-DNS-Prefetch-Control": "off",
  };
  // Advertise HSTS only when the request arrived over TLS (directly or via a
  // proxy) so we never strand a plain-HTTP localhost session.
  if (isHttps(req)) {
    headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains";
  }
  return headers;
}

function contentSecurityHeaders() {
  return {
    "Content-Security-Policy": [
      "default-src 'self'",
      "base-uri 'none'",
      "object-src 'none'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "font-src 'self'",
      "connect-src 'self'",
      "manifest-src 'self'",
      "worker-src 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "upgrade-insecure-requests",
    ].join("; "),
  };
}

function isHttps(req) {
  if (req.socket && req.socket.encrypted) {
    return true;
  }
  if (trustProxy) {
    const proto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
    return proto === "https";
  }
  return false;
}
