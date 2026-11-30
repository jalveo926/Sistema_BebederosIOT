# AquaSense dashboard

Dashboard React conectado a la API FastAPI de este proyecto.

## Iniciar

1. Mantén la API en ejecución en `http://127.0.0.1:8000`.
2. Abre una terminal en `dashboard` y ejecuta `npm install` una vez.
3. Inicia el panel con `npm run dev` y abre la dirección local que muestra Vite (normalmente `http://localhost:5173`).

La URL de la API se configura en `dashboard/.env` como `VITE_API_URL=http://127.0.0.1:8000`. Puedes partir de `.env.example`. Si abres el panel desde otro dispositivo, configura la dirección LAN de la computadora que ejecuta FastAPI y usa la dirección LAN del servidor Vite para el panel. FastAPI debe permitir ese origen mediante `CORS_ORIGINS`.

## Datos mostrados

- Actualiza las lecturas recientes cada 2 segundos y consulta el rango histórico al cambiarlo y luego cada minuto (`desde` y `limite`).
- Usa los sensores `1` y `2` creados por `db_sistema_bebederos.sql`.
- Muestra nivel, distancia, tendencia, historial temporal, estado reciente de conexión, bomba y alertas derivadas de lecturas.
- RSSI, uptime, voltaje y versión de firmware aparecen como no reportados porque la API y el payload actual del ESP32 no contienen esos campos.
- Los controles de relés no están habilitados: el firmware expone el estado de las bombas en las lecturas, pero aún no tiene una ruta de órdenes remotas.

El dashboard usa datos reales de la API y muestra estados vacíos cuando aún no hay mediciones; no genera lecturas simuladas.
