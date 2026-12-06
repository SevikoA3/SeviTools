import { useEffect, useRef, useState } from "react";
import { cropToAspect } from "../core/image-crop";
import type { Clip } from "../core/project";
import type { LoadedAsset } from "../media/assets";

const CROP_PRESETS: [string, number][] = [
  ["1/1", 1],
  ["4/3", 4 / 3],
  ["3/2", 3 / 2],
  ["16/9", 16 / 9],
  ["9/16", 9 / 16],
];

export function useEditorCropControls(
  clip: Clip | undefined,
  asset: LoadedAsset["asset"] | undefined,
  onCrop: (crop: Clip["crop"]) => void,
) {
  const [preset, setPreset] = useState("free");
  const [custom, setCustom] = useState({ width: 1, height: 1 });
  const presetDraft = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!clip || !asset || clip.kind !== "image") {
      setPreset("free");
      presetDraft.current = undefined;
      return;
    }
    if (presetDraft.current) {
      setPreset(presetDraft.current);
      presetDraft.current = undefined;
      return;
    }
    const aspect =
      (clip.crop.width * asset.width) / (clip.crop.height * asset.height);
    const matchingPreset = CROP_PRESETS.find(
      ([, value]) => Math.abs(value - aspect) < 0.005,
    );
    if (matchingPreset) {
      setPreset(matchingPreset[0]);
      return;
    }
    if (clip.crop.width === 1 && clip.crop.height === 1) {
      setPreset("free");
      return;
    }
    const width = clip.crop.width * asset.width;
    const height = clip.crop.height * asset.height;
    const scale = Math.min(1, 1000 / Math.max(width, height));
    setCustom({ width: width * scale, height: height * scale });
    setPreset("custom");
  }, [
    clip?.id,
    clip?.crop.x,
    clip?.crop.y,
    clip?.crop.width,
    clip?.crop.height,
    clip?.kind,
    asset?.width,
    asset?.height,
  ]);

  const setAspect = (value: string, customAspect?: number) => {
    presetDraft.current = undefined;
    setPreset(value);
    if (value === "free" || !clip || !asset) return;
    if (value === "custom" && customAspect === undefined) return;
    const aspect =
      value === "custom"
        ? (customAspect ?? custom.width / custom.height)
        : (() => {
            const [width, height] = value.split("/").map(Number);
            return width / height;
          })();
    if (!Number.isFinite(aspect) || aspect <= 0) return;
    if (value === "custom")
      setCustom((ratio) => ({
        width: Number.isFinite(ratio.width) && ratio.width > 0 ? ratio.width : 1,
        height:
          Number.isFinite(ratio.height) && ratio.height > 0 ? ratio.height : 1,
      }));
    const crop = cropToAspect(clip.crop, asset.width, asset.height, aspect);
    if (
      crop.x !== clip.crop.x ||
      crop.y !== clip.crop.y ||
      crop.width !== clip.crop.width ||
      crop.height !== clip.crop.height
    )
      presetDraft.current = value;
    onCrop(crop);
  };

  return { preset, custom, setCustom, setAspect };
}
