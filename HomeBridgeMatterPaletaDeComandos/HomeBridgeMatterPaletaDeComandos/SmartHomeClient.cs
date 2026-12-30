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
        private readonly Func<string?> _token;
        private readonly SemaphoreSlim _sendLock = new(1, 1);
        private ClientWebSocket? _socket;

        public ConcurrentDictionary<string, Device> Devices { get; } = new();
        public event Action<Device?, Device>? Updated;
        public event Action<string>? Error;

        public SmartHomeClient(Func<string?> token)
        {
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

        private async Task RunAsync()
        {
            while (true)
            {
                try
                {
                    using var ws = new ClientWebSocket();
                    var token = _token();
                    if (!string.IsNullOrWhiteSpace(token))
                        ws.Options.SetRequestHeader("Authorization", $"Bearer {token}");

                    await ws.ConnectAsync(new Uri("ws://127.0.0.1:8000"), CancellationToken.None);
                    _socket = ws;
                    var buffer = new byte[4096];
                    using var message = new MemoryStream();

                    while (ws.State == WebSocketState.Open)
                    {
                        var result = await ws.ReceiveAsync(buffer, CancellationToken.None);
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
                await Task.Delay(3000);   // el puente puede reiniciarse: reconectar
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
