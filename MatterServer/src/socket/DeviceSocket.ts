import { WebSocketServer, WebSocket } from "ws";
import type { IDeviceSkeleton } from "../device-source/IDeviceSkeleton.js";

export interface SocketDevice {
    device: IDeviceSkeleton;
    execute(command: unknown): Promise<void>;
}

export class DeviceSocket {
    private readonly devices = new Map<string, SocketDevice>();
    private readonly server: WebSocketServer;

    constructor(port: number) {
        this.server = new WebSocketServer({ host: "127.0.0.1", port });
        this.server.on("connection", client => {
            for (const { device } of this.devices.values()) {
                client.send(JSON.stringify({ type: "state", device}))
            }
            client.on("message", data => void this.onMessage(client, data.toString()));
        });
    }

    register(entry: SocketDevice) {
        this.devices.set(entry.device.device_id, entry);
    }

    broadcast(device: IDeviceSkeleton) {
        const message = JSON.stringify({ type: "state", device});
        for (const client of this.server.clients) {
            if (client.readyState === WebSocket.OPEN) client.send(message);
        }
    }

    private async onMessage(client:WebSocket, text: string) {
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