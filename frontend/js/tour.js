requireAuth();
initNavUser();
renderSidebar("dashboard");

const user = getUser();
const params = new URLSearchParams(window.location.search);
const tourId = params.get("id");
if (!tourId) window.location.href = "dashboard.html";

let currentTour = null;

async function loadTour() {
  try {
    const t = await api(`/tours/${tourId}`);
    currentTour = t;
    const isCreator = t.created_by === user.user_id;

    document.getElementById("tourName").textContent = t.tour_name;
    document.getElementById("tourStatus").innerHTML = `<span class="badge ${t.status}" style="font-size:.78rem;">${t.status}</span>`;
    document.getElementById("tourMeta").textContent = `${t.destination} · ${t.start_date} to ${t.end_date}`;
    document.getElementById("statTotal").textContent = money(t.total_expenditure);
    document.getElementById("statMembers").textContent = t.members.length;
    document.getElementById("statAvg").textContent = money(t.summary ? t.summary.avg_per_member : 0);
    document.getElementById("joinCodeText").textContent = t.join_code;

    renderActionButtons(t, isCreator);
    renderMembers(t, isCreator);
    loadExpenses();
  } catch (err) {
    document.getElementById("tourName").textContent = "Tour not found";
  }
}

function renderActionButtons(t, isCreator) {
  const box = document.getElementById("actionButtons");
  const open = `<button class="btn btn-primary" id="openAddExpense">+ Add expense</button>`;
  if (!isCreator || t.status === "completed" || t.status === "cancelled") {
    box.innerHTML = open;
  } else {
    box.innerHTML = `
      ${open}
      <button class="btn btn-outline" id="markCompleteBtn">Mark completed</button>
      <button class="btn btn-ghost" id="cancelTourBtn">Cancel tour</button>
      <button class="btn btn-danger" id="deleteTourBtn">Delete tour</button>`;
    document.getElementById("markCompleteBtn").addEventListener("click", () => changeStatus("completed"));
    document.getElementById("cancelTourBtn").addEventListener("click", () => changeStatus("cancelled"));
    document.getElementById("deleteTourBtn").addEventListener("click", deleteTour);
  }
  document.getElementById("openAddExpense").addEventListener("click", () => expenseModal.classList.add("open"));
}

async function changeStatus(status) {
  const label = status === "completed" ? "mark this tour as completed" : "cancel this tour";
  const ok = await confirmModal(`Are you sure you want to ${label}? This can be reversed later by an admin only.`, status === "completed" ? "Mark completed" : "Cancel tour", status === "cancelled");
  if (!ok) return;
  try {
    await api(`/tours/${tourId}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
    showToast(`Tour ${status}`);
    loadTour();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function deleteTour() {
  const ok = await confirmModal("This will permanently delete the tour along with all its expenses and dues. This can't be undone.", "Delete tour");
  if (!ok) return;
  try {
    await api(`/tours/${tourId}`, { method: "DELETE" });
    showToast("Tour deleted");
    window.location.href = "dashboard.html";
  } catch (err) {
    showToast(err.message, "error");
  }
}

function renderMembers(t, isCreator) {
  document.getElementById("memberList").innerHTML = t.members.map(m => `
    <div class="member-row">
      <span class="who">
        ${m.full_name} ${m.user_id === t.created_by ? '<span class="badge approved">Creator</span>' : ""}<br/>
        <span class="email">${m.email} · 📞 ${m.phone_no} · ${m.mobile_banking_provider}: ${m.mobile_banking_no}</span>
      </span>
      ${isCreator && m.user_id !== t.created_by ? `<button class="btn btn-danger btn-sm" onclick="removeMember(${m.user_id})">Remove</button>` : ""}
    </div>
  `).join("");
  document.getElementById("addMemberBox").style.display = isCreator ? "block" : "none";
}

async function removeMember(userId) {
  const ok = await confirmModal("Remove this member from the tour? Their existing dues will stay on record.", "Remove member");
  if (!ok) return;
  try {
    await api(`/tours/${tourId}/members/${userId}`, { method: "DELETE" });
    showToast("Member removed");
    loadTour();
  } catch (err) {
    showToast(err.message, "error");
  }
}

document.getElementById("addMemberBtn").addEventListener("click", async () => {
  const err = document.getElementById("memberErr");
  err.style.display = "none";
  const email = document.getElementById("newMemberEmail").value.trim();
  if (!email) return;
  try {
    const data = await api(`/tours/${tourId}/members`, { method: "POST", body: JSON.stringify({ email }) });
    document.getElementById("newMemberEmail").value = "";
    showToast(data.message);
    loadTour();
  } catch (e2) {
    err.textContent = e2.message;
    err.style.display = "block";
  }
});

document.getElementById("copyCodeBtn").addEventListener("click", () => {
  if (!currentTour) return;
  navigator.clipboard.writeText(currentTour.join_code).then(() => showToast("Code copied to clipboard"));
});

async function loadExpenses() {
  const body = document.getElementById("expenseBody");
  try {
    const rows = await api(`/expenses/tour/${tourId}`);
    if (!rows.length) {
      body.innerHTML = `<tr><td colspan="4" class="empty-state">No expenses logged yet. Add the first bill above.</td></tr>`;
      return;
    }
    body.innerHTML = rows.map(e => `
      <tr>
        <td>${e.title}</td>
        <td>${e.paid_by_name}</td>
        <td class="amount">${money(e.amount)}</td>
        <td class="mono">${new Date(e.expense_date).toLocaleDateString()}</td>
      </tr>
    `).join("");
  } catch (err) {
    body.innerHTML = `<tr><td colspan="4" class="empty-state">Failed to load expenses: ${err.message}</td></tr>`;
  }
}

const expenseModal = document.getElementById("expenseModal");
document.getElementById("closeExpenseModal").addEventListener("click", () => expenseModal.classList.remove("open"));
document.getElementById("expenseForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const err = document.getElementById("expenseErr");
  err.style.display = "none";
  try {
    await api("/expenses", {
      method: "POST",
      body: JSON.stringify({
        tour_id: Number(tourId),
        title: document.getElementById("exp_title").value,
        amount: Number(document.getElementById("exp_amount").value),
      }),
    });
    expenseModal.classList.remove("open");
    e.target.reset();
    loadTour();
  } catch (e2) {
    err.textContent = e2.message;
    err.style.display = "block";
  }
});

loadTour();
