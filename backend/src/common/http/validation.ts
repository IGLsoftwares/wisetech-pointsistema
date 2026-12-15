import { BadRequestException, ValidationError, ValidationPipe } from '@nestjs/common';

const MESSAGES: Record<string, string> = {
  isEmail: 'deve ser um e-mail válido',
  isNotEmpty: 'é obrigatório',
  isString: 'deve ser um texto',
  isInt: 'deve ser um número inteiro',
  isBoolean: 'deve ser verdadeiro ou falso',
  isEnum: 'possui um valor inválido',
  isUUID: 'deve ser um identificador válido',
  isDateString: 'deve ser uma data válida (AAAA-MM-DD)',
  isISO8601: 'deve ser uma data válida',
  minLength: 'é muito curto',
  maxLength: 'é muito longo',
  min: 'está abaixo do mínimo permitido',
  max: 'está acima do máximo permitido',
  matches: 'está em formato inválido',
  whitelistValidation: 'não é permitido',
  isIn: 'possui um valor inválido',
};

function flatten(errors: ValidationError[], parent = ''): { field: string; messages: string[] }[] {
  return errors.flatMap((e) => {
    const field = parent ? `${parent}.${e.property}` : e.property;
    const own = e.constraints
      ? [
          {
            field,
            // Mensagens padrão do class-validator (em inglês) começam pelo nome do campo:
            // são substituídas pela tradução; mensagens personalizadas são mantidas.
            messages: Object.entries(e.constraints).map(([k, v]) =>
              v.startsWith(`${e.property} `) || v.startsWith('property ') || v.startsWith('each value')
                ? (MESSAGES[k] ?? 'é inválido')
                : v,
            ),
          },
        ]
      : [];
    return [...own, ...flatten(e.children ?? [], field)];
  });
}

/** ValidationPipe global: remove/recusa campos desconhecidos e devolve mensagens em pt-BR. */
export function buildValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: false },
    exceptionFactory: (errors) => {
      const details = flatten(errors);
      const message = details.map((d) => `${d.field}: ${d.messages.join(', ')}`).join('; ');
      return new BadRequestException({ message: `Dados inválidos — ${message}`, code: 'VALIDATION_ERROR', details });
    },
  });
}
