import { FileCheck2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BrowserQRCodeReader, IScannerControls } from "@zxing/browser";
import { api } from "../../services/api";
import {
  PageHeading,
  Card,
  Field,
  Action,
  ErrorBox,
} from "../../components/UI";
export function Verify() {
  const [params] = useSearchParams();
  const [code, setCode] = useState(params.get("code") || ""),
    [hash, setHash] = useState(""),
    [result, setResult] = useState<any>(),
    [error, setError] = useState("");
  const video = useRef<HTMLVideoElement>(null),
    controls = useRef<IScannerControls>();
  useEffect(() => () => controls.current?.stop(), []);
  return (
    <>
      <PageHeading
        icon={FileCheck2}
        title="Xác minh hồ sơ công khai"
        description="Tra cứu bằng mã hồ sơ hoặc quét mã QR để kiểm tra hiệu lực."
      />
      <Card title="Tra cứu mã hồ sơ">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            setResult(undefined);
            try {
              setResult(
                await api(
                  "/verify/" +
                    encodeURIComponent(code) +
                    (hash ? "?hash=" + encodeURIComponent(hash) : ""),
                ),
              );
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          <Field
            label="Mã hồ sơ"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
          <Field
            label="Mã băm trên blockchain (tùy chọn)"
            value={hash}
            onChange={(e) => setHash(e.target.value)}
            placeholder="0x…"
          />
          <button>Xác minh</button>
        </form>
        <Action
          onClick={async () => {
            controls.current?.stop();
            controls.current =
              await new BrowserQRCodeReader().decodeFromVideoDevice(
                undefined,
                video.current!,
                (result) => {
                  if (result) {
                    const raw = result.getText();
                    try {
                      const url = new URL(raw);
                      setCode(url.searchParams.get("code") || raw);
                    } catch {
                      setCode(raw);
                    }
                    controls.current?.stop();
                  }
                },
              );
          }}
        >
          Quét QR bằng camera
        </Action>
        <video ref={video} className="camera" />
        <ErrorBox error={error} />
      </Card>
      {result && (
        <Card title="Kết quả trên Blockchain">
          <p>Tồn tại: {result.exists ? "Có" : "Không"}</p>
          <p>Hiệu lực: {result.valid ? "Còn hiệu lực" : "Không có hiệu lực"}</p>
          {result.maskedInsuranceId && (
            <p>BHYT/CCCD: {result.maskedInsuranceId}</p>
          )}
          {result.hashScheme && <p>Công thức băm: {result.hashScheme}</p>}
          <p>Đình chỉ: {result.invalidated ? "Có" : "Không"}</p>
          <p>
            Tính toàn vẹn:{" "}
            {result.integrity === null
              ? "Chưa đối chiếu — chưa cung cấp hash"
              : result.integrity
                ? "Khớp"
                : "Không khớp"}
          </p>
          <p className="muted">
            Chỉ hiển thị bốn ký tự cuối BHYT/CCCD; không hiển thị tên, mã bệnh,
            CID hoặc tài liệu y tế.
          </p>
        </Card>
      )}
    </>
  );
}
