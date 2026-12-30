import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { StickerEntity } from './sticker.entity';
import { StickerCategoryEntity } from './sticker-category.entity';

// The Tết sets drawn for the game; the pictures are served by the frontend (public/stickers/tet).
const SETS: { slug: string; name: string; icon: string; stickers: [string, string][] }[] = [
  {
    slug: 'tet-van-choi',
    name: 'Loto',
    icon: '🎯',
    stickers: [
      ['kinh', 'Kinh!'],
      ['doi-mot-con', 'Đợi một con'],
      ['con-gi', 'Con gì đây'],
      ['chung-tien', 'Chung tiền đi'],
      ['voi', 'Lẹ lên'],
      ['keu-cham', 'Kêu chậm thôi'],
      ['hu', 'Hù!'],
      ['xiu', 'Xỉu'],
      ['khinh', 'Khinh'],
      ['tuc', 'Tức á'],
      ['cang', 'Căng quá'],
      ['xui-qua', 'Xui quá'],
    ],
  },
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
      ['de-chuc-tet', 'Năm Mùi ơi!'],
      ['de-phat-tai', 'Dê phát tài'],
      ['de-li-xi', 'Lì xì đi!'],
      ['de-be-he', 'Be he he'],
      ['de-huhu', 'Huhu be…'],
      ['de-tuc', 'Húc à nha!'],
    ],
  },
  {
    slug: 'tet-con-chau',
    name: 'Con cháu',
    icon: '👧',
    stickers: [
      ['nam-cung-chuc', 'Cung chúc!'],
      ['nam-do', 'Dô cái nào!'],
      ['nam-dinh', 'Đỉnh chóp!'],
      ['nam-doi', 'Đợi mỏi cổ'],
      ['nam-het-tien', 'Cháy túi rồi'],
      ['nam-hoi', 'Số mấy ta?'],
      ['nu-chuc-tet', 'Chúc Tết nha'],
      ['nu-yeu', 'Yêu ghê á'],
      ['nu-li-xi', 'Lì xì em đi'],
      ['nu-hi-hi', 'Hí hí hí'],
      ['nu-doi', 'Dỗi rồi đó'],
      ['nu-troi-oi', 'Trời ơi!'],
    ],
  },
  {
    slug: 'tet-ong-ba',
    name: 'Ông bà',
    icon: '👵',
    stickers: [
      ['tam-nghe-chua', 'Nghe gì chưa?'],
      ['tam-thiet-hong', 'Thiệt hông đó?'],
      ['tam-vay-nha', 'Chuyện là vầy'],
      ['tam-cuoi', 'Cười xỉu'],
      ['tam-troi-dat', 'Trời đất ơi!'],
      ['tam-hong-chiu', 'Hổng chịu đâu'],
      ['ong-hoi-do', 'Hồi đó tui…'],
      ['ong-tra', 'Làm ly trà!'],
      ['ong-dau', 'Đâu đâu đâu?'],
      ['ong-cha', 'Cha chả!'],
      ['ong-kha', 'Khà khà khà'],
      ['ong-thua', 'Thua hết trơn'],
    ],
  },
];

/** The pictures of the first release. Only these are ever moved, and a deleted one stays deleted. */
const FIRST_RELEASE = new Set([
  'nam-moi',
  'cung-hy',
  'phat-tai',
  'li-xi',
  'do-do',
  'no-qua',
  'kinh',
  'doi-mot-con',
  'con-gi',
  'chung-tien',
  'voi',
  'keu-cham',
  'hu',
  'xiu',
  'khinh',
  'tuc',
  'cang',
  'xui-qua',
]);
/** Folded into the Loto set */
const RETIRED_SLUG = 'tet-cam-xuc';

/**
 * A new database gets the built-in sets. A database holding the first release is regrouped once
 * into the four sets. Anything an admin added is left alone.
 */
@Injectable()
export class BuiltinStickers implements OnApplicationBootstrap {
  private readonly logger = new Logger(BuiltinStickers.name);

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async onApplicationBootstrap() {
    await this.dataSource.transaction(async (db) => {
      const categories = await db.find(StickerCategoryEntity);
      const fresh = !categories.length && !(await db.count(StickerEntity));
      const known = [...SETS.map((s) => s.slug), RETIRED_SLUG];
      const builtin = categories.filter((c) => known.includes(c.slug));
      // Done already, or a database that never had our stickers
      if (categories.some((c) => c.slug === 'tet-con-chau') || (!fresh && !builtin.length)) return;

      const movable = new Set(builtin.map((c) => c.id));
      for (const [i, set] of SETS.entries()) {
        const category = await db.save(StickerCategoryEntity, {
          ...builtin.find((c) => c.slug === set.slug),
          slug: set.slug,
          name: set.name,
          icon: set.icon,
          sortOrder: i,
        });
        for (const [sortOrder, [file, name]] of set.stickers.entries()) {
          const stickerId = `tet-${file}`;
          const sticker = await db.findOneBy(StickerEntity, { stickerId });
          if (sticker) {
            if (movable.has(sticker.categoryId)) {
              await db.update(StickerEntity, sticker.id, { categoryId: category.id, sortOrder });
            }
          } else if (fresh || !FIRST_RELEASE.has(file)) {
            await db.save(StickerEntity, {
              stickerId,
              name,
              url: `/stickers/tet/${file}.svg`,
              categoryId: category.id,
              sortOrder,
            });
          }
        }
      }

      const retired = builtin.find((c) => c.slug === RETIRED_SLUG);
      if (retired && !(await db.countBy(StickerEntity, { categoryId: retired.id }))) {
        await db.delete(StickerCategoryEntity, retired.id);
      }
      this.logger.log('Set up the four built-in sticker sets');
    });
  }
}
