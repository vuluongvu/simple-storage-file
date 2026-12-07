# Hướng dẫn Triển khai Chi tiết Hệ thống Simple Storage lên AWS & Vercel

Tài liệu này hướng dẫn đầy đủ từ A–Z quy trình thiết kế hạ tầng, cấu hình bảo mật, đóng gói container, triển khai vận hành (**Deployment**) và tự động hóa **CI/CD** cho hệ thống lưu trữ & chia sẻ tệp tin đám mây **Simple Storage** trên nền tảng **Amazon Web Services (AWS)** kết hợp **Vercel**.

- **Website Production:** https://simple-storage-nu.vercel.app/
- **Kho mã nguồn Backend (NestJS + Docker):** `https://github.com/vuluongvu/simple-storage-file.git`
- **Kho mã nguồn Frontend (Angular + Vercel Proxy):** `https://github.com/vuluongvu/simple-storage-file-fe.git`
- **Tài liệu Đặc tả Hệ thống & Sơ đồ (SRS / ERD / Use Case):** Xem trong thư mục [`docs/`](./docs/)

> [!TIP]
> **Xem bản Hướng dẫn Cài đặt & Deploy đầy đủ (FE + BE) kèm 18 ảnh chụp màn hình từng bước tại:** [**`docs/DEPLOYMENT_TUTORIAL.md`**](./docs/DEPLOYMENT_TUTORIAL.md)

---

## Mục lục

1. [Tổng quan Kiến trúc Triển khai trên Đám mây](#1-tổng-quan-kiến-trúc-triển-khai-trên-đám-mây)
2. [Chuẩn bị & Thông số Hạ tầng Tham chiếu](#2-chuẩn-bị--thông-số-hạ-tầng-tham-chiếu)
3. [Quy trình Triển khai Chi tiết Từng bước (Step-by-Step)](#3-quy-trình-triển-khai-chi-tiết-từng-bước-step-by-step)
   - [Bước 1: Chuẩn bị Tài khoản AWS, Chọn Region & Cài Cảnh báo Chi phí](#bước-1-chuẩn-bị-tài-khoản-aws-chọn-region--cài-cảnh-báo-chi-phí)
   - [Bước 2: Tạo & Cấu hình Bảo mật Bucket Amazon S3](#bước-2-tạo--cấu-hình-bảo-mật-bucket-amazon-s3)
   - [Bước 3: Thiết lập AWS IAM Policy & IAM Role (Không dùng Access Key tĩnh)](#bước-3-thiết-lập-aws-iam-policy--iam-role-không-dùng-access-key-tĩnh)
   - [Bước 4: Khởi tạo Máy chủ ảo Amazon EC2 & Cấu hình Security Group](#bước-4-khởi-tạo-máy-chủ-ảo-amazon-ec2--cấu-hình-security-group)
   - [Bước 5: Kết nối SSH, Tạo Swap RAM & Cài đặt Docker trên Ubuntu EC2](#bước-5-kết-nối-ssh-tạo-swap-ram--cài-đặt-docker-trên-ubuntu-ec2)
   - [Bước 6: Cấu hình Biến Môi trường (`.env`) & Chạy Backend bằng Docker Compose](#bước-6-cấu-hình-biến-môi-trường-env--chạy-backend-bằng-docker-compose)
   - [Bước 7: Triển khai Giao diện Frontend lên Vercel & Cấu hình HTTPS Reverse Proxy](#bước-7-triển-khai-giao-diện-frontend-lên-vercel--cấu-hình-https-reverse-proxy)
   - [Bước 8: Kiểm thử Nghiệm thu End-to-End sau khi Triển khai](#bước-8-kiểm-thử-nghiệm-thu-end-to-end-sau-khi-triển-khai)
4. [Thiết lập Tự động hóa CI/CD với GitHub Actions](#4-thiết-lập-tự-động-hóa-cicd-với-github-actions)
5. [Các lệnh Quản trị, Giám sát & Sao lưu Vận hành trên EC2](#5-các-lệnh-quản-trị-giám-sát--sao-lưu-vận-hành-trên-ec2)
6. [Chạy Môi trường Phát triển Cục bộ (Local Development)](#6-chạy-môi-trường-phát-triển-cục-bộ-local-development)
7. [Cẩm nang Xử lý Sự cố Thực tế (Troubleshooting)](#7-cẩm-nang-xử-lý-sự-cố-thực-tế-troubleshooting)

---

## 1. Tổng quan Kiến trúc Triển khai trên Đám mây

```mermaid
flowchart LR
    User["Trình duyệt Người dùng"] -- "1. HTTPS (443)" --> Vercel["Vercel Edge CDN & Serverless Proxy (/api/*)"]
    Vercel -- "2. HTTP Stream (:3000)" --> SG["AWS Security Group"]
    subgraph AWS["AWS Cloud — Region: ap-southeast-2 (Sydney)"]
        SG --> EC2["Amazon EC2 (Ubuntu 24.04 LTS · t3.small · 20 GiB EBS)"]
        subgraph Docker["Docker Compose Network"]
            App["storage-service-app (NestJS 12 · Node 24)"]
            DB["storage-service-mysql (MySQL 8.4)"]
            Vol[("Docker Volume: storage_mysql_data")]
            App -- "3. TCP :3306 (Metadata)" --> DB
            DB --- Vol
        end
        EC2 --- Docker
        IAM["IAM Role: simple-storage-file-ec2-role"] -. "4. Temporary Credentials (IMDS)" .-> EC2
        App -- "5. AWS SDK v3 (Put/Get/Delete/Presigned URL)" --> S3["Amazon S3 Private Bucket (user_N/<uuid>.ext)"]
    end
```

### Giải thích luồng hoạt động & quyết định kiến trúc
1. **Lớp Giao diện & HTTPS Proxy (`Vercel`):** Người dùng truy cập ứng dụng Angular qua `HTTPS` trên mạng CDN của Vercel. Mọi lời gọi `/api/*` được hàm Serverless Proxy (`api/index.js` với `bodyParser: false`) stream nguyên vẹn dữ liệu nhị phân (`multipart/form-data` upload / file download) về cổng `3000` của EC2, giải quyết triệt để lỗi trình duyệt chặn *Mixed Content (HTTPS → HTTP)*.
2. **Lớp Tính toán & Cơ sở dữ liệu (`Amazon EC2` + `Docker Compose`):** Máy chủ EC2 chạy 2 container độc lập có cơ chế tự phục hồi (`restart: unless-stopped`):
   - `storage-service-app`: Xử lý xác thực JWT/OTP/Google OAuth, phân quyền thư mục, kiểm soát hạn mức lưu trữ (`50 GB/tài khoản`) và điều phối đọc/ghi S3.
   - `storage-service-mysql`: Lưu dữ liệu có cấu trúc (tài khoản, cây thư mục, quyền chia sẻ, khóa `storage_key` dẫn tới S3), gắn `Docker Volume` để không mất dữ liệu khi cập nhật hay khởi động lại container.
3. **Lớp Lưu trữ Đối tượng (`Amazon S3`):** Toàn bộ nội dung tệp vật lý được tách khỏi ổ đĩa EC2 và đưa lên bucket S3 riêng tư (*Block All Public Access*). Hệ thống tự sinh khóa định danh chống trùng lặp theo cấu trúc `user_<userId>/<UUID>.<ext>`.
4. **Lớp Phân quyền & Bảo mật (`AWS IAM Role` + `Security Group`):** Backend dùng `@aws-sdk/client-s3` tự động nhận chứng chỉ tạm thời xoay vòng từ **EC2 Instance Metadata Service (IMDS)** thông qua `IAM Role` — tuyệt đối không lưu `AWS_ACCESS_KEY_ID` hay `AWS_SECRET_ACCESS_KEY` tĩnh trên máy chủ.

---

## 2. Chuẩn bị & Thông số Hạ tầng Tham chiếu

| Hạng mục | Dịch vụ / Công nghệ | Cấu hình khuyến nghị đã kiểm chứng | Chi phí tham khảo (`ap-southeast-2`) |
| :--- | :--- | :--- | :--- |
| **Vùng hạ tầng (Region)** | AWS Region | `Asia Pacific (Sydney) — ap-southeast-2` | Miễn phí truyền dữ liệu nội bộ EC2 ↔ S3 |
| **Máy chủ ứng dụng** | Amazon EC2 + EBS | `t3.small` (2 vCPU, 2 GiB RAM), `Ubuntu 24.04 LTS`, `20 GiB gp3` | ~21,19 USD / tháng (730 giờ) |
| **Địa chỉ mạng** | Public IPv4 | 1 Public IPv4 gắn trực tiếp cho EC2 | ~3,65 USD / tháng |
| **Cơ sở dữ liệu** | MySQL 8.4 (Docker) | Chạy chung trên EC2 qua Docker Volume | 0 USD (tiết kiệm chi phí thuê RDS riêng) |
| **Kho lưu trữ tệp** | Amazon S3 Standard | Bucket riêng tư, giới hạn 50 MB/lần upload, quota 50 GB/user | ~0,025 USD / GB + phí request nhỏ |
| **Bảo mật & Phân quyền** | AWS IAM & Security Group | IAM Role gắn EC2 (4 quyền S3 tối thiểu) + Firewall theo cổng | 0 USD |
| **Frontend & CDN** | Vercel (Hobby Plan) | Angular 21 + Serverless HTTP Stream Proxy | 0 USD |

> Với tài khoản **AWS Free Plan** (tặng `100 – 200 USD Credit` trong 6 tháng), toàn bộ chi phí thử nghiệm trên được trừ trực tiếp vào gói Credit (**thực trả: 0đ**).

---

## 3. Quy trình Triển khai Chi tiết Từng bước (Step-by-Step)

### Bước 1: Chuẩn bị Tài khoản AWS, Chọn Region & Cài Cảnh báo Chi phí

1. Đăng nhập vào **AWS Management Console** (`https://console.aws.amazon.com/`).
2. Tại thanh điều hướng góc trên bên phải, chuyển Region sang **`Asia Pacific (Sydney) ap-southeast-2`**.
   > **Quan trọng:** Phải giữ đúng Region `ap-southeast-2` xuyên suốt khi tạo cả **S3** lẫn **EC2** để tránh lỗi lệch vùng và không phát sinh phí băng thông liên vùng.
3. *(Khuyến nghị an toàn chi phí)* Mở dịch vụ **Billing and Cost Management** ➔ **Budgets** ➔ **Create budget** ➔ chọn mẫu **Zero spend budget** hoặc đặt ngưỡng cảnh báo email (ví dụ `10 USD`) để kiểm soát chặt chẽ mức tiêu thụ Credit.

---

### Bước 2: Tạo & Cấu hình Bảo mật Bucket Amazon S3

1. Trên thanh tìm kiếm AWS Console, gõ **`S3`** ➔ mở **Amazon S3** ➔ nhấn **Create bucket**.
2. Thiết lập các mục cấu hình:
   - **AWS Region:** `Asia Pacific (Sydney) ap-southeast-2`.
   - **Bucket type:** `General purpose`.
   - **Bucket name:** Đặt tên chữ thường, duy nhất trên toàn cầu (ví dụ: `simple-storage-file-bucket-866409327152-ap-southeast-2-an`). Ghi nhớ tên này để điền vào IAM Policy và file `.env`.
   - **Object Ownership:** Chọn **ACLs disabled (recommended)** (mọi đối tượng trong bucket đều thuộc quyền quản lý tập trung của chủ bucket và kiểm soát qua IAM Policy).
   - **Block Public Access settings for this bucket:** **Giữ nguyên dấu tích ở _Block all public access_**.
     > Người dùng không bao giờ truy cập thẳng URL gốc của bucket S3. Mọi thao tác tải lên/tải xuống đều được Backend kiểm tra quyền sở hữu/chia sẻ rồi stream dữ liệu hoặc cấp *Presigned URL* có chữ ký thời hạn. Nhờ đó cũng **không cần mở cấu hình CORS công khai** trên S3.
   - **Bucket Versioning:** `Disable` (tiết kiệm dung lượng cho môi trường đồ án).
   - **Default encryption:** `Server-side encryption with Amazon S3 managed keys (SSE-S3)` — `Enable`.
3. Nhấn **Create bucket** để hoàn tất.

---

### Bước 3: Thiết lập AWS IAM Policy & IAM Role (Không dùng Access Key tĩnh)

Thay vì tạo *IAM User* rồi sinh `Access Key / Secret Key` dễ bị lộ trên GitHub, ta tạo **IAM Role** gắn thẳng vào phần cứng ảo hóa của EC2.

#### 3.1. Tạo IAM Policy theo nguyên tắc Đặc quyền tối thiểu (Least Privilege)
1. Mở dịch vụ **IAM** ➔ menu trái chọn **Policies** ➔ nhấn **Create policy**.
2. Chuyển sang chế độ soạn thảo **JSON** và dán chính xác nội dung dưới đây (thay `<TEN_BUCKET_CUA_BAN>` bằng tên bucket vừa tạo ở Bước 2):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AllowListTargetBucket",
      "Effect": "Allow",
      "Action": [
        "s3:ListBucket"
      ],
      "Resource": "arn:aws:s3:::<TEN_BUCKET_CUA_BAN>"
    },
    {
      "Sid": "AllowReadWriteDeleteObjectsInBucket",
      "Effect": "Allow",
      "Action": [
        "s3:GetObject",
        "s3:PutObject",
        "s3:DeleteObject"
      ],
      "Resource": "arn:aws:s3:::<TEN_BUCKET_CUA_BAN>/*"
    }
  ]
}
```

3. Nhấn **Next**:
   - **Policy name:** `SimpleStorageS3AccessPolicy`
   - **Description:** `Cho phep EC2 doc, ghi, xoa va liet ke object duy nhat tren bucket Simple Storage`
4. Nhấn **Create policy**.

#### 3.2. Tạo IAM Role dành cho EC2
1. Tại giao diện **IAM** ➔ chọn **Roles** ➔ nhấn **Create role**.
2. **Step 1 (Select trusted entity):**
   - **Trusted entity type:** Chọn **AWS service**.
   - **Service or use case:** Chọn **EC2** ➔ nhấn **Next**.
3. **Step 2 (Add permissions):**
   - Gõ tìm kiếm `SimpleStorageS3AccessPolicy`, tích chọn ô bên cạnh ➔ nhấn **Next**.
4. **Step 3 (Name, review, and create):**
   - **Role name:** `simple-storage-file-ec2-role`
   - Kiểm tra mục *Trusted entities* hiển thị `ec2.amazonaws.com` ➔ nhấn **Create role**.

---

### Bước 4: Khởi tạo Máy chủ ảo Amazon EC2 & Cấu hình Security Group

1. Mở dịch vụ **EC2** (đảm bảo góc trên phải đang ở **`ap-southeast-2`**) ➔ chọn **Instances** ➔ **Launch instances**.
2. Điền tuần tự các mục cấu hình:
   - **Name and tags:** `storage-service`
   - **Application and OS Images (AMI):** Chọn **Ubuntu** ➔ `Ubuntu Server 24.04 LTS (HVM), SSD Volume Type` — kiến trúc `64-bit (x86)`.
   - **Instance type:** Chọn **`t3.small`** (2 vCPU, 2 GiB Memory — đủ chạy mượt đồng thời cả NestJS và MySQL 8.4).
   - **Key pair (login):** Nhấn **Create new key pair**:
     - **Key pair name:** `storage-service-key`
     - **Key pair type:** `RSA`
     - **Private key file format:** `.pem`
     - Nhấn **Create key pair** và lưu tệp `storage-service-key.pem` vào thư mục an toàn trên máy tính.
3. **Network settings:** Nhấn nút **Edit** bên góc phải mục Network settings:
   - **Auto-assign public IP:** `Enable`
   - **Firewall (security groups):** Chọn **Create security group**, đặt tên ví dụ `storage-service-sg`, và thêm đủ **4 Inbound rules** sau:

| Rule | Type | Protocol | Port range | Source type / CIDR | Giải thích |
| :---: | :--- | :---: | :---: | :--- | :--- |
| 1 | **SSH** | TCP | `22` | `My IP` (`/32`) hoặc `0.0.0.0/0` | Dùng `My IP` khi chỉ SSH từ máy cá nhân; đổi sang `0.0.0.0/0` nếu bật CD tự động từ GitHub Actions |
| 2 | **Custom TCP** | TCP | `3000` | `Anywhere-IPv4` (`0.0.0.0/0`) | Cổng để Vercel Reverse Proxy và Swagger UI gọi vào Backend NestJS |
| 3 | **HTTP** | TCP | `80` | `Anywhere-IPv4` (`0.0.0.0/0`) | Dự phòng khi gắn thêm Nginx / tên miền riêng |
| 4 | **HTTPS** | TCP | `443` | `Anywhere-IPv4` (`0.0.0.0/0`) | Dự phòng SSL trực tiếp trên EC2 |

   > **Lưu ý bảo mật:** Tuyệt đối **không mở cổng `3306` (MySQL)** ra ngoài Security Group. Container NestJS giao tiếp với MySQL hoàn toàn qua mạng nội bộ Docker (`DB_HOST=mysql`).

4. **Configure storage:** Sửa dung lượng ổ gốc từ `8 GiB` lên **`20` GiB**, loại ổ **`gp3`**.
5. **Advanced details (Bước rất dễ quên):**
   - Kéo xuống mở rộng **Advanced details**.
   - Tại mục **IAM instance profile**, chọn **`simple-storage-file-ec2-role`** (nếu quên chọn lúc tạo, sau khi máy chạy vẫn có thể gắn bù bằng cách chọn Instance ➔ *Actions* ➔ *Security* ➔ *Modify IAM role*).
6. Nhấn **Launch instance**. Chờ khoảng 1–2 phút tới khi cột **Instance state** báo `Running` và cột **Status check** đạt `3/3 checks passed`. Ghi lại địa chỉ **Public IPv4 address** (ví dụ: `3.25.190.167`).

---

### Bước 5: Kết nối SSH, Tạo Swap RAM & Cài đặt Docker trên Ubuntu EC2

#### 5.1. Cấp quyền tệp khóa `.pem` và kết nối SSH

- **Nếu dùng Linux / macOS / Git Bash:**
  ```bash
  chmod 400 storage-service-key.pem
  ssh -i "storage-service-key.pem" ubuntu@<EC2_PUBLIC_IP>
  ```

- **Nếu dùng Windows PowerShell** (tránh lỗi `WARNING: UNPROTECTED PRIVATE KEY FILE!`):
  ```powershell
  icacls.exe ".\storage-service-key.pem" /inheritance:r
  icacls.exe ".\storage-service-key.pem" /grant:r "$($env:USERNAME):(R)"
  ssh -i ".\storage-service-key.pem" ubuntu@<EC2_PUBLIC_IP>
  ```

#### 5.2. Tạo 2 GB Swap RAM trên Ubuntu (Chống tràn bộ nhớ khi build Docker trên `t3.small`)
Quá trình `npm ci` và biên dịch TypeScript (`nest build`) bên trong Docker cùng lúc MySQL đang chạy có thể chạm ngưỡng 2 GiB RAM vật lý. Tạo thêm 2 GB Swap giúp máy chủ không bao giờ bị treo:

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h
```

#### 5.3. Cài đặt Git, Docker Engine & Docker Compose Plugin chính thức
```bash
sudo apt-get update -y
sudo apt-get install -y ca-certificates curl git
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt-get update -y
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# Cho phép tài khoản ubuntu chạy lệnh docker không cần gõ sudo
sudo usermod -aG docker $USER
newgrp docker

# Kiểm tra phiên bản
docker --version && docker compose version
```

---

### Bước 6: Cấu hình Biến Môi trường (`.env`) & Chạy Backend bằng Docker Compose

#### 6.1. Tải mã nguồn về thư mục chuẩn `~/apps/simple-storage-file`
> Giữ đúng đường dẫn `~/apps/simple-storage-file` để khớp sẵn với script tự động hóa CI/CD trong `.github/workflows/cicd.yml`.

```bash
mkdir -p ~/apps && cd ~/apps
git clone https://github.com/vuluongvu/simple-storage-file.git
cd simple-storage-file
cp .env.example .env
nano .env
```

#### 6.2. Điền đầy đủ nội dung tệp `.env` trên máy chủ EC2

```env
# 1. Cấu hình Server & CORS (nhiều origin cách nhau bằng dấu phẩy, không có dấu cách)
PORT=3000
NODE_ENV=production
CORS_ORIGIN=https://simple-storage-nu.vercel.app,http://localhost:4200

# 2. Cấu hình MySQL 8.4 (BẮT BUỘC đặt DB_HOST=mysql theo tên service trong compose.yaml)
DB_HOST=mysql
DB_PORT=3306
DB_USERNAME=storage_user
DB_PASSWORD=<DAT_MAT_KHAU_DB_MANH>
DB_NAME=storage_online
MYSQL_ROOT_PASSWORD=<DAT_MAT_KHAU_ROOT_MANH>

# 3. Xác thực JWT (BẮT BUỘC dài tối thiểu 32 ký tự theo Joi ValidationSchema)
JWT_SECRET=<CHUOI_NGAU_NHIEN_TOI_THIEU_32_KY_TU>
JWT_EXPIRATION=24h

# 4. Cấu hình Lưu trữ AWS S3
# Đặt STORAGE_DRIVER=s3 để kích hoạt S3StorageService thay cho LocalStorageService.
# ĐỂ TRỐNG 2 dòng Access Key bên dưới để AWS SDK tự động lấy quyền qua IAM Role của EC2!
STORAGE_DRIVER=s3
UPLOAD_DIR=./uploads
MAX_FILE_SIZE_MB=50
AWS_REGION=ap-southeast-2
AWS_BUCKET_NAME=<TEN_BUCKET_CUA_BAN>
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=

# 5. Cấu hình gửi Email OTP xác thực tài khoản & quên mật khẩu (Gmail App Password)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=<DIA_CHI_GMAIL_CUA_BAN>
SMTP_PASSWORD=<MAT_KHAU_UNG_DUNG_16_KY_TU>
MAIL_FROM="Simple Storage" <no-reply@simplestorage.app>

# 6. Đăng nhập Google OAuth 2.0 (Trỏ callback qua tên miền HTTPS của Vercel)
GOOGLE_CLIENT_ID=<GOOGLE_OAUTH_CLIENT_ID>
GOOGLE_CLIENT_SECRET=<GOOGLE_OAUTH_CLIENT_SECRET>
GOOGLE_CALLBACK_URL=https://simple-storage-nu.vercel.app/api/auth/google/callback
FRONTEND_URL=https://simple-storage-nu.vercel.app
```
*(Nhấn `Ctrl + O` ➔ `Enter` để lưu và `Ctrl + X` để thoát `nano`).*

#### 6.3. Build container, khởi chạy dịch vụ & tạo bảng dữ liệu (Migration)

```bash
# 1. Đóng gói image NestJS (Node 24 Alpine) và khởi chạy cả MySQL 8.4 + App ở chế độ nền
docker compose up -d --build

# 2. Theo dõi tiến trình chờ MySQL đạt trạng thái (healthy) và NestJS khởi động xong
docker compose ps
docker compose logs -f app
```
*(Khi thấy dòng `Nest application successfully started` và `Application is running on port 3000`, nhấn `Ctrl + C` để thoát xem log).*

```bash
# 3. Chạy TypeORM Migration để khởi tạo đầy đủ các bảng (users, folders, files, file_shares, share_links)
docker compose exec app npm run migration:run
```

#### 6.4. Kiểm tra xác nhận Backend trên EC2 đã sẵn sàng

```bash
# Kiểm tra phản hồi HTTP nội bộ (kết quả mong đợi: {"statusCode":200,"message":"Success","data":"Hello World!",...})
curl -s http://localhost:3000/api

# Kiểm tra tài nguyên tiêu thụ thực tế của 2 container
docker stats --no-stream
```

Từ trình duyệt trên máy tính cá nhân, mở thử:
- `http://<EC2_PUBLIC_IP>:3000/api` ➔ Nhận JSON `200 Success`.
- `http://<EC2_PUBLIC_IP>:3000/api/docs` ➔ Giao diện tài liệu **Swagger UI** hiển thị đầy đủ các nhóm API.

---

### Bước 7: Triển khai Giao diện Frontend lên Vercel & Cấu hình HTTPS Reverse Proxy

Vì trang web trên Vercel chạy giao thức bảo mật **`HTTPS`**, còn Backend trên EC2 chạy **`HTTP` cổng `3000`**, nếu trình duyệt gọi trực tiếp sang `http://<EC2_PUBLIC_IP>:3000` sẽ bị chặn bởi chính sách **Mixed Content**.

Dự án giải quyết bằng cơ chế **Serverless HTTP Stream Proxy** đặt ngay trong kho mã nguồn Frontend (`storage-service-fe`):

1. Trong kho `simple-storage-file-fe`, kiểm tra tệp `api/index.js` và đảm bảo thông số `host` trỏ đúng vào **Public IPv4** hiện tại của máy chủ EC2:
   ```js
   const proxyReq = http.request(
     {
       host: '<EC2_PUBLIC_IP>', // Ví dụ: '3.25.190.167'
       port: 3000,
       path: targetPath,
       method: req.method,
       headers: headers,
     },
     // ...
   );
   ```
   *(Tệp `vercel.json` đã cấu hình sẵn rewrite mọi đường dẫn `/api(.*)` vào `/api/index.js?__path=$1` kèm `bodyParser: false` để truyền luồng upload file trực tiếp không giới hạn bộ đệm).*
2. Truy cập [https://vercel.com/new](https://vercel.com/new), đăng nhập bằng **GitHub** và nhấn **Import** kho mã nguồn **`simple-storage-file-fe`**.
3. Kiểm tra thiết lập Build tự động của Vercel:
   - **Framework Preset:** `Angular`
   - **Build Command:** `ng build` (hoặc `npm run build`)
   - **Output Directory:** `dist/storage-service-fe/browser`
4. Nhấn **Deploy**. Sau khoảng 1 phút, Vercel cấp tên miền `https://<ten-du-an>.vercel.app/`.
5. *(Nếu dùng Đăng nhập bằng Google)* Mở **Google Cloud Console** ➔ **APIs & Services** ➔ **Credentials** ➔ thêm các URL sau vào OAuth 2.0 Client ID:
   - **Authorized JavaScript origins:** `https://<ten-du-an>.vercel.app`
   - **Authorized redirect URIs:** `https://<ten-du-an>.vercel.app/api/auth/google/callback`
   Đồng thời đảm bảo `CORS_ORIGIN`, `FRONTEND_URL` và `GOOGLE_CALLBACK_URL` trong `.env` trên EC2 khớp với tên miền Vercel này (nếu vừa sửa `.env` trên EC2, chạy `docker compose up -d --force-recreate app`).

---

### Bước 8: Kiểm thử Nghiệm thu End-to-End sau khi Triển khai

Thực hiện lần lượt 5 bước kiểm tra sau để xác nhận toàn bộ chuỗi **Vercel ↔ EC2 ↔ MySQL ↔ S3** hoạt động đồng bộ:

1. **Đăng ký & Xác thực tài khoản:** Mở `https://<ten-du-an>.vercel.app/`, tạo tài khoản mới (nhập mã OTP gửi về email) hoặc chọn *Continue with Google*.
2. **Tạo cây thư mục:** Nhấn **New Folder** ➔ tạo thư mục mới (dữ liệu ghi vào bảng `folders` trong MySQL trên EC2).
3. **Upload tệp & đối chiếu trên S3 Console:** Nhấn **Upload File** và chọn 1 ảnh hoặc PDF. Sau khi báo thành công:
   - Mở lại **AWS Management Console → Amazon S3 → Bucket của bạn**.
   - Nhấn nút **Refresh**: bạn sẽ thấy tiền tố thư mục `user_<ID>/` tự động xuất hiện cùng tệp `<uuid>.pdf` / `<uuid>.png` bên trong.
4. **Kiểm tra Xem trước & Chia sẻ:** Mở xem trước tệp trực tuyến, chia sẻ qua email cho tài khoản thứ 2 (kiểm tra mục *Shared with me* / *Shared by me*) và tạo *Public Link* mở thử trên trình duyệt ẩn danh.
5. **Kiểm tra Hạn mức lưu trữ:** Vào mục **Dashboard** xác nhận dung lượng đã dùng trên tổng hạn mức `50.00 GB` được cộng chính xác.

---

## 4. Thiết lập Tự động hóa CI/CD với GitHub Actions

Kho mã nguồn Backend đã cấu hình sẵn workflow tại [`.github/workflows/cicd.yml`](./.github/workflows/cicd.yml). Mỗi khi có `push` hoặc `pull_request` vào nhánh `master` / `main`:

1. **Job 1 — `Lint, Test & Build` (CI):**
   - Khởi tạo môi trường Ubuntu với **Node.js 24**.
   - Cài đặt gói phụ thuộc (`npm ci`).
   - Chạy kiểm tra mã nguồn tĩnh với Oxlint (`npm run lint`).
   - Chạy toàn bộ **90 Unit Tests** trên 11 module với Vitest (`npm run test`).
   - Kiểm tra biên dịch bản build production (`npm run build`).
2. **Job 2 — `Deploy to AWS EC2` (CD):**
   - Chỉ kích hoạt khi đẩy code lên `master`/`main` **và** Job CI đã vượt qua 100%.
   - Tự động SSH vào máy chủ EC2, kéo code mới nhất, build lại image Docker, chạy migration mới và dọn dẹp image cũ không còn dùng (`docker image prune -f`).

### Cách khai báo Secrets trên GitHub để bật tự động Deploy
1. Trên AWS EC2 **Security Group**, đảm bảo cổng `22 (SSH)` cho phép kết nối từ GitHub Actions runner (`0.0.0.0/0`).
2. Mở kho GitHub `simple-storage-file` ➔ **Settings** ➔ **Secrets and variables** ➔ **Actions** ➔ **New repository secret** và thêm 3 biến:

| Tên Secret | Giá trị cần điền |
| :--- | :--- |
| `EC2_HOST` | Địa chỉ Public IPv4 của máy chủ EC2 (ví dụ: `3.25.190.167`) |
| `EC2_USER` | `ubuntu` |
| `EC2_SSH_KEY` | Toàn bộ nội dung văn bản của tệp `storage-service-key.pem` (bao gồm cả dòng `-----BEGIN...` và `-----END...`) |

> Nếu chưa khai báo các Secret trên, workflow vẫn tự động chạy phần **CI** và bỏ qua bước SSH một cách an toàn (không gây báo lỗi đỏ trên repo).

---

## 5. Các lệnh Quản trị, Giám sát & Sao lưu Vận hành trên EC2

```bash
cd ~/apps/simple-storage-file

# Xem nhật ký (logs) thời gian thực của Backend hoặc MySQL
docker compose logs -f --tail=100 app
docker compose logs -f --tail=50 mysql

# Khởi động lại nhanh ứng dụng sau khi chỉnh sửa tệp .env
docker compose up -d --force-recreate app

# Cập nhật phiên bản mã nguồn mới bằng tay (nếu không qua CI/CD)
git pull origin master
docker compose up -d --build
docker compose exec app npm run migration:run
docker image prune -f

# Sao lưu (Backup) toàn bộ cơ sở dữ liệu MySQL ra tệp .sql trên máy chủ EC2
docker compose exec -T mysql mysqldump -u root -p"$MYSQL_ROOT_PASSWORD" storage_online > backup_$(date +%F).sql

# Kiểm tra dung lượng ổ đĩa EBS 20 GiB và bộ nhớ RAM/Swap
df -h
free -h
```

---

## 6. Chạy Môi trường Phát triển Cục bộ (Local Development)

Khi phát triển tính năng trên máy cá nhân mà chưa cần kết nối AWS S3, hệ thống hỗ trợ sẵn `LocalStorageService` (`STORAGE_DRIVER=local`) lưu tệp vào thư mục `./uploads`:

```bash
# 1. Tạo tệp môi trường cục bộ
cp .env.example .env

# 2. Dựng MySQL 8.4 bằng Docker (hoặc dựng cả App + MySQL với `docker compose up -d --build`)
docker compose up mysql -d

# 3. Cài đặt thư viện & khởi tạo bảng dữ liệu
npm install
npm run migration:run

# 4. Chạy server chế độ watch (http://localhost:3000/api/docs)
npm run start:dev

# 5. Chạy kiểm tra chất lượng mã nguồn & kiểm thử
npm run lint
npm run test
npm run test:e2e
```

---

## 7. Cẩm nang Xử lý Sự cố Thực tế (Troubleshooting)

| STT | Lỗi / Triệu chứng gặp phải | Nguyên nhân gốc | Cách khắc phục triệt để |
| :---: | :--- | :--- | :--- |
| 1 | Web trên Vercel báo lỗi **`502 Backend unreachable`** | Máy chủ EC2 bị tắt/bật lại (*Stop → Start*) làm AWS cấp lại **Public IPv4 mới** (nếu không dùng Elastic IP), hoặc cổng `3000` chưa mở | 1. Kiểm tra Public IPv4 mới của EC2 trên AWS Console.<br>2. Cập nhật IP mới vào `api/index.js` bên repo Frontend rồi push để Vercel deploy lại (hoặc gắn cố định 1 *Elastic IP* cho EC2).<br>3. Kiểm tra Security Group đã mở cổng `3000` (`0.0.0.0/0`). |
| 2 | Upload / Download tệp trả lỗi **`500 Failed to upload file to S3 storage`** hoặc **`AccessDenied`** | Chưa gắn IAM Role vào EC2, sai tên bucket, sai Region hoặc điền nhầm Access Key rỗng/hỏng vào `.env` | 1. Vào EC2 ➔ *Actions → Security → Modify IAM role* kiểm tra đã chọn `simple-storage-file-ec2-role`.<br>2. Mở `.env` kiểm tra `STORAGE_DRIVER=s3`, `AWS_REGION=ap-southeast-2`, đúng `AWS_BUCKET_NAME` và **để trống hoàn toàn** `AWS_ACCESS_KEY_ID=`, `AWS_SECRET_ACCESS_KEY=`. |
| 3 | Không SSH được vào EC2 (`Connection timed out`) | Đổi mạng Wi-Fi/4G khiến địa chỉ IP cá nhân thay đổi không còn khớp với rule `/32` trong Security Group | Vào AWS Console ➔ **EC2 → Security Groups → Edit inbound rules** ➔ tại dòng cổng `22`, chọn lại **My IP** và nhấn **Save rules**. |
| 4 | Container `storage-service-app` tự thoát ngay khi chạy (`Exited`) | Chuỗi `JWT_SECRET` trong `.env` ngắn hơn 32 ký tự (bị `Joi.validationSchema` từ chối) hoặc sai thông tin MySQL | Chạy `docker compose logs app` để đọc thông báo lỗi chính xác từ Joi/TypeORM, sửa lại `.env` và chạy `docker compose up -d --force-recreate app`. |
| 5 | Mất toàn bộ tài khoản & danh sách tệp sau khi chạy lệnh dọn Docker | Đã gõ nhầm lệnh `docker compose down -v` (cờ `-v` xóa luôn cả `storage_mysql_data` volume) | Chỉ dùng `docker compose down` hoặc `docker compose restart`; tuyệt đối không truyền cờ `-v` trên máy chủ đang vận hành thật. |
| 6 | Không nhận được email mã OTP khi đăng ký | Điền mật khẩu đăng nhập Gmail thường thay vì *Mật khẩu ứng dụng (App Password)* 16 ký tự | Bật xác minh 2 bước trên tài khoản Google ➔ tạo *App Password* 16 ký tự điền vào `SMTP_PASSWORD` trong `.env` (nếu để trống `SMTP_HOST`, mã OTP vẫn được in ra trong `docker compose logs app` để test). |
| 7 | Đăng nhập Google báo **`redirect_uri_mismatch`** | URL trong `GOOGLE_CALLBACK_URL` lệch với khai báo trên Google Cloud Console | Đảm bảo cả trong `.env` trên EC2 lẫn mục *Authorized redirect URIs* trên Google Cloud Console đều khớp chính xác từng ký tự `https://<domain>.vercel.app/api/auth/google/callback`. |
| 8 | Treo máy chủ EC2 lúc đang chạy `docker compose up -d --build` | Thiếu RAM tạm thời trong lúc biên dịch TypeScript trên gói `t3.small` (2 GiB RAM) | Tạo tệp Swap 2 GB theo đúng hướng dẫn tại **Mục 5.2** trước khi chạy lệnh build. |
