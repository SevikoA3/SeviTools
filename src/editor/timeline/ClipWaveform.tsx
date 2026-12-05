import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { LoadedAsset } from "../../media/assets";
import { waveformPeaks } from "../../core/waveform";

export const Waveform = memo(function Waveform({
  loaded,
  sourceIn = 0,
  sourceOut,
}: {
  loaded?: LoadedAsset;
  sourceIn?: number;
  sourceOut?: number;
}) {
  const element = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(160);
  const pcm = loaded?.pcm;
  useEffect(() => {
    const svg = element.current;
    if (!svg) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(1, Math.ceil(entry.contentRect.width))),
    );
    observer.observe(svg);
    return () => observer.disconnect();
  }, [pcm]);
  const path = useMemo(() => {
    if (!pcm?.channels[0]) return "";
    const first = Math.floor(sourceIn * pcm.rate),
      last = Math.ceil(
        (sourceOut ?? pcm.channels[0].length / pcm.rate) * pcm.rate,
      ),
      peaks = waveformPeaks(pcm, first, last, width);
    let top = "M0,40",
      bottom = "";
    for (let i = 0; i < peaks.length; i++) {
      top += `L${i},${(40 - peaks[i] * 36).toFixed(3)}`;
      const reverse = peaks.length - i - 1;
      bottom += `L${reverse},${(40 + peaks[reverse] * 36).toFixed(3)}`;
    }
    return `${top}${bottom}Z`;
  }, [pcm, sourceIn, sourceOut, width]);
  if (!pcm) return null;
  return (
    <svg
      ref={element}
      className="waveform"
      viewBox={`0 0 ${width} 80`}
      preserveAspectRatio="none"
      aria-label="Source audio waveform"
      role="img"
    >
      <path
        d={path}
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="0.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
});
