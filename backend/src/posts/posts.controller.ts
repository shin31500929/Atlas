import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { CurrentUser } from '../auth/current-user.decorator';
import type { User } from '../users/users.service';
import { PostsService, type PostTrip } from './posts.service';

@Controller('posts')
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  /**
   * GET /posts?limit=20&offset=0&liked=true&mine=true
   * limit / offset でページ送り、liked でいいね済みの投稿だけ、
   * mine でログイン中のユーザーの投稿だけに絞れる。
   */
  @Get()
  findAll(
    @CurrentUser() user: User,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @Query('liked') liked?: string,
    @Query('mine') mine?: string,
  ) {
    return this.postsService.findAll(user.id, {
      limit: limit === undefined ? undefined : Number(limit),
      offset: offset === undefined ? undefined : Number(offset),
      liked: liked === 'true' ? true : liked === 'false' ? false : undefined,
      mine: mine === 'true',
    });
  }

  /**
   * GET /posts/profile?limit=20&offset=0
   * プロフィールの「投稿」タブ。自分の投稿を、タイムラインに出さない
   * 記録中の投稿（写真・動画・コメント）も混ぜて新しい順に返す。
   * （:id より前に置かないと "profile" が id 扱いになる）
   */
  @Get('profile')
  findProfileFeed(
    @CurrentUser() user: User,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.postsService.findProfileFeed(user.id, {
      limit: limit === undefined ? undefined : Number(limit),
      offset: offset === undefined ? undefined : Number(offset),
    });
  }

  /** GET /posts/:id 投稿1件の詳細（issue #27） */
  @Get(':id')
  findOne(@CurrentUser() user: User, @Param('id') id: string) {
    return this.postsService.findOne(user.id, id);
  }

  @Post()
  @UseInterceptors(
    FileInterceptor('image', {
      storage: diskStorage({
        destination: './uploads/posts',
        filename: (_req, file, callback) => {
          const filename = `${Date.now()}${extname(file.originalname)}`;
          callback(null, filename);
        },
      }),
    }),
  )
  create(
    @CurrentUser() user: User,
    // trip は移動記録から投稿したときだけ入る。
    // multipart で送られると JSON 文字列になるので、両方受け取れる型にしている。
    @Body() body: { content: string; trip?: PostTrip | string },
    @UploadedFile() image?: Express.Multer.File,
  ) {
    return this.postsService.create(user.id, body, image);
  }

  /** DELETE /posts/:id 自分の投稿を削除する（他人の投稿は 404） */
  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: User, @Param('id') id: string) {
    return this.postsService.remove(user.id, id);
  }

  @Post(':id/likes')
  like(@CurrentUser() user: User, @Param('id') id: string) {
    return this.postsService.like(user.id, id);
  }

  @Delete(':id/likes')
  unlike(@CurrentUser() user: User, @Param('id') id: string) {
    return this.postsService.unlike(user.id, id);
  }
}
