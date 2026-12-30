import { Endpoint } from "@matter/main";

/** Datos comunes a cualquier dispositivo del puente. */
export interface DeviceInfo {
    /**
     * ID estable y único dentro del puente. NO lo cambies una vez vinculado:
     * matter.js guarda el número de endpoint asociado a este ID, y Apple Home
     * identifica el accesorio por ese número. Si cambia, Apple Home lo verá como
     * un dispositivo nuevo (y perderás nombre, habitación y automatizaciones).
     */
    id: string;
    /** Nombre que se muestra en Apple Home al agregarlo. */
    name: string;
    serial_number: string;
}

/**
 * Base para todos los dispositivos puenteados (focos, enchufes, sensores...).
 *
 * Cada tipo de dispositivo hereda de aquí y define:
 *  - `endpoint`: el Endpoint de Matter con su tipo de dispositivo (foco, enchufe...).
 *  - `bind()`:   qué hacer cuando Apple Home cambia algo (encender, apagar...).
 */
export abstract class MatterBridgedDevice {
    abstract readonly endpoint: Endpoint;

    constructor(readonly info: DeviceInfo) {}

    /** Agrega el dispositivo al puente y conecta sus eventos. */
    async addTo(aggregator: Endpoint) {
        await aggregator.add(this.endpoint);
        this.bind();
        console.log(`Dispositivo agregado: ${this.info.name} (${this.info.id})`);
    }

    async update() {}

    async execute(operation: unknown) {}

    /** Conecta los eventos de Matter (comandos que llegan desde Apple Home) con la lógica del dispositivo. */
    protected abstract bind(): void;

    /** Información obligatoria para un dispositivo puenteado (cluster BridgedDeviceBasicInformation). */
    protected bridgedBasicInformation() {
        return {
            nodeLabel: this.info.name, // nombre principal que ve el usuario
            productName: this.info.name,
            productLabel: this.info.name,
            serialNumber: this.info.serial_number,
            uniqueId: this.info.id,
            reachable: true, // false = Apple Home lo muestra como "Sin respuesta"
        };
    }
}
