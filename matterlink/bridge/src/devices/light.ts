import { Endpoint } from "@matter/main";
import { BridgedDeviceBasicInformationServer } from "@matter/main/behaviors/bridged-device-basic-information";
import { DimmableLightDevice } from "@matter/main/devices/dimmable-light";
import { bridgedInfo, type DeviceFactory } from "../types.js";
import { applyMeasurements, EnergyMeasurementServer, measurementDefaults, PowerMeasurementServer } from "./energy.js";

/**
 * Foco regulable.
 *   config -> {"type":"light","name":"...","power":true}   `power` (opcional) agrega medicion de consumo
 *   state  -> {"on": true, "brightness": 0..100}  + si power:true: power_w, voltage_v, current_a, frequency_hz, energy_kwh
 *   set    <- {"on": true} | {"brightness": 40}
 *
 * OJO: Apple Home (iOS 27) muestra el consumo en vivo solo en accesorios tipo enchufe; en un foco no lo muestra
 * aunque el dato este publicado. Otros controllers Matter (p.ej. Home Assistant) si lo leen. Para verlo en
 * Apple, declara un `plug` aparte.
 */
const toLevel = (pct: number) => Math.max(1, Math.min(254, Math.round((pct * 254) / 100)));
const toPct = (level: number) => Math.round((level * 100) / 254);

const PlainLight = DimmableLightDevice.with(BridgedDeviceBasicInformationServer);
const MeteredLight = PlainLight.with(PowerMeasurementServer, EnergyMeasurementServer);

export const createLight: DeviceFactory = async ctx => {
    const metered = ctx.config.power === true;
    const common = { id: ctx.id, bridgedDeviceBasicInformation: bridgedInfo(ctx) };

    // Los dos tipos comparten todo lo que usamos abajo; el cast evita duplicar el codigo.
    const endpoint = (
        metered
            ? new Endpoint(MeteredLight, { ...common, ...measurementDefaults })
            : new Endpoint(PlainLight, common)
    ) as unknown as Endpoint<typeof PlainLight>;
    await ctx.aggregator.add(endpoint);

    // Ultimo valor conocido: evita que un cambio que vino de MQTT rebote de vuelta a MQTT.
    const known = { on: false, brightness: 100 };

    endpoint.events.onOff.onOff$Changed.on(on => {
        if (on === known.on) return;
        known.on = on;
        ctx.sendCommand({ on });
    });

    endpoint.events.levelControl.currentLevel$Changed.on(level => {
        if (level === null) return;
        const brightness = toPct(level);
        if (brightness === known.brightness) return;
        known.brightness = brightness;
        ctx.sendCommand({ brightness });
    });

    return {
        async applyState(state) {
            if (typeof state.on === "boolean") known.on = state.on;
            if (typeof state.brightness === "number") known.brightness = state.brightness;
            await endpoint.set({
                onOff: { onOff: known.on },
                levelControl: { currentLevel: toLevel(known.brightness) },
            });
            if (metered) await applyMeasurements(endpoint, state);
        },
        async setReachable(reachable) {
            await endpoint.set({ bridgedDeviceBasicInformation: { reachable } });
        },
        async remove() {
            await endpoint.delete();
        },
    };
};
