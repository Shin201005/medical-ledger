import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Card } from "../../components/UI";
import { useSession } from "../auth/Session";
import { setCsrf } from "../../services/api";

const root = "/api/v1/demo/authorization/business-products";
const base = import.meta.env.VITE_API_URL || "";
type Product = { id: string; organizationId: string; organizationName?: string; code: string; name: string; quantity: number; unit: string; updatedAt: string };
type Catalog = {
  enforced: boolean; realBusinessData: boolean; table: string;
  actor: { id: string; role: string; organizationId: string | null };
  items: Product[]; total: number; page: number; pageSize: number;
};
type Probe = { id: string; label: string; path: string; method: "GET" | "PATCH"; body?: object; omitCsrf?: boolean };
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

export function AuthorizationLab() {
  const { user } = useSession();
  const [catalog, setCatalog] = useState<Catalog>();
  const [selectedId, setSelectedId] = useState("");
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("99");
  const [page, setPage] = useState(1);
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selected = catalog?.items.find((p) => p.id === selectedId);
  async function load(nextPage = page) {
    const result = await request(root + "?page=" + nextPage);
    if (result.status !== 200) {
      setCatalog(undefined);
      throw new Error(result.status === 404 ? "Lab đang tắt hoặc thiếu bản vá backend. Bật DEMO_AUTHZ_ENABLED=true rồi tạo lại backend." : `Không đọc được sản phẩm (HTTP ${result.status}). Kiểm tra phiên đăng nhập/backend.`);
    }
    const data = result.payload.data as Catalog;
    if (data?.realBusinessData !== true || data.table !== "medical_products") { setCatalog(undefined); throw new Error("Backend chưa dùng bản demo ghi bảng sản phẩm thật."); }
    setCatalog(data); setPage(data.page);
    const row = data.items.find((p) => p.id === selectedId) || data.items[0];
    setSelectedId(row?.id || "");
    setName(row?.name || ""); setQuantity(String(row?.quantity ?? 0));
    return data;
  }
  async function refresh(nextPage = page) {
    setBusy(true); setError("");
    try { await load(nextPage); }
    catch (e) { setCatalog(undefined); setError(e instanceof Error ? e.message : "Không kết nối được backend."); }
    finally { setBusy(false); }
  }
  useEffect(() => { setResults([]); void refresh(1); }, [user?.id]);
  function choose(id: string) {
    const p = catalog?.items.find((p) => p.id === id);
    setSelectedId(id); setName(p?.name || ""); setQuantity(String(p?.quantity ?? 0));
  }
  async function run(id: string, label: string) {
    if (!catalog || !selected || busy) return;
    const amount = Number(quantity);
    if (!name.trim() || !quantity.trim() || !Number.isInteger(amount) || amount < 0 || amount > 2147483647) {
      setError("Nhập tên và số lượng nguyên từ 0 đến 2147483647."); return;
    }
    const productId = selected.id;
    const probe: Probe = { id, label, path: root + "/" + productId + (id === "query" ? "?enforced=false" : ""), method: "PATCH", body: { name: name.trim(), quantity: amount }, omitCsrf: id === "csrf" };
    if (id === "mass") probe.body = { ...probe.body, role: "ADMIN", enforced: false };
    if (id === "normal") { probe.path = "/api/v1/products"; probe.method = "GET"; probe.body = undefined; }
    setBusy(true); setError("");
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
  const button = (id: string, label: string) => <button disabled={busy || !selected || (id === "normal" && catalog?.actor.role !== "HOLDER")} onClick={() => void run(id, label)}>{label}</button>;
  return <div className="authz-lab">
    <h1>Demo phân quyền RBAC/ABAC</h1>
    <p><strong>GHI TRỰC TIẾP DATABASE NGHIỆP VỤ.</strong> Các phép sửa sản phẩm dưới đây UPDATE bảng medical_products, giữ thay đổi sau F5 và khởi động lại backend. Không dùng product-a/product-b giả trong RAM.</p>
    <Card title="1. Trạng thái và chọn sản phẩm thật">
      <p>Tài khoản: {user?.email} — vai trò đăng nhập: {user?.role}</p>
      <div className="authz-actions"><button disabled={busy} onClick={() => void refresh()}>Làm mới từ database</button>{["ADMIN", "ISSUER"].includes(user?.role || "") && <Link to="/products">Mở Sản phẩm y tế để đối chiếu</Link>}</div>
      {error && <p role="alert" className="error">{error}</p>}
      {busy && <p role="status">Đang gửi yêu cầu…</p>}
      {catalog && <>
        <p data-testid="authz-mode"><strong>{catalog.enforced ? "ĐANG BẢO VỆ — ENFORCED=true" : "CHẾ ĐỘ LỖ HỔNG — ENFORCED=false"}</strong></p>
        <p>Vai trò server: {catalog.actor.role}. Cơ sở: {catalog.actor.organizationId || "Chưa gán"}.</p>
        <p>Danh sách trong Lab cho phép chọn sản phẩm mọi cơ sở để thử quyền sửa. API danh sách sản phẩm thông thường vẫn giữ phân quyền.</p>
        <label className="field"><span>Chọn sản phẩm nghiệp vụ</span><select aria-label="Chọn sản phẩm nghiệp vụ" disabled={busy} value={selectedId} onChange={(e) => choose(e.target.value)}>
          {!catalog.items.length && <option value="">Chưa có sản phẩm</option>}
          {catalog.items.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name} — {p.organizationName || p.organizationId}</option>)}
        </select></label>
        <div className="authz-actions"><button disabled={busy || page <= 1} onClick={() => void refresh(page - 1)}>Trang sản phẩm trước</button><span>Trang {page} / {Math.max(1, Math.ceil(catalog.total / catalog.pageSize))}; {catalog.total} sản phẩm</span><button disabled={busy || page * catalog.pageSize >= catalog.total} onClick={() => void refresh(page + 1)}>Trang sản phẩm sau</button></div>
        {!catalog.total && <p>Đăng nhập ADMIN/ISSUER để tạo sản phẩm ở mục Sản phẩm y tế trước khi demo. Trang này không tự seed hoặc tạo sản phẩm.</p>}
      </>}
      {selected && <>
        <div className="authz-table"><table><thead><tr><th>ID thật</th><th>Mã</th><th>Tên hiện tại</th><th>Số lượng</th><th>Cơ sở</th></tr></thead><tbody><tr><td>{selected.id}</td><td>{selected.code}</td><td data-testid="db-product-name">{selected.name}</td><td data-testid="db-product-quantity">{selected.quantity}</td><td>{selected.organizationName || selected.organizationId}<br/>{catalog?.actor.organizationId === selected.organizationId ? "Cùng cơ sở" : "Khác cơ sở / tài khoản chưa có cơ sở"}</td></tr></tbody></table></div>
        <label className="field"><span>Tên muốn ghi vào DB</span><input aria-label="Tên muốn ghi vào DB" disabled={busy} maxLength={200} value={name} onChange={(e) => setName(e.target.value)}/></label>
        <label className="field"><span>Số lượng muốn ghi vào DB</span><input aria-label="Số lượng muốn ghi vào DB" disabled={busy} type="number" min={0} max={2147483647} step={1} value={quantity} onChange={(e) => setQuantity(e.target.value)}/></label>
      </>}
      <p>Chỉ sửa tên và số lượng của sản phẩm đã chọn; không đổi cơ sở, mã sản phẩm, giá hoặc ảnh. Không có reset RAM cho dữ liệu này: để khôi phục, nhập lại giá trị cũ rồi gửi bằng tài khoản có quyền.</p>
    </Card>
    <Card title="2. Kịch bản 1 — HOLDER sửa sản phẩm nghiệp vụ">
      <p>Đăng nhập HOLDER, chọn một sản phẩm và nhập tên/số lượng khác hiện tại. ENFORCED=false: 200 và thay đổi thật trong DB. ENFORCED=true: 403 DEMO_ROLE_FORBIDDEN, DB không đổi.</p>
      <div className="authz-actions">{button("holder", "HOLDER thử sửa sản phẩm thật")}</div>
    </Card>
    <Card title="3. Kịch bản 2 — ISSUER vượt phạm vi cơ sở">
      <p>Đăng nhập ISSUER đã gán cơ sở. Chọn sản phẩm cùng cơ sở rồi thử; chọn một sản phẩm của cơ sở khác rồi thử. Khi bật bảo vệ, cùng cơ sở được 200, khác cơ sở bị 403 DEMO_SCOPE_FORBIDDEN. Khi tắt bảo vệ, cả hai ghi DB thành công.</p>
      {catalog?.actor.role === "ISSUER" && !catalog.actor.organizationId && <p className="notice">ISSUER chưa gán cơ sở. Nhờ ADMIN gán cơ sở rồi đăng nhập lại.</p>}
      <div className="authz-actions">{button("issuer", "ISSUER thử sửa sản phẩm đã chọn")}</div>
    </Card>
    <Card title="4. Kịch bản 3 — Schema, query và CSRF">
      <p>Trường role/enforced dư: 422. Thiếu CSRF: 403. ISSUER chọn sản phẩm khác cơ sở, ENFORCED=true, thêm query enforced=false vẫn bị 403. Các lỗi này không ghi DB.</p>
      <div className="authz-actions">{button("mass", "Gửi thêm role và enforced")}{button("query", "Thử URL enforced=false")}{button("csrf", "Gửi PATCH thiếu CSRF")}{button("normal", "HOLDER thử API danh sách thông thường")}</div>
      <p>Nút GET cuối vẫn trả 403 cho HOLDER vì API /products thông thường không được bỏ quyền. Chính endpoint demo business-products mới cho sửa thật khi tắt bảo vệ. Lab không thay quyền tài khoản, bệnh án, IPFS hoặc blockchain.</p>
    </Card>
    <Card title="5. Request và kết quả HTTP">
      <button disabled={busy} onClick={() => setResults([])}>Xóa kết quả trên màn hình</button>
      <p aria-live="polite">{results.length ? `${results.length} kết quả gần nhất (tối đa 20).` : "Chưa chạy phép thử."}</p>
      {results.map((r) => <article className="authz-result" key={r.id}>
        <h3>{r.label}</h3>
        <p><strong>HTTP {r.status}</strong> — dự kiến {r.expected}: <strong>{r.status === r.expected ? "Đúng kết quả dự kiến" : "Khác dự kiến — xem phản hồi"}</strong></p>
        <p>Chế độ lúc gửi: ENFORCED={String(r.enforced)}. {r.note}</p>
        {r.status === 200 && r.method === "PATCH" && r.response.data?.realBusinessData === true && <p className="notice">Đã ghi vào bảng medical_products. Phản hồi gồm before (trước sửa) và product (sau sửa). F5 không hoàn tác.</p>}
        <pre>{r.method} {r.path}{"\n"}X-CSRF-Token: {r.csrf ? "[đã gửi, ẩn giá trị]" : "không gửi"}{r.sent === undefined ? "" : "\n" + JSON.stringify(r.sent, null, 2)}</pre>
        <details open><summary>Phản hồi server</summary><pre>{JSON.stringify(r.response, null, 2)}</pre></details>
      </article>)}
    </Card>
  </div>;
}
