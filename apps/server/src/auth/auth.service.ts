import {
  ConflictException,
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { AccountStatus, User } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { AuthenticatedUser } from './auth.types';

type TokenPayload = {
  sub: string;
  email: string;
  exp: number;
};

type GoogleProfile = {
  sub: string;
  email: string;
  email_verified?: boolean;
  name?: string;
};

const TOKEN_TTL_SECONDS = 60 * 60;

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async register(email: string, nickname: string, password: string) {
    this.validateCredentials(email, nickname, password);

    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      throw new ConflictException('Email is already registered.');
    }

    const user = await this.prisma.user.create({
      data: {
        email,
        nickname,
        passwordHash: this.hashPassword(password),
      },
    });

    return this.createAuthResponse(user);
  }

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user || !this.verifyPassword(password, user.passwordHash)) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (user.accountStatus !== AccountStatus.ACTIVE) {
      throw new UnauthorizedException('This account is not active.');
    }

    return this.createAuthResponse(user);
  }

  getGoogleAuthorizationUrl(): string {
    const google = this.getGoogleConfig();
    const state = this.createSignedValue({
      nonce: randomBytes(16).toString('hex'),
      exp: Math.floor(Date.now() / 1000) + 600,
    });
    const parameters = new URLSearchParams({
      client_id: google.clientId,
      redirect_uri: google.redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
    });

    return `https://accounts.google.com/o/oauth2/v2/auth?${parameters.toString()}`;
  }

  async loginWithGoogle(code: string, state: string) {
    if (!code || !state) {
      throw new BadRequestException('Google authorization code and state are required.');
    }

    this.verifySignedValue(state);
    const google = this.getGoogleConfig();
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: google.clientId,
        client_secret: google.clientSecret,
        redirect_uri: google.redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenResponse.ok) {
      throw new UnauthorizedException('Google authorization failed.');
    }

    const token = (await tokenResponse.json()) as { access_token?: string };
    if (!token.access_token) {
      throw new UnauthorizedException('Google access token was not returned.');
    }

    const profileResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${token.access_token}` },
    });
    if (!profileResponse.ok) {
      throw new UnauthorizedException('Google profile could not be loaded.');
    }

    const profile = (await profileResponse.json()) as GoogleProfile;
    if (!profile.sub || !profile.email || profile.email_verified !== true) {
      throw new UnauthorizedException('A verified Google email is required.');
    }

    const user = await this.findOrCreateGoogleUser(profile);
    return this.createAuthResponse(user);
  }

  async authenticate(token: string): Promise<AuthenticatedUser> {
    const payload = this.verifyToken(token);
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });

    if (!user || user.accountStatus !== AccountStatus.ACTIVE) {
      throw new UnauthorizedException('User is not available.');
    }

    return this.toPublicUser(user);
  }

  private createAuthResponse(user: User) {
    return {
      accessToken: this.createToken({ sub: user.id, email: user.email }),
      user: this.toPublicUser(user),
    };
  }

  private toPublicUser(user: User): AuthenticatedUser {
    return {
      id: user.id,
      email: user.email,
      nickname: user.nickname,
      singleSeotdaPoints: user.singleSeotdaPoints,
      multiSeotdaPoints: user.multiSeotdaPoints,
    };
  }

  private validateCredentials(email: string, nickname: string, password: string) {
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      throw new UnauthorizedException('A valid email is required.');
    }
    if (nickname.length < 2 || nickname.length > 50) {
      throw new UnauthorizedException('Nickname must contain 2 to 50 characters.');
    }
    if (password.length < 8) {
      throw new UnauthorizedException('Password must contain at least 8 characters.');
    }
  }

  hashPassword(password: string): string {
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(password, salt, 64).toString('hex');
    return `scrypt:${salt}:${hash}`;
  }

  verifyPassword(password: string, storedHash: string | null): boolean {
    if (!storedHash) return false;

    const [algorithm, salt, hash] = storedHash.split(':');
    if (algorithm !== 'scrypt' || !salt || !hash) return false;

    const expected = Buffer.from(hash, 'hex');
    const actual = scryptSync(password, salt, expected.length);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }

  private async findOrCreateGoogleUser(profile: GoogleProfile): Promise<User> {
    const existingGoogleUser = await this.prisma.user.findUnique({
      where: { googleId: profile.sub },
    });
    if (existingGoogleUser) return existingGoogleUser;

    const existingEmailUser = await this.prisma.user.findUnique({
      where: { email: profile.email.toLowerCase() },
    });
    if (existingEmailUser) {
      return this.prisma.user.update({
        where: { id: existingEmailUser.id },
        data: { googleId: profile.sub },
      });
    }

    return this.prisma.user.create({
      data: {
        email: profile.email.toLowerCase(),
        nickname: this.createGoogleNickname(profile),
        googleId: profile.sub,
      },
    });
  }

  private createGoogleNickname(profile: GoogleProfile): string {
    const fallback = `GoogleUser_${profile.sub.slice(-8)}`;
    return (profile.name?.trim() || fallback).slice(0, 50);
  }

  private getGoogleConfig() {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    const redirectUri = process.env.GOOGLE_REDIRECT_URI?.trim();
    if (!clientId || !clientSecret || !redirectUri) {
      throw new ServiceUnavailableException(
        'Google login is not configured. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI.',
      );
    }
    return { clientId, clientSecret, redirectUri };
  }

  private createSignedValue(value: object): string {
    const body = this.encode(value);
    return `${body}.${this.sign(body)}`;
  }

  private verifySignedValue(value: string): Record<string, unknown> {
    const [body, signature] = value.split('.');
    if (!body || !signature) throw new UnauthorizedException('Invalid OAuth state.');

    const expected = Buffer.from(this.sign(body));
    const actual = Buffer.from(signature);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      throw new UnauthorizedException('Invalid OAuth state.');
    }

    try {
      const payload = JSON.parse(Buffer.from(body, 'base64url').toString()) as Record<string, unknown>;
      if (typeof payload.exp !== 'number' || payload.exp <= Math.floor(Date.now() / 1000)) {
        throw new Error('Expired state');
      }
      return payload;
    } catch {
      throw new UnauthorizedException('Invalid OAuth state.');
    }
  }

  private createToken(payload: Omit<TokenPayload, 'exp'>): string {
    const header = this.encode({ alg: 'HS256', typ: 'JWT' });
    const body = this.encode({ ...payload, exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS });
    const content = `${header}.${body}`;
    const signature = this.sign(content);
    return `${content}.${signature}`;
  }

  private verifyToken(token: string): TokenPayload {
    const [header, body, signature] = token.split('.');
    if (!header || !body || !signature) {
      throw new UnauthorizedException('Invalid access token.');
    }

    const expectedSignature = Buffer.from(this.sign(`${header}.${body}`));
    const actualSignature = Buffer.from(signature);
    if (
      expectedSignature.length !== actualSignature.length ||
      !timingSafeEqual(expectedSignature, actualSignature)
    ) {
      throw new UnauthorizedException('Invalid access token.');
    }

    try {
      const payload = JSON.parse(Buffer.from(body, 'base64url').toString()) as TokenPayload;
      if (!payload.sub || !payload.email || payload.exp <= Math.floor(Date.now() / 1000)) {
        throw new Error('Expired token');
      }
      return payload;
    } catch {
      throw new UnauthorizedException('Invalid access token.');
    }
  }

  private encode(value: object): string {
    return Buffer.from(JSON.stringify(value)).toString('base64url');
  }

  private sign(value: string): string {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error('JWT_SECRET is not configured.');
    return createHmac('sha256', secret).update(value).digest('base64url');
  }
}
