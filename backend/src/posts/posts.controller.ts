import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { PostsService, type PostTrip } from './posts.service';

@Controller('posts')
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  /**
   * GET /posts?limit=20&offset=0&liked=true
   * limit / offset でページ送り、liked でいいね済みの投稿だけに絞れる。
   */
  @Get()
  findAll(
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @Query('liked') liked?: string,
  ) {
    return this.postsService.findAll({
      limit: limit === undefined ? undefined : Number(limit),
      offset: offset === undefined ? undefined : Number(offset),
      liked: liked === 'true' ? true : liked === 'false' ? false : undefined,
    });
  }

  /** GET /posts/:id 投稿1件の詳細（issue #27） */
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.postsService.findOne(id);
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
    // trip は移動記録から投稿したときだけ入る。
    // multipart で送られると JSON 文字列になるので、両方受け取れる型にしている。
    @Body() body: { content: string; trip?: PostTrip | string },
    @UploadedFile() image?: Express.Multer.File,
  ) {
    return this.postsService.create(body, image);
  }

  @Post(':id/likes')
  like(@Param('id') id: string) {
    return this.postsService.like(id);
  }

  @Delete(':id/likes')
  unlike(@Param('id') id: string) {
    return this.postsService.unlike(id);
  }
}
