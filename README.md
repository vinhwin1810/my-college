# My College

**Xem trực tiếp: https://vinhwin1810.github.io/my-college/** (nên mở trên máy tính, tải khoảng 36 MB)

![Bãi cỏ phía tây, nhìn về Nott Memorial](screenshots/bai-co-phia-tay.jpg)

Khuôn viên quanh Nott Memorial, Union College lúc hoàng hôn, đi lại được trong trình duyệt. Dự án cá nhân, không phải trang chính thức của trường.

## Chạy trên máy

```bash
npm install
npm start
```

Trang mở ở http://localhost:5193. Tắt bằng Ctrl+C.

| Phím | Việc |
|---|---|
| W A S D hoặc mũi tên | Đi lại, giữ Shift để chạy |
| Kéo chuột / lăn chuột | Nhìn quanh / zoom |
| 1 đến 5 | Nhảy tới góc nhìn có sẵn |
| C | Đổi giữa đi bộ và nhìn từ trên cao |

Thêm `?dpr=2` vào địa chỉ để vẽ nét hơn (nặng hơn), `?dpr=1` để nhẹ hơn. Mặc định trang tự giảm độ nét khi máy chạy chậm.

Mỗi lần push lên nhánh `main`, GitHub Actions tự kiểm tra, build và cập nhật trang.

## Cách hoạt động

- Nắng chiếu trực tiếp và bóng đổ tính ngay trong trình duyệt. Ánh sáng trời và ánh sáng dội được nướng sẵn bằng Cycles vào từng đỉnh lưới của toà nhà và một ảnh cho mặt đất.
- `src/world.js` bố cục, va chạm, tải dữ liệu. `src/materials.js` vật liệu. `src/nature.js` cây, cỏ, lá rụng, đèn. `src/controls.js` điều khiển. `src/main.js` ghép lại.
- `npm test` cho 1 triệu bước đi ngẫu nhiên để chắc là không đi xuyên tường.

## Xuất lại dữ liệu từ Blender

Script nằm trong `tools/` (`ground.py`, `buildings.py`, `trees.py`, `props.py`, `impostors.py`, `sky.py`, `textures.mjs`, `sky.mjs`), sau đó chạy `node tools/pack.mjs && node tools/manifest.mjs`. Thư mục `bake/` là file trung gian, trang web không dùng tới. File Blender gốc và `bake/` không có trong repo này vì quá nặng.

## Nguồn

Texture, HDRI và cây từ [Poly Haven](https://polyhaven.com), giấy phép CC0. Cột điện trong ảnh bầu trời gốc đã được xoá.
