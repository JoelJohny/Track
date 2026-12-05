import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { Colors, Sizing, Border } from '../../constants/theme';
import { useColorScheme } from '../../hooks/use-color-scheme';
import { Input } from '../Input';
import { Button } from '../Button';
import { ExpenseTemplate, Category } from '../../store/types';

interface TemplateSelectorProps {
  templateName: string;
  onTemplateNameChange: (text: string) => void;
  onSaveTemplate: () => void;
  templates: ExpenseTemplate[];
  categories: Category[];
  activeTemplateId: string | null;
  onApplyTemplate: (template: ExpenseTemplate) => void;
  onDeleteTemplate: (template: ExpenseTemplate) => void;
  currencySymbol: string;
  disabled?: boolean;
}

export function TemplateSelector({
  templateName,
  onTemplateNameChange,
  onSaveTemplate,
  templates,
  categories,
  activeTemplateId,
  onApplyTemplate,
  onDeleteTemplate,
  currencySymbol,
  disabled = false,
}: TemplateSelectorProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];

  return (
    <View style={styles.sectionContainer}>
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>RECURRING TEMPLATES</Text>
      </View>

      <View style={styles.templateComposer}>
        <Input
          label="TEMPLATE NAME"
          placeholder="Coffee run, Daily commute"
          value={templateName}
          onChangeText={onTemplateNameChange}
          editable={!disabled}
          containerStyle={styles.templateNameInput}
        />
        <Button
          title="Save as Template"
          variant="outline"
          size="sm"
          onPress={onSaveTemplate}
          disabled={disabled}
          style={styles.saveTemplateButton}
        />
      </View>

      {templates.length === 0 ? (
        <View style={[styles.templateEmptyState, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.templateEmptyText, { color: theme.textMuted }]}>
            No templates yet. Save one to reuse frequent expenses instantly.
          </Text>
        </View>
      ) : (
        <>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.templateScrollContent}
            style={styles.templateScroll}
          >
            {templates.map((template) => {
              const templateCategory = categories.find((category) => category.id === template.categoryId);
              const isActiveTemplate = activeTemplateId === template.id;

              return (
                <TouchableOpacity
                  key={template.id}
                  style={[
                    styles.templateChip,
                    {
                      backgroundColor: isActiveTemplate ? theme.primary : theme.surface,
                      borderColor: isActiveTemplate ? theme.primary : theme.border,
                    },
                  ]}
                  onPress={() => onApplyTemplate(template)}
                  onLongPress={() => onDeleteTemplate(template)}
                  delayLongPress={300}
                  disabled={disabled}
                  accessibilityRole="button"
                  accessibilityLabel={`Apply template ${template.name}`}
                  accessibilityHint="Long-press to delete this template"
                  accessibilityActions={[{ name: 'longpress', label: 'Delete template' }]}
                  onAccessibilityAction={(event) => {
                    if (event.nativeEvent.actionName === 'longpress') {
                      onDeleteTemplate(template);
                    }
                  }}
                >
                  <Text
                    style={[
                      styles.templateChipName,
                      { color: isActiveTemplate ? '#fff' : theme.text },
                    ]}
                    numberOfLines={1}
                  >
                    {template.name}
                  </Text>
                  <Text
                    style={[
                      styles.templateChipMeta,
                      { color: isActiveTemplate ? '#fff' : theme.textMuted },
                    ]}
                    numberOfLines={1}
                  >
                    {templateCategory?.name || 'Category'} • {currencySymbol}
                    {template.amount.toFixed(2)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          <Text style={[styles.templateHint, { color: theme.textMuted }]}>
            {`Tap to apply template. Long-press to delete.${templates.length > 3 ? ` Scroll for all ${templates.length}.` : ''}`}
          </Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionContainer: {
    marginTop: 0,
  },
  sectionHeader: {
    marginBottom: Sizing.md,
    paddingHorizontal: Sizing.md,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
  },
  templateComposer: {
    marginBottom: Sizing.md,
  },
  templateNameInput: {
    marginBottom: Sizing.sm,
  },
  saveTemplateButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: Sizing.lg,
  },
  templateEmptyState: {
    padding: Sizing.md,
    borderRadius: Border.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  templateEmptyText: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
  },
  templateScrollContent: {
    gap: Sizing.sm,
    paddingRight: Sizing.xl,
  },
  templateScroll: {
    overflow: 'visible',
  },
  templateChip: {
    paddingHorizontal: Sizing.md,
    paddingVertical: Sizing.sm,
    borderRadius: Border.lg,
    borderWidth: 1,
    minWidth: 120,
    maxWidth: 200,
  },
  templateChipName: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 2,
  },
  templateChipMeta: {
    fontSize: 11,
  },
  templateHint: {
    fontSize: 12,
    marginTop: Sizing.sm,
    marginLeft: 2,
  },
});
