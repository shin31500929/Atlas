import { Test, TestingModule } from '@nestjs/testing';
import { RecordsController } from './records.controller';
import { MomentsService } from './moments.service';
import { RecordsService } from './records.service';

// @nestjs/config は ESM のみで Jest から読めないので、DB はモックにする
jest.mock('../database/database.service', () => ({
  DatabaseService: class DatabaseService {},
}));

describe('RecordsController', () => {
  let controller: RecordsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [RecordsController],
      providers: [
        { provide: RecordsService, useValue: {} },
        { provide: MomentsService, useValue: {} },
      ],
    }).compile();

    controller = module.get<RecordsController>(RecordsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
