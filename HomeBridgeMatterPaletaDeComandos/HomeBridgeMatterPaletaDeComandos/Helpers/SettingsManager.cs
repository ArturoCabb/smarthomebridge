// Copyright (c) Microsoft Corporation
// The Microsoft Corporation licenses this file to you under the MIT license.
// See the LICENSE file in the project root for more information.

using System;
using System.IO;
using Microsoft.CommandPalette.Extensions.Toolkit;

namespace HomeBridgeMatterPaletaDeComandos;

internal sealed partial class SettingsManager : JsonSettingsManager
{
    private static readonly string _namespace = "HomeBridgeMatterPaletaDeComandos";

    private static string Namespaced(string propertyName) => $"{_namespace}.{propertyName}";

    private const int DefaultPort = 8000;

    private readonly TextSetting _address = new(
        Namespaced("Address"),
        "Dirección del puente",
        "IP o nombre del equipo donde corre el puente, por ejemplo 192.168.1.50",
        "127.0.0.1");

    private readonly TextSetting _port = new(
        Namespaced("Port"),
        "Puerto del puente",
        "Puerto del WebSocket (por defecto 8000)",
        "8000");

    private readonly TextSetting _token = new(
        Namespaced(nameof(Token)),
        "Token del puente",
        "El mismo valor que WS_TOKEN en el puente",
        string.Empty);

    public string? Token => _token.Value;

    /// <summary>ws://dirección:puerto. Tolera espacios, "ws://" o el puerto escrito junto a la dirección.</summary>
    public Uri BridgeUri
    {
        get
        {
            var address = (_address.Value ?? "").Trim();
            var scheme = address.IndexOf("://", StringComparison.Ordinal);
            if (scheme >= 0) address = address[(scheme + 3)..];

            if (!Uri.TryCreate($"ws://{address}", UriKind.Absolute, out var typed)) typed = new Uri("ws://127.0.0.1");
            var port = int.TryParse(_port.Value, out var p) && p is > 0 and <= 65535 ? p : DefaultPort;

            return new UriBuilder("ws", typed.Host, typed.IsDefaultPort ? port : typed.Port).Uri;
        }
    }

    // TODO: Add your settings here. For example:
    // private readonly ToggleSetting _myToggle = new(
    //     Namespaced(nameof(MyToggle)),
    //     "My toggle setting",
    //     "Description of my toggle setting",
    //     false);

    // TODO: Add accessors for each setting. For example:
    // public bool MyToggle => _myToggle.Value;

    internal static string SettingsJsonPath()
    {
        var directory = Utilities.BaseSettingsPath("HomeBridgeMatterPaletaDeComandos");
        Directory.CreateDirectory(directory);

        return Path.Combine(directory, "settings.json");
    }

    public SettingsManager()
    {
        FilePath = SettingsJsonPath();

        // TODO: Register your settings here. For example:
        // Settings.Add(_myToggle);

        Settings.Add(_address);
        Settings.Add(_port);
        Settings.Add(_token);

        // Load settings from file upon initialization
        LoadSettings();

        Settings.SettingsChanged += (_, _) => SaveSettings();
    }
}
