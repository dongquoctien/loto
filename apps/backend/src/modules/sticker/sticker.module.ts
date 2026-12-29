import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StickerEntity } from './sticker.entity';
import { StickerCategoryEntity } from './sticker-category.entity';
import { StickerService } from './sticker.service';
import { StickerCategoryService } from './sticker-category.service';
import { StickerController } from './sticker.controller';
import { BuiltinStickers } from './builtin-stickers';

@Module({
  imports: [TypeOrmModule.forFeature([StickerEntity, StickerCategoryEntity])],
  controllers: [StickerController],
  providers: [StickerService, StickerCategoryService, BuiltinStickers],
  exports: [StickerService, StickerCategoryService],
})
export class StickerModule {}
