import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate, Link } from "react-router-dom";
import { SessionProvider } from "./features/auth/Session";
import { WorkspaceLayout } from "./app/WorkspaceLayout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { Login } from "./features/auth/Login";
const AuthorizationLab = React.lazy(() =>
  import("./features/authorization-lab/AuthorizationLab").then((m) => ({
    default: m.AuthorizationLab,
  })),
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
import "./app/workspace.css";
import "./app/theme.css";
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
            <Route element={<WorkspaceLayout />}>
              <Route path="/verify" element={<Verify />} />
              <Route element={<ProtectedRoute />}>
                <Route index element={<Dashboard />} />
                <Route
                  path="assistant"
                  element={
                    <Navigate to="/" replace state={{ openAssistant: true }} />
                  }
                />
                <Route
                  element={
                    <ProtectedRoute roles={["ISSUER", "HOLDER", "MANAGER"]} />
                  }
                >
                  <Route path="records" element={<Records />} />
                  <Route path="records/:id" element={<RecordDetail />} />
                </Route>
                <Route path="transactions" element={<Transactions />} />
                <Route path="image-lab" element={<ImageLab />} />
                <Route
                  path="authorization-lab"
                  element={<AuthorizationLab />}
                />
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
