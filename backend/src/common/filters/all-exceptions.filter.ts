import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Prisma } from '../../generated/prisma/client';

interface ErrorBody {
  statusCode: number;
  error: string;
  message: string;
  code?: string;
  details?: unknown;
  path: string;
  timestamp: string;
}

/** Padroniza respostas de erro (pt-BR) e evita vazamento de detalhes internos. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const body = this.toBody(exception, req.originalUrl ?? req.url);
    if (body.statusCode >= 500) this.logger.error({ err: exception, path: body.path }, 'Erro não tratado');
    res.status(body.statusCode).json(body);
  }

  private toBody(exception: unknown, path: string): ErrorBody {
    const base = { path, timestamp: new Date().toISOString() };

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      const r = (typeof response === 'string' ? { message: response } : response) as Record<string, unknown>;
      const message = Array.isArray(r.message) ? r.message.join(' ') : String(r.message ?? exception.message);
      const { message: _m, statusCode: _s, error: _e, ...rest } = r;
      const code = typeof rest.code === 'string' ? rest.code : undefined;
      delete rest.code;
      return {
        statusCode: status,
        error: HttpStatus[status] ?? 'ERROR',
        message: status === 429 ? 'Muitas requisições. Aguarde alguns instantes e tente novamente.' : message,
        ...(code ? { code } : {}),
        ...(Object.keys(rest).length ? { details: rest.details ?? rest } : {}),
        ...base,
      };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002')
        return { statusCode: 409, error: 'CONFLICT', message: 'Já existe um registro com estes dados.', code: 'DUPLICATE', ...base };
      if (exception.code === 'P2025')
        return { statusCode: 404, error: 'NOT_FOUND', message: 'Registro não encontrado.', code: 'NOT_FOUND', ...base };
      if (exception.code === 'P2003')
        return { statusCode: 409, error: 'CONFLICT', message: 'O registro está vinculado a outros dados.', code: 'FK_VIOLATION', ...base };
    }

    const msg = exception instanceof Error ? exception.message : '';
    if (msg.includes('WTP_IMMUTABLE'))
      return { statusCode: 409, error: 'CONFLICT', message: 'Este registro é protegido e não pode ser alterado.', code: 'IMMUTABLE', ...base };

    return { statusCode: 500, error: 'INTERNAL_SERVER_ERROR', message: 'Erro interno. Tente novamente mais tarde.', ...base };
  }
}
