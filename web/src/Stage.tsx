import { useEffect, useRef } from 'react';
import { mountStage } from './scene.js';

/** The 3D object on the front page. Decoration only, so it is hidden from screen readers. */
export default function Stage({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => mountStage(ref.current!), []);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
