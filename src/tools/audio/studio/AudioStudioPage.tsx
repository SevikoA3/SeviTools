import Editor from "../../../editor/Editor";
import type { ToolPageProps } from "../../ToolPageProps";

export default function AudioStudioPage(props: ToolPageProps) {
  return <Editor {...props} kind="audio" />;
}
