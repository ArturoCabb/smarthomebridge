export class Washer {
    device_name;
    model;
    device_id;
    brand = "LG";
    device_type = "Washer";
    location = "MAIN";
    online = true;
    id;
    runState = "POWER_OFF";
    remoteControlEnabled = false;
    remainingMinutes = 0;
    totalMinutes = 0;
    cycleCount = 0;
    hourToStart = 0;
    energyMonthWh = 0;
    constructor(device_name, model, deviceId) {
        this.device_name = device_name;
        this.model = model;
        this.device_id = deviceId;
        this.id = `${this.brand}${this.device_id}`;
    }
    update(raw) {
        const { error } = raw;
        this.online = error?.code !== "1222";
        if (!this.online) {
            this.runState = "POWER_OFF";
            this.remainingMinutes = 0;
            return;
        }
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
        // solo si ya está programada: si no, se borraría el retraso elegido antes de Iniciar
        if (this.runState === "RESERVED" && t?.relativeHourToStart !== undefined) {
            this.hourToStart = t.relativeHourToStart;
        }
    }
    updateEnergy(list) {
        this.energyMonthWh = list.reduce((total, item) => total + item.energyUsage, 0);
    }
    isRunning() {
        return !["POWER_OFF"].includes(this.runState);
    }
    operationCommand(washerOperation) {
        if (!this.online)
            throw new Error("La lavadora está dessconectada");
        this.assertRemoteControl();
        const location = { locationName: this.location };
        const commands = [];
        if (washerOperation === "START" && this.hourToStart > 0) {
            commands.push({ location, timer: { relativeHourToStart: this.hourToStart } });
        }
        commands.push({ location, operation: { washerOperationMode: washerOperation } });
        return commands;
    }
    delayStartCommand(hours) {
        if (!Number.isInteger(hours) || hours < 0 || hours > 19) {
            throw new Error("Las horas deben ser un entero entre 0 y 19");
        }
        this.hourToStart = hours;
    }
    assertRemoteControl() {
        if (!this.remoteControlEnabled) {
            throw new Error("Activa el control remoto en la lavadora");
        }
    }
}
//# sourceMappingURL=Washer.js.map