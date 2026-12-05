import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PieChart } from 'lucide-react-native';

import { Colors, Sizing } from '../../constants/theme';
import { useColorScheme } from '../../hooks/use-color-scheme';
import { useTodayKey } from '../../hooks/use-today';
import { useTripStore } from '../../store/useTripStore';
import { Card } from '../../components/Card';
import { formatCurrencyValue } from '../../utils/currency';
import { differenceInDays } from '../../utils/date';

export default function StatsTab() {
    const colorScheme = useColorScheme() ?? 'light';
    const theme = Colors[colorScheme];

    const trips = useTripStore((state) => state.trips);
    const expenses = useTripStore((state) => state.expenses);
    const categories = useTripStore((state) => state.categories);
    const currency = useTripStore((state) => state.currency);
    const today = useTodayKey();

    const formatCurrency = (amount: number) => {
        return formatCurrencyValue(amount, currency);
    };

    const stats = useMemo(() => {
        const totalSpent = expenses.reduce((sum, expense) => sum + expense.amount, 0);
        const totalBudget = trips.reduce((sum, trip) => sum + trip.budget, 0);

        // Only trips that have started count, and only their elapsed days: an
        // upcoming 30-day trip used to divide the average by 30 days of nothing.
        const startedTrips = trips.filter((trip) => trip.startDate <= today);
        const startedTripIds = new Set(startedTrips.map((trip) => trip.id));
        const elapsedDays = startedTrips.reduce((sum, trip) => {
            const lastCountedDay = trip.endDate < today ? trip.endDate : today;
            return sum + differenceInDays(lastCountedDay, trip.startDate) + 1;
        }, 0);
        const startedTripSpent = expenses
            .filter((expense) => startedTripIds.has(expense.tripId))
            .reduce((sum, expense) => sum + expense.amount, 0);
        const averageExpense = elapsedDays > 0 ? startedTripSpent / elapsedDays : 0;

        const categoryTotals = categories
            .map((category) => ({
                id: category.id,
                name: category.name,
                color: category.color,
                amount: expenses
                    .filter((expense) => expense.categoryId === category.id)
                    .reduce((sum, expense) => sum + expense.amount, 0),
            }))
            .filter((entry) => entry.amount > 0);

        // Shares of positive category spending, so the bars add up to 100% even
        // when refunds pull the net total below the sum of the categories.
        const grossCategorySpend = categoryTotals.reduce((sum, entry) => sum + entry.amount, 0);
        const categoryBreakdown = categoryTotals
            .map((entry) => ({
                ...entry,
                progress: grossCategorySpend > 0 ? entry.amount / grossCategorySpend : 0,
            }))
            .sort((a, b) => b.amount - a.amount);

        return {
            totalSpent,
            totalBudget,
            averageExpense,
            categoryBreakdown,
        };
    }, [categories, expenses, trips, today]);

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
            <View style={styles.header}>
                <Text style={[styles.headerTitle, { color: theme.text }]}>Statistics</Text>
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {expenses.length === 0 ? (
                    <View style={styles.emptyState}>
                        <PieChart size={48} color={theme.icon} style={{ opacity: 0.5, marginBottom: Sizing.md }} />
                        <Text style={[styles.emptyStateTitle, { color: theme.text }]}>No data available</Text>
                        <Text style={[styles.emptyStateText, { color: theme.textMuted }]}>Log some expenses to see your spending broken down by category.</Text>
                    </View>
                ) : (
                    <>
                        <View style={styles.summaryRow}>
                            <Card style={styles.summaryCard}>
                                <Text style={[styles.summaryLabel, { color: theme.textMuted }]}>Total Spent</Text>
                                <Text style={[styles.summaryValue, { color: theme.text }]}>{formatCurrency(stats.totalSpent)}</Text>
                            </Card>
                            <Card style={styles.summaryCard}>
                                <Text style={[styles.summaryLabel, { color: theme.textMuted }]}>Total Budget</Text>
                                <Text style={[styles.summaryValue, { color: theme.text }]}>{formatCurrency(stats.totalBudget)}</Text>
                            </Card>
                        </View>

                        <Card style={styles.singleSummaryCard}>
                            <Text style={[styles.summaryLabel, { color: theme.textMuted }]}>Average Daily Spend</Text>
                            <Text style={[styles.summaryValue, { color: theme.text }]}>{formatCurrency(stats.averageExpense)}</Text>
                        </Card>

                        <Card style={styles.breakdownCard}>
                            <Text style={[styles.breakdownTitle, { color: theme.text }]}>By Category</Text>
                            {stats.categoryBreakdown.map((entry) => (
                                <View key={entry.id} style={styles.barRow}>
                                    <View style={styles.barHeader}>
                                        <Text style={[styles.barLabel, { color: theme.text }]}>{entry.name}</Text>
                                        <Text style={[styles.barValue, { color: theme.textMuted }]}>{formatCurrency(entry.amount)}</Text>
                                    </View>
                                    <View style={[styles.barTrack, { backgroundColor: theme.border }]}>
                                        <View
                                            style={[
                                                styles.barFill,
                                                {
                                                    width: `${Math.min(entry.progress * 100, 100)}%`,
                                                    backgroundColor: entry.color,
                                                },
                                            ]}
                                        />
                                    </View>
                                </View>
                            ))}
                        </Card>
                    </>
                )}
                <View style={{ height: 100 }} />
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        paddingHorizontal: Sizing.xl,
        paddingVertical: Sizing.md,
    },
    headerTitle: {
        fontSize: 24,
        fontWeight: '700',
    },
    scrollContent: {
        paddingHorizontal: Sizing.lg,
        paddingTop: Sizing.sm,
    },
    emptyState: {
        alignItems: 'center',
        justifyContent: 'center',
        padding: Sizing.xl,
        marginTop: Sizing.xl * 2,
    },
    emptyStateTitle: {
        fontSize: 18,
        fontWeight: '600',
        marginBottom: Sizing.xs,
    },
    emptyStateText: {
        fontSize: 14,
        textAlign: 'center',
    },
    summaryRow: {
        flexDirection: 'row',
        gap: Sizing.md,
        marginBottom: Sizing.md,
    },
    summaryCard: {
        flex: 1,
    },
    singleSummaryCard: {
        marginBottom: Sizing.md,
    },
    summaryLabel: {
        fontSize: 12,
        marginBottom: 6,
    },
    summaryValue: {
        fontSize: 18,
        fontWeight: '700',
    },
    breakdownCard: {
        gap: Sizing.md,
    },
    breakdownTitle: {
        fontSize: 18,
        fontWeight: '700',
    },
    barRow: {
        gap: 6,
    },
    barHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    barLabel: {
        fontSize: 14,
        fontWeight: '600',
    },
    barValue: {
        fontSize: 13,
        fontWeight: '600',
    },
    barTrack: {
        height: 8,
        borderRadius: 4,
        overflow: 'hidden',
    },
    barFill: {
        height: '100%',
        borderRadius: 4,
    },
});