using System.Collections.Generic;
using HomeBridgeMatterPaletaDeComandos.Pages;
using Microsoft.CommandPalette.Extensions.Toolkit;

namespace HomeBridgeMatterPaletaDeComandos.Devices
{
    /// <summary>Un dato del aparato: se ve en el panel y como mosaico.</summary>
    /// <remarks>Con Color (#RRGGBB) el valor se resalta en el panel.</remarks>
    internal sealed record Field(string Label, string Value, IconInfo Icon, string? Color = null);

    /// <summary>Como se pinta y se controla una marca y tipo de aparato.</summary>
    internal interface IDeviceKind
    {
        bool Matches(Device d);
        string State(Device d);
        string Color(Device d);
        IconInfo Icon(Device d);
        IconInfo? Hero(Device d);
        IEnumerable<Field> Fields(Device d);
        IEnumerable<DeviceAction> Actions(SmartHomeClient client, Device d);

        /// <summary>Texto del aviso de Windows al pasar de un estado a otro, o null.</summary>
        string? Alert(Device previous, Device current);
    }

    /// <summary>Aqui se registra cada aparato nuevo. El generico va al final porque acepta todo.</summary>
    internal static class DeviceKinds
    {
        private static readonly IDeviceKind[] All = [new LgWasher(), new ElkLightStrip()];
        private static readonly IDeviceKind Unknown = new GenericDevice();

        public static IDeviceKind For(Device d)
        {
            foreach (var kind in All)
                if (kind.Matches(d)) return kind;
            return Unknown;
        }
    }
}
