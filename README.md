# Medical Ledger — Hệ thống quản lý và xác minh hồ sơ y tế

Medical Ledger là project học tập tích hợp quản lý hồ sơ y tế, phân quyền, eKYC, xử lý ảnh, quản lý sản phẩm y tế và xác minh trên blockchain Ethereum Sepolia. Tài liệu này mô tả bản mã nguồn có **lab RBAC/ABAC và bộ đối soát giao dịch MetaMask ủy quyền cập nhật ngày 30/11**, biên soạn ngày 02/12/2026.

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

- Tạo bệnh án/xét nghiệm và hồ sơ chứng chỉ hành nghề, lưu tệp PDF/PNG/JPEG.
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
- OCR thẻ định danh/BHYT, trích xuất thông tin và đối chiếu dữ liệu đăng ký.
- Đối chiếu ảnh thẻ với selfie thông qua đặc trưng khuôn mặt.
- Tác vụ eKYC đi qua Redis/BullMQ và worker. Mặc định không tự duyệt; ADMIN duyệt các yêu cầu đủ điều kiện chờ xét thủ công.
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

- Phòng thực hành 15 cơ chế: ảnh xám, sáng, tương phản, âm bản, histogram, CLAHE, Gaussian, trung vị, bilateral, làm nét, khôi phục ảnh nhiễu mô phỏng, nhị phân, hình thái học, biên và khuôn mặt.
- Hiển thị ảnh từng bước, tham số, giải thích và tải ảnh kết quả.
- Xử lý X-quang hỗ trợ quan sát bằng các phép xử lý ảnh; không chẩn đoán bệnh và không tự nối kết quả vào tệp phát hành.
- Làm sạch CSV và script Python chuẩn bị hồ sơ qua API; kết quả chuẩn bị chưa đồng nghĩa đã ký/phát hành blockchain.
- Script vận hành backup, khôi phục, retention và tác vụ định kỳ.

### Bảo mật và audit

- JWT trong cookie HttpOnly, session trong PostgreSQL; access token 15 phút, session/refresh tối đa 7 ngày theo code hiện tại. Không có cơ chế tự đăng xuất chỉ vì tắt máy.
- CSRF token + kiểm tra Origin; kiểm tra vai trò và điều kiện dữ liệu tại backend.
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

```text
medical-ledger/
├── backend/
│   ├── src/
│   │   ├── app.js                   # Express, middleware và router
│   │   ├── server.js                # Khởi động API
│   │   ├── config/                  # Env, Sequelize, migration, seed local
│   │   ├── middlewares/             # Authentication, CSRF, role, validation
│   │   ├── modules/                 # Auth, users, records, products, consent...
│   │   │   └── demo-authorization/  # Sandbox RBAC/ABAC
│   │   ├── services/                # Crypto, IPFS, blockchain, audit, queue...
│   │   └── jobs/worker.js
│   ├── migrations/
│   └── tests/
├── frontend/
│   └── src/
│       ├── main.tsx                # Route và khởi tạo frontend
│       ├── features/               # Màn hình theo nghiệp vụ
│       ├── components/             # Thành phần giao diện
│       └── services/               # API client, thông báo
├── ai_medical_service/
│   ├── main.py                     # FastAPI
│   ├── identity.py                 # OCR/khuôn mặt
│   ├── image_lab.py                # 15 cơ chế và ảnh trung gian
│   ├── product_search.py           # OCR tìm nhãn
│   ├── package_search.py           # Đặc trưng/tìm bao bì
│   └── requirements.txt
├── contracts/
│   ├── contracts/MedicalRecordRegistry.sol
│   ├── scripts/
│   └── test/
├── scripts/                        # Deploy, bootstrap, batch, backup, kiểm thử
├── docker/                         # Dockerfile, Nginx, Cassandra startup
├── docs/
│   ├── openapi.json                # Backend đọc khi khởi động — phải giữ
│   ├── demo-authorization/         # Helper Console, hướng dẫn và kết quả test
│   └── delegated-receipt/          # Hướng dẫn đối soát MetaMask ủy quyền
├── tests/                          # Kiểm thử UI
├── docker-compose.yml              # Mặc định Sepolia, Cassandra một node
├── docker-compose.local.yml        # Override Hardhat local
├── docker-compose.audit-cluster.yml # Cụm Cassandra tùy chọn
├── package.json
├── package-lock.json
├── .env.example
├── .env.local.example
└── .env.sepolia-deploy.example
```

Các file `.env`, private key, backup, model tải xuống, dependency/build output không được đưa lên Git. Có thể không commit tài liệu Word/PDF, nhưng **không bỏ `requirements.txt`, lockfile hoặc `docs/openapi.json`**.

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

Linux/WSL: tạo `.models`, dùng `pwd` để lấy đường dẫn, ví dụ `/home/TEN_USER/projects/medical-ledger/.models`. Không ghi nguyên `~` hoặc `$PWD` vào `.env`. Thêm `.models/` vào `.gitignore`.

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

### 9.2. Lab RBAC/ABAC trong cùng project

Lab ở `/api/v1/demo/authorization`, không có trang/menu frontend riêng. Dùng DevTools Console hoặc Postman và helper `docs/demo-authorization/browser-demo.js`.

```dotenv
DEMO_AUTHZ_ENABLED=true
DEMO_AUTHZ_ENFORCED=true
```

- `ENFORCED=true`: HOLDER không sửa được admin-settings; ISSUER chỉ sửa được product-a cùng cơ sở, không sửa product-b khác cơ sở.
- `ENFORCED=false`: cố ý bỏ kiểm tra quyền **chỉ tại lab giả**, cho thấy request trái quyền trả 200.
- Fixture nằm trong RAM, tách theo user ID, không phải session; restart/reset đưa về mẫu. Không sửa DB sản phẩm, IPFS hoặc chain. Middleware từ chối vẫn có thể ghi security audit.
- Đăng nhập, CSRF, schema nghiêm ngặt và API nghiệp vụ thật giữ nguyên.
- Thêm trường `role`/`enforced` vào body bị 422; query `?enforced=false` không thay đổi cờ backend, khi secure vẫn bị 403 theo policy.
- Nếu bật lab cùng `NODE_ENV=production`, cấu hình ném lỗi, không khởi động app.

Sau khi cài code mới:

```powershell
docker compose up -d --build backend
```

Sau mỗi lần đổi cờ `.env`:

```powershell
docker compose up -d --no-deps --force-recreate backend
```

`restart` không nạp environment mới. Kết thúc đặt ENABLED=false, ENFORCED=true. Chi tiết: `HUONG_DAN_DEMO_PHAN_QUYEN_21.md` nếu có trong bản bàn giao.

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
| Lab RBAC/ABAC | 13 test đạt; boundary dùng JWT/auth/CSRF thật với DB giả lập |
| Adapter giao dịch ủy quyền | 28 test đạt, có input giao dịch Sepolia công khai làm fixture |
| Backend sau adapter | 67 PASS, 23 integration SKIP, 0 FAIL |
| SQL Injection tập trung | 40 ca đạt trên PostgreSQL riêng; chưa phủ mọi API/import/second-order |
| Nghiệp vụ thực tế | Người vận hành đã xác nhận luồng PDF giả → Pinata/Sepolia → tải/giải mã trên máy demo |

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
| Dịch vụ tạm thời không khả dụng | `docker compose ps -a` và logs backend/migrate; healthy liveness không kiểm tra hết dependency |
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

## Đưa README lên Git

Nếu trước đây bỏ qua Markdown, bỏ dòng `/README.md` khỏi `.gitignore`, hoặc thêm ngoại lệ **sau các rule bỏ qua Markdown**:

```gitignore
!/README.md
```

Sau đó ở gốc project:

```powershell
git add .gitignore README.md
git diff --cached --stat
git commit -m "docs: bo sung README mo ta va huong dan chay project"
git push
```

Kiểm tra danh sách staged không có `.env`, private key, backup hoặc model. `.gitignore` không tự loại file bí mật đã từng bị Git theo dõi.
