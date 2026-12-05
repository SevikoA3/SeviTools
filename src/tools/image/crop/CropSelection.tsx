import { useRef, type PointerEvent } from "react";
import {
  movePixelCrop,
  resizePixelCrop,
  type ImageSize,
  type PixelCrop,
} from "../../../core/image-crop";
import { NumberField } from "../../../ui/primitives";
import { usePreviewUrl } from "../../usePreviewUrl";
import "./crop-selection.css";

const corners = [
  { name: "top left", horizontal: -1, vertical: -1 },
  { name: "top right", horizontal: 1, vertical: -1 },
  { name: "bottom left", horizontal: -1, vertical: 1 },
  { name: "bottom right", horizontal: 1, vertical: 1 },
];

export function CropSelection({
  file,
  source,
  crop,
  aspect,
  onChange,
  disabled,
}: {
  file: File;
  source: ImageSize;
  crop: PixelCrop;
  aspect?: number;
  onChange: (crop: PixelCrop) => void;
  disabled: boolean;
}) {
  const preview = usePreviewUrl(file);
  const image = useRef<HTMLDivElement>(null);
  const drag = useRef<
    | {
        id: number;
        x: number;
        y: number;
        crop: PixelCrop;
        corner?: (typeof corners)[number];
      }
    | undefined
  >(undefined);
  function begin(
    event: PointerEvent<HTMLButtonElement>,
    corner?: (typeof corners)[number],
  ) {
    if (disabled || event.button !== 0 || drag.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      crop,
      corner,
    };
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId || !image.current) return;
    const bounds = image.current.getBoundingClientRect();
    const dx = ((event.clientX - current.x) * source.width) / bounds.width;
    const dy = ((event.clientY - current.y) * source.height) / bounds.height;
    const { crop: start, corner } = current;
    if (!corner) {
      onChange(movePixelCrop(start, source, start.x + dx, start.y + dy));
      return;
    }
    const left = corner.horizontal < 0;
    const top = corner.vertical < 0;
    const anchorX = left ? start.x + start.width : start.x;
    const anchorY = top ? start.y + start.height : start.y;
    const width = start.width + dx * corner.horizontal;
    const height = start.height + dy * corner.vertical;
    const size = resizePixelCrop(
      {
        width:
          aspect && Math.abs(dy * aspect) > Math.abs(dx)
            ? height * aspect
            : width,
        height,
      },
      {
        width: left ? anchorX : source.width - anchorX,
        height: top ? anchorY : source.height - anchorY,
      },
      aspect,
    );
    onChange({
      ...size,
      x: left ? anchorX - size.width : anchorX,
      y: top ? anchorY - size.height : anchorY,
    });
  }

  function finish(event: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.id === event.pointerId) drag.current = undefined;
  }

  function cancel(event: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.id !== event.pointerId) return;
    onChange(drag.current.crop);
    drag.current = undefined;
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
          }}
        >
          <img
            src={preview}
            alt="Source image with crop selection"
            draggable={false}
            width={source.width}
            height={source.height}
          />
          <div
            className="crop-selection"
            style={{
              left: `${(crop.x / source.width) * 100}%`,
              top: `${(crop.y / source.height) * 100}%`,
              width: `${(crop.width / source.width) * 100}%`,
              height: `${(crop.height / source.height) * 100}%`,
            }}
          >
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
            {corners.map((corner) => (
              <button
                type="button"
                className="crop-handle"
                aria-label={`Resize crop from ${corner.name}`}
                key={corner.name}
                disabled={disabled}
                tabIndex={-1}
                style={{
                  left: corner.horizontal < 0 ? 0 : "100%",
                  top: corner.vertical < 0 ? 0 : "100%",
                }}
                onPointerDown={(event) => begin(event, corner)}
                onPointerMove={move}
                onPointerUp={finish}
                onPointerCancel={cancel}
                onLostPointerCapture={cancel}
              />
            ))}
          </div>
        </div>
      )}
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
