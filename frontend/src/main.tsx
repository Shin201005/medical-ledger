import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  Navigate,
  Outlet,
  Link,
} from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import {
  HeartPulse,
  LayoutDashboard,
  FolderHeart,
  ShieldCheck,
  Users,
  Activity,
  Blocks,
  LogOut,
  FlaskConical,
} from "lucide-react";
import { SessionProvider, useSession } from "./features/auth/Session";
import { api } from "./services/api";
import { Action } from "./components/UI";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { Login } from "./features/auth/Login";
const AuthorizationLab = React.lazy(() =>
  import("./features/authorization-lab/AuthorizationLab").then((m) => ({ default: m.AuthorizationLab })),
);
const ImageLab = React.lazy(() =>
  import("./features/image-lab/ImageLab").then((m) => ({
    default: m.ImageLab,
  })),
);
const AccountProfile = React.lazy(() =>
  import("./features/auth/AccountProfile").then((m) => ({
    default: m.AccountProfile,
  })),
);
const AssistantWidget = React.lazy(() =>
  import("./features/assistant/Assistant").then((m) => ({
    default: m.AssistantWidget,
  })),
);
const Products = React.lazy(() =>
  import("./features/products/Products").then((m) => ({ default: m.Products })),
);
const Dashboard = React.lazy(() =>
  import("./features/dashboard/Dashboard").then((module) => ({
    default: module.Dashboard,
  })),
);
const Records = React.lazy(() =>
  import("./features/records/Records").then((module) => ({
    default: module.Records,
  })),
);
const RecordDetail = React.lazy(() =>
  import("./features/records/Records").then((module) => ({
    default: module.RecordDetail,
  })),
);
const Admin = React.lazy(() =>
  import("./features/admin/Admin").then((module) => ({
    default: module.Admin,
  })),
);
const Ekyc = React.lazy(() =>
  import("./features/ekyc/Ekyc").then((module) => ({ default: module.Ekyc })),
);
const Verify = React.lazy(() =>
  import("./features/verification/Verify").then((module) => ({
    default: module.Verify,
  })),
);
const Transactions = React.lazy(() =>
  import("./features/blockchain/Transactions").then((module) => ({
    default: module.Transactions,
  })),
);
const Laboratories = React.lazy(() =>
  import("./features/laboratories/Laboratories").then((module) => ({
    default: module.Laboratories,
  })),
);
const Audit = React.lazy(() =>
  import("./features/audit/Audit").then((module) => ({
    default: module.Audit,
  })),
);
const LinkWallet = React.lazy(() =>
  import("./features/auth/LinkWallet").then((m) => ({ default: m.LinkWallet })),
);
const ChangePassword = React.lazy(() =>
  import("./features/auth/ChangePassword").then((module) => ({
    default: module.ChangePassword,
  })),
);
import { Notifications } from "./components/Notifications";
import "./style.css";
function Layout() {
  const { user, logout } = useSession();
  const [walletNotice, setWalletNotice] = useState("");
  const [chainInfo, setChainInfo] = useState<any>();
  useEffect(() => {
    if (user)
      api("/blockchain/config")
        .then(setChainInfo)
        .catch(() => {});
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
  const links: [string, string, LucideIcon][] = [
    ["/", "Tổng quan", LayoutDashboard],
    ["/records", "Hồ sơ y tế", FolderHeart],
  ];
  if (["HOLDER", "ADMIN"].includes(user?.role || ""))
    links.push(["/ekyc", "Định danh eKYC", ShieldCheck]);
  if (["ADMIN", "ISSUER"].includes(user?.role || ""))
    links.push(["/products", "Sản phẩm y tế", FlaskConical]);
  if (user?.role === "ADMIN") links.push(["/admin", "Quản trị", Users]);
  if (user?.role === "ISSUER")
    links.push(["/laboratories", "Xét nghiệm & ảnh", FlaskConical]);
  if (["ADMIN", "MANAGER"].includes(user?.role || ""))
    links.push(["/audit", "Nhật ký", Activity]);
  links.push(
    ["/transactions", "Giao dịch", Blocks],
    ...(user
      ? [
          ["/account/password", "Đổi mật khẩu", ShieldCheck] as [
            string,
            string,
            LucideIcon,
          ],
        ]
      : []),
    ["/verify", "Xác minh công khai", ShieldCheck],
  );
  if (user) links.push(["/authorization-lab", "Demo phân quyền", ShieldCheck]);
  if (user) links.push(["/image-lab", "Thực hành khuôn mặt", FlaskConical]);
  if (user) links.push(["/account/profile", "Thông tin tài khoản", Users]);
  if (user) links.push(["/account/wallet", "Liên kết ví / mạng", ShieldCheck]);
  return (
    <div className="app">
      <aside>
        <Link className="brand" to="/">
          <HeartPulse size={32} />
          <div>
            Medical Ledger<small>HỆ THỐNG HỒ SƠ Y TẾ</small>
          </div>
        </Link>
        <span className="nav-label">KHÔNG GIAN LÀM VIỆC</span>
        <nav>
          {links.map(([to, label, Icon]) => (
            <NavLink key={to} to={to} end={to === "/"}>
              <Icon size={19} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="avatar">{user?.name?.slice(0, 1) || "K"}</div>
          <b>{user?.name || "Khách xác minh"}</b>
          <small>{user?.role || "PUBLIC VERIFIER"}</small>
          {user ? (
            <Action onClick={logout}>
              <LogOut size={16} /> Đăng xuất
            </Action>
          ) : (
            <Link to="/login">Đăng nhập →</Link>
          )}
        </div>
      </aside>
      <div className="workspace">
        <header>
          <span>Cổng quản lý và chia sẻ hồ sơ y tế</span>
          <span className="badge">Môi trường nghiên cứu</span>
        </header>
        <main>
          {user && chainInfo && (
            <div className="notice">
              Mạng: {chainInfo.network} • Chain ID {chainInfo.chainId}.{" "}
              <Link to="/account/wallet">Kiểm tra / liên kết ví</Link>
              {chainInfo.chainId === 11155111 && (
                <span>
                  {" "}
                  • Giao dịch lưu trên Sepolia; tắt ứng dụng không reset mạng.
                </span>
              )}
            </div>
          )}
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
function App() {
  return (
    <SessionProvider>
      <Notifications />
      <BrowserRouter>
        <React.Suspense
          fallback={<p className="notice">Đang tải chức năng…</p>}
        >
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route element={<Layout />}>
              <Route path="/verify" element={<Verify />} />
              <Route element={<ProtectedRoute />}>
                <Route index element={<Dashboard />} />
                <Route path="records" element={<Records />} />
                <Route
                  path="assistant"
                  element={<Navigate to="/" replace state={{ openAssistant: true }} />}
                />
                <Route path="records/:id" element={<RecordDetail />} />
                <Route path="transactions" element={<Transactions />} />
                <Route path="image-lab" element={<ImageLab />} />
                <Route path="authorization-lab" element={<AuthorizationLab />} />
                <Route path="account/profile" element={<AccountProfile />} />
                <Route path="account/password" element={<ChangePassword />} />
                <Route path="account/wallet" element={<LinkWallet />} />
                <Route element={<ProtectedRoute roles={["ADMIN", "ISSUER"]} />}>
                  <Route path="products" element={<Products />} />
                </Route>
                <Route element={<ProtectedRoute roles={["ADMIN"]} />}>
                  <Route path="admin" element={<Admin />} />
                </Route>
                <Route element={<ProtectedRoute roles={["ADMIN", "HOLDER"]} />}>
                  <Route path="ekyc" element={<Ekyc />} />
                </Route>
                <Route element={<ProtectedRoute roles={["ISSUER"]} />}>
                  <Route path="laboratories" element={<Laboratories />} />
                </Route>
                <Route
                  element={<ProtectedRoute roles={["ADMIN", "MANAGER"]} />}
                >
                  <Route path="audit" element={<Audit />} />
                </Route>
              </Route>
              <Route
                path="*"
                element={
                  <p>
                    Không tìm thấy trang. <Link to="/">Về tổng quan</Link>
                  </p>
                }
              />
            </Route>
          </Routes>
        </React.Suspense>
      </BrowserRouter>
    </SessionProvider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
