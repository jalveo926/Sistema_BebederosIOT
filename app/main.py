from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI, HTTPException
from decouple import config
from app.database import database
from app.routers import mediciones
from fastapi.middleware.cors import CORSMiddleware

logger = logging.getLogger(__name__)

@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        await database.connect()
    except Exception:
        # Deja que el servidor arranque para que /health/db pueda informar del fallo.
        logger.exception("No fue posible conectar con PostgreSQL al iniciar")
    try:
        yield
    finally:
        if database.is_connected:
            await database.disconnect()
    
app = FastAPI(title="API del Sistema de Bebederos", version="1.0.0", lifespan=lifespan)

# Rutas para guardar y consultar las mediciones del sistema de bebederos.
app.include_router(mediciones.router)

origins = [origins.strip() for origins in str(config("CORS_ORIGINS", default="*")).split(",")]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
async def root():
    return {"message": "API del Sistema de Bebederos", "docs": "/docs", "health": "/health/db"}


@app.get("/health/db", tags=["Estado"])
async def verificar_base_datos():
    try:
        if not database.is_connected:
            await database.connect()
        await database.fetch_one("SELECT 1")
        return {"api": "ok", "database": "connected"}
    except Exception as exc:
        raise HTTPException(status_code=503, detail="No se pudo conectar con PostgreSQL; revisa la configuración de DATABASE_*") from exc
