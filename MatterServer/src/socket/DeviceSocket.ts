import { WebSocketServer, WebSocket } from "ws";
import type { IDeviceSkeleton } from "../device-source/IDeviceSkeleton.js";

export interface SocketDevice {
    device: IDeviceSkeleton;
    execute(command: unknown): Promise<void>;
}

export class DeviceSocket {
    private readonly devices = new Map<string, SocketDevice>();
    private readonly server: WebSocketServer;

    constructor(port: number, token?: string, host = token ? "0.0.0.0" : "127.0.0.1") {
        if (!token && host !== "127.0.0.1") {
            console.warn(`WebSocket abierto en ${host} sin token: cualquiera en la red puede controlar tus aparatos`);
        }
        this.server = new WebSocketServer({
            port,
            host,
            verifyClient: ({ req }: { req: { headers: { authorization?: string } } }) =>
                !token || req.headers.authorization === `Bearer ${token}`,
        });
        this.server.on("connection", client => {
            for (const { device } of this.devices.values()) {
                client.send(JSON.stringify({ type: "state", device }));
            }
            client.on("message", data => void this.onMessage(client, data.toString()));
        });
        console.log(`WebSocket escuchando en ${host}:${port}`);
    }

    register(entry: SocketDevice) {
        this.devices.set(entry.device.id, entry);
    }

    broadcast(device: IDeviceSkeleton) {
        const message = JSON.stringify({ type: "state", device });
        for (const client of this.server.clients) {
            if (client.readyState === WebSocket.OPEN) client.send(message);
        }
    }

    private async onMessage(client: WebSocket, text: string) {
        try {
            const { deviceId, command } = JSON.parse(text);
            const entry = this.devices.get(deviceId);
            if (!entry) throw new Error(`No existe el deviceId: ${deviceId}`);
            await entry.execute(command);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            client.send(JSON.stringify({ type: "error", message }));
        }
    }
}