import { Injectable, NotFoundException } from '@nestjs/common';
import { NotificationSeverity } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async listForUser(companyId: string, userId: string, onlyUnread = false) {
    const where = { companyId, userId, ...(onlyUnread ? { readAt: null } : {}) };
    const [items, unread] = await Promise.all([
      this.prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, take: 30 }),
      this.prisma.notification.count({ where: { companyId, userId, readAt: null } }),
    ]);
    return { items, unread };
  }

  async markRead(companyId: string, userId: string, id: string) {
    const n = await this.prisma.notification.findFirst({ where: { id, companyId, userId } });
    if (!n) throw new NotFoundException('Notificação não encontrada.');
    return this.prisma.notification.update({ where: { id }, data: { readAt: n.readAt ?? new Date() } });
  }

  async markAllRead(companyId: string, userId: string) {
    const r = await this.prisma.notification.updateMany({ where: { companyId, userId, readAt: null }, data: { readAt: new Date() } });
    return { updated: r.count };
  }

  /** Cria a mesma notificação para cada usuário ativo que possui a permissão informada. */
  async notifyByPermission(
    companyId: string,
    permission: string,
    n: { type: string; title: string; message: string; link?: string; severity?: NotificationSeverity },
  ) {
    const users = await this.prisma.user.findMany({
      where: { companyId, status: 'ACTIVE', role: { permissions: { some: { permission: { code: permission } } } } },
      select: { id: true },
    });
    if (users.length === 0) return 0;
    const r = await this.prisma.notification.createMany({
      data: users.map((u) => ({ companyId, userId: u.id, type: n.type, title: n.title, message: n.message, link: n.link, severity: n.severity ?? 'INFO' })),
    });
    return r.count;
  }
}
