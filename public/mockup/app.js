const appShell = document.getElementById("appShell");
const loginScreen = document.getElementById("loginScreen");
const modal = document.getElementById("confirmModal");
const toast = document.getElementById("toast");
const views = [...document.querySelectorAll("[data-view]")];
const viewLinks = [...document.querySelectorAll("[data-view-link]")];
const roleOptions = [...document.querySelectorAll("[data-role]")];
const periodButtons = [...document.querySelectorAll(".period-button")];

let currentView = "dashboard";
let currentRole = "student";

function showView(viewName) {
  if (viewName === "admin" && currentRole !== "admin") return;
  currentView = viewName;
  views.forEach((view) => {
    const isCurrent = view.dataset.view === viewName;
    view.hidden = !isCurrent;
    view.classList.toggle("is-visible", isCurrent);
  });
  viewLinks.forEach((link) => {
    link.classList.toggle("is-active", link.dataset.viewLink === viewName);
  });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

viewLinks.forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    showView(link.dataset.viewLink);
  });
});

roleOptions.forEach((option) => {
  option.addEventListener("click", () => {
    currentRole = option.dataset.role;
    roleOptions.forEach((item) => item.classList.toggle("is-active", item === option));
    document.querySelectorAll(".admin-only").forEach((item) => {
      item.hidden = currentRole !== "admin";
    });
    document.querySelector(".profile-name").textContent =
      currentRole === "admin" ? "管理者 鈴木" : "山田 太郎";
    document.querySelector(".avatar-button > span:first-child").textContent =
      currentRole === "admin" ? "管" : "山";
    if (currentRole === "admin") {
      showView("admin");
    } else if (currentView === "admin") {
      showView("dashboard");
    }
  });
});

function selectedPeriods() {
  return periodButtons
    .filter((button) => button.classList.contains("is-selected"))
    .map((button) => Number(button.dataset.period));
}

function formatPeriodRange(periods) {
  if (!periods.length) return "未選択";
  if (periods.length === 1) return `${periods[0]}限`;
  const consecutive = periods.every((value, index) => index === 0 || value === periods[index - 1] + 1);
  return consecutive ? `${periods[0]}–${periods.at(-1)}限` : `${periods.join("・")}限`;
}

function conversionFor(type, count) {
  if (type === "公欠") return 0;
  if (count === 0) return 0;
  return count >= 4 ? 1 : 0.5;
}

function updateConversion() {
  const type = document.getElementById("absenceType").value;
  const periods = selectedPeriods();
  const conversion = conversionFor(type, periods.length);
  document.getElementById("conversionValue").textContent =
    type === "公欠" ? "対象外" : `${conversion.toFixed(1)}日`;
  document.getElementById("conversionFormula").textContent =
    type === "公欠"
      ? "公欠は欠席日数に含めません"
      : `${periods.length}時限の欠席 = ${conversion.toFixed(1)}日`;
}

periodButtons.forEach((button) => {
  button.addEventListener("click", () => {
    button.classList.toggle("is-selected");
    updateConversion();
  });
});

document.getElementById("absenceType").addEventListener("change", updateConversion);

document.getElementById("absenceForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const periods = selectedPeriods();
  if (!periods.length) {
    periodButtons[0].focus();
    alert("対象時限を1つ以上選択してください。");
    return;
  }
  const dateValue = document.getElementById("absenceDate").value;
  const type = document.getElementById("absenceType").value;
  const conversion = conversionFor(type, periods.length);
  document.getElementById("summaryDate").textContent = dateValue.replaceAll("-", ".");
  document.getElementById("summaryType").textContent = type;
  document.getElementById("summaryPeriods").textContent = formatPeriodRange(periods);
  document.getElementById("summaryConversion").textContent =
    type === "公欠" ? "対象外" : `${conversion.toFixed(1)}日`;
  modal.hidden = false;
  document.body.style.overflow = "hidden";
  modal.querySelector("[data-close-modal]").focus();
});

document.querySelectorAll("[data-close-modal]").forEach((button) => {
  button.addEventListener("click", () => {
    modal.hidden = true;
    document.body.style.overflow = "";
  });
});

modal.addEventListener("click", (event) => {
  if (event.target === modal) {
    modal.hidden = true;
    document.body.style.overflow = "";
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !modal.hidden) {
    modal.hidden = true;
    document.body.style.overflow = "";
  }
});

document.getElementById("finalSubmit").addEventListener("click", () => {
  modal.hidden = true;
  document.body.style.overflow = "";
  toast.hidden = false;
  setTimeout(() => {
    toast.hidden = true;
  }, 4200);
  showView("history");
});

function filterHistory() {
  const query = document.getElementById("historySearch").value.toLowerCase();
  const kind = document.getElementById("historyFilter").value;
  document.querySelectorAll("#historyRows tr").forEach((row) => {
    const matchesQuery = row.textContent.toLowerCase().includes(query);
    const matchesKind = kind === "all" || row.dataset.kind === kind;
    row.hidden = !(matchesQuery && matchesKind);
  });
}

document.getElementById("historySearch").addEventListener("input", filterHistory);
document.getElementById("historyFilter").addEventListener("change", filterHistory);

document.getElementById("logoutButton").addEventListener("click", () => {
  appShell.hidden = true;
  loginScreen.hidden = false;
  document.body.style.paddingBottom = "0";
});

document.getElementById("loginForm").addEventListener("submit", (event) => {
  event.preventDefault();
  loginScreen.hidden = true;
  appShell.hidden = false;
  document.body.style.paddingBottom = "";
  showView("dashboard");
});

document.getElementById("togglePassword").addEventListener("click", () => {
  const password = document.getElementById("passwordInput");
  const showing = password.type === "text";
  password.type = showing ? "password" : "text";
  document.getElementById("togglePassword").textContent = showing ? "表示" : "隠す";
});

document.querySelectorAll(".admin-edit, .admin-approve, .admin-review").forEach((button) => {
  button.addEventListener("click", () => {
    toast.querySelector("strong").textContent = "管理操作のデモです";
    toast.querySelector("small").textContent = "本実装ではサーバー側で権限を再確認します。";
    toast.hidden = false;
    setTimeout(() => {
      toast.hidden = true;
    }, 3400);
  });
});

const trainingForm = document.getElementById("trainingSettingsForm");
const trainingFields = ["courseName", "courseDuration", "absenceLimit"];

function updateTrainingSummary() {
  const course = document.getElementById("courseName").value || "コース未設定";
  const duration = document.getElementById("courseDuration").value;
  const limit = document.getElementById("absenceLimit").value;
  document.getElementById("settingsSummary").textContent =
    `${course}・${duration}・上限${limit}日`;
}

trainingFields.forEach((id) => {
  document.getElementById(id).addEventListener("input", updateTrainingSummary);
  document.getElementById(id).addEventListener("change", updateTrainingSummary);
});

trainingForm.addEventListener("submit", (event) => {
  event.preventDefault();
  toast.querySelector("strong").textContent = "訓練条件を保存しました";
  toast.querySelector("small").textContent = "残り日数と判定基準に反映されます。";
  toast.hidden = false;
  setTimeout(() => {
    toast.hidden = true;
  }, 3400);
});
