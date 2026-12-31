import { Endpoint, Environment, ServerNode, StorageService, Time, VendorId } from "@matter/main";
import { AggregatorEndpoint } from "@matter/main/endpoints/aggregator";
import { createBluetooth } from "node-ble";
import { LGComunication } from "./device-source/LG/LGComunication.js";
import { Washer } from "./device-source/LG/devices/Washer.js";
import { WasherLGMatter } from "./device-source/LG/matterdevice/WasherLGMatter.js";
import { DeviceSocket } from "./socket/DeviceSocket.js";
import { LGWasherController } from "./device-source/LG/controller/LGWasherController.js";
import { BluetoothScanner } from "./socket/BluetoothScanner.js";
import { BluetoothComunication } from "./device-source/Bluetooth/BluetoothComunication.js";
import { LightStrip } from "./device-source/ELK/devices/LightStrip.js";
import { ELKLightController } from "./device-source/ELK/controller/ELKLightController.js";
import { LightELKMatter } from "./device-source/ELK/matterdevice/LightELKMatter.js";
/**
 * Puente Matter: crea el nodo + el endpoint Aggregator (puente) y le agrega
 * los dispositivos definidos en devices/catalog.ts.
 */
const { deviceName, vendorName, passcode, discriminator, vendorId, productName, productId, port, uniqueId } = await getConfiguration();
const server = await ServerNode.create({
    id: "myMatterLink",
    network: { port, },
    commissioning: { passcode, discriminator, },
    productDescription: { name: deviceName, deviceType: AggregatorEndpoint.deviceType, },
    basicInformation: {
        vendorName,
        vendorId: VendorId(vendorId),
        nodeLabel: productName,
        productName,
        productLabel: productName,
        productId,
        serialNumber: `matterjs-${uniqueId}`,
        uniqueId,
    },
});
// El endpoint Aggregator es lo que convierte al nodo en un "puente" (bridge).
// Los dispositivos puenteados se agregan como hijos de este endpoint.
const aggregator = new Endpoint(AggregatorEndpoint, { id: "aggregator" });
await server.add(aggregator);
var devicesList = [];
const controllers = [];
const socket = new DeviceSocket(8000);
await addLights();
var com = new LGComunication(process.env.LG_URL ?? "https://api-aic.lgthinq.com", "MX", process.env.LG_TOKEN ?? "Falta LG_TOKEN", "XawCXQRoT0unkLyNszc3aw", process.env.LG_USER ?? "homebridge-matter-1");
// Listo
var lgDevice = await getDevices();
for (const d of lgDevice.response) {
    if (d.deviceInfo.deviceType.includes("DEVICE_WASHER")) {
        var washer = new Washer(d.deviceInfo.alias, d.deviceInfo.modelName, d.deviceId);
        try {
            console.log("Energía:", await com.getEnergyUsage(washer.device_id).catch(e => e.message));
            washer.update(await com.getDeviceState(washer.device_id));
        }
        catch (error) {
            washer.online = false; // la consulta periódica la actualizará
            console.error(`Sin estado inicial de ${washer.device_name}:`, error);
        }
        devicesList.push(washer);
    }
}
for (const dev of devicesList) {
    if (dev instanceof Washer) {
        const controller = new LGWasherController(dev, com);
        const washerMatter = new WasherLGMatter(dev, controller);
        await washerMatter.addTo(aggregator);
        socket.register({ device: dev, execute: command => controller.execute(command) });
        controller.onChange(async () => {
            await washerMatter.update();
            socket.broadcast(dev);
        });
        controllers.push(controller);
        void pollEnergy(controller);
    }
}
controllers.forEach(c => void poll(c));
server.lifecycle.online.on(() => {
    if (!server.lifecycle.isCommissioned) {
        const { qrPairingCode, manualPairingCode } = server.state.commissioning.pairingCodes;
        console.log("\n================ VINCULAR CON APPLE HOME ================");
        console.log(`Código QR:     ${qrPairingCode}  (el QR en ASCII lo imprime matter.js en el log)`);
        console.log(`Código manual: ${manualPairingCode}`);
        console.log("==========================================================\n");
    }
    else {
        console.log("El puente ya está vinculado. Usa --storage-clear para empezar de cero.");
    }
});
server.events.commissioning.commissioned.on(() => console.log("¡Puente vinculado correctamente!"));
// run() arranca el nodo, lo anuncia por mDNS y se queda corriendo hasta que se detenga.
await server.run();
async function addLights() {
    try {
        const { bluetooth } = createBluetooth();
        const adapter = await bluetooth.defaultAdapter();
        const ble = new BluetoothComunication(adapter);
        const scanner = new BluetoothScanner(adapter, process.env.BLE_DEVICES ?? "");
        for (const found of await scanner.scan()) {
            const light = new LightStrip(found);
            const controller = new ELKLightController(light, ble);
            const matter = new LightELKMatter(light, controller);
            await matter.addTo(aggregator);
            socket.register({ device: light, execute: command => controller.execute(command) });
            controller.onChange(async () => {
                await matter.update();
                socket.broadcast(light);
            });
            socket.broadcast(light);
        }
    }
    catch (error) {
        console.error("Bluetooth no disponible:", error);
    }
}
async function poll(c) {
    try {
        await c.refresh();
    }
    catch (error) {
        console.error(`Error consultando ${c.deviceId}:`, error);
    }
    finally {
        setTimeout(() => void poll(c), 10_000);
    }
}
// junto a poll()
async function getDevices() {
    for (;;) {
        try {
            return await com.getDevicesList();
        }
        catch (error) {
            console.error("LG no responde, reintento en 30 s:", error);
            await new Promise(resolve => setTimeout(resolve, 30_000));
        }
    }
}
async function pollEnergy(c) {
    try {
        await c.refreshEnergy();
        console.log(`Energía del mes: ${c.washer.energyMonthWh} Wh`);
    }
    catch (error) {
        console.error(`Sin datos de energía de ${c.deviceId}:`, error);
    }
    finally {
        setTimeout(() => void pollEnergy(c), 60 * 60_000);
    }
}
/*********************************************************************************************************
 * Configuración
 *********************************************************************************************************/
async function getConfiguration() {
    const environment = Environment.default;
    const storageService = environment.get(StorageService);
    console.log(`Storage location: ${storageService.location} (Directory)`);
    console.log('Usa "--storage-path=NOMBRE" para otro almacenamiento, o "--storage-clear" para empezar limpio.');
    const storageManager = await storageService.open("device");
    const deviceStorage = storageManager.createContext("data");
    const deviceName = environment.vars.string("devicename") ?? (await deviceStorage.get("devicename", "Matter Arturo's home bridge"));
    const vendorName = "arturocabb";
    const productName = "SmartHome Bridge";
    const passcode = environment.vars.number("passcode") ?? (await deviceStorage.get("passcode", 20202021));
    const discriminator = environment.vars.number("discriminator") ?? (await deviceStorage.get("discriminator", 3840));
    // 0xFFF1 / 0x8000 son IDs de prueba: Apple Home los acepta mostrando "accesorio no certificado".
    const vendorId = environment.vars.number("vendorid") ?? (await deviceStorage.get("vendorid", 0xfff1));
    const productId = environment.vars.number("productid") ?? (await deviceStorage.get("productid", 0x8000));
    const port = environment.vars.number("port") ?? 5540;
    const uniqueId = environment.vars.string("uniqueid") ?? (await deviceStorage.get("uniqueid", Time.nowMs.toString()));
    // Guardar para mantener los mismos datos en cada reinicio
    await deviceStorage.set({
        passcode,
        discriminator,
        vendorid: vendorId,
        productid: productId,
        uniqueid: uniqueId,
    });
    await storageManager.close();
    return { deviceName, vendorName, passcode, discriminator, vendorId, productName, productId, port, uniqueId };
}
//# sourceMappingURL=index.js.map