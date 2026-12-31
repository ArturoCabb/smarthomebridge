using System;
using System.Collections.Concurrent;
using System.IO;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading;
using System.Threading.Tasks;
using HomeBridgeMatterPaletaDeComandos.Devices;

namespace HomeBridgeMatterPaletaDeComandos
{
    internal sealed class SmartHomeClient
    {
        private readonly Func<Uri> _address;
        private readonly Func<string?> _token;
        private CancellationTokenSource _restart = new();
        private readonly SemaphoreSlim _sendLock = new(1, 1);
        private ClientWebSocket? _socket;

        public ConcurrentDictionary<string, Device> Devices { get; } = new();
        public event Action<Device?, Device>? Updated;
        public event Action<string>? Error;
        public event Action? Cleared;

        public SmartHomeClient(Func<Uri> address, Func<string?> token)
        {
            _address = address;
            _token = token;
            _ = Task.Run(RunAsync);
        }

        public async Task SendAsync(string deviceId, JsonObject command)
        {
            var socket = _socket;
            if (socket?.State != WebSocketState.Open)
                throw new InvalidOperationException("Sin conexión con el puente");

            var message = new JsonObject { ["deviceId"] = deviceId, ["command"] = command };
            var bytes = Encoding.UTF8.GetBytes(message.ToJsonString());

            await _sendLock.WaitAsync();
            try { await socket.SendAsync(bytes, WebSocketMessageType.Text, true, CancellationToken.None); }
            finally { _sendLock.Release(); }
        }

        /// <summary>Corta la conexión actual y conecta de nuevo con los ajustes vigentes.</summary>
        public void Reconnect() => Interlocked.Exchange(ref _restart, new CancellationTokenSource()).Cancel();

        private async Task RunAsync()
        {
            Uri? last = null;
            while (true)
            {
                var restart = _restart.Token;
                try
                {
                    using var ws = new ClientWebSocket();
                    var token = _token();
                    if (!string.IsNullOrWhiteSpace(token))
                        ws.Options.SetRequestHeader("Authorization", $"Bearer {token}");

                    var address = _address();
                    if (last is not null && address != last)
                    {
                        Devices.Clear(); // eran de otro puente
                        Cleared?.Invoke();
                    }
                    last = address;

                    await ws.ConnectAsync(address, restart);
                    _socket = ws;
                    var buffer = new byte[4096];
                    using var message = new MemoryStream();

                    while (ws.State == WebSocketState.Open)
                    {
                        var result = await ws.ReceiveAsync(buffer, restart);
                        if (result.MessageType == WebSocketMessageType.Close) break;
                        message.Write(buffer, 0, result.Count);
                        if (!result.EndOfMessage) continue;

                        // un mensaje que no se entienda se ignora, sin cortar la conexion
                        try { Handle(Encoding.UTF8.GetString(message.ToArray())); }
                        catch (Exception ex) { System.Diagnostics.Debug.WriteLine(ex.Message); }
                        message.SetLength(0);
                    }
                }
                catch (Exception ex)
                {
                    System.Diagnostics.Debug.WriteLine(ex.Message);
                }
                _socket = null;
                // el puente puede reiniciarse: reconectar (WhenAny no lanza si cambian los ajustes)
                await Task.WhenAny(Task.Delay(3000, restart));
            }
        }

        private void Handle(string json)
        {
            using var doc = JsonDocument.Parse(json);
            var type = doc.RootElement.GetProperty("type").GetString();

            if (type == "error")
            {
                Error?.Invoke(doc.RootElement.GetProperty("message").GetString() ?? "Error desconocido");
                return;
            }
            if (type != "state") return;

            if (!doc.RootElement.TryGetProperty("device", out var payload) || Device.Parse(payload) is not { } device) return;

            Devices.TryGetValue(device.Id, out var previous);
            Devices[device.Id] = device;
            Updated?.Invoke(previous, device);
        }
    }
}
