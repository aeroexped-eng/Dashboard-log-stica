import type { ReactNode } from 'react';

interface ChartCardProps {
  title: string;
  subtitle?: string;
  badge?: string;
  rightSlot?: ReactNode;
  className?: string;
  bodyHeightClass?: string;
  children: ReactNode;
}

export function ChartCard({
  title,
  subtitle,
  badge,
  rightSlot,
  className = '',
  bodyHeightClass = 'h-[210px]',
  children,
}: ChartCardProps) {
  return (
    <article
      className={`bg-white border border-[#E2E8F0] rounded-lg flex flex-col min-w-0 overflow-hidden ${className}`}
    >
      <header className="px-3.5 pt-2.5 pb-1.5 flex items-start justify-between gap-2 border-b border-[#F1F5F9]">
        <div className="min-w-0">
          <h3 className="text-[12.5px] font-bold text-[#0B1F33] tracking-tight truncate">
            {title}
          </h3>
          {subtitle && (
            <p className="text-[10.5px] text-[#64748B] truncate mt-0.5">{subtitle}</p>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {badge && (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#F1F5F9] text-[#475569] border border-[#E2E8F0]">
              {badge}
            </span>
          )}
          {rightSlot}
        </div>
      </header>
      <div className={`px-2 py-2 w-full min-w-0 shrink-0 ${bodyHeightClass}`}>{children}</div>
    </article>
  );
}
