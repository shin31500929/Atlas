import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';
import { Public } from './auth/public.decorator';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  // 動作確認用。ログインしていなくても呼べる
  @Public()
  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
}
