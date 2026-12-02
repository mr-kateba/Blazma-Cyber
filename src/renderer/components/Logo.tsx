/** Nakhla Cyber mark (Nakhla family tile: ink square, yellow top edge, shield). */
export function Logo({ size = 38, className = 'brand-logo' }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 34 34" aria-hidden="true">
      <rect width="34" height="34" fill="#1C1C1F" />
      <rect width="34" height="3" fill="#F5C518" />
      <path d="M17 8l8 3v6c0 5-3.5 8-8 10-4.5-2-8-5-8-10v-6z" fill="none" stroke="#F3F3F0" strokeWidth="2" />
    </svg>
  );
}
