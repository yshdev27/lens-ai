import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";
export const metadata = {
  title: "Lens · Chat with your documents",
  description:
    "Search PDFs and text files together. Check answers against quoted passages and page numbers.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={
          GeistSans.variable +
          " " +
          GeistMono.variable +
          " antialiased font-sans bg-background text-foreground"
        }
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
