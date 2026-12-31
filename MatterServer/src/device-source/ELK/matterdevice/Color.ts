/** Conversiones de los colores de Matter a RGB (0-255). */
export interface Rgb { r: number; g: number; b: number }

const byte = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);

/** Matter da tono y saturación de 0 a 254. */
export function fromHueSaturation(hue: number, saturation: number): Rgb {
    const h = (hue / 254) * 6, s = saturation / 254;
    const channel = (n: number) => {
        const k = (n + h) % 6;
        return byte(1 - s * Math.max(0, Math.min(k, 4 - k, 1)));
    };
    return { r: channel(5), g: channel(3), b: channel(1) };
}

export function toHueSaturation({ r, g, b }: Rgb): { hue: number; saturation: number } {
    const max = Math.max(r, g, b), delta = max - Math.min(r, g, b);
    let h = 0;
    if (delta) h = max === r ? ((g - b) / delta + 6) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
    return { hue: Math.round((h / 6) * 254), saturation: max ? Math.round((delta / max) * 254) : 0 };
}

/** Matter da x e y como enteros sobre 65536. */
export function fromXy(x: number, y: number): Rgb {
    const cx = x / 65536, cy = Math.max(y / 65536, 0.0001);
    const X = cx / cy, Z = (1 - cx - cy) / cy;
    const linear = [
        3.2406 * X - 1.5372 - 0.4986 * Z,
        -0.9689 * X + 1.8758 + 0.0415 * Z,
        0.0557 * X - 0.204 + 1.057 * Z,
    ].map(v => Math.max(0, v));
    const max = Math.max(...linear) || 1;
    const [r, g, b] = linear.map(v => v / max)
        .map(v => byte(v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
    return { r, g, b };
}

/** Blanco cálido o frío. Matter lo da en mireds (1 000 000 / kelvin). */
export function fromMireds(mireds: number): Rgb {
    const t = 10_000 / mireds;
    return {
        r: byte(t <= 66 ? 1 : 1.292936 * (t - 60) ** -0.1332047592),
        g: byte(t <= 66 ? 0.390082 * Math.log(t) - 0.631841 : 1.129891 * (t - 60) ** -0.0755148492),
        b: byte(t >= 66 ? 1 : t <= 19 ? 0 : 0.543207 * Math.log(t - 10) - 1.196254),
    };
}