from __future__ import annotations

import json
from typing import TYPE_CHECKING, Any, Callable, Dict, List

if TYPE_CHECKING:
    from .bridge import Bridge

CommandHandler = Callable[[Dict[str, Any]], None]


class Device:
    """Dispositivo que se publica en Matter. Usa una subclase (Light, Washer...) o `Device` con un `type` propio."""

    type: str = ""

    def __init__(self, id: str, name: str | None = None, type: str | None = None, **options: Any):
        if type:
            self.type = type
        if not self.type:
            raise ValueError("Device necesita un type")
        self.id = id
        self.name = name or id
        self.options: Dict[str, Any] = options  # opciones extra que viajan en el topic `config`
        self.state: Dict[str, Any] = {}
        self._handlers: List[CommandHandler] = []
        self._bridge: Bridge | None = None

    # -- Matter -> tu codigo ----------------------------------------------------------------
    def on_command(self, handler: CommandHandler) -> CommandHandler:
        """Registra un handler (sirve como decorador). Recibe lo que ordeno Apple Home, p.ej. {"on": True}."""
        self._handlers.append(handler)
        return handler

    def _dispatch(self, payload: Dict[str, Any]) -> None:
        for handler in self._handlers:
            handler(payload)

    # -- tu codigo -> Matter ----------------------------------------------------------------
    def update(self, **state: Any) -> None:
        """Publica el estado real del dispositivo (se mezcla con el anterior)."""
        self.state.update(state)
        if self._bridge:
            self._bridge._publish(self.id, "state", json.dumps(self.state), retain=True)

    def set_available(self, available: bool) -> None:
        if self._bridge:
            self._bridge._publish(self.id, "availability", "online" if available else "offline", retain=True)


def _present(**values: Any) -> Dict[str, Any]:
    return {k: v for k, v in values.items() if v is not None}


class Light(Device):
    """Foco regulable. state: on (bool), brightness (0-100).

    Con `metered=True` el foco tambien publica consumo (power_w, energy_kwh...). Ojo: Apple Home no muestra
    consumo en focos, solo en enchufes (ver `Plug`); otros controllers Matter si lo leen.
    """

    type = "light"

    def __init__(self, id: str, name: str | None = None, *, metered: bool = False):
        super().__init__(id, name, self.type, **({"power": True} if metered else {}))

    def update(  # type: ignore[override]
        self,
        *,
        on: bool | None = None,
        brightness: int | None = None,
        power_w: float | None = None,
        voltage_v: float | None = None,
        current_a: float | None = None,
        frequency_hz: float | None = None,
        energy_kwh: float | None = None,
    ) -> None:
        super().update(
            **_present(
                on=on,
                brightness=brightness,
                power_w=power_w,
                voltage_v=voltage_v,
                current_a=current_a,
                frequency_hz=frequency_hz,
                energy_kwh=energy_kwh,
            )
        )


class Plug(Device):
    """Enchufe con medicion de consumo: es lo que lee la vista de Energia de Apple Home (iOS/tvOS 27).

    state: on (bool), power_w (W), voltage_v (V), current_a (A), frequency_hz (Hz),
           energy_kwh (kWh, total acumulado que nunca debe bajar). Todo opcional.
    """

    type = "plug"

    def update(  # type: ignore[override]
        self,
        *,
        on: bool | None = None,
        power_w: float | None = None,
        voltage_v: float | None = None,
        current_a: float | None = None,
        frequency_hz: float | None = None,
        energy_kwh: float | None = None,
    ) -> None:
        super().update(
            **_present(
                on=on,
                power_w=power_w,
                voltage_v=voltage_v,
                current_a=current_a,
                frequency_hz=frequency_hz,
                energy_kwh=energy_kwh,
            )
        )


class TemperatureSensor(Device):
    """Sensor de temperatura. state: temperature (grados C)."""

    type = "temperature"

    def update(self, *, temperature: float) -> None:  # type: ignore[override]
        super().update(temperature=temperature)


class Washer(Device):
    """Lavadora. state: "stopped" | "running" | "paused". Comandos: {"command": "start"|"stop"|"pause"|"resume"}."""

    type = "washer"

    def update(self, *, state: str) -> None:  # type: ignore[override]
        super().update(state=state)
