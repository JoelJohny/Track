import { StateCreator } from 'zustand';
import { ExpenseTemplate } from '../types';
import { normalizeName, normalizePositiveNumber, normalizeEntryType, normalizeTags, resolveForeignCurrencyFields, generateId } from '../utils';
import { CategorySlice } from './categorySlice';

export interface TemplateSlice {
  expenseTemplates: ExpenseTemplate[];
  addExpenseTemplate: (template: Omit<ExpenseTemplate, 'id' | 'createdAt' | 'updatedAt' | 'lastUsedAt'>) => void;
  deleteExpenseTemplate: (id: string) => void;
  touchExpenseTemplate: (id: string) => void;
}

export const createTemplateSlice: StateCreator<TemplateSlice & CategorySlice, [], [], TemplateSlice> = (set) => ({
  expenseTemplates: [],

  addExpenseTemplate: (templateData) => set((state) => {
    const name = normalizeName(templateData.name);
    const title = normalizeName(templateData.title) || 'Expense';
    const categoryId = typeof templateData.categoryId === 'string' ? templateData.categoryId : '';
    const amount = normalizePositiveNumber(templateData.amount);
    const hasCategory = state.categories.some((category) => category.id === categoryId);

    if (!name || !hasCategory || amount === undefined) {
      return state;
    }

    const entryType = normalizeEntryType(templateData.entryType);
    const foreignCurrency = resolveForeignCurrencyFields(
      templateData.localCurrency,
      templateData.localAmount,
      templateData.exchangeRate
    );
    const now = new Date().toISOString();
    const normalizedTags = normalizeTags(templateData.tags);
    const existingTemplate = state.expenseTemplates.find(
      (template) => template.name.toLowerCase() === name.toLowerCase()
    );

    if (existingTemplate) {
      return {
        expenseTemplates: state.expenseTemplates
          .map((template) => {
            if (template.id !== existingTemplate.id) {
              return template;
            }

            return {
              ...template,
              name,
              title,
              amount,
              entryType,
              categoryId,
              note: typeof templateData.note === 'string' ? templateData.note.trim() : undefined,
              ...foreignCurrency,
              tags: normalizedTags,
              updatedAt: now,
            };
          })
          .sort((a, b) => {
            return new Date(b.lastUsedAt || b.updatedAt).getTime() - new Date(a.lastUsedAt || a.updatedAt).getTime();
          }),
      };
    }

    const nextTemplate: ExpenseTemplate = {
      id: `tpl-${generateId()}`,
      name,
      title,
      amount,
      entryType,
      categoryId,
      note: typeof templateData.note === 'string' ? templateData.note.trim() : undefined,
      ...foreignCurrency,
      tags: normalizedTags,
      createdAt: now,
      updatedAt: now,
    };

    return {
      expenseTemplates: [nextTemplate, ...state.expenseTemplates]
        .sort((a, b) => {
          return new Date(b.lastUsedAt || b.updatedAt).getTime() - new Date(a.lastUsedAt || a.updatedAt).getTime();
        }),
    };
  }),

  deleteExpenseTemplate: (id) => set((state) => {
    if (!state.expenseTemplates.some((template) => template.id === id)) {
      return state;
    }

    return {
      expenseTemplates: state.expenseTemplates.filter((template) => template.id !== id),
    };
  }),

  touchExpenseTemplate: (id) => set((state) => {
    const hasTemplate = state.expenseTemplates.some((template) => template.id === id);
    if (!hasTemplate) {
      return state;
    }

    const now = new Date().toISOString();

    return {
      expenseTemplates: state.expenseTemplates
        .map((template) => {
          if (template.id !== id) {
            return template;
          }

          return {
            ...template,
            lastUsedAt: now,
            updatedAt: now,
          };
        })
        .sort((a, b) => {
          return new Date(b.lastUsedAt || b.updatedAt).getTime() - new Date(a.lastUsedAt || a.updatedAt).getTime();
        }),
    };
  }),
});
