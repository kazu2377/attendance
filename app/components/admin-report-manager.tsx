"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  formatDays,
  formatPeriods,
  reportStatusLabels,
  reportTypeLabels,
} from "@/lib/attendance/display";
import type { AdminReport } from "@/lib/dashboard/admin";

type ManagementAction =
  | "confirm"
  | "confirm_public"
  | "reject_public"
  | "adjust"
  | "cancel";

const PAGE_SIZE = 10;

function actionTitle(action: ManagementAction) {
  return {
    confirm: "届出を確認済みにする",
    confirm_public: "公欠を承認する",
    reject_public: "公欠を却下する",
    adjust: "届出を修正する",
    cancel: "届出を取り消す",
  }[action];
}

function defaultChangeReason(action: ManagementAction) {
  return {
    confirm: "届出内容を確認",
    confirm_public: "公欠として確認",
    reject_public: "",
    adjust: "",
    cancel: "",
  }[action];
}

export function AdminReportManager({ reports }: { reports: AdminReport[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AdminReport | null>(null);
  const [action, setAction] = useState<ManagementAction | null>(null);
  const [attendanceDate, setAttendanceDate] = useState("");
  const [reportType, setReportType] = useState("absent");
  const [periods, setPeriods] = useState<number[]>([]);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [changeReason, setChangeReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const filteredReports = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("ja");
    return reports.filter((report) => {
      const matchesQuery =
        normalized.length === 0 ||
        `${report.studentName} ${report.loginId} ${report.reason} ${
          report.note ?? ""
        }`
          .toLocaleLowerCase("ja")
          .includes(normalized);
      const matchesType =
        typeFilter === "all" || report.reportType === typeFilter;
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "pending" &&
          ["submitted", "public_pending"].includes(report.status)) ||
        (statusFilter === "completed" &&
          [
            "confirmed",
            "adjusted",
            "public_confirmed",
            "public_rejected",
          ].includes(report.status)) ||
        (statusFilter === "cancelled" && report.status === "cancelled");
      return matchesQuery && matchesType && matchesStatus;
    });
  }, [query, reports, statusFilter, typeFilter]);

  const pageCount = Math.max(1, Math.ceil(filteredReports.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visibleReports = filteredReports.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  function updateFilters(update: () => void) {
    update();
    setPage(1);
  }

  function openAction(report: AdminReport, nextAction: ManagementAction) {
    setSelected(report);
    setAction(nextAction);
    setAttendanceDate(report.attendanceDate);
    setReportType(report.reportType);
    setPeriods(report.periods);
    setReason(report.reason);
    setNote(report.note ?? "");
    setChangeReason(defaultChangeReason(nextAction));
    setError("");
  }

  function closeDialog() {
    if (pending) return;
    setSelected(null);
    setAction(null);
    setError("");
  }

  function togglePeriod(period: number) {
    setPeriods((current) =>
      current.includes(period)
        ? current.filter((value) => value !== period)
        : [...current, period].sort((left, right) => left - right),
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !action) return;

    setPending(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/reports/actions", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportId: selected.id,
          action,
          changeReason,
          ...(action === "adjust"
            ? { attendanceDate, reportType, periods, reason, note }
            : {}),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data.error === "string"
            ? data.error
            : "管理操作を完了できませんでした。",
        );
      }
      setMessage(
        typeof data.message === "string"
          ? data.message
          : "管理操作を完了しました。",
      );
      setSelected(null);
      setAction(null);
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "管理操作を完了できませんでした。",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className="admin-filter-panel">
        <div className="search-wrap admin-search">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            value={query}
            onChange={(event) =>
              updateFilters(() => setQuery(event.target.value))
            }
            placeholder="氏名・ID・理由で検索"
          />
        </div>
        <select
          aria-label="届出区分"
          value={typeFilter}
          onChange={(event) =>
            updateFilters(() => setTypeFilter(event.target.value))
          }
        >
          <option value="all">すべての区分</option>
          <option value="absent">欠席</option>
          <option value="late">遅刻</option>
          <option value="early_leave">早退</option>
          <option value="public_absence">公欠</option>
        </select>
        <select
          aria-label="届出状態"
          value={statusFilter}
          onChange={(event) =>
            updateFilters(() => setStatusFilter(event.target.value))
          }
        >
          <option value="all">すべての状態</option>
          <option value="pending">確認待ち</option>
          <option value="completed">処理済み</option>
          <option value="cancelled">取消済み</option>
        </select>
      </div>
      {message ? (
        <p className="admin-message" role="status">
          {message}
        </p>
      ) : null}
      <div className="admin-list">
        {visibleReports.length === 0 ? (
          <div className="empty-admin-row">
            条件に一致する届出はありません。
          </div>
        ) : (
          visibleReports.map((report) => (
            <article
              className={`admin-row${
                report.reachedWithdrawalLine ? " danger-row" : ""
              }`}
              key={report.id}
            >
              <div className="student-cell">
                <span className="student-avatar">
                  {report.studentName.slice(0, 1)}
                </span>
                <p>
                  <strong>{report.studentName}</strong>
                  <small>{report.loginId}</small>
                </p>
              </div>
              <div>
                <span className="row-label">届出</span>
                <strong>
                  {report.attendanceDate}・
                  {reportTypeLabels[report.reportType] ?? report.reportType}・
                  {formatPeriods(report.periods)}
                </strong>
                <small className="course-caption">
                  {report.reason}・
                  {reportStatusLabels[report.status] ?? report.status}
                </small>
              </div>
              <div>
                <span className="row-label">実欠席</span>
                <strong className="number">
                  {formatDays(report.actualAbsenceDays)}日
                </strong>
              </div>
              <div>
                <span className="row-label">判定</span>
                <strong
                  className={`number${
                    report.reachedWithdrawalLine ? " semantic-down" : ""
                  }`}
                >
                  {report.judgedAbsenceDays} /{" "}
                  {formatDays(report.absenceLimitDays)}日
                </strong>
              </div>
              <div className="row-actions admin-action-grid">
                {report.status === "submitted" &&
                report.reportType !== "public_absence" ? (
                  <button
                    className="button button-primary"
                    type="button"
                    onClick={() => openAction(report, "confirm")}
                  >
                    確認済み
                  </button>
                ) : null}
                {report.status === "public_pending" ? (
                  <>
                    <button
                      className="button button-primary"
                      type="button"
                      onClick={() => openAction(report, "confirm_public")}
                    >
                      公欠承認
                    </button>
                    <button
                      className="button button-secondary"
                      type="button"
                      onClick={() => openAction(report, "reject_public")}
                    >
                      却下
                    </button>
                  </>
                ) : null}
                {report.status !== "cancelled" ? (
                  <>
                    <button
                      className="button button-secondary"
                      type="button"
                      onClick={() => openAction(report, "adjust")}
                    >
                      修正
                    </button>
                    <button
                      className="button button-secondary button-danger"
                      type="button"
                      onClick={() => openAction(report, "cancel")}
                    >
                      取消
                    </button>
                  </>
                ) : (
                  <span className="badge badge-muted">操作不可</span>
                )}
              </div>
            </article>
          ))
        )}
      </div>
      <div className="admin-pagination" aria-label="届出一覧のページ">
        <span>
          {filteredReports.length}件中{" "}
          {filteredReports.length === 0
            ? 0
            : (currentPage - 1) * PAGE_SIZE + 1}
          〜{Math.min(currentPage * PAGE_SIZE, filteredReports.length)}件
        </span>
        <div>
          <button
            className="button button-secondary"
            type="button"
            disabled={currentPage <= 1}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
          >
            前へ
          </button>
          <span className="number">
            {currentPage} / {pageCount}
          </span>
          <button
            className="button button-secondary"
            type="button"
            disabled={currentPage >= pageCount}
            onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
          >
            次へ
          </button>
        </div>
      </div>
      {selected && action ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDialog();
          }}
        >
          <form
            className="modal admin-management-modal"
            onSubmit={submit}
            aria-labelledby="management-title"
          >
            <button
              className="modal-close"
              type="button"
              aria-label="閉じる"
              disabled={pending}
              onClick={closeDialog}
            >
              ×
            </button>
            <span className="eyebrow">ADMIN ACTION</span>
            <h2 id="management-title">{actionTitle(action)}</h2>
            <div className="management-target">
              <strong>{selected.studentName}</strong>
              <span>
                {selected.attendanceDate}・
                {reportTypeLabels[selected.reportType] ?? selected.reportType}・
                {formatPeriods(selected.periods)}
              </span>
            </div>
            {action === "adjust" ? (
              <div className="management-fields">
                <div className="field-grid">
                  <label>
                    対象日
                    <input
                      type="date"
                      value={attendanceDate}
                      onChange={(event) =>
                        setAttendanceDate(event.target.value)
                      }
                      required
                    />
                  </label>
                  <label>
                    区分
                    <select
                      value={reportType}
                      onChange={(event) => setReportType(event.target.value)}
                      required
                    >
                      <option value="absent">欠席</option>
                      <option value="late">遅刻</option>
                      <option value="early_leave">早退</option>
                      <option value="public_absence">公欠</option>
                    </select>
                  </label>
                </div>
                <label>
                  対象時限
                  <span className="period-grid compact-period-grid">
                    {[1, 2, 3, 4, 5, 6].map((period) => (
                      <button
                        key={period}
                        className={`period-button${
                          periods.includes(period) ? " is-selected" : ""
                        }`}
                        type="button"
                        aria-pressed={periods.includes(period)}
                        onClick={() => togglePeriod(period)}
                      >
                        <strong>{period}</strong>
                        <span>時限</span>
                      </button>
                    ))}
                  </span>
                </label>
                <label>
                  理由
                  <input
                    value={reason}
                    maxLength={100}
                    onChange={(event) => setReason(event.target.value)}
                    required
                  />
                </label>
                <label>
                  備考
                  <textarea
                    rows={3}
                    value={note}
                    maxLength={500}
                    onChange={(event) => setNote(event.target.value)}
                  />
                </label>
              </div>
            ) : null}
            <label className="management-reason">
              {action === "confirm" || action === "confirm_public"
                ? "確認記録"
                : "変更理由"}
              <textarea
                rows={3}
                value={changeReason}
                maxLength={500}
                onChange={(event) => setChangeReason(event.target.value)}
                placeholder="監査履歴へ保存する理由を入力してください。"
                required
              />
            </label>
            {action === "reject_public" ? (
              <p className="rule-note">
                公欠を却下すると、通常の欠席として欠席日数へ加算されます。
              </p>
            ) : null}
            {action === "cancel" ? (
              <p className="rule-note">
                届出は削除せず、取消済みとして履歴に残ります。
              </p>
            ) : null}
            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="modal-actions">
              <button
                className="button button-secondary"
                type="button"
                disabled={pending}
                onClick={closeDialog}
              >
                戻る
              </button>
              <button
                className={`button ${
                  action === "cancel" || action === "reject_public"
                    ? "button-danger-solid"
                    : "button-primary"
                }`}
                type="submit"
                disabled={pending}
              >
                {pending ? "処理中…" : "実行する"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}
