import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { join } from 'path';
import { NestExpressApplication } from '@nestjs/platform-express';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.enableCors();

  // 投稿画像は /posts/<ファイル名> で返す。
  // redirect: false にしないと、uploads/posts フォルダがあるせいで
  // GET /posts（投稿一覧 API）が /posts/ へリダイレクトされてしまう
  app.useStaticAssets(join(__dirname, '..', 'uploads'), { redirect: false });

  await app.listen(process.env.PORT ?? 3000, '0.0.0.0');
}

void bootstrap();
