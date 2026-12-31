using System.Linq;
using System.Text.Json.Nodes;
using Microsoft.CommandPalette.Extensions;
using Microsoft.CommandPalette.Extensions.Toolkit;

namespace HomeBridgeMatterPaletaDeComandos.Pages
{
    /// <summary>Niveles de brillo. Escribiendo un número de 1 a 100 se usa ese.</summary>
    internal sealed partial class BrightnessPage : DynamicListPage
    {
        private static readonly int[] Levels = [100, 75, 50, 25, 10, 1];

        private readonly SmartHomeClient _client;
        private readonly string _id;

        public BrightnessPage(SmartHomeClient client, string id)
        {
            _client = client;
            _id = id;
            Icon = Icons.Brightness;
            Title = "Brillo";
            Name = "Elegir brillo";
            PlaceholderText = "Elige un nivel o escribe un número de 1 a 100";
        }

        public override void UpdateSearchText(string oldSearch, string newSearch) => RaiseItemsChanged();

        public override IListItem[] GetItems()
        {
            var search = (SearchText ?? "").Trim().TrimEnd('%').Trim();
            if (int.TryParse(search, out var level) && level is >= 1 and <= 100) return [Item(level)];
            return Levels.Select(Item).ToArray();
        }

        private IListItem Item(int level)
        {
            var name = $"Brillo {level} %";
            var send = new SendCommand(name, () => _client.SendAsync(_id, new JsonObject { ["brightness"] = level }));
            return new ListItem(send) { Title = name, Icon = Icons.Brightness };
        }
    }
}
