const API_BASE = "/api";
const TOKEN_KEY = "lostFoundToken";
const USER_KEY = "lostFoundUser";

function toggleMenu() {
  const nav = document.getElementById("mainNav");
  if (nav) nav.classList.toggle("open");
}
function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
}
function getToken() { return localStorage.getItem(TOKEN_KEY); }
function setMessage(id, message, isError=false) {
  const el = document.getElementById(id);
  if (el) { el.textContent = message; el.style.color = isError ? "#a33b2b" : "#267247"; }
}
async function apiRequest(url, options={}) {
  const headers = options.headers ? {...options.headers} : {};
  if (getToken()) headers.Authorization = `Bearer ${getToken()}`;
  if (!(options.body instanceof FormData) && options.body && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
  const response = await fetch(API_BASE + url, {...options, headers});
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || "Something went wrong.");
  return result;
}
function itemCard(item) {
  return `<article class="item-card"><span class="status ${item.status === "Lost" ? "status-lost" : "status-found"}">${escapeHTML(item.status)}</span><h3>${escapeHTML(item.itemName)}</h3><p>${escapeHTML(item.category)} · ${escapeHTML(item.location)}</p><p>${escapeHTML(item.itemDate)}</p></article>`;
}
async function renderLatest() {
  const holder = document.getElementById("latestItems");
  if (!holder) return;
  try {
    const {items} = await apiRequest("/items");
    holder.innerHTML = items.slice(0,3).map(itemCard).join("") || '<p class="empty-cell">No reports yet. Be the first to report an item.</p>';
  } catch (e) { holder.innerHTML = `<p class="empty-cell">${escapeHTML(e.message)}</p>`; }
}
async function renderTable() {
  const body = document.getElementById("itemsTable");
  if (!body) return;
  body.innerHTML = '<tr><td colspan="6" class="empty-cell">Loading items...</td></tr>';
  const q = document.getElementById("searchText").value.trim();
  const status = document.getElementById("statusFilter").value;
  const category = document.getElementById("categoryFilter").value;
  const params = new URLSearchParams({q,status,category});
  try {
    const {items} = await apiRequest(`/items?${params.toString()}`);
    if (!items.length) { body.innerHTML = '<tr><td colspan="6" class="empty-cell">No items found. Try another search.</td></tr>'; return; }
    body.innerHTML = items.map(item => `<tr><td><strong>${escapeHTML(item.itemName)}</strong></td><td>${escapeHTML(item.category)}</td><td><span class="status ${item.status === "Lost" ? "status-lost" : "status-found"}">${escapeHTML(item.status)}</span></td><td>${escapeHTML(item.location)}</td><td>${escapeHTML(item.itemDate)}</td><td>${escapeHTML(item.phone)}</td></tr>`).join("");
  } catch (e) { body.innerHTML = `<tr><td colspan="6" class="empty-cell">${escapeHTML(e.message)}</td></tr>`; }
}
function initBrowse() {
  const form = document.getElementById("searchForm");
  if (!form) return;
  form.addEventListener("submit", e => { e.preventDefault(); renderTable(); });
  form.addEventListener("reset", () => setTimeout(renderTable, 0));
  renderTable();
}
function initItemForm() {
  const form = document.getElementById("itemForm");
  if (!form) return;
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (!getToken()) { setMessage("formMessage", "Please log in before submitting a report.", true); return; }
    const data = new FormData(form);
    data.append("status", form.dataset.status);
    try {
      const result = await apiRequest("/items", {method:"POST", body:data});
      setMessage("formMessage", result.message + " View it on Browse Items.");
      form.reset();
    } catch (err) { setMessage("formMessage", err.message, true); }
  });
}
function initRegister() {
  const form = document.getElementById("registerForm");
  if (!form) return;
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const password = document.getElementById("regPassword").value;
    const confirm = document.getElementById("confirmPassword").value;
    if (password !== confirm) { setMessage("registerMessage", "Passwords do not match.", true); return; }
    const payload = {
      fullName: document.getElementById("fullName").value.trim(),
      email: document.getElementById("regEmail").value.trim(),
      phone: document.getElementById("regPhone").value.trim(),
      password
    };
    try {
      const result = await apiRequest("/auth/register", {method:"POST",body:JSON.stringify(payload)});
      setMessage("registerMessage", result.message);
      form.reset();
    } catch (err) { setMessage("registerMessage", err.message, true); }
  });
}
function initLogin() {
  const form = document.getElementById("loginForm");
  if (!form) return;
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const payload = {
      email: document.getElementById("loginEmail").value.trim(),
      password: document.getElementById("loginPassword").value
    };
    try {
      const result = await apiRequest("/auth/login", {method:"POST",body:JSON.stringify(payload)});
      localStorage.setItem(TOKEN_KEY, result.token);
      localStorage.setItem(USER_KEY, JSON.stringify(result.user));
      setMessage("loginMessage", `Login successful. Welcome, ${result.user.fullName}!`);
      form.reset();
    } catch (err) { setMessage("loginMessage", err.message, true); }
  });
}
function initContact() {
  const form = document.getElementById("contactForm");
  if (!form) return;
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const payload = {
      name: document.getElementById("contactName").value.trim(),
      email: document.getElementById("contactEmail").value.trim(),
      subject: document.getElementById("subject").value.trim(),
      message: document.getElementById("message").value.trim()
    };
    try {
      const result = await apiRequest("/contact", {method:"POST",body:JSON.stringify(payload)});
      setMessage("contactMessage", result.message);
      form.reset();
    } catch (err) { setMessage("contactMessage", err.message, true); }
  });
}
document.addEventListener("DOMContentLoaded", () => {
  renderLatest();
  initBrowse();
  initItemForm();
  initRegister();
  initLogin();
  initContact();
});