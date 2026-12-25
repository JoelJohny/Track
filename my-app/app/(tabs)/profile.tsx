import React, { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Modal, Platform, Pressable, View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, ChevronRight, Download, RefreshCw, Smartphone, Moon, Star, Sun, Upload, X } from 'lucide-react-native';
import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import * as Updates from 'expo-updates';

import { Colors, Sizing, Border, Type } from '../../constants/theme';
import { areUpdatesSupported, checkAndFetchUpdate, promptToRestartForUpdate } from '../../hooks/use-app-updates';
import { useColorScheme, useThemeContext } from '../../hooks/use-color-scheme';
import { useFloatingTabBar } from '../../hooks/use-floating-tab-bar';
import { useTripStore } from '../../store/useTripStore';
import { previewImportPayload } from '../../store/migration';
import { Card } from '../../components/Card';
import { CURRENCY_OPTIONS } from '../../utils/currency';
import {
    CSV_IMPORT_LIMITATION,
    DataTransferFormat,
    getTransferFileExtension,
    getTransferMimeType,
    parseTransferPayloadFromFile,
    serializeTransferPayload,
    serializeTransferPayloadToJson,
} from '../../utils/dataTransfer';
import { collectStoredFileUris, countMissingLocalFiles } from '../../utils/files';
import { PLAY_STORE_URL } from '../../utils/review';
import type { DataImportMode, DataImportResult, DataImportSummary } from '../../store/types';

const EXPORT_FILE_PREFIX = 'jetsum_export';
const SAFETY_BACKUP_PREFIX = 'before-replace_';
const SAFETY_BACKUPS_TO_KEEP = 5;

const buildTimestampSuffix = () => {
    return new Date().toISOString().replace(/[:.]/g, '-');
};

const plural = (count: number, noun: string, pluralNoun = `${noun}s`) => {
    return `${count} ${count === 1 ? noun : pluralNoun}`;
};

const askConfirmation = (title: string, message: string, confirmText: string, destructive = false) => {
    return new Promise<boolean>((resolve) => {
        Alert.alert(title, message, [
            { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
            { text: confirmText, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
        ], { cancelable: true, onDismiss: () => resolve(false) });
    });
};

const describeSummary = (summary: DataImportSummary) => {
    return `${plural(summary.trips, 'trip')}, ${plural(summary.expenses, 'expense')} and ${plural(summary.settlements, 'settlement')}`;
};

const describeResult = (result: DataImportResult) => {
    const parts = [
        plural(result.importedTrips, 'trip'),
        plural(result.importedExpenses, 'expense'),
        plural(result.importedMembers, 'member'),
        plural(result.importedSettlements, 'settlement'),
        plural(result.importedCategories, 'category', 'categories'),
    ];

    return parts.join(', ');
};

// Written before a Replace import so the user's previous data can be recovered.
const saveSafetyBackup = async (content: string) => {
    if (!FileSystem.documentDirectory) {
        throw new Error('Local storage is not available.');
    }

    const directoryUri = `${FileSystem.documentDirectory}backups/`;
    const info = await FileSystem.getInfoAsync(directoryUri);
    if (!info.exists) {
        await FileSystem.makeDirectoryAsync(directoryUri, { intermediates: true });
    }

    const backupUri = `${directoryUri}${SAFETY_BACKUP_PREFIX}${buildTimestampSuffix()}.json`;
    await FileSystem.writeAsStringAsync(backupUri, content, { encoding: FileSystem.EncodingType.UTF8 });

    const existing = (await FileSystem.readDirectoryAsync(directoryUri))
        .filter((name) => name.startsWith(SAFETY_BACKUP_PREFIX))
        .sort();
    for (const name of existing.slice(0, -SAFETY_BACKUPS_TO_KEEP)) {
        await FileSystem.deleteAsync(`${directoryUri}${name}`, { idempotent: true }).catch(() => undefined);
    }

    return backupUri;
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
    const { clearance: tabBarClearance } = useFloatingTabBar();
    const theme = Colors[colorScheme];
    const { mode: themeMode, setTheme } = useThemeContext();

    const currency = useTripStore((state) => state.currency);
    const tripCount = useTripStore((state) => state.trips.length);
    const setCurrency = useTripStore((state) => state.setCurrency);
    const buildDataTransferPayload = useTripStore((state) => state.buildDataTransferPayload);
    const importDataTransferPayload = useTripStore((state) => state.importDataTransferPayload);
    const [isCurrencySheetOpen, setIsCurrencySheetOpen] = useState(false);
    const currentCurrencyLabel = CURRENCY_OPTIONS.find((option) => option.code === currency)?.label;
    const { currentlyRunning, isUpdatePending } = Updates.useUpdates();
    const [isCheckingForUpdate, setIsCheckingForUpdate] = useState(false);

    const appVersion = Constants.expoConfig?.version || 'unknown';
    const updateStatusText = !areUpdatesSupported
        ? 'Updates are off in development and on the web.'
        : currentlyRunning.isEmbeddedLaunch
            ? 'Running the version built into this install.'
            : `Running an update from ${currentlyRunning.createdAt ? currentlyRunning.createdAt.toLocaleString() : 'an unknown date'}.`;
    const updateDetailText = areUpdatesSupported
        ? `Channel ${currentlyRunning.channel || 'none'} · runtime ${currentlyRunning.runtimeVersion || 'unknown'}`
        : null;

    const handleCheckForUpdates = async () => {
        if (isUpdatePending) {
            promptToRestartForUpdate();
            return;
        }

        setIsCheckingForUpdate(true);
        const outcome = await checkAndFetchUpdate();
        setIsCheckingForUpdate(false);

        switch (outcome) {
            case 'ready':
                promptToRestartForUpdate();
                break;
            case 'up-to-date':
                Alert.alert('Up to date', 'You already have the latest version.');
                break;
            case 'unsupported':
                Alert.alert('Updates unavailable', 'Over-the-air updates only work in an installed build, not in development or on the web.');
                break;
            case 'failed':
            default:
                Alert.alert("Couldn't check for updates", 'Check your internet connection and try again.');
                break;
        }
    };

    // onChanged runs once the currency is set (or already was), so the sheet stays
    // open behind the confirmation and closes only after a switch.
    const handleCurrencyChange = (nextCurrency: string, onChanged?: () => void) => {
        if (nextCurrency === currency) {
            onChanged?.();
            return;
        }

        if (tripCount === 0) {
            setCurrency(nextCurrency);
            onChanged?.();
            return;
        }

        // There are no exchange rates offline, so stored amounts can't be converted.
        Alert.alert(
            `Switch to ${nextCurrency}?`,
            `Existing budgets and expenses are not converted. A ${currency} 100 expense will show as ${nextCurrency} 100.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Switch',
                    onPress: () => {
                        setCurrency(nextCurrency);
                        onChanged?.();
                    },
                },
            ]
        );
    };

    const promptImportMode = (format: DataTransferFormat, summary: DataImportSummary) => {
        return new Promise<DataImportMode | null>((resolve) => {
            const contents = `This file has ${describeSummary(summary)}.`;

            // CSV can't carry group data, so replacing with it would erase members,
            // splits and settlements. Only adding from it is safe.
            if (format === 'csv' || summary.trips === 0) {
                Alert.alert(
                    'Import data',
                    `${contents}\n\nIts records will be added to your existing data.${format === 'csv' ? ` ${CSV_IMPORT_LIMITATION}` : ''}`,
                    [
                        { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
                        { text: 'Add to my data', onPress: () => resolve('merge') },
                    ],
                    { cancelable: true, onDismiss: () => resolve(null) }
                );
                return;
            }

            Alert.alert(
                'Import data',
                `${contents}\n\nMerge adds its records to your data. Replace deletes your current data and restores this file.`,
                [
                    { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
                    { text: 'Merge', onPress: () => resolve('merge') },
                    { text: 'Replace', style: 'destructive', onPress: () => resolve('replace') },
                ],
                { cancelable: true, onDismiss: () => resolve(null) }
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
                    dialogTitle: `Export Jetsum data (${format.toUpperCase()})`,
                });
            } else {
                Alert.alert('Export complete', 'File created, but sharing is not available on this device.');
            }
        } catch (error) {
            console.error(error);
            Alert.alert('Export failed', "The export file couldn't be created. Try again.");
        }
    };

    const handleExport = () => {
        Alert.alert(
            'Export data',
            `JSON is a complete backup you can restore later. CSV is for spreadsheets: ${CSV_IMPORT_LIMITATION.charAt(0).toLowerCase()}${CSV_IMPORT_LIMITATION.slice(1)}`,
            [
                {
                    text: 'Cancel',
                    style: 'cancel',
                },
                {
                    text: 'JSON backup',
                    onPress: () => {
                        void runExport('json');
                    },
                },
                {
                    text: 'CSV spreadsheet',
                    onPress: () => {
                        void runExport('csv');
                    },
                },
            ]
        );
    };

    const handleImport = async () => {
        try {
            // Accept any file and validate the contents instead: providers label
            // CSV/JSON with many MIME types, and a narrow filter greys out real backups.
            const selection = await DocumentPicker.getDocumentAsync({
                type: '*/*',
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

            let parsedFile: ReturnType<typeof parseTransferPayloadFromFile>;
            try {
                parsedFile = parseTransferPayloadFromFile(fileName, fileContent);
            } catch (error) {
                const reason = error instanceof Error ? error.message : 'The file could not be read.';
                Alert.alert('Import failed', `${reason} Choose a Jetsum JSON or CSV export.`);
                return;
            }

            const preview = previewImportPayload(parsedFile.payload);
            if (preview.error !== undefined) {
                Alert.alert('Import failed', `${preview.error} Choose a Jetsum JSON or CSV export.`);
                return;
            }

            const importMode = await promptImportMode(parsedFile.format, preview.summary);
            if (!importMode) {
                return;
            }

            if (importMode === 'merge' && preview.summary.trips > 0 && preview.summary.currency !== currency) {
                const proceed = await askConfirmation(
                    'Different currency',
                    `This file's amounts are in ${preview.summary.currency}, but the app uses ${currency}. They will be added as ${currency} amounts without conversion.`,
                    'Add anyway'
                );
                if (!proceed) {
                    return;
                }
            }

            let backupUri: string | null = null;
            if (importMode === 'replace') {
                const current = useTripStore.getState();
                const proceed = await askConfirmation(
                    'Replace all data?',
                    `Your ${plural(current.trips.length, 'trip')} and ${plural(current.expenses.length, 'expense')} will be deleted and replaced with this file's ${describeSummary(preview.summary)}. A copy of your current data is saved first.`,
                    'Replace',
                    true
                );
                if (!proceed) {
                    return;
                }

                try {
                    backupUri = await saveSafetyBackup(serializeTransferPayloadToJson(buildDataTransferPayload()));
                } catch (error) {
                    console.error(error);
                    Alert.alert('Import cancelled', 'Your current data could not be backed up, so nothing was replaced.');
                    return;
                }
            }

            const result = importDataTransferPayload(parsedFile.payload, importMode);
            if (!result) {
                Alert.alert('Import failed', 'The selected file does not contain importable trip data.');
                return;
            }

            const totalImported =
                result.importedTrips
                + result.importedExpenses
                + result.importedCategories
                + result.importedMembers
                + result.importedSettlements;

            if (result.mode === 'merge' && totalImported === 0) {
                Alert.alert('Import complete', 'Everything in this file is already in the app. Nothing was added.');
                return;
            }

            // Backups hold file paths, not the files, so receipts and covers from
            // another device can't come along.
            const { trips, expenses } = useTripStore.getState();
            const missingFiles = await countMissingLocalFiles(collectStoredFileUris({ trips, expenses }));
            const missingNote = missingFiles > 0
                ? `\n\n${plural(missingFiles, 'attachment or cover image')} could not be found on this device.`
                : '';
            const verb = result.mode === 'replace' ? 'Restored' : 'Added';
            const message = `${verb} ${describeResult(result)} from ${parsedFile.format.toUpperCase()}.${missingNote}`;

            if (backupUri) {
                const savedBackupUri = backupUri;
                Alert.alert('Import complete', `${message}\n\nYour previous data was saved as a backup.`, [
                    { text: 'OK' },
                    {
                        text: 'Share previous data',
                        onPress: () => {
                            Sharing.shareAsync(savedBackupUri, { mimeType: 'application/json' }).catch(() => undefined);
                        },
                    },
                ]);
                return;
            }

            Alert.alert('Import complete', message);
        } catch (error) {
            console.error(error);
            Alert.alert('Import failed', 'Could not read or parse this file. Use a Jetsum JSON or CSV export.');
        }
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
            <View style={styles.header}>
                <Text style={[styles.headerTitle, { color: theme.text }]}>Settings</Text>
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                <Card style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View>
                            <Text style={[styles.sectionTitle, { color: theme.text }]}>Theme</Text>
                            <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>Match your phone, or stay light or dark.</Text>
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
                                            backgroundColor: isSelected ? theme.primaryLight : 'transparent',
                                        },
                                    ]}
                                    onPress={() => setTheme(option.id)}
                                    activeOpacity={0.85}
                                    accessibilityRole="radio"
                                    accessibilityState={{ selected: isSelected }}
                                    accessibilityLabel={`${option.label} theme`}
                                >
                                    <View style={styles.currencyInfo}>
                                        <View style={styles.themeTitleRow}>
                                            <Icon color={isSelected ? theme.primaryText : theme.icon} size={16} />
                                            <Text style={[styles.currencyCode, { color: theme.text }]}>{option.label}</Text>
                                        </View>
                                        <Text style={[styles.currencyLabel, { color: theme.textMuted }]}>{option.description}</Text>
                                    </View>

                                    {isSelected && (
                                        <View style={[styles.selectedCircle, { backgroundColor: theme.primary }]}>
                                            <Check color="#fff" size={14} />
                                        </View>
                                    )}
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </Card>

                <Card>
                    <TouchableOpacity
                        style={styles.sectionHeader}
                        onPress={() => setIsCurrencySheetOpen(true)}
                        activeOpacity={0.85}
                        accessibilityRole="button"
                        accessibilityLabel={`Currency, ${currency}. Change currency`}
                    >
                        <View style={styles.sectionHeaderText}>
                            <Text style={[styles.sectionTitle, { color: theme.text }]}>Currency</Text>
                            <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>
                                {currentCurrencyLabel ? `${currentCurrencyLabel} · ` : ''}used across all trips
                            </Text>
                        </View>
                        <View style={styles.currencyValue}>
                            <Text style={[styles.currencyCode, { color: theme.text }]}>{currency}</Text>
                            <ChevronRight color={theme.icon} size={20} />
                        </View>
                    </TouchableOpacity>
                </Card>

                <Card style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View>
                            <Text style={[styles.sectionTitle, { color: theme.text }]}>Data backup & restore</Text>
                            <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>JSON is a full backup; CSV is for spreadsheets.</Text>
                        </View>
                    </View>

                    <View style={styles.dataActions}>
                        <TouchableOpacity
                            style={[styles.exportBtn, { backgroundColor: theme.primaryLight, borderColor: theme.primary, borderWidth: 1 }]}
                            activeOpacity={0.8}
                            onPress={handleExport}
                        >
                            <Download color={theme.primaryText} size={20} style={{ marginRight: 8 }} />
                            <Text style={[styles.exportBtnText, { color: theme.primaryText }]}>Export JSON / CSV</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.exportBtn, { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1 }]}
                            activeOpacity={0.8}
                            onPress={() => {
                                void handleImport();
                            }}
                        >
                            <Upload color={theme.text} size={20} style={{ marginRight: 8 }} />
                            <Text style={[styles.exportBtnText, { color: theme.text }]}>Import from file</Text>
                        </TouchableOpacity>
                    </View>
                </Card>

                <Card style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.sectionHeaderText}>
                            <Text style={[styles.sectionTitle, { color: theme.text }]}>App updates</Text>
                            <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>Version {appVersion}. {updateStatusText}</Text>
                            {updateDetailText && (
                                <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>{updateDetailText}</Text>
                            )}
                        </View>
                    </View>

                    <TouchableOpacity
                        style={[styles.exportBtn, { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1 }]}
                        activeOpacity={0.8}
                        disabled={isCheckingForUpdate}
                        onPress={() => {
                            void handleCheckForUpdates();
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={isUpdatePending ? 'Restart to apply the downloaded update' : 'Check for updates'}
                    >
                        {isCheckingForUpdate ? (
                            <ActivityIndicator color={theme.text} style={{ marginRight: 8 }} />
                        ) : (
                            <RefreshCw color={theme.text} size={20} style={{ marginRight: 8 }} />
                        )}
                        <Text style={[styles.exportBtnText, { color: theme.text }]}>
                            {isUpdatePending ? 'Restart to update' : isCheckingForUpdate ? 'Checking…' : 'Check for updates'}
                        </Text>
                    </TouchableOpacity>
                </Card>

                {/* Opens the Play listing; the in-app review dialog is only shown after success moments. */}
                {Platform.OS === 'android' && (
                    <Card style={styles.sectionCard}>
                        <TouchableOpacity
                            style={styles.sectionHeader}
                            activeOpacity={0.85}
                            onPress={() => {
                                void Linking.openURL(PLAY_STORE_URL);
                            }}
                            accessibilityRole="link"
                        >
                            <View style={styles.sectionHeaderText}>
                                <Text style={[styles.sectionTitle, { color: theme.text }]}>Rate Jetsum</Text>
                                <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>A review on Google Play helps other travelers find it.</Text>
                            </View>
                            <Star color={theme.icon} size={20} />
                        </TouchableOpacity>
                    </Card>
                )}

                <View style={{ height: tabBarClearance }} />
            </ScrollView>

            <Modal
                visible={isCurrencySheetOpen}
                animationType="slide"
                transparent
                onRequestClose={() => setIsCurrencySheetOpen(false)}
            >
                <View style={styles.sheetOverlay}>
                    <Pressable style={StyleSheet.absoluteFill} onPress={() => setIsCurrencySheetOpen(false)} accessible={false} />
                    <SafeAreaView edges={['bottom']} style={[styles.sheet, { backgroundColor: theme.surface }]}>
                        <View style={styles.sheetHeader}>
                            <View style={styles.sectionHeaderText}>
                                <Text style={[styles.sectionTitle, { color: theme.text }]}>Currency</Text>
                                <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>Used across trips, stats, and activity amounts.</Text>
                            </View>
                            <TouchableOpacity
                                style={[styles.sheetCloseButton, { backgroundColor: theme.primaryLight }]}
                                onPress={() => setIsCurrencySheetOpen(false)}
                                accessibilityRole="button"
                                accessibilityLabel="Close currency list"
                            >
                                <X size={16} color={theme.primaryText} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView contentContainerStyle={styles.currencyList} showsVerticalScrollIndicator={false}>
                            {CURRENCY_OPTIONS.map((option) => {
                                const isSelected = option.code === currency;

                                return (
                                    <TouchableOpacity
                                        key={option.code}
                                        style={[
                                            styles.currencyRow,
                                            {
                                                backgroundColor: isSelected ? theme.primaryLight : 'transparent',
                                            },
                                        ]}
                                        onPress={() => handleCurrencyChange(option.code, () => setIsCurrencySheetOpen(false))}
                                        activeOpacity={0.85}
                                        accessibilityRole="radio"
                                        accessibilityState={{ selected: isSelected }}
                                        accessibilityLabel={`${option.code}, ${option.label}`}
                                    >
                                        <View style={styles.currencyInfo}>
                                            <Text style={[styles.currencyCode, { color: theme.text }]}>{option.code}</Text>
                                            <Text style={[styles.currencyLabel, { color: theme.textMuted }]}>{option.label}</Text>
                                        </View>

                                        <View style={styles.currencyRight}>
                                            <Text style={[styles.currencySymbol, { color: theme.text }]}>{option.symbol}</Text>
                                            {isSelected && (
                                                <View style={[styles.selectedCircle, { backgroundColor: theme.primary }]}>
                                                    <Check color="#fff" size={14} />
                                                </View>
                                            )}
                                        </View>
                                    </TouchableOpacity>
                                );
                            })}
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
        paddingHorizontal: Sizing.lg,
        paddingVertical: Sizing.md,
    },
    headerTitle: {
        ...Type.title,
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
    sectionTitle: {
        fontSize: 18,
        fontWeight: '700',
        marginBottom: 2,
    },
    sectionSubtitle: {
        fontSize: 13,
    },
    sectionHeaderText: {
        flex: 1,
    },
    currencyList: {
        gap: Sizing.sm,
    },
    currencyRow: {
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
    currencyValue: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
    },
    sheetOverlay: {
        flex: 1,
        justifyContent: 'flex-end',
        backgroundColor: 'rgba(0,0,0,0.35)',
    },
    sheet: {
        maxHeight: '85%',
        borderTopLeftRadius: Border.xl,
        borderTopRightRadius: Border.xl,
        padding: Sizing.md,
        gap: Sizing.md,
    },
    sheetHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Sizing.md,
    },
    sheetCloseButton: {
        width: 30,
        height: 30,
        borderRadius: 15,
        justifyContent: 'center',
        alignItems: 'center',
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