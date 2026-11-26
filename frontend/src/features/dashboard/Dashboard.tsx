import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useSession } from "../auth/Session";
import { api } from "../../services/api";
import { Card, Status } from "../../components/UI";
export function Dashboard() {
  const { user } = useSession();
  const [records, setRecords] = useState<any[]>([]),
    [error, setError] = useState("");
  useEffect(() => {
    api<any[]>("/records")
      .then(setRecords)
      .catch((e) => setError(e.message));
  }, []);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">KHÔNG GIAN LÀM VIỆC</span>
          <h1>Xin chào, {user?.name}</h1>
          <p>Hồ sơ được bảo vệ. Quyền truy cập được kiểm soát.</p>
        </div>
        <Status value={user?.role || ""} />
      </div>
      <div className="stats">
        <Card>
          <span>Hồ sơ trong phạm vi</span>
          <strong>{records.length}</strong>
        </Card>
        <Card>
          <span>Đã phát hành</span>
          <strong>{records.filter((r) => r.status === "ISSUED").length}</strong>
        </Card>
        <Card>
          <span>Chờ đồng bộ</span>
          <strong>
            {records.filter((r) => r.status === "PENDING_SYNC").length}
          </strong>
        </Card>
      </div>
      <Card title="Bắt đầu công việc">
        <div className="quick-links">
          <Link to="/records">Kho hồ sơ →</Link>
          {user?.role === "HOLDER" && <Link to="/ekyc">Định danh eKYC →</Link>}
          {user?.role === "ADMIN" && (
            <Link to="/admin">Quản trị hệ thống →</Link>
          )}
          <Link to="/verify">Xác minh công khai →</Link>
        </div>
        <p className="muted">
          {error ||
            "Hệ thống thử nghiệm dùng dữ liệu giả. Không dùng kết quả AI làm căn cứ chẩn đoán hoặc xác nhận danh tính tuyệt đối."}
        </p>
      </Card>
      <Card title="Hoạt động hồ sơ gần đây">
        {records.slice(0, 5).map((r) => (
          <div className="row" key={r.id}>
            <div>
              <Link to={"/records/" + r.id}>{r.title}</Link>
              <small>{new Date(r.createdAt).toLocaleString("vi-VN")}</small>
            </div>
            <Status value={r.status} />
          </div>
        ))}
        {!records.length && <p>Chưa có hồ sơ trong phạm vi tài khoản.</p>}
      </Card>
    </>
  );
}
