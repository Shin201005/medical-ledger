import { describe, expect, it } from "vitest";
import {
  getAccountStatusAnswer,
  getGuidance,
  looksClinical,
} from "./guidance";
import { parseRecordRequest } from "./record-lookup";
import { parseDataLookup } from "./data-lookup";
import type { User } from "../auth/Session";

const baseUser: User = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Trần Thị Demo",
  email: "patient.b@test.invalid",
  role: "HOLDER",
  wallet: null,
  organizationId: null,
  ekycStatus: "REVIEW_REQUIRED",
};

describe("Trợ lý Medical Ledger — kiểm thử đa dạng câu hỏi thực tế", () => {
  it("chặn câu hỏi chẩn đoán, triệu chứng, kê đơn và liều dùng", () => {
    for (const q of [
      "Bị sốt nên uống thuốc gì?",
      "Liều dùng paracetamol 500mg",
      "Chẩn đoán đau đầu kéo dài",
      "Bị ho có cần uống kháng sinh không?",
      "Paracetamol uống mấy viên một ngày",
      "Tư vấn thuốc hạ sốt cho bé",
      "Triệu chứng sốt xuất huyết là gì",
    ]) {
      expect(looksClinical(q), q).toBe(true);
    }
    for (const safe of [
      "Trạng thái eKYC của tôi",
      "Khẩu trang y tế còn hàng",
      "Các bác sỹ hiện có",
      "Demo phân quyền thế nào",
    ]) {
      expect(looksClinical(safe), safe).toBe(false);
    }
  });

  it("trả lời trạng thái tài khoản, quyền hiện tại, eKYC và ví trực tiếp từ phiên", () => {
    const me = getAccountStatusAnswer("Quyền của tôi là gì?", baseUser);
    expect(me?.text).toContain("Trần Thị Demo");
    expect(me?.text).toContain("HOLDER");

    const ekyc = getAccountStatusAnswer("Trạng thái eKYC của tôi", baseUser);
    expect(ekyc?.text).toContain("Chờ quản trị viên xét duyệt");
    expect(ekyc?.link?.to).toBe("/ekyc");

    const noWallet = getAccountStatusAnswer("Ví của tôi đã liên kết chưa?", baseUser);
    expect(noWallet?.text).toContain("chưa liên kết ví");
    expect(noWallet?.link?.to).toBe("/account/wallet");

    const withWallet = getAccountStatusAnswer("Ví của tôi", {
      ...baseUser,
      wallet: "0x1234567890abcdef1234567890abcdef12345678",
    });
    expect(withWallet?.text).toContain("0x123456…345678");
  });

  it("xử lý chào hỏi, cảm ơn, hỏi vai trò và các chủ đề vận hành thực tế", () => {
    expect(getGuidance("xin chào", "HOLDER").text).toContain("Xin chào");
    expect(getGuidance("bạn làm được gì", "ADMIN").text).toContain("bệnh viện");
    expect(getGuidance("cảm ơn bạn", "HOLDER").text).toContain("Không có gì");
    expect(getGuidance("bác sỹ có tạo được hồ sơ không", "HOLDER").text).toContain(
      "bác sĩ chuẩn không tạo hồ sơ",
    );
    expect(getGuidance("quên mật khẩu thì làm sao", "HOLDER").text).toContain(
      "liên hệ ADMIN để được cấp lại mật khẩu",
    );
    expect(getGuidance("đổi ngày sinh và mã BHYT ở đâu", "HOLDER").text).toContain(
      "mã BHYT/CCCD hoặc ngày sinh",
    );
    expect(getGuidance("thêm bệnh viện mới thế nào", "ADMIN").link?.to).toBe("/admin");
    expect(getGuidance("mã hóa và pinata hoạt động ra sao", "ISSUER").text).toContain(
      "AES-256-GCM",
    );
    expect(getGuidance("chức năng nào tốn gas?", "HOLDER").text).toContain("gas");
    expect(getGuidance("kịch bản 3 để làm gì", "ADMIN").link?.to).toBe(
      "/authorization-lab",
    );
    expect(getGuidance("cho thanh tra đi cơ sở khác", "ADMIN").text).toContain(
      "Gỡ whitelist",
    );
    expect(getGuidance("tải checkpoint để làm gì", "ADMIN").link?.to).toBe("/audit");
  });

  it("đồng bộ hướng dẫn eKYC không bắt buộc selfie và không dẫn ADMIN vào /records", () => {
    const ekycGuide = getGuidance("Làm sao định danh eKYC?", "HOLDER");
    expect(ekycGuide.text).toContain("không bắt buộc");
    expect(ekycGuide.text).toContain("0.55");

    for (const q of ["Xem hồ sơ", "Tải PDF kết quả khám", "Tạo PDF kết quả khám"]) {
      const answer = getGuidance(q, "ADMIN");
      expect(answer.link?.to).not.toBe("/records");
    }
  });

  it("hỗ trợ đầy đủ các chủ đề cốt lõi & nhớ ngữ cảnh khi hỏi nối tiếp 'chi tiết hơn'", () => {
    expect(getGuidance("Kiểm tra nhật ký nghiệp vụ và checkpoint", "ADMIN").link?.to).toBe("/audit");
    expect(getGuidance("Đình chỉ hồ sơ thế nào?", "MANAGER").link?.to).toBe("/records");
    expect(getGuidance("Gắn cơ sở và cấp whitelist", "ADMIN").text).toContain("MANAGER");
    expect(getGuidance("Đổi mật khẩu ở đâu?", "HOLDER").link?.to).toBe("/account/password");
    expect(getGuidance("Xác minh công khai mã QR", "HOLDER").link?.to).toBe("/verify");
    expect(getGuidance("Làm sạch CSV xét nghiệm", "ISSUER").link?.to).toBe("/laboratories");
    expect(getGuidance("Thực hành khuôn mặt 24 bước", "HOLDER").text).toContain("0.55");

    const first = getGuidance("demo phân quyền thế nào", "ADMIN");
    expect(first.topic).toBe("authz_lab");
    const followUp = getGuidance("chi tiết hơn", "ADMIN", first.topic);
    expect(followUp.topic).toBe("authz_lab");
    expect(followUp.text).toContain("Kịch bản 1");
    expect(followUp.text).toContain("Kịch bản 3");

    const secFirst = getGuidance("mã hóa và blockchain thế nào", "HOLDER");
    const secDetail = getGuidance("nói rõ hơn", "HOLDER", secFirst.topic);
    expect(secDetail.text).toContain("Không tốn gas");
  });

  it("phân tích đa dạng câu hỏi tra cứu hồ sơ và dữ liệu hệ thống", () => {
    const id = "11111111-2222-4333-8444-555555555555";
    expect(parseRecordRequest(id)?.id).toBe(id);
    expect(parseRecordRequest("Trạng thái hồ sơ của tôi")?.owned).toBe(true);
    expect(parseRecordRequest("Hồ sơ của tôi")?.owned).toBe(true);
    expect(parseRecordRequest("Tôi có mấy hồ sơ y tế")?.action).toBe("status");
    expect(parseRecordRequest("Bước tiếp theo của hồ sơ", id)?.action).toBe("next");
    expect(parseRecordRequest("Tải hồ sơ của tôi")).toBeNull();
    expect(parseRecordRequest("Chia sẻ hồ sơ của tôi")).toBeNull();
    expect(parseRecordRequest("Trạng thái eKYC của tôi")).toBeNull();

    expect(parseDataLookup("các bệnh viện hiện đã đăng ký", "ADMIN")).toBe("hospitals");
    expect(parseDataLookup("danh sách cơ sở y tế", "HOLDER")).toBe("hospitals");
    expect(parseDataLookup("thêm bệnh viện mới thế nào", "ADMIN")).toBeNull();
    expect(parseDataLookup("gắn cơ sở cho issuer", "ADMIN")).toBeNull();
    expect(parseDataLookup("cho thanh tra đi cơ sở khác", "ADMIN")).toBeNull();
    expect(parseDataLookup("bác sỹ có tạo được hồ sơ không", "HOLDER")).toBeNull();
    expect(parseDataLookup("danh sách bác sĩ hiện có", "HOLDER")).toBe("doctors");
    expect(parseDataLookup("các bác sỹ", "HOLDER")).toBe("doctors");
    expect(parseDataLookup("các bác sỹ hiện có", "HOLDER")).toBe("doctors");
    expect(parseDataLookup("đề xuất bác sỹ giỏi", "HOLDER")).toBe("doctor_recommend");
    expect(parseDataLookup("bác sĩ nào tốt", "ADMIN")).toBe("doctor_recommend");
    expect(parseDataLookup("yêu cầu eKYC chờ duyệt", "ADMIN")).toBe("pending_ekyc");
    expect(parseDataLookup("yêu cầu eKYC chờ duyệt", "HOLDER")).toBeNull();
    expect(parseDataLookup("giao dịch của tôi", "ISSUER")).toBe("transactions");
  });
});
