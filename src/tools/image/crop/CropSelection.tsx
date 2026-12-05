import {
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  movePixelCrop,
  resizePixelCrop,
  resizePixelCropFromHandle,
  type ImageSize,
  type PixelCrop,
} from "../../../core/image-crop";
import { NumberField, SelectField } from "../../../ui/primitives";
import { usePreviewUrl } from "../../usePreviewUrl";
import {
  CropGuideOverlay,
  cropGuideOptions,
  type CropGuide,
} from "./CropGuideOverlay";
import "./crop-selection.css";

const handles = [
  { name: "top left", horizontal: -1, vertical: -1, left: 0, top: 0 },
  { name: "top", horizontal: 0, vertical: -1, left: "50%", top: 0 },
  { name: "top right", horizontal: 1, vertical: -1, left: "100%", top: 0 },
  { name: "right", horizontal: 1, vertical: 0, left: "100%", top: "50%" },
  {
    name: "bottom right",
    horizontal: 1,
    vertical: 1,
    left: "100%",
    top: "100%",
  },
  { name: "bottom", horizontal: 0, vertical: 1, left: "50%", top: "100%" },
  { name: "bottom left", horizontal: -1, vertical: 1, left: 0, top: "100%" },
  { name: "left", horizontal: -1, vertical: 0, left: 0, top: "50%" },
] as const;

export function CropSelection({
  file,
  source,
  crop,
  aspect,
  aspectControl,
  aspectSettings,
  rotation,
  onRotationChange,
  onChange,
  disabled,
}: {
  file: File;
  source: ImageSize;
  crop: PixelCrop;
  aspect?: number;
  aspectControl?: ReactNode;
  aspectSettings?: ReactNode;
  rotation: number;
  onRotationChange: (rotation: number) => void;
  onChange: (crop: PixelCrop) => void;
  disabled: boolean;
}) {
  const preview = usePreviewUrl(file);
  const [guide, setGuide] = useState<CropGuide>("thirds");
  const image = useRef<HTMLDivElement>(null);
  const drag = useRef<
    | {
        id: number;
        x: number;
        y: number;
        crop: PixelCrop;
        handle?: (typeof handles)[number];
      }
    | undefined
  >(undefined);
  const rotationDrag = useRef<
    { id: number; startAngle: number; startRotation: number } | undefined
  >(undefined);
  function begin(
    event: PointerEvent<HTMLButtonElement>,
    handle?: (typeof handles)[number],
  ) {
    if (disabled || event.button !== 0 || drag.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      crop,
      handle,
    };
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId || !image.current) return;
    const bounds = image.current.getBoundingClientRect();
    const dx = ((event.clientX - current.x) * source.width) / bounds.width;
    const dy = ((event.clientY - current.y) * source.height) / bounds.height;
    const { crop: start, handle } = current;
    if (!handle) {
      onChange(movePixelCrop(start, source, start.x + dx, start.y + dy));
      return;
    }
    onChange(resizePixelCropFromHandle(start, source, handle, dx, dy, aspect));
  }

  function resizeWithKeyboard(
    event: KeyboardEvent<HTMLButtonElement>,
    handle: (typeof handles)[number],
  ) {
    const offsets: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const offset = offsets[event.key];
    if (!offset) return;
    const [stepX, stepY] = offset;
    const dx = handle.horizontal === 0 ? 0 : stepX;
    const dy = handle.vertical === 0 ? 0 : stepY;
    if (!dx && !dy) return;
    event.preventDefault();
    const step = event.shiftKey ? 10 : 1;
    onChange(
      resizePixelCropFromHandle(
        crop,
        source,
        handle,
        dx * step,
        dy * step,
        aspect,
      ),
    );
  }

  function finish(event: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.id === event.pointerId) drag.current = undefined;
  }

  function cancel(event: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.id !== event.pointerId) return;
    onChange(drag.current.crop);
    drag.current = undefined;
  }

  function beginRotation(event: PointerEvent<HTMLDivElement>) {
    if (
      disabled ||
      event.button !== 0 ||
      rotationDrag.current ||
      !image.current
    )
      return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const bounds = image.current.getBoundingClientRect();
    rotationDrag.current = {
      id: event.pointerId,
      startAngle: angleFromCenter(event.clientX, event.clientY, bounds),
      startRotation: rotation,
    };
  }

  function rotate(event: PointerEvent<HTMLDivElement>) {
    const current = rotationDrag.current;
    if (!current || current.id !== event.pointerId || !image.current) return;
    const bounds = image.current.getBoundingClientRect();
    const angle = angleFromCenter(event.clientX, event.clientY, bounds);
    const delta = ((angle - current.startAngle + 540) % 360) - 180;
    onRotationChange(normalizeRotation(current.startRotation + delta));
  }

  function finishRotation(event: PointerEvent<HTMLDivElement>) {
    if (rotationDrag.current?.id === event.pointerId)
      rotationDrag.current = undefined;
  }

  function cancelRotation(event: PointerEvent<HTMLDivElement>) {
    const current = rotationDrag.current;
    if (current?.id !== event.pointerId) return;
    onRotationChange(current.startRotation);
    rotationDrag.current = undefined;
  }

  function rotateWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 10 : 1;
    if (event.key === "Home") {
      event.preventDefault();
      onRotationChange(0);
      return;
    }
    if (event.key === "End") {
      event.preventDefault();
      onRotationChange(180);
      return;
    }
    const direction =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (!direction) return;
    event.preventDefault();
    onRotationChange(normalizeRotation(rotation + direction * step));
  }

  function angleFromCenter(x: number, y: number, bounds: DOMRect) {
    const centerX = bounds.left + bounds.width / 2;
    const centerY = bounds.top + bounds.height / 2;
    return (Math.atan2(y - centerY, x - centerX) * 180) / Math.PI;
  }

  const maxWidth = source.width - crop.x;
  const maxHeight = source.height - crop.y;
  return (
    <>
      {preview && (
        <div
          className="crop-preview"
          ref={image}
          style={{
            maxWidth: `min(100%, ${(48 * source.width) / source.height}dvh)`,
            aspectRatio: `${source.width} / ${source.height}`,
          }}
        >
          <div className="crop-image-canvas">
            <img
              src={preview}
              alt="Source image with crop selection"
              draggable={false}
              width={source.width}
              height={source.height}
              style={{ transform: `rotate(${rotation}deg)` }}
            />
          </div>
          <div
            className="crop-selection"
            style={{
              left: `${(crop.x / source.width) * 100}%`,
              top: `${(crop.y / source.height) * 100}%`,
              width: `${(crop.width / source.width) * 100}%`,
              height: `${(crop.height / source.height) * 100}%`,
            }}
          >
            <CropGuideOverlay guide={guide} aspect={crop.width / crop.height} />
            <button
              type="button"
              className="crop-move"
              aria-label="Move crop"
              disabled={disabled}
              onPointerDown={(event) => begin(event)}
              onPointerMove={move}
              onPointerUp={finish}
              onPointerCancel={cancel}
              onLostPointerCapture={cancel}
              onKeyDown={(event) => {
                const offsets: Record<string, [number, number]> = {
                  ArrowLeft: [-1, 0],
                  ArrowRight: [1, 0],
                  ArrowUp: [0, -1],
                  ArrowDown: [0, 1],
                };
                const offset = offsets[event.key];
                if (!offset) return;
                event.preventDefault();
                const step = event.shiftKey ? 10 : 1;
                onChange(
                  movePixelCrop(
                    crop,
                    source,
                    crop.x + offset[0] * step,
                    crop.y + offset[1] * step,
                  ),
                );
              }}
            />
            {handles.map((handle) => (
              <button
                type="button"
                className={`crop-handle crop-handle-${handle.name.replace(" ", "-")}`}
                aria-label={`Resize crop from ${handle.name}`}
                key={handle.name}
                disabled={disabled}
                onKeyDown={(event) => resizeWithKeyboard(event, handle)}
                style={{
                  left: handle.left,
                  top: handle.top,
                }}
                onPointerDown={(event) => begin(event, handle)}
                onPointerMove={move}
                onPointerUp={finish}
                onPointerCancel={cancel}
                onLostPointerCapture={cancel}
              />
            ))}
          </div>
          <div
            className="crop-rotate-control"
            role="slider"
            aria-label="Rotate image"
            aria-valuemin={-180}
            aria-valuemax={180}
            aria-valuenow={rotation}
            aria-valuetext={`${rotation} degrees`}
            aria-disabled={disabled || undefined}
            tabIndex={disabled ? -1 : 0}
            onKeyDown={rotateWithKeyboard}
            onPointerDown={beginRotation}
            onPointerMove={rotate}
            onPointerUp={finishRotation}
            onPointerCancel={cancelRotation}
            onLostPointerCapture={cancelRotation}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4" />
            </svg>
          </div>
        </div>
      )}
      {preview && (
        <div
          className={`crop-tool-controls${aspectControl ? " has-aspect-control" : ""}`}
        >
          {aspectControl && <div>{aspectControl}</div>}
          <div>
            <SelectField
              label="Composition guide"
              value={guide}
              onChange={(value) => setGuide(value as CropGuide)}
              options={cropGuideOptions.map(({ value, label }) => ({
                value,
                label,
              }))}
            />
          </div>
        </div>
      )}
      {aspectSettings}
      <NumberField
        label="Rotation (°)"
        min={-180}
        max={180}
        step={1}
        value={rotation}
        onChange={(value) => onRotationChange(normalizeRotation(value))}
      />
      <div className="field-grid">
        <NumberField
          label="Crop X (px)"
          min={0}
          max={source.width - crop.width}
          step={1}
          value={crop.x}
          onChange={(x) => onChange(movePixelCrop(crop, source, x, crop.y))}
        />
        <NumberField
          label="Crop Y (px)"
          min={0}
          max={source.height - crop.height}
          step={1}
          value={crop.y}
          onChange={(y) => onChange(movePixelCrop(crop, source, crop.x, y))}
        />
        <NumberField
          label="Crop width (px)"
          min={1}
          max={maxWidth}
          step={1}
          value={crop.width}
          onChange={(width) =>
            onChange({
              ...crop,
              ...resizePixelCrop(
                { width, height: crop.height },
                { width: maxWidth, height: maxHeight },
                aspect,
              ),
            })
          }
        />
        <NumberField
          label="Crop height (px)"
          min={1}
          max={maxHeight}
          step={1}
          value={crop.height}
          onChange={(height) =>
            onChange({
              ...crop,
              ...resizePixelCrop(
                { width: aspect ? height * aspect : crop.width, height },
                { width: maxWidth, height: maxHeight },
                aspect,
              ),
            })
          }
        />
      </div>
    </>
  );
}

function normalizeRotation(degrees: number) {
  const normalized = ((degrees % 360) + 360) % 360;
  return normalized > 180 ? normalized - 360 : normalized;
}
