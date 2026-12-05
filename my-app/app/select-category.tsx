import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Search, Check, Plus } from 'lucide-react-native';
import { router } from 'expo-router';

import { Colors, Sizing, Border } from '../constants/theme';
import { useColorScheme } from '../hooks/use-color-scheme';
import { useTripStore } from '../store/useTripStore';
import { Button } from '../components/Button';
import { getCategoryIconByName } from '../utils/categoryIcons';

export default function SelectCategoryScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const categories = useTripStore(state => state.categories);
  const setSelectedCategoryId = useTripStore(state => state.setSelectedCategoryId);

  // Filter categories based on search
  const searchQuery = search.trim().toLowerCase();
  const filteredCategories = searchQuery
    ? categories.filter(c => c.name.toLowerCase().includes(searchQuery))
    : categories;

  const handleSelect = (catId: string) => {
    setSelectedId(catId);
  };

  const handleConfirm = () => {
    if (selectedId) {
      setSelectedCategoryId(selectedId);
      router.back();
    }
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
              <Icon color={cat.color} size={20} strokeWidth={2.1} />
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
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Go back">
          <ArrowLeft color={theme.text} size={24} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Select Category</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Search */}
      <View style={styles.searchContainer}>
        <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Search color={theme.icon} size={20} />
          <TextInput
            placeholder="Search categories..."
            placeholderTextColor={theme.icon}
            style={[styles.searchInput, { color: theme.text }]}
            value={search}
            onChangeText={setSearch}
          />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Frequently Used Pills */}
        {!searchQuery && categories.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>FREQUENTLY USED</Text>
            <View style={styles.pillContainer}>
              {categories.slice(0, 4).map((cat) => {
                const Icon = getCategoryIconByName(cat.icon);
                const isSelected = selectedId === cat.id;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={[
                      styles.categoryPill,
                      {
                        backgroundColor: isSelected ? cat.color + '20' : theme.surface,
                        borderColor: isSelected ? cat.color : theme.border,
                        borderWidth: 1.5,
                      }
                    ]}
                    onPress={() => handleSelect(cat.id)}
                  >
                    <View style={styles.pillIconFrame}>
                      <Icon color={cat.color} size={16} strokeWidth={2.1} />
                    </View>
                    <Text style={[styles.pillText, { color: theme.text }]}>{cat.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* All Categories List */}
        <View style={styles.section}>
          <View style={[styles.groupHeader, { backgroundColor: theme.border + '50' }]}>
            <Text style={[styles.groupTitle, { color: theme.textMuted }]}>
              {search ? 'SEARCH RESULTS' : 'ALL CATEGORIES'}
            </Text>
          </View>
          {filteredCategories.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={{ color: theme.textMuted, textAlign: 'center' }}>No categories found.</Text>
            </View>
          ) : (
            filteredCategories.map(renderListItem)
          )}
        </View>

        <View style={{ height: 140 }} />
      </ScrollView>

      {/* Footer */}
      <View style={[styles.footer, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
        {selectedId ? (
          <Button
            title="Confirm Selection"
            onPress={handleConfirm}
          />
        ) : (
          <Button
            title="Add Custom Category"
            leftIcon={<Plus color="#fff" size={20} />}
            onPress={() => router.push('/add-category')}
          />
        )}
      </View>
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
  sectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1,
    paddingHorizontal: Sizing.lg,
    marginBottom: Sizing.sm,
  },
  pillContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: Sizing.lg,
    gap: Sizing.sm,
  },
  categoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: Border.pill,
    gap: 8,
  },
  pillIconFrame: {
    width: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pillText: {
    fontSize: 14,
    fontWeight: '500',
  },
  groupHeader: {
    paddingHorizontal: Sizing.lg,
    paddingVertical: 8,
    marginBottom: 4,
  },
  groupTitle: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1,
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
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: Sizing.lg,
    borderTopWidth: 1,
  }
});
