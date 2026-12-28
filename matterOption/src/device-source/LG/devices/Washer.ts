import { ILGDevice } from "../ILGDevice.js";

export type RunState = "SPINING" | "RESERVED" | "ERROR" | "FIRMWARE" | "POWER_OFF" | "END"
    | "RISING" | "PAUSE" | "SOAKING" | "INITIAL" | "RUNNING" | "DETECTING";

export type WasherOperationn = "START" | "STOP" | "POWER_OFF";

interface LGWasherZone {
    location?: { locationName?: string };
    runState?: { currentState?: RunState }
    remoteControlEnable?: { remoteControlEnabled?: boolean };
    timer?: {
        remainHour?: number;
        remainMinute?: number;
        totalHour?: number;
        totalMinute?: number;
        relativeHourToState?: number;
    };
    cycle?: { cycleCount?: number }
}

export class Washer implements ILGDevice {
    device_name;
    model;
    device_id;
    brand = "LG";
    device_type = "Washer";
    location = "MAIN";

    runState: RunState = "POWER_OFF";
    remoteControlEnabled = false;
    remainingMinutes = 0;
    totalMinutes = 0;
    cycleCount = 0;

    constructor(device_name: string, model: string, deviceId: string) {
        this.device_name = device_name;
        this.model = model;
        this.device_id = deviceId;
    }

    update(raw: unknown): void {
        const body = (raw as { response?: LGWasherZone | LGWasherZone[] }).response
        const zones = Array.isArray(body) ? body : body ? [body] : [];
        const zone = zones.find(z => (z.location?.locationName ?? "MAIN") === this.location);
        if (!zone) return

        this.runState = zone.runState?.currentState ?? this.runState;
        this.remoteControlEnabled = zone.remoteControlEnable?.remoteControlEnabled ?? this.remoteControlEnabled;
        this.cycleCount = zone.cycle?.cycleCount ?? this.cycleCount;
        const t = zone.timer;
        if (t) {
            this.remainingMinutes = (t.remainHour ?? 0) * 60 + (t.remainMinute ?? 0);;
            this.totalMinutes = (t.totalHour ?? 0) * 60 + (t.totalMinute ?? 0);
        }
    }

    isRunning(): boolean {
        return ["RUNNING", "RINSING", "SPINNING", "SOAKING", "DETECTING"].includes(this.runState);
    }


    operationCommand(input: object): object {
        if (typeof input !== "object" || input === null) {
            throw new Error("El comando debe ser un objeto");
        }
        const { operation, delayHours } = input as Record<string, unknown>;

        if (operation === undefined && delayHours === undefined) {
            throw new Error("Indica operation, delayHours o ambos");
        }
        if (delayHours !== undefined) {
            if (typeof delayHours !== "number" || !Number.isInteger(delayHours) || delayHours < 0 || delayHours > 19) {
                throw new Error("delayHours debe ser un entero entre 0 y 19");
            }
            if (operation !== undefined && operation !== "START") {
                throw new Error("El retardo solo tiene sentido con START");
            }
        }

        if (!this.remoteControlEnabled) {
            throw new Error("Activa el control remoto en la lavadora");
        }

        const location = { locationName: this.location };
        const commands: object[] = [];

        // primero el retardo y después la operación
        if (delayHours !== undefined) {
            commands.push({ location, timer: { relativeHourToStart: delayHours } });
        }
        if (operation !== undefined) {
            commands.push({ location, operation: { washerOperationMode: operation } });
        }
        return commands;
    }
}