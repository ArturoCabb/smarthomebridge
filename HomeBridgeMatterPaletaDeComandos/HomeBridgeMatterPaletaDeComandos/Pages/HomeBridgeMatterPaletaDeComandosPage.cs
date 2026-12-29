// Copyright (c) Microsoft Corporation
// The Microsoft Corporation licenses this file to you under the MIT license.
// See the LICENSE file in the project root for more information.

using Microsoft.CommandPalette.Extensions;
using Microsoft.CommandPalette.Extensions.Toolkit;
using System.Diagnostics;

namespace HomeBridgeMatterPaletaDeComandos;

internal sealed partial class HomeBridgeMatterPaletaDeComandosPage : ListPage
{
    public HomeBridgeMatterPaletaDeComandosPage()
    {
        Icon = IconHelpers.FromRelativePath("Assets\\StoreLogo.png");
        Title = "Extensión de smarthomebridge para Matter";
        Name = "Open";
    }

    public override IListItem[] GetItems()
    {
        var command = new OpenUrlCommand("https://learn.microsoft.com/windows/powertoys/command-palette/adding-commands");
        Debug.Write("Debug message from GetItems");
        return [
            new ListItem(new NoOpCommand()) { Title = "TODO: Implement your extension here" },
            new ListItem(command) { Title = "Open the Command Palette documentation"},
        ];
    }
}
