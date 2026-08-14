requireAuth();
initNavUser();
renderSidebar("business");

let activeBizId = null;

async function loadBusinesses() {
  const grid = document.getElementById("bizGrid");
  try {
    const rows = await api("/business");
    if (!rows.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><div class="icon">🏦</div><h3>No businesses yet</h3><p>Launch one to start tracking investment and profit.</p></div>`;
      return;
    }
    grid.innerHTML = rows.map(b => `
      <div class="card" style="cursor:pointer;" onclick="openBiz(${b.business_id}, '${b.business_name.replace(/'/g, "\\'")}')">
        <div class="icon">🏢</div>
        <h3>${b.business_name}</h3>
        <p>${b.description || "No description yet."}</p>
        <div class="mono" style="font-weight:600; color:var(--pine);">${money(b.total_profit)} profit</div>
      </div>
    `).join("");
  } catch (err) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">${err.message}</div>`;
  }
}

async function openBiz(id, name) {
  activeBizId = id;
  document.getElementById("bizDetail").style.display = "block";
  document.getElementById("bizEyebrow").textContent = "Business dashboard";
  document.getElementById("bizName").textContent = name;
  try {
    const b = await api(`/business/${id}`);
    document.getElementById("bizInvestment").textContent = money(b.performance.total_investment);
    document.getElementById("bizProfit").textContent = money(b.performance.total_profit);
    document.getElementById("bizExpense").textContent = money(b.performance.total_expense);
    document.getElementById("bizMembers").textContent = b.performance.member_count;

    const body = document.getElementById("txnBody");
    if (!b.transactions.length) {
      body.innerHTML = `<tr><td colspan="5" class="empty-state">No transactions logged yet.</td></tr>`;
    } else {
      body.innerHTML = b.transactions.map(t => `
        <tr>
          <td><span class="badge ${t.txn_type === 'expense' ? 'pending' : 'approved'}">${t.txn_type}</span></td>
          <td class="amount">${money(t.amount)}</td>
          <td>${t.note || "—"}</td>
          <td>${t.full_name}</td>
          <td class="mono">${new Date(t.txn_date).toLocaleDateString()}</td>
        </tr>
      `).join("");
    }
    document.getElementById("bizDetail").scrollIntoView({ behavior: "smooth" });
  } catch (err) {
    showToast(err.message, "error");
  }
}

const bizModal = document.getElementById("bizModal");
const pricingModal = document.getElementById("pricingModal");
const currentUser = getUser();

document.getElementById("openCreateBiz").addEventListener("click", () => {
  if (currentUser.role_name === "standard") {
    pricingModal.classList.add("open");
  } else {
    bizModal.classList.add("open");
  }
});
document.getElementById("closeBizModal").addEventListener("click", () => bizModal.classList.remove("open"));
document.getElementById("closePricingModal").addEventListener("click", () => pricingModal.classList.remove("open"));

async function requestUpgrade(plan) {
  const err = document.getElementById("pricingErr");
  err.style.display = "none";
  try {
    const data = await api("/business/upgrade-request", { method: "POST", body: JSON.stringify({ plan }) });
    pricingModal.classList.remove("open");
    showToast(data.message);
  } catch (e2) {
    err.textContent = e2.message;
    err.style.display = "block";
  }
}

document.getElementById("bizForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const err = document.getElementById("bizErr");
  err.style.display = "none";
  try {
    await api("/business", {
      method: "POST",
      body: JSON.stringify({
        business_name: document.getElementById("biz_name").value,
        description: document.getElementById("biz_desc").value,
      }),
    });
    bizModal.classList.remove("open");
    e.target.reset();
    loadBusinesses();
  } catch (e2) {
    err.textContent = e2.message.includes("Forbidden")
      ? "Only Premium Business users can launch a business. Ask an admin to upgrade your account."
      : e2.message;
    err.style.display = "block";
  }
});

const txnModal = document.getElementById("txnModal");
document.getElementById("openAddTxn").addEventListener("click", () => {
  if (!activeBizId) return showToast("Open a business first.", "error");
  txnModal.classList.add("open");
});
document.getElementById("closeTxnModal").addEventListener("click", () => txnModal.classList.remove("open"));
document.getElementById("txnForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const err = document.getElementById("txnErr");
  err.style.display = "none";
  try {
    await api(`/business/${activeBizId}/transaction`, {
      method: "POST",
      body: JSON.stringify({
        txn_type: document.getElementById("txn_type").value,
        amount: Number(document.getElementById("txn_amount").value),
        note: document.getElementById("txn_note").value,
      }),
    });
    txnModal.classList.remove("open");
    e.target.reset();
    openBiz(activeBizId, document.getElementById("bizName").textContent);
    loadBusinesses();
  } catch (e2) {
    err.textContent = e2.message;
    err.style.display = "block";
  }
});

loadBusinesses();
