# BỘ TÀI LIỆU ĐẶC TẢ HỆ THỐNG (SOFTWARE REQUIREMENTS SPECIFICATION - SRS)
## DỰ ÁN: SIMPLE FILE STORAGE API (HỆ THỐNG LƯU TRỮ & CHIA SẺ TỆP TIN ĐÁM MÂY)

> **Phiên bản:** 1.0  
> **Nền tảng:** NestJS 12, MySQL 8.4, TypeORM, AWS S3 / EC2  
> **Thư mục tài liệu:** `docs/`  

---

## MỤC LỤC
1. [Phần 1: Mô tả Hệ thống & Kiến trúc Tổng thể](#1-mô-tả-hệ-thống--kiến-trúc-tổng-thể)
2. [Phần 2: Mô hình hóa & Đặc tả Use Case](#2-mô-hình-hóa--đặc-tả-use-case)
3. [Phần 3: Sơ đồ Hoạt động (Activity Diagrams)](#3-sơ-đồ-hoạt-động-activity-diagrams)
4. [Phần 4: Sơ đồ Thực thể Quan hệ & Cơ sở Dữ liệu (ERD)](#4-sơ-đồ-thực-thể-quan-hệ--cơ-sở-dữ-liệu-erd)
5. [Phần 5: Danh mục Tài nguyên Đồ họa (.drawio & .svg)](#5-danh-mục-tài-nguyên-đồ-họa)

---

## 1. MÔ TẢ HỆ THỐNG & KIẾN TRÚC TỔNG THỂ

### 1.1. Bối cảnh & Mục tiêu
* **Bối cảnh:** Các hệ thống lưu trữ tệp tin trên ổ cứng cục bộ truyền thống dễ bị tràn đĩa cứng, rủi ro mất trắng dữ liệu khi phần cứng gặp sự cố và thiếu khả năng phân quyền đa cấp.
* **Mục tiêu:** Xây dựng dịch vụ RESTful API hoàn chỉnh theo chuẩn Cloud-Native, phân tách giữa máy chủ tính toán (**AWS EC2**) và kho lưu trữ đối tượng (**AWS S3**), cam kết độ bền dữ liệu $99.999999999\%$.

### 1.2. Kiến trúc Phân tầng (Layered Architecture)
```mermaid
flowchart TD
    Client["💻 Client (Web / Mobile / Third-party)"]
    
    subgraph Gateway ["Tầng Điều phối & Bảo mật"]
        Helmet["Helmet (HTTP Headers)"]
        Throttler["Throttler (Rate Limit 200 req/min)"]
        JwtGuard["Passport JWT Guard"]
        Filter["AllExceptionsFilter"]
    end

    subgraph Service ["Tầng Dịch vụ Ứng dụng (NestJS)"]
        Auth["Auth & Users"]
        Folder["Folders (Cây thư mục)"]
        File["Files (Tệp tin & Streaming)"]
        Share["File Shares (Chia sẻ Email)"]
        Link["Share Links (Link công khai 64-hex)"]
    end

    subgraph StorageStrategy ["Tầng Trừu tượng hóa Lưu trữ (Strategy Pattern)"]
        StorageInterface["Interface: StorageService"]
        LocalDriver["LocalStorageService"]
        S3Driver["S3StorageService (@aws-sdk/client-s3)"]
    end

    subgraph StorageLayer ["Tầng Dữ liệu & Đám mây"]
        MySQL[("🗄️ MySQL 8.4 Database")]
        AWSS3[("☁️ AWS S3 Bucket")]
    end

    Client --> Gateway --> Service
    Service --> MySQL
    Service --> StorageInterface
    StorageInterface -.-> LocalDriver
    StorageInterface -.-> S3Driver --> AWSS3
```

### 1.3. Các phân hệ chức năng chính
1. **Xác thực & Bảo mật (Auth & Users):** Đăng ký, đăng nhập JWT, mật khẩu mã hóa bcrypt, tìm kiếm tài khoản theo email.
2. **Cây thư mục đa cấp (Folders):** Quản lý thư mục cha-con đệ quy, breadcrumbs điều hướng, đổi tên và xóa cascade.
3. **Quản lý Tệp tin (Files):** Tải lên tối đa 50MB, sinh khóa lưu trữ UUID ngẫu nhiên duy nhất, tải về và xem trước luồng nhị phân `StreamableFile`, xóa tệp cascade.
4. **Chia sẻ Nội bộ (File Shares):** Cấp quyền theo email với 2 mức (`VIEW` và `DOWNLOAD`), tự động chuyển visibility thành `SHARED`.
5. **Liên kết Công khai (Share Links):** Sinh token 64 ký tự hex bảo mật cao (`crypto.randomBytes(32)`), hỗ trợ thời hạn hết hạn (`expires_at`) và thu hồi tức thì.

---

## 2. MÔ HÌNH HÓA & ĐẶC TẢ USE CASE

### 2.1. Phân loại Tác nhân (Actors)
* **Khách vãng lai (Guest):** Chưa đăng nhập. Được đăng ký, đăng nhập, hoặc xem/tải tệp qua liên kết công khai (Public Link kèm token).
* **Thành viên (Registered User):** Tác nhân cơ sở đã xác thực JWT.
* **Chủ sở hữu tệp (File Owner):** Kế thừa từ Thành viên. Toàn quyền CRUD trên tệp tin và thư mục của mình.
* **Người nhận chia sẻ (Shared User):** Kế thừa từ Thành viên. Xem danh sách tệp được chia sẻ, xem trước hoặc tải về theo quyền được cấp.
* **Quản trị viên (Administrator):** Kế thừa từ Thành viên. Quản lý người dùng và theo dõi thống kê hệ thống.

### 2.2. Sơ đồ Use Case Tổng quát
```mermaid
flowchart TD
    User["👤 Thành viên (User)"]

    subgraph Left [" "]
        Guest["👤 Khách vãng lai"]
        Owner["👤 Chủ sở hữu tệp"]
    end

    subgraph Right [" "]
        SharedUser["👥 Người nhận share"]
        Admin["🛡️ Quản trị viên"]
    end

    subgraph System ["HỆ THỐNG LƯU TRỮ VÀ CHIA SẺ TỆP TIN"]
        UC_Login(["Đăng nhập"])
        UC_Profile(["Quản lý hồ sơ"])
        UC_Search(["Tìm người dùng qua Email"])

        UC_Register(["Đăng ký tài khoản"])
        UC_PublicAccess(["Xem & Tải qua Link công khai"])

        UC_Upload(["Tải lên tệp tin (Max 50MB)"])
        UC_Folder(["Quản lý thư mục (Tạo, Đổi tên, Xóa)"])
        UC_List(["Tra cứu & Lọc tệp cá nhân"])
        UC_Organize(["Chuyển thư mục & Đổi hiển thị"])
        UC_ShareEmail(["Chia sẻ tệp qua Email"])
        UC_PublicLink(["Quản lý Public Share Link"])
        UC_Delete(["Xóa tệp tin"])

        UC_Preview(["Xem trước tệp (Preview)"])
        UC_Download(["Tải xuống tệp tin (Download)"])
        UC_SharedWithMe(["Xem tệp được chia sẻ với tôi"])

        UC_AdminUsers(["Quản lý tài khoản người dùng"])
        UC_AdminStats(["Xem báo cáo & Giám sát dung lượng"])
    end

    Owner --|> User
    SharedUser --|> User
    Admin --|> User

    User --- UC_Login
    User --- UC_Profile
    User --- UC_Search

    Guest --- UC_Register
    Guest --- UC_PublicAccess

    Owner --- UC_Upload
    Owner --- UC_Folder
    Owner --- UC_List
    Owner --- UC_Organize
    Owner --- UC_ShareEmail
    Owner --- UC_PublicLink
    Owner --- UC_Delete

    SharedUser --- UC_Preview
    SharedUser --- UC_Download
    SharedUser --- UC_SharedWithMe

    Admin --- UC_AdminUsers
    Admin --- UC_AdminStats
```

---

## 3. SƠ ĐỒ HOẠT ĐỘNG (ACTIVITY DIAGRAMS)

### 3.1. Quy trình Tải lên Tệp tin (Upload Workflow - Phân làn Swimlanes)
```mermaid
flowchart TD
    subgraph Client ["👤 Người dùng"]
        Start([● Bắt đầu]) --> SelectFile["Chọn tệp & thư mục"]
        SelectFile --> SendPost["Gửi POST /api/files/upload\n(Form-data + JWT)"]
        RecvErr["Nhận lỗi 4xx/5xx"] --> EndErr([◉ Kết thúc lỗi])
        RecvOk["Nhận 201 Created"] --> EndOk([◉ Hoàn thành])
    end

    subgraph Server ["⚙️ Backend NestJS"]
        CheckAuth{"1. JWT hợp lệ?"}
        CheckSize{"2. Size ≤ 50MB?"}
        CheckFolder{"3. Thư mục hợp lệ?"}
        GenUUID["Sinh UUID Storage Key duy nhất"]
        CatchErr["AllExceptionsFilter chuẩn hóa lỗi"]
    end

    subgraph StorageDriver ["☁️ AWS S3 Storage"]
        S3Put["Ghi đối tượng: PutObjectCommand"]
        CheckS3{"Ghi thành công?"}
    end

    subgraph DB ["🗄️ MySQL Database"]
        VerifyFolder["Kiểm tra quyền sở hữu folderId"]
        SaveFileMeta["Lưu bản ghi vào bảng files"]
    end

    SendPost --> CheckAuth
    CheckAuth -- Không --> CatchErr
    CheckAuth -- Có --> CheckSize
    CheckSize -- Sai --> CatchErr
    CheckSize -- Đúng --> CheckFolder
    CheckFolder -- Có folderId --> VerifyFolder --> CheckFolder
    CheckFolder -- Không tồn tại --> CatchErr
    CheckFolder -- Hợp lệ --> GenUUID --> S3Put --> CheckS3
    CheckS3 -- Lỗi --> CatchErr
    CheckS3 -- Thành công --> SaveFileMeta --> RecvOk
    CatchErr --> RecvErr
```

---

## 4. SƠ ĐỒ THỰC THỂ QUAN HỆ & CƠ SỞ DỮ LIỆU (ERD)

### 4.1. Sơ đồ Quan hệ Thực thể
```mermaid
erDiagram
    USERS ||--o{ FOLDERS : "sở hữu (user_id)"
    USERS ||--o{ FILES : "sở hữu (user_id)"
    USERS ||--o{ FILE_SHARES : "người nhận (shared_with_user_id)"
    FOLDERS ||--o{ FOLDERS : "thư mục cha (parent_id)"
    FOLDERS |o--o{ FILES : "chứa (folder_id)"
    FILES ||--o{ FILE_SHARES : "chia sẻ (file_id)"
    FILES ||--o{ SHARE_LINKS : "phát hành (file_id)"

    USERS {
        int id PK
        string email UK
        string password
        string full_name
        string username UK
        enum role "USER | ADMIN"
        datetime created_at
        datetime updated_at
    }

    FOLDERS {
        int id PK
        int user_id FK
        string name
        int parent_id FK
        datetime created_at
        datetime updated_at
    }

    FILES {
        int id PK
        int user_id FK
        int folder_id FK
        string original_name
        string storage_key UK
        string mime_type
        bigint size
        enum visibility "PRIVATE | SHARED | PUBLIC"
        datetime created_at
        datetime updated_at
    }

    FILE_SHARES {
        int id PK
        int file_id FK
        int shared_with_user_id FK
        enum permission "VIEW | DOWNLOAD"
        datetime created_at
        datetime updated_at
    }

    SHARE_LINKS {
        int id PK
        int file_id FK
        string token UK
        boolean is_active
        datetime expires_at
        datetime created_at
    }
```

### 4.2. Toàn vẹn Tham chiếu (Foreign Key Rules)
* `users` $\rightarrow$ `files`, `folders`, `file_shares`: **`ON DELETE CASCADE`** (Xóa user sẽ xóa sạch dữ liệu liên quan).
* `files` $\rightarrow$ `file_shares`, `share_links`: **`ON DELETE CASCADE`** (Xóa file sẽ xóa các lượt chia sẻ và public link).
* `folders` $\rightarrow$ `folders.parent_id`: **`ON DELETE CASCADE`** (Xóa thư mục cha xóa luôn thư mục con).
* `folders` $\rightarrow$ `files.folder_id`: **`ON DELETE SET NULL`** (An toàn: Xóa thư mục thì file không bị xóa mà đưa về Root).

---

## 5. DANH MỤC TÀI NGUYÊN ĐỒ HỌA

Tất cả các sơ đồ đều được lưu dưới 2 phiên bản: ảnh vector `.svg` (để xem trên trình duyệt hoặc chèn Word) và file gốc `.drawio` (để mở chỉnh sửa trên [draw.io](https://app.diagrams.net)):

| Sơ đồ | File ảnh Vector SVG (Xem ngay) | File gốc Draw.io (Chỉnh sửa) |
|---|---|---|
| **Sơ đồ Use Case tổng quát** | [`docs/use-case-diagram.svg`](./use-case-diagram.svg) | [`docs/use-case-diagram.drawio`](./use-case-diagram.drawio) |
| **Sơ đồ Hoạt động (Upload)** | [`docs/activity-diagram-upload.svg`](./activity-diagram-upload.svg) | [`docs/activity-diagram.drawio`](./activity-diagram.drawio) |
| **Sơ đồ Thực thể Quan hệ (ERD)** | [`docs/erd-diagram.svg`](./erd-diagram.svg) | [`docs/erd-diagram.drawio`](./erd-diagram.drawio) |
| **Tài liệu Tổng hợp Công nghệ** | [`docs/TECH_STACK.md`](./TECH_STACK.md) | *(Báo cáo chi tiết công nghệ)* |
| **Báo cáo Thiết kế & Dịch vụ AWS** | [`docs/Mo_ta_bai_toan_va_dich_vu_AWS.docx`](./Mo_ta_bai_toan_va_dich_vu_AWS.docx) | *(Tài liệu Word)* |
