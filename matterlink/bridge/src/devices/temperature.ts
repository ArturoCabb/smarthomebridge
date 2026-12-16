import { Endpoint } from "@matter/main";
import { BridgedDeviceBasicInformationServer } from "@matter/main/behaviors/bridged-device-basic-information";
import { TemperatureSensorDevice } from "@matter/main/devices/temperature-sensor";
import { bridgedInfo, type DeviceFactory } from "../types.js";

/**
 * Sensor de temperatura (solo lectura).
 *   state -> {"temperature": 21.5}   (grados C)
 */
export const createTemperature: DeviceFactory = async ctx => {
    const endpoint = new Endpoint(TemperatureSensorDevice.with(BridgedDeviceBasicInformationServer), {
        id: ctx.id,
        bridgedDeviceBasicInformation: bridgedInfo(ctx),
        // Matter usa centesimas de grado
        temperatureMeasurement: { measuredValue: null, minMeasuredValue: -5000, maxMeasuredValue: 15000 },
    });
    await ctx.aggregator.add(endpoint);

    return {
        async applyState(state) {
            if (typeof state.temperature !== "number") return;
            await endpoint.set({ temperatureMeasurement: { measuredValue: Math.round(state.temperature * 100) } });
        },
        async setReachable(reachable) {
            await endpoint.set({ bridgedDeviceBasicInformation: { reachable } });
        },
        async remove() {
            await endpoint.delete();
        },
    };
};
