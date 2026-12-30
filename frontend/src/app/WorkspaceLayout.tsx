import React, { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { HeartPulse, LogOut, Menu, Wallet, X } from "lucide-react";
import { Action } from "../components/UI";
import { useSession } from "../features/auth/Session";
import { api } from "../services/api";
import { navigationFor, roleNames, workspaceLabel } from "./navigation";

const AssistantWidget = React.lazy(() =>
  import("../features/assistant/Assistant").then((m) => ({
    default: m.AssistantWidget,
  })),
);

export function WorkspaceLayout() {
  const { user, logout } = useSession();
  const [walletNotice, setWalletNotice] = useState("");
  const [chainInfo, setChainInfo] = useState<{
    network: string;
    chainId: number;
  }>();
  useEffect(() => {
    setChainInfo(undefined);
    if (!user) return;
    let current = true;
    api<{ network: string; chainId: number }>("/blockchain/config")
      .then((info) => {
        if (current) setChainInfo(info);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [user?.id]);
  useEffect(() => {
    const changed = () =>
      setWalletNotice(
        "Ví hoặc mạng MetaMask đã thay đổi. Mỗi lần ký sẽ kiểm tra lại ví và chain của phiên hiện tại.",
      );
    window.ethereum?.on("accountsChanged", changed);
    window.ethereum?.on("chainChanged", changed);
    return () => {
      window.ethereum?.removeListener("accountsChanged", changed);
      window.ethereum?.removeListener("chainChanged", changed);
    };
  }, []);
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const groups = navigationFor(user?.role);
  const page = workspaceLabel(location.pathname, groups);
  useEffect(() => setMenuOpen(false), [location.key]);
  return (
    <div className="app workspace-app">
      <a className="workspace-skip" href="#workspace-content">
        Đến nội dung
      </a>
      <aside className={`workspace-sidebar ${menuOpen ? "menu-open" : ""}`}>
        <div className="workspace-brand-row">
          <Link className="brand workspace-brand" to={user ? "/" : "/verify"}>
            <span className="workspace-brand-icon">
              <HeartPulse size={23} aria-hidden />
            </span>
            <div>
              Medical Ledger<small>Hồ sơ y tế</small>
            </div>
          </Link>
          <button
            type="button"
            className="workspace-menu-toggle secondary"
            aria-label={menuOpen ? "Đóng menu" : "Mở menu"}
            aria-expanded={menuOpen}
            aria-controls="workspace-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? (
              <X size={20} aria-hidden />
            ) : (
              <Menu size={20} aria-hidden />
            )}
          </button>
        </div>
        <nav
          id="workspace-navigation"
          className="workspace-nav"
          aria-label="Điều hướng chính"
        >
          {groups.map(({ title, items }) => (
            <div className="workspace-nav-group" key={title}>
              <span className="workspace-nav-label">{title}</span>
              {items.map(({ to, label, icon: Icon }) => (
                <NavLink key={to} to={to} end={to === "/"}>
                  <Icon size={17} aria-hidden />
                  <span>{label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom workspace-account">
          <div className="workspace-account-summary">
            <span className="avatar">{user?.name?.slice(0, 1) || "K"}</span>
            <div className="workspace-account-name">
              <b title={user?.name}>{user?.name || "Khách xác minh"}</b>
              <small>
                {user ? roleNames[user.role] || user.role : "Khách"}
              </small>
            </div>
          </div>
          {user ? (
            <Action onClick={logout}>
              <LogOut size={15} aria-hidden /> Đăng xuất
            </Action>
          ) : (
            <Link to="/login">Đăng nhập →</Link>
          )}
        </div>
      </aside>
      <div className="workspace">
        <header className="workspace-header">
          <strong>{page}</strong>
          {user && chainInfo ? (
            <Link
              className="workspace-network"
              to="/account/wallet"
              title={`Chain ID ${chainInfo.chainId}`}
            >
              <Wallet size={15} aria-hidden /> <span>{chainInfo.network}</span>
            </Link>
          ) : (
            <span className="workspace-environment">Môi trường nghiên cứu</span>
          )}
        </header>
        <main id="workspace-content">
          {walletNotice && <div className="notice">{walletNotice}</div>}
          <Outlet />
        </main>
        <footer>
          Medical Ledger • Chỉ sử dụng dữ liệu giả • Không dùng cho chăm sóc lâm
          sàng thực tế
        </footer>
      </div>
      {user && (
        <React.Suspense fallback={null}>
          <AssistantWidget />
        </React.Suspense>
      )}
    </div>
  );
}
