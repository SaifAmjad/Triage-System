# Support Ticket Triage Engine

RAG-powered support automation for triaging incoming tickets against historical resolved tickets. The backend embeds a new ticket, retrieves the closest matches from PostgreSQL with pgvector, and generates a grounded draft reply for review in the frontend.

## What this project does

1. A user pastes a support ticket into the React UI.
2. The FastAPI backend creates an embedding for that ticket.
3. PostgreSQL + pgvector retrieves the most similar resolved tickets.
4. The LLM generates a draft reply based on those retrieved examples.
5. The draft and similar-ticket context are returned to the frontend for review.

## Stack

- Frontend: React, Vite, Ant Design, Tailwind
- Backend: FastAPI, SQLAlchemy, LangChain, OpenAI SDK
- Vector search: PostgreSQL + pgvector
- LLM provider: OpenRouter by default, OpenAI as fallback

## Project structure

```text
ticket-triage-engine/
|-- backend/
|   |-- app/
|   |   |-- main.py
|   |   |-- db.py
|   |   |-- embedder.py
|   |   `-- rag_chain.py
|   |-- data/
|   |   `-- tickets.csv
|   |-- scripts/
|   |   `-- load_data.py
|   |-- docker-compose.yml
|   |-- requirements.txt
|   |-- .env.example
|   `-- .env
|-- frontend/
|   |-- src/
|   |-- package.json
|   |-- .env.example
|   `-- .env
`-- README.md
```

## Environment files

This repo now uses separate example env files for frontend and backend.

### Backend env

Copy `backend/.env.example` to `backend/.env`.

Important notes:

- `OPENROUTER_API_KEY` is the primary key for this project.
- If both `OPENROUTER_API_KEY` and `OPENAI_API_KEY` are set, the current code uses OpenRouter.
- `DATABASE_URL` is required by the backend.
- The included PostgreSQL container listens on port `5433`, so the default example uses `localhost:5433`.

### Frontend env

Copy `frontend/.env.example` to `frontend/.env`.

Important note:

- `VITE_API_URL` should point to the FastAPI server, usually `http://localhost:8000`.

## How the backend is configured

The backend configuration is currently driven by the following files:

- `backend/app/db.py`: loads `DATABASE_URL`, creates the SQLAlchemy engine, and registers pgvector.
- `backend/app/embedder.py`: chooses OpenRouter first, then OpenAI fallback, and generates embeddings.
- `backend/app/rag_chain.py`: chooses the chat model and generates the final draft reply.
- `backend/app/main.py`: exposes the `POST /triage` endpoint and allows CORS for `http://localhost:5173`.

Provider behavior in the current code:

- Embeddings use `OPENROUTER_EMBEDDING_MODEL` when `OPENROUTER_API_KEY` exists.
- Chat replies use `OPENROUTER_CHAT_MODEL` when `OPENROUTER_API_KEY` exists.
- OpenAI variables are only used if OpenRouter is not configured.

## How to run the project

### 1. Start PostgreSQL with pgvector

From the `backend` folder:

```bash
docker compose up -d
```

This starts PostgreSQL with:

- database: `ticketdb`
- user: `postgres`
- password: `postgres`
- host port: `5433`

### 2. Create the pgvector schema

The current repo does not include a migration or table-creation script yet, so create the table once before loading data.

Run these commands after the container is up:

```bash
docker exec -i postgres-pgvector psql -U postgres -d ticketdb -c "CREATE EXTENSION IF NOT EXISTS vector;"
docker exec -i postgres-pgvector psql -U postgres -d ticketdb -c "CREATE TABLE IF NOT EXISTS tickets (id BIGSERIAL PRIMARY KEY, subject TEXT NOT NULL, body TEXT NOT NULL, category TEXT, resolution TEXT NOT NULL, embedding vector(1536));"
docker exec -i postgres-pgvector psql -U postgres -d ticketdb -c "CREATE INDEX IF NOT EXISTS tickets_embedding_idx ON tickets USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);"
```

If you switch to an embedding model with a different vector size, update the `vector(1536)` dimension and reload the stored data.

### 3. Configure the backend env

```bash
cd backend
cp .env.example .env
```

On Windows PowerShell, you can use:

```powershell
Copy-Item .env.example .env
```

Then put your real OpenRouter key into `backend/.env`.

### 4. Install backend dependencies

```bash
cd backend
python -m venv venv
```

Activate the environment:

```powershell
.\venv\Scripts\Activate.ps1
```

Install packages:

```bash
pip install -r requirements.txt
```

### 5. Load the sample ticket data

```bash
python scripts/load_data.py
```

What this script does:

- reads the first 500 rows from `backend/data/tickets.csv`
- creates embeddings for each row using your configured provider
- inserts the ticket data and embedding into PostgreSQL

### 6. Run the backend

```bash
uvicorn app.main:app --reload --port 8000
```

The API will be available at:

- `http://localhost:8000`
- Swagger docs: `http://localhost:8000/docs`

### 7. Configure and run the frontend

Open a new terminal:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
npm install
npm run dev
```

The frontend will usually run at `http://localhost:5173`.

## API response shape

Current implemented endpoint:

### `POST /triage`

Request body:

```json
{
  "ticket_text": "My card keeps getting declined at checkout."
}
```

Response body:

```json
{
  "draft_reply": "Thanks for reaching out...",
  "similar_tickets": [
    {
      "id": 12,
      "subject": "Payment failed during checkout",
      "resolution": "Customer updated billing address and retried successfully.",
      "similarity": 0.932
    }
  ]
}
```

## Notes

- The frontend currently expects `VITE_API_URL`, not `VITE_API_BASE_URL`.
- The backend currently exposes only the `/triage` route.
- The frontend approval button is local UI state right now; it does not persist feedback yet.
- CORS is currently limited to `http://localhost:5173`.
