using System;
using System.Threading.Tasks;
using Microsoft.CommandPalette.Extensions;
using Microsoft.CommandPalette.Extensions.Toolkit;

namespace HomeBridgeMatterPaletaDeComandos.Pages
{
    /// <summary>Un boton de un aparato. Los no disponibles muestran un candado y no hacen nada.</summary>
    internal sealed record DeviceAction(string Title, string Reason, IconInfo Icon, bool Enabled, ICommand Command)
    {
        public static DeviceAction Make(string title, string reason, IconInfo icon, ICommand command) =>
            reason == ""
                ? new(title, "", icon, true, command)
                : new(title, reason, Icons.Locked, false, new NoOpCommand());
    }

    internal sealed partial class SendCommand : InvokableCommand
    {
        private readonly string _name;
        private readonly Func<Task> _send;

        public SendCommand(string name, Func<Task> send)
        {
            _name = name;
            _send = send;
        }

        public override string Name => _name;

        public override CommandResult Invoke()
        {
            _ = RunAsync();
            return CommandResult.KeepOpen();
        }

        private async Task RunAsync()
        {
            try
            {
                await _send();
                new ToastStatusMessage($"Enviado al puente: {_name}").Show();
            }
            catch (Exception ex)
            {
                new ToastStatusMessage(ex.Message).Show();
            }
        }
    }

    internal sealed partial class ConfirmCommand : InvokableCommand
    {
        private readonly SendCommand _command;
        private readonly string _question;

        public ConfirmCommand(SendCommand command, string question)
        {
            _command = command;
            _question = question;
        }

        public override string Name => _command.Name;

        public override CommandResult Invoke() => CommandResult.Confirm(new ConfirmationArgs
        {
            Title = _question,
            Description = "Revisa que la lavadora esté lista.",
            PrimaryCommand = _command,
            IsPrimaryCommandCritical = true,
        });
    }
}
