import { useId, useRef } from "react";
import { ArrowLeft, CircleAlert, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { Button, SelectField } from "../../../ui/primitives";
import { useFileDrop } from "../../../ui/useFileDrop";
import type { ToolPageProps } from "../../ToolPageProps";
import { SoundtrackTimeline } from "./SoundtrackTimeline";
import { useSoundtrackEditor } from "./useSoundtrackEditor";
import "../../file-tool.css";
import "./soundtrack.css";

export default function VideoSoundtrackPage({
  title,
  onBack,
  onDirtyChange,
}: ToolPageProps) {
  const {
    video,
    audio,
    muted,
    time: elapsed,
    seconds,
    playing,
    busy,
    feedback,
    formats,
    format,
    canExport,
    canvas,
    choose,
    removeAudio,
    toggleMute,
    togglePlayback,
    seek,
    exportVideo,
    setPreferredFormat,
    cancel,
  } = useSoundtrackEditor(onDirtyChange);
  const videoInput = useRef<HTMLInputElement>(null);
  const audioInput = useRef<HTMLInputElement>(null);
  const audioPicker = useRef<HTMLButtonElement>(null);
  const audioStatusId = useId();
  const hasOriginalAudio = Boolean(video?.loaded.asset.hasAudio);
  const drop = useFileDrop(([file]) => choose(file, "video"), busy);

  return (
    <section className="editor file-tool soundtrack-tool">
      <header className="editor-title">
        <div className="title-row">
          <Button variant="ghost" aria-label="Back to tools" onClick={onBack}>
            <ArrowLeft size={18} />
          </Button>
          <h1>{title}</h1>
        </div>
        {!video && (
          <Button
            variant="primary"
            onClick={() => videoInput.current?.click()}
            disabled={busy}
          >
            Choose video
          </Button>
        )}
        <input
          ref={videoInput}
          type="file"
          aria-label="Choose local video"
          accept="video/*,.mkv,.mov"
          hidden
          onChange={(event) => {
            choose(event.currentTarget.files?.[0], "video");
            event.currentTarget.value = "";
          }}
        />
      </header>
      {video ? (
        <>
          <div className="soundtrack-preview panel">
            <canvas ref={canvas} aria-label="Video preview" role="img" />
          </div>
          <section className="panel soundtrack-timeline" aria-label="Timeline">
            <div className="soundtrack-source-controls">
              <div className="soundtrack-actions" role="group" aria-label="Media files">
                <Button disabled={busy} onClick={() => videoInput.current?.click()}>
                  Replace video
                </Button>
                <Button
                  ref={audioPicker}
                  disabled={busy}
                  onClick={() => audioInput.current?.click()}
                >
                  {audio ? "Replace audio" : "Add audio"}
                </Button>
                <input
                  ref={audioInput}
                  type="file"
                  aria-label="Choose local audio"
                  accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac,.opus"
                  hidden
                  onChange={(event) => {
                    choose(event.currentTarget.files?.[0], "audio");
                    event.currentTarget.value = "";
                  }}
                />
                {audio && (
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() => {
                      removeAudio();
                      audioPicker.current?.focus();
                    }}
                  >
                    Remove audio
                  </Button>
                )}
              </div>
              <div className="soundtrack-actions" role="group" aria-label="Original video audio">
                <Button
                  aria-pressed={hasOriginalAudio && muted}
                  aria-describedby={audioStatusId}
                  disabled={busy || !hasOriginalAudio}
                  onClick={toggleMute}
                >
                  {muted || !hasOriginalAudio ? <VolumeX size={16} /> : <Volume2 size={16} />}
                  Mute original audio
                </Button>
                <span id={audioStatusId} className="small muted-text">
                  {hasOriginalAudio
                    ? (muted ? "Sound muted" : "Sound on")
                    : "This video has no audio track."}
                </span>
              </div>
            </div>
            <div className="soundtrack-actions">
              <Button
                className="icon-button"
                aria-label={playing ? "Pause preview" : "Play preview"}
                disabled={busy}
                onClick={() => void togglePlayback()}
              >
                {playing ? <Pause size={16} /> : <Play size={16} />}
              </Button>
              <span className="mono" aria-hidden="true">
                {elapsed.toFixed(2)} / {seconds.toFixed(2)} s
              </span>
            </div>
            <SoundtrackTimeline
              videoName={video.loaded.asset.name}
              audio={audio}
              seconds={seconds}
              time={elapsed}
              disabled={busy}
              onSeek={seek}
            />
            {audio && audio.out - audio.in > seconds && (
              <span className="small muted-text">Added audio ends with the video.</span>
            )}
          </section>
          <fieldset
            className="soundtrack-actions soundtrack-export"
            disabled={busy}
            aria-label="Export settings"
          >
            {formats && format && (
              <SelectField
                label="Export format"
                value={format}
                options={formats}
                onChange={setPreferredFormat}
              />
            )}
            <Button variant="primary" disabled={!canExport} onClick={exportVideo}>
              Export video
            </Button>
            {!formats?.length && (
              <span className="small muted-text">
                {formats
                  ? "No compatible video export encoder is available in this browser."
                  : "Checking export formats…"}
              </span>
            )}
          </fieldset>
        </>
      ) : (
        <section
          aria-label="Drop a video here"
          className={`panel batch-drop-area file-drop-area${drop.active ? " drag-active" : ""}`}
          {...drop.handlers}
        >
          <p>Choose or drop a video to start</p>
          <p className="small muted-text">
            Up to 180 seconds, 1080p and 256 MiB. Add one local audio file after the video.
          </p>
        </section>
      )}
      <div className={`editor-status${feedback.error ? " error" : ""}`}>
        {feedback.text && (
          <div className="soundtrack-feedback" role="status">
            {feedback.error && <CircleAlert size={16} aria-hidden="true" />}
            {feedback.text}
          </div>
        )}
        {busy && (
          <Button onClick={cancel}>Cancel processing</Button>
        )}
      </div>
    </section>
  );
}
