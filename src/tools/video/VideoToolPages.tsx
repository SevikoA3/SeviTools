import VideoToolPage from "./VideoToolPage";
import type { VideoToolPageMode } from "../../media/video-tools";
import type { ToolPageProps } from "../ToolPageProps";

function page(mode: VideoToolPageMode) {
  return function VideoUtilityPage(props: ToolPageProps) {
    return <VideoToolPage {...props} mode={mode} />;
  };
}

export const VideoCompressorPage = page("compress");
export const VideoResizerPage = page("resize");
export const VideoCropPage = page("crop");
export const VideoRotatePage = page("rotate");
export const VideoFlipPage = page("flip");
export const VideoSplitPage = page("split");
export const VideoMergePage = page("merge");
export const VideoGifPage = page("gif");
export const VideoMetadataPage = page("inspect");
export const VideoMetadataRemovalPage = page("remove-metadata");
export const VideoSpeedPage = page("speed");
