import { ScanFace } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "../../services/api";
import { PageHeading, Card, ErrorBox } from "../../components/UI";
type Mechanism = {
  id: string;
  number: number;
  title: string;
  purpose: string;
  application: string;
};
type StepImage = {
  label: string;
  image: string;
  width: number;
  height: number;
};
type Step = {
  number: number;
  title: string;
  explanation: string;
  operation: string;
  parameters: Record<string, unknown>;
  fromSteps: number[];
  image: string | null;
  images?: StepImage[];
  kind?: "image" | "information";
  status?: "completed" | "skipped";
  details?: Record<string, unknown>;
  width: number;
  height: number;
  metrics: Record<string, string | number | boolean>;
};
type Result = {
  mechanism: Mechanism;
  input: {
    originalWidth: number;
    originalHeight: number;
    width: number;
    height: number;
    resized: boolean;
  };
  steps: Step[];
  warnings: string[];
  summary: Record<string, unknown>;
  notice: string;
};
function Preview({ file, label }: { file: File | null; label: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file) {
      setUrl("");
      return;
    }
    const value = URL.createObjectURL(file);
    setUrl(value);
    return () => URL.revokeObjectURL(value);
  }, [file]);
  return url ? (
    <figure className="lab-preview">
      <img src={url} alt={label} />
      <figcaption>{label}</figcaption>
    </figure>
  ) : null;
}
const parameterLabels: Record<string, string> = {
  maximumSide: "Cạnh dài tối đa",
  scaleFactor: "Hệ số thu nhỏ khi dò",
  minNeighbors: "Số lân cận",
  minSize: "Kích thước mặt nhỏ nhất",
  size: "Kích thước chuẩn hóa",
  dimensions: "Số chiều đặc trưng",
  threshold: "Ngưỡng đối chiếu",
};
function parameterValue(_key: string, value: unknown) {
  return Array.isArray(value) ? value.join(" × ") : metricValue(value);
}
const metricValue = (value: unknown) =>
  typeof value === "boolean" ? (value ? "Có" : "Không") : String(value);
export function ImageLab() {
  const [mechanisms, setMechanisms] = useState<Mechanism[]>([]);
  const mechanism = "face";
  const [file, setFile] = useState<File | null>(null),
    [reference, setReference] = useState<File | null>(null),
    [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [mode, setMode] = useState<"all" | "single">("all"),
    [index, setIndex] = useState(0),
    [showCode, setShowCode] = useState(true);
  const requestId = useRef(0),
    mounted = useRef(true),
    resultRef = useRef<HTMLDivElement>(null);
  const selected = mechanisms.find((item) => item.id === mechanism);
  async function loadCatalog() {
    setError("");
    try {
      const items = await api<Mechanism[]>("/images/lab/mechanisms");
      if (mounted.current) setMechanisms(items);
    } catch (e) {
      if (mounted.current) setError((e as Error).message);
    }
  }
  useEffect(() => {
    mounted.current = true;
    loadCatalog();
    return () => {
      mounted.current = false;
      requestId.current++;
    };
  }, []);
  function chooseFile(value: File | undefined, isReference = false) {
    setError("");
    setResult(null);
    if (
      value &&
      (!["image/png", "image/jpeg"].includes(value.type) ||
        value.size > 5 * 1024 * 1024)
    ) {
      setError("Chọn PNG/JPEG tối đa 5 MB mỗi ảnh.");
      if (isReference) setReference(null);
      else setFile(null);
      return;
    }
    if (isReference) setReference(value || null);
    else setFile(value || null);
  }
  async function process() {
    if (busy || !file) return;
    const id = ++requestId.current;
    setBusy(true);
    setError("");
    setResult(null);
    setIndex(0);
    try {
      const form = new FormData();
      form.append("mechanism", mechanism);
      form.append("file", file);
      if (mechanism === "face" && reference)
        form.append("reference", reference);
      const response = await api<Result>("/images/lab", {
        method: "POST",
        body: form,
      });
      if (mounted.current && id === requestId.current) {
        setResult(response);
        setTimeout(
          () =>
            resultRef.current?.scrollIntoView({
              behavior: "smooth",
              block: "start",
            }),
          0,
        );
      }
    } catch (e) {
      if (mounted.current && id === requestId.current)
        setError((e as Error).message);
    } finally {
      if (mounted.current && id === requestId.current) setBusy(false);
    }
  }
  const shown = result
    ? mode === "all"
      ? result.steps
      : [result.steps[index]]
    : [];
  return (
    <>
      <PageHeading
        icon={ScanFace}
        title="Phát hiện và đối chiếu khuôn mặt"
        description="Theo dõi ảnh, biểu đồ và lệnh xử lý theo 24 bước."
      />
      <ErrorBox error={error} />
      <Card title="1. Chọn ảnh khuôn mặt">
        {!mechanisms.length && (
          <button disabled={busy} onClick={loadCatalog}>
            Kiểm tra kết nối xử lý khuôn mặt
          </button>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            process();
          }}
        >
          {selected && (
            <div className="lab-purpose">
              <strong>{selected.purpose}</strong>
              <p>Ứng dụng: {selected.application}.</p>
            </div>
          )}
          <div className="grid2">
            <label className="field">
              Ảnh đầu vào (PNG/JPEG, tối đa 5 MB)
              <input
                aria-label="Ảnh đầu vào"
                type="file"
                accept="image/png,image/jpeg"
                required
                disabled={busy}
                onChange={(e) => chooseFile(e.target.files?.[0])}
              />
            </label>
            {mechanism === "face" && (
              <label className="field">
                Ảnh khuôn mặt đối chiếu (không bắt buộc)
                <input
                  aria-label="Ảnh khuôn mặt đối chiếu"
                  type="file"
                  accept="image/png,image/jpeg"
                  disabled={busy}
                  onChange={(e) => chooseFile(e.target.files?.[0], true)}
                />
              </label>
            )}
          </div>
          <div className="lab-previews">
            <Preview file={file} label="Ảnh bạn chọn" />
            {mechanism === "face" && (
              <Preview file={reference} label="Ảnh đối chiếu" />
            )}
          </div>
          {mechanism === "face" && (
            <p className="muted">
              Chọn ảnh chụp một người nhìn thẳng. Nếu thêm ảnh đối chiếu và mỗi
              ảnh có đúng một khuôn mặt, bạn sẽ thấy các mốc mặt và kết quả đối
              chiếu. Ảnh căn chỉnh xuất hiện khi cả hai ảnh có đủ mốc mắt.
            </p>
          )}
          <button disabled={busy || !file || !mechanisms.length}>
            {busy ? "Đang tạo các ảnh trung gian…" : "Xử lý và xem từng bước"}
          </button>
          <p className="muted">
            Ảnh thực hành có cạnh dài tối đa 640 pixel trước bước phóng to để dò
            mặt. File gốc trên máy không bị sửa; ảnh không được lưu vào DB/IPFS.
            Các ảnh và kết quả hiện trong phiên trình duyệt này, chỉ tải về khi
            bạn chọn.
          </p>
        </form>
      </Card>
      {busy && (
        <p role="status" className="notice">
          Đang xử lý ảnh. Không bấm gửi lại; nhận diện khuôn mặt có thể chậm hơn
          phát hiện mặt một ảnh.
        </p>
      )}
      {result && (
        <div ref={resultRef} className="lab-results">
          <Card title={`2. Kết quả — ${result.mechanism.title}`}>
            <p>{result.mechanism.purpose}</p>
            <p role="status">
              Có {result.steps.length} bước trong luồng xử lý. Ảnh đầu vào{" "}
              {result.input.originalWidth} × {result.input.originalHeight}; ảnh
              thực hành: {result.input.width} × {result.input.height} pixel.
            </p>
            {result.warnings.map((warning, i) => (
              <p className="notice" key={i}>
                {warning}
              </p>
            ))}
            {result.summary.comparisonPerformed === true ? (
              <dl className="lab-parameters">
                <div>
                  <dt>Khoảng cách Euclidean</dt>
                  <dd>{metricValue(result.summary.distance)}</dd>
                </div>
                <div>
                  <dt>Ngưỡng đối chiếu</dt>
                  <dd>{metricValue(result.summary.threshold)}</dd>
                </div>
                <div>
                  <dt>Gợi ý tương đồng</dt>
                  <dd>{metricValue(result.summary.similar)}</dd>
                </div>
              </dl>
            ) : result.summary.referenceProvided === true ? (
              <p className="muted">
                Cần đúng một khuôn mặt trong mỗi ảnh để đối chiếu.
              </p>
            ) : null}
            <p className="muted">{result.notice}</p>
            <div className="lab-controls">
              <label>
                Chế độ xem
                <select
                  aria-label="Chế độ xem"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as "all" | "single")}
                >
                  <option value="all">Tất cả các bước</option>
                  <option value="single">Từng bước một</option>
                </select>
              </label>
              <label className="lab-checkbox">
                <input
                  type="checkbox"
                  checked={showCode}
                  onChange={(e) => setShowCode(e.target.checked)}
                />
                Hiện lệnh xử lý
              </label>
              <button
                className="secondary"
                onClick={() => {
                  setResult(null);
                  setIndex(0);
                }}
              >
                Xóa kết quả trên màn hình
              </button>
            </div>
            {mode === "single" && (
              <div className="lab-controls">
                <button
                  disabled={index === 0}
                  onClick={() => setIndex(index - 1)}
                >
                  Bước trước
                </button>
                <label>
                  Đang xem
                  <select
                    aria-label="Chọn bước xử lý"
                    value={index}
                    onChange={(e) => setIndex(Number(e.target.value))}
                  >
                    {result.steps.map((step, i) => (
                      <option value={i} key={step.number}>
                        {step.number}. {step.title}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  disabled={index === result.steps.length - 1}
                  onClick={() => setIndex(index + 1)}
                >
                  Bước sau
                </button>
              </div>
            )}
          </Card>
          <div className="lab-step-grid">
            {shown.map((step) => {
              const pictures =
                step.images ??
                (step.image
                  ? [
                      {
                        label: "Ảnh kết quả",
                        image: step.image,
                        width: step.width,
                        height: step.height,
                      },
                    ]
                  : []);
              return (
                <article className="card lab-step" key={step.number}>
                  <div className="lab-step-title">
                    <span className="lab-step-number">{step.number}</span>
                    <h2>{step.title}</h2>
                  </div>
                  <small>
                    {step.fromSteps.length
                      ? `Từ bước ${step.fromSteps.join(", ")}`
                      : "Ảnh đầu vào độc lập"}
                  </small>
                  <p className="badge">
                    {step.status === "skipped"
                      ? "Chưa thực hiện"
                      : step.kind === "information"
                        ? "Thông tin / dữ liệu"
                        : "Ảnh kết quả"}
                  </p>
                  <p>{step.explanation}</p>
                  {showCode && (
                    <pre className="lab-code">
                      <code>{step.operation}</code>
                    </pre>
                  )}
                  {pictures.map((picture, pictureIndex) => (
                    <figure key={pictureIndex}>
                      <figcaption>{picture.label}</figcaption>
                      {/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(
                        picture.image,
                      ) ? (
                        <img
                          src={picture.image}
                          alt={`Bước ${step.number}: ${picture.label}`}
                        />
                      ) : (
                        <p role="alert">Ảnh trung gian không hợp lệ.</p>
                      )}
                      <figcaption>
                        {picture.width} × {picture.height} pixel
                      </figcaption>
                      <a
                        className="lab-download"
                        href={picture.image}
                        download={`face-buoc-${String(step.number).padStart(2, "0")}${pictures.length > 1 ? `-anh-${pictureIndex + 1}` : ""}.png`}
                      >
                        Tải ảnh bước {step.number}
                        {pictures.length > 1 ? ` — ${picture.label}` : ""}
                      </a>
                    </figure>
                  ))}
                  {step.details && Object.keys(step.details).length > 0 && (
                    <dl className="lab-parameters">
                      {Object.entries(step.details).map(([label, value]) => (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd
                            style={{
                              overflowWrap: "anywhere",
                              whiteSpace: "pre-wrap",
                            }}
                          >
                            {typeof value === "object"
                              ? JSON.stringify(value, null, 2)
                              : metricValue(value)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {Object.keys(step.parameters).length > 0 && (
                    <dl className="lab-parameters">
                      {Object.entries(step.parameters).map(([key, value]) => (
                        <div key={key}>
                          <dt>{parameterLabels[key] || key}</dt>
                          <dd>{parameterValue(key, value)}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {Object.entries(step.metrics).map(([key, value]) => (
                    <p className="lab-metric" key={key}>
                      {key === "faces"
                        ? "Số khuôn mặt"
                        : key === "distance"
                          ? "Khoảng cách Euclidean"
                          : key === "similar"
                            ? "Gợi ý tương đồng"
                            : key}
                      : <strong>{metricValue(value)}</strong>
                    </p>
                  ))}
                </article>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
