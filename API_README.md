# API del sistema de bebederos

La API guarda las lecturas del ESP32 en la tabla `mediciones` del SQL del proyecto. Los IDs enviados por el dispositivo son IDs de la tabla `sensores` (en la carga inicial: `1` y `2`), no IDs de bebedero.

## Preparar y ejecutar

1. Crea la base PostgreSQL y ejecuta `db_sistema_bebederos.sql` en ella.
2. Configura `.env` con `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USER`, `DATABASE_PASSWORD` y `DATABASE_NAME`. El host debe ser accesible desde la computadora que ejecuta la API.
3. Instala dependencias con `api_temp\Scripts\python.exe -m pip install -r requirements.txt` (o con el Python que usarás para ejecutar la API).
4. Desde la carpeta del proyecto, inicia con `api_temp\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000`.
5. Abre `http://127.0.0.1:8000/health/db`. Respuesta correcta: `{"api":"ok","database":"connected"}`. Si falla, revisa el mensaje del servidor y los datos de PostgreSQL.
6. Usa `http://127.0.0.1:8000/docs` para enviar una lectura de prueba y verla documentada.
7. Para iniciar el panel React, sigue [dashboard/README.md](dashboard/README.md) en otra terminal; el panel consulta la API local y actualiza los datos cada dos segundos.

En Thonny, abre `esp32/main.py`, cambia `WIFI_SSID`, `WIFI_PASSWORD` y `API_URL` por los de tu red y computadora, e instala `urequests` en el ESP32 si tu firmware no lo incluye. Ejecuta el archivo: cada dos segundos manda una lectura por sensor. Esta copia conserva la lógica del `main.py` original y añade conexión Wi-Fi y envío HTTP.

## Enviar lecturas

`POST /mediciones/` recibe JSON. Este ejemplo representa las variables que calcula `main.py`:

```json
{
  "sensor_id": 1,
  "distancia_cm": 8.25,
  "nivel_porcentaje": 59.38,
  "lectura_valida": true,
  "bomba_encendida": false,
  "bomba_bloqueada": false
}
```

Se puede añadir `sesion_id` si ya existe una sesión en `sesiones_dispositivo`. Si se omite `fecha_medicion`, PostgreSQL asigna la hora del servidor. Para un fallo de lectura, enviar `lectura_valida: false` y valores `null` para `distancia_cm` y `nivel_porcentaje`.

Ejemplo de respuesta al guardar:

```json
{
  "sensor_id": 1,
  "sesion_id": null,
  "distancia_cm": "8.25",
  "nivel_porcentaje": "59.38",
  "lectura_valida": true,
  "bomba_encendida": false,
  "bomba_bloqueada": false,
  "id": 1,
  "fecha_medicion": "2026-11-29T20:00:00Z"
}
```

Consulta registros con `GET /mediciones/`, opcionalmente `?sensor_id=1&limite=100`. Para que el ESP32 pueda llamar a la API, usa la IP local de la computadora en `API_URL` (por ejemplo, `http://192.168.1.20:8000/mediciones/`), no `127.0.0.1`; ambos dispositivos deben poder comunicarse por la red.
