import { Endpoint, Environment, StorageContext, StorageService } from "@matter/main";
import { ElectricalEnergyMeasurementServer } from "@matter/main/behaviors/electrical-energy-measurement";
import { PowerTopologyServer } from "@matter/main/behaviors/power-topology";
import { ElectricalSensorEndpoint } from "@matter/main/endpoints/electrical-sensor";
import { MeasurementType } from "@matter/main/types";

const EnergyServer = ElectricalEnergyMeasurementServer.with("ImportedEnergy", "CumulativeEnergy");
const Sensor = ElectricalSensorEndpoint.with(EnergyServer, PowerTopologyServer.with("TreeTopology"));

const MAX = 1_000_000_000_000; // mWh

/**
 * Contador de energía para Matter. LG informa el consumo por día; Matter espera un total
 * que solo suba, así que aquí se acumula y se guarda para que sobreviva a los reinicios.
 */
export class EnergySensor {
    readonly endpoint: Endpoint<typeof Sensor>;
    private storage?: StorageContext;
    private total = 0; // Wh
    private days: Record<string, number> = {}; // lo ya contado de cada día

    constructor(private readonly key: string) {
        this.endpoint = new Endpoint(Sensor, {
            id: "energy",
            electricalEnergyMeasurement: {
                accuracy: {
                    measurementType: MeasurementType.ElectricalEnergy,
                    measured: false, // es el dato de la nube de LG, no un medidor
                    minMeasuredValue: 0,
                    maxMeasuredValue: MAX,
                    accuracyRanges: [{ rangeMin: 0, rangeMax: MAX, fixedMax: 1000 }],
                },
            },
        });
    }

    async addTo(parent: Endpoint) {
        const manager = await Environment.default.get(StorageService).open("energy");
        this.storage = manager.createContext(this.key);
        this.total = await this.storage.get("total", 0);
        this.days = await this.storage.get<Record<string, number>>("days", {});

        await parent.add(this.endpoint);
        await this.publish();
    }

    /** Suma solo lo nuevo de cada día. */
    async add(list: { usedDate: string; energyUsage: number }[]) {
        let changed = false;
        for (const { usedDate, energyUsage } of list) {
            const counted = this.days[usedDate] ?? 0;
            if (energyUsage <= counted) continue;
            this.total += energyUsage - counted;
            this.days[usedDate] = energyUsage;
            changed = true;
        }
        if (!changed) return;

        await this.storage?.set({ total: this.total, days: this.days });
        await this.publish();
    }

    private async publish() {
        await this.endpoint.act(agent => agent.get(EnergyServer).setMeasurement({
            cumulativeEnergy: { imported: { energy: this.total * 1000 } }, // Matter usa mWh
        }));
    }
}