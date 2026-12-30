import { createHash } from "node:crypto";
import { Endpoint } from "@matter/main";
import { BridgedDeviceBasicInformationServer } from "@matter/main/behaviors/bridged-device-basic-information";
import { ColorControlServer } from "@matter/main/behaviors/color-control";
import { ColorControl } from "@matter/main/clusters/color-control";
import { ExtendedColorLightDevice } from "@matter/main/devices/extended-color-light";

import { MatterBridgedDevice } from "../../MatterBridgedDevice.js";
import type { IDeviceController, Input } from "../../IDeviceController.js";
import type { LightStrip } from "../devices/LightStrip.js";
import { fromHueSaturation, fromMireds, fromXy, Rgb, toHueSaturation } from "./Color.js";

const LightNode = ExtendedColorLightDevice.with(
    BridgedDeviceBasicInformationServer,
    ColorControlServer.with("HueSaturation", "Xy", "ColorTemperature"),
);

export class LightELKMatter extends MatterBridgedDevice {
    readonly endpoint: Endpoint<typeof LightNode>;
    private colorTimer?: NodeJS.Timeout;

    constructor(private readonly light: LightStrip, private readonly controller: IDeviceController) {
        const id = createHash("md5").update(light.id).digest("hex"); // 32 caracteres
        super({ id, name: light.device_name.slice(0, 32), serial_number: light.device_id.slice(0, 32) });

        this.endpoint = new Endpoint(LightNode, {
            id,
            bridgedDeviceBasicInformation: this.bridgedBasicInformation(),
            levelControl: { currentLevel: 254 },
            colorControl: {
                colorMode: ColorControl.ColorMode.CurrentHueAndCurrentSaturation,
                colorTempPhysicalMinMireds: 153, // 6500 K
                colorTempPhysicalMaxMireds: 500, // 2000 K
                coupleColorTempToLevelMinMireds: 153,
                startUpColorTemperatureMireds: null,
                colorTemperatureMireds: 250,
            },
        });
    }

    protected bind() {
        const { onOff, levelControl, colorControl } = this.endpoint.events;

        // si el valor ya es el del modelo, lo puso update(): no es una orden
        onOff.onOff$Changed.on(on => {
            if (on !== this.light.isOn) this.send({ action: on ? "ON" : "OFF" });
        });
        levelControl.currentLevel$Changed.on(level => {
            const brightness = Math.round(((level ?? 254) * 100) / 254);
            if (brightness !== this.light.brightness) this.send({ brightness });
        });

        // tono y saturación llegan por separado: se espera un momento y se manda un solo color
        const later = () => {
            clearTimeout(this.colorTimer);
            this.colorTimer = setTimeout(() => this.sendColor(), 150);
        };
        colorControl.currentHue$Changed.on(later);
        colorControl.currentSaturation$Changed.on(later);
        colorControl.currentX$Changed.on(later);
        colorControl.currentY$Changed.on(later);
        colorControl.colorTemperatureMireds$Changed.on(later);
    }

    /** Copia el estado del modelo a Matter (por ejemplo, tras un cambio desde la extensión). */
    override async update() {
        // "reachable" no se toca: sin respuesta, Apple Home no dejaría reintentar
        const changes = {
            onOff: { onOff: this.light.isOn },
            levelControl: { currentLevel: Math.max(1, Math.round((this.light.brightness * 254) / 100)) },
        };
        if (isClose(this.matterColor(), this.light.color)) return this.endpoint.set(changes);

        const { hue, saturation } = toHueSaturation(this.light.color);
        await this.endpoint.set({
            ...changes,
            colorControl: {
                colorMode: ColorControl.ColorMode.CurrentHueAndCurrentSaturation,
                currentHue: hue,
                currentSaturation: saturation,
            },
        });
    }

    /** El color que Matter tiene ahora, según cómo se eligió. */
    private matterColor(): Rgb {
        const c = this.endpoint.state.colorControl;
        switch (c.colorMode) {
            case ColorControl.ColorMode.CurrentXAndCurrentY: return fromXy(c.currentX, c.currentY);
            case ColorControl.ColorMode.ColorTemperatureMireds: return fromMireds(c.colorTemperatureMireds);
            default: return fromHueSaturation(c.currentHue, c.currentSaturation);
        }
    }

    private sendColor() {
        const color = this.matterColor();
        if (!isClose(color, this.light.color)) this.send({ color });
    }

    private send(input: Input) {
        void this.controller.execute(input).catch(async error => {
            console.error(`No se pudo cambiar ${this.info.name}:`, error);
            await this.update(); // volver a lo último que sí se envió
        });
    }
}

/** Compara solo el color (la intensidad la lleva el brillo), con margen por el redondeo. */
function isClose(a: Rgb, b: Rgb): boolean {
    const full = ({ r, g, b }: Rgb) => {
        const max = Math.max(r, g, b) || 1;
        return [r, g, b].map(v => (v * 255) / max);
    };
    const other = full(b);
    return full(a).every((v, i) => Math.abs(v - other[i]) <= 6);
}