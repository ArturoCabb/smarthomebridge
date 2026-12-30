// Copyright (c) Microsoft Corporation
// The Microsoft Corporation licenses this file to you under the MIT license.
// See the LICENSE file in the project root for more information.

using System;
using System.Runtime.InteropServices;
using System.Threading;
using Microsoft.CommandPalette.Extensions;

namespace HomeBridgeMatterPaletaDeComandos;

[Guid("4e1c1587-023e-4d99-9c8a-698de13b186f")]
public sealed partial class HomeBridgeMatterPaletaDeComandos : IExtension, IDisposable
{
    private readonly ManualResetEvent _extensionDisposedEvent;

    private readonly HomeBridgeMatterPaletaDeComandosCommandsProvider _provider = new();

    public HomeBridgeMatterPaletaDeComandos(ManualResetEvent extensionDisposedEvent)
    {
        this._extensionDisposedEvent = extensionDisposedEvent;
    }

    public object? GetProvider(ProviderType providerType)
    {
        return providerType switch
        {
            ProviderType.Commands => _provider,
            _ => null,
        };
    }

    public void Dispose() => this._extensionDisposedEvent.Set();
}
