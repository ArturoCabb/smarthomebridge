import { Logger } from "@matter/main";
import { ElectricalEnergyMeasurementServer, ElectricalPowerMeasurementServer } from "@matter/main/behaviors";
import { ElectricalEnergyMeasurement, ElectricalPowerMeasurement } from "@matter/main/clusters";
import { MeasurementType } from "@matter/main/types";
import type { Json } from "../types.js";

const log = Logger.get("energy");

/**
 * Medicion electrica (Matter 1.3): potencia instantanea + energia acumulada.
 * Es lo que la vista de Energia de Apple Home (iOS/tvOS 27) lee de los enchufes.
 *
 * Unidades de Matter: mW, mV, mA, mHz y mWh (enteros). La API MQTT de matterlink usa unidades humanas
 * (W, V, A, Hz, kWh) y aqui se convierte.
 */
export const PowerMeasurementServer = ElectricalPowerMeasurementServer.with(
    ElectricalPowerMeasurement.Feature.AlternatingCurrent,
);

export const EnergyMeasurementServer = ElectricalEnergyMeasurementServer.with(
    ElectricalEnergyMeasurement.Feature.ImportedEnergy,
    ElectricalEnergyMeasurement.Feature.CumulativeEnergy,
);

// Precision declarada. No conocemos la de tu dispositivo real: se declara el rango completo con error
// maximo de 1 unidad (igual que el ejemplo oficial de matter.js). Ajustalo si tu medidor lo documenta.
const accuracyDetails = {
    measured: true,
    minMeasuredValue: Number.MIN_SAFE_INTEGER,
    maxMeasuredValue: Number.MAX_SAFE_INTEGER,
    accuracyRanges: [{ rangeMin: Number.MIN_SAFE_INTEGER, rangeMax: Number.MAX_SAFE_INTEGER, fixedMax: 1 }],
};

/** Valores iniciales de los clusters de medicion, para pasarlos al crear el endpoint. */
export const measurementDefaults = {
    electricalPowerMeasurement: {
        activePower: 0,
        activeCurrent: 0,
        voltage: 0,
        frequency: 0,
        powerMode: ElectricalPowerMeasurement.PowerMode.Ac,
        accuracy: [
            { measurementType: MeasurementType.ActivePower, ...accuracyDetails },
            { measurementType: MeasurementType.ActiveCurrent, ...accuracyDetails },
            { measurementType: MeasurementType.Voltage, ...accuracyDetails },
            { measurementType: MeasurementType.Frequency, ...accuracyDetails },
        ],
        numberOfMeasurementTypes: 4,
    },
    electricalEnergyMeasurement: {
        accuracy: { measurementType: MeasurementType.ElectricalEnergy, ...accuracyDetails },
    },
};

/** Lo minimo que necesitamos de un Endpoint con los servers de medicion instalados. */
interface MeasuredEndpoint {
    readonly id: string;
    // biome-ignore lint/suspicious/noExplicitAny: solo se lee para el log de diagnostico
    readonly state: any;
    // biome-ignore lint/suspicious/noExplicitAny: el tipo exacto depende de cada device type
    set(values: any): Promise<unknown>;
    // biome-ignore lint/suspicious/noExplicitAny: idem
    act<R>(fn: (agent: any) => R): Promise<R>;
}

const finite = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/**
 * Aplica las claves de medicion presentes en `state`; las que no vengan se dejan como estaban.
 *   power_w, voltage_v, current_a, frequency_hz -> instantaneas
 *   energy_kwh                                   -> total acumulado (monotono creciente)
 */
export async function applyMeasurements(endpoint: MeasuredEndpoint, state: Json) {
    const power = finite(state.power_w);
    const voltage = finite(state.voltage_v);
    const current = finite(state.current_a);
    const frequency = finite(state.frequency_hz);
    const energy = finite(state.energy_kwh);

    const instantaneous: Record<string, number> = {};
    if (power !== undefined) instantaneous.activePower = Math.round(power * 1000);
    if (voltage !== undefined) instantaneous.voltage = Math.round(voltage * 1000);
    if (current !== undefined) instantaneous.activeCurrent = Math.round(current * 1000);
    if (frequency !== undefined) instantaneous.frequency = Math.round(frequency * 1000);
    if (Object.keys(instantaneous).length) {
        await endpoint.set({ electricalPowerMeasurement: instantaneous });
    }

    if (energy !== undefined) {
        // setMeasurement (en vez de set) para que matter.js emita tambien los eventos de energia
        await endpoint.act(agent =>
            agent.get(ElectricalEnergyMeasurementServer).setMeasurement({
                cumulativeEnergy: { imported: { energy: Math.round(energy * 1_000_000) } }, // kWh -> mWh
            }),
        );
    }

    // Lectura de vuelta del estado real del endpoint (unidades Matter), util para depurar.
    const p = endpoint.state.electricalPowerMeasurement;
    const e = endpoint.state.electricalEnergyMeasurement;
    log.debug(
        `${endpoint.id}: activePower=${p?.activePower}mW voltage=${p?.voltage}mV activeCurrent=${p?.activeCurrent}mA ` +
            `frequency=${p?.frequency}mHz cumulativeEnergyImported=${e?.cumulativeEnergyImported?.energy}mWh`,
    );
}
