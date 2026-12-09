import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { OwnerController } from './owner.controller.js';
import { OwnerService } from './owner.service.js';

@Module({ imports: [AuthModule], controllers: [OwnerController], providers: [OwnerService] })
export class OwnerModule {}
