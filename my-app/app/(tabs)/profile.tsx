import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, Globe, Palette, Smartphone, Moon, Sun } from 'lucide-react-native';

import { Colors, Sizing, Border } from '../../constants/theme';
import { useColorScheme, useThemeContext } from '../../hooks/use-color-scheme';
import { useTripStore } from '../../store/useTripStore';
import { Card } from '../../components/Card';
import { CURRENCY_OPTIONS } from '../../utils/currency';

const THEME_OPTIONS = [
    {
        id: 'system',
        label: 'System',
        description: 'Follow your device appearance setting.',
        icon: Smartphone,
    },
    {
        id: 'light',
        label: 'Light',
        description: 'Use the light theme everywhere.',
        icon: Sun,
    },
    {
        id: 'dark',
        label: 'Dark',
        description: 'Use the dark theme everywhere.',
        icon: Moon,
    },
] as const;

export default function ProfileTab() {
    const colorScheme = useColorScheme() ?? 'light';
    const theme = Colors[colorScheme];
    const { mode: themeMode, setTheme } = useThemeContext();

    const currency = useTripStore((state) => state.currency);
    const setCurrency = useTripStore((state) => state.setCurrency);

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
            <View style={styles.header}>
                <Text style={[styles.headerTitle, { color: theme.text }]}>Account Settings</Text>
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                <Card style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={[styles.iconCircle, { backgroundColor: theme.primaryLight }]}>
                            <Palette color={theme.primary} size={20} />
                        </View>
                        <View>
                            <Text style={[styles.sectionTitle, { color: theme.text }]}>Theme</Text>
                            <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>Persisted app appearance preference.</Text>
                        </View>
                    </View>

                    <View style={styles.currencyList}>
                        {THEME_OPTIONS.map((option) => {
                            const isSelected = option.id === themeMode;
                            const Icon = option.icon;

                            return (
                                <TouchableOpacity
                                    key={option.id}
                                    style={[
                                        styles.currencyRow,
                                        {
                                            backgroundColor: isSelected ? theme.primaryLight : theme.surface,
                                            borderColor: isSelected ? theme.primary : theme.border,
                                        },
                                    ]}
                                    onPress={() => setTheme(option.id)}
                                    activeOpacity={0.85}
                                >
                                    <View style={styles.currencyInfo}>
                                        <View style={styles.themeTitleRow}>
                                            <Icon color={isSelected ? theme.primary : theme.icon} size={16} />
                                            <Text style={[styles.currencyCode, { color: theme.text }]}>{option.label}</Text>
                                        </View>
                                        <Text style={[styles.currencyLabel, { color: theme.textMuted }]}>{option.description}</Text>
                                    </View>

                                    {isSelected && (
                                        <View style={[styles.selectedCircle, { backgroundColor: theme.primary }]}>
                                            <Check color="#fff" size={14} strokeWidth={3} />
                                        </View>
                                    )}
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </Card>

                <Card style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={[styles.iconCircle, { backgroundColor: theme.primaryLight }]}>
                            <Globe color={theme.primary} size={20} />
                        </View>
                        <View>
                            <Text style={[styles.sectionTitle, { color: theme.text }]}>Default Currency</Text>
                            <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>Used across trips, stats, and activity amounts.</Text>
                        </View>
                    </View>

                    <View style={styles.currencyList}>
                        {CURRENCY_OPTIONS.map((option) => {
                            const isSelected = option.code === currency;

                            return (
                                <TouchableOpacity
                                    key={option.code}
                                    style={[
                                        styles.currencyRow,
                                        {
                                            backgroundColor: isSelected ? theme.primaryLight : theme.surface,
                                            borderColor: isSelected ? theme.primary : theme.border,
                                        },
                                    ]}
                                    onPress={() => setCurrency(option.code)}
                                    activeOpacity={0.85}
                                >
                                    <View style={styles.currencyInfo}>
                                        <Text style={[styles.currencyCode, { color: theme.text }]}>{option.code}</Text>
                                        <Text style={[styles.currencyLabel, { color: theme.textMuted }]}>{option.label}</Text>
                                    </View>

                                    <View style={styles.currencyRight}>
                                        <Text style={[styles.currencySymbol, { color: theme.text }]}>{option.symbol}</Text>
                                        {isSelected && (
                                            <View style={[styles.selectedCircle, { backgroundColor: theme.primary }]}>
                                                <Check color="#fff" size={14} strokeWidth={3} />
                                            </View>
                                        )}
                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </Card>

                <View style={{ height: 100 }} />
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        paddingHorizontal: Sizing.xl,
        paddingVertical: Sizing.md,
    },
    headerTitle: {
        fontSize: 24,
        fontWeight: '700',
    },
    scrollContent: {
        paddingHorizontal: Sizing.lg,
        paddingTop: Sizing.sm,
        gap: Sizing.md,
    },
    sectionCard: {
        gap: Sizing.lg,
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Sizing.md,
    },
    iconCircle: {
        width: 40,
        height: 40,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '700',
        marginBottom: 2,
    },
    sectionSubtitle: {
        fontSize: 13,
    },
    currencyList: {
        gap: Sizing.sm,
    },
    currencyRow: {
        borderWidth: 1,
        borderRadius: Border.md,
        paddingVertical: Sizing.md,
        paddingHorizontal: Sizing.md,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    currencyInfo: {
        gap: 2,
    },
    themeTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Sizing.xs,
    },
    currencyCode: {
        fontSize: 16,
        fontWeight: '700',
    },
    currencyLabel: {
        fontSize: 12,
    },
    currencyRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Sizing.md,
    },
    currencySymbol: {
        fontSize: 16,
        fontWeight: '600',
    },
    selectedCircle: {
        width: 24,
        height: 24,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
});