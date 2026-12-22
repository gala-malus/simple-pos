import type { ReactNode } from "react";

export function Table({
  className = "",
  children,
}: { className?: string; children?: ReactNode } & Record<string, unknown>) {
  return (
    <div data-slot="table-container" className="relative w-full overflow-x-auto">
      <table className={`w-full border-collapse text-sm ${className}`.trim()}>
        {children}
      </table>
    </div>
  );
}
