// Nexus logo — a simple monoline mark in the spirit of the ChatGPT logo:
// a continuous geometric loop forming an "N" inside a hexagon.
export default function NexusLogo({
  size = 32,
  className = '',
  color = 'var(--accent)',
}: {
  size?: number;
  className?: string;
  color?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      aria-label="Nexus logo"
    >
      {/* Hexagon outline */}
      <path
        d="M24 3.5 41.5 13.75v20.5L24 44.5 6.5 34.25v-20.5L24 3.5Z"
        stroke={color}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      {/* Continuous N loop */}
      <path
        d="M16 33V15l16 18V15"
        stroke={color}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Center node dot */}
      <circle cx="24" cy="24" r="2.6" fill={color} />
    </svg>
  );
}
