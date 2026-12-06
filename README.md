# CLMS — Children’s Location Monitoring System

Frontend môn Công nghệ phần mềm nâng cao (CNPMNC), Assignment 3. Website dành cho phụ huynh quản lý liên kết thiết bị với trẻ, theo dõi vị trí, thiết lập vùng cho phép và nhận cảnh báo.

**Ngôn ngữ giao diện: tiếng Anh (English).** Áp dụng cho tất cả màn hình, điều hướng, label, lỗi và thông báo. Tài liệu trao đổi nội bộ có thể viết tiếng Việt. Hai thành viên FE và AI hỗ trợ phải giữ quy ước này khi phát triển feature mới. Agent làm theo [AGENTS.md](AGENTS.md): giao diện chỉ hiển thị thông tin dành cho phụ huynh và theo design system ở [design-system/clms/MASTER.md](design-system/clms/MASTER.md).

The Demo 1 website connects sign-up, sign-in, sign-out, and the protected children overview to the parent API. A parent adds a child with **Add child** on the overview. From a child profile, a parent can edit the display name, pair a prepared Arduino device, and see GPS on a street map. Use fictitious accounts.

## Cài đặt và chạy

Use Node.js 22.23.x and npm, the same versions as the backend, so one installation runs the whole system. Frontend CI runs on Node.js 24, which also works. Start the backend using its checkout instructions before starting Vite. The parent repository's [README](https://github.com/DuyTuong101/clms-child-location-monitoring-system#readme) starts the backend, the watchdog, and this website together and explains how to try every feature without a phone.

```powershell
npm ci
npm run dev
```

Open the printed Vite URL using `localhost`, normally `http://localhost:5173`. Vite forwards `/auth`, `/children`, and `/notifications` to the loopback backend. Set `CLMS_API_TARGET` if the backend uses a different port. Register a fictitious parent and add a child on the overview, or register two and follow the parent repository's Demo 1 parent API handoff to seed their child profiles. The cookie session is verified when opening the overview or a child profile.

Follow the [Demo 1 parent API handoff](https://github.com/DuyTuong101/clms-child-location-monitoring-system/blob/main/docs/api/demo-1-parent-api.md#prepare-and-pair-the-phone) to prepare the device and issue its single-use pairing code. Open the intended child profile, confirm the physical device, and redeem the code. To replace a lost or broken phone, choose **Unpair device** on the same card and confirm. The location is cleared, any out-of-area alert closes, and monitoring stays on as **Unknown** until a newly paired device sends a location. Then redeem a code issued for the new phone. See the parent repository's [SCRUM-34 spec](https://github.com/DuyTuong101/clms-child-location-monitoring-system/blob/main/docs/specs/scrum-34-unpair-or-replace-device.md). The map uses the latest accepted Cloud timestamp. It keeps the point and timestamp under **Last known location** when GPS expires. Each response says how many milliseconds its position stays current, and the browser counts that down from when it sent the request, so a stalled refresh or an unreachable backend cannot keep an old point current. The page never reads the `Date` header or the parent's clock for this.

The street map uses Leaflet with standard OpenStreetMap tiles and follows the [OSMF tile usage policy](https://operations.osmfoundation.org/policies/tiles/). It frames the position and saved geofence once, then moves only when the parent pans, zooms, or uses **Center on latest location**. Set `VITE_CLMS_TILE_URL` at build time to load tiles from another provider. Tile requests reveal the viewed area to the tile server, so a production deployment needs a contracted or self-hosted tile provider. If the map stays grey behind the marker, the network's DNS may be blocking `tile.openstreetmap.org`; the parent repository's [README](https://github.com/DuyTuong101/clms-child-location-monitoring-system#the-street-map-stays-grey) gives the fixes.

On the same profile, save a circle or a four-point geofence by picking points on the map or typing coordinates, then turn monitoring on or off. For a circle, drag the center handle to move it and the edge handle to change its radius; the center and radius fields follow every drag, typing in them moves the handles, and nothing is stored until **Save allowed area**. The website checks only field formats and ranges. The backend decides whether a four-point shape is valid. The page shows the server's monitoring result and shows **Unknown** when a refresh fails, the current position expires, or the result's own countdown ends, even while a later read of the allowed area is still pending. The alert bar on other pages drops each out-of-area alert when its countdown ends. See the parent repository's [SCRUM-41 spec](https://github.com/DuyTuong101/clms-child-location-monitoring-system/blob/main/docs/specs/scrum-41-expire-website-result.md).

While a child is outside the allowed area, an alert bar under the top bar names the child and gives the position and Cloud update time that opened the out-of-area alert, on every signed-in page. Elsewhere it reads `/notifications/alerts` every two seconds and links to the profile; on that child's profile it follows the page's status. It stays the same for one outside episode, clears when the child is back inside, and is hidden whenever the result shows **Unknown** or a refresh fails.

The **Browser notifications** card on the children overview turns on notifications for the current browser. The browser asks for permission only after the click. The service worker at `/sw.js` shows each out-of-area alert as a notification that stays until closed and opens the child profile. The same notifications warn when a monitored child's location updates stop, with the last known location. Its source is `src/serviceWorker/serviceWorker.ts`; a plugin in `vite.config.ts` bundles it into one classic script, on request in the dev server and into `dist/sw.js` in the build, so it shares the website's time formatter. Signing out turns them off for that browser. The backend needs the push keys described in the parent repository's [SCRUM-22 spec](https://github.com/DuyTuong101/clms-child-location-monitoring-system/blob/main/docs/specs/scrum-22-push-alerts.md); without them the card says notifications are unavailable.

When the backend's watchdog finds that a monitored child's location updates have stopped, the child profile shows a **Location updates stopped** warning with the last update and start times, apart from the alert bar. It clears when a fresh location arrives or monitoring is turned off. See the parent repository's [SCRUM-23 spec](https://github.com/DuyTuong101/clms-child-location-monitoring-system/blob/main/docs/specs/scrum-23-gps-loss-warnings.md).

Every time on the website and in notifications reads like `01 Jan 2026, 14:03:22`, in Vietnam time, from `src/shared/formatTimestamp.ts`. See the parent repository's [SCRUM-42 spec](https://github.com/DuyTuong101/clms-child-location-monitoring-system/blob/main/docs/specs/scrum-42-alert-location-and-vietnam-time.md).

Each out-of-area alert and **Location updates stopped** warning shows its delivery status, such as `Browser notification: failed · Email sent`. When no browser notification is sent within a minute, or none can be, the backend emails the parent's account address once. See the parent repository's [SCRUM-35 spec](https://github.com/DuyTuong101/clms-child-location-monitoring-system/blob/main/docs/specs/scrum-35-fallback-email.md).

```powershell
npm run lint
npm run build
node --test tests/demo-1.test.mjs
$env:CLMS_TEST_BACKEND_DIR = (Resolve-Path '..\backend').Path
node tests/smoke-scrum-13.mjs
node tests/smoke-scrum-14.mjs
node tests/smoke-scrum-15.mjs
node tests/smoke-scrum-16.mjs
node tests/smoke-scrum-17.mjs
node tests/smoke-scrum-18.mjs
node tests/smoke-scrum-19.mjs
node tests/smoke-scrum-20.mjs
node tests/smoke-scrum-21.mjs
node tests/smoke-scrum-22.mjs
node tests/smoke-scrum-23.mjs
node tests/smoke-scrum-32.mjs
node tests/smoke-scrum-34.mjs
node tests/smoke-scrum-35.mjs
node tests/smoke-scrum-41.mjs
```

`build` typechecks the app and writes `dist/`. The browser smoke tests require a compiled backend and Chrome. Set `CLMS_TEST_CHROME` if Chrome is installed elsewhere. Each suite starts isolated loopback processes and uses a temporary SQLite database. The SCRUM-14 to SCRUM-18 suites send controlled reports through the existing Arduino webhook. The SCRUM-41 suite strips the `Date` header from API responses and holds chosen reads in the page to time local expiry against each fix's Cloud update time. The SCRUM-23 and SCRUM-35 suites also start the compiled watchdog, and the SCRUM-35 suite runs a local mail server that accepts or refuses email on demand. Headless Chrome serves a blank tile for every OpenStreetMap request, so the suites never contact the tile servers. A deployed build needs same-origin API forwarding and an SPA fallback for UI routes.

## Demo 1 routes

| Screen | Route |
| --- | --- |
| Sign in | `/login` |
| Sign up | `/register` |
| Children overview | `/dashboard` |
| Add child | `/dashboard/add-child` |
| Child profile | `/dashboard/children/:childId` |

## Tổ chức và cách chia việc

```text
src/
  app/                 # Router, điều hướng và tên trang tập trung
  layouts/             # AccountLayout (thẻ đăng nhập), AppLayout (thanh trên)
  components/
    ui/                # Button/ButtonLink, Card, Input, Select, Checkbox, StatusBadge, Notice
    ...                # Brand, PageHeader
  features/
    auth/              # Sign in, Sign up, bước mã xác minh
    security/          # Trang Security: xác minh hai bước
    dashboard/         # Children overview
    children/          # Add child, child profile, pairing, street map
    geofences/         # Allowed area editor, monitoring
    alerts/            # Out-of-area banner
    not-found/         # Page not found
  styles/              # tokens.css (nguồn duy nhất của token), base.css (reset, mặc định)
```

- Mỗi thành viên chủ yếu sửa feature được giao. CSS riêng màn hình nên dùng CSS Modules đặt trong feature.
- Giữ một router tại `app/router.tsx`, tên trang tại `app/navigation.ts` và hai layout hiện có; không tạo router/header riêng trong feature. Thống nhất trước khi thay đổi các file chung này để giảm xung đột.
- Tái sử dụng `components/ui` và token trong `styles/tokens.css`; không viết màu thô ngoài file token. Chỉ đưa vào shared khi component thực sự dùng chung. Thay API component dùng chung phải cập nhật tất cả nơi sử dụng, trao đổi với thành viên còn lại và chạy lint/build trước khi gửi PR.
- Cách dùng từng component chung nằm trong bảng Components của [MASTER.md](design-system/clms/MASTER.md).
- Liên kết/nút bấm dùng HTML semantic, focus rõ; điều hướng cập nhật title và focus vùng main, có skip link. Kiểm tra bằng bàn phím và kích thước desktop/mobile khi sửa layout.
- Dùng CSS Modules; runtime gồm React, React DOM, React Router, Lucide, Leaflet/React Leaflet, `qrcode` (vẽ mã QR cài đặt) và font Inter tự host (`@fontsource-variable/inter`). Không thêm dependency hàng loạt.

## Quy ước nghiệp vụ cho các bước sau

- Giám sát `ON/OFF` độc lập với vị trí `INSIDE/OUTSIDE/UNKNOWN`. Bật giám sát vẫn có thể `UNKNOWN`; tắt giám sát không nói lên nguồn điện hoặc kết nối thiết bị.
- `INSIDE`: vị trí hợp lệ trong vùng, nhãn “Inside allowed area”; `OUTSIDE`: vị trí hợp lệ ngoài vùng, nhãn “Outside allowed area”; `UNKNOWN`: không xác định được vị trí hiện tại, nhãn “Unknown”. Giám sát dùng “Monitoring on/off”. Nhãn luôn kèm chữ/icon, không chỉ có màu. Không dùng “Child is safe”.
- Dữ liệu cũ phải ghi “Last known location” kèm timestamp; không xác nhận đó là vị trí hiện tại và chưa đặt ngưỡng thời gian mới.
- Phân biệt cảnh báo ra khỏi vùng và gián đoạn giám sát/không có vị trí đáng tin. Không tạo cảnh báo ra khỏi vùng khi giám sát đã tắt.
- Khi triển khai bật giám sát phải kiểm tra vị trí ngay. Frontend không coi một tọa độ nhận được là bằng chứng `INSIDE`. Xác thực frontend không thay thế phân quyền backend.
- Vùng cho phép (allowed area) là hình tròn theo tâm/bán kính hoặc vùng khép kín từ bốn điểm.
- Xác minh hai bước: `/auth/login` có thể trả `{ "secondFactorRequired": true }`; khi đó trang đăng nhập hỏi mã ở `/auth/second-factor`. Khi xác nhận bật, backend đổi mã phiên của trình duyệt này, nên `confirmTwoStep` tăng `authEpoch` trước và sau yêu cầu để `401` của các yêu cầu đang chạy bằng cookie cũ không bị coi là hết phiên.

## Dependency audit đang hoãn

Lần cài đặt bộ khung vẫn báo **7 cảnh báo moderate**, liên quan chuỗi `typescript-eslint → @typescript-eslint/typescript-estree → minimatch@10.2.6`; ESLint dùng `minimatch@11.0.8` riêng. Không có override thử nghiệm `@typescript-eslint/typescript-estree.minimatch` trong `package.json` hiện tại. Chưa khẳng định đã sửa cảnh báo. Không chạy `npm audit fix --force`, xóa `node_modules` hay tạo lại lockfile chỉ để xử lý audit trong giai đoạn UI này.
