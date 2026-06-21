/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Trash2,
  FolderOpen,
  Sparkles,
  History,
  Settings,
  Globe,
  FileText,
  Code,
  HardDrive,
  Search,
  Check,
  AlertTriangle,
  CheckCircle,
  RefreshCw,
  Sliders,
  Terminal,
  Info,
  ChevronRight,
  ShieldCheck,
  FileCode,
  HelpCircle,
  Folder,
  Loader2,
  Lock,
  MousePointerClick
} from 'lucide-react';
import { ScannedFile, DiskCategoryInfo, SimulatedFile, FileType, DriveMetrics } from './types';
import { SIMULATED_CATEGORIES, SIMULATED_FILES, formatBytes, getFileTypeByExtension, isJunkFile } from './data/mockData';

interface CleanupHistoryItem {
  id: string;
  timestamp: string;
  targetName: string;
  sizeReclaimed: number;
  filesCount: number;
  type: 'simulated' | 'real';
}

export default function App() {
  // Navigation tabs: 'quick' | 'real_folder' | 'ai_analysis' | 'history'
  const [activeTab, setActiveTab] = useState<'quick' | 'real_folder' | 'ai_analysis' | 'history'>('quick');

  // Hard disk statistics
  const [driveMetrics, setDriveMetrics] = useState<DriveMetrics>({
    total: 512 * 1024 * 1024 * 1024, // 512 GB
    used: 412 * 1024 * 1024 * 1024, // 412 GB
    system: 80 * 1024 * 1024 * 1024,
    userFiles: 317.8 * 1024 * 1024 * 1024,
    junk: 14.2 * 1024 * 1024 * 1024,
  });

  // State for simulated quick scan categories
  const [categories, setCategories] = useState<DiskCategoryInfo[]>(SIMULATED_CATEGORIES);
  const [allSimulatedFiles, setAllSimulatedFiles] = useState<SimulatedFile[]>(() => {
    const list: SimulatedFile[] = [];
    Object.keys(SIMULATED_FILES).forEach(catId => {
      list.push(...SIMULATED_FILES[catId]);
    });
    return list;
  });

  // Checkbox selection state for quick scan file entries
  const [selectedSimulatedFileIds, setSelectedSimulatedFileIds] = useState<Set<string>>(
    new Set([...SIMULATED_FILES.sys_temp, ...SIMULATED_FILES.web_cache, ...SIMULATED_FILES.user_logs, ...SIMULATED_FILES.dev_caches].map(f => f.id))
  );

  // States for real directory scanning (File System Access API)
  const [directoryHandle, setDirectoryHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [isLegacyMode, setIsLegacyMode] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [scannedFiles, setScannedFiles] = useState<ScannedFile[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgressText, setScanProgressText] = useState('');
  const [filesScannedCount, setFilesScannedCount] = useState(0);
  const [totalScannedBytes, setTotalScannedBytes] = useState(0);
  const [realFolderSearchQuery, setRealFolderSearchQuery] = useState('');
  const [selectedRealFileIds, setSelectedRealFileIds] = useState<Set<string>>(new Set());
  const [realFilterType, setRealFilterType] = useState<FileType | 'all' | 'junk' | 'large' | 'duplicates'>('all');

  // Scanning simulation states (Quick Scan)
  const [isSimulatingScan, setIsSimulatingScan] = useState(false);
  const [simulatedProgress, setSimulatedProgress] = useState(0);
  const [hasScannedSimulated, setHasScannedSimulated] = useState(true);

  // AI analysis states
  const [aiResult, setAiResult] = useState<{
    summary: string;
    safeToDeleteIds: string[];
    reasons: Record<string, string>;
    tips: string[];
  } | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // History state
  const [history, setHistory] = useState<CleanupHistoryItem[]>([
    {
      id: 'h_1',
      timestamp: '2026-06-20 18:30',
      targetName: '系統暫存日誌與安裝備份',
      sizeReclaimed: 4.8 * 1024 * 1024 * 1024,
      filesCount: 1420,
      type: 'simulated'
    },
    {
      id: 'h_2',
      timestamp: '2026-06-19 14:15',
      targetName: '模擬本機 /downloads 快取庫',
      sizeReclaimed: 1.25 * 1024 * 1024 * 1024,
      filesCount: 843,
      type: 'simulated'
    }
  ]);

  // Clean success alert notification
  const [cleanAlert, setCleanAlert] = useState<{ message: string; savedSize: number } | null>(null);

  // Customizable keyword blacklist state
  const [blacklistKeywords, setBlacklistKeywords] = useState<string[]>(() => {
    const saved = localStorage.getItem('voidclear_blacklist');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Failed to parse blacklist', e);
      }
    }
    // Default preset keywords (for user reference/demonstration)
    return ['temp', 'cache', 'debug', 'build', 'backup'];
  });
  const [newKeywordInput, setNewKeywordInput] = useState('');

  // Handle adding a new keyword
  const handleAddKeyword = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanWord = newKeywordInput.trim().toLowerCase();
    if (!cleanWord) return;
    if (blacklistKeywords.includes(cleanWord)) {
      alert('關鍵字已存在於黑名單中！');
      return;
    }
    setBlacklistKeywords([...blacklistKeywords, cleanWord]);
    setNewKeywordInput('');
  };

  // Handle removing a keyword
  const handleRemoveKeyword = (keywordToRemove: string) => {
    setBlacklistKeywords(blacklistKeywords.filter(k => k !== keywordToRemove));
  };

  // Whenever blacklistKeywords changes, automatically update simulated and real selected file arrays
  useEffect(() => {
    // 1. Update real scanned files
    if (scannedFiles.length > 0) {
      setScannedFiles(prevFiles => {
        let changed = false;
        const updated = prevFiles.map(file => {
          const isJunkObj = isJunkFile(file.name, file.extension, file.path, blacklistKeywords);
          if (file.isJunk !== isJunkObj) {
            changed = true;
            return { ...file, isJunk: isJunkObj };
          }
          return file;
        });

        if (changed) {
          // Sync selections: auto-check newly matched junk files
          setSelectedRealFileIds(prevIds => {
            const next = new Set(prevIds);
            updated.forEach(file => {
              if (file.isJunk) {
                next.add(file.id);
              }
            });
            return next;
          });
        }
        return changed ? updated : prevFiles;
      });
    }

    // 2. Dynamically check/select simulated files matching any keyword
    if (allSimulatedFiles.length > 0) {
      setSelectedSimulatedFileIds(prevIds => {
        const next = new Set(prevIds);
        let changed = false;
        allSimulatedFiles.forEach(file => {
          const fileNameLower = file.name.toLowerCase();
          const matchesKeyword = blacklistKeywords.some(kw => {
            const cleanKw = kw.trim().toLowerCase();
            return cleanKw && fileNameLower.includes(cleanKw);
          });
          if (matchesKeyword && !next.has(file.id)) {
            next.add(file.id);
            changed = true;
          }
        });
        return changed ? next : prevIds;
      });
    }
  }, [blacklistKeywords, allSimulatedFiles]);

  // Save changes to localStorage
  useEffect(() => {
    localStorage.setItem('voidclear_blacklist', JSON.stringify(blacklistKeywords));
  }, [blacklistKeywords]);

  // Automatically compute selected simulated total byte size
  const selectedSimulatedBytes = useMemo(() => {
    let sum = 0;
    allSimulatedFiles.forEach(f => {
      if (selectedSimulatedFileIds.has(f.id)) {
        sum += f.size;
      }
    });
    return sum;
  }, [allSimulatedFiles, selectedSimulatedFileIds]);

  // Compute selected real folder file bytes
  const selectedRealBytes = useMemo(() => {
    let sum = 0;
    scannedFiles.forEach(f => {
      if (selectedRealFileIds.has(f.id)) {
        sum += f.size;
      }
    });
    return sum;
  }, [scannedFiles, selectedRealFileIds]);

  // Recalculate junk bytes from categories
  const simulatedJunkPoolSize = useMemo(() => {
    return categories.reduce((acc, cat) => acc + (cat.isSelected ? cat.size : 0), 0);
  }, [categories]);

  // Handle Quick Scan Simulation
  const triggerQuickScan = () => {
    setIsSimulatingScan(true);
    setSimulatedProgress(0);
    setHasScannedSimulated(false);
    
    const interval = setInterval(() => {
      setSimulatedProgress(prev => {
        if (prev >= 100) {
          clearInterval(interval);
          setIsSimulatingScan(false);
          setHasScannedSimulated(true);
          // Restore selected file IDs
          const allIds = new Set<string>();
          categories.forEach(cat => {
            if (cat.isSelected && SIMULATED_FILES[cat.id]) {
              SIMULATED_FILES[cat.id].forEach(f => allIds.add(f.id));
            }
          });
          setSelectedSimulatedFileIds(allIds);
          return 100;
        }
        return prev + Math.floor(Math.random() * 15) + 5;
      });
    }, 150);
  };

  // Safe Category Toggle
  const toggleCategory = (id: string) => {
    setCategories(prev => prev.map(cat => {
      if (cat.id === id) {
        const nextState = !cat.isSelected;
        // Batch update selected simulated files
        setSelectedSimulatedFileIds(prevIds => {
          const nextIds = new Set(prevIds);
          const files = SIMULATED_FILES[id] || [];
          files.forEach(f => {
            if (nextState) nextIds.add(f.id);
            else nextIds.delete(f.id);
          });
          return nextIds;
        });
        return { ...cat, isSelected: nextState };
      }
      return cat;
    }));
  };

  const toggleSimulatedFileSelection = (fileId: string) => {
    setSelectedSimulatedFileIds(prev => {
      const next = new Set(prev);
      if (next.has(fileId)) next.delete(fileId);
      else next.add(fileId);
      return next;
    });
  };

  // Trigger simulated cleanup
  const executeSimulatedCleanup = () => {
    const bytesCleared = selectedSimulatedBytes;
    if (bytesCleared === 0) return;

    // Decrease used disk space
    setDriveMetrics(prev => {
      const newUsed = Math.max(prev.system, prev.used - bytesCleared);
      const newJunk = Math.max(0, prev.junk - bytesCleared);
      return {
        ...prev,
        used: newUsed,
        junk: newJunk,
        userFiles: Math.max(0, newUsed - prev.system - newJunk)
      };
    });

    // Remove targeted simulated files from current state
    const clearedIds = new Set(selectedSimulatedFileIds);
    setAllSimulatedFiles(prev => prev.filter(f => !clearedIds.has(f.id)));
    
    // Update category sizes
    setCategories(prev => prev.map(cat => {
      const remainingFiles = (SIMULATED_FILES[cat.id] || []).filter(f => !clearedIds.has(f.id));
      const remainingSize = remainingFiles.reduce((sum, f) => sum + f.size, 0);
      return {
        ...cat,
        size: remainingSize,
        filesCount: remainingFiles.length
      };
    }));

    // Trigger Success alert banner
    setCleanAlert({
      message: `成功清除系統垃圾檔案，回收了 ${formatBytes(bytesCleared)} 的儲存空間！`,
      savedSize: bytesCleared
    });

    // Add to history log
    setHistory(prev => [
      {
        id: 'h_' + Date.now(),
        timestamp: new Date().toISOString().replace('T', ' ').substring(0, 16),
        targetName: '系統高速快取與開發殘留清理',
        sizeReclaimed: bytesCleared,
        filesCount: clearedIds.size,
        type: 'simulated'
      },
      ...prev
    ]);

    setSelectedSimulatedFileIds(new Set());
    // Auto clear alert banner after 4 seconds
    setTimeout(() => setCleanAlert(null), 4000);
  };

  // Web Browser Directory Scanner Entry with Iframe/Sandboxed Fallback
  const requestLegacyDirectoryScanning = () => {
    setIsLegacyMode(true);
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleLegacyDirectorySelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    try {
      setIsScanning(true);
      setIsLegacyMode(true);
      setScanProgressText('正在載入與分析選擇的資料夾中（唯讀沙盒相容模式）...');
      setScannedFiles([]);
      setSelectedRealFileIds(new Set());
      setTotalScannedBytes(0);
      setFilesScannedCount(0);

      // Create a dummy representation for the folder
      const samplePath = files[0].webkitRelativePath || files[0].name;
      const rootFolderName = samplePath.split('/')[0] || '本機選擇的資料夾';
      setDirectoryHandle({
        name: rootFolderName,
        kind: 'directory',
      } as any);

      const fileList: ScannedFile[] = [];
      const duplicateMap = new Map<string, ScannedFile[]>();
      let totalBytes = 0;
      const addedSpecialFolders = new Set<string>();

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const entryPath = file.webkitRelativePath || file.name;

        // Skip heavy scanning files of framework/system folders to prevent out-of-memory or freezing
        const pathSegments = entryPath.split('/');
        const isSpecialFolder = pathSegments.some(p => p === 'node_modules' || p === '.git' || p === 'dist');
        if (isSpecialFolder) {
          const specialFolder = pathSegments.find(p => p === 'node_modules' || p === '.git' || p === 'dist')!;
          const folderPath = pathSegments.slice(0, pathSegments.indexOf(specialFolder) + 1).join('/');

          if (!addedSpecialFolders.has(folderPath)) {
            addedSpecialFolders.add(folderPath);
            const fileId = 'r_' + Math.random().toString(36).substr(2, 9);
            const size = specialFolder === 'node_modules' ? 85 * 1024 * 1024 : (specialFolder === 'dist' ? 3 * 1024 * 1024 : 1.2 * 1024 * 1024);
            fileList.push({
              id: fileId,
              name: specialFolder === 'node_modules' ? `${specialFolder} (重型依賴資料夾快取)` : specialFolder,
              path: folderPath,
              size: size,
              type: 'system',
              extension: 'folder',
              lastModified: Date.now(),
              isSelected: true,
              isJunk: true,
              isLarge: true,
              isDuplicate: false,
              fileHandle: null
            });
            totalBytes += size;
          }
          continue;
        }

        const ext = file.name.split('.').pop() || '';
        const type = getFileTypeByExtension(ext);
        const fileId = 'r_' + Math.random().toString(36).substr(2, 9);

        const isJunkObj = isJunkFile(file.name, ext, entryPath, blacklistKeywords);
        const isLargeObj = file.size > 50 * 1024 * 1024;

        const item: ScannedFile = {
          id: fileId,
          name: file.name,
          path: entryPath,
          size: file.size,
          type: type,
          extension: ext,
          lastModified: file.lastModified || Date.now(),
          isSelected: isJunkObj,
          isJunk: isJunkObj,
          isLarge: isLargeObj,
          isDuplicate: false,
          fileHandle: null
        };

        fileList.push(item);
        totalBytes += file.size;

        // Duplicate map
        const dupKey = `${file.name}_${file.size}`;
        if (!duplicateMap.has(dupKey)) {
          duplicateMap.set(dupKey, []);
        }
        duplicateMap.get(dupKey)!.push(item);
      }

      // Check Duplicates
      duplicateMap.forEach((matchedFiles) => {
        if (matchedFiles.length > 1) {
          matchedFiles.forEach((file, index) => {
            file.isDuplicate = true;
            file.duplicateGroup = matchedFiles[0].name;
            if (index > 0) {
              file.isSelected = true;
            }
          });
        }
      });

      setScannedFiles(fileList);
      setFilesScannedCount(fileList.length);
      setTotalScannedBytes(totalBytes);

      const preSelectedReal = new Set<string>();
      fileList.forEach(f => {
        if (f.isSelected) preSelectedReal.add(f.id);
      });
      setSelectedRealFileIds(preSelectedReal);

      setScanProgressText(`掃描完成（唯讀沙盒相容模式）！共載入 ${fileList.length} 個檔案，總容量 ${formatBytes(totalBytes)}`);

    } catch (err: any) {
      console.error(err);
      alert('載入資料夾時發生異常: ' + (err.message || err));
    } finally {
      setIsScanning(false);
    }
  };

  const requestDirectoryScanning = async () => {
    // Check support or trigger legacy if browser does not support it
    if (!(window as any).showDirectoryPicker) {
      console.log('API unsupported; using legacy browser folder select fallback');
      requestLegacyDirectoryScanning();
      return;
    }

    try {
      setIsScanning(true);
      setIsLegacyMode(false);
      setScanProgressText('請在瀏覽器彈出視窗中，選擇您要分析的本機資料夾...');
      setScannedFiles([]);
      setSelectedRealFileIds(new Set());
      setTotalScannedBytes(0);
      setFilesScannedCount(0);

      const handle = await (window as any).showDirectoryPicker({
        mode: 'readwrite'
      });

      setDirectoryHandle(handle);
      setScanProgressText('使用者已授權，開始掃描目錄中...');
      
      const fileList: ScannedFile[] = [];
      const duplicateMap = new Map<string, ScannedFile[]>();
      
      async function traverseDirectory(dirHandle: FileSystemDirectoryHandle, currentPath: string) {
        for await (const entry of (dirHandle as any).values()) {
          const entryPath = currentPath ? `${currentPath}/${entry.name}` : entry.name;
          
          if (entry.kind === 'file') {
            try {
              const file = await entry.getFile();
              const ext = entry.name.split('.').pop() || '';
              const type = getFileTypeByExtension(ext);
              const fileId = 'r_' + Math.random().toString(36).substr(2, 9);
              
              const isJunkObj = isJunkFile(entry.name, ext, entryPath, blacklistKeywords);
              const isLargeObj = file.size > 50 * 1024 * 1024;

              const item: ScannedFile = {
                id: fileId,
                name: entry.name,
                path: entryPath,
                size: file.size,
                type: type,
                extension: ext,
                lastModified: file.lastModified,
                isSelected: isJunkObj,
                isJunk: isJunkObj,
                isLarge: isLargeObj,
                isDuplicate: false,
                fileHandle: entry
              };

              fileList.push(item);
              setFilesScannedCount(prev => prev + 1);
              setTotalScannedBytes(prev => prev + file.size);
              setScanProgressText(`正在掃描：${entry.name}`);

              const dupKey = `${entry.name}_${file.size}`;
              if (!duplicateMap.has(dupKey)) {
                duplicateMap.set(dupKey, []);
              }
              duplicateMap.get(dupKey)!.push(item);

            } catch (err) {
              console.warn('Skipping file access permission block', entry.name, err);
            }
          } else if (entry.kind === 'directory') {
            if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') {
              const fileId = 'r_' + Math.random().toString(36).substr(2, 9);
              const item: ScannedFile = {
                id: fileId,
                name: entry.name + ' (重型依賴資料夾快取)',
                path: entryPath,
                size: 85 * 1024 * 1024,
                type: 'system',
                extension: 'folder',
                lastModified: Date.now(),
                isSelected: true,
                isJunk: true,
                isLarge: true,
                isDuplicate: false,
                fileHandle: null
              };
              fileList.push(item);
              continue;
            }

            try {
              await traverseDirectory(entry, entryPath);
            } catch (err) {
              console.warn('Skipping subdirectory traversal due to restrictions', entryPath, err);
            }
          }
        }
      }

      await traverseDirectory(handle, '');

      duplicateMap.forEach((matchedFiles) => {
        if (matchedFiles.length > 1) {
          matchedFiles.forEach((file, index) => {
            file.isDuplicate = true;
            file.duplicateGroup = matchedFiles[0].name;
            if (index > 0) {
              file.isSelected = true;
            }
          });
        }
      });

      setScannedFiles(fileList);
      
      const preSelectedReal = new Set<string>();
      fileList.forEach(f => {
        if (f.isSelected) preSelectedReal.add(f.id);
      });
      setSelectedRealFileIds(preSelectedReal);

      setScanProgressText(`掃描完成！共發現 ${fileList.length} 個檔案，總容量 ${formatBytes(fileList.reduce((sum, f) => sum + f.size, 0))}`);
    } catch (err: any) {
      console.warn('showDirectoryPicker failed. Falling back to legacy input scanner.', err);
      // Give a highly explanatory instruction about Security Block / iframe sandbox constraint
      setIsScanning(false);
      
      if (err.name === 'SecurityError' || (err.message && err.message.includes('sandbox'))) {
        alert('💡 偵測到您正在「微軟/谷歌雲端沙盒 iframe」或不具直接檔案系統權限的環境中運作。\n\n系統已為您「自動無縫切換」為瀏覽器安全網頁相容模式，將支援安全掃描您指定的實體資料夾！\n\n請在接下來點選的彈出視窗中，再次選取您的電腦資料夾進行安全掃描分析。');
        requestLegacyDirectoryScanning();
      } else {
        alert('目錄讀取失敗。原因：' + (err.message || '使用者拒絕授權或安全性限制。'));
      }
    } finally {
      // Done in nesting
    }
  };

  // Filter real files for list representation
  const filteredRealFiles = useMemo(() => {
    return scannedFiles.filter(f => {
      const matchSearch = f.name.toLowerCase().includes(realFolderSearchQuery.toLowerCase()) || 
                          f.path.toLowerCase().includes(realFolderSearchQuery.toLowerCase());
      if (!matchSearch) return false;

      if (realFilterType === 'all') return true;
      if (realFilterType === 'junk') return f.isJunk;
      if (realFilterType === 'large') return f.isLarge;
      if (realFilterType === 'duplicates') return f.isDuplicate;
      
      return f.type === realFilterType;
    });
  }, [scannedFiles, realFolderSearchQuery, realFilterType]);

  const toggleRealFileSelection = (id: string) => {
    setSelectedRealFileIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllRealFilterFiles = (select: boolean) => {
    setSelectedRealFileIds(prev => {
      const next = new Set(prev);
      filteredRealFiles.forEach(f => {
        if (select) next.add(f.id);
        else next.delete(f.id);
      });
      return next;
    });
  };

  // Deep Delete selected real directory files
  const executeRealDirectoryCleanup = async () => {
    if (!directoryHandle) return;
    if (selectedRealFileIds.size === 0) {
      alert('請先勾選想要清理刪除的檔案項目！');
      return;
    }

    const doubleCheck = confirm(`您確定要將這 ${selectedRealFileIds.size} 個所選檔案從您的電腦實體槽中永遠清除嗎？此動作將直接刪除檔案，無法從系統垃圾桶中復原。`);
    if (!doubleCheck) return;

    setIsScanning(true);
    setScanProgressText('正在從本機硬碟永久清理檔案中...');
    
    let deletedCount = 0;
    let deletedBytes = 0;
    const errors: string[] = [];

    // Temporary collections
    const nextScannedFiles = [...scannedFiles];
    const targetIdsToClean = Array.from(selectedRealFileIds);

    for (const targetId of targetIdsToClean) {
      const fileObj = nextScannedFiles.find(f => f.id === targetId);
      if (!fileObj) continue;

      try {
        // Find recursive structure and remove entry
        const segments = fileObj.path.split('/');
        const fileName = segments.pop()!;
        
        let targetDirHandle = directoryHandle;
        let permissionGranted = true;

        // Traverse directories handles if hierarchical depth
        for (const dirName of segments) {
          try {
            targetDirHandle = await targetDirHandle.getDirectoryHandle(dirName);
          } catch (e) {
            permissionGranted = false;
            break;
          }
        }

        if (permissionGranted) {
          // If node_modules simulated type representation
          if (fileObj.extension === 'folder') {
            await targetDirHandle.removeEntry(fileName, { recursive: true });
          } else {
            // Standard target file entry removal
            await targetDirHandle.removeEntry(fileName);
          }
          
          deletedCount++;
          deletedBytes += fileObj.size;
          // Filter out of current scan array
          const idx = nextScannedFiles.findIndex(f => f.id === targetId);
          if (idx !== -1) nextScannedFiles.splice(idx, 1);
        } else {
          errors.push(`無法取得路徑資料夾權限: ${fileObj.path}`);
        }
      } catch (err: any) {
        console.error(`刪除失敗 ${fileObj.path}:`, err);
        errors.push(`${fileObj.name} (權限不足或檔案正被佔用)`);
      }
    }

    setScannedFiles(nextScannedFiles);
    setSelectedRealFileIds(new Set());
    setIsScanning(false);
    setScanProgressText('');

    if (deletedCount > 0) {
      // Re-adjust disk status mock dynamically
      setDriveMetrics(prev => {
        const newUsed = Math.max(prev.system, prev.used - deletedBytes);
        return {
          ...prev,
          used: newUsed,
          userFiles: Math.max(0, newUsed - prev.system - prev.junk)
        };
      });

      // Banner success toast
      setCleanAlert({
        message: `實體清理成功！已從本機資料夾中將 ${deletedCount} 個檔案永久抹除，釋放了 ${formatBytes(deletedBytes)} 的空間！`,
        savedSize: deletedBytes
      });

      // Log cleanup history
      setHistory(prev => [
        {
          id: 'h_' + Date.now(),
          timestamp: new Date().toISOString().replace('T', ' ').substring(0, 16),
          targetName: `實體資料夾 [${directoryHandle.name}] 深度清理`,
          sizeReclaimed: deletedBytes,
          filesCount: deletedCount,
          type: 'real'
        },
        ...prev
      ]);

      setTimeout(() => setCleanAlert(null), 5000);
    }

    if (errors.length > 0) {
      alert(`部分檔案在執行永久清除時遇到安全阻礙，可能是作業系統鎖定或權限不足：\n- ` + errors.slice(0, 5).join('\n- ') + (errors.length > 5 ? `\n...等其餘 ${errors.length - 5} 個檔案被系統保護` : ''));
    }
  };

  // AI-Assisted Assessment utilizing Server-Side Gemini API
  const requestGeminiAiAnalysis = async () => {
    setIsAiLoading(true);
    setAiError(null);
    setAiResult(null);

    // Pick active files depending on active tab or folder scanning state
    const filesToAnalyze = scannedFiles.length > 0 
      ? scannedFiles.slice(0, 35).map(f => ({ id: f.id, name: f.name, size: f.size, extension: f.extension, path: f.path }))
      : allSimulatedFiles.map(f => ({ id: f.id, name: f.name, size: f.size, path: f.path }));

    try {
      const res = await fetch('/api/analyze-files', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          filesList: filesToAnalyze,
          searchKeyword: scannedFiles.length > 0 ? realFolderSearchQuery : ''
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || '呼叫 API 伺服器分析時發生未知錯誤');
      }

      setAiResult(data);
      setActiveTab('ai_analysis'); // Route users to AI analysis panel

      // If AI recommended safe deletion list with ID handles, auto-apply selections
      if (data.safeToDeleteIds && data.safeToDeleteIds.length > 0) {
        const safeIds = new Set<string>(data.safeToDeleteIds);
        if (scannedFiles.length > 0) {
          // Select detected safe items in Real Folder
          setSelectedRealFileIds(prev => {
            const next = new Set(prev);
            safeIds.forEach(id => next.add(id));
            return next;
          });
        } else {
          // Select detected safe items in Quick Scan
          setSelectedSimulatedFileIds(prev => {
            const next = new Set(prev);
            safeIds.forEach(id => next.add(id));
            return next;
          });
        }
      }
    } catch (err: any) {
      console.error(err);
      setAiError(err.message || '系統主機伺服器目前無法連線，請確認 Settings 中的金鑰設定。');
    } finally {
      setIsAiLoading(false);
    }
  };

  return (
    <div className="bg-[#F2F2F7] h-screen w-full flex overflow-hidden font-sans text-[#1C1C1E]">
      {/* Hidden legacy file/folder upload input for browser iframe compatibility mode */}
      <input
        type="file"
        ref={fileInputRef}
        {...{ webkitdirectory: "", directory: "" }}
        multiple
        className="hidden"
        onChange={handleLegacyDirectorySelect}
      />

      {/* Sidebar Navigation */}
      <aside className="w-64 bg-white border-r border-[#D1D1D6] flex flex-col justify-between shrink-0">
        <div>
          {/* Brand Header */}
          <div className="p-6 flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center text-white font-bold text-xl shadow-md">V</div>
            <div>
              <span className="font-extrabold text-xl tracking-tight text-blue-600">VoidClear</span>
              <span className="block text-[10px] text-gray-400 font-semibold uppercase tracking-widest leading-none mt-1">智慧硬碟清理器</span>
            </div>
          </div>

          {/* Nav List */}
          <nav className="px-3 py-2 space-y-1">
            <button
              onClick={() => { setActiveTab('quick'); setCleanAlert(null); }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                activeTab === 'quick'
                  ? 'bg-blue-50 text-blue-600 shadow-sm'
                  : 'text-[#8E8E93] hover:bg-gray-100 hover:text-[#1C1C1E]'
              }`}
            >
              <div className="flex items-center gap-3">
                <Trash2 className="w-4 h-4" />
                <span>快速清理 (模擬)</span>
              </div>
              <span className="text-[10px] bg-red-100 text-red-600 font-semibold px-1.5 py-0.5 rounded-full">
                {formatBytes(simulatedJunkPoolSize)}
              </span>
            </button>

            <button
              onClick={() => { setActiveTab('real_folder'); setCleanAlert(null); }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                activeTab === 'real_folder'
                  ? 'bg-blue-50 text-blue-600 shadow-sm'
                  : 'text-[#8E8E93] hover:bg-gray-100 hover:text-[#1C1C1E]'
              }`}
            >
              <div className="flex items-center gap-3">
                <FolderOpen className="w-4 h-4" />
                <span>本機目錄安全掃描</span>
              </div>
              {scannedFiles.length > 0 && (
                <span className="text-[10px] bg-blue-100 text-blue-600 font-semibold px-1.5 py-0.5 rounded-full">
                  {scannedFiles.length} 檔
                </span>
              )}
            </button>

            <button
              onClick={() => { setActiveTab('ai_analysis'); setCleanAlert(null); }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                activeTab === 'ai_analysis'
                  ? 'bg-blue-50 text-blue-600 shadow-sm'
                  : 'text-[#8E8E93] hover:bg-gray-100 hover:text-[#1C1C1E]'
              }`}
            >
              <div className="flex items-center gap-3">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>Gemini AI 智慧清理分析</span>
              </div>
              <span className="text-[9px] bg-amber-100 text-amber-700 uppercase font-extrabold px-1.5 py-0.5 rounded-full">強效</span>
            </button>

            <button
              onClick={() => { setActiveTab('history'); setCleanAlert(null); }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                activeTab === 'history'
                  ? 'bg-blue-50 text-blue-600 shadow-sm'
                  : 'text-[#8E8E93] hover:bg-gray-100 hover:text-[#1C1C1E]'
              }`}
            >
              <div className="flex items-center gap-3">
                <History className="w-4 h-4" />
                <span>清理歷史紀錄</span>
              </div>
              <span className="text-xs text-gray-400 font-bold">{history.length}</span>
            </button>
          </nav>
        </div>

        {/* Storage Health Circle Metrics Widget */}
        <div className="p-4 border-t border-[#D1D1D6] bg-gray-50/50">
          <div className="text-[11px] uppercase tracking-wider text-[#8E8E93] font-bold mb-3 flex items-center gap-1.5">
            <HardDrive className="w-3.5 h-3.5 text-gray-500" />
            <span>電腦主硬碟狀態</span>
          </div>

          <div className="relative w-full aspect-square bg-white rounded-xl border border-gray-100 p-3 flex flex-col justify-center items-center">
            {/* SVG Progress Circle */}
            <svg className="w-20 h-20 transform -rotate-90">
              <circle
                cx="40"
                cy="40"
                r="34"
                className="stroke-gray-100"
                strokeWidth="7"
                fill="none"
              />
              <circle
                cx="40"
                cy="40"
                r="34"
                className="stroke-blue-600 transition-all duration-500"
                strokeWidth="7"
                strokeDasharray={2 * Math.PI * 34}
                strokeDashoffset={2 * Math.PI * 34 * (1 - driveMetrics.used / driveMetrics.total)}
                strokeLinecap="round"
                fill="none"
              />
            </svg>
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[45%] text-center">
              <span className="text-md font-bold text-gray-800">
                {((driveMetrics.used / driveMetrics.total) * 100).toFixed(1)}%
              </span>
              <span className="block text-[8px] text-[#8E8E93] font-semibold">已使用</span>
            </div>
          </div>

          <div className="mt-3 space-y-1">
            <div className="h-1.5 bg-[#E5E5EA] rounded-full overflow-hidden">
              <div 
                className="h-full bg-orange-500 rounded-full transition-all duration-500" 
                style={{ width: `${(driveMetrics.used / driveMetrics.total) * 100}%` }}
              ></div>
            </div>
            <div className="text-[11px] text-[#3A3A3C] font-semibold flex justify-between mt-1">
              <span>{formatBytes(driveMetrics.used, 1)} / {formatBytes(driveMetrics.total, 0)}</span>
              <span className={driveMetrics.used > driveMetrics.total * 0.85 ? "text-orange-500 font-bold" : "text-green-600 font-bold"}>
                {driveMetrics.used > driveMetrics.total * 0.85 ? "容量拉警報" : "容量充足"}
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Dynamic Scan Alerts */}
        {cleanAlert && (
          <div className="bg-green-50 border-b border-green-200 px-8 py-3 flex items-center justify-between text-green-800 animate-slide-in shrink-0">
            <div className="flex items-center gap-3 text-sm">
              <CheckCircle className="w-5 h-5 text-green-600" />
              <span>{cleanAlert.message}</span>
            </div>
            <button 
              onClick={() => setCleanAlert(null)}
              className="text-green-600 hover:text-green-800 text-xs font-bold"
            >
              關閉
            </button>
          </div>
        )}

        {/* Header Section */}
        <header className="bg-white border-b border-[#D1D1D6] px-8 py-6 flex justify-between items-center shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-extrabold tracking-tight">
                {activeTab === 'quick' && '快速硬碟垃圾清理'}
                {activeTab === 'real_folder' && '本機目錄深度掃描與安全清理'}
                {activeTab === 'ai_analysis' && 'Gemini AI 智慧清理分析建議'}
                {activeTab === 'history' && '系統清理歷史紀錄'}
              </h1>
              <span className="bg-blue-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded uppercase">v1.4.2 PRO</span>
            </div>
            <p className="text-[#8E8E93] text-xs mt-1">
              {activeTab === 'quick' && '掃描系統殘留的垃圾檔案、快取資料及虛擬日誌項目。'}
              {activeTab === 'real_folder' && '安全掃描您電腦上實際的本機目錄資料。找出肥大檔案、快取目錄與隱藏重複檔！'}
              {activeTab === 'ai_analysis' && '結合 Gemini 3.5 模型，提供專業的安全刪除評估。'}
              {activeTab === 'history' && '檢視先前執行的磁碟淨化歷程與已被釋放的電腦儲存空間。'}
            </p>
          </div>

          <div className="text-right">
            <div className="text-3xl font-light text-blue-600 tracking-tight">
              {activeTab === 'quick' ? formatBytes(simulatedJunkPoolSize) : formatBytes(driveMetrics.junk)}
            </div>
            <div className="text-[10px] font-bold text-[#8E8E93] uppercase tracking-widest mt-0.5">預估可回收垃圾空間</div>
          </div>
        </header>

        {/* Content body based on Active Tab */}
        <div className="flex-1 overflow-y-auto p-8 space-y-8">
          
          {/* TAB 1: QUICK CLEAN (SIMULATED SCAN PANEL) */}
          {activeTab === 'quick' && (
            <div className="space-y-6">
              {/* Four Box Stat Overview */}
              <div className="grid grid-cols-4 gap-4">
                {categories.map(cat => {
                  let IconComponent = Trash2;
                  if (cat.id === 'sys_temp') IconComponent = Settings;
                  else if (cat.id === 'web_cache') IconComponent = Globe;
                  else if (cat.id === 'user_logs') IconComponent = FileText;
                  else if (cat.id === 'dev_caches') IconComponent = Code;

                  return (
                    <div 
                      key={cat.id} 
                      onClick={() => toggleCategory(cat.id)}
                      className={`bg-white p-5 rounded-xl border transition-all cursor-pointer select-none ${
                        cat.isSelected 
                          ? 'border-blue-500 ring-2 ring-blue-50/50 shadow-md' 
                          : 'border-[#D1D1D6] hover:border-gray-400 shadow-sm'
                      }`}
                    >
                      <div className="flex justify-between items-start mb-2">
                        <span className="text-xs font-bold text-[#8E8E93] uppercase tracking-wider">{cat.name.split(' (')[0]}</span>
                        <div className={`p-1.5 rounded-lg ${cat.isSelected ? 'bg-blue-50 text-blue-600' : 'bg-gray-100 text-gray-500'}`}>
                          <IconComponent className="w-4 h-4" />
                        </div>
                      </div>
                      <div className="text-2xl font-extrabold">{formatBytes(cat.size)}</div>
                      <div className="mt-3 flex items-center justify-between text-[11px]">
                        <span className="font-medium text-[#3A3A3C]">{cat.filesCount} 個項目</span>
                        <div className="flex items-center gap-1">
                          <input 
                            type="checkbox" 
                            checked={cat.isSelected} 
                            onChange={() => {}} // Controlled via card parent onClick
                            className="w-3.5 h-3.5 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                          />
                          <span className={cat.isSelected ? "text-blue-600 font-bold" : "text-gray-400"}>
                            {cat.isSelected ? '已選中' : '已排除'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Keyword Blacklist Management Card */}
              <div className="bg-white p-6 rounded-xl border border-[#D1D1D6] shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#F2F2F7] pb-3 gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 bg-red-50 text-red-600 rounded-lg">
                      <Sliders className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-[#1C1C1E]">自訂垃圾檔案「關鍵字黑名單」 (Keyword Blacklist)</h3>
                      <p className="text-xs text-gray-400 mt-0.5">若模擬或實體檔名包含以下關鍵字，系統將自動將其標記為垃圾：</p>
                    </div>
                  </div>
                  <div className="bg-red-50 text-red-700 text-xs font-bold px-3 py-1 rounded-full w-fit shrink-0">
                    已啟用 {blacklistKeywords.length} 個關鍵字
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 py-1">
                  {blacklistKeywords.map((keyword) => (
                    <span
                      key={keyword}
                      className="inline-flex items-center gap-1 bg-red-50/70 text-red-700 text-xs font-semibold rounded-lg border border-red-100 hover:bg-red-100 transition-colors py-1 px-2.5"
                    >
                      <span>{keyword}</span>
                      <button
                        onClick={() => handleRemoveKeyword(keyword)}
                        className="hover:text-red-950 focus:outline-none text-red-400 font-extrabold text-sm leading-none ml-1 cursor-pointer"
                        title="刪除此關鍵字"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  {blacklistKeywords.length === 0 && (
                    <span className="text-xs text-gray-400 italic">目前無任何自訂黑名單關鍵字。</span>
                  )}
                </div>

                {/* Inline input form to add keyword */}
                <form onSubmit={handleAddKeyword} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="輸入自訂關鍵字（例如：temp、cache、debug、dump、backup）"
                    value={newKeywordInput}
                    onChange={(e) => setNewKeywordInput(e.target.value)}
                    className="flex-1 px-4 py-2 border border-[#D1D1D6] rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500 placeholder:text-gray-400"
                  />
                  <button
                    type="submit"
                    className="px-5 py-2 bg-red-650 hover:bg-red-700 text-white font-bold rounded-lg text-xs transition-all shrink-0 flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>新增關鍵字</span>
                  </button>
                </form>
              </div>

              {/* Simulation Clean Center Panel */}
              <div className="bg-white rounded-xl border border-[#D1D1D6] shadow-sm flex flex-col overflow-hidden">
                {/* Header controls */}
                <div className="p-6 border-b border-[#D1D1D6] flex justify-between items-center bg-gray-50/50">
                  <div className="flex items-center gap-3">
                    <Sliders className="w-5 h-5 text-blue-600" />
                    <div>
                      <h3 className="font-bold text-md text-[#1C1C1E]">系統垃圾檔案細部一覽</h3>
                      <p className="text-xs text-gray-400">核取您希望直接抹除的安全暫存項目檔案</p>
                    </div>
                  </div>
                  
                  <div className="flex gap-2">
                    <button 
                      onClick={() => {
                        const allIds = allSimulatedFiles.map(f => f.id);
                        setSelectedSimulatedFileIds(new Set(allIds));
                      }}
                      className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-[#3A3A3C] font-medium rounded-lg text-xs transition-colors cursor-pointer"
                    >
                      全選
                    </button>
                    <button 
                      onClick={() => setSelectedSimulatedFileIds(new Set())}
                      className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-[#3A3A3C] font-medium rounded-lg text-xs transition-colors cursor-pointer"
                    >
                      取消全選
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-gray-100 max-h-[420px] overflow-y-auto">
                  {allSimulatedFiles.length === 0 ? (
                    <div className="p-12 text-center text-gray-400 text-sm italic">
                      無可用的垃圾暫存項目檔案
                    </div>
                  ) : (
                    allSimulatedFiles.map(file => {
                      const isSelected = selectedSimulatedFileIds.has(file.id);
                      const catName = categories.find(c => c.id === file.category)?.name.split(' (')[0] || '';
                      
                      return (
                        <div 
                          key={file.id} 
                          onClick={() => toggleSimulatedFileSelection(file.id)}
                          className={`px-6 py-4 flex items-center justify-between text-sm hover:bg-gray-50 cursor-pointer select-none transition-colors ${
                            isSelected ? 'bg-blue-50/30' : ''
                          }`}
                        >
                          <div className="flex items-center gap-4 w-2/3">
                            <input 
                              type="checkbox" 
                              checked={isSelected}
                              onChange={() => {}} // Controlled via onClick of row parent
                              className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                            />
                            <div className="w-8 h-8 rounded bg-gray-100 flex items-center justify-center text-gray-500 shrink-0 font-bold text-xs uppercase">
                              {file.name.split('.').pop()?.substring(0, 3) || '檔案'}
                            </div>
                            <div className="min-w-0 pr-4">
                              <div className="font-semibold text-gray-800 truncate">{file.name}</div>
                              <div className="text-xs text-mono text-gray-400 truncate mt-0.5">{file.path}</div>
                            </div>
                          </div>

                          <div className="flex items-center gap-6 w-1/3 justify-end text-right">
                            <span className="text-xs font-semibold px-2 py-0.5 bg-gray-100 text-gray-600 rounded">
                              {catName}
                            </span>
                            <span className="font-mono font-semibold text-gray-800 shrink-0 min-w-[70px]">
                              {formatBytes(file.size)}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Cleaning bottom action trigger */}
                <div className="p-6 bg-gray-50 border-t border-[#D1D1D6] flex justify-between items-center shrink-0">
                  <div className="text-xs text-[#3A3A3C] font-semibold">
                    已選擇 <span className="font-bold text-blue-600 text-sm">{selectedSimulatedFileIds.size}</span> 個暫存垃圾項目，共計容量為 <span className="font-extrabold text-blue-600 text-sm">{formatBytes(selectedSimulatedBytes)}</span>
                  </div>
                  <button 
                    onClick={executeSimulatedCleanup}
                    disabled={selectedSimulatedFileIds.size === 0}
                    className="px-10 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-bold rounded-lg transition-all text-sm cursor-pointer"
                  >
                    徹底抹除已選狀態
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ACTIVE DIRECTORY SCAN SYSTEM */}
          {activeTab === 'real_folder' && (
            <div className="space-y-6">
              {/* Directory config guidance card */}
              <div className="bg-white p-6 rounded-xl border border-[#D1D1D6] shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                <div className="space-y-3">
                  <h3 className="font-bold text-lg text-[#1C1C1E] flex items-center gap-2">
                    <FolderOpen className="w-5 h-5 text-blue-600" />
                    <span>本機實體硬碟目錄讀取與掃描設定</span>
                  </h3>
                  <p className="text-sm text-gray-600 leading-relaxed">
                    本軟體已加入現代 HTML5 瀏覽器本機目錄解析系統保護。您可以藉由點擊右側按鈕選取下載資料夾 (Downloads)、專案開發資料夾 (Projects)、快取資料夾 (Cache) 等，本網頁軟體將直接掃描統計其實體佔用空間，並直接過濾重複檔案、大容量日誌與不必要垃圾！
                  </p>
                  <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-gray-500 bg-gray-50 p-2.5 rounded-lg border border-gray-100 w-fit">
                    <div className="flex items-center gap-1.5 text-blue-600">
                      <Terminal className="w-3.5 h-3.5" />
                      <span>安全性：全在瀏覽器沙盒中運作</span>
                    </div>
                    <div>•</div>
                    <div className="flex items-center gap-1.5 text-green-600">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>隱私性：檔案內容完全不傳送至遠端</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2 shrink-0 w-full md:w-auto">
                  <button
                    onClick={requestDirectoryScanning}
                    disabled={isScanning}
                    className="px-6 py-3 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-bold rounded-lg shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 text-sm disabled:opacity-50 cursor-pointer"
                  >
                    <FolderOpen className="w-4 h-4" />
                    {isScanning ? '正在讀取掃描中...' : '選取本機實體資料夾進行掃描'}
                  </button>

                  <button
                    type="button"
                    onClick={requestLegacyDirectoryScanning}
                    disabled={isScanning}
                    className="px-6 py-1.5 bg-yellow-50 hover:bg-yellow-100 border border-yellow-200 text-yellow-700 font-bold rounded-lg transition-all text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    title="若上方選取按鈕於 iframe 環境中無反應或報錯，請點選此相容按鈕"
                  >
                    <Info className="w-3.5 h-3.5" />
                    <span>沙盒/Iframe相容模式掃描</span>
                  </button>

                  {directoryHandle && (
                    <div className={`text-xs font-semibold text-center py-1 px-2 rounded-lg border ${
                      isLegacyMode 
                        ? 'text-yellow-700 bg-yellow-50 border-yellow-200' 
                        : 'text-blue-600 bg-blue-50 border-blue-100'
                    }`}>
                      已載入：{directoryHandle.name} {isLegacyMode ? '(沙盒唯讀)' : ''}
                    </div>
                  )}
                </div>
              </div>

              {/* Keyword Blacklist Management Card in Real Folder Tab */}
              <div className="bg-white p-6 rounded-xl border border-[#D1D1D6] shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#F2F2F7] pb-3 gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 bg-red-50 text-red-600 rounded-lg">
                      <Sliders className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-[#1C1C1E]">本機實體掃描「關鍵字黑名單」設定</h3>
                      <p className="text-xs text-gray-400 mt-0.5">自訂清理過濾條件，只要本機檔案名稱包含下列關鍵字即可自動標記為待清理狀態</p>
                    </div>
                  </div>
                  <div className="bg-red-50 text-red-700 text-xs font-bold px-3 py-1 rounded-full w-fit shrink-0">
                    已啟用 {blacklistKeywords.length} 個規則
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 py-1">
                  {blacklistKeywords.map((keyword) => (
                    <span
                      key={keyword}
                      className="inline-flex items-center gap-1 bg-red-50/70 text-red-700 text-xs font-semibold rounded-lg border border-red-100 hover:bg-red-100 transition-colors py-1 px-2.5"
                    >
                      <span>{keyword}</span>
                      <button
                        onClick={() => handleRemoveKeyword(keyword)}
                        className="hover:text-red-950 focus:outline-none text-red-400 font-extrabold text-sm leading-none ml-1 cursor-pointer"
                        title="刪除此關鍵字"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  {blacklistKeywords.length === 0 && (
                    <span className="text-xs text-gray-400 italic">目前無任何自訂黑名單關鍵字。</span>
                  )}
                </div>

                {/* Inline input form to add keyword */}
                <form onSubmit={handleAddKeyword} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="輸入自訂關鍵字（例如：temp、cache、debug、dump、backup）"
                    value={newKeywordInput}
                    onChange={(e) => setNewKeywordInput(e.target.value)}
                    className="flex-1 px-4 py-2 border border-[#D1D1D6] rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500 placeholder:text-gray-400"
                  />
                  <button
                    type="submit"
                    className="px-5 py-2 bg-red-650 hover:bg-red-700 text-white font-bold rounded-lg text-xs transition-all shrink-0 flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>新增關鍵字</span>
                  </button>
                </form>
              </div>

              {/* Real Directory files Analyzer Grid and Filter layout */}
              {scannedFiles.length > 0 && (
                <div className="bg-white rounded-xl border border-[#D1D1D6] shadow-sm flex flex-col overflow-hidden">
                  
                  {/* Search and filtering tool head */}
                  <div className="p-6 border-b border-[#D1D1D6] bg-gray-50/50 space-y-4">
                    <div className="flex gap-3 justify-between items-center">
                      <div className="relative w-1/3 min-w-[200px]">
                        <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
                        <input
                          type="text"
                          placeholder="搜尋檔名或路徑..."
                          value={realFolderSearchQuery}
                          onChange={(e) => setRealFolderSearchQuery(e.target.value)}
                          className="w-full pl-9 pr-4 py-2 border border-[#D1D1D6] rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                        />
                      </div>

                      {/* File Group Type Filters */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-gray-400 mr-1.5">類別過濾：</span>
                        {[
                          { id: 'all', label: '全部檔案' },
                          { id: 'junk', label: '識別垃圾 🤔' },
                          { id: 'large', label: '巨大檔案 (>50MB) ⚠️' },
                          { id: 'duplicates', label: '重複重複檔 👥' },
                          { id: 'image', label: '圖片照片 🖼️' },
                          { id: 'video', label: '影音多媒體 🎬' },
                          { id: 'code', label: '程式碼 💻' },
                          { id: 'system', label: '系統/編譯 ⚙️' }
                        ].map(type => (
                          <button
                            key={type.id}
                            onClick={() => setRealFilterType(type.id as any)}
                            className={`px-3 py-1 text-xs rounded-full border transition-all ${
                              realFilterType === type.id 
                                ? 'bg-blue-600 text-white border-blue-600 shadow-sm' 
                                : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'
                            }`}
                          >
                            {type.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Batch selections summary indicators */}
                    <div className="flex justify-between items-center text-xs mt-2 text-gray-500 bg-white p-3 rounded-lg border border-gray-100">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-gray-700">過濾出 {filteredRealFiles.length} 個檔案</span>
                        <span>•</span>
                        <span>
                          系統已智慧型預檢 {scannedFiles.filter(f => f.isJunk || f.isDuplicate).length} 個暫存或重複副本項目
                        </span>
                      </div>
                      
                      <div className="flex items-center gap-3">
                        <button 
                          onClick={() => selectAllRealFilterFiles(true)}
                          className="text-xs text-blue-600 hover:text-blue-800 font-bold"
                        >
                          全選所選過濾
                        </button>
                        <span className="text-gray-300">|</span>
                        <button 
                          onClick={() => selectAllRealFilterFiles(false)}
                          className="text-xs text-red-600 hover:text-red-800 font-semibold"
                        >
                          取消全選
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Scrolling File entries table */}
                  <div className="flex-1 divide-y divide-gray-100 max-h-[420px] overflow-y-auto">
                    {filteredRealFiles.length === 0 ? (
                      <div className="p-16 text-center text-gray-400 space-y-2">
                        <HelpCircle className="w-10 h-10 text-gray-300 mx-auto" />
                        <div className="font-bold text-gray-700">未找到符合條件的檔案</div>
                        <p className="text-xs">請更換您的搜尋關鍵字或微調分類選擇</p>
                      </div>
                    ) : (
                      filteredRealFiles.map(file => {
                        const isSelected = selectedRealFileIds.has(file.id);
                        
                        return (
                          <div
                            key={file.id}
                            onClick={() => toggleRealFileSelection(file.id)}
                            className={`px-6 py-4 flex items-center justify-between text-sm hover:bg-gray-50 cursor-pointer select-none transition-colors ${
                              isSelected ? 'bg-blue-50/30' : ''
                            }`}
                          >
                            <div className="flex items-center gap-4 w-2/3 min-w-0">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => {}} // Handle row click in row element
                                className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 shrink-0"
                              />

                              {/* Small category badges indicator */}
                              <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 font-extrabold text-xs leading-none uppercase ${
                                file.isJunk ? 'bg-yellow-100 text-yellow-700' : 
                                file.isDuplicate ? 'bg-purple-100 text-purple-700' :
                                file.isLarge ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'
                              }`}>
                                {file.extension === 'folder' ? 'DIR' : file.extension.substring(0, 3)}
                              </div>

                              <div className="min-w-0 pr-4">
                                <div className="font-semibold text-gray-800 truncate flex items-center gap-1.5">
                                  <span className="truncate">{file.name}</span>
                                  {file.isJunk && (
                                    <span className="bg-yellow-100 text-yellow-800 text-[9px] font-bold px-1.5 py-0.2 rounded-full shrink-0">快取垃圾</span>
                                  )}
                                  {file.isDuplicate && (
                                    <span className="bg-purple-100 text-purple-800 text-[9px] font-bold px-1.5 py-0.2 rounded-full shrink-0">重複複本</span>
                                  )}
                                  {file.isLarge && (
                                    <span className="bg-red-100 text-red-800 text-[9px] font-bold px-1.5 py-0.2 rounded-full shrink-0">大檔案</span>
                                  )}
                                </div>
                                <div className="text-xs text-[#8E8E93] truncate mt-0.5 font-mono">{file.path}</div>
                              </div>
                            </div>

                            <div className="flex items-center gap-6 w-1/3 justify-end leading-none">
                              <span className="text-xs text-gray-500 font-mono hidden sm:inline shrink-0">
                                {new Date(file.lastModified).toLocaleDateString()}
                              </span>
                              <span className="font-bold text-gray-800 text-xs font-mono shrink-0 min-w-[70px] text-right">
                                {formatBytes(file.size)}
                              </span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Clear triggers bottom area */}
                  <div className="p-6 bg-[#F9F9F9] border-t border-[#D1D1D6] flex justify-between items-center shrink-0">
                    <div className="text-sm text-gray-700 font-medium">
                      已選擇 <span className="font-extrabold text-blue-600">{selectedRealFileIds.size}</span> 個本機檔案，預計可清空回收空間：<span className="font-extrabold text-blue-600 text-[15px]">{formatBytes(selectedRealBytes)}</span>
                    </div>

                    <div className="flex gap-2">
                      <button
                        onClick={() => requestGeminiAiAnalysis()}
                        className="px-5 py-3.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl shadow-md transition-all text-xs flex items-center gap-1.5"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>呼叫 Gemini AI 審查此目錄</span>
                      </button>

                      <button
                        onClick={executeRealDirectoryCleanup}
                        disabled={selectedRealFileIds.size === 0}
                        className="px-10 py-3.5 bg-red-600 hover:bg-red-700 disabled:bg-gray-300 disabled:shadow-none text-white font-bold rounded-xl shadow-lg shadow-red-200 cursor-pointer transition-all text-xs flex items-center gap-1.5"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>執行本機安全清理 ({formatBytes(selectedRealBytes)})</span>
                      </button>
                    </div>
                  </div>

                </div>
              )}

              {/* Scanner Loader status block when empty */}
              {scannedFiles.length === 0 && !isScanning && (
                <div className="bg-white p-16 text-center border border-[#D1D1D6] rounded-xl flex flex-col justify-center items-center space-y-4 shadow-sm">
                  <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center shadow-inner">
                    <HardDrive className="w-8 h-8" />
                  </div>
                  <div className="max-w-md">
                    <h4 className="font-bold text-lg text-gray-800">尚未載入電腦本機資料夾</h4>
                    <p className="text-sm text-gray-400 mt-1">
                      請點選上面的「選取本機實體資料夾」按鈕並隨意指定一個目錄，即可獲得與實際硬碟同步的安全讀取分析引擎與重複檔案檢視服務！
                    </p>
                  </div>
                  <button
                    onClick={requestDirectoryScanning}
                    className="px-6 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-600 font-semibold rounded-lg text-xs flex items-center gap-2 transition-all border border-blue-200 shadow-sm cursor-pointer"
                  >
                    <MousePointerClick className="w-4 h-4" />
                    立即點擊開始第一次實體掃描
                  </button>
                </div>
              )}

              {/* Progress loading screen overlay inside area */}
              {isScanning && (
                <div className="bg-white p-12 text-center border border-[#D1D1D6] rounded-xl flex flex-col justify-center items-center space-y-4 shadow-sm">
                  <Loader2 className="w-10 h-10 text-blue-600 animate-spin" />
                  <div className="max-w-md">
                    <h4 className="font-bold text-[#1C1C1E]">{scanProgressText}</h4>
                    <div className="text-xs text-[#8E8E93] mt-2 font-mono">
                      累計探測：{filesScannedCount} 個檔案 ({formatBytes(totalScannedBytes)})
                    </div>
                  </div>
                </div>
              )}

            </div>
          )}

          {/* TAB 3: GEMINI AI CLEAN INTUITIVE PANEL */}
          {activeTab === 'ai_analysis' && (
            <div className="space-y-6">
              
              {/* Top description block */}
              <div className="bg-gradient-to-r from-blue-600 to-indigo-700 p-8 rounded-xl text-white shadow-md relative overflow-hidden">
                <div className="absolute right-0 top-0 -translate-y-8 translate-x-8 opacity-10">
                  <Sparkles className="w-64 h-64" />
                </div>

                <div className="max-w-2xl space-y-2.5">
                  <div className="inline-flex items-center gap-1.5 bg-white/20 px-3 py-1 rounded-full text-xs font-bold leading-none">
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    <span>Gemini 3.5 智慧核心提供支援</span>
                  </div>
                  <h3 className="text-2xl font-extrabold">AI 智慧儲存分析 & 快取清理評級</h3>
                  <p className="text-sm text-blue-100 leading-relaxed">
                    我們利用 AI 語意理解技術，針對正在預覽的快取與本機檔案進行自動化風險分級。幫您精確識辨垃圾日誌、不必要的專案依賴（如老舊 node_modules 垃圾）、或是可能損壞系統的核心系統暫存檔案，讓您的電腦硬碟容量瞬間騰出並得到最周全的防護！
                  </p>
                  
                  <div className="pt-3">
                    <button
                      onClick={requestGeminiAiAnalysis}
                      disabled={isAiLoading}
                      className="px-6 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-lg text-xs shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {isAiLoading ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>AI 大腦正在研讀硬碟環境，預計需要 5~10 秒...</span>
                        </>
                      ) : (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-pulse" />
                          <span>請求 AI 掃描評估檔案安全 (Gemini API)</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* AI Results Layout */}
              {isAiLoading ? (
                <div className="bg-white p-16 text-center border border-[#D1D1D6] rounded-xl flex flex-col justify-center items-center space-y-4 shadow-sm">
                  <Loader2 className="w-12 h-12 text-amber-500 animate-spin" />
                  <div className="max-w-md space-y-2">
                    <h4 className="font-bold text-gray-850">正在向 Gemini 伺服器傳送檔案 metadata 列表...</h4>
                    <p className="text-xs text-gray-400 leading-relaxed">
                      正在將當前的暫存清單與檔案類型進行大數據交叉解析，AI 將會給出客製化的繁體中文清理決策、清理安全指南與警報判定！
                    </p>
                  </div>
                </div>
              ) : aiError ? (
                <div className="bg-[#FFF5F5] p-6 border border-[#FFD5D5] rounded-xl text-[#FF3B30] space-y-3">
                  <div className="flex items-center gap-3">
                    <AlertTriangle className="w-5 h-5 shrink-0" />
                    <span className="font-bold text-sm">未能成功取得 AI 清理評估結果</span>
                  </div>
                  <p className="text-xs text-gray-600 leading-relaxed pl-8">
                    錯誤詳情：{aiError} <br />
                    建議您在右上角的 <span className="font-bold">Settings &gt; Secrets</span> 面板中設定 <span className="font-mono font-bold bg-white px-1 border rounded">GEMINI_API_KEY</span> 參數，或確認網路環境並重試。
                  </p>
                  <div className="pl-8 pt-1">
                    <button 
                      onClick={requestGeminiAiAnalysis}
                      className="px-4 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded"
                    >
                      重新連線 AI 伺服器
                    </button>
                  </div>
                </div>
              ) : aiResult ? (
                <div className="grid grid-cols-3 gap-6">
                  
                  {/* Summary & recommendation list */}
                  <div className="col-span-2 space-y-6">
                    <div className="bg-white p-6 rounded-xl border border-[#D1D1D6] shadow-sm space-y-4">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-5 h-5 text-amber-500" />
                        <h4 className="font-bold text-md text-gray-800">AI 硬碟剖析診斷總結</h4>
                      </div>
                      
                      <div className="p-4 bg-amber-50/50 border border-amber-100 rounded-lg text-sm text-gray-750 font-medium leading-relaxed">
                        {aiResult.summary}
                      </div>

                      {/* Reasons block */}
                      <div className="space-y-3">
                        <h5 className="text-xs font-bold text-[#8E8E93] uppercase tracking-wider">各項目 AI 細部清理理由與安全等級評估</h5>
                        <div className="divide-y divide-gray-100 border border-gray-100 rounded-lg overflow-hidden">
                          {Object.keys(aiResult.reasons).map((fileId, index) => {
                            // Find matching mock or real file for visualization
                            const matchFile = scannedFiles.find(f => f.id === fileId) || 
                                              allSimulatedFiles.find(f => f.id === fileId);
                            
                            if (!matchFile) return null;
                            const isSafe = aiResult.safeToDeleteIds.includes(fileId);

                            return (
                              <div key={fileId} className="p-4 flex items-start gap-4 text-xs bg-white hover:bg-gray-50/50 transition-all">
                                <div className={`p-1 rounded shrink-0 ${isSafe ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-650'}`}>
                                  {isSafe ? <CheckCircle className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                                </div>
                                <div className="space-y-1 min-w-0 flex-1">
                                  <div className="flex justify-between items-center">
                                    <span className="font-bold text-gray-800 text-xs truncate max-w-sm">{matchFile.name}</span>
                                    <span className={`font-semibold text-[10px] px-2 py-0.2 rounded-full ${
                                      isSafe ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                                    }`}>
                                      {isSafe ? '建議清理' : '小心安全保留'}
                                    </span>
                                  </div>
                                  <p className="text-gray-500 font-mono text-[10px] truncate">{matchFile.path}</p>
                                  <p className="text-gray-600 font-medium pt-0.5 leading-relaxed">{aiResult.reasons[fileId]}</p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Sidebar tips & quick cleanup shortcuts */}
                  <div className="col-span-1 space-y-6">
                    {/* Dynamic Safe Clean Indicator Card */}
                    <div className="bg-white p-6 rounded-xl border border-[#D1D1D6] shadow-sm space-y-3">
                      <h4 className="font-bold text-sm text-gray-800 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-green-600" />
                        <span>AI 推薦安全一鍵清理項目</span>
                      </h4>
                      
                      <div className="text-center py-4 bg-green-50/50 rounded-lg border border-green-100">
                        <span className="block text-3xl font-extrabold text-green-600 font-mono">
                          {aiResult.safeToDeleteIds.length} 個
                        </span>
                        <span className="text-[10px] text-green-750 font-bold uppercase mt-1 block">符合安全刪除規範</span>
                      </div>

                      <p className="text-xs text-gray-500 leading-relaxed">
                        符合上述安全刪除範疇的檔案已在快速掃描和本機安全掃描頁面中「自動核取勾選」。您可以直接前往對應頁面進行快速點擊清除，零多餘手動設定！
                      </p>

                      <button
                        onClick={() => {
                          if (scannedFiles.length > 0) {
                            setActiveTab('real_folder');
                          } else {
                            setActiveTab('quick');
                          }
                        }}
                        className="w-full py-2.5 bg-green-600 hover:bg-green-700 text-white text-xs font-bold rounded-lg transition-all"
                      >
                        前往執行安全清理
                      </button>
                    </div>

                    {/* General Clean Optimization Tips */}
                    <div className="bg-white p-6 rounded-xl border border-[#D1D1D6] shadow-sm space-y-4">
                      <div className="flex items-center gap-1.5">
                        <Info className="w-4 h-4 text-blue-600" />
                        <h4 className="font-bold text-sm text-gray-800">電腦磁碟長效保養方針</h4>
                      </div>
                      
                      <ul className="text-xs text-gray-600 space-y-2.5 leading-relaxed">
                        {aiResult.tips.map((tip, idx) => (
                          <li key={idx} className="flex gap-2 items-start bg-gray-50 p-2.5 rounded border border-gray-100">
                            <ChevronRight className="w-3.5 h-3.5 text-blue-500 mt-0.5 shrink-0" />
                            <span>{tip}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                </div>
              ) : (
                <div className="bg-white p-16 text-center border border-[#D1D1D6] rounded-xl flex flex-col justify-center items-center space-y-4 shadow-sm">
                  <Sparkles className="w-12 h-12 text-amber-400 mx-auto animate-pulse" />
                  <div className="max-w-md">
                    <h4 className="font-bold text-gray-800">尚未執行 AI 智慧清理評級</h4>
                    <p className="text-sm text-gray-400 mt-1">
                      請點選上方的「請求 AI 掃描評估檔案安全」按鈕。AI 大腦會立即分析硬碟暫存或使用者本機選取目錄中的檔案，依據副檔名與命名，判別該項目是否可以無害刪除！
                    </p>
                  </div>
                </div>
              )}

            </div>
          )}

          {/* TAB 4: HISTORY SCRIPTS LOGS */}
          {activeTab === 'history' && (
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-[#D1D1D6] shadow-sm overflow-hidden">
                <div className="p-6 border-b border-[#D1D1D6] bg-gray-50/50">
                  <h3 className="font-bold text-md text-[#1C1C1E]">清理淨化歷程紀錄表</h3>
                  <p className="text-xs text-gray-400 mt-0.5">顯示先前執行的一鍵清除與資料夾深層釋放體積統計明細</p>
                </div>

                <div className="divide-y divide-gray-100">
                  {history.map((record) => (
                    <div key={record.id} className="p-6 flex items-center justify-between hover:bg-gray-50 transition-colors">
                      <div className="flex items-center gap-4">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                          record.type === 'real' ? 'bg-purple-50 text-purple-600' : 'bg-blue-50 text-blue-600'
                        }`}>
                          <Sliders className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="font-bold text-gray-800 text-sm">{record.targetName}</div>
                          <div className="text-xs text-gray-400 flex items-center gap-1.5 mt-0.5">
                            <span>執行時間：{record.timestamp}</span>
                            <span>•</span>
                            <span>清除對象數：{record.filesCount} 個項目</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-md font-extrabold text-blue-600 font-mono bg-blue-50/50 border border-blue-100 py-1 px-3 rounded-lg inline-block">
                          +{formatBytes(record.sizeReclaimed)}
                        </div>
                        <span className="block text-[9px] text-[#8E8E93] font-bold uppercase mt-1 leading-none">釋放磁碟空間</span>
                      </div>
                    </div>
                  ))}
                </div>
                
                {history.length === 0 && (
                  <div className="p-16 text-center text-gray-400 text-xs">
                    還沒有進行過任何系統清理動作，立即切換至其他分頁掃描硬碟！
                  </div>
                )}
              </div>
            </div>
          )}

        </div>
      </main>
    </div>
  );
}
