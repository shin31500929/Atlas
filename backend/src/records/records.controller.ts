import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import type { User } from '../users/users.service';
import { RecordsService } from './records.service';

@Controller('records')
export class RecordsController {
  constructor(private readonly recordsService: RecordsService) {}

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

  @Get(':id/locations')
  findLocations(@CurrentUser() user: User, @Param('id') id: string) {
    return this.recordsService.findLocations(user.id, id);
  }
}
