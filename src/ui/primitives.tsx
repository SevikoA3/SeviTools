/* Adapted from freedesignmd registry components, MIT. See DESIGN.md and THIRD_PARTY_NOTICES.md. */
import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Search, X, ArrowLeftRight, ChevronDown } from "lucide-react";

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: "primary" | "secondary" | "ghost" | "danger";
    busy?: boolean;
  }
>(function Button(
  { variant = "secondary", busy, className = "", children, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      {...rest}
      disabled={rest.disabled || busy}
      aria-busy={busy || undefined}
      className={`btn ${variant} ${className}`}
    >
      {children}
    </button>
  );
});
function rove(e: KeyboardEvent, selector: string, select = false) {
  const buttons = [
    ...e.currentTarget.querySelectorAll<HTMLButtonElement>(selector),
  ].filter((b) => !b.disabled);
  const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
  const next = ["ArrowRight", "ArrowDown"].includes(e.key)
    ? (i + 1) % buttons.length
    : ["ArrowLeft", "ArrowUp"].includes(e.key)
      ? (i - 1 + buttons.length) % buttons.length
      : e.key === "Home"
        ? 0
        : e.key === "End"
          ? buttons.length - 1
          : -1;
  if (next < 0 || !buttons[next]) return;
  e.preventDefault();
  buttons[next].focus();
  if (select) buttons[next].click();
}
export function IconButtonGroup({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}) {
  return (
    <div
      className="icon-group"
      role="toolbar"
      aria-label={label}
      onKeyDown={(e) => rove(e, "button")}
    >
      {children}
    </div>
  );
}
export function SlidingTabs({
  items,
  value,
  onChange,
  label,
  segmented = false,
}: {
  items: { value: string; label: string }[];
  value: string;
  onChange: (s: string) => void;
  label: string;
  segmented?: boolean;
}) {
  return (
    <div
      className={segmented ? "segmented" : "tabs"}
      role={segmented ? "radiogroup" : "tablist"}
      aria-label={label}
      onKeyDown={(e) => rove(e, "button", true)}
    >
      {items.map((it) => (
        <button
          type="button"
          key={it.value}
          role={segmented ? "radio" : "tab"}
          aria-checked={segmented ? value === it.value : undefined}
          aria-selected={!segmented ? value === it.value : undefined}
          tabIndex={value === it.value ? 0 : -1}
          onClick={() => onChange(it.value)}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}
export const SegmentedControl = (
  props: Omit<Parameters<typeof SlidingTabs>[0], "segmented">,
) => <SlidingTabs {...props} segmented />;
export function AppSidebarNav({
  items,
  active,
  onNavigate,
}: {
  items: { id: string; label: string; icon: ReactNode }[];
  active: string;
  onNavigate: (id: string) => void;
}) {
  return (
    <nav
      className="sidebar-nav"
      aria-label="Main navigation"
      onKeyDown={(e) => rove(e, "button")}
    >
      {items.map((it) => (
        <button
          key={it.id}
          aria-current={active === it.id ? "page" : undefined}
          onClick={() => onNavigate(it.id)}
        >
          {it.icon}
          <span>{it.label}</span>
        </button>
      ))}
    </nav>
  );
}
export function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="switch-field">
      <span id={id}>{label}</span>
      <button
        type="button"
        className="switch"
        role="switch"
        aria-checked={checked}
        aria-labelledby={id}
        onClick={() => onChange(!checked)}
      >
        <span />
      </button>
    </div>
  );
}
export function RangeField({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
}) {
  const id = useId();
  return (
    <div className="field range-field">
      <div>
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id}>
          {value.toFixed(step < 1 ? 2 : 0)}
          {unit}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={`${value}${unit}`}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}
export function SelectField({
  label,
  value,
  onChange,
  options,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  hint?: string;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="select-control">
        <select
          id={id}
          aria-describedby={hint ? `${id}-hint` : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown size={16} className="select-chevron" aria-hidden="true" />
      </div>
      {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  );
}
export function NumberField({
  label,
  value,
  onChange,
  min = -100000,
  max = 100000,
  step = 0.1,
  disabled = false,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(Number(value.toFixed(4)))), [value]);
  const commit = () => {
    const n = Number(draft);
    if (draft.trim() && Number.isFinite(n))
      onChange(Math.min(max, Math.max(min, n)));
    else setDraft(String(value));
  };
  return (
    <label className="field">
      {label}
      <input
        type="number"
        disabled={disabled}
        value={draft}
        min={min}
        max={max}
        step={step}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    </label>
  );
}
/** Source subsequence scoring, stripped of highlighting and logistics demo. */
export function fuzzyScore(query: string, text: string): number | null {
  const q = query.toLowerCase().replace(/\s+/g, ""),
    t = text.toLowerCase();
  if (!q) return 0;
  const sub = t.indexOf(query.toLowerCase().trim());
  if (sub >= 0) return 100 - sub + query.length;
  let ti = 0,
    score = 0,
    run = 0;
  for (const ch of q) {
    const f = t.indexOf(ch, ti);
    if (f < 0) return null;
    const start = f === 0 || /[\s\-_/.#]/.test(t[f - 1]);
    run = f === ti && ti ? run + 1 : 0;
    score += 1 + (start ? 6 : 0) + run * 3 - Math.min(f - ti, 6) * 0.2;
    ti = f + 1;
  }
  return score;
}
export function SearchCommand({
  open,
  onClose,
  items,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  items: { id: string; label: string; hint: string }[];
  onSelect: (id: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState(""),
    [current, setCurrent] = useState(0);
  useEffect(() => {
    if (open) {
      setQ("");
      setCurrent(0);
      dialog.current?.showModal();
      input.current?.focus();
    } else dialog.current?.close();
  }, [open]);
  const results = items
    .map((it) => ({ ...it, score: fuzzyScore(q, `${it.label} ${it.hint}`) }))
    .filter((it) => it.score !== null)
    .sort((a, b) => b.score! - a.score!);
  return (
    <dialog
      ref={dialog}
      className="command-dialog"
      aria-label="Search tools"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
    >
      <div className="command-head">
        <Search size={20} />
        <input
          ref={input}
          placeholder="Search tools or actions…"
          value={q}
          aria-label="Search commands"
          role="combobox"
          aria-expanded="true"
          aria-controls="commands"
          aria-activedescendant={
            results[current] ? `command-${results[current].id}` : undefined
          }
          onChange={(e) => {
            setQ(e.target.value);
            setCurrent(0);
          }}
          onKeyDown={(e) => {
            if (["ArrowDown", "ArrowUp"].includes(e.key)) {
              e.preventDefault();
              setCurrent(
                (c) =>
                  (c + (e.key === "ArrowDown" ? 1 : -1) + results.length) %
                  (results.length || 1),
              );
            }
            if (e.key === "Enter" && results[current]) {
              onSelect(results[current].id);
              onClose();
            }
          }}
        />
        <Button variant="ghost" aria-label="Close search" onClick={onClose}>
          <X size={20} />
        </Button>
      </div>
      <div id="commands" role="listbox">
        {results.map((it, i) => (
          <button
            role="option"
            id={`command-${it.id}`}
            aria-selected={current === i}
            key={it.id}
            onClick={() => {
              onSelect(it.id);
              onClose();
            }}
          >
            <span>
              {it.label}
              <small>{it.hint}</small>
            </span>
            <span>↵</span>
          </button>
        ))}
        {!results.length && <p>No matching tools.</p>}
      </div>
      <div className="command-foot">
        ↑ ↓ navigate <span>Enter open · Esc close</span>
      </div>
    </dialog>
  );
}
export function BeforeAfterCompare({
  before,
  after,
}: {
  before: string;
  after: string;
}) {
  const [pos, setPos] = useState(50),
    stage = useRef<HTMLDivElement>(null),
    drag = useRef<{ id: number; start: number } | null>(null);
  const move = (x: number) => {
    const r = stage.current!.getBoundingClientRect();
    setPos(Math.max(0, Math.min(100, ((x - r.left) / r.width) * 100)));
  };
  return (
    <div className="compare-wrap">
      <div
        className="compare"
        ref={stage}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0 || drag.current) return;
          e.preventDefault();
          drag.current = { id: e.pointerId, start: pos };
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e.clientX);
        }}
        onPointerMove={(e) => {
          if (drag.current?.id === e.pointerId) move(e.clientX);
        }}
        onPointerUp={(e) => {
          if (drag.current?.id !== e.pointerId) return;
          move(e.clientX);
          drag.current = null;
          e.currentTarget.releasePointerCapture(e.pointerId);
        }}
        onPointerCancel={(e) => {
          if (drag.current?.id !== e.pointerId) return;
          setPos(drag.current.start);
          drag.current = null;
        }}
        onLostPointerCapture={(e) => {
          if (drag.current?.id !== e.pointerId) return;
          setPos(drag.current.start);
          drag.current = null;
        }}
        onDragStart={(e) => e.preventDefault()}
      >
        <img src={before} alt="Original source image" draggable={false} />
        <img
          src={after}
          alt="Actual composition result"
          draggable={false}
          style={{ clipPath: `inset(0 0 0 ${pos}%)` }}
        />
        <div className="compare-line" style={{ left: `${pos}%` }}>
          <ArrowLeftRight size={20} />
        </div>
        <span className="before-label">Before</span>
        <span className="after-label">After</span>
      </div>
      <label className="field">
        Compare the two actual images
        <input
          type="range"
          min="0"
          max="100"
          value={pos}
          aria-valuetext={`${Math.round(pos)}% source, ${Math.round(100 - pos)}% result`}
          onChange={(e) => setPos(Number(e.target.value))}
        />
      </label>
    </div>
  );
}
