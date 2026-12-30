import { Activity } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../../services/api";
import { useSession } from "../auth/Session";
import { PageHeading, Card, ErrorBox, Action } from "../../components/UI";
export function Audit() {
  const { user } = useSession();
  const [integrity, setIntegrity] = useState<any>(null);
  const [checkpointResult, setCheckpointResult] = useState("");
  const [rows, setRows] = useState<any[]>([]),
    [error, setError] = useState("");
  useEffect(() => {
    api<any[]>("/audit")
      .then(setRows)
      .catch((e) => setError(e.message));
  }, []);
  return (
    <>
      <PageHeading
        icon={Activity}
        title="Nhật ký nghiệp vụ"
        description="Xem các sự kiện trong phạm vi tài khoản."
      />
      <ErrorBox error={error} />
      {user?.role === "ADMIN" && (
        <Card title="Kiểm tra toàn vẹn nhật ký">
          <Action
            onClick={async () => {
              setIntegrity(await api("/audit/integrity"));
            }}
          >
            Kiểm tra chữ ký và Cassandra
          </Action>
          <Action
            onClick={async () => {
              const data = await api("/audit/checkpoint");
              const url = URL.createObjectURL(
                new Blob([JSON.stringify(data, null, 2)], {
                  type: "application/json",
                }),
              );
              const a = document.createElement("a");
              a.href = url;
              a.download = "audit-checkpoint.json";
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
          >
            Tải checkpoint audit
          </Action>
          {checkpointResult && <p role="status">{checkpointResult}</p>}
          <label className="field">
            Kiểm tra checkpoint đã lưu
            <input
              type="file"
              accept="application/json,.json"
              onChange={async (event) => {
                setError("");
                const file = event.target.files?.[0];
                if (!file) return;
                try {
                  if (file.size > 800000)
                    throw new Error("Checkpoint tối đa 800 KB.");
                  const result = await api<any>("/audit/checkpoint/verify", {
                    method: "POST",
                    body: await file.text(),
                  });
                  setError(
                    result.valid
                      ? ""
                      : `Checkpoint có ${result.issues.length} sự kiện mất/đổi.`,
                  );
                  if (result.valid) setIntegrity(null);
                  setCheckpointResult(
                    result.valid
                      ? "Các sự kiện trong checkpoint khớp PostgreSQL."
                      : `Phát hiện ${result.issues.length} sự kiện mất/đổi.`,
                  );
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            />
          </label>
          {integrity && (
            <>
              <p role="status">
                Đã kiểm tra {integrity.checked}/{integrity.total} sự kiện;{" "}
                {integrity.issues.length} sai khác, {integrity.pending} chờ đồng
                bộ, {integrity.legacyUnsigned} log cũ chưa ký.
              </p>
              <p>
                {integrity.valid
                  ? "Các sự kiện được kiểm tra khớp."
                  : "Chưa thể xác nhận toàn vẹn; xem số sai khác và trạng thái đồng bộ."}
              </p>
              <p>{integrity.notice}</p>
            </>
          )}
        </Card>
      )}
      <Card title="Sự kiện trong phạm vi">
        {rows.map((r) => (
          <div className="row" key={r.id}>
            <div>
              {r.action}
              <small>
                {r.actorId || "Hệ thống"} • {r.outcome}
              </small>
              {r.context?.ip && (
                <small>
                  IP: {r.context.ip} • {r.context.role || "Chưa đăng nhập"}
                </small>
              )}
            </div>
            <div>
              <small>{new Date(r.createdAt).toLocaleString("vi-VN")}</small>
              <small>
                {r.deliveredAt ? "Đã chuyển Cassandra" : "Đang chờ Cassandra"}
              </small>
            </div>
          </div>
        ))}
      </Card>
    </>
  );
}
