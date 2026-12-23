import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Modal, TextInput, Image, Pressable } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertTriangle, ArrowLeft, MoreHorizontal, Plus, Pencil, Users, X } from 'lucide-react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { Colors, Sizing, Border, Shadows, Type } from '../../../constants/theme';
import { useColorScheme } from '../../../hooks/use-color-scheme';
import { useTodayKey } from '../../../hooks/use-today';
import { Button } from '../../../components/Button';
import { useTripStore } from '../../../store/useTripStore';
import { buildTripSettlementSummary } from '../../../store/slices/expenseSlice';
import { type SettlementRecord, type SettlementSuggestion } from '../../../store/types';
import { Card } from '../../../components/Card';
import { PressableScale } from '../../../components/PressableScale';
import { formatCurrencyValue } from '../../../utils/currency';
import { getCategoryIconByName } from '../../../utils/categoryIcons';
import { formatDisplayDate } from '../../../utils/date';
import { resolveStoredFileUri } from '../../../utils/files';
import { hapticWarning } from '../../../utils/haptics';
import { getElapsedTripDays } from '../../../utils/tripStatus';

export default function TripDashboard() {
  const { id } = useLocalSearchParams();
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];

  const trips = useTripStore(state => state.trips);
  const expenses = useTripStore(state => state.expenses);
  const settlements = useTripStore(state => state.settlements);
  const categories = useTripStore(state => state.categories);
  const deleteTrip = useTripStore(state => state.deleteTrip);
  const addTripMember = useTripStore(state => state.addTripMember);
  const removeTripMember = useTripStore(state => state.removeTripMember);
  const addSettlement = useTripStore(state => state.addSettlement);
  const deleteSettlement = useTripStore(state => state.deleteSettlement);
  const currency = useTripStore(state => state.currency);
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  const today = useTodayKey();
  const insets = useSafeAreaInsets();

  const tripId = typeof id === 'string' ? id : '';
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
  const tripSettlements = useMemo(() => {
    return settlements
      .filter((settlement) => settlement.tripId === tripId)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [settlements, tripId]);
  const tripSettlementCount = tripSettlements.length;
  const settlementSummary = useMemo(() => {
    return buildTripSettlementSummary(trip, expenses, settlements);
  }, [trip, expenses, settlements]);
  const memberNameById = useMemo(() => {
    return new Map((trip?.members || []).map((member) => [member.id, member.name]));
  }, [trip?.members]);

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
            // Pop back to where the trip was opened. replace('/(tabs)') pushed a
            // second tab navigator, so Android back landed on a stale copy.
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

  const handleAddMember = () => {
    if (!trip) {
      return;
    }

    const createdMember = addTripMember(trip.id, newMemberName);
    if (!createdMember) {
      Alert.alert("Couldn't add member", "Enter a name that isn't already in the group.");
      return;
    }

    setNewMemberName('');
  };

  const handleRemoveMember = (memberId: string, memberName: string) => {
    if (!trip) {
      return;
    }

    Alert.alert(
      'Remove member?',
      `Remove ${memberName} from this trip group?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            const removed = removeTripMember(trip.id, memberId);
            if (!removed) {
              Alert.alert(
                'Member in use',
                'This member is linked to split expenses or settlements. Edit those entries first.',
              );
            }
          },
        },
      ],
    );
  };

  const handleSettleSuggestion = (suggestion: SettlementSuggestion) => {
    if (!trip) {
      return;
    }

    Alert.alert(
      'Record settlement?',
      `Mark that ${suggestion.fromMemberName} paid ${suggestion.toMemberName} ${formatCurrency(suggestion.amount)}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Record',
          onPress: () => {
            const createdSettlement = addSettlement({
              tripId: trip.id,
              fromMemberId: suggestion.fromMemberId,
              toMemberId: suggestion.toMemberId,
              amount: suggestion.amount,
            });

            if (!createdSettlement) {
              Alert.alert("Couldn't record settlement", 'Check the trip members and try again.');
            }
          },
        },
      ],
    );
  };

  const handleUndoSettlement = (settlement: SettlementRecord) => {
    const fromName = memberNameById.get(settlement.fromMemberId) || 'Someone';
    const toName = memberNameById.get(settlement.toMemberId) || 'someone';

    Alert.alert(
      'Remove settlement?',
      `${fromName} paid ${toName} ${formatCurrency(settlement.amount)}. Remove this record and restore the balances?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => deleteSettlement(settlement.id) },
      ],
    );
  };

  const elapsedDays = getElapsedTripDays(trip, today);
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
      <StatusBar style="light" />
      {/* The trip's own photo sits behind the header and total; blue shows when there is none. */}
      {trip.image ? (
        <>
          <Image source={{ uri: resolveStoredFileUri(trip.image) }} style={styles.cover} resizeMode="cover" />
          <View style={[styles.cover, styles.coverScrim]} />
        </>
      ) : null}
      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconBtn} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Go back">
          <ArrowLeft color="#fff" size={24} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{trip.title}</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => router.push({ pathname: '/create-trip', params: { tripId: trip.id } })}
            accessibilityRole="button"
            accessibilityLabel="Edit trip"
          >
            <Pencil color="#fff" size={20} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} onPress={handleMoreActions} accessibilityRole="button" accessibilityLabel="More trip actions">
            <MoreHorizontal color="#fff" size={20} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollViewContent}>
        {/* Main Hero Summary */}
        <View style={styles.heroSection}>
          <Text style={styles.heroLabel}>Total spent</Text>
          <Text style={styles.heroAmount}>{formatCurrency(totalSpent)}</Text>
          <View style={styles.badgeRow}>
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

        <View style={[styles.scrollContent, { backgroundColor: theme.background }]}>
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

          {/* A solo trip gets one line instead of an empty settlement card. Without
              members there can be no settlements, since removing a member that one
              references is refused. */}
          {(trip.members || []).length === 0 ? (
            <TouchableOpacity
              style={styles.addMembersLink}
              onPress={() => setIsGroupModalOpen(true)}
              accessibilityRole="button"
            >
              <Users size={20} color={theme.primaryText} />
              <Text style={[styles.addMembersLinkText, { color: theme.primaryText }]}>Splitting costs? Add members</Text>
            </TouchableOpacity>
          ) : (
          <Card style={styles.settlementCard}>
            <View style={styles.sectionHeader}>
              <View style={styles.groupTitleRow}>
                <Users size={20} color={theme.primaryText} />
                <Text style={[styles.sectionTitle, { color: theme.text }]}>Group settlement</Text>
              </View>
              <TouchableOpacity
                style={styles.groupManageButton}
                hitSlop={8}
                onPress={() => setIsGroupModalOpen(true)}
              >
                <Text style={[styles.groupManageButtonText, { color: theme.primaryText }]}>Manage</Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.groupSettlementMeta, { color: theme.textMuted }]}>
              {tripSettlementCount} recorded settlement{tripSettlementCount === 1 ? '' : 's'}
            </Text>

            {tripSettlements.length > 0 && (
              <View>
                {tripSettlements.map((settlement) => (
                  <View key={settlement.id} style={[styles.suggestionRow, { borderColor: theme.border }]}>
                    <View style={styles.suggestionInfo}>
                      <Text style={[styles.suggestionText, { color: theme.text }]}>
                        {memberNameById.get(settlement.fromMemberId) || 'Unknown'} paid {memberNameById.get(settlement.toMemberId) || 'Unknown'}
                      </Text>
                      <Text style={[styles.suggestionAmount, { color: theme.textMuted }]}>
                        {formatCurrency(settlement.amount)} · {new Date(settlement.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.settleButton}
                      onPress={() => handleUndoSettlement(settlement)}
                      accessibilityRole="button"
                      accessibilityLabel="Remove this settlement"
                    >
                      <Text style={[styles.settleButtonText, { color: theme.dangerText }]}>Undo</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}

            <>
                <View>
                  {settlementSummary.memberBalances.map((memberBalance) => {
                    const isCreditor = memberBalance.balance > 0;
                    const isDebtor = memberBalance.balance < 0;
                    const balanceText = isCreditor
                      ? `Receives ${formatCurrency(memberBalance.balance)}`
                      : isDebtor
                        ? `Owes ${formatCurrency(Math.abs(memberBalance.balance))}`
                        : 'Settled';

                    return (
                      <View key={memberBalance.memberId} style={[styles.balanceItem, { borderColor: theme.border }]}>
                        <Text style={[styles.balanceName, { color: theme.text }]}>{memberBalance.memberName}</Text>
                        <Text
                          style={[
                            styles.balanceValue,
                            { color: isCreditor ? theme.successText : isDebtor ? theme.dangerText : theme.textMuted },
                          ]}
                        >
                          {balanceText}
                        </Text>
                      </View>
                    );
                  })}
                </View>

                {settlementSummary.unassignedExpenseCount > 0 && (
                  <View style={[styles.unassignedNotice, { backgroundColor: `${theme.category.orange}18` }]}>
                    <AlertTriangle size={14} color={theme.category.orange} />
                    <Text style={[styles.unassignedNoticeText, { color: theme.category.orange }]}>
                      {settlementSummary.unassignedExpenseCount} expense{settlementSummary.unassignedExpenseCount === 1 ? '' : 's'} missing split info.
                    </Text>
                  </View>
                )}

                <View style={styles.suggestionSection}>
                  <Text style={[styles.suggestionTitle, { color: theme.text }]}>Settle suggestions</Text>
                  {settlementSummary.suggestions.length === 0 ? (
                    <Text style={[styles.suggestionEmptyText, { color: theme.textMuted }]}>Everyone is settled up.</Text>
                  ) : (
                    settlementSummary.suggestions.map((suggestion, index) => (
                      <View key={`${suggestion.fromMemberId}-${suggestion.toMemberId}-${index}`} style={[styles.suggestionRow, { borderColor: theme.border }]}>
                        <View style={styles.suggestionInfo}>
                          <Text style={[styles.suggestionText, { color: theme.text }]}>
                            {suggestion.fromMemberName} pays {suggestion.toMemberName}
                          </Text>
                          <Text style={[styles.suggestionAmount, { color: theme.textMuted }]}>{formatCurrency(suggestion.amount)}</Text>
                        </View>
                        <TouchableOpacity
                          style={styles.settleButton}
                          onPress={() => handleSettleSuggestion(suggestion)}
                          accessibilityRole="button"
                          accessibilityLabel={`Record that ${suggestion.fromMemberName} paid ${suggestion.toMemberName}`}
                        >
                          <Text style={[styles.settleButtonText, { color: theme.primaryText }]}>Settle</Text>
                        </TouchableOpacity>
                      </View>
                    ))
                  )}
                </View>
            </>
          </Card>
          )}

        </View>
      </ScrollView>

      <Modal
        visible={isGroupModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setIsGroupModalOpen(false)}
      >
        <View style={styles.groupModalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setIsGroupModalOpen(false)} accessible={false} />
          <SafeAreaView style={[styles.groupModalCard, { backgroundColor: theme.surface }]}>
            <View style={styles.groupModalHeader}>
              <Text style={[styles.groupModalTitle, { color: theme.text }]}>Trip members</Text>
              <TouchableOpacity
                style={[styles.groupModalCloseButton, { backgroundColor: theme.primaryLight }]}
                onPress={() => setIsGroupModalOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Close members"
              >
                <X size={16} color={theme.primaryText} />
              </TouchableOpacity>
            </View>

            <View style={[styles.groupMemberInputWrap, { borderColor: theme.border, backgroundColor: theme.background }]}>
              <TextInput
                value={newMemberName}
                onChangeText={setNewMemberName}
                placeholder="Add member name"
                placeholderTextColor={theme.icon}
                style={[styles.groupMemberInput, { color: theme.text }]}
              />
              <Button title="Add" size="sm" onPress={handleAddMember} style={styles.groupMemberAddButton} />
            </View>

            <ScrollView contentContainerStyle={styles.groupMemberList} showsVerticalScrollIndicator={false}>
              {(trip.members || []).length === 0 ? (
                <Text style={[styles.groupEmptyText, { color: theme.textMuted }]}>No members yet.</Text>
              ) : (
                (trip.members || []).map((member) => (
                  <View key={member.id} style={[styles.groupMemberRow, { borderColor: theme.border }]}>
                    <Text style={[styles.groupMemberName, { color: theme.text }]}>{member.name}</Text>
                    <TouchableOpacity
                      style={styles.groupRemoveButton}
                      onPress={() => handleRemoveMember(member.id, member.name)}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${member.name}`}
                    >
                      <Text style={[styles.groupRemoveButtonText, { color: theme.dangerText }]}>Remove</Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>

      {/* Floating Add Expense Button */}
      <PressableScale
        rippleColor="rgba(255,255,255,0.25)"
        style={[styles.fab, { backgroundColor: theme.primary, bottom: Math.max(Sizing.xl, insets.bottom + Sizing.md), ...Shadows.lg }]}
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
    paddingHorizontal: Sizing.xl,
    paddingVertical: Sizing.md,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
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
  settlementCard: {
    marginBottom: Sizing.md,
    gap: Sizing.md,
  },
  groupTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  groupManageButton: {
    paddingVertical: Sizing.xs,
  },
  groupManageButtonText: {
    ...Type.secondary,
    fontWeight: '600',
  },
  groupSettlementMeta: {
    ...Type.caption,
    fontWeight: '400',
    marginTop: -Sizing.sm,
  },
  groupEmptyText: {
    ...Type.secondary,
    lineHeight: 18,
  },
  balanceItem: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: Sizing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  balanceName: {
    ...Type.secondary,
    fontWeight: '600',
  },
  balanceValue: {
    ...Type.secondary,
    fontWeight: '700',
  },
  unassignedNotice: {
    borderRadius: Border.md,
    paddingHorizontal: Sizing.sm,
    paddingVertical: Sizing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Sizing.xs,
  },
  unassignedNoticeText: {
    ...Type.caption,
    flex: 1,
    lineHeight: 16,
  },
  suggestionSection: {
    gap: Sizing.sm,
  },
  suggestionTitle: {
    ...Type.headline,
  },
  suggestionEmptyText: {
    ...Type.secondary,
  },
  suggestionRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: Sizing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Sizing.sm,
  },
  suggestionInfo: {
    flex: 1,
    gap: 2,
  },
  suggestionText: {
    ...Type.secondary,
    fontWeight: '600',
  },
  suggestionAmount: {
    ...Type.caption,
  },
  settleButton: {
    paddingHorizontal: Sizing.xs,
    paddingVertical: Sizing.xs,
  },
  settleButtonText: {
    ...Type.secondary,
    fontWeight: '600',
  },
  groupModalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  groupModalCard: {
    minHeight: 340,
    maxHeight: '85%',
    borderTopLeftRadius: Border.xl,
    borderTopRightRadius: Border.xl,
    padding: Sizing.md,
    gap: Sizing.md,
  },
  groupModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  groupModalTitle: {
    ...Type.headline,
  },
  groupModalCloseButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  groupMemberInputWrap: {
    borderWidth: 1,
    borderRadius: Border.md,
    padding: Sizing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Sizing.sm,
  },
  groupMemberInput: {
    ...Type.body,
    flex: 1,
    height: 40,
  },
  groupMemberAddButton: {
    paddingHorizontal: Sizing.md,
  },
  groupMemberList: {
    paddingBottom: Sizing.lg,
  },
  groupMemberRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: Sizing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  groupMemberName: {
    ...Type.body,
    fontWeight: '600',
  },
  groupRemoveButton: {
    paddingHorizontal: Sizing.xs,
    paddingVertical: Sizing.xs,
  },
  groupRemoveButtonText: {
    ...Type.secondary,
    fontWeight: '600',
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
