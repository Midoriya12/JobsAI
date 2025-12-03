import {
  Controller,
  Get,
  UseGuards,
  Request,
  Patch,
  Body,
  UseInterceptors,
  UploadedFile,
  Post,
} from '@nestjs/common';
import { UserService } from './user.service';
import { AuthGuard } from '@nestjs/passport';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';

@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @UseGuards(AuthGuard('jwt'))
  @Get('profile')
  async getProfile(@Request() req) {
    return this.userService.getProfile(req.user.id);
  }

  @UseGuards(AuthGuard('jwt'))
  @Patch('profile')
  updateProfile(@Request() req, @Body() body: any) {
    return this.userService.updateProfile(req.user.id, body);
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('resume')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(), // Use memory storage for S3 upload
      limits: {
        fileSize: 10 * 1024 * 1024, // 10MB max
      },
      fileFilter: (req, file, cb) => {
        if (
          file.mimetype === 'application/pdf' ||
          file.mimetype ===
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        ) {
          cb(null, true);
        } else {
          cb(new Error('Only PDF and DOCX files are allowed'), false);
        }
      },
    }),
  )
  async uploadResume(
    @Request() req,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.userService.uploadResume(req.user.id, file);
  }

  @UseGuards(AuthGuard('jwt'))
  @Get('application-profile')
  async getApplicationProfile(@Request() req) {
    return this.userService.getOrCreateApplicationProfile(req.user.id);
  }

  @UseGuards(AuthGuard('jwt'))
  @Patch('application-profile')
  async updateApplicationProfile(@Request() req, @Body() body: any) {
    return this.userService.updateApplicationProfile(req.user.id, body);
  }
}
