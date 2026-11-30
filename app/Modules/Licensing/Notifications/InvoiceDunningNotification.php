<?php

namespace App\Modules\Licensing\Notifications;

use App\Modules\Licensing\Models\PlatformInvoice;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class InvoiceDunningNotification extends Notification
{
    use Queueable;

    /**
     * Create a new B2B invoice dunning notification instance.
     */
    public function __construct(
        public PlatformInvoice $invoice,
        public string $stage,
        public int $daysDelta,
        public string $checkoutUrl,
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
        $amountFormatted = sprintf(
            '%s %s',
            $this->invoice->currency_code,
            number_format((float) $this->invoice->total_amount, 2, '.', ',')
        );
        $dueDateFormatted = $this->invoice->due_at->format('d/m/Y');

        $mail = (new MailMessage)->greeting('Estimado cliente:');

        if ($this->stage === 'suspended') {
            return $mail
                ->subject("Servicio suspendido por mora — Comprobante {$this->invoice->invoice_number}")
                ->line("Su comprobante B2B **{$this->invoice->invoice_number}** por **{$amountFormatted}** superó el periodo de gracia ({$this->daysDelta} día(s) desde el vencimiento el {$dueDateFormatted}).")
                ->line('El acceso operativo de la empresa ha sido suspendido temporalmente de forma automática.')
                ->line('Para reactivar el servicio de inmediato, efectúe el pago digital a través de su enlace seguro:')
                ->action('Pagar Comprobante en Línea', $this->checkoutUrl)
                ->line('Una vez confirmado el pago por la pasarela, su servicio se reactivará automáticamente.');
        }

        if ($this->stage === 'overdue') {
            return $mail
                ->subject("Aviso de comprobante vencido — {$this->invoice->invoice_number}")
                ->line("El comprobante B2B **{$this->invoice->invoice_number}** por **{$amountFormatted}** venció hace {$this->daysDelta} día(s) (fecha de vencimiento: {$dueDateFormatted}).")
                ->line('Su cuenta se encuentra en periodo de gracia. Regularice el pago a la brevedad para evitar la suspensión automática del servicio.')
                ->action('Pagar Comprobante en Línea', $this->checkoutUrl);
        }

        return $mail
            ->subject("Recordatorio de próximo vencimiento — {$this->invoice->invoice_number}")
            ->line("Tiene un comprobante B2B próximo a vencer: **{$this->invoice->invoice_number}** por **{$amountFormatted}**.")
            ->line("Fecha límite de pago: **{$dueDateFormatted}** (faltan {$this->daysDelta} día(s)).")
            ->action('Pagar Comprobante en Línea', $this->checkoutUrl)
            ->line('Gracias por confiar en Rec Technology.');
    }
}
