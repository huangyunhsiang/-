/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ScannedFile, DiskCategoryInfo, SimulatedFile, FileType } from '../types';

export function getFileTypeByExtension(ext: string): FileType {
  const images = ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp', 'ico'];
  const videos = ['mp4', 'mkv', 'avi', 'mov', 'wmv', 'flv', 'webm'];
  const audios = ['mp3', 'wav', 'ogg', 'aac', 'flac', 'm4a'];
  const documents = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'md', 'rtf', 'csv'];
  const code = ['ts', 'tsx', 'js', 'jsx', 'html', 'css', 'json', 'yaml', 'sh', 'py', 'java', 'cpp', 'rs'];
  const archives = ['zip', 'rar', 'tar', 'gz', '7z', 'dmg', 'iso'];
  const system = ['sys', 'dll', 'bak', 'temp', 'tmp', 'log', 'dmp', 'old', 'cab'];
  
  if (images.includes(ext)) return 'image';
  if (videos.includes(ext)) return 'video';
  if (audios.includes(ext)) return 'audio';
  if (documents.includes(ext)) return 'document';
  if (code.includes(ext)) return 'code';
  if (archives.includes(ext)) return 'archive';
  if (system.includes(ext)) return 'system';
  return 'other';
}

export function isJunkFile(name: string, ext: string, path: string, blacklistKeywords: string[] = []): boolean {
  const junkExtensions = ['tmp', 'log', 'bak', 'temp', 'old', 'dmp', 'cache', 'part', 'swp'];
  const junkNames = ['.ds_store', 'thumbs.db', 'desktop.ini', 'npm-debug.log', 'yarn-error.log', 'ghostdriver.log'];
  
  if (junkExtensions.includes(ext)) return true;
  if (junkNames.includes(name.toLowerCase())) return true;
  
  const lowers = path.toLowerCase();
  if (lowers.includes('/.cache/') || lowers.includes('/caches/') || lowers.includes('/temp/')) return true;
  
  // Checking user-customizable keyword blacklist
  if (blacklistKeywords && blacklistKeywords.length > 0) {
    const fileNameLower = name.toLowerCase();
    const matchesKeyword = blacklistKeywords.some((keyword) => {
      const cleanKeyword = keyword.trim().toLowerCase();
      return cleanKeyword && fileNameLower.includes(cleanKeyword);
    });
    if (matchesKeyword) return true;
  }

  return false;
}

// Generate realistic simulated data for system wide scanning
export const SIMULATED_CATEGORIES: DiskCategoryInfo[] = [
  {
    id: 'sys_temp',
    name: '系統暫存垃圾檔案 (System Temp)',
    description: '作業系統在執行、安裝軟體或進行崩潰記錄時所產生的暫存檔與備份封包。',
    size: 2180000000, // 2.18 GB
    filesCount: 1420,
    isSelected: true,
    iconName: 'Settings',
  },
  {
    id: 'web_cache',
    name: '瀏覽器快取與 Cookie (Browser Cache)',
    description: 'Chrome、Firefox 等瀏覽器儲存的網頁預載圖片、Cookie 及臨時快取資料。',
    size: 1450000000, // 1.45 GB
    filesCount: 9350,
    isSelected: true,
    iconName: 'Globe',
  },
  {
    id: 'user_logs',
    name: '應用程式與系統日誌 (User Log Files)',
    description: '背景程式、系統服務等所撰寫的運作紀錄（Log），包含錯誤診斷與歷史追蹤。',
    size: 680000000, // 680 MB
    filesCount: 342,
    isSelected: true,
    iconName: 'FileText',
  },
  {
    id: 'dev_caches',
    name: '軟體開發快取與建置殘留 (Dev Caches)',
    description: '開發者遺留的舊 node_modules 垃圾、編譯暫存區（.next, dist, target）與快取。',
    size: 4720000000, // 4.72 GB
    filesCount: 22100,
    isSelected: true,
    iconName: 'Code',
  },
  {
    id: 'trash_bin',
    name: '本機垃圾桶殘留物 (Recycle Bin / Trash)',
    description: '已刪除但尚未永久清除的檔案，堆積在系統回收區內佔用實體磁碟容量。',
    size: 3240000000, // 3.24 GB
    filesCount: 143,
    isSelected: false,
    iconName: 'Trash2',
  },
];

export const SIMULATED_FILES: Record<string, SimulatedFile[]> = {
  sys_temp: [
    { id: 'st_1', name: 'temp_installer_908a8.tmp', size: 450 * 1024 * 1024, path: 'C:\\Windows\\Temp\\temp_installer_908a8.tmp', category: 'sys_temp' },
    { id: 'st_2', name: 'windows_update_backup_b891.cab', size: 1200 * 1024 * 1024, path: 'C:\\Windows\\SoftwareDistribution\\Download\\backup_b891.cab', category: 'sys_temp' },
    { id: 'st_3', name: 'memory_dump_crash_dx11.dmp', size: 340 * 1024 * 1024, path: 'C:\\Windows\\Minidump\\crash_dx11.dmp', category: 'sys_temp' },
    { id: 'st_4', name: 'prefetch_runtime_helper.db', size: 120 * 1024 * 1024, path: 'C:\\Windows\\Prefetch\\runtime_helper.db', category: 'sys_temp' },
    { id: 'st_5', name: 'font_cache_render_core.dat', size: 70 * 1024 * 1024, path: 'C:\\Windows\\ServiceProfiles\\LocalService\\font_cache.dat', category: 'sys_temp' },
  ],
  web_cache: [
    { id: 'wc_1', name: 'chrome_http_cache_index_0', size: 380 * 1024 * 1024, path: 'C:\\Users\\User\\AppData\\Local\\Google\\Chrome\\User Data\\Default\\Cache\\index_0', category: 'web_cache' },
    { id: 'wc_2', name: 'youtube_cached_video_stream.bin', size: 620 * 1024 * 1024, path: 'C:\\Users\\User\\AppData\\Local\\Google\\Chrome\\User Data\\Default\\Cache\\video_stream.bin', category: 'web_cache' },
    { id: 'wc_3', name: 'instagram_images_thumbnail_grid.sqlite', size: 280 * 1024 * 1024, path: 'C:\\Users\\User\\AppData\\Local\\Google\\Chrome\\Cache\\images.sqlite', category: 'web_cache' },
    { id: 'wc_4', name: 'safari_local_session_bundle.db', size: 110 * 1024 * 1024, path: '~/Library/Caches/com.apple.Safari/Cache.db', category: 'web_cache' },
    { id: 'wc_5', name: 'edge_cookies_history_sync', size: 60 * 1024 * 1024, path: 'C:\\Users\\User\\AppData\\Local\\Microsoft\\Edge\\Cache\\sync.bin', category: 'web_cache' },
  ],
  user_logs: [
    { id: 'ul_1', name: 'nginx-access-error-2026.log', size: 210 * 1024 * 1024, path: 'C:\\nginx\\logs\\error.log', category: 'user_logs' },
    { id: 'ul_2', name: 'electron_background_discord.log', size: 180 * 1024 * 1024, path: 'C:\\Users\\User\\AppData\\Roaming\\discord\\logs.txt', category: 'user_logs' },
    { id: 'ul_3', name: 'diagnostic_report_steam_service.log', size: 140 * 1024 * 1024, path: 'C:\\Program Files (x86)\\Steam\\logs\\diagnostic.log', category: 'user_logs' },
    { id: 'ul_4', name: 'docker_engine_stdout.log', size: 90 * 1024 * 1024, path: 'C:\\ProgramData\\Docker\\logs\\stdout.log', category: 'user_logs' },
    { id: 'ul_5', name: 'vlc_media_player_debug_output.txt', size: 60 * 1024 * 1024, path: 'C:\\Users\\User\\AppData\\Local\\VLC\\debug.txt', category: 'user_logs' },
  ],
  dev_caches: [
    { id: 'dc_1', name: 'react_webpack_cache.pack', size: 1250 * 1024 * 1024, path: 'D:\\Projects\\ReactApp\\node_modules\\.cache\\webpack\\pack.bin', category: 'dev_caches' },
    { id: 'dc_2', name: 'next_static_incremental_build.zip', size: 1850 * 1024 * 1024, path: 'D:\\Projects\\NextStore\\.next\\cache\\images\\incremental.zip', category: 'dev_caches' },
    { id: 'dc_3', name: 'target_debug_incremental_rustc', size: 980 * 1024 * 1024, path: 'D:\\Projects\\RustAPI\\target\\debug\\incremental', category: 'dev_caches' },
    { id: 'dc_4', name: 'npm_global_cache_package_tarball', size: 420 * 1024 * 1024, path: 'C:\\Users\\User\\AppData\\Local\\npm-cache\\_cacache\\index', category: 'dev_caches' },
    { id: 'dc_5', name: 'gradle_wrapper_zip_extraction', size: 220 * 1024 * 1024, path: 'C:\\Users\\User\\.gradle\\wrapper\\dists\\gradle-extraction.zip', category: 'dev_caches' },
  ],
  trash_bin: [
    { id: 'tb_1', name: 'Adobe_Premiere_Pro_2025_Setup.exe', size: 1850 * 1024 * 1024, path: 'C:\\$Recycle.Bin\\S-1-5-21-39218\\Adobe_Premiere.exe', category: 'trash_bin' },
    { id: 'tb_2', name: 'Family_Trip_Raw_Video_MVI_9901.mov', size: 920 * 1024 * 1024, path: 'C:\\$Recycle.Bin\\S-1-5-21-39218\\MVI_9901.mov', category: 'trash_bin' },
    { id: 'tb_3', name: 'Unzipped_Huge_Dataset_Folder.rar', size: 320 * 1024 * 1024, path: 'C:\\$Recycle.Bin\\S-1-5-21-39218\\huge_dataset.rar', category: 'trash_bin' },
    { id: 'tb_4', name: 'Duplicate_Invoice_Scans_PDF_Archive.zip', size: 150 * 1024 * 1024, path: 'C:\\$Recycle.Bin\\S-1-5-21-39218\\invoices.zip', category: 'trash_bin' },
  ],
};

// Help convert bytes to readable speed/size formats
export function formatBytes(bytes: number, decimals = 2): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}
