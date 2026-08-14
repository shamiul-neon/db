requireAuth();
initNavUser();
renderSidebar("settings");
attachPasswordToggle("current_password");
attachPasswordToggle("new_password");
attachPasswordToggle("confirm_password");

async function loadProfile() {
  try {
    const me = await api("/auth/me");
    document.getElementById("full_name").value = me.full_name;
    document.getElementById("email").value = me.email;
    document.getElementById("phone_no").value = me.phone_no;
    document.getElementById("mb_provider").value = me.mobile_banking_provider;
    document.getElementById("mb_no").value = me.mobile_banking_no;
  } catch (err) {
    showToast(err.message, "error");
  }
}
loadProfile();

document.getElementById("profileForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const err = document.getElementById("profileErr");
  const ok = document.getElementById("profileOk");
  err.style.display = "none";
  ok.style.display = "none";
  try {
    const data = await api("/auth/profile", {
      method: "PATCH",
      body: JSON.stringify({
        full_name: document.getElementById("full_name").value.trim(),
        phone_no: document.getElementById("phone_no").value.trim(),
        mobile_banking_provider: document.getElementById("mb_provider").value,
        mobile_banking_no: document.getElementById("mb_no").value.trim(),
      }),
    });
    const user = getUser();
    user.full_name = data.user.full_name;
    setSession(getToken(), user);
    ok.textContent = "Profile updated successfully.";
    ok.style.display = "block";
    showToast("Profile updated");
  } catch (e2) {
    err.textContent = e2.message;
    err.style.display = "block";
  }
});

document.getElementById("pwForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const err = document.getElementById("pwErr");
  const ok = document.getElementById("pwOk");
  err.style.display = "none";
  ok.style.display = "none";
  const newPw = document.getElementById("new_password").value;
  const confirmPw = document.getElementById("confirm_password").value;
  if (newPw !== confirmPw) {
    err.textContent = "New password and confirmation do not match.";
    err.style.display = "block";
    return;
  }
  try {
    await api("/auth/password", {
      method: "PATCH",
      body: JSON.stringify({
        current_password: document.getElementById("current_password").value,
        new_password: newPw,
      }),
    });
    ok.textContent = "Password updated successfully.";
    ok.style.display = "block";
    e.target.reset();
    showToast("Password updated");
  } catch (e2) {
    err.textContent = e2.message;
    err.style.display = "block";
  }
});
