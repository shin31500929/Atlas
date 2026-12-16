import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { CurrentUser } from '../auth/current-user.decorator';
import type { User } from '../users/users.service';
import {
  MomentsService,
  mediaTypeOf,
  type CreateMomentInput,
} from './moments.service';
import { RecordsService } from './records.service';

/** 記録中の投稿で受け付けるファイルの上限（動画があるので大きめ） */
export const MAX_MOMENT_MEDIA_BYTES = 200 * 1024 * 1024;

@Controller('records')
export class RecordsController {
  constructor(
    private readonly recordsService: RecordsService,
    private readonly momentsService: MomentsService,
  ) {}

  @Get()
  findAll(@CurrentUser() user: User) {
    return this.recordsService.findAll(user.id);
  }

  @Post()
  create(
    @CurrentUser() user: User,
    @Body() body: { title: string; startedAt: string },
  ) {
    return this.recordsService.create(user.id, body);
  }

  /**
   * 記録を終了する。
   * オフライン中に終わった記録をあとから送るときは、実際の終了時刻を endedAt で渡す。
   * 本文が無ければ「今」で終了扱い。
   */
  @Patch(':id')
  end(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body?: { endedAt?: string | null },
  ) {
    return this.recordsService.end(user.id, id, body?.endedAt ?? null);
  }

  @Patch(':id/details')
  updateDetails(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body()
    body: {
      story?: string | null;
      tags?: string[];
    },
  ) {
    return this.recordsService.updateDetails(user.id, id, body);
  }

  @Post(':id/locations')
  addLocation(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body()
    body: {
      latitude: number;
      longitude: number;
      recordedAt: string;
    },
  ) {
    return this.recordsService.addLocation(user.id, id, body);
  }

  /**
   * 座標をまとめて追加する。
   * オフライン中に端末へためておいたGPSログを、ネット復帰後に一括で送るのに使う。
   */
  @Post(':id/locations/bulk')
  addLocations(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body()
    body: {
      locations: {
        latitude: number;
        longitude: number;
        recordedAt: string;
      }[];
    },
  ) {
    return this.recordsService.addLocations(user.id, id, body?.locations ?? []);
  }

  /** 自分の記録か、投稿された記録だけ返す（それ以外は 404） */
  @Get(':id')
  async findOne(@CurrentUser() user: User, @Param('id') id: string) {
    const record = await this.recordsService.findOne(user.id, id);

    if (!record) {
      throw new NotFoundException('Record not found');
    }

    return record;
  }

  @Get(':id/locations')
  findLocations(@CurrentUser() user: User, @Param('id') id: string) {
    return this.recordsService.findLocations(user.id, id);
  }

  /**
   * 記録中の投稿（写真・動画・コメント）を足す。multipart で送る。
   * media: 画像か動画のファイル（無くてもよい）
   * comment / clientId / latitude / longitude / recordedAt: テキスト
   */
  @Post(':id/moments')
  @UseInterceptors(
    FileInterceptor('media', {
      storage: diskStorage({
        destination: './uploads/moments',
        filename: (_req, file, callback) => {
          const random = Math.random().toString(36).slice(2, 8);
          callback(
            null,
            `${Date.now()}-${random}${extname(file.originalname).toLowerCase()}`,
          );
        },
      }),
      limits: { fileSize: MAX_MOMENT_MEDIA_BYTES },
      // 画像・動画以外は保存しない
      fileFilter: (_req, file, callback) => {
        callback(null, mediaTypeOf(file.mimetype) !== null);
      },
    }),
  )
  addMoment(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: CreateMomentInput,
    @UploadedFile() media?: Express.Multer.File,
  ) {
    return this.momentsService.create(user.id, id, body ?? {}, media);
  }

  /** 記録中の投稿を古い順に返す（記録を見られる人だけ） */
  @Get(':id/moments')
  findMoments(@CurrentUser() user: User, @Param('id') id: string) {
    return this.momentsService.findAll(user.id, id);
  }

  /** 自分の記録の投稿を1件削除する（他人の記録は 404） */
  @Delete(':id/moments/:momentId')
  @HttpCode(204)
  removeMoment(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Param('momentId') momentId: string,
  ) {
    return this.momentsService.remove(user.id, id, momentId);
  }
}
