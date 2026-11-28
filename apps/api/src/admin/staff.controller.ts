import { BadRequestException, Body, ConflictException, Controller, Get, HttpCode, Inject, NotFoundException, Post, Req, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { PrismaClient } from '@triphub/database';
import { z } from 'zod';
import { SessionGuard, StepUpGuard, type AuthedRequest } from '../auth/auth.guards';
import { PRISMA } from '../database/database.module';
import { RateLimit } from '../ratelimit/ratelimit';
import { PlatformGuard, RequirePlatformPermission } from './admin.guards';

const SetRoleDto = z.object({ email: z.string().trim().toLowerCase().max(254).pipe(z.email()), role: z.enum(['NONE', 'SUPPORT', 'VERIFIER', 'FINANCE', 'ADMIN']) }).strict();

/**
 * Platform staff management (administrators only). Granting a role does not grant access by itself: every staff
 * session must have passed two-step sign-in, so a new staff member must enable it first. An administrator cannot
 * remove their own administrator role, so the platform can never be left without one by accident.
 */
@ApiTags('admin')
@Controller({ path: 'admin/staff', version: '1' })
@UseGuards(SessionGuard, PlatformGuard)
export class StaffController {
  constructor(@Inject(PRISMA) private readonly db: PrismaClient) {}

  @Get()
  @RequirePlatformPermission('staff.manage')
  async list() {
    const rows = await this.db.user.findMany({
      where: { platformRole: { not: 'NONE' }, status: 'ACTIVE' },
      select: { id: true, email: true, displayName: true, platformRole: true, mfaEnabledAt: true, createdAt: true },
      orderBy: { email: 'asc' },
    });
    return { staff: rows.map((u) => ({ id: u.id, email: u.email, name: u.displayName, role: u.platformRole, twoStepEnabled: !!u.mfaEnabledAt, since: u.createdAt })) };
  }

  @Post('role')
  @HttpCode(200)
  @RateLimit({ limit: 20, windowSec: 60 })
  @RequirePlatformPermission('staff.manage')
  @UseGuards(StepUpGuard)
  async setRole(@Req() req: AuthedRequest, @Body() body: unknown) {
    const r = SetRoleDto.safeParse(body);
    if (!r.success) throw new BadRequestException({ code: 'validation_error' });
    const target = await this.db.user.findUnique({ where: { email: r.data.email } });
    if (!target || target.status !== 'ACTIVE' || !target.emailVerifiedAt) throw new NotFoundException({ code: 'user_not_found' });
    if (target.id === req.user!.id && r.data.role !== 'ADMIN') throw new ConflictException({ code: 'cannot_demote_self' });
    const before = target.platformRole;
    await this.db.$transaction([
      this.db.user.update({ where: { id: target.id }, data: { platformRole: r.data.role } }),
      // A role change ends the person's sessions, so the new permissions apply at their next sign-in.
      this.db.session.updateMany({ where: { userId: target.id, revokedAt: null, ...(target.id === req.user!.id ? { id: { not: req.session!.id } } : {}) }, data: { revokedAt: new Date() } }),
      this.db.auditEvent.create({ data: { action: 'staff.role_changed', actorId: req.user!.id, entityType: 'user', entityId: target.id, meta: { from: before, to: r.data.role } } }),
    ]);
    return { staff: { email: target.email, role: r.data.role, twoStepEnabled: !!target.mfaEnabledAt } };
  }
}
