# Chatbot tuyển sinh UIT

Demo trợ lý dữ liệu sắt thép nằm trong [SteelPilot](steel-agent/README.md).

Ứng dụng UIT dùng một màn hình chung để hỏi đáp, nhập CSV và quản lý bộ dữ liệu.
Mọi người mở ứng dụng đều có thể xem, thêm và xóa dữ liệu. Chỉ chạy trên máy cá nhân.

## Chạy ứng dụng UIT

Mở PowerShell tại thư mục chứa `app.py`. Cài thư viện một lần và khởi động Streamlit.

```powershell
python -m pip install -r requirements.txt
python -m streamlit run app.py
```

Mở [http://127.0.0.1:8501](http://127.0.0.1:8501). Để nhận câu trả lời từ Gemini,
đặt biến môi trường `GEMINI_API_KEY` trước khi chạy ứng dụng. Các thao tác với dữ liệu
dùng Chroma cục bộ trong thư mục `db` và không cần khóa Gemini.

## Sử dụng

1. Mở **Dữ liệu tuyển sinh** ngay trên màn hình chat. Chọn bộ dữ liệu có sẵn hoặc tải tệp CSV UTF-8 có hai cột `Câu hỏi` và `Câu trả lời`.
2. Xem trước các đoạn văn rồi bấm **Lưu**. Khi dùng bộ dữ liệu cũ, chọn đúng mô hình embedding đã dùng lúc tạo bộ dữ liệu.
3. Chọn **Vector** hoặc **HyDE** ở thanh bên và nhập câu hỏi. HyDE gọi mô hình để tạo câu trả lời giả định trước khi tìm kiếm.
4. Để xóa một bộ dữ liệu, mở **Xóa bộ dữ liệu**, kiểm tra tên và bấm **Xác nhận xóa**.
