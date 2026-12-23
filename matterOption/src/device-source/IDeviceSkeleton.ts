export interface IDeviceSkelet<T> {
    device_id: string;
    device_name: string;
    model: string;
    brand: string;
    device_type: string;

    getState(): Promise<void>;
    sendCommand(command: T): Promise<string>;
}