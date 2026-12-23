import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronRight, Luggage } from 'lucide-react-native';
import { router } from 'expo-router';

import { Colors, Sizing, Type } from '../../constants/theme';
import { useColorScheme } from '../../hooks/use-color-scheme';
import { useTodayKey } from '../../hooks/use-today';
import { useFloatingTabBar } from '../../hooks/use-floating-tab-bar';
import { useTripStore } from '../../store/useTripStore';
import { Card } from '../../components/Card';
import { PressableScale } from '../../components/PressableScale';
import { formatCurrencyValue } from '../../utils/currency';
import { formatDateRange } from '../../utils/date';
import { sortTripsByDate } from '../../utils/tripStatus';

export default function TripsTab() {
    const colorScheme = useColorScheme() ?? 'light';
    const theme = Colors[colorScheme];
    const { clearance: tabBarClearance } = useFloatingTabBar();

    const trips = useTripStore((state) => state.trips);
    const expenses = useTripStore((state) => state.expenses);
    const currency = useTripStore((state) => state.currency);
    const today = useTodayKey();

    const formatCurrency = (amount: number) => {
        return formatCurrencyValue(amount, currency);
    };

    const sortedTrips = useMemo(() => sortTripsByDate(trips, today), [trips, today]);

    const spentByTripId = useMemo(() => {
        const totals: Record<string, number> = {};

        expenses.forEach((expense) => {
            totals[expense.tripId] = (totals[expense.tripId] || 0) + expense.amount;
        });

        return totals;
    }, [expenses]);

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
            <View style={styles.header}>
                <Text style={[styles.headerTitle, { color: theme.text }]}>Trips</Text>
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {sortedTrips.length === 0 ? (
                    <View style={styles.emptyState}>
                        <Luggage size={48} color={theme.icon} style={{ opacity: 0.5, marginBottom: Sizing.md }} />
                        <Text style={[styles.emptyStateTitle, { color: theme.text }]}>No trips yet</Text>
                        <Text style={[styles.emptyStateText, { color: theme.textMuted }]}>Trips you add show up here.</Text>
                    </View>
                ) : (
                    sortedTrips.map((trip) => {
                        const spent = spentByTripId[trip.id] || 0;
                        const remaining = trip.budget - spent;

                        return (
                            <PressableScale
                                key={trip.id}
                                onPress={() => router.push(`/trip/${trip.id}`)}
                                accessibilityRole="button"
                                accessibilityLabel={`Open ${trip.title}`}
                            >
                                <Card style={styles.tripCard}>
                                    <View style={styles.tripHeaderRow}>
                                        <Text style={[styles.tripTitle, { color: theme.text }]} numberOfLines={1}>
                                            {trip.title}
                                        </Text>
                                        <ChevronRight size={20} color={theme.icon} />
                                    </View>

                                    <Text style={[styles.tripDates, { color: theme.textMuted }]}>
                                        {formatDateRange(trip.startDate, trip.endDate)}
                                    </Text>

                                    <View style={styles.tripStatsRow}>
                                        <View>
                                            <Text style={[styles.statLabel, { color: theme.textMuted }]}>Budget</Text>
                                            <Text style={[styles.statValue, { color: theme.text }]}>{formatCurrency(trip.budget)}</Text>
                                        </View>
                                        <View>
                                            <Text style={[styles.statLabel, { color: theme.textMuted }]}>Spent</Text>
                                            <Text style={[styles.statValue, { color: theme.text }]}>{formatCurrency(spent)}</Text>
                                        </View>
                                        <View>
                                            <Text style={[styles.statLabel, { color: theme.textMuted }]}>{remaining < 0 ? 'Over budget' : 'Left'}</Text>
                                            <Text style={[styles.statValue, { color: remaining < 0 ? theme.dangerText : theme.successText }]}>
                                                {formatCurrency(Math.abs(remaining))}
                                            </Text>
                                        </View>
                                    </View>
                                </Card>
                            </PressableScale>
                        );
                    })
                )}
                <View style={{ height: tabBarClearance }} />
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        paddingHorizontal: Sizing.lg,
        paddingVertical: Sizing.md,
    },
    headerTitle: {
        ...Type.title,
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
    tripCard: {
        marginBottom: Sizing.md,
    },
    tripHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: Sizing.xs,
    },
    tripTitle: {
        flex: 1,
        fontSize: 18,
        fontWeight: '700',
        marginRight: Sizing.sm,
    },
    tripDates: {
        fontSize: 13,
        marginBottom: Sizing.md,
    },
    tripStatsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    statLabel: {
        fontSize: 12,
        marginBottom: 2,
    },
    statValue: {
        fontVariant: ['tabular-nums'],
        fontSize: 14,
        fontWeight: '700',
    },
});