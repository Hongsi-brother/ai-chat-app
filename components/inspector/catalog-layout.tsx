import type { ReactNode } from "react";

type CatalogLayoutProps = {
  label: string;
  list: ReactNode;
  children: ReactNode;
};

export function CatalogLayout({ label, list, children }: CatalogLayoutProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <div className="max-h-52 shrink-0 overflow-y-auto border-b p-2 md:max-h-none md:w-72 md:border-r md:border-b-0">
        <h2 className="sr-only">{label}</h2>
        {list}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
    </div>
  );
}
