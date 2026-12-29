# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es

Puente (bridge) Matter en TypeScript sobre **matter.js 0.17.x** (`@matter/main`) para exponer dispositivos IoT en Apple Home. Es una de varias variantes del monorepo `smarthomebridge` (las carpetas hermanas `../matterlink` y `../versionPython` son proyectos independientes; `versionPython` tiene su propio CLAUDE.md). Comentarios, logs y textos del código están en español.

## Comandos

Gestor de paquetes: **pnpm**. No hay tests ni linter configurados.

```bash
pnpm run build   # tsc -> dist/
pnpm run dev     # compila y ejecuta con .test.env (lo que usa la tarea de VS Code)
pnpm run start   # ejecuta dist/ sin compilar
pnpm run watch   # tsc --watch (solo compila)
```

Opciones de matter.js por línea de comandos (después de `dist/index.js`):
- `--storage-clear` borra el almacenamiento: el puente queda sin vincular y genera nuevo `uniqueId`.
- `--storage-path=<ruta>` usa otro directorio (por defecto `~/.matter`).
- `--port=<n>`, `--passcode=<n>`, etc. sobrescriben las variables.

**Si el usuario tiene el puente corriendo**, otra instancia falla con `StorageLockError`. Para probar sin interferir: `node dist/index.js --storage-path=<scratchpad>/store --port=5599`. No mates su proceso.

Las tareas y la configuración de depuración (F5) están en `../smarthomebridge.code-workspace`, no en `.vscode/`.

### Verificar comportamiento sin un controlador

No hay framework de tests. Para comprobar la lógica de un dispositivo, un script temporal en `dist/` que importe los módulos compilados funciona bien; un comando de Apple Home se simula con `endpoint.act(agent => agent.onOff.off())` (crear un `ServerNode` con `--storage-path` temporal y cerrarlo con `server.close()`). Borra el script después.

## Configuración (variables de entorno)

matter.js lee las variables con su `VariableService`, no `process.env` directamente:
- Solo toma variables con prefijo **`MATTER_`**; `MATTER_PASSCODE` → `environment.vars.number("passcode")`, `MATTER_MDNS_NETWORKINTERFACE` → `mdns.networkInterface` (sin distinguir mayúsculas, `_` = `.`).
- Los números se parsean con `parseFloat`: **los valores hex (`0xfff1`) se leen como 0**, hay que escribirlos en decimal.
- `.test.env` se carga con `node --env-file`. `getConfiguration()` en `src/index.ts` persiste passcode/discriminator/ids en el contexto de almacenamiento `device` para que sobrevivan reinicios.
- Vendor/product ID son los de prueba (0xFFF1/0x8000): Apple Home muestra "accesorio no certificado" y se acepta igual.

## Arquitectura

`src/index.ts` crea el `ServerNode` (tipo Aggregator), le agrega un `AggregatorEndpoint` y cuelga de él cada dispositivo devuelto por `createDevices()` antes de `server.run()`.

Dos capas separadas a propósito:
- **`src/devices/`** — cómo se ve el dispositivo en Matter. Cada tipo hereda de `BridgedDevice`, define su `endpoint` (tipo de dispositivo matter.js `.with(BridgedDeviceBasicInformationServer)`) y `bind()`, que conecta los eventos de Matter con el driver. `catalog.ts` es la lista de dispositivos (hoy estática).
- **`src/drivers/`** — cómo se controla el aparato real (API de marca, MQTT...). Los dispositivos reciben el driver por constructor; `ConsoleOnOffDriver` es el de prueba.

Reglas a respetar al agregar dispositivos:
- **El `id` de `DeviceInfo` es permanente.** matter.js asocia el número de endpoint a ese id en el almacenamiento y Apple Home identifica el accesorio por ese número; cambiarlo crea un dispositivo nuevo en Apple Home.
- `bind()` se llama después de `aggregator.add()`; los eventos del endpoint se registran una vez agregado.
- Los eventos `*$Changed` se disparan con **cualquier** cambio, incluidos los que hace el propio código con `endpoint.set()`. Para reflejar cambios que vienen del aparato real sin reenviarlos al driver (eco), seguir el patrón de `LightDevice.reportOn()` con la bandera `#reporting`.
- Si un handler de evento lanza un error, matter.js revierte el cambio y lo reporta al controlador.

`src/model/` y `src/repository/` existen vacíos (reservados).

## Repositorio

- `dist/` **está versionado en git**: recompila (`pnpm run build`) después de cambiar `src/` para que no quede desincronizado.
- La rama de trabajo es `Desarrollo`; `main` es la principal.

## Red (WSL2)

El usuario corre esto en WSL2 con `networkingMode=mirrored`. Matter usa **UDP 5353** (mDNS, descubrimiento; puerto fijo) y **UDP 5540** (sesión Matter). Si Apple Home no encuentra el puente o tarda, las causas habituales son el firewall de Hyper-V (necesita reglas `New-NetFirewallHyperVRule` con VMCreatorId `{40E0AC32-46A5-438A-A0B2-2B479E8F2E90}` para ambos puertos) y anuncios mDNS por interfaces inalcanzables (por eso `MATTER_MDNS_NETWORKINTERFACE=eth0` en `.test.env`). Apple Home requiere además un hub (Apple TV/HomePod).
