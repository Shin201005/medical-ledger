import type { User } from "../auth/Session";

type GuideRole = "ADMIN" | "ISSUER" | "HOLDER" | "MANAGER";
type Link = { to: string; label: string };
export type TopicId =
  | "greeting"
  | "roles_help"
  | "admin_accounts"
  | "ekyc_review"
  | "create_record"
  | "download_record"
  | "issue_record"
  | "whitelist"
  | "invalidate"
  | "sharing"
  | "ekyc"
  | "audit"
  | "account"
  | "verify"
  | "lab"
  | "image_lab"
  | "authz_lab"
  | "wallet"
  | "security_chain"
  | "view_records"
  | "products";

export type Guidance = { text: string; link?: Link; topic?: TopicId };
type Topic = {
  id: TopicId;
  keywords: string[];
  forRole: Partial<Record<GuideRole, Omit<Guidance, "topic">>>;
  fallback?: Omit<Guidance, "topic">;
  detail?: Omit<Guidance, "topic">;
  detailForRole?: Partial<Record<GuideRole, Omit<Guidance, "topic">>>;
};

const ekycLabels: Record<string, string> = {
  UNVERIFIED: "Chưa xác minh",
  QUEUED: "Đang chờ xử lý",
  REVIEW_REQUIRED: "Chờ quản trị viên xét duyệt",
  APPROVED: "Đã được duyệt",
  REJECTED: "Bị từ chối",
};

const roleDescriptions: Record<GuideRole, string> = {
  ADMIN:
    "Quản trị viên (ADMIN): quản lý tài khoản & cơ sở y tế, xét duyệt eKYC, cấp/gỡ whitelist và gắn cơ sở on-chain, kiểm tra toàn vẹn nhật ký audit/checkpoint và quản lý sản phẩm toàn hệ thống. Không trực tiếp đọc tệp bệnh án.",
  ISSUER:
    "Cơ sở phát hành (ISSUER): tạo và ký phát hành hồ sơ y tế/chứng chỉ thuộc cơ sở mình, quản lý sản phẩm y tế của cơ sở, làm sạch CSV và tăng cường ảnh X-quang.",
  HOLDER:
    "Người dùng (HOLDER — bệnh nhân / bác sĩ): thực hiện eKYC, liên kết ví, xem/tải hồ sơ của mình, chia sẻ hoặc thu hồi quyền cho bác sĩ (tối đa 30 ngày). Nếu có hồ sơ DOCTOR, nhận chứng chỉ hành nghề và xem hồ sơ được chia sẻ.",
  MANAGER:
    "Thanh tra (MANAGER): xem metadata hồ sơ và nhật ký nghiệp vụ thuộc cơ sở mình, đình chỉ hồ sơ đã phát hành khi có whitelist + scope cơ sở. Không tải nội dung bệnh án.",
};

const followUpPattern =
  /\b(chi tiet(?: hon)?|cu the(?: hon)?|noi ro(?: hon)?|ro hon|tung buoc|cac buoc|huong dan them|xem them|them thong tin|giai thich them|more details?|explain more|step by step|details?)\b/;

const topics: Topic[] = [
  {
    id: "greeting",
    keywords: [
      "xin chao",
      "chao ban",
      "chao tro ly",
      "chao",
      "hello",
      "hi",
      "alo",
      "ban lam duoc gi",
      "tro ly lam duoc gi",
      "co nhung chuc nang gi",
      "giup toi",
      "giup minh",
      "help",
      "huong dan",
    ],
    forRole: {
      ADMIN: {
        text: "Xin chào! Mình có thể hỗ trợ bạn:\n• Tra cứu danh sách bệnh viện, hồ sơ bác sĩ, yêu cầu eKYC chờ duyệt, giao dịch blockchain.\n• Tìm sản phẩm theo tên/mã/tồn kho ở tab Tìm sản phẩm.\n• Hướng dẫn duyệt eKYC, cấp whitelist & gắn cơ sở, kiểm tra nhật ký/checkpoint và demo phân quyền.",
      },
      ISSUER: {
        text: "Xin chào! Mình có thể hỗ trợ bạn:\n• Tra cứu trạng thái và bước tiếp theo của hồ sơ y tế, giao dịch blockchain.\n• Tìm sản phẩm y tế trong cơ sở bạn ở tab Tìm sản phẩm.\n• Hướng dẫn tạo PDF kết quả khám, ký phát hành Sepolia, làm sạch CSV và tăng cường X-quang.",
      },
      HOLDER: {
        text: "Xin chào! Mình có thể hỗ trợ bạn:\n• Tra cứu trạng thái eKYC, trạng thái ví, danh sách bác sĩ và trạng thái hồ sơ của bạn.\n• Hướng dẫn gửi eKYC (không bắt buộc selfie), tải PDF giải mã, chia sẻ/thu hồi quyền cho bác sĩ và xác minh công khai.",
      },
      MANAGER: {
        text: "Xin chào! Mình có thể hỗ trợ bạn:\n• Tra cứu trạng thái hồ sơ thuộc cơ sở bạn và giao dịch blockchain.\n• Hướng dẫn xem nhật ký nghiệp vụ, đình chỉ hồ sơ on-chain và quy trình chuyển cơ sở.",
      },
    },
    fallback: {
      text: "Xin chào! Bạn có thể hỏi hướng dẫn thao tác (eKYC, hồ sơ, whitelist, nhật ký, demo phân quyền) hoặc tra cứu dữ liệu theo quyền tài khoản.",
    },
  },
  {
    id: "roles_help",
    keywords: [
      "bac si co tao duoc ho so",
      "bac si lam duoc gi",
      "admin co xem duoc benh an",
      "admin lam duoc gi",
      "manager lam duoc gi",
      "thanh tra lam duoc gi",
      "issuer lam duoc gi",
      "holder lam duoc gi",
      "vai tro",
      "phan quyen cac vai tro",
    ],
    forRole: {},
    fallback: {
      text: "Tóm tắt quyền các vai trò trong hệ thống:\n• ADMIN: quản trị tài khoản/cơ sở, duyệt eKYC, cấp whitelist/scope, kiểm tra audit và quản lý sản phẩm — không tự đọc tệp bệnh án.\n• ISSUER: tạo & phát hành hồ sơ y tế thuộc cơ sở, quản lý sản phẩm cơ sở, CSV/X-quang.\n• HOLDER (bệnh nhân/bác sĩ): eKYC, xem/tải hồ sơ của mình, chia sẻ/thu hồi quyền bác sĩ. Hồ sơ DOCTOR không tự biến HOLDER thành ISSUER nên bác sĩ chuẩn không tạo hồ sơ.\n• MANAGER (thanh tra): xem metadata & audit cùng cơ sở, đình chỉ hồ sơ đã phát hành — không tải tệp bệnh án.",
    },
    detail: {
      text: `${roleDescriptions.ADMIN}\n\n${roleDescriptions.ISSUER}\n\n${roleDescriptions.HOLDER}\n\n${roleDescriptions.MANAGER}`,
    },
  },
  {
    id: "admin_accounts",
    keywords: [
      "tao tai khoan",
      "cap tai khoan",
      "them tai khoan",
      "khoa tai khoan",
      "mo tai khoan",
      "them benh vien",
      "tao benh vien",
      "them co so",
      "tao co so",
      "quan ly tai khoan",
      "ho so bac si",
    ],
    forRole: {
      ADMIN: {
        text: "Mở Quản trị (/admin) để tạo cơ sở y tế mới, cấp tài khoản (ADMIN/ISSUER/HOLDER/MANAGER), xem/sửa thông tin, cấp lại mật khẩu cho tài khoản không phải ADMIN, khóa/mở tài khoản hoặc gắn hồ sơ bác sĩ (DOCTOR) cho tài khoản HOLDER/ISSUER.",
        link: { to: "/admin", label: "Mở quản trị" },
      },
    },
    fallback: {
      text: "Việc tạo cơ sở y tế, cấp/sửa/khóa tài khoản, cấp lại mật khẩu (cho tài khoản không phải ADMIN) và gắn hồ sơ bác sĩ chỉ do tài khoản ADMIN thực hiện trong mục Quản trị.",
    },
    detail: {
      text: "Lưu ý khi ADMIN quản lý tài khoản tại /admin:\n1. Tài khoản ISSUER/MANAGER bắt buộc phải gán cơ sở (organizationId).\n2. Nếu sửa họ tên hoặc BHYT/ngày sinh, hệ thống tự reset eKYC về UNVERIFIED và đăng xuất phiên cũ (bị chặn nếu đang có yêu cầu eKYC chờ duyệt).\n3. Trong mục Sửa thông tin, ADMIN có thể cấp lại mật khẩu cho tài khoản HOLDER/ISSUER/MANAGER (cần xác nhận mật khẩu hiện tại của ADMIN, tự đăng xuất phiên cũ và ghi nhật ký).\n4. Nếu tài khoản ISSUER/MANAGER đang có whitelist trên blockchain, phải bấm Gỡ whitelist trước khi khóa tài khoản, đổi vai trò hoặc đổi cơ sở.",
      link: { to: "/admin", label: "Mở quản trị" },
    },
  },
  {
    id: "ekyc_review",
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
        text: "Mở Định danh eKYC → Yêu cầu định danh. Chọn yêu cầu Chờ xét duyệt, kiểm tra kết quả đối chiếu (mã thẻ, họ tên, ngày sinh và khuôn mặt nếu có), chọn quyết định, nhập căn cứ tối thiểu 10 ký tự và bấm Lưu xét duyệt.",
        link: { to: "/ekyc", label: "Mở yêu cầu eKYC" },
      },
      HOLDER: {
        text: "Mở Định danh eKYC và chọn Làm mới trạng thái. Nếu hồ sơ đang chờ duyệt, ADMIN sẽ đối chiếu và ghi nhận quyết định thủ công.",
        link: { to: "/ekyc", label: "Xem trạng thái eKYC" },
      },
    },
    fallback: {
      text: "ADMIN xét duyệt các yêu cầu đang ở trạng thái Chờ xét duyệt trong mục Định danh eKYC.",
    },
    detail: {
      text: "Quy trình xét duyệt eKYC:\n1. HOLDER gửi ảnh thẻ BHYT/CCCD (selfie tùy chọn) tại /ekyc.\n2. Worker chạy OCR đối chiếu mã thẻ, họ tên, ngày sinh (và khoảng cách mặt < 0.55 nếu có selfie). Nếu khớp mã thẻ → chuyển sang Chờ xét duyệt.\n3. ADMIN mở /ekyc, xem các mục Khớp/Không khớp, chọn Chấp thuận hoặc Từ chối, nhập căn cứ tối thiểu 10 ký tự rồi Lưu xét duyệt.\n4. Nếu đổi họ tên/BHYT/ngày sinh sau này, eKYC sẽ tự reset về Chưa xác minh.",
      link: { to: "/ekyc", label: "Mở định danh eKYC" },
    },
  },
  {
    id: "create_record",
    keywords: [
      "tao pdf",
      "tao ho so",
      "tao ket qua kham",
      "phieu kham",
      "dinh kem",
      "chen anh",
      "them don thuoc",
      "create a medical record",
      "create medical record",
      "create pdf",
      "add a photo to the pdf",
    ],
    forRole: {
      ISSUER: {
        text: "Mở Kho hồ sơ y tế → Tạo hồ sơ mới. Chọn bệnh nhân đã duyệt eKYC và có ví, nhập tên hồ sơ và mã ICD-10. Có thể dùng Tạo PDF kết quả khám từ biểu mẫu (hỗ trợ chèn 1 ảnh PNG/JPEG tối đa 5 MB) hoặc tải file sẵn, rồi bấm mã hóa và lưu hồ sơ.",
        link: { to: "/records", label: "Mở kho hồ sơ y tế" },
      },
      ADMIN: {
        text: "Chỉ tài khoản ISSUER thuộc cơ sở y tế mới tạo hồ sơ y tế. ADMIN không tạo hoặc đọc trực tiếp nội dung bệnh án.",
      },
    },
    fallback: {
      text: "Chỉ tài khoản ISSUER của cơ sở y tế mới tạo được kết quả khám trong Kho hồ sơ y tế. Bạn chỉ có thể xem các hồ sơ thuộc quyền truy cập của mình.",
      link: { to: "/records", label: "Mở kho hồ sơ y tế" },
    },
    detailForRole: {
      ADMIN: {
        text: "Luồng tạo & phát hành bệnh án thuộc vai trò ISSUER:\n1. Bệnh nhân (HOLDER) cần có eKYC đã duyệt và đã liên kết ví.\n2. ISSUER tạo PDF/tải file tại /records → backend mã hóa AES-256-GCM và tải lên IPFS/Pinata (trạng thái Chờ ký / đồng bộ).\n3. ISSUER ký MetaMask phát hành lên Sepolia để neo commitment keccak256(BHYT + ICD-10 + CID).",
      },
    },
    detail: {
      text: "Các bước tạo hồ sơ y tế đầy đủ:\n1. Đảm bảo bệnh nhân (HOLDER) đã được duyệt eKYC và đã liên kết ví.\n2. Vào /records → chọn bệnh nhân, loại hồ sơ (Bệnh án cần mã ICD-10; Chứng chỉ hành nghề cần hồ sơ DOCTOR).\n3. Chọn tải file PDF/PNG/JPEG hoặc dùng Tạo PDF kết quả khám từ biểu mẫu (có thể chèn 1 ảnh ≤ 5 MB).\n4. Bấm mã hóa & lưu → tệp được mã hóa AES-256-GCM đưa lên IPFS/Pinata (chưa lên blockchain).\n5. Mở hồ sơ trạng thái Chờ ký / đồng bộ để bổ sung đơn thuốc/xét nghiệm (nếu cần), rồi bấm Ký phát hành với MetaMask.",
      link: { to: "/records", label: "Mở kho hồ sơ y tế" },
    },
  },
  {
    id: "download_record",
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
        text: "MANAGER chỉ xem được thông tin metadata hồ sơ trong phạm vi cơ sở mình, không có quyền tải tệp bệnh án. Để tải tệp cần tài khoản HOLDER sở hữu hồ sơ, ISSUER cùng cơ sở hoặc bác sĩ được chia sẻ còn hạn.",
        link: { to: "/records", label: "Mở kho hồ sơ y tế" },
      },
      ADMIN: {
        text: "ADMIN không có quyền tự tải hay xem nội dung tệp bệnh án. Quyền tải tệp thuộc về chủ hồ sơ HOLDER, cơ sở ISSUER phát hành hoặc bác sĩ được cấp quyền còn hiệu lực.",
      },
    },
    fallback: {
      text: "Mở Kho hồ sơ y tế và chọn hồ sơ bạn có quyền đọc tệp. Bấm Tải tài liệu đã giải mã để tải đúng file đã đính kèm khi tạo hồ sơ.",
      link: { to: "/records", label: "Mở kho hồ sơ y tế" },
    },
    detailForRole: {
      ADMIN: {
        text: "Khi tải tệp, backend kiểm tra quyền RBAC/ABAC và quyền on-chain hasAccess(), đối chiếu lại hash & CID với smart contract V4, tải bản mã từ IPFS/Pinata rồi giải mã AES-256-GCM phía server. ADMIN cố tình bị chặn đọc file để bảo vệ quyền riêng tư bệnh án.",
      },
    },
    detail: {
      text: "Quy trình giải mã & tải tệp (không tốn gas):\n1. Mở /records → chọn hồ sơ bạn sở hữu, thuộc cơ sở phát hành hoặc đang được chia sẻ còn hạn.\n2. Bấm Tải tài liệu đã giải mã.\n3. Backend tự kiểm tra quyền, đối chiếu hash & CID trên contract Sepolia, tải bản mã từ IPFS/Pinata rồi giải mã AES-256-GCM và trả về file gốc.",
      link: { to: "/records", label: "Mở kho hồ sơ y tế" },
    },
  },
  {
    id: "issue_record",
    keywords: [
      "ky phat hanh",
      "phat hanh",
      "cho ky",
      "phat hanh ho so",
      "khong phat hanh duoc",
      "loi phat hanh",
      "issue a medical record",
      "issue a record",
      "sign a transaction",
    ],
    forRole: {
      ISSUER: {
        text: "Mở hồ sơ ở trạng thái Chờ ký / đồng bộ và bấm Ký phát hành với MetaMask. Dùng đúng ví ISSUER đã được cấp whitelist và gắn cơ sở trên contract, rồi xác nhận giao dịch.",
        link: { to: "/records", label: "Mở kho hồ sơ y tế" },
      },
      ADMIN: {
        text: "ISSUER tạo hồ sơ là người ký phát hành trên Sepolia. ADMIN cần cấp whitelist và gắn cơ sở cho ví ISSUER trước trong mục Quản trị.",
        link: { to: "/admin", label: "Mở quản trị" },
      },
    },
    fallback: {
      text: "ISSUER tạo hồ sơ là người ký phát hành. Bạn có thể theo dõi trạng thái phát hành trên trang chi tiết hồ sơ.",
      link: { to: "/records", label: "Xem hồ sơ" },
    },
    detail: {
      text: "Điều kiện và xử lý khi không phát hành được trên Sepolia:\n1. Ví ISSUER đã liên kết, có SepoliaETH, đã được ADMIN bấm cả Gắn cơ sở (SCOPE) và Cấp whitelist.\n2. Bệnh nhân có eKYC APPROVED và đã liên kết ví.\n3. Mở hồ sơ trạng thái Chờ ký / đồng bộ → bấm Ký phát hành với MetaMask → chọn đúng ví & mạng Sepolia → xác nhận.\n4. Nếu MetaMask đã Success nhưng web chưa cập nhật, mở /transactions dán txHash vào Đối soát giao dịch (không ký lại để tránh tốn gas).",
      link: { to: "/transactions", label: "Mở giao dịch Blockchain" },
    },
  },
  {
    id: "whitelist",
    keywords: [
      "whitelist",
      "whilelist",
      "whtelist",
      "go whitelist",
      "cap whitelist",
      "gan co so",
      "pham vi co so",
      "pham vi vi",
      "chuyen co so",
      "di co so khac",
      "set wallet scope",
    ],
    forRole: {
      ADMIN: {
        text: "Vào Quản trị, tìm tài khoản ISSUER hoặc MANAGER (đã gán cơ sở, hoạt động và liên kết ví). Bấm Gắn cơ sở (setWalletScope) và Cấp whitelist rồi ký MetaMask bằng ví sysAdmin. Nếu cần đổi cơ sở, đổi vai trò hoặc khóa tài khoản, phải Gỡ whitelist trên blockchain trước.",
        link: { to: "/admin", label: "Mở quản trị" },
      },
    },
    fallback: {
      text: "ADMIN thực hiện Gắn cơ sở (scope) và Cấp/Gỡ whitelist trên contract cho ví ISSUER và MANAGER. Cần đủ cả whitelist lẫn gắn đúng cơ sở để phát hành hoặc đình chỉ hồ sơ on-chain.",
    },
    detail: {
      text: "Phân biệt và trình tự thao tác on-chain (chỉ ví sysAdmin của ADMIN ký):\n1. Cấp whitelist = cấp vai trò on-chain (RBAC: isHospitalIssuer cho ISSUER, isHealthInspector cho MANAGER).\n2. Gắn cơ sở = ghi mã cơ sở lên contract (ABAC: walletScope[ví] = keccak256(organizationId)).\n3. Cần đủ cả 2 bước thì ISSUER mới phát hành được và MANAGER mới đình chỉ được hồ sơ đúng cơ sở.\n4. Muốn chuyển cơ sở hoặc khóa tài khoản: Gỡ whitelist trước → Sửa thông tin cơ sở/trạng thái → Gắn cơ sở mới → Cấp whitelist lại.",
      link: { to: "/admin", label: "Mở quản trị" },
    },
  },
  {
    id: "invalidate",
    keywords: [
      "dinh chi",
      "dinh chi ho so",
      "vo hieu hoa",
      "invalidate",
      "khoi phuc ho so",
    ],
    forRole: {
      MANAGER: {
        text: "Mở Kho hồ sơ y tế, chọn hồ sơ đã phát hành thuộc cơ sở của bạn và bấm Đình chỉ hồ sơ rồi ký MetaMask. Ví MANAGER phải đã được ADMIN cấp whitelist và gắn đúng cơ sở. Lưu ý: hồ sơ sau khi đình chỉ không có chức năng khôi phục hiệu lực.",
        link: { to: "/records", label: "Mở kho hồ sơ y tế" },
      },
      ADMIN: {
        text: "Thao tác đình chỉ hồ sơ thuộc vai trò MANAGER đúng phạm vi cơ sở. ADMIN cần gắn cơ sở và cấp whitelist cho ví MANAGER trong mục Quản trị.",
        link: { to: "/admin", label: "Mở quản trị" },
      },
    },
    fallback: {
      text: "Thanh tra MANAGER có quyền đình chỉ hồ sơ đã phát hành trong đúng phạm vi cơ sở của mình (cần whitelist và scope on-chain). Sau khi đình chỉ chưa có chức năng khôi phục hiệu lực.",
    },
    detail: {
      text: "Các bước đình chỉ hồ sơ (MANAGER):\n1. Đảm bảo tài khoản MANAGER đã liên kết ví, có SepoliaETH, đã được ADMIN Gắn cơ sở và Cấp whitelist.\n2. Mở /records → chọn hồ sơ ở trạng thái Đã phát hành thuộc cơ sở mình.\n3. Bấm Đình chỉ hồ sơ và ký MetaMask.\n4. Sau khi xác nhận, hợp đồng đánh dấu invalidated=true (chặn tải tệp và hiển thị đã đình chỉ khi xác minh công khai; không thể khôi phục lại).",
    },
  },
  {
    id: "sharing",
    keywords: [
      "chia se",
      "chuyen tuyen",
      "cap quyen",
      "cap quyen cho bac si",
      "gui ho so cho bac si",
      "bac si xem ho so",
      "huy chia se",
      "thu hoi quyen",
      "thoi han chia se",
      "share a medical record",
      "share my medical record",
      "share medical record",
      "share a record",
      "grant access",
      "revoke access",
      "revoke permission",
    ],
    forRole: {
      HOLDER: {
        text: "Mở hồ sơ đã phát hành do bạn sở hữu. Vào Chia sẻ khi chuyển tuyến, chọn bác sĩ (tài khoản có hồ sơ DOCTOR và đã liên kết ví) và thời hạn (tối đa 30 ngày) rồi ký MetaMask. Bạn có thể thu hồi quyền bất cứ lúc nào trong cùng mục.",
        link: { to: "/records", label: "Mở kho hồ sơ y tế" },
      },
    },
    fallback: {
      text: "Chủ sở hữu HOLDER cấp (tối đa 30 ngày) hoặc thu hồi quyền xem cho bác sĩ từ mục Chia sẻ khi chuyển tuyến trong hồ sơ đã phát hành.",
    },
    detail: {
      text: "Luồng chia sẻ & thu hồi quyền truy cập bác sĩ:\n1. Hồ sơ phải ở trạng thái Đã phát hành; bác sĩ nhận quyền phải có hồ sơ DOCTOR, đang hoạt động và đã liên kết ví.\n2. Bệnh nhân (HOLDER) mở hồ sơ → mục Chia sẻ khi chuyển tuyến → chọn bác sĩ, nhập thời hạn (tối đa 30 ngày) → ký MetaMask trên Sepolia.\n3. Trong thời hạn, bác sĩ đăng nhập sẽ thấy hồ sơ trong /records và tải được tệp giải mã.\n4. Bệnh nhân có thể bấm Thu hồi quyền bất cứ lúc nào (ký MetaMask) để chặn truy cập về sau.",
    },
  },
  {
    id: "ekyc",
    keywords: [
      "ekyc",
      "dinh danh",
      "chup selfie",
      "khong can selfie",
      "webcam",
      "the bao hiem",
      "the bhyt",
      "ma bhyt khong khop",
      "khong nhan ma",
      "verify my identity",
      "take a selfie",
    ],
    forRole: {
      HOLDER: {
        text: "Mở Định danh eKYC, chọn ảnh thẻ BHYT/CCCD (ảnh selfie không bắt buộc — có thể gửi chỉ với ảnh thẻ để đối chiếu thông tin rồi chờ ADMIN xét duyệt thủ công, hoặc bật webcam chụp thêm selfie để đối chiếu khuôn mặt ngưỡng dưới 0.55). Bấm Gửi yêu cầu định danh và theo dõi bên dưới.",
        link: { to: "/ekyc", label: "Mở định danh eKYC" },
      },
      ADMIN: {
        text: "Mở Định danh eKYC để xem và xét duyệt các yêu cầu đang ở trạng thái Chờ xét duyệt.",
        link: { to: "/ekyc", label: "Mở yêu cầu eKYC" },
      },
    },
    fallback: {
      text: "HOLDER gửi ảnh thẻ BHYT/CCCD (selfie tùy chọn) trong mục Định danh eKYC. ADMIN kiểm tra kết quả đối chiếu và xét duyệt thủ công.",
    },
    detail: {
      text: "Chi tiết luồng định danh eKYC & xử lý lỗi đọc thẻ:\n1. Mở /ekyc → chọn ảnh thẻ BHYT hoặc CCCD rõ nét (PNG/JPEG).\n2. Selfie là tùy chọn: có thể bật webcam chụp selfie (ngưỡng khoảng cách mặt < 0.55) hoặc gửi chỉ với ảnh thẻ.\n3. Hệ thống chạy EasyOCR nhiều lượt (ảnh gốc, ngưỡng thích nghi, phóng to ảnh nhỏ cho ô đơn chữ số, kênh đỏ giảm watermark) để đối chiếu mã thẻ, họ tên, ngày sinh.\n4. Khi mã thẻ khớp hồ sơ đăng ký, yêu cầu chuyển Chờ xét duyệt để ADMIN duyệt thủ công. Tối đa 5 lần không đạt (lỗi dịch vụ không tính).",
      link: { to: "/ekyc", label: "Mở định danh eKYC" },
    },
  },
  {
    id: "audit",
    keywords: [
      "nhat ky",
      "nhat ky nghiep vu",
      "audit",
      "checkpoint",
      "tai checkpoint",
      "toan ven",
      "kiem tra log",
      "log cu chua ky",
      "cassandra",
      "audit log",
    ],
    forRole: {
      ADMIN: {
        text: "Mở Nhật ký nghiệp vụ để xem toàn bộ sự kiện hệ thống. Bạn có thể bấm Kiểm tra chữ ký và Cassandra để đối chiếu toàn vẹn HMAC, Tải checkpoint audit để lưu mốc ngoài DB, và nạp lại file vào Kiểm tra checkpoint đã lưu để phát hiện sự kiện bị xóa hoặc sửa.",
        link: { to: "/audit", label: "Mở nhật ký nghiệp vụ" },
      },
      MANAGER: {
        text: "Mở Nhật ký nghiệp vụ để theo dõi các sự kiện truy cập, phát hành và đình chỉ liên quan đến hồ sơ thuộc cơ sở của bạn.",
        link: { to: "/audit", label: "Mở nhật ký nghiệp vụ" },
      },
    },
    fallback: {
      text: "Nhật ký nghiệp vụ (/audit) chỉ dành cho ADMIN (toàn hệ thống + kiểm tra toàn vẹn/checkpoint) và MANAGER (theo phạm vi cơ sở).",
    },
    detail: {
      text: "Cơ chế & cách kiểm tra toàn vẹn nhật ký:\n1. Mọi thao tác quan trọng và lỗi bảo mật (401/403/429) ghi vào bảng audit_outbox (PostgreSQL) kèm hash + chữ ký HMAC-SHA256 và trigger chặn sửa/xóa.\n2. Worker tự đồng bộ sang Cassandra (~10 giây/lượt).\n3. ADMIN bấm Kiểm tra chữ ký và Cassandra để phát hiện sửa lệch trong 200 sự kiện mới nhất.\n4. Bấm Tải checkpoint audit để lưu audit-checkpoint.json ngoài DB; sau này tải lại file vào Kiểm tra checkpoint đã lưu để phát hiện cả trường hợp log bị xóa mất hoặc sửa đổi.",
    },
  },
  {
    id: "account",
    keywords: [
      "doi mat khau",
      "quen mat khau",
      "mat mat khau",
      "cap lai mat khau",
      "reset mat khau",
      "mat khau",
      "thong tin tai khoan",
      "sua thong tin",
      "doi ngay sinh",
      "doi ma bhyt",
      "ho so ca nhan",
      "dang xuat",
      "change password",
      "account profile",
    ],
    forRole: {},
    fallback: {
      text: "Để sửa họ tên, email, mã BHYT/CCCD hoặc ngày sinh, mở Thông tin tài khoản (cần mật khẩu hiện tại; đổi thông tin định danh sẽ đặt lại eKYC về chưa xác minh). Để đổi mật khẩu (12–72 byte UTF-8), mở Đổi mật khẩu. Nếu quên mật khẩu, hệ thống chưa có tự khôi phục qua email — hãy liên hệ ADMIN để được cấp lại mật khẩu tại mục Quản trị (chỉ áp dụng cho tài khoản không phải ADMIN).",
      link: { to: "/account/password", label: "Mở đổi mật khẩu" },
    },
    detail: {
      text: "Quản lý tài khoản cá nhân & cấp lại mật khẩu:\n1. Thông tin tài khoản (/account/profile): tự sửa họ tên, email, mã BHYT/CCCD và ngày sinh (bắt buộc nhập mật khẩu hiện tại). Nếu đổi họ tên, mã BHYT/CCCD hoặc ngày sinh, trạng thái eKYC tự đặt lại UNVERIFIED và phiên cũ bị đăng xuất.\n2. Đổi mật khẩu (/account/password): mật khẩu mới 12–72 byte UTF-8, khác mật khẩu cũ; lưu xong mọi phiên sẽ đăng xuất để đăng nhập lại.\n3. Quên mật khẩu: liên hệ ADMIN mở Quản trị (/admin) → Sửa thông tin → Cấp lại mật khẩu (ADMIN cần nhập mật khẩu hiện tại, không cấp lại được cho tài khoản ADMIN khác).\n4. Liên kết ví (/account/wallet): ký challenge MetaMask + xác nhận mật khẩu.",
      link: { to: "/account/profile", label: "Mở thông tin tài khoản" },
    },
  },
  {
    id: "verify",
    keywords: [
      "xac minh",
      "xac minh cong khai",
      "ma qr",
      "quet qr",
      "verify",
      "public verify",
    ],
    forRole: {},
    fallback: {
      text: "Mở trang Xác minh công khai (/verify), nhập mã hồ sơ (hoặc quét mã QR) và hash tùy chọn để kiểm tra hồ sơ có tồn tại, còn hiệu lực và khớp blockchain hay không. Trang này không hiển thị nội dung bệnh án hay tệp đính kèm.",
      link: { to: "/verify", label: "Mở xác minh công khai" },
    },
    detail: {
      text: "Cách xác minh công khai không cần đăng nhập:\n1. Mở /verify (hoặc quét mã QR trên phiếu/chi tiết hồ sơ).\n2. Nhập UUID hồ sơ và mã hash đối chiếu (không bắt buộc).\n3. Hệ thống đọc trực tiếp từ smart contract Sepolia, trả về: tồn tại, tình trạng đình chỉ, khớp hash hay không, thời điểm phát hành và mã BHYT đã che 4 số cuối — tuyệt đối không lộ file hay nội dung khám.",
      link: { to: "/verify", label: "Mở xác minh công khai" },
    },
  },
  {
    id: "lab",
    keywords: [
      "x quang",
      "xray",
      "lam sach csv",
      "csv",
      "phong xet nghiem",
      "dong bo xet nghiem",
    ],
    forRole: {
      ISSUER: {
        text: "Mở Phòng xét nghiệm (/laboratories) để kiểm tra/làm sạch tệp CSV chuẩn bị đồng bộ lô hoặc tăng cường độ tương phản ảnh X-quang hỗ trợ quan sát (không dùng để chẩn đoán).",
        link: { to: "/laboratories", label: "Mở phòng xét nghiệm" },
      },
    },
    fallback: {
      text: "Chức năng làm sạch CSV và tăng cường ảnh X-quang (/laboratories) chỉ dành cho tài khoản ISSUER.",
    },
    detail: {
      text: "Chức năng trong Phòng xét nghiệm (/laboratories — chỉ ISSUER):\n1. Làm sạch CSV: tải tệp CSV có các cột owner_id, title, icd10, file_name, insurance_id → dịch vụ Python/Pandas tách dòng hợp lệ và dòng lỗi (trùng lặp, thiếu dữ liệu, tên tệp không an toàn).\n2. Tăng cường ảnh X-quang: lọc Gaussian + CLAHE để hỗ trợ quan sát, không chẩn đoán và không tự lưu vào hồ sơ.",
    },
  },
  {
    id: "image_lab",
    keywords: [
      "xu ly anh",
      "24 buoc",
      "doi chieu mat",
      "nhan dien mat",
      "thuc hanh khuon mat",
      "nguong 0 55",
      "image processing",
      "face comparison",
    ],
    forRole: {},
    fallback: {
      text: "Vào Thực hành khuôn mặt (/image-lab), chọn ảnh đầu vào và thêm ảnh đối chiếu nếu cần, rồi bấm Xử lý và xem từng bước để theo dõi đủ 24 bước xử lý và đối chiếu theo ngưỡng 0.55. Ảnh thực hành không lưu DB/IPFS và không cập nhật eKYC.",
      link: { to: "/image-lab", label: "Mở thực hành khuôn mặt" },
    },
    detail: {
      text: "Luồng 24 bước trong Thực hành khuôn mặt (/image-lab):\n- Bước 1–11: xoay hướng dự phòng, ảnh xám, Gamma, lọc trung vị, bilateral, histogram, cân bằng histogram, Retinex, CLAHE, Gaussian, làm nét.\n- Bước 12–19: nạp Haar Cascade, phóng to dò mặt nhỏ, dò/vẽ khung, cắt và chuẩn hóa vùng mặt 160 × 160.\n- Bước 20–24 (khi có 2 ảnh, mỗi ảnh 1 mặt): tìm mốc mắt/mũi, căn chỉnh 192 × 192, trích vector 128 chiều, tính khoảng cách Euclidean (bước 23) và so với ngưỡng 0.55 (bước 24).",
      link: { to: "/image-lab", label: "Mở thực hành khuôn mặt" },
    },
  },
  {
    id: "authz_lab",
    keywords: [
      "demo phan quyen",
      "kich ban 1",
      "kich ban 2",
      "kich ban 3",
      "rbac",
      "abac",
      "authorization lab",
      "enforced",
      "demo authz",
    ],
    forRole: {},
    fallback: {
      text: "Mở Demo phân quyền (/authorization-lab) khi backend bật DEMO_AUTHZ_ENABLED=true để thử sự khác biệt giữa DEMO_AUTHZ_ENFORCED=false (mô phỏng lỗ hổng) và true (bảo vệ RBAC/ABAC) trên bảng medical_products. Nhớ tắt cờ sau khi demo xong.",
      link: { to: "/authorization-lab", label: "Mở demo phân quyền" },
    },
    detail: {
      text: "Hướng dẫn chi tiết 3 kịch bản demo tại /authorization-lab:\n1. Chuẩn bị .env: đặt NODE_ENV=development, DEMO_AUTHZ_ENABLED=true, DEMO_AUTHZ_ENFORCED=false rồi tạo lại backend (docker compose up -d --no-deps --force-recreate backend, thêm -f docker-compose.dev.yml nếu chạy dev).\n2. Kịch bản 1 (RBAC — HOLDER): đăng nhập HOLDER, bấm Thêm / Sửa / Xóa trực tiếp trên bảng Danh mục thuốc và vật tư → lúc ENFORCED=false ra 200/201 và ghi thật vào DB (F5 vẫn giữ); đổi sang ENFORCED=true rồi tạo lại backend → bị chặn 403 DEMO_ROLE_FORBIDDEN.\n3. Kịch bản 2 (ABAC — ISSUER): đăng nhập ISSUER cơ sở A → lúc ENFORCED=true thêm/sửa/xóa sản phẩm A được 200/201, thao tác sản phẩm cơ sở B bị 403 DEMO_SCOPE_FORBIDDEN; tắt ENFORCED=false thì thao tác được cả cơ sở B.\n4. Kịch bản 3 (Biên bảo mật — mục 3): gửi dư role/enforced luôn bị 422, thiếu CSRF luôn bị 403, HOLDER gọi GET /products thường luôn bị 403, và gắn ?enforced=false trên URL khi server ENFORCED=true vẫn bị 403.\n5. Demo xong: khôi phục dữ liệu nếu cần rồi đặt DEMO_AUTHZ_ENABLED=false, DEMO_AUTHZ_ENFORCED=true và tạo lại backend.",
      link: { to: "/authorization-lab", label: "Mở demo phân quyền" },
    },
  },
  {
    id: "wallet",
    keywords: [
      "lien ket vi",
      "metamask",
      "mang sepolia",
      "doi vi",
      "txhash",
      "doi soat giao dich",
      "link my wallet",
      "connect wallet",
    ],
    forRole: {},
    fallback: {
      text: "Mở Liên kết ví / mạng để ký challenge gắn ví MetaMask đúng mạng Sepolia. Nếu giao dịch đã gửi nhưng chưa đồng bộ trên web, mở Giao dịch Blockchain để đối soát lại bằng txHash mà không cần ký lại.",
      link: { to: "/account/wallet", label: "Mở liên kết ví" },
    },
    detail: {
      text: "Các bước liên kết ví & xử lý giao dịch treo:\n1. Chuyển MetaMask sang mạng Ethereum Sepolia (Chain ID 11155111) và chọn ví riêng (hệ thống chặn ví Hardhat công khai).\n2. Vào /account/wallet → nhập mật khẩu hiện tại → ký thông điệp challenge trên MetaMask → lưu xong phiên cũ tự đăng xuất.\n3. Nếu giao dịch phát hành/cấp quyền đã Success trên MetaMask nhưng web chưa kịp xác nhận, vào /transactions nhập txHash bấm Đối soát giao dịch.",
      link: { to: "/account/wallet", label: "Mở liên kết ví" },
    },
  },
  {
    id: "security_chain",
    keywords: [
      "ma hoa",
      "aes",
      "ipfs",
      "pinata",
      "blockchain",
      "phi gas",
      "ton gas",
      "smart contract",
      "bao mat",
      "csrf",
    ],
    forRole: {},
    fallback: {
      text: "Tệp hồ sơ được mã hóa AES-256-GCM trước khi tải lên IPFS/Pinata; blockchain Sepolia (contract MedicalRecordRegistry V4) chỉ lưu commitment keccak256(BHYT + ICD-10 + CID) và CID bản mã, không lưu bệnh án rõ hay khóa giải mã. Chỉ các thao tác ghi on-chain (phát hành, cấp/thu hồi quyền, đình chỉ, whitelist/scope) mới tốn gas.",
    },
    detail: {
      text: "Các lớp bảo mật & chi phí gas chính:\n• Mã hóa tệp: AES-256-GCM (AAD gắn record ID, keyring ENCRYPTION_KEYS) trước khi lưu IPFS/Pinata.\n• Blockchain Sepolia: chỉ ghi commitment + CID bản mã, không lộ nội dung y tế.\n• Tốn gas (SepoliaETH): phát hành hồ sơ, cấp/thu hồi quyền bác sĩ, đình chỉ hồ sơ, cấp/gỡ whitelist, gắn cơ sở.\n• Không tốn gas: đăng nhập, CRUD sản phẩm, eKYC, OCR, thực hành khuôn mặt, xem/xác minh/tải hồ sơ đã phát hành.\n• Web security: JWT trong cookie HttpOnly + session DB, kiểm tra Origin + CSRF double-submit, rate limit và audit HMAC.",
    },
  },
  {
    id: "view_records",
    keywords: [
      "xem ho so",
      "kho ho so",
      "view my records",
      "open medical records",
    ],
    forRole: {
      ADMIN: {
        text: "Tài khoản ADMIN không có quyền vào Kho hồ sơ y tế để đọc nội dung bệnh án. Bạn có thể quản lý tài khoản/cơ sở ở Quản trị hoặc theo dõi sự kiện ở Nhật ký nghiệp vụ.",
        link: { to: "/audit", label: "Mở nhật ký nghiệp vụ" },
      },
    },
    fallback: {
      text: "Mở Kho hồ sơ y tế và bấm vào tên hồ sơ để xem trạng thái, mã ICD-10 và thông tin phát hành trong phạm vi quyền của bạn.",
      link: { to: "/records", label: "Mở kho hồ sơ y tế" },
    },
    detailForRole: {
      ADMIN: {
        text: "Theo thiết kế phân quyền, ADMIN quản lý tài khoản/cơ sở/whitelist và kiểm tra audit, không có quyền xem hoặc tải tệp bệnh án trong /records.",
        link: { to: "/audit", label: "Mở nhật ký nghiệp vụ" },
      },
    },
    detail: {
      text: "Phạm vi xem trong Kho hồ sơ y tế (/records):\n- HOLDER (bệnh nhân): xem và tải hồ sơ của chính mình.\n- HOLDER (bác sĩ): xem và tải hồ sơ được bệnh nhân chia sẻ khi quyền còn hiệu lực on-chain.\n- ISSUER: xem hồ sơ thuộc cơ sở mình phát hành.\n- MANAGER: xem metadata hồ sơ thuộc cơ sở mình (không tải tệp bệnh án).",
      link: { to: "/records", label: "Mở kho hồ sơ y tế" },
    },
  },
  {
    id: "products",
    keywords: [
      "tim bao bi",
      "anh bao bi",
      "ocr nhan",
      "tim bang anh",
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
        text: "Dùng tab Tìm sản phẩm để tra nhanh theo tên/mã/tồn kho, hoặc mở Sản phẩm y tế để CRUD, nhập/xuất CSV-JSON, OCR nhãn thuốc và tìm tương đồng ảnh bao bì (kết quả chỉ là gợi ý, không xác nhận hàm lượng).",
        link: { to: "/products", label: "Mở danh mục sản phẩm" },
      },
      ISSUER: {
        text: "Dùng tab Tìm sản phẩm để tra nhanh trong danh mục cơ sở bạn, hoặc mở Sản phẩm y tế để quản lý, OCR nhãn và tìm theo ảnh bao bì.",
        link: { to: "/products", label: "Mở danh mục sản phẩm" },
      },
    },
    fallback: {
      text: "Trang Sản phẩm y tế hiện dành cho ADMIN và ISSUER. Bạn vẫn có thể hỏi hướng dẫn thao tác phù hợp với vai trò của mình.",
    },
    detail: {
      text: "Các chức năng quản lý Sản phẩm y tế (/products — ADMIN toàn hệ thống, ISSUER theo cơ sở):\n1. Thêm/sửa/xóa mềm/sao chép 1 hoặc nhiều sản phẩm, phân trang 10/15 dòng, tùy chỉnh cột hiển thị.\n2. Nhập/xuất CSV và JSON (chặn công thức CSV injection và trường đặc quyền).\n3. OCR nhãn thuốc để gợi ý tên khi tạo hoặc tìm sản phẩm theo chữ trong ảnh.\n4. Lưu ảnh mẫu bao bì (HSV/ORB/dHash) để tìm sản phẩm tương đồng bằng ảnh chụp.",
    },
  },
];

const roleFallbackHint: Record<GuideRole, string> = {
  ADMIN:
    "Bạn hãy thử hỏi cụ thể hơn, ví dụ «các bệnh viện đã đăng ký», «yêu cầu eKYC chờ duyệt», «cấp whitelist và gắn cơ sở», «nhật ký nghiệp vụ» hoặc «demo phân quyền».",
  ISSUER:
    "Bạn hãy thử hỏi cụ thể hơn, ví dụ «tạo PDF kết quả khám», «ký phát hành hồ sơ», «làm sạch CSV», «giao dịch của tôi» hoặc chuyển sang tab Tìm sản phẩm.",
  HOLDER:
    "Bạn hãy thử hỏi cụ thể hơn, ví dụ «trạng thái eKYC của tôi», «hồ sơ của tôi», «các bác sĩ hiện có», «chia sẻ hồ sơ» hoặc «liên kết ví».",
  MANAGER:
    "Bạn hãy thử hỏi cụ thể hơn, ví dụ «nhật ký nghiệp vụ», «đình chỉ hồ sơ», «trạng thái hồ sơ» hoặc «liên kết ví».",
};

export function normalizeQuestion(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    // Đồng nhất một số biến thể chính tả i/y phổ biến trong tiếng Việt.
    .replace(/\bbac sy\b/g, "bac si")
    .replace(/\bdang ki\b/g, "dang ky")
    .replace(/\bnhat ki\b/g, "nhat ky")
    .replace(/\bxu li\b/g, "xu ly")
    .replace(/\bquan li\b/g, "quan ly")
    .trim();
}

export function looksClinical(text: string) {
  // Câu hỏi chẩn đoán, triệu chứng hoặc kê đơn được chặn cục bộ ở mọi tab và không gửi sang API.
  return /\b(chan doan|trieu chung|dieu tri|ke don|tu van thuoc|lieu dung|nen uong|nen dung|uong thuoc gi|dung thuoc gi|uong may vien|thuoc gi (?:cho|tri|chua)|thuoc (?:tri|chua)|bi .+ (?:uong|dung) gi|khang sinh|benh gi|co nguy hiem khong|tac dung phu)\b/.test(
    normalizeQuestion(text),
  );
}

export function getAccountStatusAnswer(
  question: string,
  user: User,
): Guidance | null {
  const normalized = normalizeQuestion(question);
  const asksSelf = /\b(cua toi|cua minh|toi da|minh da|my )\b/.test(normalized);
  if (
    /\b(toi la ai|tai khoan cua toi|tai khoan cua minh|quyen cua toi|vai tro cua toi|toi lam duoc gi|minh lam duoc gi)\b/.test(
      normalized,
    )
  ) {
    const ekyc = ekycLabels[user.ekycStatus] || user.ekycStatus;
    const wallet = user.wallet
      ? `${user.wallet.slice(0, 8)}…${user.wallet.slice(-6)}`
      : "Chưa liên kết";
    const desc = roleDescriptions[user.role as GuideRole] || user.role;
    return {
      topic: "roles_help",
      text: `Tài khoản: ${user.name} (${user.email})\n• ${desc}\n• eKYC: ${ekyc} · Ví: ${wallet}`,
      link: { to: "/account/profile", label: "Mở thông tin tài khoản" },
    };
  }
  if (
    /\b(trang thai ekyc|ekyc cua toi|ekyc cua minh|da ekyc chua|da duoc duyet ekyc|ekyc status)\b/.test(
      normalized,
    ) ||
    (asksSelf && /\b(ekyc|dinh danh)\b/.test(normalized))
  ) {
    const label = ekycLabels[user.ekycStatus] || user.ekycStatus;
    return {
      topic: "ekyc",
      text: `Trạng thái eKYC hiện tại của tài khoản bạn là: ${label} (${user.ekycStatus}).`,
      link:
        user.role === "ADMIN" || user.role === "HOLDER"
          ? { to: "/ekyc", label: "Mở định danh eKYC" }
          : undefined,
    };
  }
  if (
    /\b(vi cua toi|vi cua minh|da lien ket vi chua|trang thai vi|wallet status|my wallet)\b/.test(
      normalized,
    ) ||
    (asksSelf && /\b(vi|wallet)\b/.test(normalized))
  ) {
    const walletText = user.wallet
      ? `Tài khoản của bạn đã liên kết ví ${user.wallet.slice(0, 8)}…${user.wallet.slice(-6)}.`
      : "Tài khoản của bạn hiện chưa liên kết ví blockchain.";
    return {
      topic: "wallet",
      text: walletText,
      link: { to: "/account/wallet", label: "Mở liên kết ví / mạng" },
    };
  }
  return null;
}

export function getGuidance(
  question: string,
  role: User["role"],
  previousTopic?: TopicId,
): Guidance {
  const normalized = normalizeQuestion(question);
  if (/^(?:cam on|cam on ban|thanks?|thank you|ok|oke|okay|duoc roi|hieu roi)$/.test(normalized)) {
    return {
      topic: previousTopic,
      text: "Không có gì! Nếu cần hỏi thêm thao tác hoặc tra cứu thông tin khác, cứ nhắn cho mình nhé.",
    };
  }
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

  // Hỗ trợ câu hỏi nối tiếp như "chi tiết hơn", "từng bước", "cụ thể hơn" dựa trên chủ đề vừa hỏi.
  const wantsDetail = followUpPattern.test(normalized);
  const target =
    best ??
    (wantsDetail && previousTopic
      ? topics.find((t) => t.id === previousTopic)
      : undefined);

  if (target) {
    if (wantsDetail) {
      const detailed =
        target.detailForRole?.[role as GuideRole] ??
        target.detail ??
        target.forRole[role as GuideRole] ??
        target.fallback;
      if (detailed) return { ...detailed, topic: target.id };
    }
    const answer = target.forRole[role as GuideRole] ?? target.fallback;
    if (answer) return { ...answer, topic: target.id };
  }

  return {
    topic: previousTopic,
    text:
      roleFallbackHint[role as GuideRole] ||
      "Bạn hãy thử nêu tên thao tác, ví dụ «tải kết quả khám», «duyệt eKYC», «chia sẻ hồ sơ», «nhật ký nghiệp vụ» hoặc «liên kết ví».",
  };
}
