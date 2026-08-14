/* ============================================================
   Expensio — shared API client
   Change API_BASE to your deployed backend URL when you host it
   (e.g. Render/Railway URL). Locally it points at localhost:5000.
   ============================================================ */
const API_BASE = window.EXPENSIO_API_BASE || "http://localhost:5000/api";

function getToken() {
  return localStorage.getItem("expensio_token");
}
function getUser() {
  const raw = localStorage.getItem("expensio_user");
  return raw ? JSON.parse(raw) : null;
}
function setSession(token, user) {
  localStorage.setItem("expensio_token", token);
  localStorage.setItem("expensio_user", JSON.stringify(user));
}
function clearSession() {
  localStorage.removeItem("expensio_token");
  localStorage.removeItem("expensio_user");
}
function requireAuth() {
  if (!getToken()) window.location.href = "login.html";
}
function logout() {
  clearSession();
  window.location.href = "login.html";
}

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  let data;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    throw new Error((data && data.error) || `Request failed (${res.status})`);
  }
  return data;
}

function money(n) {
  const num = Number(n || 0);
  return "৳" + num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function initNavUser() {
  const user = getUser();
  const slot = document.getElementById("navUserSlot");
  if (!slot) return;
  if (user) {
    slot.innerHTML = `
      <a href="dashboard.html" class="btn btn-ghost btn-sm">Dashboard</a>
      <button class="btn btn-primary btn-sm" id="logoutBtn">Log out</button>`;
    document.getElementById("logoutBtn").addEventListener("click", logout);
  } else {
    slot.innerHTML = `
      <a href="login.html" class="btn btn-ghost btn-sm">Log in</a>
      <a href="register.html" class="btn btn-primary btn-sm">Get started</a>`;
  }
}

// If the person is already logged in, sends them straight to the dashboard
// instead of showing the login/register form again.
function redirectIfAuthed() {
  if (getToken()) window.location.href = "dashboard.html";
}

// Builds the left sidebar based on the logged-in user's role — the Admin
// link only appears for admins. Call renderSidebar('dashboard'|'business'|
// 'features'|'team'|'settings'|'admin') on any page with <aside id="sidebar">.
function renderSidebar(active) {
  const el = document.getElementById("sidebar");
  if (!el) return;
  const user = getUser();
  const links = [
    { key: "dashboard", href: "dashboard.html", icon: "📊", label: "Overview" },
    { key: "business", href: "business.html", icon: "🏦", label: "Business" },
    { key: "features", href: "features.html", icon: "✨", label: "Features" },
    { key: "team", href: "team.html", icon: "👥", label: "Team" },
    { key: "settings", href: "settings.html", icon: "⚙️", label: "Settings" },
  ];
  if (user && user.role_name === "admin") {
    links.push({ key: "admin", href: "admin.html", icon: "🛡️", label: "Admin" });
  }
  el.innerHTML = links
    .map((l) => `<a href="${l.href}" class="${l.key === active ? "active" : ""}">${l.icon} ${l.label}</a>`)
    .join("");
}

// Graphical confirm dialog (replaces window.confirm). Resolves true/false.
function confirmModal(message, confirmLabel = "Delete", danger = true) {
  return new Promise((resolve) => {
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop open";
    backdrop.innerHTML = `
      <div class="modal">
        <div class="modal-head"><h3>Are you sure?</h3><button class="modal-close" type="button">×</button></div>
        <p>${message}</p>
        <div style="display:flex; gap:10px; margin-top:22px;">
          <button class="btn btn-ghost btn-block" type="button" data-action="cancel">Cancel</button>
          <button class="btn ${danger ? "btn-danger" : "btn-primary"} btn-block" type="button" data-action="confirm">${confirmLabel}</button>
        </div>
      </div>`;
    document.body.appendChild(backdrop);
    const cleanup = (result) => {
      backdrop.remove();
      resolve(result);
    };
    backdrop.querySelector(".modal-close").onclick = () => cleanup(false);
    backdrop.querySelector('[data-action="cancel"]').onclick = () => cleanup(false);
    backdrop.querySelector('[data-action="confirm"]').onclick = () => cleanup(true);
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) cleanup(false);
    });
  });
}

// Small toast for success/error feedback instead of alert().
function showToast(message, type = "success") {
  let host = document.getElementById("toastHost");
  if (!host) {
    host = document.createElement("div");
    host.id = "toastHost";
    host.style.cssText = "position:fixed; bottom:24px; right:24px; z-index:200; display:flex; flex-direction:column; gap:10px;";
    document.body.appendChild(host);
  }
  const toast = document.createElement("div");
  toast.textContent = message;
  const bg = type === "error" ? "#B54A3F" : "#1F6B4E";
  toast.style.cssText = `background:${bg}; color:#fff; padding:12px 18px; border-radius:10px; font-family:'Inter',sans-serif; font-size:.9rem; box-shadow:0 10px 24px -10px rgba(0,0,0,.4); max-width:320px;`;
  host.appendChild(toast);
  setTimeout(() => {
    toast.style.transition = "opacity .3s";
    toast.style.opacity = "0";
    setTimeout(() => toast.remove(), 300);
  }, 3200);
}

// Adds a show/hide "eye" toggle button to a password field.
function attachPasswordToggle(inputId) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const wrap = document.createElement("div");
  wrap.className = "password-wrap";
  input.parentNode.insertBefore(wrap, input);
  wrap.appendChild(input);
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "toggle-pw";
  btn.textContent = "Show";
  btn.addEventListener("click", () => {
    const isPw = input.type === "password";
    input.type = isPw ? "text" : "password";
    btn.textContent = isPw ? "Hide" : "Show";
  });
  wrap.appendChild(btn);
}
