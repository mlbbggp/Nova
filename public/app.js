const form = document.getElementById("chatForm");
const input = document.getElementById("messageInput");
const messagesEl = document.getElementById("messages");
const welcome = document.getElementById("welcome");
const sendButton = document.getElementById("sendButton");
const toast = document.getElementById("toast");
const STORAGE_KEY = "nova-ai-chat-v1";

let messages = loadMessages();
let busy = false;
let toastTimer;

function loadMessages() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(saved) ? saved.filter(m =>
      m && ["user", "assistant"].includes(m.role) && typeof m.content === "string"
    ).slice(-30) : [];
  } catch {
    return [];
  }
}

function saveMessages() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-30)));
  } catch {
    showToast("Could not save chat history in this browser.");
  }
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
}

function addMessage(role, content) {
  const row = document.createElement("article");
  row.className = `message ${role}`;

  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = role === "user" ? "Y" : "✦";

  const body = document.createElement("div");
  body.className = "message-content";

  const name = document.createElement("div");
  name.className = "message-name";
  name.textContent = role === "user" ? "You" : "Nova AI";

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = content;

  body.append(name, bubble);
  row.append(avatar, body);
  messagesEl.appendChild(row);
  scrollToBottom();
  return row;
}

function showTyping() {
  const row = document.createElement("article");
  row.className = "message assistant";
  row.id = "typingIndicator";
  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = "✦";
  const body = document.createElement("div");
  body.className = "message-content";
  const name = document.createElement("div");
  name.className = "message-name";
  name.textContent = "Nova AI is thinking";
  const dots = document.createElement("div");
  dots.className = "typing";
  dots.innerHTML = "<span></span><span></span><span></span>";
  body.append(name, dots);
  row.append(avatar, body);
  messagesEl.appendChild(row);
  scrollToBottom();
}

function scrollToBottom() {
  const area = document.getElementById("chatArea");
  area.scrollTop = area.scrollHeight;
}

function renderHistory() {
  messagesEl.replaceChildren();
  welcome.hidden = messages.length > 0;
  messages.forEach(message => addMessage(message.role, message.content));
}

function setBusy(value) {
  busy = value;
  sendButton.disabled = value;
  input.disabled = value;
}

async function sendMessage(text) {
  const content = text.trim();
  if (!content || busy) return;

  welcome.hidden = true;
  messages.push({ role: "user", content });
  messages = messages.slice(-30);
  addMessage("user", content);
  saveMessages();
  input.value = "";
  resizeInput();
  setBusy(true);
  showTyping();

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: messages.slice(-20) })
    });

    const data = await response.json().catch(() => ({}));
    document.getElementById("typingIndicator")?.remove();

    if (!response.ok) {
      throw new Error(data.error || `Request failed (${response.status}).`);
    }

    const reply = typeof data.reply === "string" ? data.reply.trim() : "";
    if (!reply) throw new Error("The AI returned an empty response.");

    messages.push({ role: "assistant", content: reply });
    messages = messages.slice(-30);
    addMessage("assistant", reply);
    saveMessages();
  } catch (error) {
    document.getElementById("typingIndicator")?.remove();
    const message = error.message || "Something went wrong.";
    addMessage("assistant", `I couldn't complete that request: ${message}`);
    showToast(message);
  } finally {
    setBusy(false);
    input.focus();
  }
}

function resizeInput() {
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 150)}px`;
}

form.addEventListener("submit", event => {
  event.preventDefault();
  sendMessage(input.value);
});
input.addEventListener("input", resizeInput);
input.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

document.querySelectorAll(".suggestion").forEach(button => {
  button.addEventListener("click", () => sendMessage(button.dataset.prompt || ""));
});

function newChat() {
  if (busy) return;
  messages = [];
  saveMessages();
  renderHistory();
  input.focus();
}
document.getElementById("newChat").addEventListener("click", newChat);
document.getElementById("clearChat").addEventListener("click", newChat);
document.getElementById("mobileMenu").addEventListener("click", () => {
  document.getElementById("sidebar").classList.toggle("open");
});

async function checkGateway() {
  const dot = document.getElementById("statusDot");
  const connection = document.getElementById("connectionText");
  const model = document.getElementById("modelText");
  const topStatus = document.getElementById("topStatus");
  try {
    const response = await fetch("/api/health");
    const data = await response.json();
    if (!response.ok || !data.configured) throw new Error("Not configured");
    dot.classList.add("ready");
    connection.textContent = "Gateway connected";
    model.textContent = data.model || "AI model ready";
    topStatus.innerHTML = "<i></i> GATEWAY READY";
  } catch {
    dot.classList.remove("ready");
    connection.textContent = "Gateway not configured";
    model.textContent = "Check Render settings";
    topStatus.innerHTML = "<i></i> GATEWAY OFFLINE";
  }
}

renderHistory();
checkGateway();
