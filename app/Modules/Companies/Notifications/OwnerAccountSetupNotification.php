<?php

namespace App\Modules\Companies\Notifications;

use App\Modules\Companies\Models\Company;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class OwnerAccountSetupNotification extends Notification
{
    use Queueable;

    public function __construct(
        public Company $company,
        public string $resetToken
    ) {}

    /**
     * Get the notification's delivery channels.
     *
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    /**
     * Get the mail representation of the notification.
     */
    public function toMail(object $notifiable): MailMessage
    {
        $email = method_exists($notifiable, 'getEmailForPasswordReset')
            ? $notifiable->getEmailForPasswordReset()
            : '';

        $setupUrl = route('password.reset', [
            'token' => $this->resetToken,
            'email' => $email,
        ], true);

        return (new MailMessage)
            ->subject("Configura tu acceso como titular de {$this->company->legal_name}")
            ->greeting('¡Bienvenido a REC Technology!')
            ->line("Has sido designado como propietario titular de la empresa **{$this->company->legal_name}** ({$this->company->tax_id_type}: {$this->company->tax_id}).")
            ->line('Por seguridad, no enviamos contraseñas en texto plano. Haz clic en el siguiente botón para definir tu contraseña personal:')
            ->action('Configurar Contraseña', $setupUrl)
            ->line('Adicionalmente, recibirás un correo de verificación de dirección de correo electrónico que deberás confirmar antes de ingresar al espacio empresarial.')
            ->line('Si no reconoces esta asignación, puedes ignorar este mensaje.');
    }
}
