import { IComunication } from "../IComunication.js";
import { lgDate } from "./LGDate.js";

export interface LGDeviceResponse {
    messageId: string,
    timestamp: string,
    response: LGDevice[]
}

interface LGDevice {
    deviceId: string,
    deviceInfo: {
        deviceType: string,
        modelName: string,
        alias: string,
        reportable: boolean
    }
}

export class LGComunication implements IComunication {
    private baseUrl: string;
    private country: string
    private accessToken: string;
    private meessageId: string;
    private clientId: string;
    private header;

    /**
     * Crea la conexión con LG ThinQ pasando el token
     * la url de acuerdo al país de origen,
     * el message id,
     * el pais de origen
     * y el ciente id
     */
    constructor(baseUrl: string, country: string, accessToken: string, meessageId: string, clientId: string) {
        this.baseUrl = baseUrl.replace(/\/+$/, "");
        this.country = country;
        this.accessToken = accessToken;
        this.meessageId = meessageId;
        this.clientId = clientId;
        this.header = {
            'Authorization': 'Bearer ' + this.accessToken,
            'x-message-id': this.meessageId,
            'x-country': this.country,
            'x-client-id': this.clientId,
            'x-api-key': 'v6GFvkweNo7DK7yD3ylIZ9w52aKBU0eJ7wLXkSR3'
        }
    }

    connect(): Promise<void> {
        throw new Error("El método no está implementado.");
    }

    getSchema(deviceId: string): Promise<unknown> {
        throw new Error("El método no está implementado.");
    }

    async getDeviceState(deviceId: string): Promise<unknown> {
        const response = await fetch(
            `${this.baseUrl}/devices/${deviceId}/state`, {
            method: 'GET',
            headers: this.header,
            signal: AbortSignal.timeout(15000)
        }
        );

        const data = await response.json().catch(() => ({})) as {
            response?: unknown;
            error?: { code: string; message: string };
        };

        if (data.error?.code === "1222") return data;
        if (data.error) throw new Error(`Error LG ${data.error.code}: ${data.error.message}`);

        if (!Array.isArray(data.response)) {
            throw new Error(`Respuesta inválida de LG (HTTP ${response.status})`);
        }
        return data;
    }

    async getEnergyUsage(deviceId: string): Promise<{ usedDate: string; energyUsage: number }[]> {
        const today = new Date();
        const start = new Date();
        start.setDate(start.getDate() - 30); // LG permite hasta 31 días
        const response = await fetch(
            `${this.baseUrl}/devices/energy/${deviceId}/usage?property=energyUsage&period=DAILY&startDate=${lgDate(start)}&endDate=${lgDate(today)}`, {
            method: 'GET',
            headers: this.header,
            signal: AbortSignal.timeout(15000)
        });
        if (!response.ok) {
            throw new Error(`Error LG (HTTP ${response.status}): ${await response.text()}`);
        }

        const data = await response.json();
        const list = data?.response?.result?.dataList;
        if (!Array.isArray(list)) {
            throw new Error(`Respuesta inesperada de LG: ${JSON.stringify(data)}`);
        }
        return list;
    }

    async sendCommand(deviceId: string, command: unknown): Promise<void> {
        const response = await fetch(
            `${this.baseUrl}/devices/${deviceId}/control`, {
            method: 'POST',
            headers: { ...this.header, "Content-Type": "application/json" },
            body: JSON.stringify(command),
            signal: AbortSignal.timeout(15000)
        });
        if (!response.ok) {
            throw new Error(`Error LG (HTTP ${response.status}): ${await response.text()}`);
        }
    }

    async getDevicesList(): Promise<unknown> {
        const response = await fetch(
            `${this.baseUrl}/devices`, {
            method: 'GET',
            headers: this.header,
            signal: AbortSignal.timeout(15000)
        }
        );
        if (!response.ok) {
            throw new Error(`Error HTTP al consultar disspositivos ${await response.text()}`);
        }

        const data = await response.json()

        if (!Array.isArray(data?.response)) {
            throw new Error("Respuesta inválida del servidor LG");
        }
        return data
    }
}