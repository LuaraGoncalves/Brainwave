from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db

router = APIRouter(prefix="/system", tags=["system"])


@router.get("/health")
def health():
    return {
        "status": "ok",
        "project": settings.PROJECT_NAME,
        "api_version": settings.API_V1_STR,
    }


@router.get("/readiness")
def readiness(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        return {"status": "ready", "database": "connected"}
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Banco de dados indisponivel") from exc


@router.get("/modules")
def modules():
    return {
        "modules": [
            {"name": "auth", "description": "Login, cadastro e token"},
            {"name": "chat", "description": "Perguntas em portugues com SQL seguro"},
            {"name": "analytics", "description": "Metricas, conexoes e analises salvas"},
            {"name": "datasets", "description": "Catalogo, upload, amostra e exportacao"},
            {"name": "alerts", "description": "Monitoramento de metas e indicadores"},
            {"name": "reports", "description": "Relatorios executivos e CSV"},
            {"name": "documents", "description": "Dicionario de dados e mapa do sistema"},
            {"name": "query", "description": "Execucao controlada de SELECT"},
        ]
    }
