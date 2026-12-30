import type { Adapter, GattCharacteristic } from "node-ble";

const SERVICE = "0000fff0-0000-1000-8000-00805f9b34fb";
const WRITE = "0000fff3-0000-1000-8000-00805f9b34fb";

export class BluetoothComunication {
    private readonly links = new Map<string, GattCharacteristic>();
    private queue: Promise<unknown> = Promise.resolve();

    constructor(private readonly adapter: Adapter) {}

    /** Envía una orden. Van de una en una: el Bluetooth no admite varias a la vez. */
    send(mac: string, data: Buffer): Promise<void> {
        const task = this.queue.then(() => this.write(mac, data));
        this.queue = task.catch(() => { }); // un fallo no detiene las siguientes
        return task;
    }

    private async write(mac: string, data: Buffer): Promise<void> {
        try {
            const characteristic = this.links.get(mac) ?? await this.connect(mac);
            await characteristic.writeValue(data, { type: "command" });
        } catch {
            // la conexión guardada pudo caerse: se reconecta una vez
            this.links.delete(mac);
            const characteristic = await this.connect(mac);
            await characteristic.writeValue(data, { type: "command" });
        }
    }

    private async connect(mac: string): Promise<GattCharacteristic> {
        if (!await this.adapter.isDiscovering()) await this.adapter.startDiscovery();
        try {
            const device = await this.adapter.waitDevice(mac, 15_000);
            if (!await device.isConnected()) await device.connect();
            const gatt = await device.gatt();
            const service = await gatt.getPrimaryService(SERVICE);
            const characteristic = await service.getCharacteristic(WRITE);
            this.links.set(mac, characteristic);
            device.once("disconnect", () => this.links.delete(mac));
            return characteristic;
        } finally {
            if (await this.adapter.isDiscovering()) await this.adapter.stopDiscovery();
        }
    }
}