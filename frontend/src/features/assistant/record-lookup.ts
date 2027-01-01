import type { User } from "../auth/Session";
import { api } from "../../services/api";
import { normalizeQuestion } from "./guidance";

export type RecordAction = "status" | "next";

export type RecordChoice = {
  id: string;
  title: string;
  date?: string;
};

type RecordInfo = {
  id: string;
  title: string;
  status: string;
  issuerId: string;
  ownerId: string;
  createdAt?: string;
};

export type RecordRequest = {
  action: RecordAction;
  id?: string;
  title?: string;
  owned?: boolean;
};

export type RecordAnswer = {
  text: string;
  link?: { to: string; label: string };
  choices?: RecordChoice[];
  action?: RecordAction;
  recordId?: string;
};

const uuid = /\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/i;
const recordTerm = /\b(ho so|medical record|record|ket qua kham|benh an)\b/;
const statusTerm =
  /\b(trang thai|tinh trang|phat hanh (?:hay )?chua|da (?:duoc )?phat hanh|dang (?:cho|o)|status|been issued|is issued|been published)\b/;
const nextTerm =
  /\b(buoc tiep theo|buoc sau|lam gi tiep|lam tiep gi|tiep theo(?: lam gi)?|next step|do next|what next)\b/;
const locationQuestion = /\b(o dau|where (?:can|do) i)\b/;

// Bỏ phần mẫu câu hỏi hỗ trợ không thuộc tiêu đề hồ sơ.
// Giữ nguyên lát cắt gốc có dấu tiếng Việt để backend tìm theo tiêu đề.
function recordTitle(question: string, normalized: string) {
  const quoted = question.match(/["“«]([^"”»]+)["”»]/);
  if (quoted) return quoted[1].trim();

  const prefix = normalized.match(
    /^(?:(?:cho (?:toi|minh) (?:biet|xem)|kiem tra|tra cuu|xem|check|show me|what is|what s|has|is|please|the|my) )*(?:(?:trang thai|tinh trang|buoc tiep theo|status of|next step for) (?:cua |the |my )?)?(?:ho so|medical record|record)(?: |$)/,
  )?.[0];
  if (!prefix) return "";

  const tokens = [...question.matchAll(/[\p{L}\p{M}\p{N}]+/gu)];
  const start = prefix.trim().split(" ").length;
  let core = normalized.slice(prefix.length).trim();
  const suffix =
    /(?:^| )(?:cua toi|cua minh|my|mine|da (?:duoc )?phat hanh(?: hay)? chua|phat hanh(?: hay)? chua|da phat hanh|chua|dang o trang thai gi|dang o buoc nao|trang thai gi|status|been issued|been published|yet|buoc tiep theo(?: la gi)?|tiep theo(?: lam gi)?|can lam gi(?: tiep)?|(?:thi )?lam gi(?: tiep)?|next step|what next)$/;
  let previous;
  do {
    previous = core;
    core = core.replace(suffix, "").trim();
  } while (core !== previous);

  if (
    !core ||
    /^(?:nay|do|tren|the|this|that|my|cua toi|cua minh|dang cho ky|cho ky|pending)$/.test(
      core,
    )
  )
    return "";
  const end = start + core.split(" ").length - 1;
  if (!tokens[start] || !tokens[end]) return "";
  return question.slice(
    tokens[start].index,
    tokens[end].index! + tokens[end][0].length,
  );
}

export function parseRecordRequest(
  question: string,
  lastRecordId?: string,
): RecordRequest | null {
  const normalized = normalizeQuestion(question);
  const id = question.match(uuid)?.[0];
  const hasRecord =
    recordTerm.test(normalized) || /["“«][^"”»]+["”»]/.test(question);
  const isStatus = statusTerm.test(normalized);
  const isNext =
    nextTerm.test(normalized) || /\bcho ky(?: thi)? lam gi\b/.test(normalized);
  // Câu hỏi về vị trí chức năng đi theo luồng hướng dẫn sử dụng thông thường.
  if (
    !id &&
    (locationQuestion.test(normalized) ||
      /\b(ekyc|dinh danh)\b/.test(normalized))
  )
    return null;
  const idOnly = id && question.trim().toLowerCase() === id.toLowerCase();
  const listOwnRecords =
    !id &&
    /\b(ho so|benh an|ket qua kham)\b/.test(normalized) &&
    /\b(cua toi|cua minh|co may|bao nhieu|danh sach)\b/.test(normalized) &&
    !/\b(tai|chia se|tao|ky|phat hanh|dinh chi|thu hoi|xoa|huy|don thuoc|bac si|chi tiet hon)\b/.test(
      normalized,
    );
  if (
    !idOnly &&
    !listOwnRecords &&
    !((isStatus || isNext) && (hasRecord || id || lastRecordId))
  )
    return null;
  const title = id || listOwnRecords ? "" : recordTitle(question, normalized);
  const owned = /\b(cua toi|cua minh|my (?:medical )?record)\b/.test(
    normalized,
  );
  return {
    action: isNext ? "next" : "status",
    id: id || (!title && !owned && !listOwnRecords ? lastRecordId : undefined),
    title: title || undefined,
    owned,
  };
}

const labels: Record<string, string> = {
  PENDING_SYNC: "Chờ ký / đồng bộ",
  ISSUED: "Đã phát hành",
  UPLOADING: "Đang tải lên",
  UPLOAD_FAILED: "Tải lên thất bại",
  INVALIDATED: "Đã đình chỉ",
};

function nextStep(record: RecordInfo, user: User) {
  const owner = user.role === "HOLDER" && record.ownerId === user.id;
  const issuer = user.role === "ISSUER" && record.issuerId === user.id;
  switch (record.status) {
    case "PENDING_SYNC":
      return issuer
        ? "Mở hồ sơ và bấm Ký phát hành với MetaMask. Nếu đã ký, mở Giao dịch để xem giao dịch đã đồng bộ chưa."
        : "Cơ sở đã tạo hồ sơ cần ký phát hành hoặc hoàn tất đồng bộ giao dịch. Bạn có thể mở chi tiết để theo dõi.";
    case "ISSUED":
      if (owner)
        return "Mở hồ sơ để tải tài liệu đã giải mã hoặc chia sẻ quyền xem khi chuyển tuyến.";
      if (user.role === "MANAGER")
        return "Mở hồ sơ để xem thông tin phát hành trong phạm vi được cấp.";
      return "Mở hồ sơ để xem giao dịch đã phát hành và tải tài liệu nếu tài khoản có quyền đọc tệp.";
    case "UPLOADING":
      return "Chờ tải tệp hoàn tất rồi mở lại hồ sơ để kiểm tra trạng thái.";
    case "UPLOAD_FAILED":
      return issuer
        ? "Kiểm tra thông báo lỗi lưu tệp và tình trạng IPFS trước khi gửi lại từ biểu mẫu."
        : "Liên hệ cơ sở đã tạo hồ sơ để kiểm tra việc lưu tệp.";
    case "INVALIDATED":
      return "Liên hệ cơ sở phát hành nếu cần kiểm tra thông tin thay thế.";
    default:
      return "Mở chi tiết hồ sơ để kiểm tra thông tin mới nhất.";
  }
}

function recordAnswer(
  record: RecordInfo,
  request: RecordRequest,
  user: User,
): RecordAnswer {
  const status = labels[record.status] || record.status;
  const text = `“${record.title}” đang ở trạng thái ${status}.`;
  return {
    text:
      request.action === "next" ? `${text}\n${nextStep(record, user)}` : text,
    recordId: record.id,
    link: { to: `/records/${record.id}`, label: "Mở hồ sơ" },
  };
}

function notFound(): RecordAnswer {
  return {
    text: "Không tìm thấy hồ sơ phù hợp trong phạm vi bạn được xem. Hãy nhập mã hồ sơ hoặc đặt tên hồ sơ trong dấu ngoặc kép.",
    link: { to: "/records", label: "Mở kho hồ sơ y tế" },
  };
}

export async function lookUpRecord(
  request: RecordRequest,
  user: User,
): Promise<RecordAnswer> {
  const belongsToUser = (record: RecordInfo) =>
    !request.owned ||
    (user.role === "ISSUER"
      ? record.issuerId === user.id
      : record.ownerId === user.id);
  if (request.id) {
    try {
      const record = await api<RecordInfo>(
        `/records/${encodeURIComponent(request.id)}`,
      );
      return belongsToUser(record)
        ? recordAnswer(record, request, user)
        : notFound();
    } catch (error) {
      if ([403, 404].includes((error as { status?: number }).status ?? 0))
        return notFound();
      throw error;
    }
  }

  const title = request.title?.slice(0, 200);
  const normalizedTitle = title && normalizeQuestion(title);
  const q = title ? `?${new URLSearchParams({ q: title })}` : "";
  let records = (await api<RecordInfo[]>(`/records${q}`)).filter(belongsToUser);
  // Cho phép câu hỏi ngắn không dấu khớp tiêu đề trong danh sách hồ sơ gần đây thuộc phạm vi.
  if (!records.length && normalizedTitle) {
    records = (await api<RecordInfo[]>("/records")).filter(
      (record) =>
        belongsToUser(record) &&
        normalizeQuestion(record.title).includes(normalizedTitle),
    );
  }
  if (!records.length) return notFound();
  const exact = normalizedTitle
    ? records.filter(
        (record) => normalizeQuestion(record.title) === normalizedTitle,
      )
    : [];
  const matches = exact.length ? exact : records;
  if (matches.length === 1) return recordAnswer(matches[0], request, user);
  return {
    text: title
      ? `Có ${matches.length} hồ sơ phù hợp. Chọn hồ sơ bạn muốn xem.`
      : "Chọn một hồ sơ gần đây để xem trạng thái hoặc nhập tên hồ sơ cần tìm.",
    choices: matches.slice(0, 5).map((record) => ({
      id: record.id,
      title: record.title,
      date: record.createdAt
        ? new Date(record.createdAt).toLocaleDateString("vi-VN")
        : undefined,
    })),
    action: request.action,
  };
}
