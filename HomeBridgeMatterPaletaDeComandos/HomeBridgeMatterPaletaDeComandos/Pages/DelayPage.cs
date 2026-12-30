using System;
using System.Text.Json.Nodes;
using Microsoft.CommandPalette.Extensions;
using Microsoft.CommandPalette.Extensions.Toolkit;

namespace HomeBridgeMatterPaletaDeComandos.Pages
{
    /// <summary>Formulario para escribir el retraso de inicio en horas.</summary>
    internal sealed partial class DelayPage : ContentPage
    {
        private readonly DelayForm _form;

        public DelayPage(SmartHomeClient client, string id, int current)
        {
            Icon = Icons.Delay;
            Title = "Retraso de inicio";
            Name = "Elegir horas";
            _form = new DelayForm(client, id, current);
        }

        public override IContent[] GetContent() => [_form];
    }

    internal sealed partial class DelayForm : FormContent
    {
        private const int MaxHours = 19; // limite de la API de LG

        private readonly SmartHomeClient _client;
        private readonly string _id;

        public DelayForm(SmartHomeClient client, string id, int current)
        {
            _client = client;
            _id = id;
            TemplateJson = $$"""
            {
              "$schema": "http://adaptivecards.io/schemas/adaptive-card.json",
              "type": "AdaptiveCard",
              "version": "1.5",
              "body": [
                {
                  "type": "Input.Number",
                  "id": "hours",
                  "label": "Horas de retraso (0 a {{MaxHours}})",
                  "min": 0,
                  "max": {{MaxHours}},
                  "value": {{current}},
                  "isRequired": true,
                  "errorMessage": "Escribe un número de 0 a {{MaxHours}}"
                }
              ],
              "actions": [ { "type": "Action.Submit", "title": "Enviar" } ]
            }
            """;
        }

        public override CommandResult SubmitForm(string inputs)
        {
            var value = JsonNode.Parse(inputs)?["hours"]?.ToString();
            if (!int.TryParse(value, out var hours) || hours < 0 || hours > MaxHours)
            {
                new ToastStatusMessage($"Escribe un número de 0 a {MaxHours}").Show();
                return CommandResult.KeepOpen();
            }

            new SendCommand($"Retraso {hours} h", () => _client.SendAsync(_id, new JsonObject { ["delayHour"] = hours })).Invoke();
            return CommandResult.GoBack();
        }
    }
}
