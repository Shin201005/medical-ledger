import React, { useState } from "react";
import { friendlyError } from "../services/messages";
export function Card({
  title,
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="card">
      {title && <h2>{title}</h2>}
      {children}
    </section>
  );
}
export function Field({
  label,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input {...props} />
    </label>
  );
}
export function ErrorBox({ error }: { error: string }) {
  return error ? (
    <p role="alert" className="error">
      {friendlyError(error)}
    </p>
  ) : null;
}
export function Action({
  children,
  onClick,
}: {
  children: React.ReactNode;
  onClick: () => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <>
      <button
        disabled={busy}
        onClick={async () => {
          setError("");
          setBusy(true);
          try {
            await onClick();
          } catch (e) {
            setError(friendlyError(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Đang xử lý…" : children}
      </button>
      <ErrorBox error={error} />
    </>
  );
}
export function Status({ value }: { value: string }) {
  const labels: Record<string, string> = {
    ISSUED: "Đã phát hành",
    APPROVED: "Đã xác minh",
    UP: "Hoạt động",
    DOWN: "Chưa sẵn sàng",
    CONFIRMED: "Đã xác nhận",
    PENDING_SYNC: "Chờ ký / đồng bộ",
    UPLOADING: "Đang tải lên",
    UPLOAD_FAILED: "Tải lên thất bại",
    INVALIDATED: "Đã đình chỉ",
    QUEUED: "Đang chờ xử lý",
    REVIEW_REQUIRED: "Chờ xét duyệt",
    REJECTED: "Không đạt",
    SERVICE_ERROR: "Lỗi dịch vụ",
    UNVERIFIED: "Chưa xác minh",
    PREPARED: "Chờ ký",
    SIGNING_FAILED: "Chưa ký thành công",
    CHAIN_FAILED: "Giao dịch bị từ chối",
  };
  return (
    <span
      className={
        "badge " +
        (["ISSUED", "APPROVED", "UP", "CONFIRMED"].includes(value)
          ? "success"
          : "")
      }
    >
      {labels[value] || value}
    </span>
  );
}
