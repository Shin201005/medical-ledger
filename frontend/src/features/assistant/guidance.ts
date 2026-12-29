import type { User } from "../auth/Session";

type GuideRole = "ADMIN" | "ISSUER" | "HOLDER" | "MANAGER";
type Link = { to: string; label: string };
type Guidance = { text: string; link?: Link; topic?: "sharing" };
type Topic = {
  id?: Guidance["topic"];
  keywords: string[];
  forRole: Partial<Record<GuideRole, Guidance>>;
  fallback?: Guidance;
};

const topics: Topic[] = [
  {
    keywords: [
      "duyet ekyc",
      "duyet thu cong",
      "cho duyet",
      "xet duyet",
      "duyet ho so dinh danh",
      "review ekyc",
      "approve ekyc",
      "manual review",
    ],
    forRole: {
      ADMIN: {
        text: "Mở Định danh eKYC → Yêu cầu định danh. Chọn yêu cầu Chờ xét duyệt, kiểm tra thông tin đối chiếu, chọn quyết định, nhập căn cứ tối thiểu 10 ký tự và bấm Lưu xét duyệt.",
        link: { to: "/ekyc", label: "Mở yêu cầu eKYC" },
      },
      HOLDER: {
        text: "Mở Định danh eKYC và chọn Làm mới trạng thái. Nếu hồ sơ đang chờ duyệt, ADMIN sẽ ghi nhận quyết định sau khi đối chiếu.",
        link: { to: "/ekyc", label: "Xem trạng thái eKYC" },
      },
    },
    fallback: {
      text: "ADMIN xét duyệt các yêu cầu đang ở trạng thái Chờ xét duyệt trong mục Định danh eKYC.",
    },
  },
  {
    keywords: [
      "tao pdf",
      "tao ho so",
      "tao ket qua kham",
      "phieu kham",
      "dinh kem",
      "chen anh",
      "create a medical record",
      "create medical record",
      "create pdf",
      "add a photo to the pdf",
    ],
    forRole: {
      ISSUER: {
        text: "Mở Kho hồ sơ y tế → Tạo hồ sơ mới. Chọn bệnh nhân, nhập tên hồ sơ và mã ICD-10. Chọn Tạo PDF kết quả khám từ biểu mẫu, điền ngày khám và kết quả. Có thể chèn một ảnh PNG/JPEG tối đa 5 MB vào trang cuối. Bấm Tạo PDF, mã hóa và lưu hồ sơ.",
        link: { to: "/records", label: "Mở kho hồ sơ y tế" },
      },
    },
    fallback: {
      text: "Tài khoản ISSUER của cơ sở y tế tạo kết quả khám trong Kho hồ sơ y tế. Bạn có thể xem hồ sơ mà mình có quyền truy cập.",
      link: { to: "/records", label: "Mở kho hồ sơ y tế" },
    },
  },
  {
    keywords: [
      "tai pdf",
      "tai ket qua",
      "tai ho so",
      "tai tai lieu",
      "tai xuong",
      "giai ma",
      "tai ve",
      "download my medical record",
      "download a medical record",
      "download medical record",
      "download pdf",
      "download results",
    ],
    forRole: {
      MANAGER: {
        text: "MANAGER có thể xem thông tin hồ sơ trong phạm vi của mình. Để tải tệp, cần dùng tài khoản có quyền đọc tệp, chẳng hạn tài khoản HOLDER sở hữu hồ sơ.",
        link: { to: "/records", label: "Mở kho hồ sơ y tế" },
      },
    },
    fallback: {
      text: "Mở Kho hồ sơ y tế và chọn hồ sơ bạn có quyền đọc tệp. Bấm Tải tài liệu đã giải mã để tải đúng file đã đính kèm khi tạo hồ sơ.",
      link: { to: "/records", label: "Mở kho hồ sơ y tế" },
    },
  },
  {
    keywords: [
      "ky phat hanh",
      "phat hanh",
      "cho ky",
      "phat hanh ho so",
      "issue a medical record",
      "issue a record",
      "sign a transaction",
    ],
    forRole: {
      ISSUER: {
        text: "Mở hồ sơ ở trạng thái Chờ ký / đồng bộ và bấm Ký phát hành với MetaMask. Dùng đúng ví ISSUER đã được cấp whitelist và phạm vi cơ sở, rồi xác nhận giao dịch.",
        link: { to: "/records", label: "Mở kho hồ sơ y tế" },
      },
    },
    fallback: {
      text: "ISSUER tạo hồ sơ là người ký phát hành. Có thể xem trạng thái phát hành trên trang chi tiết hồ sơ.",
      link: { to: "/records", label: "Xem hồ sơ" },
    },
  },
  {
    keywords: ["whitelist", "pham vi vi", "set wallet scope"],
    forRole: {
      ADMIN: {
        text: "Vào Quản trị, tìm tài khoản ISSUER, kiểm tra ví đã liên kết và cơ sở đã gán. Bấm Cấp whitelist rồi xác nhận bằng MetaMask. Ví phát hành cần có phạm vi cơ sở trên contract.",
        link: { to: "/admin", label: "Mở quản trị" },
      },
    },
    fallback: {
      text: "ADMIN cấp whitelist và kiểm tra phạm vi cơ sở cho ví ISSUER. ISSUER cần liên kết đúng ví để ký phát hành.",
    },
  },
  {
    id: "sharing",
    keywords: [
      "chia se",
      "chuyen tuyen",
      "thu hoi quyen",
      "share a medical record",
      "share my medical record",
      "share medical record",
      "share a record",
      "revoke access",
      "revoke permission",
    ],
    forRole: {
      HOLDER: {
        text: "Mở hồ sơ đã phát hành do bạn sở hữu. Vào Chia sẻ khi chuyển tuyến, chọn người nhận và thời hạn rồi xác nhận giao dịch. Có thể thu hồi quyền trong cùng mục.",
        link: { to: "/records", label: "Mở kho hồ sơ y tế" },
      },
    },
    fallback: {
      text: "Chủ sở hữu HOLDER cấp hoặc thu hồi quyền từ mục Chia sẻ khi chuyển tuyến trong hồ sơ đã phát hành.",
    },
  },
  {
    keywords: [
      "ekyc",
      "dinh danh",
      "chup selfie",
      "webcam",
      "the bao hiem",
      "verify my identity",
      "take a selfie",
    ],
    forRole: {
      HOLDER: {
        text: "Mở Định danh eKYC, bật webcam, chụp selfie rồi chọn ảnh BHYT hoặc CCCD. Bấm Gửi yêu cầu định danh. Theo dõi kết quả ở Yêu cầu định danh.",
        link: { to: "/ekyc", label: "Mở định danh eKYC" },
      },
      ADMIN: {
        text: "Mở Định danh eKYC để xem yêu cầu. Chỉ các yêu cầu Chờ xét duyệt mới có form ghi quyết định.",
        link: { to: "/ekyc", label: "Mở yêu cầu eKYC" },
      },
    },
    fallback: {
      text: "HOLDER gửi ảnh thẻ và selfie trong mục Định danh eKYC. ADMIN xử lý các yêu cầu đang chờ xét duyệt.",
    },
  },
  {
    keywords: [
      "xu ly anh",
      "24 buoc",
      "doi chieu mat",
      "nhan dien mat",
      "thuc hanh khuon mat",
      "image processing",
      "face comparison",
    ],
    forRole: {},
    fallback: {
      text: "Vào Thực hành khuôn mặt, chọn ảnh đầu vào và thêm ảnh đối chiếu nếu cần. Bấm Xử lý và xem từng bước. Đối chiếu cần hai ảnh, mỗi ảnh có đúng một khuôn mặt.",
      link: { to: "/image-lab", label: "Mở thực hành khuôn mặt" },
    },
  },
  {
    keywords: [
      "lien ket vi",
      "metamask",
      "mang sepolia",
      "doi vi",
      "link my wallet",
      "connect wallet",
    ],
    forRole: {},
    fallback: {
      text: "Mở Liên kết ví / mạng, chọn đúng tài khoản và mạng trong MetaMask rồi làm theo yêu cầu xác nhận của web.",
      link: { to: "/account/wallet", label: "Mở liên kết ví" },
    },
  },
  {
    keywords: [
      "xem ho so",
      "kho ho so",
      "view my records",
      "open medical records",
    ],
    forRole: {},
    fallback: {
      text: "Mở Kho hồ sơ y tế và bấm vào tên hồ sơ. Bạn sẽ thấy trạng thái, ICD-10 nếu có và thông tin phát hành của các hồ sơ thuộc quyền xem của mình.",
      link: { to: "/records", label: "Mở kho hồ sơ y tế" },
    },
  },
  {
    keywords: [
      "san pham",
      "danh muc",
      "quan ly thuoc",
      "tim thuoc",
      "tim vat tu",
      "product catalog",
      "find a product",
    ],
    forRole: {
      ADMIN: {
        text: "Dùng chế độ Tìm sản phẩm để tra tên hoặc mã trong danh mục. Mở Sản phẩm y tế nếu cần lọc hoặc quản lý thêm.",
        link: { to: "/products", label: "Mở danh mục" },
      },
      ISSUER: {
        text: "Dùng chế độ Tìm sản phẩm để tra tên hoặc mã trong danh mục của cơ sở bạn.",
        link: { to: "/products", label: "Mở danh mục" },
      },
    },
    fallback: {
      text: "Trang Sản phẩm y tế hiện dành cho ADMIN và ISSUER. Bạn vẫn có thể hỏi hướng dẫn thao tác phù hợp với tài khoản của mình.",
    },
  },
];

export function normalizeQuestion(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function getGuidance(
  question: string,
  role: User["role"],
  previousTopic?: Guidance["topic"],
): Guidance {
  const normalized = normalizeQuestion(question);
  if (
    /\b(thu hoi(?: quyen)?|revoke(?: access| permission)?|remove access)\b/.test(
      normalized,
    ) &&
    (previousTopic === "sharing" ||
      /\b(quyen|chia se|access|permission)\b/.test(normalized))
  ) {
    return role === "HOLDER"
      ? {
          topic: "sharing",
          text: "Mở hồ sơ đã chia sẻ và tìm người nhận trong mục Chia sẻ khi chuyển tuyến. Chọn nút thu hồi quyền, sau đó ký giao dịch với đúng ví bệnh nhân.",
          link: { to: "/records", label: "Mở kho hồ sơ y tế" },
        }
      : {
          topic: "sharing",
          text: "Quyền chia sẻ được thu hồi bởi tài khoản HOLDER sở hữu hồ sơ. Chủ hồ sơ cần mở mục Chia sẻ khi chuyển tuyến và ký giao dịch thu hồi.",
        };
  }
  const input = ` ${normalized} `;
  let best: Topic | undefined;
  let bestScore = 0;
  for (const topic of topics) {
    for (const keyword of topic.keywords) {
      const score = keyword.split(" ").length;
      if (score > bestScore && input.includes(` ${keyword} `)) {
        best = topic;
        bestScore = score;
      }
    }
  }
  const answer = best?.forRole[role as GuideRole] ?? best?.fallback;
  return answer
    ? { ...answer, topic: best?.id }
    : {
        text: "Bạn hãy thử nêu tên thao tác, ví dụ «tải kết quả khám», «duyệt eKYC», «chia sẻ hồ sơ» hoặc «liên kết ví».",
      };
}
