from sqlalchemy import BigInteger, Boolean, Column, DateTime, ForeignKey, Numeric, Table, func

from app.database import metadata


medicion = Table(
    "mediciones",
    metadata,
    Column("id", BigInteger, primary_key=True),
    Column("sensor_id", BigInteger, ForeignKey("sensores.id"), nullable=False),
    Column("sesion_id", BigInteger, ForeignKey("sesiones_dispositivo.id")),
    Column("distancia_cm", Numeric(7, 2)),
    Column("nivel_porcentaje", Numeric(5, 2)),
    Column("lectura_valida", Boolean, nullable=False, server_default="true"),
    Column("bomba_encendida", Boolean, nullable=False, server_default="false"),
    Column("bomba_bloqueada", Boolean, nullable=False, server_default="false"),
    Column("fecha_medicion", DateTime(timezone=True), nullable=False, server_default=func.current_timestamp()),
)

