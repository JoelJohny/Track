import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Dimensions,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlignLeft,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Repeat,
  Tag,
  Users,
  X,
} from 'lucide-react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Calendar as CalendarView, DateData } from 'react-native-calendars';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { Image } from 'expo-image';
import Pdf from 'react-native-pdf';

import { Border, Colors, Sizing } from '../constants/theme';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { AttachmentManager } from '../components/expense/AttachmentManager';
import { CurrencyConverter } from '../components/expense/CurrencyConverter';
import { SplitExpenseManager } from '../components/expense/SplitExpenseManager';
import { TemplateSelector } from '../components/expense/TemplateSelector';
import { useColorScheme } from '../hooks/use-color-scheme';
import { getCurrencySymbol } from '../utils/currency';
import { getCategoryIconByName } from '../utils/categoryIcons';
import { formatDisplayDate, toDateKey, todayKey } from '../utils/date';
import {
  AMOUNT_DECIMALS,
  EXCHANGE_RATE_DECIMALS,
  LOCAL_AMOUNT_DECIMALS,
  sanitizeDecimalInput,
} from '../utils/decimalInput';
import { ATTACHMENT_DIRECTORY_NAME, copyIntoAppStorage, resolveStoredFileUri } from '../utils/files';
import {
  useTripStore,
} from '../store/useTripStore';
import {
  Expense,
  ExpenseAttachment,
  ExpenseSplitShare,
  ExpenseTemplate,
} from '../store/types';

type EntryType = 'expense' | 'refund';
type SplitMode = 'equal' | 'custom';
type PickerAsset = {
  uri: string;
  name?: string | null;
  mimeType?: string | null;
  size?: number | null;
};

const sanitizeAmount = (value: string) => {
  return sanitizeDecimalInput(value, AMOUNT_DECIMALS);
};

// Every amount derived from a foreign-currency entry goes through this one
// rounding, so the split check, the auto-fill and the saved amount agree.
const roundToCents = (value: number) => Number(value.toFixed(2));

const sanitizeCurrencyCode = (value: string) => {
  return value.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase();
};

const createAttachmentId = () => {
  return `att-${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36)}`;
};

const sanitizeFileName = (value: string) => {
  const sanitized = value
    .trim()
    .replace(/[^a-zA-Z0-9._()\- ]/g, '_')
    .replace(/\s+/g, ' ');

  return sanitized || `attachment-${Date.now()}`;
};

const getFileNameFromUri = (uri: string) => {
  const candidate = uri.split('/').pop()?.split('?')[0] || '';
  if (!candidate) {
    return `attachment-${Date.now()}`;
  }

  try {
    return decodeURIComponent(candidate);
  } catch {
    return candidate;
  }
};

const isImageAttachment = (attachment: ExpenseAttachment) => {
  if (attachment.mimeType?.startsWith('image/')) {
    return true;
  }

  return /\.(jpg|jpeg|png|webp|gif|bmp|heic|heif)$/i.test(attachment.name);
};

const hasGroupSplit = (expense: Expense | null | undefined) => {
  return Boolean(expense?.paidByMemberId && expense.splitShares && expense.splitShares.length > 0);
};

const buildEqualSplitShares = (totalAmount: number, memberIds: string[]): ExpenseSplitShare[] => {
  const uniqueMemberIds = Array.from(new Set(memberIds));
  if (!Number.isFinite(totalAmount) || totalAmount <= 0 || uniqueMemberIds.length === 0) {
    return [];
  }

  const totalMinorUnits = Math.round(totalAmount * 100);
  const baseShare = Math.floor(totalMinorUnits / uniqueMemberIds.length);
  const remainder = totalMinorUnits - baseShare * uniqueMemberIds.length;

  return uniqueMemberIds.map((memberId, index) => ({
    memberId,
    amount: (baseShare + (index < remainder ? 1 : 0)) / 100,
  }));
};

const isEvenSplitDistribution = (shares: ExpenseSplitShare[], totalAmount: number) => {
  if (shares.length === 0 || totalAmount <= 0) {
    return true;
  }

  const expectedShares = buildEqualSplitShares(
    totalAmount,
    shares.map((share) => share.memberId)
  );
  const expectedAmountByMember = new Map(
    expectedShares.map((share) => [share.memberId, Math.round(share.amount * 100)])
  );

  return shares.every((share) => {
    return expectedAmountByMember.get(share.memberId) === Math.round(share.amount * 100);
  });
};

export default function AddExpenseScreen() {
  const { tripId, expenseId } = useLocalSearchParams();
  const selectedTripId = typeof tripId === 'string' ? tripId : '';
  const selectedExpenseId = typeof expenseId === 'string' ? expenseId : '';
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];

  const trips = useTripStore((state) => state.trips);
  const categories = useTripStore((state) => state.categories);
  const expenses = useTripStore((state) => state.expenses);
  const addExpense = useTripStore((state) => state.addExpense);
  const updateExpense = useTripStore((state) => state.updateExpense);
  const expenseTemplates = useTripStore((state) => state.expenseTemplates);
  const addExpenseTemplate = useTripStore((state) => state.addExpenseTemplate);
  const deleteExpenseTemplate = useTripStore((state) => state.deleteExpenseTemplate);
  const touchExpenseTemplate = useTripStore((state) => state.touchExpenseTemplate);
  const currency = useTripStore((state) => state.currency);
  const storeSelectedCategoryId = useTripStore((state) => state._selectedCategoryId);
  const setSelectedCategoryId = useTripStore((state) => state.setSelectedCategoryId);

  const isEditing = selectedExpenseId.length > 0;
  const existingExpense = isEditing ? expenses.find((expense) => expense.id === selectedExpenseId) : null;
  const resolvedTripId = existingExpense?.tripId || selectedTripId;
  const currentTrip = trips.find((trip) => trip.id === resolvedTripId);
  const groupMembers = useMemo(() => {
    return currentTrip?.members || [];
  }, [currentTrip?.members]);
  const groupMemberIdSet = useMemo(() => {
    return new Set(groupMembers.map((member) => member.id));
  }, [groupMembers]);

  const [amount, setAmount] = useState(existingExpense ? Math.abs(existingExpense.amount).toString() : '');
  const [entryType, setEntryType] = useState<EntryType>(
    existingExpense && existingExpense.amount < 0 ? 'refund' : 'expense'
  );
  const [title, setTitle] = useState(existingExpense?.title || '');
  const [note, setNote] = useState(existingExpense?.note || '');
  const [isMultiCurrency, setIsMultiCurrency] = useState(!!existingExpense?.localCurrency);
  const [localCurrency, setLocalCurrency] = useState(existingExpense?.localCurrency || '');
  const [localAmount, setLocalAmount] = useState(existingExpense?.localAmount ? existingExpense.localAmount.toString() : '');
  const [exchangeRate, setExchangeRate] = useState(existingExpense?.exchangeRate ? existingExpense.exchangeRate.toString() : '');
  const [tagsText, setTagsText] = useState(existingExpense?.tags ? existingExpense.tags.join(', ') : '');
  // A calendar day ('YYYY-MM-DD'), never a UTC slice of a timestamp: that is the
  // previous day east of UTC, and editing used to move the expense back a day.
  const [date, setDate] = useState(
    (existingExpense && toDateKey(existingExpense.date)) || todayKey()
  );
  const [selectedCategory, setSelectedCategory] = useState<string>(
    existingExpense?.categoryId || categories[0]?.id || ''
  );
  const [attachments, setAttachments] = useState<ExpenseAttachment[]>(existingExpense?.attachments || []);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAddingAttachment, setIsAddingAttachment] = useState(false);
  const [isSplitEnabled, setIsSplitEnabled] = useState(() => {
    return existingExpense ? hasGroupSplit(existingExpense) : true;
  });
  // State updates are batched, so `isSubmitting` can't stop a second tap that
  // lands before the next render (a duplicate expense plus a double back()).
  const isSavingRef = useRef(false);
  const [isSplitOpen, setIsSplitOpen] = useState(false);
  const [isTemplatesOpen, setIsTemplatesOpen] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [selectedFileUri, setSelectedFileUri] = useState<{ uri: string; type: 'image' | 'pdf' } | null>(null);
  const [splitMode, setSplitMode] = useState<SplitMode>(() => {
    if (!existingExpense?.splitShares || existingExpense.splitShares.length === 0) {
      return 'equal';
    }

    return isEvenSplitDistribution(existingExpense.splitShares, Math.abs(existingExpense.amount))
      ? 'equal'
      : 'custom';
  });
  const [selectedPayerId, setSelectedPayerId] = useState(existingExpense?.paidByMemberId || '');
  const [selectedSplitMemberIds, setSelectedSplitMemberIds] = useState<string[]>(
    existingExpense?.splitShares?.map((share) => share.memberId) || []
  );
  const [customSplitAmounts, setCustomSplitAmounts] = useState<Record<string, string>>(() => {
    const next: Record<string, string> = {};
    (existingExpense?.splitShares || []).forEach((share) => {
      next[share.memberId] = sanitizeAmount(share.amount.toFixed(2));
    });
    return next;
  });

  const absoluteAmount = Math.abs(parseFloat(amount) || 0);
  const parsedLocalAmount = parseFloat(localAmount);
  const parsedExchangeRate = parseFloat(exchangeRate);
  const hasValidLocalCurrencyCode = sanitizeCurrencyCode(localCurrency).length === 3;
  const hasValidForeignInputs =
    Number.isFinite(parsedLocalAmount) &&
    parsedLocalAmount > 0 &&
    Number.isFinite(parsedExchangeRate) &&
    parsedExchangeRate > 0;
  const convertedAmount = hasValidForeignInputs ? roundToCents(parsedLocalAmount * parsedExchangeRate) : null;
  const splitPreviewBaseAmount = isMultiCurrency && convertedAmount !== null ? convertedAmount : absoluteAmount;
  const isSplitActive = groupMembers.length > 0 && isSplitEnabled;
  const customSplitDraftEntries = useMemo(() => {
    return selectedSplitMemberIds.map((memberId) => {
      const rawValue = customSplitAmounts[memberId] || '';
      const parsedValue = Number(rawValue);

      return {
        memberId,
        rawValue,
        amount: Number.isFinite(parsedValue) ? parsedValue : 0,
      };
    });
  }, [customSplitAmounts, selectedSplitMemberIds]);
  const customSplitSharesToSave = useMemo(() => {
    return customSplitDraftEntries
      .filter((entry) => entry.amount > 0)
      .map((entry) => ({
        memberId: entry.memberId,
        amount: Number(entry.amount.toFixed(2)),
      }));
  }, [customSplitDraftEntries]);
  const customSplitTotalMinorUnits = customSplitSharesToSave.reduce((sum, share) => {
    return sum + Math.round(share.amount * 100);
  }, 0);
  const customSplitExpectedMinorUnits = Math.round(splitPreviewBaseAmount * 100);
  const customSplitDeltaMinorUnits = customSplitExpectedMinorUnits - customSplitTotalMinorUnits;
  const hasEveryCustomSplitAmount = customSplitDraftEntries.every((entry) => entry.amount > 0);
  const hasValidCustomSplit =
    selectedSplitMemberIds.length > 0
    && hasEveryCustomSplitAmount
    && customSplitDeltaMinorUnits === 0;
  // A conversion can round to 0.00 (e.g. 1 JPY at 0.004), which the store rejects.
  const hasRequiredAmount = isMultiCurrency
    ? hasValidForeignInputs && hasValidLocalCurrencyCode && (convertedAmount ?? 0) > 0
    : absoluteAmount > 0;
  const hasValidSplitAmounts = !isSplitActive || splitMode === 'equal' || hasValidCustomSplit;
  const hasValidGroupSelection =
    !isSplitActive
    || (groupMemberIdSet.has(selectedPayerId) && selectedSplitMemberIds.some((memberId) => groupMemberIdSet.has(memberId)));
  const canSubmit = hasRequiredAmount && !!selectedCategory && hasValidGroupSelection && hasValidSplitAmounts && !isSubmitting && !isAddingAttachment;
  const isSplitValid = hasValidGroupSelection && hasValidSplitAmounts;
  const splitPayerName = groupMembers.find((member) => member.id === selectedPayerId)?.name;
  const splitMemberCount = selectedSplitMemberIds.filter((memberId) => groupMemberIdSet.has(memberId)).length;
  // Shown on the folded Group split row, so a split that blocks Save is visible without opening it.
  const splitSummary = !isSplitEnabled
    ? 'Not split'
    : !hasValidGroupSelection
      ? 'Choose who paid and who shares'
      : !hasValidSplitAmounts
        ? "Custom amounts don't add up yet"
        : `${splitPayerName} paid · ${splitMode === 'equal' ? 'split equally' : 'custom split'} between ${splitMemberCount}`;
  
  const currencySymbol = useMemo(() => getCurrencySymbol(currency), [currency]);

  useEffect(() => {
    if (storeSelectedCategoryId) {
      setSelectedCategory(storeSelectedCategoryId);
      setSelectedCategoryId(null);
    }
  }, [setSelectedCategoryId, storeSelectedCategoryId]);

  useEffect(() => {
    if (!isMultiCurrency || convertedAmount === null) {
      return;
    }

    const convertedText = sanitizeAmount(convertedAmount.toFixed(AMOUNT_DECIMALS));
    setAmount((current) => (current === convertedText ? current : convertedText));
  }, [convertedAmount, isMultiCurrency]);

  useEffect(() => {
    if (groupMembers.length === 0) {
      setSelectedPayerId('');
      setSelectedSplitMemberIds([]);
      return;
    }

    setSelectedPayerId((current) => {
      if (groupMemberIdSet.has(current)) {
        return current;
      }

      const existingPayerId = existingExpense?.paidByMemberId;
      if (existingPayerId && groupMemberIdSet.has(existingPayerId)) {
        return existingPayerId;
      }

      return groupMembers[0]?.id || '';
    });

    setSelectedSplitMemberIds((current) => {
      const normalizedCurrent = Array.from(new Set(current.filter((memberId) => groupMemberIdSet.has(memberId))));
      if (normalizedCurrent.length > 0) {
        return normalizedCurrent;
      }

      const existingSplitMemberIds = Array.from(
        new Set(
          (existingExpense?.splitShares || [])
            .map((share) => share.memberId)
            .filter((memberId) => groupMemberIdSet.has(memberId))
        )
      );

      if (existingSplitMemberIds.length > 0) {
        return existingSplitMemberIds;
      }

      return groupMembers.map((member) => member.id);
    });
  }, [existingExpense?.id, existingExpense?.paidByMemberId, existingExpense?.splitShares, groupMemberIdSet, groupMembers]);

  useEffect(() => {
    if (!existingExpense?.splitShares || existingExpense.splitShares.length === 0) {
      return;
    }

    setSplitMode(
      isEvenSplitDistribution(existingExpense.splitShares, Math.abs(existingExpense.amount))
        ? 'equal'
        : 'custom'
    );
    setCustomSplitAmounts(() => {
      const next: Record<string, string> = {};
      existingExpense.splitShares?.forEach((share) => {
        next[share.memberId] = sanitizeAmount(share.amount.toFixed(2));
      });
      return next;
    });
  }, [existingExpense?.id, existingExpense?.amount, existingExpense?.splitShares]);

  useEffect(() => {
    if (splitMode !== 'custom') {
      return;
    }

    const seededShares = buildEqualSplitShares(splitPreviewBaseAmount, selectedSplitMemberIds);
    const seededAmountByMember = new Map(
      seededShares.map((share) => [share.memberId, sanitizeAmount(share.amount.toFixed(2))])
    );

    setCustomSplitAmounts((current) => {
      const next: Record<string, string> = {};

      selectedSplitMemberIds.forEach((memberId) => {
        const currentValue = current[memberId];
        if (typeof currentValue === 'string' && currentValue.length > 0) {
          next[memberId] = sanitizeAmount(currentValue);
          return;
        }

        next[memberId] = seededAmountByMember.get(memberId) || '';
      });

      return next;
    });
  }, [selectedSplitMemberIds, splitMode, splitPreviewBaseAmount]);

  const quickCategories = categories.slice(0, 4);
  const validCategoryIdSet = useMemo(() => {
    return new Set(categories.map((category) => category.id));
  }, [categories]);
  const templateList = useMemo(() => {
    return expenseTemplates.filter((template) => validCategoryIdSet.has(template.categoryId));
  }, [expenseTemplates, validCategoryIdSet]);

  // Always an array: on update, [] clears the tags while undefined would keep them.
  const parseTags = () => {
    return tagsText
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean);
  };

  const handleAmountChange = (text: string) => {
    setAmount(sanitizeAmount(text));
  };

  const handleLocalAmountChange = (text: string) => {
    setLocalAmount(sanitizeDecimalInput(text, LOCAL_AMOUNT_DECIMALS));
  };

  const handleExchangeRateChange = (text: string) => {
    setExchangeRate(sanitizeDecimalInput(text, EXCHANGE_RATE_DECIMALS));
  };

  const handleLocalCurrencyChange = (text: string) => {
    setLocalCurrency(sanitizeCurrencyCode(text));
  };

  const handleToggleMultiCurrency = () => {
    if (isMultiCurrency) {
      setIsMultiCurrency(false);
      setLocalCurrency('');
      setLocalAmount('');
      setExchangeRate('');
      return;
    }

    setIsMultiCurrency(true);
  };

  const handleToggleSplitMember = (memberId: string) => {
    setSelectedSplitMemberIds((current) => {
      if (current.includes(memberId)) {
        if (current.length === 1) {
          return current;
        }

        return current.filter((id) => id !== memberId);
      }

      return [...current, memberId];
    });
  };

  const handleSelectAllSplitMembers = () => {
    setSelectedSplitMemberIds(groupMembers.map((member) => member.id));
  };

  const handleSplitModeChange = (nextMode: SplitMode) => {
    if (splitMode === nextMode) {
      return;
    }

    if (nextMode === 'custom') {
      const seededShares = buildEqualSplitShares(splitPreviewBaseAmount, selectedSplitMemberIds);
      const seededMap = new Map(
        seededShares.map((share) => [share.memberId, sanitizeAmount(share.amount.toFixed(2))])
      );

      setCustomSplitAmounts((current) => {
        const next: Record<string, string> = {};
        selectedSplitMemberIds.forEach((memberId) => {
          const existingValue = current[memberId];
          if (existingValue && existingValue.length > 0) {
            next[memberId] = sanitizeAmount(existingValue);
            return;
          }

          next[memberId] = seededMap.get(memberId) || '';
        });

        return next;
      });
    }

    setSplitMode(nextMode);
  };

  const handleCustomSplitAmountChange = (memberId: string, value: string) => {
    setCustomSplitAmounts((current) => ({
      ...current,
      [memberId]: sanitizeAmount(value),
    }));
  };

  const handleAutoFillCustomSplit = () => {
    const seededShares = buildEqualSplitShares(splitPreviewBaseAmount, selectedSplitMemberIds);
    setCustomSplitAmounts(() => {
      const next: Record<string, string> = {};
      seededShares.forEach((share) => {
        next[share.memberId] = sanitizeAmount(share.amount.toFixed(2));
      });
      return next;
    });
  };

  const handleApplyTemplate = (template: ExpenseTemplate) => {
    setActiveTemplateId(template.id);
    setEntryType(template.entryType);
    setTitle(template.title);
    setAmount(sanitizeAmount(template.amount.toFixed(2)));
    setSelectedCategory(template.categoryId);
    setNote(template.note || '');
    setTagsText(template.tags?.join(', ') || '');

    if (template.localCurrency && template.localAmount && template.exchangeRate) {
      setIsMultiCurrency(true);
      setLocalCurrency(template.localCurrency);
      setLocalAmount(sanitizeDecimalInput(template.localAmount.toString(), LOCAL_AMOUNT_DECIMALS));
      setExchangeRate(sanitizeDecimalInput(template.exchangeRate.toString(), EXCHANGE_RATE_DECIMALS));
    } else {
      setIsMultiCurrency(false);
      setLocalCurrency('');
      setLocalAmount('');
      setExchangeRate('');
    }

    touchExpenseTemplate(template.id);
  };

  const handleDeleteTemplate = (template: ExpenseTemplate) => {
    Alert.alert(
      'Delete template?',
      `Remove "${template.name}" from recurring templates?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteExpenseTemplate(template.id);
            if (activeTemplateId === template.id) {
              setActiveTemplateId(null);
            }
          },
        },
      ]
    );
  };

  const handleSaveTemplate = () => {
    const normalizedName = templateName.trim();
    const normalizedLocalCurrency = sanitizeCurrencyCode(localCurrency);
    const localAmountValue = parseFloat(localAmount);
    const exchangeRateValue = parseFloat(exchangeRate);
    const hasValidLocalAmount = Number.isFinite(localAmountValue) && localAmountValue > 0;
    const hasValidExchangeRate = Number.isFinite(exchangeRateValue) && exchangeRateValue > 0;

    if (!normalizedName) {
      Alert.alert('Template name required', 'Enter a short template name before saving.');
      return;
    }

    if (!selectedCategory) {
      Alert.alert('Category required', 'Pick a category before saving this template.');
      return;
    }

    let templateAmount = absoluteAmount;
    if (isMultiCurrency) {
      if (!normalizedLocalCurrency || !hasValidLocalAmount || !hasValidExchangeRate) {
        Alert.alert('Foreign currency incomplete', 'Fill local currency, local amount, and rate before saving this template.');
        return;
      }

      templateAmount = roundToCents(localAmountValue * exchangeRateValue);
    }

    if (templateAmount <= 0) {
      Alert.alert('Amount required', 'Enter an amount greater than 0 before saving this template.');
      return;
    }

    const saveTemplate = () => {
      addExpenseTemplate({
        name: normalizedName,
        title: title.trim() || (entryType === 'refund' ? 'Refund' : 'Expense'),
        amount: templateAmount,
        entryType,
        categoryId: selectedCategory,
        note: note.trim() || undefined,
        tags: parseTags(),
        localCurrency: isMultiCurrency ? normalizedLocalCurrency : undefined,
        localAmount: isMultiCurrency ? localAmountValue : undefined,
        exchangeRate: isMultiCurrency ? exchangeRateValue : undefined,
      });

      setTemplateName('');
      Alert.alert('Template saved', 'This recurring template is now ready to apply.');
    };

    // Names are unique (case-insensitive) and the store overwrites a match.
    const existingTemplate = expenseTemplates.find(
      (template) => template.name.toLowerCase() === normalizedName.toLowerCase()
    );
    if (existingTemplate) {
      Alert.alert(
        'Replace template?',
        `A template named "${existingTemplate.name}" already exists. Replace it with these details?`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Replace', style: 'destructive', onPress: saveTemplate },
        ]
      );
      return;
    }

    saveTemplate();
  };

  const handleDateSelect = (day: DateData) => {
    setDate(day.dateString);
    setIsCalendarOpen(false);
  };

  // Returns null when the file couldn't be copied into app storage. Keeping the
  // picker's cache URI instead would look fine until the OS purges the cache.
  const createAttachmentFromAsset = async (asset: PickerAsset): Promise<ExpenseAttachment | null> => {
    const sourceName = asset.name?.trim() || getFileNameFromUri(asset.uri);
    const normalizedName = sanitizeFileName(sourceName);

    try {
      const storedUri = await copyIntoAppStorage(asset.uri, ATTACHMENT_DIRECTORY_NAME, normalizedName);

      return {
        id: createAttachmentId(),
        name: normalizedName,
        uri: storedUri,
        mimeType: asset.mimeType || undefined,
        size: typeof asset.size === 'number' && Number.isFinite(asset.size) ? asset.size : undefined,
      };
    } catch {
      return null;
    }
  };

  const appendAttachments = async (assets: PickerAsset[]) => {
    const validAssets = assets.filter((asset) => typeof asset.uri === 'string' && asset.uri.length > 0);
    if (validAssets.length === 0) {
      return;
    }

    const results = await Promise.all(validAssets.map((asset) => createAttachmentFromAsset(asset)));
    const nextAttachments = results.filter((attachment): attachment is ExpenseAttachment => Boolean(attachment));
    const failedCount = results.length - nextAttachments.length;

    if (nextAttachments.length > 0) {
      setAttachments((current) => [...current, ...nextAttachments]);
    }

    if (failedCount > 0) {
      Alert.alert(
        'Some files were not attached',
        `${failedCount} file${failedCount === 1 ? '' : 's'} could not be saved to the app. Please try again.`
      );
    }
  };

  const handleAddImageAttachment = async () => {
    if (isSubmitting || isAddingAttachment) {
      return;
    }

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission needed', 'Allow photo library access to attach images.');
      return;
    }

    setIsAddingAttachment(true);

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        quality: 0.9,
      });

      if (result.canceled) {
        return;
      }

      await appendAttachments(
        result.assets.map((asset) => ({
          uri: asset.uri,
          name: asset.fileName,
          mimeType: asset.mimeType,
          size: asset.fileSize,
        }))
      );
    } catch {
      Alert.alert('Unable to attach image', 'Please try selecting the image again.');
    } finally {
      setIsAddingAttachment(false);
    }
  };

  const handleAddFileAttachment = async () => {
    if (isSubmitting || isAddingAttachment) {
      return;
    }

    setIsAddingAttachment(true);

    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: true,
      });

      if (result.canceled) {
        return;
      }

      await appendAttachments(
        result.assets.map((asset) => ({
          uri: asset.uri,
          name: asset.name,
          mimeType: asset.mimeType,
          size: asset.size,
        }))
      );
    } catch {
      Alert.alert('Unable to attach file', 'Please try selecting the file again.');
    } finally {
      setIsAddingAttachment(false);
    }
  };

  // Sandbox file:// URIs can't be opened with Linking on iOS; the share sheet's
  // "Open in…" works on both platforms. Linking is only for web/remote URIs.
  const openAttachmentUri = async (uri: string, mimeType?: string) => {
    try {
      if (uri.startsWith('file://') && await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, mimeType ? { mimeType } : undefined);
        return true;
      }

      await Linking.openURL(encodeURI(uri));
      return true;
    } catch {
      return false;
    }
  };

  const handleViewAttachment = async (attachment: ExpenseAttachment) => {
    const uri = resolveStoredFileUri(attachment.uri);

    if (isImageAttachment(attachment)) {
      setSelectedFileUri({ uri, type: 'image' });
      return;
    }

    // react-native-pdf renders nothing on web, so let the browser open PDFs there.
    if (Platform.OS !== 'web' && (attachment.mimeType?.includes('pdf') || /\.pdf$/i.test(attachment.name))) {
      setSelectedFileUri({ uri, type: 'pdf' });
      return;
    }

    const opened = await openAttachmentUri(uri, attachment.mimeType);
    if (!opened) {
      Alert.alert('Unable to open file', 'No app on this device can open this file type.');
    }
  };

  const handleRemoveAttachment = (attachmentId: string) => {
    setAttachments((current) => current.filter((attachment) => attachment.id !== attachmentId));
  };

  const handleSave = () => {
    if (isSavingRef.current) {
      return;
    }

    const normalizedLocalCurrency = sanitizeCurrencyCode(localCurrency);
    const localAmountValue = parseFloat(localAmount);
    const exchangeRateValue = parseFloat(exchangeRate);
    const hasValidLocalAmount = Number.isFinite(localAmountValue) && localAmountValue > 0;
    const hasValidExchangeRate = Number.isFinite(exchangeRateValue) && exchangeRateValue > 0;

    if (!isMultiCurrency && absoluteAmount <= 0) {
      Alert.alert('Invalid amount', 'Please enter an amount greater than 0.');
      return;
    }

    if (isMultiCurrency) {
      if (!normalizedLocalCurrency) {
        Alert.alert('Currency required', 'Enter the local 3-letter currency code (for example EUR, JPY, INR).');
        return;
      }

      if (!hasValidLocalAmount) {
        Alert.alert('Local amount required', 'Enter a local amount greater than 0.');
        return;
      }

      if (!hasValidExchangeRate) {
        Alert.alert('Rate required', `Enter how much 1 ${normalizedLocalCurrency} equals in ${currency}.`);
        return;
      }

      if ((convertedAmount ?? 0) <= 0) {
        Alert.alert('Amount too small', `${localAmountValue} ${normalizedLocalCurrency} converts to less than 0.01 ${currency}.`);
        return;
      }
    }

    if (!selectedCategory) {
      Alert.alert('Category required', 'Please select a category before saving.');
      return;
    }

    const dateKey = toDateKey(date);
    if (!dateKey) {
      Alert.alert('Invalid date', 'Please pick a valid date for this entry.');
      return;
    }

    const fallbackTitle = entryType === 'refund' ? 'Refund' : 'Expense';
    // convertedAmount is already rounded to cents: the same value the split check
    // and the on-screen amount use.
    const finalAbsoluteAmount = isMultiCurrency && convertedAmount !== null ? convertedAmount : absoluteAmount;
    const finalSignedAmount = entryType === 'refund' ? -finalAbsoluteAmount : finalAbsoluteAmount;

    const normalizedPayerId = groupMemberIdSet.has(selectedPayerId) ? selectedPayerId : '';
    const normalizedSplitMemberIds = Array.from(
      new Set(selectedSplitMemberIds.filter((memberId) => groupMemberIdSet.has(memberId)))
    );
    let splitSharesForPayload: ExpenseSplitShare[] = [];

    if (isSplitActive) {
      if (!normalizedPayerId) {
        Alert.alert('Payer required', 'Choose who paid this expense.');
        return;
      }

      if (normalizedSplitMemberIds.length === 0) {
        Alert.alert('Split required', 'Select at least one member to split this expense.');
        return;
      }

      if (splitMode === 'custom') {
        // Reuses the values behind the on-screen hint, so "matches" there always
        // means the save goes through.
        if (!hasEveryCustomSplitAmount) {
          Alert.alert('Invalid split amount', 'Every selected member needs a split amount greater than 0.');
          return;
        }

        if (customSplitDeltaMinorUnits !== 0) {
          const difference = customSplitDeltaMinorUnits / 100;
          const direction = difference > 0 ? 'add' : 'reduce';
          Alert.alert(
            'Split total mismatch',
            `Your custom split must match the expense total. Please ${direction} ${currencySymbol}${Math.abs(difference).toFixed(2)}.`
          );
          return;
        }

        splitSharesForPayload = customSplitSharesToSave;
      } else {
        splitSharesForPayload = buildEqualSplitShares(finalAbsoluteAmount, normalizedSplitMemberIds);
      }
    }

    const payload: Omit<Expense, 'id' | 'tripId'> = {
      title: title.trim() || fallbackTitle,
      amount: finalSignedAmount,
      date: dateKey,
      categoryId: selectedCategory,
      note,
      // Always arrays: on update an empty list clears, undefined would keep the old values.
      attachments,
      tags: parseTags(),
    };

    if (isMultiCurrency && hasValidLocalAmount && hasValidExchangeRate && normalizedLocalCurrency) {
      payload.localCurrency = normalizedLocalCurrency;
      payload.localAmount = localAmountValue;
      payload.exchangeRate = exchangeRateValue;
    } else if (isEditing) {
      payload.localCurrency = '';
      payload.localAmount = 0;
      payload.exchangeRate = 0;
    }

    if (isSplitActive && normalizedPayerId && normalizedSplitMemberIds.length > 0) {
      payload.paidByMemberId = normalizedPayerId;
      payload.splitShares = splitSharesForPayload;
    } else if (isEditing) {
      payload.paidByMemberId = '';
      payload.splitShares = [];
    }

    if (!isEditing && !selectedTripId) {
      Alert.alert('Trip not found', 'Unable to save this expense without a trip.');
      return;
    }

    isSavingRef.current = true;
    setIsSubmitting(true);

    const saved = isEditing
      ? updateExpense(selectedExpenseId, payload)
      : addExpense({ ...payload, tripId: selectedTripId });

    if (!saved) {
      isSavingRef.current = false;
      setIsSubmitting(false);
      Alert.alert('Expense not saved', 'Please check the amount, date and category, then try again.');
      return;
    }

    router.back();
  };

  const currentCategory = categories.find((category) => category.id === selectedCategory);

  // Reached through a stale link or after the expense/trip was deleted elsewhere.
  // Without this the form would look editable but every save would be rejected.
  if ((isEditing && !existingExpense) || !currentTrip) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <X color={theme.text} size={24} />
          </TouchableOpacity>
        </View>
        <View style={styles.notFound}>
          <Text style={[styles.notFoundTitle, { color: theme.text }]}>
            {isEditing ? 'Expense not found' : 'Trip not found'}
          </Text>
          <Text style={[styles.notFoundText, { color: theme.textMuted }]}>
            It may have been deleted. Go back and pick it again.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          disabled={isSubmitting || isAddingAttachment}
          accessibilityRole="button"
          accessibilityLabel="Close"
        >
          <X color={theme.text} size={24} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>
          {isEditing ? 'Edit Expense' : 'Add Expense'}
        </Text>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView style={styles.flexOne} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View style={styles.amountSection}>
            <View style={styles.amountLabelRow}>
              <Text style={[styles.amountLabel, { color: theme.text }]}>Amount</Text>
              <Text style={[styles.amountCurrencyHint, { color: theme.textMuted }]}>Currency: {currency}</Text>
            </View>

            <View style={[styles.typeSwitch, { backgroundColor: theme.border }]}>
              <TouchableOpacity
                style={[styles.typeButton, entryType === 'expense' && { backgroundColor: theme.primary }]}
                onPress={() => setEntryType('expense')}
                disabled={isSubmitting || isAddingAttachment}
              >
                <Text style={[styles.typeButtonText, { color: entryType === 'expense' ? '#fff' : theme.textMuted }]}>Expense</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.typeButton, entryType === 'refund' && { backgroundColor: theme.successSolid }]}
                onPress={() => setEntryType('refund')}
                disabled={isSubmitting || isAddingAttachment}
              >
                <Text style={[styles.typeButtonText, { color: entryType === 'refund' ? '#fff' : theme.textMuted }]}>Refund</Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.amountInputContainer, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={[styles.signChip, { backgroundColor: entryType === 'refund' ? `${theme.success}20` : theme.primaryLight }]}>
                <Text style={[styles.signChipText, { color: entryType === 'refund' ? theme.successText : theme.primaryText }]}>
                  {entryType === 'refund' ? '+' : '-'}
                </Text>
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
                editable={!isSubmitting && !isAddingAttachment && !isMultiCurrency}
              />
              <View style={[styles.currencySelect, { backgroundColor: theme.primaryLight }]}>
                <Text style={[styles.currencyCode, { color: theme.primaryText }]}>{currency}</Text>
              </View>
            </View>

            <Text style={[styles.amountHint, { color: theme.textMuted }]}>
              {entryType === 'refund'
                ? 'Refund adds money back and is saved as a negative expense.'
                : 'Expense reduces your trip budget.'}
            </Text>

            <CurrencyConverter
              baseCurrency={currency}
              isMultiCurrency={isMultiCurrency}
              localCurrency={localCurrency}
              localAmount={localAmount}
              exchangeRate={exchangeRate}
              convertedAmount={convertedAmount}
              onToggleMultiCurrency={handleToggleMultiCurrency}
              onLocalCurrencyChange={handleLocalCurrencyChange}
              onLocalAmountChange={handleLocalAmountChange}
              onExchangeRateChange={handleExchangeRateChange}
              disabled={isSubmitting || isAddingAttachment}
            />
          </View>

          <View style={styles.sectionHeader}>
            <Text style={[styles.label, { color: theme.text }]}>Category</Text>
          </View>

          <View style={styles.categoryGrid}>
            {quickCategories.map((category) => {
              const Icon = getCategoryIconByName(category.icon);
              const isSelected = selectedCategory === category.id;

              return (
                <TouchableOpacity
                  key={category.id}
                  style={styles.categoryBadgeWrapper}
                  onPress={() => setSelectedCategory(category.id)}
                  disabled={isSubmitting || isAddingAttachment}
                >
                  <View
                    style={[
                      styles.categoryOval,
                      { backgroundColor: isSelected ? category.color : `${category.color}15` },
                    ]}
                  >
                    <View style={styles.categoryIconFrame}>
                      <Icon color={isSelected ? '#fff' : category.color} size={24} strokeWidth={2.1} />
                    </View>
                  </View>
                  <Text style={[styles.categoryTitle, { color: theme.text }]} numberOfLines={1}>
                    {category.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            style={[styles.browseBtn, { backgroundColor: theme.primaryLight }]}
            onPress={() => router.push({ pathname: '/select-category', params: { selectedId: selectedCategory } })}
            disabled={isSubmitting || isAddingAttachment}
          >
            <AlignLeft color={theme.primaryText} size={20} />
            <Text style={[styles.browseBtnText, { color: theme.primaryText }]}>Browse All Categories</Text>
          </TouchableOpacity>

          {/* Only for a category picked from Browse All; one of the four above is already highlighted. */}
          {currentCategory && !quickCategories.some((category) => category.id === currentCategory.id) && (
            <View
              style={[
                styles.selectedCategoryBanner,
                {
                  backgroundColor: `${currentCategory.color}10`,
                  borderColor: `${currentCategory.color}30`,
                },
              ]}
            >
              <View style={[styles.selectedCatIcon, { backgroundColor: `${currentCategory.color}20` }]}>
                {(() => {
                  const Icon = getCategoryIconByName(currentCategory.icon);
                  return (
                    <View style={styles.selectedCategoryIconFrame}>
                      <Icon color={currentCategory.color} size={18} strokeWidth={2.1} />
                    </View>
                  );
                })()}
              </View>
              <Text style={[styles.selectedCatText, { color: theme.text }]}>{currentCategory.name}</Text>
            </View>
          )}

          <View style={styles.formSection}>
            <Input
              label="Merchant"
              placeholder="Starbucks, Uber, etc."
              value={title}
              onChangeText={setTitle}
              editable={!isSubmitting && !isAddingAttachment}
            />

            <View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={[styles.label, { color: theme.text }]}>Date</Text>
                <TouchableOpacity onPress={() => setDate(todayKey())} accessibilityRole="button" accessibilityLabel="Set date to today">
                  <Text style={{ color: theme.primary, fontSize: 13, fontWeight: '600', marginBottom: 6 }}>Today</Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity
                style={[styles.dateButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
                onPress={() => setIsCalendarOpen(true)}
                activeOpacity={0.85}
                disabled={isSubmitting || isAddingAttachment}
                accessibilityRole="button"
                accessibilityLabel={date ? `Date, ${formatDisplayDate(date)}` : 'Select date'}
              >
                <Calendar color={theme.icon} size={20} />
                <Text style={[styles.dateButtonText, { color: date ? theme.text : theme.textMuted }]}>
                  {date ? formatDisplayDate(date, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' }) : 'Select date'}
                </Text>
              </TouchableOpacity>
            </View>

            <Input
              label="Note"
              placeholder="Add a description..."
              value={note}
              onChangeText={setNote}
              leftIcon={<AlignLeft color={theme.icon} size={20} />}
              editable={!isSubmitting && !isAddingAttachment}
            />

            <Input
              label="Tags"
              placeholder="e.g. dinner, museum"
              value={tagsText}
              onChangeText={setTagsText}
              leftIcon={<Tag color={theme.icon} size={20} />}
              editable={!isSubmitting && !isAddingAttachment}
            />

            <AttachmentManager
              attachments={attachments}
              onAddImage={handleAddImageAttachment}
              onAddFile={handleAddFileAttachment}
              onViewAttachment={handleViewAttachment}
              onRemoveAttachment={handleRemoveAttachment}
              isAddingAttachment={isAddingAttachment}
              disabled={isSubmitting || isAddingAttachment}
            />

            {/* Used less often, so folded at the end; the fields filled every time come first. */}
            <View style={styles.extraSections}>
              {groupMembers.length > 0 && (
                <>
                  <TouchableOpacity
                    style={[styles.extraRow, { backgroundColor: theme.surface, borderColor: theme.border }]}
                    onPress={() => setIsSplitOpen((open) => !open)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isSplitOpen }}
                  >
                    <Users color={theme.primary} size={20} />
                    <View style={styles.extraRowText}>
                      <Text style={[styles.extraRowTitle, { color: theme.text }]}>Group split</Text>
                      <Text
                        style={[styles.extraRowSubtitle, { color: isSplitValid ? theme.textMuted : theme.dangerText }]}
                        numberOfLines={1}
                      >
                        {splitSummary}
                      </Text>
                    </View>
                    {isSplitOpen ? <ChevronUp color={theme.icon} size={20} /> : <ChevronDown color={theme.icon} size={20} />}
                  </TouchableOpacity>
                  {isSplitOpen && (
                    <SplitExpenseManager
                      groupMembers={groupMembers}
                      isSplitEnabled={isSplitEnabled}
                      onToggleSplitEnabled={setIsSplitEnabled}
                      selectedPayerId={selectedPayerId}
                      selectedSplitMemberIds={selectedSplitMemberIds}
                      splitMode={splitMode}
                      customSplitAmounts={customSplitAmounts}
                      splitPreviewBaseAmount={splitPreviewBaseAmount}
                      customSplitTotalMinorUnits={customSplitTotalMinorUnits}
                      customSplitDeltaMinorUnits={customSplitDeltaMinorUnits}
                      currencySymbol={currencySymbol}
                      onPayerChange={setSelectedPayerId}
                      onToggleSplitMember={handleToggleSplitMember}
                      onSelectAllSplitMembers={handleSelectAllSplitMembers}
                      onSplitModeChange={handleSplitModeChange}
                      onCustomSplitAmountChange={handleCustomSplitAmountChange}
                      onAutoFillCustomSplit={handleAutoFillCustomSplit}
                      disabled={isSubmitting || isAddingAttachment}
                    />
                  )}
                </>
              )}

              <TouchableOpacity
                style={[styles.extraRow, { backgroundColor: theme.surface, borderColor: theme.border }]}
                onPress={() => setIsTemplatesOpen((open) => !open)}
                accessibilityRole="button"
                accessibilityState={{ expanded: isTemplatesOpen }}
              >
                <Repeat color={theme.primary} size={20} />
                <View style={styles.extraRowText}>
                  <Text style={[styles.extraRowTitle, { color: theme.text }]}>Templates</Text>
                  <Text style={[styles.extraRowSubtitle, { color: theme.textMuted }]} numberOfLines={1}>
                    {templateList.length > 0
                      ? `Use one of ${templateList.length} saved, or save this expense`
                      : 'Save this expense as a template'}
                  </Text>
                </View>
                {isTemplatesOpen ? <ChevronUp color={theme.icon} size={20} /> : <ChevronDown color={theme.icon} size={20} />}
              </TouchableOpacity>
              {isTemplatesOpen && (
                <TemplateSelector
                  templateName={templateName}
                  onTemplateNameChange={setTemplateName}
                  onSaveTemplate={handleSaveTemplate}
                  templates={templateList}
                  categories={categories}
                  activeTemplateId={activeTemplateId}
                  onApplyTemplate={handleApplyTemplate}
                  onDeleteTemplate={handleDeleteTemplate}
                  currencySymbol={currencySymbol}
                  disabled={isSubmitting || isAddingAttachment}
                />
              )}
            </View>
          </View>
        </ScrollView>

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
              <TouchableOpacity
                style={[styles.doneButton, { backgroundColor: theme.primaryLight }]}
                onPress={() => setIsCalendarOpen(false)}
                disabled={isSubmitting || isAddingAttachment}
              >
                <Check size={16} color={theme.primaryText} />
                <Text style={[styles.doneText, { color: theme.primaryText }]}>Done</Text>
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

      <Modal animationType="fade" transparent visible={!!selectedFileUri} onRequestClose={() => setSelectedFileUri(null)}>
        <View style={styles.imageViewerOverlay}>
          <SafeAreaView style={styles.imageViewerSafeArea}>
            <View style={styles.imageViewerHeader}>
              <TouchableOpacity
                style={styles.imageViewerCloseButton}
                onPress={() => setSelectedFileUri(null)}
                accessibilityRole="button"
                accessibilityLabel="Close preview"
              >
                <X color="#ffffff" size={24} />
              </TouchableOpacity>
            </View>
            {selectedFileUri?.type === 'image' && (
              <Image source={{ uri: selectedFileUri.uri }} style={styles.imageViewerContent} contentFit="contain" />
            )}
            {selectedFileUri?.type === 'pdf' && (
              <Pdf
                source={{ uri: selectedFileUri.uri, cache: true }}
                style={styles.pdfViewerContent}
                onError={(error) => {
                  console.log(error);
                  Alert.alert('Error', 'Failed to load PDF');
                  setSelectedFileUri(null);
                }}
              />
            )}
          </SafeAreaView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
  },
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Sizing.xl,
    gap: Sizing.sm,
  },
  notFoundTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  notFoundText: {
    fontSize: 14,
    textAlign: 'center',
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
  fxHint: {
    marginTop: 4,
    fontSize: 12,
  },
  fxPreview: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '600',
  },
  templateComposer: {
    marginBottom: Sizing.md,
  },
  templateNameInput: {
    marginBottom: Sizing.sm,
  },
  saveTemplateButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: Sizing.lg,
  },
  templateEmptyState: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: Border.md,
    paddingHorizontal: Sizing.md,
    paddingVertical: Sizing.sm,
    marginBottom: Sizing.lg,
  },
  templateEmptyText: {
    fontSize: 12,
    lineHeight: 18,
  },
  templateScroll: {
    marginBottom: Sizing.xs,
  },
  templateScrollContent: {
    gap: Sizing.sm,
    paddingRight: Sizing.md,
  },
  templateChip: {
    borderWidth: 1,
    borderRadius: Border.md,
    paddingVertical: Sizing.sm,
    paddingHorizontal: Sizing.md,
    minWidth: 160,
    maxWidth: 220,
    gap: 2,
  },
  templateChipName: {
    fontSize: 13,
    fontWeight: '700',
  },
  templateChipMeta: {
    fontSize: 11,
    fontWeight: '500',
  },
  templateHint: {
    fontSize: 12,
    marginBottom: Sizing.xl,
  },
  groupCard: {
    borderWidth: 1,
    borderRadius: Border.md,
    padding: Sizing.md,
    marginBottom: Sizing.xl,
    gap: Sizing.sm,
  },
  groupHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  groupHeaderTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  groupHeaderTitle: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
  },
  groupHeaderSubtitle: {
    fontSize: 11,
    fontWeight: '500',
  },
  groupFieldLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  groupMemberChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Sizing.xs,
  },
  groupMemberChip: {
    borderWidth: 1,
    borderRadius: Border.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
    maxWidth: '100%',
  },
  groupMemberChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  groupSplitHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  splitModeSwitch: {
    flexDirection: 'row',
    borderRadius: Border.pill,
    padding: 4,
  },
  splitModeButton: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Border.pill,
    alignItems: 'center',
  },
  splitModeButtonText: {
    fontSize: 12,
    fontWeight: '700',
  },
  selectAllText: {
    fontSize: 12,
    fontWeight: '700',
  },
  customSplitSection: {
    gap: Sizing.xs,
  },
  customSplitHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  customSplitTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  customSplitRow: {
    borderWidth: 1,
    borderRadius: Border.md,
    paddingHorizontal: Sizing.sm,
    paddingVertical: Sizing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Sizing.sm,
  },
  customSplitMemberName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  customSplitInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 110,
    justifyContent: 'flex-end',
  },
  customSplitCurrency: {
    fontSize: 12,
    fontWeight: '600',
    marginRight: 4,
  },
  customSplitInput: {
    minWidth: 80,
    textAlign: 'right',
    fontSize: 15,
    fontWeight: '700',
    paddingVertical: 2,
  },
  customSplitSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  customSplitSummaryText: {
    fontSize: 12,
    fontWeight: '600',
  },
  groupSplitHint: {
    fontSize: 12,
    lineHeight: 18,
  },
  sectionHeader: {
    marginBottom: Sizing.sm,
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
    marginBottom: Sizing.md,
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
    marginTop: Sizing.md,
    gap: Sizing.md,
  },
  extraSections: {
    marginTop: Sizing.sm,
    gap: Sizing.sm,
  },
  extraRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: Border.md,
    paddingVertical: 14,
    paddingHorizontal: Sizing.md,
  },
  extraRowText: {
    flex: 1,
    gap: 2,
  },
  extraRowTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  extraRowSubtitle: {
    fontSize: 12,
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
  attachmentSection: {
    marginTop: Sizing.xs,
    marginBottom: Sizing.md,
    gap: Sizing.sm,
  },
  attachmentHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  attachmentCount: {
    fontSize: 12,
    fontWeight: '500',
  },
  attachmentButtonRow: {
    flexDirection: 'row',
    gap: Sizing.sm,
  },
  attachmentButton: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Sizing.xs,
    paddingVertical: 10,
    borderRadius: Border.md,
  },
  attachmentButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
  attachmentProcessingText: {
    fontSize: 12,
    fontWeight: '500',
  },
  emptyAttachmentState: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: Border.md,
    paddingHorizontal: Sizing.md,
    paddingVertical: Sizing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Sizing.sm,
  },
  emptyAttachmentText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
  },
  attachmentList: {
    gap: Sizing.sm,
  },
  attachmentItem: {
    borderWidth: 1,
    borderRadius: Border.md,
    paddingHorizontal: Sizing.sm,
    paddingVertical: Sizing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Sizing.sm,
  },
  attachmentIconContainer: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
  },
  attachmentInfo: {
    flex: 1,
    gap: 2,
  },
  attachmentName: {
    fontSize: 14,
    fontWeight: '600',
  },
  attachmentMeta: {
    fontSize: 12,
    fontWeight: '500',
  },
  attachmentActions: {
    flexDirection: 'row',
    gap: 6,
  },
  attachmentIconButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageViewerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
  },
  imageViewerSafeArea: {
    flex: 1,
  },
  imageViewerHeader: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    padding: Sizing.md,
    zIndex: 10,
  },
  imageViewerCloseButton: {
    padding: Sizing.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: Border.pill,
  },
  imageViewerContent: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  pdfViewerContent: {
    flex: 1,
    width: Dimensions.get('window').width,
    height: Dimensions.get('window').height,
    backgroundColor: 'transparent',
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