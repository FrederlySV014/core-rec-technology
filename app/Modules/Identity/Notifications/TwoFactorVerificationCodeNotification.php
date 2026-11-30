<?php

namespace App\Modules\Identity\Notifications;

use App\Models\User;
use App\Modules\Identity\Services\EmailTwoFactorCodeService;
use Carbon\CarbonInterface;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class TwoFactorVerificationCodeNotification extends Notification
{
    use Queueable;

    public function __construct(
        public readonly string $code,
        public readonly string $purpose,
        public readonly CarbonInterface $expiresAt,
        public readonly int $expirationMinutes,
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
        $isSetup = $this->purpose === EmailTwoFactorCodeService::PURPOSE_SETUP;

        $subject = $isSetup
            ? 'Código de activación 2FA - Rec Technology'
            : 'Código de verificación de acceso - Rec Technology';

        $greeting = $notifiable instanceof User && $notifiable->name !== ''
            ? "Hola {$notifiable->name},"
            : 'Hola,';

        $intro = $isSetup
            ? 'Has solicitado activar la verificación en dos pasos por correo electrónico en tu cuenta de Rec Technology. Ingresa el siguiente código de 8 dígitos para confirmar la activación:'
            : 'Usa el siguiente código de 8 dígitos para completar tu inicio de sesión en Rec Technology:';

        return (new MailMessage)
            ->subject($subject)
            ->greeting($greeting)
            ->line($intro)
            ->line("**{$this->code}**")
            ->line("Este código es de un solo uso y expirará en {$this->expirationMinutes} minutos ({$this->expiresAt->format('H:i')}).")
            ->line('Si no solicitaste este código, te recomendamos cambiar tu contraseña de inmediato.');
    }
}
