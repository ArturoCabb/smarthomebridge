using System;
using System.Globalization;
using System.IO;
using Microsoft.CommandPalette.Extensions.Toolkit;

namespace HomeBridgeMatterPaletaDeComandos
{
    /// <summary>Iconos: de Windows para los botones; SVG con color para la lavadora y el avance.</summary>
    internal static class Icons
    {
        public const string Green = "#22C55E";
        public const string Blue = "#3B82F6";
        public const string Amber = "#F59E0B";
        public const string Red = "#EF4444";
        public const string Gray = "#8A8A8A";

        // iconos propios de Windows (Segoe Fluent Icons)
        public static readonly IconInfo Play = new("\uE768");
        public static readonly IconInfo Stop = new("\uE71A");
        public static readonly IconInfo Power = new("\uE7E8");
        public static readonly IconInfo Delay = new("\uE823");
        public static readonly IconInfo Remote = new("\uE701");
        public static readonly IconInfo Cycles = new("\uE72C");
        public static readonly IconInfo Energy = new("\uE945");
        public static readonly IconInfo Brightness = new("\uE706");
        public static readonly IconInfo Palette = new("\uE790");
        public static readonly IconInfo Shuffle = new("\uE8B1");
        public static readonly IconInfo Effects = new("\uE781");

        /// <summary>Triángulo rojo de error.</summary>
        public static IconInfo Error() => Save(
            $"<path d='M12 3 22 20H2z M12 10v4 M12 17h.01' fill='none' stroke='{Red}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/>");

        /// <summary>Cuadro relleno de un color.</summary>
        public static IconInfo Swatch(string color) => Save(
            $"<rect x='3' y='3' width='18' height='18' rx='4' fill='{color}' stroke='{Gray}' stroke-width='1'/>");

        /// <summary>Tira de luz, con el color que tiene puesto.</summary>
        public static IconInfo Strip(string color) => Save(
            $"<rect x='1' y='8' width='22' height='8' rx='2' fill='none' stroke='{Gray}' stroke-width='1.5'/>" +
            $"<path d='M5 12h.01 M9.7 12h.01 M14.4 12h.01 M19 12h.01' stroke='{color}' stroke-width='3.5' stroke-linecap='round'/>");
        public static readonly IconInfo Info = new("\uE946");
        public static readonly IconInfo Unknown = new("\uE772");
        public static readonly IconInfo Locked = new("\uE72E");

        /// <summary>Windows no trae icono de lavadora: se dibuja, con el color del estado.</summary>
        public static IconInfo Washer(string color) => Save(
            $"<path d='M5 2h14v20H5z M5 7h14 M8 4.5h2 M12 9.5a5 5 0 1 0 .01 0' fill='none' stroke='{color}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/>");

        /// <summary>Anillo de progreso de avance.</summary>
        public static IconInfo Progress(int percent, string color)
        {
            const double length = 2 * Math.PI * 10;
            var done = (length * percent / 100).ToString("0.##", CultureInfo.InvariantCulture);
            var total = length.ToString("0.##", CultureInfo.InvariantCulture);
            return Save(
                "<circle cx='12' cy='12' r='10' fill='none' stroke='#8A8A8A' stroke-opacity='.3' stroke-width='3'/>" +
                $"<circle cx='12' cy='12' r='10' fill='none' stroke='{color}' stroke-width='3' stroke-dasharray='{done} {total}' transform='rotate(-90 12 12)'/>");
        }

        private static IconInfo Save(string body)
        {
            var svg = $"<svg xmlns='http://www.w3.org/2000/svg' width='96' height='96' viewBox='0 0 24 24'>{body}</svg>";
            var folder = Path.Combine(Path.GetTempPath(), "SmartHomeIcons");
            Directory.CreateDirectory(folder);

            // el nombre depende del contenido: un estado distinto es un archivo distinto
            var hash = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(svg)))[..16];
            var file = Path.Combine(folder, hash + ".svg");
            if (!File.Exists(file)) File.WriteAllText(file, svg);
            return new IconInfo(file);
        }
    }
}
