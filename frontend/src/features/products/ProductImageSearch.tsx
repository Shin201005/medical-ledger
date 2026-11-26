import { useEffect, useRef, useState } from "react";
import { api } from "../../services/api";
import { Card, ErrorBox } from "../../components/UI";
type Result = {
  matches: {
    product: { id: string; name: string; code: string; unit: string };
    score: number;
    reasons: string[];
    matchedVariant: string;
  }[];
  warnings: string[];
  catalogSize: number;
  analysis?: {
    notice: string;
    variants: { name: string; text: string }[];
    steps: {
      number: number;
      title: string;
      image: string;
      explanation: string;
      operation: string;
    }[];
  };
};
export function ProductImageSearch({
  organizationId,
  onOpen,
}: {
  organizationId?: string;
  onOpen: (id: string) => Promise<void>;
}) {
  const [file, setFile] = useState<File | null>(null),
    [preview, setPreview] = useState(""),
    [result, setResult] = useState<Result | null>(null),
    [text, setText] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const generation = useRef(0);
  useEffect(() => {
    generation.current++;
    setResult(null);
    setText("");
    setBusy(false);
    setError("");
  }, [organizationId]);
  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  async function search(image: boolean) {
    const version = ++generation.current;
    setBusy(true);
    setError("");
    try {
      let next: Result;
      if (image) {
        if (!file) throw new Error("Hãy chọn ảnh PNG/JPEG.");
        if (
          !["image/png", "image/jpeg"].includes(file.type) ||
          file.size > 5 * 1024 * 1024
        )
          throw new Error("Chọn ảnh PNG/JPEG tối đa 5 MB.");
        const form = new FormData();
        form.append("file", file);
        if (organizationId) form.append("organizationId", organizationId);
        next = await api("/products/search-image", {
          method: "POST",
          body: form,
        });
      } else
        next = await api("/products/search-text", {
          method: "POST",
          body: JSON.stringify({
            text,
            ...(organizationId ? { organizationId } : {}),
          }),
        });
      if (version !== generation.current) return;
      if (image) {
        setResult(next);
        const variants = next.analysis?.variants || [];
        setText(
          (
            variants.find((v) => v.name === next.matches[0]?.matchedVariant) ||
            variants.find((v) => v.text)
          )?.text || "",
        );
      } else
        setResult((previous) => ({ ...next, analysis: previous?.analysis }));
    } catch (e) {
      if (version === generation.current) setError((e as Error).message);
    } finally {
      if (version === generation.current) setBusy(false);
    }
  }
  return (
    <Card>
      <h2>Tìm sản phẩm bằng ảnh có tên</h2>
      <p>
        Đọc tên/mã trên nhãn; hỗ trợ làm nét ảnh hơi mờ. Phạm vi theo bộ lọc cơ
        sở của danh sách bên dưới. Không tìm theo màu bao bì.
      </p>
      <label className="field">
        Ảnh nhãn PNG/JPEG, tối đa 5 MB
        <input
          type="file"
          accept="image/png,image/jpeg"
          disabled={busy}
          onChange={(e) => {
            generation.current++;
            setFile(e.target.files?.[0] || null);
            setResult(null);
            setText("");
            setError("");
          }}
        />
      </label>
      {preview && (
        <img
          src={preview}
          alt="Ảnh nhãn đã chọn"
          style={{ maxWidth: "100%", maxHeight: 220 }}
        />
      )}
      <p>
        <button disabled={busy || !file} onClick={() => search(true)}>
          Làm rõ ảnh và tìm sản phẩm
        </button>
      </p>
      {busy && (
        <p role="status">
          Đang xử lý. OCR lần đầu có thể mất vài phút; không bấm gửi lại.
        </p>
      )}
      <ErrorBox error={error} />
      <label className="field">
        Chữ OCR / nhập tên hoặc mã để tìm
        <textarea
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <button disabled={busy || !text.trim()} onClick={() => search(false)}>
        Tìm lại theo chữ đã kiểm tra
      </button>
      {result && (
        <>
          <p role="status">
            Tìm trong {result.catalogSize} sản phẩm; có {result.matches.length}{" "}
            gợi ý.
          </p>
          {result.warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
          {result.matches.map((m) => (
            <article key={m.product.id}>
              <h3>{m.product.name}</h3>
              <p>
                {m.product.code} · {m.product.unit} · Điểm xếp hạng: {m.score}
                /100 (không phải xác suất chính xác)
              </p>
              <p>
                {m.reasons.join(" · ")} · Nguồn: {m.matchedVariant}
              </p>
              <button
                onClick={() =>
                  onOpen(m.product.id).catch((e) => setError(e.message))
                }
              >
                Xem sản phẩm
              </button>
            </article>
          ))}
          {result.analysis && (
            <>
              <h3>Đối chiếu các lần OCR</h3>
              {result.analysis.variants.map((v) => (
                <details key={v.name}>
                  <summary>{v.name}</summary>
                  <pre style={{ whiteSpace: "pre-wrap" }}>
                    {v.text || "Chưa đọc được chữ đủ rõ."}
                  </pre>
                </details>
              ))}
              <p>{result.analysis.notice}</p>
              <details open>
                <summary>Ảnh ở từng bước xử lý</summary>
                {result.analysis.steps.map((s) => (
                  <article key={s.number}>
                    <h3>
                      Bước {s.number}: {s.title}
                    </h3>
                    <img
                      src={s.image}
                      alt={`Bước ${s.number}: ${s.title}`}
                      style={{ maxWidth: "100%", maxHeight: 360 }}
                    />
                    <p>{s.explanation}</p>
                    <pre
                      style={{
                        whiteSpace: "pre-wrap",
                        overflowWrap: "anywhere",
                      }}
                    >
                      {s.operation}
                    </pre>
                  </article>
                ))}
              </details>
            </>
          )}
        </>
      )}
    </Card>
  );
}
