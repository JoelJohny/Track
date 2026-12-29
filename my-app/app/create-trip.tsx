import React, { useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Image, TextInput, KeyboardAvoidingView, Platform, Alert, Modal, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { hapticSuccess } from '../utils/haptics';
import { X, Image as ImageIcon, Calendar, Check } from 'lucide-react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Calendar as CalendarView, DateData } from 'react-native-calendars';

import { Colors, Sizing, Border } from '../constants/theme';
import { useColorScheme } from '../hooks/use-color-scheme';
import { useTripStore } from '../store/useTripStore';
import { Input } from '../components/Input';
import { Button } from '../components/Button';
import { getCurrencySymbol } from '../utils/currency';
import { addDaysToKey, formatDateRange, formatDisplayDate, toDateKey } from '../utils/date';
import { AMOUNT_DECIMALS, sanitizeDecimalInput } from '../utils/decimalInput';
import { TRIP_IMAGE_DIRECTORY_NAME, copyIntoAppStorage, resolveStoredFileUri } from '../utils/files';

const sanitizeBudget = (value: string) => sanitizeDecimalInput(value, AMOUNT_DECIMALS);

const buildMarkedRange = (startDate: string, endDate: string, primaryColor: string, mutedColor: string, mutedTextColor: string) => {
    if (!startDate) {
        return {};
    }

    if (!endDate) {
        return {
            [startDate]: {
                startingDay: true,
                endingDay: true,
                color: primaryColor,
                textColor: '#fff',
            },
        };
    }

    const result: Record<string, any> = {};

    for (let key = startDate; key <= endDate; key = addDaysToKey(key, 1)) {
        const isStart = key === startDate;
        const isEnd = key === endDate;

        result[key] = {
            startingDay: isStart,
            endingDay: isEnd,
            color: isStart || isEnd ? primaryColor : mutedColor,
            textColor: isStart || isEnd ? '#fff' : mutedTextColor,
        };
    }

    return result;
};

export default function CreateTripScreen() {
    const { tripId } = useLocalSearchParams();
    const selectedTripId = typeof tripId === 'string' ? tripId : '';

    const colorScheme = useColorScheme() ?? 'light';
    const theme = Colors[colorScheme];

    const trips = useTripStore((state) => state.trips);
    const addTrip = useTripStore((state) => state.addTrip);
    const updateTrip = useTripStore((state) => state.updateTrip);
    const currency = useTripStore((state) => state.currency);

    const existingTrip = trips.find((trip) => trip.id === selectedTripId);
    const isEditing = Boolean(existingTrip);

    const [title, setTitle] = useState(existingTrip?.title || '');
    const [startDate, setStartDate] = useState(existingTrip ? toDateKey(existingTrip.startDate) || '' : '');
    const [endDate, setEndDate] = useState(existingTrip ? toDateKey(existingTrip.endDate) || '' : '');
    const [budget, setBudget] = useState(existingTrip ? existingTrip.budget.toString() : '');
    const [imageUri, setImageUri] = useState(existingTrip?.image || '');
    const [isCalendarOpen, setIsCalendarOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isPickingImage, setIsPickingImage] = useState(false);
    // State updates are batched, so a state flag can't stop a second tap that
    // arrives before the next render; a ref can.
    const isSavingRef = useRef(false);

    const currencySymbol = getCurrencySymbol(currency);

    const markedDates = useMemo(() => {
        return buildMarkedRange(startDate, endDate, theme.primary, theme.primaryLight, theme.primaryText);
    }, [endDate, startDate, theme.primary, theme.primaryLight, theme.primaryText]);

    const rangeLabel = startDate && endDate
        ? formatDateRange(startDate, endDate)
        : startDate
            ? `${formatDisplayDate(startDate)} – Select end date`
            : 'Select trip dates';

    const parsedBudget = parseFloat(budget);
    const hasValidBudget = Number.isFinite(parsedBudget) && parsedBudget > 0;
    const canSubmit = title.trim().length > 0 && hasValidBudget && !!startDate && !!endDate && !isSubmitting && !isPickingImage;
    // Says why Create Trip is disabled; the budget rule (above 0) was not stated anywhere.
    const missingParts = [
        !title.trim() && 'a trip name',
        !(startDate && endDate) && 'trip dates',
        !hasValidBudget && 'a budget above 0',
    ].filter((part): part is string => Boolean(part));
    const missingHint = missingParts.length === 0
        ? ''
        : `Add ${missingParts.length === 1 ? missingParts[0] : `${missingParts.slice(0, -1).join(', ')} and ${missingParts[missingParts.length - 1]}`} to continue.`;

    const handlePickImage = async () => {
        if (isSubmitting || isPickingImage) {
            return;
        }

        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

        if (!permission.granted) {
            Alert.alert('Permission needed', 'Allow photo library access to choose a cover photo.');
            return;
        }

        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            quality: 0.8,
            aspect: [16, 9],
        });

        if (result.canceled || !result.assets[0]) {
            return;
        }

        // The picker returns a cache path the OS may purge, so keep our own copy.
        const asset = result.assets[0];
        setIsPickingImage(true);
        try {
            const storedUri = await copyIntoAppStorage(
                asset.uri,
                TRIP_IMAGE_DIRECTORY_NAME,
                asset.fileName || `cover-${Date.now()}.jpg`
            );
            setImageUri(storedUri);
        } catch {
            Alert.alert("Couldn't use this photo", 'The cover photo could not be saved. Try another photo.');
        } finally {
            setIsPickingImage(false);
        }
    };

    const handleDateSelect = (day: DateData) => {
        const selected = day.dateString;

        if (!startDate || (startDate && endDate)) {
            setStartDate(selected);
            setEndDate('');
            return;
        }

        if (selected < startDate) {
            setStartDate(selected);
            return;
        }

        setEndDate(selected);
        setIsCalendarOpen(false);
    };

    const handleSaveTrip = () => {
        if (isSavingRef.current) {
            return;
        }

        const trimmedTitle = title.trim();
        const parsedBudget = parseFloat(budget);

        if (!trimmedTitle) {
            Alert.alert('Trip name required', 'Enter a trip name before saving.');
            return;
        }

        if (!Number.isFinite(parsedBudget) || parsedBudget <= 0) {
            Alert.alert('Budget required', 'Enter a budget above 0.');
            return;
        }

        if (!startDate || !endDate) {
            Alert.alert('Select dates', 'Choose a start and end date from the calendar.');
            return;
        }

        if (startDate > endDate) {
            Alert.alert('Check the dates', 'The end date must be on or after the start date.');
            return;
        }

        const payload = {
            title: trimmedTitle,
            startDate,
            endDate,
            budget: parsedBudget,
            image: imageUri,
        };

        isSavingRef.current = true;
        setIsSubmitting(true);

        const saved = isEditing && existingTrip
            ? updateTrip(existingTrip.id, payload)
            : addTrip(payload) !== null;

        if (!saved) {
            isSavingRef.current = false;
            setIsSubmitting(false);
            Alert.alert('Trip not saved', 'Check the trip name, dates and budget, then try again.');
            return;
        }

        hapticSuccess();
        router.back();
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
            <View style={styles.header}>
                <TouchableOpacity
                    style={styles.backBtn}
                    onPress={() => router.back()}
                    disabled={isSubmitting}
                    accessibilityRole="button"
                    accessibilityLabel="Close"
                >
                    <X color={theme.text} size={24} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: theme.text }]}>{isEditing ? 'Edit trip' : 'New trip'}</Text>
                <View style={{ width: 40 }} />
            </View>

            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}>
                <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                    <View style={styles.form}>
                        <Input label="Trip name" placeholder="e.g. Summer in Italy" value={title} onChangeText={setTitle} editable={!isSubmitting} />

                        <View>
                            <Text style={[styles.label, { color: theme.text }]}>Trip dates</Text>
                            <TouchableOpacity
                                style={[styles.dateButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
                                onPress={() => setIsCalendarOpen(true)}
                                activeOpacity={0.85}
                                disabled={isSubmitting}
                            >
                                <Calendar color={theme.icon} size={20} />
                                <Text style={[styles.dateButtonText, { color: startDate ? theme.text : theme.textMuted }]}>{rangeLabel}</Text>
                            </TouchableOpacity>
                            <Text style={[styles.dateHint, { color: theme.textMuted }]}>Tap to pick start and end dates in the calendar.</Text>
                        </View>

                        <View style={styles.budgetSection}>
                            <View style={styles.budgetLabelRow}>
                                <Text style={[styles.label, { color: theme.text }]}>Total budget</Text>
                                {/* Not a link: pushing /profile from this modal stacked a second tab navigator on top of the half-filled form. */}
                                <Text style={[styles.settingsLink, { color: theme.textMuted }]}>Currency: {currency}</Text>
                            </View>
                            <View style={[styles.budgetInputContainer, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                                <Text style={[styles.currency, { color: theme.text }]}>{currencySymbol}</Text>
                                <TextInput
                                    style={[styles.budgetInput, { color: theme.text }]}
                                    placeholder="0.00"
                                    placeholderTextColor={theme.icon}
                                    keyboardType="decimal-pad"
                                    value={budget}
                                    onChangeText={(value) => setBudget(sanitizeBudget(value))}
                                    editable={!isSubmitting}
                                />
                                <View style={[styles.currencySelect, { backgroundColor: theme.primaryLight }]}>
                                    <Text style={[styles.currencyCode, { color: theme.primaryText }]}>{currency}</Text>
                                </View>
                            </View>
                        </View>

                        <View>
                            <View style={styles.coverLabelRow}>
                                <Text style={[styles.label, { color: theme.text }]}>Cover photo</Text>
                                <Text style={[styles.optionalText, { color: theme.textMuted }]}>optional</Text>
                            </View>
                            <TouchableOpacity
                                style={[styles.imageBox, !imageUri && { backgroundColor: theme.primaryLight }]}
                                onPress={handlePickImage}
                                activeOpacity={0.9}
                                disabled={isSubmitting || isPickingImage}
                                accessibilityRole="button"
                                accessibilityLabel={imageUri ? 'Change cover image' : 'Add cover image'}
                            >
                                {imageUri ? (
                                    <>
                                        <Image source={{ uri: resolveStoredFileUri(imageUri) }} style={styles.coverImage} />
                                        <View style={styles.imageOverlay} />
                                    </>
                                ) : null}
                                <View style={[styles.imageBtn, { backgroundColor: theme.surface }]}>
                                    <ImageIcon color={theme.text} size={20} />
                                    <Text style={[styles.imageBtnText, { color: theme.text }]}>{imageUri ? 'Change cover photo' : 'Add cover photo'}</Text>
                                </View>
                            </TouchableOpacity>
                        </View>
                    </View>
                </ScrollView>

                <SafeAreaView edges={['bottom']} style={[styles.footer, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
                    {!!missingHint && !isSubmitting && (
                        <Text style={[styles.missingHint, { color: theme.textMuted }]}>{missingHint}</Text>
                    )}
                    <Button
                        title={isEditing ? 'Update trip' : 'Create trip'}
                        size="lg"
                        onPress={handleSaveTrip}
                        disabled={!canSubmit}
                        loading={isSubmitting}
                    />
                </SafeAreaView>
            </KeyboardAvoidingView>

            <Modal animationType="slide" transparent visible={isCalendarOpen} onRequestClose={() => setIsCalendarOpen(false)}>
                <View style={styles.modalOverlay}>
                    <Pressable style={StyleSheet.absoluteFill} onPress={() => setIsCalendarOpen(false)} accessible={false} />
                    <SafeAreaView edges={['bottom']} style={[styles.calendarCard, { backgroundColor: theme.surface }]}>
                        <View style={styles.calendarHeader}>
                            <Text style={[styles.calendarTitle, { color: theme.text }]}>Select trip dates</Text>
                            <TouchableOpacity style={styles.doneButton} onPress={() => setIsCalendarOpen(false)}>
                                <Check size={16} color={theme.primaryText} />
                                <Text style={[styles.doneText, { color: theme.primaryText }]}>Done</Text>
                            </TouchableOpacity>
                        </View>

                        <CalendarView
                            markingType="period"
                            markedDates={markedDates}
                            onDayPress={handleDateSelect}
                            theme={{
                                backgroundColor: theme.surface,
                                calendarBackground: theme.surface,
                                textSectionTitleColor: theme.textMuted,
                                selectedDayBackgroundColor: theme.primary,
                                selectedDayTextColor: '#ffffff',
                                todayTextColor: theme.primaryText,
                                dayTextColor: theme.text,
                                textDisabledColor: theme.icon,
                                arrowColor: theme.primaryText,
                                monthTextColor: theme.text,
                            }}
                        />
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
    backBtn: {
        padding: Sizing.sm,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '600',
    },
    scrollContent: {
        paddingBottom: 100,
    },
    imageBox: {
        height: 120,
        borderRadius: Border.lg,
        overflow: 'hidden',
        justifyContent: 'center',
        alignItems: 'center',
    },
    coverImage: {
        ...StyleSheet.absoluteFillObject,
    },
    imageOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.24)',
    },
    imageBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: Border.md,
    },
    imageBtnText: {
        fontSize: 14,
        fontWeight: '600',
    },
    form: {
        paddingHorizontal: Sizing.lg,
        paddingTop: Sizing.lg,
        gap: Sizing.md,
    },
    coverLabelRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: 6,
    },
    optionalText: {
        fontSize: 12,
    },
    label: {
        fontSize: 14,
        fontWeight: '500',
        marginBottom: Sizing.xs,
    },
    dateButton: {
        height: 56,
        borderWidth: 1.5,
        borderRadius: Border.md,
        paddingHorizontal: Sizing.md,
        flexDirection: 'row',
        alignItems: 'center',
        gap: Sizing.sm,
    },
    dateButtonText: {
        fontSize: 15,
        fontWeight: '500',
    },
    dateHint: {
        marginTop: 6,
        fontSize: 12,
    },
    budgetSection: {
        marginBottom: Sizing.sm,
    },
    budgetLabelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    settingsLink: {
        fontSize: 12,
        fontWeight: '600',
    },
    budgetInputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        height: 56,
        borderWidth: 1.5,
        borderRadius: Border.md,
        paddingLeft: Sizing.md,
        paddingRight: Sizing.sm,
    },
    currency: {
        fontSize: 18,
        fontWeight: '600',
        marginRight: 8,
    },
    budgetInput: {
        flex: 1,
        fontSize: 18,
        fontWeight: '600',
        height: '100%',
    },
    currencySelect: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: Border.md,
    },
    currencyCode: {
        fontSize: 14,
        fontWeight: '700',
    },
    missingHint: {
        fontSize: 13,
        textAlign: 'center',
        marginBottom: Sizing.sm,
    },
    footer: {
        padding: Sizing.lg,
        borderTopWidth: 1,
    },
    modalOverlay: {
        flex: 1,
        justifyContent: 'flex-end',
        backgroundColor: 'rgba(0, 0, 0, 0.35)',
    },
    calendarCard: {
        padding: Sizing.md,
        borderTopLeftRadius: Border.xl,
        borderTopRightRadius: Border.xl,
    },
    calendarHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: Sizing.md,
        paddingHorizontal: Sizing.xs,
    },
    calendarTitle: {
        fontSize: 16,
        fontWeight: '700',
    },
    doneButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: Sizing.xs,
        paddingVertical: 8,
    },
    doneText: {
        fontSize: 16,
        fontWeight: '600',
    },
});