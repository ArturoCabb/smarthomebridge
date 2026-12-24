export interface IComunication<T> {
    connect(): Promise<void>;
    getSchema(): Promise<string>;
    getDeviceState(): Promise<string>;
    sendCommand(): Promise<string>;
    getDevicesList(): Promise<Array<T>>;
}