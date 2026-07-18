import Link from "next/link";
import type { SessionUser } from "@/lib/auth/session";
import { LogoutButton } from "@/app/components/logout-button";

type AppHeaderProps = {
  user: SessionUser;
  active: "dashboard" | "report" | "history" | "admin";
};

function NavLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link className={`nav-link${active ? " is-active" : ""}`} href={href}>
      {children}
    </Link>
  );
}

export function AppHeader({ user, active }: AppHeaderProps) {
  const isAdmin = user.role === "admin";

  return (
    <>
      <header className="top-nav">
        <div className="nav-inner">
          <Link
            className="brand"
            href={isAdmin ? "/admin" : "/dashboard"}
            aria-label="Attend ホーム"
          >
            <span className="brand-mark" aria-hidden="true">
              A
            </span>
            <span>Attend</span>
          </Link>
          <nav className="desktop-nav" aria-label="メインナビゲーション">
            {isAdmin ? (
              <NavLink href="/admin" active={active === "admin"}>
                管理ダッシュボード
              </NavLink>
            ) : (
              <>
                <NavLink href="/dashboard" active={active === "dashboard"}>
                  ダッシュボード
                </NavLink>
                <NavLink href="/reports/new" active={active === "report"}>
                  欠席届
                </NavLink>
                <NavLink href="/history" active={active === "history"}>
                  履歴
                </NavLink>
              </>
            )}
          </nav>
          <div className="nav-actions">
            <div className="avatar-button" aria-label="ログイン中のアカウント">
              <span>{user.displayName.slice(0, 1)}</span>
              <span className="profile-name">{user.displayName}</span>
            </div>
            <LogoutButton />
          </div>
        </div>
      </header>
      <nav className="mobile-nav" aria-label="モバイルナビゲーション">
        {isAdmin ? (
          <Link className="is-active" href="/admin">
            <span>⚙</span>管理
          </Link>
        ) : (
          <>
            <Link
              className={active === "dashboard" ? "is-active" : ""}
              href="/dashboard"
            >
              <span>◫</span>ホーム
            </Link>
            <Link
              className={active === "report" ? "is-active" : ""}
              href="/reports/new"
            >
              <span>＋</span>欠席届
            </Link>
            <Link
              className={active === "history" ? "is-active" : ""}
              href="/history"
            >
              <span>≡</span>履歴
            </Link>
          </>
        )}
      </nav>
    </>
  );
}
