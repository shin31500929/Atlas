import { Controller, Get, Query } from '@nestjs/common';
import {
  SearchService,
  type SearchMatch,
  type SearchScope,
} from './search.service';

const SCOPES: SearchScope[] = ['all', 'tag', 'place'];

const toOptionalNumber = (value?: string) =>
  value === undefined ? undefined : Number(value);

@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  /**
   * GET /search/posts?q=Tokyo&match=partial&limit=20&offset=0
   * q が「#」で始まるとタグ検索。match=exact で完全一致。
   * scope=tag でタグだけ、scope=place で地名（記録のタイトル・ストーリー）だけ。
   */
  @Get('posts')
  searchPosts(
    @Query('q') q?: string,
    @Query('match') match?: string,
    @Query('scope') scope?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.searchService.searchPosts({
      q,
      match: (match === 'exact' ? 'exact' : 'partial') satisfies SearchMatch,
      scope: SCOPES.find((value) => value === scope) ?? 'all',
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
