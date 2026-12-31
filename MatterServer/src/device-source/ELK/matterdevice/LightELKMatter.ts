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
    private timer?: NodeJS.Timeout;
    private sending = false;
    private again = false;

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
        const changed = () => this.schedule();
        onOff.onOff$Changed.on(changed);
        levelControl.currentLevel$Changed.on(changed);
        colorControl.currentHue$Changed.on(changed);
        colorControl.currentSaturation$Changed.on(changed);
        colorControl.currentX$Changed.on(changed);
        colorControl.currentY$Changed.on(changed);
        colorControl.colorTemperatureMireds$Changed.on(changed);
    }

    /** Copia el estado del modelo a Matter (por ejemplo, tras un cambio desde la extensión). */
    override async update() {
        // si Home está pidiendo algo, Matter va por delante: no se le pisa
        if (this.timer || this.sending) return;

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

    /** Espera a que los cambios se calmen y los manda juntos. */
    private schedule() {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => void this.sync(), 300);
    }

    private async sync() {
        this.timer = undefined;
        if (this.sending) {
            this.again = true; // llegaron cambios mientras se enviaba
            return;
        }
        const input = this.differences();
        if (Object.keys(input).length === 0) return;

        this.sending = true;
        console.log(`${this.info.name}: Home pide ${JSON.stringify(input)}`);
        try {
            await this.controller.execute(input);
        } catch (error) {
            console.error(`No se pudo cambiar ${this.info.name}:`, error);
        }
        this.sending = false;

        // solo se repite si hubo cambios nuevos; si no, Matter vuelve a lo que sí se envió
        if (this.again) {
            this.again = false;
            this.schedule();
        } else {
            await this.update();
        }
    }

    /** Lo que Matter tiene distinto de la tira. */
    private differences(): Input {
        const { onOff, levelControl } = this.endpoint.state;
        const input: Input = {};
        if (onOff.onOff !== this.light.isOn) input.action = onOff.onOff ? "ON" : "OFF";
        const brightness = Math.round(((levelControl.currentLevel ?? 254) * 100) / 254);
        if (brightness !== this.light.brightness) input.brightness = brightness;
        const color = this.matterColor();
        if (!isClose(color, this.light.color)) input.color = color;
        return input;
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