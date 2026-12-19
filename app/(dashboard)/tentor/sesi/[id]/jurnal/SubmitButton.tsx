'use client'

import { useFormStatus } from 'react-dom'
import { Loader2 } from 'lucide-react'

interface SubmitButtonProps {
  label: string
  loadingLabel?: string
  variant?: 'secondary' | 'primary'
  name?: string
  value?: string
  className?: string
}

export default function SubmitButton({
  label,
  loadingLabel = 'Menyimpan...',
  variant = 'secondary',
  name,
  value,
  className,
}: SubmitButtonProps) {
  const { pending } = useFormStatus()

  const baseClass =
    variant === 'primary'
      ? 'rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 active:scale-[0.98]'
      : 'rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 active:scale-[0.98]'

  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      className={`${baseClass} inline-flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-60 ${className ?? ''}`}
    >
      {pending ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          {loadingLabel}
        </>
      ) : (
        label
      )}
    </button>
  )
}

