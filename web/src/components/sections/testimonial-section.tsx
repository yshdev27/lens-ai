import { Marquee } from "@/components/ui/marquee";
export function TestimonialSection() {
  return (
    <section id="testimonials" className="w-full px-6 overflow-hidden py-16">
      <h2 className="text-4xl font-medium tracking-tighter text-center mb-10">
        Questions to try
      </h2>
      <Marquee pauseOnHover>
        {[
          ["Lease.pdf", "When do I need to give notice?"],
          ["Handbook.pdf", "Which expenses need approval?"],
          ["Manual.txt", "What does error E14 mean?"],
          ["Report.pdf", "Which region had the highest sales in Q2?"],
          ["Contract.pdf", "When does the renewal period start?"],
        ].map(([file, q]) => (
          <div key={q} className="rounded-xl p-6 border w-72 bg-muted/40">
            <p className="text-secondary text-sm mb-3">{file}</p>
            {q}
          </div>
        ))}
      </Marquee>
    </section>
  );
}
