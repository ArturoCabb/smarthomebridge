export interface IDeviceSkeleton {
    device_id: string;
    device_name: string;
    model: string;
    brand: string;
    device_type: string;

    operationCommand(command: unknown): unknown;
}