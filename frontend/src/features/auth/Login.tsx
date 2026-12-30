import { useState } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  FileCheck2,
  HeartPulse,
  KeyRound,
  ShieldCheck,
} from "lucide-react";
import { Link, Navigate } from "react-router-dom";
import { useSession } from "./Session";
import { Card, Field, ErrorBox } from "../../components/UI";

export function Login() {
  const { user, login } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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
    <main className="access-page">
      <section className="access-intro">
        <div className="access-brand">
          <HeartPulse size={26} aria-hidden /> Medical Ledger
        </div>
        <h1>Hồ sơ y tế tập trung</h1>
        <p>Quản lý và chia sẻ hồ sơ theo quyền của từng tài khoản.</p>
        <div className="access-features">
          <div>
            <ShieldCheck size={20} aria-hidden />
            <span>Phân quyền đọc và chia sẻ hồ sơ</span>
          </div>
          <div>
            <KeyRound size={20} aria-hidden />
            <span>Mã hóa tài liệu đính kèm</span>
          </div>
          <div>
            <FileCheck2 size={20} aria-hidden />
            <span>Xác minh tình trạng phát hành</span>
          </div>
        </div>
        <p className="access-note">
          Môi trường nghiên cứu · Chỉ sử dụng dữ liệu giả
        </p>
      </section>
      <div className="access-form">
        <Card title="Đăng nhập hệ thống">
          <p>Dùng tài khoản được quản trị viên cấp.</p>
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              if (busy) return;
              setBusy(true);
              setError("");
              try {
                await login(email, password);
              } catch (failure) {
                setError((failure as Error).message);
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
            <div className="access-password">
              <Field
                label="Mật khẩu"
                type={passwordVisible ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="access-password-toggle"
                aria-label={passwordVisible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                onClick={() => setPasswordVisible((visible) => !visible)}
              >
                {passwordVisible ? (
                  <EyeOff size={18} aria-hidden />
                ) : (
                  <Eye size={18} aria-hidden />
                )}
              </button>
            </div>
            <ErrorBox error={error} />
            <button className="access-submit" disabled={busy}>
              {busy ? "Đang đăng nhập…" : "Đăng nhập"}{" "}
              <ArrowRight size={18} aria-hidden />
            </button>
          </form>
          <Link className="access-verify" to="/verify">
            Xác minh hồ sơ công khai <ArrowRight size={15} aria-hidden />
          </Link>
        </Card>
      </div>
    </main>
  );
}
