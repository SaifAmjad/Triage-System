import os

from dotenv import load_dotenv
from langchain_core.prompts import PromptTemplate
from langchain_openai import ChatOpenAI

load_dotenv()


def get_chat_model() -> str:
    if os.getenv("OPENROUTER_API_KEY"):
        return os.getenv("OPENROUTER_CHAT_MODEL", "openai/gpt-oss-20b:free")

    return os.getenv("OPENAI_CHAT_MODEL", "gpt-4o-mini")


def get_llm() -> ChatOpenAI:
    openrouter_api_key = os.getenv("OPENROUTER_API_KEY")
    if openrouter_api_key:
        return ChatOpenAI(
            model=get_chat_model(),
            temperature=0.3,
            base_url=os.getenv("OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1"),
            api_key=openrouter_api_key,
        )

    openai_api_key = os.getenv("OPENAI_API_KEY")
    if openai_api_key:
        return ChatOpenAI(
            model=get_chat_model(),
            temperature=0.3,
            api_key=openai_api_key,
        )

    raise ValueError("Set OPENROUTER_API_KEY or OPENAI_API_KEY in .env")


llm = get_llm()

PROMPT = PromptTemplate.from_template("""
You are a support agent. A new ticket has arrived.

NEW TICKET:
{ticket}

SIMILAR RESOLVED TICKETS (use these as reference):
{context}

Write a helpful reply for the new ticket.
Reference which past ticket(s) guided your response.
Be concise and professional.
""")

def generate_reply(ticket_text: str, similar_tickets: list) -> str:
    context = "\n\n".join([
        f"Ticket #{t.id} (similarity: {t.similarity:.0%}):\n"
        f"Issue: {t.body}\nResolution: {t.resolution}"
        for t in similar_tickets
    ])
    chain = PROMPT | llm
    return chain.invoke({"ticket": ticket_text, "context": context}).content
