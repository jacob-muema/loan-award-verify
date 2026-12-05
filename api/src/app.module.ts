import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { LettersModule } from './letters/letters.module';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [PrismaModule, AuthModule, UsersModule, LettersModule],
})
export class AppModule {}
