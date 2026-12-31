import uuid


def process_batch(batch_df, model, collection):
    collection.add(
        ids=[str(uuid.uuid4()) for _ in range(len(batch_df))],
        embeddings=model.encode(batch_df["chunk"].tolist()),
        metadatas=batch_df.to_dict("records"),
    )


def divide_dataframe(df, batch_size):
    return [df.iloc[i:i + batch_size] for i in range(0, len(df), batch_size)]
