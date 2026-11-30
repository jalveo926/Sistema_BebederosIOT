
-- ============================================================
-- PROYECTO: SISTEMA IOT DE MONITOREO DE BEBEDEROS
-- MOTOR: POSTGRESQL
-- DISPOSITIVO: ESP32 + MICROPYTHON
-- SENSORES: 2 HC-SR04
-- ACTUADORES: 2 BOMBAS + RELE HW-316
-- ============================================================

-- ============================================================
-- 1. TABLA: BEBEDEROS
-- ============================================================

CREATE TABLE bebederos (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    nombre VARCHAR(100) NOT NULL UNIQUE,
    ubicacion VARCHAR(150),

    distancia_vacio NUMERIC(6,2) NOT NULL,
    distancia_lleno NUMERIC(6,2) NOT NULL,

    nivel_encender NUMERIC(5,2) NOT NULL DEFAULT 30,
    nivel_apagar NUMERIC(5,2) NOT NULL DEFAULT 90,

    activo BOOLEAN NOT NULL DEFAULT TRUE,

    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_distancias
        CHECK (distancia_vacio > distancia_lleno),

    CONSTRAINT chk_nivel_encender
        CHECK (nivel_encender BETWEEN 0 AND 100),

    CONSTRAINT chk_nivel_apagar
        CHECK (nivel_apagar BETWEEN 0 AND 100),

    CONSTRAINT chk_umbrales
        CHECK (nivel_encender < nivel_apagar)
);

-- ============================================================
-- 2. TABLA: SENSORES
-- Un sensor por bebedero en la configuración inicial.
-- ============================================================

CREATE TABLE sensores (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    bebedero_id BIGINT NOT NULL UNIQUE
        REFERENCES bebederos(id),

    modelo VARCHAR(50) NOT NULL DEFAULT 'HC-SR04',

    gpio_trig INTEGER NOT NULL,
    gpio_echo INTEGER NOT NULL,

    estado VARCHAR(20) NOT NULL DEFAULT 'ACTIVO',

    fecha_instalacion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_estado_sensor
        CHECK (estado IN ('ACTIVO', 'INACTIVO', 'FALLANDO')),

    CONSTRAINT chk_gpio_sensor
        CHECK (
            gpio_trig BETWEEN 0 AND 48
            AND gpio_echo BETWEEN 0 AND 48
        )
);

-- ============================================================
-- 3. TABLA: BOMBAS
-- Una bomba por bebedero en la configuración inicial.
-- ============================================================

CREATE TABLE bombas (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    bebedero_id BIGINT NOT NULL UNIQUE
        REFERENCES bebederos(id),

    nombre VARCHAR(100) NOT NULL UNIQUE,

    modelo_rele VARCHAR(50) NOT NULL DEFAULT 'HW-316',

    gpio INTEGER NOT NULL,

    canal_rele VARCHAR(10) NOT NULL,

    estado VARCHAR(20) NOT NULL DEFAULT 'APAGADA',

    fecha_instalacion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_estado_bomba
        CHECK (estado IN ('ENCENDIDA', 'APAGADA', 'BLOQUEADA')),

    CONSTRAINT chk_gpio_bomba
        CHECK (gpio BETWEEN 0 AND 48),

    CONSTRAINT chk_canal_rele
        CHECK (canal_rele IN ('K1', 'K2'))
);

-- ============================================================
-- 4. TABLA: CONFIGURACION_SISTEMA
-- Almacena los parámetros generales de main.py.
-- ============================================================

CREATE TABLE configuracion_sistema (
    id SMALLINT PRIMARY KEY DEFAULT 1,

    encender NUMERIC(5,2) NOT NULL DEFAULT 30,
    apagar NUMERIC(5,2) NOT NULL DEFAULT 90,

    ventana_segundos INTEGER NOT NULL DEFAULT 20,

    subida_minima NUMERIC(5,2) NOT NULL DEFAULT 3,

    max_bombas INTEGER NOT NULL DEFAULT 2,

    espera_arranque_ms INTEGER NOT NULL DEFAULT 1500,

    intervalo_medicion_ms INTEGER NOT NULL DEFAULT 300,

    intervalo_envio_api_ms INTEGER NOT NULL DEFAULT 2000,

    fecha_actualizacion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_config_id CHECK (id = 1),

    CONSTRAINT chk_config_umbrales
        CHECK (
            encender BETWEEN 0 AND 100
            AND apagar BETWEEN 0 AND 100
            AND encender < apagar
        ),

    CONSTRAINT chk_config_ventana
        CHECK (ventana_segundos > 0),

    CONSTRAINT chk_config_subida
        CHECK (subida_minima >= 0),

    CONSTRAINT chk_config_bombas
        CHECK (max_bombas BETWEEN 1 AND 2),

    CONSTRAINT chk_config_tiempos
        CHECK (
            espera_arranque_ms >= 0
            AND intervalo_medicion_ms > 0
            AND intervalo_envio_api_ms > 0
        )
);

-- ============================================================
-- 5. TABLA: SESIONES_DISPOSITIVO
-- Registra los periodos de funcionamiento del ESP32.
-- ============================================================

CREATE TABLE sesiones_dispositivo (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    dispositivo VARCHAR(100) NOT NULL DEFAULT 'ESP32-01',

    version_firmware VARCHAR(50),

    estado VARCHAR(20) NOT NULL DEFAULT 'ACTIVA',

    fecha_inicio TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    fecha_fin TIMESTAMPTZ,

    observaciones TEXT,

    CONSTRAINT chk_estado_sesion
        CHECK (estado IN ('ACTIVA', 'FINALIZADA', 'INTERRUMPIDA')),

    CONSTRAINT chk_fechas_sesion
        CHECK (fecha_fin IS NULL OR fecha_fin >= fecha_inicio)
);

-- ============================================================
-- 6. TABLA: MEDICIONES
-- Guarda el historial de lecturas de ambos sensores.
-- ============================================================

CREATE TABLE mediciones (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    sensor_id BIGINT NOT NULL
        REFERENCES sensores(id),

    sesion_id BIGINT
        REFERENCES sesiones_dispositivo(id),

    distancia_cm NUMERIC(7,2),

    nivel_porcentaje NUMERIC(5,2),

    lectura_valida BOOLEAN NOT NULL DEFAULT TRUE,

    bomba_encendida BOOLEAN NOT NULL DEFAULT FALSE,

    bomba_bloqueada BOOLEAN NOT NULL DEFAULT FALSE,

    fecha_medicion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_nivel_porcentaje
        CHECK (
            nivel_porcentaje IS NULL
            OR nivel_porcentaje BETWEEN 0 AND 100
        ),

    CONSTRAINT chk_distancia
        CHECK (distancia_cm IS NULL OR distancia_cm > 0),

    CONSTRAINT chk_lectura
        CHECK (
            lectura_valida = FALSE
            OR (
                distancia_cm IS NOT NULL
                AND nivel_porcentaje IS NOT NULL
            )
        )
);

-- ============================================================
-- 7. TABLA: EVENTOS_BOMBA
-- Cada registro representa un ciclo de funcionamiento.
-- Se crea al encender la bomba y se actualiza al apagarla.
-- ============================================================

CREATE TABLE eventos_bomba (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    bomba_id BIGINT NOT NULL
        REFERENCES bombas(id),

    sesion_id BIGINT
        REFERENCES sesiones_dispositivo(id),

    fecha_inicio TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    fecha_fin TIMESTAMPTZ,

    motivo_inicio VARCHAR(100),

    motivo_fin VARCHAR(100),

    duracion_segundos INTEGER,

    CONSTRAINT chk_fechas_evento
        CHECK (
            fecha_fin IS NULL
            OR fecha_fin >= fecha_inicio
        ),

    CONSTRAINT chk_duracion_evento
        CHECK (
            duracion_segundos IS NULL
            OR duracion_segundos >= 0
        )
);

-- Evita que una misma bomba tenga dos ciclos abiertos.
CREATE UNIQUE INDEX idx_evento_bomba_abierto
ON eventos_bomba(bomba_id)
WHERE fecha_fin IS NULL;

-- ============================================================
-- 8. TABLA: ALERTAS
-- Registra fallos y situaciones anormales.
-- ============================================================

CREATE TABLE alertas (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    bebedero_id BIGINT NOT NULL
        REFERENCES bebederos(id),

    sensor_id BIGINT
        REFERENCES sensores(id),

    bomba_id BIGINT
        REFERENCES bombas(id),

    sesion_id BIGINT
        REFERENCES sesiones_dispositivo(id),

    tipo VARCHAR(50) NOT NULL,

    descripcion TEXT,

    nivel_detectado NUMERIC(5,2),

    estado VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE',

    fecha_alerta TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    fecha_resolucion TIMESTAMPTZ,

    CONSTRAINT chk_estado_alerta
        CHECK (estado IN ('PENDIENTE', 'RESUELTA')),

    CONSTRAINT chk_nivel_alerta
        CHECK (
            nivel_detectado IS NULL
            OR nivel_detectado BETWEEN 0 AND 100
        ),

    CONSTRAINT chk_fecha_resolucion
        CHECK (
            fecha_resolucion IS NULL
            OR fecha_resolucion >= fecha_alerta
        )
);

-- ============================================================
-- 9. ÍNDICES
-- Mejoran el rendimiento de las consultas históricas.
-- ============================================================

CREATE INDEX idx_mediciones_sensor_fecha
ON mediciones(sensor_id, fecha_medicion DESC);

CREATE INDEX idx_mediciones_sesion
ON mediciones(sesion_id);

CREATE INDEX idx_eventos_bomba_fecha
ON eventos_bomba(bomba_id, fecha_inicio DESC);

CREATE INDEX idx_eventos_sesion
ON eventos_bomba(sesion_id);

CREATE INDEX idx_alertas_estado_fecha
ON alertas(estado, fecha_alerta DESC);

CREATE INDEX idx_alertas_bebedero
ON alertas(bebedero_id, fecha_alerta DESC);

-- ============================================================
-- 10. INSERTAR LOS DOS BEBEDEROS
-- ============================================================

INSERT INTO bebederos (
    nombre,
    ubicacion,
    distancia_vacio,
    distancia_lleno,
    nivel_encender,
    nivel_apagar
)
VALUES
(
    'Bebedero 1',
    'Ubicacion 1',
    13.00,
    5.00,
    30,
    90
),
(
    'Bebedero 2',
    'Ubicacion 2',
    13.00,
    5.00,
    30,
    90
);

-- ============================================================
-- 11. INSERTAR LOS DOS SENSORES HC-SR04
-- ============================================================

INSERT INTO sensores (
    bebedero_id,
    modelo,
    gpio_trig,
    gpio_echo,
    estado
)
VALUES
(
    1,
    'HC-SR04',
    19,
    34,
    'ACTIVO'
),
(
    2,
    'HC-SR04',
    18,
    35,
    'ACTIVO'
);

-- ============================================================
-- 12. INSERTAR LAS DOS BOMBAS
-- ============================================================

INSERT INTO bombas (
    bebedero_id,
    nombre,
    modelo_rele,
    gpio,
    canal_rele,
    estado
)
VALUES
(
    1,
    'Bomba 1',
    'HW-316',
    25,
    'K1',
    'APAGADA'
),
(
    2,
    'Bomba 2',
    'HW-316',
    26,
    'K2',
    'APAGADA'
);

-- ============================================================
-- 13. CONFIGURACIÓN INICIAL DEL SISTEMA
-- Basada en los valores de main.py.
-- ============================================================

INSERT INTO configuracion_sistema (
    id,
    encender,
    apagar,
    ventana_segundos,
    subida_minima,
    max_bombas,
    espera_arranque_ms,
    intervalo_medicion_ms,
    intervalo_envio_api_ms
)
VALUES (
    1,
    30,
    90,
    20,
    3,
    2,
    1500,
    300,
    2000
);

-- ============================================================
-- 14. VISTA: ESTADO ACTUAL DE LOS BEBEDEROS
-- Devuelve la última lectura de cada sensor.
-- ============================================================

CREATE OR REPLACE VIEW vista_estado_bebederos AS
SELECT
    b.id AS bebedero_id,
    b.nombre AS bebedero,
    b.ubicacion,

    s.id AS sensor_id,
    s.estado AS estado_sensor,

    m.distancia_cm,
    m.nivel_porcentaje,
    m.lectura_valida,
    m.fecha_medicion,

    bo.id AS bomba_id,
    bo.nombre AS bomba,
    bo.estado AS estado_bomba

FROM bebederos b

LEFT JOIN sensores s
    ON s.bebedero_id = b.id

LEFT JOIN LATERAL (
    SELECT *
    FROM mediciones
    WHERE sensor_id = s.id
    ORDER BY fecha_medicion DESC
    LIMIT 1
) m ON TRUE

LEFT JOIN bombas bo
    ON bo.bebedero_id = b.id

WHERE b.activo = TRUE;

-- ============================================================
-- 15. VISTA: ESTADÍSTICAS DE BOMBAS
-- Cuenta activaciones y calcula tiempo de funcionamiento.
-- ============================================================

CREATE OR REPLACE VIEW vista_estadisticas_bombas AS
SELECT
    b.id AS bomba_id,
    b.nombre AS bomba,
    b.estado,

    COUNT(e.id) AS total_activaciones,

    COALESCE(
        SUM(
            COALESCE(
                e.duracion_segundos,
                EXTRACT(
                    EPOCH FROM (
                        CURRENT_TIMESTAMP - e.fecha_inicio
                    )
                )::INTEGER
            )
        ),
        0
    ) AS segundos_funcionamiento

FROM bombas b

LEFT JOIN eventos_bomba e
    ON e.bomba_id = b.id

GROUP BY b.id, b.nombre, b.estado;

-- ============================================================
-- 16. VISTA: ALERTAS PENDIENTES
-- ============================================================

CREATE OR REPLACE VIEW vista_alertas_pendientes AS
SELECT
    a.id,
    b.nombre AS bebedero,
    a.tipo,
    a.descripcion,
    a.nivel_detectado,
    a.fecha_alerta

FROM alertas a

JOIN bebederos b
    ON b.id = a.bebedero_id

WHERE a.estado = 'PENDIENTE';

-- ============================================================
-- 17. VERIFICACIÓN DE LA BASE DE DATOS
-- ============================================================

SELECT * FROM bebederos;

SELECT * FROM sensores;

SELECT * FROM bombas;

SELECT * FROM configuracion_sistema;

SELECT * FROM vista_estado_bebederos;

SELECT * FROM vista_estadisticas_bombas;

SELECT * FROM vista_alertas_pendientes;

-- ============================================================
-- FIN DEL SCRIPT
-- ============================================================
