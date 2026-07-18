"use client";

import { FormEvent, useState } from "react";

export function PasswordChangeForm({
  displayName,
}: {
  displayName: string;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");

    const formData = new FormData(event.currentTarget);
    const newPassword = String(formData.get("newPassword") ?? "");
    const newPasswordConfirmation = String(
      formData.get("newPasswordConfirmation") ?? "",
    );
    if (newPassword !== newPasswordConfirmation) {
      setError("新しいパスワードが一致していません。");
      setPending(false);
      return;
    }

    try {
      const response = await fetch("/api/auth/password", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: formData.get("currentPassword"),
          newPassword,
          newPasswordConfirmation,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data.error === "string"
            ? data.error
            : "パスワードを変更できませんでした。",
        );
      }
      window.location.assign("/login?passwordChanged=1");
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "パスワードを変更できませんでした。",
      );
      setPending(false);
    }
  }

  return (
    <main className="password-change-screen">
      <section className="password-change-card">
        <div className="brand" aria-label="Attend">
          <span className="brand-mark" aria-hidden="true">
            A
          </span>
          <span>Attend</span>
        </div>
        <div className="password-change-heading">
          <span className="eyebrow">FIRST SIGN IN</span>
          <h1>新しいパスワードを設定</h1>
          <p>
            {displayName}さん、初回ログインのためパスワード変更が必要です。
            変更後は、新しいパスワードで再度ログインしてください。
          </p>
        </div>
        <form className="password-change-form" onSubmit={submit}>
          <label>
            現在のパスワード
            <input
              name="currentPassword"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              maxLength={200}
              required
            />
          </label>
          <label>
            新しいパスワード
            <input
              name="newPassword"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              minLength={10}
              maxLength={200}
              required
            />
          </label>
          <label>
            新しいパスワード（確認）
            <input
              name="newPasswordConfirmation"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              minLength={10}
              maxLength={200}
              required
            />
          </label>
          <label className="show-password-row password-change-toggle">
            <input
              type="checkbox"
              checked={showPassword}
              onChange={(event) => setShowPassword(event.target.checked)}
            />
            パスワードを表示
          </label>
          <p className="password-rule">
            10文字以上で、英字と数字をそれぞれ1文字以上含めてください。
          </p>
          <button
            className="button button-primary button-wide"
            type="submit"
            disabled={pending}
          >
            {pending ? "変更中…" : "パスワードを変更"}
          </button>
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      </section>
      <aside className="password-change-aside" aria-hidden="true">
        <span className="eyebrow eyebrow-dark">ACCOUNT SECURITY</span>
        <strong>最初に、あなた専用のパスワードへ。</strong>
        <p>
          初期パスワードはこの手続き後に使えなくなり、開いているすべての
          セッションも終了します。
        </p>
        <div className="security-step-list">
          <span>01　現在のパスワードを確認</span>
          <span>02　新しいパスワードを暗号化して保存</span>
          <span>03　すべてのログイン状態を終了</span>
        </div>
      </aside>
    </main>
  );
}
