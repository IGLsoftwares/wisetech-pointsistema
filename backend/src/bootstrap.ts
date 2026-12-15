import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { buildValidationPipe } from './common/http/validation';

export const API_PREFIX = 'api/v1';

/** Configuração HTTP compartilhada entre a aplicação e os testes de integração. */
export function configureApp(app: NestExpressApplication): INestApplication {
  const config = app.get(ConfigService);
  app.setGlobalPrefix(API_PREFIX);
  if (config.get<boolean>('TRUST_PROXY')) app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          // O Swagger UI precisa de estilos/scripts inline.
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
        },
      },
      crossOriginEmbedderPolicy: false,
    }),
  );
  app.use(cookieParser());
  app.useGlobalPipes(buildValidationPipe());
  app.enableCors({
    origin: config
      .get<string>('CORS_ORIGINS', '')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
    credentials: true,
  });
  app.enableShutdownHooks();

  if (config.get<boolean>('SWAGGER_ENABLED')) {
    const doc = new DocumentBuilder()
      .setTitle('WiseTech Point API')
      .setDescription('API REST do WiseTech Point — controle de ponto eletrônico (WiseTech).')
      .setVersion('0.1.0')
      .addBearerAuth()
      .addCookieAuth('wtp_rt')
      .build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, doc), {
      customSiteTitle: 'WiseTech Point — API',
      jsonDocumentUrl: 'api/docs/openapi.json',
    });
  }
  return app;
}
