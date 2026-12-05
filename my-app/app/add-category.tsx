import React, { useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput, KeyboardAvoidingView, Platform, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X, Check, Search } from 'lucide-react-native';
import { router } from 'expo-router';

import { Colors, Sizing, Border } from '../constants/theme';
import { useColorScheme } from '../hooks/use-color-scheme';
import { useTripStore } from '../store/useTripStore';
import { Button } from '../components/Button';
import { CATEGORY_ICON_OPTIONS, getCategoryIconByName } from '../utils/categoryIcons';

const COLOR_SWATCHES = [
  Colors.light.category.blue,
  Colors.light.category.red,
  Colors.light.category.green,
  Colors.light.category.yellow,
  Colors.light.category.purple,
  Colors.light.category.orange,
  Colors.light.category.pink,
  Colors.light.category.indigo,
];

export default function AddCategoryScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];
  const [name, setName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState('Coffee');
  const [iconSearch, setIconSearch] = useState('');
  const [selectedColor, setSelectedColor] = useState(COLOR_SWATCHES[0]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // A second tap before re-render would call router.back() twice and also close
  // the category picker underneath; state is batched, a ref isn't.
  const isSavingRef = useRef(false);

  const categories = useTripStore(state => state.categories);
  const addCategory = useTripStore(state => state.addCategory);
  const normalizedName = name.trim().replace(/\s+/g, ' ');
  const canSubmit = normalizedName.length > 0 && !isSubmitting;
  const filteredIcons = useMemo(() => {
    const query = iconSearch.trim().toLowerCase();

    if (!query) {
      return CATEGORY_ICON_OPTIONS;
    }

    return CATEGORY_ICON_OPTIONS.filter((option) => option.id.toLowerCase().includes(query));
  }, [iconSearch]);
  const PreviewIcon = getCategoryIconByName(selectedIcon);

  const handleSave = () => {
    if (isSavingRef.current) {
      return;
    }

    if (!normalizedName) {
      Alert.alert('Category name required', 'Please enter a category name before saving.');
      return;
    }

    const alreadyExists = categories.some(
      (category) => category.name.toLowerCase() === normalizedName.toLowerCase()
    );

    if (alreadyExists) {
      Alert.alert('Duplicate category', 'A category with this name already exists.');
      return;
    }

    isSavingRef.current = true;
    setIsSubmitting(true);

    addCategory({
      name: normalizedName,
      icon: selectedIcon,
      color: selectedColor,
    });

    router.back();
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.closeBtn}
          onPress={() => router.back()}
          disabled={isSubmitting}
          accessibilityRole="button"
          accessibilityLabel="Close"
        >
          <X color={theme.text} size={24} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Add Category</Text>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

          {/* Preview */}
          <View style={styles.previewSection}>
            <View style={[styles.previewCircle, { backgroundColor: selectedColor + '20' }]}>
              <View style={styles.previewIconFrame}>
                <PreviewIcon color={selectedColor} size={32} strokeWidth={2} />
              </View>
            </View>
            <Text style={[styles.previewName, { color: theme.text }]}>
              {name.trim() || 'Category Name'}
            </Text>
          </View>

          {/* Name Input */}
          <View style={styles.section}>
            <Text style={[styles.label, { color: theme.text }]}>Category Name</Text>
            <View style={[styles.inputBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <TextInput
                placeholder="e.g. Shopping, Health, Travel"
                placeholderTextColor={theme.icon}
                style={[styles.input, { color: theme.text }]}
                value={name}
                onChangeText={setName}
                autoFocus
                editable={!isSubmitting}
              />
            </View>
          </View>

          {/* Icon Selection */}
          <View style={[styles.section, styles.iconSection]}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.label, { color: theme.text }]}>Select Icon</Text>
            </View>

            <View style={[styles.iconSearchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Search color={theme.icon} size={18} />
              <TextInput
                value={iconSearch}
                onChangeText={setIconSearch}
                placeholder="Search icon names"
                placeholderTextColor={theme.icon}
                style={[styles.iconSearchInput, { color: theme.text }]}
                editable={!isSubmitting}
              />
            </View>

            <View style={styles.iconGrid}>
              {filteredIcons.map((item) => {
                const Icon = item.icon;
                const isSelected = selectedIcon === item.id;
                return (
                  <TouchableOpacity
                    key={item.id}
                    style={[
                      styles.iconSquare,
                      {
                        backgroundColor: theme.surface,
                        borderColor: isSelected ? selectedColor : theme.border,
                        borderWidth: 1,
                      }
                    ]}
                    onPress={() => setSelectedIcon(item.id)}
                    disabled={isSubmitting}
                  >
                    <View style={styles.iconGlyph}>
                      <Icon color={isSelected ? selectedColor : theme.icon} size={24} strokeWidth={2} />
                    </View>
                  </TouchableOpacity>
                )
              })}
            </View>

            {filteredIcons.length === 0 && (
              <View style={styles.iconEmpty}>
                <Text style={[styles.iconEmptyText, { color: theme.textMuted }]}>No icon matches that search.</Text>
              </View>
            )}
          </View>

          {/* Color Selection */}
          <View style={styles.section}>
            <Text style={[styles.label, { color: theme.text }]}>Category Color</Text>
            <View style={styles.colorRow}>
              {COLOR_SWATCHES.map((color) => {
                const isSelected = selectedColor === color;
                return (
                  <TouchableOpacity
                    key={color}
                    style={[styles.colorCircle, { backgroundColor: color }]}
                    onPress={() => setSelectedColor(color)}
                    disabled={isSubmitting}
                  >
                    {isSelected && <Check color="#fff" size={20} strokeWidth={3} />}
                  </TouchableOpacity>
                )
              })}
            </View>
          </View>

          <View style={{ height: 100 }} />
        </ScrollView>

        {/* Footer */}
        <View style={[styles.footer, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
          <Button title="Cancel" variant="outline" style={styles.footerBtn} onPress={() => router.back()} disabled={isSubmitting} />
          <Button
            title="Save Category"
            style={styles.footerBtn}
            disabled={!canSubmit}
            loading={isSubmitting}
            onPress={handleSave}
          />
        </View>
      </KeyboardAvoidingView>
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
  closeBtn: {
    padding: Sizing.sm,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  scrollContent: {
    paddingHorizontal: Sizing.lg,
    paddingTop: Sizing.lg,
  },
  previewSection: {
    alignItems: 'center',
    marginBottom: Sizing.xl,
    gap: Sizing.md,
  },
  previewCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewIconFrame: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewName: {
    fontSize: 18,
    fontWeight: '600',
  },
  section: {
    marginBottom: Sizing.xl,
  },
  iconSection: {
    marginBottom: Sizing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: Sizing.sm,
  },
  iconSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Border.md,
    height: 44,
    paddingHorizontal: Sizing.sm,
    gap: Sizing.xs,
    marginBottom: Sizing.md,
  },
  iconSearchInput: {
    flex: 1,
    fontSize: 14,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: Sizing.sm,
  },
  inputBox: {
    height: 56,
    borderRadius: Border.md,
    borderWidth: 1,
    paddingHorizontal: Sizing.md,
    justifyContent: 'center',
  },
  input: {
    fontSize: 16,
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  iconSquare: {
    width: '22%',
    height: '22%',
    aspectRatio: 1,
    borderRadius: Border.md,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconGlyph: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconEmpty: {
    marginTop: Sizing.sm,
    alignItems: 'center',
  },
  iconEmptyText: {
    fontSize: 13,
  },
  colorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  colorCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  footer: {
    flexDirection: 'row',
    padding: Sizing.lg,
    borderTopWidth: 1,
    gap: Sizing.md,
  },
  footerBtn: {
    flex: 1,
  }
});
