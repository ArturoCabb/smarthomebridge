using System;
using Windows.UI.Notifications;

namespace HomeBridgeMatterPaletaDeComandos
{
    /// <summary>Avisos de Windows (abajo a la derecha y en el centro de notificaciones).</summary>
    internal static class Notifications
    {
        public static void Show(string title, string text)
        {
            try
            {
                var xml = ToastNotificationManager.GetTemplateContent(ToastTemplateType.ToastText02);
                var lines = xml.GetElementsByTagName("text");
                lines[0].AppendChild(xml.CreateTextNode(title));
                lines[1].AppendChild(xml.CreateTextNode(text));
                ToastNotificationManager.CreateToastNotifier().Show(new ToastNotification(xml));
            }
            catch (Exception ex)
            {
                // un aviso que falla no debe tumbar la conexion con el puente
                new Microsoft.CommandPalette.Extensions.Toolkit.ToastStatusMessage($"No se pudo avisar: {ex.Message}").Show();
            }
        }
    }
}
