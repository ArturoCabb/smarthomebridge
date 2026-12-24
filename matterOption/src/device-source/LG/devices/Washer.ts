import { ILGDevice } from "../ILGDevice.js";

export class Washer<T> implements ILGDevice<T> {
    device_name;
    model;
    device_id;
    brand = "LG";
    device_type = "Washer";

    constructor(device_name: string, model: string, device_id: string) {
        this.device_name = device_name;
        this.model = model;
        this.device_id = device_id;
    }

    getState(): Promise<void> {
        throw new Error("El método no está implementado.");
    }
    sendCommand(command: T): Promise<string> {
        throw new Error("El método no está implementado.");
    }
}