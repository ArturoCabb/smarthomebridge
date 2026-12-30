using System.Collections.Generic;
using System.Linq;
using HomeBridgeMatterPaletaDeComandos.Devices;
using Microsoft.CommandPalette.Extensions;
using Microsoft.CommandPalette.Extensions.Toolkit;

namespace HomeBridgeMatterPaletaDeComandos.Pages
{
    /// <summary>Tablero del aparato: mosaicos de información y botones, con el texto debajo del icono.</summary>
    internal sealed partial class DevicePage : ListPage
    {
        private readonly SmartHomeClient _client;
        private readonly string _id;

        public DevicePage(SmartHomeClient client, string id)
        {
            _client = client;
            _id = id;
            Title = client.Devices.TryGetValue(id, out var d) ? d.Name : "Aparato";
            Name = "Abrir";
            GridProperties = new GalleryGridLayout { ShowTitle = true, ShowSubtitle = true };
        }

        public void Refresh() => RaiseItemsChanged();

        public override IListItem[] GetItems()
        {
            if (!_client.Devices.TryGetValue(_id, out var d)) return [];

            var kind = DeviceKinds.For(d);
            var items = new List<IListItem> { Info(kind.State(d), "Estado", kind.Icon(d)) };
            items.AddRange(kind.Fields(d).Select(f => Info(f.Value, f.Label, f.Icon)));
            items.AddRange(kind.Actions(_client, d).Select(a => new ListItem(a.Command)
            {
                Title = a.Title,
                Subtitle = a.Reason,
                Icon = a.Icon,
            }));

            return [.. items];
        }

        private static ListItem Info(string value, string label, IconInfo icon) =>
            new(new NoOpCommand()) { Title = value, Subtitle = label, Icon = icon };
    }
}
