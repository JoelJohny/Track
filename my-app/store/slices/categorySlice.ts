import { StateCreator } from 'zustand';
import { Category } from '../types';
import { normalizeName, isValidHexColor, generateId } from '../utils';
import { DEFAULT_CATEGORIES } from '../migration';

export interface CategorySlice {
  categories: Category[];
  addCategory: (category: Omit<Category, 'id'>) => void;
}

export const createCategorySlice: StateCreator<CategorySlice, [], [], CategorySlice> = (set) => ({
  // A fresh install has nothing to hydrate (migrate never runs), so the defaults
  // must be the initial state. Persisted data replaces them when it exists.
  categories: DEFAULT_CATEGORIES,

  addCategory: (categoryData) => set((state) => {
    const name = normalizeName(categoryData.name);
    const icon = normalizeName(categoryData.icon);
    const color = typeof categoryData.color === 'string' ? categoryData.color.trim() : '';

    if (!name || !icon || !isValidHexColor(color)) {
      return state;
    }

    const alreadyExists = state.categories.some(
      (category) => category.name.toLowerCase() === name.toLowerCase()
    );

    if (alreadyExists) {
      return state;
    }

    return {
      categories: [
        ...state.categories,
        {
          id: `cat-${generateId()}`,
          name,
          icon,
          color,
        }
      ]
    };
  }),
});
