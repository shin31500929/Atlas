import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import type { User } from '../users/users.service';
import {
  SearchService,
  type SearchMatch,
  type SearchScope,
} from './search.service';

const SCOPES: SearchScope[] = ['all', 'tag', 'place', 'author'];

const toOptionalNumber = (value?: string) =>
  value === undefined ? undefined : Number(value);

@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  /**
   * GET /search/posts?q=Tokyo&match=partial&limit=20&offset=0
   * q が「#」で始まるとタグ検索。match=exact で完全一致。
   * scope=tag でタグだけ、scope=place で地名（記録のタイトル・ストーリー）だけ、
   * scope=author でそのユーザー名の人の投稿だけ。
   */
  @Get('posts')
  searchPosts(
    @CurrentUser() user: User,
    @Query('q') q?: string,
    @Query('match') match?: string,
    @Query('scope') scope?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.searchService.searchPosts(user.id, {
      q,
      match: (match === 'exact' ? 'exact' : 'partial') satisfies SearchMatch,
      scope: SCOPES.find((value) => value === scope) ?? 'all',
      limit: toOptionalNumber(limit),
      offset: toOptionalNumber(offset),
    });
  }

  /** GET /search/users?q=hanako&match=partial ユーザー名・表示名で探す */
  @Get('users')
  searchUsers(
    @Query('q') q?: string,
    @Query('match') match?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.searchService.searchUsers({
      q,
      match: match === 'exact' ? 'exact' : 'partial',
      limit: toOptionalNumber(limit),
      offset: toOptionalNumber(offset),
    });
  }

  /** GET /search/tags?q=ドラ&limit=10 よく使われているタグ */
  @Get('tags')
  searchTags(@Query('q') q?: string, @Query('limit') limit?: string) {
    return this.searchService.searchTags({
      q,
      limit: toOptionalNumber(limit),
    });
  }
}
