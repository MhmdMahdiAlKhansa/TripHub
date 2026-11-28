import { EmailAdminController } from './email-admin.controller';
import { StaffController } from './staff.controller';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminController } from './admin.controller';
import { PlatformGuard } from './admin.guards';
import { AdminService } from './admin.service';

@Module({
  imports: [AuthModule],
  controllers: [AdminController, EmailAdminController, StaffController],
  providers: [AdminService, PlatformGuard],
})
export class AdminModule {}
