export const messages: Record<string, string> = {
  AUDIT_CHECKPOINT_LIMIT:"Bản xuất demo giới hạn 2.000 sự kiện. Dùng công cụ xuất theo lô cho dữ liệu lớn.",
  AUDIT_UNSIGNED_HISTORY:"Có log cũ chưa ký. Chưa thể tạo checkpoint đầy đủ; xem hướng dẫn tiếp nhận lịch sử audit.",
  AUDIT_CHECKPOINT_INVALID:"Checkpoint không đúng chữ ký hoặc không thuộc khóa audit hiện tại.",
  MEDICAL_BINDING_REQUIRED:
    "Bệnh nhân cần mã BHYT/CCCD hợp lệ trước khi phát hành bệnh án.",
  AUDIT_INTEGRITY_FAILURE:
    "Nhật ký không khớp chữ ký. Dừng đồng bộ và kiểm tra dữ liệu audit.",
  PINATA_CONFIG_INVALID: "Thiếu token Pinata hoặc gateway HTTPS không hợp lệ.",
  PINATA_UPLOAD_FAILED:
    "Không tải được bản mã lên Pinata. Kiểm tra token và kết nối.",
  PINATA_READ_FAILED: "Không tải được bản mã từ gateway Pinata.",
  PINATA_AUTH_FAILED: "Không xác thực được Pinata. Kiểm tra token API.",
  IPFS_READ_FAILED: "Không đọc được file mã hóa từ IPFS.",
  IPFS_INVALID_CID: "CID IPFS không hợp lệ.",
  PACKAGE_SERVICE_UNAVAILABLE:
    "Dịch vụ xử lý bao bì chưa sẵn sàng. Kiểm tra AI và thử lại.",
  PACKAGE_CATALOG_LIMIT:
    "Có quá 500 ảnh mẫu. ADMIN hãy lọc theo cơ sở trước khi tìm bao bì.",
  PRODUCT_SEARCH_CATALOG_LIMIT:
    "Danh mục vượt 2.000 sản phẩm. ADMIN hãy chọn cơ sở trước khi tìm bằng ảnh.",

  IMAGE_LAB_UNAVAILABLE:
    "Dịch vụ thực hành ảnh chưa sẵn sàng hoặc xử lý quá thời gian. Kiểm tra AI đã được build và chạy đúng bản mới.",
  IMAGE_LAB_MECHANISM_INVALID:
    "Cơ chế xử lý chưa hợp lệ. Trang này chỉ hỗ trợ phát hiện và đối chiếu khuôn mặt.",
  IMAGE_LAB_REFERENCE_NOT_ALLOWED:
    "Ảnh đối chiếu chỉ dùng cho cơ chế khuôn mặt.",
  IMAGE_LAB_IMAGE_TOO_SMALL:
    "Ảnh quá nhỏ. Chọn ảnh có chiều rộng và cao ít nhất 32 pixel.",
  IMAGE_LAB_FACE_UNAVAILABLE:
    "Không nạp được bộ phát hiện Haar Cascade trong OpenCV. Kiểm tra image AI.",
  IMAGE_LAB_FACE_MODEL_UNAVAILABLE:
    "Chưa đối chiếu được đặc trưng khuôn mặt. Kiểm tra thư viện face_recognition và dùng ảnh có một mặt rõ.",
  IMAGE_LAB_OUTPUT_TOO_LARGE:
    "Bộ ảnh trung gian quá lớn. Hãy chọn ảnh đầu vào nhỏ hơn.",

  IDENTITY_EDIT_PENDING:
    "Tài khoản đang có yêu cầu eKYC chờ xử lý/xét duyệt. Hãy hoàn tất yêu cầu trước khi sửa dữ liệu định danh.",

  IDENTITY_UNREADABLE:
    "Chưa đọc được mã BHYT/CCCD đầy đủ, rõ ràng. Hãy chụp lại thẻ; không cần đổi mã đã đăng ký.",
  IDENTITY_PROFILE_MISSING:
    "Tài khoản chưa có mã BHYT/CCCD đăng ký để đối chiếu. Hãy liên hệ quản trị viên.",
  PRODUCT_NOT_FOUND:
    "Không tìm thấy sản phẩm hoặc bạn không có quyền với sản phẩm đã chọn.",
  PRODUCT_CODE_EXISTS:
    "Mã sản phẩm đã tồn tại trong cơ sở (kể cả bản đã xóa). Hãy dùng mã khác; toàn bộ lượt nhập đã được hủy.",
  PRODUCT_SCOPE_FORBIDDEN: "Bạn chỉ được quản lý sản phẩm của cơ sở mình.",
  DEMO_ROLE_FORBIDDEN:
    "Bị chặn bởi RBAC (DEMO_ROLE_FORBIDDEN): vai trò hiện tại không có quyền thêm/sửa/xóa sản phẩm.",
  DEMO_SCOPE_FORBIDDEN:
    "Bị chặn bởi ABAC (DEMO_SCOPE_FORBIDDEN): bạn chỉ được thao tác với sản phẩm thuộc cơ sở của mình.",
  PRODUCT_ORGANIZATION_REQUIRED:
    "Tài khoản chưa được gán cơ sở. Hãy liên hệ quản trị viên.",
  PRODUCT_PRICE_INVALID:
    "Đơn giá phải từ 0, tối đa 13 chữ số nguyên và 2 chữ số thập phân.",
  PRODUCT_IMPORT_INVALID:
    "Tệp nhập chưa hợp lệ. Kiểm tra UTF-8, các cột, kiểu dữ liệu và không thêm ID/ngày tạo.",
  PRODUCT_IMPORT_FORMAT:
    "Chỉ hỗ trợ CSV hoặc JSON. Xuất CSV từ Excel trước khi nhập.",
  PRODUCT_IMPORT_LIMIT: "Mỗi lần nhập từ 1 đến 100 sản phẩm.",
  PRODUCT_EXPORT_LIMIT: "Tối đa 10.000 sản phẩm mỗi lần xuất. Hãy lọc thêm.",
  PRODUCT_IMAGE_REQUIRED: "Chọn ảnh nhãn sản phẩm PNG hoặc JPEG (tối đa 5 MB).",
  PRODUCT_IMAGE_INVALID:
    "Không đọc được ảnh. Hãy chọn ảnh rõ nét đúng định dạng.",
  PRODUCT_OCR_UNAVAILABLE:
    "OCR chưa sẵn sàng hoặc đã quá thời gian chờ. Kiểm tra dịch vụ AI/model rồi thử lại.",

  ACCOUNT_NOT_FOUND: "Tài khoản không tồn tại. Vui lòng kiểm tra lại email.",
  WRONG_PASSWORD: "Mật khẩu không đúng. Vui lòng thử lại.",
  INVALID_CREDENTIALS: "Email hoặc mật khẩu không đúng.",
  ACCOUNT_DISABLED: "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.",
  EMAIL_EXISTS: "Email này đã được sử dụng. Vui lòng nhập email khác.",
  WALLET_EXISTS: "Địa chỉ ví này đã được gắn với tài khoản khác.",
  USER_ID_EXISTS:
    "ID tài khoản đã tồn tại. Vui lòng dùng ID khác hoặc để hệ thống tự tạo.",
  ORGANIZATION_CODE_EXISTS: "Mã cơ sở đã tồn tại. Vui lòng nhập mã khác.",
  DUPLICATE_VALUE:
    "Dữ liệu đã tồn tại. Vui lòng kiểm tra ID, email, ví hoặc mã đã nhập.",
  VALIDATION_ERROR:
    "Dữ liệu chưa hợp lệ. Vui lòng kiểm tra các trường được yêu cầu.",
  CURRENT_PASSWORD_INCORRECT: "Mật khẩu hiện tại không đúng.",
  PASSWORD_UNCHANGED: "Mật khẩu mới phải khác mật khẩu hiện tại.",
  PASSWORD_CONFIRM_MISMATCH: "Xác nhận mật khẩu mới không khớp.",
  PASSWORD_POLICY:
    "Mật khẩu phải có ít nhất 12 ký tự và không vượt quá 72 byte UTF-8.",
  AUTH_REQUIRED: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
  SESSION_EXPIRED: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
  REFRESH_INVALID: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
  ROLE_FORBIDDEN: "Bạn không có quyền thực hiện thao tác này.",
  RECORD_FORBIDDEN:
    "Bạn không có quyền truy cập hồ sơ hoặc quyền chia sẻ đã hết hạn.",
  CLINICAL_DATA_FORBIDDEN:
    "Vai trò quản lý chỉ được xem thông tin hồ sơ, không được xem nội dung lâm sàng.",
  RECORD_NOT_FOUND: "Không tìm thấy hồ sơ.",
  USER_NOT_FOUND: "Không tìm thấy tài khoản.",
  ORGANIZATION_NOT_FOUND: "Không tìm thấy cơ sở đã chọn.",
  ORGANIZATION_REQUIRED:
    "Vui lòng chọn cơ sở cho vai trò phát hành hoặc thanh tra.",
  PATIENT_NOT_VERIFIED:
    "Chủ sở hữu phải có ví, tài khoản hoạt động và eKYC được duyệt.",
  PATIENT_INSURANCE_MISMATCH: "Mã BHYT/CCCD không khớp thông tin đã đăng ký.",
  FILE_REQUIRED: "Vui lòng chọn tài liệu để tải lên.",
  FILE_TYPE_INVALID: "Chỉ chấp nhận tài liệu PDF, PNG hoặc JPEG hợp lệ.",
  FILE_TOO_LARGE: "Tệp vượt quá dung lượng cho phép.",
  UPLOAD_INVALID: "Tệp tải lên hoặc tên trường tải lên không hợp lệ.",
  RECORD_UNAVAILABLE: "Hồ sơ chưa sẵn sàng hoặc đã bị đình chỉ.",
  RECORD_NOT_READY: "Hồ sơ chưa sẵn sàng để phát hành.",
  RECORD_NOT_ISSUED: "Hồ sơ chưa được phát hành hoặc đã bị đình chỉ.",
  IDEMPOTENCY_CONFLICT:
    "Nội dung đã thay đổi so với lần gửi trước. Vui lòng tạo yêu cầu mới.",
  UPLOAD_IN_PROGRESS: "Hồ sơ đang được tải lên. Vui lòng đợi rồi làm mới.",
  CHAIN_INTEGRITY_FAILURE:
    "Tài liệu không khớp trạng thái trên blockchain. Vui lòng liên hệ quản trị viên.",
  LOGIN_RATE_LIMIT:
    "Bạn đã đăng nhập sai quá 5 lần. Vui lòng thử lại sau 15 phút.",
  PASSWORD_RATE_LIMIT:
    "Bạn đã thử đổi mật khẩu quá nhiều lần. Vui lòng thử lại sau 15 phút.",
  RATE_LIMIT: "Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại.",
  VERIFY_RATE_LIMIT: "Bạn tra cứu quá nhiều lần. Vui lòng thử lại sau 10 phút.",
  CSRF_INVALID: "Phiên bảo mật chưa hợp lệ. Vui lòng tải lại trang và thử lại.",
  CSRF_SESSION_MISMATCH: "Phiên bảo mật đã thay đổi. Vui lòng tải lại trang.",
  ORIGIN_FORBIDDEN:
    "Địa chỉ truy cập chưa được cấu hình. Vui lòng dùng đúng địa chỉ của ứng dụng.",
  ALREADY_VERIFIED: "Tài khoản đã được xác minh eKYC.",
  EKYC_ALREADY_QUEUED:
    "Yêu cầu eKYC đang được xử lý hoặc chờ xét duyệt. Bạn không cần gửi lại.",
  EKYC_REVIEW_PENDING:
    "Yêu cầu đang chờ quản trị viên xét duyệt. Bạn chưa cần gửi lại.",
  EKYC_ATTEMPTS_LOCKED:
    "Bạn đã vượt quá 5 lần định danh không đạt. Vui lòng liên hệ quản trị viên.",
  CARD_REQUIRED: "Vui lòng chọn ảnh thẻ BHYT / CCCD trước khi gửi.",
  CARD_AND_SELFIE_REQUIRED:
    "Vui lòng chọn ảnh thẻ và chụp selfie trước khi gửi.",
  QUEUE_UNAVAILABLE: "Hàng đợi định danh đang gián đoạn. Vui lòng thử lại sau.",
  REVIEW_NOT_READY:
    "Yêu cầu không còn ở trạng thái chờ xét duyệt. Vui lòng làm mới.",
  GRANTEE_WALLET_REQUIRED:
    "Bác sĩ nhận phải có ví và tài khoản đang hoạt động.",
  DOCTOR_REQUIRED: "Người nhận phải có hồ sơ bác sĩ.",
  LICENSE_HOLDER_MUST_BE_DOCTOR: "Chủ sở hữu chứng chỉ phải có hồ sơ bác sĩ.",
  LICENSE_NOT_CLINICAL_RECORD:
    "Không nhập đơn thuốc hoặc xét nghiệm vào chứng chỉ hành nghề.",
  REVOKE_CHAIN_WHITELIST_FIRST:
    "Hãy gỡ whitelist trên blockchain trước khi khóa hoặc đổi vai trò/phạm vi tài khoản.",
  CANNOT_DISABLE_SELF:
    "Bạn không thể tự thay đổi trạng thái hoặc vai trò của mình tại đây.",
  ADMIN_PASSWORD_RESET_FORBIDDEN:
    "Không được cấp lại mật khẩu cho tài khoản quản trị viên (ADMIN).",
  NOT_FOUND: "Không tìm thấy chức năng hoặc tài nguyên được yêu cầu.",
  SERVICE_UNAVAILABLE: "Dịch vụ tạm thời không khả dụng. Vui lòng thử lại sau.",
  INVALID_JSON: "Dữ liệu gửi lên không đúng định dạng JSON.",
  PROFILE_REQUIRED:
    "Vui lòng chọn hồ sơ Bệnh nhân hoặc Bác sĩ khi nhập thông tin định danh.",
  ICD10_REQUIRED: "Vui lòng nhập mã ICD-10 cho bệnh án hoặc xét nghiệm.",
  CSV_INVALID:
    "Tệp CSV không hợp lệ. Kiểm tra các cột bắt buộc và bảng mã UTF-8.",
  CSV_SERVICE_UNAVAILABLE:
    "Dịch vụ làm sạch CSV chưa sẵn sàng. Vui lòng thử lại sau.",
  AI_UNAVAILABLE: "Dịch vụ xử lý ảnh chưa sẵn sàng. Vui lòng thử lại sau.",
  AI_IMAGE_INVALID: "Không đọc được ảnh. Hãy chọn tệp PNG hoặc JPEG hợp lệ.",
  ADMIN_ONLY: "Chỉ quản trị viên mới được thực hiện thao tác này.",
  OWNER_ONLY: "Chỉ chủ sở hữu hồ sơ mới được thực hiện thao tác này.",
  ISSUER_ONLY:
    "Chỉ tài khoản đã tạo hồ sơ trong đúng cơ sở mới được ký phát hành.",
  ISSUER_ORGANIZATION_REQUIRED:
    "Tài khoản phát hành phải được gắn với một cơ sở y tế.",
  CLINICAL_EDIT_FORBIDDEN:
    "Chỉ cơ sở phát hành được bổ sung dữ liệu khi hồ sơ còn chờ ký.",
  INVALID_WHITELIST_TARGET:
    "Tài khoản được cấp whitelist phải có đúng vai trò, cơ sở và ví.",
  WALLET_REQUIRED:
    "Tài khoản chưa được gắn ví blockchain. Vui lòng liên hệ quản trị viên.",
  ADMIN_WALLET_MISMATCH: "Ví của tài khoản không trùng ví quản trị contract.",
  WRONG_CHAIN: "Mạng blockchain không khớp cấu hình của ứng dụng.",
  CONTRACT_NOT_DEPLOYED: "Contract chưa được triển khai trên mạng đã chọn.",
  TRANSACTION_PENDING:
    "Giao dịch chưa được ghi nhận. Vui lòng đợi rồi đối soát lại; chưa cần ký giao dịch mới.",
  TRANSACTION_MISMATCH:
    "Giao dịch không khớp ví, mạng, contract hoặc nội dung yêu cầu.",
  WAIT_CONFIRMATIONS:
    "Giao dịch chưa đủ số xác nhận. Vui lòng đợi rồi đối soát lại.",
  REORG_DETECTED:
    "Blockchain vừa thay đổi nhánh xác nhận. Vui lòng đợi rồi kiểm tra lại.",
  IDENTITY_VERIFIED: "Thông tin định danh đã được đối chiếu thành công.",
  IDEMPOTENCY_KEY_REQUIRED:
    "Thiếu mã chống gửi trùng. Vui lòng tải lại trang rồi thử lại.",
  INTEGRITY_FAILURE: "Tài liệu không vượt qua kiểm tra tính toàn vẹn.",
  KEY_UNAVAILABLE:
    "Chưa có khóa giải mã phù hợp. Vui lòng liên hệ quản trị viên.",
  REFRESH_REQUIRED: "Bạn chưa có phiên đăng nhập. Vui lòng đăng nhập.",
  RECORD_NETWORK_MISMATCH:
    "Hồ sơ hoặc giao dịch thuộc mạng cũ. Không thể dùng lịch sử Hardhat trên Sepolia; xem hướng dẫn chuyển đổi.",
  DEPLOYMENT_NETWORK_MISMATCH:
    "File deployment không thuộc mạng đang cấu hình. Kiểm tra chain ID và contract.",
  CONTRACT_VERSION_MISMATCH:
    "Contract chưa phải phiên bản V4 lưu CID. Hãy cấu hình đúng contract mới.",
  LOCAL_WALLET_FORBIDDEN:
    "Ví Hardhat công khai không được dùng trên Sepolia. Hãy tạo ví thử nghiệm riêng và liên kết ví.",
  WALLET_IN_USE:
    "Ví đã có hồ sơ, quyền hoặc giao dịch trên mạng hiện tại. Không thể thay tùy ý; cần đối soát trước.",
  WALLET_CHALLENGE_INVALID:
    "Yêu cầu liên kết ví hết hạn hoặc đã dùng. Hãy bắt đầu lại.",
  WALLET_SIGNATURE_INVALID: "Chữ ký không khớp địa chỉ ví yêu cầu liên kết.",
};

Object.assign(messages, {
  NETWORK_ERROR:
    "Không thể kết nối máy chủ. Vui lòng kiểm tra mạng rồi thử lại.",
  INVALID_RESPONSE:
    "Máy chủ trả về phản hồi chưa hợp lệ. Vui lòng thử lại sau.",
  TRANSACTION_REVERTED:
    "Giao dịch bị blockchain từ chối. Kiểm tra quyền ví và trạng thái hồ sơ trước khi thử lại.",
  CALL_EXCEPTION:
    "Giao dịch bị blockchain từ chối. Kiểm tra quyền ví và trạng thái hồ sơ trước khi thử lại.",
  ACTION_REJECTED:
    "Bạn đã hủy ký giao dịch trong MetaMask. Hồ sơ vẫn được giữ để ký lại.",
  INSUFFICIENT_FUNDS:
    "Ví chưa đủ ETH để trả phí giao dịch trên mạng đang chọn.",
  ISSUER_NOT_WHITELISTED:
    "Ví phát hành chưa được cấp whitelist. Vui lòng liên hệ quản trị viên.",
  MANAGER_NOT_WHITELISTED:
    "Ví thanh tra chưa được cấp whitelist. Vui lòng liên hệ quản trị viên.",
  MANAGER_SCOPE_FORBIDDEN: "Hồ sơ không thuộc phạm vi thanh tra của bạn.",
  OPERATION_FORBIDDEN: "Bạn không có quyền thao tác giao dịch này.",
  CHAIN_UNAVAILABLE: "Chưa kết nối được blockchain. Vui lòng thử lại sau.",
  OPERATION_ALREADY_CONFIRMED:
    "Giao dịch này đã được xác nhận. Hãy làm mới danh sách.",
  IDENTITY_NOT_MATCHED: "Mã định danh trên thẻ không khớp dữ liệu đã đăng ký.",
  INVALID_INPUT_IMAGE:
    "Không đọc được ảnh đầu vào. Hãy chụp lại ảnh rõ nét và đủ sáng.",
  ONE_FACE_REQUIRED_OR_CARD_WITHOUT_PORTRAIT:
    "Cần một khuôn mặt rõ trên mỗi ảnh. Thẻ không có ảnh chân dung cần đối chiếu thủ công.",
  SELFIE_NOT_PROVIDED:
    "Không gửi ảnh selfie; yêu cầu chỉ đối chiếu thông tin thẻ và chuyển quản trị viên xét duyệt thủ công.",
  LOW_SIMILARITY: "Khuôn mặt chưa khớp. Hãy chụp lại ở nơi đủ sáng.",
  REVIEW_REQUIRED: "Đang chờ quản trị viên đối chiếu và xét duyệt.",
  PROCESSING_UNAVAILABLE_OR_EXPIRED:
    "Dịch vụ định danh chưa sẵn sàng hoặc ảnh đã hết hạn. Vui lòng gửi lại.",
  QUEUE_TIMEOUT: "Yêu cầu xử lý đã hết thời gian chờ. Vui lòng thử lại sau.",
  INVALID_CSV:
    "Tệp CSV không hợp lệ. Kiểm tra các cột bắt buộc và bảng mã UTF-8.",
});
export function friendlyError(value: unknown): string {
  const error = value as {
    code?: string | number;
    message?: string;
    shortMessage?: string;
  };
  if (error?.code === 4902)
    return "MetaMask chưa có mạng Sepolia. Hãy bật hiển thị test networks và thêm Sepolia trước.";
  if (error?.code === 4001 || error?.code === "ACTION_REJECTED")
    return messages.ACTION_REJECTED;
  if (error?.code && messages[String(error.code)])
    return messages[String(error.code)];
  const text = typeof value === "string" ? value : error?.message || "";
  if (messages[text]) return messages[text];
  if (
    /NotAllowedError|Permission denied|Permission dismissed|permission.*denied/i.test(
      text,
    )
  )
    return "Bạn chưa cấp quyền camera. Hãy cho phép camera trong trình duyệt rồi thử lại.";
  if (
    /NotFoundError|Requested device not found|Could not start video source/i.test(
      text,
    )
  )
    return "Không tìm thấy camera khả dụng. Hãy kiểm tra thiết bị và thử lại.";
  if (/Failed to fetch|fetch failed|NetworkError/i.test(text))
    return messages.NETWORK_ERROR;
  if (/^[A-Z][A-Z0-9_]+$/.test(text) || !text)
    return "Không thể hoàn tất thao tác. Vui lòng thử lại hoặc liên hệ quản trị viên.";
  // Thông báo tiếng Việt do UI tự viết là an toàn; không hiển thị nguyên văn lỗi nội bộ từ thư viện ngoài.
  if (/[À-ỹ]/.test(text) && text.length < 500) return text;
  return "Không thể hoàn tất thao tác. Vui lòng kiểm tra dữ liệu, kết nối và thử lại.";
}
