# StyleHub – ứng dụng mua sắm thời trang (SQLite)

Phiên bản này chỉ gồm ứng dụng mobile React Native + Expo Go. Đã loại bỏ REST API, Backend Node.js và AsyncStorage; dữ liệu được lưu trực tiếp bằng SQLite trên điện thoại.

## Chức năng
- Trang chủ, danh mục và 40 sản phẩm mẫu.
- Tìm kiếm, lọc theo danh mục/giới tính và sắp xếp giá.
- Chi tiết sản phẩm, chọn size/màu/số lượng.
- Yêu thích, giỏ hàng, thay đổi số lượng và xóa sản phẩm.
- Thanh toán demo bằng COD hoặc chọn chuyển khoản.
- Tạo đơn và xem lịch sử đơn hàng.
- Lưu hồ sơ khách hàng, giỏ hàng, yêu thích, sản phẩm và đơn hàng trong SQLite.
- Dữ liệu vẫn còn sau khi đóng và mở lại ứng dụng.

## Công nghệ
- React Native + Expo SDK 58.
- JavaScript.
- `expo-sqlite` – cơ sở dữ liệu SQLite cục bộ.
- Không có API, Backend hoặc AsyncStorage.

## Cấu trúc chính
```text
StyleHub/
  mobile/
    App.js
    app.json
    package.json
    src/
      products.js       # 40 sản phẩm mẫu dùng để khởi tạo lần đầu
      database.js       # Tạo bảng, đọc và ghi SQLite
```

## Cài đặt và chạy trên Expo Go
1. Cài Node.js và cài Expo Go trên điện thoại.
2. Giải nén dự án, mở PowerShell tại thư mục `StyleHub\mobile`.
3. Cài thư viện:

```powershell
npm.cmd install
```

4. Chạy Expo:

```powershell
npx.cmd expo start --lan
```

5. Mở Expo Go trên điện thoại và quét mã QR. Nếu không kết nối được qua LAN, thử:

```powershell
npx.cmd expo start --tunnel
```

Điện thoại và máy tính nên cùng Wi-Fi khi dùng chế độ LAN. Expo Go cần hỗ trợ Expo SDK 58.

## Cơ sở dữ liệu SQLite
- Tên tệp cơ sở dữ liệu: `stylehub.db`.
- Bảng `products`: 40 sản phẩm.
- Bảng `cart_items`: các mặt hàng trong giỏ.
- Bảng `favorites`: sản phẩm yêu thích.
- Bảng `orders`: lịch sử đơn hàng.
- Bảng `customer_profile`: thông tin khách hàng.

Cơ sở dữ liệu được tạo tự động khi mở ứng dụng lần đầu. Danh mục 40 sản phẩm được chép vào bảng `products` nếu bảng chưa có dữ liệu.

## Lưu ý
- SQLite lưu dữ liệu trên chính điện thoại, không tự đồng bộ giữa các thiết bị.
- Màn hình tài khoản lưu hồ sơ khách hàng trên máy; đăng ký/đăng nhập trực tuyến đã bỏ vì không còn máy chủ/API.
- Chuyển khoản chỉ là lựa chọn phương thức thanh toán demo, không kết nối ngân hàng hay cổng thanh toán.
- Ảnh sản phẩm lấy từ Unsplash nên cần Internet để hiển thị.
- Xóa dữ liệu ứng dụng hoặc gỡ ứng dụng có thể làm mất cơ sở dữ liệu cục bộ.
