import { Boxes } from "lucide-react";
import { PackageImages } from "./PackageImages";
import { ProductImageSearch } from "./ProductImageSearch";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, authenticatedFetch, downloadResponse } from "../../services/api";
import { useSession } from "../auth/Session";
import { PageHeading, Card, ErrorBox, Field } from "../../components/UI";
type Product = {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  quantity: number;
  unit: string;
  price: string;
  description: string;
  createdAt: string;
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
const columns = [
  ["code", "Mã"],
  ["name", "Tên sản phẩm"],
  ["quantity", "Số lượng"],
  ["unit", "Đơn vị"],
  ["price", "Đơn giá (VND)"],
  ["description", "Mô tả"],
  ["organizationId", "Cơ sở"],
  ["createdAt", "Ngày tạo"],
  ["updatedAt", "Cập nhật"],
] as const;
type Col = (typeof columns)[number][0];
const defaultCols: Col[] = [
  "code",
  "name",
  "quantity",
  "unit",
  "price",
  "updatedAt",
];
export function Products() {
  const { user } = useSession();
  const [items, setItems] = useState<Product[]>([]),
    [total, setTotal] = useState(0),
    [page, setPage] = useState(1),
    [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState(""),
    [q, setQ] = useState(""),
    [org, setOrg] = useState(""),
    [organizations, setOrganizations] = useState<
      { id: string; name: string }[]
    >([]);
  const [selected, setSelected] = useState<string[]>([]),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"new" | "edit" | "detail" | null>(null),
    [current, setCurrent] = useState<Product | null>(null),
    [draft, setDraft] = useState<Draft>({
      organizationId: "",
      code: "",
      name: "",
      quantity: "0",
      unit: "Hộp",
      price: "0",
      description: "",
    });
  const [visible, setVisible] = useState<Col[]>(defaultCols),
    [config, setConfig] = useState(false),
    [ocr, setOcr] = useState<{ text: string; suggestedName: string } | null>(
      null,
    );
  const [packageFile, setPackageFile] = useState<File | null>(null);
  const [packagePreview, setPackagePreview] = useState("");
  const [savedPackagePreview, setSavedPackagePreview] = useState("");
  const packageInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!packageFile) {
      setPackagePreview("");
      return;
    }
    const url = URL.createObjectURL(packageFile);
    setPackagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [packageFile]);
  useEffect(() => {
    let cancelled = false;
    setSavedPackagePreview("");
    if (mode === "edit" && current?.id)
      api<{ preview: string } | null>(`/products/${current.id}/package-image`)
        .then((image) => {
          if (!cancelled) setSavedPackagePreview(image?.preview || "");
        })
        .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [mode, current?.id]);
  const modalRef = useRef<HTMLElement>(null);
  const importRef = useRef<HTMLInputElement>(null),
    ocrRef = useRef<HTMLInputElement>(null),
    searchRef = useRef<HTMLInputElement>(null),
    sequence = useRef(0);
  useEffect(() => {
    if (!mode) return;
    const previous = document.activeElement as HTMLElement | null;
    const root = modalRef.current;
    (
      root?.querySelector(
        "input:not([hidden]),select,textarea,button",
      ) as HTMLElement | null
    )?.focus();
    const trap = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !root) return;
      const nodes = Array.from(
        root.querySelectorAll<HTMLElement>(
          "button:not(:disabled),input:not(:disabled):not([hidden]),select:not(:disabled),textarea:not(:disabled)",
        ),
      ).filter((n) => n.offsetParent !== null);
      const first = nodes[0],
        last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", trap);
    return () => {
      document.removeEventListener("keydown", trap);
      previous?.focus();
    };
  }, [mode]);
  const storageKey = `medical-products-columns-v1:${user?.id}`;
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
      if (Array.isArray(saved)) {
        const safe = [
          ...new Set(saved.filter((k) => columns.some(([key]) => key === k))),
        ];
        if (safe.length) setVisible(safe as Col[]);
      }
    } catch {}
  }, [storageKey]);
  useEffect(() => {
    if (user?.role === "ADMIN")
      api("/hospitals")
        .then(setOrganizations)
        .catch((e) => setError(e.message));
  }, [user?.role]);
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
    q,
    ...(org ? { organizationId: org } : {}),
  }).toString();
  const load = useCallback(async () => {
    const id = ++sequence.current;
    setLoading(true);
    try {
      const result = await api(`/products?${params}`);
      if (id !== sequence.current) return;
      setItems(result.items);
      setTotal(result.total);
      setSelected([]);
      if (result.total > 0 && page > Math.ceil(result.total / pageSize))
        setPage(Math.ceil(result.total / pageSize));
    } catch (e) {
      if (id === sequence.current) setError((e as Error).message);
    } finally {
      if (id === sequence.current) setLoading(false);
    }
  }, [params, page, pageSize]);
  useEffect(() => {
    load();
    return () => {
      sequence.current++;
    };
  }, [load]);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function create() {
    setPackageFile(null);
    setCurrent(null);
    setDraft({
      organizationId: user?.role === "ISSUER" ? user.organizationId || "" : org,
      code: "",
      name: "",
      quantity: "0",
      unit: "Hộp",
      price: "0",
      description: "",
    });
    setOcr(null);
    setMode("new");
    setError("");
  }
  function open(row: Product, edit = false) {
    setPackageFile(null);
    setCurrent(row);
    setDraft({
      organizationId: row.organizationId,
      code: row.code,
      name: row.name,
      quantity: String(row.quantity),
      unit: row.unit,
      price: row.price,
      description: row.description,
    });
    setOcr(null);
    setMode(edit ? "edit" : "detail");
    setError("");
  }
  async function remove(ids: string[]) {
    if (!ids.length) return;
    const yes = window.confirm(
      `Xóa mềm ${ids.length} sản phẩm? Sản phẩm sẽ ẩn khỏi danh sách; mã cũ vẫn được giữ.`,
    );
    if (!yes) return;
    await run(async () => {
      await api("/products/bulk-delete", {
        method: "POST",
        body: JSON.stringify({ ids }),
      });
      setMode(null);
      await load();
      setNotice(`Đã xóa ${ids.length} sản phẩm.`);
    });
  }
  async function copy(ids: string[]) {
    if (!ids.length) return;
    await run(async () => {
      await api("/products/copy", {
        method: "POST",
        body: JSON.stringify({ ids }),
      });
      await load();
      setNotice(`Đã sao chép ${ids.length} sản phẩm với ID và mã mới.`);
    });
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (e.key === "Escape" && mode && !busy) {
        setMode(null);
        return;
      }
      if (!e.altKey || !e.shiftKey || busy || loading) return;
      const target = e.target as HTMLElement;
      if (target.closest('input,textarea,select,[contenteditable="true"]'))
        return;
      const key = e.key.toLowerCase();
      if (!["n", "e", "d", "v", "f"].includes(key)) return;
      e.preventDefault();
      if (key === "f") {
        searchRef.current?.focus();
        return;
      }
      if (mode) return;
      if (key === "n") create();
      else if (selected.length === 1) {
        const row = items.find((r) => r.id === selected[0]);
        if (!row) return;
        if (key === "e") open(row, true);
        if (key === "v") open(row);
        if (key === "d") void remove([row.id]);
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });
  function cell(row: Product, key: Col) {
    if (key === "price")
      return Number(row.price).toLocaleString("vi-VN", {
        maximumFractionDigits: 2,
      });
    if (key === "createdAt" || key === "updatedAt")
      return new Date(row[key]).toLocaleString("vi-VN");
    if (key === "organizationId")
      return (
        organizations.find((o) => o.id === row.organizationId)?.name ||
        row.organizationId
      );
    return String(row[key]);
  }
  async function exportFile(format: string) {
    await run(async () => {
      await downloadResponse(
        await authenticatedFetch(`/products/export?${params}&format=${format}`),
        `san-pham-y-te.${format}`,
      );
      setNotice("Đã xuất toàn bộ kết quả theo bộ lọc hiện tại.");
    });
  }
  async function importFile(file?: File) {
    if (!file) return;
    await run(async () => {
      const form = new FormData();
      form.append("file", file);
      const organizationId =
        user?.role === "ISSUER" ? user.organizationId : org;
      if (organizationId) form.append("organizationId", organizationId);
      const result = await api("/products/import", {
        method: "POST",
        body: form,
      });
      await load();
      setNotice(`Đã nhập ${result.count} sản phẩm. Không thay đổi bản ghi cũ.`);
    });
    if (importRef.current) importRef.current.value = "";
  }
  async function recognize(file?: File) {
    if (!file) return;
    await run(async () => {
      const form = new FormData();
      form.append("file", file);
      const result = await api("/products/ocr", { method: "POST", body: form });
      setOcr(result);
      setNotice("Đã đọc nhãn. Hãy kiểm tra lại trước khi sử dụng gợi ý.");
    });
    if (ocrRef.current) ocrRef.current.value = "";
  }
  return (
    <>
      <PageHeading
        icon={Boxes}
        title="Sản phẩm y tế"
        description="Quản lý thuốc, vật tư và quy cách trong danh mục cơ sở."
      >
        <a className="ui-quiet-link" href="#product-image-tools">
          Tìm bằng ảnh ↓
        </a>
      </PageHeading>
      <ErrorBox error={error} />
      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}
      <Card title="Danh mục thuốc và vật tư">
        <form
          className="product-toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setQ(search);
          }}
        >
          <label className="field">
            Tìm theo mã, tên, mô tả
            <input
              ref={searchRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              maxLength={100}
            />
          </label>
          {user?.role === "ADMIN" && (
            <label className="field">
              Cơ sở
              <select
                value={org}
                onChange={(e) => {
                  setOrg(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Tất cả cơ sở</option>
                {organizations.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button disabled={busy}>Tìm kiếm</button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setSearch("");
              setQ("");
              setOrg("");
              setPage(1);
            }}
          >
            Xóa bộ lọc
          </button>
        </form>
        <div className="product-toolbar product-actions-bar">
          <button disabled={busy || loading} onClick={create}>
            Thêm sản phẩm
          </button>
          <button
            disabled={busy || loading || !selected.length}
            onClick={() => copy(selected)}
          >
            Sao chép đã chọn ({selected.length})
          </button>
          <button
            disabled={busy || loading || !selected.length}
            onClick={() => remove(selected)}
          >
            Xóa đã chọn
          </button>
          <button disabled={busy} onClick={() => exportFile("csv")}>
            Xuất CSV (Excel)
          </button>
          <button disabled={busy} onClick={() => exportFile("json")}>
            Xuất JSON
          </button>
          <button disabled={busy} onClick={() => importRef.current?.click()}>
            Nhập CSV / JSON
          </button>
          <button onClick={() => setConfig(!config)}>Cấu hình cột</button>
        </div>
        <input
          hidden
          ref={importRef}
          type="file"
          accept=".csv,.json"
          onChange={(e) => importFile(e.target.files?.[0])}
        />
        <p className="muted">
          Import tối đa 100 dòng/lần, UTF-8, tối đa 5 MB. ADMIN chọn cơ sở ở bộ
          lọc hoặc cung cấp organizationId trong tệp. Cột: code, name, quantity,
          unit, price, description. Dùng dấu chấm cho phần thập phân.
        </p>
        <p className="muted">
          Phím tắt ngoài ô nhập: Alt + Shift + N thêm; E sửa; V chi tiết; D xóa
          (chọn 1 dòng); F tìm kiếm. Esc đóng hộp thoại.
        </p>
        {config && (
          <fieldset>
            <legend>Cột hiển thị và thứ tự (lưu trên trình duyệt)</legend>
            {columns.map(([key, label]) => (
              <label key={key} className="product-check">
                <input
                  type="checkbox"
                  checked={visible.includes(key)}
                  onChange={(e) => {
                    const next = e.target.checked
                      ? [...visible, key]
                      : visible.filter((k) => k !== key);
                    if (!next.length) return;
                    setVisible(next);
                    try {
                      localStorage.setItem(storageKey, JSON.stringify(next));
                    } catch {
                      setError("Trình duyệt không cho lưu cấu hình cột.");
                    }
                  }}
                />
                {label}
              </label>
            ))}
            {visible.map((key, i) => (
              <div className="product-toolbar" key={key}>
                {columns.find(([k]) => k === key)?.[1]}
                <button
                  disabled={i === 0}
                  onClick={() => {
                    const next = [...visible];
                    [next[i - 1], next[i]] = [next[i], next[i - 1]];
                    setVisible(next);
                    try {
                      localStorage.setItem(storageKey, JSON.stringify(next));
                    } catch {}
                  }}
                >
                  Lên
                </button>
                <button
                  disabled={i === visible.length - 1}
                  onClick={() => {
                    const next = [...visible];
                    [next[i + 1], next[i]] = [next[i], next[i + 1]];
                    setVisible(next);
                    try {
                      localStorage.setItem(storageKey, JSON.stringify(next));
                    } catch {}
                  }}
                >
                  Xuống
                </button>
              </div>
            ))}
          </fieldset>
        )}
        <div className="product-table-wrap">
          <table className="product-table">
            <thead>
              <tr>
                <th>
                  <input
                    aria-label="Chọn tất cả trên trang"
                    type="checkbox"
                    disabled={loading || busy}
                    checked={
                      items.length > 0 && selected.length === items.length
                    }
                    onChange={(e) =>
                      setSelected(
                        e.target.checked ? items.map((r) => r.id) : [],
                      )
                    }
                  />
                </th>
                {visible.map((key) => (
                  <th key={key}>{columns.find(([k]) => k === key)?.[1]}</th>
                ))}
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {!loading && items.length === 0 && (
                <tr>
                  <td colSpan={visible.length + 2}>
                    Chưa có sản phẩm phù hợp.
                  </td>
                </tr>
              )}
              {items.map((row) => (
                <tr key={row.id}>
                  <td>
                    <input
                      aria-label={`Chọn ${row.code}`}
                      disabled={busy || loading}
                      type="checkbox"
                      checked={selected.includes(row.id)}
                      onChange={(e) =>
                        setSelected(
                          e.target.checked
                            ? [...selected, row.id]
                            : selected.filter((id) => id !== row.id),
                        )
                      }
                    />
                  </td>
                  {visible.map((key) => (
                    <td key={key}>{cell(row, key)}</td>
                  ))}
                  <td>
                    <div className="product-toolbar">
                      <button
                        disabled={busy || loading}
                        onClick={() => open(row)}
                      >
                        Chi tiết
                      </button>
                      <button
                        disabled={busy || loading}
                        onClick={() => open(row, true)}
                      >
                        Sửa
                      </button>
                      <button
                        disabled={busy || loading}
                        onClick={() => copy([row.id])}
                      >
                        Sao chép
                      </button>
                      <button
                        disabled={busy || loading}
                        onClick={() => remove([row.id])}
                      >
                        Xóa
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="product-toolbar">
          <span aria-live="polite">
            {loading
              ? "Đang tải…"
              : `${total} sản phẩm • Trang ${page}/${Math.max(1, Math.ceil(total / pageSize))}`}
          </span>
          <label>
            Số dòng{" "}
            <select
              aria-label="Số dòng mỗi trang"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
            >
              <option value={10}>10</option>
              <option value={15}>15</option>
            </select>
          </label>
          <button
            disabled={busy || loading || page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Trước
          </button>
          <button
            disabled={busy || loading || page >= Math.ceil(total / pageSize)}
            onClick={() => setPage(page + 1)}
          >
            Sau
          </button>
        </div>
      </Card>
      <div id="product-image-tools" className="ui-anchor">
        <PackageImages
          organizationId={org || undefined}
          onOpen={async (id) => {
            open(await api<Product>(`/products/${id}`));
          }}
        />
        <ProductImageSearch
          organizationId={org || undefined}
          onOpen={async (id) => {
            open(await api<Product>(`/products/${id}`));
          }}
        />
      </div>
      {mode && (
        <div className="product-modal-backdrop">
          <section
            ref={modalRef}
            className="product-modal card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-dialog-title"
          >
            <div className="product-toolbar">
              <h2 id="product-dialog-title">
                {mode === "detail"
                  ? "Chi tiết sản phẩm"
                  : mode === "edit"
                    ? "Sửa sản phẩm"
                    : "Thêm sản phẩm"}
              </h2>
              <button disabled={busy} onClick={() => setMode(null)}>
                Đóng
              </button>
            </div>
            <ErrorBox error={error} />
            {mode === "detail" && current ? (
              <>
                <dl>
                  {[
                    ["ID", current.id],
                    ...columns.map(([key, label]) => [
                      label,
                      cell(current, key),
                    ]),
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                <button onClick={() => setMode("edit")}>Sửa sản phẩm</button>
                <PackageImages key={current.id} productId={current.id} />
              </>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    if (
                      packageFile &&
                      (!["image/png", "image/jpeg"].includes(
                        packageFile.type,
                      ) ||
                        packageFile.size > 5 * 1024 * 1024)
                    )
                      throw new Error(
                        "Ảnh bao bì phải là PNG/JPEG tối đa 5 MB.",
                      );
                    const saved = await api<Product>(
                      mode === "edit"
                        ? `/products/${current?.id}`
                        : "/products",
                      {
                        method: mode === "edit" ? "PATCH" : "POST",
                        body: JSON.stringify({
                          ...draft,
                          quantity: Number(draft.quantity),
                        }),
                      },
                    );
                    if (packageFile) {
                      const form = new FormData();
                      form.append("file", packageFile);
                      try {
                        await api(`/products/${saved.id}/package-image`, {
                          method: "PUT",
                          body: form,
                        });
                      } catch (e) {
                        // The product already exists. Retry must PATCH it, never create a duplicate.
                        setCurrent(saved);
                        setMode("edit");
                        await load().catch(() => {});
                        throw new Error(
                          `Đã lưu thông tin sản phẩm, nhưng ảnh bao bì chưa lưu được: ${(e as Error).message} Chọn lại ảnh nếu cần rồi bấm Lưu sản phẩm để thử lại; không cần tạo sản phẩm mới.`,
                        );
                      }
                    }
                    setPackageFile(null);
                    setMode(null);
                    await load();
                    setNotice(
                      "Đã lưu sản phẩm" +
                        (packageFile ? " và ảnh mẫu bao bì." : "."),
                    );
                  });
                }}
              >
                {user?.role === "ADMIN" && (
                  <label className="field">
                    Cơ sở
                    <select
                      required
                      disabled={busy}
                      value={draft.organizationId}
                      onChange={(e) =>
                        setDraft({ ...draft, organizationId: e.target.value })
                      }
                    >
                      <option value="">Chọn cơ sở</option>
                      {organizations.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="grid2">
                  <Field
                    autoFocus
                    label="Mã sản phẩm"
                    required
                    maxLength={64}
                    pattern="[A-Za-z0-9][A-Za-z0-9._-]*"
                    disabled={busy}
                    value={draft.code}
                    onChange={(e) =>
                      setDraft({ ...draft, code: e.target.value })
                    }
                  />
                  <Field
                    label="Tên sản phẩm"
                    required
                    maxLength={200}
                    disabled={busy}
                    value={draft.name}
                    onChange={(e) =>
                      setDraft({ ...draft, name: e.target.value })
                    }
                  />
                  <Field
                    label="Số lượng"
                    type="number"
                    required
                    min={0}
                    max={2147483647}
                    step={1}
                    disabled={busy}
                    value={draft.quantity}
                    onChange={(e) =>
                      setDraft({ ...draft, quantity: e.target.value })
                    }
                  />
                  <Field
                    label="Đơn vị"
                    required
                    maxLength={40}
                    disabled={busy}
                    value={draft.unit}
                    onChange={(e) =>
                      setDraft({ ...draft, unit: e.target.value })
                    }
                  />
                  <Field
                    label="Đơn giá (VND)"
                    type="number"
                    required
                    min={0}
                    max="9999999999999.99"
                    step="0.01"
                    disabled={busy}
                    value={draft.price}
                    onChange={(e) =>
                      setDraft({ ...draft, price: e.target.value })
                    }
                  />
                </div>
                <label className="field">
                  Mô tả
                  <textarea
                    maxLength={5000}
                    disabled={busy}
                    value={draft.description}
                    onChange={(e) =>
                      setDraft({ ...draft, description: e.target.value })
                    }
                  />
                </label>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => ocrRef.current?.click()}
                >
                  OCR nhãn sản phẩm
                </button>
                <input
                  hidden
                  ref={ocrRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={(e) => recognize(e.target.files?.[0])}
                />
                {ocr && (
                  <div className="notice">
                    <p>
                      OCR chỉ hỗ trợ nhập liệu; cần kiểm tra lại tên, số lượng,
                      giá và đơn vị.
                    </p>
                    <pre className="product-ocr">
                      {ocr.text || "Không đọc được chữ rõ nét."}
                    </pre>
                    <button
                      type="button"
                      disabled={busy || !ocr.suggestedName}
                      onClick={() =>
                        setDraft({
                          ...draft,
                          name: ocr.suggestedName.slice(0, 200),
                        })
                      }
                    >
                      Dùng gợi ý làm tên
                    </button>
                  </div>
                )}
                <fieldset
                  disabled={busy}
                  style={{
                    border: "1px solid #d8e5e3",
                    borderRadius: 8,
                    margin: "16px 0",
                    padding: 12,
                  }}
                >
                  <legend>Ảnh mẫu bao bì (không bắt buộc)</legend>
                  {savedPackagePreview && (
                    <div>
                      <p>Ảnh đang lưu:</p>
                      <img
                        className="package-preview"
                        src={savedPackagePreview}
                        alt="Ảnh bao bì hiện tại"
                      />
                    </div>
                  )}
                  <label className="field">
                    Ảnh bao bì khi thêm/sửa sản phẩm
                    <input
                      ref={packageInput}
                      type="file"
                      accept="image/png,image/jpeg"
                      onChange={(e) =>
                        setPackageFile(e.target.files?.[0] || null)
                      }
                    />
                  </label>
                  {packagePreview && (
                    <div>
                      <p>Ảnh sẽ lưu khi bấm Lưu sản phẩm:</p>
                      <img
                        className="package-preview"
                        src={packagePreview}
                        alt="Ảnh bao bì chờ lưu"
                      />
                      <p>
                        <button
                          type="button"
                          onClick={() => {
                            setPackageFile(null);
                            if (packageInput.current)
                              packageInput.current.value = "";
                          }}
                        >
                          Bỏ ảnh vừa chọn
                        </button>
                      </p>
                    </div>
                  )}
                  <p>
                    PNG/JPEG tối đa 5 MB. Bấm Lưu sản phẩm để lưu cả thông tin
                    và ảnh mẫu. Khi sửa, không chọn ảnh mới sẽ giữ nguyên ảnh
                    cũ. Muốn xóa ảnh đang lưu, vào Chi tiết sản phẩm.
                  </p>
                </fieldset>
                <div className="product-toolbar">
                  <button disabled={busy}>
                    {busy ? "Đang xử lý…" : "Lưu sản phẩm"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setMode(null)}
                  >
                    Hủy
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </>
  );
}
