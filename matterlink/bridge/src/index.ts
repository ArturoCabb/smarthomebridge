/**
 * matterlink bridge: publica en Matter (Apple Home) los dispositivos que se declaran por MQTT.
 *
 * Topics (BASE_TOPIC por defecto "matterlink"):
 *   {base}/{id}/config        retained  {"type":"light","name":"Foco sala"}   payload vacio = borrar dispositivo
 *   {base}/{id}/state         retained  JSON con el estado real (depende del tipo)
 *   {base}/{id}/availability  retained  "online" | "offline"
 *   {base}/{id}/set           (bridge publica aqui lo que ordeno un controller Matter)
 */
import { Endpoint, Logger, ServerNode, VendorId } from "@matter/main";
import { AggregatorEndpoint } from "@matter/main/endpoints/aggregator";
import mqtt from "mqtt";
import { deviceTypes } from "./devices/index.js";
import type { BridgedDevice, Json } from "./types.js";

const log = Logger.get("matterlink");

const MQTT_URL = process.env.MQTT_URL ?? "mqtt://localhost:1883";
const BASE = (process.env.BASE_TOPIC ?? "matterlink").replace(/\/+$/, "");
const PASSCODE = Number(process.env.PASSCODE ?? 20202021);
const DISCRIMINATOR = Number(process.env.DISCRIMINATOR ?? 3840);
const PORT = Number(process.env.MATTER_PORT ?? 5540);

// ---------------------------------------------------------------------------
// Nodo Matter: un Aggregator (bridge) donde colgamos los dispositivos
// ---------------------------------------------------------------------------
const server = await ServerNode.create({
    id: "matterlink",
    network: { port: PORT },
    commissioning: { passcode: PASSCODE, discriminator: DISCRIMINATOR },
    productDescription: { name: "Matterlink Bridge", deviceType: AggregatorEndpoint.deviceType },
    basicInformation: {
        vendorName: "matterlink",
        vendorId: VendorId(0xfff1), // vendor de pruebas
        productName: "Matterlink Bridge",
        productId: 0x8000,
        nodeLabel: "Matterlink Bridge",
        serialNumber: "matterlink-bridge",
        uniqueId: "matterlink-bridge-uid",
    },
});

const aggregator = new Endpoint(AggregatorEndpoint, { id: "aggregator" });
await server.add(aggregator);
await server.start(); // imprime el QR de emparejamiento

// ---------------------------------------------------------------------------
// MQTT -> dispositivos
// ---------------------------------------------------------------------------
interface Entry {
    type: string;
    name: string;
    /** config completo serializado: si cambia cualquier opcion (p.ej. `power`) se recrea el dispositivo */
    signature: string;
    device: BridgedDevice;
}
const entries = new Map<string, Entry>();
const lastState = new Map<string, Json>();
const lastAvailability = new Map<string, boolean>();

const client = mqtt.connect(MQTT_URL);
const ID_RE = /^[A-Za-z0-9_-]+$/;

// Todo se procesa en serie: los retained llegan de golpe al arrancar y crear endpoints es asincrono.
let queue: Promise<void> = Promise.resolve();
const enqueue = (job: () => Promise<void>) => {
    queue = queue.then(job).catch(error => log.error("Error procesando mensaje MQTT:", error));
};

client.on("connect", () => {
    log.info(`MQTT conectado a ${MQTT_URL}, topics en "${BASE}/#"`);
    client.subscribe([`${BASE}/+/config`, `${BASE}/+/state`, `${BASE}/+/availability`]);
});
client.on("error", error => log.error("MQTT:", error));

client.on("message", (topic, payload) => {
    const [, id, kind] = topic.slice(BASE.length).split("/");
    if (!id || !ID_RE.test(id)) return;
    const text = payload.toString();
    enqueue(() => handle(id, kind, text));
});

async function handle(id: string, kind: string, text: string) {
    if (kind === "config") return handleConfig(id, text);

    if (kind === "availability") {
        const reachable = text.trim() === "online";
        lastAvailability.set(id, reachable);
        await entries.get(id)?.device.setReachable(reachable);
        return;
    }

    if (kind === "state") {
        const state = parseJson(text);
        if (!state) return;
        lastState.set(id, state);
        await entries.get(id)?.device.applyState(state);
    }
}

async function handleConfig(id: string, text: string) {
    const existing = entries.get(id);

    // Payload vacio = el dispositivo se borra del bridge
    if (text.trim() === "") {
        if (existing) {
            await existing.device.remove();
            entries.delete(id);
            log.info(`Dispositivo eliminado: ${id}`);
        }
        lastState.delete(id);
        lastAvailability.delete(id);
        return;
    }

    const config = parseJson(text);
    const type = typeof config?.type === "string" ? config.type : undefined;
    const factory = type ? deviceTypes[type] : undefined;
    if (!config || !type || !factory) {
        log.warn(`Config invalida en ${id}: tipo "${type}" no soportado (disponibles: ${Object.keys(deviceTypes)})`);
        return;
    }
    const name = typeof config.name === "string" && config.name ? config.name : id;

    const signature = JSON.stringify(config, Object.keys(config).sort());
    if (existing) {
        if (existing.signature === signature) return; // sin cambios (p.ej. retained re-enviado)
        await existing.device.remove();
        entries.delete(id);
    }

    const device = await factory({
        id,
        name,
        config,
        aggregator,
        sendCommand: payload => client.publish(`${BASE}/${id}/set`, JSON.stringify(payload)),
    });
    entries.set(id, { type, name, signature, device });
    log.info(`Dispositivo creado: ${id} (${type}, "${name}")`);

    // El state/availability retained pudo llegar antes que el config
    const state = lastState.get(id);
    if (state) await device.applyState(state);
    const reachable = lastAvailability.get(id);
    if (reachable !== undefined) await device.setReachable(reachable);
}

function parseJson(text: string): Json | undefined {
    try {
        const value = JSON.parse(text);
        return value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : undefined;
    } catch {
        log.warn(`JSON invalido: ${text.slice(0, 80)}`);
        return undefined;
    }
}
