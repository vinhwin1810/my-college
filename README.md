# My College

**Xem trực tiếp: https://vinhwin1810.github.io/my-college/** (nên mở trên máy tính, tải khoảng 36 MB)

![Bãi cỏ phía tây, nhìn về Nott Memorial](screenshots/bai-co-phia-tay.jpg)

Khuôn viên quanh Nott Memorial, Union College lúc hoàng hôn, dạo chơi được trong trình duyệt. Bạn là một con mèo Anh lông ngắn, có một con sóc luôn chạy quanh chơi cùng. Đăng nhập thì chơi chung được tối đa 5 người, mỗi người là mèo, chó con hoặc sóc. Dự án cá nhân, không phải trang chính thức của trường.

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
| Space | Nhảy |
| C | Nhìn từ trên cao |
| M | Bật, tắt âm thanh |

Trên điện thoại: cần tròn để đi, vuốt để nhìn, chụm hai ngón để zoom, nút Chạy và Nhảy. Trang tự dùng bản nhẹ hơn (`?lite=1` để thử trên máy tính, `?lite=0` để tắt, `?touch` để hiện nút chạm).

Thêm `?dpr=2` vào địa chỉ để vẽ nét hơn (nặng hơn), `?dpr=1` để nhẹ hơn. Mặc định trang tự giảm độ nét khi máy chạy chậm.

Mỗi lần push lên nhánh `main`, GitHub Actions tự kiểm tra, build và cập nhật trang.

## Chơi cùng nhau

Không đăng nhập vẫn chơi một mình được. Đăng nhập (Clerk) thì mỗi email được ghép với một con mèo, chó con hoặc sóc, đổi lúc nào cũng được. Tối đa 5 người cùng lúc, người thứ 6 chờ tới khi có chỗ.

- **Clerk** giữ tài khoản. **Supabase** lưu bảng `players` (email, tên, con vật) và bảng `seats` (5 chỗ). Luật ở [supabase/schema.sql](supabase/schema.sql): mỗi người chỉ đọc và sửa được hồ sơ của chính mình, và bảng `seats` chỉ có đúng 5 dòng nên không thể có người thứ 6.
- Chuyển động đi thẳng giữa các trình duyệt (WebRTC), khoảng 15 đến 20 lần mỗi giây. Supabase Realtime chỉ dùng để tìm nhau, và làm đường dự phòng 3 lần mỗi giây khi hai máy không nối thẳng được. Vì nối thẳng nên máy của những người đang chơi chung biết địa chỉ IP của nhau.
- **Nói chuyện:** bấm nút mic hoặc phím `V`. Mic luôn tắt khi mới vào, và tắt là trả mic lại cho máy ngay. Đứng dưới 3 m nghe rõ 100%, 8 m còn một nửa, 25 m là im hẳn và máy cũng ngừng gửi giọng. Đứng bên nào nghe lệch bên đó. Trong bảng "Chơi cùng bạn" có âm lượng từng người (0 đến 200%), âm lượng chung và nút không nghe một người, những thứ này chỉ có tác dụng ở máy bạn. Giọng đi thẳng giữa các trình duyệt, không ghi lại, không qua máy chủ. Hai mạng chặn nối thẳng thì vẫn thấy nhau nhưng không nghe được nhau, game sẽ báo.
- Đóng trang là trả chỗ ngay. Mất mạng hoặc tắt máy thì chỗ trống lại sau 90 giây. Để trang chạy ngầm 5 phút cũng trả chỗ.

Cài đặt một lần:

1. Clerk: tạo ứng dụng, mở [trang nối Supabase](https://dashboard.clerk.com/setup/supabase), bấm Activate và chép Clerk domain.
2. Supabase: tạo project. Vào Authentication, Sign In / Providers, thêm nhà cung cấp Clerk với domain vừa chép.
3. Supabase: mở SQL Editor, dán toàn bộ `supabase/schema.sql` và chạy. Trong Realtime Settings, tắt "Allow public access".
4. Điền 3 giá trị công khai vào [src/keys.js](src/keys.js). Không bao giờ điền khoá bí mật (`sk_...`, `sb_secret_...`), `npm test` sẽ chặn.

Chưa điền thì nút "Chơi cùng bạn" tự ẩn. Gói miễn phí của Supabase tạm dừng project sau 1 tuần không ai dùng, vào trang quản lý bấm khôi phục là chạy lại.

Thử trên máy không cần tài khoản: `npm start` rồi `node tools/party.mjs` mở 6 trình duyệt giả lập, `node tools/talk.mjs` cho 5 người có mic giả nói chuyện với nhau và đo ai nghe được ai (cần Chrome và Postgres).

## Cách hoạt động

- Nắng chiếu trực tiếp và bóng đổ tính ngay trong trình duyệt. Ánh sáng trời và ánh sáng dội được nướng sẵn bằng Cycles vào từng đỉnh lưới của toà nhà và một ảnh cho mặt đất.
- `src/world.js` bố cục, va chạm, tải dữ liệu. `src/materials.js` vật liệu. `src/nature.js` cây, cỏ, lá rụng, đèn. `src/controls.js` điều khiển mèo và camera. `src/animals.js` lông, xương, dáng đi, bóng nắng của mèo, chó con và sóc. `src/squirrel.js` hành vi của sóc. `src/voice.js` giọng nói, `src/roster.js` danh sách người chơi. `src/sound.js` âm thanh, chỉnh to nhỏ ở dòng `LEVEL` đầu file. `src/touch.js` nút chạm. `src/player.js` con vật của mỗi người chơi, `src/net.js` nối các máy với nhau, `src/together.js` đăng nhập và 5 chỗ, `src/animal.js` email nào ra con nào. `src/main.js` ghép lại.
- `npm test` cho 1 triệu bước đi ngẫu nhiên để chắc là không đi xuyên tường, cho sóc chơi thử 39 phút để chắc là nó luôn ở gần, thử phòng 5 người trên mạng chập chờn, và thử luật của cơ sở dữ liệu trên một Postgres thật (bỏ qua nếu máy không có).

## Xuất lại dữ liệu từ Blender

Script nằm trong `tools/` (`ground.py`, `buildings.py`, `trees.py`, `props.py`, `impostors.py`, `sky.py`, `textures.mjs`, `sky.mjs`), sau đó chạy `node tools/pack.mjs && node tools/manifest.mjs`. Thư mục `bake/` là file trung gian, trang web không dùng tới. File Blender gốc và `bake/` không có trong repo này vì quá nặng.

`node tools/animals.mjs` nặn lại hình mèo và sóc, `node tools/dog.mjs` nặn lại chó con (không cần Blender), rồi chạy `node tools/manifest.mjs`.

`node tools/sounds.mjs <file nền> <file chân mèo> <file chân trần>` chuẩn bị lại âm thanh trong `public/snd` (cần ffmpeg).

## Nguồn

Texture, HDRI và cây từ [Poly Haven](https://polyhaven.com), giấy phép CC0. Cột điện trong ảnh bầu trời gốc đã được xoá.

Tiếng rừng và tiếng chân trên cỏ (`public/snd`) từ [Epidemic Sound](https://www.epidemicsound.com), theo giấy phép của người tải, không phải CC0. Chuông, sỏi và lá khô tạo bằng code.
