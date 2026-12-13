export function PricingSection() {
  return (
    <section id="pricing" className="w-full px-10 md:px-20 py-20">
      <h2 className="text-center text-4xl font-medium tracking-tighter mb-10">
        What fits in one upload?
      </h2>
      <div className="grid md:grid-cols-3 gap-4">
        {[
          ["20 MB", "per file", "Upload a text PDF or UTF-8 TXT file."],
          [
            "500",
            "PDF pages",
            "Use selectable text. Scan images need OCR before upload.",
          ],
          [
            "1,000",
            "passages",
            "Dense documents can hit this limit first. Split them into smaller files.",
          ],
        ].map(([n, label, text], i) => (
          <div
            key={n}
            className={
              "p-7 rounded-xl border " +
              (i === 1 ? "bg-secondary text-white" : "bg-muted/50")
            }
          >
            <p className="tracking-tighter text-5xl font-medium">{n}</p>
            <p className="mt-2 font-medium">{label}</p>
            <p className="text-sm mt-8 opacity-80">{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
