import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronRight, Luggage, Plus } from 'lucide-react-native';
import { router } from 'expo-router';

import { Colors, Sizing, Border, Shadows, Type } from '../../constants/theme';
import { useColorScheme } from '../../hooks/use-color-scheme';
import { useTodayKey } from '../../hooks/use-today';
import { useFloatingTabBar } from '../../hooks/use-floating-tab-bar';
import { useTripStore } from '../../store/useTripStore';
import { Card } from '../../components/Card';
import { PressableScale } from '../../components/PressableScale';
import { formatCurrencyValue } from '../../utils/currency';
import { formatDateRange } from '../../utils/date';
import { getTripStatus, sortTripsByDate, type TripStatus } from '../../utils/tripStatus';

const TAB_OPTIONS: TripStatus[] = ['Active', 'Upcoming', 'Past'];

// Every trip, filtered by status. Home shows the trip you're on; new trips start here.
export default function TripsTab() {
    const colorScheme = useColorScheme() ?? 'light';
    const theme = Colors[colorScheme];
    const { clearance: tabBarClearance } = useFloatingTabBar();
    const [chosenTab, setChosenTab] = useState<TripStatus | null>(null);

    const trips = useTripStore((state) => state.trips);
    const expenses = useTripStore((state) => state.expenses);
    const currency = useTripStore((state) => state.currency);
    const today = useTodayKey();

    const formatCurrency = (amount: number) => {
        return formatCurrencyValue(amount, currency);
    };

    // sortTripsByDate already orders current and upcoming by start, past newest first.
    const tripsByTab = useMemo(() => {
        const buckets: Record<TripStatus, typeof trips> = { Active: [], Upcoming: [], Past: [] };
        sortTripsByDate(trips, today).forEach((trip) => buckets[getTripStatus(trip, today)].push(trip));
        return buckets;
    }, [trips, today]);

    const spentByTripId = useMemo(() => {
        const totals: Record<string, number> = {};

        expenses.forEach((expense) => {
            totals[expense.tripId] = (totals[expense.tripId] || 0) + expense.amount;
        });

        return totals;
    }, [expenses]);

    // Until a tab is picked, open on the first one that has trips.
    const activeTab = chosenTab ?? TAB_OPTIONS.find((tab) => tripsByTab[tab].length > 0) ?? 'Active';
    const visibleTrips = tripsByTab[activeTab];
    const otherTabsWithTrips = TAB_OPTIONS.filter((tab) => tab !== activeTab && tripsByTab[tab].length > 0);
    const otherTripCount = otherTabsWithTrips.reduce((sum, tab) => sum + tripsByTab[tab].length, 0);
    const otherTripsSummary = otherTabsWithTrips
        .map((tab) => `${tripsByTab[tab].length} ${tab.toLowerCase()}`)
        .join(' and ');

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
            <View style={styles.header}>
                <Text style={[styles.headerTitle, { color: theme.text }]}>Trips</Text>
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {trips.length === 0 ? (
                    <View style={styles.emptyState}>
                        <Luggage size={48} color={theme.icon} style={{ opacity: 0.5, marginBottom: Sizing.md }} />
                        <Text style={[styles.emptyStateTitle, { color: theme.text }]}>No trips yet</Text>
                        <Text style={[styles.emptyStateText, { color: theme.textMuted }]}>Tap + to add one.</Text>
                    </View>
                ) : (
                    <>
                        <View style={[styles.segmentContainer, { backgroundColor: theme.border }]}>
                            {TAB_OPTIONS.map((tab) => {
                                const isActive = activeTab === tab;
                                return (
                                    <TouchableOpacity
                                        key={tab}
                                        style={[styles.segmentButton, isActive && { backgroundColor: theme.primary, ...Shadows.sm }]}
                                        onPress={() => setChosenTab(tab)}
                                        accessibilityRole="tab"
                                        accessibilityState={{ selected: isActive }}
                                        accessibilityLabel={`${tab} trips, ${tripsByTab[tab].length}`}
                                    >
                                        <Text style={[styles.segmentText, { color: isActive ? '#fff' : theme.textMuted }, isActive && styles.segmentTextActive]}>
                                            {tab}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {visibleTrips.length === 0 ? (
                            <View style={styles.emptyState}>
                                <Text style={[styles.emptyStateTitle, { color: theme.text }]}>No {activeTab.toLowerCase()} trips</Text>
                                <Text style={[styles.emptyStateText, { color: theme.textMuted }]}>
                                    {otherTripCount > 0
                                        ? `You have ${otherTripsSummary} trip${otherTripCount === 1 ? '' : 's'}.`
                                        : 'Tap + to plan a new trip.'}
                                </Text>
                            </View>
                        ) : (
                            visibleTrips.map((trip) => {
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
                    </>
                )}
                {/* Clears the tab bar and the + button. */}
                <View style={{ height: tabBarClearance + 80 }} />
            </ScrollView>

            <PressableScale
                rippleColor="rgba(255,255,255,0.25)"
                style={[styles.fab, { backgroundColor: theme.primary, bottom: tabBarClearance, ...Shadows.lg }]}
                onPress={() => router.push('/create-trip')}
                accessibilityRole="button"
                accessibilityLabel="Create trip"
            >
                <Plus size={32} color="#fff" />
            </PressableScale>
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
    segmentContainer: {
        flexDirection: 'row',
        borderRadius: Border.pill,
        padding: 4,
        marginBottom: Sizing.lg,
    },
    segmentButton: {
        flex: 1,
        paddingVertical: 10,
        alignItems: 'center',
        borderRadius: Border.pill,
    },
    segmentText: {
        ...Type.secondary,
        fontWeight: '500',
    },
    segmentTextActive: {
        fontWeight: '600',
    },
    emptyState: {
        alignItems: 'center',
        justifyContent: 'center',
        padding: Sizing.xl,
        marginTop: Sizing.xl,
    },
    emptyStateTitle: {
        ...Type.headline,
        marginBottom: Sizing.xs,
    },
    emptyStateText: {
        ...Type.secondary,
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
        ...Type.headline,
        flex: 1,
        marginRight: Sizing.sm,
    },
    tripDates: {
        ...Type.secondary,
        marginBottom: Sizing.md,
    },
    tripStatsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    statLabel: {
        ...Type.caption,
        marginBottom: 2,
    },
    statValue: {
        ...Type.secondary,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
    },
    fab: {
        position: 'absolute',
        right: Sizing.lg,
        width: 64,
        height: 64,
        borderRadius: 32,
        justifyContent: 'center',
        alignItems: 'center',
    },
});
