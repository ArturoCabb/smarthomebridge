export class Washer {
    device_name;
    model;
    device_id;
    brand = "LG";
    device_type = "Washer";
    location = "MAIN";
    runState = "POWER_OFF";
    remoteControlEnabled = false;
    remainingMinutes = 0;
    totalMinutes = 0;
    cycleCount = 0;
    constructor(device_name, model, deviceId) {
        this.device_name = device_name;
        this.model = model;
        this.device_id = deviceId;
    }
    update(raw) {
        const body = raw.response;
        const zones = Array.isArray(body) ? body : body ? [body] : [];
        const zone = zones.find(z => (z.location?.locationName ?? "MAIN") === this.location);
        if (!zone)
            return;
        this.runState = zone.runState?.currentState ?? this.runState;
        this.remoteControlEnabled = zone.remoteControlEnable?.remoteControlEnabled ?? this.remoteControlEnabled;
        this.cycleCount = zone.cycle?.cycleCount ?? this.cycleCount;
        const t = zone.timer;
        if (t) {
            this.remainingMinutes = (t.remainHour ?? 0) * 60 + (t.remainMinute ?? 0);
            ;
            this.totalMinutes = (t.totalHour ?? 0) * 60 + (t.totalMinute ?? 0);
        }
    }
    isRunning() {
        return ["RUNNING", "RINSING", "SPINNING", "SOAKING", "DETECTING"].includes(this.runState);
    }
    operationCommand(input) {
        if (typeof input !== "object" || input === null) {
            throw new Error("El comando debe ser un objeto");
        }
        const { operation, delayHours } = input;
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
        const commands = [];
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
//# sourceMappingURL=Washer.js.map