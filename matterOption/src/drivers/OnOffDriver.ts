/**
 * Un "driver" es lo que habla con el dispositivo REAL (API de la marca, MQTT, GPIO...).
 * El dispositivo Matter (LightDevice, etc.) no sabe cómo se controla el hardware:
 * solo llama al driver. Así, el mismo LightDevice sirve para un foco Tuya, Shelly, etc.
 */
export interface OnOffDriver {
    setOn(on: boolean): Promise<void> | void;
}

/** Driver de prueba: no controla nada, solo escribe en consola. */
export class ConsoleOnOffDriver implements OnOffDriver {
    constructor(private readonly label: string) {}

    setOn(on: boolean) {
        console.log(`[TEST] ${this.label} -> ${on ? "ENCENDIDO" : "APAGADO"}`);
    }
}
