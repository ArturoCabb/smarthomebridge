---
name: add-matter-device
description: >-
  Agrega un dispositivo nuevo al puente Matter (MatterServer) a partir de la clase o el
  tipo de dispositivo que se indique, para que aparezca en Apple Home y en el WebSocket.
  Úsala cuando pidan "agrega este dispositivo a Matter" o pasen una clase de dispositivo.
argument-hint: "[archivo de la clase, nombre de la clase o tipo de aparato]"
---

# Agregar un dispositivo al puente Matter

Proyecto: `MatterServer/` (TypeScript, matter.js 0.17, pnpm). Responde y comenta en español.

## Entrada

Lo que se pasa es una de estas cosas:

- **Una clase** (archivo o nombre): sus campos y métodos definen qué exponer.
- **Un tipo** ("estufa Samsung"): pregunta qué API o protocolo usa y qué datos y órdenes
  tiene. No inventes endpoints, campos ni códigos de error.

El código real manda sobre `MatterServer/CLAUDE.md`, que describe una estructura anterior.

## Capas (no las mezcles)

Referencia completa: la lavadora LG en `src/device-source/LG/`.

| Capa | Archivo en `src/device-source/<Marca>/` | Responsabilidad |
|---|---|---|
| Comunicación | `<Marca>Comunication.ts` | Hablar con la API o protocolo |
| Modelo | `devices/<Tipo>.ts` | Datos puros; implementa `IDeviceSkeleton`; arma órdenes |
| Controlador | `controller/<Marca><Tipo>Controller.ts` | `IDeviceController`: consultar, ejecutar, avisar cambios |
| Vista Matter | `matterdevice/<Tipo><Marca>Matter.ts` | Extiende `MatterBridgedDevice` |

La vista Matter no hace consultas ni conoce el WebSocket. El modelo no llama a la red.
Si la marca ya existe, reutiliza su comunicación.

## Qué tipo de Matter usar

Los import salen de `@matter/main/devices/<archivo>`.

| El aparato... | Tipo | Archivo |
|---|---|---|
| se enciende y apaga | `OnOffPlugInUnitDevice` | `on-off-plug-in-unit` |
| es un foco | `OnOffLightDevice` / `DimmableLightDevice` | `on-off-light` / `dimmable-light` |
| tiene un botón momentáneo | `OnOffPlugInUnitDevice` que vuelve a apagado | `on-off-plug-in-unit` |
| reporta temperatura | `TemperatureSensorDevice` | `temperature-sensor` |
| reporta humedad | `HumiditySensorDevice` | `humidity-sensor` |
| reporta abierto/cerrado | `ContactSensorDevice` | `contact-sensor` |
| reporta actividad o una etapa | `OccupancySensorDevice` | `occupancy-sensor` |
| regula temperatura | `ThermostatDevice` | `thermostat` |
| es un ventilador | `FanDevice` | `fan` |
| es una persiana | `WindowCoveringDevice` | `window-covering` |

Que Matter defina un tipo no garantiza que Apple Home lo muestre (la lavadora se armó con
varios tipos simples por eso). Si usas otro tipo, avisa que hay que comprobarlo en el iPhone.
Un aparato con varias funciones es un `BridgedNodeEndpoint` con endpoints hijos.

## Reglas que ya costaron errores

- `id` del modelo: `marca + device_id`. **No cambies `device_id`**: se usa para llamar a la API.
- Id de Matter: máximo 32 caracteres, estable para siempre. Usa un MD5 del `id`. Cambiar el id
  de un aparato ya vinculado lo convierte en uno nuevo en Apple Home.
- `id` es un campo, no un `get`: un `get` de clase no sale en el JSON.
- Los eventos `*$Changed` también se disparan con tus propios `set()`. Compara con el modelo
  antes de enviar la orden, o habrá eco.
- Los endpoints hijos se agregan en `addTo`, nunca en `update()`.
- "Aparato desconectado" es un estado válido (`online = false`), no un error que tumbe el puente.
- Tokens y claves van en variables de entorno (`.test.env`), nunca en el código ni en los logs.

## Plantilla (enchufe de la marca ficticia Acme)

`Acme/devices/Outlet.ts`

```ts
import type { IDeviceSkeleton } from "../../IDeviceSkeleton.js";

export class Outlet implements IDeviceSkeleton {
    readonly id: string;
    readonly brand = "Acme";
    readonly device_type = "Outlet";
    online = true;
    isOn = false;

    constructor(public device_name: string, public model: string, public device_id: string) {
        this.id = `${this.brand}${device_id}`;
    }

    update(raw: unknown): void {
        const state = raw as { online?: boolean; isOn?: boolean };
        this.online = state.online ?? true;
        this.isOn = this.online && (state.isOn ?? this.isOn);
    }

    operationCommand(action: "ON" | "OFF"): object {
        if (!this.online) throw new Error("El enchufe está desconectado");
        return { power: action };
    }
}
```

`Acme/controller/AcmeOutletController.ts`

```ts
import type { IComunication } from "../../IComunication.js";
import type { IDeviceController, Input } from "../../IDeviceController.js";
import type { Outlet } from "../devices/Outlet.js";

export class AcmeOutletController implements IDeviceController {
    private listeners: (() => unknown)[] = [];

    constructor(readonly outlet: Outlet, private readonly com: IComunication) {}

    get deviceId() { return this.outlet.device_id; }

    async refresh(): Promise<void> {
        this.outlet.update(await this.com.getDeviceState(this.deviceId));
        await this.notify();
    }

    async execute({ action }: Input): Promise<void> {
        if (action !== "ON" && action !== "OFF") throw new Error("Acción no válida");
        await this.com.sendCommand(this.deviceId, this.outlet.operationCommand(action));
        await this.refresh();
    }

    snapshot(): object { return { ...this.outlet }; }

    onChange(listener: () => unknown): void { this.listeners.push(listener); }

    private async notify() {
        for (const listener of this.listeners) await listener();
    }
}
```

`Acme/matterdevice/OutletAcmeMatter.ts`

```ts
import { createHash } from "node:crypto";
import { Endpoint } from "@matter/main";
import { BridgedDeviceBasicInformationServer } from "@matter/main/behaviors/bridged-device-basic-information";
import { OnOffPlugInUnitDevice } from "@matter/main/devices/on-off-plug-in-unit";

import { MatterBridgedDevice } from "../../MatterBridgedDevice.js";
import type { IDeviceController } from "../../IDeviceController.js";
import type { Outlet } from "../devices/Outlet.js";

const OutletNode = OnOffPlugInUnitDevice.with(BridgedDeviceBasicInformationServer);

export class OutletAcmeMatter extends MatterBridgedDevice {
    readonly endpoint: Endpoint<typeof OutletNode>;

    constructor(private readonly outlet: Outlet, private readonly controller: IDeviceController) {
        const id = createHash("md5").update(outlet.id).digest("hex"); // 32 caracteres
        super({ id, name: outlet.device_name.slice(0, 32), serial_number: outlet.model.slice(0, 32) });
        this.endpoint = new Endpoint(OutletNode, {
            id,
            bridgedDeviceBasicInformation: this.bridgedBasicInformation(),
        });
    }

    protected bind() {
        this.endpoint.events.onOff.onOff$Changed.on(on => {
            if (on === this.outlet.isOn) return; // lo puso update(): no es una orden
            void this.controller.execute({ action: on ? "ON" : "OFF" }).catch(async error => {
                console.error(`No se pudo cambiar ${this.info.name}:`, error);
                await this.update(); // volver al estado real
            });
        });
    }

    override async update() {
        await this.endpoint.set({
            bridgedDeviceBasicInformation: { reachable: this.outlet.online },
            onOff: { onOff: this.outlet.isOn },
        });
    }
}
```

## Conectar en `src/index.ts`

1. Descubrir o declarar el aparato y agregar el modelo a `devicesList`. Un fallo al consultar
   el estado inicial no debe tumbar el puente (mira el `try` de la lavadora).
2. Dentro del `for` de `devicesList`, junto al bloque de `Washer`:

```ts
if (dev instanceof Outlet) {
    const controller = new AcmeOutletController(dev, acme);
    const matter = new OutletAcmeMatter(dev, controller);
    await matter.addTo(aggregator);
    socket.register({ device: dev, execute: command => controller.execute(command as Input) });
    controller.onChange(async () => {
        await matter.update();
        socket.broadcast(dev);
    });
    controllers.push(controller);
}
```

Si la orden necesita datos que `Input` no tiene, amplía `Input` en `IDeviceController.ts`.

## Verificar

1. `pnpm run build` sin errores.
2. Para arrancarlo sin estorbar al puente del usuario, usa otro almacenamiento:
   `node --env-file=.test.env dist/index.js --storage-path=<carpeta temporal> --port=5599`.
   El WebSocket usa el 8000 fijo: si está ocupado, no detengas el proceso del usuario.
3. No envíes órdenes a aparatos reales sin permiso.
4. Indica qué no se pudo probar.

Al terminar, para verlo con botones en PowerToys usa la skill `add-cmdpal-device` y pásale
`brand`, `device_type`, los campos y las órdenes. Sin eso ya aparece con la pantalla genérica.
