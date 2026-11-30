
import React, { useMemo } from 'react';
import { BoundingBox, ManualAnnotation, AnnotationType } from '../types';
import { Check, ShieldCheck, AlertTriangle } from 'lucide-react';

interface BoundingBoxOverlayProps {
  boxes: BoundingBox[];
  manualBoxes?: ManualAnnotation[];
  containerRef: React.RefObject<HTMLDivElement>;
  onVerifyAI?: (box: BoundingBox) => void;
}

const BoundingBoxOverlay: React.FC<BoundingBoxOverlayProps> = ({ boxes, manualBoxes = [], containerRef, onVerifyAI }) => {
  const allBoxes = useMemo(() => {
    const ai = boxes.map(b => ({ ...b, isAI: true, id: `ai-${Math.random()}`, type: 'INFO' as AnnotationType }));
    const manual = manualBoxes.map(b => ({ ...b, isAI: false }));
    return [...ai, ...manual];
  }, [boxes, manualBoxes]);

  // Compute non-overlapping label coordinates dynamically to solve stacking/overlap bugs
  const resolvedBoxes = useMemo(() => {
    if (allBoxes.length === 0) return [];
    
    // Sort boxes top-to-bottom and left-to-right to process deterministically
    const sorted = [...allBoxes].map((box: any, idx) => {
      const [ymin, xmin, ymax, xmax] = box.box_2d;
      const top = ymin / 10;
      const left = xmin / 10;
      const width = (xmax - xmin) / 10;
      const height = (ymax - ymin) / 10;
      
      const labelText = box.isAI 
        ? (box.label.includes(':') ? box.label.split(':')[1].trim() : box.label).toLowerCase()
        : box.label.toLowerCase();
      
      return { 
        ...box, 
        originalIndex: idx,
        top, 
        left, 
        width, 
        height, 
        labelText 
      };
    }).sort((a, b) => a.top - b.top || a.left - b.left);

    const occupied: Array<{ top: number; left: number; width: number; height: number }> = [];

    const result = sorted.map((box: any) => {
      let labelTop = box.top;
      let labelLeft = box.left;
      
      // Determine approximate label size percentages (approx 0.75% width per character)
      const charsCount = box.labelText.length;
      const approxBadgeWidth = Math.max(charsCount * 0.75 + 4, 12); 
      const approxBadgeHeight = 4.2; // roughly 4.2% high for 18px on a typical container

      let shiftCount = 0;
      let resolvedCollisions = false;

      // Iterate up to 5 times to push labels vertically if they collide with an already placed badge
      while (shiftCount < 5) {
        let collided = false;
        for (const other of occupied) {
          const verticalOverlap = Math.abs(labelTop - other.top) < approxBadgeHeight;
          const horizontalOverlap = Math.abs(labelLeft - other.left) < approxBadgeWidth;
          
          if (verticalOverlap && horizontalOverlap) {
            collided = true;
            // Shift down by badge height + small margin padding to stack them beautifully
            labelTop += approxBadgeHeight + 1.0; 
            break;
          }
        }
        if (!collided) {
          break;
        }
        resolvedCollisions = true;
        shiftCount++;
      }

      // Safeguard against shifting completely out of bottom boundary (capped at 95%)
      if (labelTop > 95) {
        labelTop = box.top; // reset to original as fallback
      }

      occupied.push({
        top: labelTop,
        left: labelLeft,
        width: approxBadgeWidth,
        height: approxBadgeHeight
      });

      return {
        ...box,
        resolvedLabelTop: labelTop,
        resolvedLabelLeft: labelLeft,
        isShifted: resolvedCollisions
      };
    });

    // Re-sort back to original index to preserve React key order & mapping
    return result.sort((a, b) => a.originalIndex - b.originalIndex);
  }, [allBoxes]);

  if (allBoxes.length === 0) return null;

  return (
    <div className="absolute inset-0 pointer-events-none select-none z-20 overflow-hidden">
      {resolvedBoxes.map((data: any, index) => {
        const top = data.top;
        const left = data.left;
        const width = data.width;
        const height = data.height;

        const isRisk = data.type === 'RISK';
        const isClear = data.type === 'CLEAR';
        const isAI = data.isAI;

        const getBorderColor = () => {
          if (isAI) return '#22d3ee'; // Cyan-400
          if (isRisk) return '#e879f9'; // Fuchsia-400
          if (isClear) return '#34d399'; // Emerald-400
          return '#94a3b8'; // Slate-400
        };

        const getLabelBg = () => {
          if (isAI) return 'bg-cyan-400';
          if (isRisk) return 'bg-fuchsia-500';
          if (isClear) return 'bg-emerald-500';
          return 'bg-slate-400';
        };

        const labelText = data.labelText;
        const resolvedTop = data.resolvedLabelTop;
        const isShifted = data.isShifted;

        // Clip-protection: if label position is very high, flip it inside the box dynamically
        const needsFlipInside = resolvedTop < 7;

        return (
          <React.Fragment key={data.id || index}>
            {/* The Bounding Box Line */}
            <div
              className={`absolute border transition-all duration-300`}
              style={{
                top: `${top}%`,
                left: `${left}%`,
                width: `${Math.max(width, 0.1)}%`,
                height: `${Math.max(height, 0.1)}%`,
                borderColor: getBorderColor(),
                borderWidth: '0.5px', // Very thin line as per screenshot
                backgroundColor: isAI ? 'rgba(34, 211, 238, 0.02)' : 'transparent'
              }}
            >
              {isAI && onVerifyAI && (
                <button 
                  onClick={(e) => { e.stopPropagation(); onVerifyAI(data); }}
                  className="absolute -top-6 -right-2 p-1 bg-slate-900 border border-cyan-500/30 rounded-full text-cyan-400 pointer-events-auto hover:bg-cyan-500 hover:text-slate-950 transition-all shadow-lg"
                >
                  <Check className="w-2 h-2" />
                </button>
              )}
            </div>

            {/* The Label Badge (Screenshot Style with anti-clipping & hover enhancement) */}
            <div 
              className="absolute z-30 transition-all duration-200 hover:z-50 hover:scale-[1.06] active:scale-95 pointer-events-auto cursor-pointer select-none"
              style={{ 
                top: `${resolvedTop}%`,
                transform: needsFlipInside ? 'translateY(2px)' : 'translateY(-100%)',
                minWidth: 'max-content',
                ...(left > 80 
                  ? { right: `${100 - (left + width)}%` } 
                  : { left: `${left}%` }
                )
              }}
            >
              <div 
                className={`flex items-center gap-1.5 text-[10.5px] font-bold px-2 py-0.5 tracking-tight border border-black/15 shadow-lg rounded-sm ${getLabelBg()} text-slate-950 transition-all hover:shadow-[0_0_12px_rgba(34,211,238,0.4)]`}
                title={`${labelText} ${isShifted ? '(Shifted to prevent overlap)' : ''}`}
              >
                {isRisk && <AlertTriangle className="w-2.5 h-2.5 shrink-0" />}
                {isClear && <ShieldCheck className="w-2.5 h-2.5 shrink-0" />}
                <span>{labelText}</span>
              </div>
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
};

export default BoundingBoxOverlay;
