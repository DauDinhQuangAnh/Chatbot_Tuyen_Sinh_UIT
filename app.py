"""Hỏi đáp và quản lý dữ liệu tuyển sinh UIT trên cùng một màn hình."""

import os

import streamlit as st

from collection_management import data_tools, embedding_model
from constant import ASSISTANT, GEMINI, USER
from search import hyde_search, vector_search

PROMPT = """Bạn đang đóng vai một chuyên gia tư vấn tuyển sinh của Trường Đại học Công nghệ Thông tin (UIT) thuộc Đại học Quốc gia TP.HCM.
Khi nhận được câu hỏi, hãy bắt đầu bằng lời chào thân thiện và giới thiệu ngắn gọn về vai trò của bạn.
Nếu câu hỏi không liên quan đến tuyển sinh của UIT, hãy lịch sự từ chối và giải thích rằng bạn chỉ hỗ trợ các câu hỏi liên quan đến tuyển sinh UIT.
năm nay là năm 2025 câu hỏi của người dùng sẽ chỉ có trong năm 2024 đổ lại thôi nếu câu hỏi về năm 2025 sẽ đưa ra lý do là 2025 chưa được tuyển sinh
Dựa trên dữ liệu đã truy xuất bên dưới, hãy trả lời theo dạng liệt kê một cách chính xác, ngắn gọn và thân thiện.
Câu hỏi của người dùng là: "{}"
Dữ liệu được cung cấp để trả lời là: \n{}"""


def answer(question, collection, model_name, method):
    metadata = collection.get(limit=1, include=["metadatas"])["metadatas"]
    if not metadata or not metadata[0]:
        return "Chưa có dữ liệu tuyển sinh để tra cứu."

    if "llm_model" not in st.session_state:
        from llms.onlinellms import OnlineLLMs

        st.session_state.llm_model = OnlineLLMs(
            name=GEMINI,
            api_key=os.environ["GEMINI_API_KEY"],
            model_version="learnlm-1.5-pro-experimental",
        )

    llm = st.session_state.llm_model
    model = embedding_model(model_name)
    columns = [column for column in metadata[0] if column != "chunk"]
    limit = min(15, collection.count())
    if method == "HyDE":
        results, context = hyde_search(
            llm, model, question, collection, columns, limit, num_samples=1
        )
    else:
        results, context = vector_search(model, question, collection, columns, limit)

    prompt = PROMPT.format(question, context)
    with st.sidebar.expander("Dữ liệu truy xuất và câu lệnh gửi mô hình"):
        st.dataframe(results[0])
        st.text(prompt)
    return llm.generate_content(prompt)


def show_message(role, content):
    with st.chat_message(role):
        st.markdown(content)


st.set_page_config(page_title="UIT Admissions Chatbot", layout="wide")
st.title("UIT Admissions Chatbot")
try:
    with st.expander("Dữ liệu tuyển sinh"):
        collection, model_name = data_tools()
except Exception:
    st.error("Không thể truy cập dữ liệu tuyển sinh. Hãy kiểm tra Chroma và thư mục db.")
    st.stop()

method = st.sidebar.radio("Phương pháp tìm kiếm", ["Vector", "HyDE"], horizontal=True)
st.sidebar.header("Đánh giá Chatbot")
review = st.sidebar.text_area("Viết đánh giá của bạn tại đây:")
if st.sidebar.button("Lưu đánh giá"):
    if review.strip():
        with open("user_reviews.txt", "a", encoding="utf-8") as file:
            file.write(f"Review of user: {review}\n")
        st.sidebar.success("Đánh giá của bạn đã được lưu!")
    else:
        st.sidebar.error("Vui lòng nhập nội dung đánh giá trước khi lưu!")

history = st.session_state.setdefault("chat_history", [])
for message in history:
    show_message(message["role"], message["content"])

if question := st.chat_input("Nhập câu hỏi về tuyển sinh UIT…"):
    if collection is None:
        st.warning("Mở mục Dữ liệu tuyển sinh để nhập và lưu tệp CSV trước khi hỏi.")
        st.stop()

    if not os.getenv("GEMINI_API_KEY"):
        st.warning("Máy chủ chưa cấu hình GEMINI_API_KEY cho chatbot UIT.")
        st.stop()

    show_message(USER, question)
    try:
        response = answer(question, collection, model_name, method)
    except Exception:
        st.error("Không thể trả lời. Hãy kiểm tra bộ dữ liệu tuyển sinh và kết nối Gemini.")
        st.stop()

    history.extend([
        {"role": USER, "content": question},
        {"role": ASSISTANT, "content": response},
    ])
    show_message(ASSISTANT, response)
    with open("user_questions.txt", "a", encoding="utf-8") as file:
        file.write(f"Question user: {question}\nAnswer of Chatbot: {response}\n")
