import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { RecordsService } from './records.service';

@Controller('records')
export class RecordsController {
  constructor(private readonly recordsService: RecordsService) {}

  @Get()
  findAll() {
    return this.recordsService.findAll();
  }

  @Post()
  create(@Body() body: { title: string; startedAt: string }) {
    return this.recordsService.create(body);
  }

  /**
   * 記録を終了する。
   * オフライン中に終わった記録をあとから送るときは、実際の終了時刻を endedAt で渡す。
   * 本文が無ければ「今」で終了扱い。
   */
  @Patch(':id')
  end(@Param('id') id: string, @Body() body?: { endedAt?: string | null }) {
    return this.recordsService.end(id, body?.endedAt ?? null);
  }

  @Patch(':id/details')
  updateDetails(
    @Param('id') id: string,
    @Body()
    body: {
      story?: string | null;
      tags?: string[];
    },
  ) {
    return this.recordsService.updateDetails(id, body);
  }

  @Post(':id/locations')
  addLocation(
    @Param('id') id: string,
    @Body()
    body: {
      latitude: number;
      longitude: number;
      recordedAt: string;
    },
  ) {
    return this.recordsService.addLocation(id, body);
  }

  /**
   * 座標をまとめて追加する。
   * オフライン中に端末へためておいたGPSログを、ネット復帰後に一括で送るのに使う。
   */
  @Post(':id/locations/bulk')
  addLocations(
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
    return this.recordsService.addLocations(id, body?.locations ?? []);
  }

  @Get(':id/locations')
  findLocations(@Param('id') id: string) {
    return this.recordsService.findLocations(id);
  }
}
