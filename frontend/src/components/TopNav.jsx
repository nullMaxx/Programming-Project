import { useState } from "react";
import { BookMarked, LogOut, Menu, Shield, User, X } from "lucide-react";
import { StatePill } from "./StatePill";

export function TopNav({ user, libraryName, currentPath, onNavigate, onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false);

  function go(path) {
    setMenuOpen(false);
    onNavigate(path);
  }

  return (
    <header className="topbar">
      <div className="container topbar-inner">
        <a
          href="/catalog"
          className="brand-link"
          onClick={(e) => {
            e.preventDefault();
            go(user ? "/catalog" : "/login");
          }}
        >
          <span className="brand-mark" aria-hidden="true">
            <BookMarked size={16} />
          </span>
          <span>{libraryName}</span>
        </a>

        {user ? (
          <>
            <nav className="nav-links" aria-label="Primary">
              <a
                href="/catalog"
                className={`nav-link${currentPath === "/catalog" ? " is-active" : ""}`}
                onClick={(e) => {
                  e.preventDefault();
                  go("/catalog");
                }}
              >
                Catalogue
              </a>
              <a
                href="/shelf"
                className={`nav-link${currentPath === "/shelf" ? " is-active" : ""}`}
                onClick={(e) => {
                  e.preventDefault();
                  go("/shelf");
                }}
              >
                My shelf
              </a>
              {user.role === "admin" ? (
                <a
                  href="/admin"
                  className={`nav-link${currentPath === "/admin" ? " is-active" : ""}`}
                  onClick={(e) => {
                    e.preventDefault();
                    go("/admin");
                  }}
                >
                  <Shield size={14} aria-hidden="true" />
                  Admin desk
                </a>
              ) : null}
            </nav>

            <div className="nav-user">
              <div className="nav-user-meta">
                <User size={15} aria-hidden="true" />
                <span>{user.full_name}</span>
                {user.role === "admin" ? <StatePill tone="ink">Admin</StatePill> : null}
              </div>
              <button type="button" className="btn btn--sm" onClick={onLogout}>
                <LogOut size={14} aria-hidden="true" />
                Sign out
              </button>
            </div>

            <button
              type="button"
              className="btn btn--sm mobile-menu-btn"
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              {menuOpen ? <X size={16} aria-hidden="true" /> : <Menu size={16} aria-hidden="true" />}
              Menu
            </button>
          </>
        ) : (
          <div className="nav-user-meta">
            <span className="muted">Library Desk</span>
          </div>
        )}
      </div>

      {user ? (
        <div className={`mobile-drawer${menuOpen ? " is-open" : ""}`}>
          <div className="container mobile-drawer-stack">
            <a
              href="/catalog"
              className={`nav-link${currentPath === "/catalog" ? " is-active" : ""}`}
              onClick={(e) => {
                e.preventDefault();
                go("/catalog");
              }}
            >
              Catalogue
            </a>
            <a
              href="/shelf"
              className={`nav-link${currentPath === "/shelf" ? " is-active" : ""}`}
              onClick={(e) => {
                e.preventDefault();
                go("/shelf");
              }}
            >
              My shelf
            </a>
            {user.role === "admin" ? (
              <a
                href="/admin"
                className={`nav-link${currentPath === "/admin" ? " is-active" : ""}`}
                onClick={(e) => {
                  e.preventDefault();
                  go("/admin");
                }}
              >
                Admin desk
              </a>
            ) : null}
            <div className="inline-actions">
              <span className="muted">{user.full_name}</span>
              <button type="button" className="btn btn--sm" onClick={onLogout}>
                <LogOut size={14} aria-hidden="true" />
                Sign out
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}
