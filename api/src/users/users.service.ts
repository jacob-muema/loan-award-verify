import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';

const SAFE_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  createdById: true,
  createdAt: true,
  _count: {
    select: {
      entries: true,
      finalValidations: true,
    },
  },
} as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.user.findMany({
      select: SAFE_USER_SELECT,
      orderBy: { createdAt: 'desc' },
    });
  }

  async createUser(dto: CreateUserDto, superAdminId: number) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException(`A user with email "${email}" already exists`);
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    return this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email,
        passwordHash,
        role: dto.role,
        createdById: superAdminId,
      },
      select: SAFE_USER_SELECT,
    });
  }

  async updateStatus(userId: number, isActive: boolean, superAdminId: number) {
    if (userId === superAdminId && !isActive) {
      throw new BadRequestException(
        'Super Admin cannot deactivate their own account',
      );
    }

    const existing = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!existing) {
      throw new NotFoundException(`User #${userId} not found`);
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: { isActive },
      select: SAFE_USER_SELECT,
    });
  }
}
