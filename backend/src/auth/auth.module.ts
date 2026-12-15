import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { UsersController } from '../users/users.controller';
import { UsersService } from '../users/users.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { TokenService } from './token.service';

@Global()
@Module({
  controllers: [AuthController, UsersController],
  providers: [
    AuthService,
    TokenService,
    UsersService,
    // すべての API にログインを必須にする（@Public() が付いたものを除く）
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
  exports: [UsersService, TokenService],
})
export class AuthModule {}
