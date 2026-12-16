import { Endpoint } from "@matter/main";
import { BridgedDeviceBasicInformationServer } from "@matter/main/behaviors/bridged-device-basic-information";
import { OnOffPlugInUnitDevice } from "@matter/main/devices/on-off-plug-in-unit";
import { bridgedInfo, type DeviceFactory } from "../types.js";
import { applyMeasurements, EnergyMeasurementServer, measurementDefaults, PowerMeasurementServer } from "./energy.js";

/**
 * Enchufe inteligente con medicion de consumo. Es el tipo que la vista de Energia de Apple Home lee.
 *   state -> {"on": true, "power_w": 42.5, "voltage_v": 127.1, "current_a": 0.33,
 *             "frequency_hz": 60, "energy_kwh": 12.345}     (todas opcionales; energy_kwh es el acumulado)
 *   set   <- {"on": true}
 */
export const createPlug: DeviceFactory = async ctx => {
    const endpoint = new Endpoint(
        OnOffPlugInUnitDevice.with(BridgedDeviceBasicInformationServer, PowerMeasurementServer, EnergyMeasurementServer),
        { id: ctx.id, bridgedDeviceBasicInformation: bridgedInfo(ctx), ...measurementDefaults },
    );
    await ctx.aggregator.add(endpoint);

    let knownOn = false;
    endpoint.events.onOff.onOff$Changed.on(on => {
        if (on === knownOn) return;
        knownOn = on;
        ctx.sendCommand({ on });
    });

    return {
        async applyState(state) {
            if (typeof state.on === "boolean") {
                knownOn = state.on;
                await endpoint.set({ onOff: { onOff: state.on } });
            }
            await applyMeasurements(endpoint, state);
        },
        async setReachable(reachable) {
            await endpoint.set({ bridgedDeviceBasicInformation: { reachable } });
        },
        async remove() {
            await endpoint.delete();
        },
    };
};
