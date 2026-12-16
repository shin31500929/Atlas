import { Module } from '@nestjs/common';
import { RecordsController } from './records.controller';
import { MomentsService } from './moments.service';
import { RecordsService } from './records.service';

@Module({
  controllers: [RecordsController],
  providers: [RecordsService, MomentsService],
})
export class RecordsModule {}
