import React, { useState, useEffect } from 'react';
import { Smartphone, Download, Share, Plus, X, Check, ShieldCheck } from 'lucide-react';

export const PWAInstallPrompt: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [platform, setPlatform] = useState<'ios' | 'android' | 'other'>('other');
  const [showPrompt, setShowPrompt] = useState(false);
  const [isInstalledSuccessfully, setIsInstalledSuccessfully] = useState(false);

  useEffect(() => {
    // 1. Check if already installed & running in standalone mode
    const checkStandalone = () => {
      const isStandaloneMode = 
        window.matchMedia('(display-mode: standalone)').matches || 
        (window.navigator as any).standalone === true ||
        document.referrer.includes('android-app://');
      
      setIsStandalone(isStandaloneMode);
      return isStandaloneMode;
    };

    const standalone = checkStandalone();

    // 2. Detect platform OS
    const detectPlatform = () => {
      const userAgent = window.navigator.userAgent || window.navigator.vendor || (window as any).opera;
      if (/iPad|iPhone|iPod/.test(userAgent) && !(window as any).MSStream) {
        setPlatform('ios');
      } else if (/android/i.test(userAgent)) {
        setPlatform('android');
      } else {
        setPlatform('other');
      }
    };
    detectPlatform();

    // 3. Listen to beforeinstallprompt for Android / Chrome desktop
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      // Only show prompt if not currently standalone
      if (!standalone) {
        setShowPrompt(true);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    // 4. Fallback for iOS detection to show help if not standalone
    if (!standalone && /iPad|iPhone|iPod/.test(window.navigator.userAgent || '')) {
      // Auto-show iOS instructions after a slight delay
      const timer = setTimeout(() => {
        setShowPrompt(true);
      }, 3000);
      return () => clearTimeout(timer);
    }

    // 5. Detect successful install
    const handleAppInstalled = () => {
      setIsInstalledSuccessfully(true);
      setShowPrompt(false);
      setIsStandalone(true);
      console.log('Telecom Spatial Agent successfully installed to Home Screen!');
    };
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    console.log(`User installation choice outcome: ${outcome}`);
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
      setShowPrompt(false);
      setIsInstalledSuccessfully(true);
    }
  };

  if (isStandalone) {
    return (
      <div className="mx-auto max-w-7xl px-6 pt-4">
        <div className="flex items-center gap-2 bg-emerald-500/5 border border-emerald-500/20 px-4 py-2.5 rounded-2xl text-[10px] text-emerald-400 font-mono tracking-wide">
          <ShieldCheck className="w-4 h-4 text-emerald-500 animate-pulse" />
          <span>PORTABLE ACTIVE // RUNNING IN STANDARD OFFLINE standalone MODE</span>
        </div>
      </div>
    );
  }

  if (!showPrompt) return null;

  return (
    <div className="fixed inset-x-4 bottom-24 z-50 md:bottom-10 md:left-auto md:right-10 md:w-96 animate-in slide-in-from-bottom duration-500">
      <div className="bg-[#0b1329] border border-cyan-500/30 rounded-[2rem] p-6 shadow-2xl relative overflow-hidden">
        {/* Ambient neon backdrop */}
        <div className="absolute top-0 right-0 w-24 h-24 bg-cyan-500/10 rounded-full filter blur-xl pointer-events-none" />
        
        {/* Close Button */}
        <button 
          onClick={() => setShowPrompt(false)} 
          className="absolute top-4 right-4 p-1.5 hover:bg-white/5 rounded-xl text-slate-400 hover:text-white transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-4">
          <div className="p-3 bg-gradient-to-br from-cyan-500/20 to-blue-500/20 rounded-2xl border border-cyan-500/30">
            <Smartphone className="w-6 h-6 text-cyan-400" />
          </div>
          <div className="space-y-4 flex-1">
            <div>
              <h3 className="text-sm font-black text-white tracking-wide uppercase">
                Install Mobile App
              </h3>
              <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                Add the Telecom Spatial Compliance Agent to your Home Screen for a native experience. Works offline.
              </p>
            </div>

            {platform === 'ios' ? (
              /* iOS Instructions */
              <div className="bg-black/30 p-3 rounded-xl border border-white/5 space-y-2.5 font-mono text-[10px] text-slate-300">
                <div className="flex items-center gap-2 text-cyan-400 font-bold tracking-wider">
                  <Share className="w-3.5 h-3.5" />
                  <span>STEP-BY-STEP FOR SAFARI (iOS):</span>
                </div>
                <div className="space-y-2">
                  <div className="flex items-start gap-2">
                    <span className="text-cyan-400 font-bold">1.</span>
                    <span>Tap the <strong>Share</strong> button on the bottom of Safari standard bar (a square box with an arrow pointing up).</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-cyan-400 font-bold">2.</span>
                    <span>Scroll down the action sheets menu and select <strong>"Add to Home Screen"</strong> (<Plus className="inline w-3 h-3 text-cyan-400" />).</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-cyan-400 font-bold">3.</span>
                    <span>Tap <strong>"Add"</strong> in the top-right corner to finalize the terminal shortcut.</span>
                  </div>
                </div>
              </div>
            ) : deferredPrompt ? (
              /* Android Installs (Chrome / standard browsers with custom beforeinstallprompt) */
              <div className="space-y-3">
                <div className="bg-black/30 p-3 rounded-xl border border-white/5 font-mono text-[9px] text-cyan-400/90 tracking-wide">
                  ⭐ ONE-TAP SYSTEM COMPLIANT APPLICATION LAUNCH
                </div>
                <button
                  onClick={handleInstallClick}
                  className="w-full py-3 bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 font-black rounded-xl text-xs uppercase tracking-widest hover:scale-[1.01] transform transition-all flex items-center justify-center gap-2 cursor-pointer border-none shadow-lg"
                >
                  <Download className="w-4 h-4 fill-current" />
                  Install App Natively
                </button>
              </div>
            ) : (
              /* Android manual fallback (or alternative non-safari browsers) */
              <div className="bg-black/30 p-3 rounded-xl border border-white/5 space-y-2.5 font-mono text-[10px] text-slate-300">
                <div className="flex items-center gap-2 text-cyan-400 font-bold tracking-wider">
                  <Plus className="w-3.5 h-3.5" />
                  <span>MANUAL SHORTCUT METHOD:</span>
                </div>
                <p className="text-[9px] leading-relaxed">
                  Open your browser menu (usually three vertical dots <strong>⋮</strong> near top/bottom) and tap <strong>"Add to Home screen"</strong> or <strong>"Install app"</strong>.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
