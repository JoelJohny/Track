import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { Image } from 'expo-image';
import { FileImage, Paperclip, File as FileIcon, Trash2, Eye } from 'lucide-react-native';
import { Colors, Sizing, Border } from '../../constants/theme';
import { useColorScheme } from '../../hooks/use-color-scheme';
import { ExpenseAttachment } from '../../store/types';
import { resolveStoredFileUri } from '../../utils/files';

interface AttachmentManagerProps {
  attachments: ExpenseAttachment[];
  onAddImage: () => void;
  onAddFile: () => void;
  onViewAttachment: (attachment: ExpenseAttachment) => void;
  onRemoveAttachment: (attachmentId: string) => void;
  isAddingAttachment: boolean;
  disabled?: boolean;
}

const isImageAttachment = (attachment: ExpenseAttachment) => {
  if (attachment.mimeType?.startsWith('image/')) return true;
  return /\.(jpg|jpeg|png|webp|gif|bmp|heic|heif)$/i.test(attachment.name);
};

const getAttachmentLabel = (attachment: ExpenseAttachment) => {
  if (isImageAttachment(attachment)) return 'Image';
  if (attachment.mimeType?.includes('pdf') || /\.pdf$/i.test(attachment.name)) return 'PDF';
  if (attachment.mimeType) {
    const [, subtype] = attachment.mimeType.split('/');
    if (subtype) return subtype.toUpperCase();
  }
  const extension = attachment.name.split('.').pop();
  if (extension && extension !== attachment.name) return extension.toUpperCase();
  return 'File';
};

const formatAttachmentSize = (size?: number) => {
  if (typeof size !== 'number' || !Number.isFinite(size) || size < 0) return '';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

export function AttachmentManager({
  attachments,
  onAddImage,
  onAddFile,
  onViewAttachment,
  onRemoveAttachment,
  isAddingAttachment,
  disabled = false,
}: AttachmentManagerProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];

  const attachmentCountLabel = `${attachments.length} attachment${attachments.length === 1 ? '' : 's'}`;

  return (
    <View style={styles.sectionContainer}>
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>RECEIPTS & ATTACHMENTS</Text>
      </View>

      <View style={{ flexDirection: 'row', gap: Sizing.sm }}>
        <TouchableOpacity
          style={[styles.attachBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          onPress={onAddImage}
          disabled={disabled || isAddingAttachment}
        >
          <FileImage color={theme.textMuted} size={20} />
          <Text style={[styles.attachBtnText, { color: theme.text }]}>Add Photos</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.attachBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          onPress={onAddFile}
          disabled={disabled || isAddingAttachment}
        >
          <Paperclip color={theme.textMuted} size={20} />
          <Text style={[styles.attachBtnText, { color: theme.text }]}>Attach File</Text>
        </TouchableOpacity>
      </View>

      {attachments.length > 0 && (
        <View style={styles.attachmentsContainer}>
          <Text style={[styles.attachmentCountLabel, { color: theme.textMuted }]}>
            {attachmentCountLabel}
          </Text>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.attachmentScrollContent}
            style={styles.attachmentScroll}
          >
            {attachments.map((attachment) => {
              const formattedSize = formatAttachmentSize(attachment.size);
              const label = getAttachmentLabel(attachment);
              const isImage = isImageAttachment(attachment);

              return (
                <View
                  key={attachment.id}
                  style={[styles.attachmentCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
                >
                  <TouchableOpacity
                    style={styles.attachmentPreviewArea}
                    onPress={() => onViewAttachment(attachment)}
                    accessibilityRole="button"
                    accessibilityLabel={`View ${attachment.name}`}
                  >
                    {isImage ? (
                      <Image
                        source={{ uri: resolveStoredFileUri(attachment.uri) }}
                        style={styles.attachmentThumbnail}
                        contentFit="cover"
                        transition={200}
                      />
                    ) : (
                      <View style={[styles.fileAttachmentPlaceholder, { backgroundColor: theme.primaryLight }]}>
                        <FileIcon color={theme.primary} size={28} />
                      </View>
                    )}

                    <View style={styles.attachmentViewOverlay}>
                      <Eye color="#fff" size={20} />
                    </View>
                  </TouchableOpacity>

                  <View style={styles.attachmentCardDetails}>
                    <Text style={[styles.attachmentCardName, { color: theme.text }]} numberOfLines={1}>
                      {attachment.name}
                    </Text>
                    <View style={styles.attachmentCardMetaRow}>
                      <View style={[styles.attachmentLabelChip, { backgroundColor: theme.border }]}>
                        <Text style={[styles.attachmentLabelText, { color: theme.text }]}>{label}</Text>
                      </View>
                      {!!formattedSize && (
                        <Text style={[styles.attachmentSizeText, { color: theme.textMuted }]}>
                          {formattedSize}
                        </Text>
                      )}
                    </View>
                  </View>

                  <TouchableOpacity
                    style={[styles.attachmentRemoveBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
                    onPress={() => onRemoveAttachment(attachment.id)}
                    disabled={disabled}
                    hitSlop={{ top: 10, right: 10, bottom: 10, left: 10 }}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${attachment.name}`}
                  >
                    <Trash2 color={theme.danger} size={14} />
                  </TouchableOpacity>
                </View>
              );
            })}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionContainer: {
    marginTop: Sizing.xl,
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
  attachBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Sizing.sm,
    paddingVertical: Sizing.md,
    borderRadius: Border.lg,
    borderWidth: 1,
  },
  attachBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  attachmentsContainer: {
    marginTop: Sizing.lg,
  },
  attachmentCountLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: Sizing.xs,
    marginLeft: 2,
  },
  attachmentScrollContent: {
    gap: Sizing.md,
    paddingRight: Sizing.xl, 
  },
  attachmentScroll: {
    overflow: 'visible',
  },
  attachmentCard: {
    width: 160,
    borderRadius: Border.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  attachmentPreviewArea: {
    height: 100,
    width: '100%',
    position: 'relative',
    backgroundColor: '#000',
  },
  attachmentThumbnail: {
    width: '100%',
    height: '100%',
  },
  fileAttachmentPlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachmentViewOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0, 
  },
  attachmentCardDetails: {
    padding: Sizing.sm,
  },
  attachmentCardName: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: Sizing.xs,
  },
  attachmentCardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  attachmentLabelChip: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Border.sm,
  },
  attachmentLabelText: {
    fontSize: 9,
    fontWeight: '700',
  },
  attachmentSizeText: {
    fontSize: 10,
  },
  attachmentRemoveBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
});
