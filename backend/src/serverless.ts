import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter, NestExpressApplication } from '@nestjs/platform-express';
import express, { Request, Response } from 'express';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap';

/**
 * Entrada da API para ambientes serverless (Vercel Functions).
 * A aplicação Nest é criada uma vez por instância e reutilizada entre requisições.
 */
let server: Promise<express.Express> | undefined;

async function createServer(): Promise<express.Express> {
  const instance = express();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, new ExpressAdapter(instance), { bufferLogs: true });
  app.useLogger(app.get(Logger));
  configureApp(app);
  await app.init();
  return instance;
}

export default async function handler(req: Request, res: Response) {
  server ??= createServer().catch((e) => {
    server = undefined; // permite nova tentativa na próxima requisição
    throw e;
  });
  const instance = await server;
  instance(req, res);
}
