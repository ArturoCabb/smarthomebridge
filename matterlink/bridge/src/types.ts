import type { Endpoint } from "@matter/main";

/** JSON libre que viaja por MQTT (state / set). */
export type Json = Record<string, unknown>;

/** Lo que recibe una "fabrica" de dispositivo al crearse. */
export interface DeviceContext {
    /** id estable (viene del topic MQTT). matter.js lo usa para persistir el numero de endpoint. */
    id: string;
    name: string;
    /** JSON completo del topic `config` (type, name y opciones propias de cada tipo, p.ej. `power`). */
    config: Json;
    /** Endpoint Aggregator al que hay que colgar el dispositivo. */
    aggregator: Endpoint;
    /** Matter -> mundo real: un controller (Apple Home) cambio algo; publicalo en MQTT. */
    sendCommand(payload: Json): void;
}

/** Lo que devuelve la fabrica: como el manager habla con el dispositivo ya creado. */
export interface BridgedDevice {
    /** Mundo real -> Matter: llego un `state` por MQTT. */
    applyState(state: Json): Promise<void>;
    /** Disponibilidad (online/offline) -> atributo `reachable` en Apple Home. */
    setReachable(reachable: boolean): Promise<void>;
    /** Quita el endpoint del bridge. */
    remove(): Promise<void>;
}

export type DeviceFactory = (ctx: DeviceContext) => Promise<BridgedDevice>;

export function bridgedInfo(ctx: DeviceContext) {
    return {
        nodeLabel: ctx.name,
        productName: ctx.name,
        productLabel: ctx.name,
        serialNumber: `matterlink-${ctx.id}`,
        reachable: true,
    };
}
