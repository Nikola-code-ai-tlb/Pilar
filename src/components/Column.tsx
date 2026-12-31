import { memo, useId, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { Order } from '../model'
import './column.css'

interface ColumnProps {
  day: number
  total: number
  selected: number
  order: Order
  titles: Record<number, string>
  onSelect: (day: number) => void
  goal?: string
  complete?: boolean
  completedDays: number[]
}

const top = 56
const base = 362
const height = base - top
const columnWidth = 185
const columnHeight = 414

// Leave enough room for the active stone's beveled edges on longer tracks.
function geometry(total: number, day: number) {
  const currentHeight = Math.max(14, height / total)
  const step = (height - currentHeight) / Math.max(1, total - 1)
  const currentY = base - (day - 1) * step - currentHeight
  const y = (n: number) => (n < day ? base - step * n : currentY - step * (n - day))
  const size = (n: number) => (n === day ? currentHeight : step)
  return { y, size, step, currentY, currentHeight }
}

// The profile bows out gently toward the foot of the shaft (entasis).
const shaft = 'M-30 56 Q-37 209 -37 362 H37 Q37 209 30 56 Z'
const curve = (u: number) => `M${30 * u} 56 Q${37 * u} 209 ${37 * u} 362`
const fluteEdges = Array.from({ length: 11 }, (_, i) => -Math.cos((Math.PI * i) / 10))

function Fluting({ id }: { id: string }) {
  return (
    <g id={id + 'fluting'} fill="none">
      <path d={shaft} fill={`url(#${id}cylinder)`} stroke="currentColor" strokeWidth=".95" />
      {fluteEdges.slice(0, -1).map((a, i) => {
        const b = fluteEdges[i + 1]!
        const w = b - a
        const start = a + 0.075 * w
        const end = b - 0.075 * w
        const groove = `M${30 * start} 61 Q${(30 * (a + b)) / 2} 53 ${30 * end} 61
          Q${37 * end} 210 ${37 * end} 357 Q${(37 * (a + b)) / 2} 364 ${37 * start} 357 Q${37 * start} 210 ${30 * start} 61Z`
        return (
          <g key={i}>
            <path d={groove} fill={`url(#${id}groove)`} stroke="currentColor" strokeWidth=".5" />
            <path d={curve(a)} stroke="var(--engraved-light)" opacity=".75" strokeWidth=".6" />
            <path d={curve(a + 0.18 * w)} stroke="currentColor" strokeWidth=".7" opacity=".5" />
            <path
              d={curve(a + 0.27 * w)}
              stroke="currentColor"
              strokeWidth=".4"
              opacity=".65"
              strokeDasharray="16 2 20 2 6 4 44 1"
            />
            <path d={curve(a + 0.76 * w)} stroke="var(--engraved-light)" strokeWidth=".7" opacity=".65" />
          </g>
        )
      })}
      <path d={shaft} fill={`url(#${id}grit)`} />
    </g>
  )
}

function Engraving({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={id + 'cylinder'}>
        <stop stopColor="var(--etching)" stopOpacity=".3" />
        <stop offset=".12" stopColor="var(--color-seashell, #f2e9e4)" stopOpacity=".24" />
        <stop offset=".33" stopColor="var(--engraved-light)" stopOpacity=".42" />
        <stop offset=".54" stopColor="var(--engraved-light)" stopOpacity=".06" />
        <stop offset=".94" stopColor="var(--engraved-shadow)" stopOpacity=".45" />
        <stop offset="1" stopColor="var(--engraved-shadow)" stopOpacity=".15" />
      </linearGradient>
      <linearGradient id={id + 'groove'}>
        <stop stopColor="var(--engraved-shadow)" stopOpacity=".45" />
        <stop offset=".25" stopColor="var(--engraved-shadow)" stopOpacity=".2" />
        <stop offset=".7" stopColor="var(--engraved-light)" stopOpacity=".24" />
        <stop offset=".98" stopColor="var(--engraved-light)" stopOpacity=".56" />
      </linearGradient>
      <pattern id={id + 'hatch'} patternUnits="userSpaceOnUse" width="2.4" height="2.4">
        <path
          d="M-1 1L1-1 M0 2.4L2.4 0 M1.4 3.4L3.4 1.4"
          stroke="var(--etching)"
          opacity=".75"
          strokeWidth=".44"
        />
      </pattern>
      <pattern id={id + 'grit'} patternUnits="userSpaceOnUse" width="17" height="23">
        <path
          d="M3 1l-.6 1 M5 8l-1 1 M8 2l-2 2 M15 19l-2 2 M13 20l-1 1 M14 7l-2 2 M9 12l-1 1 M4 19l-1 1 M2 21l-1 1 M6 16l-2 2 M2 15l-1 1"
          stroke="var(--engraved-shadow)"
          opacity=".5"
          strokeWidth=".44"
        />
      </pattern>
      <clipPath id={id + 'shaft'}>
        <path d={shaft} />
      </clipPath>
      <Fluting id={id} />
    </defs>
  )
}

// Moulding sections share the same glint on the upper lip and engraved shadow below.
function Ring({ r, y, h, square = false }: { r: number; y: number; h: number; square?: boolean }) {
  return (
    <g transform={`translate(0 ${y})`}>
      <rect x={-r} width={r * 2} height={h} rx={square ? 0 : h / 2} />
      <path
        d={`M${1 - r} ${h * 0.3} H${r - 1}`}
        stroke="var(--engraved-light)"
        opacity=".9"
        strokeWidth=".9"
      />
      <path d={`M${1 - r} ${h * 0.83} H${r - 1}`} opacity=".72" strokeWidth={h * 0.28} />
    </g>
  )
}

function Plinth({ id }: { id: string }) {
  return (
    <g className="pilar-plinth" stroke="currentColor" fill="var(--stone)" strokeWidth=".75">
      <path d="M-37 361 Q-37 365 -41 365 H41 Q37 365 37 361Z" />
      <path d="M-43 370 Q-35 375 -46 377 V383 H46 V377 Q35 375 43 370Z" />
      <Ring r={41} y={365} h={2} square />
      <Ring r={45} y={367} h={4} />
      <Ring r={43} y={375} h={2} />
      <Ring r={49} y={377} h={7} />
      <Ring r={50} y={384} h={2} square />
      <Ring r={54} y={386} h={7} square />
      <Ring r={63} y={393} h={9} square />
      <g stroke="none">
        <path
          d="M-37 362 Q-37 365 -42 366 V375 L-48 378 V386 H-54 V393 H-63 V402 H63 V393 H54 V386 H48 V378 L42 375 V366 Q37 365 37 362Z"
          fill={`url(#${id}cylinder)`}
        />
        <path
          d="M-44 369H44V371H-44Z M-42 372H42V374H-42Z M-48 381H48V384H-48Z M-54 386H54V393H-54Z M-63 398H63V402H-63Z M32 393H63V398H32Z"
          fill={`url(#${id}hatch)`}
        />
        <path d="M-54 386H54V393H63V402H-63V393H-54Z" fill={`url(#${id}grit)`} />
      </g>
      <path
        d="M-74 402h147 M-58 403.5h37 m6 0h73 M-36 393l1.5 2 -1 2 2 3 M22 386l-2 3 2 2 M46 397l3 -4"
        strokeWidth=".46"
        fill="none"
      />
    </g>
  )
}

function Capital({ id, order }: { id: string; order: Order }) {
  return (
    <g stroke="currentColor" fill="var(--stone)" strokeWidth=".8">
      <Ring r={31} y={44} h={12} square />
      <path d="M-31 53h62 M-31 50h62 M-31 48h62" strokeWidth=".48" />
      <Ring r={32.5} y={44} h={2.2} />
      <Ring r={34} y={41.5} h={2.5} />
      <Ring r={36} y={39} h={2.5} />
      <path d="M-47 22Q-45 35 -35 39H35Q45 35 47 22Z" />
      <path
        d="M-47 22Q-45 35 -35 39H35Q45 35 47 22L43 28Q41 33 32 35H-32Q-41 33 -43 28Z"
        fill={`url(#${id}hatch)`}
        strokeWidth=".4"
      />
      <path d="M-31 56V39L-44 26V20H44V26L31 39V56Z" fill={`url(#${id}cylinder)`} stroke="none" />
      <path d="M-44 22H44L36 39H-36Z" fill={`url(#${id}grit)`} stroke="none" />
      {order === 'doric' && <path d="M-45 26h90 M-44 29h88 M-39 35h78 M-37 37h74" strokeWidth=".48" />}
      {order === 'ionic' && (
        <>
          {Array.from({ length: 7 }, (_, i) => (
            <path
              key={i}
              transform={`translate(${(i - 3) * 7} 27)`}
              d="M-3 0H3Q3 8 0 9 Q-3 8 -3 0Z M-2 2Q0 9 2 2"
            />
          ))}
          {[-1, 1].map((side) => (
            <g key={side} transform={`scale(${side} 1)`}>
              <path d="M2 22H45C61 22 60 48 43 48C34 48 30 41 30 35Q30 27 22 27H2" />
              <path
                d="M1 24H44C57 24 57 46 43 46C31 46 32 28 43 28C53 28 53 42 43 42C36 42 37 32 43 32C48 32 48 39 43 39Q39 39 42 35"
                strokeWidth="1.2"
                fill="none"
              />
              <circle cx="43" cy="35" r="1.7" fill="currentColor" />
            </g>
          ))}
        </>
      )}
      {order === 'corinthian' &&
        [-3, -2, -1, 0, 1, 2, 3].map((i) => (
          <g key={i} transform={`translate(${i * 9} 41) rotate(${i * 13})`}>
            <path d="M0 0Q-6 -6 -5 -12L-3 -9Q-8 -19 0 -22Q8 -19 3 -9L5 -12Q6 -6 0 0Z" />
            <path d="M0 -2V-18M0 -6L-4 -10M0 -7L4 -11M0 -12L-3 -16M0 -13L3 -16" />
          </g>
        ))}
      <Ring r={48} y={21} h={3} />
      <Ring r={51} y={13} h={8} square />
      <path d="M-51 15H51V21H-51Z" fill={`url(#${id}grit)`} strokeWidth=".5" />
      <path d="M-51 18H51V21H-51Z M24 15H51V18H24Z" fill={`url(#${id}hatch)`} stroke="none" />
      <Ring r={54} y={10} h={3} square />
    </g>
  )
}

function Drafting({ total, day }: Pick<ColumnProps, 'day' | 'total'>) {
  const { y } = geometry(total, day)
  const stride = Math.ceil(total / 60)
  return (
    <g stroke="currentColor" strokeWidth=".5" fill="none" className="pilar-drafting">
      <path d="M0 1V10 M0 402V412 M-65 10H65 M-51 4V28 M51 4V28 M-54 379V409 M54 379V409" opacity=".55" />
      <path d="M-58 48V370 M58 48V370" strokeDasharray="2 3" opacity=".75" />
      <path d="M-65 56H-34 M34 56H65 M-65 362H-41 M41 362H65" />
      <path d="M-61 59l6 -6 M55 59l6 -6 M-61 365l6 -6 M55 365l6 -6" strokeWidth=".9" />
      {Array.from({ length: Math.ceil(total / stride) - 1 }, (_, i) => {
        const w = i % 5 === 4 ? 7 : 3
        return <path key={i} d={`M-58 ${y((i + 1) * stride)}h${w} M58 ${y((i + 1) * stride)}h-${w}`} />
      })}
    </g>
  )
}

type MonumentProps = Omit<ColumnProps, 'selected' | 'onSelect' | 'titles'> & { id: string }

const Monument = memo(function Monument({
  day,
  total,
  order,
  complete,
  goal,
  id,
  completedDays,
}: MonumentProps) {
  const { currentY, currentHeight, y, step } = geometry(total, day)
  const move = { transform: `translateY(${currentY}px)` }
  const stone = `#${id}fluting`
  const seamSpacing = Math.max(1, Math.ceil(2 / step))
  return (
    <g aria-hidden="true" pointerEvents="none" strokeLinejoin="round">
      <Engraving id={id} />
      <Drafting total={total} day={day} />
      <g className={complete ? 'pilar-finished' : 'pilar-sketch'}>
        <path d={shaft} fill="var(--stone)" />
        <use href={stone} />
        <g clipPath={`url(#${id}shaft)`}>
          {Array.from({ length: Math.floor((total - 1) / Math.ceil(total / 12)) }, (_, i) => (
            <path
              key={i}
              d={`M-37 ${y((i + 1) * Math.ceil(total / 12))}h74`}
              stroke="currentColor"
              strokeWidth=".6"
            />
          ))}
        </g>
        <Capital order={order} id={id} />
      </g>
      {complete && (
        <g className="pilar-finished" fill="var(--stone)" stroke="currentColor">
          <title>{goal}</title>
          <path d="M-64 -1L0 -26L64 -1V2H-64Z M-54 0L0 -21L54 0Z" />
          <path d="M-48 0L0 -18L48 0Z" fill={`url(#${id}hatch)`} />
          <Ring r={59} y={1} h={10} square />
          <text x="0" y="8.3" fontSize="6.5" textAnchor="middle" fill="currentColor" stroke="none">
            {goal && goal.length > 30 ? goal.slice(0, 29) + '…' : goal || 'Goal achieved'}
          </text>
        </g>
      )}
      <clipPath id={id + 'progress'}>
        {completedDays.map((n) => (
          <rect
            key={n}
            x="-38"
            y={y(n)}
            width="76"
            height={n === day ? currentHeight : step + 0.1}
            className="carved"
          />
        ))}
      </clipPath>
      <clipPath id={id + 'active'}>
        <rect x="-38" width="76" height={currentHeight} style={move} className="pilar-grow" />
      </clipPath>
      <g clipPath={`url(#${id}progress)`}>
        <path d={shaft} fill="var(--stone)" />
        <use href={stone} />
        <g clipPath={`url(#${id}shaft)`}>
          {Array.from({ length: Math.floor((day - 1) / seamSpacing) }, (_, i) => (
            <g key={i} transform={`translate(0 ${y((i + 1) * seamSpacing)})`}>
              <path d="M-38 -.75H38" stroke="var(--engraved-light)" strokeWidth=".6" opacity=".46" />
              <path d="M-38 0H38" stroke="currentColor" strokeWidth=".6" opacity=".7" />
            </g>
          ))}
        </g>
      </g>
      {!complete && !completedDays.includes(day) && (
        <g clipPath={`url(#${id}active)`} className="pilar-active">
          <path d={shaft} fill="var(--drum-fill)" />
          <use href={stone} />
          <g clipPath={`url(#${id}shaft)`}>
            <rect
              x="-38"
              width="76"
              height={currentHeight}
              style={move}
              className="pilar-grow"
              strokeWidth="2"
              stroke="currentColor"
              fill="none"
            />
          </g>
        </g>
      )}
      <Plinth id={id} />
      <g className="pilar-marker pilar-grow" style={move}>
        <g transform={`translate(0 ${currentHeight / 2})`}>
          <text x="-65" y="4" fill="currentColor" textAnchor="end">
            {day}
          </text>
          <path d="M-58 0H-36" stroke="currentColor" strokeDasharray="2 2" />
          <circle cx="-58" r="2.5" fill="currentColor" />
        </g>
      </g>
    </g>
  )
})

export function Column({
  day,
  total,
  order,
  titles,
  selected,
  onSelect,
  goal,
  complete,
  completedDays,
}: ColumnProps) {
  const id = 'pilar' + useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const [preview, setPreview] = useState<number>()
  const { y, size } = geometry(total, day)
  const days = Array.from({ length: day }, (_, i) => i + 1).filter(
    (n) => titles[n] || n === day || n === selected,
  )
  const active = preview && days.includes(preview) ? preview : selected
  const name = (n: number) => (titles[n] ? `Drum ${n}, ${titles[n]}` : `Drum ${n}`)
  const offset = complete ? 36 : 0

  function navigate(e: KeyboardEvent) {
    const position = days.indexOf(active)
    switch (e.key) {
      case 'ArrowUp':
      case 'ArrowRight':
        setPreview(days[Math.min(days.length - 1, position + 1)])
        break
      case 'ArrowDown':
      case 'ArrowLeft':
        setPreview(days[Math.max(0, position - 1)])
        break
      case 'Home':
        setPreview(days[0])
        break
      case 'End':
        setPreview(day)
        break
      case ' ':
      case 'Enter':
        onSelect(active)
        setPreview(undefined)
        break
      case 'Escape':
        setPreview(undefined)
        break
      default:
        return
    }
    e.preventDefault()
    e.stopPropagation()
  }

  // Detect the drum under the finger even when the original target has pointer capture.
  function underPointer(e: PointerEvent<SVGElement>) {
    const hit = document.elementFromPoint(e.clientX, e.clientY)
    return hit && e.currentTarget.contains(hit)
      ? Number(hit.getAttribute('data-drum')) || undefined
      : undefined
  }

  return (
    <div
      className="pilar-column"
      role="listbox"
      aria-label={`Browse ${order} column lessons`}
      aria-orientation="vertical"
      aria-activedescendant={id + 'option' + active}
      aria-keyshortcuts="ArrowUp ArrowDown Home End Enter Space"
      tabIndex={0}
      onFocus={(e) => {
        if (e.target.matches(':focus-visible')) setPreview(selected)
      }}
      onBlur={() => setPreview(undefined)}
      onKeyDown={navigate}
    >
      <svg
        role="presentation"
        viewBox={`-${columnWidth / 2} ${-offset} ${columnWidth} ${columnHeight + offset}`}
        onPointerMove={(e) => setPreview(underPointer(e))}
        onPointerLeave={() => setPreview(undefined)}
        onPointerCancel={() => setPreview(undefined)}
        onPointerUp={(e) => {
          if (e.button !== 0 || !(e.target instanceof Element && e.target.hasPointerCapture(e.pointerId)))
            return
          const n = underPointer(e)
          if (n) onSelect(n)
          setPreview(undefined)
        }}
      >
        <Monument {...{ day, total, id, order, goal, complete, completedDays }} />
        <g clipPath={`url(#${id}shaft)`} pointerEvents="none" aria-hidden="true">
          {selected !== day && (
            <rect x="-38" y={y(selected)} width="76" height={size(selected)} className="pilar-selection" />
          )}
          <rect
            x="-38"
            width="76"
            height={size(active)}
            className="pilar-preview"
            style={{ transform: `translateY(${y(active)}px)`, opacity: preview ? 0.75 : 0 }}
          />
        </g>
        {days.map((n) => (
          <rect
            key={n}
            data-drum={n}
            role="option"
            id={id + 'option' + n}
            aria-selected={selected === n}
            aria-label={name(n)}
            x="-58"
            y={y(n)}
            width="116"
            height={size(n)}
            fill="transparent"
            onPointerDown={(e) => {
              if (e.button !== 0) return
              e.currentTarget.setPointerCapture(e.pointerId)
              setPreview(n)
            }}
            onClick={(e) => {
              if (e.detail === 0) onSelect(n)
            }}
          />
        ))}
      </svg>
      <div
        aria-hidden="true"
        className="pilar-column-note"
        data-open={!!preview}
        style={{ top: `${(100 * (y(active) + size(active) / 2 + offset)) / (columnHeight + offset)}%` }}
      >
        <span>Drum {active}</span>
        {titles[active]}
      </div>
    </div>
  )
}
