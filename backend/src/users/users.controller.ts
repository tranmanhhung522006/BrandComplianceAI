import {
  Controller,
  ForbiddenException,
  Get,
  UseGuards,
} from '@nestjs/common';

import {
  AuthGuard,
} from '../auth/auth.guard.js';

import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { canCreateCampaign } from '../auth/campaign-creation.js';

import {
  UsersService,
} from './users.service.js';

@Controller('users')
@UseGuards(AuthGuard)
export class UsersController {
  constructor(
    private readonly usersService:
      UsersService,
  ) {}

  @Get()
  findAll(@CurrentUser() user: AuthenticatedUser) {
    if (!user || !canCreateCampaign(user.email)) throw new ForbiddenException('System Owner access required');
    return this.usersService.findAll();
  }
}