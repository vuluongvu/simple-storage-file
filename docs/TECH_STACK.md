# TÀI LIỆU TỔNG HỢP CÔNG NGHỆ (TECHNOLOGY STACK SPECIFICATION)
## DỰ ÁN: SIMPLE FILE STORAGE API (BACKEND CLOUD STORAGE SERVICE)

> **Phiên bản:** 1.0  
> **Ngày cập nhật:** Tháng 11/2026  
> **Mã nguồn:** NestJS 12 (ESM) • MySQL 8.4 LTS • AWS S3 • Docker  
> **Vị trí file:** `docs/TECH_STACK.md`  

---

## MỤC LỤC
1. [Tổng quan Hệ sinh thái Công nghệ](#1-tổng-quan-hệ-sinh-thái-công-nghệ)
2. [Nền tảng Cốt lõi (Runtime & Framework)](#2-nền-tảng-cốt-lõi-runtime--framework)
3. [Cơ sở Dữ liệu & Quản trị Dữ liệu (Database & ORM)](#3-cơ-sở-dữ-liệu--quản-trị-dữ-liệu-database--orm)
4. [Dịch vụ Lưu trữ Đám mây (Cloud Object Storage)](#4-dịch-vụ-lưu-trữ-đám-mây-cloud-object-storage)
5. [Xác thực & An ninh Bảo mật (Security & Authentication)](#5-xác-thực--an-ninh-bảo-mật-security--authentication)
6. [Kiểm soát Dữ liệu Đầu vào (Validation & Transformation)](#6-kiểm-soát-dữ-liệu-đầu-vào-validation--transformation)
7. [Tài liệu Tương tác API (API Documentation)](#7-tài-liệu-tương-tác-api-api-documentation)
8. [Kiểm thử Tự động & Chất lượng Mã nguồn (Testing & Quality)](#8-kiểm-thử-tự-động--chất-lượng-mã-nguồn-testing--quality)
9. [Đóng gói & Vận hành Hạ tầng (DevOps & Infrastructure)](#9-đóng-gói--vận-hành-hạ-tầng-devops--infrastructure)
10. [Bảng Ma trận Thư viện & Dependencies trong `package.json`](#10-bảng-ma-trận-thư-viện--dependencies)

---

## 1. TỔNG QUAN HỆ SINH THÁI CÔNG NGHỆ

Dự án được xây dựng theo mô hình kiến trúc **Cloud-Native Decoupled Architecture** (Tách rời Điện toán và Lưu trữ), sử dụng toàn bộ các phiên bản thư viện hiện đại nhất trong hệ sinh thái Node.js/TypeScript:

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│                           KIẾN TRÚC NGĂN XẾP CÔNG NGHỆ                     │
├──────────────────────┬──────────────────────────────────────────────────────┤
│ Ngôn ngữ & Runtime   │ TypeScript 6.0 (ESM) • Node.js v20+ / v22+ LTS       │
│ Backend Framework    │ NestJS 12 • Express.js Engine • RxJS 7               │
│ Cơ sở dữ liệu        │ MySQL 8.4 Enterprise LTS • TypeORM (Code-First)      │
│ Lưu trữ Đám mây      │ AWS S3 (Simple Storage Service) • AWS SDK v3         │
│ Xác thực & Bảo mật   │ Passport JWT • bcrypt • Helmet • Throttler RateLimit │
│ Xác thực Dữ liệu DTO │ class-validator • class-transformer • Joi            │
│ Tài liệu API         │ OpenAPI 3.0 • Swagger UI (/api/docs)                 │
│ Kiểm thử tự động     │ Vitest 4 • Supertest 7 • @vitest/coverage-v8         │
│ DevOps & Đóng gói    │ Docker • Docker Compose • AWS EC2 • Oxlint • Prettier│
└──────────────────────┴──────────────────────────────────────────────────────┘
```

---

## 2. NỀN TẢNG CỐT LÕI (RUNTIME & FRAMEWORK)

### 2.1. Node.js (Runtime Environment)
* **Phiên bản:** `v20+ / v22+ LTS`
* **Vai trò:** Môi trường thực thi JavaScript/TypeScript phía server với kiến trúc đơn luồng (Single Thread) kết hợp cơ chế lặp sự kiện bất đồng bộ (**Event Loop**) và Non-blocking I/O.
* **Đặc tính ứng dụng:** Tối ưu hóa tuyệt vời cho các tác vụ I/O tệp tin liên tục (truyền luồng dữ liệu nhị phân dung lượng lớn mà không làm nghẽn CPU).

### 2.2. TypeScript
* **Phiên bản:** `^6.0.2` (Module mode: `NodeNext / ESM`)
* **Vai trò:** Ngôn ngữ lập trình chính của toàn bộ dự án.
* **Đặc tính ứng dụng:**
  * Cung cấp hệ thống kiểm tra kiểu dữ liệu tĩnh nghiêm ngặt (**Static Typing**), giảm thiểu tối đa các lỗi runtime (như `null/undefined`).
  * Hỗ trợ chuẩn ECMAScript Modules (`"type": "module"`), tận dụng các tính năng hiện đại nhất của JavaScript.
  * Tận dụng Decorators và Metadata Reflection để xây dựng mô hình Dependency Injection chuẩn doanh nghiệp.

### 2.3. NestJS Framework
* **Phiên bản:** `^12.0.1` (`@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express`)
* **Vai trò:** Khung sườn kiến trúc ứng dụng (Application Framework).
* **Đặc tính ứng dụng:**
  * **Mô-đun hóa cao (Modular Architecture):** Mã nguồn chia tách thành các module độc lập: `AuthModule`, `UsersModule`, `FoldersModule`, `FilesModule`, `FileSharesModule`, `ShareLinksModule`, `StorageModule`.
  * **IoC Container & Dependency Injection (DI):** Quản lý vòng đời và tự động tiêm phụ thuộc giữa Controller và Service, giúp code lỏng liên kết (loosely coupled) và cực kỳ dễ viết Unit Test.
  * **Phân tầng chuẩn mực:** *Controller* (tiếp nhận HTTP Request, gán DTO) $\rightarrow$ *Service* (xử lý logic nghiệp vụ, giao dịch) $\rightarrow$ *Repository/ORM* (giao tiếp MySQL).

### 2.4. Express.js Engine & RxJS
* **Express.js:** Đóng vai trò là HTTP Server adapter bên dưới của NestJS, chịu trách nhiệm tiếp nhận request, phân tích form-data (`multer`) và xuất phản hồi.
* **RxJS (`^7.8.1`):** Quản lý luồng dữ liệu phản ứng (Reactive Streams), được sử dụng trong `LoggingInterceptor` và `TransformInterceptor` để biến đổi cấu trúc JSON trả về.

---

## 3. CƠ SỞ DỮ LIỆU & QUẢN TRỊ DỮ LIỆU (DATABASE & ORM)

### 3.1. MySQL 8.4 LTS Enterprise Database
* **Phiên bản:** `mysql:8.4` (Long-Term Support)
* **Vai trò:** Hệ quản trị cơ sở dữ liệu quan hệ (RDBMS) trung tâm.
* **Đặc tính ứng dụng:**
  * Đảm bảo tính toàn vẹn dữ liệu tuyệt đối theo chuẩn **ACID** (Atomicity, Consistency, Isolation, Durability).
  * Lưu trữ thông tin tài khoản, cấu trúc cây thư mục tự trỏ, metadata tệp, lịch sử phân quyền và token chia sẻ công khai.
  * Thiết lập đầy đủ các Composite Indexes để tối ưu hóa tốc độ tìm kiếm: `INDEX(user_id, created_at)`, `INDEX(user_id, parent_id)`, `INDEX(token, is_active)`.

### 3.2. TypeORM (Object-Relational Mapping)
* **Phiên bản:** `^1.1.1` / `@nestjs/typeorm ^12.0.2`
* **Vai trò:** Tầng trung gian ánh xạ thực thể lập trình sang các bảng quan hệ MySQL theo phương pháp **Code-First**.
* **Đặc tính ứng dụng:**
  * Định nghĩa cấu trúc bảng qua TypeScript Entities (`@Entity`, `@Column`, `@Index`, `@Unique`).
  * Quản lý các mối quan hệ phức tạp:
    * `1 - N`: User sở hữu nhiều Files, User sở hữu nhiều Folders.
    * Đệ quy (Self-referencing): Folder cha liên kết với các Folder con qua `parent_id`.
    * Đa - Đa trung gian: File liên kết với User nhận quyền qua bảng trung gian `file_shares`.
  * **Toàn vẹn tham chiếu tự động:**
    * `ON DELETE CASCADE`: Xóa User tự động dọn dẹp toàn bộ file, folder, share link liên quan.
    * `ON DELETE SET NULL`: Xóa thư mục thì các file con được bảo toàn và chuyển về thư mục gốc (Root).
  * **CLI Migration:** Kiểm soát lịch sử thay đổi cấu trúc bảng qua lệnh `npm run migration:run` và `npm run migration:revert`.

### 3.3. mysql2 Driver
* **Phiên bản:** `^3.24.5`
* **Vai trò:** Thư viện kết nối MySQL tốc độ cao dành riêng cho Node.js, hỗ trợ Prepared Statements giúp loại bỏ hoàn toàn nguy cơ tấn công **SQL Injection**.

---

## 4. DỊCH VỤ LƯU TRỮ ĐÁM MÂY (CLOUD OBJECT STORAGE)

### 4.1. Amazon S3 (AWS Simple Storage Service)
* **Vai trò:** Tầng lưu trữ đối tượng đám mây chuyên trách.
* **Đặc tính ứng dụng:**
  * Lưu trữ toàn bộ các tệp nhị phân tải lên của người dùng, tách rời hoàn toàn dữ liệu nặng ra khỏi ổ cứng máy chủ ứng dụng.
  * Cam kết độ bền dữ liệu đạt **$99.999999999\%$ (11 số 9)** nhờ cơ chế tự động nhân bản đa vùng sẵn sàng (Multi-AZ).
  * Khả năng mở rộng không giới hạn (tự động co giãn từ vài Megabyte lên hàng Terabyte mà không cần can thiệp phân vùng ổ đĩa).

### 4.2. AWS SDK v3 for JavaScript
* **Thư viện:** `@aws-sdk/client-s3` (`^3.1161.0`) và `@aws-sdk/s3-request-presigner` (`^3.1161.0`).
* **Đặc tính kỹ thuật:**
  * Phiên bản SDK thế hệ mới nhất của AWS, thiết kế theo mô hình Command Pattern mô-đun hóa, chỉ tải những lệnh cần dùng giúp tối ưu kích thước gói bundle.
  * Các lệnh cốt lõi được sử dụng:
    * `PutObjectCommand`: Đẩy luồng byte tệp tin lên bucket AWS S3.
    * `GetObjectCommand`: Lấy luồng dữ liệu tệp tin về để phục vụ tải xuống hoặc xem trước.
    * `DeleteObjectCommand`: Xóa tệp vật lý trên S3 khi người dùng xóa file.

### 4.3. Thiết kế Trừu tượng hóa Lưu trữ (Strategy Pattern)
* Hệ thống định nghĩa interface chuẩn:
  ```typescript
  export interface StorageService {
    uploadFile(key: string, file: Express.Multer.File): Promise<UploadResult>;
    downloadFile(key: string): Promise<DownloadResult>;
    deleteFile(key: string): Promise<void>;
  }
  ```
* Triển khai 2 Driver độc lập:
  * `LocalStorageService`: Lưu trữ trên ổ cứng nội bộ, tích hợp chống tấn công Path Traversal (dùng trong môi trường phát triển / kiểm thử offline).
  * `S3StorageService`: Lưu trữ trực tiếp trên AWS S3 thông qua AWS SDK v3 (dùng trong môi trường Production).
* Hoán đổi giữa 2 môi trường chỉ cần đổi giá trị biến: `STORAGE_DRIVER=local` hoặc `STORAGE_DRIVER=s3`.

### 4.4. Cơ chế Truyền luồng Tệp tin (StreamableFile)
* Thay vì đọc toàn bộ tệp vào bộ nhớ RAM máy chủ rồi mới gửi về client (dễ làm tràn RAM khi tệp lớn), hệ thống kết nối trực tiếp luồng đọc từ AWS S3 (`Node.js ReadStream`) vào đối tượng `StreamableFile` của NestJS.
* Dữ liệu được truyền phát theo từng khối byte nhỏ (chunking), giữ mức sử dụng RAM máy chủ luôn ở ngưỡng an toàn cực thấp.

---

## 5. XÁC THỰC & AN NINH BẢO MẬT (SECURITY & AUTHENTICATION)

| Công nghệ / Thư viện | Phiên bản | Cơ chế bảo vệ & Ứng dụng |
|---|---|---|
| **Passport & Passport-JWT** | `^0.7.0` / `^4.0.1` | Cơ chế xác thực không lưu trạng thái (**Stateless Authentication**). Sau khi đăng nhập, hệ thống phát hành mã **JWT Access Token** ký bằng thuật toán HMAC-SHA256 với thời hạn 24 giờ. `JwtAuthGuard` tự động kiểm tra token trên mọi request yêu cầu quyền riêng tư. |
| **bcrypt** | `^6.0.0` | Thuật toán băm mật khẩu một chiều có thêm muối ngẫu nhiên (salt 10 rounds). Chống lại các cuộc tấn công tra từ điển, Brute-Force và Rainbow Table. |
| **Helmet** | `^8.3.0` | Middleware bảo mật tự động thiết lập hơn 15 tiêu đề HTTP Headers an toàn, ngăn chặn tấn công Cross-Site Scripting (XSS), Clickjacking, và cấm dò đoán định dạng MIME (MIME Sniffing). |
| **@nestjs/throttler** | `^6.7.1` | Cơ chế **Rate Limiting** bảo vệ toàn bộ API: giới hạn mỗi địa chỉ IP chỉ được thực hiện tối đa 200 lượt request / phút, ngăn chặn các cuộc tấn công từ chối dịch vụ (DDoS) và spam request tải tệp. |
| **crypto** *(Node.js)* | *Native* | Hàm mật mã học `crypto.randomBytes(32).toString('hex')` sinh chuỗi mã token ngẫu nhiên **64 ký tự hex** không thể đoán trước cho các liên kết chia sẻ công khai (Public Share Links). |
| **Path Traversal Sanitizer** | *Custom* | Tự động sinh `storageKey` bằng UUID v4, cô lập đường dẫn tệp tin vật lý, ngăn chặn kẻ tấn công lợi dụng các ký tự độc hại `../` để truy xuất tệp nhạy cảm trong hệ điều hành. |

---

## 6. KIỂM SOÁT DỮ LIỆU ĐẦU VÀO (VALIDATION & TRANSFORMATION)

* **`class-validator` (`^0.15.1`):** Áp dụng trực tiếp vào các lớp DTO (Data Transfer Object) thông qua các Decorator: `@IsEmail()`, `@IsNotEmpty()`, `@MinLength(6)`, `@IsEnum()`, `@IsOptional()`. Tự động chặn và trả về lỗi `400 Bad Request` nếu dữ liệu gửi lên sai định dạng.
* **`class-transformer` (`^0.5.1`):**
  * Tự động ép kiểu chuỗi thành số nguyên đối với các tham số Query/Param (`@Type(() => Number)`).
  * Ẩn các trường nhạy cảm (như trường mật khẩu `password`) bằng decorator `@Exclude()` trước khi serialize thành JSON trả về cho Client.
* **`joi` (`^18.2.9`):** Định nghĩa Schema thẩm định toàn bộ các biến môi trường cấu hình trong file `.env` khi khởi động ứng dụng (ngăn server khởi chạy nếu thiếu `DB_PASSWORD` hoặc `JWT_SECRET`).

---

## 7. TÀI LIỆU TƯƠNG TÁC API (API DOCUMENTATION)

* **OpenAPI 3.0 / Swagger UI (`@nestjs/swagger ^12.0.2`):**
  * Tự động phân tích các Controller, DTO và xuất tài liệu tương tác trực quan tại đường dẫn:
    ```text
    http://localhost:3000/api/docs
    ```
  * Hỗ trợ đầy đủ: Mô tả Endpoint, Body schema, Tham số Query/Param, Mã phản hồi HTTP (200, 201, 400, 403, 404, 500) và nút bấm gắn Token Bearer Auth để kiểm thử trực tiếp trên giao diện web.

---

## 8. KIỂM THỬ TỰ ĐỘNG & CHẤT LƯỢNG MÃ NGUỒN (TESTING & QUALITY)

* **Vitest (`^4.1.2`):** Test Runner thế hệ mới siêu nhanh dựa trên Vite, hỗ trợ ESM tự nhiên, tích hợp sẵn trình biên dịch TypeScript và chạy đa luồng cực nhanh.
* **Supertest (`^7.0.0`):** Giả lập các cuộc gọi HTTP Request lên server để kiểm thử tích hợp luồng nghiệp vụ.
* **Độ bao phủ kiểm thử (Test Suite):**
  * **48 Unit Tests:** Kiểm thử độc lập từng Service, Guard, Interceptor và Utility.
  * **28 E2E Integration Tests:** Kiểm thử toàn bộ luồng nghiệp vụ trên cơ sở dữ liệu MySQL thực tế (Đăng ký $\rightarrow$ Đăng nhập $\rightarrow$ Tạo thư mục $\rightarrow$ Upload tệp $\rightarrow$ Chia sẻ email $\rightarrow$ Tải file qua token công khai).
  * Tỷ lệ hoàn thành: **$100\%$ Pass**.
* **Oxlint (`^1.58.0`):** Công cụ Linter hiện đại được viết bằng **Rust**, kiểm tra lỗi cú pháp và chuẩn mực mã nguồn TypeScript với tốc độ nhanh gấp 50-100 lần so với ESLint truyền thống.
* **Prettier (`^3.4.2`):** Định dạng mã nguồn chuẩn hóa đồng nhất trên toàn bộ dự án (`npm run format`).

---

## 9. ĐÓNG GÓI & VẬN HÀNH HẠ TẦNG (DEVOPS & INFRASTRUCTURE)

### 9.1. Docker & Dockerfile
* Đóng gói toàn bộ ứng dụng NestJS và môi trường thực thi vào một Docker Image độc lập.
* Sử dụng quy trình build nhiều giai đoạn (**Multi-stage build**), loại bỏ các devDependencies thừa trong bản phát hành, giảm kích thước image xuống mức tối thiểu.

### 9.2. Docker Compose (`compose.yaml`)
* Điều phối tự động cụm dịch vụ đa container gồm:
  1. **Container `storage-service-app`:** Ứng dụng Backend NestJS chạy trên cổng `3000`.
  2. **Container `storage-service-mysql`:** Hệ quản trị CSDL MySQL 8.4 chạy trên cổng `3306`.
* **Cơ chế Healthcheck thông minh:** Ứng dụng NestJS chỉ khởi động sau khi dịch vụ MySQL đã hoàn tất kiểm tra trạng thái hoạt động (`condition: service_healthy`), loại bỏ hoàn toàn lỗi crash do CSDL chưa sẵn sàng.

### 9.3. Hạ tầng Đám mây AWS EC2
* Máy chủ ảo chạy hệ điều hành Ubuntu Linux trên nền tảng **AWS EC2**, đóng vai trò là Host Server vận hành Docker Compose.
* Thiết lập tường lửa mạng **AWS Security Groups**:
  * Mở cổng `80` (HTTP), `443` (HTTPS) và `3000` (API) cho người dùng truy cập.
  * Mở cổng `22` (SSH) có gắn cặp khóa Key Pair bảo mật cho quản trị viên.
  * **Đóng hoàn toàn cổng `3306` (MySQL)** đối với toàn bộ mạng Internet bên ngoài, chỉ cho phép ứng dụng NestJS kết nối nội bộ.

---

## 10. BẢNG MA TRẬN THƯ VIỆN & DEPENDENCIES

Chi tiết các gói thư viện được khai báo và quản lý trong `package.json`:

### 10.1. Production Dependencies (`dependencies`)
| Tên Package | Phiên bản | Nhóm chức năng |
|---|---|---|
| `@nestjs/common`, `@nestjs/core` | `^12.0.1` | Khung sườn kiến trúc NestJS |
| `@nestjs/platform-express` | `^12.0.1` | HTTP Server Engine |
| `@nestjs/config` | `^12.0.1` | Quản lý biến môi trường .env |
| `@nestjs/typeorm`, `typeorm` | `^12.0.2` / `^1.1.1` | ORM quản trị CSDL MySQL |
| `mysql2` | `^3.24.5` | Driver kết nối MySQL |
| `@aws-sdk/client-s3` | `^3.1161.0` | AWS S3 SDK v3 lưu trữ đám mây |
| `@aws-sdk/s3-request-presigner` | `^3.1161.0` | Ký link tải tệp S3 tạm thời |
| `@nestjs/passport`, `passport` | `^12.0.0` / `^0.7.0` | Middleware xác thực |
| `@nestjs/jwt`, `passport-jwt` | `^12.0.2` / `^4.0.1` | Quản lý & xác thực JWT Bearer Token |
| `bcrypt` | `^6.0.0` | Băm mật khẩu người dùng |
| `helmet` | `^8.3.0` | Bảo vệ HTTP Response Headers |
| `@nestjs/throttler` | `^6.7.1` | Rate limiting chặn DDoS & Spam |
| `@nestjs/swagger` | `^12.0.2` | Tự động sinh tài liệu Swagger UI |
| `class-validator`, `class-transformer` | `^0.15.1` / `^0.5.1` | Thẩm định & chuyển đổi dữ liệu DTO |
| `joi` | `^18.2.9` | Xác thực cấu hình biến môi trường |
| `rxjs` | `^7.8.1` | Xử lý phản ứng trong Interceptors |

### 10.2. Development Dependencies (`devDependencies`)
| Tên Package | Phiên bản | Nhóm chức năng |
|---|---|---|
| `typescript` | `^6.0.2` | Trình biên dịch ngôn ngữ TypeScript |
| `@nestjs/cli`, `@nestjs/schematics` | `^12.0.0` | Công cụ dòng lệnh CLI tạo module, service |
| `vitest`, `@vitest/coverage-v8` | `^4.1.2` | Test runner thế hệ mới & đo độ phủ test |
| `supertest` | `^7.0.0` | Giả lập HTTP request cho E2E test |
| `oxlint` | `^1.58.0` | Linter hiệu năng cao bằng Rust |
| `prettier` | `^3.4.2` | Tự động định dạng mã nguồn chuẩn hóa |
