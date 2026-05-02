import React, { useEffect, useState } from 'react';
import { cn } from './utils';

export type DualLabStatus = 'in' | 'out' | null;
export type TripleLabStatus = 'required' | 'in' | 'out' | null;

interface BaseInOutSelectorProps {
  disableIn?: boolean;
  disableOut?: boolean;
  /** Triple variant only: disables the Required toggle. */
  disableRequired?: boolean;
  /** Highlights the group when empty (e.g. before submit); click the active option again to clear. */
  required?: boolean;
  ariaLabelledBy?: string;
}

type DualVariantProps = BaseInOutSelectorProps & {
  variant?: 'dual';
  initialState?: DualLabStatus;
  onChange?: (state: DualLabStatus) => void;
};

type TripleVariantProps = BaseInOutSelectorProps & {
  variant: 'triple';
  initialState?: TripleLabStatus;
  onChange?: (state: TripleLabStatus) => void;
};

export type InOutSelectorProps = DualVariantProps | TripleVariantProps;

export const InOutSelector: React.FC<InOutSelectorProps> = (props) => {
  const variant = props.variant ?? 'dual';
  const {
    onChange,
    disableIn = false,
    disableOut = false,
    disableRequired = false,
    required = false,
    ariaLabelledBy,
  } = props;

  const initial =
    variant === 'triple'
      ? ((props as TripleVariantProps).initialState ?? null)
      : ((props as DualVariantProps).initialState ?? null);

  const [selectedState, setSelectedState] = useState<
    DualLabStatus | TripleLabStatus
  >(initial);

  useEffect(() => {
    setSelectedState(initial);
  }, [initial]);

  const handleRequiredClick = () => {
    if (variant !== 'triple' || disableRequired) return;
    const next = selectedState === 'required' ? null : 'required';
    setSelectedState(next);
    (onChange as TripleVariantProps['onChange'])?.(next);
  };

  const handleInClick = () => {
    if (disableIn) return;
    const next = selectedState === 'in' ? null : 'in';
    setSelectedState(next);
    if (variant === 'triple') {
      (onChange as TripleVariantProps['onChange'])?.(next as TripleLabStatus);
    } else {
      (onChange as DualVariantProps['onChange'])?.(next as DualLabStatus);
    }
  };

  const handleOutClick = () => {
    if (disableOut) return;
    const next = selectedState === 'out' ? null : 'out';
    setSelectedState(next);
    if (variant === 'triple') {
      (onChange as TripleVariantProps['onChange'])?.(next as TripleLabStatus);
    } else {
      (onChange as DualVariantProps['onChange'])?.(next as DualLabStatus);
    }
  };

  const showNeedsChoice = required && selectedState === null;

  return (
    <div
      role="group"
      aria-labelledby={ariaLabelledBy}
      aria-required={required ? true : undefined}
      aria-invalid={showNeedsChoice ? true : undefined}
      className={cn(
        'flex flex-wrap gap-2 rounded-md',
        showNeedsChoice &&
          'ring-2 ring-destructive/35 ring-offset-2 ring-offset-background p-0.5',
      )}
    >
      {variant === 'triple' ? (
        <button
          type="button"
          onClick={handleRequiredClick}
          disabled={disableRequired}
          aria-pressed={selectedState === 'required'}
          className={cn(
            'min-w-[4.75rem] inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none ring-offset-background px-2 py-2 cursor-pointer border-2',
            selectedState === 'required'
              ? 'bg-orange-500 text-white border-orange-500 dark:bg-orange-500 dark:text-white dark:border-orange-500'
              : 'border-gray-400 bg-background hover:bg-accent hover:text-accent-foreground text-gray-700',
          )}
        >
          Required
        </button>
      ) : null}
      <button
        type="button"
        onClick={handleInClick}
        disabled={disableIn}
        aria-pressed={selectedState === 'in'}
        className={cn(
          'min-w-[4.75rem] inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none ring-offset-background px-2 py-2 cursor-pointer border-2',
          selectedState === 'in'
            ? 'bg-green-500 text-white border-green-500'
            : 'border-gray-400 bg-background hover:bg-accent hover:text-accent-foreground text-gray-700',
        )}
      >
        In
      </button>
      <button
        type="button"
        onClick={handleOutClick}
        disabled={disableOut}
        aria-pressed={selectedState === 'out'}
        className={cn(
          'min-w-[4.75rem] inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none ring-offset-background px-2 py-2 cursor-pointer border-2',
          selectedState === 'out'
            ? 'bg-red-500 text-white border-red-500'
            : 'border-gray-400 bg-background hover:bg-accent hover:text-accent-foreground text-gray-700',
        )}
      >
        Out
      </button>
    </div>
  );
};
