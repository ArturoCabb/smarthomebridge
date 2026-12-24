import { IConnector } from "../IConnector.js";

export class Connector implements IConnector {
    baseUrl: string;
    accessToken: string;
    meessageId: string;
    clientId: string;
    header: object;
    /**
     *
     */
    constructor(baseUrl: string, accessToken: string, meessageId: string, clientId: string) {
        this.baseUrl = baseUrl;
        this.accessToken = accessToken;
        this.meessageId = meessageId;
        this.clientId = clientId;
        this.header = {
            'Authorization': 'Bearer ' + this.accessToken,
            'x-message-id': this.meessageId,
            'x-country': 'MX',
            'x-client-id': this.clientId,
            'x-api-key': 'v6GFvkweNo7DK7yD3ylIZ9w52aKBU0eJ7wLXkSR3'
        }
    }
    getDevices(): Promise<string> {
        throw new Error("Method not implemented.");
    }
    connect(): void {
        throw new Error("Method not implemented.");
    }
    sendInstruction(comand: string): Promise<void> {
        throw new Error("Method not implemented.");
    }
    getDeviceStatus(): Promise<void> {
        throw new Error("Method not implemented.");
    }
}