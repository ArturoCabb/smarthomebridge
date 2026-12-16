# matterlink

Bridge Matter (matter.js) que publica en Apple Home los dispositivos que declares por MQTT, mas un cliente Python (`pip`) para declararlos.

```
tu app Python (matterlink) --MQTT--> bridge matter.js --Matter--> Apple Home
   dispositivos reales/simulados   <--MQTT--          <--Matter--
```

## Arrancar (Raspberry Pi / Linux)

```bash
docker compose up -d --build
docker compose logs -f bridge     # imprime el QR de emparejamiento
```

En la app Casa: **Agregar accesorio -> escanear QR** (o codigo manual `34970112332`).
Apple mostrara "accesorio no certificado": es normal con credenciales de prueba. Acepta y continua.

> `network_mode: host` es obligatorio (mDNS). El volumen `matter-data` guarda el emparejamiento: si lo borras hay que volver a emparejar.

## Usar desde Python

```python
from matterlink import Bridge, Light

bridge = Bridge("mqtt://localhost:1883")
foco = bridge.add(Light("foco_sala", "Foco sala"))

@foco.on_command
def cmd(c):            # Apple Home -> tu codigo
    print(c)           # {"on": True} / {"brightness": 40}
    foco.update(**c)   # reporta el estado real de vuelta

foco.update(on=False, brightness=100)   # tu codigo -> Apple Home
bridge.start()
```

Ver `python/examples/demo.py`. Tipos disponibles: `Light`, `Plug`, `TemperatureSensor`, `Washer`.

## Consumo de energia (Matter 1.3)

`Plug` es un enchufe con medicion; es el tipo que la vista de Energia de Apple Home (iOS/tvOS 27) lee.

```python
from matterlink import Plug
enchufe = bridge.add(Plug("lampara", "Lampara escritorio"))
enchufe.update(on=True, power_w=42.5, voltage_v=127.1, current_a=0.33, frequency_hz=60, energy_kwh=12.345)
```

- `power_w`, `voltage_v`, `current_a`, `frequency_hz` son instantaneos; `energy_kwh` es el **total acumulado** (no debe bajar; guardalo en disco si tu app se reinicia). Todo es opcional.
- El bridge convierte a unidades Matter (mW, mV, mA, mHz, mWh). Con DEBUG activo, el log `energy` muestra el valor leido de vuelta del endpoint.
- `Light("id", "nombre", metered=True)` publica las mismas medidas en un foco. **Apple Home no muestra consumo en focos**, solo en enchufes; otros controllers Matter (Home Assistant) si lo leen. Es opt-in y cambiarlo recrea el endpoint del foco.
- Segun lo reportado por terceros (no documentacion de Apple), los dispositivos detras de un bridge cuentan en el total de la casa pero podrian no listarse uno por uno. Hay que confirmarlo en tu Home.
- La precision declarada es generica (`energy.ts`); ajustala si tu medidor real la documenta.

## Nodos ESP32 (Arduino IDE)

`esp32/matterlink_node/` es un sketch de ejemplo: un foco regulable (PWM) y un sensor de temperatura que se declaran solos por MQTT, sin Python.

1. Copia `config.h.example` a `config.h` y pon tu WiFi, la IP de la Raspberry (`MQTT_HOST`) y los IDs.
2. Instala las librerias `PubSubClient` y `ArduinoJson` (v7), placa "ESP32 Dev Module" (core v3.x), y sube el sketch.
3. El bridge crea los dispositivos en cuanto llegan los `config` retained; aparecen en Apple Home sin volver a emparejar el bridge.

Para otro tipo de dispositivo, publica su `config` con el `type` correspondiente y su `state` (ver tabla de abajo). Un Arduino sin WiFi puede hablar por serial con un ESP32 que haga de pasarela MQTT.

Notas:
- **Riego:** el sketch controla una electrovalvula con un modulo rele (`VALVE_PIN`, `VALVE_ACTIVE_LOW`). La valvula arranca siempre cerrada, el temporizador corre en el ESP32 aunque no haya WiFi ni MQTT, y `VALVE_MAX_SECONDS` (1 h por defecto) es un tope: una orden sin duracion tambien se corta. Si se reinicia el ESP32 con la valvula abierta, se cierra. Alimenta la electrovalvula con su fuente propia (no desde el pin del ESP32) y no pruebes con agua hasta comprobar el cierre en seco.
- El sensor de temperatura esta **simulado** (`readTemperatureC()`); sustituyelo por tu sensor real.
- El will (LWT) de MQTT solo admite un topic por cliente: si el ESP32 se cae, solo el foco pasa a "offline"; el sensor se queda "online". Para evitarlo, usa un ESP32 por dispositivo o publica `offline` desde tu logica.
- Sketch **no compilado ni probado en hardware** todavia (no hay toolchain de Arduino en este equipo).

## Riego (valvula)

Tipo `valve` (Matter Water Valve):

| Topic | Contenido |
|---|---|
| `config` | `{"type":"valve","name":"Riego jardin"}` |
| `state` | `{"open": true, "duration_s": 600}` (`duration_s` = segundos restantes; opcional) |
| `set` | `{"open": true, "duration_s": 600}` o `{"open": false}` |

- Al recibir un `set`, el bridge deja la valvula en "transicion" hasta que el dispositivo confirme con su `state`. Si tu ESP32 no responde, Apple Home se quedara en ese estado.
- **El temporizador de cierre debe ejecutarse en el ESP32** (`duration_s`), no en el bridge: asi el riego se cierra aunque se caiga la Raspberry.
- **Sin compilar ni probar.** No hay Node ni Docker activo en el equipo donde se escribio; corre `npm run build` en `bridge/` antes de desplegar. Dos puntos sin verificar contra matter.js 0.17.9: el comportamiento por defecto de `open()`/`close()` (por eso se sobrescriben) y la firma exacta de `override open(...)`.
- Que Apple Home muestre una valvula depende de la version de iOS/tvOS (sin confirmar). Alternativa que ya funciona: declarar el riego como `plug` (on/off) y programar el tiempo en el ESP32.

## Protocolo MQTT (por si no usas Python)

| Topic (`matterlink/{id}/...`) | Retained | Contenido |
|---|---|---|
| `config` | si | `{"type":"light","name":"Foco sala"}` (tipos: `light`, `plug`, `temperature`, `valve`, `washer`; opciones extra como `"power":true`). Payload vacio borra el dispositivo. Cambiar cualquier campo recrea el dispositivo |
| `state` | si | JSON con el estado real (depende del tipo) |
| `availability` | si | `online` / `offline` (-> `reachable` en Matter) |
| `set` | no | el bridge publica aqui lo que ordeno Apple Home |

## Programar tu propio dispositivo (matter.js)

Todo el codigo Matter esta en `bridge/src/`:

- `index.ts`: nodo Matter + Aggregator + manager MQTT.
- `devices/*.ts`: un archivo por tipo. Copia `light.ts` como plantilla, usa otro device type de `@matter/main/devices/*` (hay termostato, cerradura, cortina, ventilador, aspiradora, sensores...) y registralo en `devices/index.ts`.
- `types.ts`: contrato `DeviceFactory` (`applyState`, `setReachable`, `remove`, `sendCommand`).

Desarrollo local sin Docker: `cd bridge && npm install && npm run dev` (Node >= 22.13).

## Publicar el paquete Python en tu servidor pip

```bash
cd python
python -m pip install build twine
python -m build
twine upload --repository-url https://TU-SERVIDOR/ dist/*
# instalar:  pip install --index-url https://TU-SERVIDOR/simple matterlink
```

Es Python puro (`paho-mqtt` como unica dependencia), asi que un solo wheel sirve para x86 y arm64.

## Limitaciones conocidas

- Probado: compila, arranca, crea/borra/restaura dispositivos por MQTT y el ciclo completo Python <-> bridge. **No probado con un Apple Home real** (la prueba se hizo en Docker Desktop, que no expone mDNS a la LAN).
- Que Apple Home muestre bien cada device type (p. ej. lavadora) depende de la version de iOS/tvOS; hay que comprobarlo en tu hardware.
- Si tu app Python se cae sin cerrar, los dispositivos siguen "online": un LWT por dispositivo requeriria un cliente MQTT por dispositivo. Pendiente.
- Mosquitto viene con `allow_anonymous true`: ponle usuario/password antes de exponerlo fuera de tu red (`mqtt://user:pass@host`, no probado).
