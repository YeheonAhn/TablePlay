import { Body, Controller, Get, Post, Query, Redirect, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { AuthenticatedRequest } from './auth.types';

type RegisterBody = { email?: string; nickname?: string; password?: string };
type LoginBody = { email?: string; password?: string };

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  register(@Body() body: RegisterBody) {
    return this.authService.register(
      body.email?.trim().toLowerCase() ?? '',
      body.nickname?.trim() ?? '',
      body.password ?? '',
    );
  }

  @Post('login')
  login(@Body() body: LoginBody) {
    return this.authService.login(body.email?.trim().toLowerCase() ?? '', body.password ?? '');
  }

  @Get('google')
  @Redirect()
  startGoogleLogin() {
    return { url: this.authService.getGoogleAuthorizationUrl(), statusCode: 302 };
  }

  @Get('google/callback')
  @Redirect()
  async googleCallback(@Query('code') code = '', @Query('state') state = '') {
    const result = await this.authService.loginWithGoogle(code, state);
    const frontendOrigin = process.env.FRONTEND_ORIGIN?.trim() || 'http://localhost:5173';
    return {
      url: `${frontendOrigin}/#google_token=${encodeURIComponent(result.accessToken)}`,
      statusCode: 302,
    };
  }

  @Get('me')
  @UseGuards(AuthGuard)
  getCurrentUser(@Req() request: AuthenticatedRequest) {
    return request.user;
  }
}
