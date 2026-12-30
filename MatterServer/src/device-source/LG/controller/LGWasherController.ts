import type { IDeviceController, Input } from "../../IDeviceController.js"
import { LGComunication } from "../LGComunication.js";
import { Washer, WasherOperation } from "../devices/Washer.js";

export class LGWasherController implements IDeviceController {
    private listeners: (() => unknown)[] = [];

    constructor(readonly washer: Washer, private readonly com: LGComunication) {}
    
    get deviceId() { return this.washer.device_id; }

    async refresh(): Promise<void> {
        this.washer.update(await this.com.getDeviceState(this.deviceId));
        await this.notify();
    }
    
    async execute({ action, delayHour }: Input): Promise<void> {
        if (delayHour !== undefined) this.washer.delayStartCommand(delayHour);
        if (action === undefined) return this.notify();
        if (!["START", "STOP", "POWER_OFF"].includes(action)) throw new Error("Acción no válida");
        await this.refresh();
        for (const c of this.washer.operationCommand(action as WasherOperation)) {
            await this.com.sendCommand(this.deviceId, c);
        }
        setTimeout(() => void this.refresh().catch(console.error), 3000);
    }

    snapshot(): object {
        const w = this.washer;
        return {
            deviceId: this.deviceId,
            name: w.device_name,
            online: w.online,
            runState: w.runState,
            remainingMinutes: w.remainingMinutes,
            delayHour: w.hourToStart
        };
    }
    onChange(listener: () => unknown): void {
        this.listeners.push(listener);
    }

    private async notify() {
        for (const listener of this.listeners) await listener();
    }
}