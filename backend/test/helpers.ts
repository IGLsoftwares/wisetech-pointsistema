import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { PrismaService } from '../src/prisma/prisma.service';
import { MailService } from '../src/modules/mail/mail.service';

export const ADMIN = { email: 'admin@wisetech.demo', password: 'WiseTech@2026' };
export const RH = { email: 'rh@wisetech.demo', password: 'WiseTech@2026' };
export const API = '/api/v1';

export async function createTestApp() {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.init();
  return { app, prisma: app.get(PrismaService), mail: app.get(MailService) };
}

export function refreshCookieFrom(res: request.Response): string | undefined {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  return raw?.find((c) => c.startsWith('wtp_rt='))?.split(';')[0];
}

export async function login(app: NestExpressApplication, creds: { email: string; password: string }) {
  const res = await request(app.getHttpServer()).post(`${API}/auth/login`).send(creds);
  if (res.status !== 200) throw new Error(`login falhou: ${res.status} ${JSON.stringify(res.body)}`);
  return { token: res.body.accessToken as string, cookie: refreshCookieFrom(res)!, body: res.body };
}
