using System;
using Microsoft.CommandPalette.Extensions;
using Microsoft.CommandPalette.Extensions.Toolkit;

namespace HomeBridgeMatterPaletaDeComandos
{
    /// <summary>Textos y colores que sirven para cualquier aparato.</summary>
    internal static class Format
    {
        public static string Time(int minutes) => minutes >= 60 ? $"{minutes / 60} h {minutes % 60} min" : $"{minutes} min";

        public static string Energy(int wattHours) => wattHours >= 1000 ? $"{wattHours / 1000.0:0.##} kWh" : $"{wattHours} Wh";

        public static string Bar(int percent)
        {
            var filled = percent / 10;
            return new string('▰', filled) + new string('▱', 10 - filled) + $" {percent}%";
        }

        public static OptionalColor Tag(string hex) => ColorHelpers.FromRgb(
            Convert.ToByte(hex[1..3], 16), Convert.ToByte(hex[3..5], 16), Convert.ToByte(hex[5..7], 16));
    }
}
