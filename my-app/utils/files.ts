import * as FileSystem from 'expo-file-system/legacy';

import type { Expense, Trip } from '../store/types';

export const collectStoredFileUris = (data: { trips: Trip[]; expenses: Expense[] }) => {
  const uris: string[] = [];

  data.trips.forEach((trip) => {
    if (trip.image) {
      uris.push(trip.image);
    }
  });

  data.expenses.forEach((expense) => {
    (expense.attachments || []).forEach((attachment) => uris.push(attachment.uri));
  });

  return uris;
};

// Folders inside documentDirectory that hold files the app copied in and owns.
export const ATTACHMENT_DIRECTORY_NAME = 'expense-attachments';
export const TRIP_IMAGE_DIRECTORY_NAME = 'trip-images';
const MANAGED_DIRECTORIES = [ATTACHMENT_DIRECTORY_NAME, TRIP_IMAGE_DIRECTORY_NAME];

// Stored URIs are absolute, but iOS moves the app container on every update, so a
// saved `file://.../<old-container>/Documents/expense-attachments/x.jpg` goes stale.
// Rebuild URIs of managed files against the current documentDirectory.
export const resolveStoredFileUri = (uri: string) => {
  const documentDirectory = FileSystem.documentDirectory;
  if (!uri || !documentDirectory || !uri.startsWith('file://')) {
    return uri;
  }

  for (const directoryName of MANAGED_DIRECTORIES) {
    const marker = `/${directoryName}/`;
    const index = uri.lastIndexOf(marker);
    if (index >= 0) {
      return `${documentDirectory}${directoryName}/${uri.slice(index + marker.length)}`;
    }
  }

  return uri;
};

const sanitizeFileName = (value: string) => {
  const sanitized = value
    .trim()
    .replace(/[^a-zA-Z0-9._()\- ]/g, '_')
    .replace(/\s+/g, ' ');

  return sanitized || `file-${Date.now()}`;
};

const ensureDirectory = async (directoryName: string) => {
  const directoryUri = `${FileSystem.documentDirectory}${directoryName}`;
  const info = await FileSystem.getInfoAsync(directoryUri);

  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(directoryUri, { intermediates: true });
  }

  return directoryUri;
};

// Copies a picked file (usually in a cache folder the OS may purge) into app
// storage and returns its new URI. Throws if the copy fails; returns the source
// URI unchanged where there is no local file system (web) or nothing to copy.
export const copyIntoAppStorage = async (sourceUri: string, directoryName: string, fileName: string) => {
  if (!FileSystem.documentDirectory || !sourceUri.startsWith('file://')) {
    return sourceUri;
  }

  const directoryUri = await ensureDirectory(directoryName);
  const uniqueName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${sanitizeFileName(fileName)}`;
  const destination = `${directoryUri}/${uniqueName}`;

  await FileSystem.copyAsync({ from: sourceUri, to: destination });
  return destination;
};

export const deleteManagedFile = async (uri: string | undefined) => {
  if (!uri) {
    return;
  }

  const resolvedUri = resolveStoredFileUri(uri);
  const isManaged = MANAGED_DIRECTORIES.some((directoryName) => {
    return resolvedUri.startsWith(`${FileSystem.documentDirectory}${directoryName}/`);
  });

  if (!isManaged) {
    return;
  }

  await FileSystem.deleteAsync(resolvedUri, { idempotent: true }).catch(() => {
    // A file that can't be deleted now is picked up by the next sweep.
  });
};

// Deletes managed files that no stored record points at any more: attachments
// removed in an edit, expenses or trips that were deleted, picks that were never
// saved. Returns how many files were removed.
export const deleteUnreferencedFiles = async (referencedUris: string[]) => {
  const documentDirectory = FileSystem.documentDirectory;
  if (!documentDirectory) {
    return 0;
  }

  const referenced = new Set(referencedUris.map(resolveStoredFileUri));
  let removedCount = 0;

  for (const directoryName of MANAGED_DIRECTORIES) {
    const directoryUri = `${documentDirectory}${directoryName}`;
    const info = await FileSystem.getInfoAsync(directoryUri);
    if (!info.exists) {
      continue;
    }

    const fileNames = await FileSystem.readDirectoryAsync(directoryUri);
    for (const fileName of fileNames) {
      const fileUri = `${directoryUri}/${fileName}`;
      if (referenced.has(fileUri)) {
        continue;
      }

      await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => undefined);
      removedCount += 1;
    }
  }

  return removedCount;
};

// How many of the given local file URIs don't exist on this device, e.g. after a
// backup from another phone is restored (backups hold paths, not the files).
export const countMissingLocalFiles = async (uris: string[]) => {
  if (!FileSystem.documentDirectory) {
    return 0;
  }

  let missing = 0;
  for (const uri of uris) {
    const resolvedUri = resolveStoredFileUri(uri);
    if (!resolvedUri.startsWith('file://')) {
      continue;
    }

    const info = await FileSystem.getInfoAsync(resolvedUri).catch(() => ({ exists: false }));
    if (!info.exists) {
      missing += 1;
    }
  }

  return missing;
};
