using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using HomeBridgeMatterPaletaDeComandos.Pages;
using Microsoft.CommandPalette.Extensions.Toolkit;

namespace HomeBridgeMatterPaletaDeComandos.Devices
{
    /// <summary>Tira LED Bluetooth ELK-BLEDOM.</summary>
    internal sealed class ElkLightStrip : IDeviceKind
    {
        /// <summary>Efectos que la tira trae de fábrica, con su código.</summary>
        public static readonly (int Code, string Name)[] Effects =
        [
            (0x87, "Salto: rojo, verde, azul"),
            (0x88, "Salto: siete colores"),
            (0x89, "Fundido: rojo, verde, azul"),
            (0x8A, "Fundido: siete colores"),
            (0x92, "Fundido: rojo y verde"),
            (0x93, "Fundido: rojo y azul"),
            (0x94, "Fundido: verde y azul"),
            (0x8B, "Respiración roja"),
            (0x8C, "Respiración verde"),
            (0x8D, "Respiración azul"),
            (0x8E, "Respiración amarilla"),
            (0x8F, "Respiración cian"),
            (0x90, "Respiración magenta"),
            (0x91, "Respiración blanca"),
            (0x95, "Parpadeo: siete colores"),
            (0x96, "Parpadeo rojo"),
            (0x97, "Parpadeo verde"),
            (0x98, "Parpadeo azul"),
            (0x9C, "Parpadeo blanco"),
        ];

        public bool Matches(Device d) =>
            d.Brand.Equals("ELK", StringComparison.OrdinalIgnoreCase) &&
            d.Type.Equals("LightStrip", StringComparison.OrdinalIgnoreCase);

        private static string Hex(Device d)
        {
            if (!d.Data.TryGetProperty("color", out var color) || color.ValueKind != JsonValueKind.Object) return "#FFFFFF";
            int Channel(string name) =>
                color.TryGetProperty(name, out var v) && v.TryGetInt32(out var n) ? Math.Clamp(n, 0, 255) : 255;
            return $"#{Channel("r"):X2}{Channel("g"):X2}{Channel("b"):X2}";
        }

        private static string EffectName(Device d)
        {
            var code = d.Number("effect");
            return Effects.FirstOrDefault(e => e.Code == code).Name ?? "Ninguno";
        }

        public string State(Device d) => !d.Online ? "Sin respuesta" : d.Flag("isOn") ? "Encendida" : "Apagada";

        public string Color(Device d) => d.Online && d.Flag("isOn") ? Hex(d) : Icons.Gray;

        public IconInfo Icon(Device d) => Icons.Strip(Color(d));
        public IconInfo? Hero(Device d) => Icons.Swatch(Color(d));

        public IEnumerable<Field> Fields(Device d) =>
        [
            new("Color", Hex(d), Icons.Swatch(Hex(d))),
            new("Brillo", $"{d.Number("brightness", 100)} %", Icons.Brightness),
            new("Efecto", EffectName(d), Icons.Effects),
        ];

        // no se bloquean los botones sin respuesta: hay que poder reintentar
        public IEnumerable<DeviceAction> Actions(SmartHomeClient client, Device d)
        {
            SendCommand Order(string name, Func<JsonObject> command) =>
                new(name, () => client.SendAsync(d.Id, command()));

            yield return DeviceAction.Make("Encender", "", Icons.Power, Order("Encender", () => new() { ["action"] = "ON" }));
            yield return DeviceAction.Make("Apagar", "", Icons.Stop, Order("Apagar", () => new() { ["action"] = "OFF" }));
            yield return DeviceAction.Make("Colores", "", Icons.Palette, new ColorPage(client, d.Id));
            yield return DeviceAction.Make("Cambiar brillo", "", Icons.Brightness, new BrightnessPage(client, d.Id));
            yield return DeviceAction.Make("Color aleatorio", "", Icons.Shuffle, Order("Color aleatorio", RandomColor));
            yield return DeviceAction.Make("Efectos", "", Icons.Effects, new EffectsPage(client, d.Id));
        }

        /// <summary>Un color vivo: un canal al máximo, uno en cero y el tercero al azar.</summary>
        private static JsonObject RandomColor()
        {
            int[] rgb = [255, 0, Random.Shared.Next(256)];
            Random.Shared.Shuffle(rgb);
            return new() { ["color"] = new JsonObject { ["r"] = rgb[0], ["g"] = rgb[1], ["b"] = rgb[2] } };
        }

        public string? Alert(Device previous, Device current) => null;
    }
}
