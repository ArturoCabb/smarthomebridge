using System.Globalization;
using System.Text.Json;

namespace HomeBridgeMatterPaletaDeComandos.Devices
{
    /// <summary>
    /// Cualquier aparato del puente: los campos de IDeviceSkeleton y, en Data,
    /// todo lo demas que haya mandado. Leer un campo que no existe no falla.
    /// </summary>
    internal sealed record Device(string Id, string Name, string Brand, string Type, string Model, JsonElement Data)
    {
        public bool Online => Flag("online", true);

        public string Text(string field, string fallback = "") =>
            Data.TryGetProperty(field, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()! : fallback;

        public int Number(string field, int fallback = 0) =>
            Data.TryGetProperty(field, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetDouble(out var n)
                ? (int)n : fallback;

        public bool Flag(string field, bool fallback = false) =>
            Data.TryGetProperty(field, out var v) && v.ValueKind is JsonValueKind.True or JsonValueKind.False
                ? v.GetBoolean() : fallback;

        /// <summary>Null si no hay con que identificar el aparato.</summary>
        public static Device? Parse(JsonElement json)
        {
            if (json.ValueKind != JsonValueKind.Object) return null;
            var raw = new Device("", "", "", "", "", json.Clone());

            // "id" (marca + device_id) si el puente lo manda; si no, device_id
            var id = raw.Text("id", raw.Text("device_id"));
            if (id.Length == 0) return null;

            return raw with
            {
                Id = id,
                Name = raw.Text("device_name", id),
                Brand = raw.Text("brand"),
                Type = raw.Text("device_type"),
                Model = raw.Text("model"),
            };
        }
    }
}
