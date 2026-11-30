<?php

namespace App\Modules\Access\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class PlatformOperatorOnboardingNotification extends Notification
{
    use Queueable;

    /**
     * Create a new notification instance.
     *
     * @param  list<string>  $roleNames
     */
    public function __construct(
        public string $actionUrl,
        public array $roleNames,
        public bool $isNewAccount,
        public ?string $invitedByName = null,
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
        $rolesSummary = implode(', ', $this->roleNames);

        $mail = (new MailMessage)
            ->subject('Acceso habilitado al Core Administrativo')
            ->greeting('¡Hola!');

        if ($this->isNewAccount) {
            $intro = 'Se ha aprovisionado tu cuenta de operador para acceder al Core Administrativo de Rec Technology.';
            if ($this->invitedByName !== null && $this->invitedByName !== '') {
                $intro .= " Alta gestionada por **{$this->invitedByName}**.";
            }

            return $mail
                ->line($intro)
                ->line("Roles asignados: **{$rolesSummary}**.")
                ->line('Configura tu contraseña inicial mediante el siguiente enlace seguro (expira en 60 minutos).')
                ->action('Configurar Contraseña y Acceder', $this->actionUrl)
                ->line('Por política de seguridad del Core Administrativo, deberás activar y confirmar tu autenticación de dos factores (2FA) al ingresar.');
        }

        $existingIntro = 'Se te han asignado privilegios administrativos en el Core Administrativo de Rec Technology usando tu cuenta existente.';
        if ($this->invitedByName !== null && $this->invitedByName !== '') {
            $existingIntro .= " Asignación gestionada por **{$this->invitedByName}**.";
        }

        return $mail
            ->line($existingIntro)
            ->line("Roles asignados: **{$rolesSummary}**.")
            ->action('Ingresar al Core Administrativo', $this->actionUrl)
            ->line('Recuerda que el acceso al Core requiere mantener activa tu autenticación de dos factores (2FA).');
    }
}
