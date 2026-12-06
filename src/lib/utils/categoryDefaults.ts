import type { Category } from '@/types';
import { DEFAULT_CATEGORIES } from '@/lib/constants/seedData';
import { normalizeVi } from '@/lib/utils/autoCategorize';

export const keywordVersion = 1;

export function migrateCategories(categories: Category[], deletedCategoryIds: Record<string, string> = {}): Category[] {
  const defaults = new Map(DEFAULT_CATEGORIES.map(category => [category.id, category]));
  const migrated = categories.map(category => {
    const preset = defaults.get(category.id);
    if (!preset || (category.keywordVersion ?? 0) >= keywordVersion) return category;
    const relocated = category.id === 'cat-sal-hus' ? ['thuong'] :
      category.id === 'cat-bills' ? ['phi dich vu', 'chung cu'] : [];
    const current = (category.keywords || []).filter(keyword => !relocated.includes(normalizeVi(keyword)));
    const seen = new Set(current.map(keyword => normalizeVi(keyword).trim()));
    const added = (preset.keywords || []).filter(keyword => !seen.has(normalizeVi(keyword).trim()));
    return { ...category, keywords: [...current, ...added], keywordVersion };
  });
  const housing = defaults.get('cat-housing');
  if (housing && !Object.hasOwn(deletedCategoryIds, housing.id) && !migrated.some(category => category.id === housing.id)) migrated.push({ ...housing, keywordVersion });
  return migrated;
}
