import { Body, Controller, Get, Header, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { EnterpriseService } from './enterprise.service.js';

@Controller('enterprise')
@UseGuards(AuthGuard)
export class EnterpriseController {
  constructor(private readonly service: EnterpriseService) {}
  @Get('campaigns') @Header('Cache-Control','private, no-store') campaigns(@CurrentUser() u: AuthenticatedUser) { return this.service.campaigns(u.id); }
  @Get('campaigns/:id') @Header('Cache-Control','private, no-store') overview(@Param('id',ParseIntPipe) id: number,@CurrentUser() u: AuthenticatedUser,@Query('page') page?: string) { return this.service.overview(id,u.id,page); }
  @Get('versions/:id') @Header('Cache-Control','private, no-store') version(@Param('id',ParseIntPipe) id: number,@CurrentUser() u: AuthenticatedUser) { return this.service.version(id,u.id,u.email); }
  @Post('versions/:id/annotations') annotate(@Param('id',ParseIntPipe) id: number,@CurrentUser() u: AuthenticatedUser,@Body() body: unknown) { return this.service.annotate(id,u.id,body,u.email); }
  @Patch('versions/:id/assignment') assign(@Param('id',ParseIntPipe) id: number,@CurrentUser() u: AuthenticatedUser,@Body() body: unknown) { return this.service.assign(id,u.id,body); }
  @Get('versions/:id/integrity') @Header('Cache-Control','private, no-store') integrity(@Param('id',ParseIntPipe) id: number,@CurrentUser() u: AuthenticatedUser) { return this.service.integrity(id,u.id); }
  @Get('versions/:id/release-record') @Header('Cache-Control','private, no-store') release(@Param('id',ParseIntPipe) id: number,@CurrentUser() u: AuthenticatedUser) { return this.service.releaseRecord(id,u.id); }
  @Patch('notifications/:id/read') read(@Param('id',ParseIntPipe) id:number,@CurrentUser() u:AuthenticatedUser){return this.service.markRead(id,u.id);}
}
