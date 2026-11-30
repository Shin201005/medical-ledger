import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { api, downloadFile } from "../../services/api";
import { useSession } from "../auth/Session";
import { Card, Field, Action, ErrorBox, Status } from "../../components/UI";
import { prepareAndSign } from "../blockchain/wallet";
export function Records() {
  const { user } = useSession();
  const [rows, setRows] = useState<any[]>([]),
    [users, setUsers] = useState<any[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [key, setKey] = useState(() => crypto.randomUUID());
  const [recordType, setRecordType] = useState("MEDICAL");
  const load = () => api<any[]>("/records").then(setRows);
  useEffect(() => {
    load().catch((e) => setError(e.message));
    if (user?.role === "ISSUER")
      api<any[]>("/users")
        .then(setUsers)
        .catch((e) => setError(e.message));
  }, []);
  return (
    <>
      <h1>Kho hồ sơ y tế</h1>
      <p className="muted">
        Chỉ hiển thị hồ sơ thuộc quyền sở hữu hoặc phạm vi được cấp.
      </p>
      <ErrorBox error={error} />
      {user?.role === "ISSUER" && (
        <Card title="Tạo hồ sơ mới">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              if (form.get("recordType") === "LICENSE" && !form.get("icd10"))
                form.delete("icd10");
              setBusy(true);
              setError("");
              try {
                await api("/records", {
                  method: "POST",
                  body: form,
                  headers: { "Idempotency-Key": key },
                });
                setKey(crypto.randomUUID());
                await load();
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <label className="field">
              Chủ sở hữu đã định danh (bệnh nhân / bác sĩ)
              <select name="ownerId" required>
                <option value="">Chọn bệnh nhân</option>
                {users
                  .filter(
                    (u) => u.role === "HOLDER" && u.ekycStatus === "APPROVED",
                  )
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="field">
              Loại hồ sơ
              <select
                name="recordType"
                value={recordType}
                onChange={(e) => setRecordType(e.target.value)}
              >
                <option value="MEDICAL">Bệnh án / xét nghiệm</option>
                <option value="LICENSE">
                  Chứng chỉ hành nghề (chủ sở hữu phải có profile bác sĩ)
                </option>
              </select>
            </label>
            <div className="grid2">
              <Field name="title" label="Tên hồ sơ" required maxLength={200} />
              <Field
                name="icd10"
                label="Mã ICD-10 (chỉ bệnh án)"
                placeholder="J00"
                required={recordType === "MEDICAL"}
                pattern="[A-Za-z][0-9]{2}(\.[0-9]{1,4})?"
              />
            </div>
            <Field
              name="insuranceId"
              label="Mã BHYT / CCCD (đối chiếu nếu nhập)"
            />
            <Field
              name="file"
              label="Tài liệu PDF, PNG hoặc JPEG (tối đa 10 MB)"
              type="file"
              accept="application/pdf,image/png,image/jpeg"
              required
            />
            <button disabled={busy}>
              {busy ? "Đang mã hóa và tải IPFS…" : "Mã hóa và lưu hồ sơ"}
            </button>
          </form>
        </Card>
      )}
      <Card title="Danh sách hồ sơ">
        {rows.map((r) => (
          <div className="row" key={r.id}>
            <div>
              <Link to={"/records/" + r.id}>{r.title}</Link>
              <small>{r.id}</small>
            </div>
            <Status value={r.status} />
          </div>
        ))}
        {!rows.length && <p>Chưa có hồ sơ.</p>}
      </Card>
    </>
  );
}
export function RecordDetail() {
  const { id } = useParams();
  const { user } = useSession();
  const [r, setR] = useState<any>(),
    [people, setPeople] = useState<any[]>([]),
    [consents, setConsents] = useState<any[]>([]),
    [error, setError] = useState("");
  const load = async () => {
    const record = await api("/records/" + id);
    setR(record);
    if (record.ownerId === user?.id) setConsents(await api("/consent/" + id));
  };
  useEffect(() => {
    load().catch((e) => setError(e.message));
    if (user?.role === "HOLDER")
      api<any[]>("/users")
        .then(setPeople)
        .catch(() => {});
  }, [id]);
  if (!r) return <ErrorBox error={error || "Đang tải hồ sơ…"} />;
  return (
    <>
      <Link to="/records">← Kho hồ sơ</Link>
      <h1>{r.title}</h1>
      <ErrorBox error={error} />
      <Card>
        <div className="row">
          <span>Mã hồ sơ: {r.id}</span>
          <Status value={r.status} />
        </div>
        {r.recordType === "MEDICAL" ? (
          <p>ICD-10: {r.icd10}</p>
        ) : (
          <p>Chứng chỉ hành nghề thuộc quyền sở hữu bác sĩ</p>
        )}
        <p className="break">Giao dịch: {r.txHash || "Chưa phát hành"}</p>
        {r.blockchainHash && (
          <>
            <p className="break">Mã băm blockchain: {r.blockchainHash}</p>
            <p>Công thức: {r.hashScheme}</p>
            <Action
              onClick={async () =>
                navigator.clipboard.writeText(r.blockchainHash)
              }
            >
              Sao chép mã băm blockchain
            </Action>
          </>
        )}
        {user?.role !== "MANAGER" && (
          <Action onClick={() => downloadFile(r.id)}>
            Tải tài liệu đã giải mã
          </Action>
        )}
        {user?.role === "ISSUER" &&
          r.issuerId === user.id &&
          r.status === "PENDING_SYNC" && (
            <Action
              onClick={async () => {
                await prepareAndSign(user, { kind: "ISSUE", recordId: r.id });
                await load();
              }}
            >
              Ký phát hành với MetaMask
            </Action>
          )}
        <p className="muted">
          Thuốc và xét nghiệm phải được đính kèm trong tài liệu khi phát hành.
          Bản nhập cấu trúc là dữ liệu hỗ trợ tra cứu.
        </p>
      </Card>
      {user?.role === "HOLDER" && r.ownerId === user.id && (
        <Card title="Chia sẻ khi chuyển tuyến">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                await prepareAndSign(user, {
                  kind: "GRANT",
                  recordId: r.id,
                  granteeId: f.get("granteeId"),
                  duration: Number(f.get("hours")) * 3600,
                });
                await load();
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            <label className="field">
              Bác sĩ tiếp nhận
              <select name="granteeId" required>
                <option value="">Chọn bác sĩ</option>
                {people
                  .filter((p) => p.id !== user.id)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} • {p.wallet}
                    </option>
                  ))}
              </select>
            </label>
            <Field
              label="Thời hạn (giờ, tối đa 720)"
              name="hours"
              type="number"
              min={1}
              max={720}
              defaultValue={24}
              required
            />
            <button disabled={r.status !== "ISSUED"}>
              Ký cấp quyền bằng MetaMask
            </button>
          </form>
          <h3>Lịch sử chia sẻ</h3>
          {consents.map((c) => (
            <div className="row" key={c.id}>
              <div>
                {c.granteeId}
                <small>
                  Hết hạn: {new Date(c.expiresAt).toLocaleString("vi-VN")}
                </small>
              </div>
              <Action
                onClick={async () => {
                  await prepareAndSign(user, {
                    kind: "REVOKE",
                    recordId: r.id,
                    granteeId: c.granteeId,
                  });
                  await load();
                }}
              >
                Thu hồi
              </Action>
            </div>
          ))}
        </Card>
      )}
      {user?.role === "MANAGER" && (
        <Card title="Hậu kiểm">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const reason = new FormData(e.currentTarget).get("reason");
              try {
                await prepareAndSign(user, {
                  kind: "INVALIDATE",
                  recordId: r.id,
                  reason,
                });
                await load();
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            <Field
              label="Lý do đình chỉ (không ghi trên Blockchain)"
              name="reason"
              minLength={10}
              required
            />
            <button disabled={r.status !== "ISSUED"}>Ký lệnh đình chỉ</button>
          </form>
        </Card>
      )}
      {user?.role === "ISSUER" &&
        r.recordType !== "LICENSE" &&
        r.organizationId === user.organizationId &&
        r.status === "PENDING_SYNC" && (
          <Card title="Nhập đơn thuốc / kết quả xét nghiệm">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                try {
                  await api(`/records/${id}/${f.get("kind")}`, {
                    method: "POST",
                    body: JSON.stringify({
                      data: {
                        items: [{ name: f.get("name"), value: f.get("value") }],
                        note: f.get("note"),
                      },
                    }),
                  });
                  await load();
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              <label className="field">
                Loại dữ liệu
                <select name="kind">
                  <option value="prescription">Đơn thuốc</option>
                  <option value="lab">Xét nghiệm</option>
                </select>
              </label>
              <Field name="name" label="Thuốc / chỉ số" required />
              <Field name="value" label="Liều dùng / giá trị" required />
              <Field name="note" label="Ghi chú" />
              <button>Lưu</button>
            </form>
          </Card>
        )}
      <Card title="Dữ liệu cấu trúc">
        {r.entries.map((e: any) => (
          <div key={e.id}>
            <h3>{e.kind}</h3>
            {e.data.items.map((item: any, i: number) => (
              <p key={i}>
                {item.name}: {item.value}
              </p>
            ))}
            <p>{e.data.note}</p>
          </div>
        ))}
      </Card>
      <Card title="Mã xác minh công khai">
        <QRCodeSVG value={window.location.origin + "/verify?code=" + r.id} />
        <p className="muted">
          QR chỉ chứa mã ngẫu nhiên; người tra cứu không thấy nội dung bệnh án.
        </p>
        <Link to={"/verify?code=" + r.id}>Mở trang xác minh</Link>
      </Card>
    </>
  );
}
