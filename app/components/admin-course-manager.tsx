"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export type ManagedCourse = {
  id: string;
  name: string;
  defaultDurationMonths: number;
  defaultAbsenceLimitDays: number;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
};

type EditableFields = {
  name: string;
  defaultDurationMonths: number;
  defaultAbsenceLimitDays: number;
};

const DEFAULT_FIELDS: EditableFields = {
  name: "",
  defaultDurationMonths: 3,
  defaultAbsenceLimitDays: 11,
};

function formatDays(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function AdminCourseManager({
  initialCourses,
}: {
  initialCourses?: ManagedCourse[];
}) {
  const router = useRouter();
  const [courses, setCourses] = useState<ManagedCourse[]>(
    initialCourses ?? [],
  );
  const [loading, setLoading] = useState(!initialCourses);
  const [mode, setMode] = useState<"create" | "edit" | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fields, setFields] = useState<EditableFields>(DEFAULT_FIELDS);
  const [pending, setPending] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadCourses() {
    // loading の初期値は useState(!initialCourses) で制御済み。effect から
    // 同期的に setState しない（react-hooks/set-state-in-effect 回避）。
    try {
      const response = await fetch("/api/admin/courses", {
        credentials: "same-origin",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data.error === "string"
            ? data.error
            : "コース一覧を取得できませんでした。",
        );
      }
      setCourses(Array.isArray(data.courses) ? data.courses : []);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "コース一覧を取得できませんでした。",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!initialCourses) {
      // 初回マウント時のみサーバーからコース一覧を取得する。取得は非同期で
      // setState は await 後に走るため cascading render は起きない。
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void loadCourses();
    }
  }, [initialCourses]);

  function openCreate() {
    setMode("create");
    setEditingId(null);
    setFields(DEFAULT_FIELDS);
    setError("");
  }

  function openEdit(course: ManagedCourse) {
    setMode("edit");
    setEditingId(course.id);
    setFields({
      name: course.name,
      defaultDurationMonths: course.defaultDurationMonths,
      defaultAbsenceLimitDays: course.defaultAbsenceLimitDays,
    });
    setError("");
  }

  function closeDialog() {
    if (pending) return;
    setMode(null);
    setEditingId(null);
    setError("");
  }

  function upsertLocal(course: ManagedCourse) {
    setCourses((current) => {
      const exists = current.some((item) => item.id === course.id);
      const next = exists
        ? current.map((item) => (item.id === course.id ? course : item))
        : [...current, course];
      return next.sort((left, right) => {
        if (left.active !== right.active) {
          return left.active ? -1 : 1;
        }
        return left.name.localeCompare(right.name, "ja");
      });
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setPending(true);
    try {
      const isEdit = mode === "edit" && editingId;
      const response = await fetch(
        isEdit ? `/api/admin/courses/${editingId}` : "/api/admin/courses",
        {
          method: isEdit ? "PATCH" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: fields.name,
            defaultDurationMonths: fields.defaultDurationMonths,
            defaultAbsenceLimitDays: fields.defaultAbsenceLimitDays,
          }),
        },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data.error === "string"
            ? data.error
            : "コースを保存できませんでした。",
        );
      }
      if (data.course) {
        upsertLocal(data.course as ManagedCourse);
      }
      setMessage(
        typeof data.message === "string"
          ? data.message
          : "コースを保存しました。",
      );
      setMode(null);
      setEditingId(null);
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "コースを保存できませんでした。",
      );
    } finally {
      setPending(false);
    }
  }

  async function toggleActive(course: ManagedCourse) {
    setError("");
    setMessage("");
    setTogglingId(course.id);
    try {
      const response = await fetch(`/api/admin/courses/${course.id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !course.active }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data.error === "string"
            ? data.error
            : "利用状態を変更できませんでした。",
        );
      }
      if (data.course) {
        upsertLocal(data.course as ManagedCourse);
      }
      setMessage(
        course.active
          ? `${course.name}を利用停止にしました。`
          : `${course.name}を再開しました。`,
      );
      router.refresh();
    } catch (toggleError) {
      setError(
        toggleError instanceof Error
          ? toggleError.message
          : "利用状態を変更できませんでした。",
      );
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <>
      <div className="split-heading">
        <div>
          <span className="eyebrow">COURSE MANAGEMENT</span>
          <h2>訓練コース</h2>
        </div>
        <button
          className="button button-primary"
          type="button"
          onClick={openCreate}
        >
          コースを登録
        </button>
      </div>
      {message ? (
        <p className="admin-toast" role="status">
          {message}
        </p>
      ) : null}
      {error && mode === null ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="student-admin-list">
        {loading ? (
          <div className="empty-admin-row">コースを読み込んでいます…</div>
        ) : courses.length === 0 ? (
          <div className="empty-admin-row">登録済みのコースはありません。</div>
        ) : (
          courses.map((course) => (
            <article
              className={course.active ? undefined : "danger-row"}
              key={course.id}
            >
              <div>
                <span className="row-label">コース名</span>
                <strong>{course.name}</strong>
              </div>
              <div>
                <span className="row-label">標準訓練期間</span>
                <strong className="number">
                  {course.defaultDurationMonths}か月
                </strong>
              </div>
              <div>
                <span className="row-label">標準欠席上限</span>
                <strong className="number">
                  {formatDays(course.defaultAbsenceLimitDays)}日
                </strong>
              </div>
              <span
                className={`badge ${
                  course.active ? "badge-success" : "badge-muted"
                }`}
              >
                {course.active ? "利用中" : "利用停止"}
              </span>
              <div className="row-actions admin-action-grid">
                <button
                  className="button button-secondary"
                  type="button"
                  disabled={togglingId === course.id}
                  onClick={() => openEdit(course)}
                >
                  編集
                </button>
                <button
                  className={`button ${
                    course.active
                      ? "button-secondary button-danger"
                      : "button-secondary"
                  }`}
                  type="button"
                  disabled={togglingId === course.id}
                  onClick={() => toggleActive(course)}
                >
                  {togglingId === course.id
                    ? "処理中…"
                    : course.active
                      ? "利用停止"
                      : "再開"}
                </button>
              </div>
            </article>
          ))
        )}
      </div>
      {mode ? (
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
            aria-labelledby="course-manager-title"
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
            <span className="eyebrow">
              {mode === "edit" ? "COURSE EDIT" : "COURSE REGISTRATION"}
            </span>
            <h2 id="course-manager-title">
              {mode === "edit" ? "コースを編集" : "コースを登録"}
            </h2>
            <p>
              コースの標準訓練期間と標準欠席上限は、生徒登録時の初期値として
              使用されます。
            </p>
            <div className="registration-section">
              <label>
                コース名
                <input
                  value={fields.name}
                  minLength={1}
                  maxLength={100}
                  placeholder="例: Web制作実践コース"
                  autoComplete="off"
                  onChange={(event) =>
                    setFields((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  required
                />
              </label>
              <div className="field-grid">
                <label>
                  標準訓練期間（月）
                  <input
                    type="number"
                    min={1}
                    max={60}
                    step={1}
                    value={fields.defaultDurationMonths}
                    onChange={(event) =>
                      setFields((current) => ({
                        ...current,
                        defaultDurationMonths: Number(event.target.value),
                      }))
                    }
                    required
                  />
                </label>
                <label>
                  標準欠席上限（日）
                  <input
                    type="number"
                    min={0.5}
                    max={366}
                    step={0.5}
                    value={fields.defaultAbsenceLimitDays}
                    onChange={(event) =>
                      setFields((current) => ({
                        ...current,
                        defaultAbsenceLimitDays: Number(event.target.value),
                      }))
                    }
                    required
                  />
                </label>
              </div>
              <small className="field-help">
                欠席上限は0より大きく366以下・0.5刻みで入力してください。
              </small>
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
                {pending
                  ? "保存中…"
                  : mode === "edit"
                    ? "変更を保存"
                    : "コースを登録"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}
