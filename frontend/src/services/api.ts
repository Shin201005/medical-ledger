import { friendlyError, messages } from "./messages";
import { notify } from "../components/Notifications";
const base = import.meta.env.VITE_API_URL || "";
let csrf = "";
let refreshInFlight: Promise<boolean> | null = null;
async function refreshOnce() {
  if (!refreshInFlight)
    refreshInFlight = (async () => {
      const response = await fetch(base + "/api/v1/auth/refresh", {
        method: "POST",
        headers: { "X-CSRF-Token": csrf },
        credentials: "include",
      });
      if (!response.ok) return false;
      csrf = (await response.json()).data.csrfToken;
      return true;
    })().finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}
export function setCsrf(value: string) {
  csrf = value;
}

async function failure(response: Response): Promise<never> {
  const payload = await response.json().catch(() => ({}));
  const code =
    payload.error?.code ||
    (response.status === 429
      ? "RATE_LIMIT"
      : response.status === 401
        ? "AUTH_REQUIRED"
        : "SERVICE_UNAVAILABLE");
  const labels: Record<string, string> = {
    id: "ID tài khoản",
    email: "Email",
    password: "Mật khẩu",
    wallet: "Ví blockchain",
    profile: "Hồ sơ nghiệp vụ",
    organizationId: "Cơ sở",
    birthDate: "Ngày sinh",
    name: "Tên",
    code: "Mã sản phẩm",
    quantity: "Số lượng",
    unit: "Đơn vị",
    price: "Đơn giá",
    description: "Mô tả",
    ownerId: "Chủ sở hữu",
    insuranceId: "BHYT/CCCD",
    icd10: "Mã ICD-10",
    confirmPassword: "Xác nhận mật khẩu",
    newPassword: "Mật khẩu mới",
  };
  const detail =
    code === "VALIDATION_ERROR" && Array.isArray(payload.error?.fields)
      ? payload.error.fields
          .slice(0, 5)
          .map(
            (field: { field: string; message: string }) =>
              `${labels[field.field] || "Dữ liệu"}: ${friendlyError(field.message)}`,
          )
          .join(" ")
      : "";
  const message =
    detail || messages[code] || friendlyError(payload.error?.message || code);
  throw Object.assign(new Error(message), {
    code,
    status: response.status,
    data: payload.data,
    fields: payload.error?.fields,
    requestId: payload.requestId,
  });
}
// Chỉ thử làm mới phiên tối đa một lần cho mỗi request, kể cả tải tệp và upload multipart.
export async function authenticatedFetch(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<Response> {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData))
    headers.set("Content-Type", "application/json");
  if (!["GET", "HEAD"].includes(options.method || "GET"))
    headers.set("X-CSRF-Token", csrf);
  let response: Response;
  try {
    response = await fetch(base + "/api/v1" + path, {
      ...options,
      headers,
      credentials: "include",
    });
  } catch {
    throw Object.assign(new Error(messages.NETWORK_ERROR), {
      code: "NETWORK_ERROR",
    });
  }
  if (
    response.status === 401 &&
    !["/auth/login", "/auth/refresh", "/auth/csrf"].includes(path) &&
    !path.startsWith("/verify/")
  ) {
    if (retry) {
      let refreshed: boolean;
      try {
        refreshed = await refreshOnce();
      } catch {
        throw Object.assign(new Error(messages.NETWORK_ERROR), {
          code: "NETWORK_ERROR",
        });
      }
      if (refreshed) return authenticatedFetch(path, options, false);
    }
    window.dispatchEvent(new Event("session-expired"));
  }
  if (!response.ok) return failure(response);
  return response;
}
export async function api<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await authenticatedFetch(path, options);
  const payload = await response.json().catch(() => {
    throw new Error(messages.INVALID_RESPONSE);
  });
  const method = options.method || "GET";
  if (method === "POST" || method === "PATCH") {
    let success = "";
    if (path === "/auth/profile")
      success = "Đã lưu thông tin. Vui lòng đăng nhập lại.";
    else if (path === "/users") success = "Đã tạo tài khoản thành công.";
    else if (/^\/users\//.test(path))
      success = "Đã cập nhật tài khoản thành công.";
    else if (path === "/hospitals") success = "Đã thêm cơ sở y tế thành công.";
    else if (["/doctors", "/patients"].includes(path))
      success = "Đã lưu hồ sơ nghiệp vụ.";
    else if (path === "/auth/change-password")
      success =
        "Đổi mật khẩu thành công. Vui lòng đăng nhập lại bằng mật khẩu mới.";
    else if (path === "/records")
      success = "Đã mã hóa và lưu hồ sơ. Hồ sơ đang chờ ký phát hành.";
    else if (/^\/records\/.+\/(prescription|lab)$/.test(path))
      success = "Đã lưu dữ liệu lâm sàng.";
    else if (/\/review$/.test(path))
      success = "Đã lưu quyết định xét duyệt eKYC.";
    else if (/\/confirm$/.test(path))
      success = "Đã xác nhận và đồng bộ giao dịch blockchain.";
    if (success) notify(success);
  }
  return payload.data;
}
export async function bootCsrf() {
  const result = await api<{ csrfToken: string }>("/auth/csrf");
  csrf = result.csrfToken;
}
export async function downloadResponse(response: Response, filename: string) {
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function downloadFile(id: string) {
  await downloadResponse(
    await authenticatedFetch("/records/" + id + "/file"),
    "ho-so-y-te",
  );
}
