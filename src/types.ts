/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type FileType = 'image' | 'video' | 'audio' | 'document' | 'code' | 'archive' | 'system' | 'other';

export interface ScannedFile {
  id: string;
  name: string;
  path: string;
  size: number; // in bytes
  type: FileType;
  extension: string;
  lastModified: number;
  isSelected: boolean;
  isJunk: boolean;
  isLarge: boolean;
  isDuplicate: boolean;
  duplicateGroup?: string; // hash or name+size key
  fileHandle?: FileSystemFileHandle | null;
}

export interface DiskCategoryInfo {
  id: string;
  name: string;
  description: string;
  size: number; // bytes
  filesCount: number;
  isSelected: boolean;
  iconName: string;
}

export interface SimulatedFile {
  id: string;
  name: string;
  size: number;
  path: string;
  category: string;
}

export interface DriveMetrics {
  total: number; // e.g., 512 GB in bytes
  used: number;  // bytes in use
  system: number; // system reserve
  userFiles: number; // user files
  junk: number; // cleanable bytes
}
