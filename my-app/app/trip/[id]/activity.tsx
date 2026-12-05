import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, SectionList, TextInput, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Search, SearchX, Plus, Pencil, Trash2, Eye } from 'lucide-react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { Colors, Sizing, Border } from '../../../constants/theme';
import { useColorScheme } from '../../../hooks/use-color-scheme';
import { useTripStore } from '../../../store/useTripStore';
import type { Expense } from '../../../store/types';
import { Card } from '../../../components/Card';
import { formatCurrencyValue } from '../../../utils/currency';
import { getCategoryIconByName } from '../../../utils/categoryIcons';
import { formatDisplayDate } from '../../../utils/date';

const ACTION_HIT_SLOP = { top: 8, right: 4, bottom: 8, left: 4 };

export default function ActivityScreen() {
    const { id, filter } = useLocalSearchParams();
    const tripId = String(id);
    const colorScheme = useColorScheme() ?? 'light';
    const theme = Colors[colorScheme];
    const [activeFilter, setActiveFilter] = useState(typeof filter === 'string' ? filter : 'all');
    const [search, setSearch] = useState('');

    const tripExists = useTripStore((state) => state.trips.some((trip) => trip.id === tripId));
    const categories = useTripStore((state) => state.categories);
    const expenses = useTripStore((state) => state.expenses);
    const deleteExpense = useTripStore((state) => state.deleteExpense);
    const currency = useTripStore((state) => state.currency);

    const formatCurrency = (amount: number) => {
        return formatCurrencyValue(amount, currency);
    };

    const tripExpenses = useMemo(() => {
        return expenses
            .filter((expense) => expense.tripId === tripId)
            .sort((a, b) => b.date.localeCompare(a.date));
    }, [expenses, tripId]);

    const categoryMap = useMemo(() => {
        return new Map(categories.map((category) => [category.id, category]));
    }, [categories]);

    const filterOptions = useMemo(() => {
        const categoryIdsInTrip = new Set(tripExpenses.map((expense) => expense.categoryId));
        const tripCategories = categories.filter((category) => categoryIdsInTrip.has(category.id));

        return [
            { id: 'all', label: 'All' },
            ...tripCategories.map((category) => ({ id: category.id, label: category.name })),
        ];
    }, [categories, tripExpenses]);

    // A filter whose category has no expenses left (last one deleted, or a stale
    // `filter` param) would show nothing with no pill highlighted; fall back to All.
    const effectiveFilter = filterOptions.some((option) => option.id === activeFilter) ? activeFilter : 'all';

    const filteredExpenses = useMemo(() => {
        const searchQuery = search.trim().toLowerCase();

        return tripExpenses.filter((expense) => {
            const category = categoryMap.get(expense.categoryId);
            const isCategoryMatch = effectiveFilter === 'all' || expense.categoryId === effectiveFilter;
            const searchable = `${expense.title} ${expense.note || ''} ${category?.name || ''}`.toLowerCase();
            const isSearchMatch = !searchQuery || searchable.includes(searchQuery);
            return isCategoryMatch && isSearchMatch;
        });
    }, [effectiveFilter, categoryMap, tripExpenses, search]);

    const sections = useMemo(() => {
        const grouped = new Map<string, Expense[]>();

        filteredExpenses.forEach((expense) => {
            if (!grouped.has(expense.date)) {
                grouped.set(expense.date, []);
            }

            grouped.get(expense.date)?.push(expense);
        });

        return Array.from(grouped.entries()).map(([dateKey, items]) => ({
            key: dateKey,
            title: formatDisplayDate(dateKey, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' }),
            data: items,
        }));
    }, [filteredExpenses]);

    const handleDeleteExpense = (expenseId: string, title: string) => {
        Alert.alert(
            'Delete expense?',
            `Remove "${title}" from this trip activity?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: () => deleteExpense(expenseId),
                },
            ]
        );
    };

    const renderExpense = ({ item }: { item: Expense }) => {
        const category = categoryMap.get(item.categoryId);
        const color = category?.color || theme.category.blue;
        const Icon = getCategoryIconByName(category?.icon);
        const isRefund = item.amount < 0;
        const formattedAmount = formatCurrency(Math.abs(item.amount));

        return (
            <Card padding="md" style={styles.activityCard}>
                <View style={[styles.iconBox, { backgroundColor: `${color}20` }]}>
                    <View style={styles.activityIconFrame}>
                        <Icon color={color} size={24} strokeWidth={2.1} />
                    </View>
                </View>
                <View style={styles.activityInfo}>
                    <Text style={[styles.activityTitle, { color: theme.text }]}>{item.title}</Text>
                    <Text style={[styles.activitySubtitle, { color: theme.icon }]}>
                        {category?.name || 'Other'}
                    </Text>
                </View>
                <View style={styles.activityRight}>
                    <Text style={[styles.activityAmount, { color: isRefund ? theme.success : theme.text }]}>
                        {isRefund ? `+${formattedAmount}` : `-${formattedAmount}`}
                    </Text>
                    <View style={styles.actionRow}>
                        <TouchableOpacity
                            style={[styles.actionBtn, { backgroundColor: theme.primaryLight }]}
                            onPress={() =>
                                router.push({
                                    pathname: '/trip/[id]/expense/[expenseId]',
                                    params: { id: tripId, expenseId: item.id },
                                })
                            }
                            hitSlop={ACTION_HIT_SLOP}
                            accessibilityRole="button"
                            accessibilityLabel={`View ${item.title}`}
                        >
                            <Eye size={14} color={theme.primary} />
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.actionBtn, { backgroundColor: theme.primaryLight }]}
                            onPress={() => router.push({ pathname: '/add-expense', params: { tripId, expenseId: item.id } })}
                            hitSlop={ACTION_HIT_SLOP}
                            accessibilityRole="button"
                            accessibilityLabel={`Edit ${item.title}`}
                        >
                            <Pencil size={14} color={theme.primary} />
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.actionBtn, { backgroundColor: `${theme.danger}15` }]}
                            onPress={() => handleDeleteExpense(item.id, item.title)}
                            hitSlop={ACTION_HIT_SLOP}
                            accessibilityRole="button"
                            accessibilityLabel={`Delete ${item.title}`}
                        >
                            <Trash2 size={14} color={theme.danger} />
                        </TouchableOpacity>
                    </View>
                </View>
            </Card>
        );
    };

    const header = (
        <View style={styles.header}>
            <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Go back">
                <ArrowLeft color={theme.text} size={24} />
            </TouchableOpacity>
            <Text style={[styles.headerTitle, { color: theme.text }]}>All Activity</Text>
            {tripExists ? (
                <TouchableOpacity
                    style={styles.backBtn}
                    onPress={() => router.push({ pathname: '/add-expense', params: { tripId } })}
                    accessibilityRole="button"
                    accessibilityLabel="Add expense"
                >
                    <Plus color={theme.primary} size={24} />
                </TouchableOpacity>
            ) : (
                <View style={{ width: 40 }} />
            )}
        </View>
    );

    if (!tripExists) {
        return (
            <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
                <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
                {header}
                <View style={styles.listContent}>
                    <Card style={{ alignItems: 'center', padding: Sizing.xl }}>
                        <Text style={[styles.emptyTitle, { color: theme.text }]}>Trip not found</Text>
                        <Text style={[styles.emptyText, { color: theme.textMuted }]}>It may have been deleted.</Text>
                    </Card>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
            <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />

            {header}

            <View style={styles.searchContainer}>
                <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                    <Search color={theme.icon} size={20} />
                    <TextInput
                        placeholder="Search transactions..."
                        placeholderTextColor={theme.icon}
                        style={[styles.searchInput, { color: theme.text }]}
                        value={search}
                        onChangeText={setSearch}
                        accessibilityLabel="Search transactions"
                    />
                </View>
            </View>

            <SectionList
                sections={sections}
                keyExtractor={(item) => item.id}
                renderItem={renderExpense}
                renderSectionHeader={({ section }) => (
                    <Text style={[styles.dateHeader, { color: theme.textMuted, backgroundColor: theme.background }]}>
                        {section.title.toUpperCase()}
                    </Text>
                )}
                renderSectionFooter={() => <View style={styles.groupSpacer} />}
                stickySectionHeadersEnabled={false}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.listContent}
                ListHeaderComponent={
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.filterScroll}
                        style={styles.filterScrollContainer}
                    >
                        {filterOptions.map((option) => {
                            const isActive = effectiveFilter === option.id;
                            return (
                                <TouchableOpacity
                                    key={option.id}
                                    style={[
                                        styles.filterPill,
                                        {
                                            backgroundColor: isActive ? theme.primary : theme.surface,
                                            borderColor: isActive ? theme.primary : theme.border,
                                        },
                                    ]}
                                    onPress={() => setActiveFilter(option.id)}
                                    accessibilityRole="radio"
                                    accessibilityState={{ selected: isActive }}
                                >
                                    <Text style={[styles.filterText, { color: isActive ? '#fff' : theme.text }]} numberOfLines={1}>
                                        {option.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>
                }
                ListEmptyComponent={
                    <Card style={{ alignItems: 'center', padding: Sizing.xl }}>
                        <SearchX color={theme.icon} size={48} style={{ marginBottom: Sizing.md }} />
                        <Text style={[styles.emptyTitle, { color: theme.text, textAlign: 'center' }]}>No matching activity</Text>
                        <Text style={[styles.emptyText, { color: theme.textMuted, textAlign: 'center' }]}>Try another filter or search term.</Text>
                    </Card>
                }
                ListFooterComponent={<View style={{ height: 100 }} />}
            />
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
    searchContainer: {
        paddingHorizontal: Sizing.lg,
        paddingVertical: Sizing.md,
    },
    searchBox: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: Sizing.md,
        height: 48,
        borderRadius: Border.md,
        borderWidth: 1,
        gap: Sizing.sm,
    },
    searchInput: {
        flex: 1,
        fontSize: 16,
    },
    filterScroll: {
        paddingHorizontal: Sizing.lg,
        paddingBottom: Sizing.md,
        gap: Sizing.sm,
    },
    // The list content is padded; let the pills scroll edge to edge.
    filterScrollContainer: {
        marginHorizontal: -Sizing.lg,
    },
    filterPill: {
        maxWidth: 140,
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: Border.pill,
        borderWidth: 1,
    },
    filterText: {
        fontSize: 14,
        fontWeight: '500',
    },
    listContent: {
        paddingHorizontal: Sizing.lg,
    },
    groupSpacer: {
        height: Sizing.lg,
    },
    dateHeader: {
        fontSize: 12,
        fontWeight: '600',
        letterSpacing: 1,
        marginBottom: Sizing.sm,
        marginLeft: Sizing.xs,
    },
    activityCard: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: Sizing.sm,
    },
    iconBox: {
        width: 48,
        height: 48,
        borderRadius: 24,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: Sizing.md,
    },
    activityIconFrame: {
        width: 28,
        height: 28,
        justifyContent: 'center',
        alignItems: 'center',
    },
    activityInfo: {
        flex: 1,
        gap: 4,
    },
    activityTitle: {
        fontSize: 16,
        fontWeight: '600',
    },
    activitySubtitle: {
        fontSize: 13,
    },
    activityAmount: {
        fontSize: 16,
        fontWeight: '700',
        textAlign: 'right',
    },
    activityRight: {
        alignItems: 'flex-end',
        gap: 8,
    },
    actionRow: {
        flexDirection: 'row',
        gap: 8,
    },
    actionBtn: {
        width: 28,
        height: 28,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptyTitle: {
        fontSize: 16,
        fontWeight: '700',
        textAlign: 'center',
        marginBottom: Sizing.xs,
    },
    emptyText: {
        fontSize: 13,
        textAlign: 'center',
    },
});