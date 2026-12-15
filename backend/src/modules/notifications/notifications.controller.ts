import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AllowPendingPasswordChange, CurrentUser } from '../../common/decorators';
import type { AuthUser } from '../../common/types/auth-user';
import { NotificationsService } from './notifications.service';

@ApiTags('Notificações')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}

  @Get()
  @AllowPendingPasswordChange()
  @ApiOperation({ summary: 'Notificações do usuário conectado' })
  @ApiQuery({ name: 'unread', required: false, type: Boolean })
  list(@CurrentUser() user: AuthUser, @Query('unread') unread?: string) {
    return this.service.listForUser(user.companyId, user.id, unread === 'true');
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Marcar notificação como lida' })
  read(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.markRead(user.companyId, user.id, id);
  }

  @Post('read-all')
  @HttpCode(200)
  @ApiOperation({ summary: 'Marcar todas como lidas' })
  readAll(@CurrentUser() user: AuthUser) {
    return this.service.markAllRead(user.companyId, user.id);
  }
}
