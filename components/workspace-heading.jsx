import Link from "next/link";
import { WorkspaceIcon } from "@/components/workspace-icon";

export function WorkspaceHeading({ section, sectionHref, title, description, children }) {
  return (
    <header className="workspace-heading">
      <nav aria-label="Lokasi halaman" className={sectionHref ? "workspace-location" : "workspace-location hidden lg:flex"}>
        <span>Gudang</span>
        <span aria-hidden="true">/</span>
        {sectionHref ? (
          <Link href={sectionHref} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-primary hover:underline lg:min-h-0">
            <WorkspaceIcon name="arrowLeft" className="size-3.5 shrink-0" />
            {section}
          </Link>
        ) : (
          <span aria-current="page" className="font-semibold text-foreground">{section}</span>
        )}
      </nav>
      <div className="workspace-heading-content">
        <div className="min-w-0">
          <h1 className="mb-0 font-bold [overflow-wrap:anywhere]">{title}</h1>
          {description && <p className="mt-1 max-w-prose text-sm text-muted-foreground">{description}</p>}
        </div>
        {children}
      </div>
    </header>
  );
}
