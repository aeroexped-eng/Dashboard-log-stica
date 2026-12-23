interface KpiCardProps {
  label: string;
  value: string;
  sublabel?: string;
  title?: string;
  tone?: 'default' | 'good' | 'warn' | 'alert';
  variant?: 'navy' | 'light';
}

export function KpiCard({
  label,
  value,
  sublabel,
  title,
  tone = 'default',
  variant = 'navy',
}: KpiCardProps) {
  if (variant === 'light') {
    const toneBorder =
      tone === 'good'
        ? 'border-l-[#0F766E]'
        : tone === 'warn'
        ? 'border-l-[#D97706]'
        : tone === 'alert'
        ? 'border-l-[#B91C1C]'
        : 'border-l-[#0F4C81]';

    return (
      <div
        title={title}
        className={`kpi-card-hover bg-white border border-[#E2E8F0] border-l-[3px] ${toneBorder} rounded-lg px-3.5 py-2.5 flex flex-col justify-between min-w-0`}
      >
        <div className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B] truncate">
          {label}
        </div>
        <div className="text-[20px] font-semibold font-tabular text-[#0B1F33] leading-tight mt-1 truncate">
          {value}
        </div>
        {sublabel && (
          <div className="text-[11px] text-[#64748B] mt-0.5 truncate">{sublabel}</div>
        )}
      </div>
    );
  }

  const accentDot =
    tone === 'good'
      ? 'bg-[#2DD4BF]'
      : tone === 'warn'
      ? 'bg-[#FBBF24]'
      : tone === 'alert'
      ? 'bg-[#F87171]'
      : '';

  return (
    <div
      title={title}
      className="kpi-card-hover bg-[#0B1F33] hover:bg-[#132E47] border border-[#1E3A54] rounded-md px-2 py-2 flex flex-col items-center justify-center text-center min-w-0"
    >
      <div className="text-[15px] xl:text-[16px] font-semibold font-tabular text-white leading-tight tracking-tight whitespace-nowrap">
        {value}
      </div>
      <div className="mt-1 flex items-center justify-center gap-1 max-w-full">
        {accentDot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${accentDot}`} />}
        <span className="text-[10px] font-medium text-[#CBD5E1] leading-none truncate">
          {label}
        </span>
      </div>
    </div>
  );
}
