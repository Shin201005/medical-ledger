import { UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, bootCsrf, setCsrf } from "../../services/api";
import { useSession } from "./Session";
import { PageHeading, Card, Field, ErrorBox } from "../../components/UI";
export function AccountProfile({
  targetId,
  organizations = [],
  editable = true,
  onClose,
  onSaved,
}: {
  targetId?: string;
  organizations?: { id: string; name: string }[];
  editable?: boolean;
  onClose?: () => void;
  onSaved?: () => Promise<void>;
}) {
  const { user, endSession } = useSession();
  const [account, setAccount] = useState<any>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [resetBusy, setResetBusy] = useState(false),
    [resetError, setResetError] = useState(""),
    [resetNotice, setResetNotice] = useState("");
  const container = useRef<HTMLDivElement>(null);
  const admin = !!targetId;
  const self = !targetId || targetId === user?.id;
  useEffect(() => {
    let alive = true;
    setAccount(undefined);
    setError("");
    setNotice("");
    setResetError("");
    setResetNotice("");
    api(targetId ? `/users/${targetId}` : "/auth/profile")
      .then((value) => {
        if (alive) {
          setAccount(value);
          if (targetId)
            container.current?.scrollIntoView({
              block: "start",
              behavior: "smooth",
            });
        }
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [targetId]);
  return (
    <div ref={container}>
      <PageHeading
        icon={UserRound}
        title={admin ? "Thông tin tài khoản được chọn" : "Thông tin tài khoản"}
      />
      <Card title={editable ? "Xem và chỉnh sửa" : "Chi tiết tài khoản"}>
        <ErrorBox error={error} />
        {notice && <p role="status">{notice}</p>}
        {account ? (
          <>
            <dl>
              <dt>ID</dt>
              <dd>{account.id}</dd>
              <dt>Ví đã liên kết</dt>
              <dd>{account.wallet || "Chưa liên kết"}</dd>
              <dt>Vai trò / trạng thái</dt>
              <dd>
                {account.role} • {account.active ? "Đang hoạt động" : "Đã khóa"}{" "}
                • eKYC: {account.ekycStatus}
              </dd>
              <dt>Ngày tạo</dt>
              <dd>{new Date(account.createdAt).toLocaleString("vi-VN")}</dd>
            </dl>
            <p className="muted">
              Lưu thay đổi sẽ đăng xuất các phiên của tài khoản được sửa. Đổi họ
              tên hoặc dữ liệu định danh yêu cầu eKYC lại. Ví chỉ đổi qua Liên
              kết ví / mạng; mật khẩu đổi ở mục Đổi mật khẩu.
            </p>
            <form
              key={`${account.id}-${editable}`}
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy || !editable) return;
                const values = Object.fromEntries(
                  new FormData(e.currentTarget),
                );
                const body: any = { name: values.name, email: values.email };
                if (admin && !self) {
                  body.role = values.role;
                  body.organizationId = values.organizationId || null;
                  body.active = values.active === "true";
                }
                if (account.profile || account.role === "HOLDER") {
                  const insuranceId = String(values.insuranceId || "")
                    .trim()
                    .toUpperCase();
                  const birthDate = String(values.birthDate || "").trim();
                  if (
                    insuranceId &&
                    insuranceId !== (account.profile?.insuranceId || "")
                  )
                    body.insuranceId = insuranceId;
                  if (
                    birthDate &&
                    birthDate !== (account.profile?.birthDate || "")
                  )
                    body.birthDate = birthDate;
                }
                if (!admin) body.currentPassword = values.currentPassword;
                setBusy(true);
                setError("");
                try {
                  const saved = await api(
                    targetId ? `/users/${targetId}` : "/auth/profile",
                    { method: "PATCH", body: JSON.stringify(body) },
                  );
                  if (self) {
                    setCsrf("");
                    endSession();
                    await bootCsrf().catch(() => {});
                  } else {
                    setAccount(saved);
                    await onSaved?.();
                    setNotice(
                      "Đã lưu thông tin. Người dùng đăng nhập lại bằng email mới nếu đã thay đổi.",
                    );
                  }
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <div className="grid2">
                <Field
                  label="Họ tên tài khoản"
                  name="name"
                  defaultValue={account.name}
                  required
                  maxLength={150}
                  disabled={busy || !editable}
                />
                <Field
                  label="Email tài khoản"
                  name="email"
                  type="email"
                  defaultValue={account.email}
                  required
                  disabled={busy || !editable}
                />
              </div>
              {admin && !self && (
                <>
                  <label className="field">
                    Vai trò tài khoản
                    <select
                      name="role"
                      defaultValue={account.role}
                      disabled={busy || !editable}
                    >
                      {["ADMIN", "ISSUER", "HOLDER", "MANAGER"].map((role) => (
                        <option key={role}>{role}</option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    Cơ sở tài khoản
                    <select
                      name="organizationId"
                      defaultValue={account.organizationId || ""}
                      disabled={busy || !editable}
                    >
                      <option value="">Không có</option>
                      {organizations.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    Trạng thái tài khoản
                    <select
                      name="active"
                      defaultValue={String(account.active)}
                      disabled={busy || !editable}
                    >
                      <option value="true">Đang hoạt động</option>
                      <option value="false">Đã khóa</option>
                    </select>
                  </label>
                </>
              )}
              {(account.profile || account.role === "HOLDER") && (
                <>
                  <p>
                    Hồ sơ nghiệp vụ: {account.profile?.kind || "PATIENT (chưa khởi tạo)"}
                  </p>
                  <div className="grid2">
                    <Field
                      label="Mã BHYT / CCCD đăng ký"
                      name="insuranceId"
                      defaultValue={account.profile?.insuranceId || ""}
                      disabled={busy || !editable}
                      pattern="([0-9]{10}|[0-9]{12}|[A-Za-z]{2}[0-9]{13})"
                    />
                    <Field
                      label="Ngày sinh đăng ký"
                      name="birthDate"
                      type="date"
                      defaultValue={account.profile?.birthDate || ""}
                      disabled={busy || !editable}
                    />
                  </div>
                  {!admin && (
                    <p className="muted">
                      Đổi họ tên, mã BHYT/CCCD hoặc ngày sinh sẽ đặt lại eKYC về
                      chưa xác minh và đăng xuất phiên hiện tại.
                    </p>
                  )}
                </>
              )}
              {!admin && editable && (
                <Field
                  label="Mật khẩu hiện tại để lưu thông tin"
                  name="currentPassword"
                  type="password"
                  required
                  maxLength={128}
                  autoComplete="current-password"
                  disabled={busy}
                />
              )}
              {editable && (
                <button disabled={busy}>
                  {busy ? "Đang lưu…" : "Lưu thông tin tài khoản"}
                </button>
              )}
              {onClose && (
                <button type="button" disabled={busy} onClick={onClose}>
                  Đóng thông tin
                </button>
              )}
            </form>
          </>
        ) : (
          !error && <p>Đang tải tài khoản…</p>
        )}
      </Card>
      {admin && editable && !self && account && account.role !== "ADMIN" && (
        <Card title="Cấp lại mật khẩu cho tài khoản">
          <p className="muted">
            Thao tác này đặt mật khẩu mới cho tài khoản {account.email}, hủy
            toàn bộ phiên đăng nhập cũ và ghi nhật ký bảo mật. Không áp dụng cho
            tài khoản ADMIN.
          </p>
          <ErrorBox error={resetError} />
          {resetNotice && <p role="status">{resetNotice}</p>}
          <form
            key={`reset-${account.id}`}
            onSubmit={async (e) => {
              e.preventDefault();
              if (resetBusy || !targetId) return;
              const form = e.currentTarget;
              const values = Object.fromEntries(new FormData(form));
              const currentPassword = String(values.currentPassword || "");
              const newPassword = String(values.newPassword || "");
              const confirmPassword = String(values.confirmPassword || "");
              if (newPassword !== confirmPassword) {
                setResetError("Xác nhận mật khẩu mới không khớp.");
                return;
              }
              setResetBusy(true);
              setResetError("");
              setResetNotice("");
              try {
                await api(`/users/${targetId}/reset-password`, {
                  method: "POST",
                  body: JSON.stringify({
                    currentPassword,
                    newPassword,
                    confirmPassword,
                  }),
                });
                form.reset();
                setResetNotice(
                  "Đã cấp lại mật khẩu và đăng xuất toàn bộ phiên cũ của tài khoản. Hãy bàn giao mật khẩu tạm qua kênh an toàn và nhắc người dùng đổi lại ngay sau khi đăng nhập.",
                );
              } catch (err) {
                setResetError((err as Error).message);
              } finally {
                setResetBusy(false);
              }
            }}
          >
            <Field
              label="Mật khẩu hiện tại của ADMIN"
              name="currentPassword"
              type="password"
              required
              maxLength={128}
              autoComplete="current-password"
              disabled={resetBusy}
            />
            <div className="grid2">
              <Field
                label="Mật khẩu mới (12–72 byte)"
                name="newPassword"
                type="password"
                required
                minLength={12}
                maxLength={72}
                autoComplete="new-password"
                disabled={resetBusy}
              />
              <Field
                label="Xác nhận mật khẩu mới"
                name="confirmPassword"
                type="password"
                required
                minLength={12}
                maxLength={72}
                autoComplete="new-password"
                disabled={resetBusy}
              />
            </div>
            <button disabled={resetBusy}>
              {resetBusy ? "Đang cấp lại…" : "Cấp lại mật khẩu"}
            </button>
          </form>
        </Card>
      )}
    </div>
  );
}
