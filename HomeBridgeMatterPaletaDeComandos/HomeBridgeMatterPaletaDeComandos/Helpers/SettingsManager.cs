// Copyright (c) Microsoft Corporation
// The Microsoft Corporation licenses this file to you under the MIT license.
// See the LICENSE file in the project root for more information.

using System.IO;
using Microsoft.CommandPalette.Extensions.Toolkit;

namespace HomeBridgeMatterPaletaDeComandos;

internal sealed partial class SettingsManager : JsonSettingsManager
{
    private static readonly string _namespace = "HomeBridgeMatterPaletaDeComandos";

    private static string Namespaced(string propertyName) => $"{_namespace}.{propertyName}";

    private readonly TextSetting _token = new(
        Namespaced(nameof(Token)),
        "Token del puente",
        "El mismo valor que WS_TOKEN en el puente",
        string.Empty);

    public string? Token => _token.Value;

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

        Settings.Add(_token);

        // Load settings from file upon initialization
        LoadSettings();

        Settings.SettingsChanged += (_, _) => SaveSettings();
    }
}
