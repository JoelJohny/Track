import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, Modal, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, ChevronDown, Compass, Moon, Plus, Sun } from 'lucide-react-native';
import { router } from 'expo-router';

import { Colors, Sizing, Border, Shadows, Type } from '../../constants/theme';
import { useColorScheme, useThemeContext } from '../../hooks/use-color-scheme';
import { useFloatingTabBar } from '../../hooks/use-floating-tab-bar';
import { useTodayKey } from '../../hooks/use-today';
import { useTripStore } from '../../store/useTripStore';
import { Button } from '../../components/Button';
import { TripDashboard } from '../../components/TripDashboard';
import { formatDateRange } from '../../utils/date';
import { resolveStoredFileUri } from '../../utils/files';
import { getTripStatus, type TripStatus } from '../../utils/tripStatus';

const SWITCHER_GROUPS: { status: TripStatus; label: string }[] = [
  { status: 'Active', label: 'Now' },
  { status: 'Upcoming', label: 'Upcoming' },
  { status: 'Past', label: 'Past' },
];

// Home is the trip you're on: the one happening now, else the next one, else the latest.
// A trip picked in the switcher stays for this session (nothing is saved).
export default function HomeTab() {
  const colorScheme = useColorScheme() ?? 'light';
  const { theme: manualTheme, setTheme } = useThemeContext();
  const theme = Colors[colorScheme];
  const [pickedTripId, setPickedTripId] = useState<string | null>(null);
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);

  const trips = useTripStore((state) => state.trips);
  const today = useTodayKey();
  const { clearance: fabBottom } = useFloatingTabBar();

  const tripsByStatus = useMemo(() => {
    const buckets: Record<TripStatus, typeof trips> = { Active: [], Upcoming: [], Past: [] };
    trips.forEach((trip) => buckets[getTripStatus(trip, today)].push(trip));
    buckets.Active.sort((a, b) => a.startDate.localeCompare(b.startDate));
    buckets.Upcoming.sort((a, b) => a.startDate.localeCompare(b.startDate));
    buckets.Past.sort((a, b) => b.endDate.localeCompare(a.endDate));
    return buckets;
  }, [trips, today]);

  const shownTrip = trips.find((trip) => trip.id === pickedTripId)
    ?? tripsByStatus.Active[0]
    ?? tripsByStatus.Upcoming[0]
    ?? tripsByStatus.Past[0];

  const toggleTheme = () => {
    setTheme(manualTheme === 'light' ? 'dark' : 'light');
  };
  const ThemeIcon = manualTheme === 'dark' ? Sun : Moon;
  const themeLabel = manualTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';

  if (!shownTrip) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
        <View style={styles.header}>
          <View style={styles.headerTitleContainer}>
            <View style={[styles.logoCircle, { backgroundColor: theme.primaryLight }]}>
              <Compass size={20} color={theme.primaryText} />
            </View>
            <Text style={[styles.headerTitle, { color: theme.text }]}>TripTrack</Text>
          </View>
          <TouchableOpacity onPress={toggleTheme} accessibilityRole="button" accessibilityLabel={themeLabel}>
            <ThemeIcon color={theme.icon} size={24} />
          </TouchableOpacity>
        </View>
        {/* First launch: one sentence on what the app does and a single first step (no + button). */}
        <View style={[styles.welcome, { paddingBottom: fabBottom }]}>
          <View style={[styles.welcomeIcon, { backgroundColor: theme.primaryLight }]}>
            <Compass size={44} color={theme.primaryText} />
          </View>
          <Text style={[styles.welcomeTitle, { color: theme.text }]}>Plan your first trip</Text>
          <Text style={[styles.welcomeText, { color: theme.textMuted }]}>
            Add a trip and its budget, then log what you spend as you go. Everything stays on this phone.
          </Text>
          <Button title="New trip" onPress={() => router.push('/create-trip')} style={styles.welcomeButton} />
        </View>
      </SafeAreaView>
    );
  }

  const closeSwitcher = () => setIsSwitcherOpen(false);

  return (
    <View style={styles.container}>
      <TripDashboard
        tripId={shownTrip.id}
        headerLeft={
          <TouchableOpacity
            style={[styles.switcher, { backgroundColor: theme.surface }]}
            onPress={() => setIsSwitcherOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={`${shownTrip.title}. Switch trip`}
          >
            <Text style={[styles.switcherText, { color: theme.text }]} numberOfLines={1}>{shownTrip.title}</Text>
            <ChevronDown color={theme.text} size={20} />
          </TouchableOpacity>
        }
        headerRight={
          <TouchableOpacity style={[styles.headerIconBtn, { backgroundColor: theme.surface }]} onPress={toggleTheme} accessibilityRole="button" accessibilityLabel={themeLabel}>
            <ThemeIcon color={theme.text} size={20} />
          </TouchableOpacity>
        }
      />

      <Modal visible={isSwitcherOpen} transparent animationType="slide" onRequestClose={closeSwitcher}>
        <View style={styles.sheetOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeSwitcher} accessible={false} />
          <SafeAreaView edges={['bottom']} style={[styles.sheet, { backgroundColor: theme.surface }]}>
            <Text style={[styles.sheetTitle, { color: theme.text }]}>Switch trip</Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              {SWITCHER_GROUPS.map(({ status, label }) => tripsByStatus[status].length > 0 && (
                <View key={status}>
                  <Text style={[styles.groupLabel, { color: theme.textMuted }]}>{label}</Text>
                  {tripsByStatus[status].map((trip) => {
                    const isShown = trip.id === shownTrip.id;
                    return (
                      <TouchableOpacity
                        key={trip.id}
                        style={styles.tripRow}
                        onPress={() => {
                          setPickedTripId(trip.id);
                          closeSwitcher();
                        }}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: isShown }}
                        accessibilityLabel={trip.title}
                      >
                        {trip.image ? (
                          <Image source={{ uri: resolveStoredFileUri(trip.image) }} style={styles.thumb} />
                        ) : (
                          <View style={[styles.thumb, styles.thumbFallback]}>
                            <Text style={styles.thumbInitial}>{Array.from(trip.title.trim())[0]?.toUpperCase() ?? ''}</Text>
                          </View>
                        )}
                        <View style={styles.tripRowText}>
                          <Text style={[styles.tripRowTitle, { color: theme.text }]} numberOfLines={1}>{trip.title}</Text>
                          <Text style={[styles.tripRowDates, { color: theme.textMuted }]}>{formatDateRange(trip.startDate, trip.endDate)}</Text>
                        </View>
                        {isShown && <Check color={theme.primaryText} size={20} />}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ))}
            </ScrollView>
            <View style={[styles.sheetFooter, { borderTopColor: theme.divider }]}>
              <TouchableOpacity
                style={styles.footerLink}
                onPress={() => {
                  closeSwitcher();
                  router.push('/create-trip');
                }}
                accessibilityRole="button"
              >
                <Plus color={theme.primaryText} size={20} />
                <Text style={[styles.footerLinkText, { color: theme.primaryText }]}>New trip</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.footerLink}
                onPress={() => {
                  closeSwitcher();
                  router.navigate('/trips');
                }}
                accessibilityRole="button"
              >
                <Text style={[styles.footerLinkText, { color: theme.primaryText }]}>All trips</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </View>
      </Modal>
    </View>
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
  welcome: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Sizing.xl,
  },
  welcomeIcon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Sizing.lg,
  },
  welcomeTitle: {
    ...Type.title,
    textAlign: 'center',
    marginBottom: Sizing.sm,
  },
  welcomeText: {
    ...Type.body,
    textAlign: 'center',
    lineHeight: 23,
    marginBottom: Sizing.xl,
  },
  welcomeButton: {
    alignSelf: 'stretch',
  },
  // Solid like the trip screen's header buttons (colour set inline), so they stay visible on any photo.
  switcher: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    gap: 6,
    marginRight: Sizing.sm,
    paddingVertical: Sizing.sm,
    paddingLeft: 14,
    paddingRight: Sizing.sm,
    borderRadius: Border.pill,
    ...Shadows.sm,
  },
  switcherText: {
    ...Type.headline,
    flexShrink: 1,
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    ...Shadows.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheet: {
    maxHeight: '80%',
    borderTopLeftRadius: Border.xl,
    borderTopRightRadius: Border.xl,
    paddingHorizontal: Sizing.lg,
    paddingTop: Sizing.lg,
  },
  sheetTitle: {
    ...Type.headline,
    marginBottom: Sizing.xs,
  },
  groupLabel: {
    ...Type.secondary,
    fontWeight: '600',
    marginTop: Sizing.md,
    marginBottom: Sizing.xs,
  },
  tripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Sizing.md,
    paddingVertical: Sizing.sm,
  },
  thumb: {
    width: 44,
    height: 44,
    borderRadius: 12,
  },
  // Brand blue in both themes, like the trip screen's header when there is no photo.
  thumbFallback: {
    backgroundColor: Colors.light.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  thumbInitial: {
    ...Type.headline,
    fontWeight: '700',
    color: '#fff',
  },
  tripRowText: {
    flex: 1,
  },
  tripRowTitle: {
    ...Type.body,
    fontWeight: '600',
  },
  tripRowDates: {
    ...Type.secondary,
    marginTop: 2,
  },
  sheetFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Sizing.md,
    paddingVertical: Sizing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: Sizing.xs,
  },
  footerLinkText: {
    ...Type.secondary,
    fontWeight: '600',
  },
});
