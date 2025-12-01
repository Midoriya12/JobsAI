import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { PrismaModule } from './prisma/prisma.module';
import { UserModule } from './user/user.module';
import { JobModule } from './job/job.module';
import { OpenAIModule } from './openai/openai.module';
import { StorageModule } from './storage/storage.module';
import { AutomationModule } from './automation/automation.module';

@Module({
  imports: [
    ScheduleModule.forRoot(), // Enable scheduled tasks
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '..', 'uploads'),
      serveRoot: '/uploads',
    }),
    AuthModule,
    PrismaModule,
    UserModule,
    JobModule,
    OpenAIModule,
    StorageModule,
    AutomationModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
