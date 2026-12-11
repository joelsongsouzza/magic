import { useEffect, useRef } from 'react';
import type { ParticleKind } from './homeLook';

interface Style {
  count: number;
  /** Pixels per second: vertical drift (negative rises) and the horizontal sway's reach. */
  rise: number;
  sway: number;
  size: [number, number];
  colors: string[];
  /** Glow radius, in multiples of the size. */
  glow: number;
  /** How much the alpha pulses (0 to 1). */
  twinkle: number;
  shape: 'dot' | 'petal' | 'streak';
}

function styleOf(kind: ParticleKind, accent: string): Style {
  switch (kind) {
    case 'fireflies':
      return { count: 46, rise: -4, sway: 22, size: [1.2, 2.6], colors: ['#fff2a8', '#d8ff8a', accent], glow: 6, twinkle: 0.9, shape: 'dot' };
    case 'embers':
      return { count: 60, rise: -38, sway: 18, size: [0.9, 2.2], colors: ['#ffb347', '#ff7a2a', '#ffd27a'], glow: 4, twinkle: 0.6, shape: 'dot' };
    case 'sparks':
      return { count: 44, rise: 26, sway: 8, size: [0.6, 1.4], colors: ['#fff6d8', '#ffc66b', '#b9f5c9'], glow: 3, twinkle: 0.7, shape: 'streak' };
    case 'ash':
      return { count: 54, rise: -9, sway: 26, size: [0.8, 2.2], colors: ['#d8d0ff', '#a99ccc', '#f2eeff'], glow: 2, twinkle: 0.4, shape: 'dot' };
    case 'snow':
      return { count: 90, rise: 22, sway: 20, size: [0.8, 2.4], colors: ['#ffffff', '#e6f2ff'], glow: 1.5, twinkle: 0.2, shape: 'dot' };
    case 'petals':
      return { count: 34, rise: 18, sway: 34, size: [2.2, 4], colors: ['#ffc4e4', '#ffe3f1', '#f7a8d4'], glow: 0.6, twinkle: 0.2, shape: 'petal' };
    case 'stars':
      return { count: 110, rise: 0, sway: 0, size: [0.5, 1.6], colors: ['#ffffff', '#cfe0ff', '#fff2c2'], glow: 4, twinkle: 1, shape: 'dot' };
    case 'aether':
      return { count: 56, rise: -20, sway: 30, size: [0.8, 2], colors: ['#7ff2ff', '#c2fbff', '#ffd08a'], glow: 5, twinkle: 0.6, shape: 'dot' };
    case 'spores':
      return { count: 50, rise: -7, sway: 16, size: [1, 2.4], colors: ['#d9ffb8', '#b8ffb0', '#fff6c4'], glow: 4, twinkle: 0.5, shape: 'dot' };
    case 'neon':
      return { count: 50, rise: -12, sway: 18, size: [0.8, 2], colors: ['#ff8ad9', '#7ff0ff', '#fff'], glow: 5, twinkle: 0.8, shape: 'dot' };
    case 'motes':
    default:
      return { count: 50, rise: -6, sway: 20, size: [0.8, 2], colors: ['#fff6d8', accent], glow: 4, twinkle: 0.5, shape: 'dot' };
  }
}

interface Particle {
  x: number;
  y: number;
  size: number;
  color: string;
  phase: number;
  speed: number;
  spin: number;
}

/**
 * The region's drifting particles (fireflies over Lorwyn, embers over Tarkir, snow over Kaldheim...), drawn on a canvas behind the map. With
 * reduced motion a still sprinkle is drawn once. Nothing is drawn where there is no 2D canvas (tests).
 */
export function Particles({ kind, accent, animated, className }: { kind: ParticleKind; accent: string; animated: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext?.('2d');
    if (!canvas || !context) return;
    const style = styleOf(kind, accent);
    let width = 0;
    let height = 0;
    let frame = 0;
    let last = 0;
    const particles: Particle[] = [];

    const spawn = (anywhere: boolean): Particle => ({
      x: Math.random() * width,
      y: anywhere ? Math.random() * height : style.rise < 0 ? height + 10 : style.rise > 0 ? -10 : Math.random() * height,
      size: style.size[0] + Math.random() * (style.size[1] - style.size[0]),
      color: style.colors[Math.floor(Math.random() * style.colors.length)],
      phase: Math.random() * Math.PI * 2,
      speed: 0.6 + Math.random() * 0.8,
      spin: (Math.random() - 0.5) * 2,
    });

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.max(1, Math.floor(width * ratio));
      canvas.height = Math.max(1, Math.floor(height * ratio));
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const wanted = Math.round(style.count * Math.min(1.6, Math.max(0.5, (width * height) / (1280 * 800))));
      particles.length = 0;
      for (let i = 0; i < wanted; i += 1) particles.push(spawn(true));
    };

    const draw = (time: number) => {
      context.clearRect(0, 0, width, height);
      for (const p of particles) {
        const pulse = 1 - style.twinkle * 0.5 * (1 + Math.sin(time / 600 * p.speed + p.phase));
        context.globalAlpha = Math.max(0.05, pulse);
        context.fillStyle = p.color;
        context.shadowColor = p.color;
        context.shadowBlur = p.size * style.glow;
        const x = p.x + Math.sin(time / 1800 * p.speed + p.phase) * style.sway;
        if (style.shape === 'petal') {
          context.save();
          context.translate(x, p.y);
          context.rotate(time / 1200 * p.spin + p.phase);
          context.beginPath();
          context.ellipse(0, 0, p.size * 1.6, p.size * 0.7, 0, 0, Math.PI * 2);
          context.fill();
          context.restore();
        } else if (style.shape === 'streak') {
          context.fillRect(x, p.y, p.size * 0.8, p.size * 5);
        } else {
          context.beginPath();
          context.arc(x, p.y, p.size, 0, Math.PI * 2);
          context.fill();
        }
      }
      context.globalAlpha = 1;
      context.shadowBlur = 0;
    };

    const step = (time: number) => {
      const dt = last ? Math.min(0.05, (time - last) / 1000) : 0;
      last = time;
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        p.y += style.rise * p.speed * dt;
        if (style.rise === 0) p.x += Math.sin(time / 4000 + p.phase) * 0.02;
        if (p.y < -20 || p.y > height + 20) particles[i] = spawn(false);
      }
      draw(time);
      frame = requestAnimationFrame(step);
    };

    resize();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    observer?.observe(canvas);
    if (animated) frame = requestAnimationFrame(step);
    else draw(0);
    const onVisibility = () => {
      if (!animated) return;
      cancelAnimationFrame(frame);
      last = 0;
      if (!document.hidden) frame = requestAnimationFrame(step);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [kind, accent, animated]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
