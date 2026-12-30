import { LockKeyhole } from "lucide-react";
import { useState } from "react";
import { api, bootCsrf, setCsrf } from "../../services/api";
import { useSession } from "./Session";
import { PageHeading, Card, Field, ErrorBox } from "../../components/UI";

export function ChangePassword() {
  const { endSession } = useSession();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <>
      <PageHeading icon={LockKeyhole} title="Đổi mật khẩu" />
      <Card title="Bảo mật tài khoản">
        <p>Mật khẩu mới cần ít nhất 12 ký tự.</p>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy) return;
            const form = event.currentTarget;
            const input = Object.fromEntries(new FormData(form));
            setError("");
            if (input.newPassword !== input.confirmPassword) {
              setError("PASSWORD_CONFIRM_MISMATCH");
              return;
            }
            if (
              new TextEncoder().encode(String(input.newPassword)).length > 72
            ) {
              setError("PASSWORD_POLICY");
              return;
            }
            setBusy(true);
            try {
              await api("/auth/change-password", {
                method: "POST",
                body: JSON.stringify(input),
              });
              form.reset();
              setCsrf("");
              endSession();
              await bootCsrf().catch(() => {});
            } catch (failure) {
              setError((failure as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field
            label="Mật khẩu hiện tại"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            required
            maxLength={128}
          />
          <Field
            label="Mật khẩu mới"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={72}
          />
          <Field
            label="Xác nhận mật khẩu mới"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={72}
          />
          <ErrorBox error={error} />
          <button disabled={busy}>
            {busy ? "Đang đổi mật khẩu…" : "Lưu mật khẩu mới"}
          </button>
        </form>
      </Card>
    </>
  );
}
