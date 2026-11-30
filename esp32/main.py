# 2 sensores HC-SR04 + 2 bombas (relé HW-316) · MicroPython para ESP32
#
# Conexiones (las mismas de la guía "2 bombas a la vez"):
#   Bebedero 1: sensor TRIG -> GPIO 19, ECHO -> GPIO 34 · bomba en K1 (IN1 -> GPIO 25)
#   Bebedero 2: sensor TRIG -> GPIO 18, ECHO -> GPIO 35 · bomba en K2 (IN2 -> GPIO 26)
#   VCC de los sensores -> riel 3.3 V · VCC del relé y COM de K1/K2 -> riel 5 V · todos los GND -> riel GND
#
# Qué hace:
#   - Cada bebedero se controla por su cuenta: si baja de ENCENDER % prende SU bomba
#     y al llegar a APAGAR % la apaga. Las 2 bombas pueden estar prendidas a la vez.
#   - Si los 2 bebederos piden agua al mismo tiempo, arranca primero el más bajo y la otra
#     bomba arranca ESPERA_ARRANQUE_MS después. Así el cargador no recibe el golpe de corriente
#     de los 2 motores arrancando en el mismo instante. Después siguen las 2 juntas.
#   - Si una bomba lleva VENTANA_S segundos prendida y su nivel no sube, se apaga y se bloquea
#     (tanque vacío o manguera suelta). La otra sigue normal. Para desbloquear, presionen EN.
#   - Si el relé "tiembla" o las bombas se traban cuando van juntas, pongan MAX_BOMBAS = 1:
#     vuelve a funcionar como antes (una bomba a la vez).

from machine import Pin, time_pulse_us
import time
import network
import ujson
import urequests

# ---------- Envío a la API (configurar antes de ejecutar en Thonny) ----------
WIFI_SSID = "TU_WIFI"
WIFI_PASSWORD = "TU_CLAVE_WIFI"
# Usa la IPv4 local de la computadora donde corre Uvicorn, por ejemplo:
# API_URL = "http://192.168.1.20:8000/mediciones/"
API_URL = "http://192.168.1.20:8000/mediciones/"
INTERVALO_ENVIO_MS = 2000


def conectar_wifi():
    wlan = network.WLAN(network.STA_IF)
    wlan.active(True)
    if not wlan.isconnected():
        wlan.connect(WIFI_SSID, WIFI_PASSWORD)
        inicio = time.ticks_ms()
        while not wlan.isconnected() and time.ticks_diff(time.ticks_ms(), inicio) < 20000:
            time.sleep_ms(250)
    if not wlan.isconnected():
        raise RuntimeError("No se pudo conectar al Wi-Fi")
    print("Wi-Fi conectado:", wlan.ifconfig()[0])


def enviar_medicion(sensor_id, bebedero):
    payload = {
        "sensor_id": sensor_id,
        "distancia_cm": bebedero.cm,
        "nivel_porcentaje": bebedero.nivel,
        "lectura_valida": bebedero.nivel is not None and bebedero.cm is not None,
        "bomba_encendida": bebedero.on,
        "bomba_bloqueada": bebedero.bloqueada,
    }
    respuesta = None
    try:
        respuesta = urequests.post(
            API_URL,
            data=ujson.dumps(payload),
            headers={"Content-Type": "application/json"},
        )
        if respuesta.status_code not in (200, 201):
            print("API respondió HTTP", respuesta.status_code, "sensor", sensor_id)
        else:
            print("Medición guardada; sensor", sensor_id)
    except Exception as error:
        print("No se pudo enviar sensor", sensor_id, ":", error)
    finally:
        if respuesta is not None:
            respuesta.close()

# ---------- Ajustes ----------
ENCENDER = 30              # % : debajo de esto se llena
APAGAR = 90                # % : al llegar aquí se apaga sola
VENTANA_S = 20             # segundos para comprobar que el nivel sube
SUBIDA_MIN = 3             # % que debe subir en esa ventana
MAX_BOMBAS = 2             # cuántas bombas pueden ir prendidas a la vez (1 o 2)
ESPERA_ARRANQUE_MS = 1500  # pausa entre el arranque de una bomba y la siguiente


class Bebedero:
    def __init__(self, nombre, trig, echo, rele, cm_vacio, cm_lleno):
        self.nombre = nombre
        self.trig = Pin(trig, Pin.OUT, value=0)
        self.echo = Pin(echo, Pin.IN)
        self.rele = Pin(rele, Pin.OUT, value=1)   # 1 = bomba apagada (el relé se activa con 0)
        self.cm_vacio = cm_vacio                   # distancia del sensor al fondo (bebedero vacío)
        self.cm_lleno = cm_lleno                   # distancia del sensor al agua (bebedero lleno)
        self.cm = None
        self.nivel = None
        self.on = False
        self.bloqueada = False
        self.t_ventana = 0
        self.nivel_ventana = 0

    def medir_cm(self):
        lecturas = []
        for _ in range(5):
            self.trig.value(0)
            time.sleep_us(3)
            self.trig.value(1)
            time.sleep_us(10)
            self.trig.value(0)
            us = time_pulse_us(self.echo, 1, 30000)
            if us > 0:
                cm = us * 0.0343 / 2
                if 1.5 < cm < 400:
                    lecturas.append(cm)
            time.sleep_ms(30)   # deja que se apague el eco antes del siguiente disparo
        if len(lecturas) < 3:
            return None
        lecturas.sort()
        return lecturas[len(lecturas) // 2]

    def leer(self):
        self.cm = self.medir_cm()
        if self.cm is None:
            self.nivel = None
            return
        pct = (self.cm_vacio - self.cm) / (self.cm_vacio - self.cm_lleno) * 100
        self.nivel = max(0, min(100, pct))

    def bomba(self, on, motivo=""):
        self.on = on
        self.rele.value(0 if on else 1)
        if on:
            self.t_ventana = time.ticks_ms()
            self.nivel_ventana = self.nivel
        print(">>", self.nombre, "bomba", "ENCENDIDA" if on else "APAGADA", motivo)


# cm_vacio y cm_lleno: mídanlos con la consola (vacío y lleno) y cámbienlos aquí, cada uno el suyo
bebederos = [
    Bebedero("Bebedero 1", trig=19, echo=34, rele=25, cm_vacio=13.0, cm_lleno=5.0),
    Bebedero("Bebedero 2", trig=18, echo=35, rele=26, cm_vacio=13.0, cm_lleno=5.0),
]

ultimo_arranque = None   # momento en que arrancó la última bomba (para escalonar)


def revisar(b):
    """Apaga la bomba de b si ya se llenó, si el sensor falla o si el nivel no sube."""
    if b.nivel is None:
        b.bomba(False, "(el sensor no responde)")
    elif b.nivel >= APAGAR:
        b.bomba(False, "(lleno)")
    elif time.ticks_diff(time.ticks_ms(), b.t_ventana) >= VENTANA_S * 1000:
        if b.nivel - b.nivel_ventana < SUBIDA_MIN:
            b.bomba(False, "(el nivel no sube)")
            b.bloqueada = True
            print("!! CUIDADO:", b.nombre, "no sube. Tanque vacío o manguera suelta. Bomba bloqueada.")
        else:
            b.t_ventana = time.ticks_ms()
            b.nivel_ventana = b.nivel


def controlar():
    global ultimo_arranque

    # 1) cada bomba prendida se revisa por su cuenta
    for b in bebederos:
        if b.on:
            revisar(b)

    # 2) prender las que hagan falta, sin pasar de MAX_BOMBAS y una por cada ESPERA_ARRANQUE_MS
    prendidas = sum(1 for b in bebederos if b.on)
    if prendidas >= MAX_BOMBAS:
        return
    if ultimo_arranque is not None and time.ticks_diff(time.ticks_ms(), ultimo_arranque) < ESPERA_ARRANQUE_MS:
        return
    pendientes = [b for b in bebederos
                  if not b.on and not b.bloqueada and b.nivel is not None and b.nivel <= ENCENDER]
    if pendientes:
        mas_bajo = min(pendientes, key=lambda x: x.nivel)
        mas_bajo.bomba(True, "(nivel bajo: %d%%)" % mas_bajo.nivel)
        ultimo_arranque = time.ticks_ms()


def mostrar():
    partes = []
    for b in bebederos:
        if b.nivel is None:
            txt = "sin lectura"
        else:
            txt = "%.1f cm = %d%%" % (b.cm, b.nivel)
        if b.on:
            txt += " [llenando]"
        if b.bloqueada:
            txt += " [BLOQUEADA]"
        partes.append(b.nombre + ": " + txt)
    prendidas = sum(1 for b in bebederos if b.on)
    print("  |  ".join(partes) + "  |  bombas prendidas: %d" % prendidas)


try:
    conectar_wifi()
    ultimo = time.ticks_ms()
    while True:
        for b in bebederos:
            b.leer()          # los sensores disparan uno después del otro, nunca juntos
        controlar()
        if time.ticks_diff(time.ticks_ms(), ultimo) >= INTERVALO_ENVIO_MS:
            mostrar()
            enviar_medicion(1, bebederos[0])
            enviar_medicion(2, bebederos[1])
            ultimo = time.ticks_ms()
        time.sleep_ms(300)
finally:
    for b in bebederos:
        b.rele.value(1)   # al detener el programa, todas las bombas quedan apagadas
    print("Programa detenido. Bombas apagadas.")
