requireAuth();
initNavUser();
renderSidebar("admin");

const user = getUser();
if (user.role_name !== "admin") {
  document.getElementById("adminGate").style.display = "block";
} else {
  document.getElementById("adminContent").style.display = "block";
  loadStats();
  loadUsers();
  loadAudit();
  loadUpgradeRequests();
}

async function loadStats() {
  try {
    const s = await api("/admin/stats");
    document.getElementById("statUsers").textContent = s.total_users;
    document.getElementById("statTours").textContent = s.total_tours;
    document.getElementById("statBiz").textContent = s.total_businesses;
    document.getElementById("statExp").textContent = money(s.total_expenditure);
  } catch (err) { console.error(err); }
}

async function loadUsers() {
  const body = document.getElementById("usersBody");
  try {
    const rows = await api("/admin/users");
    body.innerHTML = rows.map(u => `
      <tr>
        <td>${u.full_name}</td>
        <td>${u.email}</td>
        <td>
          <select onchange="updateRole(${u.user_id}, this.value)">
            <option value="2" ${u.role_name === "standard" ? "selected" : ""}>Standard</option>
            <option value="3" ${u.role_name === "premium_business" ? "selected" : ""}>Premium Business</option>
            <option value="1" ${u.role_name === "admin" ? "selected" : ""}>Admin</option>
          </select>
        </td>
        <td><span class="badge ${u.is_active ? "approved" : "pending"}">${u.is_active ? "Active" : "Disabled"}</span></td>
        <td><button class="btn btn-sm ${u.is_active ? "btn-danger" : "btn-outline"}" onclick="toggleStatus(${u.user_id}, ${!u.is_active})">${u.is_active ? "Disable" : "Enable"}</button></td>
      </tr>
    `).join("");
  } catch (err) {
    body.innerHTML = `<tr><td colspan="5" class="empty-state">${err.message}</td></tr>`;
  }
}

async function updateRole(userId, roleId) {
  try {
    await api(`/admin/users/${userId}/role`, { method: "PATCH", body: JSON.stringify({ role_id: Number(roleId) }) });
    loadUsers();
  } catch (err) { showToast(err.message, "error"); }
}
async function toggleStatus(userId, newStatus) {
  try {
    await api(`/admin/users/${userId}/status`, { method: "PATCH", body: JSON.stringify({ is_active: newStatus }) });
    loadUsers();
  } catch (err) { showToast(err.message, "error"); }
}

async function loadUpgradeRequests() {
  const body = document.getElementById("upgradeBody");
  try {
    const rows = await api("/admin/upgrade-requests");
    if (!rows.length) {
      body.innerHTML = `<tr><td colspan="5" class="empty-state">No pending upgrade requests.</td></tr>`;
      return;
    }
    body.innerHTML = rows.map(r => `
      <tr>
        <td>${r.full_name}</td>
        <td>${r.email}</td>
        <td><span class="badge planning">${r.plan}</span></td>
        <td class="mono">${new Date(r.requested_at).toLocaleDateString()}</td>
        <td style="display:flex; gap:8px;">
          <button class="btn btn-primary btn-sm" onclick="resolveUpgrade(${r.request_id}, 'approved')">Approve</button>
          <button class="btn btn-danger btn-sm" onclick="resolveUpgrade(${r.request_id}, 'rejected')">Reject</button>
        </td>
      </tr>
    `).join("");
  } catch (err) {
    body.innerHTML = `<tr><td colspan="5" class="empty-state">${err.message}</td></tr>`;
  }
}

async function resolveUpgrade(requestId, decision) {
  try {
    await api(`/admin/upgrade-requests/${requestId}`, { method: "PATCH", body: JSON.stringify({ decision }) });
    showToast(`Request ${decision}`);
    loadUpgradeRequests();
    loadUsers();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function loadAudit() {
  const body = document.getElementById("auditBody");
  try {
    const rows = await api("/admin/audit");
    if (!rows.length) {
      body.innerHTML = `<tr><td colspan="5" class="empty-state">No audit entries yet.</td></tr>`;
      return;
    }
    body.innerHTML = rows.map(a => `
      <tr>
        <td>${a.table_name}</td>
        <td>#${a.record_id}</td>
        <td>${a.action_type}</td>
        <td class="mono" style="font-size:.78rem;">${a.old_value} → ${a.new_value}</td>
        <td class="mono">${new Date(a.changed_at).toLocaleString()}</td>
      </tr>
    `).join("");
  } catch (err) {
    body.innerHTML = `<tr><td colspan="5" class="empty-state">${err.message}</td></tr>`;
  }
}
