import { Injectable, Logger } from '@nestjs/common';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private s3Client: S3Client;
  private bucket: string;
  private useLocalStorage: boolean;
  private localStoragePath: string;

  constructor() {
    // Check if we should use local storage
    this.useLocalStorage = process.env.USE_LOCAL_STORAGE === 'true' ||
                          !process.env.S3_ACCESS_KEY ||
                          !process.env.S3_SECRET_KEY;

    if (this.useLocalStorage) {
      this.logger.log('Using local file storage for resumes');
      this.localStoragePath = path.join(process.cwd(), 'uploads', 'resumes');
      // Create uploads directory if it doesn't exist
      if (!fs.existsSync(this.localStoragePath)) {
        fs.mkdirSync(this.localStoragePath, { recursive: true });
      }
      return;
    }

    this.logger.log('Using S3 storage for resumes');
    this.s3Client = new S3Client({
      region: process.env.S3_REGION || 'us-east-2',
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY!,
        secretAccessKey: process.env.S3_SECRET_KEY!,
      },
      endpoint: process.env.S3_ENDPOINT,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
    });

    this.bucket = process.env.S3_BUCKET || 'swipeapply-prod-resumes';
  }

  async uploadResume(
    userId: string,
    file: Express.Multer.File,
  ): Promise<string> {
    if (this.useLocalStorage) {
      return this.uploadResumeLocally(userId, file);
    }

    if (!this.s3Client) {
      throw new Error('S3 client not configured');
    }

    const key = `resumes/${userId}/${Date.now()}-${file.originalname}`;

    try {
      const upload = new Upload({
        client: this.s3Client,
        params: {
          Bucket: this.bucket,
          Key: key,
          Body: file.buffer,
          ContentType: file.mimetype,
        },
      });

      await upload.done();

      // Return the S3 URL
      return `https://${this.bucket}.s3.${process.env.S3_REGION}.amazonaws.com/${key}`;
    } catch (error) {
      this.logger.error('Error uploading to S3:', error);
      throw new Error('Failed to upload file');
    }
  }

  private async uploadResumeLocally(
    userId: string,
    file: Express.Multer.File,
  ): Promise<string> {
    try {
      // Create user-specific directory
      const userDir = path.join(this.localStoragePath, userId);
      if (!fs.existsSync(userDir)) {
        fs.mkdirSync(userDir, { recursive: true });
      }

      const filename = `${Date.now()}-${file.originalname}`;
      const filePath = path.join(userDir, filename);

      // Write file to disk
      fs.writeFileSync(filePath, file.buffer);

      this.logger.log(`Resume uploaded locally for user ${userId}: ${filename}`);

      // Return a local file URL
      return `/uploads/resumes/${userId}/${filename}`;
    } catch (error) {
      this.logger.error('Error uploading resume locally:', error);
      throw new Error('Failed to upload file');
    }
  }

  async getResumeSignedUrl(key: string): Promise<string> {
    if (!this.s3Client) {
      throw new Error('S3 client not configured');
    }

    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
    });

    // URL expires in 1 hour
    return await getSignedUrl(this.s3Client, command, { expiresIn: 3600 });
  }

  extractKeyFromUrl(url: string): string {
    // Extract key from S3 URL
    const match = url.match(/\.com\/(.+)$/);
    return match ? match[1] : url;
  }
}
