import type { Adapter } from "node-ble";

/** Modelos que sabemos controlar, reconocidos por el nombre que anuncian. */
const MODELS = [
    { prefix: "ELK-BLEDOM", brand: "ELK", device_type: "LightStrip" },
];

export interface FoundDevice {
    mac: string;          // lo que distingue a dos aparatos iguales
    device_id: string;    // la MAC sin ":"
    model: string;        // nombre que anuncia por Bluetooth
    brand: string;
    device_type: string;
    device_name: string;  // el nombre que tú le pusiste
}

export class BluetoothScanner {
    private readonly registered: Map<string, string>;

    /** @param list "MAC=Nombre;MAC=Nombre" (variable BLE_DEVICES) */
    constructor(private readonly adapter: Adapter, list: string) {
        this.registered = new Map(
            list.split(";")
                .map(entry => entry.split("="))
                .filter(([mac]) => mac?.trim())
                .map(([mac, name]) => [mac.trim().toUpperCase(), name?.trim() || mac.trim()]),
        );
    }

    /** Busca un rato y devuelve los aparatos registrados que encontró. */
    async scan(ms = 10_000): Promise<FoundDevice[]> {
        if (!await this.adapter.isDiscovering()) await this.adapter.startDiscovery();
        await new Promise(resolve => setTimeout(resolve, ms));
        const macs = await this.adapter.devices();

        const found: FoundDevice[] = [];
        for (const mac of macs) {
            const bleName = await this.nameOf(mac);
            const model = MODELS.find(m => bleName.startsWith(m.prefix));
            if (!model) continue; // no es algo que sepamos controlar

            const device_name = this.registered.get(mac.toUpperCase());
            if (!device_name) {
                console.log(`Nuevo aparato compatible: ${bleName} ${mac}. Agrégalo a BLE_DEVICES.`);
                continue;
            }
            found.push({
                mac, device_id: mac.replaceAll(":", ""), model: bleName,
                brand: model.brand, device_type: model.device_type, device_name,
            });
        }
        await this.adapter.stopDiscovery();
        return found;
    }

    private async nameOf(mac: string): Promise<string> {
        try {
            const device = await this.adapter.getDevice(mac);
            return (await device.getName()).trim();
        } catch {
            return ""; // muchos aparatos no anuncian nombre
        }
    }
}