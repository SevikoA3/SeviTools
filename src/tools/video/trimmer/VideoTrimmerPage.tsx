import Mp4ToolPage from "../mp4/Mp4ToolPage";
import type { ToolPageProps } from "../../ToolPageProps";

export default function VideoTrimmerPage(props: ToolPageProps) {
  return <Mp4ToolPage {...props} track="video" trimOnly />;
}
