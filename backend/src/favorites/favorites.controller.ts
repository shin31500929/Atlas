import { Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import type { User } from '../users/users.service';
import { FavoritesService } from './favorites.service';

@Controller()
export class FavoritesController {
  constructor(private readonly favoritesService: FavoritesService) {}

  /** GET /favorites?limit=20&offset=0 自分のお気に入り一覧 */
  @Get('favorites')
  list(
    @CurrentUser() user: User,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.favoritesService.list(user.id, {
      limit: limit === undefined ? undefined : Number(limit),
      offset: offset === undefined ? undefined : Number(offset),
    });
  }

  /**
   * GET /favorites/ids?postIds=1,2,3
   * 渡した投稿のうちお気に入り済みの id だけ返す（一覧の🔖表示用、最大100件）
   */
  @Get('favorites/ids')
  favoritedIds(@CurrentUser() user: User, @Query('postIds') postIds?: string) {
    return this.favoritesService.favoritedPostIds(
      user.id,
      (postIds ?? '').split(',').map((id) => id.trim()),
    );
  }

  /** GET /posts/:id/favorite お気に入りしているか */
  @Get('posts/:id/favorite')
  status(@CurrentUser() user: User, @Param('id') id: string) {
    return this.favoritesService.status(user.id, id);
  }

  /** POST /posts/:id/favorite お気に入り登録（何度呼んでも1件だけ） */
  @Post('posts/:id/favorite')
  add(@CurrentUser() user: User, @Param('id') id: string) {
    return this.favoritesService.add(user.id, id);
  }

  /** DELETE /posts/:id/favorite お気に入り解除 */
  @Delete('posts/:id/favorite')
  remove(@CurrentUser() user: User, @Param('id') id: string) {
    return this.favoritesService.remove(user.id, id);
  }
}
