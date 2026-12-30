import { Building2 } from "lucide-react";
import { AccountProfile } from "../auth/AccountProfile";
import { useEffect, useState } from "react";
import { api } from "../../services/api";
import { useSession } from "../auth/Session";
import {
  PageHeading,
  Card,
  Field,
  Action,
  ErrorBox,
  Status,
} from "../../components/UI";
import { prepareAndSign } from "../blockchain/wallet";
export function Admin() {
  const { user } = useSession();
  const [selectedAccount, setSelectedAccount] = useState<{
    id: string;
    edit: boolean;
  } | null>(null);
  const [users, setUsers] = useState<any[]>([]),
    [orgs, setOrgs] = useState<any[]>([]),
    [health, setHealth] = useState<any>(),
    [error, setError] = useState("");
  const [accountQuery, setAccountQuery] = useState("");
  const [accountRole, setAccountRole] = useState("");
  const query = accountQuery.trim().toLocaleLowerCase("vi");
  const visibleUsers = users.filter(
    (account) =>
      (!accountRole || account.role === accountRole) &&
      [account.name, account.email].some((value) =>
        String(value ?? "")
          .toLocaleLowerCase("vi")
          .includes(query),
      ),
  );
  async function load() {
    setUsers(await api("/users"));
    setOrgs(await api("/hospitals"));
  }
  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);
  return (
    <>
      <PageHeading
        icon={Building2}
        title="Quản trị hệ thống"
        description="Quản lý cơ sở, tài khoản và quyền phát hành."
      />
      <ErrorBox error={error} />
      <Card title="Tình trạng dịch vụ">
        <Action
          onClick={async () => {
            try {
              setHealth(await api("/system/health"));
            } catch (e) {
              const failure = e as Error & { data?: any };
              if (failure.data) setHealth(failure.data);
              setError(
                "Một hoặc nhiều dịch vụ chưa sẵn sàng. Kiểm tra Docker logs.",
              );
            }
          }}
        >
          Kiểm tra kết nối
        </Action>
        {health &&
          Object.entries(health.services).map(([name, status]) => (
            <div className="row" key={name}>
              <span>{name}</span>
              <Status value={String(status)} />
            </div>
          ))}
      </Card>
      <div className="grid2">
        <Card title="Cấp phép cơ sở y tế">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api("/hospitals", {
                  method: "POST",
                  body: JSON.stringify(
                    Object.fromEntries(new FormData(e.currentTarget)),
                  ),
                });
                await load();
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            <Field label="Tên cơ sở" name="name" required />
            <Field
              label="Mã cơ sở"
              name="code"
              required
              pattern="[A-Z0-9_-]{2,40}"
            />
            <button>Thêm cơ sở</button>
          </form>
          {orgs.map((o) => (
            <p key={o.id}>
              {o.code} • {o.name}
            </p>
          ))}
        </Card>
        <Card title="Cấp tài khoản">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const values = Object.fromEntries(new FormData(e.currentTarget));
              const body = Object.fromEntries(
                Object.entries(values).filter(([, v]) => v !== ""),
              );
              try {
                await api("/users", {
                  method: "POST",
                  body: JSON.stringify(body),
                });
                await load();
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            <Field
              name="id"
              label="ID tài khoản (UUID, để trống để tự tạo)"
              placeholder="Tự động tạo ID nếu để trống"
            />
            <Field name="name" label="Họ tên" required />
            <Field name="email" label="Email" type="email" required />
            <Field
              name="password"
              label="Mật khẩu ban đầu (tối thiểu 12 ký tự)"
              type="password"
              minLength={12}
              maxLength={72}
              required
            />
            <label className="field">
              Vai trò
              <select name="role">
                <option>HOLDER</option>
                <option>ISSUER</option>
                <option>MANAGER</option>
                <option>ADMIN</option>
              </select>
            </label>
            <label className="field">
              Hồ sơ nghiệp vụ
              <select name="profile">
                <option value="">Không có</option>
                <option value="PATIENT">Bệnh nhân</option>
                <option value="DOCTOR">Bác sĩ</option>
              </select>
            </label>
            <label className="field">
              Cơ sở / phạm vi thanh tra
              <select name="organizationId">
                <option value="">Không có</option>
                {orgs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </label>
            <Field label="Ví Blockchain" name="wallet" placeholder="0x…" />
            <Field
              label="BHYT / CCCD đã đăng ký (dữ liệu giả)"
              name="insuranceId"
            />
            <Field
              label="Ngày sinh (phục vụ đối chiếu eKYC)"
              name="birthDate"
              type="date"
            />
            <button>Cấp tài khoản</button>
          </form>
        </Card>
      </div>
      {selectedAccount && (
        <AccountProfile
          key={`${selectedAccount.id}-${selectedAccount.edit}`}
          targetId={selectedAccount.id}
          organizations={orgs}
          editable={selectedAccount.edit}
          onClose={() => setSelectedAccount(null)}
          onSaved={load}
        />
      )}
      <Card title="Tài khoản và whitelist">
        <div className="ui-filters">
          <Field
            label="Tìm tài khoản theo tên hoặc email"
            type="search"
            value={accountQuery}
            onChange={(event) => setAccountQuery(event.target.value)}
          />
          <label className="field">
            <span>Vai trò</span>
            <select
              value={accountRole}
              onChange={(event) => setAccountRole(event.target.value)}
            >
              <option value="">Tất cả vai trò</option>
              {["ADMIN", "ISSUER", "HOLDER", "MANAGER"].map((role) => (
                <option key={role}>{role}</option>
              ))}
            </select>
          </label>
        </div>
        {!visibleUsers.length && (
          <p className="ui-empty">
            {users.length
              ? "Không có tài khoản khớp bộ lọc."
              : "Chưa có tài khoản."}
          </p>
        )}

        <div
          className="account-list"
          tabIndex={0}
          role="region"
          aria-label="Danh sách tài khoản và thao tác"
        >
          {visibleUsers.map((u) => (
            <div className="row account-row" key={u.id}>
              <div>
                <b>{u.name}</b>
                <small>
                  {u.email} • {u.role} • {u.ekycStatus}
                </small>
              </div>
              <div className="actions account-actions">
                <Action
                  onClick={async () =>
                    setSelectedAccount({ id: u.id, edit: false })
                  }
                >
                  Xem thông tin
                </Action>
                <Action
                  onClick={async () =>
                    setSelectedAccount({ id: u.id, edit: true })
                  }
                >
                  Sửa thông tin
                </Action>
                {u.id !== user?.id && (
                  <select
                    aria-label={"Vai trò của " + u.name}
                    value={u.role}
                    onChange={async (e) => {
                      try {
                        await api("/users/" + u.id, {
                          method: "PATCH",
                          body: JSON.stringify({ role: e.target.value }),
                        });
                        await load();
                      } catch (e) {
                        setError((e as Error).message);
                      }
                    }}
                  >
                    <option>ADMIN</option>
                    <option>ISSUER</option>
                    <option>HOLDER</option>
                    <option>MANAGER</option>
                  </select>
                )}
                {["ISSUER", "MANAGER"].includes(u.role) && (
                  <>
                    <Action
                      onClick={() =>
                        prepareAndSign(user!, { kind: "SCOPE", userId: u.id })
                      }
                    >
                      Gắn cơ sở
                    </Action>
                    <Action
                      onClick={() =>
                        prepareAndSign(user!, {
                          kind: "WHITELIST",
                          userId: u.id,
                          enabled: true,
                        })
                      }
                    >
                      Cấp whitelist
                    </Action>
                    <Action
                      onClick={() =>
                        prepareAndSign(user!, {
                          kind: "WHITELIST",
                          userId: u.id,
                          enabled: false,
                        })
                      }
                    >
                      Gỡ whitelist
                    </Action>
                  </>
                )}
                {u.id !== user?.id && (
                  <Action
                    onClick={async () => {
                      await api("/users/" + u.id, {
                        method: "PATCH",
                        body: JSON.stringify({ active: !u.active }),
                      });
                      await load();
                    }}
                  >
                    {u.active ? "Khóa tài khoản" : "Mở tài khoản"}
                  </Action>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Hồ sơ bác sĩ / chứng chỉ hành nghề">
        <p className="muted">
          Chứng chỉ là hồ sơ do cơ sở phát hành, chủ sở hữu là tài khoản HOLDER
          bác sĩ. Nhập thông tin profile hỗ trợ tra cứu bên dưới.
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            try {
              await api("/doctors", {
                method: "POST",
                body: JSON.stringify({
                  userId: f.get("userId"),
                  data: {
                    license: f.get("license"),
                    specialty: f.get("specialty"),
                  },
                }),
              });
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          <label className="field">
            Tài khoản
            <select name="userId">
              {users
                .filter((u) => ["HOLDER", "ISSUER"].includes(u.role))
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
            </select>
          </label>
          <Field name="license" label="Mã chứng chỉ" required />
          <Field name="specialty" label="Chuyên khoa" required />
          <button>Lưu thông tin bác sĩ</button>
        </form>
      </Card>
    </>
  );
}
