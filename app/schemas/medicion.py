from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class MedicionCreate(BaseModel):
    sensor_id: int = Field(gt=0, description="ID existente en la tabla sensores")
    sesion_id: int | None = Field(default=None, gt=0)
    distancia_cm: Decimal | None = Field(default=None, gt=0, le=99999.99)
    nivel_porcentaje: Decimal | None = Field(default=None, ge=0, le=100)
    lectura_valida: bool = True
    bomba_encendida: bool = False
    bomba_bloqueada: bool = False
    fecha_medicion: datetime | None = None

    @model_validator(mode="after")
    def validar_lectura(self):
        if self.lectura_valida and (self.distancia_cm is None or self.nivel_porcentaje is None):
            raise ValueError("Una lectura válida requiere distancia_cm y nivel_porcentaje")
        return self


class Medicion(MedicionCreate):
    id: int
    fecha_medicion: datetime
    model_config = ConfigDict(from_attributes=True)

