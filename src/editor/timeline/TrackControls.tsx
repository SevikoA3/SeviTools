import { Eye, EyeOff, Film, Music2, Volume2, VolumeX } from "lucide-react";
import type { Track } from "../../core/project";
import { Button } from "../../ui/primitives";

export function TrackControls({
  track,
  name,
  disabled,
  onChange,
}: {
  track: Track;
  name: string;
  disabled: boolean;
  onChange: (patch: Partial<Pick<Track, "gain" | "muted">>) => void;
}) {
  return (
    <div className="track-label">
      <span className="track-name">
        {track.kind === "audio" ? <Music2 size={15} /> : <Film size={15} />}
        <strong>{name}</strong>
      </span>
      <Button
        className="track-mute"
        variant="ghost"
        aria-label={
          track.kind === "audio" ? `Mute track ${name}` : `Hide track ${name}`
        }
        title={track.kind === "audio" ? `Mute ${name}` : `Hide ${name}`}
        aria-pressed={track.muted}
        disabled={disabled}
        onClick={() =>
          onChange({
            muted: !track.muted,
          })
        }
      >
        {track.kind === "audio" ? (
          track.muted ? (
            <VolumeX size={16} />
          ) : (
            <Volume2 size={16} />
          )
        ) : track.muted ? (
          <EyeOff size={16} />
        ) : (
          <Eye size={16} />
        )}
      </Button>
      {track.kind === "audio" && (
        <input
          aria-label={`Volume track ${name}`}
          title={`Volume ${name}: ${Math.round(track.gain * 100)}%`}
          type="range"
          min={0}
          max={2}
          step={0.01}
          value={track.gain}
          disabled={disabled}
          onChange={(e) =>
            onChange({
              gain: Number(e.target.value),
            })
          }
        />
      )}
    </div>
  );
}
