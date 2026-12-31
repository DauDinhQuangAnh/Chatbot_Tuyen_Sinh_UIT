"""Dữ liệu dùng chung cho nhập CSV và hỏi đáp trong app.py."""

from io import BytesIO
from pathlib import Path

import pandas as pd
import streamlit as st

from preprocessing import preprocess_text, remove_duplicate_rows
from utils import divide_dataframe, process_batch

DATABASE = Path("db")
DEFAULT_COLLECTION = "rag_collection-DataOfUIT"
EMBEDDINGS = ("keepitreal/vietnamese-sbert", "all-MiniLM-L6-v2")
QUESTION, ANSWER = "Câu hỏi", "Câu trả lời"


@st.cache_resource
def database():
    import chromadb

    return chromadb.PersistentClient(path=str(DATABASE))


@st.cache_resource
def embedding_model(name):
    from sentence_transformers import SentenceTransformer

    return SentenceTransformer(name)


@st.cache_data(max_entries=2, show_spinner="Đang xử lý CSV…")
def prepare_chunks(files):
    frames = []
    for content in files:
        frame = pd.read_csv(BytesIO(content), dtype=str, keep_default_na=False)
        if not {QUESTION, ANSWER}.issubset(frame.columns):
            raise ValueError(f"Mỗi tệp CSV cần có hai cột “{QUESTION}” và “{ANSWER}”.")
        frames.append(frame)

    data = pd.concat(frames, ignore_index=True).fillna("")
    data[QUESTION] = data[QUESTION].str.strip()
    data[ANSWER] = data[ANSWER].map(preprocess_text)
    data = data[(data[QUESTION] != "") & (data[ANSWER] != "")].copy()
    if data.empty:
        raise ValueError("Tệp CSV không có cặp câu hỏi và câu trả lời hợp lệ.")
    remove_duplicate_rows(data, QUESTION)
    remove_duplicate_rows(data, ANSWER)

    from chunking import SemanticChunker

    chunker = SemanticChunker(embedding_type="tfidf")
    chunks = data.assign(chunk=data[ANSWER].map(chunker.split_text))
    return chunks.explode("chunk", ignore_index=True).dropna(subset=["chunk"])


def select_collection():
    if not DATABASE.is_dir():
        return None

    collections = {item.name: item for item in database().list_collections()}
    if not collections:
        return None

    names = sorted(collections, key=lambda name: (name != DEFAULT_COLLECTION, name))
    name = st.selectbox("Bộ dữ liệu dùng để lưu và tra cứu", names)
    collection = collections[name]
    if st.checkbox("Xem dữ liệu đã lưu"):
        st.dataframe(collection.get(include=["metadatas"])["metadatas"])
    with st.popover("Xóa bộ dữ liệu"):
        st.warning(f"Xóa toàn bộ “{name}” khỏi máy? Thao tác này không thể hoàn tác.")
        if st.button("Xác nhận xóa", key=f"delete-{name}"):
            database().delete_collection(name=name)
            st.rerun()
    return collection


def save_chunks(chunks, collection, model_name):
    model = embedding_model(model_name)
    if collection is None:
        collection = database().get_or_create_collection(
            name=DEFAULT_COLLECTION, metadata={"embedding_model": model_name}
        )
    batches = divide_dataframe(chunks, batch_size=256)
    progress = st.progress(0, text="Đang lưu dữ liệu…")
    try:
        for index, batch in enumerate(batches, start=1):
            process_batch(batch, model, collection)
            progress.progress(index / len(batches))
    finally:
        progress.empty()
    return collection.name


def import_csv(collection, model_name):
    version = st.session_state.get("upload_version", 0)
    files = st.file_uploader(
        "Nhập CSV có cột Câu hỏi và Câu trả lời",
        type="csv",
        accept_multiple_files=True,
        key=f"csv-{version}",
    )
    if not files:
        return

    try:
        chunks = prepare_chunks(tuple(file.getvalue() for file in files))
    except ValueError as error:
        st.error(f"Không thể đọc CSV. {error}")
        return
    except Exception:
        st.error("Không thể tách văn bản. Hãy kiểm tra dữ liệu và bộ tách câu NLTK.")
        return

    st.dataframe(chunks)
    if st.button(f"Lưu {len(chunks)} đoạn vào bộ dữ liệu", disabled=chunks.empty):
        try:
            name = save_chunks(chunks, collection, model_name)
        except Exception:
            st.error("Không thể lưu dữ liệu. Hãy kiểm tra mô hình embedding và Chroma.")
            return
        st.session_state.upload_version = version + 1
        st.toast(f"Đã lưu dữ liệu vào {name}. Bạn có thể hỏi ngay.")
        st.rerun()


def data_tools():
    collection = select_collection()
    if collection is None:
        st.caption("Chưa có dữ liệu. Nhập CSV để tạo bộ dữ liệu đầu tiên.")

    # Các bộ dữ liệu cũ chưa lưu tên mô hình đã dùng để tạo vector.
    metadata = (collection.metadata or {}) if collection is not None else {}
    model_name = metadata.get("embedding_model")
    if model_name in EMBEDDINGS:
        st.caption(f"Mô hình embedding · {model_name}")
    else:
        model_name = st.selectbox("Mô hình embedding", EMBEDDINGS)

    import_csv(collection, model_name)
    return collection, model_name
