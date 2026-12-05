import { Magnet, Move, Pause, Play } from "lucide-react";
import type { Kind } from "../../core/project";
import { Button } from "../../ui/primitives";
import TimecodeField from "../../ui/TimecodeField";

export function PreviewTransport({
  kind,
  magnet,
  setMagnet,
  disabled,
  busy,
  duration,
  time,
  playing,
  preparingAudio,
  compareImages,
  togglePlay,
  pause,
  seek,
}: {
  kind: Kind;
  magnet: boolean;
  setMagnet: (change: (value: boolean) => boolean) => void;
  disabled: boolean;
  busy: boolean;
  duration: number;
  time: number;
  playing: boolean;
  preparingAudio: boolean;
  compareImages: () => Promise<void>;
  togglePlay: () => Promise<void>;
  pause: () => void;
  seek: (seconds: number) => Promise<void>;
}) {
  return (
    <div className="preview-toolbar">
      <Button
        className="magnet-button icon-button"
        variant={magnet ? "secondary" : "ghost"}
        aria-label="Magnet"
        aria-pressed={magnet}
        aria-keyshortcuts="S"
        onClick={() => setMagnet((v) => !v)}
        title={`Magnet ${magnet ? "on" : "off"} (S). Hold Alt to bypass while dragging.`}
        disabled={busy}
      >
        <Magnet size={16} />
      </Button>
      {kind === "image" ? (
        <>
          <span className="small muted-text">
            <Move size={15} /> Move · resize · rotate
          </span>
          <Button
            variant="ghost"
            disabled={disabled}
            onClick={() => void compareImages()}
          >
            Compare
          </Button>
        </>
      ) : (
        <>
          <Button
            className="icon-button"
            aria-label={
              preparingAudio
                ? "Cancel audio preparation"
                : playing
                  ? "Pause"
                  : "Play"
            }
            title={
              preparingAudio
                ? "Cancel audio preparation"
                : playing
                  ? "Pause (Space)"
                  : "Play (Space)"
            }
            disabled={disabled}
            onClick={() => void togglePlay()}
          >
            {playing || preparingAudio ? (
              <Pause size={17} />
            ) : (
              <Play size={17} />
            )}
          </Button>
          <TimecodeField
            value={time}
            max={duration}
            disabled={disabled}
            onChange={(t) => void seek(t)}
            onFocus={pause}
          />
          <input
            aria-label="Seek timeline"
            type="range"
            min={0}
            max={duration || 1}
            step={0.001}
            value={time}
            disabled={disabled}
            onChange={(e) => void seek(Number(e.target.value))}
          />
        </>
      )}
    </div>
  );
}
