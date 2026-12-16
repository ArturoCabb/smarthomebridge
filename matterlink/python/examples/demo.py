"""Ejemplo: foco, lavadora y un enchufe con consumo "inventados" que Apple Home puede controlar."""
import logging
import os
import random
import time

from matterlink import Bridge, Light, Plug, Washer

logging.basicConfig(level=logging.INFO)

bridge = Bridge(os.environ.get("MQTT_URL", "mqtt://localhost:1883"))

foco = bridge.add(Light("foco_sala", "Foco sala"))
lavadora = bridge.add(Washer("lavadora", "Lavadora"))
# Este es el tipo que la vista de Energia de Apple Home (iOS/tvOS 27) lee.
# Conectale tu medidor real; aqui simulamos una lampara de ~40 W.
enchufe = bridge.add(Plug("lampara_escritorio", "Lampara escritorio"))


@foco.on_command
def foco_cmd(cmd):
    print("Apple Home pidio al foco:", cmd, flush=True)
    foco.update(**cmd)  # aqui hablarias con tu foco real; ya "obedecio", reportamos el nuevo estado


@lavadora.on_command
def lavadora_cmd(cmd):
    print("Apple Home pidio a la lavadora:", cmd, flush=True)
    estados = {"start": "running", "resume": "running", "pause": "paused", "stop": "stopped"}
    lavadora.update(state=estados[cmd["command"]])


encendido = False
energia_kwh = 0.0  # total acumulado: nunca debe bajar (guardalo en disco si tu app se reinicia)


@enchufe.on_command
def enchufe_cmd(cmd):
    global encendido
    print("Apple Home pidio al enchufe:", cmd, flush=True)
    encendido = cmd.get("on", encendido)
    enchufe.update(on=encendido, power_w=40.0 if encendido else 0.0)


foco.update(on=False, brightness=100)
lavadora.update(state="stopped")
enchufe.update(on=False, power_w=0.0, voltage_v=127.0, frequency_hz=60.0, current_a=0.0, energy_kwh=energia_kwh)
bridge.start()

INTERVALO_S = 10
try:
    while True:
        time.sleep(INTERVALO_S)
        potencia = random.uniform(38.0, 42.0) if encendido else 0.0
        energia_kwh += potencia * INTERVALO_S / 3_600_000  # W * s -> kWh
        enchufe.update(
            power_w=round(potencia, 1),
            voltage_v=round(random.uniform(126.0, 128.0), 1),
            current_a=round(potencia / 127.0, 3),
            energy_kwh=round(energia_kwh, 6),
        )
except KeyboardInterrupt:
    bridge.stop()
