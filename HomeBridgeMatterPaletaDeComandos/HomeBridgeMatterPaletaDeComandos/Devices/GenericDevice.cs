using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using HomeBridgeMatterPaletaDeComandos.Pages;
using Microsoft.CommandPalette.Extensions.Toolkit;

namespace HomeBridgeMatterPaletaDeComandos.Devices
{
    /// <summary>Aparato que la extension aun no conoce: muestra lo que llegue, sin botones.</summary>
    internal sealed class GenericDevice : IDeviceKind
    {
        private static readonly string[] Common = ["id", "device_id", "device_name", "brand", "device_type", "model", "online"];

        public bool Matches(Device d) => true;
        public string State(Device d) => d.Online ? "Conectado" : "Desconectado";
        public string Color(Device d) => d.Online ? Icons.Blue : Icons.Gray;
        public IconInfo Icon(Device d) => Icons.Unknown;
        public IconInfo? Hero(Device d) => null;

        public IEnumerable<Field> Fields(Device d) => d.Data.EnumerateObject()
            .Where(p => !Common.Contains(p.Name)
                && p.Value.ValueKind is not (JsonValueKind.Object or JsonValueKind.Array or JsonValueKind.Null))
            .Select(p => new Field(p.Name, p.Value.ToString(), Icons.Info));

        public IEnumerable<DeviceAction> Actions(SmartHomeClient client, Device d) => [];
        public string? Alert(Device previous, Device current) => null;
    }
}
