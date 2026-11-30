# AquaSense — Sistema IoT de bebederos

AquaSense monitorea el nivel de agua de dos bebederos mediante un ESP32 y sensores ultrasónicos HC-SR04. El firmware calcula la distancia y el nivel porcentual, controla las bombas conectadas por relé y envía las lecturas a una API. La API las guarda en PostgreSQL y el dashboard React muestra niveles, distancia, historial y estados recientes.

## Componentes

- **Firmware ESP32 / MicroPython** — `esp32/main.py`: lee ambos sensores, administra las bombas y envía cada lectura por HTTP.
- **API** — `app/`: FastAPI con PostgreSQL asíncrono. Recibe y consulta mediciones.
- **Base de datos** — `db_sistema_bebederos.sql`: crea la estructura, datos iniciales, índices y vistas de PostgreSQL.
- **Dashboard** — `dashboard/`: interfaz React + Vite que consulta la API y actualiza las lecturas cada dos segundos.

## Requisitos

- Python 3.10 o posterior.
- Node.js y npm.
- PostgreSQL.
- Para el envío desde el ESP32: MicroPython, conexión Wi-Fi y el módulo `urequests` si no viene incluido en el firmware.

## Preparar la base de datos

1. Crea una base de datos PostgreSQL.
2. Ejecuta `db_sistema_bebederos.sql` en esa base. El script registra dos bebederos, dos sensores y dos bombas de ejemplo.
3. En la raíz del proyecto, crea `.env` con la conexión a PostgreSQL:

   ```dotenv
   DATABASE_HOST=localhost
   DATABASE_PORT=5432
   DATABASE_USER=postgres
   DATABASE_PASSWORD=tu_clave
   DATABASE_NAME=sistema_bebederos
   # Opcional; por defecto la API permite cualquier origen CORS.
   CORS_ORIGINS=http://localhost:5173
   ```

   Sustituye los valores por los de tu servidor. No publiques ni compartas el archivo `.env`.

## Ejecutar la API

Abre PowerShell en la carpeta raíz del proyecto. Si todavía no existe el entorno virtual `api_temp`, créalo e instala las dependencias:

```powershell
py -m venv api_temp
.\api_temp\Scripts\python.exe -m pip install -r requirements.txt
```

Inicia FastAPI:

```powershell
.\api_temp\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Se usa `python -m uvicorn` para iniciar Uvicorn desde el intérprete del entorno virtual. Mantén esta terminal abierta mientras uses el dashboard o el ESP32.

- Estado de la base de datos: [http://127.0.0.1:8000/health/db](http://127.0.0.1:8000/health/db)
- Documentación interactiva: [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)
- Lecturas: `GET /mediciones/`, `POST /mediciones/`

La API usa los IDs de `sensores` como `sensor_id`; en la carga inicial corresponden a `1` y `2`. Cada lectura contiene `distancia_cm`, `nivel_porcentaje`, `lectura_valida`, `bomba_encendida` y `bomba_bloqueada`. `sesion_id` es opcional. Consulta y prueba el formato del `POST` desde `/docs`.

## Ejecutar el dashboard

Con la API en marcha, abre una segunda terminal en la raíz del proyecto y ejecuta:

```powershell
cd dashboard
npm install
npm run dev
```

Abre la dirección que imprime Vite, normalmente [http://localhost:5173](http://localhost:5173). El dashboard se conecta por defecto a `http://127.0.0.1:8000`. Para cambiarla, crea `dashboard/.env` a partir de `.env.example` y define `VITE_API_URL`:

```dotenv
VITE_API_URL=http://127.0.0.1:8000
```

El panel presenta el nivel y distancia más recientes de cada sensor, tendencia, una gráfica con rangos de 1 minuto, 1 hora y 24 horas, el estado de las bombas y eventos derivados de las lecturas. Si no hay datos recientes, muestra el sensor como desconectado y el historial disponible queda sujeto al rango seleccionado.

## Conectar el ESP32 desde Thonny

1. Abre `esp32/main.py` en Thonny.
2. Cambia `WIFI_SSID` y `WIFI_PASSWORD` por los datos de tu red.
3. Cambia `API_URL` por la dirección IPv4 local de la computadora que ejecuta FastAPI, por ejemplo `http://192.168.1.20:8000/mediciones/`. En el ESP32 no uses `127.0.0.1`.
4. Confirma que la computadora y el ESP32 estén en la misma red, instala `urequests` si hace falta y ejecuta el firmware.

El firmware envía las lecturas de los sensores 1 y 2 cada dos segundos. Para verificar que llegan, consulta `GET /mediciones/` o revisa las tarjetas del dashboard. La versión actual del payload no incluye RSSI, voltaje, uptime ni versión de firmware, y la API no expone órdenes remotas para las bombas.

## Licencia

Este proyecto se distribuye bajo la licencia MIT. Consulta el archivo [LICENSE](LICENSE).
