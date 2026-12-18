# Thiết lập Firebase cho trang lịch trình

Làm một lần, mất khoảng 10 phút. Dùng gói miễn phí **Spark**, không cần thẻ tín dụng.

## 1. Tạo project

1. Vào <https://console.firebase.google.com>, bấm **Create a project** (Tạo dự án).
2. Đặt tên (ví dụ `my-trips`), có thể tắt Google Analytics.

## 2. Bật Firestore

1. Menu trái: **Build → Firestore Database → Create database**.
2. Chọn vùng gần Trung Quốc/Việt Nam: `asia-east2` (Hồng Kông) hoặc `asia-southeast1` (Singapore).
3. Chọn **Start in production mode**.

## 3. Bật đăng nhập Email/Password

**Cách nhanh nhất:** mở thẳng link sau, thay `<PROJECT_ID>` bằng ID project của bạn (xem trên thanh địa chỉ khi đang ở trang project, phần sau `/project/`):

```
https://console.firebase.google.com/project/<PROJECT_ID>/authentication/providers
```

**Hoặc tìm trong menu:**

1. Mở project trên <https://console.firebase.google.com>.
2. Ở cột menu bên trái, tìm mục **Authentication** (icon hình người). Nếu không thấy:
   - Bấm vào nhóm **Build** (hoặc **Security**, tuỳ phiên bản giao diện) để mở rộng danh sách, **hoặc**
   - Gõ `Authentication` vào ô tìm kiếm trên cùng của console.
3. Lần đầu vào sẽ thấy nút **Get started** (Bắt đầu): bấm vào.
4. Chọn tab **Sign-in method** (Phương thức đăng nhập).
5. Trong danh sách **Native providers**, bấm **Email/Password**.
6. Bật công tắc đầu tiên **Enable** (để nguyên "Email link (passwordless sign-in)" ở trạng thái tắt), rồi bấm **Save**.

Xong bước này, dòng Email/Password trong danh sách sẽ hiện trạng thái **Enabled**.

## 4. Tạo tài khoản editor

1. Trên máy của bạn, mở Terminal và tính mã SHA-256 của mật khẩu chỉnh sửa (thay `MẬT_KHẨU` bằng mật khẩu thật):

   ```bash
   printf '%s' 'MẬT_KHẨU' | shasum -a 256 | cut -d' ' -f1
   ```

   Kết quả là một chuỗi 64 ký tự. **Đừng dán chuỗi này hay mật khẩu vào repo.**
2. **Authentication → Users → Add user**:
   - Email: `editor@holiday.local` (phải giống `EDITOR_EMAIL` trong `js/config.js`)
   - Password: dán chuỗi 64 ký tự vừa tính.
3. Sau khi tạo, copy cột **User UID** của tài khoản này.

> Trang web sẽ tự băm mật khẩu bạn gõ bằng SHA-256 rồi gửi cho Firebase. Firebase so sánh phía server, nên không ai đọc được mật khẩu từ code.

## 5. Đặt quy tắc bảo mật

1. Mở file `firestore.rules` trong repo, thay `<EDITOR_UID>` bằng UID vừa copy.
2. **Firestore Database → Rules**, dán toàn bộ nội dung file vào, bấm **Publish**.

## 6. Lấy cấu hình web

1. **Project settings (bánh răng) → General → Your apps → Web (`</>`)**, đặt tên app, **không** cần bật Hosting.
2. Copy các giá trị `apiKey`, `authDomain`, `projectId`, `appId` vào `js/config.js` (thay các chữ `YOUR_...`).
   Các giá trị này được phép công khai; dữ liệu được bảo vệ bằng quy tắc ở bước 5.

## 7. Cho phép tên miền GitHub Pages

**Authentication → Settings → Authorized domains → Add domain**: thêm `<tên-github-của-bạn>.github.io`.

## 8. Thêm trip đầu tiên

1. Mở trang (local hoặc GitHub Pages), bấm **Sửa**, nhập mật khẩu chỉnh sửa.
2. Vì kho dữ liệu đang trống, trang hiện nút **Thêm trip mới**. Chọn file lịch trình viết theo hướng dẫn trong [README](../README.md#viết-file-lịch-trình-excelcsv) rồi bấm **Tạo trip**.

## Kiểm tra nhanh

- Mở trang trên hai điện thoại, sửa ở máy này, máy kia tự cập nhật sau vài giây.
- Nhập sai mật khẩu → báo "Sai mật khẩu".
- Dải vàng "Chưa kết nối Firebase" biến mất khi cấu hình đúng.
