"use client";

import { FormEvent, useState } from "react";

export function LoginForm({
  passwordChanged = false,
}: {
  passwordChanged?: boolean;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");

    const formData = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          loginId: formData.get("loginId"),
          password: formData.get("password"),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data.error === "string"
            ? data.error
            : "ログインできませんでした。",
        );
      }
      window.location.assign(
        data.user?.passwordChangeRequired
          ? "/password/change"
          : data.user?.role === "admin"
            ? "/admin"
            : "/dashboard",
      );
    } catch (loginError) {
      setError(
        loginError instanceof Error
          ? loginError.message
          : "ログインできませんでした。",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="login-screen">
      <section className="login-copy">
        <div className="brand brand-on-dark" aria-label="Attend">
          <span className="brand-mark" aria-hidden="true">
            A
          </span>
          <span>Attend</span>
        </div>
        <div className="login-message">
          <span className="eyebrow eyebrow-dark">ATTENDANCE, CLEARLY.</span>
          <h1>
            出席の状況を、
            <br />
            ひと目で。
          </h1>
          <p>欠席の記録も、残り日数も。必要な情報だけを、迷わず確認できます。</p>
        </div>
        <div className="login-preview" aria-hidden="true">
          <div className="preview-card preview-card-back">
            <span>切り上げ時</span>
            <strong>9日</strong>
          </div>
          <div className="preview-card">
            <span>退校ラインまで</span>
            <strong>2.5日</strong>
            <div className="mini-progress">
              <i />
            </div>
          </div>
        </div>
      </section>
      <section className="login-panel">
        <form className="login-form" onSubmit={submit}>
          <div className="brand login-mobile-brand" aria-label="Attend">
            <span className="brand-mark" aria-hidden="true">
              A
            </span>
            <span>Attend</span>
          </div>
          <div>
            <span className="eyebrow">SECURE SIGN IN</span>
            <h2>おかえりなさい</h2>
            <p>学籍番号または管理者IDとパスワードを入力してください。</p>
          </div>
          <label>
            ログインID
            <input name="loginId" autoComplete="username" required />
          </label>
          <label>
            パスワード
            <span className="password-wrap">
              <input
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
              />
              <button
                className="input-action"
                type="button"
                onClick={() => setShowPassword((current) => !current)}
              >
                {showPassword ? "隠す" : "表示"}
              </button>
            </span>
          </label>
          <button
            className="button button-primary button-wide"
            type="submit"
            disabled={pending}
          >
            {pending ? "確認中…" : "ログイン"}
          </button>
          {passwordChanged ? (
            <p className="form-success" role="status">
              パスワードを変更しました。新しいパスワードでログインしてください。
            </p>
          ) : null}
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
          <p className="login-help">
            ログインできない場合は、学校の管理者へ連絡してください。
          </p>
        </form>
      </section>
    </div>
  );
}
