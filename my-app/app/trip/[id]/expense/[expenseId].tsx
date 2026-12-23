import React, { useRef, useState } from 'react';
import { Alert, Dimensions, Linking, Modal, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, CalendarDays, Eye, File as FileIcon, FileImage, FileText, Hash, Pencil, Split, Tag, Trash2, Users, X } from 'lucide-react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { hapticWarning } from '../../../../utils/haptics';
import { Image } from 'expo-image';
import Pdf from 'react-native-pdf';

import { Border, Colors, Sizing } from '../../../../constants/theme';
import { Card } from '../../../../components/Card';
import { useColorScheme } from '../../../../hooks/use-color-scheme';
import { useTripStore } from '../../../../store/useTripStore';
import type { Expense, ExpenseAttachment } from '../../../../store/types';
import { getCategoryIconByName } from '../../../../utils/categoryIcons';
import { formatCurrencyValue, formatForeignAmount } from '../../../../utils/currency';
import { formatDisplayDate } from '../../../../utils/date';
import { resolveStoredFileUri } from '../../../../utils/files';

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

export default function ExpenseDetailsScreen() {
    const { id, expenseId } = useLocalSearchParams();
    const tripId = typeof id === 'string' ? id : '';
    const selectedExpenseId = typeof expenseId === 'string' ? expenseId : '';
    const colorScheme = useColorScheme() ?? 'light';
    const theme = Colors[colorScheme];

    const [selectedFileUri, setSelectedFileUri] = useState<{ uri: string; type: 'image' | 'pdf' } | null>(null);

    const trips = useTripStore((state) => state.trips);
    const expenses = useTripStore((state) => state.expenses);
    const categories = useTripStore((state) => state.categories);
    const currency = useTripStore((state) => state.currency);
    const deleteExpense = useTripStore((state) => state.deleteExpense);
    // A ref, not state: a second Delete confirmation queued before the next render
    // would otherwise call back() twice and leave the trip too.
    const isDeletingRef = useRef(false);
    const [deletedExpense, setDeletedExpense] = useState<Expense | null>(null);

    const trip = trips.find((item) => item.id === tripId);
    // While the screen slides away after Delete, keep showing the expense rather than "Expense not found".
    const expense = expenses.find((item) => item.id === selectedExpenseId && item.tripId === tripId) ?? deletedExpense;

    if (!trip || !expense) {
        return (
            <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
                <View style={styles.emptyState}>
                    <Text style={[styles.emptyTitle, { color: theme.text }]}>Expense not found</Text>
                    <Text style={[styles.emptyText, { color: theme.textMuted }]}>This expense may have been deleted.</Text>
                    <TouchableOpacity style={[styles.primaryAction, { backgroundColor: theme.primary }]} onPress={() => router.back()}>
                        <Text style={styles.primaryActionText}>Go back</Text>
                    </TouchableOpacity>
                </View>
            </SafeAreaView>
        );
    }

    const category = categories.find((item) => item.id === expense.categoryId);
    const CategoryIcon = getCategoryIconByName(category?.icon || 'Coffee');
    const isRefund = expense.amount < 0;
    const signedAmount = formatCurrencyValue(Math.abs(expense.amount), currency);
    const attachments = expense.attachments || [];
    const tripMemberById = new Map((trip.members || []).map((member) => [member.id, member.name]));
    const paidByMemberName = expense.paidByMemberId ? tripMemberById.get(expense.paidByMemberId) : undefined;
    const splitSummaryText = (expense.splitShares || [])
        .filter((share) => tripMemberById.has(share.memberId))
        .map((share) => {
            const memberName = tripMemberById.get(share.memberId) || 'Member';
            return `${memberName}: ${formatCurrencyValue(share.amount, currency)}`;
        })
        .join(' · ');

    const handleOpenAttachment = async (attachment: ExpenseAttachment) => {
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
            Alert.alert("Can't open this file", 'No app on this device can open this file type.');
        }
    };

    const handleDeleteExpense = () => {
        Alert.alert(
            `Delete "${expense.title}"?`,
            `This ${formatCurrencyValue(Math.abs(expense.amount), currency)} ${expense.amount < 0 ? 'refund' : 'expense'} will be removed from the trip. You can't undo this.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: () => {
                        if (isDeletingRef.current) {
                            return;
                        }
                        isDeletingRef.current = true;
                        hapticWarning();
                        setDeletedExpense(expense);
                        router.back();
                        deleteExpense(expense.id);
                    },
                },
            ]
        );
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
            <View style={styles.header}>
                <TouchableOpacity style={styles.iconButton} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Go back">
                    <ArrowLeft color={theme.text} size={24} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: theme.text }]}>Expense details</Text>
                <TouchableOpacity
                    style={[styles.iconButton, { backgroundColor: theme.primaryLight }]}
                    onPress={() =>
                        router.push({
                            pathname: '/add-expense',
                            params: {
                                tripId,
                                expenseId: expense.id,
                            },
                        })
                    }
                    accessibilityRole="button"
                    accessibilityLabel="Edit expense"
                >
                    <Pencil color={theme.primaryText} size={20} />
                </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                <Card style={styles.summaryCard}>
                    <View style={styles.summaryRow}>
                        <View style={[styles.categoryBubble, { backgroundColor: `${category?.color || theme.primary}20` }]}>
                            <CategoryIcon color={category?.color || theme.primary} size={24} />
                        </View>
                        <View style={styles.summaryInfo}>
                            <Text style={[styles.title, { color: theme.text }]}>{expense.title}</Text>
                            <Text style={[styles.subtitle, { color: theme.textMuted }]}>{trip.title}</Text>
                        </View>
                    </View>

                    <View>
                        <Text style={[styles.amount, { color: isRefund ? theme.successText : theme.text }]}>
                            {isRefund ? '+' : '-'}{signedAmount}
                        </Text>
                        {!!expense.localCurrency && !!expense.localAmount && (
                            <Text style={{ fontSize: 13, color: theme.textMuted, marginTop: 4, fontWeight: '500' }}>
                                {formatForeignAmount(expense.localAmount, expense.localCurrency)}
                                {expense.exchangeRate ? ` (1 ${expense.localCurrency} = ${expense.exchangeRate} ${currency})` : ''}
                            </Text>
                        )}
                    </View>

                    <View style={styles.metaList}>
                        <View style={styles.metaRow}>
                            <CalendarDays color={theme.icon} size={16} />
                            <Text style={[styles.metaText, { color: theme.textMuted }]}>
                                {formatDisplayDate(expense.date, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                            </Text>
                        </View>
                        <View style={styles.metaRow}>
                            <Tag color={theme.icon} size={16} />
                            <Text style={[styles.metaText, { color: theme.textMuted }]}>{category?.name || 'Other'}</Text>
                        </View>
                        {!!paidByMemberName && (
                            <View style={styles.metaRow}>
                                <Users color={theme.icon} size={16} />
                                <Text style={[styles.metaText, { color: theme.textMuted }]}>Paid by {paidByMemberName}</Text>
                            </View>
                        )}
                        {!!splitSummaryText && (
                            <View style={styles.metaRow}>
                                <Split color={theme.icon} size={16} />
                                <Text style={[styles.metaText, styles.metaTextWrap, { color: theme.textMuted }]}>Split: {splitSummaryText}</Text>
                            </View>
                        )}
                        {!!expense.tags && expense.tags.length > 0 && (
                            <View style={styles.metaRow}>
                                <Hash color={theme.icon} size={16} />
                                <Text style={[styles.metaText, { color: theme.textMuted }]}>{expense.tags.join(', ')}</Text>
                            </View>
                        )}
                    </View>
                </Card>

                <Card style={styles.sectionCard}>
                    <Text style={[styles.sectionTitle, { color: theme.text }]}>Note</Text>
                    <Text style={[styles.noteText, { color: expense.note ? theme.text : theme.textMuted }]}>
                        {expense.note?.trim() ? expense.note : 'No note added for this expense.'}
                    </Text>
                </Card>

                <Card style={styles.sectionCard}>
                    <View style={styles.attachmentsHeader}>
                        <Text style={[styles.sectionTitle, { color: theme.text }]}>Attachments</Text>
                        <Text style={[styles.attachmentCount, { color: theme.textMuted }]}>
                            {attachments.length} file{attachments.length === 1 ? '' : 's'}
                        </Text>
                    </View>

                    {attachments.length === 0 ? (
                        <Text style={[styles.emptyAttachmentText, { color: theme.textMuted }]}>
                            No files attached to this expense.
                        </Text>
                    ) : (
                        <View style={styles.attachmentList}>
                            {attachments.map((attachment) => {
                                const Icon = isImageAttachment(attachment)
                                    ? FileImage
                                    : attachment.mimeType?.includes('pdf') || /\.pdf$/i.test(attachment.name)
                                        ? FileText
                                        : FileIcon;

                                const meta = [getAttachmentLabel(attachment), formatAttachmentSize(attachment.size)]
                                    .filter(Boolean)
                                    .join(' · ');

                                return (
                                    <View key={attachment.id} style={[styles.attachmentRow, { borderColor: theme.border }]}>
                                        <View style={[styles.attachmentIcon, { backgroundColor: theme.primaryLight, overflow: 'hidden' }]}>
                                            {isImageAttachment(attachment) ? (
                                                <Image source={{ uri: resolveStoredFileUri(attachment.uri) }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
                                            ) : (
                                                <Icon color={theme.primaryText} size={16} />
                                            )}
                                        </View>
                                        <View style={styles.attachmentInfo}>
                                            <Text style={[styles.attachmentName, { color: theme.text }]} numberOfLines={1}>
                                                {attachment.name}
                                            </Text>
                                            <Text style={[styles.attachmentMeta, { color: theme.textMuted }]} numberOfLines={1}>
                                                {meta || 'File attachment'}
                                            </Text>
                                        </View>
                                        <TouchableOpacity
                                            style={styles.viewButton}
                                            onPress={() => {
                                                void handleOpenAttachment(attachment);
                                            }}
                                            accessibilityRole="button"
                                            accessibilityLabel={`View ${attachment.name}`}
                                        >
                                            <Eye color={theme.primaryText} size={14} />
                                            <Text style={[styles.viewButtonText, { color: theme.primaryText }]}>View</Text>
                                        </TouchableOpacity>
                                    </View>
                                );
                            })}
                        </View>
                    )}
                </Card>

                <TouchableOpacity
                    style={[styles.deleteButton, { borderColor: theme.dangerText }]}
                    onPress={handleDeleteExpense}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                >
                    <Trash2 color={theme.dangerText} size={20} />
                    <Text style={[styles.deleteButtonText, { color: theme.dangerText }]}>Delete expense</Text>
                </TouchableOpacity>
            </ScrollView>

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
                                    Alert.alert("Can't open this PDF", 'Try attaching it again.');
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
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: Sizing.md,
        paddingVertical: Sizing.sm,
    },
    iconButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
    },
    content: {
        paddingHorizontal: Sizing.lg,
        paddingBottom: 40,
        gap: Sizing.md,
    },
    summaryCard: {
        gap: Sizing.md,
    },
    summaryRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Sizing.sm,
    },
    categoryBubble: {
        width: 44,
        height: 44,
        borderRadius: 22,
        justifyContent: 'center',
        alignItems: 'center',
    },
    summaryInfo: {
        flex: 1,
        gap: 2,
    },
    title: {
        fontSize: 18,
        fontWeight: '700',
    },
    subtitle: {
        fontSize: 13,
        fontWeight: '500',
    },
    amount: {
        fontVariant: ['tabular-nums'],
        letterSpacing: -0.3,
        fontSize: 34,
        fontWeight: '700',
    },
    metaList: {
        gap: Sizing.xs,
    },
    metaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Sizing.xs,
    },
    metaText: {
        fontSize: 13,
        fontWeight: '500',
    },
    // The split line can run to two lines; keep it beside its icon instead of off screen.
    metaTextWrap: {
        flex: 1,
    },
    sectionCard: {
        gap: Sizing.sm,
    },
    sectionTitle: {
        fontSize: 15,
        fontWeight: '700',
    },
    noteText: {
        fontSize: 14,
        lineHeight: 20,
    },
    attachmentsHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    attachmentCount: {
        fontSize: 12,
        fontWeight: '500',
    },
    emptyAttachmentText: {
        fontSize: 13,
        lineHeight: 18,
    },
    attachmentList: {
        gap: Sizing.sm,
    },
    attachmentRow: {
        borderTopWidth: StyleSheet.hairlineWidth,
        paddingVertical: Sizing.sm,
        flexDirection: 'row',
        alignItems: 'center',
        gap: Sizing.sm,
    },
    attachmentIcon: {
        width: 30,
        height: 30,
        borderRadius: 15,
        justifyContent: 'center',
        alignItems: 'center',
    },
    attachmentInfo: {
        flex: 1,
        gap: 2,
    },
    attachmentName: {
        fontSize: 13,
        fontWeight: '600',
    },
    attachmentMeta: {
        fontSize: 12,
    },
    viewButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: Sizing.xs,
        paddingVertical: 6,
    },
    viewButtonText: {
        fontSize: 14,
        fontWeight: '600',
    },
    deleteButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: Sizing.sm,
        height: 48,
        borderRadius: Border.pill,
        borderWidth: 1.5,
    },
    deleteButtonText: {
        fontSize: 16,
        fontWeight: '600',
    },
    emptyState: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: Sizing.xl,
        gap: Sizing.sm,
    },
    emptyTitle: {
        fontSize: 18,
        fontWeight: '700',
    },
    emptyText: {
        fontSize: 14,
        textAlign: 'center',
    },
    primaryAction: {
        marginTop: Sizing.sm,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: Border.pill,
    },
    primaryActionText: {
        color: '#fff',
        fontSize: 13,
        fontWeight: '700',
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
});
