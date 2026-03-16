import React from 'react';
import { Alert, View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, Download, Globe, Palette, Smartphone, Moon, Sun, Upload } from 'lucide-react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';

import { Colors, Sizing, Border } from '../../constants/theme';
import { useColorScheme, useThemeContext } from '../../hooks/use-color-scheme';
import { useTripStore } from '../../store/useTripStore';
import { Card } from '../../components/Card';
import { CURRENCY_OPTIONS } from '../../utils/currency';
import {
    getTransferFileExtension,
    getTransferMimeType,
    parseTransferPayloadFromFile,
    serializeTransferPayload,
} from '../../utils/dataTransfer';
import type { DataImportMode } from '../../store/useTripStore';

const EXPORT_FILE_PREFIX = 'travel_tracker_export';

const buildTimestampSuffix = () => {
    return new Date().toISOString().replace(/[:.]/g, '-');
};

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
    const buildDataTransferPayload = useTripStore((state) => state.buildDataTransferPayload);
    const importDataTransferPayload = useTripStore((state) => state.importDataTransferPayload);

    const promptImportMode = () => {
        return new Promise<DataImportMode | null>((resolve) => {
            Alert.alert(
                'Import mode',
                'Choose how to apply imported data.',
                [
                    {
                        text: 'Cancel',
                        style: 'cancel',
                        onPress: () => resolve(null),
                    },
                    {
                        text: 'Merge',
                        onPress: () => resolve('merge'),
                    },
                    {
                        text: 'Replace',
                        style: 'destructive',
                        onPress: () => resolve('replace'),
                    },
                ]
            );
        });
    };

    const runExport = async (format: 'json' | 'csv') => {
        try {
            const exportPayload = buildDataTransferPayload();
            const content = serializeTransferPayload(exportPayload, format);
            const extension = getTransferFileExtension(format);
            const fileUri = `${FileSystem.cacheDirectory}${EXPORT_FILE_PREFIX}_${buildTimestampSuffix()}.${extension}`;

            await FileSystem.writeAsStringAsync(fileUri, content, {
                encoding: FileSystem.EncodingType.UTF8,
            });

            const canShare = await Sharing.isAvailableAsync();
            if (canShare) {
                await Sharing.shareAsync(fileUri, {
                    mimeType: getTransferMimeType(format),
                    dialogTitle: `Export Travel Tracker Data (${format.toUpperCase()})`,
                });
            } else {
                Alert.alert('Export Complete', 'File created, but sharing is not available on this device.');
            }
        } catch (error) {
            console.error(error);
            Alert.alert('Export Failed', 'An error occurred while exporting data.');
        }
    };

    const handleExport = () => {
        Alert.alert(
            'Export data',
            'Choose a format for backup or spreadsheet analysis.',
            [
                {
                    text: 'Cancel',
                    style: 'cancel',
                },
                {
                    text: 'Export JSON',
                    onPress: () => {
                        void runExport('json');
                    },
                },
                {
                    text: 'Export CSV',
                    onPress: () => {
                        void runExport('csv');
                    },
                },
            ]
        );
    };

    const handleImport = async () => {
        try {
            const selection = await DocumentPicker.getDocumentAsync({
                type: ['application/json', 'text/csv', 'text/plain'],
                copyToCacheDirectory: true,
                multiple: false,
            });

            if (selection.canceled || selection.assets.length === 0) {
                return;
            }

            const pickedAsset = selection.assets[0];
            const fileName = pickedAsset.name || 'import-file';
            const fileContent = await FileSystem.readAsStringAsync(pickedAsset.uri, {
                encoding: FileSystem.EncodingType.UTF8,
            });
            const parsedFile = parseTransferPayloadFromFile(fileName, fileContent);
            const importMode = await promptImportMode();

            if (!importMode) {
                return;
            }

            const result = importDataTransferPayload(parsedFile.payload, importMode);
            if (!result) {
                Alert.alert('Import Failed', 'The selected file does not contain importable trip data.');
                return;
            }

            const totalImported =
                result.importedTrips
                + result.importedExpenses
                + result.importedExpenseTemplates
                + result.importedCategories;

            if (result.mode === 'merge' && totalImported === 0) {
                Alert.alert('Import Complete', 'No new records were added from this file.');
                return;
            }

            const summary = result.mode === 'replace'
                ? `Imported ${result.importedTrips} trips, ${result.importedExpenses} expenses, ${result.importedCategories} categories, and ${result.importedExpenseTemplates} templates from ${parsedFile.format.toUpperCase()}.`
                : `Added ${result.importedTrips} trips, ${result.importedExpenses} expenses, ${result.importedCategories} categories, and ${result.importedExpenseTemplates} templates from ${parsedFile.format.toUpperCase()}.`;

            Alert.alert('Import Complete', summary);
        } catch (error) {
            console.error(error);
            Alert.alert('Import Failed', 'Could not read or parse this file. Use a TripTrack JSON or CSV export.');
        }
    };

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

                <Card style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={[styles.iconCircle, { backgroundColor: theme.primaryLight }]}>
                            <Download color={theme.primary} size={20} />
                        </View>
                        <View>
                            <Text style={[styles.sectionTitle, { color: theme.text }]}>Data Backup & Restore</Text>
                            <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>Export JSON/CSV and import snapshots later.</Text>
                        </View>
                    </View>

                    <View style={styles.dataActions}>
                        <TouchableOpacity
                            style={[styles.exportBtn, { backgroundColor: theme.primaryLight, borderColor: theme.primary, borderWidth: 1 }]}
                            activeOpacity={0.8}
                            onPress={handleExport}
                        >
                            <Download color={theme.primary} size={18} style={{ marginRight: 8 }} />
                            <Text style={[styles.exportBtnText, { color: theme.primary }]}>Export JSON / CSV</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.exportBtn, { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1 }]}
                            activeOpacity={0.8}
                            onPress={() => {
                                void handleImport();
                            }}
                        >
                            <Upload color={theme.text} size={18} style={{ marginRight: 8 }} />
                            <Text style={[styles.exportBtnText, { color: theme.text }]}>Import From File</Text>
                        </TouchableOpacity>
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
    dataActions: {
        gap: Sizing.sm,
        marginTop: Sizing.sm,
    },
    exportBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
        borderRadius: Border.md,
    },
    exportBtnText: {
        fontSize: 14,
        fontWeight: '600',
    },
});