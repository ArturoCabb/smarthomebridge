from __future__ import annotations

import json
import logging
from typing import Dict
from urllib.parse import urlparse

import paho.mqtt.client as mqtt

from .devices import Device

log = logging.getLogger("matterlink")


class Bridge:
    """Conexion MQTT hacia el bridge Matter. Declara dispositivos y entrega los comandos de Apple Home."""

    def __init__(self, url: str = "mqtt://localhost:1883", base_topic: str = "matterlink"):
        parsed = urlparse(url)
        self._host = parsed.hostname or "localhost"
        self._port = parsed.port or 1883
        self.base = base_topic.rstrip("/")
        self._devices: Dict[str, Device] = {}
        self._client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
        if parsed.username:
            self._client.username_pw_set(parsed.username, parsed.password)
        self._client.on_connect = self._on_connect
        self._client.on_message = self._on_message

    def add(self, device: Device) -> Device:
        """Registra el dispositivo. Si ya hay conexion lo declara de inmediato."""
        device._bridge = self
        self._devices[device.id] = device
        if self._client.is_connected():
            self._announce(device)
        return device

    def remove(self, device: Device) -> None:
        """Borra el dispositivo del bridge (y de Apple Home)."""
        self._publish(device.id, "config", "", retain=True)
        self._publish(device.id, "state", "", retain=True)
        self._publish(device.id, "availability", "", retain=True)
        self._devices.pop(device.id, None)
        device._bridge = None

    def start(self) -> None:
        """Conecta y atiende MQTT en un hilo de fondo."""
        self._client.connect(self._host, self._port)
        self._client.loop_start()

    def stop(self) -> None:
        for device in self._devices.values():
            device.set_available(False)
        self._client.loop_stop()
        self._client.disconnect()

    # -- internos ---------------------------------------------------------------------------
    def _publish(self, id: str, kind: str, payload: str, retain: bool = False) -> None:
        self._client.publish(f"{self.base}/{id}/{kind}", payload, retain=retain)

    def _announce(self, device: Device) -> None:
        self._publish(device.id, "config", json.dumps({"type": device.type, "name": device.name, **device.options}), retain=True)
        device.set_available(True)
        if device.state:
            self._publish(device.id, "state", json.dumps(device.state), retain=True)

    def _on_connect(self, client, userdata, flags, reason_code, properties):
        log.info("MQTT conectado (%s)", reason_code)
        client.subscribe(f"{self.base}/+/set")
        for device in self._devices.values():
            self._announce(device)

    def _on_message(self, client, userdata, msg):
        id = msg.topic[len(self.base) + 1 :].split("/")[0]
        device = self._devices.get(id)
        if device is None:
            return
        try:
            payload = json.loads(msg.payload)
        except ValueError:
            log.warning("JSON invalido en %s", msg.topic)
            return
        try:
            device._dispatch(payload)
        except Exception:
            log.exception("Error en handler de %s", id)
