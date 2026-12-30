import { ScanFace } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { friendlyError } from "../../services/messages";
import { api } from "../../services/api";
import { useSession } from "../auth/Session";
import {
  PageHeading,
  Card,
  Field,
  Action,
  ErrorBox,
  Status,
} from "../../components/UI";
export function Ekyc() {
  const { user, reload } = useSession();
  const [jobs, setJobs] = useState<any[]>([]),
    [selfie, setSelfie] = useState<Blob>(),
    [hasCard, setHasCard] = useState(false),
    [submittedId, setSubmittedId] = useState<string>(),
    [refreshWarning, setRefreshWarning] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const video = useRef<HTMLVideoElement>(null),
    stream = useRef<MediaStream>(),
    formRef = useRef<HTMLFormElement>(null);
  const load = () => api<any[]>("/ekyc").then(setJobs);
  useEffect(() => {
    load().catch((e) => setError(e.message));
    return () => stream.current?.getTracks().forEach((t) => t.stop());
  }, []);
  return (
    <>
      <PageHeading
        icon={ScanFace}
        title={
          user?.role === "ADMIN" ? "Xét duyệt định danh" : "Định danh eKYC"
        }
        description={
          user?.role === "ADMIN"
            ? "Xem kết quả đối chiếu để xét duyệt yêu cầu định danh."
            : "Gửi ảnh thẻ để đối chiếu (ảnh selfie không bắt buộc). Dùng ảnh giả khi demo."
        }
      />
      <ErrorBox error={error} />
      {user?.role === "HOLDER" && (
        <Card title="Ảnh thẻ và selfie">
          <p>
            Trạng thái: {user.ekycStatus}. Tối đa 5 lần không đạt; lỗi dịch vụ
            không tính vào giới hạn.
          </p>
          <video ref={video} autoPlay playsInline muted className="camera" />
          <div className="actions">
            <Action
              onClick={async () => {
                stream.current?.getTracks().forEach((t) => t.stop());
                stream.current = await navigator.mediaDevices.getUserMedia({
                  video: true,
                });
                if (video.current) video.current.srcObject = stream.current;
              }}
            >
              Bật webcam
            </Action>
            <Action
              onClick={async () => {
                const v = video.current;
                if (!v?.videoWidth) throw new Error("Chưa có hình ảnh camera");
                const canvas = document.createElement("canvas");
                canvas.width = v.videoWidth;
                canvas.height = v.videoHeight;
                canvas.getContext("2d")!.drawImage(v, 0, 0);
                const blob = await new Promise<Blob | null>((resolve) =>
                  canvas.toBlob(resolve, "image/jpeg"),
                );
                if (!blob || !blob.size)
                  throw new Error(
                    "Không lưu được ảnh selfie. Vui lòng chụp lại.",
                  );
                setSelfie(blob);
                setSubmittedId(undefined);
                setRefreshWarning(false);
                setError("");
                stream.current?.getTracks().forEach((t) => t.stop());
              }}
            >
              Chụp selfie
            </Action>
          </div>
          {submittedId ? (
            <div role="status" className="notice">
              <p>
                Đã gửi yêu cầu định danh. Ảnh tạm (nếu có) đã được xóa khỏi giao
                diện.
              </p>
              <small>Mã yêu cầu: {submittedId}</small>
              <p>
                Xem kết quả bên dưới tại “Yêu cầu định danh”. Gửi thành công
                chưa có nghĩa là đã được xác minh.
              </p>
              {refreshWarning && (
                <p>
                  Chưa làm mới được kết quả. Hãy chọn “Làm mới trạng thái”;
                  không cần gửi lại yêu cầu.
                </p>
              )}
            </div>
          ) : (
            <p>
              {selfie
                ? "Đã chụp selfie — sẵn sàng gửi"
                : "Chưa chụp selfie (không bắt buộc)"}
            </p>
          )}
          <form
            ref={formRef}
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              setError("");
              const data = new FormData(e.currentTarget);
              if (selfie) data.append("selfie", selfie, "selfie.jpg");
              setBusy(true);
              try {
                const job = await api<{ id: string; status: string }>("/ekyc", {
                  method: "POST",
                  body: data,
                });
                setSubmittedId(job.id);
                setRefreshWarning(false);
                setJobs((current) => [
                  job,
                  ...current.filter((item) => item.id !== job.id),
                ]);
                setSelfie(undefined);
                setHasCard(false);
                formRef.current?.reset();
                const refreshed = await Promise.allSettled([load(), reload()]);
                setRefreshWarning(
                  refreshed.some((result) => result.status === "rejected"),
                );
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <Field
              label="Ảnh thẻ BHYT / CCCD"
              name="card"
              type="file"
              accept="image/png,image/jpeg"
              required
              onChange={(e) => {
                setHasCard(Boolean(e.currentTarget.files?.length));
                setSubmittedId(undefined);
                setRefreshWarning(false);
                setError("");
              }}
            />
            <button disabled={busy || !hasCard}>
              {busy ? "Đang gửi…" : "Gửi yêu cầu định danh"}
            </button>
          </form>
          <p className="muted">
            Ảnh trong hàng đợi được mã hóa, tự hết hạn sau 5 phút và xóa sau xử
            lý. Không có liveness đạt chuẩn trong phiên bản nghiên cứu.
          </p>
        </Card>
      )}
      <Card title="Yêu cầu định danh">
        <Action
          onClick={async () => {
            await load();
            await reload();
          }}
        >
          Làm mới trạng thái
        </Action>
        {jobs.map((j) => (
          <div key={j.id} className="job">
            <div className="row">
              <small>{j.id}</small>
              <Status value={j.status} />
            </div>
            {j.result?.reason && <p>{friendlyError(j.result.reason)}</p>}
            {j.result && (
              <div className="muted">
                {[
                  ["Mã BHYT/CCCD", j.result.identityMatch],
                  ["Họ tên", j.result.nameMatch],
                  ["Ngày sinh", j.result.birthDateMatch],
                ].map(([label, match]) => (
                  <p key={String(label)}>
                    {label}:{" "}
                    {match === true
                      ? "Khớp"
                      : match === false
                        ? "Không khớp"
                        : "Chưa đủ dữ liệu đối chiếu"}
                  </p>
                ))}
                {typeof j.result.faceDistance === "number" && (
                  <p>
                    Khoảng cách khuôn mặt: {j.result.faceDistance.toFixed(4)}{" "}
                    (ngưỡng hỗ trợ: dưới 0.55)
                  </p>
                )}
                {j.result.reviewReason && (
                  <p>Căn cứ xét duyệt: {j.result.reviewReason}</p>
                )}
              </div>
            )}
            {user?.role === "ADMIN" && j.status === "REVIEW_REQUIRED" && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await api(`/ekyc/${j.id}/review`, {
                      method: "POST",
                      body: JSON.stringify(
                        Object.fromEntries(new FormData(e.currentTarget)),
                      ),
                    });
                    await load();
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              >
                <label className="field">
                  Quyết định
                  <select name="decision">
                    <option value="REJECTED">Từ chối</option>
                    <option value="APPROVED">
                      Chấp thuận sau đối chiếu thủ công
                    </option>
                  </select>
                </label>
                <Field
                  label="Căn cứ xét duyệt (ít nhất 10 ký tự)"
                  name="reason"
                  minLength={10}
                  required
                />
                <button>Lưu xét duyệt</button>
              </form>
            )}
          </div>
        ))}
      </Card>
    </>
  );
}
