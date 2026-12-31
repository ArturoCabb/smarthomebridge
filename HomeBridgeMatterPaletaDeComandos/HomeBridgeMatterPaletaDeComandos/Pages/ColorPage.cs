using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.Json.Nodes;
using Microsoft.CommandPalette.Extensions;
using Microsoft.CommandPalette.Extensions.Toolkit;

namespace HomeBridgeMatterPaletaDeComandos.Pages
{
    /// <summary>Muestrario de colores. Escribiendo un código como #FF8800 se usa cualquier otro.</summary>
    internal sealed partial class ColorPage : DynamicListPage
    {
        private static readonly (string Name, string Hex)[] Colors =
        [
            ("Rojo", "#FF0000"), ("Naranja", "#FF6000"), ("Ámbar", "#FFA000"), ("Amarillo", "#FFFF00"),
            ("Lima", "#80FF00"), ("Verde", "#00FF00"), ("Turquesa", "#00FF80"), ("Cian", "#00FFFF"),
            ("Celeste", "#0080FF"), ("Azul", "#0000FF"), ("Morado", "#8000FF"), ("Magenta", "#FF00FF"),
            ("Rosa", "#FF0060"), ("Blanco", "#FFFFFF"), ("Blanco cálido", "#FFB060"),
        ];

        private readonly SmartHomeClient _client;
        private readonly string _id;

        public ColorPage(SmartHomeClient client, string id)
        {
            _client = client;
            _id = id;
            Icon = Icons.Palette;
            Title = "Colores";
            Name = "Elegir color";
            PlaceholderText = "Busca un color o escribe un código: #FF8800";
            GridProperties = new GalleryGridLayout { ShowTitle = true, ShowSubtitle = true };
        }

        public override void UpdateSearchText(string oldSearch, string newSearch) => RaiseItemsChanged();

        public override IListItem[] GetItems()
        {
            var search = (SearchText ?? "").Trim();
            var items = Colors
                .Where(c => c.Name.Contains(search, StringComparison.CurrentCultureIgnoreCase))
                .Select(c => Item(c.Name, c.Hex))
                .ToList();

            var code = search.TrimStart('#');
            if (code.Length == 6 && int.TryParse(code, NumberStyles.HexNumber, CultureInfo.InvariantCulture, out _))
                items.Insert(0, Item("Usar este color", "#" + code.ToUpperInvariant()));

            return [.. items];
        }

        private IListItem Item(string name, string hex)
        {
            int Channel(int start) => Convert.ToInt32(hex.Substring(start, 2), 16);
            var send = new SendCommand(name, () => _client.SendAsync(_id, new JsonObject
            {
                ["color"] = new JsonObject { ["r"] = Channel(1), ["g"] = Channel(3), ["b"] = Channel(5) },
            }));
            return new ListItem(send) { Title = name, Subtitle = hex, Icon = Icons.Swatch(hex) };
        }
    }
}
