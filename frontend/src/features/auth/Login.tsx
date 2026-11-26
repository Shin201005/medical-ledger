import { useState } from "react";
import { Navigate } from "react-router-dom";
import { useSession } from "./Session";
import { Card, Field, ErrorBox } from "../../components/UI";
export function Login() {
  const { user, login } = useSession();
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  if (user)
    return (
      <Navigate
        to={
          user.role === "HOLDER" && user.ekycStatus !== "APPROVED"
            ? "/ekyc"
            : "/"
        }
        replace
      />
    );
  return (
    <div className="login">
      <div>
        <span className="eyebrow">HỒ SƠ Y TẾ • QUYỀN SỞ HỮU CỦA BẠN</span>
        <h1>
          Kết nối chăm sóc.
          <br />
          Bảo vệ niềm tin.
        </h1>
        <p>
          Quản lý, chia sẻ và xác minh hồ sơ y tế trên một nền tảng minh bạch.
        </p>
        <p className="muted">Môi trường nghiên cứu • Chỉ sử dụng dữ liệu giả</p>
      </div>
      <Card title="Đăng nhập hệ thống">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              await login(email, password);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field
            label="Email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Field
            label="Mật khẩu"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <ErrorBox error={error} />
          <button disabled={busy}>
            {busy ? "Đang đăng nhập…" : "Đăng nhập"}
          </button>
        </form>
        <a href="/verify">Xác minh hồ sơ công khai →</a>
      </Card>
    </div>
  );
}
