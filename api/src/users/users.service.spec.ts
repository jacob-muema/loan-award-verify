import { BadRequestException, ConflictException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  let prismaMock: any;

  beforeEach(() => {
    prismaMock = {
      user: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
    };
    service = new UsersService(prismaMock);
  });

  it('throws ConflictException when creating a user with an existing email', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: 5, email: 'clerk@dev.io' });

    await expect(
      service.createUser(
        {
          name: 'Clerk Test',
          email: 'CLERK@dev.io',
          password: 'password123',
          role: Role.DATA_ENTRY_CLERK,
        },
        1,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('creates a new clerk or validator with hashed password and createdById', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);
    prismaMock.user.create.mockImplementation(async ({ data }: any) => ({
      id: 9,
      name: data.name,
      email: data.email,
      role: data.role,
      isActive: true,
      createdById: data.createdById,
      createdAt: new Date(),
      _count: { entries: 0, finalValidations: 0 },
    }));

    const created = await service.createUser(
      {
        name: 'New Validator',
        email: 'Validator9@Test.Dev',
        password: 'password123',
        role: Role.VALIDATOR,
      },
      1,
    );

    expect(created.email).toBe('validator9@test.dev');
    expect(created.role).toBe(Role.VALIDATOR);
    expect(created.createdById).toBe(1);
    const callData = prismaMock.user.create.mock.calls[0][0].data;
    expect(callData.passwordHash).toBeDefined();
    expect(callData.passwordHash).not.toBe('password123');
  });

  it('prevents Super Admin from deactivating themselves', async () => {
    await expect(service.updateStatus(1, false, 1)).rejects.toThrow(
      BadRequestException,
    );
  });
});
