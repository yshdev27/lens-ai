import { FileText, BookOpen, ClipboardList, ScrollText } from "lucide-react";
export function CompanyShowcase() {
  return (
    <section id="company" className="py-14 w-full px-10">
      <p className="text-center text-sm text-muted-foreground mb-8">
        Bring the documents you already use
      </p>
      <div className="flex justify-evenly gap-6 flex-wrap text-lg tracking-tight font-medium">
        {["Policies", "Manuals", "Reports", "Contracts"].map((x, i) => {
          const Icon = [FileText, BookOpen, ClipboardList, ScrollText][i];
          return (
            <span key={x} className="flex gap-2 items-center">
              <Icon />
              {x}
            </span>
          );
        })}
      </div>
    </section>
  );
}
