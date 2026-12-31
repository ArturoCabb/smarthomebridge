using System.Collections.Concurrent;
using System.Linq;
using HomeBridgeMatterPaletaDeComandos.Devices;
using Microsoft.CommandPalette.Extensions;
using Microsoft.CommandPalette.Extensions.Toolkit;

namespace HomeBridgeMatterPaletaDeComandos.Pages
{
    /// <summary>Lista de aparatos con panel de detalle.</summary>
    internal sealed partial class SmartHomePage : ListPage
    {
        private readonly SmartHomeClient _client;
        private readonly ConcurrentDictionary<string, DevicePage> _pages = new();

        public SmartHomePage(SettingsManager settings)
        {
            Icon = IconHelpers.FromRelativePath("Assets\\StoreLogo.png");
            Title = "SmartHome";
            Name = "Abrir";
            PlaceholderText = "Buscar aparatos";
            ShowDetails = true;
            var empty = new CommandItem(settings.Settings.SettingsPage) { Title = "Sin conexión con el puente" };
            void ShowAddress() => empty.Subtitle = $"Reintentando en {settings.BridgeUri.Authority} · Enter para cambiarlo";
            ShowAddress();
            EmptyContent = empty;

            _client = new SmartHomeClient(() => settings.BridgeUri, () => settings.Token);
            settings.Settings.SettingsChanged += (_, _) =>
            {
                ShowAddress();
                _client.Reconnect();
            };
            _client.Cleared += () =>
            {
                RaiseItemsChanged();
                foreach (var page in _pages.Values) page.Refresh();
            };
            _client.Updated += (previous, current) =>
            {
                if (previous is not null && DeviceKinds.For(current).Alert(previous, current) is { } alert)
                    Notifications.Show(current.Name, alert);

                RaiseItemsChanged();
                foreach (var page in _pages.Values) page.Refresh();
            };
            _client.Error += message => new ToastStatusMessage(message).Show();
        }

        public override IListItem[] GetItems() => _client.Devices.Values
            .OrderBy(d => d.Name)
            .Select(Item)
            .ToArray();

        private IListItem Item(Device d)
        {
            var kind = DeviceKinds.For(d);
            var state = kind.State(d);
            var item = new ListItem(_pages.GetOrAdd(d.Id, id => new DevicePage(_client, id)))
            {
                Title = d.Name,
                Icon = kind.Icon(d),
                Tags = [new Tag(state) { Foreground = Format.Tag(kind.Color(d)) }, new Tag($"{d.Brand} {d.Type}".Trim())],
                MoreCommands = kind.Actions(_client, d)
                    .Where(a => a.Enabled)
                    .Select(a => (IContextItem)new CommandContextItem(a.Command) { Title = a.Title, Icon = a.Icon })
                    .ToArray(),
            };

            var details = new Details
            {
                Title = d.Name,
                Metadata = [
                    Row("Estado", state),
                    .. kind.Fields(d).Select(f => f.Color is null ? Row(f.Label, f.Value) : ColorRow(f.Label, f.Value, f.Color)),
                    Row("Marca", d.Brand),
                    Row("Tipo", d.Type),
                    Row("Modelo", d.Model),
                    Row("Id", d.Id),
                ],
            };
            if (kind.Hero(d) is { } hero) details.HeroImage = hero;
            item.Details = details;
            return item;
        }

        // el panel solo admite color en las etiquetas
        private static DetailsElement ColorRow(string key, string value, string color) =>
            new() { Key = key, Data = new DetailsTags { Tags = [new Tag(value) { Foreground = Format.Tag(color) }] } };

        private static DetailsElement Row(string key, string value) =>
            new() { Key = key, Data = new DetailsLink { Text = value } };
    }
}
