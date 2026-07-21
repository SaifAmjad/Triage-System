import os
from pathlib import Path
import sys

import numpy as np
from dotenv import load_dotenv
from openai import OpenAI

from pgvector.sqlalchemy import VECTOR
from sqlalchemy import bindparam, text

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.db import SessionLocal

load_dotenv()


def get_client() -> OpenAI:
    openrouter_api_key = os.getenv("OPENROUTER_API_KEY")
    if openrouter_api_key:
        return OpenAI(
            base_url=os.getenv("OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1"),
            api_key=openrouter_api_key,
        )

    openai_api_key = os.getenv("OPENAI_API_KEY")
    if openai_api_key:
        return OpenAI(api_key=openai_api_key)

    raise ValueError("Set OPENROUTER_API_KEY or OPENAI_API_KEY in .env")


def get_embedding_model() -> str:
    if os.getenv("OPENROUTER_API_KEY"):
        return os.getenv("OPENROUTER_EMBEDDING_MODEL", "openai/text-embedding-3-small")

    return os.getenv("OPENAI_EMBEDDING_MODEL", "text-embedding-3-small")

def embed_text(text: str) -> list[float]:
    client = get_client()
    response = client.embeddings.create(
        input=text,
        model=get_embedding_model(),
    )
    embedding = [float(value) for value in response.data[0].embedding]
    if not embedding:
        raise ValueError(
            f"Embedding provider returned an empty vector for model {get_embedding_model()!r}"
        )
    return embedding


def get_stored_embedding_dim(db) -> int | None:
    return db.execute(text("""
        SELECT vector_dims(embedding)
        FROM tickets
        WHERE embedding IS NOT NULL
        LIMIT 1
    """)).scalar()


def get_searchable_ticket_count(db) -> int:
    return db.execute(text("""
        SELECT COUNT(*)
        FROM tickets
        WHERE embedding IS NOT NULL
    """)).scalar() or 0


def execute_similarity_query(db, vec: np.ndarray, limit: int):
    stmt = text("""
        SELECT id, subject, body, resolution,
               1 - (embedding <=> :vec) AS similarity
        FROM tickets
        ORDER BY embedding <=> :vec
        LIMIT :limit
    """).bindparams(
        bindparam("vec", type_=VECTOR(len(vec))),
        bindparam("limit"),
    )

    return db.execute(stmt, {
        "vec": vec,
        "limit": limit,
    }).fetchall()


def find_similar_tickets(query_text: str, limit: int = 5):
    vec = np.asarray(embed_text(query_text), dtype=np.float32)
    if vec.size == 0:
        raise ValueError("Query embedding is empty")
    if not np.isfinite(vec).all():
        raise ValueError("Query embedding contains NaN or infinite values")
    if np.linalg.norm(vec) == 0:
        raise ValueError(
            "Query embedding is all zeros. This usually means the embedding provider "
            "returned an invalid vector."
        )

    db = SessionLocal()
    try:
        stored_dim = get_stored_embedding_dim(db)
        if stored_dim is not None and stored_dim != int(vec.size):
            raise ValueError(
                "Embedding dimension mismatch: "
                f"query produced {int(vec.size)} dimensions but stored tickets use {stored_dim}. "
                "Re-embed the tickets with the same model as the query, or switch the query model "
                "back to the one used when loading the data."
            )

        searchable_count = get_searchable_ticket_count(db)
        if searchable_count == 0:
            return []

        
        db.execute(text("SET LOCAL ivfflat.probes = 10"))
        results = execute_similarity_query(db, vec, limit)
        if not results:
            # Fall back to an exact scan so approximate index misses do not appear as
            # "no similar tickets found" when rows are present.
            db.execute(text("SET LOCAL enable_indexscan = off"))
            db.execute(text("SET LOCAL enable_bitmapscan = off"))
            results = execute_similarity_query(db, vec, limit)
        return results
    finally:
        db.close()
