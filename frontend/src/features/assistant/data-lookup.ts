import type { User } from "../auth/Session";
import { api } from "../../services/api";
import { normalizeQuestion, type Guidance } from "./guidance";

export type DataLookupKind =
  | "hospitals"
  | "doctors"
  | "doctor_recommend"
  | "pending_ekyc"
  | "transactions";

type Hospital = { id: string; name: string; code: string };
type ListedUser = {
  id: string;
  name: string;
  email?: string;
  role?: string;
  wallet?: string | null;
  active?: boolean;
};
type EkycItem = { id: string; status: string };
type ChainOp = { id: string; kind: string; status: string };

const opStatusLabels: Record<string, string> = {
  PREPARED: "Chờ ký",
  SIGNING_FAILED: "Ký thất bại / chưa gửi",
  CONFIRMED: "Đã xác nhận",
  CHAIN_FAILED: "Thất bại trên mạng",
};

export function parseDataLookup(
  question: string,
  role: User["role"],
): DataLookupKind | null {
  const normalized = normalizeQuestion(question);
  // Chỉ tra cứu danh sách bệnh viện/cơ sở khi hỏi về danh sách/tình trạng đã đăng ký, không chặn câu hỏi cách thêm/gắn cơ sở.
  if (
    /\b(benh vien|co so y te|cac co so|danh sach co so|co so nao|co so da dang ky|hospitals?)\b/.test(
      normalized,
    ) &&
    !/\b(them|tao|gan co so|chuyen co so|di co so|whitelist|san pham|dinh chi)\b/.test(
      normalized,
    )
  ) {
    return "hospitals";
  }

  if (
    /\b(?:de xuat|goi y|gioi thieu|nen kham|chon)\b.*\bbac si\b|\bbac si\b.*\b(?:gioi|tot|uy tin|noi tieng|nao tot|nao gioi)\b/.test(
      normalized,
    )
  ) {
    return "doctor_recommend";
  }

  if (
    /\b(danh sach bac si|cac bac si|bac si nao|co nhung bac si|bac si hien co|tim bac si|xem bac si|list doctors?|available doctors?)\b/.test(
      normalized,
    ) ||
    /^(?:bac si|doctors?)$/.test(normalized)
  ) {
    return "doctors";
  }

  if (
    role === "ADMIN" &&
    /\b(yeu cau ekyc|ekyc cho duyet|cho duyet ekyc|ai dang cho duyet|danh sach ekyc|pending ekyc)\b/.test(
      normalized,
    )
  ) {
    return "pending_ekyc";
  }

  if (
    /\b(giao dich cua toi|giao dich cua minh|giao dich dang cho|giao dich gan day|danh sach giao dich|my transactions|pending transactions)\b/.test(
      normalized,
    )
  ) {
    return "transactions";
  }

  return null;
}

export async function runDataLookup(
  kind: DataLookupKind,
  user: User,
): Promise<Guidance> {
  if (kind === "hospitals") {
    if (user.role !== "ADMIN") {
      const own = user.organizationId
        ? ` Tài khoản của bạn hiện thuộc cơ sở có mã ${user.organizationId}.`
        : "";
      return {
        text: `Danh sách toàn bộ bệnh viện / cơ sở y tế chỉ dành cho tài khoản ADMIN trong mục Quản trị.${own}`,
      };
    }
    const items = await api<Hospital[]>("/hospitals");
    if (!items.length) {
      return {
        text: "Hiện chưa có bệnh viện / cơ sở y tế nào được đăng ký trong hệ thống.",
        link: { to: "/admin", label: "Mở quản trị để thêm cơ sở" },
      };
    }
    const preview = items
      .slice(0, 15)
      .map((item, i) => `${i + 1}. ${item.name} (Mã: ${item.code})`)
      .join("\n");
    const more =
      items.length > 15 ? `\n… và ${items.length - 15} cơ sở khác.` : "";
    return {
      text: `Hiện có ${items.length} bệnh viện / cơ sở y tế đã đăng ký:\n${preview}${more}`,
      link: { to: "/admin", label: "Mở quản trị cơ sở" },
    };
  }

  if (kind === "doctors" || kind === "doctor_recommend") {
    const disclaimer =
      kind === "doctor_recommend"
        ? "Hệ thống không chấm điểm hay xếp hạng chuyên môn nên không thể đề xuất bác sĩ giỏi. "
        : "";
    if (user.role === "HOLDER") {
      const items = await api<ListedUser[]>("/users");
      if (!items.length) {
        return {
          text: `${disclaimer}Hiện chưa có tài khoản bác sĩ đang hoạt động để chia sẻ hồ sơ.`,
          link: { to: "/records", label: "Mở kho hồ sơ y tế" },
        };
      }
      const preview = items
        .slice(0, 15)
        .map(
          (item, i) =>
            `${i + 1}. ${item.name} — ${item.wallet ? "Đã liên kết ví" : "Chưa liên kết ví"}`,
        )
        .join("\n");
      return {
        text: `${disclaimer}Dưới đây là ${items.length} bác sĩ đang hoạt động trong hệ thống để bạn tự đối chiếu:\n${preview}`,
        link: { to: "/records", label: "Mở kho hồ sơ để chia sẻ" },
      };
    }
    if (user.role === "ADMIN") {
      const [profiles, allUsers] = await Promise.all([
        api<{ userId: string; data?: { specialty?: string } }[]>("/doctors"),
        api<ListedUser[]>("/users"),
      ]);
      const byId = new Map(allUsers.map((u) => [u.id, u]));
      if (!profiles.length) {
        return {
          text: `${disclaimer}Hiện chưa có tài khoản nào được gắn hồ sơ bác sĩ (DOCTOR).`,
          link: { to: "/admin", label: "Mở quản trị" },
        };
      }
      const preview = profiles
        .slice(0, 15)
        .map((profile, i) => {
          const account = byId.get(profile.userId);
          const specialty = profile.data?.specialty
            ? ` · ${profile.data.specialty}`
            : "";
          return `${i + 1}. ${account?.name || profile.userId}${specialty} (${account?.wallet ? "Có ví" : "Chưa có ví"})`;
        })
        .join("\n");
      return {
        text: `${disclaimer}Có ${profiles.length} hồ sơ bác sĩ đã đăng ký:\n${preview}`,
        link: { to: "/admin", label: "Mở quản trị" },
      };
    }
    return {
      text: `${disclaimer}Danh sách bác sĩ để chia sẻ hồ sơ hiển thị cho tài khoản HOLDER (khi chia sẻ bệnh án) và ADMIN (trong mục Quản trị).`,
    };
  }

  if (kind === "pending_ekyc") {
    const items = await api<EkycItem[]>("/ekyc");
    const review = items.filter((item) => item.status === "REVIEW_REQUIRED");
    const queued = items.filter((item) => item.status === "QUEUED");
    return {
      topic: "ekyc_review",
      text: `Hiện có ${review.length} yêu cầu eKYC đang chờ xét duyệt thủ công và ${queued.length} yêu cầu đang chờ AI xử lý (tổng ${items.length} yêu cầu gần nhất).`,
      link: { to: "/ekyc", label: "Mở xét duyệt eKYC" },
    };
  }

  const ops = await api<ChainOp[]>("/blockchain/operations");
  if (!ops.length) {
    return {
      topic: "wallet",
      text: "Tài khoản của bạn chưa có giao dịch blockchain nào.",
      link: { to: "/transactions", label: "Mở giao dịch Blockchain" },
    };
  }
  const pending = ops.filter((op) =>
    ["PREPARED", "SIGNING_FAILED"].includes(op.status),
  );
  const preview = ops
    .slice(0, 5)
    .map(
      (op, i) =>
        `${i + 1}. ${op.kind} — ${opStatusLabels[op.status] || op.status}`,
    )
    .join("\n");
  return {
    topic: "wallet",
    text: `Bạn có ${ops.length} giao dịch gần nhất (${pending.length} đang chờ ký/đối soát):\n${preview}`,
    link: { to: "/transactions", label: "Mở giao dịch Blockchain" },
  };
}
