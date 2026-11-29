require("dotenv").config();

const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const API_URL = (process.env.FREELLM_API_URL || "").trim();
const API_KEY = (process.env.FREELLM_API_KEY || "").trim();
const MODEL = (process.env.FREELLM_MODEL || "").trim();
const SYSTEM_PROMPT = process.env.SYSTEM_PROMPT ||
  "You are a helpful, clear, and friendly AI assistant. Answer accurately and ask clarifying questions when needed.";

app.disable("x-powered-by");
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      imgSrc: ["'self'", "data:"],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      frameAncestors: ["'none'"]
    }
  }
}));
app.use(express.json({ limit: "64kb" }));
app.use(express.static(path.join(__dirname, "public"), {
  extensions: ["html"],
  maxAge: process.env.NODE_ENV === "production" ? "1h" : 0
}));

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many requests. Please wait a moment and try again." }
});

function configurationReady() {
  return Boolean(API_URL && API_KEY && MODEL);
}

function validApiUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ||
      (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname));
  } catch {
    return false;
  }
}

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    configured: configurationReady(),
    model: MODEL || null
  });
});

app.post("/api/chat", chatLimiter, async (req, res) => {
  if (!configurationReady()) {
    return res.status(503).json({
      error: "The AI gateway is not configured. Add FREELLM_API_URL, FREELLM_API_KEY, and FREELLM_MODEL in your Render environment variables."
    });
  }

  if (!validApiUrl(API_URL)) {
    return res.status(500).json({
      error: "FREELLM_API_URL must be a valid HTTPS URL (HTTP is allowed only for localhost)."
    });
  }

  const incoming = req.body && req.body.messages;
  if (!Array.isArray(incoming) || incoming.length === 0 || incoming.length > 30) {
    return res.status(400).json({ error: "Send between 1 and 30 chat messages." });
  }

  const messages = [];
  for (const item of incoming) {
    if (!item || !["user", "assistant"].includes(item.role) ||
        typeof item.content !== "string" ||
        !item.content.trim() || item.content.length > 8000) {
      return res.status(400).json({ error: "A message is invalid or exceeds the 8,000 character limit." });
    }
    messages.push({ role: item.role, content: item.content.trim() });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60000);

  try {
    const upstream = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${API_KEY}`
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
        temperature: 0.7
      }),
      signal: controller.signal
    });

    const raw = await upstream.text();
    let data;
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      data = {};
    }

    if (!upstream.ok) {
      const providerMessage = data?.error?.message || data?.message;
      const safeMessage = typeof providerMessage === "string"
        ? providerMessage.slice(0, 500)
        : `Gateway returned HTTP ${upstream.status}.`;
      return res.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502)
        .json({ error: safeMessage });
    }

    const content =
      data?.choices?.[0]?.message?.content ??
      data?.choices?.[0]?.text ??
      data?.output_text;

    if (typeof content !== "string" || !content.trim()) {
      return res.status(502).json({
        error: "The gateway response did not contain assistant text. Check that the configured model supports the chat-completions API."
      });
    }

    return res.json({ reply: content.trim(), model: MODEL });
  } catch (error) {
    const message = error.name === "AbortError"
      ? "The AI gateway took too long to respond. Please try again."
      : "Could not connect to the AI gateway. Check the endpoint and server logs.";
    return res.status(502).json({ error: message });
  } finally {
    clearTimeout(timeout);
  }
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`AI Chatbot listening on port ${PORT}`);
  console.log(`Gateway configured: ${configurationReady()}`);
});
