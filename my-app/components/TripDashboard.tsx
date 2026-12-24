import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Image } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, ChevronRight, MoreHorizontal, Plus, Pencil, Users } from 'lucide-react-native';
import { router } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';

import { Colors, Sizing, Border, Shadows, Type } from '../constants/theme';
import { useColorScheme } from '../hooks/use-color-scheme';
import { useTodayKey } from '../hooks/use-today';
import { useFloatingTabBar } from '../hooks/use-floating-tab-bar';
import { useTripStore } from '../store/useTripStore';
import { buildTripSettlementSummary } from '../store/slices/expenseSlice';
import { Card } from './Card';
import { PressableScale } from './PressableScale';
import { formatCurrencyValue } from '../utils/currency';
import { getCategoryIconByName } from '../utils/categoryIcons';
import { differenceInDays, formatDisplayDate } from '../utils/date';
import { resolveStoredFileUri } from '../utils/files';
import { hapticWarning } from '../utils/haptics';
import { getElapsedTripDays } from '../utils/tripStatus';

type TripDashboardProps = {
  tripId: string;
  // Given on the Home tab: replaces the back button and title, and the + sits above the tab bar.
  headerLeft?: React.ReactNode;
  headerRight?: React.ReactNode;
};

// One trip's screen: total, categories, recent expenses and the group row.
// Used by the Home tab and by the trip/[id] route.
export function TripDashboard({ tripId, headerLeft, headerRight }: TripDashboardProps) {
  const isTab = headerLeft !== undefined;
  const isFocused = useIsFocused();
  const { clearance: tabBarClearance } = useFloatingTabBar();
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];

  const trips = useTripStore(state => state.trips);
  const expenses = useTripStore(state => state.expenses);
  const settlements = useTripStore(state => state.settlements);
  const categories = useTripStore(state => state.categories);
  const deleteTrip = useTripStore(state => state.deleteTrip);
  const currency = useTripStore(state => state.currency);
  const today = useTodayKey();
  const insets = useSafeAreaInsets();

  const trip = trips.find(t => t.id === tripId);
  const tripExpenses = useMemo(() => {
    return expenses
      .filter((expense) => expense.tripId === tripId)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [expenses, tripId]);

  const totalSpent = useMemo(() => {
    return tripExpenses.reduce((sum, expense) => sum + expense.amount, 0);
  }, [tripExpenses]);

  const recentExpenses = useMemo(() => {
    return tripExpenses.slice(0, 5);
  }, [tripExpenses]);
  const settlementSummary = useMemo(() => {
    return buildTripSettlementSummary(trip, expenses, settlements);
  }, [trip, expenses, settlements]);

  if (!trip) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background, justifyContent: 'center', alignItems: 'center' }]}>
        <Text style={{ color: theme.text }}>Trip not found</Text>
        <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 20 }}>
          <Text style={{ color: theme.primaryText }}>Go back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const formatCurrency = (amount: number) => {
    return formatCurrencyValue(amount, currency);
  };

  const handleDeleteTrip = () => {
    Alert.alert(
      `Delete "${trip.title}"?`,
      tripExpenses.length > 0
        ? `This also deletes its ${tripExpenses.length} expense${tripExpenses.length === 1 ? '' : 's'}. You can't undo this.`
        : "You can't undo this.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete trip',
          style: 'destructive',
          onPress: () => {
            hapticWarning();
            deleteTrip(trip.id);
            // On Home the next trip takes its place. Elsewhere, pop back to where the trip was
            // opened: replace('/(tabs)') pushed a second tab navigator, so Android back landed on a stale copy.
            if (isTab) {
              return;
            }
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/(tabs)');
            }
          },
        },
      ]
    );
  };

  // Rare actions live behind ⋯ so Delete isn't one tap from Edit. Delete still asks to confirm.
  const handleMoreActions = () => {
    Alert.alert(trip.title, undefined, [
      { text: 'Delete trip', style: 'destructive', onPress: handleDeleteTrip },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const { suggestions } = settlementSummary;
  const groupSummary = suggestions.length === 0
    ? 'Everyone is settled up'
    : suggestions.length === 1
      ? `${suggestions[0].fromMemberName} owes ${suggestions[0].toMemberName} ${formatCurrency(suggestions[0].amount)}`
      : `${suggestions.length} payments to settle up`;

  const elapsedDays = getElapsedTripDays(trip, today);
  const daysUntilStart = differenceInDays(trip.startDate, today);
  // Spending dated before the trip (flights, hotels booked ahead) isn't daily spend.
  const tripDaySpend = tripExpenses
    .filter((expense) => expense.date >= trip.startDate)
    .reduce((sum, expense) => sum + expense.amount, 0);
  const dailyAverage = elapsedDays > 0 ? tripDaySpend / elapsedDays : 0;
  const budgetLeft = trip.budget - totalSpent;

  // Simple analytics logic mapping categories to total amounts
  const analyticsData = categories.map(cat => {
    const amount = tripExpenses.filter(e => e.categoryId === cat.id).reduce((sum, e) => sum + e.amount, 0);
    return {
      categoryId: cat.id,
      title: cat.name,
      amount,
      progress: trip.budget > 0 ? Math.max(0, Math.min(amount / trip.budget, 1)) : 0,
      color: cat.color,
    };
  }).filter(stat => stat.amount !== 0); // includes categories that net out to a refund

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.primary }]} edges={['top']}>
      {/* Mounted only while visible, so the white status bar text doesn't carry over to other tabs. */}
      {isFocused && <StatusBar style="light" />}
      {/* The trip's own photo sits behind the header and total; blue shows when there is none. */}
      {trip.image ? (
        <>
          <Image source={{ uri: resolveStoredFileUri(trip.image) }} style={styles.cover} resizeMode="cover" />
          <View style={[styles.cover, styles.coverScrim]} />
        </>
      ) : null}
      {/* Top Header */}
      <View style={styles.header}>
        {headerLeft ?? (
          <>
            <TouchableOpacity style={[styles.iconBtn, { backgroundColor: theme.surface }]} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Go back">
              <ArrowLeft color={theme.text} size={24} />
            </TouchableOpacity>
            <Text style={styles.headerTitle} numberOfLines={1}>{trip.title}</Text>
          </>
        )}
        <View style={styles.headerActions}>
          {headerRight}
          <TouchableOpacity
            style={[styles.iconBtn, { backgroundColor: theme.surface }]}
            onPress={() => router.push({ pathname: '/create-trip', params: { tripId: trip.id } })}
            accessibilityRole="button"
            accessibilityLabel="Edit trip"
          >
            <Pencil color={theme.text} size={20} />
          </TouchableOpacity>
          <TouchableOpacity style={[styles.iconBtn, { backgroundColor: theme.surface }]} onPress={handleMoreActions} accessibilityRole="button" accessibilityLabel="More trip actions">
            <MoreHorizontal color={theme.text} size={20} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollViewContent}>
        {/* Main Hero Summary */}
        <View style={styles.heroSection}>
          <Text style={styles.heroLabel}>Total spent</Text>
          <Text style={styles.heroAmount}>{formatCurrency(totalSpent)}</Text>
          <View style={styles.badgeRow}>
            {daysUntilStart > 0 && (
              <View style={[styles.badge, { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
                <Text style={styles.badgeText}>
                  Starts {formatDisplayDate(trip.startDate, { month: 'short', day: 'numeric' })} · in {daysUntilStart} day{daysUntilStart === 1 ? '' : 's'}
                </Text>
              </View>
            )}
            {elapsedDays > 0 && (
              <View style={[styles.badge, { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
                <Text style={styles.badgeText}>{formatCurrency(dailyAverage)} a day</Text>
              </View>
            )}
            {trip.budget > 0 && (
              <View style={[styles.badge, { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
                <Text style={styles.badgeText}>
                  {budgetLeft >= 0
                    ? `${formatCurrency(budgetLeft)} left of ${formatCurrency(trip.budget)}`
                    : `${formatCurrency(-budgetLeft)} over budget`}
                </Text>
              </View>
            )}
          </View>
        </View>

        <View style={[styles.scrollContent, { backgroundColor: theme.background }, isTab && { paddingBottom: tabBarClearance + 80 }]}>
          <Card style={styles.analyticsCard}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>By category</Text>
            </View>

            <View style={styles.chartContainer}>
              {analyticsData.length === 0 ? (
                <View style={styles.analyticsEmptyState}>
                  <Text style={[styles.analyticsEmptyTitle, { color: theme.text }]}>No expenses yet</Text>
                  <Text style={[styles.analyticsEmptyText, { color: theme.textMuted }]}>
                    Spending by category shows up after your first expense.
                  </Text>
                </View>
              ) : (
                analyticsData.map((stat, i) => (
                  <TouchableOpacity
                    key={i}
                    style={styles.barRow}
                    activeOpacity={0.7}
                    onPress={() => router.push(`/trip/${tripId}/activity?filter=${stat.categoryId}`)}
                  >
                    <View style={styles.barLabelRow}>
                      <Text style={[styles.barLabel, { color: theme.textMuted }]}>{stat.title}</Text>
                      <Text style={[styles.barAmount, { color: theme.text }]}>{formatCurrency(stat.amount)}</Text>
                    </View>
                    <View style={[styles.barTrack, { backgroundColor: theme.border }]}>
                      <View
                        style={[
                          styles.barFill,
                          { width: `${stat.progress * 100}%`, backgroundColor: stat.color }
                        ]}
                      />
                    </View>
                  </TouchableOpacity>
                ))
              )}
            </View>
          </Card>

          <View style={styles.recentHeader}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Recent activity</Text>
            <TouchableOpacity onPress={() => router.push(`/trip/${tripId}/activity`)}>
              <Text style={[styles.seeAllText, { color: theme.primaryText }]}>View all</Text>
            </TouchableOpacity>
          </View>

          {recentExpenses.length === 0 ? (
            <Card padding="lg" style={styles.emptyActivityCard}>
              <Text style={[styles.emptyActivityTitle, { color: theme.text }]}>Nothing spent on {trip.title} yet</Text>
              <Text style={[styles.emptyActivityText, { color: theme.textMuted }]}>Tap + to add an expense.</Text>
            </Card>
          ) : (
            <Card padding="none" style={styles.activityList}>
            {recentExpenses.map((item, index) => {
              const category = categories.find(c => c.id === item.categoryId);
              const IconComponent = getCategoryIconByName(category?.icon || 'Coffee');
              const color = category?.color || theme.category.blue;
              const isRefund = item.amount < 0;
              const formattedAmount = formatCurrency(Math.abs(item.amount));

              return (
                <TouchableOpacity
                  key={item.id}
                  activeOpacity={0.7}
                  style={[styles.activityRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.divider }]}
                  onPress={() =>
                    router.push({
                      pathname: '/trip/[id]/expense/[expenseId]',
                      params: { id: tripId, expenseId: item.id },
                    })
                  }
                >
                    <View style={[styles.iconBox, { backgroundColor: color + '20' }]}>
                      <View style={styles.activityIconFrame}>
                        <IconComponent color={color} size={24} />
                      </View>
                    </View>
                    <View style={styles.activityInfo}>
                      <Text style={[styles.activityTitle, { color: theme.text }]}>{item.title}</Text>
                      <Text style={[styles.activityDate, { color: theme.textMuted }]}>{formatDisplayDate(item.date)}</Text>
                    </View>
                    <Text style={[styles.activityAmount, { color: isRefund ? theme.successText : theme.text }]}>
                      {isRefund ? `+${formattedAmount}` : `-${formattedAmount}`}
                    </Text>
                </TouchableOpacity>
              )
            })}
            </Card>
          )}

          {/* Balances, settling up and members live on their own screen; the trip shows one line. */}
          {(trip.members || []).length === 0 ? (
            <TouchableOpacity
              style={styles.addMembersLink}
              onPress={() => router.push(`/trip/${tripId}/balances`)}
              accessibilityRole="button"
            >
              <Users size={20} color={theme.primaryText} />
              <Text style={[styles.addMembersLinkText, { color: theme.primaryText }]}>Splitting costs? Add members</Text>
            </TouchableOpacity>
          ) : (
            <Card padding="none" style={styles.groupCard}>
              <TouchableOpacity
                style={styles.groupRow}
                activeOpacity={0.7}
                onPress={() => router.push(`/trip/${tripId}/balances`)}
                accessibilityRole="button"
                accessibilityLabel={`Group balances, ${groupSummary}`}
              >
                <Users size={20} color={theme.primaryText} />
                <View style={styles.groupRowText}>
                  <Text style={[styles.groupRowTitle, { color: theme.text }]}>Group balances</Text>
                  <Text style={[styles.groupRowSummary, { color: theme.textMuted }]} numberOfLines={1}>{groupSummary}</Text>
                </View>
                <ChevronRight size={20} color={theme.icon} />
              </TouchableOpacity>
            </Card>
          )}

        </View>
      </ScrollView>

      {/* Floating Add Expense Button */}
      <PressableScale
        rippleColor="rgba(255,255,255,0.25)"
        style={[styles.fab, { backgroundColor: theme.primary, bottom: isTab ? tabBarClearance : Math.max(Sizing.xl, insets.bottom + Sizing.md), ...Shadows.lg }]}
        onPress={() => router.push({ pathname: '/add-expense', params: { tripId } })}
        accessibilityRole="button"
        accessibilityLabel="Add expense"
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Sizing.lg,
    paddingVertical: Sizing.md,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    // Solid (colour set inline from the theme) so it stays visible on any cover photo.
    ...Shadows.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    ...Type.headline,
    color: '#fff',
    // Shrinks (with an ellipsis) so a long title can't push the action buttons off screen.
    flex: 1,
    marginHorizontal: Sizing.sm,
  },
  headerActions: {
    flexDirection: 'row',
    gap: Sizing.sm,
  },
  heroSection: {
    alignItems: 'center',
    paddingVertical: Sizing.xl,
  },
  heroLabel: {
    ...Type.secondary,
    color: 'rgba(255,255,255,0.8)',
    fontWeight: '600',
    marginBottom: Sizing.sm,
  },
  heroAmount: {
    ...Type.hero,
    color: '#fff',
    marginBottom: Sizing.md,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Sizing.sm,
    paddingHorizontal: Sizing.lg,
  },
  badge: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: Border.pill,
  },
  badgeText: {
    ...Type.secondary,
    color: '#fff',
    fontWeight: '600',
  },
  scrollViewContent: {
    flexGrow: 1,
  },
  scrollContent: {
    flexGrow: 1,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    marginTop: Sizing.md,
    paddingHorizontal: Sizing.lg,
    paddingTop: Sizing.xl,
    paddingBottom: 120,
  },
  analyticsCard: {
    marginBottom: Sizing.xl,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Sizing.lg,
  },
  sectionTitle: {
    ...Type.headline,
  },
  groupCard: {
    marginBottom: Sizing.md,
  },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Sizing.md,
    padding: Sizing.md,
  },
  groupRowText: {
    flex: 1,
  },
  groupRowTitle: {
    ...Type.body,
    fontWeight: '600',
  },
  groupRowSummary: {
    ...Type.secondary,
    marginTop: 2,
  },
  addMembersLink: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Sizing.sm,
    paddingVertical: Sizing.sm,
    marginBottom: Sizing.md,
  },
  addMembersLinkText: {
    ...Type.secondary,
    fontWeight: '600',
  },
  chartContainer: {
    gap: Sizing.lg,
  },
  analyticsEmptyState: {
    minHeight: 120,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Sizing.md,
  },
  analyticsEmptyTitle: {
    ...Type.headline,
    marginBottom: Sizing.xs,
  },
  analyticsEmptyText: {
    ...Type.secondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  barRow: {
    gap: Sizing.xs,
  },
  barLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  barLabel: {
    ...Type.secondary,
    fontWeight: '500',
  },
  barAmount: {
    ...Type.secondary,
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
  },
  barTrack: {
    height: 8,
    borderRadius: 4,
    width: '100%',
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 4,
  },
  recentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Sizing.md,
  },
  seeAllText: {
    ...Type.secondary,
    fontWeight: '600',
  },
  emptyActivityCard: {
    minHeight: 140,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Sizing.lg,
    marginBottom: Sizing.md,
  },
  emptyActivityTitle: {
    ...Type.headline,
    marginBottom: Sizing.xs,
  },
  emptyActivityText: {
    ...Type.secondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  activityList: {
    marginBottom: Sizing.md,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Sizing.md,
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
  },
  activityTitle: {
    ...Type.body,
    fontWeight: '600',
    marginBottom: 4,
  },
  activityDate: {
    ...Type.secondary,
  },
  activityAmount: {
    ...Type.body,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  cover: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 460,
  },
  coverScrim: {
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  fab: {
    position: 'absolute',
    bottom: Sizing.xl,
    right: Sizing.lg,
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
