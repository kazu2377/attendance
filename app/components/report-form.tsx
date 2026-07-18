"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useMemo, useState } from "react";
import {
  absenceConversion,
  formatDays,
  formatPeriods,
  reportTypeLabels,
} from "@/lib/attendance/display";

type ReportFormProps = {
  startDate: string;
  endDate: string;
  remainingDays: number;
};

function toLocalIsoDate(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function ReportForm({
  startDate,
  endDate,
  remainingDays,
}: ReportFormProps) {
  const router = useRouter();
  const [attendanceDate, setAttendanceDate] = useState("");
  const [reportType, setReportType] = useState("absent");
  const [periods, setPeriods] = useState<number[]>([]);
  const [reason, setReason] = useState("体調不良");
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [pending, setPending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  const dateLimits = useMemo(() => {
    const today = new Date();
    const earliest = new Date(today);
    earliest.setDate(earliest.getDate() - 90);
    const latest = new Date(today);
    latest.setDate(latest.getDate() + 30);
    const min = startDate > toLocalIsoDate(earliest)
      ? startDate
      : toLocalIsoDate(earliest);
    const max = endDate < toLocalIsoDate(latest)
      ? endDate
      : toLocalIsoDate(latest);
    const todayIso = toLocalIsoDate(today);
    return {
      min,
      max,
      initial: todayIso >= min && todayIso <= max ? todayIso : min,
    };
  }, [endDate, startDate]);

  const selectedDate = attendanceDate || dateLimits.initial;
  const conversion = absenceConversion(reportType, periods.length);

  function togglePeriod(period: number) {
    setPeriods((current) =>
      current.includes(period)
        ? current.filter((value) => value !== period)
        : [...current, period].sort((left, right) => left - right),
    );
  }

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (periods.length === 0) {
      setError("対象時限を1つ以上選択してください。");
      return;
    }
    if (!confirmed) {
      setError("提出後に変更できないことを確認してください。");
      return;
    }
    setShowConfirmation(true);
  }

  async function submit() {
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attendanceDate: selectedDate,
          reportType,
          periods,
          reason,
          note,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data.error === "string"
            ? data.error
            : "欠席届を保存できませんでした。",
        );
      }
      setShowConfirmation(false);
      setSubmitted(true);
      router.push("/history?submitted=1");
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "欠席届を保存できませんでした。",
      );
      setPending(false);
    }
  }

  return (
    <>
      <div className="page-hero">
        <div className="container page-hero-inner">
          <div>
            <span className="eyebrow">NEW REPORT</span>
            <h1>欠席届を出す</h1>
            <p>
              日付、区分、対象時限を選択してください。提出後は本人による変更・取消はできません。
            </p>
          </div>
          <div className="page-hero-number">
            <span>現在の残り</span>
            <strong className="number">{formatDays(remainingDays)}日</strong>
            <small>設定上限まで</small>
          </div>
        </div>
      </div>
      <div className="form-band">
        <div className="form-layout container">
          <form className="form-card" onSubmit={review}>
            <div className="form-section">
              <span className="step-number">01</span>
              <div className="form-section-content">
                <h2>いつ、どの区分ですか？</h2>
                <div className="field-grid">
                  <label>
                    対象日
                    <input
                      type="date"
                      min={dateLimits.min}
                      max={dateLimits.max}
                      value={selectedDate}
                      onChange={(event) => setAttendanceDate(event.target.value)}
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
                      <option value="public_absence">
                        公欠（欠席数に含めない）
                      </option>
                    </select>
                  </label>
                </div>
              </div>
            </div>
            <div className="form-section">
              <span className="step-number">02</span>
              <div className="form-section-content">
                <h2>対象時限を選択</h2>
                <p>
                  複数選択できます。1〜3時限は0.5日、4時限以上は1.0日として計算します。
                </p>
                <div className="period-grid">
                  {[1, 2, 3, 4, 5, 6].map((period) => (
                    <button
                      key={period}
                      type="button"
                      className={`period-button${
                        periods.includes(period) ? " is-selected" : ""
                      }`}
                      aria-pressed={periods.includes(period)}
                      onClick={() => togglePeriod(period)}
                    >
                      <strong>{period}</strong>
                      <span>時限</span>
                    </button>
                  ))}
                </div>
                <div className="conversion-preview">
                  <span>今回の欠席換算</span>
                  <strong className="number">
                    {reportType === "public_absence"
                      ? "対象外"
                      : `${conversion.toFixed(1)}日`}
                  </strong>
                  <small>
                    {reportType === "public_absence"
                      ? "公欠は確認されると欠席日数に含まれません"
                      : `${periods.length}時限の欠席 = ${conversion.toFixed(1)}日`}
                  </small>
                </div>
              </div>
            </div>
            <div className="form-section">
              <span className="step-number">03</span>
              <div className="form-section-content">
                <h2>理由を入力</h2>
                <label>
                  理由
                  <select
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    required
                  >
                    <option>体調不良</option>
                    <option>通院</option>
                    <option>家庭事情</option>
                    <option>交通事情</option>
                    <option>その他</option>
                  </select>
                </label>
                <label>
                  備考（任意）
                  <textarea
                    rows={4}
                    maxLength={500}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="管理者へ伝えることがあれば入力してください。"
                  />
                </label>
              </div>
            </div>
            <div className="form-submit">
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(event) => setConfirmed(event.target.checked)}
                  required
                />
                <span>提出後は自分で変更・取消できないことを確認しました。</span>
              </label>
              {error && !showConfirmation ? (
                <p className="form-error" role="alert">
                  {error}
                </p>
              ) : null}
              {submitted ? (
                <p className="form-success" role="status">
                  欠席届を提出しました。履歴画面へ移動しています…
                </p>
              ) : null}
              <button
                className="button button-primary button-large"
                type="submit"
                disabled={submitted}
              >
                内容を確認する
              </button>
            </div>
          </form>
          <aside className="form-aside">
            <span className="eyebrow">BEFORE YOU SUBMIT</span>
            <h2>提出前の確認</h2>
            <ul>
              <li>
                <span>1</span>
                <p>
                  <strong>提出後は変更不可</strong>
                  修正が必要な場合は管理者へ連絡してください。
                </p>
              </li>
              <li>
                <span>2</span>
                <p>
                  <strong>判定は切り上げ</strong>
                  合計10.5日でも判定上は11日になります。
                </p>
              </li>
              <li>
                <span>3</span>
                <p>
                  <strong>公欠は確認制</strong>
                  管理者が確認した公欠は欠席数から除外されます。
                </p>
              </li>
            </ul>
          </aside>
        </div>
      </div>
      {showConfirmation ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !pending) {
              setShowConfirmation(false);
            }
          }}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirmation-title"
          >
            <span className="eyebrow">FINAL CHECK</span>
            <h2 id="confirmation-title">この内容で提出しますか？</h2>
            <div className="summary-card">
              <dl>
                <div>
                  <dt>対象日</dt>
                  <dd>{selectedDate}</dd>
                </div>
                <div>
                  <dt>区分</dt>
                  <dd>{reportTypeLabels[reportType]}</dd>
                </div>
                <div>
                  <dt>対象時限</dt>
                  <dd>{formatPeriods(periods)}</dd>
                </div>
                <div>
                  <dt>換算</dt>
                  <dd>
                    {reportType === "public_absence"
                      ? "対象外"
                      : `${conversion.toFixed(1)}日`}
                  </dd>
                </div>
              </dl>
            </div>
            <p className="rule-note">提出後、生徒本人による変更・取消はできません。</p>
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
                onClick={() => setShowConfirmation(false)}
              >
                戻る
              </button>
              <button
                className="button button-primary"
                type="button"
                disabled={pending}
                onClick={submit}
              >
                {pending ? "提出中…" : "提出する"}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
