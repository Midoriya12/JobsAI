import { Module } from '@nestjs/common';
import { UserService } from './user.service';
import { UserController } from './user.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { StorageModule } from '../storage/storage.module';
import { OpenAIModule } from '../openai/openai.module';

@Module({
  imports: [PrismaModule, StorageModule, OpenAIModule],
  providers: [UserService],
  controllers: [UserController],
})
export class UserModule {}
