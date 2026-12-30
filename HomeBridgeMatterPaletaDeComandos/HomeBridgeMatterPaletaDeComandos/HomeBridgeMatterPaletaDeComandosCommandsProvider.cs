// Copyright (c) Microsoft Corporation
// The Microsoft Corporation licenses this file to you under the MIT license.
// See the LICENSE file in the project root for more information.

using Microsoft.CommandPalette.Extensions;
using Microsoft.CommandPalette.Extensions.Toolkit;

namespace HomeBridgeMatterPaletaDeComandos;

public partial class HomeBridgeMatterPaletaDeComandosCommandsProvider : CommandProvider
{
    private readonly ICommandItem[] _commands;
    private readonly SettingsManager _settingsManager = new();

    public HomeBridgeMatterPaletaDeComandosCommandsProvider()
    {
        DisplayName = "Extensión de smarthomebridge para Matter";
        Icon = IconHelpers.FromRelativePath("Assets\\StoreLogo.png");
        _commands = [
            new CommandItem(new Pages.SmartHomePage(_settingsManager))
            {
                Title = DisplayName,
                MoreCommands = [
                    new CommandContextItem(_settingsManager.Settings.SettingsPage),
                    new CommandContextItem(new AnonymousCommand(() => Notifications.Show("Lavadora (prueba)", "Lavado terminado"))
                    {
                        Name = "Probar aviso",
                        Result = CommandResult.KeepOpen(),
                    }),
                ],
            }
        ];

        Settings = _settingsManager.Settings;
    }

    public override ICommandItem[] TopLevelCommands()
    {
        return _commands;
    }
}
