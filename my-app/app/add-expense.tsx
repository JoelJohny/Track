import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, KeyboardAvoidingView, ScrollView, Platform, TextInput, Modal, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Calendar, AlignLeft, Check } from 'lucide-react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Calendar as CalendarView, DateData } from 'react-native-calendars';

import { Colors, Sizing, Border } from '../constants/theme';
import { useColorScheme } from '../hooks/use-color-scheme';
import { useTripStore } from '../store/useTripStore';
import { Input } from '../components/Input';
import { Button } from '../components/Button';
import { getCurrencySymbol } from '../utils/currency';
import { getCategoryIconByName } from '../utils/categoryIcons';

type EntryType = 'expense' | 'refund';

const toDateInput = (isoDate: string) => {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  return date.toISOString().slice(0, 10);
};

const parseDateInput = (value: string) => {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return null;
  }

  const [year, month, day] = trimmed.split('-').map(Number);
  const parsed = new Date(year, month - 1, day);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const sanitizeAmount = (value: string) => {
  const cleaned = value.replace(/[^0-9.]/g, '');
  const [whole, ...rest] = cleaned.split('.');

  if (rest.length === 0) {
    return whole;
  }

  return `${whole}.${rest.join('').slice(0, 2)}`;
};

export default function AddExpenseScreen() {
  const { tripId, expenseId } = useLocalSearchParams();
  const selectedTripId = typeof tripId === 'string' ? tripId : '';
  const selectedExpenseId = typeof expenseId === 'string' ? expenseId : '';
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];

  const categories = useTripStore(state => state.categories);
  const expenses = useTripStore(state => state.expenses);
  const addExpense = useTripStore(state => state.addExpense);
  const updateExpense = useTripStore(state => state.updateExpense);
  const currency = useTripStore(state => state.currency);
  const storeSelectedCategoryId = useTripStore(state => state._selectedCategoryId);
  const setSelectedCategoryId = useTripStore(state => state.setSelectedCategoryId);

  // Check if editing
  const isEditing = selectedExpenseId.length > 0;
  const existingExpense = isEditing
    ? expenses.find(e => e.id === selectedExpenseId)
    : null;

  const [amount, setAmount] = useState(existingExpense ? Math.abs(existingExpense.amount).toString() : '');
  const [entryType, setEntryType] = useState<EntryType>(existingExpense && existingExpense.amount < 0 ? 'refund' : 'expense');
  const [title, setTitle] = useState(existingExpense?.title || '');
  const [note, setNote] = useState(existingExpense?.note || '');
  const [date, setDate] = useState(
    existingExpense
      ? toDateInput(existingExpense.date)
      : new Date().toISOString().slice(0, 10)
  );
  const [selectedCategory, setSelectedCategory] = useState<string>(
    existingExpense?.categoryId || categories[0]?.id || ''
  );
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const absoluteAmount = Math.abs(parseFloat(amount) || 0);
  const signedAmount = entryType === 'refund' ? -absoluteAmount : absoluteAmount;
  const canSubmit = absoluteAmount > 0 && !!selectedCategory && !isSubmitting;

  const currencySymbol = getCurrencySymbol(currency);

  // Handle returning from select-category with a chosen category (via store)
  useEffect(() => {
    if (storeSelectedCategoryId) {
      setSelectedCategory(storeSelectedCategoryId);
      setSelectedCategoryId(null); // Clear it after reading
    }
  }, [setSelectedCategoryId, storeSelectedCategoryId]);

  const quickCategories = categories.slice(0, 4);

  // Format amount input helper
  const handleAmountChange = (text: string) => {
    setAmount(sanitizeAmount(text));
  };

  const handleDateSelect = (day: DateData) => {
    setDate(day.dateString);
    setIsCalendarOpen(false);
  };

  const handleSave = () => {
    if (isSubmitting) {
      return;
    }

    if (absoluteAmount <= 0) {
      Alert.alert('Invalid amount', 'Please enter an amount greater than 0.');
      return;
    }

    if (!selectedCategory) {
      Alert.alert('Category required', 'Please select a category before saving.');
      return;
    }

    const parsedDate = parseDateInput(date);
    if (!parsedDate) {
      Alert.alert('Invalid date', 'Please pick a valid date for this entry.');
      return;
    }

    const isoDate = parsedDate.toISOString();
    const fallbackTitle = entryType === 'refund' ? 'Refund' : 'Expense';

    setIsSubmitting(true);

    try {
      if (isEditing && selectedExpenseId) {
        updateExpense(selectedExpenseId, {
          title: title.trim() || fallbackTitle,
          amount: signedAmount,
          date: isoDate,
          categoryId: selectedCategory,
          note,
        });
      } else {
        if (!selectedTripId) {
          Alert.alert('Trip not found', 'Unable to save this expense without a trip.');
          return;
        }

        addExpense({
          tripId: selectedTripId,
          title: title.trim() || fallbackTitle,
          amount: signedAmount,
          date: isoDate,
          categoryId: selectedCategory,
          note,
        });
      }

      router.back();
    } finally {
      setIsSubmitting(false);
    }
  };

  // Get current selected category details
  const currentCategory = categories.find(c => c.id === selectedCategory);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} disabled={isSubmitting}>
          <ArrowLeft color={theme.text} size={24} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>
          {isEditing ? 'Edit Expense' : 'Add Expense'}
        </Text>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

          {/* Amount */}
          <View style={styles.amountSection}>
            <View style={styles.amountLabelRow}>
              <Text style={[styles.amountLabel, { color: theme.text }]}>Amount</Text>
              <Text style={[styles.amountCurrencyHint, { color: theme.textMuted }]}>Currency: {currency}</Text>
            </View>

            <View style={[styles.typeSwitch, { backgroundColor: theme.border }]}>
              <TouchableOpacity
                style={[styles.typeButton, entryType === 'expense' && { backgroundColor: theme.primary }]}
                onPress={() => setEntryType('expense')}
                disabled={isSubmitting}
              >
                <Text style={[styles.typeButtonText, { color: entryType === 'expense' ? '#fff' : theme.textMuted }]}>Expense</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.typeButton, entryType === 'refund' && { backgroundColor: theme.success }]}
                onPress={() => setEntryType('refund')}
                disabled={isSubmitting}
              >
                <Text style={[styles.typeButtonText, { color: entryType === 'refund' ? '#fff' : theme.textMuted }]}>Refund</Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.amountInputContainer, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={[styles.signChip, { backgroundColor: entryType === 'refund' ? `${theme.success}20` : theme.primaryLight }]}>
                <Text style={[styles.signChipText, { color: entryType === 'refund' ? theme.success : theme.primary }]}>{entryType === 'refund' ? '+' : '-'}</Text>
              </View>
              <Text style={[styles.currency, { color: theme.text }]}>{currencySymbol}</Text>
              <TextInput
                value={amount}
                onChangeText={handleAmountChange}
                keyboardType="decimal-pad"
                style={[styles.amountInput, { color: theme.text }]}
                placeholder="0.00"
                placeholderTextColor={theme.icon}
                autoFocus={!isEditing}
                editable={!isSubmitting}
              />
              <View style={[styles.currencySelect, { backgroundColor: theme.primaryLight }]}>
                <Text style={[styles.currencyCode, { color: theme.primary }]}>{currency}</Text>
              </View>
            </View>

            <Text style={[styles.amountHint, { color: theme.textMuted }]}>
              {entryType === 'refund'
                ? 'Refund adds money back and is saved as a negative expense.'
                : 'Expense reduces your trip budget.'}
            </Text>
          </View>

          {/* Quick Category Select */}
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>CATEGORY</Text>
          </View>

          <View style={styles.categoryGrid}>
            {quickCategories.map((cat) => {
              const Icon = getCategoryIconByName(cat.icon);
              const isSelected = selectedCategory === cat.id;

              return (
                <TouchableOpacity
                  key={cat.id}
                  style={styles.categoryBadgeWrapper}
                  onPress={() => setSelectedCategory(cat.id)}
                  disabled={isSubmitting}
                >
                  <View
                    style={[
                      styles.categoryOval,
                      { backgroundColor: isSelected ? cat.color : cat.color + '15' }
                    ]}
                  >
                    <View style={styles.categoryIconFrame}>
                      <Icon color={isSelected ? '#fff' : cat.color} size={24} strokeWidth={2.1} />
                    </View>
                  </View>
                  <Text style={[styles.categoryTitle, { color: theme.text }]} numberOfLines={1}>{cat.name}</Text>
                </TouchableOpacity>
              )
            })}
          </View>

          <TouchableOpacity
            style={[styles.browseBtn, { backgroundColor: theme.primaryLight }]}
            onPress={() => router.push('/select-category')}
            disabled={isSubmitting}
          >
            <AlignLeft color={theme.primary} size={20} />
            <Text style={[styles.browseBtnText, { color: theme.primary }]}>Browse All Categories</Text>
          </TouchableOpacity>

          {/* Selected Category Indicator */}
          {currentCategory && (
            <View style={[styles.selectedCategoryBanner, { backgroundColor: currentCategory.color + '10', borderColor: currentCategory.color + '30' }]}>
              <View style={[styles.selectedCatIcon, { backgroundColor: currentCategory.color + '20' }]}>
                {(() => {
                  const Icon = getCategoryIconByName(currentCategory.icon);
                  return (
                    <View style={styles.selectedCategoryIconFrame}>
                      <Icon color={currentCategory.color} size={18} strokeWidth={2.1} />
                    </View>
                  );
                })()}
              </View>
              <Text style={[styles.selectedCatText, { color: theme.text }]}>
                {currentCategory.name}
              </Text>
            </View>
          )}

          {/* Details Form */}
          <View style={styles.formSection}>
            <Input
              label="MERCHANT"
              placeholder="Starbucks, Uber, etc."
              value={title}
              onChangeText={setTitle}
              editable={!isSubmitting}
            />

            <View>
              <Text style={[styles.label, { color: theme.text }]}>Date</Text>
              <TouchableOpacity
                style={[styles.dateButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
                onPress={() => setIsCalendarOpen(true)}
                activeOpacity={0.85}
                disabled={isSubmitting}
              >
                <Calendar color={theme.icon} size={20} />
                <Text style={[styles.dateButtonText, { color: date ? theme.text : theme.textMuted }]}>{date || 'Select date'}</Text>
              </TouchableOpacity>
            </View>

            <Input
              label="NOTE"
              placeholder="Add a description..."
              value={note}
              onChangeText={setNote}
              leftIcon={<AlignLeft color={theme.icon} size={20} />}
              editable={!isSubmitting}
            />
          </View>

        </ScrollView>

        {/* Footer Action */}
        <View style={[styles.footer, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
          <Button
            title={isEditing ? 'Update Expense' : 'Save Expense'}
            size="lg"
            disabled={!canSubmit}
            loading={isSubmitting}
            onPress={handleSave}
          />
        </View>
      </KeyboardAvoidingView>

      <Modal animationType="slide" transparent visible={isCalendarOpen} onRequestClose={() => setIsCalendarOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.calendarCard, { backgroundColor: theme.surface }]}>
            <View style={styles.calendarHeader}>
              <Text style={[styles.calendarTitle, { color: theme.text }]}>Select Expense Date</Text>
              <TouchableOpacity style={[styles.doneButton, { backgroundColor: theme.primaryLight }]} onPress={() => setIsCalendarOpen(false)} disabled={isSubmitting}>
                <Check size={16} color={theme.primary} />
                <Text style={[styles.doneText, { color: theme.primary }]}>Done</Text>
              </TouchableOpacity>
            </View>

            <CalendarView
              markedDates={
                date
                  ? {
                    [date]: {
                      selected: true,
                      selectedColor: theme.primary,
                      selectedTextColor: '#fff',
                    },
                  }
                  : {}
              }
              onDayPress={handleDateSelect}
              theme={{
                backgroundColor: theme.surface,
                calendarBackground: theme.surface,
                textSectionTitleColor: theme.textMuted,
                selectedDayBackgroundColor: theme.primary,
                selectedDayTextColor: '#ffffff',
                todayTextColor: theme.primary,
                dayTextColor: theme.text,
                textDisabledColor: theme.icon,
                arrowColor: theme.primary,
                monthTextColor: theme.text,
              }}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Sizing.md,
    paddingVertical: Sizing.sm,
  },
  backBtn: {
    padding: Sizing.sm,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  scrollContent: {
    paddingHorizontal: Sizing.lg,
    paddingBottom: 100,
  },
  amountSection: {
    marginTop: Sizing.lg,
    marginBottom: Sizing.xl,
  },
  amountLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Sizing.sm,
  },
  amountLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  amountCurrencyHint: {
    fontSize: 12,
    fontWeight: '500',
  },
  typeSwitch: {
    flexDirection: 'row',
    borderRadius: Border.pill,
    padding: 4,
    marginBottom: Sizing.md,
  },
  typeButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Border.pill,
    alignItems: 'center',
  },
  typeButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
  amountInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    borderWidth: 1.5,
    borderRadius: Border.md,
    paddingLeft: Sizing.sm,
    paddingRight: Sizing.sm,
  },
  signChip: {
    minWidth: 36,
    height: 36,
    borderRadius: Border.pill,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Sizing.xs,
  },
  signChipText: {
    fontSize: 22,
    fontWeight: '700',
    lineHeight: 24,
  },
  currency: {
    fontSize: 20,
    fontWeight: '700',
    marginRight: 6,
  },
  amountInput: {
    flex: 1,
    fontSize: 22,
    fontWeight: '700',
    height: '100%',
  },
  currencySelect: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Border.md,
  },
  currencyCode: {
    fontSize: 12,
    fontWeight: '700',
  },
  amountHint: {
    marginTop: 8,
    fontSize: 12,
  },
  sectionHeader: {
    marginBottom: Sizing.md,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1,
    color: '#64748B',
  },
  categoryGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: Sizing.lg,
  },
  categoryBadgeWrapper: {
    alignItems: 'center',
    gap: 8,
  },
  categoryOval: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  categoryIconFrame: {
    width: 28,
    height: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  categoryTitle: {
    fontSize: 12,
    fontWeight: '500',
  },
  browseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Sizing.md,
    borderRadius: Border.md,
    gap: Sizing.sm,
    marginBottom: Sizing.md,
  },
  browseBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  selectedCategoryBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Sizing.md,
    paddingVertical: Sizing.sm,
    borderRadius: Border.md,
    borderWidth: 1,
    marginBottom: Sizing.xl,
    gap: Sizing.sm,
  },
  selectedCatIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  selectedCategoryIconFrame: {
    width: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  selectedCatText: {
    fontSize: 14,
    fontWeight: '600',
  },
  formSection: {
    gap: Sizing.md,
  },
  label: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: Sizing.xs,
  },
  dateButton: {
    height: 56,
    borderWidth: 1.5,
    borderRadius: Border.md,
    paddingHorizontal: Sizing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Sizing.sm,
  },
  dateButtonText: {
    fontSize: 15,
    fontWeight: '500',
  },
  footer: {
    padding: Sizing.lg,
    borderTopWidth: 1,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
  calendarCard: {
    padding: Sizing.md,
    borderTopLeftRadius: Border.xl,
    borderTopRightRadius: Border.xl,
  },
  calendarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Sizing.md,
    paddingHorizontal: Sizing.xs,
  },
  calendarTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  doneButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Border.pill,
  },
  doneText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
