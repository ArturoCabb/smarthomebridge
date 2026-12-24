import { IComunication } from "../IComunication.js";

export class LGComunication<T> implements IComunication<T> {
    private baseUrl: string;
    private country: string
    private accessToken: string;
    private meessageId: string;
    private clientId: string;
    private header: object;

    https = require('follow-redirects').https;
    fs = require('fs');
    /**
     * Crea la conexión con LG ThinQ pasando el token
     * la url de acuerdo al país de origen,
     * el message id,
     * el pais de origen
     * y el ciente id
     */
    constructor(baseUrl: string, country: string, accessToken: string, meessageId: string, clientId: string) {
        this.baseUrl = baseUrl.replace(/\/+$/, "");
        this.country = country;
        this.accessToken = accessToken;
        this.meessageId = meessageId;
        this.clientId = clientId;
        this.header = {
            'Authorization': 'Bearer ' + this.accessToken,
            'x-message-id': this.meessageId,
            'x-country': country,
            'x-client-id': this.clientId,
            'x-api-key': 'v6GFvkweNo7DK7yD3ylIZ9w52aKBU0eJ7wLXkSR3'
        }
    }
    connect(): Promise<void> {
        throw new Error("El método no está implementado.");
    }
    getSchema(): Promise<string> {
        throw new Error("El método no está implementado.");
    }
    getDeviceState(): Promise<string> {
        throw new Error("El método no está implementado.");
    }
    sendCommand(): Promise<string> {
        throw new Error("El método no está implementado.");
    }
    getDevicesList(): Promise<T[]> {
        const options = this.header
        var req = this.https.request(options, function (res) {
            var chunks = [];
            res.on("data", function (chunk) {
                chunks.push(chunk);
            });
            res.on("end", function (chunk) {
                var body = Buffer.concat(chunks);
                console.log(body.toString());
            });
            res.on("error", function (error) {
                console.error(error);
            });
        });
        req.end();
    }
}