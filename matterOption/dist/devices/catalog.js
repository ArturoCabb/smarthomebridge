import { LightDevice } from "./LightDevice.js";
/**
 * Lista de dispositivos del puente.
 *
 * Por ahora es estática (para pruebas). Más adelante esta función puede leerlos
 * de un archivo de configuración, una base de datos o la API de cada marca;
 * el resto del código no tiene que cambiar.
 *
 * Para agregar un dispositivo: añade una línea aquí con un `id` nuevo y único.
 */
export function createDevices() {
    return [
        new LightDevice({ id: "foco-prueba-1", name: "Foco de prueba" }),
    ];
}
//# sourceMappingURL=catalog.js.map