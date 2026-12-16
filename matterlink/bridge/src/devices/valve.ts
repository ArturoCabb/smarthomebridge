import { Endpoint } from "@matter/main";
import { BridgedDeviceBasicInformationServer } from "@matter/main/behaviors/bridged-device-basic-information";
import { ValveConfigurationAndControlServer } from "@matter/main/behaviors/valve-configuration-and-control";
import { ValveConfigurationAndControl } from "@matter/main/clusters/valve-configuration-and-control";
import { WaterValveDevice } from "@matter/main/devices/water-valve";
import { bridgedInfo, type DeviceFactory } from "../types.js";

/**
 * Valvula de riego (Matter Water Valve, 1.4+).
 *   state -> {"open": true, "duration_s": 600}   duration_s = segundos restantes (null/ausente = sin limite)
 *   set   <- {"open": true, "duration_s": 600}   duration_s opcional; {"open": false} cierra
 *
 * El temporizador de cierre debe vivir en el dispositivo (ESP32), no aqui: si el bridge se cae, el riego
 * se cierra igual. El bridge solo reenvia la orden y refleja el `state` que devuelva el dispositivo.
 *
 * OJO: que Apple Home muestre este device type depende de la version de iOS/tvOS (no verificado). Si no
 * aparece, declara el riego como `plug` (on/off), que Apple Home soporta de sobra.
 */
const { ValveState } = ValveConfigurationAndControl;

export const createValve: DeviceFactory = async ctx => {
    // El servidor se define aqui dentro para poder usar ctx.sendCommand desde open()/close().
    class ValveServer extends ValveConfigurationAndControlServer {
        override async open(request: ValveConfigurationAndControl.OpenRequest) {
            const duration = request.openDuration ?? this.state.defaultOpenDuration ?? null;
            // Estado "en transicion" hasta que el dispositivo confirme con su `state`
            this.state.targetState = ValveState.Open;
            this.state.currentState = ValveState.Transitioning;
            ctx.sendCommand(duration === null ? { open: true } : { open: true, duration_s: duration });
        }

        override async close() {
            this.state.targetState = ValveState.Closed;
            this.state.currentState = ValveState.Transitioning;
            ctx.sendCommand({ open: false });
        }
    }

    const endpoint = new Endpoint(WaterValveDevice.with(BridgedDeviceBasicInformationServer, ValveServer), {
        id: ctx.id,
        bridgedDeviceBasicInformation: bridgedInfo(ctx),
        valveConfigurationAndControl: {
            currentState: ValveState.Closed,
            targetState: null,
            openDuration: null,
            defaultOpenDuration: null,
            remainingDuration: null,
            valveFault: {},
        },
    });
    await ctx.aggregator.add(endpoint);

    return {
        async applyState(state) {
            if (typeof state.open !== "boolean") return;
            const duration = typeof state.duration_s === "number" ? Math.max(0, Math.round(state.duration_s)) : null;
            await endpoint.set({
                valveConfigurationAndControl: {
                    currentState: state.open ? ValveState.Open : ValveState.Closed,
                    targetState: null,
                    remainingDuration: state.open ? duration : null,
                    openDuration: state.open ? duration : null,
                },
            });
        },
        async setReachable(reachable) {
            await endpoint.set({ bridgedDeviceBasicInformation: { reachable } });
        },
        async remove() {
            await endpoint.delete();
        },
    };
};
