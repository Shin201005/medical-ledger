import {
  Activity,
  Blocks,
  Camera,
  ClipboardList,
  FileCheck2,
  FlaskConical,
  FolderHeart,
  LayoutDashboard,
  LockKeyhole,
  ScanFace,
  ShieldCheck,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

type Entry = {
  to: string;
  label: string;
  description: string;
  icon: LucideIcon;
  roles?: string[];
};

type Group = { title: string; items: Entry[] };

const menu: Group[] = [
  {
    title: "Công việc",
    items: [
      {
        to: "/",
        label: "Tổng quan",
        description: "Xem công việc và hồ sơ gần đây.",
        icon: LayoutDashboard,
      },
      {
        to: "/records",
        label: "Hồ sơ y tế",
        description: "Tạo, xem, tải hoặc chia sẻ hồ sơ theo quyền tài khoản.",
        icon: FolderHeart,
        roles: ["ISSUER", "HOLDER", "MANAGER"],
      },
      {
        to: "/ekyc",
        label: "Định danh eKYC",
        description: "Gửi ảnh thẻ và selfie hoặc xét duyệt yêu cầu.",
        icon: ScanFace,
        roles: ["HOLDER", "ADMIN"],
      },
      {
        to: "/products",
        label: "Sản phẩm y tế",
        description: "Quản lý thuốc, vật tư và tìm sản phẩm theo chữ hoặc ảnh.",
        icon: FlaskConical,
        roles: ["ADMIN", "ISSUER"],
      },
      {
        to: "/laboratories",
        label: "Xét nghiệm & ảnh",
        description: "Kiểm tra CSV và cải thiện hiển thị ảnh X-quang.",
        icon: ClipboardList,
        roles: ["ISSUER"],
      },
    ],
  },
  {
    title: "Blockchain",
    items: [
      {
        to: "/transactions",
        label: "Giao dịch",
        description: "Theo dõi giao dịch đã ký và trạng thái đồng bộ.",
        icon: Blocks,
      },
      {
        to: "/verify",
        label: "Xác minh công khai",
        description: "Tra cứu hồ sơ bằng mã và đối chiếu mã băm.",
        icon: FileCheck2,
      },
    ],
  },
  {
    title: "Quản trị",
    items: [
      {
        to: "/admin",
        label: "Quản trị hệ thống",
        description: "Quản lý tài khoản, cơ sở và quyền phát hành.",
        icon: Users,
        roles: ["ADMIN"],
      },
      {
        to: "/audit",
        label: "Nhật ký nghiệp vụ",
        description: "Xem sự kiện theo phạm vi và đối chiếu nhật ký.",
        icon: Activity,
        roles: ["ADMIN", "MANAGER"],
      },
    ],
  },
  {
    title: "Thực hành",
    items: [
      {
        to: "/image-lab",
        label: "Thực hành khuôn mặt",
        description: "Xem 24 bước xử lý và đối chiếu ảnh khuôn mặt.",
        icon: Camera,
      },
      {
        to: "/authorization-lab",
        label: "Demo phân quyền",
        description: "Màn hình thực hành RBAC và ABAC.",
        icon: ShieldCheck,
      },
    ],
  },
  {
    title: "Tài khoản",
    items: [
      {
        to: "/account/profile",
        label: "Thông tin cá nhân",
        description: "Xem và cập nhật thông tin tài khoản.",
        icon: UserRound,
      },
      {
        to: "/account/password",
        label: "Đổi mật khẩu",
        description: "Đổi mật khẩu của tài khoản đang đăng nhập.",
        icon: LockKeyhole,
      },
      {
        to: "/account/wallet",
        label: "Liên kết ví / mạng",
        description: "Kiểm tra mạng và liên kết ví MetaMask.",
        icon: Wallet,
      },
    ],
  },
];

export function navigationFor(role?: string): Group[] {
  return menu
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        role ? !item.roles || item.roles.includes(role) : item.to === "/verify",
      ),
    }))
    .filter((group) => group.items.length > 0);
}

export function workspaceLabel(path: string, groups: Group[]) {
  return (
    groups
      .flatMap((group) => group.items)
      .find(
        ({ to }) => to === path || (to !== "/" && path.startsWith(to + "/")),
      )?.label ?? "Medical Ledger"
  );
}

export const roleNames: Record<string, string> = {
  ADMIN: "Quản trị viên",
  ISSUER: "Cơ sở y tế",
  HOLDER: "Chủ hồ sơ",
  MANAGER: "Giám sát",
};
