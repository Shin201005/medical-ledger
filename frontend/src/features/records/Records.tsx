import { FolderHeart } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { api, downloadFile } from "../../services/api";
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
import { createExamPdf } from "./exam-pdf";
export function Records() {
  const { user } = useSession();
  const [rows, setRows] = useState<any[]>([]),
    [users, setUsers] = useState<any[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [key, setKey] = useState(() => crypto.randomUUID());
  const [recordType, setRecordType] = useState("MEDICAL");
  const [attachment, setAttachment] = useState<"upload" | "form">("upload");
  const [ownerId, setOwnerId] = useState("");
  const [recordSearch, setRecordSearch] = useState("");
  const [recordStatus, setRecordStatus] = useState("");
  const [examDate, setExamDate] = useState("");
  const [examResult, setExamResult] = useState("");
  const [examNotes, setExamNotes] = useState("");
  const eligibleOwners = users.filter(
    (u) => u.role === "HOLDER" && u.ekycStatus === "APPROVED",
  );
  const owner = eligibleOwners.find((u) => u.id === ownerId);
  const useExamForm = recordType === "MEDICAL" && attachment === "form";
  const load = () => api<any[]>("/records").then(setRows);
  const term = recordSearch.trim().toLocaleLowerCase("vi");
  const visibleRecords = rows.filter(
    (record) =>
      (!recordStatus || record.status === recordStatus) &&
      [record.title, record.id, record.icd10].some((value) =>
        String(value ?? "")
          .toLocaleLowerCase("vi")
          .includes(term),
      ),
  );
  useEffect(() => {
    load().catch((e) => setError(e.message));
    if (user?.role === "ISSUER")
      api<any[]>("/users")
        .then(setUsers)
        .catch((e) => setError(e.message));
  }, []);
  return (
    <>
      <PageHeading
        icon={FolderHeart}
        title="Kho hồ sơ y tế"
        description="Tạo và xem hồ sơ trong phạm vi tài khoản."
      />
      <ErrorBox error={error} />
      {user?.role === "ISSUER" && (
        <Card title="Tạo hồ sơ mới">
          <form
            onChange={() => setKey(crypto.randomUUID())}
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              const formElement = e.currentTarget;
              const form = new FormData(formElement);
              const image = form.get("examImage");
              form.delete("examImage");
              const insuranceId = String(form.get("insuranceId") || "").trim();
              if (insuranceId) form.set("insuranceId", insuranceId);
              else form.delete("insuranceId");
              if (form.get("recordType") === "LICENSE" && !form.get("icd10"))
                form.delete("icd10");
              setBusy(true);
              setError("");
              try {
                if (useExamForm) {
                  const title = String(form.get("title") || "").trim();
                  if (
                    !owner?.name ||
                    !examDate ||
                    !title ||
                    !examResult.trim()
                  ) {
                    throw new Error(
                      "Chọn bệnh nhân và nhập ngày khám, tên hồ sơ, kết quả khám.",
                    );
                  }
                  const pdf = await createExamPdf(
                    {
                      patientName: owner.name,
                      examDate,
                      title,
                      icd10: String(form.get("icd10") || "")
                        .trim()
                        .toUpperCase(),
                      result: examResult.trim(),
                      notes: examNotes.trim(),
                    },
                    image instanceof File && image.name ? image : undefined,
                  );
                  form.set("file", pdf);
                }
                await api("/records", {
                  method: "POST",
                  body: form,
                  headers: { "Idempotency-Key": key },
                });
                setKey(crypto.randomUUID());
                setExamDate("");
                setExamResult("");
                setExamNotes("");
                const imageField = formElement.elements.namedItem("examImage");
                if (imageField instanceof HTMLInputElement)
                  imageField.value = "";
                await load();
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <fieldset disabled={busy} className="m-0 min-w-0 border-0 p-0">
              <label className="field">
                Chủ sở hữu đã định danh (bệnh nhân / bác sĩ)
                <select
                  name="ownerId"
                  value={ownerId}
                  onChange={(e) => setOwnerId(e.target.value)}
                  required
                >
                  <option value="">Chọn bệnh nhân</option>
                  {eligibleOwners.map((u) => (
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
                <Field
                  name="title"
                  label="Tên hồ sơ"
                  required
                  maxLength={200}
                />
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
              {recordType === "MEDICAL" && (
                <label className="field">
                  <span>Nguồn tài liệu</span>
                  <select
                    value={attachment}
                    onChange={(e) =>
                      setAttachment(
                        e.target.value === "form" ? "form" : "upload",
                      )
                    }
                  >
                    <option value="upload">Đính kèm tệp có sẵn</option>
                    <option value="form">
                      Tạo PDF kết quả khám từ biểu mẫu
                    </option>
                  </select>
                </label>
              )}
              {useExamForm ? (
                <>
                  <div className="grid2">
                    <Field
                      label="Tên bệnh nhân trên PDF"
                      value={owner?.name || ""}
                      placeholder="Chọn bệnh nhân ở trên"
                      readOnly
                    />
                    <Field
                      label="Ngày khám"
                      type="date"
                      value={examDate}
                      onChange={(e) => setExamDate(e.target.value)}
                      required
                    />
                  </div>
                  <label className="field">
                    <span>Kết quả khám</span>
                    <textarea
                      className="w-full rounded-lg border border-slate-300 p-3"
                      rows={4}
                      value={examResult}
                      onChange={(e) => setExamResult(e.target.value)}
                      maxLength={4000}
                      required
                    />
                  </label>
                  <label className="field">
                    <span>Ghi chú (không bắt buộc)</span>
                    <textarea
                      className="w-full rounded-lg border border-slate-300 p-3"
                      rows={2}
                      value={examNotes}
                      onChange={(e) => setExamNotes(e.target.value)}
                      maxLength={1000}
                    />
                  </label>
                  <Field
                    name="examImage"
                    label="Chèn ảnh vào PDF (PNG/JPEG, tối đa 5 MB, không bắt buộc)"
                    type="file"
                    accept="image/png,image/jpeg"
                  />
                  <p className="muted">Ảnh sẽ nằm ở trang cuối của PDF.</p>
                </>
              ) : (
                <Field
                  name="file"
                  label="Tài liệu PDF, PNG hoặc JPEG (tối đa 10 MB)"
                  type="file"
                  accept="application/pdf,image/png,image/jpeg"
                  required
                />
              )}
              <button disabled={busy}>
                {busy
                  ? "Đang mã hóa và tải IPFS…"
                  : useExamForm
                    ? "Tạo PDF, mã hóa và lưu hồ sơ"
                    : "Mã hóa và lưu hồ sơ"}
              </button>
            </fieldset>
          </form>
        </Card>
      )}
      <Card title="Danh sách hồ sơ">
        <div className="ui-filters">
          <Field
            label="Tìm theo tên, mã hồ sơ hoặc ICD-10"
            type="search"
            value={recordSearch}
            onChange={(e) => setRecordSearch(e.target.value)}
          />
          <label className="field">
            <span>Trạng thái</span>
            <select
              value={recordStatus}
              onChange={(e) => setRecordStatus(e.target.value)}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="ISSUED">Đã phát hành</option>
              <option value="PENDING_SYNC">Chờ ký / đồng bộ</option>
              <option value="UPLOADING">Đang tải lên</option>
              <option value="UPLOAD_FAILED">Tải lên thất bại</option>
              <option value="INVALIDATED">Đã đình chỉ</option>
            </select>
          </label>
        </div>
        {visibleRecords.map((r) => (
          <div className="row" key={r.id}>
            <div>
              <Link to={"/records/" + r.id}>{r.title}</Link>
              <small>{r.id}</small>
            </div>
            <Status value={r.status} />
          </div>
        ))}
        {!visibleRecords.length && (
          <p className="ui-empty">
            {rows.length ? "Không có hồ sơ khớp bộ lọc." : "Chưa có hồ sơ."}
          </p>
        )}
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
      <PageHeading icon={FolderHeart} title={r.title}>
        <Status value={r.status} />
      </PageHeading>
      <ErrorBox error={error} />
      <Card>
        <div className="row">
          <span>Mã hồ sơ: {r.id}</span>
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
