import { useEffect, useId, useRef, useState } from "react";

function formatTimecode(seconds: number) {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const pad = (value: number) => String(value).padStart(2, "0");
  const whole = `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}`;
  return ms % 1000 ? `${whole}.${String(ms % 1000).padStart(3, "0")}` : whole;
}

export default function TimecodeField({
  value,
  max,
  disabled,
  onChange,
  onFocus,
}: {
  value: number;
  max: number;
  disabled: boolean;
  onChange: (seconds: number) => void;
  onFocus: () => void;
}) {
  const [draft, setDraft] = useState(() => formatTimecode(value));
  const [invalid, setInvalid] = useState(false);
  const editing = useRef(false);
  const hint = useId(),
    error = useId();
  useEffect(() => {
    if (!editing.current) setDraft(formatTimecode(value));
  }, [value]);
  const commit = () => {
    editing.current = false;
    const text = draft.trim();
    const parts = /^(\d+):([0-5]\d):([0-5]\d(?:\.\d{1,3})?)$/.exec(text);
    const seconds = parts
      ? Number(parts[1]) * 3600 + Number(parts[2]) * 60 + Number(parts[3])
      : /^\d+(?:\.\d{1,3})?$/.test(text)
        ? Number(text)
        : NaN;
    if (!Number.isFinite(seconds)) {
      setInvalid(true);
      return;
    }
    const next = Math.min(max, seconds);
    setInvalid(false);
    setDraft(formatTimecode(next));
    onChange(next);
  };
  return (
    <label className="timecode-field">
      <span>Playhead</span>
      <input
        type="text"
        className="mono"
        aria-label="Playhead (HH:MM:SS)"
        title="Hours:minutes:seconds, optional milliseconds. Seconds are also accepted."
        aria-describedby={`${hint}${invalid ? ` ${error}` : ""}`}
        aria-invalid={invalid || undefined}
        value={draft}
        size={Math.max(8, draft.length)}
        maxLength={16}
        style={{ width: `calc(${Math.max(8, draft.length)}ch + 8px)` }}
        disabled={disabled}
        autoComplete="off"
        spellCheck={false}
        onFocus={() => {
          editing.current = true;
          onFocus();
        }}
        onChange={(e) => {
          setDraft(e.target.value);
          setInvalid(false);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
          if (e.key === "Escape") {
            e.preventDefault();
            setInvalid(false);
            setDraft(formatTimecode(value));
          }
        }}
      />
      <span className="sr-only" id={hint}>
        HH:MM:SS, optionally followed by .mmm for milliseconds, or enter a
        number of seconds. Press Enter to seek or Escape to cancel.
      </span>
      {invalid && (
        <span id={error} className="timecode-error" role="alert">
          Use HH:MM:SS or seconds, for example 00:00:01.296.
        </span>
      )}
    </label>
  );
}
