import { useEffect, useRef, useState } from "react";
import { api } from "../../services/api";
import { Card, ErrorBox } from "../../components/UI";
type Step = {
  number: number;
  title: string;
  image: string;
  explanation: string;
  operation: string;
};
type Result = {
  preview?: string;
  catalogSize?: number;
  warnings?: string[];
  steps?: Step[];
  analysis?: { steps: Step[] };
  matches?: {
    product: { id: string; name: string; code: string };
    preview: string;
    score: number;
    reasons: string[];
  }[];
};
export function PackageImages({
  productId,
  organizationId,
  onOpen,
}: {
  productId?: string;
  organizationId?: string;
  onOpen?: (id: string) => Promise<void>;
}) {
  const [file, setFile] = useState<File | null>(null),
    [local, setLocal] = useState(""),
    [saved, setSaved] = useState(""),
    [result, setResult] = useState<Result | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const version = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const current = ++version.current;
    setFile(null);
    setResult(null);
    setSaved("");
    setError("");
    setNotice("");
    setBusy(false);
    if (input.current) input.current.value = "";
    if (productId)
      api<{ preview: string } | null>(`/products/${productId}/package-image`)
        .then((row) => {
          if (current === version.current) setSaved(row?.preview || "");
        })
        .catch((e) => {
          if (current === version.current) setError(e.message);
        });
    return () => {
      version.current++;
    };
  }, [productId, organizationId]);
  useEffect(() => {
    if (!file) {
      setLocal("");
      return;
    }
    const url = URL.createObjectURL(file);
    setLocal(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  async function run(remove = false) {
    const current = ++version.current;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      let value: Result;
      if (remove) {
        if (!window.confirm("Xóa ảnh mẫu bao bì của sản phẩm này?")) return;
        await api(`/products/${productId}/package-image`, { method: "DELETE" });
        if (current === version.current) {
          setSaved("");
          setFile(null);
          setResult(null);
          if (input.current) input.current.value = "";
          setNotice("Đã xóa ảnh mẫu.");
        }
        return;
      }
      if (
        !file ||
        !["image/png", "image/jpeg"].includes(file.type) ||
        file.size > 5 * 1024 * 1024
      )
        throw new Error("Chọn ảnh PNG/JPEG tối đa 5 MB.");
      const form = new FormData();
      form.append("file", file);
      if (!productId && organizationId)
        form.append("organizationId", organizationId);
      value = await api(
        productId
          ? `/products/${productId}/package-image`
          : "/products/search-package",
        { method: productId ? "PUT" : "POST", body: form },
      );
      if (current !== version.current) return;
      setResult(value);
      if (productId) {
        setSaved(value.preview || "");
        setNotice("Đã lưu ảnh mẫu trong database.");
      }
    } catch (e) {
      if (current === version.current) setError((e as Error).message);
    } finally {
      if (current === version.current) setBusy(false);
    }
  }
  const steps = result?.analysis?.steps || result?.steps || [];
  return (
    <Card>
      <h2>
        {productId ? "Ảnh mẫu bao bì sản phẩm" : "Tìm sản phẩm bằng bao bì"}
      </h2>
      <p>
        {productId
          ? "Lưu một ảnh mẫu cho sản phẩm đã tạo. Chụp sát mặt chính bao bì; thay ảnh sẽ ghi đè mẫu cũ."
          : "So sánh màu sắc và họa tiết với ảnh mẫu đã lưu; không cần ảnh có tên đọc được. Phạm vi theo bộ lọc cơ sở bên dưới."}
      </p>
      {saved && (
        <img
          src={saved}
          alt="Ảnh mẫu bao bì đang lưu"
          className="package-preview"
        />
      )}
      <label className="field">
        {productId ? "Chọn ảnh mẫu bao bì" : "Chọn ảnh bao bì để tìm"}
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg"
          disabled={busy}
          onChange={(e) => {
            setFile(e.target.files?.[0] || null);
            setResult(null);
            setError("");
            setNotice("");
          }}
        />
      </label>
      {local && (
        <img
          src={local}
          alt="Ảnh bao bì vừa chọn"
          className="package-preview"
        />
      )}
      <button disabled={busy || !file} onClick={() => run()}>
        {productId ? "Lưu ảnh mẫu bao bì" : "Tìm theo bao bì"}
      </button>
      {productId && saved && (
        <button className="secondary" disabled={busy} onClick={() => run(true)}>
          Xóa ảnh mẫu bao bì
        </button>
      )}
      {busy && <p role="status">Đang xử lý bao bì…</p>}
      {notice && <p role="status">{notice}</p>}
      <ErrorBox error={error} />
      {result?.warnings?.map((w) => (
        <p key={w}>{w}</p>
      ))}
      {result?.matches && (
        <>
          <p role="status">
            {result.matches.length > 0
              ? `${result.matches.length} gợi ý từ ${result.catalogSize} ảnh mẫu. Điểm xếp hạng không phải xác suất chính xác.`
              : `Không tìm thấy ảnh mẫu nào đủ độ giống trong ${result.catalogSize} ảnh mẫu (cần khớp họa tiết hoặc cùng mặt bao bì với ảnh mẫu đã lưu).`}
          </p>
          <div className="package-results">
            {result.matches.map((m) => (
              <article key={m.product.id}>
                <img
                  src={m.preview}
                  alt={`Ảnh mẫu ${m.product.name}`}
                  className="package-preview"
                />
                <h3>{m.product.name}</h3>
                <p>
                  {m.product.code} · Điểm giống: {m.score}/100
                </p>
                <p>{m.reasons.join(" · ")}</p>
                <button
                  onClick={() =>
                    onOpen?.(m.product.id).catch((e) => setError(e.message))
                  }
                >
                  Xem sản phẩm
                </button>
              </article>
            ))}
          </div>
        </>
      )}
      {!!steps.length && (
        <details>
          <summary>Xem các bước so sánh bao bì</summary>
          {steps.map((s) => (
            <article key={s.number}>
              <h3>
                Bước {s.number}: {s.title}
              </h3>
              <img
                src={s.image}
                alt={`Bao bì bước ${s.number}: ${s.title}`}
                className="package-step"
              />
              <p>{s.explanation}</p>
              <code>{s.operation}</code>
            </article>
          ))}
        </details>
      )}
    </Card>
  );
}
