import { useEffect, useState } from "react";
import {
  ArrowRight,
  CircleCheck,
  Clock3,
  FolderHeart,
  Plus,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useSession } from "../auth/Session";
import { api } from "../../services/api";
import { ErrorBox, Status } from "../../components/UI";
import { navigationFor, roleNames } from "../../app/navigation";

type RecordSummary = {
  id: string;
  title: string;
  status: string;
  createdAt: string;
};

export function Dashboard() {
  const { user } = useSession();
  const [records, setRecords] = useState<RecordSummary[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const canSeeRecords = user?.role !== "ADMIN";

  useEffect(() => {
    if (!user || !canSeeRecords) return;
    let current = true;
    setRecords(null);
    setError("");
    api<RecordSummary[]>("/records").then(
      (items) => {
        if (current) setRecords(items);
      },
      (failure: Error) => {
        if (current) setError(failure.message);
      },
    );
    return () => {
      current = false;
    };
  }, [user?.id, canSeeRecords]);

  if (!user) return null;
  const text = query.trim().toLocaleLowerCase("vi");
  const groups = navigationFor(user.role)
    .map((group) => ({
      ...group,
      items: group.items.filter(
        ({ to, label, description }) =>
          to !== "/" &&
          (to !== "/records" || canSeeRecords) &&
          `${label} ${description}`.toLocaleLowerCase("vi").includes(text),
      ),
    }))
    .filter(({ items }) => items.length > 0);
  const shortcuts =
    user.role === "ISSUER"
      ? { to: "/records", label: "Tạo hồ sơ", icon: Plus }
      : user.role === "ADMIN"
        ? { to: "/admin", label: "Mở quản trị", icon: ArrowRight }
        : { to: "/records", label: "Mở kho hồ sơ", icon: ArrowRight };
  const summary = [
    { label: "Hồ sơ hiển thị", value: records?.length, Icon: FolderHeart },
    {
      label: "Đã phát hành",
      value: records?.filter(({ status }) => status === "ISSUED").length,
      Icon: CircleCheck,
    },
    {
      label: "Chờ ký / đồng bộ",
      value: records?.filter(({ status }) => status === "PENDING_SYNC").length,
      Icon: Clock3,
    },
  ];

  return (
    <div className="desk">
      <section className="desk-hero">
        <div>
          <span className="desk-role">{roleNames[user.role] || user.role}</span>
          <h1>Xin chào, {user.name}</h1>
          <p>Chọn chức năng để bắt đầu công việc của bạn.</p>
        </div>
        <Link className="desk-primary" to={shortcuts.to}>
          <shortcuts.icon size={17} aria-hidden /> {shortcuts.label}
        </Link>
      </section>

      {canSeeRecords && (
        <div className="desk-stats" aria-label="Tóm tắt hồ sơ">
          {summary.map(({ label, value, Icon }) => (
            <div className="desk-stat" key={label}>
              <span className="desk-icon">
                <Icon size={19} aria-hidden />
              </span>
              <div>
                <span>{label}</span>
                <strong>{value ?? "—"}</strong>
              </div>
            </div>
          ))}
        </div>
      )}

      <section
        className="desk-index"
        aria-labelledby="workspace-directory-title"
      >
        <div className="desk-section-head">
          <h2 id="workspace-directory-title">Danh mục chức năng</h2>
          <input
            type="search"
            aria-label="Tìm chức năng"
            placeholder="Tìm chức năng…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        {groups.length === 0 && <p>Không tìm thấy chức năng phù hợp.</p>}
        {groups.map(({ title, items }) => (
          <div className="desk-group" key={title}>
            <h3>{title}</h3>
            <div className="desk-grid">
              {items.map(({ to, label, description, icon: Icon }) => (
                <Link className="desk-link" key={to} to={to}>
                  <span className="desk-icon">
                    <Icon size={18} aria-hidden />
                  </span>
                  <div>
                    <strong>{label}</strong>
                    <p>{description}</p>
                  </div>
                  <ArrowRight size={17} className="desk-arrow" aria-hidden />
                </Link>
              ))}
            </div>
          </div>
        ))}
      </section>

      {canSeeRecords && (
        <section className="card" aria-labelledby="recent-records-title">
          <div className="desk-section-head">
            <h2 id="recent-records-title">Hồ sơ gần đây</h2>
            <Link to="/records">Xem kho hồ sơ →</Link>
          </div>
          <ErrorBox error={error} />
          {!records && !error && <p role="status">Đang tải hồ sơ…</p>}
          {records?.slice(0, 5).map((record) => (
            <div className="row" key={record.id}>
              <div>
                <Link to={`/records/${record.id}`}>{record.title}</Link>
                <small>
                  {new Date(record.createdAt).toLocaleString("vi-VN")}
                </small>
              </div>
              <Status value={record.status} />
            </div>
          ))}
          {records?.length === 0 && (
            <p>Chưa có hồ sơ trong phạm vi tài khoản.</p>
          )}
        </section>
      )}
    </div>
  );
}
