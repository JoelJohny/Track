import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Input } from '../Input';
import { Border, Colors, Sizing } from '../../constants/theme';
import { useColorScheme } from '../../hooks/use-color-scheme';
import { getCurrencySymbol } from '../../utils/currency';

interface CurrencyConverterProps {
  baseCurrency: string;
  isMultiCurrency: boolean;
  localCurrency: string;
  localAmount: string;
  exchangeRate: string;
  convertedAmount: number | null;
  onToggleMultiCurrency: () => void;
  onLocalCurrencyChange: (text: string) => void;
  onLocalAmountChange: (text: string) => void;
  onExchangeRateChange: (text: string) => void;
  disabled?: boolean;
}

export function CurrencyConverter({
  baseCurrency,
  isMultiCurrency,
  localCurrency,
  localAmount,
  exchangeRate,
  convertedAmount,
  onToggleMultiCurrency,
  onLocalCurrencyChange,
  onLocalAmountChange,
  onExchangeRateChange,
  disabled = false,
}: CurrencyConverterProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];
  const currencySymbol = getCurrencySymbol(baseCurrency);

  return (
    <View style={{ marginTop: Sizing.xl }}>
      <TouchableOpacity
        onPress={onToggleMultiCurrency}
        disabled={disabled}
        style={{ flexDirection: 'row', alignItems: 'center', marginBottom: isMultiCurrency ? Sizing.sm : 0 }}
      >
        <Text style={{ color: theme.primaryText, fontWeight: '600' }}>
          {isMultiCurrency ? '- Remove foreign currency' : '+ Paid in a different currency?'}
        </Text>
      </TouchableOpacity>
      
      {isMultiCurrency && (
        <>
          <View style={{ flexDirection: 'row', gap: Sizing.sm }}>
            <View style={{ flex: 1 }}>
              <Input
                label="Currency"
                placeholder="EUR"
                value={localCurrency}
                onChangeText={onLocalCurrencyChange}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={3}
                editable={!disabled}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Input
                label="Amount"
                placeholder="0.00"
                value={localAmount}
                onChangeText={onLocalAmountChange}
                keyboardType="decimal-pad"
                editable={!disabled}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Input
                label={`Rate to ${baseCurrency}`}
                placeholder="1.0000"
                value={exchangeRate}
                onChangeText={onExchangeRateChange}
                keyboardType="decimal-pad"
                editable={!disabled}
              />
            </View>
          </View>
          <Text style={[styles.fxHint, { color: theme.textMuted }]}>
            How much 1 {localCurrency || 'local unit'} equals in {baseCurrency}.
          </Text>
          {convertedAmount !== null && (
            <Text style={[styles.fxPreview, { color: theme.primaryText }]}>
              Converted amount: {currencySymbol}{convertedAmount.toFixed(2)}
            </Text>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fxHint: {
    fontSize: 12,
    marginTop: Sizing.xs,
    marginLeft: 2,
  },
  fxPreview: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: Sizing.md,
    backgroundColor: 'rgba(14, 165, 233, 0.1)',
    paddingVertical: Sizing.sm,
    paddingHorizontal: Sizing.md,
    borderRadius: Border.md,
    overflow: 'hidden',
  },
});
