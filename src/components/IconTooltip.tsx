import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function IconTooltip({
  label,
  children,
}: {
  label?: React.ReactNode;
  children: React.ReactElement;
}) {
  if (label == null || label === "") return children;

  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
