/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, Download, Upload, RefreshCw, AlertTriangle, 
  ShieldCheck, Database, CheckCircle2, FileJson, Info 
} from 'lucide-react';
import { collection, doc, writeBatch, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { Asset, Transaction } from '../types';

interface SettingsModalProps {
  onClose: () => void;
  assets: Asset[];
  transactions: Transaction[];
  user: { uid: string; email: string | null; isDemo: boolean } | null;
  setAssets: React.Dispatch<React.SetStateAction<Asset[]>>;
  setTransactions: React.Dispatch<React.SetStateAction<Transaction[]>>;
}

export default function SettingsModal({
  onClose,
  assets,
  transactions,
  user,
  setAssets,
  setTransactions
}: SettingsModalProps) {
  const [importMode, setImportMode] = useState<'merge' | 'overwrite'>('merge');
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importData, setImportData] = useState<{ assets: any[]; transactions: any[] } | null>(null);
  const [importError, setImportError] = useState<string>('');
  const [importSuccess, setImportSuccess] = useState<boolean>(false);
  const [isRestoring, setIsRestoring] = useState<boolean>(false);
  const [dragActive, setDragActive] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!user) return null;

  // 1. Export Data to clean JSON
  const handleExportData = () => {
    try {
      // Strip IDs and user-specific details to ensure portability across different accounts
      const portableAssets = assets.map(({ id, userId, ...rest }) => rest);
      const portableTransactions = transactions.map(({ id, userId, assetId, ...rest }) => rest);

      const backupData = {
        source: "Fund Portfolio AI Platform",
        version: "1.1",
        exportDate: new Date().toISOString(),
        userEmail: user.email || "anonymous",
        assets: portableAssets,
        transactions: portableTransactions
      };

      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupData, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      
      const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const timeStr = new Date().toTimeString().slice(0, 5).replace(/:/g, '');
      downloadAnchor.setAttribute("download", `fund_portfolio_backup_${dateStr}_${timeStr}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
    } catch (err: any) {
      setImportError("資料匯出失敗：" + err.message);
    }
  };

  // Helper to validate and parse files
  const processFileContent = (text: string) => {
    try {
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object') {
        throw new Error("JSON 格式無效。");
      }
      
      // We accept both legacy backups (with exact structure) and portable format
      const rawAssets = parsed.assets || [];
      const rawTx = parsed.transactions || [];

      if (!Array.isArray(rawAssets) || !Array.isArray(rawTx)) {
        throw new Error("檔案結構不正確。必須包含 'assets' 與 'transactions' 兩個陣列欄位。");
      }

      setImportData({ assets: rawAssets, transactions: rawTx });
      setImportError('');
      setImportSuccess(false);
    } catch (err: any) {
      setImportError("檔案解析錯誤：" + err.message);
      setImportData(null);
      setImportFile(null);
    }
  };

  // 2. Handle Drag and Drop
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.type !== "application/json" && !file.name.endsWith('.json')) {
        setImportError("格式不支援。請上傳副檔名為 .json 的備份檔案。");
        return;
      }
      setImportFile(file);
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          processFileContent(event.target.result as string);
        }
      };
      reader.readAsText(file);
    }
  };

  // 3. Handle standard input change
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setImportFile(file);
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          processFileContent(event.target.result as string);
        }
      };
      reader.readAsText(file);
    }
  };

  // 4. Trigger restore execution
  const handleRestoreData = async () => {
    if (!importData || isRestoring) return;
    setIsRestoring(true);
    setImportError('');
    setImportSuccess(false);

    const uid = user.uid;
    const { assets: importedAssets, transactions: importedTx } = importData;

    try {
      if (uid === 'local_demo_user') {
        // --- LOCAL STORAGE FLOW ---
        let finalAssets: Asset[] = [];
        let finalTx: Transaction[] = [];

        if (importMode === 'overwrite') {
          // Map and assign new IDs
          finalAssets = importedAssets.map((a: any, idx: number) => ({
            ...a,
            id: `demo_asset_${a.symbol}`,
            userId: uid
          })) as Asset[];

          finalTx = importedTx.map((t: any, idx: number) => ({
            ...t,
            id: `local_tx_${Date.now()}_${idx}`,
            userId: uid,
            assetId: `demo_asset_${t.symbol}`
          })) as Transaction[];
        } else {
          // Merge mode
          finalTx = [...transactions];
          const newTxs = importedTx.map((t: any, idx: number) => ({
            ...t,
            id: `local_tx_${Date.now()}_${idx}`,
            userId: uid,
            assetId: `demo_asset_${t.symbol}`
          })) as Transaction[];
          finalTx = [...finalTx, ...newTxs];

          const assetMap = new Map<string, Asset>();
          assets.forEach(a => assetMap.set(a.symbol, { ...a }));

          importedAssets.forEach((ia: any) => {
            const existing = assetMap.get(ia.symbol);
            if (existing) {
              const combinedUnits = existing.totalUnits + Number(ia.totalUnits);
              let combinedAvgCost = existing.avgCost;
              if (combinedUnits > 0) {
                const totalCost = (existing.totalUnits * existing.avgCost) + (Number(ia.totalUnits) * Number(ia.avgCost));
                combinedAvgCost = Number((totalCost / combinedUnits).toFixed(4));
              }
              assetMap.set(ia.symbol, {
                ...existing,
                totalUnits: combinedUnits,
                avgCost: combinedAvgCost,
                lastUpdated: new Date().toISOString()
              });
            } else {
              assetMap.set(ia.symbol, {
                ...ia,
                id: `demo_asset_${ia.symbol}`,
                userId: uid
              } as Asset);
            }
          });
          finalAssets = Array.from(assetMap.values());
        }

        setAssets(finalAssets);
        setTransactions(finalTx);
        localStorage.setItem('demo_assets', JSON.stringify(finalAssets));
        localStorage.setItem('demo_tx', JSON.stringify(finalTx));

      } else {
        // --- FIRESTORE DATABASE FLOW ---
        const batchSize = 100;

        if (importMode === 'overwrite') {
          // 1. Fetch and Delete existing data
          const assetsSnap = await getDocs(query(collection(db, 'assets'), where('userId', '==', uid)));
          const txSnap = await getDocs(query(collection(db, 'transactions'), where('userId', '==', uid)));

          let batch = writeBatch(db);
          let count = 0;
          for (const docSnap of assetsSnap.docs) {
            batch.delete(docSnap.ref);
            count++;
            if (count >= batchSize) {
              await batch.commit();
              batch = writeBatch(db);
              count = 0;
            }
          }
          if (count > 0) {
            await batch.commit();
          }

          batch = writeBatch(db);
          count = 0;
          for (const docSnap of txSnap.docs) {
            batch.delete(docSnap.ref);
            count++;
            if (count >= batchSize) {
              await batch.commit();
              batch = writeBatch(db);
              count = 0;
            }
          }
          if (count > 0) {
            await batch.commit();
          }

          // 2. Insert portable assets
          batch = writeBatch(db);
          count = 0;
          for (const asset of importedAssets) {
            const assetId = `asset_${asset.symbol}_${uid}`;
            const docRef = doc(db, 'assets', assetId);
            batch.set(docRef, {
              userId: uid,
              symbol: asset.symbol,
              name: asset.name,
              type: asset.type,
              currency: asset.currency,
              totalUnits: Number(asset.totalUnits),
              avgCost: Number(asset.avgCost),
              currentPrice: Number(asset.currentPrice),
              lastUpdated: asset.lastUpdated || new Date().toISOString(),
              sector: asset.sector || "Other",
              riskLevel: asset.riskLevel || "Medium"
            });
            count++;
            if (count >= batchSize) {
              await batch.commit();
              batch = writeBatch(db);
              count = 0;
            }
          }
          if (count > 0) {
            await batch.commit();
          }

          // 3. Insert portable transactions
          batch = writeBatch(db);
          count = 0;
          for (const tx of importedTx) {
            const docRef = doc(collection(db, 'transactions'));
            batch.set(docRef, {
              userId: uid,
              assetId: `asset_${tx.symbol}_${uid}`,
              symbol: tx.symbol,
              name: tx.name,
              type: tx.type,
              date: tx.date,
              units: Number(tx.units),
              price: Number(tx.price),
              fee: Number(tx.fee),
              note: tx.note || ""
            });
            count++;
            if (count >= batchSize) {
              await batch.commit();
              batch = writeBatch(db);
              count = 0;
            }
          }
          if (count > 0) {
            await batch.commit();
          }

        } else {
          // Merge mode:
          // 1. Fetch current assets to check existence
          const assetsSnap = await getDocs(query(collection(db, 'assets'), where('userId', '==', uid)));
          const existingAssetsMap = new Map<string, any>();
          assetsSnap.docs.forEach(docSnap => {
            const data = docSnap.data();
            existingAssetsMap.set(data.symbol, { id: docSnap.id, ...data });
          });

          // Write updated assets
          let batch = writeBatch(db);
          let count = 0;
          for (const asset of importedAssets) {
            const existing = existingAssetsMap.get(asset.symbol);
            if (existing) {
              const combinedUnits = Number(existing.totalUnits) + Number(asset.totalUnits);
              let combinedAvgCost = Number(existing.avgCost);
              if (combinedUnits > 0) {
                const totalCost = (Number(existing.totalUnits) * Number(existing.avgCost)) + (Number(asset.totalUnits) * Number(asset.avgCost));
                combinedAvgCost = Number((totalCost / combinedUnits).toFixed(4));
              }
              const docRef = doc(db, 'assets', existing.id);
              batch.set(docRef, {
                totalUnits: combinedUnits,
                avgCost: combinedAvgCost,
                lastUpdated: new Date().toISOString()
              }, { merge: true });
            } else {
              const assetId = `asset_${asset.symbol}_${uid}`;
              const docRef = doc(db, 'assets', assetId);
              batch.set(docRef, {
                userId: uid,
                symbol: asset.symbol,
                name: asset.name,
                type: asset.type,
                currency: asset.currency,
                totalUnits: Number(asset.totalUnits),
                avgCost: Number(asset.avgCost),
                currentPrice: Number(asset.currentPrice),
                lastUpdated: asset.lastUpdated || new Date().toISOString(),
                sector: asset.sector || "Other",
                riskLevel: asset.riskLevel || "Medium"
              });
            }
            count++;
            if (count >= batchSize) {
              await batch.commit();
              batch = writeBatch(db);
              count = 0;
            }
          }
          if (count > 0) {
            await batch.commit();
          }

          // Insert transactions as list
          batch = writeBatch(db);
          count = 0;
          for (const tx of importedTx) {
            const docRef = doc(collection(db, 'transactions'));
            batch.set(docRef, {
              userId: uid,
              assetId: `asset_${tx.symbol}_${uid}`,
              symbol: tx.symbol,
              name: tx.name,
              type: tx.type,
              date: tx.date,
              units: Number(tx.units),
              price: Number(tx.price),
              fee: Number(tx.fee),
              note: tx.note || ""
            });
            count++;
            if (count >= batchSize) {
              await batch.commit();
              batch = writeBatch(db);
              count = 0;
            }
          }
          if (count > 0) {
            await batch.commit();
          }
        }
      }

      setImportSuccess(true);
      setImportFile(null);
      setImportData(null);
    } catch (err: any) {
      setImportError("系統還原失敗：" + err.message);
    } finally {
      setIsRestoring(false);
    }
  };

  const handleClearSelectedFile = () => {
    setImportFile(null);
    setImportData(null);
    setImportError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm"
      />

      {/* Modal Container */}
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="relative bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-slate-100 flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="border-b border-slate-800 px-6 py-4 flex items-center justify-between bg-slate-950/30">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-blue-500/10 border border-blue-500/30 rounded-lg flex items-center justify-center">
              <Database className="w-4.5 h-4.5 text-blue-400" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">資料備份與還原設定</h3>
              <p className="text-[10px] text-slate-500">保護您的資產明細與交易歷史紀錄</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 max-h-[calc(90vh-140px)]">
          {/* Section 1: Backup (Export) */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5 text-blue-400" />
              <span>資料備份 (匯出 JSON)</span>
            </h4>
            <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4 space-y-3">
              <p className="text-xs text-slate-400 leading-relaxed">
                將您目前的 <strong className="text-blue-400">{assets.length} 筆持倉清單</strong> 與 <strong className="text-blue-400">{transactions.length} 筆交易明細</strong> 匯出為一個安全的 JSON 格式檔案。可用於離線儲存、資產快照備份，或是轉移至其他帳號上匯入使用。
              </p>
              <button
                onClick={handleExportData}
                disabled={assets.length === 0}
                className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:hover:bg-blue-600 text-white font-bold text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 shadow-md shadow-blue-500/10 transition-all cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>立即下載備份檔案 (.json)</span>
              </button>
            </div>
          </div>

          {/* Section 2: Restore (Import) */}
          <div className="space-y-3 border-t border-slate-800/60 pt-5">
            <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5 text-emerald-400" />
              <span>資料還原 (匯入 JSON)</span>
            </h4>
            
            {/* Drag & Drop Zone */}
            {!importData ? (
              <div 
                onDragEnter={handleDrag}
                onDragOver={handleDrag}
                onDragLeave={handleDrag}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
                  dragActive 
                    ? 'border-emerald-500 bg-emerald-500/5' 
                    : 'border-slate-850 bg-slate-950/20 hover:border-slate-700 hover:bg-slate-950/40'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <FileJson className="w-10 h-10 text-slate-500 mb-2.5" />
                <span className="text-xs font-bold text-slate-300">拖曳備份檔到這裡，或點擊選取檔案</span>
                <span className="text-[10px] text-slate-500 mt-1">僅支援從本系統匯出之 .json 檔案格式</span>
              </div>
            ) : (
              // Selected File Preview
              <div className="bg-slate-950/40 border border-slate-800 rounded-xl p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 bg-emerald-500/10 border border-emerald-500/30 rounded-lg flex items-center justify-center">
                    <FileJson className="w-4.5 h-4.5 text-emerald-400" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-200 block truncate max-w-[200px]" title={importFile?.name}>
                      {importFile?.name}
                    </span>
                    <span className="text-[9px] text-slate-500 block uppercase tracking-wider font-mono">
                      包含 {importData.assets.length} 筆持倉 • {importData.transactions.length} 筆交易
                    </span>
                  </div>
                </div>
                <button
                  onClick={handleClearSelectedFile}
                  className="p-1 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                  title="清除檔案"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Import options */}
            {importData && (
              <div className="space-y-3 bg-slate-950/20 p-4 rounded-xl border border-slate-850">
                <span className="text-[10px] text-slate-500 font-bold block uppercase">匯入模式設定</span>
                
                <div className="grid grid-cols-2 gap-3">
                  {/* Option A: Merge */}
                  <label className={`border rounded-xl p-3 flex flex-col justify-between cursor-pointer transition-all relative overflow-hidden ${
                    importMode === 'merge' 
                      ? 'border-emerald-500/40 bg-emerald-500/5 text-slate-100' 
                      : 'border-slate-800 bg-slate-950/40 text-slate-400 hover:border-slate-700'
                  }`}>
                    <input
                      type="radio"
                      name="importMode"
                      value="merge"
                      checked={importMode === 'merge'}
                      onChange={() => setImportMode('merge')}
                      className="absolute top-3 right-3 accent-emerald-500 h-3.5 w-3.5"
                    />
                    <div className="pr-5">
                      <span className="text-xs font-bold block text-white">追加合併</span>
                      <span className="text-[9px] text-slate-500 leading-normal block mt-1">
                        保留您現有的資料，僅累加匯入的新紀錄，並自動重新平均計價。
                      </span>
                    </div>
                  </label>

                  {/* Option B: Overwrite */}
                  <label className={`border rounded-xl p-3 flex flex-col justify-between cursor-pointer transition-all relative overflow-hidden ${
                    importMode === 'overwrite' 
                      ? 'border-rose-500/40 bg-rose-500/5 text-slate-100' 
                      : 'border-slate-800 bg-slate-950/40 text-slate-400 hover:border-slate-700'
                  }`}>
                    <input
                      type="radio"
                      name="importMode"
                      value="overwrite"
                      checked={importMode === 'overwrite'}
                      onChange={() => setImportMode('overwrite')}
                      className="absolute top-3 right-3 accent-rose-500 h-3.5 w-3.5"
                    />
                    <div className="pr-5">
                      <span className="text-xs font-bold block text-white">完全覆寫</span>
                      <span className="text-[9px] text-slate-500 leading-normal block mt-1">
                        ⚠️ 警告：這會清空目前所有的持倉與交易歷史，完全以備份資料替代。
                      </span>
                    </div>
                  </label>
                </div>
              </div>
            )}

            {/* Status alerts */}
            {importError && (
              <div className="bg-rose-500/10 border border-rose-500/20 text-rose-300 p-3 rounded-xl text-xs flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{importError}</span>
              </div>
            )}

            {importSuccess && (
              <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 p-3 rounded-xl text-xs flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block">資料還原成功！</span>
                  <span className="text-[11px] text-slate-400 block mt-0.5">
                    已成功寫入 {importMode === 'overwrite' ? '全新' : '合併後的'} 資產紀錄與交易歷史帳簿。
                  </span>
                </div>
              </div>
            )}

            {/* Execute restore button */}
            {importData && (
              <button
                onClick={handleRestoreData}
                disabled={isRestoring}
                className={`w-full font-bold text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  importMode === 'overwrite'
                    ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-md shadow-rose-500/10'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-500/10'
                }`}
              >
                {isRestoring ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>資料庫同步中...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {importMode === 'overwrite' ? '確認完全覆寫還原' : '確認合併資料還原'}
                    </span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Footer info banner */}
        <div className="bg-slate-950/60 border-t border-slate-800 px-6 py-3.5 flex items-start gap-2 text-[10px] text-slate-500 leading-normal">
          <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.2" />
          <span>
            備份與還原功能全面支援雲端資料庫 (Firestore) 批次寫入限制 (Batch Commits)，並具備本地備份相容性。資料庫操作已由系統最高安全性權限加密保護。
          </span>
        </div>
      </motion.div>
    </div>
  );
}
