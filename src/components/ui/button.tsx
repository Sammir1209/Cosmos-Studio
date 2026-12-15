import * as React from 'react';
import { cn } from '@/lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', ...props }, ref) => {
    const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
      primary:
        'bg-gradient-to-r from-violet-600 to-sky-500 text-white shadow-lg shadow-violet-950/50 hover:from-violet-500 hover:to-sky-400',
      secondary: 'bg-[#131b2e] text-slate-100 border border-slate-700/60 hover:bg-[#1a243d]',
      outline:
        'border border-slate-700/80 bg-transparent text-slate-200 hover:bg-slate-800/60 hover:border-violet-500/50',
      ghost: 'bg-transparent text-slate-300 hover:bg-slate-800/50 hover:text-white',
      danger: 'bg-rose-600/20 text-rose-300 border border-rose-500/40 hover:bg-rose-600/30',
    };

    const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
      sm: 'h-8 px-3 text-xs rounded-lg',
      md: 'h-10 px-4 text-sm rounded-xl',
      lg: 'h-12 px-6 text-base rounded-xl',
    };

    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center gap-2 font-medium transition-all duration-150 disabled:opacity-50 disabled:pointer-events-none cursor-pointer',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';
