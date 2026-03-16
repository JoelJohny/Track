import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Image, TextInput, KeyboardAvoidingView, Platform, Alert, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Image as ImageIcon, Calendar, Info, Check } from 'lucide-react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Calendar as CalendarView, DateData } from 'react-native-calendars';

import { Colors, Sizing, Border } from '../constants/theme';
import { useColorScheme } from '../hooks/use-color-scheme';
import { useTripStore } from '../store/useTripStore';
import { Input } from '../components/Input';
import { Button } from '../components/Button';
import { getCurrencySymbol } from '../utils/currency';



const toDateInput = (isoDate: string) => {
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) {
        return '';
    }
    return date.toISOString().slice(0, 10);
};

const toIsoDate = (dateString: string) => {
    return new Date(`${dateString}T00:00:00`).toISOString();
};

const sanitizeBudget = (value: string) => {
    let cleaned = value.replace(/[^0-9.]/g, '');
    if (cleaned.startsWith('.')) {
        cleaned = '0' + cleaned;
    }
    const parts = cleaned.split('.');
    if (parts.length > 1) {
        return `${parts[0]}.${parts.slice(1).join('').slice(0, 2)}`;
    }
    return parts[0];
};

const buildMarkedRange = (startDate: string, endDate: string, primaryColor: string, mutedColor: string) => {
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
    const start = new Date(`${startDate}T00:00:00`);
    const end = new Date(`${endDate}T00:00:00`);

    const cursor = new Date(start);

    while (cursor <= end) {
        const key = cursor.toISOString().slice(0, 10);
        const isStart = key === startDate;
        const isEnd = key === endDate;

        result[key] = {
            startingDay: isStart,
            endingDay: isEnd,
            color: isStart || isEnd ? primaryColor : mutedColor,
            textColor: isStart || isEnd ? '#fff' : primaryColor,
        };

        cursor.setDate(cursor.getDate() + 1);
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
    const [startDate, setStartDate] = useState(existingTrip ? toDateInput(existingTrip.startDate) : '');
    const [endDate, setEndDate] = useState(existingTrip ? toDateInput(existingTrip.endDate) : '');
    const [budget, setBudget] = useState(existingTrip ? existingTrip.budget.toString() : '');
    const [imageUri, setImageUri] = useState(existingTrip?.image || '');
    const [isCalendarOpen, setIsCalendarOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const currencySymbol = getCurrencySymbol(currency);

    const markedDates = useMemo(() => {
        return buildMarkedRange(startDate, endDate, theme.primary, theme.primaryLight);
    }, [endDate, startDate, theme.primary, theme.primaryLight]);

    const rangeLabel = startDate && endDate
        ? `${startDate} - ${endDate}`
        : startDate
            ? `${startDate} - Select end date`
            : 'Select trip dates';

    const parsedBudget = parseFloat(budget);
    const canSubmit = title.trim().length > 0 && Number.isFinite(parsedBudget) && parsedBudget > 0 && !!startDate && !!endDate && !isSubmitting;

    const handlePickImage = async () => {
        if (isSubmitting) {
            return;
        }

        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

        if (!permission.granted) {
            Alert.alert('Permission needed', 'Please allow media library access to choose a cover image.');
            return;
        }

        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            quality: 0.8,
            aspect: [16, 9],
        });

        if (!result.canceled && result.assets[0]) {
            setImageUri(result.assets[0].uri);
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
        if (isSubmitting) {
            return;
        }

        const trimmedTitle = title.trim();
        const parsedBudget = parseFloat(budget);

        if (!trimmedTitle) {
            Alert.alert('Trip name required', 'Please enter a trip name before saving.');
            return;
        }

        if (!Number.isFinite(parsedBudget) || parsedBudget <= 0) {
            Alert.alert('Invalid budget', 'Enter a budget greater than 0.');
            return;
        }

        if (!startDate || !endDate) {
            Alert.alert('Select dates', 'Choose a start and end date from the calendar.');
            return;
        }

        if (startDate > endDate) {
            Alert.alert('Invalid date range', 'End date must be on or after the start date.');
            return;
        }

        const payload = {
            title: trimmedTitle,
            startDate: toIsoDate(startDate),
            endDate: toIsoDate(endDate),
            budget: parsedBudget,
            image: imageUri,
        };

        setIsSubmitting(true);

        try {
            if (isEditing && existingTrip) {
                updateTrip(existingTrip.id, payload);
            } else {
                addTrip(payload);
            }

            router.back();
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
            <View style={styles.header}>
                <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} disabled={isSubmitting}>
                    <ArrowLeft color={theme.text} size={24} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: theme.text }]}>{isEditing ? 'Edit Trip' : 'Create New Trip'}</Text>
                <View style={{ width: 40 }} />
            </View>

            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}>
                <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                    <TouchableOpacity style={[styles.imageBox, !imageUri && { backgroundColor: theme.primaryLight }]} onPress={handlePickImage} activeOpacity={0.9} disabled={isSubmitting}>
                        {imageUri ? (
                            <>
                                <Image source={{ uri: imageUri }} style={styles.coverImage} />
                                <View style={styles.imageOverlay} />
                            </>
                        ) : null}
                        <View style={[styles.imageBtn, { backgroundColor: theme.surface }]}>
                            <ImageIcon color={theme.text} size={20} />
                            <Text style={[styles.imageBtnText, { color: theme.text }]}>{imageUri ? 'Change Cover' : 'Add Cover Image'}</Text>
                        </View>
                    </TouchableOpacity>

                    <View style={styles.form}>
                        <Input label="Trip Name" placeholder="e.g. Summer in Italy" value={title} onChangeText={setTitle} editable={!isSubmitting} />

                        <View>
                            <Text style={[styles.label, { color: theme.text }]}>Trip Dates</Text>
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
                                <Text style={[styles.label, { color: theme.text }]}>Total Budget</Text>
                                <TouchableOpacity onPress={() => router.push('/profile')}>
                                    <Text style={[styles.settingsLink, { color: theme.primary }]}>Currency: {currency}</Text>
                                </TouchableOpacity>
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
                                    <Text style={[styles.currencyCode, { color: theme.primary }]}>{currency}</Text>
                                </View>
                            </View>
                        </View>

                        <View style={[styles.infoBox, { backgroundColor: theme.primaryLight }]}>
                            <Info color={theme.primary} size={20} />
                            <Text style={[styles.infoText, { color: theme.primary }]}>Set a budget to track spending. Currency can be changed in Account Settings and applies everywhere.</Text>
                        </View>
                    </View>
                </ScrollView>

                <View style={[styles.footer, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
                    <Button
                        title={isEditing ? 'Update Trip' : 'Create Trip'}
                        size="lg"
                        onPress={handleSaveTrip}
                        disabled={!canSubmit}
                        loading={isSubmitting}
                    />
                </View>
            </KeyboardAvoidingView>

            <Modal animationType="slide" transparent visible={isCalendarOpen} onRequestClose={() => setIsCalendarOpen(false)}>
                <View style={styles.modalOverlay}>
                    <View style={[styles.calendarCard, { backgroundColor: theme.surface }]}>
                        <View style={styles.calendarHeader}>
                            <Text style={[styles.calendarTitle, { color: theme.text }]}>Select Trip Dates</Text>
                            <TouchableOpacity style={[styles.doneButton, { backgroundColor: theme.primaryLight }]} onPress={() => setIsCalendarOpen(false)}>
                                <Check size={16} color={theme.primary} />
                                <Text style={[styles.doneText, { color: theme.primary }]}>Done</Text>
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
                                todayTextColor: theme.primary,
                                dayTextColor: theme.text,
                                textDisabledColor: theme.icon,
                                arrowColor: theme.primary,
                                monthTextColor: theme.text,
                            }}
                        />
                    </View>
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
        margin: Sizing.lg,
        height: 190,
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
        gap: Sizing.md,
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
    infoBox: {
        flexDirection: 'row',
        padding: Sizing.md,
        borderRadius: Border.md,
        gap: Sizing.sm,
        marginTop: Sizing.md,
    },
    infoText: {
        flex: 1,
        fontSize: 13,
        lineHeight: 20,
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
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: Border.pill,
    },
    doneText: {
        fontSize: 13,
        fontWeight: '700',
    },
});