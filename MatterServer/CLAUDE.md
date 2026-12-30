# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es

Puente (bridge) Matter en TypeScript sobre **matter.js 0.17.x** (`@matter/main`) para exponer dispositivos IoT en Apple Home. Además publica los aparatos por WebSocket para la extensión de PowerToys (`../HomeBridgeMatterPaletaDeComandos`). Hoy hay un aparato: la lavadora LG (API ThinQ Connect, por HTTP). Comentarios, logs y textos del código están en español.

## Comandos

Gestor de paquetes: **pnpm**. No hay tests ni linter configurados.

```bash
pnpm run build   # tsc -> dist/
pnpm run dev     # compila y ejecuta con .test.env
pnpm run start   # ejecuta dist/ sin compilar (con .test.env)
pnpm run watch   # tsc --watch (solo compila)
```

Opciones de matter.js por línea de comandos (después de `dist/index.js`):
- `--storage-clear` borra el almacenamiento: el puente queda sin vincular. **No lo uses sin permiso.**
- `--storage-path=<ruta>` usa otro directorio (por defecto `~/.matter`).
- `--port=<n>`, `--passcode=<n>`, etc. sobrescriben las variables.

**Si el usuario tiene el puente corriendo**, otra instancia falla con `StorageLockError`. Para probar sin interferir: `node --env-file=.test.env dist/index.js --storage-path=<carpeta temporal> --port=5599`. El WebSocket usa el puerto **8000** fijo. No detengas su proceso.

Las tareas y la configuración de depuración (F5) están en `../smarthomebridge.code-workspace`, no en `.vscode/`.

No envíes órdenes a aparatos reales sin permiso del usuario.

## Configuración (variables de entorno)

matter.js lee sus variables con `VariableService`, no con `process.env`:
- Solo toma variables con prefijo **`MATTER_`**; `MATTER_PASSCODE` → `environment.vars.number("passcode")`, `MATTER_MDNS_NETWORKINTERFACE` → `mdns.networkInterface` (`_` = `.`).
- Los números se leen con `parseFloat`: **los valores hex (`0xfff1`) se leen como 0**; escríbelos en decimal.
- `getConfiguration()` en `src/index.ts` guarda passcode, discriminator e ids en el almacenamiento para que sobrevivan reinicios.
- Vendor/product ID son los de prueba (0xFFF1/0x8000): Apple Home muestra "accesorio no certificado".

El código propio usa `process.env`: `LG_TOKEN`, `LG_URL`, `LG_USER`. Nunca imprimas ni subas tokens.

## Arquitectura

`src/index.ts` crea el `ServerNode` y el `AggregatorEndpoint`, descubre los aparatos en LG, y por cada uno conecta controlador, vista Matter y WebSocket. Después consulta cada aparato cada 10 s.

| Capa | Archivo | Responsabilidad |
|---|---|---|
| Comunicación | `device-source/LG/LGComunication.ts` (`IComunication`) | Peticiones HTTP a LG |
| Modelo | `device-source/LG/devices/Washer.ts` (`IDeviceSkeleton`) | Datos puros y armado de órdenes |
| Controlador | `device-source/LG/controller/LGWasherController.ts` (`IDeviceController`) | Consultar, ejecutar, avisar cambios |
| Vista Matter | `device-source/LG/matterdevice/WasherLGMatter.ts` (extiende `MatterBridgedDevice`) | Endpoints de Apple Home |
| WebSocket | `socket/DeviceSocket.ts` | `ws://127.0.0.1:8000`, sin token todavía |

El controlador es el único camino para las órdenes: lo usan la vista Matter y el WebSocket. No mezcles capas.

### Contrato del WebSocket

- Puente → cliente: `{"type":"state","device":<modelo completo>}` y `{"type":"error","message":"..."}`.
- Cliente → puente: `{"deviceId":"<id>","command":{"action":"START|STOP|POWER_OFF","delayHour":3}}`.
- La entrada se llama `delayHour`; el campo del modelo es `hourToStart`.

La extensión lee los nombres de campo del modelo: si renombras uno, actualiza `Devices/` en la extensión.

### Identificadores

- `device_id`: el de LG. Se usa para llamar a la API; no lo cambies.
- `id`: marca + `device_id`. Es la clave del WebSocket. Debe ser un campo, no un `get` (no saldría en el JSON).
- Id de Matter: máximo 32 caracteres. matter.js asocia el endpoint a ese id y Apple Home identifica el accesorio por él: **cambiarlo crea un aparato nuevo** y se pierden nombre, habitación y automatizaciones.

### Comportamientos a respetar

- Los eventos `*$Changed` se disparan también con los `set()` del propio código: evita el eco.
- Los endpoints hijos se agregan en `addTo`, nunca en `update()`.
- El error `1222` de LG significa "aparato desconectado": es un estado válido.
- `bind()` se llama después de `aggregator.add()`.

Para agregar un aparato usa la skill `add-matter-device` (`../.claude/skills/`).

## Repositorio y despliegue

- La rama de trabajo es `Desarrollo`; `main` es la principal.
- `dist/` tiene archivos versionados aunque `.gitignore` lo excluye: los archivos nuevos no se agregan solos.
- Un push a `main` o un tag `v*` publica la imagen `ghcr.io/arturocabb/smarthomebridge` (`.github/workflows/docker-image.yml`).
- `docker-compose.yml` usa `network_mode: host` (mDNS lo necesita) y el volumen `matter-data` guarda la vinculación.

## Red (WSL2)

El usuario desarrolla en WSL2 con `networkingMode=mirrored`. Matter usa **UDP 5353** (mDNS) y **UDP 5540** (sesión). Si Apple Home no encuentra el puente, revisa el firewall de Hyper-V (reglas `New-NetFirewallHyperVRule` con VMCreatorId `{40E0AC32-46A5-438A-A0B2-2B479E8F2E90}` para ambos puertos) y los anuncios mDNS por interfaces inalcanzables (se limita con `MATTER_MDNS_NETWORKINTERFACE=eth0`). Apple Home requiere un hub (Apple TV o HomePod).
