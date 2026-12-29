export interface IComunication {
    connect(): Promise<void>;
    getSchema(deviceId: string): Promise<unknown>;
    getDeviceState(deviceId: string): Promise<unknown>;
    getEnergyUsage(deviceId: string): Promise<unknown>
    sendCommand(deviceId:string, command: unknown): Promise<void>;
    getDevicesList(): Promise<unknown>;
}