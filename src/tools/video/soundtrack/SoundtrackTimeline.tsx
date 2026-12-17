import { Film, Music2 } from "lucide-react";
import { Waveform } from "../../../editor/timeline/ClipWaveform";
import type { SoundtrackSource } from "./useSoundtrackEditor";

export function SoundtrackTimeline({
  videoName,
  audio,
  seconds,
  time,
  disabled,
  onSeek,
}: {
  videoName: string;
  audio?: SoundtrackSource;
  seconds: number;
  time: number;
  disabled: boolean;
  onSeek: (time: number) => void;
}) {
  const audioLength = audio ? Math.min(seconds, audio.out - audio.in) : 0;
  return (
    <div className="soundtrack-lanes">
      <input
        className="soundtrack-seek"
        aria-label="Timeline playhead"
        aria-valuetext={`${time.toFixed(2)} of ${seconds.toFixed(2)} seconds`}
        type="range"
        min={0}
        max={seconds}
        step="any"
        value={time}
        disabled={disabled}
        onChange={(event) => onSeek(Number(event.currentTarget.value))}
      />
      <span className="soundtrack-video-label soundtrack-label">
        <Film size={16} aria-hidden="true" /> Video
      </span>
      <div className="soundtrack-video-lane soundtrack-lane">
        <div className="soundtrack-video-name" title={videoName}>
          {videoName}
        </div>
      </div>
      <span className="soundtrack-audio-label soundtrack-label">
        <Music2 size={16} aria-hidden="true" /> Audio
      </span>
      <div className="soundtrack-audio-lane soundtrack-lane">
        {audio ? (
          <>
            <div className="soundtrack-audio-name" title={audio.loaded.asset.name}>
              {audio.loaded.asset.name}
            </div>
            <div className="soundtrack-audio" style={{ width: `${(audioLength / seconds) * 100}%` }}>
              <Waveform
                loaded={audio.loaded}
                sourceIn={audio.in}
                sourceOut={audio.in + audioLength}
              />
            </div>
          </>
        ) : (
          <div className="soundtrack-empty small muted-text">No added audio</div>
        )}
      </div>
      <div aria-hidden="true" className="soundtrack-playhead">
        <span style={{ left: `${(time / seconds) * 100}%` }} />
      </div>
    </div>
  );
}
