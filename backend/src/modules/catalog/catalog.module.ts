import { Body, ConflictException, Controller, Get, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser, ReqContext, RequirePermissions } from '../../common/decorators';
import { PERMISSIONS } from '../../common/security/permissions.catalog';
import type { AuthUser, RequestContext } from '../../common/types/auth-user';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction, AuditService } from '../audit/audit.service';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CatalogItemDto {
  @ApiProperty() @Transform(trim) @IsString() @MinLength(2, { message: 'Informe o nome.' }) @MaxLength(100) name: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(250) description?: string;
}
export class UpdateCatalogItemDto {
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MinLength(2) @MaxLength(100) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() active?: boolean;
}

type Kind = 'department' | 'position';

/** Departamentos e cargos: itens padrão + personalizados por empresa. */
@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private repo(kind: Kind) {
    return (kind === 'department' ? this.prisma.department : this.prisma.position) as unknown as typeof this.prisma.position;
  }

  async list(kind: Kind, companyId: string) {
    const rows = await this.repo(kind).findMany({ where: { companyId }, orderBy: [{ active: 'desc' }, { name: 'asc' }], include: { _count: { select: { employees: true } } } });
    return rows.map(({ _count, ...r }) => ({ ...r, employees: _count.employees }));
  }

  async create(kind: Kind, actor: AuthUser, dto: CatalogItemDto, ctx: RequestContext) {
    const data = kind === 'department' ? { companyId: actor.companyId, name: dto.name, description: dto.description } : { companyId: actor.companyId, name: dto.name };
    const exists = await this.repo(kind).findFirst({ where: { companyId: actor.companyId, name: { equals: dto.name, mode: 'insensitive' } } });
    if (exists) throw new ConflictException({ message: 'Já existe um item com este nome.', code: 'DUPLICATE' });
    const row = await this.repo(kind).create({ data: data as never });
    await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: AuditAction.CREATE, entity: kind, entityId: row.id, after: row, context: ctx });
    return row;
  }

  async update(kind: Kind, actor: AuthUser, id: string, dto: UpdateCatalogItemDto, ctx: RequestContext) {
    const before = await this.repo(kind).findFirst({ where: { id, companyId: actor.companyId } });
    if (!before) throw new NotFoundException('Registro não encontrado.');
    const after = await this.repo(kind).update({ where: { id }, data: dto });
    await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: dto.active === false ? AuditAction.DEACTIVATE : AuditAction.UPDATE, entity: kind, entityId: id, before, after, context: ctx });
    return after;
  }
}

@ApiTags('Cadastros')
@ApiBearerAuth()
@Controller()
export class CatalogController {
  constructor(private readonly svc: CatalogService) {}

  @Get('departments') @RequirePermissions(PERMISSIONS.EMPLOYEES_READ) @ApiOperation({ summary: 'Departamentos' })
  departments(@CurrentUser() u: AuthUser) { return this.svc.list('department', u.companyId); }

  @Post('departments') @RequirePermissions(PERMISSIONS.EMPLOYEES_WRITE) @ApiOperation({ summary: 'Criar departamento personalizado' })
  createDepartment(@CurrentUser() u: AuthUser, @Body() dto: CatalogItemDto, @ReqContext() c: RequestContext) { return this.svc.create('department', u, dto, c); }

  @Patch('departments/:id') @RequirePermissions(PERMISSIONS.EMPLOYEES_WRITE) @ApiOperation({ summary: 'Renomear/desativar departamento' })
  updateDepartment(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCatalogItemDto, @ReqContext() c: RequestContext) { return this.svc.update('department', u, id, dto, c); }

  @Get('positions') @RequirePermissions(PERMISSIONS.EMPLOYEES_READ) @ApiOperation({ summary: 'Cargos' })
  positions(@CurrentUser() u: AuthUser) { return this.svc.list('position', u.companyId); }

  @Post('positions') @RequirePermissions(PERMISSIONS.EMPLOYEES_WRITE) @ApiOperation({ summary: 'Criar cargo' })
  createPosition(@CurrentUser() u: AuthUser, @Body() dto: CatalogItemDto, @ReqContext() c: RequestContext) { return this.svc.create('position', u, dto, c); }

  @Patch('positions/:id') @RequirePermissions(PERMISSIONS.EMPLOYEES_WRITE) @ApiOperation({ summary: 'Renomear/desativar cargo' })
  updatePosition(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCatalogItemDto, @ReqContext() c: RequestContext) { return this.svc.update('position', u, id, dto, c); }
}

@Module({ controllers: [CatalogController], providers: [CatalogService] })
export class CatalogModule {}
