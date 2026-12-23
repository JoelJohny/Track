import React from 'react';
import { View, Text, TouchableOpacity, TextInput, StyleSheet, Switch } from 'react-native';
import { Users } from 'lucide-react-native';
import { Colors, Sizing, Border } from '../../constants/theme';
import { useColorScheme } from '../../hooks/use-color-scheme';
import { TripMember } from '../../store/types';

export type SplitMode = 'equal' | 'custom';

interface SplitExpenseManagerProps {
  groupMembers: TripMember[];
  // Off for expenses nobody split (e.g. added before members existed), so that
  // editing them doesn't silently assign a payer and change everyone's balance.
  isSplitEnabled: boolean;
  onToggleSplitEnabled: (enabled: boolean) => void;
  selectedPayerId: string;
  selectedSplitMemberIds: string[];
  splitMode: SplitMode;
  customSplitAmounts: Record<string, string>;
  splitPreviewBaseAmount: number;
  customSplitTotalMinorUnits: number;
  customSplitDeltaMinorUnits: number;
  currencySymbol: string;
  onPayerChange: (memberId: string) => void;
  onToggleSplitMember: (memberId: string) => void;
  onSelectAllSplitMembers: () => void;
  onSplitModeChange: (mode: SplitMode) => void;
  onCustomSplitAmountChange: (memberId: string, value: string) => void;
  onAutoFillCustomSplit: () => void;
  disabled?: boolean;
}

export function SplitExpenseManager({
  groupMembers,
  isSplitEnabled,
  onToggleSplitEnabled,
  selectedPayerId,
  selectedSplitMemberIds,
  splitMode,
  customSplitAmounts,
  splitPreviewBaseAmount,
  customSplitTotalMinorUnits,
  customSplitDeltaMinorUnits,
  currencySymbol,
  onPayerChange,
  onToggleSplitMember,
  onSelectAllSplitMembers,
  onSplitModeChange,
  onCustomSplitAmountChange,
  onAutoFillCustomSplit,
  disabled = false,
}: SplitExpenseManagerProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];

  if (groupMembers.length === 0) {
    return null;
  }

  const perMemberSplitPreview =
    selectedSplitMemberIds.length > 0
      ? splitPreviewBaseAmount / selectedSplitMemberIds.length
      : 0;
  const customSplitTotal = customSplitTotalMinorUnits / 100;

  return (
    <View style={[styles.groupCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={styles.groupHeaderRow}>
        <View style={styles.groupHeaderTitleRow}>
          <Users size={16} color={theme.primaryText} />
          <Text style={[styles.groupHeaderTitle, { color: theme.text }]}>Split this expense</Text>
        </View>
        <Switch
          value={isSplitEnabled}
          onValueChange={onToggleSplitEnabled}
          disabled={disabled}
          trackColor={{ true: theme.primary, false: theme.border }}
          accessibilityLabel="Split this expense between members"
        />
      </View>

      {!isSplitEnabled ? (
        <Text style={[styles.groupHeaderSubtitle, { color: theme.textMuted }]}>
          {"Not split. It counts toward the trip total but not toward anyone's balance."}
        </Text>
      ) : (
      <>
      <Text style={[styles.groupFieldLabel, { color: theme.textMuted }]}>Paid by</Text>
      <View style={styles.groupMemberChips}>
        {groupMembers.map((member) => {
          const isSelected = selectedPayerId === member.id;

          return (
            <TouchableOpacity
              key={`payer-${member.id}`}
              style={[
                styles.groupMemberChip,
                {
                  backgroundColor: isSelected ? theme.primary : theme.primaryLight,
                  borderColor: isSelected ? theme.primary : `${theme.primary}33`,
                },
              ]}
              onPress={() => onPayerChange(member.id)}
              disabled={disabled}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`Paid by ${member.name}`}
            >
              <Text
                style={[
                  styles.groupMemberChipText,
                  { color: isSelected ? '#fff' : theme.primaryText },
                ]}
                numberOfLines={1}
              >
                {member.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.groupSplitHeaderRow}>
        <Text style={[styles.groupFieldLabel, { color: theme.textMuted }]}>Split between</Text>
        <TouchableOpacity onPress={onSelectAllSplitMembers} disabled={disabled}>
          <Text style={[styles.selectAllText, { color: theme.primaryText }]}>Select all</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.splitModeSwitch, { backgroundColor: theme.border }]}>
        <TouchableOpacity
          style={[styles.splitModeButton, splitMode === 'equal' && { backgroundColor: theme.primary }]}
          onPress={() => onSplitModeChange('equal')}
          disabled={disabled}
        >
          <Text style={[styles.splitModeButtonText, { color: splitMode === 'equal' ? '#fff' : theme.textMuted }]}>
            Equal
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.splitModeButton, splitMode === 'custom' && { backgroundColor: theme.primary }]}
          onPress={() => onSplitModeChange('custom')}
          disabled={disabled}
        >
          <Text style={[styles.splitModeButtonText, { color: splitMode === 'custom' ? '#fff' : theme.textMuted }]}>
            Custom
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.groupMemberChips}>
        {groupMembers.map((member) => {
          const isSelected = selectedSplitMemberIds.includes(member.id);

          return (
            <TouchableOpacity
              key={`split-${member.id}`}
              style={[
                styles.groupMemberChip,
                {
                  backgroundColor: isSelected ? theme.successSolid : theme.surface,
                  borderColor: isSelected ? theme.successSolid : theme.border,
                },
              ]}
              onPress={() => onToggleSplitMember(member.id)}
              disabled={disabled}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isSelected }}
              accessibilityLabel={`Split with ${member.name}`}
            >
              <Text style={[styles.groupMemberChipText, { color: isSelected ? '#fff' : theme.text }]} numberOfLines={1}>
                {member.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {splitMode === 'custom' ? (
        <View style={styles.customSplitSection}>
          <View style={styles.customSplitHeaderRow}>
            <Text style={[styles.customSplitTitle, { color: theme.text }]}>Custom amount per member</Text>
            <TouchableOpacity onPress={onAutoFillCustomSplit} disabled={disabled}>
              <Text style={[styles.selectAllText, { color: theme.primaryText }]}>Auto-fill equal</Text>
            </TouchableOpacity>
          </View>

          {selectedSplitMemberIds.map((memberId) => {
            const member = groupMembers.find((item) => item.id === memberId);
            if (!member) {
              return null;
            }

            return (
              <View
                key={`custom-split-${memberId}`}
                style={[styles.customSplitRow, { borderColor: theme.border, backgroundColor: theme.background }]}
              >
                <Text style={[styles.customSplitMemberName, { color: theme.text }]} numberOfLines={1}>
                  {member.name}
                </Text>
                <View style={styles.customSplitInputWrap}>
                  <Text style={[styles.customSplitCurrency, { color: theme.textMuted }]}>
                    {currencySymbol}
                  </Text>
                  <TextInput
                    value={customSplitAmounts[memberId] || ''}
                    onChangeText={(value) => onCustomSplitAmountChange(memberId, value)}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                    placeholderTextColor={theme.icon}
                    style={[styles.customSplitInput, { color: theme.text }]}
                    editable={!disabled}
                    accessibilityLabel={`${member.name}'s share`}
                  />
                </View>
              </View>
            );
          })}

          <View style={styles.customSplitSummaryRow}>
            <Text style={[styles.customSplitSummaryText, { color: theme.textMuted }]}>
              Assigned: {currencySymbol}
              {customSplitTotal.toFixed(2)}
            </Text>
            <Text style={[styles.customSplitSummaryText, { color: theme.textMuted }]}>
              Target: {currencySymbol}
              {splitPreviewBaseAmount.toFixed(2)}
            </Text>
          </View>

          <Text
            style={[
              styles.groupSplitHint,
              { color: customSplitDeltaMinorUnits === 0 ? theme.successText : theme.dangerText },
            ]}
          >
            {selectedSplitMemberIds.length === 0
              ? 'Select at least one member to split this expense.'
              : customSplitDeltaMinorUnits === 0
              ? 'Custom split total matches this expense.'
              : `${customSplitDeltaMinorUnits > 0 ? 'Add' : 'Reduce'} ${currencySymbol}${Math.abs(customSplitDeltaMinorUnits / 100).toFixed(2)} to match the expense.`}
          </Text>
        </View>
      ) : (
        <Text style={[styles.groupSplitHint, { color: theme.textMuted }]}>
          {selectedSplitMemberIds.length > 0
            ? `Each selected member share: ${currencySymbol}${perMemberSplitPreview.toFixed(2)}`
            : 'Select at least one member to split this expense.'}
        </Text>
      )}
      </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Shown under the folded "Group split" row in add-expense, which handles the spacing.
  groupCard: {
    padding: Sizing.md,
    borderRadius: Border.xl,
    borderWidth: 1,
  },
  groupHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Sizing.md,
  },
  groupHeaderTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Sizing.xs,
  },
  groupHeaderTitle: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0,
  },
  groupHeaderSubtitle: {
    fontSize: 11,
  },
  groupFieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: Sizing.sm,
    marginBottom: Sizing.sm,
  },
  groupSplitHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Sizing.md,
    marginBottom: Sizing.sm,
  },
  selectAllText: {
    fontSize: 12,
    fontWeight: '600',
  },
  groupMemberChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Sizing.sm,
  },
  groupMemberChip: {
    paddingHorizontal: Sizing.md,
    paddingVertical: 8,
    borderRadius: Border.pill,
    borderWidth: 1,
  },
  groupMemberChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  splitModeSwitch: {
    flexDirection: 'row',
    borderRadius: Border.md,
    padding: 2,
    marginBottom: Sizing.md,
  },
  splitModeButton: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: Border.sm - 2,
  },
  splitModeButtonText: {
    fontSize: 12,
    fontWeight: '600',
  },
  customSplitSection: {
    marginTop: Sizing.md,
  },
  customSplitHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Sizing.sm,
  },
  customSplitTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  customSplitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Sizing.xs,
    paddingHorizontal: Sizing.sm,
    marginBottom: Sizing.xs,
    borderRadius: Border.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  customSplitMemberName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
  },
  customSplitInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 100,
  },
  customSplitCurrency: {
    fontSize: 14,
    fontWeight: '600',
    marginRight: 4,
  },
  customSplitInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    padding: 0,
    textAlign: 'right',
  },
  customSplitSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Sizing.sm,
    paddingTop: Sizing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(150, 150, 150, 0.2)',
  },
  customSplitSummaryText: {
    fontSize: 12,
    fontWeight: '500',
  },
  groupSplitHint: {
    fontSize: 12,
    marginTop: Sizing.sm,
    lineHeight: 18,
  },
});
