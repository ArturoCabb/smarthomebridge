export interface IConnector {
    getDevices(): Promise<string>;
    connect(): void;
    sendInstruction(comand: string): Promise<void>;
    getDeviceStatus(): Promise<void>;
}