import { useEffect, useState } from "react";
import { api } from "../../services/api";
import { Card, ErrorBox } from "../../components/UI";
export function Audit() {
  const [rows, setRows] = useState<any[]>([]),
    [error, setError] = useState("");
  useEffect(() => {
    api<any[]>("/audit")
      .then(setRows)
      .catch((e) => setError(e.message));
  }, []);
  return (
    <>
      <h1>Nhật ký nghiệp vụ</h1>
      <ErrorBox error={error} />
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
