from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from app.embedder import find_similar_tickets
from app.rag_chain import generate_reply

app = FastAPI()
app.add_middleware(CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"], allow_headers=["*"])

class TriageRequest(BaseModel):
    ticket_text: str

@app.post("/triage")
def triage(req: TriageRequest):
    matches = find_similar_tickets(req.ticket_text)
    reply = generate_reply(req.ticket_text, matches)
    return {
        "draft_reply": reply,
        "similar_tickets": [
            {"id": m.id, "subject": m.subject,
             "resolution": m.resolution,
             "similarity": round(float(m.similarity), 3)}
            for m in matches
        ]
    }