import { Endpoint } from "@matter/main";
import { BridgedDeviceBasicInformationServer } from "@matter/main/behaviors/bridged-device-basic-information";
import { OperationalStateUtils } from "@matter/main/behaviors/operational-state";
import { OperationalState } from "@matter/main/clusters/operational-state";
import { LaundryWasherDevice, LaundryWasherRequirements } from "@matter/main/devices/laundry-washer";
import { bridgedInfo, type DeviceFactory, type Json } from "../types.js";

/**
 * Lavadora.
 *   state -> {"state": "stopped" | "running" | "paused"}
 *   set   <- {"command": "start" | "stop" | "pause" | "resume"}
 */
const STATES: Record<string, OperationalState.OperationalStateEnum> = {
    stopped: OperationalState.OperationalStateEnum.Stopped,
    running: OperationalState.OperationalStateEnum.Running,
    paused: OperationalState.OperationalStateEnum.Paused,
};

// matter.js instancia el Behavior por su cuenta, asi que no podemos pasarle el contexto por constructor.
// Un mapa por id de endpoint nos deja avisar al mundo real desde dentro de los comandos.
const commandSinks = new Map<string, (payload: Json) => void>();

const ok = { commandResponseState: { errorStateId: OperationalState.ErrorState.NoError } };

class WasherOperationalStateServer extends LaundryWasherRequirements.OperationalStateServer {
    #send(command: string) {
        commandSinks.get(this.endpoint.id)?.({ command });
    }

    override async start() {
        this.#send("start");
        return ok;
    }

    override async stop() {
        this.#send("stop");
        return ok;
    }

    override async pause() {
        const result = OperationalStateUtils.assertPause(this.state.operationalState);
        if (result.commandResponseState.errorStateId === OperationalState.ErrorState.NoError) this.#send("pause");
        return result;
    }

    override async resume() {
        const result = OperationalStateUtils.assertResume(this.state.operationalState);
        if (result.commandResponseState.errorStateId === OperationalState.ErrorState.NoError) this.#send("resume");
        return result;
    }
}

export const createWasher: DeviceFactory = async ctx => {
    const endpoint = new Endpoint(
        LaundryWasherDevice.with(BridgedDeviceBasicInformationServer, WasherOperationalStateServer),
        {
            id: ctx.id,
            bridgedDeviceBasicInformation: bridgedInfo(ctx),
            operationalState: {
                operationalStateList: [
                    { operationalStateId: OperationalState.OperationalStateEnum.Stopped },
                    { operationalStateId: OperationalState.OperationalStateEnum.Running },
                    { operationalStateId: OperationalState.OperationalStateEnum.Paused },
                    { operationalStateId: OperationalState.OperationalStateEnum.Error },
                ],
                operationalState: OperationalState.OperationalStateEnum.Stopped,
                operationalError: { errorStateId: OperationalState.ErrorState.NoError },
            },
        },
    );
    await ctx.aggregator.add(endpoint);
    commandSinks.set(ctx.id, ctx.sendCommand);

    return {
        async applyState(state) {
            const next = typeof state.state === "string" ? STATES[state.state] : undefined;
            if (next === undefined) return;
            await endpoint.set({ operationalState: { operationalState: next } });
        },
        async setReachable(reachable) {
            await endpoint.set({ bridgedDeviceBasicInformation: { reachable } });
        },
        async remove() {
            commandSinks.delete(ctx.id);
            await endpoint.delete();
        },
    };
};
