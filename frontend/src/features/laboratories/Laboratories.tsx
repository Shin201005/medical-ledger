import { ClipboardList } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Download, FileSpreadsheet, ScanLine } from "lucide-react";
import { api, authenticatedFetch } from "../../services/api";
import { PageHeading, Card, ErrorBox, Field } from "../../components/UI";

type CsvResult = {
  total: number;
  accepted: unknown[];
  rejected: { line: number; reason: string }[];
};

const reasonLabels: Record<string, string> = {
  MISSING_DATA: "Thiếu dữ liệu",
  INVALID_OWNER: "ID bệnh nhân không hợp lệ",
  INVALID_ICD10: "Mã ICD-10 không hợp lệ",
  INVALID_INSURANCE: "Mã BHYT / CCCD không hợp lệ",
  INVALID_FILE_NAME: "Tên tệp không hợp lệ",
  DUPLICATE: "Dòng trùng lặp",
};

function usePreview(blob: Blob | null) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!blob) {
      setUrl("");
      return;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

export function Laboratories() {
  const [tool, setTool] = useState<"csv" | "xray">("csv");
  return (
    <>
      <PageHeading
        icon={ClipboardList}
        title="Xét nghiệm & ảnh"
        description="Kiểm tra CSV hoặc tăng tương phản ảnh X-quang."
      />
      <div className="lab-workspace-nav" aria-label="Công cụ xét nghiệm và ảnh">
        <button
          type="button"
          aria-pressed={tool === "csv"}
          className={tool === "csv" ? "" : "secondary"}
          onClick={() => setTool("csv")}
        >
          <FileSpreadsheet size={17} aria-hidden /> Kiểm tra CSV
        </button>
        <button
          type="button"
          aria-pressed={tool === "xray"}
          className={tool === "xray" ? "" : "secondary"}
          onClick={() => setTool("xray")}
        >
          <ScanLine size={17} aria-hidden /> Cải thiện ảnh X-quang
        </button>
      </div>
      <div hidden={tool !== "csv"}>
        <CsvCheck />
      </div>
      <div hidden={tool !== "xray"}>
        <XrayPreview />
      </div>
    </>
  );
}

function CsvCheck() {
  const [result, setResult] = useState<CsvResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const body = new FormData(event.currentTarget);
    setError("");
    setResult(null);
    setReason("");
    setBusy(true);
    try {
      setResult(
        await api<CsvResult>("/laboratories/clean-csv", {
          method: "POST",
          body,
        }),
      );
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const label = (value: string) => reasonLabels[value] || value;
  const invalidRows =
    result?.rejected.filter((row) => !reason || row.reason === reason) ?? [];
  return (
    <Card title="Kiểm tra dữ liệu xét nghiệm">
      <p>Chọn tệp CSV để xem dòng nào có thể dùng và dòng nào cần sửa.</p>
      <details>
        <summary>Các cột cần có trong CSV</summary>
        <p className="break muted">
          owner_id, title, icd10, file_name, insurance_id
        </p>
      </details>
      <form onSubmit={submit}>
        <Field
          label="Tệp CSV"
          type="file"
          accept=".csv,text/csv"
          name="file"
          required
          disabled={busy}
          onChange={() => {
            setResult(null);
            setError("");
          }}
        />
        <button disabled={busy}>
          {busy ? "Đang kiểm tra…" : "Kiểm tra dữ liệu"}
        </button>
      </form>
      <ErrorBox error={error} />
      {result && (
        <>
          <div
            className="desk-stats"
            role="status"
            aria-label="Kết quả kiểm tra CSV"
          >
            {[
              ["Tổng số dòng", result.total],
              ["Chấp nhận", result.accepted.length],
              ["Cần sửa", result.rejected.length],
            ].map(([title, count]) => (
              <div className="desk-stat" key={title}>
                <div>
                  <span>{title}</span>
                  <strong>{count}</strong>
                </div>
              </div>
            ))}
          </div>
          {result.rejected.length > 0 && (
            <>
              <label className="field">
                <span>Lọc dòng theo lỗi</span>
                <select
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                >
                  <option value="">Tất cả lý do</option>
                  {[...new Set(result.rejected.map((row) => row.reason))].map(
                    (value) => (
                      <option value={value} key={value}>
                        {label(value)}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <div
                className="lab-result-list"
                tabIndex={0}
                aria-label="Danh sách dòng cần sửa"
              >
                <table className="lab-result-table">
                  <thead>
                    <tr>
                      <th scope="col">Dòng</th>
                      <th scope="col">Lý do</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invalidRows.map((row) => (
                      <tr key={row.line}>
                        <td>{row.line}</td>
                        <td>{label(row.reason)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </Card>
  );
}

function XrayPreview() {
  const [file, setFile] = useState<File | null>(null);
  const [processed, setProcessed] = useState<Blob | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const originalUrl = usePreview(file);
  const processedUrl = usePreview(processed);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || busy) return;
    setError("");
    setProcessed(null);
    setBusy(true);
    try {
      const response = await authenticatedFetch("/images/enhance-xray", {
        method: "POST",
        body: new FormData(event.currentTarget),
      });
      setProcessed(await response.blob());
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Cải thiện hiển thị ảnh X-quang">
      <p>
        Xem ảnh gốc và ảnh đã tăng tương phản trước khi tải về. Công cụ chỉ hỗ
        trợ quan sát.
      </p>
      <form onSubmit={submit}>
        <Field
          label="Ảnh X-quang"
          type="file"
          name="file"
          accept="image/*"
          required
          disabled={busy}
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            setProcessed(null);
            setError("");
          }}
        />
        <button disabled={busy || !file}>
          {busy ? "Đang xử lý…" : "Xử lý ảnh"}
        </button>
      </form>
      <ErrorBox error={error} />
      {(originalUrl || processedUrl) && (
        <div className="lab-comparison">
          {originalUrl && (
            <figure>
              <img src={originalUrl} alt="Ảnh X-quang được chọn" />
              <figcaption>Ảnh gốc</figcaption>
            </figure>
          )}
          {processedUrl && (
            <figure>
              <img src={processedUrl} alt="Ảnh X-quang đã xử lý" />
              <figcaption>Sau xử lý</figcaption>
            </figure>
          )}
        </div>
      )}
      {processedUrl && (
        <a
          className="desk-primary"
          href={processedUrl}
          download="xray-enhanced.png"
        >
          <Download size={16} aria-hidden /> Tải ảnh đã xử lý
        </a>
      )}
    </Card>
  );
}
