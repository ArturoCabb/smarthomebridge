/**
 * Base para todos los dispositivos puenteados (focos, enchufes, sensores...).
 *
 * Cada tipo de dispositivo hereda de aquí y define:
 *  - `endpoint`: el Endpoint de Matter con su tipo de dispositivo (foco, enchufe...).
 *  - `bind()`:   qué hacer cuando Apple Home cambia algo (encender, apagar...).
 */
export class BridgedDevice {
    info;
    constructor(info) {
        this.info = info;
    }
    /** Agrega el dispositivo al puente y conecta sus eventos. */
    async addTo(aggregator) {
        await aggregator.add(this.endpoint);
        this.bind();
        console.log(`Dispositivo agregado: ${this.info.name} (${this.info.id})`);
    }
    /** Información obligatoria para un dispositivo puenteado (cluster BridgedDeviceBasicInformation). */
    bridgedBasicInformation() {
        return {
            nodeLabel: this.info.name, // nombre principal que ve el usuario
            productName: this.info.name,
            productLabel: this.info.name,
            serialNumber: this.info.id,
            uniqueId: this.info.id,
            reachable: true, // false = Apple Home lo muestra como "Sin respuesta"
        };
    }
}
//# sourceMappingURL=BridgedDevice.js.map