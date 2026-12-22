import type { ReactNode } from "react";

export function Table({
  className = "",
  children,
  ...rest
}: { className?: string; children?: ReactNode } & Record<string, unknown>) {
  return (
    <table className={`w-full border-collapse text-sm ${className}`.trim()} {...rest}>
      {children}
    </table>
  );
}
