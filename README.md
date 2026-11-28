# CLMS — Children’s Location Monitoring System

Frontend môn Công nghệ phần mềm nâng cao (CNPMNC), Assignment 3. Website dành cho phụ huynh quản lý liên kết thiết bị với trẻ, theo dõi vị trí, thiết lập vùng cho phép và nhận cảnh báo.

**Ngôn ngữ giao diện: tiếng Anh (English).** Áp dụng cho tất cả màn hình, điều hướng, label, lỗi, thông báo demo và nhãn dữ liệu mock. Tài liệu trao đổi nội bộ có thể viết tiếng Việt. Hai thành viên FE và AI hỗ trợ phải giữ quy ước này khi phát triển feature mới.

Hiện tại là **bộ khung demo**: tám trang placeholder, router và layout dùng chung. Chưa có backend, bản đồ thật, nguồn vị trí, Arduino Cloud/MQTT, đăng nhập, đăng ký hoặc MFA thật. Không có route guard; mọi route đều mở để phát triển. Các trường tài khoản chỉ minh họa input, không gửi hoặc lưu dữ liệu; không nhập thông tin thật. Nhãn trạng thái tại Theo dõi là mẫu component, không phải trạng thái thiết bị.

## Cài đặt và chạy

Dùng Node.js 24 và npm 11 (môi trường bàn giao: Node 24.21.0, npm 11.19.0).

```powershell
npm ci
npm run dev
```

Mở URL Vite in ra trong terminal (thường là http://localhost:5173). `/` chuyển tới `/dashboard` cho demo, không yêu cầu đăng nhập.

```powershell
npm run lint
npm run build
npm run preview
```

`build` kiểm tra TypeScript và tạo `dist/`. `preview` xem bản build tại URL trong terminal. Khi deploy, hosting phải fallback các URL ứng dụng về `index.html` để mở trực tiếp hoặc tải lại route con (BrowserRouter). Không dùng preview server làm production server.

## Route và phân công

| Màn hình | Route | Phụ trách | Feature |
| --- | --- | --- | --- |
| S01 Đăng nhập | `/login` | Thành viên cùng nhóm | `auth/LoginPage.tsx` |
| S02 Đăng ký | `/register` | Thành viên cùng nhóm | `auth/RegisterPage.tsx` |
| S03 MFA | `/mfa` | Thành viên cùng nhóm | `auth/MfaPage.tsx` |
| S04 Tổng quan các trẻ | `/dashboard` | Thành viên cùng nhóm | `dashboard/` |
| S05 Bản đồ theo dõi | `/tracking` | Bảo | `tracking/` |
| S06 Thiết lập vùng | `/geofences` | Bảo | `geofences/` |
| S07 Liên kết thiết bị | `/devices` | Bảo | `devices/` |
| S08 Cảnh báo | `/alerts` | Bảo | `alerts/` |

Sidebar có Tổng quan, Theo dõi, Thiết bị, Cảnh báo. Thiết lập vùng mở từ Theo dõi, không có mục sidebar riêng. Route không khớp hiển thị trang 404 có liên kết về tổng quan. Header có liên kết mở các trang tài khoản; tab tài khoản cho phép xem đủ S01–S03.

## Tổ chức và cách chia việc

```text
src/
  app/                 # Router, điều hướng và tên trang tập trung
  layouts/             # AccountLayout, AppLayout (sidebar/header)
  components/
    ui/                # Button/ButtonLink, Input, Card, StatusBadge
    ...                # Brand, PageHeader, FeaturePlaceholder
  features/
    auth/              # S01–S03; AuthDemo/authForm dùng chung cho ba trang
    dashboard/         # S04
    tracking/          # S05
    geofences/         # S06
    devices/           # S07
    alerts/            # S08
    not-found/         # 404
  index.css            # CSS tokens, nền tảng UI, layout dùng chung
```

- Mỗi thành viên chủ yếu sửa feature được giao. Thay nội dung placeholder trong page hiện có, giữ tên export để router tiếp tục hoạt động. CSS riêng màn hình nên dùng CSS Modules đặt trong feature.
- Giữ một router tại `app/router.tsx`, một cấu hình điều hướng tại `app/navigation.ts` và hai layout hiện có; không tạo router/sidebar/header riêng trong feature. Thống nhất trước khi thay đổi các file chung này để giảm xung đột.
- Tái sử dụng `components/ui` và biến CSS trong `index.css`. Chỉ đưa vào shared khi component thực sự dùng chung. Thay API component dùng chung phải cập nhật tất cả nơi sử dụng, trao đổi với thành viên còn lại và chạy lint/build trước khi gửi PR.
- `Button` dành cho hành động; `ButtonLink` dành cho chuyển trang. `Input` bắt buộc có `label`, hỗ trợ `hint`, `error` và thuộc tính input HTML. `Card` là container; page tự cung cấp heading phù hợp. `StatusBadge` dùng union type để tách trạng thái giám sát và vị trí.
- Liên kết/nút bấm dùng HTML semantic, focus rõ; điều hướng cập nhật title và focus vùng main, có skip link. Kiểm tra bằng bàn phím và kích thước desktop/mobile khi sửa layout.
- Dùng CSS thuần; chỉ có React, React DOM, React Router và Lucide cho runtime. Chưa chốt thư viện bản đồ, form, data fetching hoặc API; không thêm dependency hàng loạt.

## Quy ước nghiệp vụ cho các bước sau

- Giám sát `ON/OFF` độc lập với vị trí `INSIDE/OUTSIDE/UNKNOWN`. Bật giám sát vẫn có thể `UNKNOWN`; tắt giám sát không nói lên nguồn điện hoặc kết nối thiết bị.
- `INSIDE`: vị trí hợp lệ trong vùng, nhãn “Inside zone”; `OUTSIDE`: vị trí hợp lệ ngoài vùng, nhãn “Outside zone”; `UNKNOWN`: không xác định được vị trí hiện tại, nhãn “Unknown”. Giám sát dùng “Monitoring on/off”. Nhãn luôn kèm chữ/icon, không chỉ có màu. Không dùng “Child is safe”.
- Dữ liệu cũ phải ghi “Last known location” kèm timestamp; không xác nhận đó là vị trí hiện tại và chưa đặt ngưỡng thời gian mới.
- Phân biệt cảnh báo ra khỏi vùng và gián đoạn giám sát/không có vị trí đáng tin. Không tạo cảnh báo ra khỏi vùng khi giám sát đã tắt.
- Khi triển khai bật giám sát phải kiểm tra vị trí ngay. Frontend không coi một tọa độ nhận được là bằng chứng `INSIDE`. Xác thực frontend không thay thế phân quyền backend.
- Hỗ trợ vùng hình tròn bằng tâm/bán kính hoặc vùng khép kín từ bốn điểm khi triển khai S06.

## Kiểu dữ liệu mock dùng chung (hai thành viên FE)

Nguồn kiểu duy nhất: `src/shared/domain/types.ts`. Bộ kịch bản: `src/shared/mocks/dataset.ts`. `StatusBadge` cũng lấy kiểu trạng thái từ đây; không khai báo enum hoặc interface trùng trong từng feature. Đây là quy ước FE tạm thời, **chưa phải hợp đồng API backend**.

```tsx
import type { Child, TrackingState } from '../../shared/domain/types'
import { createMockDataset } from '../../shared/mocks/dataset'

// Trong component, dùng lazy initializer nếu cần thao tác demo:
// const [data, setData] = useState(createMockDataset)
// Lấy dữ liệu: data.children, data.deviceLinks, data.trackingStates...
```

| Kiểu | Ý nghĩa / trường chính |
| --- | --- |
| `ParentProfile` | `id`, `displayName`, `email`; chỉ hồ sơ hiển thị, không có mật khẩu/token |
| `Child` | `id`, `displayName` |
| `Device` | `id`, `displayName`, `serialNumber`; không suy ra kết nối từ giám sát |
| `DeviceLink` | `id`, `childId`, `deviceId`, `linkedAt`; liên kết bằng ID |
| `Geofence` | `CIRCLE`: `center`, `radiusMeters`; `QUADRILATERAL`: tuple bốn `vertices` theo thứ tự đường biên |
| `TrackingState` | `deviceLinkId`, `monitoring`, `activeGeofenceId`, `location`, `lastKnownFix` |
| `LocationAssessment` | `INSIDE/OUTSIDE` cần `fix` và `geofenceId`; `UNKNOWN` có `fix: null` và `reason`; đều có `evaluatedAt` |
| `MonitoringAlert` | `OUTSIDE` có vị trí/vùng; `MONITORING_INTERRUPTED` có lý do; chung `occurredAt`, `readAt`, `monitoringAtEvent` |

- Thời gian là chuỗi ISO 8601 có múi giờ; tọa độ là `{ latitude, longitude }`, bán kính tính bằng mét. Format ngày giờ bằng `Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', ... })`; ngôn ngữ hiển thị tiếng Anh, múi giờ vẫn là Việt Nam.
- Mock dùng mốc cố định `asOf = 2026-11-15T09:00:00+07:00`; mọi kết quả chỉ đúng trong **kịch bản tại mốc demo**. Khi đưa mock lên màn hình, luôn ghi “Mock data” và mốc demo; không trình bày như vị trí trực tiếp hôm nay. Không tính độ mới từ `Date.now()` hay tự chốt ngưỡng mất vị trí.
- Có năm trẻ: 01 bật/trong vùng, 02 bật/ngoài vùng, 03 bật/không xác định nhưng có vị trí cuối cùng, 04 tắt/không đánh giá vị trí, 05 chưa liên kết. Có thêm thiết bị 05 chưa liên kết; hai vùng và hai loại cảnh báo. Bộ khung hiện chưa đưa các bản ghi này vào trang placeholder.
- Với trẻ 03, chỉ dùng `lastKnownFix` để ghi “Last known location” kèm `recordedAt`; giữ `location.status = UNKNOWN`. `NOT_EVALUATED` là chưa đánh giá vị trí, không có nghĩa thiết bị tắt hoặc mất kết nối.
- `readAt: null` là chưa đọc. Đánh dấu đã đọc không có nghĩa trẻ đã vào lại vùng hoặc giám sát đã phục hồi. `monitoringAtEvent: ON` ghi bối cảnh lịch sử; không thay đổi khi giám sát hiện tại bị tắt. Mock không tự sinh cảnh báo.
- `createMockDataset()` trả bản sao riêng. Nếu cần đồng bộ thao tác giữa màn hình trong bước tiếp theo, đưa state lên provider chung; không tạo các bản sao riêng rồi coi chúng là dữ liệu đã đồng bộ. Chưa có persistence hoặc giả lập backend.
- S04 và S05 dùng cùng quan hệ `Child → DeviceLink → Device/TrackingState`; S06 dùng `Geofence`, S07 dùng `Device/DeviceLink`, S08 dùng `MonitoringAlert`. Đăng nhập/đăng ký/MFA tự làm UI trong `auth/`, không dùng `ParentProfile` như bằng chứng đã xác thực.
- Dữ liệu chưa tải/lỗi tải phải là trạng thái UI riêng, không mặc định gán `UNKNOWN` hay hiển thị danh sách rỗng như dữ liệu đã tải thành công. Khi có API, thêm adapter về kiểu FE thay vì để từng màn hình tự ánh xạ.
- Các ID/quan hệ trong mock chỉ phục vụ demo. Chưa chốt ràng buộc số thiết bị mỗi trẻ, quyền sở hữu hoặc luật lưu vùng. TypeScript không thay thế validation tọa độ, hình học và phân quyền phía backend.

## Dependency audit đang hoãn

Lần cài đặt bộ khung vẫn báo **7 cảnh báo moderate**, liên quan chuỗi `typescript-eslint → @typescript-eslint/typescript-estree → minimatch@10.2.6`; ESLint dùng `minimatch@11.0.8` riêng. Không có override thử nghiệm `@typescript-eslint/typescript-estree.minimatch` trong `package.json` hiện tại. Chưa khẳng định đã sửa cảnh báo. Không chạy `npm audit fix --force`, xóa `node_modules` hay tạo lại lockfile chỉ để xử lý audit trong giai đoạn UI này.
