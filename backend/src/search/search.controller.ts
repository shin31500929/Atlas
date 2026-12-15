import { Controller, Get, Query } from '@nestjs/common';
import { SearchService, type SearchMatch } from './search.service';

const toOptionalNumber = (value?: string) =>
  value === undefined ? undefined : Number(value);

@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  /**
   * GET /search/posts?q=Tokyo&match=partial&limit=20&offset=0
   * q が「#」で始まるとタグ検索。match=exact で完全一致。
   */
  @Get('posts')
  searchPosts(
    @Query('q') q?: string,
    @Query('match') match?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.searchService.searchPosts({
      q,
      match: (match === 'exact' ? 'exact' : 'partial') satisfies SearchMatch,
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
