"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { formatDays } from "@/lib/attendance/display";
import { absenceWarningLevels } from "@/lib/attendance/warnings";
import type {
  AdminIntervention,
  AdminStudent,
} from "@/lib/dashboard/admin";

const labelByStage = new Map(
  absenceWarningLevels.map((level) => [level.key, level]),
);

export function AdminInterventionChecklist({
  student,
}: {
  student: AdminStudent;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<AdminIntervention | null>(null);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const reached = student.interventions.filter((item) => item.reached);

  if (!student.enrollmentId || reached.length === 0) {
    return null;
  }

  const desiredAction = selected?.handled ? "reopen" : "complete";
  const unhandledCount = reached.filter((item) => !item.handled).length;

  function open(item: AdminIntervention) {
    setSelected(item);
    setNote("");
    setError("");
    setMessage("");
  }

  function close() {
    if (pending) return;
    setSelected(null);
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !student.enrollmentId) return;

    setPending(true);
    setError("");
    try {
      const response = await fetch(
        `/api/admin/enrollments/${student.enrollmentId}/interventions`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            targetUserId: student.id,
            stage: selected.stage,
            action: desiredAction,
            note,
          }),
        },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data.error === "string"
            ? data.error
            : "対応状況を保存できませんでした。",
        );
      }

      setMessage(
        typeof data.message === "string"
          ? data.message
          : "対応状況を保存しました。",
      );
      setSelected(null);
      setNote("");
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "対応状況を保存できませんでした。",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="intervention-panel" aria-label="欠席警告への対応状況">
      <div className="intervention-heading">
        <div>
          <span className="row-label">欠席警告と管理者対応</span>
          <strong>
            {unhandledCount > 0
              ? `${unhandledCount}件の対応が必要です`
              : "到達済みの警告はすべて対応済みです"}
          </strong>
        </div>
        <span
          className={`badge ${
            unhandledCount > 0 ? "intervention-pending" : "badge-success"
          }`}
        >
          {unhandledCount > 0 ? "未対応あり" : "対応済み"}
        </span>
      </div>
      {message ? (
        <p className="intervention-message" role="status">
          {message}
        </p>
      ) : null}
      <div className="intervention-checks">
        {reached.map((item) => {
          const level = labelByStage.get(item.stage);
          return (
            <label className="intervention-check" key={item.stage}>
              <input
                type="checkbox"
                checked={item.handled}
                onChange={() => open(item)}
              />
              <span>
                <strong>{level?.actionLabel ?? item.stage}</strong>
                <small>
                  {item.thresholdPercent}%・
                  {formatDays(item.thresholdAbsenceDays)}日以上
                  {item.handledAt
                    ? `／${item.handledByName ?? "管理者"}が${new Intl.DateTimeFormat(
                        "ja-JP",
                        {
                          dateStyle: "short",
                          timeZone: "Asia/Tokyo",
                        },
                      ).format(new Date(item.handledAt))}に対応`
                    : ""}
                </small>
              </span>
            </label>
          );
        })}
      </div>

      {selected ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <form
            className="modal intervention-modal"
            onSubmit={submit}
            aria-labelledby="intervention-modal-title"
          >
            <button
              className="modal-close"
              type="button"
              aria-label="閉じる"
              disabled={pending}
              onClick={close}
            >
              ×
            </button>
            <span className="eyebrow">ATTENDANCE ACTION</span>
            <h2 id="intervention-modal-title">
              {selected.handled ? "対応済みを解除" : "管理者対応を記録"}
            </h2>
            <div className="management-target">
              <strong>{student.displayName}</strong>
              <span>
                {labelByStage.get(selected.stage)?.shortLabel ?? selected.stage}
                ・基準{formatDays(selected.thresholdAbsenceDays)}日
              </span>
            </div>
            <label className="management-reason">
              {selected.handled ? "解除理由" : "対応内容"}
              <textarea
                value={note}
                minLength={1}
                maxLength={500}
                rows={4}
                onChange={(event) => setNote(event.target.value)}
                placeholder={
                  selected.handled
                    ? "例: 記録内容を訂正するため"
                    : "例: 本人へ告知し、今後の出席予定を確認"
                }
                required
              />
            </label>
            <p className="rule-note">
              記録は監査履歴へ保存されます。欠席日数または欠席上限が変わった場合は、現在の状況に対する再確認が必要になります。
            </p>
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
                onClick={close}
              >
                戻る
              </button>
              <button
                className="button button-primary"
                type="submit"
                disabled={pending}
              >
                {pending
                  ? "保存中…"
                  : selected.handled
                    ? "未対応に戻す"
                    : "対応済みにする"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </section>
  );
}
