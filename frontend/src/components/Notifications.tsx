import { useEffect, useState } from "react";

export function notify(message: string) {
  window.dispatchEvent(
    new CustomEvent("app-notification", { detail: message }),
  );
}

export function Notifications() {
  const [message, setMessage] = useState("");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const listener = (event: Event) => {
      setMessage((event as CustomEvent<string>).detail);
      clearTimeout(timer);
      timer = setTimeout(() => setMessage(""), 8000);
    };
    window.addEventListener("app-notification", listener);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("app-notification", listener);
    };
  }, []);
  if (!message) return null;
  return (
    <div
      className="notification-area"
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      {message && (
        <div className="notification">
          <span>{message}</span>
          <button
            type="button"
            className="secondary"
            aria-label="Đóng thông báo"
            onClick={() => setMessage("")}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
