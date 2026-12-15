import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/**
 * Envio de e-mails.
 *  - smtp:   envio real (obrigatório em produção).
 *  - log:    desenvolvimento — registra o e-mail no log do servidor.
 *  - memory: testes automatizados — mantém as mensagens em memória.
 *  - disabled: nenhum e-mail é enviado (ambiente sem SMTP configurado); apenas registra um aviso.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transport: 'log' | 'memory' | 'smtp' | 'disabled';
  private transporter?: nodemailer.Transporter;
  readonly outbox: MailMessage[] = [];

  constructor(private readonly config: ConfigService) {
    this.transport = config.get('MAIL_TRANSPORT', 'log');
    if (this.transport === 'smtp') {
      this.transporter = nodemailer.createTransport({
        host: config.get('SMTP_HOST'),
        port: config.get<number>('SMTP_PORT', 587),
        secure: config.get<boolean>('SMTP_SECURE', false),
        auth: config.get('SMTP_USER') ? { user: config.get('SMTP_USER'), pass: config.get('SMTP_PASS') } : undefined,
      });
    }
  }

  async send(message: MailMessage): Promise<void> {
    if (this.transport === 'smtp' && this.transporter) {
      await this.transporter.sendMail({ from: this.config.get('MAIL_FROM'), ...message });
      return;
    }
    if (this.transport === 'disabled') {
      this.logger.warn(`Envio de e-mail desativado (MAIL_TRANSPORT=disabled); mensagem "${message.subject}" não enviada.`);
      return;
    }
    this.outbox.push(message);
    if (this.outbox.length > 50) this.outbox.shift();
    if (this.transport === 'log') {
      this.logger.warn(`[E-MAIL DE DESENVOLVIMENTO] Para: ${message.to} | Assunto: ${message.subject}\n${message.text}`);
    }
  }
}
