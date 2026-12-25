import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Modal, TextInput, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, X } from 'lucide-react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { Colors, Sizing, Border, Type } from '../../../constants/theme';
import { useColorScheme } from '../../../hooks/use-color-scheme';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { useTripStore } from '../../../store/useTripStore';
import { buildTripSettlementSummary } from '../../../store/slices/expenseSlice';
import { type SettlementRecord, type SettlementSuggestion } from '../../../store/types';
import { formatCurrencyValue } from '../../../utils/currency';
import { maybeAskForReview } from '../../../utils/review';

// Who owes whom for one trip: settle up first, then everyone's balance, then past settlements.
export default function BalancesScreen() {
  const { id } = useLocalSearchParams();
  const tripId = typeof id === 'string' ? id : '';
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];

  const trips = useTripStore(state => state.trips);
  const expenses = useTripStore(state => state.expenses);
  const settlements = useTripStore(state => state.settlements);
  const addTripMember = useTripStore(state => state.addTripMember);
  const removeTripMember = useTripStore(state => state.removeTripMember);
  const addSettlement = useTripStore(state => state.addSettlement);
  const deleteSettlement = useTripStore(state => state.deleteSettlement);
  const currency = useTripStore(state => state.currency);

  const trip = trips.find(t => t.id === tripId);
  // Arriving with nobody to split with means you came to add people, so open that straight away.
  const [isMembersOpen, setIsMembersOpen] = useState(() => (trip?.members || []).length === 0);
  const [newMemberName, setNewMemberName] = useState('');

  const tripSettlements = useMemo(() => {
    return settlements
      .filter((settlement) => settlement.tripId === tripId)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [settlements, tripId]);
  const settlementSummary = useMemo(() => {
    return buildTripSettlementSummary(trip, expenses, settlements);
  }, [trip, expenses, settlements]);
  const memberNameById = useMemo(() => {
    return new Map((trip?.members || []).map((member) => [member.id, member.name]));
  }, [trip?.members]);

  const header = (
    <View style={styles.header}>
      <TouchableOpacity style={styles.headerBtn} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Go back">
        <ArrowLeft color={theme.text} size={24} />
      </TouchableOpacity>
      <Text style={[styles.headerTitle, { color: theme.text }]}>Balances</Text>
      {trip ? (
        <TouchableOpacity style={styles.headerBtn} onPress={() => setIsMembersOpen(true)} accessibilityRole="button" hitSlop={8}>
          <Text style={[styles.linkText, { color: theme.primaryText }]}>Members</Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.headerBtn} />
      )}
    </View>
  );

  if (!trip) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        {header}
        <View style={styles.content}>
          <Card style={styles.emptyCard}>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>Trip not found</Text>
            <Text style={[styles.emptyText, { color: theme.textMuted }]}>It may have been deleted.</Text>
          </Card>
        </View>
      </SafeAreaView>
    );
  }

  const members = trip.members || [];
  const formatCurrency = (amount: number) => formatCurrencyValue(amount, currency);
  const rowDivider = (index: number) => index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.divider };

  const handleAddMember = () => {
    const createdMember = addTripMember(trip.id, newMemberName);
    if (!createdMember) {
      Alert.alert("Couldn't add member", "Enter a name that isn't already in the group.");
      return;
    }

    setNewMemberName('');
  };

  const handleRemoveMember = (memberId: string, memberName: string) => {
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
              return;
            }

            // Everyone settled up is the end of a group trip's story: a good moment to ask for a review.
            const { expenses: latestExpenses, settlements: latestSettlements } = useTripStore.getState();
            if (buildTripSettlementSummary(trip, latestExpenses, latestSettlements).suggestions.length === 0) {
              void maybeAskForReview();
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

  const { suggestions, memberBalances, unassignedExpenseCount } = settlementSummary;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      {header}

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {members.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>No one to split with yet</Text>
            <Text style={[styles.emptyText, { color: theme.textMuted }]}>
              Add the people on {trip.title} to split costs and see who owes whom.
            </Text>
            <Button title="Add members" onPress={() => setIsMembersOpen(true)} style={styles.emptyButton} />
          </Card>
        ) : (
          <>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Settle up</Text>
            <Card padding="none">
              {suggestions.length === 0 ? (
                <Text style={[styles.row, styles.rowText, { color: theme.textMuted }]}>Everyone is settled up.</Text>
              ) : (
                suggestions.map((suggestion, index) => (
                  <View key={`${suggestion.fromMemberId}-${suggestion.toMemberId}-${index}`} style={[styles.row, rowDivider(index)]}>
                    <Text style={[styles.rowText, styles.rowMain, { color: theme.text }]}>
                      {suggestion.fromMemberName} pays {suggestion.toMemberName}
                    </Text>
                    <Text style={[styles.amount, { color: theme.text }]}>{formatCurrency(suggestion.amount)}</Text>
                    <TouchableOpacity
                      onPress={() => handleSettleSuggestion(suggestion)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Record that ${suggestion.fromMemberName} paid ${suggestion.toMemberName}`}
                    >
                      <Text style={[styles.linkText, { color: theme.primaryText }]}>Paid</Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </Card>

            <Text style={[styles.sectionTitle, { color: theme.text }]}>Balances</Text>
            <Card padding="none">
              {memberBalances.map((memberBalance, index) => {
                const isCreditor = memberBalance.balance > 0;
                const isDebtor = memberBalance.balance < 0;
                return (
                  <View key={memberBalance.memberId} style={[styles.row, rowDivider(index)]}>
                    <Text style={[styles.rowText, styles.rowMain, { color: theme.text }]}>{memberBalance.memberName}</Text>
                    <Text style={[styles.amount, { color: isCreditor ? theme.successText : isDebtor ? theme.dangerText : theme.textMuted }]}>
                      {isCreditor
                        ? `gets back ${formatCurrency(memberBalance.balance)}`
                        : isDebtor
                          ? `owes ${formatCurrency(Math.abs(memberBalance.balance))}`
                          : 'settled up'}
                    </Text>
                  </View>
                );
              })}
            </Card>
            {unassignedExpenseCount > 0 && (
              <Text style={[styles.note, { color: theme.textMuted }]}>
                {unassignedExpenseCount} expense{unassignedExpenseCount === 1 ? " isn't" : "s aren't"} split, so {unassignedExpenseCount === 1 ? "it doesn't" : "they don't"} count toward anyone&apos;s balance.
              </Text>
            )}

            {tripSettlements.length > 0 && (
              <>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>History</Text>
                <Card padding="none">
                  {tripSettlements.map((settlement, index) => (
                    <View key={settlement.id} style={[styles.row, rowDivider(index)]}>
                      <View style={styles.rowMain}>
                        <Text style={[styles.rowText, { color: theme.text }]}>
                          {memberNameById.get(settlement.fromMemberId) || 'Unknown'} paid {memberNameById.get(settlement.toMemberId) || 'Unknown'}
                        </Text>
                        <Text style={[styles.rowMeta, { color: theme.textMuted }]}>
                          {formatCurrency(settlement.amount)} · {new Date(settlement.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => handleUndoSettlement(settlement)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel="Remove this settlement"
                      >
                        <Text style={[styles.linkText, { color: theme.dangerText }]}>Undo</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </Card>
              </>
            )}
          </>
        )}
      </ScrollView>

      <Modal visible={isMembersOpen} animationType="slide" transparent onRequestClose={() => setIsMembersOpen(false)}>
        <View style={styles.sheetOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setIsMembersOpen(false)} accessible={false} />
          <SafeAreaView edges={['bottom']} style={[styles.sheet, { backgroundColor: theme.surface }]}>
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: theme.text }]}>Trip members</Text>
              <TouchableOpacity
                style={[styles.sheetClose, { backgroundColor: theme.primaryLight }]}
                onPress={() => setIsMembersOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Close members"
              >
                <X size={16} color={theme.primaryText} />
              </TouchableOpacity>
            </View>

            <View style={[styles.memberInputWrap, { borderColor: theme.border, backgroundColor: theme.background }]}>
              <TextInput
                value={newMemberName}
                onChangeText={setNewMemberName}
                onSubmitEditing={handleAddMember}
                placeholder="Add member name"
                placeholderTextColor={theme.icon}
                returnKeyType="done"
                style={[styles.memberInput, { color: theme.text }]}
              />
              <Button title="Add" size="sm" onPress={handleAddMember} style={styles.memberAddButton} />
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {members.length === 0 ? (
                <Text style={[styles.note, { color: theme.textMuted }]}>No members yet.</Text>
              ) : (
                members.map((member, index) => (
                  <View key={member.id} style={[styles.row, styles.sheetRow, rowDivider(index)]}>
                    <Text style={[styles.rowText, styles.rowMain, { color: theme.text }]}>{member.name}</Text>
                    <TouchableOpacity
                      onPress={() => handleRemoveMember(member.id, member.name)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${member.name}`}
                    >
                      <Text style={[styles.linkText, { color: theme.dangerText }]}>Remove</Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>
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
  headerBtn: {
    minWidth: 40,
    padding: Sizing.sm,
  },
  headerTitle: {
    ...Type.headline,
  },
  content: {
    paddingHorizontal: Sizing.lg,
    paddingBottom: Sizing.xl,
  },
  sectionTitle: {
    ...Type.headline,
    marginTop: Sizing.lg,
    marginBottom: Sizing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Sizing.md,
    minHeight: 52,
    paddingHorizontal: Sizing.md,
    paddingVertical: Sizing.sm,
  },
  rowMain: {
    flex: 1,
  },
  rowText: {
    ...Type.body,
  },
  rowMeta: {
    ...Type.secondary,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  amount: {
    ...Type.secondary,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  linkText: {
    ...Type.secondary,
    fontWeight: '600',
  },
  note: {
    ...Type.secondary,
    marginTop: Sizing.sm,
  },
  emptyCard: {
    alignItems: 'center',
    padding: Sizing.xl,
    marginTop: Sizing.md,
  },
  emptyTitle: {
    ...Type.headline,
    textAlign: 'center',
    marginBottom: Sizing.xs,
  },
  emptyText: {
    ...Type.secondary,
    textAlign: 'center',
  },
  emptyButton: {
    marginTop: Sizing.lg,
  },
  sheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheet: {
    minHeight: 340,
    maxHeight: '85%',
    borderTopLeftRadius: Border.xl,
    borderTopRightRadius: Border.xl,
    padding: Sizing.md,
    gap: Sizing.md,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sheetTitle: {
    ...Type.headline,
  },
  sheetClose: {
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sheetRow: {
    paddingHorizontal: 0,
  },
  memberInputWrap: {
    borderWidth: 1,
    borderRadius: Border.md,
    padding: Sizing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Sizing.sm,
  },
  memberInput: {
    ...Type.body,
    flex: 1,
    height: 40,
  },
  memberAddButton: {
    paddingHorizontal: Sizing.md,
  },
});
