import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Search, SearchX, Plus, Pencil, Trash2, Eye } from 'lucide-react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { Colors, Sizing, Border } from '../../../constants/theme';
import { useColorScheme } from '../../../hooks/use-color-scheme';
import { useTripStore } from '../../../store/useTripStore';
import { Card } from '../../../components/Card';
import { formatCurrencyValue } from '../../../utils/currency';
import { getCategoryIconByName } from '../../../utils/categoryIcons';

export default function ActivityScreen() {
    const { id, filter } = useLocalSearchParams();
    const tripId = String(id);
    const colorScheme = useColorScheme() ?? 'light';
    const theme = Colors[colorScheme];
    const [activeFilter, setActiveFilter] = useState(typeof filter === 'string' ? filter : 'all');
    const [search, setSearch] = useState('');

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
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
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

    const filteredExpenses = useMemo(() => {
        const searchQuery = search.trim().toLowerCase();

        return tripExpenses.filter((expense) => {
            const category = categoryMap.get(expense.categoryId);
            const isCategoryMatch = activeFilter === 'all' || expense.categoryId === activeFilter;
            const searchable = `${expense.title} ${expense.note || ''} ${category?.name || ''}`.toLowerCase();
            const isSearchMatch = !searchQuery || searchable.includes(searchQuery);
            return isCategoryMatch && isSearchMatch;
        });
    }, [activeFilter, categoryMap, tripExpenses, search]);

    const groupedExpenses = useMemo(() => {
        const grouped = new Map<string, typeof filteredExpenses>();

        filteredExpenses.forEach((expense) => {
            const date = new Date(expense.date);
            const key = date.toDateString();

            if (!grouped.has(key)) {
                grouped.set(key, []);
            }

            grouped.get(key)?.push(expense);
        });

        return Array.from(grouped.entries()).map(([dateLabel, items]) => ({
            dateLabel,
            items,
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

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
            <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />

            <View style={styles.header}>
                <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
                    <ArrowLeft color={theme.text} size={24} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: theme.text }]}>All Activity</Text>
                <TouchableOpacity style={styles.backBtn} onPress={() => router.push({ pathname: '/add-expense', params: { tripId } })}>
                    <Plus color={theme.primary} size={24} />
                </TouchableOpacity>
            </View>

            <View style={styles.searchContainer}>
                <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                    <Search color={theme.icon} size={20} />
                    <TextInput
                        placeholder="Search transactions..."
                        placeholderTextColor={theme.icon}
                        style={[styles.searchInput, { color: theme.text }]}
                        value={search}
                        onChangeText={setSearch}
                    />
                </View>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
                <View>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
                        {filterOptions.map((filter) => {
                            const isActive = activeFilter === filter.id;
                            return (
                                <TouchableOpacity
                                    key={filter.id}
                                    style={[
                                        styles.filterPill,
                                        {
                                            backgroundColor: isActive ? theme.primary : theme.surface,
                                            borderColor: isActive ? theme.primary : theme.border,
                                        },
                                    ]}
                                    onPress={() => setActiveFilter(filter.id)}
                                >
                                    <Text style={[styles.filterText, { color: isActive ? '#fff' : theme.text }]} numberOfLines={1}>
                                        {filter.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>
                </View>

                <View style={styles.listContent}>
                    {groupedExpenses.length === 0 ? (
                        <Card style={{ alignItems: 'center', padding: Sizing.xl }}>
                            <SearchX color={theme.icon} size={48} style={{ marginBottom: Sizing.md }} />
                            <Text style={[styles.emptyTitle, { color: theme.text, textAlign: 'center' }]}>No matching activity</Text>
                            <Text style={[styles.emptyText, { color: theme.textMuted, textAlign: 'center' }]}>Try another filter or search term.</Text>
                        </Card>
                    ) : (
                        groupedExpenses.map((group) => (
                            <View key={group.dateLabel} style={styles.group}>
                                <Text style={[styles.dateHeader, { color: theme.textMuted }]}>{group.dateLabel.toUpperCase()}</Text>

                                {group.items.map((item) => {
                                    const category = categoryMap.get(item.categoryId);
                                    const color = category?.color || theme.category.blue;
                                    const Icon = getCategoryIconByName(category?.icon);
                                    const isRefund = item.amount < 0;
                                    const formattedAmount = formatCurrency(Math.abs(item.amount));

                                    return (
                                        <Card key={item.id} padding="md" style={styles.activityCard}>
                                            <View style={[styles.iconBox, { backgroundColor: `${color}20` }]}>
                                                <View style={styles.activityIconFrame}>
                                                    <Icon color={color} size={24} strokeWidth={2.1} />
                                                </View>
                                            </View>
                                            <View style={styles.activityInfo}>
                                                <Text style={[styles.activityTitle, { color: theme.text }]}>{item.title}</Text>
                                                <Text style={[styles.activitySubtitle, { color: theme.icon }]}>
                                                    {new Date(item.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {category?.name || 'Other'}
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
                                                    >
                                                        <Eye size={14} color={theme.primary} />
                                                    </TouchableOpacity>
                                                    <TouchableOpacity
                                                        style={[styles.actionBtn, { backgroundColor: theme.primaryLight }]}
                                                        onPress={() => router.push({ pathname: '/add-expense', params: { tripId, expenseId: item.id } })}
                                                    >
                                                        <Pencil size={14} color={theme.primary} />
                                                    </TouchableOpacity>
                                                    <TouchableOpacity
                                                        style={[styles.actionBtn, { backgroundColor: `${theme.danger}15` }]}
                                                        onPress={() => handleDeleteExpense(item.id, item.title)}
                                                    >
                                                        <Trash2 size={14} color={theme.danger} />
                                                    </TouchableOpacity>
                                                </View>
                                            </View>
                                        </Card>
                                    );
                                })}
                            </View>
                        ))
                    )}
                    <View style={{ height: 100 }} />
                </View>
            </ScrollView>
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
    group: {
        marginBottom: Sizing.xl,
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