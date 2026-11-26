import { useEffect, useRef, useState } from "react";
import { api } from "../../services/api";
import { Card, ErrorBox } from "../../components/UI";
type Mechanism = {
  id: string;
  number: number;
  title: string;
  purpose: string;
  application: string;
};
type Step = {
  number: number;
  title: string;
  explanation: string;
  operation: string;
  parameters: Record<string, unknown>;
  fromSteps: number[];
  image: string;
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
  weightsBGR: "Trọng số B, G, R",
  channel: "Kênh màu",
  delta: "Mức tăng sáng",
  alpha: "Hệ số tương phản",
  center: "Mức xám trung tâm",
  bins: "Số mức xám",
  clipLimit: "Giới hạn tương phản",
  tileGridSize: "Lưới vùng",
  kernel: "Cửa sổ / kernel",
  sigma: "Độ lệch chuẩn Gaussian",
  diameter: "Đường kính vùng lọc",
  sigmaColor: "Mức ảnh hưởng chênh độ sáng",
  sigmaSpace: "Mức ảnh hưởng khoảng cách",
  amount: "Mức tăng chi tiết",
  seed: "Hạt giống ngẫu nhiên",
  probability: "Tỷ lệ nhiễu mô phỏng",
  thresholdFound: "Ngưỡng Otsu tìm được",
  blockSize: "Cửa sổ tính ngưỡng",
  C: "Hằng số trừ ngưỡng",
  iterations: "Số lần lặp",
  dx: "Bậc đạo hàm theo x",
  dy: "Bậc đạo hàm theo y",
  directions: "Số hướng so sánh",
  low: "Ngưỡng thấp",
  high: "Ngưỡng cao",
  connectivity: "Số lân cận",
  lowThreshold: "Ngưỡng thấp",
  highThreshold: "Ngưỡng cao",
  L2gradient: "Gradient Euclidean",
  scaleFactor: "Hệ số thu nhỏ khi dò",
  minNeighbors: "Số lần dò lân cận",
  minSize: "Kích thước mặt nhỏ nhất",
  size: "Kích thước chuẩn hóa",
  dimensions: "Số chiều đặc trưng",
  threshold: "Ngưỡng đối chiếu",
};
function parameterValue(key: string, value: unknown) {
  if (key === "weightsBGR" && Array.isArray(value))
    return `B: ${value[0]}; G: ${value[1]}; R: ${value[2]}`;
  if (key === "probability" && typeof value === "number")
    return `${value * 100}%`;
  return Array.isArray(value) ? value.join(" × ") : metricValue(value);
}
const metricValue = (value: unknown) =>
  typeof value === "boolean" ? (value ? "Có" : "Không") : String(value);
export function ImageLab() {
  const [mechanisms, setMechanisms] = useState<Mechanism[]>([]),
    [mechanism, setMechanism] = useState("grayscale");
  const [file, setFile] = useState<File | null>(null),
    [reference, setReference] = useState<File | null>(null),
    [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [mode, setMode] = useState<"all" | "single">("all"),
    [index, setIndex] = useState(0),
    [showCode, setShowCode] = useState(false);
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
  function switchMechanism(value: string) {
    setMechanism(value);
    setResult(null);
    setIndex(0);
    setError("");
    if (value !== "face") setReference(null);
  }
  const shown = result
    ? mode === "all"
      ? result.steps
      : [result.steps[index]]
    : [];
  return (
    <>
      <div className="lab-heading">
        <div>
          <span className="eyebrow">NHẬP MÔN XỬ LÝ ẢNH</span>
          <h1>Thực hành xử lý ảnh</h1>
          <p>
            15 cơ chế cơ bản cho nhãn thuốc/vật tư và khuôn mặt. Mỗi bước có ảnh
            thật sau xử lý, giải thích và tham số.
          </p>
        </div>
        <span className="badge">Không tốn ETH</span>
      </div>
      <ErrorBox error={error} />
      <Card title="1. Chọn cơ chế và ảnh thử">
        {!mechanisms.length && (
          <button disabled={busy} onClick={loadCatalog}>
            Tải lại danh sách cơ chế
          </button>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            process();
          }}
        >
          <label className="field">
            Cơ chế xử lý
            <select
              aria-label="Cơ chế xử lý"
              disabled={busy || !mechanisms.length}
              value={mechanism}
              onChange={(e) => switchMechanism(e.target.value)}
            >
              {mechanisms.map((item) => (
                <option key={item.id} value={item.id}>
                  {String(item.number).padStart(2, "0")}. {item.title}
                </option>
              ))}
            </select>
          </label>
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
              Một ảnh: phát hiện, khoanh và cắt mặt. Hai ảnh: thêm mốc khuôn
              mặt, biểu đồ đặc trưng 128 chiều và khoảng cách. Chọn ảnh một
              người nhìn thẳng; phần này không cập nhật eKYC.
            </p>
          )}
          <button disabled={busy || !file || !mechanisms.length}>
            {busy ? "Đang tạo các ảnh trung gian…" : "Xử lý và xem từng bước"}
          </button>
          <p className="muted">
            Ảnh xem trước giới hạn cạnh dài 640 pixel để học và so sánh nhanh.
            File gốc trên máy không bị sửa; ảnh không được lưu vào DB/IPFS. Các
            ảnh và kết quả hiện trong phiên trình duyệt này, chỉ tải về khi bạn
            chọn.
          </p>
        </form>
        <details className="lab-catalog">
          <summary>Danh sách 15 cơ chế và mục đích</summary>
          <ol>
            {mechanisms.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => switchMechanism(item.id)}
                >
                  {item.title}
                </button>
                <span>{item.purpose}</span>
              </li>
            ))}
          </ol>
        </details>
      </Card>
      {busy && (
        <p role="status" className="notice">
          Đang xử lý ảnh. Không bấm gửi lại; nhận diện khuôn mặt có thể chậm hơn
          các bộ lọc cơ bản.
        </p>
      )}
      {result && (
        <div ref={resultRef} className="lab-results">
          <Card title={`2. Kết quả — ${result.mechanism.title}`}>
            <p>{result.mechanism.purpose}</p>
            <p role="status">
              Đã tạo {result.steps.length} ảnh cho các bước xử lý. Ảnh đầu vào:{" "}
              {result.input.originalWidth} × {result.input.originalHeight}; ảnh
              thực hành: {result.input.width} × {result.input.height} pixel.
            </p>
            {result.warnings.map((warning, i) => (
              <p className="notice" key={i}>
                {warning}
              </p>
            ))}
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
            <p className="muted">
              “Từ bước …” chỉ nguồn ảnh của phép biến đổi. Các nhánh như
              Otsu/thích nghi hoặc co/giãn dùng cùng ảnh đầu vào, không phải
              luôn chạy nối tiếp nhau.
            </p>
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
            {shown.map((step) => (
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
                {/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(step.image) ? (
                  <figure>
                    <img
                      src={step.image}
                      alt={`Bước ${step.number}: ${step.title}`}
                    />
                    <figcaption>
                      {step.width} × {step.height} pixel
                    </figcaption>
                  </figure>
                ) : (
                  <p role="alert">Ảnh trung gian không hợp lệ.</p>
                )}
                <p>{step.explanation}</p>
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
                {showCode && (
                  <pre className="lab-code">
                    <code>{step.operation}</code>
                  </pre>
                )}
                <a
                  className="lab-download"
                  href={step.image}
                  download={`${result.mechanism.id}-buoc-${String(step.number).padStart(2, "0")}.png`}
                >
                  Tải ảnh bước {step.number}
                </a>
              </article>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
