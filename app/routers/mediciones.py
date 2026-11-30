from datetime import datetime

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select

from app.database import database
from app.models.medicion import medicion
from app.schemas.medicion import Medicion, MedicionCreate

router = APIRouter(prefix="/mediciones", tags=["Mediciones"])


@router.get("/", response_model=list[Medicion])
async def listar_mediciones(
    sensor_id: int | None = Query(default=None, gt=0),
    desde: datetime | None = None,
    limite: int = Query(default=100, ge=1, le=100000),
):
    query = select(medicion).order_by(medicion.c.fecha_medicion.desc()).limit(limite)
    if sensor_id is not None:
        query = query.where(medicion.c.sensor_id == sensor_id)
    if desde is not None:
        query = query.where(medicion.c.fecha_medicion >= desde)
    return await database.fetch_all(query)


@router.post("/", response_model=Medicion, status_code=status.HTTP_201_CREATED)
async def insertar_medicion(datos: MedicionCreate):
    values = datos.model_dump(exclude_none=True)
    query = medicion.insert().values(**values).returning(*medicion.c)
    try:
        return await database.fetch_one(query)
    except Exception as exc:
        # Una FK inválida normalmente indica que sensor_id/sesion_id no existen.
        raise HTTPException(status_code=400, detail="No se pudo guardar la medición; verifica sensor_id y sesion_id contra la base de datos") from exc

