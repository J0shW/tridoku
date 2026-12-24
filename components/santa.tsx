// Christmas (TRI-100): Santa flies past at the finish, then stays on the ticket and beside
// the finished board.

import { cn } from "@/lib/utils"

/**
 * Santa's sleigh and two reindeer, flying left: a silhouette with a red coat and
 * a pale outline, so he stands out on the sky, the snow and the ticket, day and night.
 */
export function SantaSleigh({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 132 44" aria-hidden="true" className={cn("santa-sleigh", className)}>
      <g fill="currentColor">
        {/* reindeer: body, legs mid-leap, head and antlers */}
        {[0, 34].map((x) => (
          <g key={x} transform={`translate(${x} ${x ? 3 : 0})`}>
            <path d="M8 18c2-3 8-4 14-3l5 1c2 0 3 2 2 4l-3 1c-4 1-10 1-14 0l-3 5-2-1 2-5c-1 0-2-1-1-2Z" />
            <path d="M24 20l5 6-1 1-6-5ZM11 21l-5 5 1 1 6-4Z" />
            <path d="M7 18c-2-1-4-3-4-6l2-1c0 2 1 4 3 5Z" />
            <path d="M4 11 2 6M4 11 6 6.5M4 11 0.5 9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
          </g>
        ))}
        {/* reins */}
        <path d="M27 20 C45 22 55 24 74 25" stroke="currentColor" strokeWidth="0.8" fill="none" />
        {/* sleigh with a curled runner */}
        <path d="M72 24h40c4 0 6-3 6-7l1-3h3l-1 4c0 7-4 11-10 11H76c-3 0-4-2-4-5Z" />
        <path d="M70 33h42c4 0 6-1 8-3l1 1c-2 3-5 4-9 4H72c-2 0-3-1-2-2Z" />
        <path d="M80 29v4M106 29v4" stroke="currentColor" strokeWidth="1.4" />
      </g>
      {/* Santa: red coat and hat, white trim, and his sack */}
      <circle cx="108" cy="14" r="7" fill="#7a5a40" />
      <path d="M88 24c0-7 3-12 8-12s8 5 8 12Z" fill="#d6453a" />
      <path d="M88 23h16" stroke="#f2f4f7" strokeWidth="2" />
      <circle cx="96" cy="9" r="3.4" fill="#f1c9a5" />
      <path d="M92.5 7.5c1-4 5-5.5 8-3.5l1.5 3Z" fill="#d6453a" />
      <circle cx="102.4" cy="7.2" r="1.3" fill="#f2f4f7" />
      <path d="M93 10.5c1 3 5 3 6 0Z" fill="#f2f4f7" />
    </svg>
  )
}
