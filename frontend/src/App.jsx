import { useCallback, useEffect, useState } from "react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { TopNav } from "./components/TopNav";
import { LoadingSkeleton } from "./components/States";
import { AuthPage } from "./pages/AuthPage";
import { CatalogPage } from "./pages/CatalogPage";
import { ShelfPage } from "./pages/ShelfPage";
import { AdminPage } from "./pages/AdminPage";

function normalizePath(pathname) {
  if (pathname === "/shelf" || pathname === "/admin" || pathname === "/login") {
    return pathname;
  }
  return "/catalog";
}

function AppShell() {
  const { user, booting, publicSettings, logout } = useAuth();
  const [path, setPath] = useState(() => normalizePath(window.location.pathname));

  useEffect(() => {
    function onPopState() {
      setPath(normalizePath(window.location.pathname));
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback((nextPath) => {
    const clean = normalizePath(nextPath);
    if (window.location.pathname !== clean) {
      window.history.pushState(null, "", clean);
    }
    setPath(clean);
  }, []);

  useEffect(() => {
    if (booting) return;
    if (!user && path !== "/login") {
      navigate("/login");
    } else if (user && path === "/login") {
      navigate("/catalog");
    } else if (user && path === "/admin" && user.role !== "admin") {
      navigate("/catalog");
    }
  }, [user, booting, path, navigate]);

  useEffect(() => {
    document.title = publicSettings.library_name || "BiblioShelf — UITM Library";
  }, [publicSettings.library_name]);

  async function handleLogout() {
    await logout();
    navigate("/login");
  }

  return (
    <div className="app-shell">
      <TopNav
        user={user}
        libraryName={publicSettings.library_name}
        currentPath={path}
        onNavigate={navigate}
        onLogout={handleLogout}
      />

      <main className="app-main">
        {booting ? (
          <div className="container">
            <LoadingSkeleton rows={6} />
          </div>
        ) : !user ? (
          <AuthPage onSuccess={() => navigate("/catalog")} />
        ) : path === "/shelf" ? (
          <ShelfPage onNavigateCatalog={() => navigate("/catalog")} />
        ) : path === "/admin" && user.role === "admin" ? (
          <AdminPage />
        ) : (
          <CatalogPage />
        )}
      </main>

      <footer className="app-footer">
        <div className="container footer-inner">
          <span>{publicSettings.library_name}</span>
          <span>Maksym Likarchuk (73877) and Sviatoslav Vus (72995), UITM Rzeszow</span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
