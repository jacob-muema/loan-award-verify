import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { LetterStatus, Role } from '@prisma/client';
import * as crypto from 'crypto';
import type { Response } from 'express';
import * as fs from 'fs';
import { diskStorage } from 'multer';
import * as path from 'path';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { FinalValidationDto } from './dto/final-validation.dto';
import { SubmitEntryDto } from './dto/submit-entry.dto';
import { UploadLetterDto } from './dto/upload-letter.dto';
import { AuthUser, LettersService } from './letters.service';

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
]);

function getUploadDir(): string {
  const dir = path.resolve(process.env.UPLOAD_DIR || './uploads');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('letters')
export class LettersController {
  constructor(private readonly lettersService: LettersService) {}

  @Get()
  findAll(
    @Query('status') status: LetterStatus | undefined,
    @Query('search') search: string | undefined,
    @Query('vendor') vendor: string | undefined,
    @Query('dateFrom') dateFrom: string | undefined,
    @Query('dateTo') dateTo: string | undefined,
    @Req() req: { user: AuthUser },
  ) {
    return this.lettersService.findAll(
      { status, search, vendor, dateFrom, dateTo },
      req.user,
    );
  }

  @Get('analytics')
  @Roles(Role.SUPER_ADMIN, Role.FINAL_VALIDATOR)
  getAnalytics(
    @Query('vendor') vendor: string | undefined,
    @Query('dateFrom') dateFrom: string | undefined,
    @Query('dateTo') dateTo: string | undefined,
    @Req() req: { user: AuthUser },
  ) {
    return this.lettersService.getAnalytics(
      { vendor, dateFrom, dateTo },
      req.user,
    );
  }

  @Get('export')
  @Roles(Role.SUPER_ADMIN, Role.FINAL_VALIDATOR)
  async exportCsv(
    @Query('status') status: string | undefined,
    @Query('search') search: string | undefined,
    @Query('vendor') vendor: string | undefined,
    @Query('dateFrom') dateFrom: string | undefined,
    @Query('dateTo') dateTo: string | undefined,
    @Req() req: { user: AuthUser },
    @Res() res: Response,
  ) {
    const { csv, fileName } = await this.lettersService.exportLettersCsv(
      { status, search, vendor, dateFrom, dateTo },
      req.user,
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    return res.send(csv);
  }

  @Get('queue-counts')
  getQueueCounts(@Req() req: { user: AuthUser }) {
    return this.lettersService.getQueueCounts(req.user);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: { user: AuthUser },
  ) {
    return this.lettersService.findOne(id, req.user);
  }

  @Get(':id/document')
  async downloadDocument(
    @Param('id', ParseIntPipe) id: number,
    @Res() res: Response,
  ) {
    const doc = await this.lettersService.getDocumentInfo(id);
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${encodeURIComponent(doc.fileName)}"`,
    );
    if (doc.mimeType === 'image/svg+xml') {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; style-src 'unsafe-inline'",
      );
    }
    return res.sendFile(doc.filePath);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN)
  @UseInterceptors(
    FileInterceptor('document', {
      storage: diskStorage({
        destination: (_req, _file, cb) => cb(null, getUploadDir()),
        filename: (_req, file, cb) => {
          const ext = path.extname(file.originalname).toLowerCase() || '.bin';
          const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
          cb(null, uniqueName);
        },
      }),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
          cb(
            new BadRequestException(
              'Only PDF, PNG, JPG, WEBP, and SVG files are supported',
            ),
            false,
          );
          return;
        }
        cb(null, true);
      },
    }),
  )
  uploadLetter(
    @Body() dto: UploadLetterDto,
    @Req() req: { user: AuthUser },
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.lettersService.uploadLetter(
      dto,
      req.user.id,
      file
        ? {
            filename: file.filename,
            originalname: file.originalname,
            mimetype: file.mimetype,
          }
        : undefined,
    );
  }

  @Post(':id/data-entry')
  @Roles(Role.DATA_ENTRY_CLERK)
  submitDataEntry(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmitEntryDto,
    @Req() req: { user: AuthUser },
  ) {
    return this.lettersService.submitDataEntry(id, dto, req.user.id);
  }

  @Post(':id/validate')
  @Roles(Role.VALIDATOR)
  submitValidation(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmitEntryDto,
    @Req() req: { user: AuthUser },
  ) {
    return this.lettersService.submitValidation(id, dto, req.user.id);
  }

  @Post(':id/final-validate')
  @Roles(Role.FINAL_VALIDATOR, Role.VALIDATOR)
  submitFinalValidation(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: FinalValidationDto,
    @Req() req: { user: AuthUser },
  ) {
    return this.lettersService.submitFinalValidation(id, dto, req.user.id);
  }
}
