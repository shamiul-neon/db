requireAuth();
initNavUser();
renderSidebar("dashboard");

const user = getUser();
document.getElementById("welcomeMsg").textContent = `Welcome back, ${user.full_name.split(" ")[0]}`;

async function loadDashboard() {
  try {
    const stats = await api("/dashboard");
    document.getElementById("statOwed").textContent = money(stats.total_owed);
    document.getElementById("statReceivable").textContent = money(stats.total_receivable);
    document.getElementById("statTours").textContent = stats.active_tours || 0;
    document.getElementById("statInvestment").textContent = money(stats.total_investment);
  } catch (err) {
    console.error(err);
  }
}

async function loadTours() {
  const grid = document.getElementById("toursGrid");
  try {
    const tours = await api("/tours");
    if (!tours.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><div class="icon">🧭</div><h3>No tours yet</h3><p>Create your first tour event to start splitting expenses.</p></div>`;
      return;
    }
    grid.innerHTML = tours.map(t => {
      const isCreator = t.created_by === user.user_id;
      return `
      <div class="card">
        <div class="tour-card-top">
          <span class="badge ${t.status}">${t.status}</span>
          ${isCreator ? `<button class="btn btn-danger btn-sm" onclick="deleteTour(event, ${t.tour_id})">Delete</button>` : ""}
        </div>
        <a href="tour.html?id=${t.tour_id}" class="tour-card-body">
          <h3>${t.tour_name}</h3>
          <p>${t.destination} · ${t.member_count} member${t.member_count == 1 ? "" : "s"}</p>
          <div class="mono" style="font-weight:600;">${money(t.total_expenditure)} total</div>
        </a>
      </div>`;
    }).join("");
  } catch (err) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">Failed to load tours: ${err.message}</div>`;
  }
}

async function loadDues() {
  const body = document.getElementById("duesBody");
  try {
    const dues = await api("/expenses/dues/mine");
    if (!dues.length) {
      body.innerHTML = `<tr><td colspan="6" class="empty-state">No dues yet — add an expense on a tour to see splits here.</td></tr>`;
      return;
    }
    body.innerHTML = dues.map(d => {
      const iOwe = d.owed_by === user.user_id;
      const other = iOwe ? d.owed_to_name : d.owed_by_name;
      const relation = iOwe ? `you → ${other}` : `${other} → you`;
      const payInfo = iOwe ? `${d.owed_to_provider}: ${d.owed_to_banking_no}<br/><span style="color:var(--ink-soft); font-size:.78rem;">📞 ${d.owed_to_phone}</span>` : "—";
      let actionHtml = "—";
      if (iOwe && d.status === "pending") {
        actionHtml = `<button class="btn btn-outline btn-sm" onclick="requestDue(${d.due_id})">Mark as paid</button>`;
      } else if (!iOwe && d.status === "requested") {
        actionHtml = `<button class="btn btn-primary btn-sm" onclick="approveDue(${d.due_id})">Approve</button>`;
      }
      return `<tr>
        <td>${d.title}</td>
        <td>${relation}</td>
        <td class="amount">${money(d.amount)}</td>
        <td class="mono" style="font-size:.82rem;">${payInfo}</td>
        <td><span class="badge ${d.status}">${d.status}</span></td>
        <td>${actionHtml}</td>
      </tr>`;
    }).join("");
  } catch (err) {
    body.innerHTML = `<tr><td colspan="6" class="empty-state">Failed to load dues: ${err.message}</td></tr>`;
  }
}

async function deleteTour(evt, tourId) {
  evt.preventDefault();
  evt.stopPropagation();
  const ok = await confirmModal("This will permanently delete the tour along with all its expenses and dues. This can't be undone.", "Delete tour");
  if (!ok) return;
  try {
    await api(`/tours/${tourId}`, { method: "DELETE" });
    showToast("Tour deleted");
    loadTours();
    loadDashboard();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function requestDue(dueId) {
  try {
    await api(`/expenses/dues/${dueId}/request`, { method: "POST" });
    loadDues();
  } catch (err) {
    showToast(err.message, "error");
  }
}
async function approveDue(dueId) {
  try {
    await api(`/expenses/dues/${dueId}/approve`, { method: "POST" });
    loadDues();
    loadDashboard();
  } catch (err) {
    showToast(err.message, "error");
  }
}

// Create tour modal
const tourModal = document.getElementById("tourModal");
document.getElementById("openCreateTour").addEventListener("click", () => tourModal.classList.add("open"));
document.getElementById("closeTourModal").addEventListener("click", () => tourModal.classList.remove("open"));
document.getElementById("tourForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const err = document.getElementById("tourErr");
  err.style.display = "none";
  try {
    await api("/tours", {
      method: "POST",
      body: JSON.stringify({
        tour_name: document.getElementById("tour_name").value,
        destination: document.getElementById("destination").value,
        start_date: document.getElementById("start_date").value,
        end_date: document.getElementById("end_date").value,
      }),
    });
    tourModal.classList.remove("open");
    e.target.reset();
    loadTours();
    loadDashboard();
  } catch (e2) {
    err.textContent = e2.message;
    err.style.display = "block";
  }
});

const joinCodeModal = document.getElementById("joinCodeModal");
document.getElementById("openJoinCode").addEventListener("click", () => joinCodeModal.classList.add("open"));
document.getElementById("closeJoinCodeModal").addEventListener("click", () => joinCodeModal.classList.remove("open"));
document.getElementById("joinCodeForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const err = document.getElementById("joinCodeErr");
  err.style.display = "none";
  try {
    const data = await api("/tours/join-by-code", {
      method: "POST",
      body: JSON.stringify({ join_code: document.getElementById("join_code_input").value.trim() }),
    });
    joinCodeModal.classList.remove("open");
    e.target.reset();
    showToast(data.message);
    loadTours();
    loadDashboard();
  } catch (e2) {
    err.textContent = e2.message;
    err.style.display = "block";
  }
});

loadDashboard();
loadTours();
loadDues();
