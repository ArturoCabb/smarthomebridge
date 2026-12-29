import { Endpoint } from "@matter/main";
import { BridgedDeviceBasicInformationServer } from "@matter/main/behaviors/bridged-device-basic-information";
import { BridgedNodeEndpoint } from "@matter/main/endpoints/bridged-node";
import { OnOffPlugInUnitDevice } from "@matter/main/devices/on-off-plug-in-unit";
import { OccupancySensingServer } from "@matter/main/behaviors/occupancy-sensing";
import { OccupancySensing } from "@matter/main/clusters/occupancy-sensing";
import { OccupancySensorDevice } from "@matter/main/devices/occupancy-sensor";
import { OnOffLightDevice } from "@matter/main/devices/on-off-light";
import { TemperatureSensorDevice } from "@matter/main/devices/temperature-sensor";
import { DimmableLightDevice } from "@matter/main/devices/dimmable-light";

import type { DeviceSocket } from "../socket/DeviceSocket.js"

import { LGComunication } from "../device-source/LG/LGComunication.js"
import type { Washer, WasherOperation } from "../device-source/LG/devices/Washer.js";
import { BridgedDevice } from "./BridgedDevice.js";

const WasherNode = BridgedNodeEndpoint.with(BridgedDeviceBasicInformationServer);
const MotionSensor = OccupancySensorDevice.with(OccupancySensingServer.with("PassiveInfrared"));;

const motionSensor = (id: string) => new Endpoint(MotionSensor, {
    id,
    occupancySensing: {
        occupancy: { occupied: false },
        occupancySensorType: OccupancySensing.OccupancySensorType.Pir,
        occupancySensorTypeBitmap: { pir: true },
    },
});

export class WasherLGMatter extends BridgedDevice {
    readonly endpoint: Endpoint<typeof WasherNode>;
    private readonly power = new Endpoint(OnOffLightDevice, { id: "power" });
    private readonly remaining = new Endpoint(TemperatureSensorDevice, {
        id: "remaining",
        temperatureMeasurement: { measuredValue: null, minMeasuredValue: 0, maxMeasuredValue: 32767 },
    });
    private readonly delay = new Endpoint(DimmableLightDevice, { id: "delay" });
    private readonly rinsing = motionSensor("rinsing");
    private readonly spinning = motionSensor("spinning");

    constructor(private readonly washer: Washer, private readonly com: LGComunication, private readonly socket: DeviceSocket) {
        // el id de LG es demasiado largo para Matter: usamos un hash corto y estable
        const id = washer.device_id.slice(0, 24);
        super({ id, name: washer.device_name.slice(0, 32) });

        this.endpoint = new Endpoint(WasherNode, {
            id,
            bridgedDeviceBasicInformation: this.bridgedBasicInformation(),
        });
    }

    override async addTo(aggregator: Endpoint) {
        await super.addTo(aggregator);          // primero el padre
        await this.endpoint.add(this.power);    // después sus hijos, boton que indica si está encendido
        await this.endpoint.add(this.remaining); // indicador de tiempo
        await this.addButton("start", "START");
        await this.addButton("stop", "STOP");
        await this.addButton("off", "POWER_OFF");
        await this.endpoint.add(this.rinsing);
        await this.endpoint.add(this.spinning);
        await this.endpoint.add(this.delay);
        this.delay.events.onOff.onOff$Changed.on(() => this.readDelay());
        this.delay.events.levelControl.currentLevel$Changed.on(() => this.readDelay());
        this.readDelay();   // recupera el valor guardado tras reiniciar
    }

    protected bind() { }   // por ahora solo informa

    async startPolling(ms = 10_000) {
        try {
            this.washer.update(await this.com.getDeviceState(this.washer.device_id));
            await this.update();
        } catch (error) {
            console.error(`Error consultando ${this.washer.device_name}: `, error);
        } finally {
            setTimeout(() => void this.startPolling(ms), ms);
        }
    }

    /** Copia el estado de la lavadora a Matter */
    async update() {
        const { online, remainingMinutes } = this.washer;
        var running = this.washer.isRunning();
        await this.endpoint.set({ bridgedDeviceBasicInformation: { reachable: online } });
        await this.power.set({ onOff: { onOff: running } });
        await this.remaining.set({
            temperatureMeasurement: {
                measuredValue: online ? Math.min(32767, (running ? remainingMinutes : 0) * 100) : null
            },
        })
        await this.rinsing.set({ occupancySensing: { occupancy: { occupied: this.washer.runState === "RINSING" } } });
        await this.spinning.set({ occupancySensing: { occupancy: { occupied: this.washer.runState === "SPINNING" } } });
        this.socket.broadcast(this.washer);
    }

    private async addButton(id: string, operation: WasherOperation) {
        const button = new Endpoint(OnOffPlugInUnitDevice, { id });
        await this.endpoint.add(button);
        await button.set({ onOff: { onOff: false } });   // nunca arranca presionado

        button.events.onOff.onOff$Changed.on(on => {
            if (!on) return;
            void this.execute(operation)
                .catch(() => { })
                .finally(() =>
                    setTimeout(() => void button.set({ onOff: { onOff: false } }), 1000));
        });
    }

    async execute(operation: WasherOperation) {
        try {
            if (!["START", "STOP", "POWER_OFF"].includes(operation)) {
                throw new Error(`Orden no válida: ${operation}`);
            }
            this.washer.update(await this.com.getDeviceState(this.washer.device_id));
            for (const command of this.washer.operationCommand(operation)) {
                await this.com.sendCommand(this.washer.device_id, command);
            }
            console.log(`Orden enviada: ${operation}`);
        } catch (error) {
            console.error(`No se pudo ejecutar ${operation}:`, error);
            throw error;
        }
    }

    private readDelay() {
        const { onOff, levelControl } = this.delay.state;
        const percent = Math.round(((levelControl.currentLevel ?? 1) * 100) / 254);
        const hours = onOff.onOff ? Math.min(19, percent) : 0;
        this.washer.delayStartCommand(hours);
        console.log(`Retraso elegido: ${hours} h`);
        if (percent > 19) {
            setImmediate(() => void this.delay.set({ levelControl: { currentLevel: Math.round(19 * 254 / 100) } }));
        }
    }
}