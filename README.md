# Medical Ledger — Hệ thống quản lý và xác minh hồ sơ y tế

Medical Ledger là project học tập tích hợp quản lý hồ sơ y tế, phân quyền RBAC/ABAC, eKYC, xử lý ảnh, quản lý sản phẩm y tế, trợ lý tra cứu nội bộ và xác minh trên blockchain Ethereum Sepolia.

- **Link Demo (Google Drive)**: https://drive.google.com/drive/folders/1hFssBoG4xffRmEUiUQCdVDUiiMMHYjjP

Ứng dụng dùng dữ liệu giả để nghiên cứu và demo. Không phải hệ thống chẩn đoán hoặc nền tảng y tế đã được chứng nhận để vận hành với bệnh án thật.

## Mục lục

1. [Chức năng](#1-chức-năng)
2. [Tài khoản và quyền](#2-tài-khoản-và-quyền)
3. [Kiến trúc và công nghệ](#3-kiến-trúc-và-công-nghệ)
4. [Cấu trúc mã nguồn](#4-cấu-trúc-mã-nguồn)
5. [Cấu hình môi trường](#5-cấu-hình-môi-trường)
6. [Chạy bằng Docker](#6-chạy-bằng-docker)
7. [Chạy trực tiếp không Docker](#7-chạy-trực-tiếp-không-docker)
8. [Phát triển kết hợp Docker và npm](#8-phát-triển-kết-hợp-docker-và-npm)
9. [Demo nghiệp vụ và phân quyền](#9-demo-nghiệp-vụ-và-phân-quyền)
10. [Kiểm thử](#10-kiểm-thử)
11. [Cập nhật, sao lưu và khôi phục](#11-cập-nhật-sao-lưu-và-khôi-phục)
12. [Lỗi thường gặp và giới hạn](#12-lỗi-thường-gặp-và-giới-hạn)

## 1. Chức năng

### Hồ sơ y tế và blockchain

- Tạo bệnh án/xét nghiệm và hồ sơ chứng chỉ hành nghề, lưu tệp PDF/PNG/JPEG; hỗ trợ tạo nhanh tệp PDF kết quả khám ngay trên trình duyệt (giữ tiếng Việt, cho phép nhúng ảnh) trước khi mã hóa và phát hành.
- Mã hóa tệp bằng AES-256-GCM trước khi tải lên IPFS local hoặc Pinata.
- Phát hành hồ sơ trên Sepolia bằng MetaMask; đối soát giao dịch, chain, ví, contract và calldata.
- Hồ sơ bệnh án mới neo commitment `keccak256(BHYT/CCCD + ICD-10 + CID)` theo scheme `keccak256-bhyt-icd10-cid-v1`; SHA-256 của bản mã vẫn được giữ để kiểm tra file.
- Hồ sơ legacy/non-binding giữ cách kiểm tra hash tương ứng; không tự phát hành lại dữ liệu cũ.
- Chủ hồ sơ cấp và thu hồi quyền truy cập bác sĩ; cấp quyền tối đa 30 ngày theo giới hạn hiện tại.
- Thanh tra có quyền và đúng phạm vi đình chỉ hồ sơ; chưa có chức năng khôi phục hiệu lực sau đình chỉ.
- Xác minh công khai bằng ID/hash: kiểm tra trạng thái, không cung cấp file hoặc toàn bộ nội dung bệnh án.
- ADMIN cấp/gỡ whitelist, gán scope cơ sở trên contract. Whitelist và scope là hai điều kiện khác nhau.
- Adapter giao dịch ủy quyền chỉ hỗ trợ trường hợp Sepolia single-call cụ thể; không phải mọi loại smart account/batch.

### Tài khoản và eKYC

- Đăng nhập/đăng xuất, đổi mật khẩu, xem/sửa thông tin cá nhân; ADMIN xem và sửa thông tin tài khoản, khóa tài khoản.
- Liên kết ví bằng signed challenge, kiểm tra ví và mạng tương ứng.
- OCR thẻ định danh/BHYT (ảnh gốc, ngưỡng thích nghi, phóng to ảnh nhỏ cho ô đơn ký tự và kênh đỏ giảm watermark/dấu đỏ), trích xuất thông tin và đối chiếu dữ liệu đăng ký.
- Ảnh selfie là **tùy chọn**: có thể gửi yêu cầu chỉ với ảnh thẻ để đối chiếu thông tin rồi chuyển ADMIN xét duyệt thủ công, hoặc gửi kèm selfie để đối chiếu đặc trưng khuôn mặt (ngưỡng hỗ trợ `< 0.55`).
- Tác vụ eKYC đi qua Redis/BullMQ và worker. Mặc định không tự duyệt; yêu cầu không kèm selfie không bao giờ tự duyệt mà luôn chờ ADMIN xét thủ công.
- Chưa có liveness được kiểm chứng theo chuẩn; kết quả OCR/face chỉ là hỗ trợ nghiên cứu, không phải bảo đảm định danh.

### Sản phẩm y tế

Module thuốc/vật tư có mã sản phẩm, tên, số lượng, đơn vị, giá, mô tả, thời gian tạo/cập nhật; ID do hệ thống quản lý.

- Phân trang 10/15 dòng, tìm kiếm và xem chi tiết.
- Thêm, sửa, xóa mềm một/nhiều sản phẩm.
- Sao chép một/nhiều bản ghi.
- Import/export CSV và JSON; không mặc nhiên có mọi định dạng Excel/XML.
- Cấu hình cột hiển thị và phím tắt thao tác.
- Chọn ảnh mẫu bao bì trong form thêm/sửa; dữ liệu ảnh mẫu lưu tại bảng `product_package_images` dưới dạng preview JPEG và descriptor, không phải file ảnh gốc đầy đủ hoặc chỉ một URL.
- OCR ảnh có chữ để gợi ý tìm sản phẩm; người dùng kiểm tra và chỉnh chữ.
- Tìm tương đồng bao bì bằng đặc trưng HSV/ORB/dHash; phải có ảnh tham chiếu cho sản phẩm.
- Kết quả tìm ảnh là gợi ý, không xác nhận thuốc hoặc hàm lượng.

### Xử lý ảnh và kịch bản

- Phòng thực hành tập trung cơ chế 15: phát hiện và đối chiếu khuôn mặt. 14 cơ chế độc lập cũ đã bỏ khỏi trang/API thực hành; các phép lọc còn cần cho OCR, X-quang và tìm sản phẩm vẫn được giữ tại module tương ứng.
- Trang khuôn mặt hiển thị **24 bước** xử lý rõ ràng (xoay hướng dự phòng, ảnh xám, Gamma, lọc trung vị, bilateral, histogram, cân bằng histogram, Retinex, CLAHE, Gaussian, làm nét, nạp model Haar, phóng to dò mặt nhỏ, dò/vẽ khung, lấy tọa độ/cắt/chuẩn hóa 160 × 160, tìm mốc mặt, căn chỉnh theo mắt 192 × 192, vector 128 chiều, khoảng cách Euclidean ở bước 23 và so với **ngưỡng `0.55`** ở bước 24). Hai ảnh được ghép theo cùng thao tác; bước chưa đủ dữ liệu ghi Chưa thực hiện.
- Trợ lý nội bộ (**Trợ lý Medical Ledger**) ở góc màn hình (hoặc `/assistant`): hướng dẫn thao tác theo vai trò, tra cứu trạng thái/bước tiếp theo của hồ sơ trong phạm vi được xem và tìm sản phẩm cho `ADMIN`/`ISSUER`; tự chặn câu hỏi chẩn đoán hoặc kê đơn lâm sàng.
- Xử lý X-quang hỗ trợ quan sát bằng các phép xử lý ảnh; không chẩn đoán bệnh và không tự nối kết quả vào tệp phát hành.
- Làm sạch CSV và script Python chuẩn bị hồ sơ qua API; kết quả chuẩn bị chưa đồng nghĩa đã ký/phát hành blockchain.
- Script vận hành backup, khôi phục, retention và tác vụ định kỳ.

### Bảo mật và audit

- JWT trong cookie HttpOnly, session trong PostgreSQL; access token 15 phút, session/refresh tối đa 7 ngày theo code hiện tại. Không có cơ chế tự đăng xuất chỉ vì tắt máy.
- CSRF token + kiểm tra Origin; kiểm tra vai trò (RBAC) và điều kiện dữ liệu/phạm vi cơ sở (ABAC) tại backend, chặn fail-open khi thiếu `organizationId`, chặn sửa `insuranceId`/`birthDate` vòng qua `/patients` & `/doctors` bỏ qua reset eKYC, và chặn `MANAGER` xem dữ liệu lâm sàng (`/prescriptions`) trước khi ghi log truy cập.
- Bcrypt, Zod validation, ORM/truy vấn tham số hóa, rate limiting và security headers.
- Đăng nhập: giới hạn 5 lần thất bại/15 phút theo IP; bộ đếm hiện ở RAM, không phải bộ đếm Redis dùng chung nhiều backend.
- Audit có SHA-256/HMAC, outbox PostgreSQL, trigger bảo vệ nội dung và chuyển sự kiện sang Cassandra; có công cụ đối chiếu và checkpoint.
- Đây là tamper-evident audit, không phải lưu trữ WORM hoặc chữ ký bất đối xứng công khai.

## 2. Tài khoản và quyền

| Đối tượng | Chức năng chính | Giới hạn |
|---|---|---|
| ADMIN | Quản lý tài khoản/cơ sở, xét eKYC, whitelist/scope, audit, quản lý sản phẩm toàn hệ thống | Không tự có quyền đọc mọi file bệnh án; thao tác quản trị on-chain phải đúng ví sysAdmin |
| ISSUER | Tạo/phát hành hồ sơ thuộc cơ sở; quản lý sản phẩm của cơ sở | Cần scope/whitelist, ví đúng và quyền tại backend |
| HOLDER — bệnh nhân | eKYC, nhận/xem/tải hồ sơ của mình, cấp/thu hồi quyền bác sĩ | Phát hành cho bệnh nhân cần APPROVED và ví; cấp/thu hồi on-chain cần ETH test |
| HOLDER — bác sĩ | Nhận chứng chỉ; truy cập hồ sơ được chia sẻ khi quyền còn hiệu lực | Profile bác sĩ không tự biến tài khoản thành ISSUER |
| MANAGER | Xem metadata/audit theo phạm vi, đình chỉ hồ sơ đủ điều kiện | Không mặc nhiên được tải toàn bộ nội dung bệnh án |
| Người xác minh công khai | Kiểm tra ID/hash/trạng thái | Không phải role JWT thứ năm; không chỉnh sửa và không tải hồ sơ |

RBAC kiểm tra role; các điều kiện ABAC/ownership kiểm tra cơ sở, chủ hồ sơ, trạng thái và thời hạn quyền. Ẩn nút frontend không thay thế kiểm tra backend.

### 2.1. Chức năng nào cần ví, AI và gas?

| Chức năng | Cần ví/gas? | Cần AI? |
|---|---|---|
| Đăng nhập, sửa thông tin, đổi mật khẩu | Không | Không |
| CRUD/import/export sản phẩm | Không | Không |
| OCR nhãn/điền form/tìm theo chữ trong ảnh | Không | Có |
| Tìm bao bì | Không | Có; cần ảnh mẫu/descriptor |
| eKYC ảnh thẻ và selfie | Gửi/xét không tạo giao dịch | Có; duyệt và liên kết ví là hai việc riêng |
| Thực hành khuôn mặt 24 bước | Không | Python/OpenCV; đối chiếu cần face_recognition (ngưỡng 0.55) |
| Tạo tệp mã hóa/lưu Pinata | Chưa nhất thiết có transaction ở bước upload | Không |
| Ký phát hành hồ sơ | Ví ISSUER, gas | Không gọi AI để quyết định phát hành |
| Gán scope, cấp/gỡ whitelist | Ví ADMIN, gas | Không |
| Cấp/thu hồi quyền bác sĩ | Ví chủ hồ sơ, gas | Không |
| Đình chỉ | Ví MANAGER đúng scope, gas | Không |
| Đọc/xác minh/tải/đối soát tx đã gửi | Không gửi transaction mới | Không |
| Lab RBAC/ABAC | Không | Không |

Pinata/RPC vẫn có hạn mức hoặc phí dịch vụ ngoài gas. Đọc/tải không có gas không đồng nghĩa mọi hạ tầng miễn phí vô hạn.

### 2.2. Luồng chia sẻ hồ sơ

1. ISSUER tạo bệnh án cho HOLDER hợp lệ và ký phát hành thành công.
2. Bệnh nhân mở hồ sơ của mình, chọn bác sĩ (HOLDER profile DOCTOR, có ví) và thời hạn.
3. MetaMask chọn đúng ví bệnh nhân trên Sepolia → ký cấp quyền → chờ confirm.
4. Bác sĩ đăng nhập, mở hồ sơ trong thời hạn và tải nếu kiểm tra backend/on-chain cho phép.
5. Bệnh nhân có thể ký thu hồi trước hạn; quyền hết hạn/thu hồi chặn truy cập về sau, không xóa bản PDF bác sĩ đã tải trước đó.

Liên kết ví không tự cấp quyền, và thay đổi role/profile không tự tạo consent on-chain.

## 3. Kiến trúc và công nghệ

```text
Trình duyệt React + MetaMask
          │ API / cookie / CSRF
          ▼
Backend Node.js / Express ─── PostgreSQL
          │                  users, sessions, records, products, audit outbox...
          ├── Redis/BullMQ ── Worker ── FastAPI OCR/face
          ├── FastAPI xử lý ảnh/CSV đồng bộ ở các endpoint tương ứng
          ├── AES-GCM ── IPFS local / Pinata (bản mã)
          ├── RPC Ethereum Sepolia (kiểm tra/đối soát)
          └── Audit outbox ── Worker ── Cassandra

Frontend yêu cầu MetaMask ký giao dịch, backend xác minh kết quả.
```

| Thành phần | Công nghệ |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind/CSS, ethers v6 |
| Backend | Node.js 22, Express, Sequelize, PostgreSQL 16, Zod |
| Worker | BullMQ và Redis 7 |
| AI/API Python | FastAPI, EasyOCR/PyTorch, face-recognition/dlib, OpenCV, NumPy, Pandas |
| Blockchain | Solidity, Hardhat, contract MedicalRecordRegistry V4, Sepolia chain ID 11155111 |
| Lưu trữ | IPFS Kubo/Pinata cho tệp mã hóa; Cassandra 4.1 cho audit |
| Triển khai | Docker Compose, Nginx; Cassandra một node mặc định |

Phần AI dùng model đã huấn luyện sẵn, không tự huấn luyện model OCR/khuôn mặt trong project. OpenCV chủ yếu cung cấp phép xử lý ảnh, code project tổ chức quy trình và tích hợp nghiệp vụ.

Các bảng nghiệp vụ chính: `organizations`, `users`, `profiles`, `sessions`, `records`, `clinical_entries`, `consents`, `ekyc_jobs`, `audit_outbox`, `chain_operations`, `wallet_challenges`, `medical_products`, `product_package_images`. Migration có bảng theo dõi riêng; Cassandra có keyspace/bảng audit riêng.

## 4. Cấu trúc mã nguồn

### 4.1. Cây thư mục nguồn

Cây dưới liệt kê các file nguồn backend/frontend/Python/contract/script/test của bản đang bàn giao. Không liệt kê dependency đã cài, output build, model, cache, file bí mật hoặc toàn bộ báo cáo/ảnh lịch sử trong docs. Nếu clone bản cũ chưa có seed-test-data, cần cập nhật bộ seed ngày04/12 trước khi dùng mục seed.

```text
medical-ledger/
├── backend/
│   ├── migrations/
│   │   ├── 001-initial.cjs
│   │   ├── 002-audit-context.cjs
│   │   ├── 003-record-network.cjs
│   │   ├── 004-wallet-challenges.cjs
│   │   ├── 005-medical-products.cjs
│   │   ├── 006-product-package-images.cjs
│   │   └── 007-audit-integrity.cjs
│   ├── src/
│   │   ├── config/
│   │   │   ├── db.js
│   │   │   ├── env.js
│   │   │   ├── migrate.js
│   │   │   └── seed.js
│   │   ├── jobs/
│   │   │   └── worker.js
│   │   ├── middlewares/
│   │   │   └── security.js
│   │   ├── modules/
│   │   │   ├── audit/
│   │   │   │   ├── checkpoint.js
│   │   │   │   ├── controller.js
│   │   │   │   ├── repository.js
│   │   │   │   ├── routes.js
│   │   │   │   └── service.js
│   │   │   ├── auth/
│   │   │   │   ├── controller.js
│   │   │   │   ├── repository.js
│   │   │   │   ├── routes.js
│   │   │   │   ├── service.js
│   │   │   │   ├── validation.js
│   │   │   │   └── wallet.js
│   │   │   ├── blockchain/
│   │   │   │   ├── controller.js
│   │   │   │   ├── repository.js
│   │   │   │   ├── routes.js
│   │   │   │   ├── service.js
│   │   │   │   └── validation.js
│   │   │   ├── consent/
│   │   │   │   ├── controller.js
│   │   │   │   ├── repository.js
│   │   │   │   ├── routes.js
│   │   │   │   ├── service.js
│   │   │   │   └── validation.js
│   │   │   ├── demo-authorization/
│   │   │   │   ├── business-products.js
│   │   │   │   └── routes.js
│   │   │   ├── doctors/
│   │   │   │   ├── controller.js
│   │   │   │   ├── repository.js
│   │   │   │   ├── routes.js
│   │   │   │   ├── service.js
│   │   │   │   └── validation.js
│   │   │   ├── ekyc/
│   │   │   │   ├── controller.js
│   │   │   │   ├── decision.js
│   │   │   │   ├── repository.js
│   │   │   │   ├── routes.js
│   │   │   │   ├── service.js
│   │   │   │   ├── settle.js
│   │   │   │   └── validation.js
│   │   │   ├── hospitals/
│   │   │   │   ├── controller.js
│   │   │   │   ├── repository.js
│   │   │   │   ├── routes.js
│   │   │   │   ├── service.js
│   │   │   │   └── validation.js
│   │   │   ├── laboratories/
│   │   │   │   ├── controller.js
│   │   │   │   ├── image-routes.js
│   │   │   │   ├── routes.js
│   │   │   │   └── service.js
│   │   │   ├── medical-records/
│   │   │   │   ├── controller.js
│   │   │   │   ├── repository.js
│   │   │   │   ├── routes.js
│   │   │   │   ├── service.js
│   │   │   │   └── validation.js
│   │   │   ├── patients/
│   │   │   │   ├── controller.js
│   │   │   │   ├── repository.js
│   │   │   │   ├── routes.js
│   │   │   │   ├── service.js
│   │   │   │   └── validation.js
│   │   │   ├── prescriptions/
│   │   │   │   ├── controller.js
│   │   │   │   ├── routes.js
│   │   │   │   └── service.js
│   │   │   ├── products/
│   │   │   │   ├── image-match.js
│   │   │   │   ├── image-search.js
│   │   │   │   ├── package-images.js
│   │   │   │   ├── package-match.js
│   │   │   │   ├── routes.js
│   │   │   │   ├── service.js
│   │   │   │   ├── transfer.js
│   │   │   │   └── validation.js
│   │   │   ├── users/
│   │   │   │   ├── controller.js
│   │   │   │   ├── repository.js
│   │   │   │   ├── routes.js
│   │   │   │   ├── service.js
│   │   │   │   └── validation.js
│   │   │   └── verification/
│   │   │       ├── controller.js
│   │   │       ├── repository.js
│   │   │       ├── routes.js
│   │   │       ├── service.js
│   │   │       └── validation.js
│   │   ├── services/
│   │   │   ├── audit-signature.js
│   │   │   ├── audit.js
│   │   │   ├── blockchain.js
│   │   │   ├── crypto.js
│   │   │   ├── delegated-receipt.js
│   │   │   ├── health.js
│   │   │   ├── ipfs.js
│   │   │   ├── network.js
│   │   │   ├── queue.js
│   │   │   ├── record-commitment.js
│   │   │   └── request-context.js
│   │   ├── utils/
│   │   │   ├── errors.js
│   │   │   └── messages.js
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   │   ├── fixtures/
│   │   │   └── sepolia-delegated-revoke.json
│   │   ├── accounts.integration.test.js
│   │   ├── api.integration.test.js
│   │   ├── audit-signature.test.js
│   │   ├── crypto.test.js
│   │   ├── delegated-receipt.test.js
│   │   ├── demo-authorization-boundary.test.js
│   │   ├── demo-authorization.test.js
│   │   ├── demo-business-products-postgres.test.js
│   │   ├── demo-business-products.test.js
│   │   ├── ekyc-decision.test.js
│   │   ├── errors.test.js
│   │   ├── image-lab.integration.test.js
│   │   ├── network.test.js
│   │   ├── package-match.test.js
│   │   ├── pinata.test.js
│   │   ├── product-image-match.test.js
│   │   ├── products.integration.test.js
│   │   ├── products.test.js
│   │   ├── record-commitment.test.js
│   │   ├── seed-test-data.test.js
│   │   └── validation.test.js
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── WorkspaceLayout.tsx
│   │   │   ├── navigation.ts
│   │   │   ├── theme.css
│   │   │   └── workspace.css
│   │   ├── components/
│   │   │   ├── Notifications.tsx
│   │   │   ├── ProtectedRoute.tsx
│   │   │   └── UI.tsx
│   │   ├── features/
│   │   │   ├── admin/
│   │   │   │   └── Admin.tsx
│   │   │   ├── assistant/
│   │   │   │   ├── Assistant.tsx
│   │   │   │   ├── guidance.ts
│   │   │   │   └── record-lookup.ts
│   │   │   ├── audit/
│   │   │   │   └── Audit.tsx
│   │   │   ├── auth/
│   │   │   │   ├── AccountProfile.tsx
│   │   │   │   ├── ChangePassword.tsx
│   │   │   │   ├── LinkWallet.tsx
│   │   │   │   ├── Login.tsx
│   │   │   │   └── Session.tsx
│   │   │   ├── authorization-lab/
│   │   │   │   └── AuthorizationLab.tsx
│   │   │   ├── blockchain/
│   │   │   │   ├── Transactions.tsx
│   │   │   │   └── wallet.ts
│   │   │   ├── dashboard/
│   │   │   │   └── Dashboard.tsx
│   │   │   ├── ekyc/
│   │   │   │   └── Ekyc.tsx
│   │   │   ├── image-lab/
│   │   │   │   └── ImageLab.tsx
│   │   │   ├── laboratories/
│   │   │   │   └── Laboratories.tsx
│   │   │   ├── products/
│   │   │   │   ├── PackageImages.tsx
│   │   │   │   ├── ProductImageSearch.tsx
│   │   │   │   └── Products.tsx
│   │   │   ├── records/
│   │   │   │   ├── Records.tsx
│   │   │   │   └── exam-pdf.ts
│   │   │   └── verification/
│   │   │       └── Verify.tsx
│   │   ├── services/
│   │   │   ├── api.ts
│   │   │   └── messages.ts
│   │   ├── main.tsx
│   │   ├── style.css
│   │   ├── vite-env.d.ts
│   │   └── workspace.css
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.cjs
│   ├── tailwind.config.cjs
│   ├── tsconfig.json
│   └── vite.config.ts
├── ai_medical_service/
│   ├── tests/
│   │   ├── test_identity_fields.py
│   │   ├── test_image_lab.py
│   │   ├── test_package_search.py
│   │   ├── test_product_ocr.py
│   │   ├── test_product_search.py
│   │   └── test_service.py
│   ├── csv_service.py
│   ├── diagnose_identity.py
│   ├── face_processing.py
│   ├── identity.py
│   ├── identity_fields.py
│   ├── image_lab.py
│   ├── image_steps.py
│   ├── imaging.py
│   ├── main.py
│   ├── package_search.py
│   ├── product_ocr.py
│   ├── product_search.py
│   └── requirements.txt
├── contracts/
│   ├── contracts/
│   │   └── MedicalRecordRegistry.sol
│   ├── scripts/
│   │   └── deploy.cjs
│   ├── test/
│   │   ├── gas-report.cjs
│   │   └── registry.cjs
│   ├── hardhat.config.cjs
│   └── package.json
├── docker/
│   ├── ai.Dockerfile
│   ├── cassandra-start.sh
│   ├── frontend.dev.Dockerfile
│   ├── frontend.Dockerfile
│   ├── nginx.conf
│   └── node.Dockerfile
├── scripts/
│   ├── adopt-audit-history.mjs
│   ├── batch_lab_sync.py
│   ├── bootstrap-admin.mjs
│   ├── demo-scenario.mjs
│   ├── deploy-local.cjs
│   ├── deploy-sepolia.mjs
│   ├── init-audit-cluster.mjs
│   ├── init.mjs
│   ├── medical.ps1
│   ├── medical.sh
│   ├── nightly.py
│   ├── nightly.sh
│   ├── ops.py
│   ├── reset-demo.mjs
│   ├── run-ai.mjs
│   ├── schedule-backup.ps1
│   ├── seed-products.mjs
│   ├── seed-test-data.mjs
│   ├── test-accounts.mjs
│   ├── test-ai-pipeline.mjs
│   ├── test-backup.mjs
│   ├── test-batch.mjs
│   ├── test-cassandra.mjs
│   ├── test-image-lab.mjs
│   ├── test-integration.mjs
│   ├── test-products.mjs
│   ├── test-sql-injection.mjs
│   └── upgrade-security.mjs
├── tests/
│   ├── accounts-ui/
│   │   └── profile.spec.ts
│   ├── authorization-lab-ui/
│   │   └── authorization-lab.spec.ts
│   ├── ekyc-ui/
│   │   ├── ekyc.spec.ts
│   │   └── identity-result.spec.ts
│   ├── fixtures/
│   │   ├── demo.pdf
│   │   └── lab.csv
│   ├── image-lab-ui/
│   │   ├── fixtures/
│   │   │   ├── catalog.json
│   │   │   └── results.json
│   │   └── image-lab.spec.ts
│   ├── package-ui/
│   │   ├── fixtures/
│   │   │   └── packages.json
│   │   ├── form-image.spec.ts
│   │   ├── packages.spec.ts
│   │   └── security-requirements.spec.ts
│   ├── product-search-ui/
│   │   ├── fixtures/
│   │   │   └── analysis.json
│   │   └── search.spec.ts
│   ├── products-ui/
│   │   ├── products.spec.ts
│   │   └── sidebar.spec.ts
│   ├── ui/
│   │   └── main.spec.ts
│   └── upgrade-ui/
│       └── account.spec.ts
├── docs/
│   ├── openapi.json                 # Hợp đồng API, backend đọc khi khởi tạo
│   ├── seed-test-data/              # Tài khoản/sản phẩm, ảnh/PDF/CSV tổng hợp
│   ├── face-lab/                    # Hướng dẫn 24 bước khuôn mặt và kiểm thử
│   ├── demo-authorization/          # Lab phân quyền, helper Console
│   ├── delegated-receipt/           # Đối soát giao dịch ủy quyền
│   └── ...                         # Kiến trúc, bảo mật, kết quả test và tài liệu lịch sử
├── .dockerignore
├── .env.example
├── .env.local.example
├── .env.sepolia-deploy.example
├── .gitignore
├── README.md
├── docker-compose.audit-cluster.yml
├── docker-compose.local.yml
├── docker-compose.dev.yml
├── docker-compose.yml
├── package-lock.json
├── package.json
├── playwright.accounts.config.ts
├── playwright.authorization-lab.config.ts
├── playwright.config.ts
├── playwright.ekyc.config.ts
├── playwright.image-lab-regression.config.ts
├── playwright.image-lab.config.ts
├── playwright.packages.config.ts
├── playwright.product-search.config.ts
├── playwright.products.config.ts
├── playwright.upgrade.config.ts
└── demo-input/ và demo-output/     # Tạo khi demo; báo cáo mật khẩu không commit
```

### 4.2. Quy ước module backend

| Tên file | Vai trò |
|---|---|
| `routes.js` | Đường dẫn HTTP, middleware role, upload và validation |
| `controller.js` | Nhận request, gọi service, trả response |
| `service.js` | Quy tắc nghiệp vụ, kiểm tra quyền theo dữ liệu và transaction |
| `repository.js` | Xuất model/điểm truy cập dữ liệu; nhiều nơi chỉ là lớp mỏng |
| `validation.js` | Schema đầu vào bằng Zod |

Không phải module nào cũng có đủ5file. `app.js` gắn authentication/CSRF và router; `server.js` khởi động API; `jobs/worker.js` xử lý nền, không phải một trang web. Các lớp không tự tạo cơ chế bảo mật nếu đường gọi bỏ qua kiểm tra service.

### 4.3. Backend: chức năng nằm ở đâu?

Tất cả đường dẫn dưới nằm trong `backend/src/`.

| Module/file | Chức năng |
|---|---|
| `modules/auth/` | Đăng nhập, refresh, logout, thông tin phiên, đổi mật khẩu |
| `modules/auth/wallet.js` | Challenge ký liên kết ví, kiểm tra và cập nhật liên kết |
| `modules/users/` | ADMIN tạo/xem/sửa/khóa tài khoản, cập nhật hồ sơ cá nhân theo quyền |
| `modules/hospitals/` | Quản lý cơ sở y tế; không đồng nghĩa đã gán scope on-chain |
| `modules/medical-records/` | Tạo/list/detail/file, kiểm tra truy cập, mã hóa/upload và các entry của hồ sơ |
| `modules/blockchain/service.js` | Chuẩn bị operation ISSUE/GRANT/REVOKE/INVALIDATE/SCOPE/WHITELIST; confirm theo quyền |
| `modules/consent/` | Xem quyền truy cập và thời hạn; thay đổi on-chain qua blockchain operations |
| `modules/verification/` | Xác minh công khai ID/hash, trả dữ liệu đã giới hạn |
| `modules/ekyc/` | Nhận yêu cầu định danh, xem trạng thái, xét duyệt và cập nhật kết quả |
| `modules/ekyc/decision.js` | Quy tắc đối chiếu thông tin, mặt và quyết định hỗ trợ |
| `modules/ekyc/settle.js` | Hoàn tất job, cập nhật trạng thái, xử lý số lần thất bại |
| `modules/doctors/` | Profile/chứng chỉ bác sĩ theo quy tắc nghiệp vụ |
| `modules/patients/` | Thông tin bệnh nhân theo quyền |
| `modules/prescriptions/` | Đọc dữ liệu đơn thuốc của hồ sơ được phép truy cập |
| `modules/laboratories/` | Làm sạch CSV, proxy xử lý ảnh/X-quang và API thực hành khuôn mặt |
| `modules/products/service.js` | CRUD, phân trang, tìm chữ, copy/bulk và phạm vi cơ sở |
| `modules/products/transfer.js` | Import, kiểm tra hàng dữ liệu, xuất CSV |
| `modules/products/image-search.js` | Lấy sản phẩm đúng phạm vi, điều phối OCR và xếp hạng theo chữ |
| `modules/products/image-match.js` | Chuẩn hóa/so tên, hàm lượng và chấm điểm gợi ý từ OCR |
| `modules/products/package-images.js` | Lưu preview/descriptor ảnh mẫu, điều phối tìm bao bì |
| `modules/products/package-match.js` | Schema descriptor và điểm tương đồng HSV/ORB/dHash |
| `modules/audit/` | Tra cứu audit, integrity/checkpoint theo quyền |
| `modules/demo-authorization/` | Lab phân quyền RBAC/ABAC (`business-products.js` cho giao diện ghi bảng `medical_products` thật và `routes.js` cho sandbox RAM) |
| `services/crypto.js` | AES-GCM, AAD, SHA-256 và kiểm tra giải mã |
| `services/ipfs.js` | Adapter IPFS/Pinata, upload/đọc bản mã và health |
| `services/blockchain.js` | ABI, provider, chain health, kiểm tra receipt và canonical block |
| `services/delegated-receipt.js` | Kiểm tra wrapper single-call Sepolia được hỗ trợ |
| `services/record-commitment.js` | Commitment hồ sơ mới và tương thích dữ liệu cũ |
| `services/network.js` | Ví hợp lệ, chặn ví Hardhat công khai trên Sepolia, khớp mạng hồ sơ |
| `services/audit.js`, `audit-signature.js` | Ghi outbox/ký sự kiện, chuyển sang Cassandra, đối chiếu |
| `services/queue.js` | Redis và BullMQ cho eKYC |
| `services/health.js` | Kiểm tra các dịch vụ phụ thuộc |
| `middlewares/security.js` | JWT/session, CSRF, Origin, role và validation |
| `utils/errors.js`, `messages.js` | Chuẩn hóa lỗi, thông báo người dùng và requestId |
| `config/db.js`, `env.js` | Model và đọc/kiểm tra cấu hình |
| `config/migrate.js` | Áp dụng migration có theo dõi; không tạo user demo |
| `config/seed.js` | Seed local có guard; không phải seed test Sepolia mới |

### 4.4. Python: phân biệt đúng bốn luồng ảnh

| File trong `ai_medical_service/` | Vai trò |
|---|---|
| `main.py` | FastAPI, token nội bộ, kiểm tra upload và endpoint |
| `identity.py` | OCR và đặc trưng khuôn mặt của luồng eKYC |
| `identity_fields.py` | Chuẩn hóa/trích xuất mã thẻ, họ tên, ngày sinh từ kết quả OCR |
| `diagnose_identity.py` | Công cụ chẩn đoán thử OCR/field; không tự duyệt tài khoản |
| `imaging.py` | Decode/kiểm tra ảnh và pipeline hỗ trợ quan sát X-quang |
| `face_processing.py` | Thuật toán thực hành: tiền xử lý, phát hiện mặt, căn chỉnh 192 × 192, vector 128 chiều và đối chiếu ngưỡng 0.55 |
| `image_lab.py` | Tạo đúng 24 thẻ ảnh/thông tin của trang thực hành khuôn mặt; không tự ghi eKYC |
| `image_steps.py` | Helper fit/PNG/metadata còn dùng bởi OCR/tìm bao bì |
| `product_ocr.py` | OCR nhãn để hỗ trợ điền thông tin sản phẩm |
| `product_search.py` | Các biến thể tiền xử lý/OCR phục vụ tìm sản phẩm theo chữ trong ảnh |
| `package_search.py` | Trích descriptor màu HSV, ORB và dHash, preview bao bì |
| `csv_service.py` | Pandas kiểm tra và làm sạch CSV |
| `requirements.txt` | Dependency AI; phải giữ trên Git và trong Docker build context |

`identity.py` không gọi `face_processing.py` ở bản hiện tại. Cả hai dùng model có sẵn nhưng detector/luồng khác nhau; không nói trang thực hành thay thế eKYC. `face_processing.py` nhận module recognition qua hàm encode_face; import có điều kiện ở image_lab khi cần đối chiếu hai ảnh.

### 4.5. Frontend: màn hình và mã nguồn

| Route | File trong `frontend/src/` | Đối tượng |
|---|---|---|
| `/login` | `features/auth/Login.tsx` | Người dùng đăng nhập |
| `/` | `features/dashboard/Dashboard.tsx` | Tài khoản đã đăng nhập |
| `/account/profile` | `features/auth/AccountProfile.tsx` | Thông tin cá nhân |
| `/account/password` | `features/auth/ChangePassword.tsx` | Đổi mật khẩu |
| `/account/wallet` | `features/auth/LinkWallet.tsx` | Liên kết/kiểm tra ví |
| `/admin` | `features/admin/Admin.tsx` | ADMIN |
| `/records`, `/records/:id` | `features/records/Records.tsx`, `exam-pdf.ts` | `ISSUER`, `HOLDER`, `MANAGER` theo quyền backend; tạo PDF kết quả khám trên trình duyệt |
| `/products` | `features/products/Products.tsx` | ADMIN/ISSUER |
| Trong trang sản phẩm | `features/products/ProductImageSearch.tsx` | Ảnh/chữ OCR để tìm |
| Trong trang sản phẩm | `features/products/PackageImages.tsx` | Ảnh mẫu và tìm bao bì |
| `/ekyc` | `features/ekyc/Ekyc.tsx` | HOLDER gửi (selfie tùy chọn), ADMIN xem/xét |
| `/transactions` | `features/blockchain/Transactions.tsx` | Yêu cầu/giao dịch của tài khoản |
| `/laboratories` | `features/laboratories/Laboratories.tsx` | ISSUER, CSV và X-quang |
| `/image-lab` | `features/image-lab/ImageLab.tsx` | Các role đã đăng nhập, 24 bước xử lý khuôn mặt |
| `/authorization-lab` | `features/authorization-lab/AuthorizationLab.tsx` | Các role đã đăng nhập (khi bật `DEMO_AUTHZ_ENABLED=true`) |
| `/assistant` (widget nổi) | `features/assistant/Assistant.tsx`, `guidance.ts`, `record-lookup.ts` | Các role đã đăng nhập; hướng dẫn, tra cứu hồ sơ/sản phẩm |
| `/audit` | `features/audit/Audit.tsx` | ADMIN/MANAGER theo phạm vi |
| `/verify` | `features/verification/Verify.tsx` | Công khai |

- `main.tsx`: định tuyến chính; `app/WorkspaceLayout.tsx` & `app/navigation.ts`: layout/menu theo vai trò; `ProtectedRoute.tsx`: chặn route phía frontend.
- `features/auth/Session.tsx`: trạng thái phiên/refresh phía client.
- `features/blockchain/wallet.ts`: yêu cầu MetaMask ký, lưu ID giao dịch đang chờ và gọi confirm; không lưu private key.
- `services/api.ts`: gửi request, cookie/CSRF và tải file; `services/messages.ts`: lỗi thân thiện.
- `style.css`: giao diện; `components/UI.tsx`: thành phần dùng chung.

### 4.6. Migration và cấu trúc lưu trữ

| Migration | Mục đích |
|---|---|
| `001-initial.cjs` | Schema nghiệp vụ nền ban đầu |
| `002-audit-context.cjs` | Ngữ cảnh audit |
| `003-record-network.cjs` | Thông tin mạng/phiên bản hồ sơ |
| `004-wallet-challenges.cjs` | Challenge liên kết ví |
| `005-medical-products.cjs` | Sản phẩm y tế |
| `006-product-package-images.cjs` | Preview/descriptor bao bì |
| `007-audit-integrity.cjs` | Hash/chữ ký audit và trigger bảo vệ nội dung |

PostgreSQL lưu tài khoản/metadata/session/sản phẩm/consent/cache giao dịch và outbox; không lưu bản PDF bệnh án rõ. `profiles.data` chứa dữ liệu nghiệp vụ theo schema hiện tại, không có nghĩa mọi field SQL đều được AES hóa. IPFS/Pinata giữ bản mã tệp. Preview ảnh sản phẩm là ảnh mẫu không phải bệnh án mã hóa. Cassandra giữ sự kiện audit đồng bộ; Sepolia giữ trạng thái và thông tin on-chain có thể quan sát công khai.

### 4.7. Các script cần biết

| Script | Mục đích/điều kiện |
|---|---|
| `bootstrap-admin.mjs` | Tạo ADMIN cho DB mới, ví trùng deployer; giữ mật khẩu cũ khi admin đã có |
| `deploy-sepolia.mjs` | Deploy contract test qua file bí mật riêng; không phải lệnh mở máy mỗi ngày |
| `deploy-local.cjs` | Triển khai local trong Compose, không dùng nhầm đường dẫn container trên host |
| `run-ai.mjs` | Đọc .env, chọn Python venv/Conda và mở Uvicorn |
| `seed-products.mjs` | Thêm50sản phẩm cho ISSUER được chọn, không tự tạo tài khoản/ví |
| `seed-test-data.mjs` | Bộ test04/12:8tài khoản,2cơ sở,100sản phẩm, ảnh mẫu; không gán ví/approve/chain |
| `batch_lab_sync.py` | Chuẩn bị hồ sơ từ CSV qua API, chưa tự ký transaction |
| `upgrade-security.mjs` | Bổ sung audit key và tùy chọn cluster, không thay khóa hợp lệ hiện có |
| `adopt-audit-history.mjs` | Tiếp nhận lịch sử chưa ký sau quyết định tin cậy; không tự chứng minh quá khứ |
| `ops.py` | Điều khiển Compose, backup/restore/retention |
| `nightly.py`, `nightly.sh` | Cửa sổ backup định kỳ khi được cấu hình |
| `schedule-backup.ps1` | Đăng ký lịch Windows khi được gọi có chủ đích |
| `medical.ps1`, `medical.sh` | Entry tiện ích vận hành |
| `init-audit-cluster.mjs` | Khởi tạo schema/role cụm Cassandra tùy chọn |
| `reset-demo.mjs` | Reset môi trường demo dùng tên riêng; không dùng để sửa lỗi ứng dụng thường |
| `test-*.mjs` | Kiểm thử chuyên biệt; đọc điều kiện để không chạy lên DB đang dùng |

## 5. Cấu hình môi trường

### 5.1. Lấy code

```powershell
git clone URL_REPOSITORY_THAT medical-ledger
cd medical-ledger
```

Thay URL mẫu bằng repository nhóm. Chọn đúng branch/commit được bàn giao. Clone không tải database, tài khoản, khóa AES, model OCR hoặc volume từ máy thành viên khác.

### 5.2. Tạo file cấu hình

PowerShell ở gốc project:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

Điền các trường trong mẫu. Với môi trường mới, mỗi bí mật cần giá trị riêng. Có thể dùng PowerShell tạo chuỗi hex 32 byte, không cần cài Node trên host:

```powershell
function New-HexSecret {
  $buffer = New-Object byte[] 32
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($buffer)
  $rng.Dispose()
  ([BitConverter]::ToString($buffer)).Replace("-", "").ToLower()
}
New-HexSecret
```

Gọi lại để sinh từng khóa riêng. Trên Linux/macOS có thể dùng `openssl rand -hex 32`.

| Biến | Ý nghĩa/cách điền |
|---|---|
| `POSTGRES_USER`, `POSTGRES_DB` | Ví dụ `medical` / `medical` |
| `POSTGRES_PASSWORD` | Mật khẩu mới; dùng cùng giá trị trong DATABASE_URL |
| `DATABASE_URL` | `postgres://medical:MAT_KHAU@localhost:5432/medical`; Compose ghi đè host nội bộ cho container |
| `JWT_SECRET` | Chuỗi bí mật ít nhất 32 ký tự |
| `ENCRYPTION_KEYS` | JSON như `{"v1":"KHOA_AES_64_HEX"}`; thay placeholder bằng đúng 64 ký tự hex |
| `ACTIVE_KEY_ID` | Ví dụ `v1`, phải có trong keyring |
| `AI_SERVICE_TOKEN` | Bí mật dùng chung backend/worker và dịch vụ AI |
| `AUDIT_SIGNING_KEY` | Khóa HMAC đúng 64 ký tự hex |
| `APP_ORIGIN` | `http://localhost:5173` khi demo local |
| `COOKIE_SECURE` | `false` cho localhost HTTP; triển khai HTTPS cần cấu hình tương ứng |
| `SEPOLIA_RPC_URL` | RPC HTTPS Sepolia thật, ví dụ endpoint của tài khoản Alchemy |
| `CHAIN_ID` | `11155111` |
| `CONTRACT_ADDRESS` | Contract V4 đã deploy, không phải ví admin hoặc txHash |
| `CHAIN_CONFIRMATIONS` | Ví dụ `2` |
| `STORAGE_PROVIDER` | `pinata` hoặc `local` |
| `PINATA_JWT` | JWT API có quyền pinFileToIPFS; không thêm chữ Bearer |
| `PINATA_GATEWAY_URL` | HTTPS gateway riêng, không thêm `/ipfs` hoặc CID |
| `DEMO_MODE` | `false` trên Sepolia; không phải cờ demo phân quyền |
| `OCR_ALLOW_DOWNLOAD` | `true` khi cần tải model lần đầu, có Internet |
| `EKYC_AUTO_APPROVE` | Giữ `false` cho luồng duyệt mặc định |
| `AUDIT_AUTO_SCHEMA` | `true` cho cấu hình Cassandra một node mặc định |
| `DEMO_AUTHZ_ENABLED` | `false` khi không demo lab |
| `DEMO_AUTHZ_ENFORCED` | `true` mặc định bảo vệ lab |

Không để `GENERATE_ME` hoặc địa chỉ placeholder. Giữ nguyên các biến khác trong mẫu. Không sinh khóa mới khi khôi phục DB cũ: phải có keyring/AUDIT_SIGNING_KEY tương ứng. Không chụp hoặc gửi `.env` có bí mật.

Pinata dùng gateway riêng có thể cấu hình như sau:

```dotenv
STORAGE_PROVIDER=pinata
PINATA_JWT=JWT_THAT_CUA_BAN
PINATA_GATEWAY_URL=https://TEN_GATEWAY.mypinata.cloud
```

Nếu chưa có Pinata, chọn `STORAGE_PROVIDER=local`, giữ `IPFS_API=http://localhost:5001`. Đổi provider không chuyển file cũ. Giữ IPFS cũ nếu hồ sơ cũ trỏ tới lưu trữ local.

## 6. Chạy bằng Docker

### Yêu cầu

- Git và Docker Desktop đang chạy Linux containers; hoặc Docker Engine + Compose tương thích.
- Đủ RAM/dung lượng cho Cassandra, PyTorch/model và image; không có một mức RAM cố định bảo đảm mọi máy.
- Internet để tải/build và truy cập Sepolia/Pinata.
- Chrome/MetaMask khi ký blockchain. Docker Desktop có thể dùng WSL 2, nhưng không cần tự cài toàn bộ dịch vụ vào Ubuntu.

### Dung lượng và RAM

Máy demo của người vận hành đã ghi nhận khoảng **30GB** để chạy đầy đủ. Con số phụ thuộc cách đo (`docker system df` có thể khác dung lượng VHDX), phiên bản package, cache và dữ liệu. Đây không phải kích thước mã nguồn.

Để cài/build trên máy mới nên dự trù **45–60GB dung lượng trống ở ổ lưu Docker**, gồm khoảng trống build/cập nhật và dữ liệu; đây là dự phòng, không nói ứng dụng chắc chắn chiếm60GB. Không Docker cũng có thể cần hàng chục GB do Node/Python/model/DB; nên chuẩn bị35–40GB trống, WSL khoảng45–50GB tùy bản cài. Backup tính riêng. RAM vật lý16GB là mức khuyến nghị cho demo đủ dịch vụ một node; máy8GB có thể thiếu/chậm. Chưa đo cài sạch mọi cấu hình.

### 6.1. Khởi động lần đầu

Sau khi cấu hình `.env`:

```powershell
docker version
docker compose version
docker compose up -d --build
docker compose ps -a
```

Compose tự chạy migration trước backend. **Không tự chạy seed hoặc bootstrap ADMIN trên Sepolia.** `migrate: Exited (0)` là bình thường; các dịch vụ khác cần Up/healthy, frontend có thể health starting một lúc.

### 6.2. Tạo ADMIN cho DB mới

Thêm vào `.env`:

```dotenv
ADMIN_EMAIL=admin@example.com
ADMIN_NAME=Quan tri he thong
ADMIN_PASSWORD=MAT_KHAU_RIENG_IT_NHAT_12_KY_TU
ADMIN_WALLET=0xVI_DEPLOYER_CUA_CONTRACT
```

Ví này phải là `sysAdmin` của contract đang cấu hình. Thành viên không có ví admin của nhóm cần phối hợp người giữ ví hoặc dựng contract test riêng; không chia sẻ seed phrase/private key.

```powershell
docker compose up -d --no-deps --force-recreate backend worker
docker compose exec -T backend node scripts/bootstrap-admin.mjs
```

Bootstrap yêu cầu DB mới/rỗng hoặc admin hiện có khớp; không ghi đè mật khẩu của admin cũ. Nếu dùng backup, đăng nhập tài khoản đã khôi phục, không seed để thay dữ liệu.

### 6.3. Địa chỉ truy cập

| Dịch vụ | Địa chỉ |
|---|---|
| Web | http://localhost:5173 |
| API liveness | http://localhost:3000/health/live |
| Swagger | http://localhost:3000/api-docs |
| OpenAPI | http://localhost:3000/api/v1/openapi.json |

AI trong Compose không publish cổng 8000 ra host mặc định. Các cổng database/IPFS bind loopback; frontend được phục vụ bằng Nginx.

```powershell
docker compose logs --tail=80 backend worker migrate
docker compose logs --tail=80 ai
```

### 6.4. Dừng/mở lại

```powershell
docker compose stop
# Mở Docker Desktop trước rồi chạy lại container đã có:
docker compose start
```

Nếu không còn container hoặc cần áp dụng thay đổi, dùng `docker compose up -d`. Không dùng `down -v` để tắt máy vì lệnh đó xóa volume. Giữ đúng project name để không vô tình tạo bộ volume khác.

### 6.5. Deploy contract riêng — chỉ khi cần

Không deploy lại chỉ vì nâng cấp code hoặc đổi máy. Nếu đã có contract nhóm, giữ địa chỉ đó. Để có môi trường độc lập, dùng ví test riêng có SepoliaETH, Node 22 và dependency Node:

```powershell
npm.cmd ci
if (!(Test-Path .env.sepolia-deploy)) { Copy-Item .env.sepolia-deploy.example .env.sepolia-deploy }
notepad .env.sepolia-deploy
```

Điền private key test của chính bạn và RPC vào file deploy riêng; không đưa khóa vào `.env` ứng dụng hoặc Git.

```powershell
npm.cmd run deploy:sepolia
```

Lấy `address` từ `deployment-sepolia.json` đưa vào `CONTRACT_ADDRESS`, dùng ví deployer cho ADMIN. Recreate backend/worker sau thay cấu hình. Contract mới không kế thừa quyền/hồ sơ của contract cũ.

### 6.6. Hardhat local và Cassandra ba node

- `docker-compose.local.yml` là override cho chain `31337`, dùng cùng Compose chính và profile `local`; không trộn với cấu hình Sepolia mặc định.
- Seed ở `backend/src/config/seed.js` chỉ dành cho local `CHAIN_ID=31337`, `DEMO_MODE=true`. Seed không được chạy trên Sepolia.
- Hardhat local hiện chạy RAM, restart có thể mất trạng thái chain dù PostgreSQL còn dữ liệu.
- `docker-compose.audit-cluster.yml` là cụm Cassandra tùy chọn; một node vẫn chạy nghiệp vụ/audit nhưng không chứng minh khả năng chịu lỗi phân tán.
- Xem hướng dẫn chuyên biệt nếu dùng các chế độ này; không bật ba node chỉ để sửa FE hoặc demo lab RBAC.

## 7. Chạy trực tiếp không Docker

Docker không bắt buộc, nhưng Node/Python riêng lẻ không thay thế database và các dịch vụ. Có thể dùng Windows + Conda cho Python, hoặc Linux/WSL Ubuntu. WSL là lựa chọn thuận tiện, không phải yêu cầu bắt buộc của mã nguồn.

### 7.1. Chuẩn bị dịch vụ

Tự cài/chạy PostgreSQL 16, Redis 7, Cassandra 4.1 một node; IPFS Kubo nếu dùng local hoặc cần đọc hồ sơ local cũ. Có thể dùng dịch vụ được nhóm cấp thay vì cài trên máy, nhưng phải có kết nối/quyền phù hợp.

Nguồn cài chính thức: [Node.js](https://nodejs.org/en/download), [PostgreSQL](https://www.postgresql.org/download/), [Redis](https://redis.io/docs/latest/operate/oss_and_stack/install/), [Cassandra](https://cassandra.apache.org/doc/latest/cassandra/installing/installing.html), [Kubo](https://docs.ipfs.tech/install/command-line/).

Trên Windows, Redis/Cassandra có thể cần môi trường Linux hoặc dịch vụ khác. Không giả định có bản cài native Windows chính thức cho mọi dịch vụ. Ubuntu có thể cài PostgreSQL/Redis bằng apt; Cassandra 4.1 cần Java phù hợp (ví dụ Java 11).

Tạo user/database mới khớp `.env`, không ghi đè database đang dùng. Ví dụ trong PostgreSQL:

```sql
CREATE USER medical WITH PASSWORD 'MAT_KHAU_DB_THAT';
CREATE DATABASE medical OWNER medical;
```

Với Kubo mới: `ipfs init` một lần, sau đó `ipfs daemon`. Không init lại/xóa repository đang chứa file cũ.

### 7.2. Dependency Node

Ở gốc project:

```powershell
npm.cmd ci
```

Trên Linux/macOS dùng `npm ci`. Không dùng chung `node_modules` Windows với WSL/Linux.

### 7.3. Python bằng Conda trên Windows

```powershell
conda create -n medical-ai python=3.11 -y
conda activate medical-ai
python -m pip install --upgrade pip setuptools wheel
python -m pip install -r ai_medical_service/requirements.txt
```

`dlib/face-recognition` có thể yêu cầu compiler/CMake hoặc gói binary tương thích. Không phải chỉ cài cv2 là đủ. Nếu dùng venv thay Conda:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip setuptools wheel
.\.venv\Scripts\python.exe -m pip install -r ai_medical_service/requirements.txt
```

Linux:

```bash
python3 -m venv .venv
.venv/bin/python -m pip install --upgrade pip setuptools wheel
.venv/bin/python -m pip install -r ai_medical_service/requirements.txt
```

### 7.4. Cấu hình kết nối host và thư mục model

Giữ cấu hình Sepolia/khóa ở mục 5. Các URL khi chạy trực tiếp dùng địa chỉ truy cập được từ máy, ví dụ:

```dotenv
DATABASE_URL=postgres://medical:MAT_KHAU_DB@localhost:5432/medical
REDIS_URL=redis://localhost:6379
CASSANDRA_HOST=localhost
AI_URL=http://localhost:8000
IPFS_API=http://localhost:5001
OCR_ALLOW_DOWNLOAD=true
```

AI mặc định lưu model ở `/models` của Docker. Chạy trực tiếp phải tạo thư mục có quyền ghi và đặt đường dẫn tuyệt đối thật trong `.env`:

```powershell
New-Item -ItemType Directory -Force -Path .models
```

Ví dụ Windows:

```dotenv
OCR_MODEL_DIR=D:/ky1/medical-ledger/.models
```

Linux/WSL: tạo `.models`, dùng `pwd` để lấy đường dẫn, ví dụ `/home/TEN_USER/projects/medical-ledger/.models`. Không ghi nguyên `~` hoặc `$PWD` vào `.env`. Thư mục `.models/` đã được khai báo trong `.gitignore`.

Với Conda, trong terminal đã activate môi trường lấy đường dẫn Python:

```powershell
python -c "import sys; print(sys.executable)"
```

Đưa đường dẫn đó vào `PYTHON_EXECUTABLE` trong `.env`, nên dùng dấu `/`, ví dụ:

```dotenv
PYTHON_EXECUTABLE=C:/Users/TEN_USER/miniconda3/envs/medical-ai/python.exe
```

Nếu dùng venv đúng thư mục `.venv`, không cần biến này. `scripts/run-ai.mjs` đọc `.env`, truyền token cho Python và gọi Uvicorn. Không chạy AI thiếu `AI_SERVICE_TOKEN`.

### 7.5. Migration, tài khoản và khởi động

Sau khi các dịch vụ nền chạy và cấu hình đúng:

```powershell
npm.cmd run migrate -w backend
npm.cmd run bootstrap:admin
```

Bootstrap áp dụng DB mới với ADMIN_* đúng như mục 6.2. Mở bốn terminal ở gốc project:

| Terminal | Lệnh trên Windows |
|---|---|
| Backend | `npm.cmd run start -w backend` |
| Worker | `npm.cmd run worker -w backend` |
| AI | `node scripts/run-ai.mjs` |
| Frontend | `npm.cmd run dev` |

Linux/macOS bỏ `.cmd`. Mở http://localhost:5173. `npm run dev` ở gốc chỉ mở frontend, không tự bật toàn hệ thống. Dừng tiến trình bằng Ctrl+C; dữ liệu PostgreSQL/IPFS vẫn cần giữ khi tắt.

Quy trình cài hoàn toàn không Docker trên máy sạch chưa được nghiệm thu đầy đủ cho mọi OS; đặc biệt cần kiểm tra dlib/model, Cassandra và cấu hình mạng thực tế.

## 8. Phát triển kết hợp Docker và npm

### Development override: sửa source không build liên tục

Dùng `docker-compose.dev.yml` và Docker Compose >=2.24.4. Giữ nguyên project name/volume; frontend chạy Vite5173, backend/worker Node watch, Python Uvicorn reload. Sau khi đã có môi trường chạy bình thường:

```powershell
docker compose -f docker-compose.yml -f docker-compose.dev.yml build frontend
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --force-recreate backend worker ai frontend
```

Lưu code để tự cập nhật. `.env` cần recreate, dependency cần rebuild; Node watch có thể không nhận event bind trên một số máy Windows nên dùng restart backend/worker khi cần, không phải build. `.dockerignore` không điều khiển nội dung bind mount. Xem `docs/dev-docker/HUONG_DAN.md` để chuyển về image demo, dọn cache và biết phạm vi đã kiểm tra. Đây là cấu hình phát triển local, không dùng hot reload làm triển khai production.

### Chỉ chạy frontend ngoài Docker

```powershell
docker compose stop frontend
npm.cmd ci
npm.cmd run dev
```

Backend/AI/dịch vụ khác vẫn chạy Docker. Vite tự cập nhật khi lưu. Chỉ cần `npm ci` lần đầu hoặc khi lockfile thay đổi.

Quay về frontend Docker: Ctrl+C rồi:

```powershell
docker compose up -d --build frontend
```

### Chạy backend ngoài Docker

```powershell
docker compose stop backend
node --watch backend/src/server.js
```

Không chạy hai backend cùng cổng 3000. `.env` host phải dùng localhost/địa chỉ dịch vụ thật. AI Docker chưa mở cổng ra host, nên nếu backend host cần AI, chạy AI bằng Python hoặc thêm override:

```yaml
# docker-compose.dev-host.yml
services:
  ai:
    ports:
      - "127.0.0.1:8000:8000"
```

```powershell
docker compose -f docker-compose.yml -f docker-compose.dev-host.yml up -d ai
```

Worker có thể giữ Docker. Backend không cần quyền truy cập filesystem bên trong container; nó gọi dịch vụ qua các cổng đã publish.

## 9. Demo nghiệp vụ và phân quyền

### 9.1. Hồ sơ mã hóa → Pinata → Sepolia → tải lại

1. ADMIN tạo/gán cơ sở cho ISSUER; ISSUER liên kết ví riêng.
2. ADMIN ký **gán scope và cấp whitelist**, chờ xác nhận. Whitelist true nhưng scope toàn 0 vẫn chưa đủ phát hành.
3. HOLDER đăng ký thông tin giả, gửi eKYC, được duyệt APPROVED và liên kết ví.
4. Tạo thư mục input/output ở gốc, cùng cấp backend/frontend:

   ```powershell
   New-Item -ItemType Directory -Force -Path demo-input, demo-output
   ```

5. Tạo PDF dữ liệu giả có mã `PINATA-DEMO-001`. ISSUER chọn bệnh nhân, điền ICD-10 và thông tin bắt buộc, chọn PDF → Mã hóa và lưu hồ sơ.
6. Mở hồ sơ trạng thái Chờ ký/đồng bộ, chọn đúng ví ISSUER trên Sepolia → Ký phát hành với MetaMask.
7. Chờ Đã phát hành và có txHash. Kiểm tra file/CID trong Pinata. File trên Pinata là bản mã nên không đọc như PDF trực tiếp.
8. Đăng nhập HOLDER sở hữu hồ sơ → Tải tài liệu đã giải mã → kiểm tra nội dung PDF ban đầu.
9. Lưu txHash/CID và ảnh minh chứng không có bí mật. Nếu có lỗi, đối soát request/hash hiện có trước khi tạo/ký lại.

Phát hành/cấp quyền/thu hồi/scope/whitelist là thao tác có gas. Đọc API, xác minh và tải file không tạo giao dịch trả gas. Pinata/RPC có hạn mức dịch vụ riêng; không bảo đảm miễn phí vô hạn.

### 9.2. Lab RBAC/ABAC (`/authorization-lab`)

Trang `/authorization-lab` gọi endpoint `/api/v1/demo/authorization/business-products/:id`, cho chọn sản phẩm thật và cập nhật trực tiếp tên/số lượng trong bảng `medical_products` để chứng minh rõ tác động khi bật/tắt kiểm tra quyền (endpoint sandbox RAM cũ `/api/v1/demo/authorization` vẫn được giữ cho mục đích kiểm thử API).

```dotenv
NODE_ENV=development
DEMO_AUTHZ_ENABLED=true
DEMO_AUTHZ_ENFORCED=true
```

- **`ENFORCED=true`** (đang bảo vệ): `HOLDER` bị chặn `403 DEMO_ROLE_FORBIDDEN`; `ISSUER` chỉ sửa được sản phẩm cùng cơ sở, chọn sản phẩm cơ sở khác bị chặn `403 DEMO_SCOPE_FORBIDDEN`; `ADMIN` sửa được mọi cơ sở.
- **`ENFORCED=false`** (mô phỏng lỗ hổng): cố ý bỏ kiểm tra role/scope **chỉ tại endpoint Lab**, cho thấy `HOLDER` hoặc `ISSUER` khác cơ sở ghi được vào `medical_products` (`200`, giữ sau F5/restart). Không có reset RAM — muốn khôi phục thì nhập lại giá trị cũ bằng tài khoản có quyền.
- Các lớp bảo vệ nền luôn giữ nguyên ở cả hai chế độ: JWT, CSRF, Origin, Zod `.strict()` (thêm `role`/`enforced` bị `422`), query `?enforced=false` không tắt được cờ server, và API `/api/v1/products` nghiệp vụ thường không đổi quyền.
- Lab bị khóa cứng khi `NODE_ENV=production` (backend tự báo lỗi không khởi động).

Sau mỗi lần đổi cờ trong `.env`, tạo lại container `backend` (vì `restart` không nạp biến môi trường mới):

```powershell
# Chế độ Docker Dev:
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --no-deps --force-recreate backend
# Hoặc Docker thường:
docker compose up -d --no-deps --force-recreate backend
```

Kết thúc demo đặt lại `DEMO_AUTHZ_ENABLED=false`, `DEMO_AUTHZ_ENFORCED=true` rồi tạo lại `backend`. Chi tiết từng kịch bản: `docs/demo-authorization/HUONG_DAN_GIAO_DIEN.md`. Kiểm thử UI: `npm.cmd run test:authorization-lab:ui`.

### 9.3. Bộ dữ liệu test04/12 — không tự gán ví

Bộ này là script bổ sung, khác seed local Hardhat. Cần có ADMIN active, schema đã migrate, audit key hợp lệ và file `docs/seed-test-data/package-fixtures.json` cùng script.

| Dữ liệu | Số lượng |
|---|---:|
| Cơ sở TESTDATA_A / TESTDATA_B | 2 |
| Tài khoản test | 8 |
| Sản phẩm (50/cơ sở) | 100 |
| Ảnh mẫu bao bì (3/cơ sở) | 6 |

Tài khoản: `issuer.a@test.invalid`, `issuer.b@test.invalid`, `manager.a@test.invalid`, `manager.b@test.invalid`, `patient.a@test.invalid`, `patient.b@test.invalid`, `doctor@test.invalid`, `locked@test.invalid`. Tài khoản khóa active=false để thử từ chối đăng nhập. ADMIN dùng tài khoản cũ.

**Tất cả tài khoản mới wallet=NULL và eKYC=UNVERIFIED.** Bạn tự liên kết ví cho ISSUER/MANAGER/HOLDER/bác sĩ qua giao diện. Không có địa chỉ ví mẫu tự điền. Không tự duyệt định danh, phát hành hồ sơ, whitelist/scope hoặc tạo txHash giả.

```powershell
docker compose up -d --build backend
# Chỉ xem kế hoạch:
docker compose exec -T backend node scripts/seed-test-data.mjs
# Thêm dữ liệu:
docker compose exec -T backend node scripts/seed-test-data.mjs --apply
# Lấy ngay báo cáo/mật khẩu/UUID trước khi recreate container:
New-Item -ItemType Directory -Force -Path demo-output
docker compose cp backend:/tmp/medical-ledger-seed-output/. ./demo-output/
```

Mở JSON `seed-test-data-...` mới nhất, state=committed. `newAccountPassword` chỉ dùng cho dòng created=true. Chạy lại giữ nguyên mật khẩu/ví/eKYC/sản phẩm đã có, không reset thay đổi hoặc phục hồi soft-delete. Báo cáo nằm ở thư mục tạm container, không phải volume, nên chép ra host ngay. Giữ kín, ignore `demo-output/`, không đưa lên Git.

PDF/CSV/ảnh giả trong `docs/seed-test-data/input` và `assets`. Ảnh bao bì là tổng hợp dùng học tập, giá/số lượng giả. Ảnh/thẻ không bảo đảm tự được duyệt eKYC. Xem `docs/seed-test-data/HUONG_DAN.md` để làm theo thứ tự từng luồng. Nếu thiếu các file trên Git, lấy đủ bộ seed04/12 rồi build backend; không chạy lệnh vào container cũ chưa có script.

## 10. Kiểm thử

Cài dependency Node bằng `npm ci` trước khi chạy trên host. Windows dùng npm.cmd để tránh PowerShell chặn npm.ps1.

```powershell
npm.cmd run test -w backend
npm.cmd run test -w contracts
npm.cmd run build
```

Test lab trong container đã có dependencies:

```powershell
docker compose exec -T backend node --test backend/tests/demo-authorization.test.js backend/tests/demo-authorization-boundary.test.js
```

Test adapter ủy quyền:

```powershell
node --test backend/tests/delegated-receipt.test.js
```

UI cần trình duyệt Playwright và môi trường phù hợp từng test:

```powershell
npx.cmd playwright install chromium
npm.cmd run test:ui
```

Không mặc định chạy integration/backup/security test trên DB thật đang dùng. Nhiều bài integration chủ động SKIP khi chưa có cờ và dịch vụ riêng. Test SQL Injection yêu cầu database giả riêng theo script, không phải tên DB ứng dụng.

Bằng chứng kiểm thử đã ghi nhận trước đó, không phải cam kết mọi máy đều đạt:

| Phạm vi | Kết quả đã ghi nhận |
|---|---|
| Backend unit tests (gồm RBAC/ABAC, eKYC, sản phẩm, audit, delegated receipt) | 83 PASS, 24 integration SKIP, 0 FAIL |
| Frontend build (`tsc -b && vite build`) | Build đạt, 0 lỗi |
| Adapter giao dịch ủy quyền | 28 test đạt, có input giao dịch Sepolia công khai làm fixture |
| SQL Injection tập trung | 40 ca đạt trên PostgreSQL riêng; chưa phủ mọi API/import/second-order |
| Nghiệp vụ thực tế | Đã xác nhận luồng PDF giả → Pinata/Sepolia → tải/giải mã, eKYC (có/không selfie + OCR thẻ BHYT), audit checkpoint và Lab phân quyền trên máy dev |

Đã test không đồng nghĩa không còn lỗ hổng. Xem log/report trong docs để biết môi trường, mocks và giới hạn từng lần chạy.

## 11. Cập nhật, sao lưu và khôi phục

### Cập nhật code Docker có migration

Giữ `.env`, khóa và dữ liệu hiện có. Kiểm tra `git status` trước khi pull, không dùng reset --hard để xóa thay đổi chưa xử lý.

```powershell
git pull
docker compose build backend worker migrate frontend
docker compose up -d postgres
docker compose run --rm --no-deps migrate
docker compose up -d
docker compose up -d --force-recreate backend worker frontend
```

Nếu sửa mã/dependency AI, build thêm ai. Dừng nếu migration lỗi. Frontend Nginx có thể cần `docker compose restart frontend` sau backend được recreate. Không seed lại chỉ vì cập nhật.

### Backup Compose

Script backup cần Python trên máy điều khiển Docker. Tạo cửa sổ không ghi mới; backend/worker/frontend dừng trước backup:

```powershell
docker compose stop frontend backend worker
python scripts/ops.py backup
```

Sau khi backup thành công và không có lỗi:

```powershell
docker compose start backend worker frontend
```

Backup nằm trong `backups/<timestamp>/`: PostgreSQL dump, Cassandra export/schema, IPFS tar, khóa cần thiết và checksum manifest. File `INCOMPLETE` nghĩa là không được coi bản backup hợp lệ. `keys.env` chứa bí mật, phải lưu kín/mã hóa và không lên Git. Backup local không sao chép lịch sử Sepolia hoặc toàn bộ dữ liệu tài khoản Pinata từ xa.

Restore **thay thế dữ liệu đích**, chỉ chạy khi đã kiểm tra backup/project và đã chủ động quyết định khôi phục:

```powershell
python scripts/ops.py restore --directory backups/TIMESTAMP_THAT --confirm RESTORE_MEDICAL_LEDGER
```

Dịch vụ DB/Cassandra cần sẵn sàng trước restore; giữ đủ dung lượng. Script không tự áp `.env`/khóa/contract rồi restart mọi thứ. Đối chiếu keyring, audit key, IPFS, chain/contract và kiểm tra một file trước khi mở lại app. Không deploy lại Sepolia để phục hồi dữ liệu đã có. Cần nghiệm thu backup/restore đầy đủ trên máy triển khai; chưa chứng nhận mọi trường hợp mất điện/cluster.

Nightly entry có `scripts/nightly.py`, `scripts/nightly.sh`, và công cụ lịch Windows `scripts/schedule-backup.ps1`; lịch không tự tồn tại chỉ vì clone code. Không có Bash watchdog hoàn chỉnh tự sửa mọi dịch vụ hỏng.

## 12. Lỗi thường gặp và giới hạn

| Lỗi/hiện tượng | Kiểm tra |
|---|---|
| Không có .env sau clone | Tạo từ mẫu, điền đủ biến; đây là chủ ý giữ bí mật khỏi Git |
| Dịch vụ tạm thời không khả dụng khi đăng nhập | Chạy `docker compose ps -a` và `docker compose logs --tail=100 backend postgres migrate`; kiểm tra DB/schema/audit key và HTTP Response, chưa kết luận sai mật khẩu. Healthy liveness không kiểm tra hết dependency |
| Migrate Exited (0) | Bình thường; exit khác 0 cần xử lý |
| ADMIN retained; password unchanged | Admin cũ được giữ, không phải đã reset mật khẩu |
| Không có tên bệnh nhân | Chỉ HOLDER APPROVED được chọn; chưa có ví có thể hiện tên nhưng bị chặn khi phát hành |
| Đã whitelist vẫn không phát hành | Kiểm tra scope/cơ sở, ví, ETH, trạng thái bệnh nhân và bản ghi |
| TRANSACTION_MISMATCH | Sai hash/op, ví/chain/to/data hoặc wrapper không hỗ trợ; không đổi contract sang địa chỉ wrapper để chữa |
| MetaMask Success, web chưa xác nhận | Có thể giao dịch đã thực thi; đối soát đúng hash trước khi ký lại để tránh lặp/gas |
| Gỡ/cấp whitelist nhầm hash | Event enabled=false là gỡ; enabled=true là cấp. Không dùng hash gỡ cho yêu cầu cấp |
| Pinata upload được, tải không được | Gateway/permission, provider metadata và khóa AES; không coi auth check là end-to-end |
| 403 CSRF/Origin | Trình duyệt dùng đúng APP_ORIGIN, token khớp session; không tắt middleware |
| Model không có/quyền /models | Bật tải lần đầu, cấu hình OCR_MODEL_DIR khi chạy host và kiểm tra token/log AI |
| npm start ở gốc lỗi | Dùng npm run dev cho FE; npm run start -w backend cho BE |
| Docker stop rồi mất dữ liệu | Kiểm tra đúng Compose project/volume và có down -v hay không; stop không xóa volume |

Các giới hạn chính:

- Chưa có nghiên cứu độ chính xác OCR/face và liveness theo chuẩn; ảnh mờ không được bảo đảm khôi phục đủ chữ.
- Tìm bao bì không thay cho xác nhận thuốc, không tự nhận biết mọi sản phẩm mới nếu chưa có ảnh mẫu.
- Một Cassandra node không chứng minh replication/failover; cấu hình cluster tùy chọn cần kiểm thử thực tế.
- Local HTTP chưa phải triển khai HTTPS/TLS production. Không coi Docker Compose demo là cấu hình production hoàn chỉnh.
- Audit HMAC không bảo vệ tuyệt đối trước người có toàn quyền hạ tầng và khóa ký; lịch sử cũ chưa ký không tự trở nên đáng tin.
- Không phải mọi biến thể giao dịch MetaMask/relayer/batch đều được chấp nhận.
- Chạy không Docker, backup/restore đầy đủ và triển khai mới vẫn cần nghiệm thu theo môi trường.

