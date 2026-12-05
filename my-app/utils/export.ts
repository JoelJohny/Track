import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Expense, Trip, Category, TripMember } from '../store/types';
import { CSV_BOM, escapeCsvField } from './csv';
import { todayKey } from './date';

export const exportTripToCSV = async (
  trip: Trip,
  expenses: Expense[],
  categories: Category[],
  currency: string
) => {
  try {
    // 1. Prepare CSV Header
    const headers = [
      'Date',
      'Title',
      'Category',
      'Amount',
      'Currency',
      'Paid By',
      'Note'
    ];

    // 2. Prepare CSV Rows
    const rows = expenses.map((expense) => {
      const category = categories.find((c) => c.id === expense.categoryId)?.name || 'Unknown';

      let paidByName = 'Unknown';
      if (expense.paidByMemberId === 'me') {
        paidByName = 'Me';
      } else if (expense.paidByMemberId && trip.members) {
        const member = trip.members.find((m: TripMember) => m.id === expense.paidByMemberId);
        if (member) {
          paidByName = member.name;
        }
      }

      return [
        // Already a 'YYYY-MM-DD' calendar day; converting through Date/UTC would shift it.
        expense.date,
        escapeCsvField(expense.title),
        escapeCsvField(category),
        expense.amount.toFixed(2),
        currency,
        escapeCsvField(paidByName),
        escapeCsvField(expense.note || '')
      ].join(',');
    });

    // 3. Combine header and rows into CSV string
    const csvContent = CSV_BOM + [headers.join(','), ...rows].join('\n');

    // 4. Write to a temporary file (the share sheet copies it; nothing needs to keep it)
    const safeTripName = trip.title.replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = `Export_${safeTripName}_${todayKey()}.csv`;
    const fileUri = `${FileSystem.cacheDirectory}${fileName}`;

    await FileSystem.writeAsStringAsync(fileUri, csvContent, {
      encoding: FileSystem.EncodingType.UTF8,
    });

    // 5. Share file
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(fileUri, {
        mimeType: 'text/csv',
        dialogTitle: `Export ${trip.title} Expenses`,
        UTI: 'public.comma-separated-values-text'
      });
    } else {
      throw new Error('Sharing is not available on this device');
    }
  } catch (error) {
    console.error('Error exporting trip to CSV:', error);
    throw error;
  }
};
