import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X, Search, Check, Plus } from 'lucide-react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { Colors, Sizing, Border } from '../constants/theme';
import { useColorScheme } from '../hooks/use-color-scheme';
import { useTripStore } from '../store/useTripStore';
import { getCategoryIconByName } from '../utils/categoryIcons';
import { hapticSelection } from '../utils/haptics';

export default function SelectCategoryScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];
  const [search, setSearch] = useState('');
  // add-expense passes its current category so it shows as chosen.
  const { selectedId: selectedIdParam } = useLocalSearchParams();
  const selectedId = typeof selectedIdParam === 'string' ? selectedIdParam : null;
  // A second tap before the screen closes would call back() twice and close add-expense too.
  const isLeavingRef = useRef(false);

  const categories = useTripStore(state => state.categories);
  const setSelectedCategoryId = useTripStore(state => state.setSelectedCategoryId);

  // Filter categories based on search
  const searchQuery = search.trim().toLowerCase();
  const filteredCategories = searchQuery
    ? categories.filter(c => c.name.toLowerCase().includes(searchQuery))
    : categories;

  // One tap picks the category and returns to the expense.
  const handleSelect = (catId: string) => {
    if (isLeavingRef.current) {
      return;
    }
    isLeavingRef.current = true;
    setSelectedCategoryId(catId);
    hapticSelection();
    router.back();
  };

  const renderListItem = (cat: typeof categories[0]) => {
    const Icon = getCategoryIconByName(cat.icon);
    const isSelected = selectedId === cat.id;
    return (
      <TouchableOpacity
        key={cat.id}
        style={[styles.listItem, { borderBottomColor: theme.divider }]}
        onPress={() => handleSelect(cat.id)}
        accessibilityRole="radio"
        accessibilityState={{ selected: isSelected }}
        accessibilityLabel={cat.name}
      >
        <View style={styles.listLeft}>
          <View style={[styles.listIconBox, { backgroundColor: cat.color + '20' }]}>
            <View style={styles.listIconFrame}>
              <Icon color={cat.color} size={20} />
            </View>
          </View>
          <Text style={[styles.listTitle, { color: theme.text }]}>{cat.name}</Text>
        </View>
        {isSelected && (
          <View style={[styles.checkCircle, { backgroundColor: theme.primary }]}>
            <Check color="#fff" size={14} />
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Close">
          <X color={theme.text} size={24} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Select category</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Search */}
      <View style={styles.searchContainer}>
        <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Search color={theme.icon} size={20} />
          <TextInput
            placeholder="Search categories…"
            placeholderTextColor={theme.icon}
            style={[styles.searchInput, { color: theme.text }]}
            value={search}
            onChangeText={setSearch}
          />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* All Categories List */}
        <View style={styles.section}>
          <View style={[styles.groupHeader, { backgroundColor: theme.border + '50' }]}>
            <Text style={[styles.groupTitle, { color: theme.textMuted }]}>
              {search ? 'Search results' : 'All categories'}
            </Text>
          </View>
          {filteredCategories.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={{ color: theme.textMuted, textAlign: 'center' }}>No categories found.</Text>
            </View>
          ) : (
            filteredCategories.map(renderListItem)
          )}

          <TouchableOpacity
            style={[styles.listItem, styles.newCategoryRow]}
            onPress={() => router.push('/add-category')}
            accessibilityRole="button"
            accessibilityLabel="New category"
          >
            <View style={styles.listLeft}>
              <View style={[styles.listIconBox, { backgroundColor: theme.primaryLight }]}>
                <Plus color={theme.primaryText} size={20} />
              </View>
              <Text style={[styles.listTitle, styles.newCategoryText, { color: theme.primaryText }]}>New category</Text>
            </View>
          </TouchableOpacity>
        </View>
      </ScrollView>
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
  searchContainer: {
    paddingHorizontal: Sizing.lg,
    paddingBottom: Sizing.md,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Sizing.md,
    height: 48,
    borderRadius: Border.md,
    borderWidth: 1,
    gap: Sizing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
  },
  scrollContent: {
    paddingBottom: 100,
  },
  section: {
    marginBottom: Sizing.md,
  },
  groupHeader: {
    paddingHorizontal: Sizing.lg,
    paddingVertical: 8,
    marginBottom: 4,
  },
  groupTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: Sizing.lg,
    borderBottomWidth: 1,
  },
  listLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Sizing.md,
  },
  listIconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listIconFrame: {
    width: 22,
    height: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listTitle: {
    fontSize: 16,
    fontWeight: '500',
  },
  newCategoryRow: {
    borderBottomWidth: 0,
  },
  newCategoryText: {
    fontWeight: '600',
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyState: {
    paddingVertical: Sizing.xl,
    paddingHorizontal: Sizing.lg,
  },
});
