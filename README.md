# Lịch trình chuyến đi

Trang web một trang (HTML, CSS, JS thuần) hiển thị lịch trình của cả nhóm theo tab ngày. Mỗi lúc một trip: đi xong thì xoá, rồi thêm trip mới bằng file Excel/CSV.

- Tìm kiếm bằng tiếng Việt (không cần dấu), tiếng Anh, tiếng Trung.
- Mỗi địa điểm có nút bản đồ (**Amap** ở Trung Quốc, **Google Maps** ở nơi khác) và **Copy ▾** để copy nhanh tên/địa chỉ.
- Mode **Sửa** có mật khẩu: thêm, sửa, xoá, kéo đổi thứ tự, thả lên tab để đổi ngày, thêm/đổi tên ngày, xoá trip và thêm trip mới.
- Đồng bộ realtime cho cả nhóm qua Firebase. Xem được khi mất mạng.

## Đổi sang trip mới

1. Bấm **Sửa**, nhập mật khẩu.
2. Cuối trang bấm **Xoá trip**, nhập lại mật khẩu rồi bấm **Tải backup**. Thấy file `trip-<ngày>.json` trong mục tải về rồi thì bấm **Đã có file, xoá hết**.
3. Bấm **Thêm trip mới**, chọn file lịch trình, xem trước số ngày và các dòng cần sửa, rồi bấm **Tạo trip**.

Muốn xem lại trip cũ thì chọn file backup `.json` ở bước 3.

> Khi xoá trip, mở trang bằng Chrome hoặc Safari. Trình duyệt bên trong Zalo, Messenger có thể chặn tải file backup.

## Viết file lịch trình (Excel/CSV)

Lưu `.xlsx`, hoặc `.csv` dạng **CSV UTF-8**. Dòng đầu là tên cột, mỗi dòng sau là một hoạt động. Tải [file mẫu](data/trip-template.csv) về sửa là nhanh nhất.

Ví dụ lấy từ trip Hàng Châu:

| Date | Time | Active | Adress | Note |
|---|---|---|---|---|
| 11/12/2026<br>(Shanghai) | 6:00 - 7:00 | Di chuyển sân bay về trung tâm<br>- Metro line 2: khoảng 1 tiếng<br>- Maglev: 8 phút, chạy từ 7h | | Tìm hiểu cách mua vé |
| | 7:30 - 8:00 | Tới khách sạn Home Inn<br>如家上海外滩外白渡桥四川北路店 | No.818 Sichuan North Road<br>四川北路818号 | |
| | 19:00 - 19:30 | Ăn tối:<br>YuNanNan<br>Zhu Guang Yu Hotpot | | |
| 12/12/2026<br>(Shanghai -> Hangzhou) | 18:00 | Đi tàu cao tốc | https://vn.trip.com/trains/china/ | Ra ga sớm 2 tiếng |

Xuống dòng trong một ô Excel: **Alt + Enter** (Windows) hoặc **Option + Enter** (Mac).

### 5 cột chính

| Cột | Cách viết |
|---|---|
| `Date` (bắt buộc) | `ngày/tháng/năm`, thêm tên ngày trong ngoặc: `11/12/2026 (Shanghai)`. Các dòng cùng ngày để trống |
| `Time` | `16:05`, `7h30` hoặc `6:00 - 7:00`. Chưa có giờ thì để trống |
| `Active` (bắt buộc) | Tên hoạt động, xem quy tắc bên dưới |
| `Adress` | Địa chỉ. Nhiều địa điểm thì mỗi dòng một địa chỉ, đúng thứ tự. Dán link `https://` cũng được |
| `Note` | Ghi chú |

Tên cột tiếng Việt (`Ngày`, `Giờ`, `Hoạt động`, `Địa chỉ`, `Ghi chú`) và `Address` cũng được.

### Các dòng trong ô `Active`

- Dòng đầu là tên hoạt động. Mỗi dòng sau là một địa điểm.
- Dòng bắt đầu bằng `-` là ghi chú.
- Dòng chỉ có chữ Trung là tên tiếng Trung của dòng ngay trên. Nếu dòng đầu kết thúc bằng `:` (như `Ăn tối:`) thì mọi dòng sau đều là địa điểm.
- Hoạt động chỉ có một dòng thì cần địa chỉ hoặc tên tiếng Trung mới có nút bản đồ.

### Cột thêm, không bắt buộc

| Cột | Cách viết |
|---|---|
| `Loại` | `Di chuyển`, `Ăn uống`, `Tham quan`, `Khách sạn`, `Mua sắm`, `Khác`. Để trống thì trang tự đoán theo tên |
| `Tên tiếng Anh`, `Tên tiếng Trung`, `Địa chỉ tiếng Trung` | Nhiều địa điểm thì mỗi dòng một cái, đúng thứ tự |
| `Link` | Mỗi dòng một link, có thể kèm tên: `Vé tàu: https://...` |
| `Mã` | Mỗi dòng `tên: mã`, ví dụ `Mã đặt chỗ: ABC123` |
| `Người thêm` | Tên người đề xuất |
| `Múi giờ` | Tên nước (`Nhật Bản`) hoặc mã (`Asia/Tokyo`). Để trống thì trang đoán theo tên ngày, không đoán được thì lấy múi giờ chọn lúc thêm trip |

### Lỗi hay gặp

- **Gõ nhầm tháng** (`13/11` nằm sau `12/12`): trang cảnh báo kèm số dòng, sửa rồi chọn lại file.
- **Chữ bị lỗi font**: file CSV không phải UTF-8. Trong Excel chọn Lưu thành "CSV UTF-8", hoặc lưu `.xlsx`.
- **Ngày và tháng bị đảo** trong Excel: định dạng cột Date thành Text trước khi gõ.
- Mỗi trip tối đa 400 hoạt động và 60 ngày.

## Chạy trên máy

```bash
python3 -m http.server 8000
```

Mở <http://localhost:8000/>. Khi chưa cấu hình Firebase, trang chạy bằng file mẫu `data/trip-template.csv` và hiện dải báo màu vàng; chỉnh sửa lúc đó không được lưu.

## Chạy test

```bash
npm test
```

Không cần `npm install`: test dùng `node --test` có sẵn (Node 20 trở lên).

## Kết nối Firebase

Làm theo [docs/firebase-setup.md](docs/firebase-setup.md) (khoảng 10 phút, gói miễn phí).

## Deploy lên GitHub Pages

1. Push code lên GitHub.
2. **Settings → Pages → Build and deployment → Deploy from a branch**, chọn nhánh `main`, thư mục `/ (root)`.
3. Thêm tên miền `<tên-github>.github.io` vào **Authorized domains** của Firebase (bước 7 trong hướng dẫn).
4. **Mỗi lần deploy lại**, tăng số phiên bản `CACHE` trong `sw.js` (ví dụ `trip-v1` → `trip-v2`) để điện thoại tải bản mới.

> Repo public thì ai cũng đọc được nội dung repo. Đừng commit mật khẩu, mã băm mật khẩu hay giấy tờ đặt phòng.

## Cấu trúc

| Đường dẫn | Vai trò |
|---|---|
| `index.html`, `css/style.css` | Khung trang và giao diện |
| `js/app.js` | Điểm vào: trạng thái, chọn store, render, vuốt đổi ngày |
| `js/render.js` | Dựng HTML cho tab, ngày, kết quả tìm kiếm |
| `js/search.js`, `js/status.js`, `js/dates.js`, `js/model.js`, `js/order.js`, `js/amap.js`, `js/maps.js`, `js/copy-items.js`, `js/authors.js` | Logic thuần, có test |
| `js/table.js`, `js/trip-file.js`, `js/read-file.js` | Đọc file Excel/CSV thành lịch trình |
| `js/trip.js`, `js/trip-firestore.js`, `js/trip-forms.js` | Tên trip, file backup, xoá và thêm trip |
| `js/editor.js`, `js/drag.js`, `js/copy-menu.js` | Mode Sửa, kéo thả, menu Copy |
| `js/store-local.js`, `js/store-firestore.js` | Dữ liệu mẫu trong bộ nhớ / Firestore + Auth |
| `js/config.js` | Cấu hình Firebase (công khai được) |
| `sw.js` | Service worker cho chế độ offline |
| `firestore.rules` | Quy tắc bảo mật Firestore |
| `data/trip-template.csv` | File mẫu để viết lịch trình |
