/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { 
  Upload, 
  Download, 
  FileUp, 
  Trash2, 
  FileImage, 
  Settings, 
  ChevronRight,
  Weight,
  Loader2,
  CheckCircle2,
  Archive,
  Home
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import JSZip from 'jszip';

interface ProcessedFile {
  id: string;
  originalName: string;
  originalSize: number;
  targetSize: number;
  status: 'pending' | 'processing' | 'completed' | 'error';
  blob?: Blob;
}

export default function App() {
  const [files, setFiles] = useState<ProcessedFile[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showHome, setShowHome] = useState(false);
  const [targetSizeMb, setTargetSizeMb] = useState(2);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const getTargetSizeBytes = (mb: number) => mb * 1024 * 1024;

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 200) {
        setShowHome(true);
      } else {
        setShowHome(false);
      }
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []) as File[];
    const newFiles: ProcessedFile[] = selectedFiles
      .filter(file => file.type === 'image/jpeg' || file.type === 'image/jpg')
      .map(file => ({
        id: Math.random().toString(36).substring(7),
        originalName: file.name,
        originalSize: file.size,
        targetSize: Math.max(file.size, getTargetSizeBytes(targetSizeMb)),
        status: 'pending',
        blob: undefined
      }));
    
    setFiles(prev => [...prev, ...newFiles]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeFile = (id: string) => {
    setFiles(prev => prev.filter(f => f.id !== id));
  };

  const clearFiles = () => {
    setFiles([]);
  };

  const processFiles = async () => {
    if (files.length === 0) return;
    setIsProcessing(true);

    const updatedFiles = [...files];
    
    for (let i = 0; i < updatedFiles.length; i++) {
      const file = updatedFiles[i];
      if (file.status === 'completed') continue;

      updatedFiles[i] = { ...file, status: 'processing' };
      setFiles([...updatedFiles]);

      try {
        // We need the original file object. Since we don't store it in state to keep memory low,
        // we'll actually need to keep the File references or re-upload. 
        // Improvement: Store File objects in a ref.
      } catch (err) {
        updatedFiles[i] = { ...file, status: 'error' };
      }
    }
    
    setIsProcessing(false);
  };

  // Re-implementing with File support
  const filesRef = useRef<Map<string, File>>(new Map());

  const onUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []) as File[];
    const newProcessed: ProcessedFile[] = [];
    
    selected.forEach(file => {
      if (file.type === 'image/jpeg' || file.type === 'image/jpg') {
        const id = Math.random().toString(36).substring(7);
        filesRef.current.set(id, file);
        newProcessed.push({
          id,
          originalName: file.name,
          originalSize: file.size,
          targetSize: Math.max(file.size, getTargetSizeBytes(targetSizeMb)),
          status: 'pending'
        });
      }
    });

    setFiles(prev => [...prev, ...newProcessed]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const bloatFile = async (id: string) => {
    const originalFile = filesRef.current.get(id);
    const item = files.find(f => f.id === id);
    if (!originalFile || !item) return;

    const arrayBuffer = await originalFile.arrayBuffer();
    const currentSize = arrayBuffer.byteLength;
    const paddingNeeded = getTargetSizeBytes(targetSizeMb) - currentSize;

    if (paddingNeeded <= 0) {
      return new Blob([arrayBuffer], { type: 'image/jpeg' });
    }

    // Create padding (zero-filled is most compatible and doesn't affect visual data if appended after EOI)
    const padding = new Uint8Array(paddingNeeded);
    // JPEG ends with FF D9. Anything after this is ignored by decoders but counts towards file size.
    const combined = new Blob([arrayBuffer, padding], { type: 'image/jpeg' });
    return combined;
  };

  const handleStartProcess = async () => {
    setIsProcessing(true);
    const newFilesState = [...files];

    for (let i = 0; i < newFilesState.length; i++) {
      if (newFilesState[i].status === 'completed') continue;
      
      setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'processing' } : f));
      
      try {
        const bloatedBlob = await bloatFile(newFilesState[i].id);
        setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'completed', blob: bloatedBlob } : f));
      } catch (e) {
        setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'error' } : f));
      }
    }
    setIsProcessing(false);
  };

  const downloadOne = (id: string) => {
    const file = files.find(f => f.id === id);
    if (file?.blob) {
      const url = URL.createObjectURL(file.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bloated_${file.originalName}`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const downloadAllAsZip = async () => {
    const zip = new JSZip();
    const completedFiles = files.filter(f => f.status === 'completed' && f.blob);
    
    if (completedFiles.length === 0) return;

    completedFiles.forEach(f => {
      zip.file(`bloated_${f.originalName}`, f.blob!);
    });

    const content = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(content);
    const a = document.createElement('a');
    a.href = url;
    a.download = `amirhub_batch_${Date.now()}.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatSize = (bytes: number) => {
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  };

  return (
    <div className="min-h-screen bg-indigo-50 text-indigo-950 font-sans selection:bg-indigo-200">
      {/* Header Navigation */}
      <nav className="bg-white border-b border-indigo-100 px-8 py-4 sticky top-0 z-50 shadow-sm">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-200">
              <Weight className="w-6 h-6 text-white" />
            </div>
            <span className="text-2xl font-black text-indigo-950 tracking-tight text-center">AMIRHUB <span className="text-indigo-600 uppercase">Image Resizer</span></span>
          </div>
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2 bg-indigo-100 px-3 py-1.5 rounded-full">
              <div className="w-2 h-2 bg-indigo-600 rounded-full animate-pulse"></div>
              <span className="text-xs font-bold text-indigo-700 uppercase tracking-widest">Pro Engine v4.2</span>
            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto p-8 flex flex-col lg:flex-row gap-8">
        {/* Settings Sidebar */}
        <aside className="w-full lg:w-80 bg-white rounded-3xl p-6 shadow-xl shadow-indigo-100/50 flex flex-col gap-8 h-fit shrink-0">
          <section>
            <label className="text-xs font-black text-indigo-400 uppercase tracking-widest mb-4 block">Target File Size</label>
            <div className="relative pt-1">
              <div className="flex items-center justify-between mb-2">
                <span className="text-3xl font-black text-indigo-950">{targetSizeMb.toFixed(1)}<span className="text-lg">MB</span></span>
                <span className={`text-[10px] font-bold px-2 py-1 rounded transition-colors ${targetSizeMb === 10 ? 'bg-emerald-100 text-emerald-700' : 'bg-indigo-100 text-indigo-600'}`}>
                  {targetSizeMb === 10 ? 'MAX' : 'CAP'}
                </span>
              </div>
              <input 
                type="range"
                min="0.1"
                max="10"
                step="0.1"
                value={targetSizeMb}
                onChange={(e) => setTargetSizeMb(parseFloat(e.target.value))}
                className="w-full h-3 bg-indigo-100 rounded-lg appearance-none cursor-pointer accent-indigo-600 transition-all hover:bg-indigo-200"
              />
              <div className="flex justify-between text-[10px] font-bold text-indigo-300 mt-2 uppercase">
                <span>1MB</span>
                <span className="text-indigo-600 font-black">{targetSizeMb.toFixed(0)}MB</span>
                <span>10MB</span>
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <label className="text-xs font-black text-indigo-400 uppercase tracking-widest block">Stability Locks</label>
            <div className="flex items-center justify-between p-3 bg-indigo-50 rounded-2xl border border-indigo-100">
              <span className="text-sm font-bold text-indigo-900">Maintain Dimensions</span>
              <div className="w-10 h-5 bg-indigo-600 rounded-full relative">
                <div className="absolute right-1 top-1 w-3 h-3 bg-white rounded-full"></div>
              </div>
            </div>
            <div className="flex items-center justify-between p-3 bg-indigo-50 rounded-2xl border border-indigo-100">
              <span className="text-sm font-bold text-indigo-900">Stable Pixels</span>
              <div className="w-10 h-5 bg-indigo-600 rounded-full relative">
                <div className="absolute right-1 top-1 w-3 h-3 bg-white rounded-full"></div>
              </div>
            </div>
          </section>

          <div className="pt-4 border-t border-indigo-50 space-y-3">
             {files.length > 0 && files.every(f => f.status === 'completed') ? (
               <button 
                onClick={downloadAllAsZip}
                className="w-full bg-emerald-500 hover:bg-emerald-600 text-white py-4 rounded-2xl font-black text-lg shadow-lg shadow-emerald-100 transition-all flex items-center justify-center gap-2 group"
              >
                <Download className="w-5 h-5 group-hover:scale-110 transition-transform" />
                BATCH DOWNLOAD
              </button>
             ) : (
                <button 
                  onClick={handleStartProcess}
                  disabled={isProcessing || files.length === 0}
                  className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-200 text-white py-4 rounded-2xl font-black text-lg shadow-lg shadow-indigo-100 transition-all flex items-center justify-center gap-2"
                >
                  {isProcessing ? <Loader2 className="w-5 h-5 animate-spin" /> : <Settings className="w-5 h-5" />}
                  BEGIN PROCESSING
                </button>
             )}
          </div>
        </aside>

        {/* Batch Queue */}
        <div className="flex-1 flex flex-col gap-6">
          {/* Upload Area */}
          <div 
            onClick={() => fileInputRef.current?.click()}
            className="bg-white border-4 border-dashed border-indigo-200 rounded-3xl p-8 flex flex-col items-center justify-center gap-3 bg-indigo-50/30 group hover:border-indigo-400 transition-all cursor-pointer"
          >
            <div className="w-16 h-16 bg-white rounded-2xl shadow-md flex items-center justify-center text-indigo-600 group-hover:scale-110 transition-transform">
              <Upload className="w-8 h-8" />
            </div>
            <p className="text-indigo-950 font-bold text-lg">Drop JPEG files here or click to browse</p>
            <p className="text-indigo-400 text-sm font-medium italic underline underline-offset-4">Batch mode active: Enhanced pixel stability</p>
            <input 
              type="file" 
              multiple 
              accept=".jpg,.jpeg" 
              className="hidden" 
              ref={fileInputRef} 
              onChange={onUpload}
            />
          </div>

          {/* Queue List */}
          <div className="bg-white rounded-3xl shadow-xl shadow-indigo-100/50 flex-1 flex flex-col overflow-hidden min-h-[400px]">
            <div className="px-6 py-4 bg-indigo-950 text-white flex justify-between items-center">
              <span className="font-bold text-sm tracking-wide uppercase">Active Queue ({files.length} Files)</span>
              {files.length > 0 && (
                <button 
                  onClick={clearFiles}
                  className="text-indigo-300 hover:text-white text-xs font-bold uppercase tracking-widest transition-colors"
                >
                  Clear Pipeline
                </button>
              )}
            </div>
            
            <div className="p-4 space-y-3 overflow-y-auto">
              <AnimatePresence initial={false}>
                {files.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-20 opacity-20 select-none">
                    <FileImage className="w-16 h-16 mb-4" />
                    <p className="text-sm font-black uppercase tracking-widest">Queue Vacuum</p>
                  </div>
                ) : (
                  files.map((file) => (
                    <motion.div
                      key={file.id}
                      layout
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.98 }}
                      className={`flex items-center gap-4 p-4 rounded-2xl border transition-all ${
                        file.status === 'completed' ? 'border-emerald-100 bg-emerald-50/20' : 'border-indigo-100 hover:bg-indigo-50'
                      }`}
                    >
                      <div className={`w-12 h-12 rounded-lg flex items-center justify-center font-bold ${
                        file.status === 'completed' ? 'bg-emerald-100 text-emerald-600' : 'bg-indigo-100 text-indigo-600'
                      }`}>
                        JPG
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold text-indigo-950 truncate">{file.originalName}</div>
                        <div className="text-xs text-indigo-400 font-medium">Original: {formatSize(file.originalSize)}</div>
                        
                        {file.status === 'processing' && (
                          <div className="mt-2 w-full bg-indigo-100 h-1.5 rounded-full overflow-hidden">
                            <motion.div 
                              className="bg-indigo-600 h-full"
                              initial={{ width: "0%" }}
                              animate={{ width: "100%" }}
                              transition={{ duration: 1.5, repeat: Infinity }}
                            />
                          </div>
                        )}
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-black text-indigo-600 tracking-tighter">Target: {targetSizeMb.toFixed(1)} MB</div>
                        <div className="flex items-center justify-end gap-2 mt-1">
                          <span className={`text-[10px] font-bold uppercase tracking-widest ${
                            file.status === 'completed' ? 'text-emerald-500' : 
                            file.status === 'processing' ? 'text-amber-500 animate-pulse' : 
                            'text-indigo-300'
                          }`}>
                            {file.status === 'completed' ? 'Ready' : file.status === 'processing' ? 'Bloating' : 'Pending'}
                          </span>
                          
                          <div className="flex items-center gap-1">
                            {file.status === 'completed' ? (
                              <button 
                                onClick={() => downloadOne(file.id)}
                                className="p-1.5 text-emerald-600 hover:bg-emerald-100 rounded-lg transition-colors"
                              >
                                <Download className="w-4 h-4" />
                              </button>
                            ) : null}
                            <button 
                              onClick={() => removeFile(file.id)}
                              className="p-1.5 text-indigo-300 hover:text-red-500 rounded-lg transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  ))
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </main>

      {/* Footer Bar */}
      <footer className="bg-indigo-950 text-indigo-300 px-8 py-4 flex flex-col md:flex-row justify-between items-center text-[10px] font-bold tracking-widest uppercase gap-4">
        <div className="flex gap-6">
          <span className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full shadow-[0_0_8px_rgba(16,185,129,0.8)]"></div>
            Status: Systems Nominal
          </span>
          <span>Engine: Padding Injector v4.0</span>
        </div>
        <div className="flex gap-6 items-center">
          <a 
            href="https://ais-pre-iqd5cibcdjgcaq7aeibjrr-773225479123.asia-southeast1.run.app/" 
            target="_blank" 
            rel="noopener noreferrer"
            className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-1.5 rounded-full flex items-center gap-2 transition-colors shadow-lg shadow-indigo-900/50"
          >
            <Home className="w-3 h-3" />
            <span>HOME</span>
          </a>
          <span className="hover:text-white cursor-pointer transition-colors">Privacy Protocol</span>
          <span className="hover:text-white cursor-pointer transition-colors">Batch API</span>
          <span className="text-white border-l border-indigo-800 pl-6 shrink-0">© 2026 AMIRHUB IMAGE RESIZER</span>
        </div>
      </footer>

      {/* Floating Home Button */}
      <AnimatePresence>
        {showHome && (
          <motion.div
            initial={{ opacity: 0, y: 50, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: 50, x: '-50%' }}
            className="fixed bottom-8 left-1/2 z-[100]"
          >
            <motion.a
              href="https://ais-pre-iqd5cibcdjgcaq7aeibjrr-773225479123.asia-southeast1.run.app"
              target="_blank"
              rel="noopener noreferrer"
              animate={{
                scale: [1, 1.1, 1],
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                ease: "easeInOut"
              }}
              className="flex items-center justify-center w-14 h-14 bg-pink-500 text-white rounded-full shadow-2xl shadow-pink-200 hover:bg-pink-600 transition-colors group"
            >
              <Home className="w-6 h-6 group-hover:scale-110 transition-transform" />
            </motion.a>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
