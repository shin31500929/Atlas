import { Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { FavoritesService } from './favorites.service';

/**
 * ログイン機能ができるまでの仮のユーザーID（users.id は 1 から振られるので 0 は誰とも被らない）。
 * 認証が入ったら @CurrentUser() のユーザーIDに置き換える。
 */
export const GUEST_USER_ID = '0';

@Controller()
export class FavoritesController {
  constructor(private readonly favoritesService: FavoritesService) {}

  /** GET /favorites?limit=20&offset=0 自分のお気に入り一覧 */
  @Get('favorites')
  list(@Query('limit') limit?: string, @Query('offset') offset?: string) {
    return this.favoritesService.list(GUEST_USER_ID, {
      limit: limit === undefined ? undefined : Number(limit),
      offset: offset === undefined ? undefined : Number(offset),
    });
  }

  /** GET /posts/:id/favorite お気に入りしているか */
  @Get('posts/:id/favorite')
  status(@Param('id') id: string) {
    return this.favoritesService.status(GUEST_USER_ID, id);
  }

  /** POST /posts/:id/favorite お気に入り登録（何度呼んでも1件だけ） */
  @Post('posts/:id/favorite')
  add(@Param('id') id: string) {
    return this.favoritesService.add(GUEST_USER_ID, id);
  }

  /** DELETE /posts/:id/favorite お気に入り解除 */
  @Delete('posts/:id/favorite')
  remove(@Param('id') id: string) {
    return this.favoritesService.remove(GUEST_USER_ID, id);
  }
}
