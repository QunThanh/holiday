# Lịch trình Thượng Hải · Ô Trấn · Hàng Châu (10–15/12/2026)

Trang web một trang (HTML, CSS, JS thuần) hiển thị lịch trình theo tab ngày:

- Tìm kiếm bằng tiếng Việt (không cần dấu), tiếng Anh, tiếng Trung.
- Mỗi địa điểm có nút **Amap** (mở app Amap nếu đã cài) và **Copy ▾** để copy nhanh tên/địa chỉ tiếng Trung.
- Mode **Sửa** có mật khẩu: thêm, sửa, xoá, kéo đổi thứ tự, thả lên tab để đổi ngày, thêm/đổi tên ngày.
- Đồng bộ realtime cho cả nhóm qua Firebase. Xem được khi mất mạng.

## Chạy trên máy

```bash
python3 -m http.server 8000
```

Mở <http://localhost:8000/>. Khi chưa cấu hình Firebase, trang chạy bằng dữ liệu mẫu `data/seed.json` và hiện dải báo màu vàng; chỉnh sửa lúc đó không được lưu.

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
| `js/search.js`, `js/status.js`, `js/dates.js`, `js/model.js`, `js/order.js`, `js/amap.js`, `js/copy-items.js`, `js/imports.js`, `js/authors.js` | Logic thuần, có test |
| `js/editor.js`, `js/drag.js`, `js/copy-menu.js` | Mode Sửa, kéo thả, menu Copy |
| `js/store-local.js`, `js/store-firestore.js` | Dữ liệu mẫu trong bộ nhớ / Firestore + Auth |
| `js/config.js` | Cấu hình Firebase (công khai được) |
| `sw.js` | Service worker cho chế độ offline |
| `firestore.rules` | Quy tắc bảo mật Firestore |
| `data/seed.json` | Lịch trình ban đầu (người thêm: Nhi-Thúy) |
| `data/additions.json` | Địa điểm và ngày thêm sau (người thêm: Thanh), cảnh báo **!** cho card cũ, và `edits` sửa card cũ theo vé thật (giờ tàu, chuyến bay, mã đặt chỗ). Mỗi edit chỉ ghi đè khi trường đó còn đúng giá trị cũ, nên không đè lên chỗ ai đó đã sửa tay. Vào mode **Sửa**, bấm **Nạp N mục** để đưa lên Firebase; nạp lại không bị trùng |
