"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { AdminCourse } from "@/lib/dashboard/admin";

function localDateString(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function calculateEndDate(startDate: string, durationMonths: number) {
  if (!startDate || !Number.isInteger(durationMonths) || durationMonths < 1) {
    return "";
  }
  const [year, month, day] = startDate.split("-").map(Number);
  const end = new Date(Date.UTC(year, month - 1 + durationMonths, day));
  end.setUTCDate(end.getUTCDate() - 1);
  return end.toISOString().slice(0, 10);
}

function generateInitialPassword() {
  const alphabet =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const random = crypto.getRandomValues(new Uint32Array(12));
  return `A7a!${Array.from(
    random,
    (value) => alphabet[value % alphabet.length],
  ).join("")}`;
}

export function AdminStudentRegistration({
  courses,
}: {
  courses: AdminCourse[];
}) {
  const router = useRouter();
  const initialCourse = courses[0] ?? null;
  const initialStartDate = localDateString(new Date());
  const [open, setOpen] = useState(false);
  const [loginId, setLoginId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [courseId, setCourseId] = useState(initialCourse?.id ?? "");
  const [durationMonths, setDurationMonths] = useState(
    initialCourse?.defaultDurationMonths ?? 3,
  );
  const [startDate, setStartDate] = useState(initialStartDate);
  const [endDate, setEndDate] = useState(
    calculateEndDate(
      initialStartDate,
      initialCourse?.defaultDurationMonths ?? 3,
    ),
  );
  const [absenceLimitDays, setAbsenceLimitDays] = useState(
    initialCourse?.defaultAbsenceLimitDays ?? 11,
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const selectedCourse = useMemo(
    () => courses.find((course) => course.id === courseId) ?? null,
    [courseId, courses],
  );

  function closeDialog() {
    if (pending) return;
    setOpen(false);
    setError("");
  }

  function selectCourse(nextCourseId: string) {
    setCourseId(nextCourseId);
    const course = courses.find((item) => item.id === nextCourseId);
    if (!course) return;
    setDurationMonths(course.defaultDurationMonths);
    setAbsenceLimitDays(course.defaultAbsenceLimitDays);
    setEndDate(calculateEndDate(startDate, course.defaultDurationMonths));
  }

  function createPassword() {
    const generated = generateInitialPassword();
    setPassword(generated);
    setPasswordConfirmation(generated);
    setShowPassword(true);
  }

  function resetForm() {
    const course = courses[0] ?? null;
    const nextStartDate = localDateString(new Date());
    setLoginId("");
    setDisplayName("");
    setPassword("");
    setPasswordConfirmation("");
    setShowPassword(false);
    setCourseId(course?.id ?? "");
    setDurationMonths(course?.defaultDurationMonths ?? 3);
    setStartDate(nextStartDate);
    setEndDate(
      calculateEndDate(
        nextStartDate,
        course?.defaultDurationMonths ?? 3,
      ),
    );
    setAbsenceLimitDays(course?.defaultAbsenceLimitDays ?? 11);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (password !== passwordConfirmation) {
      setError("初期パスワードが一致していません。");
      return;
    }

    setPending(true);
    try {
      const response = await fetch("/api/admin/students", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          loginId,
          displayName,
          password,
          courseId,
          durationMonths,
          startDate,
          endDate,
          absenceLimitDays,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data.error === "string"
            ? data.error
            : "生徒を登録できませんでした。",
        );
      }
      setMessage(
        typeof data.message === "string"
          ? data.message
          : "生徒を登録しました。",
      );
      setOpen(false);
      resetForm();
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "生徒を登録できませんでした。",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button
        className="button button-primary"
        type="button"
        disabled={courses.length === 0}
        title={
          courses.length === 0
            ? "利用できるコースを先に登録してください"
            : undefined
        }
        onClick={() => {
          setError("");
          setOpen(true);
        }}
      >
        生徒を登録
      </button>
      {message ? (
        <p className="admin-toast" role="status">
          {message}
        </p>
      ) : null}
      {open ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDialog();
          }}
        >
          <form
            className="modal admin-management-modal student-registration-modal"
            onSubmit={submit}
            aria-labelledby="student-registration-title"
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
            <span className="eyebrow">STUDENT REGISTRATION</span>
            <h2 id="student-registration-title">生徒と訓練条件を登録</h2>
            <p>
              生徒アカウントと訓練情報をまとめて登録します。初期パスワードは
              データベースへ平文保存されません。
            </p>
            <div className="registration-section">
              <h3>基本情報</h3>
              <div className="field-grid">
                <label>
                  受講生ID
                  <input
                    value={loginId}
                    minLength={3}
                    maxLength={50}
                    pattern="[A-Za-z0-9][A-Za-z0-9._-]{2,49}"
                    placeholder="例: ST-2026-0143"
                    autoComplete="off"
                    onChange={(event) => setLoginId(event.target.value)}
                    required
                  />
                </label>
                <label>
                  氏名
                  <input
                    value={displayName}
                    maxLength={100}
                    placeholder="例: 佐藤 花子"
                    autoComplete="off"
                    onChange={(event) => setDisplayName(event.target.value)}
                    required
                  />
                </label>
              </div>
              <div className="password-label-row">
                <span>初期パスワード</span>
                <button type="button" onClick={createPassword}>
                  安全なパスワードを生成
                </button>
              </div>
              <div className="field-grid">
                <label>
                  初期パスワード
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    minLength={10}
                    maxLength={200}
                    autoComplete="new-password"
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                </label>
                <label>
                  初期パスワード（確認）
                  <input
                    type={showPassword ? "text" : "password"}
                    value={passwordConfirmation}
                    minLength={10}
                    maxLength={200}
                    autoComplete="new-password"
                    onChange={(event) =>
                      setPasswordConfirmation(event.target.value)
                    }
                    required
                  />
                </label>
              </div>
              <label className="show-password-row">
                <input
                  type="checkbox"
                  checked={showPassword}
                  onChange={(event) => setShowPassword(event.target.checked)}
                />
                パスワードを表示
              </label>
              <small className="field-help">
                10文字以上で、英字と数字をそれぞれ1文字以上含めてください。
              </small>
            </div>
            <div className="registration-section">
              <h3>訓練条件</h3>
              <label>
                コース
                <select
                  value={courseId}
                  onChange={(event) => selectCourse(event.target.value)}
                  required
                >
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
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      setDurationMonths(value);
                      setEndDate(calculateEndDate(startDate, value));
                    }}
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
                    onChange={(event) => {
                      const value = event.target.value;
                      setStartDate(value);
                      setEndDate(calculateEndDate(value, durationMonths));
                    }}
                    required
                  />
                </label>
                <label>
                  訓練終了日
                  <input
                    type="date"
                    min={startDate}
                    value={endDate}
                    onChange={(event) => setEndDate(event.target.value)}
                    required
                  />
                </label>
              </div>
              <p className="course-default-note">
                {selectedCourse
                  ? `${selectedCourse.name}の標準値は${selectedCourse.defaultDurationMonths}か月・上限${selectedCourse.defaultAbsenceLimitDays}日です。`
                  : "利用可能なコースを選択してください。"}
              </p>
            </div>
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
                className="button button-primary"
                type="submit"
                disabled={pending}
              >
                {pending ? "登録中…" : "生徒を登録"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}
