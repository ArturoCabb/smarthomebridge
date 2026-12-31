import type { IDeviceController, Input } from "../../IDeviceController.js";
import type { BluetoothComunication } from "../../Bluetooth/BluetoothComunication.js";
import type { LightCommand, LightStrip } from "../devices/LightStrip.js";

export class ELKLightController implements IDeviceController {
    private listeners: (() => unknown)[] = [];

    constructor(readonly light: LightStrip, private readonly com: BluetoothComunication) { }

    get deviceId() { return this.light.device_id; }

    /** La tira no informa su estado: no hay nada que consultar. */
    async refresh(): Promise<void> { }

    async execute({ action, color, brightness, effect, effectSpeed }: Input): Promise<void> {
        {
            const commands: LightCommand[] = [];
            if (action !== undefined) {
                if (action !== "ON" && action !== "OFF") throw new Error("Acción no válida");
                commands.push({ action });
            }
            if (color !== undefined) commands.push({ color });
            if (effect !== undefined) commands.push({ effect });
            if (effectSpeed !== undefined) commands.push({ effectSpeed });
            if (brightness !== undefined) commands.push({ brightness });

            for (const command of commands) {
                const data = this.light.operationCommand(command); // valida antes de conectar
                try {
                    await this.com.send(this.light.mac, data);
                } catch (error) {
                    this.light.online = false;
                    await this.notify();
                    throw error;
                }
                this.light.online = true;
                this.light.apply(command);
            }
            await this.notify();
        }
    }

    snapshot(): object { return { ...this.light }; }

    onChange(listener: () => unknown): void { this.listeners.push(listener); }

    private async notify() {
        for (const listener of this.listeners) await listener();
    }
}