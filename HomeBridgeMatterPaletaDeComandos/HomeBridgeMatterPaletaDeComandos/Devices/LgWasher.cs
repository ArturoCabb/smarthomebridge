using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.Json.Nodes;
using HomeBridgeMatterPaletaDeComandos.Pages;
using Microsoft.CommandPalette.Extensions.Toolkit;

namespace HomeBridgeMatterPaletaDeComandos.Devices
{
    /// <summary>Lavadora LG.</summary>
    internal sealed class LgWasher : IDeviceKind
    {
        public bool Matches(Device d) =>
            d.Brand.Equals("LG", StringComparison.OrdinalIgnoreCase) &&
            d.Type.Equals("Washer", StringComparison.OrdinalIgnoreCase);

        private static string RunState(Device d) => d.Text("runState", "POWER_OFF");
        private static bool IsOff(Device d) => !d.Online || RunState(d) == "POWER_OFF";

        /// <summary>Lo que LG haya dicho del error; vacío si no dijo nada.</summary>
        private static string ErrorText(Device d) => d.Text("errorMessage");

        private static bool HasError(Device d) => d.Online && (RunState(d) == "ERROR" || ErrorText(d) != "");

        public string State(Device d) => !d.Online ? "Desconectada" : HasError(d) ? "Error" : RunState(d) switch
        {
            "POWER_OFF" => "Apagada",
            "INITIAL" => "Lista",
            "DETECTING" => "Detectando carga",
            "SOAKING" => "Remojo",
            "RUNNING" => "Lavando",
            "RINSING" => "Enjuague",
            "SPINNING" => "Centrifugado",
            "PAUSE" => "En pausa",
            "RESERVED" => "Programada",
            "END" => "Terminado",
            var other => other,
        };

        public string Color(Device d) => HasError(d) ? Icons.Red : IsOff(d) ? Icons.Gray : RunState(d) switch
        {
            "PAUSE" or "RESERVED" => Icons.Amber,
            "END" or "INITIAL" => Icons.Green,
            _ => Icons.Blue,
        };

        private static int Percent(Device d)
        {
            var total = d.Number("totalMinutes");
            return IsOff(d) || total <= 0
                ? 0
                : Math.Clamp((int)Math.Round(100.0 * (total - d.Number("remainingMinutes")) / total), 0, 100);
        }

        // el puente manda 0 en el mes mientras no ha consultado a LG
        private static string Consumption(Device d, string field) =>
            d.Number("energyMonthWh") == 0 ? "Sin datos" : Format.Energy(d.Number(field));

        public IconInfo Icon(Device d) => Icons.Washer(Color(d));
        public IconInfo? Hero(Device d) => Icons.Progress(Percent(d), Color(d));

        public IEnumerable<Field> Fields(Device d)
        {
            var percent = Percent(d);
            var delay = d.Number("hourToStart");
            Field[] error = HasError(d)
                ? [new("Error", ErrorText(d) != "" ? ErrorText(d) : "LG no envió detalles", Icons.Error(), Icons.Red)]
                : [];
            return
            [
                .. error,
                new("Avance", Format.Bar(percent), Icons.Progress(percent, Color(d))),
                new("Tiempo restante", Format.Time(d.Number("remainingMinutes")), Icons.Delay),
                new("Consumo de hoy", Consumption(d, "energyTodayWh"), Icons.Energy),
                new("Consumo del mes", Consumption(d, "energyMonthWh"), Icons.Energy),
                new("Retraso elegido", delay == 0 ? "Sin retraso" : $"{delay} h", Icons.Delay),
                new("Control remoto", d.Flag("remoteControlEnabled") ? "Activado" : "Desactivado", Icons.Remote),
                new("Ciclos", d.Number("cycleCount").ToString(CultureInfo.CurrentCulture), Icons.Cycles),
            ];
        }

        public IEnumerable<DeviceAction> Actions(SmartHomeClient client, Device d)
        {
            string blocked = !d.Online ? "Desconectada" : !d.Flag("remoteControlEnabled") ? "Activa el control remoto" : "";
            string whenOff = blocked != "" ? blocked : RunState(d) == "POWER_OFF" ? "Está apagada" : "";

            SendCommand Order(string name, string action) =>
                new(name, () => client.SendAsync(d.Id, new JsonObject { ["action"] = action }));

            yield return DeviceAction.Make("Iniciar", blocked, Icons.Play,
                new ConfirmCommand(Order("Iniciar", "START"), "¿Iniciar el lavado?"));
            yield return DeviceAction.Make("Detener", whenOff, Icons.Stop, Order("Detener", "STOP"));
            yield return DeviceAction.Make("Apagar", whenOff, Icons.Power, Order("Apagar", "POWER_OFF"));
            yield return DeviceAction.Make("Retraso de inicio", blocked, Icons.Delay,
                new DelayPage(client, d.Id, d.Number("hourToStart")));
        }

        private const int CycleLimit = 30;

        public string? Alert(Device previous, Device current)
        {
            // el puente repite el estado en cada consulta: solo se avisa de lo que cambia
            var changed = RunState(previous) != RunState(current);
            var state = !changed ? null : RunState(current) switch
            {
                "RINSING" => "Enjuagando",
                "SPINNING" => "Centrifugando",
                "END" => "Lavado terminado",
                _ => null,
            };

            // el error se avisa al aparecer, y otra vez si LG manda un texto distinto
            if (HasError(current) && (!HasError(previous) || ErrorText(previous) != ErrorText(current)))
                state = ErrorText(current) != "" ? $"Error de lavado: {ErrorText(current)}" : "Error de lavado: revisa la lavadora";

            // al llegar al límite, y en cada ciclo nuevo que lo pase
            var cycles = current.Number("cycleCount");
            var reminder = cycles >= CycleLimit && cycles > previous.Number("cycleCount")
                ? $"Van {cycles} ciclos de lavado: conviene limpiar la tina"
                : null;

            var messages = string.Join(". ", new[] { state, reminder }.Where(m => m is not null));
            return messages.Length == 0 ? null : messages;
        }
    }
}
