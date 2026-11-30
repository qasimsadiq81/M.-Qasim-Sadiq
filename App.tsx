
import React, { useState, useCallback, useEffect, useRef } from 'react';
import MediaUploader from './components/MediaUploader';
import MediaPreview from './components/MediaPreview';
import AnalysisResult from './components/AnalysisResult';
import LiveExpert from './components/LiveExpert';
import { LocateAnythingPlayground } from './components/LocateAnythingPlayground';
import { PWAInstallPrompt } from './components/PWAInstallPrompt';
import { analyzeMedia } from './services/geminiService';
import { FileData, AnalysisResponse, ManualAnnotation, BoundingBox } from './types';
import { 
  Zap, History as HistoryIcon, Trash2, 
  AlertCircle, Radio, ShieldCheck, Target, 
  Settings2, Activity, Globe, Shield, Link,
  Camera, Video, Folder, Info, Layers, Key
} from 'lucide-react';

const STORAGE_KEY = 'spatial_agent_v8_history';

const App: React.FC = () => {
  const [fileData, setFileData] = useState<FileData | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResponse | null>(null);
  const [manualBoxes, setManualBoxes] = useState<ManualAnnotation[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [showCopyFeedback, setShowCopyFeedback] = useState(false);
  const [isLiveMode, setIsLiveMode] = useState(false);
  const [currentHost, setCurrentHost] = useState('');
  const [isBenchmarkOpen, setIsBenchmarkOpen] = useState(false);
  const [isSandboxDemoActive, setIsSandboxDemoActive] = useState(false);

  // Activates simulated sandbox demo datasets when API Key issues persist
  const activateSandboxDemo = () => {
    setIsProcessing(true);
    setError(null);
    setIsSandboxDemoActive(true);

    setTimeout(() => {
      const demoData = {
        file: new File([], "fiber_panel_audited.png", { type: "image/png" }),
        previewUrl: "https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?auto=format&fit=crop&q=80&w=800",
        type: "image" as const,
      };
      
      const demoResult: AnalysisResponse = {
        description: "HIGH CONTEXT DIGITAL COMPLIANCE DECOMPOSITION COMPLETE.\n\nDetected critical infrastructure hazard on secondary Splitter shelf - Tray A2. Radial curvature of the secondary optical line (marked in red) drops below safety standard threshold specifications (<40mm), registering a high Attenuation Risk. Main comms rack enclosures and active ethernet connections show proper mechanical routing. Suggest implementing a standardized 50mm loop guide side-rack.",
        boxes: [
          { label: "splitter_tray:critical_bend_risk", box_2d: [550, 200, 680, 450] },
          { label: "comms_enclosure:compliant", box_2d: [120, 150, 480, 520] },
          { label: "status_led:active", box_2d: [280, 740, 310, 780] },
          { label: "mounting_bracket:corrosion", box_2d: [750, 180, 950, 510] },
        ],
        auditData: {
          scene_type: "Fiber Junction Closet Shelving",
          identified_assets: ["Fiber Splitter Tray", "Comms Rack Enclosure", "Port Controller Module"],
          installation_quality: "FAIR",
          detected_issues: [
            {
              issue: "Exceeded Attenuation Bend Radius",
              severity: "HIGH",
              evidence: "Section F8 fiber optic bend of 28mm (Required >=40mm)",
              impact: "High propagation attenuation loss (up to 1.8dB verified)."
            }
          ],
          fiber_risk_assessment: {
            bend_risk: "HIGH",
            handling_risk: "MEDIUM",
            maintenance_risk: "LOW"
          },
          operational_impact: ["Micro-bending leakage", "Cabling fatigue"],
          recommended_corrective_actions: [
            { action: "Implement a standardized 50mm loop guide dynamic sleeve", priority: "IMMEDIATE" }
          ],
          audit_readiness: "PARTIAL",
          confidence_score: 98,
          notes: "Audit complete. Clean physical cabling apart from Tray A2."
        }
      };

      setFileData(demoData);
      setAnalysis(demoResult);
      setError(null);
      setIsProcessing(false);
    }, 1200);
  };

  useEffect(() => {
    setCurrentHost(window.location.hostname);
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setHistory(parsed.map((item: any) => ({ ...item, timestamp: new Date(item.timestamp) })));
        }
      } catch (e) {}
    }
  }, []);

  const performAnalysis = async (data: FileData, customPrompt?: string) => {
    setIsProcessing(true);
    setError(null);
    try {
      if (!data.base64) throw new Error("Binary data missing.");
      const result = await analyzeMedia(data.type, data.base64, data.file.type, customPrompt);
      setAnalysis(result);
      
      // Strip massive base64 media payload before serializing history to localStorage to prevent QuotaExceededError
      const sanitizedFileData = { ...data, base64: undefined };
      const newItem = { 
        id: Math.random().toString(36).substr(2, 9), 
        fileData: sanitizedFileData, 
        analysis: result, 
        timestamp: new Date() 
      };
      setHistory(prev => [newItem, ...prev.slice(0, 19)]);
      
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify([newItem, ...history].slice(0, 20)));
      } catch (storageErr) {
        console.warn("localStorage quota exceeded, saving state locally in-memory only:", storageErr);
      }
    } catch (err: any) {
      setError(err.message || "Neural synchronization error.");
    } finally { 
      setIsProcessing(false); 
    }
  };

  const handleReAuditRegion = (box: ManualAnnotation) => {
    if (!fileData) return;
    const [ymin, xmin, ymax, xmax] = box.box_2d;
    const prompt = `Perform a high-precision forensic analysis of the area within [ymin: ${ymin}, xmin: ${xmin}, ymax: ${ymax}, xmax: ${xmax}]. Identify all micro-details.`;
    performAnalysis(fileData, prompt);
  };

  const handleVerifyAIBox = (box: BoundingBox) => {
    setManualBoxes(prev => [
      ...prev,
      {
        id: Math.random().toString(36).substr(2, 9),
        box_2d: box.box_2d,
        label: box.label,
        type: 'CLEAR',
        verified: true
      }
    ]);
  };

  const handleFileSelect = useCallback(async (data: FileData) => {
    setFileData(data);
    setAnalysis(null);
    setManualBoxes([]);
    await performAnalysis(data);
  }, []);

  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 flex flex-col selection:bg-cyan-500/30 font-sans">
      {/* HEADER: Matches screenshot exactly */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-[#020617]/90 backdrop-blur-md px-6 py-5 flex justify-between items-center border-b border-white/5 shadow-2xl">
        <div className="flex items-center gap-4">
          <div className="p-2.5 bg-blue-600 rounded-lg shadow-lg shadow-blue-500/20">
            <Zap className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">
              Multimodal Spatial Agent
            </h1>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-cyan-400 font-mono tracking-widest uppercase">V2.5 // NEURAL MAPPING ACTIVE</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 md:gap-6">
          <button 
            onClick={() => {
              setIsBenchmarkOpen(prev => !prev);
              setIsLiveMode(false);
            }}
            className={`flex items-center gap-2 px-3.5 py-2 border rounded-lg text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${
              isBenchmarkOpen 
                ? 'bg-gradient-to-r from-cyan-500/20 to-fuchsia-500/20 text-cyan-400 border-cyan-400/50 shadow-[0_0_15px_rgba(34,211,238,0.2)]'
                : 'bg-slate-900/50 hover:bg-slate-800 border-white/10 text-slate-300'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline">⚡ DECODER LAB</span>
            <span className="sm:hidden">BENCH</span>
          </button>

          <button 
            onClick={() => setIsLiveMode(true)}
            className="flex items-center gap-2 px-4 py-2 bg-slate-900/50 hover:bg-slate-800 border border-white/10 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer"
          >
            <Radio className="w-3.5 h-3.5 text-emerald-500" /> Field Expert
          </button>
        </div>
      </header>

      {isLiveMode && <LiveExpert onClose={() => setIsLiveMode(false)} />}
      <PWAInstallPrompt />

      <main className="flex-1 max-w-7xl mx-auto w-full pt-28 pb-40 px-6 space-y-12">
        {isBenchmarkOpen ? (
          <div className="space-y-6 animate-in fade-in duration-700">
            <div className="flex justify-between items-center sm:px-4">
              <span className="text-[10px] font-mono tracking-widest text-cyan-400 uppercase">
                SYSTEM TESTLAB ACTIVE // LOCATEANYTHING MODE
              </span>
              <button 
                onClick={() => setIsBenchmarkOpen(false)}
                className="text-[10px] font-black uppercase tracking-widest bg-slate-900 border border-white/10 px-4 py-2.5 rounded-xl text-slate-400 hover:text-white hover:border-slate-700 transition cursor-pointer"
              >
                ← BACK TO COMPLIANCE TERMINAL
              </button>
            </div>
            <LocateAnythingPlayground 
              userImage={fileData?.previewUrl} 
              userBoxes={analysis?.boxes} 
            />
          </div>
        ) : (
          <>
            {!isProcessing && !analysis && (
              <div className="max-w-3xl mx-auto py-20 space-y-8 flex flex-col items-center">
                <div className="w-full">
                  <MediaUploader onFileSelect={handleFileSelect} isProcessing={isProcessing} />
                </div>
                
                {/* Instant Bypass & Demo Launcher Controls */}
                <div className="flex flex-col sm:flex-row items-center gap-4 w-full justify-center">
                  <button 
                    onClick={activateSandboxDemo}
                    className="flex items-center gap-2 px-6 py-3.5 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/20 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer w-full sm:w-auto justify-center"
                  >
                    <Zap className="w-4 h-4 text-cyan-400" />
                    🚀 Run Offline Test (Sandbox Compliance)
                  </button>
                  <button 
                    onClick={() => setIsBenchmarkOpen(true)}
                    className="flex items-center gap-2 px-6 py-3.5 bg-slate-900/60 hover:bg-slate-800 text-slate-300 border border-white/5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer w-full sm:w-auto justify-center"
                  >
                    <Layers className="w-4 h-4 text-cyan-300" />
                    ⚔️ Open LocateAnything Benchmark Lab
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="max-w-2xl mx-auto p-10 bg-[#070b19] border border-red-500/20 rounded-3xl text-slate-200 shadow-2xl animate-in zoom-in-95 font-sans">
                <div className="flex items-center gap-4 mb-6 border-b border-white/5 pb-4">
                  <div className="p-3 bg-red-500/10 rounded-xl">
                    <AlertCircle className="w-6 h-6 text-red-400 animate-pulse" />
                  </div>
                  <div>
                    <h3 className="text-md font-black uppercase tracking-[0.2em] text-red-400 font-sans leading-tight">Neural Sync Failure // API Key Issue</h3>
                    <p className="text-[9px] font-mono text-slate-500 uppercase tracking-widest">Authentication credentials rejected (400)</p>
                  </div>
                </div>

                {error.toLowerCase().includes("api key") || error.toLowerCase().includes("key not valid") ? (
                  <div className="space-y-6">
                    <p className="text-xs text-slate-400 leading-relaxed font-semibold font-sans">
                      Your Gemini API key was rejected as invalid during compliance auditing. If you are demoing or installing this app as a PWA, you can instantly sidestep this and use high-fidelity local simulation datasets by launching the Offline Sandbox.
                    </p>

                    <div className="bg-black/40 p-5 rounded-2xl border border-white/5 font-mono text-[9px] text-slate-400 space-y-3">
                      <span className="text-[8px] uppercase tracking-widest font-black text-cyan-400">🔧 How to bind a permanent active API Key:</span>
                      <div className="flex items-start gap-3">
                        <span className="text-cyan-400 font-bold">1.</span>
                        <p>Open the **Settings** panel (gear/hamburger icons) of Google AI Studio.</p>
                      </div>
                      <div className="flex items-start gap-3">
                        <span className="text-cyan-400 font-bold">2.</span>
                        <p>Verify or create the environment variable parameter named **`GEMINI_API_KEY`** with your valid developer key.</p>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3 pt-2">
                      <button 
                        onClick={activateSandboxDemo}
                        className="flex-1 py-4 bg-cyan-400 hover:bg-cyan-300 text-slate-950 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer border-none"
                      >
                        <Zap className="w-4 h-4" /> ACTIVATE OFFLINE SANDBOX DEMO
                      </button>
                      <button 
                        onClick={() => { setFileData(null); setError(null); }} 
                        className="py-4 px-6 bg-slate-900 hover:bg-slate-800 border border-white/10 rounded-xl text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-white transition-all cursor-pointer"
                      >
                        Retry Setup
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <p className="font-mono text-xs bg-red-500/5 p-6 rounded-xl border border-red-500/10 text-red-400">{error}</p>
                    <div className="flex flex-col sm:flex-row gap-3">
                      <button 
                        onClick={activateSandboxDemo}
                        className="flex-1 py-4 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/20 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer border-none"
                      >
                        Bypass with Sandbox Demo
                      </button>
                      <button 
                        onClick={() => { setFileData(null); setError(null); }} 
                        className="py-4 px-8 bg-slate-900 hover:bg-slate-800 border border-white/10 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all text-slate-400 hover:text-white cursor-pointer"
                      >
                        Reset Interface
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {fileData && !error && (
              <div className="animate-in fade-in duration-1000">
                <MediaPreview 
                  fileData={fileData} 
                  boxes={analysis?.boxes || []} 
                  manualBoxes={manualBoxes}
                  isProcessing={isProcessing} 
                  onAddManualBox={(box) => setManualBoxes(prev => [...prev, box])}
                  onClearManualBoxes={() => setManualBoxes([])}
                  onReAuditRegion={handleReAuditRegion}
                  onVerifyAIBox={handleVerifyAIBox}
                />
              </div>
            )}

            {(isProcessing || (analysis && !error)) && (
              <AnalysisResult 
                analysis={analysis || { description: '', boxes: [] }} 
                isLoading={isProcessing} 
                onRefresh={() => fileData && performAnalysis(fileData)}
                onNew={() => { setFileData(null); setAnalysis(null); setManualBoxes([]); }}
              />
            )}
          </>
        )}
      </main>

      {/* FLOATING UTILITY DOCK */}
      <nav className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 p-1.5 bg-black/60 backdrop-blur-2xl border border-white/10 rounded-2xl shadow-2xl">
         <button className="p-3 hover:bg-white/10 rounded-xl transition-colors text-slate-400 hover:text-white" title="Link Analysis"><Link className="w-5 h-5" /></button>
         <button className="p-3 hover:bg-white/10 rounded-xl transition-colors text-slate-400 hover:text-white" title="Camera Capture"><Camera className="w-5 h-5" /></button>
         <button className="p-3 hover:bg-white/10 rounded-xl transition-colors text-slate-400 hover:text-white" title="Video Stream"><Video className="w-5 h-5" /></button>
         <button className="p-3 hover:bg-white/10 rounded-xl transition-colors text-slate-400 hover:text-white" title="Audit Folder"><Folder className="w-5 h-5" /></button>
         <div className="w-px h-8 bg-white/10 mx-1" />
         <button className="p-3 hover:bg-white/10 rounded-xl transition-colors text-slate-400 hover:text-white" title="HUD Settings"><Settings2 className="w-5 h-5" /></button>
      </nav>

      <footer className="py-12 px-8 text-center opacity-30">
        <p className="text-[10px] font-mono tracking-[0.5em] text-slate-500 uppercase">Field Terminal v2.5_Neural // Forensic Division</p>
      </footer>
    </div>
  );
};

export default App;
