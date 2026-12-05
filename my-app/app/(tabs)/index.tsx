import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Plus, ArrowRight, TrendingUp, CalendarDays, Moon, Sun } from 'lucide-react-native';
import { router } from 'expo-router';

import { Colors, Sizing, Border, Shadows } from '../../constants/theme';
import { useColorScheme, useThemeContext } from '../../hooks/use-color-scheme';
import { useFloatingTabBar } from '../../hooks/use-floating-tab-bar';
import { useTodayKey } from '../../hooks/use-today';
import { useTripStore } from '../../store/useTripStore';
import { Card } from '../../components/Card';
import { formatCurrencyValue } from '../../utils/currency';
import { formatDisplayDate } from '../../utils/date';
import { resolveStoredFileUri } from '../../utils/files';

type TripTab = 'Active' | 'Upcoming' | 'Past';

const TAB_OPTIONS: TripTab[] = ['Active', 'Upcoming', 'Past'];
const FALLBACK_COVER = 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b';

// Date keys compare as strings, and the end day is inclusive.
const getTripStatus = (trip: { startDate: string; endDate: string }, today: string): TripTab => {
  if (today < trip.startDate) {
    return 'Upcoming';
  }

  if (today > trip.endDate) {
    return 'Past';
  }

  return 'Active';
};

export default function TripsDashboard() {
  const colorScheme = useColorScheme() ?? 'light';
  const { theme: manualTheme, setTheme } = useThemeContext();
  const theme = Colors[colorScheme];
  const [activeTab, setActiveTab] = useState<TripTab>('Active');

  // Global Store Data
  const trips = useTripStore((state) => state.trips);
  const expenses = useTripStore((state) => state.expenses);
  const currency = useTripStore((state) => state.currency);
  const today = useTodayKey();
  const { clearance: fabBottom } = useFloatingTabBar();

  const toggleTheme = () => {
    setTheme(manualTheme === 'light' ? 'dark' : 'light');
  };

  const tripsByTab = useMemo(() => {
    const buckets: Record<TripTab, typeof trips> = {
      Active: [],
      Upcoming: [],
      Past: [],
    };

    trips.forEach((trip) => {
      const status = getTripStatus(trip, today);
      buckets[status].push(trip);
    });

    buckets.Active.sort((a, b) => a.startDate.localeCompare(b.startDate));
    buckets.Upcoming.sort((a, b) => a.startDate.localeCompare(b.startDate));
    buckets.Past.sort((a, b) => b.endDate.localeCompare(a.endDate));

    return buckets;
  }, [trips, today]);

  const spentByTripId = useMemo(() => {
    const totals: Record<string, number> = {};

    expenses.forEach((expense) => {
      totals[expense.tripId] = (totals[expense.tripId] || 0) + expense.amount;
    });

    return totals;
  }, [expenses]);

  const visibleTrips = tripsByTab[activeTab];
  const featuredTrip = visibleTrips[0];
  const otherTrips = visibleTrips.slice(1);
  const featuredTripSpent = featuredTrip ? spentByTripId[featuredTrip.id] || 0 : 0;
  const otherTabsWithTrips = TAB_OPTIONS.filter((tab) => tab !== activeTab && tripsByTab[tab].length > 0);
  const otherTripCount = otherTabsWithTrips.reduce((sum, tab) => sum + tripsByTab[tab].length, 0);
  const otherTripsSummary = otherTabsWithTrips
    .map((tab) => `${tripsByTab[tab].length} ${tab.toLowerCase()}`)
    .join(' and ');

  const formatCurrency = (amount: number) => {
    return formatCurrencyValue(amount, currency);
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTitleContainer}>
          <View style={[styles.logoCircle, { backgroundColor: theme.primaryLight }]}>
            <TrendingUp size={16} color={theme.primary} strokeWidth={3} />
          </View>
          <Text style={[styles.headerTitle, { color: theme.text }]}>TripTrack</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Sizing.md }}>
          <TouchableOpacity
            onPress={toggleTheme}
            accessibilityRole="button"
            accessibilityLabel={manualTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {manualTheme === 'dark' ? <Sun color={theme.icon} size={28} /> : <Moon color={theme.icon} size={28} />}
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Segmented Control */}
        <View style={[styles.segmentContainer, { backgroundColor: theme.border }]}>
          {TAB_OPTIONS.map((tab) => {
            const isActive = activeTab === tab;
            return (
              <TouchableOpacity
                key={tab}
                style={[
                  styles.segmentButton,
                  isActive && { backgroundColor: theme.primary, ...Shadows.sm },
                ]}
                onPress={() => setActiveTab(tab)}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={`${tab} trips, ${tripsByTab[tab].length}`}
              >
                <Text
                  style={[
                    styles.segmentText,
                    { color: isActive ? '#fff' : theme.textMuted },
                    isActive && styles.segmentTextActive
                  ]}
                >
                  {tab}
                </Text>
              </TouchableOpacity>
            )
          })}
        </View>

        {/* Featured Card */}
        {featuredTrip ? (
          <>
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => router.push(`/trip/${featuredTrip.id}`)}
            >
              <Card padding="none" style={styles.featuredCard}>
                <Image
                  source={{ uri: featuredTrip.image ? resolveStoredFileUri(featuredTrip.image) : FALLBACK_COVER }}
                  style={styles.featuredImage}
                  resizeMode="cover"
                />
                <View style={styles.overlay} />

                <View style={styles.featuredContent}>
                  <View style={[styles.badge, { backgroundColor: theme.success + '20' }]}>
                    <View style={[styles.badgeDot, { backgroundColor: theme.success }]} />
                    <Text style={[styles.badgeText, { color: theme.success }]}>{activeTab}</Text>
                  </View>

                  <View style={styles.featuredBottom}>
                    <View>
                      <Text style={styles.featuredDates}>
                        {formatDisplayDate(featuredTrip.startDate)} - {formatDisplayDate(featuredTrip.endDate)}
                      </Text>
                      <Text style={styles.featuredTitle}>{featuredTrip.title}</Text>
                      <Text style={styles.featuredBudget}>{formatCurrency(featuredTrip.budget)}</Text>
                    </View>
                  </View>
                </View>
              </Card>
            </TouchableOpacity>

            {/* Stats Row */}
            <View style={styles.statsRow}>
              <Card style={styles.statCard}>
                <TrendingUp size={24} color={theme.primary} />
                <Text style={[styles.statLabel, { color: theme.textMuted }]}>Spent</Text>
                <Text style={[styles.statValue, { color: theme.text }]}>
                  {formatCurrency(featuredTripSpent)}
                </Text>
              </Card>
              <Card style={styles.statCard}>
                <CalendarDays size={24} color={theme.primary} />
                <Text style={[styles.statLabel, { color: theme.textMuted }]}>Remaining Budget</Text>
                <Text style={[styles.statValue, { color: (featuredTrip.budget - featuredTripSpent) < 0 ? theme.danger : theme.text }]}>
                  {formatCurrency(featuredTrip.budget - featuredTripSpent)}
                </Text>
              </Card>
            </View>
          </>
        ) : (
          <View style={styles.emptyState}>
            <Card>
              {trips.length === 0 ? (
                <>
                  <Text style={[styles.emptyTitle, { color: theme.text }]}>No trips yet</Text>
                  <Text style={[styles.emptySubtitle, { color: theme.textMuted }]}>Tap the plus button below to create your first trip!</Text>
                </>
              ) : (
                <>
                  <Text style={[styles.emptyTitle, { color: theme.text }]}>No {activeTab.toLowerCase()} trips</Text>
                  <Text style={[styles.emptySubtitle, { color: theme.textMuted }]}>
                    {otherTripCount > 0
                      ? `You have ${otherTripsSummary} trip${otherTripCount === 1 ? '' : 's'}.`
                      : 'Tap the plus button below to plan a new trip.'}
                  </Text>
                </>
              )}
            </Card>
          </View>
        )}

        {/* Upcoming Section */}
        {otherTrips.length > 0 && (
          <>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>{activeTab} Trips</Text>
            </View>

            {otherTrips.map(trip => (
              <TouchableOpacity key={trip.id} onPress={() => router.push(`/trip/${trip.id}`)}>
                <Card padding="md" style={styles.upcomingCard}>
                  <Image
                    source={{ uri: trip.image ? resolveStoredFileUri(trip.image) : FALLBACK_COVER }}
                    style={styles.upcomingImage}
                  />
                  <View style={styles.upcomingInfo}>
                    <Text style={[styles.upcomingTitle, { color: theme.text }]}>{trip.title}</Text>
                    <Text style={[styles.upcomingDates, { color: theme.textMuted }]}>
                      {formatDisplayDate(trip.startDate)}
                    </Text>
                  </View>
                  <View style={[styles.iconButton, { backgroundColor: theme.primary }]}>
                    <ArrowRight size={20} color="#fff" />
                  </View>
                </Card>
              </TouchableOpacity>
            ))}
          </>
        )}

        {/* Spacer for bottom tab bar */}
        <View style={{ height: 100 }} />
      </ScrollView>

      {/* FAB - Creates a new trip */}
      <TouchableOpacity
        style={[styles.fab, { backgroundColor: theme.primary, bottom: fabBottom, ...Shadows.lg }]}
        onPress={() => router.push('/create-trip')}
        accessibilityRole="button"
        accessibilityLabel="Create trip"
      >
        <Plus size={32} color="#fff" />
      </TouchableOpacity>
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
    paddingHorizontal: Sizing.xl,
    paddingVertical: Sizing.md,
  },
  headerTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Sizing.sm,
  },
  logoCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: Sizing.lg,
    paddingTop: Sizing.md,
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
    fontSize: 14,
    fontWeight: '500',
  },
  segmentTextActive: {
    fontWeight: '600',
  },
  featuredCard: {
    height: 240,
    marginBottom: Sizing.lg,
    overflow: 'hidden',
  },
  featuredImage: {
    ...StyleSheet.absoluteFillObject,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.35)', // dark overlay for contrast
  },
  featuredContent: {
    flex: 1,
    padding: Sizing.lg,
    justifyContent: 'space-between',
  },
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Border.pill,
    gap: 6,
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  featuredBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  featuredDates: {
    color: '#E2E8F0',
    fontSize: 12,
    marginBottom: 4,
  },
  featuredTitle: {
    color: '#ffffff',
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 8,
  },
  featuredBudget: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '600',
  },
  statsRow: {
    flexDirection: 'row',
    gap: Sizing.md,
    marginBottom: Sizing.xl,
  },
  statCard: {
    flex: 1,
    padding: Sizing.lg,
    gap: 8,
  },
  statLabel: {
    fontSize: 12,
    marginTop: 8,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '700',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Sizing.md,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  seeAllText: {
    fontSize: 14,
    fontWeight: '500',
  },
  upcomingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Sizing.sm,
    gap: Sizing.md,
  },
  upcomingImage: {
    width: 60,
    height: 60,
    borderRadius: Border.md,
  },
  upcomingInfo: {
    flex: 1,
    gap: 4,
  },
  upcomingTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  upcomingDates: {
    fontSize: 12,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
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
  emptyState: {
    paddingVertical: Sizing.xl * 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: Sizing.sm,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  }
});