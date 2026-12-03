import confetti from 'canvas-confetti';
import { usePreferredReducedMotion } from '@vueuse/core';

const BRAND = ['#F04E45', '#1B2240', '#FDE8E6', '#2A3360', '#FF7A70'];

export function useConfetti() {
  const motion = usePreferredReducedMotion();

  /** Returns true if confetti actually fired (false when reduced motion is on). */
  function burst() {
    if (motion.value === 'reduce') return false;
    const base = { colors: BRAND, disableForReducedMotion: true, zIndex: 120 };
    confetti({ ...base, particleCount: 90, spread: 70, origin: { y: 0.3 } });
    setTimeout(() => confetti({ ...base, particleCount: 60, angle: 60, spread: 60, origin: { x: 0, y: 0.6 } }), 180);
    setTimeout(() => confetti({ ...base, particleCount: 60, angle: 120, spread: 60, origin: { x: 1, y: 0.6 } }), 320);
    return true;
  }

  /** Fire at most once per browser session for a given key. */
  function burstOnce(key) {
    const k = `capaciti.confetti.${key}`;
    try {
      if (sessionStorage.getItem(k)) return false;
      sessionStorage.setItem(k, '1');
    } catch { /* storage unavailable: still celebrate */ }
    return burst();
  }

  return { burst, burstOnce, reducedMotion: motion };
}
