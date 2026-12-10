import { Box } from "lucide-react";
import { DynamicIcon, iconNames, type IconName } from "lucide-react/dynamic";

const KNOWN = new Set<string>(iconNames);

function isIconName(name: string): name is IconName {
  return KNOWN.has(name);
}

export default function ProjectIconGlyph({ name }: { name: string }) {
  return isIconName(name) ? (
    <DynamicIcon name={name} className="size-full" />
  ) : (
    <Box className="size-full" />
  );
}
