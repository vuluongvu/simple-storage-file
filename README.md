# Hướng dẫn Cài đặt & Triển khai Dự án Simple Storage (Frontend + Backend)

Tài liệu hướng dẫn từng bước cách cài đặt dự án **Simple Storage** để chạy ở máy cá nhân (**Local**) và cách triển khai hoàn chỉnh từ **Backend (AWS S3 + IAM + EC2 Docker)** đến **Frontend (Vercel)** kèm đầy đủ hình ảnh chụp màn hình thực tế.

- **Website đang chạy:** https://simple-storage-nu.vercel.app/
- **Kho mã nguồn Backend (`storage-service-api`):** https://github.com/vuluongvu/simple-storage-file
- **Kho mã nguồn Frontend (`storage-service-fe`):** https://github.com/vuluongvu/simple-storage-file-fe

![Sơ đồ kiến trúc triển khai tổng thể của dự án Simple Storage](./docs/images/deploy/01_architecture.png)

## Mục lục

- [Yêu cầu công cụ & Thông số Hạ tầng](#yêu-cầu-công-cụ--thông-số-hạ-tầng)
- [Phần 1. Cài đặt & Chạy Dự án trên Máy Cá nhân (Local)](#phần-1-cài-đặt--chạy-dự-án-trên-máy-cá-nhân-local)
- [Phần 2. Triển khai Backend (`storage-service-api`) lên AWS](#phần-2-triển-khai-backend-storage-service-api-lên-aws)
- [Phần 3. Cấu hình Kết nối & Triển khai Frontend (`storage-service-fe`) lên Vercel](#phần-3-cấu-hình-kết-nối--triển-khai-frontend-storage-service-fe-lên-vercel)
- [Phần 4. Kiểm tra Hệ thống Sau khi Cài đặt & Deploy](#phần-4-kiểm-tra-hệ-thống-sau-khi-cài-đặt--deploy)
- [Phần 5. Cấu hình Tự động Cập nhật Code mới (CI/CD)](#phần-5-cấu-hình-tự-động-cập-nhật-code-mới-cicd)
- [Phần 6. Lệnh Quản trị EC2 & Xử lý Sự cố Thường gặp](#phần-6-lệnh-quản-trị-ec2--xử-lý-sự-cố-thường-gặp)

---

## Yêu cầu công cụ & Thông số Hạ tầng

- **Trên máy cá nhân:** Đã cài **Git**, **Node.js 22/24+**, **Docker Desktop** (nếu muốn chạy MySQL/Backend bằng Docker ở máy).
- **Tài khoản đám mây (khi deploy):** Tài khoản **AWS** (chọn cố định vùng `Asia Pacific (Sydney) — ap-southeast-2`), **GitHub** và **Vercel**.

| Hạng mục | Dịch vụ / Công nghệ | Cấu hình sử dụng thực tế | Chi phí tham khảo (`ap-southeast-2`) |
| :--- | :--- | :--- | :--- |
| **Máy chủ ứng dụng** | Amazon EC2 + EBS | `t3.small` (2 vCPU, 2 GiB RAM), `Ubuntu 24.04 LTS`, `20 GiB gp3` | ~21,19 USD / tháng (730 giờ) |
| **Địa chỉ mạng** | Public IPv4 | 1 Public IPv4 gắn cho EC2 | ~3,65 USD / tháng |
| **Cơ sở dữ liệu** | MySQL 8.4 (Docker) | Chạy container chung trên EC2 qua Docker Volume | 0 USD (không thuê RDS riêng) |
| **Kho lưu trữ tệp** | Amazon S3 Standard | Bucket riêng tư, giới hạn 50 MB/tệp, hạn mức 50 GB/tài khoản | ~0,15 – 0,55 USD / tháng |
| **Bảo mật & Frontend** | IAM Role, SG & Vercel | IAM Role (4 quyền S3) + Vercel Hobby (Frontend & HTTPS Proxy) | 0 USD |

---

# Phần 1. Cài đặt & Chạy Dự án trên Máy Cá nhân (Local)

Trước khi đưa lên đám mây, bạn có thể dựng nhanh cả Backend và Frontend ngay trên máy cá nhân để phát triển hoặc chạy thử.

## 1.1. Cài đặt và khởi chạy Backend (`storage-service-api`)

1. Mở Terminal, tải mã nguồn Backend và tạo file cấu hình `.env` từ mẫu [`.env.example`](./.env.example):
   ```bash
   git clone https://github.com/vuluongvu/simple-storage-file.git
   cd simple-storage-file
   cp .env.example .env
   ```
   *(Mặc định `.env.example` để sẵn `STORAGE_DRIVER=local` giúp lưu tệp trực tiếp vào thư mục `./uploads` trên máy mà chưa cần tới AWS S3).*

2. Dựng container **MySQL 8.4** và **NestJS API** bằng [`compose.yaml`](./compose.yaml), sau đó chạy lệnh khởi tạo bảng dữ liệu:
   ```bash
   docker compose up -d --build
   docker compose exec app npm run migration:run
   ```

   > [!TIP]
   > Nếu muốn sửa code Backend ở chế độ hot-reload thay vì đóng gói container `app`, bạn chỉ cần chạy riêng MySQL bằng `docker compose up mysql -d`, sửa `DB_HOST=localhost` trong `.env`, rồi chạy `npm install && npm run migration:run && npm run start:dev`.

3. Mở trình duyệt truy cập `http://localhost:3000/api/docs` để kiểm tra giao diện tài liệu **Swagger UI** của Backend đã hoạt động:

![Giao diện Swagger UI xác nhận Backend API đã khởi chạy thành công trên cổng 3000](./docs/images/deploy/13_backend_swagger_ui.png)

## 1.2. Cài đặt và khởi chạy Frontend (`storage-service-fe`)

1. Mở một cửa sổ Terminal thứ hai, tải mã nguồn Frontend và cài thư viện:
   ```bash
   git clone https://github.com/vuluongvu/simple-storage-file-fe.git
   cd simple-storage-file-fe
   npm install
   ```
2. Mở tệp [`src/environments/environment.ts`](https://github.com/vuluongvu/simple-storage-file-fe/blob/main/src/environments/environment.ts), trỏ `apiUrl` về địa chỉ Backend đang chạy ở máy:
   ```ts
   export const environment = {
     production: false,
     apiUrl: 'http://localhost:3000/api',
   };
   ```
3. Chạy lệnh khởi động giao diện Angular:
   ```bash
   npm start
   ```
4. Truy cập `http://localhost:4200` trên trình duyệt để sử dụng ứng dụng ở môi trường Local.

---

# Phần 2. Triển khai Backend (`storage-service-api`) lên AWS

> [!IMPORTANT]
> Trước khi thao tác trên AWS Management Console, hãy chuyển vùng ở góc trên bên phải sang **`Asia Pacific (Sydney) — ap-southeast-2`** để đồng bộ vị trí giữa S3 và EC2, giảm độ trễ và miễn phí lưu lượng truyền tải nội bộ cùng vùng.

## Bước 1: Tạo Bucket lưu trữ tệp trên Amazon S3

1. Vào dịch vụ **Amazon S3** ➔ nhấn **Create bucket**.
2. Cấu hình thông số bucket:
   - **AWS Region:** `Asia Pacific (Sydney) ap-southeast-2`
   - **Bucket name:** Đặt tên duy nhất toàn cầu (ví dụ: `simple-storage-file-bucket-866409327152-ap-southeast-2-an`).
   - **Object Ownership:** Giữ `ACLs disabled (recommended)`.
   - **Block Public Access settings:** **Giữ tích chọn `Block all public access`** (chặn truy cập công khai, tệp chỉ được đọc/ghi thông qua Backend).
   - **Default encryption:** `SSE-S3` ➔ nhấn **Create bucket**.

![Bước 1.1 – Bucket S3 sau khi tạo xong tại vùng ap-southeast-2](./docs/images/deploy/02_s3_bucket_created.png)

![Bước 1.2 – Kiểm tra tab Permissions của bucket đảm bảo Block all public access đang bật](./docs/images/deploy/03_s3_block_public_access.png)

---

## Bước 2: Tạo IAM Policy & IAM Role cấp quyền cho EC2

Ta gắn **IAM Role** trực tiếp cho máy chủ EC2 để ứng dụng tự nhận quyền truy cập S3 thông qua *Instance Metadata Service (IMDS)* mà không phải lưu `Access Key / Secret Key` trong mã nguồn.

1. Mở dịch vụ **IAM → Policies → Create policy** ➔ chuyển sang tab **JSON** và dán nội dung sau (thay `<TEN_BUCKET_CUA_BAN>`):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AllowListTargetBucket",
      "Effect": "Allow",
      "Action": ["s3:ListBucket"],
      "Resource": "arn:aws:s3:::<TEN_BUCKET_CUA_BAN>"
    },
    {
      "Sid": "AllowObjectCRUD",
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

2. Đặt tên Policy là `SimpleStorageS3AccessPolicy` và tạo mới.
3. Chuyển sang **IAM → Roles → Create role**:
   - **Trusted entity type:** `AWS service` ➔ **Use case:** `EC2`.
   - **Permissions:** Gắn `SimpleStorageS3AccessPolicy` vừa tạo.
   - **Role name:** `simple-storage-file-ec2-role` ➔ nhấn **Create role**.

![Bước 2 – IAM Role simple-storage-file-ec2-role đã được tạo cho dịch vụ EC2](./docs/images/deploy/04_iam_ec2_role.png)

---

## Bước 3: Khởi tạo máy chủ Amazon EC2 & mở cổng Security Group

1. Mở dịch vụ **EC2 → Launch instances** và chọn cấu hình:
   - **Name:** `storage-service`
   - **AMI:** `Ubuntu Server 24.04 LTS (HVM), SSD Volume Type` (64-bit x86)
   - **Instance type:** `t3.small` (2 vCPU, 2 GiB RAM)
   - **Key pair:** Tạo mới `storage-service-key.pem` và lưu tệp `.pem` về máy.
2. Tại **Network settings (Security Group)**, cấu hình mở **4 cổng Inbound** (tuyệt đối không mở cổng `3306` của MySQL ra ngoài Internet):
   - `TCP 22 (SSH)`: IP cá nhân `/32` (hoặc `0.0.0.0/0` nếu dùng GitHub Actions tự động deploy qua SSH).
   - `TCP 3000 (Custom TCP)`: `0.0.0.0/0` (để Vercel Proxy gọi vào Backend API).
   - `TCP 80 (HTTP)` và `TCP 443 (HTTPS)`: `0.0.0.0/0`.
3. **Configure storage:** Nâng dung lượng ổ đĩa lên **`20 GiB` (`gp3`)**.
4. Mở mục **Advanced details** ➔ tại ô **IAM instance profile**, chọn **`simple-storage-file-ec2-role`**.
5. Nhấn **Launch instance**, đợi trạng thái chuyển sang **`Running`** (`3/3 checks passed`) và copy lại địa chỉ **Public IPv4** (ví dụ: `3.25.190.167`).

![Bước 3.1 – Chọn hệ điều hành Ubuntu và loại máy chủ t3.small khi tạo EC2](./docs/images/deploy/05_ec2_launch_config.png)

![Bước 3.2 – Thiết lập 4 quy tắc cổng Inbound (3000, 80, 443, 22) trong Security Group](./docs/images/deploy/06_ec2_security_group_ports.jpg)

![Bước 3.3 – Máy chủ EC2 storage-service ở trạng thái Running và đạt 3/3 kiểm tra](./docs/images/deploy/07_ec2_running_status.jpg)

---

## Bước 4: SSH vào EC2, cài Docker & chạy Backend kết nối S3

### 4.1. Cấp quyền file `.pem` và kết nối SSH vào máy chủ

- **Trên Windows PowerShell:**
  ```powershell
  icacls.exe ".\storage-service-key.pem" /inheritance:r
  icacls.exe ".\storage-service-key.pem" /grant:r "$($env:USERNAME):(R)"
  ssh -i ".\storage-service-key.pem" ubuntu@<EC2_PUBLIC_IP>
  ```
- **Trên Linux / macOS / Git Bash:**
  ```bash
  chmod 400 storage-service-key.pem
  ssh -i "storage-service-key.pem" ubuntu@<EC2_PUBLIC_IP>
  ```

### 4.2. Tạo Swap 2 GB & cài đặt Docker Compose trên Ubuntu
```bash
# Tạo 2 GB Swap tránh tràn RAM lúc build TypeScript trên t3.small
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# Cài đặt Git, Docker Engine & Docker Compose Plugin
sudo apt-get update -y && sudo apt-get install -y ca-certificates curl git
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update -y
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker $USER && newgrp docker
```

### 4.3. Clone code Backend, cấu hình `.env` và khởi chạy Container
```bash
mkdir -p ~/apps && cd ~/apps
git clone https://github.com/vuluongvu/simple-storage-file.git
cd simple-storage-file
cp .env.example .env
nano .env
```

Điền nội dung `.env` cho môi trường Production (để trống `AWS_ACCESS_KEY_ID` và `AWS_SECRET_ACCESS_KEY` để ứng dụng tự lấy quyền từ IAM Role):

```env
PORT=3000
NODE_ENV=production
CORS_ORIGIN=https://simple-storage-nu.vercel.app,http://localhost:4200

DB_HOST=mysql
DB_PORT=3306
DB_USERNAME=storage_user
DB_PASSWORD=<MAT_KHAU_DB_MANH>
DB_NAME=storage_online
MYSQL_ROOT_PASSWORD=<MAT_KHAU_ROOT_MANH>

JWT_SECRET=<CHUOI_BI_MAT_TOI_THIEU_32_KY_TU>
JWT_EXPIRATION=24h

STORAGE_DRIVER=s3
MAX_FILE_SIZE_MB=50
AWS_REGION=ap-southeast-2
AWS_BUCKET_NAME=<TEN_BUCKET_S3_CUA_BAN>
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=<GMAIL_CUA_BAN>
SMTP_PASSWORD=<GMAIL_APP_PASSWORD_16_KY_TU>
MAIL_FROM="Simple Storage" <no-reply@simplestorage.app>

GOOGLE_CLIENT_ID=<GOOGLE_CLIENT_ID>
GOOGLE_CLIENT_SECRET=<GOOGLE_CLIENT_SECRET>
GOOGLE_CALLBACK_URL=https://<TEN_MIEN_VERCEL>/api/auth/google/callback
FRONTEND_URL=https://<TEN_MIEN_VERCEL>
```

Build và chạy ngầm 2 container (`storage-service-app` + `storage-service-mysql`), sau đó chạy Migration tạo bảng:

```bash
docker compose up -d --build
docker compose exec app npm run migration:run

# Kiểm tra các container đang chạy và gọi thử API
docker compose ps
docker stats --no-stream
curl -s http://localhost:3000/api
```

![Bước 4 – Màn hình SSH trên EC2 sau khi dựng thành công 2 container Docker và kiểm tra API trả về 200 Success](./docs/images/deploy/08_ec2_ssh_docker_compose.png)

---

# Phần 3. Cấu hình Kết nối & Triển khai Frontend (`storage-service-fe`) lên Vercel

## Bước 1: Cấu hình Proxy kết nối từ Vercel sang EC2

Vì Frontend trên Vercel chạy **`HTTPS`** còn Backend EC2 chạy **`HTTP` cổng `3000`**, kho Frontend sử dụng Serverless Proxy tại [`api/index.js`](https://github.com/vuluongvu/simple-storage-file-fe/blob/main/api/index.js) và cấu hình rewrite trong [`vercel.json`](https://github.com/vuluongvu/simple-storage-file-fe/blob/main/vercel.json) để chuyển tiếp mọi request `/api/*` về EC2 mà không bị trình duyệt chặn *Mixed Content*:

1. Đảm bảo [`src/environments/environment.prod.ts`](https://github.com/vuluongvu/simple-storage-file-fe/blob/main/src/environments/environment.prod.ts) giữ nguyên đường dẫn tương đối:
   ```ts
   export const environment = {
     production: true,
     apiUrl: '/api',
   };
   ```
2. Mở tệp `api/index.js` trong repo `storage-service-fe`, thay trường `host` bằng đúng địa chỉ **Public IPv4 của máy chủ EC2** bạn vừa dựng ở Phần 2:
   ```js
   const proxyReq = http.request(
     {
       host: '3.25.190.167', // Điền Public IPv4 của EC2
       port: 3000,
       path: targetPath,
       method: req.method,
       headers: headers,
     },
     (proxyRes) => {
       res.writeHead(proxyRes.statusCode, proxyRes.headers);
       proxyRes.pipe(res);
     }
   );
   ```
3. Kiểm tra build thử bản Production trên máy rồi đẩy lên GitHub:
   ```bash
   npm run build
   git add .
   git commit -m "chore: update EC2 backend IP in Vercel proxy"
   git push origin main
   ```

---

## Bước 2: Phát hành Frontend trên Vercel & Khớp CORS 2 chiều

1. Truy cập https://vercel.com/new, đăng nhập bằng **GitHub** và nhấn **Import** kho **`simple-storage-file-fe`**.
2. Kiểm tra thông số Build tự động của Vercel:
   - **Framework Preset:** `Angular`
   - **Build Command:** `ng build`
   - **Output Directory:** `dist/storage-service-fe/browser`
3. Nhấn **Deploy** và đợi khoảng 1 phút tới khi trạng thái chuyển sang **`Ready`**, nhận tên miền `https://<ten-du-an>.vercel.app/`.
4. Quay lại tệp `.env` trên máy chủ EC2, cập nhật chính xác tên miền Vercel vừa được cấp vào `CORS_ORIGIN`, `FRONTEND_URL` và `GOOGLE_CALLBACK_URL`, sau đó nạp lại container:
   ```bash
   docker compose up -d --force-recreate app
   ```

![Giao diện quản lý dự án trên Vercel sau khi phát hành thành công Frontend từ nhánh main](./docs/images/deploy/09_vercel_frontend_deploy.png)

---

# Phần 4. Kiểm tra Hệ thống Sau khi Cài đặt & Deploy

Sau khi cả Backend và Frontend đều đã chạy trực tuyến, mở địa chỉ Vercel của bạn để kiểm tra nhanh các luồng chính xác nhận hệ thống đã ăn khớp hoàn toàn với MySQL và Amazon S3:

### 4.1. Đăng ký & Đăng nhập tài khoản
Truy cập trang chủ, tạo tài khoản mới (nhập mã OTP gửi qua Gmail hoặc xem mã OTP trong `docker compose logs app` nếu chưa điền SMTP) hoặc đăng nhập nhanh bằng Google:

| Đăng ký tài khoản mới (Hạn mức 50 GB) | Đăng nhập hệ thống |
| :---: | :---: |
| ![Màn hình tạo tài khoản mới](./docs/images/deploy/14_fe_register_ui.png) | ![Màn hình đăng nhập](./docs/images/deploy/15_fe_login_ui.png) |

### 4.2. Tạo thư mục, tải tệp lên & kiểm tra đồng bộ trong S3 Bucket
Nhấn **New Folder** tạo thư mục và nhấn **Upload File** tải thử một tệp lên. Ngay sau khi tải xong, mở lại **Amazon S3 Console** bấm *Refresh* để xác nhận thư mục riêng `user_<ID>/` đã tự động sinh ra và lưu tệp an toàn trong bucket:

![Hộp thoại tải tệp lên hệ thống (hỗ trợ tối đa 50 MB/tệp và chọn quyền hiển thị)](./docs/images/deploy/16_fe_upload_modal.png)

![Giao diện My Files hiển thị thư mục và các tệp vừa tải lên](./docs/images/deploy/11_app_my_files_live.png)

![Đối chiếu trên Amazon S3 Console: các thư mục user_N/ được tự động tạo khi có người dùng tải tệp](./docs/images/deploy/10_s3_user_folders_synced.png)

### 4.3. Kiểm tra chia sẻ tệp, thu hồi Public Link & thống kê Dashboard
Thử chia sẻ tệp qua email hoặc tạo **Public Link** (và thử thu hồi link để kiểm tra trang chặn truy cập `Link Unavailable`), sau đó mở mục **Dashboard** kiểm tra dung lượng đã dùng trên tổng `50.00 GB`:

![Hộp thoại chia sẻ tệp qua Email và tạo đường dẫn công khai (Public Link)](./docs/images/deploy/17_fe_share_modal.png)

![Màn hình chặn truy cập ngay sau khi chủ sở hữu thu hồi Public Link](./docs/images/deploy/18_fe_public_link_revoked.png)

![Giao diện Dashboard thống kê dung lượng lưu trữ đám mây và hoạt động chia sẻ](./docs/images/deploy/12_app_dashboard_quota.png)

---

# Phần 5. Cấu hình Tự động Cập nhật Code mới (CI/CD)

- **Phía Frontend (`storage-service-fe`):** Đã tự động hoàn toàn qua GitHub Integration của Vercel — mỗi khi `git push origin main`, Vercel tự build và cập nhật giao diện mới.
- **Phía Backend (`storage-service-api`):** Đã có sẵn workflow [`.github/workflows/cicd.yml`](./.github/workflows/cicd.yml) tự chạy `oxlint`, 90 bài unit tests (`vitest`), `nest build` và SSH cập nhật Docker trên EC2 mỗi khi `git push origin master`. Để bật chế độ tự động Deploy:
  1. Mở cổng `22` trên Security Group của EC2 cho phép GitHub runner kết nối.
  2. Vào repo GitHub `simple-storage-file` ➔ **Settings → Secrets and variables → Actions** và thêm 3 biến:
     - `EC2_HOST`: Địa chỉ Public IPv4 của máy chủ EC2 (ví dụ `3.25.190.167`).
     - `EC2_USER`: `ubuntu`.
     - `EC2_SSH_KEY`: Toàn bộ nội dung tệp khóa `storage-service-key.pem`.

---

# Phần 6. Lệnh Quản trị EC2 & Xử lý Sự cố Thường gặp

### Các lệnh vận hành nhanh trên máy chủ EC2
```bash
cd ~/apps/simple-storage-file

# Xem nhật ký (logs) thời gian thực của Backend hoặc MySQL
docker compose logs -f --tail=100 app
docker compose logs -f --tail=50 mysql

# Nạp lại biến môi trường sau khi sửa .env
docker compose up -d --force-recreate app

# Cập nhật phiên bản mới thủ công (không dùng CI/CD)
git pull origin master
docker compose up -d --build
docker compose exec app npm run migration:run
docker image prune -f

# Sao lưu CSDL MySQL ra file .sql
docker compose exec -T mysql mysqldump -u root -p"$MYSQL_ROOT_PASSWORD" storage_online > backup_$(date +%F).sql
```

### Xử lý một số lỗi thường gặp

| Triệu chứng lỗi | Nguyên nhân | Cách khắc phục |
| :--- | :--- | :--- |
| Web trên Vercel báo **`502 Backend unreachable`** | EC2 bị Stop/Start làm đổi Public IPv4 (nếu không gắn Elastic IP), hoặc cổng `3000` chưa mở | Cập nhật IP EC2 mới vào `api/index.js` bên repo Frontend rồi push lại, và kiểm tra cổng `3000` trong Security Group. |
| Upload/Download tệp báo **`500`** hoặc **`AccessDenied`** | Chưa gắn IAM Role vào EC2, sai `AWS_BUCKET_NAME` hoặc điền nhầm Access Key vào `.env` | Kiểm tra **IAM instance profile** của EC2 đã chọn `simple-storage-file-ec2-role`, kiểm tra `STORAGE_DRIVER=s3`, `AWS_REGION=ap-southeast-2` và để trống 2 biến Access Key. |
| Không SSH được (`Connection timed out`) | Đổi mạng làm thay đổi IP cá nhân khỏi rule `/32` | Vào EC2 **Security Group → Edit inbound rules**, chọn lại **My IP** ở cổng `22`. |
| Mất dữ liệu MySQL sau khi dọn container | Gõ nhầm `docker compose down -v` (cờ `-v` xóa luôn volume) | Chỉ dùng `docker compose down` hoặc `docker compose restart`; tuyệt đối không thêm cờ `-v` trên production. |
| Đăng nhập Google báo **`redirect_uri_mismatch`** | Lệch URL callback giữa `.env` và Google Cloud Console | Đồng bộ chính xác `https://<domain>.vercel.app/api/auth/google/callback` ở cả 2 nơi. |
