import type { DeviceFactory } from "../types.js";
import { createLight } from "./light.js";
import { createPlug } from "./plug.js";
import { createTemperature } from "./temperature.js";
import { createValve } from "./valve.js";
import { createWasher } from "./washer.js";

/**
 * Catalogo de tipos. Para soportar un tipo nuevo: crea un archivo en esta carpeta
 * (copia light.ts como plantilla) y registralo aqui.
 */
export const deviceTypes: Record<string, DeviceFactory> = {
    light: createLight,
    plug: createPlug,
    temperature: createTemperature,
    valve: createValve,
    washer: createWasher,
};
