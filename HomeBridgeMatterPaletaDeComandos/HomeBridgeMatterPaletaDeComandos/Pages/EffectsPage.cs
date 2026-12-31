using System.Linq;
using System.Text.Json.Nodes;
using HomeBridgeMatterPaletaDeComandos.Devices;
using Microsoft.CommandPalette.Extensions;
using Microsoft.CommandPalette.Extensions.Toolkit;

namespace HomeBridgeMatterPaletaDeComandos.Pages
{
    /// <summary>Efectos de fábrica y su velocidad. Para salir de un efecto se elige un color.</summary>
    internal sealed partial class EffectsPage : ListPage
    {
        private readonly SmartHomeClient _client;
        private readonly string _id;

        public EffectsPage(SmartHomeClient client, string id)
        {
            _client = client;
            _id = id;
            Icon = Icons.Effects;
            Title = "Efectos";
            Name = "Elegir efecto";
            PlaceholderText = "Buscar efecto o velocidad";
        }

        public override IListItem[] GetItems() =>
        [
            .. ElkLightStrip.Effects.Select(e => Item(e.Name, "effect", e.Code, "Efectos")),
            Item("Velocidad lenta", "effectSpeed", 10, "Velocidad"),
            Item("Velocidad media", "effectSpeed", 50, "Velocidad"),
            Item("Velocidad rápida", "effectSpeed", 90, "Velocidad"),
        ];

        private IListItem Item(string name, string field, int value, string section)
        {
            var send = new SendCommand(name, () => _client.SendAsync(_id, new JsonObject { [field] = value }));
            return new ListItem(send) { Title = name, Section = section, Icon = Icons.Effects };
        }
    }
}
