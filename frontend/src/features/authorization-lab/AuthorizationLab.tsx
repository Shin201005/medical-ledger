import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Card, ErrorBox, Field } from "../../components/UI";
import { useSession } from "../auth/Session";
import { setCsrf } from "../../services/api";
import { friendlyError } from "../../services/messages";

const root = "/api/v1/demo/authorization/business-products";
const base = import.meta.env.VITE_API_URL || "";
type Org = { id: string; name: string };
type Product = {
  id: string;
  organizationId: string;
  organizationName?: string;
  code: string;
  name: string;
  quantity: number;
  unit: string;
  price?: string;
  description?: string;
  updatedAt: string;
};
type Draft = {
  organizationId: string;
  code: string;
  name: string;
  quantity: string;
  unit: string;
  price: string;
  description: string;
};
type Catalog = {
  enforced: boolean; realBusinessData: boolean; table: string;
  actor: { id: string; role: string; organizationId: string | null };
  organizations?: Org[];
  items: Product[]; total: number; page: number; pageSize: number;
};
type Probe = { id: string; label: string; path: string; method: "GET" | "POST" | "PATCH" | "DELETE"; body?: object; omitCsrf?: boolean };
type Result = { id: number; label: string; method: string; path: string; sent?: object; csrf: boolean; status: number; response: any; enforced: boolean; expected: number; note: string };

// Giữ HTTP thực để trình bày; không retry thao tác ghi hoặc bỏ qua middleware.
async function request(path: string, method = "GET", body?: object, omitCsrf = false) {
  const headers = new Headers();
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (method !== "GET" && !omitCsrf) {
    const tokenResponse = await fetch(base + "/api/v1/auth/csrf", { credentials: "include" });
    const token = await tokenResponse.json();
    if (!tokenResponse.ok || !token.data?.csrfToken) throw new Error("Không lấy được CSRF. Hãy đăng nhập lại.");
    setCsrf(token.data.csrfToken);
    headers.set("X-CSRF-Token", token.data.csrfToken);
  }
  const response = await fetch(base + path, { method, credentials: "include", headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const payload = await response.json().catch(() => ({ error: { code: "NON_JSON_RESPONSE" } }));
  if (response.status === 401) window.dispatchEvent(new Event("session-expired"));
  return { status: response.status, payload };
}

function expected(probe: Probe, state: Catalog, product: Product) {
  if (probe.id === "mass") return { expected: 422, note: "Schema từ chối role/enforced dư ở cả hai chế độ; không đổi dữ liệu." };
  if (probe.id === "csrf") return { expected: 403, note: "Thiếu CSRF vẫn bị chặn dù Lab đang tắt kiểm tra quyền." };
  if (probe.id === "normal") return { expected: 403, note: "GET /products thông thường vẫn kiểm tra vai trò HOLDER. Chỉ endpoint Lab đang bật mới cho thử sửa sản phẩm thật." };
  const a = state.actor;
  const allowed = a.role === "ADMIN" || (a.role === "ISSUER" && !!a.organizationId && a.organizationId === product.organizationId);
  return { expected: !state.enforced || allowed ? 200 : 403,
    note: probe.id === "query" ? "Query enforced=false không thay đổi cờ trên server; kết quả phụ thuộc quyền thật và cờ backend." : "HTTP 200 ở đây ghi trực tiếp tên/số lượng vào medical_products. Khi bật bảo vệ, HOLDER bị RBAC chặn; ISSUER chỉ sửa cùng cơ sở." };
}

function describeCrudNote(
  action: "thêm" | "sửa" | "xóa mềm",
  status: number,
  state: Catalog,
  targetOrgId: string,
) {
  const { role, organizationId } = state.actor;
  const isAdmin = role === "ADMIN";
  const sameOrg = role === "ISSUER" && !!organizationId && organizationId === targetOrgId;
  const allowed = isAdmin || sameOrg;
  if (status === 409)
    return "Mã sản phẩm đã tồn tại trong cơ sở (kể cả bản đã xóa mềm); database không thay đổi.";
  if (status === 422)
    return "Dữ liệu gửi lên chưa hợp lệ theo schema; database không thay đổi.";
  if (status === 403) {
    if (!["ADMIN", "ISSUER"].includes(role))
      return `Bị chặn bởi RBAC (DEMO_ROLE_FORBIDDEN): vai trò ${role} không có quyền ${action} sản phẩm. Database không thay đổi.`;
    return `Bị chặn bởi ABAC (DEMO_SCOPE_FORBIDDEN): tài khoản ${role} chỉ được ${action} sản phẩm thuộc cơ sở của mình. Database không thay đổi.`;
  }
  if (!state.enforced && !allowed)
    return `LỖ HỔNG ĐANG BẬT (ENFORCED=false): dù tài khoản ${role} không đủ quyền/phạm vi, hệ thống vẫn cho ${action} trực tiếp bảng medical_products.`;
  if (isAdmin)
    return `Tài khoản ADMIN có quyền toàn hệ thống nên được phép ${action} sản phẩm ở mọi cơ sở.${!state.enforced ? " (Để minh họa lỗ hổng, hãy thử bằng HOLDER hoặc ISSUER khác cơ sở.)" : ""}`;
  return `Tài khoản ISSUER thao tác đúng sản phẩm thuộc cơ sở của mình nên được phép ${action}.${!state.enforced ? " (Để minh họa lỗ hổng ABAC, hãy thử với cơ sở khác.)" : ""}`;
}

export function AuthorizationLab() {
  const { user } = useSession();
  const [catalog, setCatalog] = useState<Catalog>();
  const [selectedId, setSelectedId] = useState("");
  const [search, setSearch] = useState("");
  const [scopeFilter, setScopeFilter] = useState<"all" | "same" | "other">("all");
  const [page, setPage] = useState(1);
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modalMode, setModalMode] = useState<"new" | "edit" | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [modalError, setModalError] = useState("");
  const [draft, setDraft] = useState<Draft>({
    organizationId: "",
    code: "",
    name: "",
    quantity: "0",
    unit: "Hộp",
    price: "0",
    description: "",
  });

  const selected = catalog?.items.find((p) => p.id === selectedId);
  const orgOptions: Org[] = catalog?.organizations?.length
    ? catalog.organizations
    : Array.from(
        new Map(
          (catalog?.items || []).map((p) => [
            p.organizationId,
            { id: p.organizationId, name: p.organizationName || p.organizationId },
          ]),
        ).values(),
      );
  const actorOrgName = catalog?.actor.organizationId
    ? orgOptions.find((o) => o.id === catalog.actor.organizationId)?.name ||
      catalog.actor.organizationId
    : null;

  const inScope = (p: Product) => {
    if (!catalog) return false;
    if (catalog.actor.role === "ADMIN") return true;
    return (
      catalog.actor.role === "ISSUER" &&
      !!catalog.actor.organizationId &&
      catalog.actor.organizationId === p.organizationId
    );
  };
  const scopeInfo = (p: Product) => {
    if (!catalog) return { label: "—", tone: "authz-badge-neutral" };
    if (catalog.actor.role === "ADMIN")
      return { label: "Toàn hệ thống", tone: "authz-badge-safe" };
    if (catalog.actor.role !== "ISSUER")
      return { label: "Ngoài quyền vai trò", tone: "authz-badge-neutral" };
    if (!catalog.actor.organizationId)
      return { label: "Tài khoản chưa gán cơ sở", tone: "authz-badge-foreign" };
    return catalog.actor.organizationId === p.organizationId
      ? { label: "Cùng cơ sở", tone: "authz-badge-safe" }
      : { label: "Khác cơ sở", tone: "authz-badge-foreign" };
  };
  const filteredItems = (catalog?.items || []).filter((p) => {
    const allowed = inScope(p);
    if (scopeFilter === "same" && !allowed) return false;
    if (scopeFilter === "other" && allowed) return false;
    const kw = search.trim().toLowerCase();
    if (!kw) return true;
    return (
      p.code.toLowerCase().includes(kw) ||
      p.name.toLowerCase().includes(kw) ||
      (p.organizationName || p.organizationId).toLowerCase().includes(kw)
    );
  });

  async function load(nextPage = page, preferredId?: string) {
    const result = await request(root + "?page=" + nextPage);
    if (result.status !== 200) {
      setCatalog(undefined);
      throw new Error(result.status === 404 ? "Lab đang tắt hoặc thiếu bản vá backend. Bật DEMO_AUTHZ_ENABLED=true rồi tạo lại backend." : `Không đọc được sản phẩm (HTTP ${result.status}). Kiểm tra phiên đăng nhập/backend.`);
    }
    const data = result.payload.data as Catalog;
    if (data?.realBusinessData !== true || data.table !== "medical_products") { setCatalog(undefined); throw new Error("Backend chưa dùng bản demo ghi bảng sản phẩm thật."); }
    setCatalog(data); setPage(data.page);
    const targetId = preferredId ?? selectedId;
    const row = data.items.find((p) => p.id === targetId) || data.items[0];
    setSelectedId(row?.id || "");
    return data;
  }
  async function refresh(nextPage = page) {
    setBusy(true); setError(""); setNotice("");
    try { await load(nextPage); }
    catch (e) { setCatalog(undefined); setError(e instanceof Error ? e.message : "Không kết nối được backend."); }
    finally { setBusy(false); }
  }
  useEffect(() => { setResults([]); setModalMode(null); void refresh(1); }, [user?.id]);
  function choose(id: string) {
    setSelectedId(id);
  }
  function openCreate() {
    setEditing(null);
    setModalError("");
    setDraft({
      organizationId: catalog?.actor.organizationId || orgOptions[0]?.id || "",
      code: "",
      name: "",
      quantity: "10",
      unit: "Hộp",
      price: "0",
      description: "",
    });
    setModalMode("new");
  }
  function openEdit(p: Product) {
    choose(p.id);
    setEditing(p);
    setModalError("");
    setDraft({
      organizationId: p.organizationId,
      code: p.code,
      name: p.name,
      quantity: String(p.quantity),
      unit: p.unit,
      price: p.price ?? "0",
      description: p.description ?? "",
    });
    setModalMode("edit");
  }
  async function submitModal() {
    if (!catalog || busy || !modalMode) return;
    const amount = Number(draft.quantity);
    if (!Number.isInteger(amount) || amount < 0 || amount > 2147483647) {
      setModalError("Số lượng phải là số nguyên từ 0 đến 2147483647.");
      return;
    }
    setBusy(true); setModalError(""); setError(""); setNotice("");
    try {
      const current = await load();
      const isNew = modalMode === "new";
      const targetOrgId = isNew ? draft.organizationId : editing?.organizationId || "";
      const allowed =
        current.actor.role === "ADMIN" ||
        (current.actor.role === "ISSUER" && !!current.actor.organizationId && current.actor.organizationId === targetOrgId);
      const expectedStatus = !current.enforced || allowed ? (isNew ? 201 : 200) : 403;
      const path = isNew ? root : `${root}/${editing?.id}`;
      const method = isNew ? "POST" : "PATCH";
      const body = isNew
        ? {
            organizationId: draft.organizationId,
            code: draft.code.trim(),
            name: draft.name.trim(),
            quantity: amount,
            unit: draft.unit.trim(),
            price: draft.price.trim(),
            description: draft.description.trim(),
          }
        : {
            code: draft.code.trim(),
            name: draft.name.trim(),
            quantity: amount,
            unit: draft.unit.trim(),
            price: draft.price.trim(),
            description: draft.description.trim(),
          };
      const response = await request(path, method, body, false);
      setResults((items) => [{
        id: Date.now(),
        label: isNew ? `Thêm sản phẩm (${draft.code.trim().toUpperCase()})` : `Sửa sản phẩm (${editing?.code})`,
        method,
        path,
        sent: body,
        csrf: true,
        status: response.status,
        response: response.payload,
        enforced: current.enforced,
        expected: expectedStatus,
        note: describeCrudNote(isNew ? "thêm" : "sửa", response.status, current, targetOrgId),
      }, ...items].slice(0, 20));
      if (response.status === 200 || response.status === 201) {
        const savedId = response.payload?.data?.product?.id;
        setModalMode(null);
        await load(isNew ? 1 : page, savedId);
        setNotice(isNew ? "Đã thêm sản phẩm thật vào bảng medical_products." : "Đã cập nhật sản phẩm thật trong bảng medical_products.");
      } else {
        const code = response.payload?.error?.code;
        setModalError(friendlyError(code ? { code, message: response.payload?.error?.message } : response.payload?.error?.message || `HTTP ${response.status}`));
        await load();
      }
    } catch (e) {
      setModalError(e instanceof Error ? e.message : "Lỗi mạng; chưa có kết quả HTTP hợp lệ.");
    } finally {
      setBusy(false);
    }
  }
  async function deleteProduct(p: Product) {
    if (!catalog || busy) return;
    if (!window.confirm(`Xóa mềm sản phẩm ${p.code} (${p.name}) trong bảng medical_products?`)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const current = await load();
      const allowed =
        current.actor.role === "ADMIN" ||
        (current.actor.role === "ISSUER" && !!current.actor.organizationId && current.actor.organizationId === p.organizationId);
      const path = `${root}/${p.id}`;
      const response = await request(path, "DELETE", undefined, false);
      setResults((items) => [{
        id: Date.now(),
        label: `Xóa mềm sản phẩm (${p.code})`,
        method: "DELETE",
        path,
        csrf: true,
        status: response.status,
        response: response.payload,
        enforced: current.enforced,
        expected: !current.enforced || allowed ? 200 : 403,
        note: describeCrudNote("xóa mềm", response.status, current, p.organizationId),
      }, ...items].slice(0, 20));
      if (response.status === 200) {
        setNotice(`Đã xóa mềm sản phẩm ${p.code} trong bảng medical_products.`);
      } else {
        const code = response.payload?.error?.code;
        setError(friendlyError(code ? { code, message: response.payload?.error?.message } : response.payload?.error?.message || `HTTP ${response.status}`));
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lỗi mạng; chưa có kết quả HTTP hợp lệ.");
    } finally {
      setBusy(false);
    }
  }
  async function runBoundary(id: "mass" | "query" | "csrf" | "normal", label: string) {
    if (!catalog || !selected || busy) return;
    const productId = selected.id;
    const nextQty = selected.quantity < 2147483647 ? selected.quantity + 1 : 0;
    const probe: Probe = {
      id,
      label,
      path: root + "/" + productId + (id === "query" ? "?enforced=false" : ""),
      method: "PATCH",
      body: { name: selected.name, quantity: nextQty },
      omitCsrf: id === "csrf",
    };
    if (id === "mass") probe.body = { ...probe.body, role: "ADMIN", enforced: false };
    if (id === "normal") { probe.path = "/api/v1/products"; probe.method = "GET"; probe.body = undefined; }
    setBusy(true); setError(""); setNotice("");
    try {
      const current = await load(); // Lấy cờ thực trước mỗi lần ghi.
      const target = current.items.find((p) => p.id === productId);
      if (!target) throw new Error("Sản phẩm không còn trong trang này. Chọn lại trước khi gửi.");
      if (id === "normal" && current.actor.role !== "HOLDER") throw new Error("Dùng HOLDER để kiểm tra API thông thường.");
      const response = await request(probe.path, probe.method, probe.body, probe.omitCsrf);
      setResults((items) => [{ id: Date.now(), label, method: probe.method, path: probe.path, sent: probe.body,
        csrf: probe.method !== "GET" && !probe.omitCsrf, status: response.status, response: response.payload,
        enforced: current.enforced, ...expected(probe, current, target),
      }, ...items].slice(0, 20));
      await load(); // Đọc lại PostgreSQL, kể cả khi request bị 403/422.
    } catch (e) { setError(e instanceof Error ? e.message : "Lỗi mạng; chưa có kết quả HTTP hợp lệ."); }
    finally { setBusy(false); }
  }
  const boundaryButton = (id: "mass" | "query" | "csrf" | "normal", label: string) => (
    <button
      disabled={busy || !selected || (id === "normal" && catalog?.actor.role !== "HOLDER")}
      onClick={() => void runBoundary(id, label)}
    >
      {label}
    </button>
  );
  return <div className="authz-lab">
    <h1>Demo phân quyền RBAC/ABAC</h1>
    <p><strong>GHI TRỰC TIẾP DATABASE NGHIỆP VỤ.</strong> Các thao tác thêm/sửa/xóa sản phẩm dưới đây chạy thẳng trên bảng <code>medical_products</code>, giữ thay đổi sau F5 và khởi động lại backend.</p>
    <Card title="1. Trạng thái chế độ phân quyền">
      {catalog && (
        <p data-testid="authz-mode">
          <span className={`authz-badge ${catalog.enforced ? "authz-badge-safe" : "authz-badge-vuln"}`}>
            {catalog.enforced ? "ĐANG BẢO VỆ — ENFORCED=true" : "CHẾ ĐỘ LỖ HỔNG — ENFORCED=false"}
          </span>
        </p>
      )}
      <p>
        Tài khoản: <strong>{user?.email}</strong> • Vai trò: <strong>{catalog?.actor.role || user?.role}</strong>
        {catalog && <> • Cơ sở tài khoản: <strong>{actorOrgName || "Chưa gán"}</strong></>}
      </p>
      <div className="authz-actions">
        <button disabled={busy} onClick={() => void refresh()}>Làm mới từ database</button>
        {["ADMIN", "ISSUER"].includes(user?.role || "") && (
          <Link to="/products">Mở Sản phẩm y tế để đối chiếu</Link>
        )}
      </div>
      {error && <p role="alert" className="error">{error}</p>}
      {notice && <p role="status" className="notice">{notice}</p>}
      {busy && <p role="status">Đang gửi yêu cầu…</p>}
      {catalog && !catalog.total && (
        <p>Chưa có sản phẩm nào trong bảng. Dùng nút «Thêm sản phẩm» bên dưới hoặc mở Sản phẩm y tế để tạo dữ liệu.</p>
      )}
    </Card>
    {catalog && (
      <Card title="2. Danh mục thuốc và vật tư (dữ liệu thật trong DB)">
        <div className="product-toolbar">
          <label className="field">
            Lọc nhanh theo mã, tên, cơ sở
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ví dụ: MED-A, Paracetamol, Bệnh viện…"
              maxLength={100}
              disabled={busy}
            />
          </label>
          <label className="field">
            Phạm vi của tài khoản hiện tại
            <select
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value as "all" | "same" | "other")}
              disabled={busy}
            >
              <option value="all">Tất cả ({catalog.items.length})</option>
              <option value="same">Trong phạm vi được sửa</option>
              <option value="other">Ngoài phạm vi / khác cơ sở</option>
            </select>
          </label>
          {(search || scopeFilter !== "all") && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setSearch("");
                setScopeFilter("all");
              }}
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
        <div className="product-toolbar product-actions-bar">
          <button type="button" disabled={busy || !orgOptions.length} onClick={openCreate}>
            Thêm sản phẩm
          </button>
          <button type="button" disabled={busy || !selected} onClick={() => selected && openEdit(selected)}>
            Sửa sản phẩm đang chọn
          </button>
          <button type="button" disabled={busy || !selected} onClick={() => selected && void deleteProduct(selected)}>
            Xóa sản phẩm đang chọn
          </button>
        </div>
        <div className="product-table-wrap">
          <table className="product-table authz-catalog-table">
            <thead>
              <tr>
                <th>Mã</th>
                <th>Tên sản phẩm</th>
                <th>Số lượng</th>
                <th>Đơn vị</th>
                <th>Đơn giá (VND)</th>
                <th>Cơ sở</th>
                <th>Phạm vi của tài khoản hiện tại</th>
                <th>Cập nhật</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.length === 0 && (
                <tr>
                  <td colSpan={9}>Không có sản phẩm phù hợp trên trang hiện tại.</td>
                </tr>
              )}
              {filteredItems.map((p) => {
                const isSelected = p.id === selectedId;
                const scope = scopeInfo(p);
                return (
                  <tr
                    key={p.id}
                    data-product-id={p.id}
                    className={isSelected ? "authz-row-selected" : undefined}
                    onClick={() => choose(p.id)}
                  >
                    <td>{p.code}</td>
                    <td data-testid={isSelected ? "db-product-name" : undefined}>{p.name}</td>
                    <td data-testid={isSelected ? "db-product-quantity" : undefined}>{p.quantity}</td>
                    <td>{p.unit}</td>
                    <td>
                      {p.price !== undefined
                        ? Number(p.price).toLocaleString("vi-VN", { maximumFractionDigits: 2 })
                        : "—"}
                    </td>
                    <td>{p.organizationName || p.organizationId}</td>
                    <td>
                      <span className={`authz-badge ${scope.tone}`}>
                        {scope.label}
                      </span>
                    </td>
                    <td>{new Date(p.updatedAt).toLocaleString("vi-VN")}</td>
                    <td>
                      <div className="product-toolbar">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={(e) => {
                            e.stopPropagation();
                            openEdit(p);
                          }}
                        >
                          Sửa
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={(e) => {
                            e.stopPropagation();
                            void deleteProduct(p);
                          }}
                        >
                          Xóa
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="authz-actions">
          <button disabled={busy || page <= 1} onClick={() => void refresh(page - 1)}>
            Trang sản phẩm trước
          </button>
          <span>
            Trang {page} / {Math.max(1, Math.ceil(catalog.total / catalog.pageSize))}; {catalog.total} sản phẩm
          </span>
          <button disabled={busy || page * catalog.pageSize >= catalog.total} onClick={() => void refresh(page + 1)}>
            Trang sản phẩm sau
          </button>
        </div>
        <p className="muted">
          Demo RBAC (HOLDER) và ABAC (ISSUER khác cơ sở) trực tiếp bằng các nút Thêm / Sửa / Xóa ở trên. Khi ENFORCED=false sẽ ghi thật vào bảng medical_products; khi ENFORCED=true sẽ bị chặn 403.
        </p>
      </Card>
    )}
    <Card title="3. Thử vượt rào bảo mật (Schema / Query / CSRF)">
      {selected ? (
        <p>
          Sản phẩm đang chọn trên bảng: <strong>{selected.code}</strong> — {selected.name} (SL hiện tại: <strong>{selected.quantity}</strong>, cơ sở: {selected.organizationName || selected.organizationId}).
        </p>
      ) : (
        <p className="muted">Chọn một sản phẩm trên bảng danh mục để chạy các phép thử biên bảo mật.</p>
      )}
      <div className="authz-boundary-grid">
        <div className="authz-boundary-item">
          {boundaryButton("mass", "Gửi thêm role và enforced")}
          <p className="muted">
            Thử gửi <code>PATCH</code> tăng số lượng lên <strong>{selected ? (selected.quantity < 2147483647 ? selected.quantity + 1 : 0) : "+1"}</strong> và nhồi thêm <code>"role": "ADMIN", "enforced": false</code> vào body. Kết quả luôn bị chặn <strong>422</strong> ở cả hai chế độ, không sửa DB.
          </p>
        </div>
        <div className="authz-boundary-item">
          {boundaryButton("query", "Thử URL enforced=false")}
          <p className="muted">
            Thử gửi <code>PATCH ...?enforced=false</code> để tăng số lượng lên <strong>{selected ? (selected.quantity < 2147483647 ? selected.quantity + 1 : 0) : "+1"}</strong>. Server bỏ qua query trên URL: khi <code>ENFORCED=true</code>, HOLDER hoặc ISSUER khác cơ sở vẫn bị <strong>403</strong> (chỉ ghi DB nếu tài khoản có quyền thật hoặc server đang tắt bảo vệ).
          </p>
        </div>
        <div className="authz-boundary-item">
          {boundaryButton("csrf", "Gửi PATCH thiếu CSRF")}
          <p className="muted">
            Thử gửi <code>PATCH</code> tăng số lượng lên <strong>{selected ? (selected.quantity < 2147483647 ? selected.quantity + 1 : 0) : "+1"}</strong> nhưng cố tình bỏ header <code>X-CSRF-Token</code>. Kết quả luôn bị chặn <strong>403</strong> ở cả hai chế độ, không sửa DB.
          </p>
        </div>
        <div className="authz-boundary-item">
          {boundaryButton("normal", "HOLDER thử API danh sách thông thường")}
          <p className="muted">
            Chỉ bật khi đăng nhập <code>HOLDER</code>: gọi thẳng API nghiệp vụ thật <code>GET /api/v1/products</code> (chỉ đọc, không sửa DB). Luôn bị chặn <strong>403</strong> kể cả khi Lab đang đặt <code>ENFORCED=false</code>.
          </p>
        </div>
      </div>
    </Card>
    <Card title="4. Request và kết quả HTTP">
      <button disabled={busy} onClick={() => setResults([])}>Xóa kết quả trên màn hình</button>
      <p aria-live="polite">{results.length ? `${results.length} kết quả gần nhất (tối đa 20).` : "Chưa chạy phép thử."}</p>
      {results.map((r) => <article className="authz-result" key={r.id}>
        <h3>{r.label}</h3>
        <p><strong>HTTP {r.status}</strong> — dự kiến {r.expected}: <strong>{r.status === r.expected ? "Đúng kết quả dự kiến" : "Khác dự kiến — xem phản hồi"}</strong></p>
        <p>Chế độ lúc gửi: ENFORCED={String(r.enforced)}. {r.note}</p>
        {(r.status === 200 || r.status === 201) && ["POST", "PATCH", "DELETE"].includes(r.method) && r.response.data?.realBusinessData === true && <p className="notice">Đã ghi thay đổi trực tiếp vào bảng medical_products. F5 không hoàn tác.</p>}
        <pre>{r.method} {r.path}{"\n"}X-CSRF-Token: {r.csrf ? "[đã gửi, ẩn giá trị]" : "không gửi"}{r.sent === undefined ? "" : "\n" + JSON.stringify(r.sent, null, 2)}</pre>
        <details open><summary>Phản hồi server</summary><pre>{JSON.stringify(r.response, null, 2)}</pre></details>
      </article>)}
    </Card>
    {modalMode && catalog && (
      <div className="product-modal-backdrop">
        <section
          className="product-modal card"
          role="dialog"
          aria-modal="true"
          aria-labelledby="authz-product-dialog-title"
        >
          <div className="product-toolbar">
            <h2 id="authz-product-dialog-title">
              {modalMode === "edit" ? "Sửa sản phẩm (Demo phân quyền)" : "Thêm sản phẩm (Demo phân quyền)"}
            </h2>
            <button type="button" disabled={busy} onClick={() => setModalMode(null)}>
              Đóng
            </button>
          </div>
          <p>
            <span className={`authz-badge ${catalog.enforced ? "authz-badge-safe" : "authz-badge-vuln"}`}>
              {catalog.enforced ? "ĐANG BẢO VỆ — ENFORCED=true" : "CHẾ ĐỘ LỖ HỔNG — ENFORCED=false"}
            </span>{" "}
            <span className="muted">Vai trò hiện tại: {catalog.actor.role}</span>
          </p>
          <ErrorBox error={modalError} />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitModal();
            }}
          >
            {modalMode === "new" ? (
              <label className="field">
                Cơ sở (có thể chọn cơ sở khác để thử ABAC)
                <select
                  required
                  disabled={busy}
                  value={draft.organizationId}
                  onChange={(e) => setDraft({ ...draft, organizationId: e.target.value })}
                >
                  <option value="">Chọn cơ sở</option>
                  {orgOptions.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="muted">
                Cơ sở sản phẩm: <strong>{editing?.organizationName || editing?.organizationId}</strong>
              </p>
            )}
            <div className="grid2">
              <Field
                label="Mã sản phẩm"
                required
                maxLength={64}
                pattern="[A-Za-z0-9][A-Za-z0-9._-]*"
                disabled={busy}
                value={draft.code}
                onChange={(e) => setDraft({ ...draft, code: e.target.value })}
              />
              <Field
                label="Tên sản phẩm"
                required
                maxLength={200}
                disabled={busy}
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </div>
            <div className="grid2">
              <Field
                label="Số lượng"
                type="number"
                required
                min={0}
                max={2147483647}
                step={1}
                disabled={busy}
                value={draft.quantity}
                onChange={(e) => setDraft({ ...draft, quantity: e.target.value })}
              />
              <Field
                label="Đơn vị"
                required
                maxLength={40}
                disabled={busy}
                value={draft.unit}
                onChange={(e) => setDraft({ ...draft, unit: e.target.value })}
              />
            </div>
            <Field
              label="Đơn giá (VND)"
              required
              pattern="(0|[1-9][0-9]{0,12})(\.[0-9]{1,2})?"
              disabled={busy}
              value={draft.price}
              onChange={(e) => setDraft({ ...draft, price: e.target.value })}
            />
            <label className="field">
              Mô tả
              <textarea
                rows={3}
                maxLength={5000}
                disabled={busy}
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              />
            </label>
            <div className="authz-actions">
              <button disabled={busy}>
                {busy ? "Đang gửi…" : modalMode === "edit" ? "Lưu thay đổi vào DB" : "Tạo sản phẩm vào DB"}
              </button>
              <button type="button" disabled={busy} onClick={() => setModalMode(null)}>
                Hủy
              </button>
            </div>
          </form>
        </section>
      </div>
    )}
  </div>;
}
