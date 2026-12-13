export function QuoteSection() {
  return (
    <section id="quote" className="py-24 px-10 text-center">
      <p className="text-sm text-secondary font-medium mb-5">
        When the evidence runs out
      </p>
      <blockquote className="text-3xl md:text-5xl max-w-3xl font-medium tracking-tighter">
        “I couldn’t find enough evidence in your documents.”
      </blockquote>
      <p className="mt-6 text-muted-foreground">
        Lens can decline a question when the files don’t support an answer.
      </p>
    </section>
  );
}
