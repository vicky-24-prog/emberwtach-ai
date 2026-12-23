// Local shadcn/ui Button pattern, adapted for EmberWatch
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import type { ComponentProps } from "react";
const styles = cva(
  "inline-flex items-center justify-center gap-2 font-semibold rounded-lg transition-colors disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-[#ff7043] hover:bg-[#ff895f] text-[#190f0a]",
        secondary: "bg-[#1c2a3b] hover:bg-[#293b51] text-white",
      },
    },
  },
);
export function Button({
  asChild,
  variant = "primary",
  ...props
}: ComponentProps<"button"> & {
  asChild?: boolean;
  variant?: "primary" | "secondary";
}) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={styles({ variant })} {...props} />;
}
