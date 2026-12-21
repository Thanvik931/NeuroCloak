import React from 'react';
import { cn } from '../../lib/cn';

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  status: 'APPROVED' | 'FLAGGED' | 'BLOCKED' | 'PENDING' | string;
}

export function Badge({ status, className, ...props }: BadgeProps) {
  const styles: Record<string, string> = {
    APPROVED: 'text-[#1F7A4D] bg-[#1F7A4D]/10 border-[#1F7A4D]/30',
    FLAGGED: 'text-[#A66300] bg-[#A66300]/10 border-[#A66300]/30',
    BLOCKED: 'text-[#B3261E] bg-[#B3261E]/10 border-[#B3261E]/30',
    PENDING: 'text-[#52606D] bg-[#F3F5F7] border-[#D5DAE1]',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center px-2 py-0.5 rounded border text-xs font-medium',
        styles[status] || styles.PENDING,
        className
      )}
      {...props}
    >
      {status}
    </span>
  );
}
