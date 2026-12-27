export class Washer {
    device_name;
    model;
    device_id;
    brand = "LG";
    device_type = "Washer";
    constructor(device_name, model, device_id) {
        this.device_name = device_name;
        this.model = model;
        this.device_id = device_id;
    }
    getState() {
        throw new Error("El método no está implementado.");
    }
    sendCommand(command) {
        throw new Error("El método no está implementado.");
    }
}
//# sourceMappingURL=Washer.js.map