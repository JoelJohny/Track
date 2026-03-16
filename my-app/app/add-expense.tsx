import React, { useEffect, useMemo, useState } from 'react';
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
  ArrowLeft,
  Calendar,
  Check,
  Eye,
  File as FileIcon,
  FileImage,
  FileText,
  FolderOpen,
  ImagePlus,
  Paperclip,
  Tag,
  Trash2,
  X,
} from 'lucide-react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Calendar as CalendarView, DateData } from 'react-native-calendars';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { Image } from 'expo-image';
import Pdf from 'react-native-pdf';

import { Border, Colors, Sizing } from '../constants/theme';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { useColorScheme } from '../hooks/use-color-scheme';
import { useTripStore, type ExpenseAttachment, type ExpenseTemplate } from '../store/useTripStore';
import { getCategoryIconByName } from '../utils/categoryIcons';
import { getCurrencySymbol } from '../utils/currency';

type EntryType = 'expense' | 'refund';

type PickerAsset = {
  uri: string;
  name?: string | null;
  mimeType?: string | null;
  size?: number | null;
};

const ATTACHMENT_DIRECTORY_NAME = 'expense-attachments';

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

const sanitizeDecimal = (value: string, maxDecimals = 2) => {
  const cleaned = value.replace(/[^0-9.]/g, '');
  const firstDotIndex = cleaned.indexOf('.');

  if (firstDotIndex === -1) {
    return cleaned;
  }

  const whole = cleaned.slice(0, firstDotIndex);
  const fraction = cleaned
    .slice(firstDotIndex + 1)
    .replace(/\./g, '')
    .slice(0, maxDecimals);

  return `${whole}.${fraction}`;
};

const sanitizeAmount = (value: string) => {
  return sanitizeDecimal(value, 2);
};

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

const getAttachmentLabel = (attachment: ExpenseAttachment) => {
  if (isImageAttachment(attachment)) {
    return 'Image';
  }

  if (attachment.mimeType?.includes('pdf') || /\.pdf$/i.test(attachment.name)) {
    return 'PDF';
  }

  if (attachment.mimeType) {
    const [, subtype] = attachment.mimeType.split('/');
    if (subtype) {
      return subtype.toUpperCase();
    }
  }

  const extension = attachment.name.split('.').pop();
  if (extension && extension !== attachment.name) {
    return extension.toUpperCase();
  }

  return 'File';
};

const formatAttachmentSize = (size?: number) => {
  if (typeof size !== 'number' || !Number.isFinite(size) || size < 0) {
    return '';
  }

  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

export default function AddExpenseScreen() {
  const { tripId, expenseId } = useLocalSearchParams();
  const selectedTripId = typeof tripId === 'string' ? tripId : '';
  const selectedExpenseId = typeof expenseId === 'string' ? expenseId : '';
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];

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
  const [date, setDate] = useState(
    existingExpense ? toDateInput(existingExpense.date) : new Date().toISOString().slice(0, 10)
  );
  const [selectedCategory, setSelectedCategory] = useState<string>(
    existingExpense?.categoryId || categories[0]?.id || ''
  );
  const [attachments, setAttachments] = useState<ExpenseAttachment[]>(existingExpense?.attachments || []);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAddingAttachment, setIsAddingAttachment] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [selectedFileUri, setSelectedFileUri] = useState<{ uri: string; type: 'image' | 'pdf' } | null>(null);

  const absoluteAmount = Math.abs(parseFloat(amount) || 0);
  const parsedLocalAmount = parseFloat(localAmount);
  const parsedExchangeRate = parseFloat(exchangeRate);
  const hasValidLocalCurrencyCode = sanitizeCurrencyCode(localCurrency).length === 3;
  const hasValidForeignInputs =
    Number.isFinite(parsedLocalAmount) &&
    parsedLocalAmount > 0 &&
    Number.isFinite(parsedExchangeRate) &&
    parsedExchangeRate > 0;
  const convertedAmount = hasValidForeignInputs ? parsedLocalAmount * parsedExchangeRate : null;
  const signedAmount = entryType === 'refund' ? -absoluteAmount : absoluteAmount;
  const hasRequiredAmount = isMultiCurrency
    ? hasValidForeignInputs && hasValidLocalCurrencyCode
    : absoluteAmount > 0;
  const canSubmit = hasRequiredAmount && !!selectedCategory && !isSubmitting && !isAddingAttachment;

  const currencySymbol = getCurrencySymbol(currency);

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

    const convertedText = sanitizeAmount(convertedAmount.toFixed(2));
    setAmount((current) => (current === convertedText ? current : convertedText));
  }, [convertedAmount, isMultiCurrency]);

  const quickCategories = categories.slice(0, 4);
  const validCategoryIdSet = useMemo(() => {
    return new Set(categories.map((category) => category.id));
  }, [categories]);
  const templateList = useMemo(() => {
    return expenseTemplates
      .filter((template) => validCategoryIdSet.has(template.categoryId))
      .slice(0, 8);
  }, [expenseTemplates, validCategoryIdSet]);

  const parseTags = () => {
    const parsedTags = tagsText
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean);
    return parsedTags.length > 0 ? parsedTags : undefined;
  };

  const handleAmountChange = (text: string) => {
    setAmount(sanitizeAmount(text));
  };

  const handleLocalAmountChange = (text: string) => {
    setLocalAmount(sanitizeDecimal(text, 2));
  };

  const handleExchangeRateChange = (text: string) => {
    setExchangeRate(sanitizeDecimal(text, 6));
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
      setLocalAmount(sanitizeDecimal(template.localAmount.toString(), 2));
      setExchangeRate(sanitizeDecimal(template.exchangeRate.toString(), 6));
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

      templateAmount = Number((localAmountValue * exchangeRateValue).toFixed(2));
    }

    if (templateAmount <= 0) {
      Alert.alert('Amount required', 'Enter an amount greater than 0 before saving this template.');
      return;
    }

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

  const handleDateSelect = (day: DateData) => {
    setDate(day.dateString);
    setIsCalendarOpen(false);
  };

  const ensureAttachmentDirectory = async () => {
    if (!FileSystem.documentDirectory) {
      return null;
    }

    const attachmentDirectory = `${FileSystem.documentDirectory}${ATTACHMENT_DIRECTORY_NAME}`;
    const directoryInfo = await FileSystem.getInfoAsync(attachmentDirectory);

    if (!directoryInfo.exists) {
      await FileSystem.makeDirectoryAsync(attachmentDirectory, { intermediates: true });
    }

    return attachmentDirectory;
  };

  const createAttachmentFromAsset = async (asset: PickerAsset): Promise<ExpenseAttachment> => {
    const sourceName = asset.name?.trim() || getFileNameFromUri(asset.uri);
    const normalizedName = sanitizeFileName(sourceName);
    let nextUri = asset.uri;

    if (asset.uri.startsWith('file://')) {
      try {
        const attachmentDirectory = await ensureAttachmentDirectory();
        if (attachmentDirectory) {
          const uniqueName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${normalizedName}`;
          const destination = `${attachmentDirectory}/${uniqueName}`;
          await FileSystem.copyAsync({ from: asset.uri, to: destination });
          nextUri = destination;
        }
      } catch {
        nextUri = asset.uri;
      }
    }

    return {
      id: createAttachmentId(),
      name: normalizedName,
      uri: nextUri,
      mimeType: asset.mimeType || undefined,
      size: typeof asset.size === 'number' && Number.isFinite(asset.size) ? asset.size : undefined,
    };
  };

  const appendAttachments = async (assets: PickerAsset[]) => {
    if (assets.length === 0) {
      return;
    }

    const nextAttachments = await Promise.all(
      assets
        .filter((asset) => typeof asset.uri === 'string' && asset.uri.length > 0)
        .map((asset) => createAttachmentFromAsset(asset))
    );

    if (nextAttachments.length === 0) {
      return;
    }

    setAttachments((current) => [...current, ...nextAttachments]);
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

  const openAttachmentUri = async (uri: string) => {
    try {
      if (Platform.OS === 'android' && uri.startsWith('file://')) {
        const canShare = await Sharing.isAvailableAsync();
        if (canShare) {
          await Sharing.shareAsync(uri);
          return true;
        }
      }

      const encodedUri = encodeURI(uri);
      await Linking.openURL(encodedUri);
      return true;
    } catch {
      return false;
    }
  };

  const handleViewAttachment = async (attachment: ExpenseAttachment) => {
    if (isImageAttachment(attachment)) {
      setSelectedFileUri({ uri: attachment.uri, type: 'image' });
      return;
    }

    if (attachment.mimeType?.includes('pdf') || /\.pdf$/i.test(attachment.name)) {
      setSelectedFileUri({ uri: attachment.uri, type: 'pdf' });
      return;
    }

    const opened = await openAttachmentUri(attachment.uri);
    if (!opened) {
      Alert.alert('Unable to open file', 'Install a compatible app to open this file type and try again.');
    }
  };

  const handleRemoveAttachment = (attachmentId: string) => {
    setAttachments((current) => current.filter((attachment) => attachment.id !== attachmentId));
  };

  const handleSave = () => {
    if (isSubmitting) {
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
    const normalizedAttachments = attachments.length > 0 ? attachments : undefined;

    setIsSubmitting(true);

    try {
      let finalSignedAmount = signedAmount;

      if (isMultiCurrency && hasValidLocalAmount && hasValidExchangeRate) {
        const convertedAbsoluteAmount = Number((localAmountValue * exchangeRateValue).toFixed(2));
        finalSignedAmount = entryType === 'refund' ? -convertedAbsoluteAmount : convertedAbsoluteAmount;
      }

      const payload: any = {
        title: title.trim() || fallbackTitle,
        amount: finalSignedAmount,
        date: isoDate,
        categoryId: selectedCategory,
        note,
        attachments: normalizedAttachments,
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

      if (isEditing && selectedExpenseId) {
        updateExpense(selectedExpenseId, payload);
      } else {
        if (!selectedTripId) {
          Alert.alert('Trip not found', 'Unable to save this expense without a trip.');
          return;
        }

        payload.tripId = selectedTripId;
        addExpense(payload);
      }

      router.back();
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentCategory = categories.find((category) => category.id === selectedCategory);
  const attachmentCountLabel = `${attachments.length} attachment${attachments.length === 1 ? '' : 's'}`;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} disabled={isSubmitting || isAddingAttachment}>
          <ArrowLeft color={theme.text} size={24} />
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
                style={[styles.typeButton, entryType === 'refund' && { backgroundColor: theme.success }]}
                onPress={() => setEntryType('refund')}
                disabled={isSubmitting || isAddingAttachment}
              >
                <Text style={[styles.typeButtonText, { color: entryType === 'refund' ? '#fff' : theme.textMuted }]}>Refund</Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.amountInputContainer, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={[styles.signChip, { backgroundColor: entryType === 'refund' ? `${theme.success}20` : theme.primaryLight }]}>
                <Text style={[styles.signChipText, { color: entryType === 'refund' ? theme.success : theme.primary }]}>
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
                <Text style={[styles.currencyCode, { color: theme.primary }]}>{currency}</Text>
              </View>
            </View>

            <Text style={[styles.amountHint, { color: theme.textMuted }]}>
              {entryType === 'refund'
                ? 'Refund adds money back and is saved as a negative expense.'
                : 'Expense reduces your trip budget.'}
            </Text>

            <View style={{ marginTop: Sizing.xl }}>
              <TouchableOpacity onPress={handleToggleMultiCurrency} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: isMultiCurrency ? Sizing.sm : 0 }}>
                <Text style={{ color: theme.primary, fontWeight: '600' }}>{isMultiCurrency ? '- Remove foreign currency' : '+ Paid in a different currency?'}</Text>
              </TouchableOpacity>
              {isMultiCurrency && (
                <>
                  <View style={{ flexDirection: 'row', gap: Sizing.sm }}>
                    <View style={{ flex: 1 }}>
                      <Input
                        label="LOCAL CURR"
                        placeholder="EUR"
                        value={localCurrency}
                        onChangeText={handleLocalCurrencyChange}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        maxLength={3}
                        editable={!isSubmitting && !isAddingAttachment}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Input
                        label="LOCAL AMOUNT"
                        placeholder="0.00"
                        value={localAmount}
                        onChangeText={handleLocalAmountChange}
                        keyboardType="decimal-pad"
                        editable={!isSubmitting && !isAddingAttachment}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Input
                        label={`RATE TO ${currency}`}
                        placeholder="1.0000"
                        value={exchangeRate}
                        onChangeText={handleExchangeRateChange}
                        keyboardType="decimal-pad"
                        editable={!isSubmitting && !isAddingAttachment}
                      />
                    </View>
                  </View>
                  <Text style={[styles.fxHint, { color: theme.textMuted }]}>Rate means 1 {localCurrency || 'LOCAL'} = X {currency}.</Text>
                  {convertedAmount !== null && (
                    <Text style={[styles.fxPreview, { color: theme.primary }]}>Converted amount: {currencySymbol}{convertedAmount.toFixed(2)}</Text>
                  )}
                </>
              )}
            </View>
          </View>

          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>RECURRING TEMPLATES</Text>
          </View>

          <View style={styles.templateComposer}>
            <Input
              label="TEMPLATE NAME"
              placeholder="Coffee run, Daily commute"
              value={templateName}
              onChangeText={setTemplateName}
              editable={!isSubmitting && !isAddingAttachment}
              containerStyle={styles.templateNameInput}
            />
            <Button
              title="Save as Template"
              variant="outline"
              size="sm"
              onPress={handleSaveTemplate}
              disabled={isSubmitting || isAddingAttachment}
              style={styles.saveTemplateButton}
            />
          </View>

          {templateList.length === 0 ? (
            <View style={[styles.templateEmptyState, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.templateEmptyText, { color: theme.textMuted }]}>No templates yet. Save one to reuse frequent expenses instantly.</Text>
            </View>
          ) : (
            <>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.templateScrollContent}
                style={styles.templateScroll}
              >
                {templateList.map((template) => {
                  const templateCategory = categories.find((category) => category.id === template.categoryId);
                  const isActiveTemplate = activeTemplateId === template.id;

                  return (
                    <TouchableOpacity
                      key={template.id}
                      style={[
                        styles.templateChip,
                        {
                          backgroundColor: isActiveTemplate ? theme.primary : theme.surface,
                          borderColor: isActiveTemplate ? theme.primary : theme.border,
                        },
                      ]}
                      onPress={() => handleApplyTemplate(template)}
                      onLongPress={() => handleDeleteTemplate(template)}
                      delayLongPress={300}
                      disabled={isSubmitting || isAddingAttachment}
                    >
                      <Text
                        style={[
                          styles.templateChipName,
                          { color: isActiveTemplate ? '#fff' : theme.text },
                        ]}
                        numberOfLines={1}
                      >
                        {template.name}
                      </Text>
                      <Text
                        style={[
                          styles.templateChipMeta,
                          { color: isActiveTemplate ? '#fff' : theme.textMuted },
                        ]}
                        numberOfLines={1}
                      >
                        {templateCategory?.name || 'Category'} • {currencySymbol}{template.amount.toFixed(2)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              <Text style={[styles.templateHint, { color: theme.textMuted }]}>Tap to apply template. Long-press to delete.</Text>
            </>
          )}

          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>CATEGORY</Text>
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
            onPress={() => router.push('/select-category')}
            disabled={isSubmitting || isAddingAttachment}
          >
            <AlignLeft color={theme.primary} size={20} />
            <Text style={[styles.browseBtnText, { color: theme.primary }]}>Browse All Categories</Text>
          </TouchableOpacity>

          {currentCategory && (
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
              label="MERCHANT"
              placeholder="Starbucks, Uber, etc."
              value={title}
              onChangeText={setTitle}
              editable={!isSubmitting && !isAddingAttachment}
            />

            <View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={[styles.label, { color: theme.text }]}>Date</Text>
                <TouchableOpacity onPress={() => setDate(new Date().toISOString().slice(0, 10))}>
                  <Text style={{ color: theme.primary, fontSize: 13, fontWeight: '600', marginBottom: 6 }}>Today</Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity
                style={[styles.dateButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
                onPress={() => setIsCalendarOpen(true)}
                activeOpacity={0.85}
                disabled={isSubmitting || isAddingAttachment}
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
              editable={!isSubmitting && !isAddingAttachment}
            />

            <Input
              label="TAGS"
              placeholder="e.g. split-john, dinner"
              value={tagsText}
              onChangeText={setTagsText}
              leftIcon={<Tag color={theme.icon} size={20} />}
              editable={!isSubmitting && !isAddingAttachment}
            />

            <View style={styles.attachmentSection}>
              <View style={styles.attachmentHeaderRow}>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>ATTACHMENTS</Text>
                <Text style={[styles.attachmentCount, { color: theme.textMuted }]}>{attachmentCountLabel}</Text>
              </View>

              <View style={styles.attachmentButtonRow}>
                <TouchableOpacity
                  style={[
                    styles.attachmentButton,
                    {
                      backgroundColor: theme.primaryLight,
                      opacity: isSubmitting || isAddingAttachment ? 0.6 : 1,
                    },
                  ]}
                  onPress={handleAddImageAttachment}
                  disabled={isSubmitting || isAddingAttachment}
                >
                  <ImagePlus size={18} color={theme.primary} />
                  <Text style={[styles.attachmentButtonText, { color: theme.primary }]}>Add Image</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.attachmentButton,
                    {
                      backgroundColor: theme.primaryLight,
                      opacity: isSubmitting || isAddingAttachment ? 0.6 : 1,
                    },
                  ]}
                  onPress={handleAddFileAttachment}
                  disabled={isSubmitting || isAddingAttachment}
                >
                  <FolderOpen size={18} color={theme.primary} />
                  <Text style={[styles.attachmentButtonText, { color: theme.primary }]}>Add File/PDF</Text>
                </TouchableOpacity>
              </View>

              {isAddingAttachment && (
                <Text style={[styles.attachmentProcessingText, { color: theme.textMuted }]}>Preparing attachment...</Text>
              )}

              {attachments.length === 0 ? (
                <View style={[styles.emptyAttachmentState, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <Paperclip size={18} color={theme.icon} />
                  <Text style={[styles.emptyAttachmentText, { color: theme.textMuted }]}>
                    Attach receipts, images, PDFs, and any related file.
                  </Text>
                </View>
              ) : (
                <View style={styles.attachmentList}>
                  {attachments.map((attachment) => {
                    const metaParts = [getAttachmentLabel(attachment), formatAttachmentSize(attachment.size)].filter(Boolean);
                    const metaText = metaParts.join(' • ');
                    const Icon = isImageAttachment(attachment)
                      ? FileImage
                      : attachment.mimeType?.includes('pdf') || /\.pdf$/i.test(attachment.name)
                        ? FileText
                        : FileIcon;

                    return (
                      <View
                        key={attachment.id}
                        style={[styles.attachmentItem, { backgroundColor: theme.surface, borderColor: theme.border }]}
                      >
                        <View style={[styles.attachmentIconContainer, { backgroundColor: theme.primaryLight, overflow: 'hidden' }]}>
                          {isImageAttachment(attachment) ? (
                            <Image source={{ uri: attachment.uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
                          ) : (
                            <Icon size={18} color={theme.primary} />
                          )}
                        </View>

                        <View style={styles.attachmentInfo}>
                          <Text style={[styles.attachmentName, { color: theme.text }]} numberOfLines={1}>
                            {attachment.name}
                          </Text>
                          <Text style={[styles.attachmentMeta, { color: theme.textMuted }]} numberOfLines={1}>
                            {metaText || 'File attachment'}
                          </Text>
                        </View>

                        <View style={styles.attachmentActions}>
                          <TouchableOpacity
                            style={[styles.attachmentIconButton, { backgroundColor: theme.primaryLight }]}
                            onPress={() => {
                              void handleViewAttachment(attachment);
                            }}
                            disabled={isSubmitting || isAddingAttachment}
                          >
                            <Eye size={15} color={theme.primary} />
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[styles.attachmentIconButton, { backgroundColor: `${theme.danger}15` }]}
                            onPress={() => handleRemoveAttachment(attachment.id)}
                            disabled={isSubmitting || isAddingAttachment}
                          >
                            <Trash2 size={15} color={theme.danger} />
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })}
                </View>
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

      <Modal animationType="fade" transparent visible={!!selectedFileUri} onRequestClose={() => setSelectedFileUri(null)}>
        <View style={styles.imageViewerOverlay}>
          <SafeAreaView style={styles.imageViewerSafeArea}>
            <View style={styles.imageViewerHeader}>
              <TouchableOpacity
                style={styles.imageViewerCloseButton}
                onPress={() => setSelectedFileUri(null)}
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