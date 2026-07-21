from pathlib import Path
import sys
import time

import pandas as pd
from sqlalchemy import text

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.db import SessionLocal
from app.embedder import embed_text

df = pd.read_csv(PROJECT_ROOT / "data" / "tickets.csv").head(500)
db = SessionLocal()

for i, row in df.iterrows():
    ticket_text = f"{row['subject']} {row['body']}"
    vec = embed_text(ticket_text)
    db.execute(text("""
      INSERT INTO tickets (subject, body, category, resolution, embedding)
      VALUES (:s, :b, :c, :r, :e)
    """), {
        "s": row["subject"],
        "b": row["body"],
        "c": row["category"],
        "r": row["resolution"],
        "e": str(vec),
    })
    if i % 50 == 0:
        db.commit()
        print(f"{i}/500 done")
        time.sleep(1)

db.commit()
print("Done!")