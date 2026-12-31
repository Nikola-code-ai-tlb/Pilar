import { Dialog, Switch } from 'radix-ui'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'

export function Toggle({
  name,
  checked,
  change,
}: {
  name: string
  checked: boolean
  change: (v: boolean) => void
}) {
  return (
    <Switch.Root aria-label={name} className="toggle" checked={checked} onCheckedChange={change}>
      <Switch.Thumb />
    </Switch.Root>
  )
}
export function Modal({
  title,
  caption,
  children,
  close,
}: {
  title: string
  caption?: string
  children: ReactNode
  close: () => void
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="shade" />
        <Dialog.Content className="dialog-panel" aria-describedby={undefined}>
          <Dialog.Close className="icon-button close" aria-label="Close">
            <X />
          </Dialog.Close>
          {caption && <div className="overline accent">{caption}</div>}
          <Dialog.Title className="page-heading" tabIndex={-1}>
            {title}
          </Dialog.Title>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
export function ErrorLine({ error }: { error: string }) {
  return error ? (
    <p className="error" role="alert">
      {error}
    </p>
  ) : null
}
export function Ornament() {
  return (
    <span className="ornament" aria-hidden="true">
      <i />◆<i />
    </span>
  )
}
