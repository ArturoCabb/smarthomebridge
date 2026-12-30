---
name: add-cmdpal-device
description: >-
  Agrega un aparato nuevo (marca + tipo) a la extensión de PowerToys Command Palette
  del puente SmartHome. Úsala cuando pidan mostrar o controlar un dispositivo nuevo en
  la extensión, por ejemplo "agrega la estufa Samsung a la paleta de comandos".
---

# Agregar un aparato a la extensión

Proyecto: `HomeBridgeMatterPaletaDeComandos/HomeBridgeMatterPaletaDeComandos/`.
Responde y comenta el código en español.

## Antes de escribir código

1. Lee `Devices/IDeviceKind.cs` y `Devices/LgWasher.cs` (la referencia).
2. Averigua en el puente (`MatterServer/src`) los datos reales del aparato: la clase del
   modelo (sus campos salen tal cual en el JSON) y su controlador (qué comandos acepta).
3. Si el aparato todavía no existe en el puente, dilo y usa primero la skill
   `add-matter-device`. No inventes nombres de campos ni de comandos.

## Contrato con el puente

- WebSocket `ws://127.0.0.1:8000`.
- Puente → extensión: `{"type":"state","device":{...}}` y `{"type":"error","message":"..."}`.
- Extensión → puente: `{"deviceId":"<id>","command":{...}}`.
- Todo aparato trae `id`, `device_id`, `device_name`, `brand`, `device_type`, `model`.

## Pasos

### 1. Crear `Devices/<Marca><Tipo>.cs`

Plantilla (un enchufe de la marca ficticia Acme, con los campos `online` e `isOn`):

```csharp
using System;
using System.Collections.Generic;
using System.Text.Json.Nodes;
using HomeBridgeMatterPaletaDeComandos.Pages;
using Microsoft.CommandPalette.Extensions.Toolkit;

namespace HomeBridgeMatterPaletaDeComandos.Devices
{
    /// <summary>Enchufe Acme.</summary>
    internal sealed class AcmeOutlet : IDeviceKind
    {
        public bool Matches(Device d) =>
            d.Brand.Equals("Acme", StringComparison.OrdinalIgnoreCase) &&
            d.Type.Equals("Outlet", StringComparison.OrdinalIgnoreCase);

        public string State(Device d) => !d.Online ? "Desconectado" : d.Flag("isOn") ? "Encendido" : "Apagado";
        public string Color(Device d) => d.Online && d.Flag("isOn") ? Icons.Green : Icons.Gray;
        public IconInfo Icon(Device d) => Icons.Power;
        public IconInfo? Hero(Device d) => null;

        public IEnumerable<Field> Fields(Device d) =>
        [
            new("Corriente", d.Flag("isOn") ? "Encendido" : "Apagado", Icons.Power),
        ];

        public IEnumerable<DeviceAction> Actions(SmartHomeClient client, Device d)
        {
            var blocked = !d.Online ? "Desconectado" : "";

            SendCommand Order(string name, string action) =>
                new(name, () => client.SendAsync(d.Id, new JsonObject { ["action"] = action }));

            yield return DeviceAction.Make("Encender", blocked, Icons.Play, Order("Encender", "ON"));
            yield return DeviceAction.Make("Apagar", blocked, Icons.Power, Order("Apagar", "OFF"));
        }

        public string? Alert(Device previous, Device current) => null;
    }
}
```

### 2. Registrar en `Devices/IDeviceKind.cs`

```csharp
private static readonly IDeviceKind[] All = [new LgWasher(), new AcmeOutlet()];
```

No toques `SmartHomeClient`, `SmartHomePage`, `DevicePage` ni `GenericDevice`: ya sirven
para cualquier aparato. Si parece que hace falta, explica por qué antes de cambiarlos.

## Reglas

- Lee los datos solo con `d.Text`, `d.Number`, `d.Flag` y `d.Online`: no fallan si falta un campo.
- Un botón no disponible se pasa a `DeviceAction.Make` con el motivo; no lo ocultes.
- Pide confirmación (`ConfirmCommand`) en órdenes que encienden calor, agua o movimiento.
- Para escribir un número, sigue `Pages/DelayPage.cs`.
- Avisos: `Alert` devuelve texto solo cuando el estado **cambia**; el puente repite el estado.
- Iconos: los de Windows en `Icons.cs` (Segoe Fluent). El SVG no admite `<text>`.
- No escribas tokens ni secretos en el código.

## Verificar

```powershell
dotnet build HomeBridgeMatterPaletaDeComandos/HomeBridgeMatterPaletaDeComandos.sln -p:Platform=x64 -c Debug
```

Debe quedar con 0 errores. Ver el resultado requiere que el usuario haga **Build > Deploy**
y **Reload** en Command Palette; no afirmes que se ve bien sin una captura. No envíes órdenes
a un aparato real sin permiso.
