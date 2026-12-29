import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  iconoirPlus,
  iconoirCheck,
  iconoirXmark,
  iconoirRefresh,
  iconoirFolder,
} from '@ng-icons/iconoir';
import {
  AdminStickerService,
  Sticker,
  StickerCategory,
  CreateStickerDto,
  UpdateStickerDto,
  CreateCategoryDto,
  UpdateCategoryDto,
} from '../services/admin-sticker.service';

@Component({
  selector: 'app-sticker-management',
  standalone: true,
  imports: [CommonModule, FormsModule, NgIcon],
  viewProviders: [
    provideIcons({
      iconoirPlus,
      iconoirCheck,
      iconoirXmark,
      iconoirRefresh,
      iconoirFolder,
    }),
  ],
  template: `
    <div class="page-header">
      <h1>Sticker</h1>
      <div class="header-actions">
        <button class="btn btn-secondary" (click)="loadData()">
          <ng-icon name="iconoirRefresh"></ng-icon>
          Làm mới
        </button>
        <button class="btn btn-secondary" (click)="showCategoryManager.set(true)">
          <ng-icon name="iconoirFolder"></ng-icon>
          Danh mục
        </button>
        <button class="btn btn-primary" (click)="openCreateDialog()">
          <ng-icon name="iconoirPlus"></ng-icon>
          Thêm sticker
        </button>
      </div>
    </div>

    <!-- Filter tabs -->
    <div class="filter-tabs">
      <button
        class="filter-tab"
        [class.active]="filterCategoryId() === null"
        (click)="filterCategoryId.set(null)">
        Tất cả ({{ stickers().length }})
      </button>
      @for (cat of categories(); track cat.id) {
        <button
          class="filter-tab"
          [class.active]="filterCategoryId() === cat.id"
          (click)="filterCategoryId.set(cat.id)">
          {{ cat.icon }} {{ cat.name }} ({{ countByCategory(cat.id) }})
        </button>
      }
    </div>

    <!-- Sticker Grid -->
    <div class="sticker-grid">
      @for (sticker of filteredStickers(); track sticker.id) {
        <div class="sticker-card" [class.inactive]="!sticker.isActive">
          <div class="sticker-preview">
            <img [src]="sticker.url" [alt]="sticker.name" />
            @if (!sticker.isActive) {
              <div class="inactive-overlay">Ẩn</div>
            }
          </div>
          <div class="sticker-info">
            <div class="sticker-name">{{ sticker.name }}</div>
            <div class="sticker-meta">
              <span class="sticker-id">{{ sticker.stickerId }}</span>
              <span class="sticker-category">{{ sticker.category?.icon }} {{ sticker.category?.name }}</span>
            </div>
          </div>
          <div class="sticker-actions">
            <button class="row-btn" (click)="openEditDialog(sticker)">Sửa</button>
            <button class="row-btn" (click)="toggleActive(sticker)">
              {{ sticker.isActive ? 'Ẩn' : 'Hiện' }}
            </button>
            <button class="row-btn" (click)="confirmDelete(sticker)">Xóa</button>
          </div>
        </div>
      } @empty {
        <div class="empty-state">
          @if (loading()) {
            <p>Đang tải...</p>
          } @else {
            <p>Chưa có sticker nào</p>
          }
        </div>
      }
    </div>

    <!-- Create/Edit Dialog -->
    @if (showDialog()) {
      <div class="t-overlay" (click)="closeDialog()">
      <div class="t-dialog" (click)="$event.stopPropagation()">
        <div class="dialog-header">
          <h2>{{ editingSticker() ? 'Sửa Sticker' : 'Thêm Sticker Mới' }}</h2>
          <button class="close-btn" (click)="closeDialog()">
            <ng-icon name="iconoirXmark"></ng-icon>
          </button>
        </div>
        <form (ngSubmit)="saveSticker()">
          <div class="form-group">
            <label>Sticker ID</label>
            <input
              [(ngModel)]="form.stickerId"
              name="stickerId"
              required
              placeholder="vd: sticker_smile_01"
              [disabled]="!!editingSticker()" />
          </div>
          <div class="form-group">
            <label>Tên sticker</label>
            <input
              [(ngModel)]="form.name"
              name="name"
              required
              placeholder="vd: Cười vui" />
          </div>
          <div class="form-group">
            <label>URL hình ảnh</label>
            <input
              [(ngModel)]="form.url"
              name="url"
              required
              placeholder="https://..." />
            @if (form.url) {
              <div class="preview-box">
                <img [src]="form.url" alt="Preview" />
              </div>
            }
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Danh mục</label>
              <select [(ngModel)]="form.categoryId" name="categoryId">
                @for (cat of categories(); track cat.id) {
                  <option [ngValue]="cat.id">{{ cat.icon }} {{ cat.name }}</option>
                }
              </select>
            </div>
            <div class="form-group">
              <label>Thứ tự</label>
              <input
                type="number"
                [(ngModel)]="form.sortOrder"
                name="sortOrder"
                min="0" />
            </div>
          </div>
          <div class="form-group checkbox-group">
            <label>
              <input type="checkbox" [(ngModel)]="form.isActive" name="isActive" />
              Kích hoạt (hiển thị cho người dùng)
            </label>
          </div>
          <div class="dialog-actions">
            <button type="button" class="btn btn-secondary" (click)="closeDialog()">Hủy</button>
            <button type="submit" class="btn btn-primary" [disabled]="saving()">
              {{ saving() ? 'Đang lưu...' : 'Lưu' }}
            </button>
          </div>
        </form>
      </div>
      </div>
    }

    <!-- Delete Confirmation Dialog -->
    @if (deleteTarget()) {
      <div class="t-overlay" (click)="deleteTarget.set(null)">
      <div class="t-dialog dialog-sm" (click)="$event.stopPropagation()">
        <div class="dialog-header">
          <h2>Xác nhận xóa</h2>
        </div>
        <div class="dialog-body">
          <p>Bạn có chắc muốn xóa sticker "<strong>{{ deleteTarget()?.name }}</strong>"?</p>
          <p class="warning">Hành động này không thể hoàn tác. Các tin nhắn cũ sử dụng sticker này sẽ hiển thị placeholder.</p>
        </div>
        <div class="dialog-actions">
          <button class="btn btn-secondary" (click)="deleteTarget.set(null)">Hủy</button>
          <button class="btn btn-danger" (click)="deleteSticker()" [disabled]="saving()">
            {{ saving() ? 'Đang xóa...' : 'Xóa' }}
          </button>
        </div>
      </div>
      </div>
    }

    <!-- Category Manager Dialog -->
    @if (showCategoryManager()) {
      <div class="t-overlay" (click)="closeCategoryManager()">
      <div class="t-dialog dialog-lg" (click)="$event.stopPropagation()">
        <div class="dialog-header">
          <h2>Quản lý Danh mục</h2>
          <button class="close-btn" (click)="closeCategoryManager()">
            <ng-icon name="iconoirXmark"></ng-icon>
          </button>
        </div>
        <div class="dialog-body">
          <!-- Add new category form -->
          <div class="category-form">
            <input
              [(ngModel)]="categoryForm.icon"
              placeholder="Icon (emoji)"
              class="category-input icon-input" />
            <input
              [(ngModel)]="categoryForm.name"
              placeholder="Tên danh mục"
              class="category-input name-input" />
            <input
              [(ngModel)]="categoryForm.slug"
              placeholder="Slug (vd: working)"
              class="category-input slug-input" />
            <input
              type="number"
              [(ngModel)]="categoryForm.sortOrder"
              placeholder="Thứ tự"
              class="category-input order-input" />
            <button
              class="btn btn-primary"
              (click)="saveCategory()"
              [disabled]="savingCategory()">
              {{ editingCategory() ? 'Cập nhật' : 'Thêm' }}
            </button>
            @if (editingCategory()) {
              <button class="btn btn-secondary" (click)="cancelEditCategory()">Hủy</button>
            }
          </div>

          <!-- Category list -->
          <div class="category-list">
            @for (cat of categories(); track cat.id) {
              <div class="category-item" [class.inactive]="!cat.isActive">
                <span class="cat-icon">{{ cat.icon }}</span>
                <span class="cat-name">{{ cat.name }}</span>
                <span class="cat-slug">{{ cat.slug }}</span>
                <span class="cat-count">{{ countByCategory(cat.id) }} stickers</span>
                <div class="cat-actions">
                  <button class="row-btn" (click)="editCategory(cat)">Sửa</button>
                  <button class="row-btn" (click)="toggleCategoryActive(cat)">
                    {{ cat.isActive ? 'Ẩn' : 'Hiện' }}
                  </button>
                  <button
                    class="row-btn"
                    (click)="confirmDeleteCategory(cat)"
                    [disabled]="countByCategory(cat.id) > 0">
                    Xóa
                  </button>
                </div>
              </div>
            } @empty {
              <div class="empty-state">Chưa có danh mục nào</div>
            }
          </div>
        </div>
      </div>
      </div>
    }

    <!-- Delete Category Confirmation -->
    @if (deleteCategoryTarget()) {
      <div class="t-overlay" (click)="deleteCategoryTarget.set(null)">
      <div class="t-dialog dialog-sm" (click)="$event.stopPropagation()">
        <div class="dialog-header">
          <h2>Xác nhận xóa danh mục</h2>
        </div>
        <div class="dialog-body">
          <p>Bạn có chắc muốn xóa danh mục "<strong>{{ deleteCategoryTarget()?.name }}</strong>"?</p>
        </div>
        <div class="dialog-actions">
          <button class="btn btn-secondary" (click)="deleteCategoryTarget.set(null)">Hủy</button>
          <button class="btn btn-danger" (click)="deleteCategory()" [disabled]="savingCategory()">
            {{ savingCategory() ? 'Đang xóa...' : 'Xóa' }}
          </button>
        </div>
      </div>
      </div>
    }
  `,
  styleUrls: ['../admin-shared.scss'],
  styles: [`
    .filter-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
    .filter-tab { min-height: 44px; padding: 0 16px; border-radius: 22px; background: var(--card); border: 1px solid var(--line); font-size: 13px; }
    .filter-tab.active { background: var(--gold); border-color: var(--gold); color: var(--ink); font-weight: 700; }

    .sticker-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
    .sticker-card { display: flex; flex-direction: column; min-width: 0; background: var(--card); border: 1px solid var(--line); border-radius: 12px; overflow: hidden; }
    .sticker-card.inactive .sticker-preview img, .sticker-card.inactive .sticker-info { opacity: 0.45; }
    .sticker-preview { position: relative; display: flex; align-items: center; justify-content: center; aspect-ratio: 1; padding: 10px; }
    .sticker-preview img { width: 100%; height: 100%; object-fit: contain; }
    .inactive-overlay { position: absolute; top: 6px; right: 6px; padding: 2px 8px; border-radius: 8px; background: var(--ink); color: var(--card); font-size: 12px; }
    .sticker-info { flex: 1; padding: 0 8px; min-width: 0; }
    .sticker-name { font-size: 13px; font-weight: 700; overflow-wrap: anywhere; }
    .sticker-meta { display: flex; flex-wrap: wrap; gap: 4px 8px; font-size: 11px; color: var(--muted); overflow-wrap: anywhere; }
    .sticker-category { text-transform: capitalize; }
    .sticker-actions { display: flex; gap: 4px; padding: 8px 6px; }
    .sticker-actions .row-btn { flex: 1; padding: 0 4px; }
    .empty-state { grid-column: 1 / -1; padding: 32px 16px; text-align: center; color: var(--muted); }

    .form-row { display: flex; flex-wrap: wrap; column-gap: 12px; }
    .form-row .form-group { flex: 1 1 140px; }
    .checkbox-group label { display: flex; align-items: center; gap: 8px; min-height: 44px; cursor: pointer; }
    .preview-box { margin-top: 10px; padding: 12px; text-align: center; background: var(--paper); border-radius: var(--radius-input); }
    .preview-box img { max-width: 100px; max-height: 100px; }

    .category-form { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
    .category-form .category-input { width: auto; min-width: 0; min-height: 44px; border-radius: var(--radius-input); }
    .category-form .icon-input { flex: 0 0 72px; text-align: center; }
    .category-form .name-input { flex: 2 1 160px; }
    .category-form .slug-input { flex: 1 1 130px; }
    .category-form .order-input { flex: 0 0 80px; }
    .category-list { display: flex; flex-direction: column; gap: 8px; }
    .category-item { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 10px; background: var(--paper); border-radius: var(--radius-input); }
    .category-item.inactive .cat-icon, .category-item.inactive .cat-name { opacity: 0.45; }
    .cat-icon { font-size: 22px; }
    .cat-name { flex: 1; font-weight: 700; }
    .cat-slug, .cat-count { font-size: 12px; color: var(--muted); overflow-wrap: anywhere; }
    .cat-actions { display: flex; gap: 4px; }

    @media (min-width: 768px) {
      .t-dialog.dialog-lg { width: 640px; }
    }
  `],
})
export class StickerManagementComponent implements OnInit {
  private stickerService = inject(AdminStickerService);

  // Stickers
  stickers = signal<Sticker[]>([]);
  categories = signal<StickerCategory[]>([]);
  filterCategoryId = signal<number | null>(null);
  loading = signal(false);
  saving = signal(false);
  showDialog = signal(false);
  editingSticker = signal<Sticker | null>(null);
  deleteTarget = signal<Sticker | null>(null);

  // Categories
  showCategoryManager = signal(false);
  editingCategory = signal<StickerCategory | null>(null);
  deleteCategoryTarget = signal<StickerCategory | null>(null);
  savingCategory = signal(false);

  form: CreateStickerDto & { isActive: boolean; sortOrder: number } = {
    stickerId: '',
    name: '',
    url: '',
    categoryId: 0,
    isActive: true,
    sortOrder: 0,
  };

  categoryForm: CreateCategoryDto = {
    slug: '',
    name: '',
    icon: '',
    sortOrder: 0,
  };

  ngOnInit() {
    this.loadData();
  }

  loadData() {
    this.loadCategories();
    this.loadStickers();
  }

  loadCategories() {
    this.stickerService.getAllCategories().subscribe({
      next: (categories) => {
        this.categories.set(categories);
        // Set default categoryId for form if not set
        if (!this.form.categoryId && categories.length > 0) {
          this.form.categoryId = categories[0].id;
        }
      },
    });
  }

  loadStickers() {
    this.loading.set(true);
    this.stickerService.getAll().subscribe({
      next: (stickers) => {
        this.stickers.set(stickers);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
      },
    });
  }

  filteredStickers() {
    const catId = this.filterCategoryId();
    if (catId === null) return this.stickers();
    return this.stickers().filter((s) => s.categoryId === catId);
  }

  countByCategory(categoryId: number) {
    return this.stickers().filter((s) => s.categoryId === categoryId).length;
  }

  openCreateDialog() {
    this.editingSticker.set(null);
    const firstCat = this.categories()[0];
    this.form = {
      stickerId: '',
      name: '',
      url: '',
      categoryId: firstCat?.id || 0,
      isActive: true,
      sortOrder: this.stickers().length,
    };
    this.showDialog.set(true);
  }

  openEditDialog(sticker: Sticker) {
    this.editingSticker.set(sticker);
    this.form = {
      stickerId: sticker.stickerId,
      name: sticker.name,
      url: sticker.url,
      categoryId: sticker.categoryId,
      isActive: sticker.isActive,
      sortOrder: sticker.sortOrder,
    };
    this.showDialog.set(true);
  }

  closeDialog() {
    this.showDialog.set(false);
    this.editingSticker.set(null);
  }

  saveSticker() {
    if (!this.form.stickerId || !this.form.name || !this.form.url || !this.form.categoryId) return;

    this.saving.set(true);
    const editing = this.editingSticker();

    if (editing) {
      const dto: UpdateStickerDto = {
        name: this.form.name,
        url: this.form.url,
        categoryId: this.form.categoryId,
        isActive: this.form.isActive,
        sortOrder: this.form.sortOrder,
      };
      this.stickerService.update(editing.id, dto).subscribe({
        next: (updated) => {
          this.stickers.update((list) =>
            list.map((s) => (s.id === updated.id ? updated : s))
          );
          this.saving.set(false);
          this.closeDialog();
        },
        error: () => {
          this.saving.set(false);
        },
      });
    } else {
      this.stickerService.create(this.form).subscribe({
        next: (created) => {
          this.stickers.update((list) => [...list, created]);
          this.saving.set(false);
          this.closeDialog();
        },
        error: () => {
          this.saving.set(false);
        },
      });
    }
  }

  toggleActive(sticker: Sticker) {
    this.stickerService.toggleActive(sticker.id).subscribe({
      next: (updated) => {
        this.stickers.update((list) =>
          list.map((s) => (s.id === updated.id ? updated : s))
        );
      },
    });
  }

  confirmDelete(sticker: Sticker) {
    this.deleteTarget.set(sticker);
  }

  deleteSticker() {
    const target = this.deleteTarget();
    if (!target) return;

    this.saving.set(true);
    this.stickerService.delete(target.id).subscribe({
      next: () => {
        this.stickers.update((list) => list.filter((s) => s.id !== target.id));
        this.saving.set(false);
        this.deleteTarget.set(null);
      },
      error: () => {
        this.saving.set(false);
      },
    });
  }

  // ============ CATEGORY METHODS ============

  closeCategoryManager() {
    this.showCategoryManager.set(false);
    this.editingCategory.set(null);
    this.resetCategoryForm();
  }

  resetCategoryForm() {
    this.categoryForm = {
      slug: '',
      name: '',
      icon: '',
      sortOrder: this.categories().length,
    };
  }

  editCategory(cat: StickerCategory) {
    this.editingCategory.set(cat);
    this.categoryForm = {
      slug: cat.slug,
      name: cat.name,
      icon: cat.icon,
      sortOrder: cat.sortOrder,
    };
  }

  cancelEditCategory() {
    this.editingCategory.set(null);
    this.resetCategoryForm();
  }

  saveCategory() {
    if (!this.categoryForm.slug || !this.categoryForm.name || !this.categoryForm.icon) return;

    this.savingCategory.set(true);
    const editing = this.editingCategory();

    if (editing) {
      const dto: UpdateCategoryDto = {
        slug: this.categoryForm.slug,
        name: this.categoryForm.name,
        icon: this.categoryForm.icon,
        sortOrder: this.categoryForm.sortOrder,
      };
      this.stickerService.updateCategory(editing.id, dto).subscribe({
        next: (updated) => {
          this.categories.update((list) =>
            list.map((c) => (c.id === updated.id ? updated : c))
          );
          this.savingCategory.set(false);
          this.cancelEditCategory();
        },
        error: () => {
          this.savingCategory.set(false);
        },
      });
    } else {
      this.stickerService.createCategory(this.categoryForm).subscribe({
        next: (created) => {
          this.categories.update((list) => [...list, created]);
          this.savingCategory.set(false);
          this.resetCategoryForm();
        },
        error: () => {
          this.savingCategory.set(false);
        },
      });
    }
  }

  toggleCategoryActive(cat: StickerCategory) {
    this.stickerService.toggleCategoryActive(cat.id).subscribe({
      next: (updated) => {
        this.categories.update((list) =>
          list.map((c) => (c.id === updated.id ? updated : c))
        );
      },
    });
  }

  confirmDeleteCategory(cat: StickerCategory) {
    this.deleteCategoryTarget.set(cat);
  }

  deleteCategory() {
    const target = this.deleteCategoryTarget();
    if (!target) return;

    this.savingCategory.set(true);
    this.stickerService.deleteCategory(target.id).subscribe({
      next: () => {
        this.categories.update((list) => list.filter((c) => c.id !== target.id));
        this.savingCategory.set(false);
        this.deleteCategoryTarget.set(null);
      },
      error: () => {
        this.savingCategory.set(false);
      },
    });
  }
}
