import { useEffect, useRef, useState } from "react";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { FolderOpen, Upload } from "lucide-react";
import {
  duration,
  type Clip,
  type Kind,
  type Project,
  type Transform,
} from "../../core/project";
import type { LoadedAsset } from "../../media/assets";
import AudioWaveform, { type AudioSelection } from "../../ui/AudioWaveform";
import { Button } from "../../ui/primitives";
import { coversFrame } from "../../core/snapping";
import type { useTransformDrag } from "./useTransformDrag";
import { PreviewCanvas } from "./PreviewCanvas";
import { PreviewTransport } from "./PreviewTransport";
import { PreviewZoom } from "./PreviewZoom";

export function EditorPreviewPanel({
  kind,
  project,
  projectRef,
  clip,
  loaded,
  busy,
  ratio,
  canvas,
  drag,
  time,
  playing,
  preparingAudio,
  magnet,
  setMagnet,
  audioSelection,
  importFile,
  openFile,
  pause,
  transform,
  commit,
  compareImages,
  togglePlay,
  seek,
  onHeightChange,
}: {
  kind: Kind;
  project: Project;
  projectRef: RefObject<Project>;
  clip: Clip | undefined;
  loaded: LoadedAsset | undefined;
  busy: boolean;
  ratio: boolean;
  canvas: RefObject<HTMLCanvasElement | null>;
  drag: ReturnType<typeof useTransformDrag>;
  time: number;
  playing: boolean;
  preparingAudio: boolean;
  magnet: boolean;
  setMagnet: Dispatch<SetStateAction<boolean>>;
  audioSelection: {
    key: string;
    selection: AudioSelection;
    changeSelection: (next: AudioSelection) => void;
  };
  importFile: (file: File) => Promise<void>;
  openFile: () => void;
  pause: () => void;
  transform: (patch: Partial<Transform>) => void;
  commit: (next: Project) => void;
  compareImages: () => Promise<void>;
  togglePlay: () => Promise<void>;
  seek: (time: number) => Promise<void>;
  onHeightChange: (height: number) => void;
}) {
  const panel = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [stageWidth, setStageWidth] = useState(960);
  const [stageHeight, setStageHeight] = useState(540);

  useEffect(() => {
    const element = panel.current;
    const previewStage = stage.current;
    if (!element || !previewStage) return;
    const panelObserver = new ResizeObserver(() =>
      onHeightChange(element.getBoundingClientRect().height),
    );
    const stageObserver = new ResizeObserver(([entry]) => {
      setStageHeight(Math.max(1, entry.contentRect.height));
      setStageWidth(Math.max(1, entry.contentRect.width));
    });
    panelObserver.observe(element);
    stageObserver.observe(previewStage);
    return () => {
      panelObserver.disconnect();
      stageObserver.disconnect();
    };
  }, [onHeightChange]);

  return (
    <section
      className="preview-panel panel"
      ref={panel}
      aria-label="Media preview"
    >
      <header className="panel-head">
        <span>
          {kind === "audio" ? "Audio waveform" : "Preview"}{" "}
          <small>
            {kind === "audio"
              ? "Full source · select a range"
              : project.width + " × " + project.height + " px"}
          </small>
        </span>
        {kind !== "audio" || project.clips.length > 0 ? (
          <PreviewZoom
            kind={kind}
            zoom={zoom}
            setZoom={setZoom}
            disabled={!project.clips.length}
          />
        ) : (
          <span className="mono">{time.toFixed(3)} s</span>
        )}
      </header>
      <div
        ref={stage}
        className={
          "preview-stage " +
          (kind === "audio" ? "audio-stage " : "") +
          (project.clips.length ? "has-media" : "")
        }
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          if (!busy && event.dataTransfer.files[0])
            void importFile(event.dataTransfer.files[0]);
        }}
      >
        {!project.clips.length ? (
          <div className="empty-preview">
            <div className="empty-icon">
              <Upload size={30} strokeWidth={1.2} />
            </div>
            <h2>Start with your own file.</h2>
            <p>
              Drop a file here or open one from your device.
              <br />
              Nothing is uploaded.
            </p>
            <Button
              variant="primary"
              onClick={openFile}
              disabled={busy}
            >
              <FolderOpen size={17} />
              Open a local file
            </Button>
            <small>
              {kind === "image"
                ? "PNG, JPEG, WebP"
                : kind === "video"
                  ? "Video + audio · decoder checked on import"
                  : "Mono / stereo · up to 180 seconds"}
            </small>
          </div>
        ) : kind === "audio" ? (
          clip && loaded ? (
            <AudioWaveform
              key={audioSelection.key}
              loaded={loaded}
              clip={clip}
              selection={audioSelection.selection}
              time={time}
              width={stageWidth * zoom}
              disabled={busy}
              onChange={audioSelection.changeSelection}
            />
          ) : (
            <p className="muted-text">
              Select an audio clip in the timeline to edit its range.
            </p>
          )
        ) : (
          <PreviewCanvas
            project={project}
            projectRef={projectRef}
            clip={clip}
            busy={busy}
            ratio={ratio}
            canvas={canvas}
            stageWidth={stageWidth}
            stageHeight={stageHeight}
            zoom={zoom}
            drag={drag}
            pause={pause}
            transform={transform}
            commit={commit}
          />
        )}
      </div>
      {clip && clip.kind !== "audio" && drag.activeTransform && (
        <div
          className="preview-coverage"
          role="status"
          title="Only media bounds are covered. Transparent areas inside the source file remain transparent."
        >
          {coversFrame(drag.activeTransform, project.width, project.height)
            ? "Frame covered by media"
            : "Frame is not covered by media"}
        </div>
      )}
      <PreviewTransport
        kind={kind}
        magnet={magnet}
        setMagnet={setMagnet}
        disabled={!project.clips.length || busy}
        busy={busy}
        duration={duration(project)}
        time={time}
        playing={playing}
        preparingAudio={preparingAudio}
        compareImages={compareImages}
        togglePlay={togglePlay}
        pause={pause}
        seek={seek}
      />
    </section>
  );
}
