import { Endpoint } from "@matter/main";
import { BridgedDeviceBasicInformationServer } from "@matter/main/behaviors/bridged-device-basic-information";
import { OnOffLightDevice } from "@matter/main/devices/on-off-light";
import { ConsoleOnOffDriver } from "../drivers/OnOffDriver.js";
import { BridgedDevice } from "./BridgedDevice.js";
/** Tipo Matter: foco on/off + la información de dispositivo puenteado. */
const BridgedOnOffLight = OnOffLightDevice.with(BridgedDeviceBasicInformationServer);
/** Foco de encendido/apagado. */
export class LightDevice extends BridgedDevice {
    driver;
    endpoint;
    /** true mientras aplicamos un cambio que vino del dispositivo real (para no reenviárselo). */
    #reporting = false;
    constructor(info, driver = new ConsoleOnOffDriver(info.name)) {
        super(info);
        this.driver = driver;
        this.endpoint = new Endpoint(BridgedOnOffLight, {
            id: info.id,
            bridgedDeviceBasicInformation: this.bridgedBasicInformation(),
        });
    }
    bind() {
        // Apple Home encendió/apagó el foco -> avisar al driver.
        // Si el driver lanza un error, matter.js revierte el cambio y Apple Home muestra el fallo.
        this.endpoint.events.onOff.onOff$Changed.on(on => {
            if (this.#reporting)
                return; // el cambio vino del propio foco, no hay que reenviarlo
            return this.driver.setOn(on);
        });
        // "Identificar" en Apple Home (al agregarlo). En un foco real: hacerlo parpadear.
        this.endpoint.events.identify.startIdentifying.on(() => console.log(`Identificar: ${this.info.name}`));
    }
    /**
     * Actualiza el estado cuando cambia DESDE FUERA (interruptor físico, app de la marca...),
     * para que Apple Home lo refleje.
     */
    async reportOn(on) {
        this.#reporting = true;
        try {
            await this.endpoint.set({ onOff: { onOff: on } });
        }
        finally {
            this.#reporting = false;
        }
    }
}
//# sourceMappingURL=LightDevice.js.map