import type { IDeviceSkeleton } from "../../IDeviceSkeleton.js";
import type { FoundDevice } from "../../../socket/BluetoothScanner.js";

export type LightCommand =
    | { action: "ON" | "OFF" }
    | { color: { r: number; g: number; b: number } }
    | { brightness: number } // 0 a 100
    | { effect: number }      // 0x87 a 0x9c
    | { effectSpeed: number }; // 0 a 100

export class LightStrip implements IDeviceSkeleton {
    readonly id: string;
    readonly brand: string;
    readonly device_type: string;
    device_id: string;
    device_name: string;
    model: string;
    mac: string;
    online = true;

    // la tira no informa su estado: se recuerda la última orden
    isOn = false;
    color = { r: 255, g: 255, b: 255 };
    brightness = 100;
    effect = 0; // 0 = ninguno
    effectSpeed = 50;

    constructor(found: FoundDevice) {
        this.brand = found.brand;
        this.device_type = found.device_type;
        this.device_id = found.device_id;
        this.device_name = found.device_name;
        this.model = found.model;
        this.mac = found.mac;
        this.id = `${this.brand}${this.device_id}`;
    }

    /** Traduce la orden a los bytes que entiende la tira. No cambia el estado. */
    operationCommand(command: LightCommand): Buffer {
        if ("action" in command) {
            if (command.action === "ON") return frame(0x04, 0x04, 0xf0, 0x00, 0x01, 0xff, 0x00);
            if (command.action === "OFF") return frame(0x04, 0x04, 0x00, 0x00, 0x00, 0xff, 0x00);
        } else if ("color" in command) {
            const { r, g, b } = command.color;
            [r, g, b].forEach(v => check(v, 255));
            return frame(0x07, 0x05, 0x03, r, g, b, 0x10);
        } else if ("brightness" in command) {
            check(command.brightness, 100);
            return frame(0x04, 0x01, command.brightness, 0x01, 0xff, 0xff, 0x00);
        }
        else if ("effect" in command) {
            if (command.effect < 0x87) throw new Error("Efecto no válido");
            check(command.effect, 0x9c);
            return frame(0x07, 0x03, command.effect, 0x03, 0xff, 0xff, 0x00);
        } else if ("effectSpeed" in command) {
            check(command.effectSpeed, 100);
            return frame(0x07, 0x02, command.effectSpeed, 0x00, 0x00, 0x00, 0x00);
        }
        throw new Error("Orden no válida");
    }

    /** Se llama solo cuando la tira recibió la orden. */
    apply(command: LightCommand): void {
        if ("action" in command) this.isOn = command.action === "ON";
        else if ("color" in command) {
            this.color = command.color;
            this.effect = 0; // un color fijo quita el efecto
        }
        else if ("brightness" in command) this.brightness = command.brightness;
        else if ("effect" in command) this.effect = command.effect;
        else this.effectSpeed = command.effectSpeed;
    }
}

const frame = (...bytes: number[]) => Buffer.from([0x7e, ...bytes, 0xef]);

function check(value: number, max: number): void {
    if (!Number.isInteger(value) || value < 0 || value > max) {
        throw new Error(`El valor debe ser un entero entre 0 y ${max}`);
    }
}