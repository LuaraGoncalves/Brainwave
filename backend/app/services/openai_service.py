import json
import urllib.request

from app.core.config import settings
from app.services.chatbot_service import AnalysisPlan, is_safe_select


def generate_analysis_plan(question: str) -> AnalysisPlan | None:
    """Return an optional AI-generated plan; local rules remain the fallback."""
    if not settings.OPENAI_API_KEY:
        return None

    prompt = (
        "You generate read-only PostgreSQL analytics plans for table salerecord. "
        "Return JSON only with keys sql, answer_template, chart_type, chart_title. "
        "The SQL must be a single SELECT using only salerecord. Question: " + question
    )
    body = json.dumps({
        "model": settings.OPENAI_MODEL,
        "temperature": 0,
        "messages": [{"role": "user", "content": prompt}],
    }).encode("utf-8")
    request = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions",
        data=body,
        headers={
            "Authorization": f"Bearer {settings.OPENAI_API_KEY}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            payload = json.loads(response.read().decode("utf-8"))
        content = payload["choices"][0]["message"]["content"]
        plan = json.loads(content)
        sql = str(plan["sql"])
        if not is_safe_select(sql) or "salerecord" not in sql.lower():
            return None
        return AnalysisPlan(
            sql=sql,
            answer_template=str(plan.get("answer_template", "A análise foi gerada com IA.")),
            chart_type=str(plan.get("chart_type", "bar")),
            chart_title=str(plan.get("chart_title", "Análise")),
        )
    except (OSError, KeyError, TypeError, ValueError, json.JSONDecodeError):
        return None
