"use client";

import { useState } from "react";

export function LogoutButton() {
  const [pending, setPending] = useState(false);

  async function logout() {
    setPending(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
    } finally {
      window.location.assign("/login");
    }
  }

  return (
    <button
      className="button button-secondary logout-button"
      type="button"
      disabled={pending}
      onClick={logout}
    >
      {pending ? "ログアウト中…" : "ログアウト"}
    </button>
  );
}
