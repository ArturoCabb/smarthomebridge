import { WebSocketServer, WebSocket } from "ws";
export class DeviceSocket {
    devices = new Map();
    server;
    constructor(port) {
        this.server = new WebSocketServer({ host: "127.0.0.1", port });
        this.server.on("connection", client => {
            for (const { device } of this.devices.values()) {
                client.send(JSON.stringify({ type: "state", device }));
            }
            client.on("message", data => void this.onMessage(client, data.toString()));
        });
    }
    register(entry) {
        this.devices.set(entry.device.device_id, entry);
    }
    broadcast(device) {
        const message = JSON.stringify({ type: "state", device });
        for (const client of this.server.clients) {
            if (client.readyState === WebSocket.OPEN)
                client.send(message);
        }
    }
    async onMessage(client, text) {
        try {
            const { deviceId, command } = JSON.parse(text);
            const entry = this.devices.get(deviceId);
            if (!entry)
                throw new Error(`No existe el deviceId: ${deviceId}`);
            await entry.execute(command);
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            client.send(JSON.stringify({ type: "error", message }));
        }
    }
}
//# sourceMappingURL=DeviceSocket.js.map