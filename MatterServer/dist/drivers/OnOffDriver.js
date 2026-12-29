/** Driver de prueba: no controla nada, solo escribe en consola. */
export class ConsoleOnOffDriver {
    label;
    constructor(label) {
        this.label = label;
    }
    setOn(on) {
        console.log(`[TEST] ${this.label} -> ${on ? "ENCENDIDO" : "APAGADO"}`);
    }
}
//# sourceMappingURL=OnOffDriver.js.map