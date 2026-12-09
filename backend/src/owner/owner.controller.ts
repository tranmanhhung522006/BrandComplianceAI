import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { OwnerService } from './owner.service.js';

@Controller('owner')
@UseGuards(AuthGuard)
export class OwnerController {
  constructor(private readonly service: OwnerService) {}

  @Get('overview')
  overview(@CurrentUser() user: AuthenticatedUser) { return this.service.overview(user); }

  @Get('users')
  users(@CurrentUser() user: AuthenticatedUser, @Query('page') page?: string, @Query('q') q?: string) {
    return this.service.users(user, page, q);
  }

  @Get('campaigns')
  campaigns(@CurrentUser() user: AuthenticatedUser, @Query('page') page?: string, @Query('q') q?: string, @Query('status') status?: string) {
    return this.service.campaigns(user, page, q, status);
  }
}
