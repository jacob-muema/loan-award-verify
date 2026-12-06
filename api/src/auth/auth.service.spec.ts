import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';
import { RolesGuard } from './roles.guard';

describe('AuthService, JwtStrategy, and RolesGuard', () => {
  let prismaMock: any;
  let jwtServiceMock: any;
  let authService: AuthService;
  let jwtStrategy: JwtStrategy;

  beforeEach(() => {
    prismaMock = {
      user: {
        findUnique: jest.fn(),
      },
    };
    jwtServiceMock = {
      signAsync: jest.fn().mockResolvedValue('signed-jwt-token'),
    };
    authService = new AuthService(prismaMock, jwtServiceMock);
    jwtStrategy = new JwtStrategy(prismaMock);
  });

  describe('AuthService.login', () => {
    it('normalizes email and returns accessToken and safe user payload on valid credentials', async () => {
      const passwordHash = await bcrypt.hash('password123', 4);
      prismaMock.user.findUnique.mockResolvedValue({
        id: 7,
        name: 'Alice Clerk',
        email: 'clerk@loanaward.dev',
        passwordHash,
        role: Role.DATA_ENTRY_CLERK,
        isActive: true,
      });

      const result = await authService.login({
        email: '  CLERK@loanaward.dev ',
        password: 'password123',
      });

      expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'clerk@loanaward.dev' },
      });
      expect(jwtServiceMock.signAsync).toHaveBeenCalledWith({
        sub: 7,
        email: 'clerk@loanaward.dev',
        role: Role.DATA_ENTRY_CLERK,
        name: 'Alice Clerk',
      });
      expect(result).toEqual({
        accessToken: 'signed-jwt-token',
        user: {
          id: 7,
          name: 'Alice Clerk',
          email: 'clerk@loanaward.dev',
          role: Role.DATA_ENTRY_CLERK,
          isActive: true,
        },
      });
      expect((result.user as any).passwordHash).toBeUndefined();
    });

    it('rejects unknown email with UnauthorizedException', async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);

      await expect(
        authService.login({ email: 'missing@loanaward.dev', password: 'password123' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('rejects deactivated accounts with UnauthorizedException', async () => {
      const passwordHash = await bcrypt.hash('password123', 4);
      prismaMock.user.findUnique.mockResolvedValue({
        id: 8,
        name: 'Inactive Validator',
        email: 'inactive@loanaward.dev',
        passwordHash,
        role: Role.VALIDATOR,
        isActive: false,
      });

      await expect(
        authService.login({
          email: 'inactive@loanaward.dev',
          password: 'password123',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('rejects invalid password with UnauthorizedException', async () => {
      const passwordHash = await bcrypt.hash('correct-password', 4);
      prismaMock.user.findUnique.mockResolvedValue({
        id: 9,
        name: 'Validator',
        email: 'val@loanaward.dev',
        passwordHash,
        role: Role.VALIDATOR,
        isActive: true,
      });

      await expect(
        authService.login({ email: 'val@loanaward.dev', password: 'wrong-password' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('JwtStrategy.validate', () => {
    it('returns active user and rejects missing or deactivated user', async () => {
      prismaMock.user.findUnique.mockResolvedValueOnce({
        id: 1,
        name: 'Admin',
        email: 'admin@loanaward.dev',
        role: Role.SUPER_ADMIN,
        isActive: true,
      });

      await expect(
        jwtStrategy.validate({
          sub: 1,
          email: 'admin@loanaward.dev',
          role: Role.SUPER_ADMIN,
          name: 'Admin',
        }),
      ).resolves.toEqual(
        expect.objectContaining({ id: 1, role: Role.SUPER_ADMIN, isActive: true }),
      );

      prismaMock.user.findUnique.mockResolvedValueOnce({
        id: 2,
        name: 'Deactivated',
        email: 'off@loanaward.dev',
        role: Role.VALIDATOR,
        isActive: false,
      });

      await expect(
        jwtStrategy.validate({
          sub: 2,
          email: 'off@loanaward.dev',
          role: Role.VALIDATOR,
          name: 'Deactivated',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('RolesGuard.canActivate', () => {
    const makeContext = (user: any): ExecutionContext =>
      ({
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({ user }),
        }),
      }) as unknown as ExecutionContext;

    it('allows routes without @Roles metadata and enforces role matching when metadata exists', () => {
      const reflector = new Reflector();
      const guard = new RolesGuard(reflector);

      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValueOnce(undefined);
      expect(guard.canActivate(makeContext(undefined))).toBe(true);

      jest
        .spyOn(reflector, 'getAllAndOverride')
        .mockReturnValueOnce([Role.SUPER_ADMIN, Role.FINAL_VALIDATOR]);
      expect(guard.canActivate(makeContext(undefined))).toBe(false);

      jest
        .spyOn(reflector, 'getAllAndOverride')
        .mockReturnValueOnce([Role.SUPER_ADMIN, Role.FINAL_VALIDATOR]);
      expect(
        guard.canActivate(makeContext({ id: 1, role: Role.DATA_ENTRY_CLERK })),
      ).toBe(false);

      jest
        .spyOn(reflector, 'getAllAndOverride')
        .mockReturnValueOnce([Role.SUPER_ADMIN, Role.FINAL_VALIDATOR]);
      expect(
        guard.canActivate(makeContext({ id: 2, role: Role.FINAL_VALIDATOR })),
      ).toBe(true);
    });
  });
});
