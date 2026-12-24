import React from 'react';
import { View, Text, TouchableOpacity, TextInput, StyleSheet } from 'react-native';
import { Check } from 'lucide-react-native';
import { Colors, Sizing, Border, Type } from '../../constants/theme';
import { useColorScheme } from '../../hooks/use-color-scheme';
import { ExpenseSplitShare, TripMember } from '../../store/types';

export type SplitMode = 'equal' | 'custom';

// Splits in cents; the first members get the leftover cents, so the shares always add up.
export const buildEqualSplitShares = (totalAmount: number, memberIds: string[]): ExpenseSplitShare[] => {
  const uniqueMemberIds = Array.from(new Set(memberIds));
  if (!Number.isFinite(totalAmount) || totalAmount <= 0 || uniqueMemberIds.length === 0) {
    return [];
  }

  const totalMinorUnits = Math.round(totalAmount * 100);
  const baseShare = Math.floor(totalMinorUnits / uniqueMemberIds.length);
  const remainder = totalMinorUnits - baseShare * uniqueMemberIds.length;

  return uniqueMemberIds.map((memberId, index) => ({
    memberId,
    amount: (baseShare + (index < remainder ? 1 : 0)) / 100,
  }));
};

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
  customSplitDeltaMinorUnits: number;
  currencySymbol: string;
  onPayerChange: (memberId: string) => void;
  onToggleSplitMember: (memberId: string) => void;
  onSplitModeChange: (mode: SplitMode) => void;
  onCustomSplitAmountChange: (memberId: string, value: string) => void;
  disabled?: boolean;
}

// Two plain questions: who paid, and who shares it (with each person's share on their row).
export function SplitExpenseManager({
  groupMembers,
  isSplitEnabled,
  onToggleSplitEnabled,
  selectedPayerId,
  selectedSplitMemberIds,
  splitMode,
  customSplitAmounts,
  splitPreviewBaseAmount,
  customSplitDeltaMinorUnits,
  currencySymbol,
  onPayerChange,
  onToggleSplitMember,
  onSplitModeChange,
  onCustomSplitAmountChange,
  disabled = false,
}: SplitExpenseManagerProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];

  if (groupMembers.length === 0) {
    return null;
  }

  const cardStyle = [styles.card, { backgroundColor: theme.surface, borderColor: theme.border }];

  if (!isSplitEnabled) {
    return (
      <View style={cardStyle}>
        <Text style={[styles.note, { color: theme.textMuted }]}>
          {"Not split. It counts toward the trip total but not toward anyone's balance."}
        </Text>
        <TouchableOpacity onPress={() => onToggleSplitEnabled(true)} disabled={disabled} hitSlop={8} style={styles.link}>
          <Text style={[styles.linkText, { color: theme.primaryText }]}>Split it</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const isCustom = splitMode === 'custom';
  const equalShareById = new Map(
    buildEqualSplitShares(splitPreviewBaseAmount, selectedSplitMemberIds).map((share) => [share.memberId, share.amount])
  );
  const formatShare = (value: number) => `${currencySymbol}${value.toFixed(2)}`;
  const difference = Math.abs(customSplitDeltaMinorUnits) / 100;
  const customStatus = customSplitDeltaMinorUnits === 0
    ? `Adds up to ${formatShare(splitPreviewBaseAmount)}`
    : customSplitDeltaMinorUnits > 0
      ? `${formatShare(difference)} left to assign`
      : `${formatShare(difference)} too much`;

  return (
    <View style={cardStyle}>
      <Text style={[styles.question, { color: theme.text }]}>Who paid?</Text>
      <View style={styles.payerChips}>
        {groupMembers.map((member) => {
          const isSelected = selectedPayerId === member.id;
          return (
            <TouchableOpacity
              key={`payer-${member.id}`}
              style={[
                styles.payerChip,
                { backgroundColor: isSelected ? theme.primary : 'transparent', borderColor: isSelected ? theme.primary : theme.border },
              ]}
              onPress={() => onPayerChange(member.id)}
              disabled={disabled}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${member.name} paid`}
            >
              <Text style={[styles.payerChipText, { color: isSelected ? '#fff' : theme.text }]} numberOfLines={1}>
                {member.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={[styles.question, styles.secondQuestion, { color: theme.text }]}>Who shares it?</Text>
      {groupMembers.map((member, index) => {
        const isIncluded = selectedSplitMemberIds.includes(member.id);
        return (
          <View
            key={`share-${member.id}`}
            style={[styles.shareRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.divider }]}
          >
            <TouchableOpacity
              style={styles.shareToggle}
              onPress={() => onToggleSplitMember(member.id)}
              disabled={disabled}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isIncluded }}
              accessibilityLabel={`${member.name} shares this expense`}
            >
              <View style={[styles.checkbox, { borderColor: isIncluded ? theme.primary : theme.border, backgroundColor: isIncluded ? theme.primary : 'transparent' }]}>
                {isIncluded && <Check size={14} color="#fff" />}
              </View>
              <Text style={[styles.memberName, { color: theme.text }]} numberOfLines={1}>{member.name}</Text>
            </TouchableOpacity>

            {!isIncluded ? (
              <Text style={[styles.shareAmount, { color: theme.textMuted }]}>Not sharing</Text>
            ) : isCustom ? (
              <View style={[styles.shareInputWrap, { borderColor: theme.border }]}>
                <Text style={[styles.shareSymbol, { color: theme.textMuted }]}>{currencySymbol}</Text>
                <TextInput
                  value={customSplitAmounts[member.id] || ''}
                  onChangeText={(value) => onCustomSplitAmountChange(member.id, value)}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  placeholderTextColor={theme.icon}
                  style={[styles.shareInput, { color: theme.text }]}
                  editable={!disabled}
                  accessibilityLabel={`${member.name}'s share`}
                />
              </View>
            ) : (
              <Text style={[styles.shareAmount, { color: theme.text }]}>{formatShare(equalShareById.get(member.id) ?? 0)}</Text>
            )}
          </View>
        );
      })}

      {isCustom && (
        <Text style={[styles.note, { color: customSplitDeltaMinorUnits === 0 ? theme.successText : theme.dangerText }]}>
          {customStatus}
        </Text>
      )}

      <View style={styles.links}>
        <TouchableOpacity onPress={() => onSplitModeChange(isCustom ? 'equal' : 'custom')} disabled={disabled} hitSlop={8} style={styles.link}>
          <Text style={[styles.linkText, { color: theme.primaryText }]}>{isCustom ? 'Split equally' : 'Enter amounts yourself'}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => onToggleSplitEnabled(false)} disabled={disabled} hitSlop={8} style={styles.link}>
          <Text style={[styles.linkText, { color: theme.textMuted }]}>{"Don't split"}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Shown under the folded "Group split" row in add-expense, which handles the spacing.
  card: {
    padding: Sizing.md,
    borderRadius: Border.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  question: {
    ...Type.secondary,
    fontWeight: '600',
    marginBottom: Sizing.sm,
  },
  secondQuestion: {
    marginTop: Sizing.lg,
    marginBottom: 0,
  },
  payerChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Sizing.sm,
  },
  payerChip: {
    paddingHorizontal: Sizing.md,
    paddingVertical: Sizing.sm,
    borderRadius: Border.pill,
    borderWidth: 1,
    maxWidth: '100%',
  },
  payerChipText: {
    ...Type.secondary,
    fontWeight: '600',
  },
  shareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    gap: Sizing.sm,
  },
  shareToggle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Sizing.sm,
    paddingVertical: Sizing.sm,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  memberName: {
    ...Type.body,
    flexShrink: 1,
  },
  shareAmount: {
    ...Type.secondary,
    fontVariant: ['tabular-nums'],
  },
  shareInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 110,
    height: 36,
    paddingHorizontal: Sizing.sm,
    borderRadius: Border.sm,
    borderWidth: 1,
  },
  shareSymbol: {
    ...Type.secondary,
    marginRight: 2,
  },
  shareInput: {
    ...Type.body,
    flex: 1,
    padding: 0,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  note: {
    ...Type.secondary,
    marginTop: Sizing.sm,
  },
  links: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Sizing.md,
  },
  link: {
    paddingVertical: Sizing.xs,
  },
  linkText: {
    ...Type.secondary,
    fontWeight: '600',
  },
});
