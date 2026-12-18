import React, { useRef, useState } from 'react';

interface KnobProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  defaultValue?: number;
  onChange: (value: number) => void;
  format?: (value: number) => string;
  size?: number;
  bipolar?: boolean;
  accent?: boolean;
}

export const Knob: React.FC<KnobProps> = ({
  label,
  value,
  min = 0,
  max = 1,
  defaultValue = 0.5,
  onChange,
  format,
  size = 46,
  bipolar = false,
  accent = false,
}) => {
  const dragRef = useRef<{ startY: number; startVal: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const clamped = Math.max(min, Math.min(max, value));
  const norm = (clamped - min) / (max - min || 1);

  // Arc sweep: -135deg to +135deg (270deg total)
  const startAngle = -135;
  const endAngle = 135;
  const angle = startAngle + norm * (endAngle - startAngle);

  const r = size / 2;
  const trackRadius = r - 4;
  const cx = r;
  const cy = r;

  const toXY = (deg: number, radius: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return {
      x: cx + Math.cos(rad) * radius,
      y: cy + Math.sin(rad) * radius,
    };
  };

  const describeArc = (a0: number, a1: number, radius: number) => {
    if (Math.abs(a1 - a0) < 0.5) return '';
    const start = toXY(a0, radius);
    const end = toXY(a1, radius);
    const largeArc = Math.abs(a1 - a0) > 180 ? 1 : 0;
    const sweep = a1 > a0 ? 1 : 0;
    return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} ${sweep} ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
  };

  const bgPath = describeArc(startAngle, endAngle, trackRadius);
  const valuePath = bipolar
    ? describeArc(0, angle, trackRadius)
    : describeArc(startAngle, angle, trackRadius);

  const indicatorStart = toXY(angle, r * 0.28);
  const indicatorEnd = toXY(angle, trackRadius - 5);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startY: e.clientY, startVal: clamped };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dy = dragRef.current.startY - e.clientY;
    const sensitivity = e.shiftKey ? 420 : 160;
    const next = dragRef.current.startVal + (dy / sensitivity) * (max - min);
    onChange(Math.max(min, Math.min(max, next)));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
    setDragging(false);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const step = (e.shiftKey ? 0.01 : 0.04) * (max - min);
    const delta = e.deltaY < 0 ? step : -step;
    onChange(Math.max(min, Math.min(max, clamped + delta)));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = (e.shiftKey ? 0.01 : 0.05) * (max - min);
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(Math.min(max, clamped + step));
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      onChange(Math.max(min, clamped - step));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(min);
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(max);
    }
  };

  const displayValue = format ? format(clamped) : `${Math.round(norm * 100)}%`;

  return (
    <div className="flex flex-col items-center select-none gap-1">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Number(clamped.toFixed(3))}
        aria-valuetext={displayValue}
        title={`${label}: ${displayValue} (drag vertically, double-click to reset)`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={() => onChange(defaultValue)}
        onWheel={handleWheel}
        onKeyDown={handleKeyDown}
        className={`relative rounded-full cursor-ns-resize touch-none transition-transform duration-100 ${
          dragging ? 'scale-105' : 'hover:scale-[1.03]'
        }`}
        style={{ width: size, height: size }}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
          {/* Outer arc track */}
          <path
            d={bgPath}
            fill="none"
            stroke="#CFD4DA"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          {/* Value arc */}
          {valuePath && (
            <path
              d={valuePath}
              fill="none"
              stroke={accent ? '#E04F26' : '#1A1E24'}
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          )}
          {/* Hardware knob cap */}
          <circle
            cx={cx}
            cy={cy}
            r={trackRadius - 4}
            fill="#F4F5F7"
            stroke={dragging ? '#E04F26' : '#BFC6CE'}
            strokeWidth="1"
          />
          {/* Inner subtle dial shadow ring */}
          <circle
            cx={cx}
            cy={cy}
            r={trackRadius - 6.5}
            fill="#FFFFFF"
            stroke="#E5E8EC"
            strokeWidth="1"
          />
          {/* Pointer line */}
          <line
            x1={indicatorStart.x}
            y1={indicatorStart.y}
            x2={indicatorEnd.x}
            y2={indicatorEnd.y}
            stroke={accent ? '#E04F26' : '#15181C'}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <div className="flex flex-col items-center leading-tight">
        <span className="text-[11px] font-medium text-[#4D555F] whitespace-nowrap">{label}</span>
        <span className="font-mono text-[10px] tabular-nums text-[#727B86] whitespace-nowrap">
          {displayValue}
        </span>
      </div>
    </div>
  );
};
