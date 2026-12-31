import { ILGDevice } from "../ILGDevice.js";
import { lgDate } from "../LGDate.js";

export type RunState = "SPINNING" | "RESERVED" | "ERROR" | "FIRMWARE" | "POWER_OFF" | "END"
    | "RINSING" | "PAUSE" | "SOAKING" | "INITIAL" | "RUNNING" | "DETECTING";

export type WasherOperation = "START" | "STOP" | "POWER_OFF";

interface LGWasherZone {
    location?: { locationName?: string };
    runState?: { currentState?: RunState }
    remoteControlEnable?: { remoteControlEnabled?: boolean };
    timer?: {
        remainHour?: number;
        remainMinute?: number;
        totalHour?: number;
        totalMinute?: number;
        relativeHourToStart?: number;
    };
    cycle?: { cycleCount?: number };
    error?: unknown;
}

export class Washer implements ILGDevice {
    device_name;
    model;
    device_id;
    brand = "LG";
    device_type = "Washer";
    location = "MAIN";
    online = true;
    readonly id: string;

    runState: RunState = "POWER_OFF";
    remoteControlEnabled = false;
    remainingMinutes = 0;
    totalMinutes = 0;
    cycleCount = 0;
    hourToStart = 0;
    energyTodayWh = 0;
    energyMonthWh = 0;
    energyDays: { usedDate: string; energyUsage: number }[] = [];
    errorMessage = "";

    constructor(device_name: string, model: string, deviceId: string) {
        this.device_name = device_name;
        this.model = model;
        this.device_id = deviceId;
        this.id = `${this.brand}${this.device_id}`;
    }

    update(raw: unknown): void {
        const { error } = raw as { error?: { code?: string } };
        this.online = error?.code !== "1222";
        if (!this.online) {
            this.runState = "POWER_OFF";
            this.remainingMinutes = 0;
            this.errorMessage = "";
            return;
        }


        const body = (raw as { response?: LGWasherZone | LGWasherZone[] }).response
        const zones = Array.isArray(body) ? body : body ? [body] : [];
        const zone = zones.find(z => (z.location?.locationName ?? "MAIN") === this.location);
        if (!zone) return

        this.runState = zone.runState?.currentState ?? this.runState;
        this.errorMessage = typeof zone.error === "string" ? zone.error : "";
        this.remoteControlEnabled = zone.remoteControlEnable?.remoteControlEnabled ?? this.remoteControlEnabled;
        this.cycleCount = zone.cycle?.cycleCount ?? this.cycleCount;
        const t = zone.timer;
        if (t) {
            this.remainingMinutes = (t.remainHour ?? 0) * 60 + (t.remainMinute ?? 0);;
            this.totalMinutes = (t.totalHour ?? 0) * 60 + (t.totalMinute ?? 0);
        }
        // solo si ya está programada: si no, se borraría el retraso elegido antes de Iniciar
        if (this.runState === "RESERVED" && t?.relativeHourToStart !== undefined) {
            this.hourToStart = t.relativeHourToStart;
        }
    }

    updateEnergy(list: { usedDate: string; energyUsage: number }[]): void {
        this.energyDays = list;
        const today = lgDate(new Date());
        const sum = (prefix: string) => list
            .filter(item => item.usedDate.startsWith(prefix))
            .reduce((total, item) => total + item.energyUsage, 0);
        this.energyTodayWh = sum(today);
        this.energyMonthWh = sum(today.slice(0, 6));
    }

    isRunning(): boolean {
        return !["POWER_OFF"].includes(this.runState);
    }

    operationCommand(washerOperation: WasherOperation): object[] {
        if (!this.online) throw new Error("La lavadora está dessconectada");
        this.assertRemoteControl();
        const location = { locationName: this.location };
        const commands: object[] = [];
        if (washerOperation === "START" && this.hourToStart > 0) {
            commands.push({ location, timer: { relativeHourToStart: this.hourToStart } });
        }
        commands.push({ location, operation: { washerOperationMode: washerOperation } })
        return commands;
    }

    delayStartCommand(hours: number): void {
        if (!Number.isInteger(hours) || hours < 0 || hours > 19) {
            throw new Error("Las horas deben ser un entero entre 0 y 19");
        }
        this.hourToStart = hours
    }

    private assertRemoteControl(): void {
        if (!this.remoteControlEnabled) {
            throw new Error("Activa el control remoto en la lavadora");
        }
    }
}