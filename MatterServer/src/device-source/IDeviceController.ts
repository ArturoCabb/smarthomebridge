export type Input = {
    action?: string;
    delayHour?: number;
    color?: { r: number; g: number; b: number };
    brightness?: number;
    effect?: number;
    effectSpeed?: number;
};

export interface IDeviceController {
    readonly deviceId: string;
    refresh(): Promise<void>;
    execute(input: Input): Promise<void>;
    snapshot(): object;
    onChange(listener: () => unknown): void;
}