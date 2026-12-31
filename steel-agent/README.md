# SteelPilot · Trợ lý kinh doanh sắt thép

Demo phỏng vấn cho tình huống kinh doanh của một đơn vị phân phối thép. Tham khảo [các nhóm sản phẩm Vina Đồng Thắng công bố](https://satthep.top/pages/about-us). Tất cả tên kho, khách hàng, mã, quy cách, giá, số liệu, ngưỡng tồn và quy tắc điều chuyển đều được giả lập. Đây là dự án cá nhân, độc lập với công ty.


## Chạy demo

- **Bản ZIP trên ROG** · Giải nén, mở Ollama, chạy `1-Setup-ROG.cmd` một lần rồi chạy `2-Chay-ROG.cmd`. Mở [SteelPilot](http://127.0.0.1:4317). Gói này đã kèm Node.js, Python và thư viện. Bỏ qua bước cài npm.
- **Chế độ cục bộ** · Chạy `Chay-demo.cmd`. Khi LLM_URL và LLM_MODEL để trống, ứng dụng dùng quy tắc tiếng Việt.
- **ROG làm máy chủ mô hình** · Xem [hướng dẫn SSH](DOC-TRUOC-ROG.txt) rồi chạy `3-Chay-qua-SSH.cmd` trên máy hiện tại. Mở [cổng 4318](http://127.0.0.1:4318).

Khi làm việc với mã nguồn, mở PowerShell trong thư mục `steel-agent` và chạy hai lệnh sau.

```powershell
npm.cmd ci
npm.cmd start
```

Dự án đã chạy với Node.js 20.18.0 và Python 3.11.9 trên máy phát triển. Bản Windows x64 đóng gói Node.js 22.24.0 và Python 3.13.17. Cần mạng khi cài thư viện lần đầu từ mã nguồn. Dự báo dùng thư viện chuẩn Python. Thứ tự tìm Python nằm trong [config.js](config.js), ưu tiên PYTHON_EXE rồi đến bản đóng gói, đường dẫn của máy phát triển và PATH.

- Dữ liệu tạo lần đầu tại `data/demo.sqlite`. Mốc “hôm nay” cố định theo ngày tạo DB, hiển thị ở cuối trang. Muốn chuyển sang ngày khác, dừng máy chủ và đổi tên file này trước khi chạy lại. Số liệu doanh thu có thể thay đổi theo mốc ngày.
- Nhấn Ctrl+C để dừng. Sau khi tải lại trang, lịch sử trên giao diện được làm mới. Máy chủ lưu tối đa 250 kết quả trong RAM để hỏi tiếp và tạo báo cáo. Các file đã tải xuống vẫn có trên máy.

## Kịch bản phỏng vấn trong ba phút

1. **Bài toán bán hàng.** Hỏi “Báo giá 5 tấn thép tấm”. Khi hệ thống hỏi quy cách, trả lời “T10”. Đơn giá 16.200 ₫/kg cho ra 81.000.000 ₫ chưa gồm VAT, gia công và vận chuyển.
2. **Xử lý thiếu hàng.** Hỏi “Còn ở Đồng Nai?”. Agent giữ nguyên mã và khối lượng. Kho khả dụng 4.200 kg nên thiếu 800 kg. Hệ thống tự truy vấn các kho khác và đề xuất chuyển 800 kg từ TP.HCM. Mở **Xem SQL** để giải thích vì sao có thêm truy vấn thứ ba. Kho xuất hỗ trợ phải còn đủ lượng tối thiểu. Kho đích vẫn cần bổ sung sau khi giao.
3. **Bàn giao kết quả.** Gõ “Xuất Excel”. Mở bốn trang Tổng hợp, Báo giá, Phương án giao và Điều chuyển. Không có đơn hàng hay phiếu điều chuyển nào được tạo trong cơ sở dữ liệu.
4. **Góc nhìn quản lý.** Tạo cuộc trò chuyện mới. Hỏi “Doanh thu tháng này so với tháng trước”, “Top 5 khách hàng” rồi “Phân tích theo kho”. Doanh thu chỉ tính đơn đã giao, lấy giá đã chốt trên từng đơn. Tổng Top 5 chỉ cộng năm khách hàng hiển thị.
5. **Kiểm tra dự báo.** Mở mục Đã ghim → Dự báo nhu cầu. Thử “Dự báo tại Bình Dương”. Giải thích sai số MAE và sự khác nhau giữa thiếu hàng theo dự báo với thiếu hàng so với ngưỡng cố định.


## Đọc mã nguồn

Bắt đầu từ [agent.js](agent.js). Ví dụ với “Báo giá 5 tấn T10”, bộ lập kế hoạch tạo `{"task":"quote","sku":"T10","kg":5000}`. Lượt “Còn ở Đồng Nai?” bổ sung trường `warehouse`. Công cụ báo giá tra đơn giá, tồn kho rồi tìm kho hỗ trợ nếu thiếu hàng.

| Muốn sửa | Mở tệp |
| --- | --- |
| Giao diện và hội thoại | [public/app.js](public/app.js) xử lý sự kiện, [public/views.js](public/views.js) dựng bảng, biểu đồ và nội dung |
| HTTP, lịch sử và xuất file | [server.js](server.js) xử lý yêu cầu, [report.js](report.js) dựng Excel từ kết quả đã lưu |
| Nhận diện câu hỏi, thời gian và bộ lọc | [planning/local.js](planning/local.js), [planning/period.js](planning/period.js) |
| Gọi Ollama hoặc Chat Completions | [planning/model.js](planning/model.js), [rog.js](rog.js) |
| Kiểm tra tham số dùng chung | [planning/plan.js](planning/plan.js) |
| Dữ liệu mẫu và kết nối chỉ đọc | [seed.js](seed.js), [database.js](database.js) |
| Chọn công cụ và ghi thời gian SQL | [tools.js](tools.js), [tools/shared.js](tools/shared.js) |
| Bán hàng và kho | [tools/pricing.js](tools/pricing.js), [tools/fulfillment.js](tools/fulfillment.js) |
| Doanh thu và tổng quan | [tools/sales.js](tools/sales.js), [tools/overview.js](tools/overview.js) |
| Dự báo | [forecast.js](forecast.js) gom lượng giao theo tuần bằng SQLite. [forecast.py](forecast.py) chỉ nhận các chuỗi 12 tuần qua JSON và trả dự báo từng mã |

Các câu SQL có sẵn được biên dịch một lần cho mỗi kết nối rồi chạy với tham số của từng lượt. Khi gõ “Xuất Excel” ngay sau một câu trả lời, máy chủ dùng lại dữ liệu đã hiển thị và câu hỏi gốc. Lệnh này không chạy lại SQL, Python hoặc LLM.

## Cấu hình mô hình

Sao chép [.env.example](.env.example) thành `.env` nếu cần đổi cấu hình. Sau khi sửa, khởi động lại máy chủ.

- **Ollama trên ROG** · Mặc định dùng `qwen3:4b-instruct-2507-q4_K_M`. Có thể đổi ROG_MODEL rồi chạy lại bước 1. Dùng cùng tag ở cả hai máy nếu kết nối SSH. Chờ tối đa 120 giây khi kiểm tra lần đầu và 60 giây cho mỗi câu hỏi.
- **Chat Completions** · Đặt LLM_URL bằng URL đầy đủ hỗ trợ function calling, LLM_MODEL bằng tên mô hình và LLM_KEY nếu cần. Chạy `npm.cmd start`. Thời gian chờ mỗi câu hỏi là 10 giây.
- **Dữ liệu gửi đi** · Câu hỏi, danh mục, các tên khách hàng và kho mẫu, ngày dữ liệu và tham số lượt trước được gửi đến dịch vụ đã chọn. Chỉ dùng dịch vụ được phép. Giữ khóa trong .env trên máy.

Mô hình gọi `query_steel` với tham số JSON. Khi dịch vụ lỗi, quá thời gian hoặc trả tham số sai, ứng dụng thử quy tắc cục bộ và ghi chú chế độ dự phòng. Kiểm thử tự động dùng phản hồi mô hình giả lập. Hãy kiểm tra trên ROG thật trước khi trình diễn.

Mặc định dùng quy tắc tiếng Việt có dấu hoặc không dấu cho các tác vụ định sẵn. Thử một mã, một kho và một yêu cầu chính mỗi lượt. Xem “Bảng giá” để biết các mã. Lọc doanh thu theo “tháng 11/2026”, “6 tháng gần nhất” hoặc “từ 01/10/2026 đến 30/11/2026”. Quy tắc có thể hiểu thiếu bộ lọc khi diễn đạt tự do, cần đối chiếu phạm vi dưới tiêu đề. Dùng cuộc trò chuyện mới để xóa bộ lọc cũ.


## Cách tính và giới hạn

- Mỗi đơn mẫu có một mã hàng. Khả dụng bằng tồn thực tế trừ lượng trên đơn chưa giao. Quá hạn khi chưa giao và ngày hẹn nhỏ hơn ngày dữ liệu. Giá theo kg. Mọi báo giá là tạm tính.
- Phương án giao ưu tiên kho có lượng khả dụng lớn, cảnh báo khi lấy xuống dưới ngưỡng. Khi kho được chỉ định thiếu hàng, phương án điều chuyển chỉ dùng phần trên ngưỡng ở kho khác, ưu tiên nơi dư nhiều nhất. Chưa tính khoảng cách và cước.
- Dự báo tuần tới dùng 12 tuần lượng hàng đã giao. Với mỗi mã, thử dùng tuần trước, trung bình 4 tuần và trung bình 8 tuần. Dự đoán lần lượt bốn tuần cuối bằng các tuần trước đó, chọn sai số tuyệt đối trung bình nhỏ nhất rồi tính dự báo mới. MAE hiển thị là sai số trên tập chọn phương pháp. Dữ liệu mô phỏng chưa thể chứng minh độ chính xác trong kinh doanh thật. Lượng giao cũng có thể thấp hơn nhu cầu khi thiếu hàng.
- Chỉ dùng trên máy demo. Mọi người mở ứng dụng đều dùng được toàn bộ chức năng với dữ liệu mô phỏng. Chưa kết nối ERP. Trước triển khai cần xác nhận định nghĩa chỉ tiêu, chuẩn hóa đơn vị cây/tấm/kg, sử dụng view chỉ đọc được cấp quyền, thử tải và đối chiếu báo cáo của doanh nghiệp.


## Kiểm chứng

Chạy trên mã nguồn đã cài thư viện phát triển.

```powershell
npm.cmd run check
npm.cmd run format
```

Lệnh đầu kiểm tra định dạng và chạy bộ kiểm thử trên DB tạm. Lệnh thứ hai định dạng lại mã bằng Prettier khi cần. Các lệnh dưới đây dùng máy chủ cục bộ ở cổng 4317. Kiểm thử trình duyệt dùng Edge. Kiểm tra độc lập hai file Excel tải bằng Edge cần Python có openpyxl.

```powershell
npm.cmd run test:browser
D:\hoctap\python\python.exe -X utf8 tests\check_excel.py
node tests/benchmark.mjs
```

Đã đo ba vòng xen kẽ trên bản cũ và bản mới với cùng DB mẫu ngày 31/12/2026 gồm 3.319 đơn, 19 mã, 3 kho. Mỗi vòng có 100 lượt hỏi thông thường và 10 lượt dự báo sau khi làm nóng. Bảng dùng trung vị của ba số trung vị mỗi vòng, tính thời gian HTTP cục bộ và đọc JSON, chưa gồm giao diện, tạo file hay gọi LLM.

| Nhóm | Trước | Sau |
| --- | ---: | ---: |
| Doanh thu, báo giá, tồn, quá hạn, top khách | 2,62 ms | 2,48 ms |
| Dự báo gồm khởi động Python | 135,18 ms | 110,40 ms |

Các số này chỉ mô tả lần đo trên máy phát triển. Độ trễ có thể dao động theo tải hệ thống.

## Liên hệ với khóa luận UIT

Trên nhánh demo, `app.py` ở thư mục gốc gộp hỏi đáp tuyển sinh UIT và quản lý dữ liệu vào một màn hình. Ứng dụng UIT dùng Chroma và Gemini, độc lập với SteelPilot. Chưa có phép đo tốc độ so sánh trực tiếp với khóa luận.

Văn bản chính sách, catalogue kỹ thuật có thể dùng RAG khi có tài liệu được duyệt. Các phép cộng, lọc theo ngày, giữ chỗ và kiểm tra tồn dùng SQL. Trả lời từ bảng kết quả giúp đối chiếu được số liệu.
