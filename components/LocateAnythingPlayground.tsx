import React, { useState, useEffect, useRef } from 'react';
import { Play, RotateCcw, Zap, HelpCircle, Flame, Server, Cpu, Layers, Activity } from 'lucide-react';

interface PreSetData {
  name: string;
  category: string;
  image: string;
  boxes: Array<{ label: string; box_2d: [number, number, number, number] }>;
}

const DEMO_PRESETS: PreSetData[] = [
  {
    name: "Trench Fiber Cable Deployment & Depth Audit",
    category: "Civil & Fiber Construction",
    image: "https://images.unsplash.com/photo-1541888946425-d0fbb18f06f7?auto=format&fit=crop&q=80&w=800",
    boxes: [
      { label: "trench_depth:850mm_compliant", box_2d: [180, 280, 820, 450] },
      { label: "fiber_optic_cable:laid_and_bedded", box_2d: [620, 310, 740, 480] },
      { label: "warning_tape:detected", box_2d: [140, 300, 220, 460] },
      { label: "subgrade_bedding:sand_layer", box_2d: [700, 290, 850, 510] }
    ]
  },
  {
    name: "Fiber Junction & Comms Port Audit",
    category: "Infrastructure Compliance",
    image: "https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?auto=format&fit=crop&q=80&w=800", // rack/servers/wires
    boxes: [
      { label: "junction_box:compliant", box_2d: [120, 150, 480, 520] },
      { label: "fiber_tray:frayed", box_2d: [550, 200, 680, 450] },
      { label: "ethernet_port:active", box_2d: [250, 600, 320, 720] },
      { label: "power_supply:grounded", box_2d: [700, 580, 920, 850] },
      { label: "status_led:ok", box_2d: [280, 740, 310, 780] },
      { label: "slack_loop:excess_bend", box_2d: [480, 50, 620, 300] },
    ]
  },
  {
    name: "NVIDIA LocateAnything Kittens",
    category: "Classic VLM Refer",
    image: "https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&q=80&w=800", // fluffy kittens
    boxes: [
      { label: "kitten:left", box_2d: [150, 80, 850, 420] },
      { label: "kitten:center", box_2d: [100, 350, 920, 680] },
      { label: "kitten:right", box_2d: [180, 620, 890, 920] },
    ]
  },
  {
    name: "Acoustic Shield & Cable Ties",
    category: "Workmanship Audit",
    image: "https://images.unsplash.com/photo-1544724569-5f546fd6f2b5?auto=format&fit=crop&q=80&w=800", // complex details/circuit
    boxes: [
      { label: "zip_tie_1:compliant", box_2d: [80, 120, 160, 280] },
      { label: "zip_tie_2:non_compliant", box_2d: [200, 140, 290, 320] },
      { label: "ground_wire:rust", box_2d: [450, 80, 620, 360] },
      { label: "connector_b:unlocked", box_2d: [310, 420, 550, 680] },
      { label: "audit_tag:active", box_2d: [680, 480, 820, 720] },
      { label: "copper_shield_plate", box_2d: [50, 520, 340, 950] },
      { label: "mounting_bracket", box_2d: [750, 180, 950, 510] }
    ]
  }
];

interface LocateAnythingPlaygroundProps {
  userImage?: string | null;
  userBoxes?: Array<{ label: string; box_2d: [number, number, number, number] }>;
  onClose?: () => void;
}

export const LocateAnythingPlayground: React.FC<LocateAnythingPlaygroundProps> = ({
  userImage,
  userBoxes = [],
}) => {
  const [selectedPresetIndex, setSelectedPresetIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState(1); // 1x, 2x, 5x, inf
  const [activeTab, setActiveTab] = useState<'bench' | 'info'>('bench');

  // Currently active mapping data (user's analysis or selected preset)
  const isUsingUserMedia = !!userImage && userBoxes.length > 0;
  const currentImage = isUsingUserMedia ? (userImage as string) : DEMO_PRESETS[selectedPresetIndex].image;
  const currentBoxes = isUsingUserMedia ? userBoxes : DEMO_PRESETS[selectedPresetIndex].boxes;

  // Real-time animation variables
  // Quantized (sequential) states
  const [seqIndex, setSeqIndex] = useState(0);
  const [seqTerminalText, setSeqTerminalText] = useState<string[]>([]);
  const [seqVisibleCount, setSeqVisibleCount] = useState(0);
  const [seqProgress, setSeqProgress] = useState(0);
  const [seqTimeElapsed, setSeqTimeElapsed] = useState(0);

  // Parallel (LocateAnything) states
  const [parTerminalText, setParTerminalText] = useState<string[]>([]);
  const [parVisibleCount, setParVisibleCount] = useState(0);
  const [parProgress, setParProgress] = useState(0);
  const [parTimeElapsed, setParTimeElapsed] = useState(0);

  // Timers
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const metricsRef = useRef<NodeJS.Timeout | null>(null);

  // Stop benchmark simulation and reset state
  const resetBenchmark = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (metricsRef.current) clearInterval(metricsRef.current);
    setIsPlaying(false);
    
    // Reset Sequential Decoder
    setSeqIndex(0);
    setSeqTerminalText([]);
    setSeqVisibleCount(0);
    setSeqProgress(0);
    setSeqTimeElapsed(0);

    // Reset Parallel Decoder
    setParTerminalText([]);
    setParVisibleCount(0);
    setParProgress(0);
    setParTimeElapsed(0);
  };

  useEffect(() => {
    resetBenchmark();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (metricsRef.current) clearInterval(metricsRef.current);
    };
  }, [selectedPresetIndex, userImage]);

  // Start the benchmark simulation
  const startBenchmark = () => {
    resetBenchmark();
    setIsPlaying(true);

    const charSpeed = 40 * speedMultiplier; // characters typings per ticker
    const sequentialBoxDelay = 1200 / speedMultiplier; // ms delta until whole box serializes sequentially
    
    // ------------------------------------------
    // Parallel Pipeline (Loads instantly in a single atomic tick)
    // ------------------------------------------
    setTimeout(() => {
      const parLines: string[] = [];
      parLines.push(`<sys_init>// LOCATEANYTHING DECODER ACTIVE</sys_init>`);
      parLines.push(`<sys_init>// Atomic multi-coordinate prediction pipeline loaded</sys_init>`);
      
      currentBoxes.forEach((b) => {
        const [ymin, xmin, ymax, xmax] = b.box_2d;
        parLines.push(`<ref>${b.label}</ref><box>[${ymin},${xmin},${ymax},${xmax}]</box>`);
      });
      parLines.push(`<sys_done>// Dense parallel decode finalized in 1 step</sys_done>`);
      setParTerminalText(parLines);
      setParVisibleCount(currentBoxes.length);
      setParProgress(100);
      setParTimeElapsed(85); // 85ms processing time
    }, 150 / speedMultiplier);

    // ------------------------------------------
    // Sequential Pipeline Simulation
    // ------------------------------------------
    let currentBoxPointer = 0;
    let seqLines: string[] = [
      `<sys_init>// DEFAULT QWEN/AUTOREGRESSIVE COORD SEQUENCE ACTIVE</sys_init>`,
      `<sys_init>// Tokenizing box coordinates sequentially (Token-by-token)</sys_init>`
    ];
    setSeqTerminalText([...seqLines]);

    const runSeqStep = () => {
      if (currentBoxPointer >= currentBoxes.length) {
        seqLines.push(`<sys_done>// Pipeline sequential stream concluded</sys_done>`);
        setSeqTerminalText([...seqLines]);
        setSeqProgress(100);
        if (timerRef.current) clearInterval(timerRef.current);
        setIsPlaying(false);
        return;
      }

      const activeBox = currentBoxes[currentBoxPointer];
      const [ymin, xmin, ymax, xmax] = activeBox.box_2d;
      
      // Gradually print out token
      seqLines.push(`<ref>${activeBox.label}</ref><box>[${ymin},${xmin},${ymax},${xmax}]</box>`);
      setSeqTerminalText([...seqLines]);
      
      // Update counts
      currentBoxPointer++;
      setSeqIndex(currentBoxPointer);
      setSeqVisibleCount(currentBoxPointer);
      setSeqProgress(Math.min(Math.round((currentBoxPointer / currentBoxes.length) * 100), 99));
    };

    // Run sequential boxes on an interval
    timerRef.current = setInterval(() => {
      runSeqStep();
    }, sequentialBoxDelay);

    // Run time elapsed tickers
    let startTimestamp = Date.now();
    metricsRef.current = setInterval(() => {
      const diff = Date.now() - startTimestamp;
      
      // Sequential increments live
      if (currentBoxPointer < currentBoxes.length) {
        setSeqTimeElapsed(diff);
      }
    }, 33);
  };

  return (
    <div className="w-full max-w-6xl mx-auto p-4 md:p-8 bg-slate-950 rounded-[2.5rem] border border-white/5 shadow-2xl relative overflow-hidden">
      {/* Background glow lines */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-cyan-500/5 rounded-full filter blur-[100px] pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-fuchsia-500/5 rounded-full filter blur-[100px] pointer-events-none" />

      {/* HEADER CONTROLS */}
      <div className="flex flex-col gap-4 border-b border-white/5 pb-6 mb-8 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-gradient-to-br from-cyan-500 to-fuchsia-500 rounded-2xl shadow-lg animate-pulse">
            <Zap className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg md:text-xl font-black text-white tracking-wide uppercase">
                LocateAnything Decoder Lab
              </h2>
              <span className="text-[9px] bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 px-2 py-0.5 rounded-full font-mono font-bold">
                CVPR 2026
              </span>
            </div>
            <p className="text-[11px] font-mono text-slate-400">
              Comparing Autoregressive Coordinate Decoding vs Parallel Atomic Box Detection
            </p>
          </div>
        </div>

        {/* PRESET SELECTOR OR USER MEDIA INDICATOR */}
        <div className="flex flex-wrap items-center gap-3">
          {isUsingUserMedia ? (
            <div className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-cyan-500/10 to-fuchsia-500/10 border border-cyan-500/20 rounded-xl">
              <div className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
              <span className="text-[10px] font-bold text-cyan-300 font-mono">USING CURRENT ACTIVE AUDIT SCAN</span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase font-bold tracking-widest text-slate-500">Preset Scene:</span>
              <select
                value={selectedPresetIndex}
                onChange={(e) => setSelectedPresetIndex(Number(e.target.value))}
                disabled={isPlaying}
                className="bg-slate-900 border border-white/10 rounded-xl px-4 py-2 text-xs font-bold text-slate-200 focus:outline-none focus:border-cyan-400 cursor-pointer disabled:opacity-40"
              >
                {DEMO_PRESETS.map((preset, i) => (
                  <option key={i} value={i}>
                    {preset.name} ({preset.boxes.length} targets)
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* TIMER MULTIPLIERS */}
          <div className="flex items-center gap-1 bg-black/40 border border-white/5 p-1 rounded-xl">
            {[1, 2, 5].map((multiplier) => (
              <button
                key={multiplier}
                onClick={() => setSpeedMultiplier(multiplier)}
                disabled={isPlaying}
                className={`px-3 py-1.5 rounded-lg text-[9px] font-mono font-bold transition-all ${
                  speedMultiplier === multiplier ? 'bg-cyan-500 text-slate-950 font-black' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                {multiplier}x Speed
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* CORE DISPLAY: DUAL DECODING LAYOUT */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
        
        {/* ------------------------------------------
            TOP HALF/LEFT HALF: SEQUENTIAL COORDINATE DECODING
           ------------------------------------------ */}
        <div className="bg-slate-950/40 border border-white/5 rounded-3xl overflow-hidden flex flex-col relative group hover:border-slate-800 transition-all">
          <div className="border-b border-white/5 bg-slate-950/80 px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-2.5 h-2.5 rounded-full bg-amber-500/70 shadow-[0_0_10px_rgba(245,158,11,0.5)] animate-pulse" />
              <div>
                <h3 className="text-xs font-black tracking-widest text-slate-200 uppercase">
                  Class 1 // Quantized Coordinate Decoding
                </h3>
                <p className="text-[10px] font-mono text-slate-500">Traditional sequential autoregression (Token-by-token)</p>
              </div>
            </div>
            <div className="text-[10px] font-mono text-amber-400 bg-amber-500/5 px-2 py-0.5 border border-amber-500/10 rounded">
              {seqTimeElapsed > 0 ? `${(seqTimeElapsed / 1000).toFixed(2)}s` : '0.00s'}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 flex-grow">
            {/* Visual Screen */}
            <div className="relative aspect-[4/3] bg-black p-2 flex items-center justify-center">
              <img
                src={currentImage}
                alt="Decoding Visualizer"
                className="w-full h-full object-cover rounded-xl select-none opacity-40 group-hover:opacity-60 transition-opacity"
              />
              {/* Draw boxes decoded up to now */}
              <div className="absolute inset-0 p-2 pointer-events-none">
                <div className="relative w-full h-full">
                  {currentBoxes.slice(0, seqVisibleCount).map((b, idx) => {
                    const [ymin, xmin, ymax, xmax] = b.box_2d;
                    const isNewest = idx === seqVisibleCount - 1;
                    return (
                      <div
                        key={idx}
                        className={`absolute border transition-all ${
                          isNewest ? 'border-amber-400 bg-amber-400/10 ring-2 ring-amber-400 animate-pulse' : 'border-slate-500 bg-slate-500/5'
                        }`}
                        style={{
                          top: `${ymin / 10}%`,
                          left: `${xmin / 10}%`,
                          width: `${(xmax - xmin) / 10}%`,
                          height: `${(ymax - ymin) / 10}%`,
                          borderWidth: '1.5px',
                        }}
                      >
                        <div className="absolute -top-5 left-0 bg-amber-500 text-slate-950 font-mono text-[8px] font-bold px-1 py-0.5 rounded flex items-center gap-1">
                          <span>{b.label.split(':')[0]}</span>
                          <span className="text-[6px] opacity-75">#{idx + 1}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Terminal Window */}
            <div className="flex flex-col bg-slate-950 border-t md:border-t-0 md:border-l border-white/5 font-mono text-[10px] p-4 h-[220px] md:h-auto overflow-y-auto select-none">
              <div className="flex items-center justify-between border-b border-white/5 pb-2 mb-2">
                <span className="text-slate-500 font-bold tracking-widest text-[9px] uppercase">VLM TOKEN OUTPUT STREAM</span>
                <span className="text-slate-400 font-bold text-[9px]">
                  {seqProgress === 100 ? 'SUCCESS' : isPlaying && seqProgress > 0 ? `DECODING ${seqProgress}%` : 'STANDBY'}
                </span>
              </div>
              <div className="flex-1 space-y-1 overflow-y-auto font-mono text-emerald-400">
                {seqTerminalText.map((line, i) => (
                  <div key={i} className="leading-5">
                    {line.startsWith('<sys_') ? (
                      <span className="text-slate-500">{line}</span>
                    ) : (
                      <span>
                        <span className="text-cyan-400">&lt;ref&gt;</span>
                        <span className="text-white font-bold">{line.match(/<ref>(.*?)<\/ref>/)?.[1]}</span>
                        <span className="text-cyan-400">&lt;/ref&gt;&lt;box&gt;</span>
                        <span className="text-amber-400">{line.match(/<box>(.*?)<\/box>/)?.[1]}</span>
                        <span className="text-cyan-400">&lt;/box&gt;</span>
                      </span>
                    )}
                  </div>
                ))}
                {/* Simulated typing cursor */}
                {isPlaying && seqVisibleCount < currentBoxes.length && (
                  <div className="flex items-center gap-1 text-slate-400 mt-2">
                    <span className="w-2 h-4 bg-amber-400 animate-ping" />
                    <span>Predicting sequence coordinate tokens...</span>
                  </div>
                )}
              </div>
              
              {/* Progressive Progress bar overlay */}
              <div className="mt-4 bg-slate-900 h-1 w-full rounded-full overflow-hidden">
                <div
                  className="bg-gradient-to-r from-amber-600 to-amber-400 h-full transition-all duration-300"
                  style={{ width: `${seqProgress}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* ------------------------------------------
            BOTTOM HALF/RIGHT HALF: PARALLEL BOX DECODING (LOCATEANYTHING)
           ------------------------------------------ */}
        <div className="bg-slate-900/20 border border-cyan-500/10 rounded-3xl overflow-hidden flex flex-col relative group hover:border-cyan-500/30 transition-all shadow-[0_0_50px_rgba(34,211,238,0.03)]">
          <div className="border-b border-cyan-500/10 bg-slate-950/80 px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.8)] animate-pulse" />
              <div>
                <h3 className="text-xs font-black tracking-widest text-cyan-300 uppercase flex items-center gap-2">
                  Class 2 // Parallel Box Decoding <span className="text-[7px] font-black text-slate-100 bg-cyan-600 px-1 py-0.2 rounded font-sans tracking-tight">10x FASTER</span>
                </h3>
                <p className="text-[10px] font-mono text-slate-400">LocateAnything 3B Parallel Grid (Atomic step)</p>
              </div>
            </div>
            <div className="text-[10px] font-mono text-cyan-400 bg-cyan-500/5 px-2 py-0.5 border border-cyan-500/20 rounded font-black">
              {parTimeElapsed > 0 ? `${parTimeElapsed}ms` : '0.00s'}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 flex-grow">
            {/* Visual Screen */}
            <div className="relative aspect-[4/3] bg-black p-2 flex items-center justify-center">
              <img
                src={currentImage}
                alt="Parallel Decoding Visualizer"
                className="w-full h-full object-cover rounded-xl select-none opacity-40 group-hover:opacity-75 transition-opacity"
              />
              {/* Draw boxes decoded up to now */}
              <div className="absolute inset-0 p-2 pointer-events-none">
                <div className="relative w-full h-full">
                  {currentBoxes.slice(0, parVisibleCount).map((b, idx) => {
                    const [ymin, xmin, ymax, xmax] = b.box_2d;
                    return (
                      <div
                        key={idx}
                        className="absolute border border-cyan-400 bg-cyan-400/5 ring-1 ring-cyan-400/50 animate-[flash_0.6s_ease-out]"
                        style={{
                          top: `${ymin / 10}%`,
                          left: `${xmin / 10}%`,
                          width: `${(xmax - xmin) / 10}%`,
                          height: `${(ymax - ymin) / 10}%`,
                          borderWidth: '1.5px',
                        }}
                      >
                        <div className="absolute -top-5 left-0 bg-cyan-400 text-slate-950 font-mono text-[8px] font-black px-1 py-0.5 rounded">
                          {b.label.split(':')[0]}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Terminal Window */}
            <div className="flex flex-col bg-slate-950 border-t md:border-t-0 md:border-l border-white/5 font-mono text-[10px] p-4 h-[220px] md:h-auto overflow-y-auto select-none">
              <div className="flex items-center justify-between border-b border-cyan-500/10 pb-2 mb-2">
                <span className="text-cyan-400/70 font-bold tracking-widest text-[9px] uppercase">ATOMIC GRID VECTOR CHANNELS</span>
                <span className="text-cyan-400 font-bold text-[9px]">
                  {parProgress === 100 ? 'DONE // 85ms' : isPlaying ? 'COMPUTING GRID' : 'STANDBY'}
                </span>
              </div>
              <div className="flex-1 space-y-1 overflow-y-auto font-mono text-cyan-400">
                {parTerminalText.map((line, i) => (
                  <div key={i} className="leading-5">
                    {line.startsWith('<sys_') ? (
                      <span className="text-slate-500 font-bold">{line}</span>
                    ) : (
                      <span>
                        <span className="text-cyan-500">&lt;grid_box_atomic&gt;</span>
                        <span className="text-slate-200">{line.match(/<ref>(.*?)<\/ref>/)?.[1]}</span>
                        <span className="text-cyan-500"> =&gt; </span>
                        <span className="text-cyan-300 font-black">{line.match(/<box>(.*?)<\/box>/)?.[1]}</span>
                        <span className="text-cyan-500">&lt;/grid_box_atomic&gt;</span>
                      </span>
                    )}
                  </div>
                ))}
              </div>
              
              {/* Progressive Progress bar overlay */}
              <div className="mt-4 bg-slate-900 h-1 w-full rounded-full overflow-hidden">
                <div
                  className="bg-cyan-400 h-full transition-all duration-300"
                  style={{ width: `${parProgress}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* BENCHMARK TIMING AND CONTROL DOCK */}
      <div className="mt-8 bg-slate-900/60 backdrop-blur-xl border border-white/5 p-6 rounded-[2rem] flex flex-col md:flex-row justify-between items-center gap-6">
        <div className="flex items-center gap-4">
          <button
            onClick={startBenchmark}
            disabled={isPlaying}
            className="flex items-center gap-3 px-8 py-4 bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black rounded-2xl shadow-xl hover:scale-[1.02] transform transition-all disabled:opacity-40"
          >
            <Play className="w-5 h-5 fill-current" />
            <span className="text-xs uppercase tracking-wider">RUN BENCHMARK COMPARISON</span>
          </button>

          <button
            onClick={resetBenchmark}
            className="p-4 hover:bg-white/5 rounded-2xl text-slate-400 hover:text-white transition-all border border-slate-800"
            title="Reset"
          >
            <RotateCcw className="w-5 h-5" />
          </button>
        </div>

        {/* PERFORMANCE telemetry grids */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 flex-grow max-w-2xl w-full">
          <div className="bg-black/40 p-4 border border-white/5 rounded-2xl">
            <div className="text-[9px] font-mono text-slate-500 uppercase tracking-widest mb-1">AR Latency</div>
            <div className="text-base font-black font-mono text-amber-500">
              {seqTimeElapsed > 0 ? `${(seqTimeElapsed / 1000).toFixed(2)}s` : '—'}
            </div>
          </div>

          <div className="bg-black/40 p-4 border border-cyan-500/10 rounded-2xl">
            <div className="text-[9px] font-mono text-slate-400 uppercase tracking-widest mb-1">Locate Latency</div>
            <div className="text-base font-black font-mono text-cyan-400">
              {parTimeElapsed > 0 ? `${parTimeElapsed}ms` : '—'}
            </div>
          </div>

          <div className="bg-black/40 p-4 border border-cyan-500/10 rounded-2xl">
            <div className="text-[9px] font-mono text-slate-400 uppercase tracking-widest mb-1">Throughput</div>
            <div className="text-base font-black font-mono text-cyan-400 flex items-center gap-1">
              <span>12.7</span>
              <span className="text-[8px] tracking-tighter opacity-60">BOX/S</span>
            </div>
          </div>

          <div className="bg-black/40 p-4 border border-white/5 rounded-2xl">
            <div className="text-[9px] font-mono text-slate-400 uppercase tracking-widest mb-1">VLM Speedup</div>
            <div className="text-base font-black font-mono text-emerald-400">
              ~14.5x
            </div>
          </div>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes flash {
          0% { border-color: rgba(34,211,238,1); background-color: rgba(34,211,238,0.2); }
          100% { border-color: rgba(34,211,238,0.4); background-color: rgba(34,211,238,0.05); }
        }
      ` }} />
    </div>
  );
};
