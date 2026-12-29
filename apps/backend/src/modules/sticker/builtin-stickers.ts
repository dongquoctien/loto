import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { StickerEntity } from './sticker.entity';
import { StickerCategoryEntity } from './sticker-category.entity';

// The Tết set drawn for the game; the pictures are served by the frontend (public/stickers/tet).
const SETS: { slug: string; name: string; icon: string; stickers: [string, string][] }[] = [
  {
    slug: 'tet-vui',
    name: 'Tết',
    icon: '🧧',
    stickers: [
      ['nam-moi', 'Chúc mừng năm mới'],
      ['cung-hy', 'Cung hỷ'],
      ['phat-tai', 'Phát tài'],
      ['li-xi', 'Lì xì nè'],
      ['do-do', 'Dô! Dô!'],
      ['no-qua', 'Ăn Tết no quá'],
    ],
  },
  {
    slug: 'tet-van-choi',
    name: 'Trong ván',
    icon: '🎯',
    stickers: [
      ['kinh', 'Kinh!'],
      ['doi-mot-con', 'Đợi một con'],
      ['con-gi', 'Con gì đây'],
      ['chung-tien', 'Chung tiền đi'],
      ['voi', 'Lẹ lên'],
      ['keu-cham', 'Kêu chậm thôi'],
    ],
  },
  {
    slug: 'tet-cam-xuc',
    name: 'Trêu nhau',
    icon: '😆',
    stickers: [
      ['hu', 'Hù!'],
      ['xiu', 'Xỉu'],
      ['khinh', 'Khinh'],
      ['tuc', 'Tức á'],
      ['cang', 'Căng quá'],
      ['xui-qua', 'Xui quá'],
    ],
  },
];

/** A new database has no stickers; give it the built-in set. Anything an admin added or kept is left alone. */
@Injectable()
export class BuiltinStickers implements OnApplicationBootstrap {
  private readonly logger = new Logger(BuiltinStickers.name);

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async onApplicationBootstrap() {
    await this.dataSource.transaction(async (db) => {
      if ((await db.count(StickerEntity)) || (await db.count(StickerCategoryEntity))) return;
      for (const [i, set] of SETS.entries()) {
        const category = await db.save(StickerCategoryEntity, {
          slug: set.slug,
          name: set.name,
          icon: set.icon,
          sortOrder: i,
        });
        await db.save(
          StickerEntity,
          set.stickers.map(([file, name], sortOrder) => ({
            stickerId: `tet-${file}`,
            name,
            url: `/stickers/tet/${file}.svg`,
            categoryId: category.id,
            sortOrder,
          })),
        );
      }
      this.logger.log('Added the built-in Tết stickers');
    });
  }
}
