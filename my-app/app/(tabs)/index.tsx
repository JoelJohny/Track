import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Plus, ChevronRight, Compass, Moon, Sun } from 'lucide-react-native';
import { router } from 'expo-router';

import { Colors, Sizing, Border, Shadows, Type } from '../../constants/theme';
import { useColorScheme, useThemeContext } from '../../hooks/use-color-scheme';
import { useFloatingTabBar } from '../../hooks/use-floating-tab-bar';
import { useTodayKey } from '../../hooks/use-today';
import { useTripStore } from '../../store/useTripStore';
import { Card } from '../../components/Card';
import { PressableScale } from '../../components/PressableScale';
import { formatCurrencyValue } from '../../utils/currency';
import { formatDateRange, formatDisplayDate } from '../../utils/date';
import { resolveStoredFileUri } from '../../utils/files';
import { getTripStatus, TripStatus as TripTab } from '../../utils/tripStatus';

const TAB_OPTIONS: TripTab[] = ['Active', 'Upcoming', 'Past'];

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
  // Refunds can push spending below zero; a budget of 0 has no progress to show.
  const featuredTripProgress = featuredTrip && featuredTrip.budget > 0
    ? Math.min(Math.max(featuredTripSpent / featuredTrip.budget, 0), 1)
    : 0;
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
            <Compass size={20} color={theme.primaryText} />
          </View>
          <Text style={[styles.headerTitle, { color: theme.text }]}>TripTrack</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Sizing.md }}>
          <TouchableOpacity
            onPress={toggleTheme}
            accessibilityRole="button"
            accessibilityLabel={manualTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {manualTheme === 'dark' ? <Sun color={theme.icon} size={24} /> : <Moon color={theme.icon} size={24} />}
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
            <PressableScale
              onPress={() => router.push(`/trip/${featuredTrip.id}`)}
              accessibilityRole="button"
              accessibilityLabel={`Open ${featuredTrip.title}`}
            >
              <Card padding="none" style={styles.featuredCard}>
                {featuredTrip.image ? (
                  <Image
                    source={{ uri: resolveStoredFileUri(featuredTrip.image) }}
                    style={styles.featuredImage}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={[styles.featuredImage, styles.fallbackCover]} />
                )}
                <View style={styles.overlay} />

                <View style={styles.featuredContent}>
                  <View style={[styles.badge, { backgroundColor: theme.success + '20' }]}>
                    <View style={[styles.badgeDot, { backgroundColor: theme.success }]} />
                    <Text style={[styles.badgeText, { color: theme.success }]}>{activeTab}</Text>
                  </View>

                  <View style={styles.featuredBottom}>
                    <View style={styles.featuredInfo}>
                      <Text style={styles.featuredDates}>
                        {formatDateRange(featuredTrip.startDate, featuredTrip.endDate)}
                      </Text>
                      <Text style={styles.featuredTitle}>{featuredTrip.title}</Text>
                      <View style={styles.featuredSpentRow}>
                        <Text style={styles.featuredSpent}>{formatCurrency(featuredTripSpent)}</Text>
                        <Text style={styles.featuredSpentOf}>spent of {formatCurrency(featuredTrip.budget)}</Text>
                      </View>
                      <View
                        style={styles.progressTrack}
                        accessibilityRole="progressbar"
                        accessibilityValue={{ min: 0, max: 100, now: Math.round(featuredTripProgress * 100) }}
                      >
                        <View
                          style={[
                            styles.progressFill,
                            {
                              width: `${featuredTripProgress * 100}%`,
                              backgroundColor: featuredTripSpent > featuredTrip.budget ? '#F87171' : '#fff',
                            },
                          ]}
                        />
                      </View>
                    </View>
                  </View>
                </View>
              </Card>
            </PressableScale>
          </>
        ) : (
          <View style={styles.emptyState}>
            <Card>
              {trips.length === 0 ? (
                <>
                  <Text style={[styles.emptyTitle, { color: theme.text }]}>No trips yet</Text>
                  <Text style={[styles.emptySubtitle, { color: theme.textMuted }]}>Tap + to add one.</Text>
                </>
              ) : (
                <>
                  <Text style={[styles.emptyTitle, { color: theme.text }]}>No {activeTab.toLowerCase()} trips</Text>
                  <Text style={[styles.emptySubtitle, { color: theme.textMuted }]}>
                    {otherTripCount > 0
                      ? `You have ${otherTripsSummary} trip${otherTripCount === 1 ? '' : 's'}.`
                      : 'Tap + to plan a new trip.'}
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
              <Text style={[styles.sectionTitle, { color: theme.text }]}>{activeTab} trips</Text>
            </View>

            {otherTrips.map(trip => (
              <PressableScale
                key={trip.id}
                onPress={() => router.push(`/trip/${trip.id}`)}
                accessibilityRole="button"
                accessibilityLabel={`Open ${trip.title}`}
              >
                <Card padding="md" style={styles.upcomingCard}>
                  {trip.image ? (
                    <Image source={{ uri: resolveStoredFileUri(trip.image) }} style={styles.upcomingImage} />
                  ) : (
                    <View style={[styles.upcomingImage, styles.fallbackCover, styles.fallbackThumb]}>
                      <Text style={styles.fallbackInitial}>{Array.from(trip.title.trim())[0]?.toUpperCase() ?? ''}</Text>
                    </View>
                  )}
                  <View style={styles.upcomingInfo}>
                    <Text style={[styles.upcomingTitle, { color: theme.text }]}>{trip.title}</Text>
                    <Text style={[styles.upcomingDates, { color: theme.textMuted }]}>
                      {formatDisplayDate(trip.startDate)}
                    </Text>
                  </View>
                  <ChevronRight size={20} color={theme.icon} />
                </Card>
              </PressableScale>
            ))}
          </>
        )}

        <View style={{ height: fabBottom }} />
      </ScrollView>

      {/* FAB - Creates a new trip */}
      <PressableScale
        rippleColor="rgba(255,255,255,0.25)"
        style={[styles.fab, { backgroundColor: theme.primary, bottom: fabBottom, ...Shadows.lg }]}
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Sizing.lg,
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
    ...Type.title,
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
    ...Type.secondary,
    fontWeight: '500',
  },
  segmentTextActive: {
    fontWeight: '600',
  },
  featuredCard: {
    height: 240,
    marginBottom: Sizing.xl,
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
    ...Type.caption,
    fontWeight: '600',
  },
  featuredBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  featuredDates: {
    ...Type.caption,
    fontWeight: '400',
    color: '#E2E8F0',
    marginBottom: 4,
  },
  featuredTitle: {
    ...Type.title,
    color: '#ffffff',
    marginBottom: 8,
  },
  featuredInfo: {
    flex: 1,
  },
  featuredSpentRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  featuredSpent: {
    ...Type.headline,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    color: '#ffffff',
  },
  featuredSpentOf: {
    ...Type.secondary,
    color: '#E2E8F0',
    fontWeight: '500',
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.3)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Sizing.md,
  },
  sectionTitle: {
    ...Type.headline,
  },
  seeAllText: {
    ...Type.secondary,
    fontWeight: '500',
  },
  upcomingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Sizing.sm,
    gap: Sizing.md,
    marginBottom: Sizing.sm,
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
    ...Type.body,
    fontWeight: '600',
  },
  upcomingDates: {
    ...Type.secondary,
  },
  // Brand blue in both themes, so the white text and status badge read the same as on a photo.
  fallbackCover: {
    backgroundColor: Colors.light.primary,
  },
  fallbackThumb: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  fallbackInitial: {
    ...Type.title,
    color: '#fff',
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
    ...Type.headline,
    marginBottom: Sizing.sm,
    textAlign: 'center',
  },
  emptySubtitle: {
    ...Type.secondary,
    textAlign: 'center',
    lineHeight: 20,
  }
});