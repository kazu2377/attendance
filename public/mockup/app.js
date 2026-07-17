const appShell = document.getElementById("appShell");
const loginScreen = document.getElementById("loginScreen");
const loginForm = document.getElementById("loginForm");
const loginError = document.getElementById("loginError");
const modal = document.getElementById("confirmModal");
const toast = document.getElementById("toast");
const views = [...document.querySelectorAll("[data-view]")];
const viewLinks = [...document.querySelectorAll("[data-view-link]")];
const periodButtons = [...document.querySelectorAll(".period-button")];

const typeLabels = {
  absent: "欠席",
  late: "遅刻",
  early_leave: "早退",
  public_absence: "公欠",
};

const statusLabels = {
  submitted: "受付済み",
  confirmed: "確認済み",
  adjusted: "管理者修正",
  cancelled: "取消済み",
  public_pending: "公欠確認待ち",
  public_confirmed: "公欠確認済み",
  public_rejected: "公欠却下",
};

let currentView = "dashboard";
let currentRole = "student";
let dashboardData = null;

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || "処理に失敗しました。");
    error.status = response.status;
    throw error;
  }
  return data;
}

function showLogin() {
  appShell.hidden = true;
  loginScreen.hidden = false;
  loginError.hidden = true;
  document.body.style.paddingBottom = "0";
}

function showApp() {
  loginScreen.hidden = true;
  appShell.hidden = false;
  document.body.style.paddingBottom = "";
}

function showView(viewName) {
  if (viewName === "admin" && currentRole !== "admin") return;
  if (currentRole === "admin" && viewName !== "admin") return;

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

function selectedPeriods() {
  return periodButtons
    .filter((button) => button.classList.contains("is-selected"))
    .map((button) => Number(button.dataset.period));
}

function formatPeriodRange(periods) {
  if (!periods.length) return "未選択";
  if (periods.length === 1) return `${periods[0]}限`;
  const consecutive = periods.every(
    (value, index) => index === 0 || value === periods[index - 1] + 1,
  );
  return consecutive
    ? `${periods[0]}–${periods.at(-1)}限`
    : `${periods.join("・")}限`;
}

function conversionFor(type, count) {
  if (type === "public_absence") return 0;
  if (count === 0) return 0;
  return count >= 4 ? 1 : 0.5;
}

function formatDays(value) {
  const numeric = Number(value ?? 0);
  return Number.isInteger(numeric) ? String(numeric) : numeric.toFixed(1);
}

function updateConversion() {
  const type = document.getElementById("absenceType").value;
  const periods = selectedPeriods();
  const conversion = conversionFor(type, periods.length);
  document.getElementById("conversionValue").textContent =
    type === "public_absence" ? "対象外" : `${conversion.toFixed(1)}日`;
  document.getElementById("conversionFormula").textContent =
    type === "public_absence"
      ? "公欠は欠席日数に含めません"
      : `${periods.length}時限の欠席 = ${conversion.toFixed(1)}日`;
}

periodButtons.forEach((button) => {
  button.addEventListener("click", () => {
    button.classList.toggle("is-selected");
    updateConversion();
  });
});

document
  .getElementById("absenceType")
  .addEventListener("change", updateConversion);

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

function formatJapaneseDate(dateValue) {
  return new Intl.DateTimeFormat("ja-JP", {
    month: "numeric",
    day: "numeric",
    weekday: "short",
    timeZone: "Asia/Tokyo",
  }).format(new Date(`${dateValue}T00:00:00+09:00`));
}

function createCell(text, className = "") {
  const cell = document.createElement("td");
  cell.textContent = text;
  if (className) cell.className = className;
  return cell;
}

function createStatusBadge(status) {
  const badge = document.createElement("span");
  badge.className = "badge";
  if (status === "adjusted") badge.classList.add("badge-muted");
  if (status === "confirmed" || status === "public_confirmed") {
    badge.classList.add("badge-success");
  }
  badge.textContent = statusLabels[status] ?? status;
  return badge;
}

function renderReports(reports) {
  const recentRows = document.getElementById("recentRows");
  const historyRows = document.getElementById("historyRows");
  recentRows.replaceChildren();
  historyRows.replaceChildren();

  if (!reports.length) {
    const recentEmpty = document.createElement("tr");
    const recentCell = createCell("まだ届出はありません。");
    recentCell.colSpan = 5;
    recentEmpty.append(recentCell);
    recentRows.append(recentEmpty);

    const historyEmpty = document.createElement("tr");
    const historyCell = createCell("まだ届出はありません。");
    historyCell.colSpan = 6;
    historyEmpty.append(historyCell);
    historyRows.append(historyEmpty);
    return;
  }

  reports.slice(0, 3).forEach((report) => {
    const row = document.createElement("tr");
    const dateCell = document.createElement("td");
    const strong = document.createElement("strong");
    const small = document.createElement("small");
    strong.textContent = formatJapaneseDate(report.attendanceDate);
    small.textContent = report.reason;
    dateCell.append(strong, small);

    const statusCell = document.createElement("td");
    statusCell.append(createStatusBadge(report.status));
    row.append(
      dateCell,
      createCell(typeLabels[report.reportType] ?? report.reportType),
      createCell(formatPeriodRange(report.periods), "number"),
      createCell(
        report.reportType === "public_absence"
          ? "対象外"
          : `${formatDays(report.absenceDays)}日`,
        "number",
      ),
      statusCell,
    );
    recentRows.append(row);
  });

  reports.forEach((report) => {
    const row = document.createElement("tr");
    const typeLabel = typeLabels[report.reportType] ?? report.reportType;
    row.dataset.kind = typeLabel;
    const statusCell = document.createElement("td");
    statusCell.append(createStatusBadge(report.status));
    row.append(
      createCell(report.attendanceDate.replaceAll("-", "."), "number"),
      createCell(typeLabel),
      createCell(formatPeriodRange(report.periods), "number"),
      createCell(report.reason),
      createCell(
        report.reportType === "public_absence"
          ? "対象外"
          : `${formatDays(report.absenceDays)}日`,
        "number",
      ),
      statusCell,
    );
    historyRows.append(row);
  });
}

function setDateLimits(enrollment) {
  const input = document.getElementById("absenceDate");
  const today = new Date();
  const isoToday = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");
  const future = new Date(today);
  future.setDate(future.getDate() + 30);
  const futureIso = future.toISOString().slice(0, 10);
  const past = new Date(today);
  past.setDate(past.getDate() - 90);
  const pastIso = past.toISOString().slice(0, 10);

  input.min = enrollment.startDate > pastIso ? enrollment.startDate : pastIso;
  input.max = enrollment.endDate < futureIso ? enrollment.endDate : futureIso;
  input.value =
    isoToday >= input.min && isoToday <= input.max ? isoToday : input.min;
}

function applyDashboard(data) {
  dashboardData = data;
  currentRole = data.user.role;
  setText("profileName", data.user.displayName);
  setText("profileInitial", data.user.displayName.slice(0, 1));
  document.querySelectorAll(".admin-only").forEach((item) => {
    item.hidden = currentRole !== "admin";
  });
  showApp();

  if (currentRole === "admin") {
    showView("admin");
    return;
  }

  if (!data.enrollment) {
    setText("heroCourse", "訓練条件が未設定です");
    setText("heroRemaining", "管理者へ確認");
    showView("dashboard");
    return;
  }

  const { enrollment, summary, reports } = data;
  const actual = summary.actualAbsenceDays;
  const judged = summary.judgedAbsenceDays;
  const remaining = summary.remainingAbsenceDays;
  const limit = enrollment.absenceLimitDays;
  const percentage = limit > 0 ? Math.min(100, (actual / limit) * 100) : 0;

  setText(
    "heroCourse",
    `${enrollment.courseName}・${enrollment.durationMonths}か月`,
  );
  setText(
    "heroRemaining",
    summary.reachedWithdrawalLine ? "退校ライン到達" : `あと${formatDays(remaining)}日`,
  );
  setText(
    "heroExplanation",
    `現在の実欠席は${formatDays(actual)}日です。判定時は小数を切り上げ、${judged}日として計算されます。`,
  );
  setText("limitDays", `${formatDays(limit)}日`);
  setText("currentAbsence", formatDays(actual));
  setText("progressCaption", `${formatDays(actual)} / ${formatDays(limit)}日`);
  setText("progressPercent", `${Math.round(percentage)}%`);
  setText("judgedAbsence", `⌈ ${formatDays(actual)} ⌉ = ${judged}日`);
  setText("metricDuration", String(enrollment.durationMonths));
  setText("metricActual", formatDays(actual));
  setText("metricJudged", String(judged));
  setText("metricRemaining", formatDays(remaining));
  setText("requestRemaining", `${formatDays(remaining)}日`);

  const status = document.getElementById("attendanceStatus");
  status.replaceChildren(
    document.createElement("i"),
    document.createTextNode(
      summary.reachedWithdrawalLine ? "退校ライン到達" : "出席継続中",
    ),
  );
  status.classList.toggle("semantic-down", summary.reachedWithdrawalLine);

  const progress = document.getElementById("absenceProgress");
  progress.setAttribute("aria-valuemax", String(limit));
  progress.setAttribute("aria-valuenow", String(actual));
  document.getElementById("absenceProgressBar").style.width = `${percentage}%`;

  setText(
    "todayLabel",
    `${new Intl.DateTimeFormat("ja-JP", {
      dateStyle: "long",
      timeZone: "Asia/Tokyo",
    }).format(new Date())}・全6時限`,
  );
  setDateLimits(enrollment);
  renderReports(reports);
  showView(currentView === "admin" ? "dashboard" : currentView);
}

async function refreshDashboard() {
  const data = await api("/api/dashboard");
  applyDashboard(data);
}

async function bootstrap() {
  try {
    await refreshDashboard();
  } catch (error) {
    if (error.status === 401) {
      showLogin();
      return;
    }
    showLogin();
    loginError.textContent = error.message;
    loginError.hidden = false;
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submitButton = loginForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  loginError.hidden = true;

  try {
    const formData = new FormData(loginForm);
    await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        loginId: formData.get("studentId"),
        password: formData.get("password"),
      }),
    });
    currentView = "dashboard";
    await refreshDashboard();
  } catch (error) {
    loginError.textContent = error.message;
    loginError.hidden = false;
  } finally {
    submitButton.disabled = false;
  }
});

document.getElementById("logoutButton").addEventListener("click", async () => {
  try {
    await api("/api/auth/logout", {
      method: "POST",
      body: "{}",
    });
  } finally {
    dashboardData = null;
    showLogin();
  }
});

document.getElementById("togglePassword").addEventListener("click", () => {
  const password = document.getElementById("passwordInput");
  const showing = password.type === "text";
  password.type = showing ? "password" : "text";
  document.getElementById("togglePassword").textContent = showing
    ? "表示"
    : "隠す";
});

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
  setText("summaryDate", dateValue.replaceAll("-", "."));
  setText("summaryType", typeLabels[type]);
  setText("summaryPeriods", formatPeriodRange(periods));
  setText(
    "summaryConversion",
    type === "public_absence" ? "対象外" : `${conversion.toFixed(1)}日`,
  );
  modal.hidden = false;
  document.body.style.overflow = "hidden";
  modal.querySelector("[data-close-modal]").focus();
});

function closeModal() {
  modal.hidden = true;
  document.body.style.overflow = "";
}

document.querySelectorAll("[data-close-modal]").forEach((button) => {
  button.addEventListener("click", closeModal);
});

modal.addEventListener("click", (event) => {
  if (event.target === modal) closeModal();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !modal.hidden) closeModal();
});

function showToast(title, message) {
  toast.querySelector("strong").textContent = title;
  toast.querySelector("small").textContent = message;
  toast.hidden = false;
  window.setTimeout(() => {
    toast.hidden = true;
  }, 4200);
}

document.getElementById("finalSubmit").addEventListener("click", async () => {
  const button = document.getElementById("finalSubmit");
  button.disabled = true;

  try {
    await api("/api/reports", {
      method: "POST",
      body: JSON.stringify({
        attendanceDate: document.getElementById("absenceDate").value,
        reportType: document.getElementById("absenceType").value,
        periods: selectedPeriods(),
        reason: document.getElementById("absenceReason").value,
        note: document.getElementById("absenceNote").value,
      }),
    });
    closeModal();
    await refreshDashboard();
    showView("history");
    showToast("欠席届を提出しました", "Supabaseへ保存されました。");
  } catch (error) {
    alert(error.message);
  } finally {
    button.disabled = false;
  }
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

document
  .getElementById("historySearch")
  .addEventListener("input", filterHistory);
document
  .getElementById("historyFilter")
  .addEventListener("change", filterHistory);

document.querySelectorAll(".admin-edit, .admin-approve, .admin-review").forEach(
  (button) => {
    button.addEventListener("click", () => {
      showToast(
        "管理操作は次の実装段階です",
        "生徒アカウントからはこの画面へアクセスできません。",
      );
    });
  },
);

const trainingForm = document.getElementById("trainingSettingsForm");
const trainingFields = ["courseName", "courseDuration", "absenceLimit"];

function updateTrainingSummary() {
  const course =
    document.getElementById("courseName").value || "コース未設定";
  const duration = document.getElementById("courseDuration").value;
  const limit = document.getElementById("absenceLimit").value;
  setText("settingsSummary", `${course}・${duration}・上限${limit}日`);
}

trainingFields.forEach((id) => {
  document.getElementById(id).addEventListener("input", updateTrainingSummary);
  document.getElementById(id).addEventListener("change", updateTrainingSummary);
});

trainingForm.addEventListener("submit", (event) => {
  event.preventDefault();
  showToast(
    "管理設定は次の実装段階です",
    "現在は生徒のログイン・提出・集計まで実データに接続済みです。",
  );
});

updateConversion();
bootstrap();
