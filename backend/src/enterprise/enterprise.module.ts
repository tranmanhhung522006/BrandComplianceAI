import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { EnterpriseController } from './enterprise.controller.js';
import { EnterpriseService } from './enterprise.service.js';
@Module({ imports: [AuthModule], controllers: [EnterpriseController], providers: [EnterpriseService] })
export class EnterpriseModule {}
