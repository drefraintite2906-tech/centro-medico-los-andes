// Ícono de diente original (trazo estilo lineal, 24×24), porque lucide no incluye uno.
export const ToothIcon: React.FC<{ size: number; color: string; strokeWidth: number }> = ({ size, color, strokeWidth }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <path d="M7 3c-2.2 0-4 1.8-4 4.2 0 2.1.8 3.6 1.5 5.3.7 1.8.9 3.8 1.3 5.8.3 1.6.8 2.7 1.8 2.7 1.3 0 1.6-1.6 1.9-3.3.3-1.5.6-2.7 2.5-2.7s2.2 1.2 2.5 2.7c.3 1.7.6 3.3 1.9 3.3 1 0 1.5-1.1 1.8-2.7.4-2 .6-4 1.3-5.8.7-1.7 1.5-3.2 1.5-5.3C21 4.8 19.2 3 17 3c-1.9 0-3 1-5 1S8.9 3 7 3z" />
  </svg>
);
