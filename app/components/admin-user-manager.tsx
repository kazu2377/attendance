"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminInterventionChecklist } from "@/app/components/admin-intervention-checklist";
import { formatDays } from "@/lib/attendance/display";
import type { AdminCourse, AdminStudent } from "@/lib/dashboard/admin";

type UserAction =
  | "edit_enrollment"
  | "suspend"
  | "graduate"
  | "withdraw"
  | "reset_password";

function actionTitle(action: UserAction) {
  return {
    edit_enrollment: "訓練条件を変更する",
    suspend: "受講生を利用停止する",
    graduate: "受講生を修了にする",
    withdraw: "受講生を退校にする",
    reset_password: "パスワードを再設定する",
  }[action];
}

function actionNote(action: UserAction) {
  return {
    edit_enrollment:
      "変更内容は現在の訓練条件に反映され、変更前後の値と変更理由が監査ログに保存されます。既存の届出が期間外になる変更はできません。",
    suspend:
      "利用停止すると、この受講生はログインできなくなり、現在有効な全セッションが即時失効します。",
    graduate:
      "修了にすると、この受講生はログインできなくなり、現在有効な全セッションが即時失効します。",
    withdraw:
      "退校にすると、この受講生はログインできなくなり、現在有効な全セッションが即時失効します。",
    reset_password:
      "新しいパスワードを設定します。対象の全セッションは失効し、次回ログイン時に本人のパスワード変更が必要になります。",
  }[action];
}

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    active: "利用中",
    suspended: "利用停止",
    graduated: "修了",
    withdrawn: "退校",
  };
  return labels[status] ?? status;
}

export function AdminUserManager({
  students,
  courses,
}: {
  students: AdminStudent[];
  courses: AdminCourse[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<AdminStudent | null>(null);
  const [action, setAction] = useState<UserAction | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [courseId, setCourseId] = useState("");
  const [durationMonths, setDurationMonths] = useState(1);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [absenceLimitDays, setAbsenceLimitDays] = useState(0.5);
  const [changeReason, setChangeReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function openAction(student: AdminStudent, nextAction: UserAction) {
    setSelected(student);
    setAction(nextAction);
    setNewPassword("");
    setError("");
  }

  function openEnrollmentEdit(student: AdminStudent) {
    if (
      !student.enrollmentId ||
      !student.courseId ||
      !student.durationMonths ||
      !student.startDate ||
      !student.endDate ||
      student.absenceLimitDays === null ||
      !student.enrollmentUpdatedAt
    ) {
      setMessage("");
      setError("この受講生には変更できる訓練条件がありません。");
      return;
    }
    setSelected(student);
    setAction("edit_enrollment");
    setCourseId(student.courseId);
    setDurationMonths(student.durationMonths);
    setStartDate(student.startDate);
    setEndDate(student.endDate);
    setAbsenceLimitDays(student.absenceLimitDays);
    setChangeReason("");
    setNewPassword("");
    setError("");
  }

  function closeDialog() {
    if (pending) return;
    setSelected(null);
    setAction(null);
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !action) return;

    setPending(true);
    setError("");
    setMessage("");
    try {
      if (action === "edit_enrollment" && !selected.enrollmentId) {
        throw new Error("変更できる訓練条件がありません。");
      }
      const editingEnrollment = action === "edit_enrollment";
      const response = await fetch(
        editingEnrollment
          ? `/api/admin/enrollments/${selected.enrollmentId}`
          : "/api/admin/users",
        {
        method: editingEnrollment ? "PATCH" : "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingEnrollment
            ? {
                targetUserId: selected.id,
                courseId,
                durationMonths,
                startDate,
                endDate,
                absenceLimitDays,
                changeReason,
                expectedUpdatedAt: selected.enrollmentUpdatedAt,
              }
            : {
                targetUserId: selected.id,
                action,
                ...(action === "reset_password" ? { newPassword } : {}),
              },
        ),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data.error === "string"
            ? data.error
            : "操作を完了できませんでした。",
        );
      }
      setMessage(
        typeof data.message === "string"
          ? data.message
          : "操作を完了しました。",
      );
      setSelected(null);
      setAction(null);
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "操作を完了できませんでした。",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      {message ? (
        <p className="page-message" role="status">
          {message}
        </p>
      ) : null}
      <div className="student-admin-list">
        {students.length === 0 ? (
          <div className="empty-admin-row">登録済みの受講生はいません。</div>
        ) : (
          students.map((student) => {
            const hasUnhandledIntervention = student.interventions.some(
              (item) => item.reached && !item.handled,
            );
            return (
              <article
                className={
                  student.reachedWithdrawalLine
                    ? "danger-row"
                    : hasUnhandledIntervention
                      ? "warning-row"
                      : undefined
                }
                key={student.id}
              >
              <div className="student-cell">
                <span className="student-avatar">
                  {student.displayName.slice(0, 1)}
                </span>
                <p>
                  <strong>{student.displayName}</strong>
                  <small>{student.loginId}</small>
                </p>
              </div>
              <div>
                <span className="row-label">コース</span>
                <strong>{student.courseName ?? "訓練条件未設定"}</strong>
                {student.durationMonths ? (
                  <small className="course-caption">
                    {student.durationMonths}か月
                  </small>
                ) : null}
              </div>
              <div>
                <span className="row-label">訓練期間</span>
                <strong>
                  {student.startDate && student.endDate
                    ? `${student.startDate} 〜 ${student.endDate}`
                    : "—"}
                </strong>
              </div>
              <div>
                <span className="row-label">欠席</span>
                <strong className="number">
                  {formatDays(student.actualAbsenceDays)} /{" "}
                  {student.absenceLimitDays === null
                    ? "—"
                    : formatDays(student.absenceLimitDays)}
                  日
                </strong>
                <small className="course-caption">
                  切り上げ時 {student.judgedAbsenceDays}日
                </small>
              </div>
              <span
                className={`badge ${
                  student.status === "active" ? "badge-success" : "badge-muted"
                }`}
              >
                {statusLabel(student.status)}
              </span>
              <AdminInterventionChecklist student={student} />
              <div className="row-actions admin-action-grid">
                {student.enrollmentId ? (
                  <button
                    className="button button-secondary"
                    type="button"
                    onClick={() => openEnrollmentEdit(student)}
                  >
                    訓練条件を変更
                  </button>
                ) : null}
                {student.status === "active" ? (
                  <>
                    <button
                      className="button button-secondary"
                      type="button"
                      onClick={() => openAction(student, "suspend")}
                    >
                      利用停止
                    </button>
                    <button
                      className="button button-secondary"
                      type="button"
                      onClick={() => openAction(student, "graduate")}
                    >
                      修了
                    </button>
                    <button
                      className="button button-secondary button-danger"
                      type="button"
                      onClick={() => openAction(student, "withdraw")}
                    >
                      退校
                    </button>
                  </>
                ) : null}
                <button
                  className="button button-secondary"
                  type="button"
                  onClick={() => openAction(student, "reset_password")}
                >
                  パスワード再設定
                </button>
              </div>
              </article>
            );
          })
        )}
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
            aria-labelledby="user-management-title"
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
            <h2 id="user-management-title">{actionTitle(action)}</h2>
            <div className="management-target">
              <strong>{selected.displayName}</strong>
              <span>
                {selected.loginId}・{statusLabel(selected.status)}
              </span>
            </div>
            {action === "edit_enrollment" ? (
              <div className="management-fields">
                <label>
                  コース
                  <select
                    value={courseId}
                    onChange={(event) => setCourseId(event.target.value)}
                    required
                  >
                    {selected.courseId &&
                    !courses.some((course) => course.id === selected.courseId) ? (
                      <option value={selected.courseId}>
                        {selected.courseName ?? "現在のコース"}（利用停止中）
                      </option>
                    ) : null}
                    {courses.map((course) => (
                      <option value={course.id} key={course.id}>
                        {course.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="field-grid">
                  <label>
                    訓練期間（月）
                    <input
                      type="number"
                      min={1}
                      max={60}
                      step={1}
                      value={durationMonths}
                      onChange={(event) =>
                        setDurationMonths(Number(event.target.value))
                      }
                      required
                    />
                  </label>
                  <label>
                    欠席上限（日）
                    <input
                      type="number"
                      min={0.5}
                      max={366}
                      step={0.5}
                      value={absenceLimitDays}
                      onChange={(event) =>
                        setAbsenceLimitDays(Number(event.target.value))
                      }
                      required
                    />
                  </label>
                </div>
                <div className="field-grid">
                  <label>
                    訓練開始日
                    <input
                      type="date"
                      value={startDate}
                      max={endDate}
                      onChange={(event) => setStartDate(event.target.value)}
                      required
                    />
                  </label>
                  <label>
                    訓練終了日
                    <input
                      type="date"
                      value={endDate}
                      min={startDate}
                      onChange={(event) => setEndDate(event.target.value)}
                      required
                    />
                  </label>
                </div>
                <label>
                  変更理由
                  <textarea
                    value={changeReason}
                    minLength={1}
                    maxLength={500}
                    rows={3}
                    onChange={(event) => setChangeReason(event.target.value)}
                    placeholder="例: 訓練日程の変更に伴う期間延長"
                    required
                  />
                </label>
              </div>
            ) : action === "reset_password" ? (
              <label className="management-reason">
                新しいパスワード
                <input
                  type="text"
                  value={newPassword}
                  minLength={10}
                  maxLength={200}
                  autoComplete="off"
                  onChange={(event) => setNewPassword(event.target.value)}
                  placeholder="10文字以上・英字と数字を含む"
                  required
                />
              </label>
            ) : null}
            <p className="rule-note">{actionNote(action)}</p>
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
                  action === "withdraw"
                    ? "button-danger-solid"
                    : "button-primary"
                }`}
                type="submit"
                disabled={pending}
              >
                {pending
                  ? "処理中…"
                  : action === "edit_enrollment"
                    ? "変更を保存"
                    : "実行する"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}
